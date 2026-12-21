-- Publish one complete GitHub scan while the worker still owns the connection.
-- A failed contribution write or status change rolls back the entire call.
create function public.finish_github_sync(
  p_repository_id uuid,
  p_lease_until timestamptz,
  p_expected_next_sync_at timestamptz,
  p_status public.github_sync_status,
  p_next_sync_at timestamptz,
  p_installation_id bigint,
  p_items jsonb
) returns boolean
language plpgsql
security invoker
set search_path = public
as $$
begin
  -- Reauthorization can reuse the row ID but changes next_sync_at.
  perform 1 from public.github_repositories
  where id = p_repository_id
    and lease_until = p_lease_until
    and next_sync_at = p_expected_next_sync_at
    and lease_until > clock_timestamp()
  for update;
  if not found then
    return false;
  end if;

  if p_status = 'connected' then
    if jsonb_typeof(p_items) is distinct from 'array' then
      raise exception 'invalid_sync_items';
    end if;

    insert into public.github_contributions (
      repository_id, kind, external_id, github_user_id, title, state, occurred_at
    )
    select p_repository_id, kind, external_id, github_user_id, title, state, occurred_at
    from jsonb_to_recordset(p_items) as activity(
      kind public.github_contribution_kind, external_id text, github_user_id bigint,
      title text, state text, occurred_at timestamptz
    )
    on conflict (repository_id, kind, external_id) do update
    set github_user_id = excluded.github_user_id,
        title = excluded.title,
        state = excluded.state,
        occurred_at = excluded.occurred_at;
  elsif p_status = 'access_lost' then
    delete from public.github_contributions where repository_id = p_repository_id;
  end if;

  update public.github_repositories
  set status = p_status,
      installation_id = p_installation_id,
      last_synced_at = case when p_status = 'connected' then clock_timestamp() else last_synced_at end,
      lease_until = null,
      next_sync_at = p_next_sync_at
  where id = p_repository_id and lease_until = p_lease_until and lease_until > clock_timestamp();
  if not found then
    raise exception 'sync_lease_expired';
  end if;
  return true;
end;
$$;

revoke all on function public.finish_github_sync(uuid, timestamptz, timestamptz, public.github_sync_status, timestamptz, bigint, jsonb)
  from public, anon, authenticated;
grant execute on function public.finish_github_sync(uuid, timestamptz, timestamptz, public.github_sync_status, timestamptz, bigint, jsonb)
  to service_role;

notify pgrst, 'reload schema';
