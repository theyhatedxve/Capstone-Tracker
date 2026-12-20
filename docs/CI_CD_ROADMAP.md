# Capstone Tracker CI/CD Roadmap

## Environments

| Environment | Frontend | Backend and GitHub |
| --- | --- | --- |
| Local | Vite dev server | Supabase CLI local stack for schema and policy tests. Use staged GitHub test resources for real callback and sync checks. |
| Staging | Stable HTTPS deployment | Separate Supabase project and GitHub App with disposable public and private repositories and student test accounts. |
| Production | Stable HTTPS deployment | Separate Supabase project, GitHub App, secrets, and Cron schedule. |

Use the Supabase CLI’s local containers for repeatable development and database tests. Deploy the frontend as static Vite output. Use managed Supabase for data, Auth, and Edge Functions. Configure frontend history fallback and exact authentication redirect URLs in each environment.

## CI gates

1. Install using `npm ci` and a pinned Node version compatible with the lockfile.
2. Run `npm run lint` and `npm run build` in the app directory.
3. Once the database exists, boot an isolated Supabase stack, apply migrations to a fresh database, then run policy and transaction tests with test accounts and fixtures.
4. Test GitHub handlers with fixture responses for permission denial, token expiry, pagination, rate limiting, and duplicate results. Run the real installation and callback path on staging for both repository types.
5. Verify that production and staging build inputs use their own Supabase URLs. Prevent credentials from entering frontend bundles, logs, artifacts, or preview deployments.

Release verification should cover signed-in create and join, cross-workspace API isolation, revoked or expired invites, assignment to exactly one member, progress and resubmission, leader approval, and review/version conflicts. Exercise GitHub sync twice for each repository type. Verify deduplication, missing identity links, stale data after transient failure, observed permission loss and disconnection, and isolation across workspaces. Check keyboard navigation and the mobile task and invitation flows.

## Deployment

1. Build a versioned frontend artifact and preview the changes on staging.
2. Back up the production database before changes that risk data loss. Apply additive schema and policy migrations first. Keep them compatible with the currently deployed frontend and functions.
3. Deploy Edge Functions, load environment-specific secrets, and verify authorization, sync, and callback behavior. Create or update the Supabase Cron job only after the target function is ready.
4. Publish the frontend artifact atomically on the static host. Verify a direct load on a workspace route, sign-in, and end-to-end workspace behavior with a production smoke-test workspace.
5. Review logs and sync status. Run cleanup migrations in a later deploy after dependent versions are retired.

## Recovery

Roll back the frontend to the previous compatible artifact and redeploy the previous compatible Edge Functions if needed. If sync causes an incident, pause its Cron schedule while the rest of the app continues. Use a follow-up migration to repair schema or policy changes. Rehearse data restore against a separate project before relying on backups for production recovery. Record the selected provider’s backup and restore capabilities before launch.

Treat Postgres as the persistent store, and keep frontend artifacts and Edge requests stateless. Pin runtime and tool versions, manage secrets outside the repository, run migrations as versioned release tasks, and use structured platform logs with sanitized event names and identifiers. Monitor failed syncs and last successful sync age. Keep environment differences limited to URLs, credentials, allowed origins, and test data.

The current React starter already defines lint and build commands. Database CI, GitHub fixtures, staging infrastructure, and deployment automation are planned as the corresponding phases are implemented.
