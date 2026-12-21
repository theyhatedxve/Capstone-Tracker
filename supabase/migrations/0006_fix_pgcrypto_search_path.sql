-- Fix: on hosted Supabase, pgcrypto lives in the `extensions` schema.
-- Include `extensions` in search_path so issue_invitation and claim_invitation
-- can resolve gen_random_bytes() and digest().

create extension if not exists pgcrypto with schema extensions;

alter function public.issue_invitation(uuid)
  set search_path = public, extensions;

alter function public.claim_invitation(text)
  set search_path = public, extensions;

notify pgrst, 'reload schema';
