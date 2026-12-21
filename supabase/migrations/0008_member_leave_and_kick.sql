-- Allow teammates to leave a workspace and leaders to remove teammates.
-- Any tasks assigned to the departing member are reassigned to the workspace leader
-- so task history, progress updates, and proof files are preserved.

create or replace function public.leave_workspace(p_workspace_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_leader_id uuid;
begin
  if v_uid is null then
    raise exception 'authentication_required';
  end if;

  select leader_user_id into v_leader_id
  from public.workspaces
  where id = p_workspace_id
  for update;

  if not found then
    raise exception 'not_available';
  end if;

  if v_leader_id = v_uid then
    raise exception 'leader_cannot_leave';
  end if;

  if not exists (
    select 1 from public.workspace_members
    where workspace_id = p_workspace_id and user_id = v_uid
  ) then
    raise exception 'not_available';
  end if;

  update public.tasks
  set assignee_user_id = v_leader_id,
      updated_at = now()
  where workspace_id = p_workspace_id
    and assignee_user_id = v_uid;

  delete from public.workspace_members
  where workspace_id = p_workspace_id
    and user_id = v_uid;

  return jsonb_build_object('left', true);
end;
$$;

create or replace function public.remove_workspace_member(
  p_workspace_id uuid,
  p_member_user_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_leader_id uuid;
begin
  if v_uid is null then
    raise exception 'authentication_required';
  end if;

  select leader_user_id into v_leader_id
  from public.workspaces
  where id = p_workspace_id
  for update;

  if not found or v_leader_id <> v_uid then
    raise exception 'not_available';
  end if;

  if p_member_user_id = v_leader_id then
    raise exception 'cannot_remove_leader';
  end if;

  update public.tasks
  set assignee_user_id = v_leader_id,
      updated_at = now()
  where workspace_id = p_workspace_id
    and assignee_user_id = p_member_user_id;

  delete from public.workspace_members
  where workspace_id = p_workspace_id
    and user_id = p_member_user_id;

  return jsonb_build_object('removed', true);
end;
$$;

revoke all on function public.leave_workspace(uuid) from public;
grant execute on function public.leave_workspace(uuid) to authenticated;
revoke all on function public.remove_workspace_member(uuid, uuid) from public;
grant execute on function public.remove_workspace_member(uuid, uuid) to authenticated;

notify pgrst, 'reload schema';
