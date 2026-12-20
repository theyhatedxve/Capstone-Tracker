-- Phase 2: Tasks, progress updates, reviews, and version-locked RPCs.
-- Aligned with docs/SYSTEM_DESIGN.md and docs/API.md.

create type public.task_status as enum ('todo', 'in_progress', 'ready_for_review', 'done');
create type public.task_update_kind as enum ('progress', 'submission');
create type public.task_review_decision as enum ('approve', 'return');

create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  assignee_user_id uuid not null,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  description text not null default '' check (char_length(description) <= 4000),
  due_on date not null,
  status public.task_status not null default 'todo',
  version integer not null default 1 check (version >= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id, id),
  foreign key (workspace_id, assignee_user_id)
    references public.workspace_members (workspace_id, user_id)
);

create index if not exists idx_tasks_workspace_assignee_status
  on public.tasks (workspace_id, assignee_user_id, status);

create index if not exists idx_tasks_workspace_status_due
  on public.tasks (workspace_id, status, due_on);

create table if not exists public.task_updates (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  task_id uuid not null,
  author_user_id uuid not null references public.profiles (id),
  kind public.task_update_kind not null,
  note text not null check (char_length(btrim(note)) between 1 and 4000),
  blocker text check (blocker is null or char_length(btrim(blocker)) <= 4000),
  created_at timestamptz not null default now(),
  foreign key (workspace_id, task_id)
    references public.tasks (workspace_id, id) on delete cascade
);

create index if not exists idx_task_updates_timeline
  on public.task_updates (workspace_id, task_id, created_at);

create table if not exists public.task_reviews (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  task_id uuid not null,
  reviewer_user_id uuid not null references public.profiles (id),
  decision public.task_review_decision not null,
  feedback text check (feedback is null or char_length(btrim(feedback)) <= 4000),
  created_at timestamptz not null default now(),
  foreign key (workspace_id, task_id)
    references public.tasks (workspace_id, id) on delete cascade
);

create index if not exists idx_task_reviews_timeline
  on public.task_reviews (workspace_id, task_id, created_at);

-- RLS: leaders see all workspace tasks; teammates see only assigned tasks.
alter table public.tasks enable row level security;
alter table public.task_updates enable row level security;
alter table public.task_reviews enable row level security;

create policy tasks_select_leader_or_assignee
  on public.tasks for select
  using (public.is_workspace_leader(workspace_id) or assignee_user_id = auth.uid());

create policy task_updates_select_leader_or_assignee
  on public.task_updates for select
  using (
    exists (
      select 1 from public.tasks t
      where t.workspace_id = task_updates.workspace_id
        and t.id = task_updates.task_id
        and (public.is_workspace_leader(t.workspace_id) or t.assignee_user_id = auth.uid())
    )
  );

create policy task_reviews_select_leader_or_assignee
  on public.task_reviews for select
  using (
    exists (
      select 1 from public.tasks t
      where t.workspace_id = task_reviews.workspace_id
        and t.id = task_reviews.task_id
        and (public.is_workspace_leader(t.workspace_id) or t.assignee_user_id = auth.uid())
    )
  );

-- RPCs with optimistic concurrency via expected_version.
create or replace function public.create_task(
  p_workspace_id uuid,
  p_title text,
  p_description text,
  p_due_on date,
  p_assignee_user_id uuid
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
  if char_length(btrim(coalesce(p_title, ''))) not between 1 and 120 then
    raise exception 'invalid_fields';
  end if;

  insert into public.tasks (workspace_id, assignee_user_id, title, description, due_on)
  values (p_workspace_id, p_assignee_user_id, btrim(p_title), coalesce(p_description, ''), p_due_on)
  returning * into v_task;

  return jsonb_build_object('id', v_task.id, 'status', v_task.status, 'version', v_task.version);
end;
$$;

create or replace function public.update_task(
  p_workspace_id uuid,
  p_task_id uuid,
  p_expected_version integer,
  p_title text,
  p_description text,
  p_due_on date,
  p_assignee_user_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public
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
  if v_task.version <> p_expected_version then
    raise exception 'stale_write';
  end if;
  if v_task.status in ('ready_for_review', 'done') then
    raise exception 'invalid_state';
  end if;

  select exists (select 1 from public.task_updates where task_id = p_task_id) into v_has_updates;
  if v_has_updates and p_assignee_user_id <> v_task.assignee_user_id then
    raise exception 'reassignment_locked';
  end if;

  update public.tasks
  set title = btrim(p_title),
      description = coalesce(p_description, ''),
      due_on = p_due_on,
      assignee_user_id = p_assignee_user_id,
      version = version + 1,
      updated_at = now()
  where id = p_task_id
  returning * into v_task;

  return jsonb_build_object('id', v_task.id, 'status', v_task.status, 'version', v_task.version);
end;
$$;

create or replace function public.post_task_update(
  p_workspace_id uuid,
  p_task_id uuid,
  p_expected_version integer,
  p_note text,
  p_blocker text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_task public.tasks%rowtype;
begin
  if char_length(btrim(coalesce(p_note, ''))) = 0 then
    raise exception 'invalid_fields';
  end if;

  select * into v_task from public.tasks
  where workspace_id = p_workspace_id and id = p_task_id for update;
  if not found or v_task.assignee_user_id <> auth.uid() then
    raise exception 'not_available';
  end if;
  if v_task.version <> p_expected_version then
    raise exception 'stale_write';
  end if;
  if v_task.status not in ('todo', 'in_progress') then
    raise exception 'invalid_state';
  end if;

  insert into public.task_updates (workspace_id, task_id, author_user_id, kind, note, blocker)
  values (p_workspace_id, p_task_id, auth.uid(), 'progress', btrim(p_note), nullif(btrim(coalesce(p_blocker, '')), ''));

  update public.tasks
  set status = 'in_progress', version = version + 1, updated_at = now()
  where id = p_task_id
  returning * into v_task;

  return jsonb_build_object('id', v_task.id, 'status', v_task.status, 'version', v_task.version);
end;
$$;

create or replace function public.submit_task_review(
  p_workspace_id uuid,
  p_task_id uuid,
  p_expected_version integer,
  p_note text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_task public.tasks%rowtype;
begin
  if char_length(btrim(coalesce(p_note, ''))) = 0 then
    raise exception 'invalid_fields';
  end if;

  select * into v_task from public.tasks
  where workspace_id = p_workspace_id and id = p_task_id for update;
  if not found or v_task.assignee_user_id <> auth.uid() then
    raise exception 'not_available';
  end if;
  if v_task.version <> p_expected_version then
    raise exception 'stale_write';
  end if;
  if v_task.status not in ('todo', 'in_progress') then
    raise exception 'invalid_state';
  end if;

  insert into public.task_updates (workspace_id, task_id, author_user_id, kind, note)
  values (p_workspace_id, p_task_id, auth.uid(), 'submission', btrim(p_note));

  update public.tasks
  set status = 'ready_for_review', version = version + 1, updated_at = now()
  where id = p_task_id
  returning * into v_task;

  return jsonb_build_object('id', v_task.id, 'status', v_task.status, 'version', v_task.version);
end;
$$;

create or replace function public.review_task(
  p_workspace_id uuid,
  p_task_id uuid,
  p_expected_version integer,
  p_decision public.task_review_decision,
  p_feedback text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_task public.tasks%rowtype;
  v_feedback text := nullif(btrim(coalesce(p_feedback, '')), '');
  v_next_status public.task_status;
begin
  if not public.is_workspace_leader(p_workspace_id) then
    raise exception 'not_available';
  end if;
  if p_decision = 'return' and v_feedback is null then
    raise exception 'invalid_fields';
  end if;

  select * into v_task from public.tasks
  where workspace_id = p_workspace_id and id = p_task_id for update;
  if not found then
    raise exception 'not_available';
  end if;
  if v_task.version <> p_expected_version then
    raise exception 'stale_write';
  end if;
  if v_task.status <> 'ready_for_review' then
    raise exception 'invalid_state';
  end if;

  v_next_status := case when p_decision = 'approve' then 'done' else 'in_progress' end;

  insert into public.task_reviews (workspace_id, task_id, reviewer_user_id, decision, feedback)
  values (p_workspace_id, p_task_id, auth.uid(), p_decision, v_feedback);

  update public.tasks
  set status = v_next_status, version = version + 1, updated_at = now()
  where id = p_task_id
  returning * into v_task;

  return jsonb_build_object('id', v_task.id, 'status', v_task.status, 'version', v_task.version);
end;
$$;

grant select on public.tasks, public.task_updates, public.task_reviews to authenticated;
notify pgrst, 'reload schema';
