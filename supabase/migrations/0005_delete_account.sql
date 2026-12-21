-- Allow signed-in users to permanently delete their own account and data.
-- Runs as security definer to remove non-cascading rows before deleting auth.users.

create or replace function public.delete_my_account()
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'authentication_required';
  end if;

  -- Remove workspaces owned by the user (cascades their tasks, updates, reviews,
  -- memberships, invitations, and GitHub repository connections).
  delete from public.workspaces
  where leader_user_id = v_uid;

  -- Clean up any remaining non-cascading references in other teams' workspaces.
  delete from public.github_repositories
  where connected_by = v_uid;

  delete from public.workspace_invitations
  where created_by = v_uid;

  delete from public.task_reviews
  where reviewer_user_id = v_uid;

  delete from public.task_updates
  where author_user_id = v_uid;

  delete from public.tasks
  where assignee_user_id = v_uid;

  -- Deleting auth.users cascades public.profiles, workspace_members,
  -- github_identities, github_authorization_requests, and invite_claim_limits.
  delete from auth.users
  where id = v_uid;

  return jsonb_build_object('deleted', true);
end;
$$;

revoke all on function public.delete_my_account() from public;
grant execute on function public.delete_my_account() to authenticated;

notify pgrst, 'reload schema';
