-- Phase 1: Workspaces, memberships, invitations, and RLS/RPCs.
-- Aligned with docs/SYSTEM_DESIGN.md and docs/API.md.

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(btrim(display_name)) between 1 and 80),
  created_at timestamptz not null default now()
);

create table if not exists public.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  leader_user_id uuid not null references public.profiles (id),
  created_at timestamptz not null default now()
);

create table if not exists public.workspace_members (
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (workspace_id, user_id)
);

create index if not exists idx_workspace_members_user_id
  on public.workspace_members (user_id);

alter table public.workspaces
  add constraint fk_workspaces_leader_membership
  foreign key (id, leader_user_id)
  references public.workspace_members (workspace_id, user_id)
  deferrable initially deferred;

create table if not exists public.workspace_invitations (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  created_by uuid not null references public.profiles (id),
  secret_digest text not null unique,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz
);

create unique index if not exists idx_workspace_invitations_one_active
  on public.workspace_invitations (workspace_id)
  where revoked_at is null;

create table if not exists public.invite_claim_limits (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  window_start timestamptz not null,
  attempt_count integer not null default 0
);

-- Create a profile automatically when a user signs up.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  raw_name text;
begin
  raw_name := coalesce(nullif(btrim(new.raw_user_meta_data ->> 'display_name'), ''), split_part(new.email, '@', 1));
  insert into public.profiles (id, display_name)
  values (new.id, left(raw_name, 80))
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Backfill profiles for users who signed up before this migration ran.
insert into public.profiles (id, display_name)
select
  u.id,
  left(coalesce(nullif(btrim(u.raw_user_meta_data ->> 'display_name'), ''), split_part(u.email, '@', 1)), 80)
from auth.users u
on conflict (id) do nothing;

-- Helper predicates for RLS.
create or replace function public.is_workspace_member(p_workspace_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.workspace_members wm
    where wm.workspace_id = p_workspace_id and wm.user_id = auth.uid()
  );
$$;

create or replace function public.is_workspace_leader(p_workspace_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.workspaces w
    where w.id = p_workspace_id and w.leader_user_id = auth.uid()
  );
$$;

-- RLS policies: read-only browser access; all mutations go through RPCs.
alter table public.profiles enable row level security;
alter table public.workspaces enable row level security;
alter table public.workspace_members enable row level security;
alter table public.workspace_invitations enable row level security;
alter table public.invite_claim_limits enable row level security;

create policy profiles_select_self_or_shared_workspace
  on public.profiles for select
  using (
    id = auth.uid()
    or exists (
      select 1
      from public.workspace_members mine
      join public.workspace_members theirs on theirs.workspace_id = mine.workspace_id
      where mine.user_id = auth.uid() and theirs.user_id = profiles.id
    )
  );

create policy workspaces_select_member
  on public.workspaces for select
  using (public.is_workspace_member(id));

create policy workspace_members_select_member
  on public.workspace_members for select
  using (public.is_workspace_member(workspace_id));

-- RPCs (security definer with fixed search_path).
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
begin
  if v_uid is null then
    raise exception 'authentication_required';
  end if;
  if char_length(v_name) < 1 or char_length(v_name) > 120 then
    raise exception 'invalid_workspace_name';
  end if;

  insert into public.workspaces (id, name, leader_user_id)
  values (v_workspace_id, v_name, v_uid);

  insert into public.workspace_members (workspace_id, user_id)
  values (v_workspace_id, v_uid);

  return v_workspace_id;
end;
$$;

create or replace function public.read_invitation_status(p_workspace_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_inv public.workspace_invitations%rowtype;
begin
  if not public.is_workspace_leader(p_workspace_id) then
    raise exception 'not_available';
  end if;

  select * into v_inv
  from public.workspace_invitations
  where workspace_id = p_workspace_id and revoked_at is null
  limit 1;

  if not found or v_inv.expires_at <= now() then
    return jsonb_build_object('active', false, 'expires_at', null);
  end if;

  return jsonb_build_object('active', true, 'expires_at', v_inv.expires_at);
end;
$$;

create or replace function public.issue_invitation(p_workspace_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_raw text;
  v_code text;
  v_digest text;
  v_expires timestamptz := now() + interval '7 days';
begin
  perform 1 from public.workspaces where id = p_workspace_id for update;
  if not public.is_workspace_leader(p_workspace_id) then
    raise exception 'not_available';
  end if;

  update public.workspace_invitations
  set revoked_at = now()
  where workspace_id = p_workspace_id and revoked_at is null;

  v_raw := upper(encode(gen_random_bytes(6), 'hex'));
  v_code := 'CAP-' || substr(v_raw, 1, 4) || '-' || substr(v_raw, 5, 4) || '-' || substr(v_raw, 9, 4);
  v_digest := encode(digest(v_code, 'sha256'), 'hex');

  insert into public.workspace_invitations (workspace_id, created_by, secret_digest, expires_at)
  values (p_workspace_id, v_uid, v_digest, v_expires);

  return jsonb_build_object('code', v_code, 'expires_at', v_expires);
end;
$$;

create or replace function public.revoke_invitation(p_workspace_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  perform 1 from public.workspaces where id = p_workspace_id for update;
  if not public.is_workspace_leader(p_workspace_id) then
    raise exception 'not_available';
  end if;

  update public.workspace_invitations
  set revoked_at = now()
  where workspace_id = p_workspace_id and revoked_at is null;

  return jsonb_build_object('revoked', true);
end;
$$;

create or replace function public.claim_invitation(invite_code text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_norm text := upper(btrim(coalesce(invite_code, '')));
  v_digest text;
  v_limit public.invite_claim_limits%rowtype;
  v_inv public.workspace_invitations%rowtype;
begin
  if v_uid is null then
    raise exception 'authentication_required';
  end if;

  insert into public.invite_claim_limits (user_id, window_start, attempt_count)
  values (v_uid, now(), 0)
  on conflict (user_id) do nothing;

  select * into v_limit
  from public.invite_claim_limits
  where user_id = v_uid
  for update;

  if v_limit.window_start < now() - interval '15 minutes' then
    v_limit.window_start := now();
    v_limit.attempt_count := 0;
  end if;

  if v_limit.attempt_count >= 10 then
    raise exception 'rate_limited';
  end if;

  update public.invite_claim_limits
  set window_start = v_limit.window_start, attempt_count = v_limit.attempt_count + 1
  where user_id = v_uid;

  v_digest := encode(digest(v_norm, 'sha256'), 'hex');
  select * into v_inv
  from public.workspace_invitations
  where secret_digest = v_digest and revoked_at is null and expires_at > now()
  limit 1;

  if not found then
    raise exception 'invitation_unavailable';
  end if;

  insert into public.workspace_members (workspace_id, user_id)
  values (v_inv.workspace_id, v_uid)
  on conflict (workspace_id, user_id) do nothing;

  return v_inv.workspace_id;
end;
$$;

grant select on public.profiles, public.workspaces, public.workspace_members to authenticated;
notify pgrst, 'reload schema';
