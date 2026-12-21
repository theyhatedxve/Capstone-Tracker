-- Enforce a 2-workspace creation limit per user and allow leaders to delete workspaces.

create or replace function public.create_workspace(workspace_name text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_name text := btrim(coalesce(workspace_name, ''));
  v_workspace_id uuid := gen_random_uuid();
  v_owned_count integer;
begin
  if v_uid is null then
    raise exception 'authentication_required';
  end if;
  if char_length(v_name) < 1 or char_length(v_name) > 120 then
    raise exception 'invalid_workspace_name';
  end if;

  -- Serialize concurrent workspace creations for the same user.
  perform pg_advisory_xact_lock(hashtext(v_uid::text));

  select count(*)::integer into v_owned_count
  from public.workspaces
  where leader_user_id = v_uid;

  if v_owned_count >= 2 then
    raise exception 'workspace_limit_reached';
  end if;

  insert into public.workspaces (id, name, leader_user_id)
  values (v_workspace_id, v_name, v_uid);

  insert into public.workspace_members (workspace_id, user_id)
  values (v_workspace_id, v_uid);

  return v_workspace_id;
end;
$$;

create or replace function public.delete_workspace(p_workspace_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'authentication_required';
  end if;
  if not public.is_workspace_leader(p_workspace_id) then
    raise exception 'not_available';
  end if;

  delete from public.workspaces where id = p_workspace_id;
  return jsonb_build_object('deleted', true);
end;
$$;

notify pgrst, 'reload schema';
