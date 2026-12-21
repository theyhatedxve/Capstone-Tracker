-- Task proof attachments: private storage bucket, metadata table,
-- leader "request 2 more files" unlock flag, and RLS/RPCs.

alter table public.tasks
  add column if not exists more_files_requested boolean not null default false,
  add column if not exists more_files_note text check (more_files_note is null or char_length(btrim(more_files_note)) <= 1000);

insert into storage.buckets (id, name, public, file_size_limit)
values ('task-proof', 'task-proof', false, 10485760)
on conflict (id) do nothing;

create table if not exists public.task_attachments (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  task_id uuid not null,
  uploaded_by uuid not null references public.profiles (id) on delete cascade,
  storage_path text not null unique,
  file_name text not null check (char_length(btrim(file_name)) between 1 and 200),
  mime_type text not null default 'application/octet-stream',
  file_size bigint not null check (file_size between 1 and 10485760),
  upload_batch integer not null default 1 check (upload_batch >= 1),
  created_at timestamptz not null default now(),
  foreign key (workspace_id, task_id)
    references public.tasks (workspace_id, id) on delete cascade
);

create index if not exists idx_task_attachments_task
  on public.task_attachments (workspace_id, task_id, created_at desc);

alter table public.task_attachments enable row level security;

create policy task_attachments_select_leader_or_assignee
  on public.task_attachments for select
  using (
    exists (
      select 1 from public.tasks t
      where t.workspace_id = task_attachments.workspace_id
        and t.id = task_attachments.task_id
        and (public.is_workspace_leader(t.workspace_id) or t.assignee_user_id = auth.uid())
    )
  );

-- Storage RLS for private bucket `task-proof`.
-- Path convention: <workspace_id>/<task_id>/<unique-file-name>
drop policy if exists task_proof_read_member on storage.objects;
create policy task_proof_read_member
  on storage.objects for select to authenticated
  using (
    bucket_id = 'task-proof'
    and exists (
      select 1 from public.tasks t
      where t.workspace_id::text = (storage.foldername(name))[1]
        and t.id::text = (storage.foldername(name))[2]
        and (public.is_workspace_leader(t.workspace_id) or t.assignee_user_id = auth.uid())
    )
  );

drop policy if exists task_proof_upload_assignee on storage.objects;
create policy task_proof_upload_assignee
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'task-proof'
    and exists (
      select 1 from public.tasks t
      where t.workspace_id::text = (storage.foldername(name))[1]
        and t.id::text = (storage.foldername(name))[2]
        and t.assignee_user_id = auth.uid()
        and (t.status in ('todo', 'in_progress') or t.more_files_requested = true)
    )
  );

-- Leader unlocks another 2-file upload slot and notifies the assignee.
create or replace function public.request_more_files(
  p_workspace_id uuid,
  p_task_id uuid,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_task public.tasks%rowtype;
begin
  if not public.is_workspace_leader(p_workspace_id) then
    raise exception 'not_available';
  end if;

  select * into v_task from public.tasks
  where workspace_id = p_workspace_id and id = p_task_id for update;
  if not found then
    raise exception 'not_available';
  end if;

  update public.tasks
  set more_files_requested = true,
      more_files_note = nullif(btrim(coalesce(p_note, '')), ''),
      updated_at = now()
  where id = p_task_id;

  return jsonb_build_object('requested', true);
end;
$$;

-- Assignee clears the extra-file request after uploading requested proof.
create or replace function public.clear_more_files_request(
  p_workspace_id uuid,
  p_task_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_task public.tasks%rowtype;
begin
  select * into v_task from public.tasks
  where workspace_id = p_workspace_id and id = p_task_id for update;
  if not found or v_task.assignee_user_id <> auth.uid() then
    raise exception 'not_available';
  end if;

  update public.tasks
  set more_files_requested = false,
      more_files_note = null,
      updated_at = now()
  where id = p_task_id;

  return jsonb_build_object('cleared', true);
end;
$$;

-- Record uploaded attachment metadata (enforces assignee check and 2-file batch cap).
create or replace function public.record_task_attachment(
  p_workspace_id uuid,
  p_task_id uuid,
  p_storage_path text,
  p_file_name text,
  p_mime_type text,
  p_file_size bigint,
  p_upload_batch integer default 1
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_task public.tasks%rowtype;
  v_batch_count integer;
  v_row public.task_attachments%rowtype;
begin
  select * into v_task from public.tasks
  where workspace_id = p_workspace_id and id = p_task_id for update;
  if not found or v_task.assignee_user_id <> auth.uid() then
    raise exception 'not_available';
  end if;
  if v_task.status not in ('todo', 'in_progress') and not v_task.more_files_requested then
    raise exception 'upload_not_allowed';
  end if;

  select count(*)::integer into v_batch_count
  from public.task_attachments
  where workspace_id = p_workspace_id
    and task_id = p_task_id
    and upload_batch = p_upload_batch;

  if v_batch_count >= 2 then
    raise exception 'file_limit_reached';
  end if;

  insert into public.task_attachments (
    workspace_id, task_id, uploaded_by, storage_path, file_name, mime_type, file_size, upload_batch
  )
  values (
    p_workspace_id,
    p_task_id,
    auth.uid(),
    p_storage_path,
    left(btrim(p_file_name), 200),
    coalesce(nullif(btrim(p_mime_type), ''), 'application/octet-stream'),
    p_file_size,
    p_upload_batch
  )
  returning * into v_row;

  return jsonb_build_object('id', v_row.id, 'storage_path', v_row.storage_path);
end;
$$;

grant select on public.task_attachments to authenticated;
revoke all on function public.request_more_files(uuid, uuid, text) from public;
grant execute on function public.request_more_files(uuid, uuid, text) to authenticated;
revoke all on function public.clear_more_files_request(uuid, uuid) from public;
grant execute on function public.clear_more_files_request(uuid, uuid) to authenticated;
revoke all on function public.record_task_attachment(uuid, uuid, text, text, text, bigint, integer) from public;
grant execute on function public.record_task_attachment(uuid, uuid, text, text, text, bigint, integer) to authenticated;

notify pgrst, 'reload schema';
