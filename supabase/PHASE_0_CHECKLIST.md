# Phase 0 — Integration Proof Checklist

Aligned with `docs/TECHNICAL_PLAN.md` and `docs/API.md`.

## Prerequisites (not yet detected on this machine)

- Install the Supabase CLI (`supabase`) and Docker Desktop to run the local Supabase stack.
- Copy `.env.example` to `.env.local` and fill in `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`.

## Acceptance Criteria

1. **Local student sign-in**
   - Run `supabase start` in `capstone-tracker/`.
   - Start `npm run dev`.
   - Create an account on `/sign-up`, confirm email via local Mailpit/Inbucket (`/auth/confirm`), sign in on `/sign-in`, and land on `/workspaces`.
2. **Staging GitHub App callback & installation**
   - Create a staging GitHub App with read-only **Contents**, **Pull requests**, and **Metadata** permissions.
   - Register the HTTPS callback URL pointing to `GET /functions/v1/github-callback`.
   - Store `GITHUB_APP_ID`, `GITHUB_APP_CLIENT_ID`, `GITHUB_APP_CLIENT_SECRET`, `GITHUB_APP_PRIVATE_KEY`, `APP_ORIGIN`, and `GITHUB_SYNC_SECRET` as Edge Function secrets (never `VITE_`).
3. **Repository-admin authorization gate**
   - Test with two disposable repos (one public, one private).
   - Confirm a GitHub repository **admin** can authorize each repo.
   - Confirm a GitHub collaborator **without** repo admin rights is rejected.
4. **Scheduled invocation**
   - Verify Supabase Cron can invoke `POST /functions/v1/github-sync` using `GITHUB_SYNC_SECRET`.
   - Record response shapes for personal and organization-owned repositories and supported activity volume.
