# Capstone Tracker API Specification

The endpoints below are planned contracts. Supabase Auth owns user sessions, PostgREST serves authorized reads, and PostgreSQL functions own workflow writes. Edge Functions mediate GitHub authorization and syncing.

## Environment

| Variable or secret | Where it is used |
| --- | --- |
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` | Public Vite build configuration |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | Edge Functions, using server-side credentials for authorized integration work |
| `APP_ORIGIN` | Canonical frontend origin for invitation links and OAuth return destinations |
| `GITHUB_APP_ID`, `GITHUB_APP_CLIENT_ID` | GitHub App and user authorization |
| `GITHUB_APP_CLIENT_SECRET`, `GITHUB_APP_PRIVATE_KEY` | Server-only GitHub App credentials |
| `GITHUB_SYNC_SECRET` | Vault and Edge Functions for authenticating the scheduler request |

Use the GitHub callback URL registered for each environment. Use the Supabase access token for browser requests to protected endpoints and verify the caller’s role server-side. Authenticate GitHub callbacks with a short-lived, single-use authorization state. Authenticate the scheduler independently with its shared secret.

## Auth, workspace, and task endpoints

| Method and path | Access | Purpose and write effects | Planned owner |
| --- | --- | --- | --- |
| `POST /auth/v1/signup` | Public | Create account and send verification. Create a profile through a signup trigger. | Supabase Auth |
| `POST /auth/v1/token?grant_type=password` | Public | Start an email and password session. | Supabase Auth |
| `POST /auth/v1/recover` | Public | Send a password recovery link. | Supabase Auth |
| `GET /rest/v1/workspaces` | Workspace member | List workspaces the caller can access. Filter by ID for a single workspace. | RLS in `supabase/migrations/` |
| `GET /rest/v1/workspace_members` | Workspace member | Read a workspace roster with workspace-shared profile names. | RLS in `supabase/migrations/` |
| `POST /rest/v1/rpc/create_workspace` | Signed-in user | Insert the workspace and the caller’s leader membership in one transaction. Accept a workspace name. Return its ID. | RPC in `supabase/migrations/` |
| `POST /rest/v1/rpc/read_invitation_status` | Leader | Return whether an invitation is active and when it expires. | RPC in `supabase/migrations/` |
| `POST /rest/v1/rpc/issue_invitation` | Leader | Rotate the active invitation. Return its code and expiry once. The app builds `/join#invite=<code>` on the frontend origin. | RPC in `supabase/migrations/` |
| `POST /rest/v1/rpc/revoke_invitation` | Leader | Revoke the active invitation. Repeated calls succeed without additional side effects. | RPC in `supabase/migrations/` |
| `POST /rest/v1/rpc/claim_invitation` | Signed-in user | Take a code, apply the account-level limit, and ensure membership on success. Return the workspace ID or a typed unavailable or rate-limit result. | RPC in `supabase/migrations/` |
| `GET /rest/v1/tasks` | Leader or assignee | Read permitted tasks. Filter by workspace, status, and optionally assignee. | RLS in `supabase/migrations/` |
| `GET /rest/v1/task_updates`, `GET /rest/v1/task_reviews` | Leader or assignee | Read the authorized task history. Scope by workspace and task ID. | RLS in `supabase/migrations/` |
| `POST /rest/v1/rpc/create_task` | Leader | Insert a To do task for one workspace member. Accept title, description, due date and assignee. Return the new task ID and version. | RPC in `supabase/migrations/` |
| `POST /rest/v1/rpc/update_task` | Leader | Update task details and eligible assignment. Increment version. | RPC in `supabase/migrations/` |
| `POST /rest/v1/rpc/post_task_update` | Assignee | Append a progress note with optional blocker. Move a To do task to In progress and increment version. | RPC in `supabase/migrations/` |
| `POST /rest/v1/rpc/submit_task_review` | Assignee | Append the final update, enter Ready for review, and increment version atomically. | RPC in `supabase/migrations/` |
| `POST /rest/v1/rpc/review_task` | Leader | Accept `approve` or `return`. Return requires feedback. Append review, update status and increment version atomically. | RPC in `supabase/migrations/` |

Use the Supabase Auth SDK for verification, callback handling, password reset, token renewal and sign-out. Workspace-scoped RPCs accept a workspace ID. Task mutations on existing records accept workspace ID, task ID, and expected version. A successful mutation returns the saved task or its ID, state and version. Require a new read before resubmitting after a version conflict. Include pagination on task, timeline, and contribution lists. Use strings for numeric GitHub identifiers when sending them to the browser.

## GitHub endpoints

| Method and path | Access | Purpose and write effects | Planned owner |
| --- | --- | --- | --- |
| `POST /functions/v1/github-authorize` | Signed-in user for `link_identity`, leader for `connect_repository` | Save expiring authorization state. Repository connection requests also include workspace ID and exact repository name. Return a GitHub authorization URL. | `supabase/functions/github-authorize/` |
| `GET /functions/v1/github-callback` | GitHub redirect with valid state | Consume authorization state, then exchange the code. Save a verified identity or verify repository administration, current workspace leadership and App access before recording the connection. Redirect to the configured frontend with an outcome code. | `supabase/functions/github-callback/` |
| `POST /rest/v1/rpc/unlink_github_identity` | Signed-in user | Remove the caller’s identity mapping. Imported observations stay in the repository records and lose their member attribution until an eligible account links again. | RPC in `supabase/migrations/` |
| `POST /rest/v1/rpc/read_github_activity` | Workspace member | Return connection health and a page of attributed activity. Leader may filter by member. Teammates receive their own activity. | RPC in `supabase/migrations/` |
| `POST /rest/v1/rpc/disconnect_github_repository` | Leader | Delete the selected connection and imported activity. Other workspaces’ connections are unaffected. | RPC in `supabase/migrations/` |
| `POST /functions/v1/github-sync` | Authenticated scheduler | Claim due connections, verify App access, fetch commits and PRs, upsert results, then update connection state and freshness. | `supabase/functions/github-sync/` |

Repository connection creates a new row and schedules its first sync. Replacing a repository requires disconnecting the current one. A renewed authorization may replace an `access_lost` record atomically. Bind the OAuth state to its initiating user and purpose. Use a configured return destination from an allowlist. A callback may save credentials-derived metadata only after rechecking that the initiating account still has the required access.

Use stable error codes for invalid fields, unavailable records, stale writes, duplicate GitHub identity, GitHub authorization failure, and upstream rate limits. Hide the distinction between missing and inaccessible workspace records. Keep private repository information, task text, raw codes, and tokens out of logs. Allow the GitHub callback and scheduler routes to use their own authentication paths without relaxing the protected browser endpoint.
