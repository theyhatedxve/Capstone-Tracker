# Phase 4 — Release Preparation Checklist (Deployment Postponed)

Aligned with `docs/CI_CD_ROADMAP.md` and `docs/TECHNICAL_PLAN.md`.

## Automated CI Gates

- On pull requests and pushes to `main`, `.github/workflows/ci.yml` installs dependencies with `npm ci`, runs lint and Node tests, and builds the app from the repository root.
- Keep staging and production Supabase URLs and publishable keys strictly separated. Never prefix GitHub App secrets or `GITHUB_SYNC_SECRET` with `VITE_`.

## Pre-Deployment Manual Verification

1. **Workspaces & Invitations**
   - Create two independent workspaces with separate test accounts.
   - Confirm cross-workspace API reads return no data or generic `not_available`.
   - Verify expired, revoked, and replaced invite links/codes fail cleanly.
2. **Tasks & Reviews**
   - Assign a task to one member, post an update with blocker, submit for review, return with feedback, resubmit, and approve.
   - Confirm stale `expected_version` writes return `stale_write`.
   - Confirm reassignment is blocked once any progress update exists.
3. **GitHub Contributions**
   - Run `github-sync` twice for both a public and a private test repo; verify deduplication by `(repository_id, kind, external_id)`.
   - Verify unlinked GitHub accounts stay hidden until linked via OAuth.
   - Verify transient rate-limit failures show the stale snapshot banner and confirmed access loss hides activity and marks `access_lost`.
4. **Accessibility & Responsive Checks**
   - Test keyboard-only navigation across sidebar, filters, tables, and native `<dialog>` modals.
   - Check 390px mobile layout and 200% zoom for wrapping and 44px touch targets.
5. **Incident Recovery (when ready to deploy)**
   - Pause the Supabase Cron schedule if `github-sync` misbehaves while keeping the rest of the app running.
   - Rehearse restoring a database backup into an isolated project before production launch.
