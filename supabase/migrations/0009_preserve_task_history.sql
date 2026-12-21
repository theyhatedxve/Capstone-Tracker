-- The existing membership FK and RLS policies follow the renamed column.
-- A former assignee is attribution only, never a source of access.
alter table public.tasks rename column assignee_user_id to responsible_user_id;
alter table public.tasks
  add column former_assignee_id uuid,
  add column former_assignee_name text;
alter table public.tasks add column assignee_user_id uuid
  generated always as (
    case when former_assignee_name is null then responsible_user_id else former_assignee_id end
  ) stored;

-- Both departure paths lock the workspace, membership and tasks before handoff.
create or replace function public.depart_member(p_workspace_id uuid, p_member_id uuid, p_leaving boolean)
returns void language plpgsql security definer set search_path = public
as $$
declare
  leader_id uuid;
  member_name text;
begin
  if auth.uid() is null then
    raise exception 'authentication_required';
  end if;
  select leader_user_id into leader_id from public.workspaces
  where id = p_workspace_id for update;
  if not found or (p_leaving and p_member_id is distinct from auth.uid())
     or (not p_leaving and leader_id <> auth.uid()) then
    raise exception 'not_available';
  end if;
  if p_member_id = leader_id then
    if p_leaving then
      raise exception 'leader_cannot_leave';
    end if;
    raise exception 'cannot_remove_leader';
  end if;

  select p.display_name into member_name
  from public.workspace_members m join public.profiles p on p.id = m.user_id
  where m.workspace_id = p_workspace_id and m.user_id = p_member_id
  for update of m;
  if not found then
    raise exception 'not_available';
  end if;

  update public.tasks
  set former_assignee_id = p_member_id,
      former_assignee_name = member_name,
      responsible_user_id = leader_id,
      version = version + 1,
      updated_at = now()
  where workspace_id = p_workspace_id and responsible_user_id = p_member_id;

  delete from public.workspace_members where workspace_id = p_workspace_id and user_id = p_member_id;
end;
$$;
revoke all on function public.depart_member(uuid, uuid, boolean) from public, anon, authenticated;

create or replace function public.leave_workspace(p_workspace_id uuid)
returns jsonb language plpgsql security definer set search_path = public
as $$
begin
  perform public.depart_member(p_workspace_id, auth.uid(), true);
  return jsonb_build_object('left', true);
end;
$$;

create or replace function public.remove_workspace_member(p_workspace_id uuid, p_member_user_id uuid)
returns jsonb language plpgsql security definer set search_path = public
as $$
begin
  perform public.depart_member(p_workspace_id, p_member_user_id, false);
  return jsonb_build_object('removed', true);
end;
$$;

-- Keep the existing RPC signatures. Only the responsible member can act on a task.

create or replace function public.create_task(
  p_workspace_id uuid,
  p_title text, p_description text, p_due_on date, p_assignee_user_id uuid
) returns jsonb language plpgsql security definer set search_path = public
as $$
declare v_task public.tasks%rowtype;
begin
  if not public.is_workspace_leader(p_workspace_id) then
    raise exception 'not_available';
  end if;
  if char_length(btrim(coalesce(p_title, ''))) not between 1 and 120 then
    raise exception 'invalid_fields';
  end if;

  insert into public.tasks (workspace_id, responsible_user_id, title, description, due_on)
  values (p_workspace_id, p_assignee_user_id, btrim(p_title), coalesce(p_description, ''), p_due_on)
  returning * into v_task;

  return jsonb_build_object('id', v_task.id, 'status', v_task.status, 'version', v_task.version);
end;
$$;

create or replace function public.update_task(
  p_workspace_id uuid, p_task_id uuid, p_expected_version integer,
  p_title text, p_description text, p_due_on date, p_assignee_user_id uuid
) returns jsonb language plpgsql security definer set search_path = public
as $$
declare
  v_task public.tasks%rowtype;
  v_has_updates boolean;
begin
  if not public.is_workspace_leader(p_workspace_id) then
    raise exception 'not_available';
  end if;

  select * into v_task from public.tasks
  where workspace_id = p_workspace_id and id = p_task_id for update;
  if not found then
    raise exception 'not_available';
  end if;
  if v_task.version is distinct from p_expected_version then
    raise exception 'stale_write';
  end if;
  if v_task.status in ('ready_for_review', 'done') then
    raise exception 'invalid_state';
  end if;

  select exists (select 1 from public.task_updates where task_id = p_task_id) into v_has_updates;
  if (v_has_updates or v_task.former_assignee_id is not null) and p_assignee_user_id <> v_task.responsible_user_id then
    raise exception 'reassignment_locked';
  end if;

  update public.tasks
  set title = btrim(p_title),
      description = coalesce(p_description, ''),
      due_on = p_due_on,
      responsible_user_id = p_assignee_user_id,
      version = version + 1,
      updated_at = now()
  where id = p_task_id
  returning * into v_task;

  return jsonb_build_object('id', v_task.id, 'status', v_task.status, 'version', v_task.version);
end;
$$;

-- Progress and submission share one lock, authorization check and version change.
create function public.append_task_note(
  p_workspace_id uuid, p_task_id uuid, p_expected_version integer,
  p_note text, p_blocker text, p_kind public.task_update_kind
) returns jsonb language plpgsql security definer set search_path = public
as $$
declare
  v_task public.tasks%rowtype;
  next_status public.task_status;
begin
  if nullif(btrim(p_note), '') is null then
    raise exception 'invalid_fields';
  end if;
  select * into v_task from public.tasks
  where workspace_id = p_workspace_id and id = p_task_id for update;
  if not found or v_task.responsible_user_id is distinct from auth.uid() then
    raise exception 'not_available';
  end if;
  if v_task.version is distinct from p_expected_version then
    raise exception 'stale_write';
  end if;
  if v_task.status not in ('todo', 'in_progress') then
    raise exception 'invalid_state';
  end if;

  insert into public.task_updates (workspace_id, task_id, author_user_id, kind, note, blocker)
  values (p_workspace_id, p_task_id, auth.uid(), p_kind, btrim(p_note), nullif(btrim(p_blocker), ''));

  next_status := case when p_kind = 'submission' then 'ready_for_review' else 'in_progress' end;
  update public.tasks set status = next_status, version = version + 1, updated_at = now()
  where id = p_task_id returning * into v_task;
  return jsonb_build_object('id', v_task.id, 'status', v_task.status, 'version', v_task.version);
end;
$$;
revoke all on function public.append_task_note(uuid, uuid, integer, text, text, public.task_update_kind)
  from public, anon, authenticated;

create or replace function public.post_task_update(
  p_workspace_id uuid, p_task_id uuid, p_expected_version integer, p_note text, p_blocker text default null
) returns jsonb language sql security definer set search_path = public
as $$
  select public.append_task_note(p_workspace_id, p_task_id, p_expected_version, p_note, p_blocker, 'progress');
$$;

create or replace function public.submit_task_review(
  p_workspace_id uuid, p_task_id uuid, p_expected_version integer, p_note text
) returns jsonb language sql security definer set search_path = public
as $$
  select public.append_task_note(p_workspace_id, p_task_id, p_expected_version, p_note, null, 'submission');
$$;

create or replace function public.clear_more_files_request(
  p_workspace_id uuid, p_task_id uuid
) returns jsonb language plpgsql security definer set search_path = public
as $$
declare v_task public.tasks%rowtype;
begin
  select * into v_task from public.tasks
  where workspace_id = p_workspace_id and id = p_task_id for update;
  if not found or v_task.responsible_user_id is distinct from auth.uid() then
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

create or replace function public.record_task_attachment(
  p_workspace_id uuid, p_task_id uuid,
  p_storage_path text, p_file_name text, p_mime_type text, p_file_size bigint,
  p_upload_batch integer default 1
) returns jsonb language plpgsql security definer set search_path = public
as $$
declare
  v_task public.tasks%rowtype;
  v_batch_count integer;
  v_row public.task_attachments%rowtype;
begin
  select * into v_task from public.tasks
  where workspace_id = p_workspace_id and id = p_task_id for update;
  if not found or v_task.responsible_user_id is distinct from auth.uid() then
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
    p_workspace_id, p_task_id, auth.uid(), p_storage_path, left(btrim(p_file_name), 200),
    coalesce(nullif(btrim(p_mime_type), ''), 'application/octet-stream'),
    p_file_size, p_upload_batch
  )
  returning * into v_row;

  return jsonb_build_object('id', v_row.id, 'storage_path', v_row.storage_path);
end;
$$;

create or replace function public.delete_my_account()
returns jsonb language plpgsql security definer set search_path = public, auth
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'authentication_required';
  end if;

  -- Remove workspaces owned by the user (cascades their tasks, updates, reviews,
  -- memberships, invitations, and GitHub repository connections).
  delete from public.workspaces where leader_user_id = v_uid;

  -- Clean up any remaining non-cascading references in other teams' workspaces.
  delete from public.github_repositories where connected_by = v_uid;

  delete from public.workspace_invitations where created_by = v_uid;

  delete from public.task_reviews where reviewer_user_id = v_uid;

  delete from public.task_updates where author_user_id = v_uid;

  update public.tasks set former_assignee_name = 'Deleted account', former_assignee_id = null
  where former_assignee_id = v_uid;

  delete from public.tasks where responsible_user_id = v_uid;

  -- Deleting auth.users cascades public.profiles, workspace_members,
  -- github_identities, github_authorization_requests, and invite_claim_limits.
  delete from auth.users
  where id = v_uid;

  return jsonb_build_object('deleted', true);
end;
$$;

notify pgrst, 'reload schema';
