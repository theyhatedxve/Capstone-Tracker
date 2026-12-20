-- Phase 3: GitHub identities, repositories, contributions, OAuth state, and RPCs.
-- Aligned with docs/SYSTEM_DESIGN.md and docs/API.md.

create type public.github_sync_status as enum ('connected', 'sync_error', 'access_lost');
create type public.github_contribution_kind as enum ('commit', 'pull_request');

create table if not exists public.github_identities (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  github_user_id bigint not null unique,
  github_login text not null,
  linked_at timestamptz not null default now()
);

create table if not exists public.github_repositories (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null unique references public.workspaces (id) on delete cascade,
  github_repository_id bigint not null,
  installation_id bigint not null,
  owner text not null,
  name text not null,
  status public.github_sync_status not null default 'connected',
  connected_by uuid not null references public.profiles (id),
  connected_at timestamptz not null default now(),
  last_synced_at timestamptz,
  lease_until timestamptz,
  next_sync_at timestamptz not null default now()
);

create index if not exists idx_github_repositories_next_sync
  on public.github_repositories (next_sync_at);

create table if not exists public.github_contributions (
  repository_id uuid not null references public.github_repositories (id) on delete cascade,
  kind public.github_contribution_kind not null,
  external_id text not null,
  github_user_id bigint not null,
  title text not null default '',
  state text not null default '',
  occurred_at timestamptz not null,
  primary key (repository_id, kind, external_id)
);

create index if not exists idx_github_contributions_lookup
  on public.github_contributions (repository_id, github_user_id, occurred_at desc);

create table if not exists public.github_authorization_requests (
  state_digest text primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  purpose text not null check (purpose in ('link_identity', 'connect_repository')),
  workspace_id uuid references public.workspaces (id) on delete cascade,
  repository_full_name text,
  expires_at timestamptz not null
);

-- Enable RLS. Raw tables stay server-side; browser reads go through RPCs.
alter table public.github_identities enable row level security;
alter table public.github_repositories enable row level security;
alter table public.github_contributions enable row level security;
alter table public.github_authorization_requests enable row level security;

create policy github_identities_select_self
  on public.github_identities for select
  using (user_id = auth.uid());

-- RPC: unlink caller's GitHub identity. Imported observations remain without attribution.
create or replace function public.unlink_github_identity()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'authentication_required';
  end if;

  delete from public.github_identities where user_id = auth.uid();
  return jsonb_build_object('unlinked', true);
end;
$$;

-- RPC: disconnect repository and cascade-delete imported contributions (leader only).
create or replace function public.disconnect_github_repository(p_workspace_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_workspace_leader(p_workspace_id) then
    raise exception 'not_available';
  end if;

  delete from public.github_repositories where workspace_id = p_workspace_id;
  return jsonb_build_object('disconnected', true);
end;
$$;

-- RPC: workspace-scoped activity read. Leaders may filter by member; teammates see only their own.
create or replace function public.read_github_activity(
  p_workspace_id uuid,
  p_member_user_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_is_leader boolean := public.is_workspace_leader(p_workspace_id);
  v_repo public.github_repositories%rowtype;
  v_target_user uuid;
  v_items jsonb;
begin
  if not public.is_workspace_member(p_workspace_id) then
    raise exception 'not_available';
  end if;

  select * into v_repo
  from public.github_repositories
  where workspace_id = p_workspace_id
  limit 1;

  if not found then
    return jsonb_build_object('connected', false, 'status', 'not_connected', 'activity', '[]'::jsonb);
  end if;

  if v_repo.status = 'access_lost' then
    return jsonb_build_object(
      'connected', true,
      'status', 'access_lost',
      'repository', v_repo.owner || '/' || v_repo.name,
      'last_synced_at', v_repo.last_synced_at,
      'activity', '[]'::jsonb
    );
  end if;

  v_target_user := case when v_is_leader then p_member_user_id else auth.uid() end;

  select coalesce(jsonb_agg(row_data order by row_data ->> 'occurred_at' desc), '[]'::jsonb)
  into v_items
  from (
    select jsonb_build_object(
      'kind', c.kind,
      'external_id', c.external_id,
      'title', c.title,
      'state', c.state,
      'github_user_id', c.github_user_id::text,
      'github_login', gi.github_login,
      'member_user_id', gi.user_id,
      'occurred_at', c.occurred_at
    ) as row_data
    from public.github_contributions c
    join public.github_identities gi on gi.github_user_id = c.github_user_id
    join public.workspace_members wm on wm.workspace_id = p_workspace_id and wm.user_id = gi.user_id
    where c.repository_id = v_repo.id
      and (v_target_user is null or gi.user_id = v_target_user)
    order by c.occurred_at desc
    limit 100
  ) sub;

  return jsonb_build_object(
    'connected', true,
    'status', v_repo.status,
    'repository', v_repo.owner || '/' || v_repo.name,
    'last_synced_at', v_repo.last_synced_at,
    'activity', v_items
  );
end;
$$;

grant select on public.github_identities to authenticated;
notify pgrst, 'reload schema';
