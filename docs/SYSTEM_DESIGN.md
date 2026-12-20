# Capstone Tracker System Design

## Student workflow

The planning baseline assumes students use chat to coordinate work and GitHub to review code. Capstone Tracker gives each group one place to see who owns each task, what members report, which tasks need review, and what activity GitHub attributes to each member.

The leader creates a workspace and shares its invitation. Teammates join after sign-in. The leader assigns tasks and due dates. Assignees post updates about completed work, next steps, or blockers. The assignee submits a final update for the leader to approve or return with feedback.

## Access and workflow rules

| Action | Leader | Teammate |
| --- | --- | --- |
| View workspace name and roster | Yes | Yes |
| Share or revoke an invitation | Yes | — |
| See tasks, notes, reviews, and contribution activity | Across the workspace | Own assigned tasks and own attributed activity |
| Create, change details, or assign a task | Yes | — |
| Post an update or submit for review | When assigned to the task | When assigned to the task |
| Approve or return a submission | Yes | — |
| Connect or disconnect the repository | Yes | — |
| Link a personal GitHub identity | Own identity | Own identity |

The leader can assign themselves work. To preserve the review requirement with one leader, the leader explicitly approves their own submitted tasks through the same review action. Review and progress records keep the actual actor.

| Current status | Action | Next status |
| --- | --- | --- |
| To do | Assignee posts the first update | In progress |
| In progress | Assignee posts another update | In progress |
| To do or In progress | Assignee submits a final update | Ready for review |
| Ready for review | Leader returns the task with feedback | In progress |
| Ready for review | Leader approves the task | Done |

Updates require a nonempty note. A final update and the status change commit together. A return requires nonempty feedback. Ready for review and Done tasks are read-only except for the named review actions. Treat a task’s date as a calendar date. Before release, choose and document the date basis for any overdue indicator.

The leader may reassign an unsubmitted task only before its first update. After updates exist, the task keeps its assignee and history. This is a first-release assumption that avoids transferring private task history to a new assignee.

## Proposed PostgreSQL schema

Application timestamps use `timestamptz` and identifiers use `uuid` unless specified. `workspace_id` is required on workspace-owned records. Primary keys, required fields and foreign keys are enforced in PostgreSQL. Auth user IDs refer to `auth.users.id`.

| Relation | Fields and constraints |
| --- | --- |
| `profiles` | `id uuid PK/FK → auth.users`, `display_name text`. Create a profile on signup. Keep emails in Auth. |
| `workspaces` | `id PK`, `name text`, `leader_user_id uuid`, `created_at`. Deferred composite FK `(id, leader_user_id) → workspace_members(workspace_id, user_id)`. |
| `workspace_members` | `workspace_id FK → workspaces`, `user_id FK → profiles`, `joined_at`, PK `(workspace_id, user_id)`. The workspace row identifies the leader. |
| `workspace_invitations` | `id PK`, `workspace_id FK → workspaces`, `created_by uuid FK → profiles`, `secret_digest text UNIQUE`, `created_at`, `expires_at`, `revoked_at` nullable. Partial unique index on `workspace_id` where `revoked_at IS NULL`. Issuing a replacement revokes the current row, including an expired one. |
| `invite_claim_limits` | `user_id uuid PK/FK → profiles`, `window_start timestamptz`, `attempt_count integer`. Store only the account’s current rate-limit window. |
| `tasks` | `id PK`, `workspace_id FK → workspaces`, `assignee_user_id uuid`, `title text`, `description text`, `due_on date`, `status task_status`, `version integer`, `created_at`, `updated_at`. Unique `(workspace_id, id)` and composite FK `(workspace_id, assignee_user_id) → workspace_members`. |
| `task_updates` | `id PK`, `workspace_id`, `task_id`, `author_user_id uuid FK → profiles`, `kind task_update_kind`, `note text`, `blocker text` nullable, `created_at`. Composite FK `(workspace_id, task_id) → tasks`. |
| `task_reviews` | `id PK`, `workspace_id`, `task_id`, `reviewer_user_id uuid FK → profiles`, `decision task_review_decision`, `feedback text` nullable, `created_at`. Composite FK `(workspace_id, task_id) → tasks`. |
| `github_identities` | `user_id uuid PK/FK → profiles`, `github_user_id bigint UNIQUE`, `github_login text`, `linked_at`. OAuth verifies ownership. |
| `github_repositories` | `id PK`, `workspace_id UNIQUE FK → workspaces`, `github_repository_id bigint`, `installation_id bigint`, `owner text`, `name text`, `status github_sync_status`, `connected_by uuid FK → profiles`, `connected_at`, nullable `last_synced_at` and `lease_until`, `next_sync_at`. Each connection gets a new ID. |
| `github_contributions` | `repository_id FK → github_repositories ON DELETE CASCADE`, `kind github_contribution_kind`, `external_id text`, `github_user_id bigint`, `occurred_at`. PK `(repository_id, kind, external_id)`. Store commit SHA or PR number as the external ID. |
| `github_authorization_requests` | `state_digest text PK`, `user_id uuid FK → profiles`, `purpose text`, nullable `workspace_id FK → workspaces`, requested `repository_full_name text` when connecting, `expires_at`. Consume the state once. |

Enum values are `todo`, `in_progress`, `ready_for_review`, `done` for tasks, `progress` and `submission` for update kind, `approve` and `return` for reviews, `connected`, `sync_error`, `access_lost` for sync status, and `commit` and `pull_request` for contribution kind.

Add indexes on memberships by `user_id`, tasks by `(workspace_id, assignee_user_id, status)` and `(workspace_id, status, due_on)`, updates and reviews by `(workspace_id, task_id, created_at)`, repositories by `next_sync_at`, and contributions by `(repository_id, github_user_id, occurred_at)`.

## Isolation and consistency

- Require a verified user session for workspace operations. Apply RLS on exposed tables and permission checks inside RPCs. Block direct browser writes to workflow records. Use role and membership checks from database rows on every protected operation.
- Scope profile and activity reads to the target workspace. Derive contribution visibility by joining the repository, the verified GitHub identity, the workspace membership, and the viewer’s role. Use a narrowly scoped read RPC. Keep raw invitations, rate limits, OAuth state, installation details, and raw contributions out of the browser.
- Use transactional RPCs for workspace creation, invitation rotation, task mutations, and task review. Serialize invitation rotation and claims on the workspace row. Lock a task row and check its expected version before each mutation. A stale form reloads the current status before retrying.
- A single high-entropy invitation secret backs the link and the typed code. Store only its digest and show the raw values when generated. Return a generic unavailable result for invalid, expired, or revoked credentials. Rate-limit authenticated claims per account. Persist failed attempts before returning a failure response. Membership insertion is idempotent.
- Keep progress and review history append-only. Keep roles independent across workspaces. Restrict any privileged SQL function to its minimum grants and a fixed search path.
- Start with bounded inputs at both the form and write boundary. Allow up to 120 characters for workspace names and task titles, 80 for display names, and 4,000 for task descriptions, notes, blockers, and review feedback. Treat a note containing only whitespace as empty.

## GitHub connection and synchronization

Use a GitHub App with read-only Contents and Pull requests access plus Metadata. A leader with repository admin rights selects the capstone repository. A repo or organization administrator may need to approve the GitHub App installation. Before saving the connection, verify repository-admin access and the App’s access to the same repository via GitHub. Phase 0 must confirm the exact responses for personal and organization-owned repositories. The workspace settings explain which metadata becomes visible inside the workspace.

GitHub authorizes account linking with user authorization. Store the verified numeric GitHub account ID. A handle can change, and author email or free-form commit author text is insufficient for attribution. Discard the OAuth access token after the immediate verification. Use installation access for scheduled sync.

Begin with a rolling 30-day scan of GitHub-attributed commits on the default branch and recently updated pull requests, including closed ones. Attribute a pull request to its author. Display commit and PR activity as separate lists or counts. Use the commit timestamp and PR creation time for displayed activity. Keep successfully imported records as observed history for the connected repository. Skip commits without a resolvable GitHub account. Unlinked identities remain hidden until a matching teammate links an account. Reuse GitHub URLs derived from the stored repository path and record identifiers.

Run hourly under a per-repository lease. Paginate within the scan window and upsert by repository, kind, and external ID. Bound each invocation, respect rate-limit reset times, and defer excess work. Phase 0 establishes a supported activity volume within the platform’s runtime limits. Mark a connection fresh after a complete scan. Publish results only while the connection ID and lease are still current.

Preserve the last successful snapshot and show a stale indicator on transient failures. After a confirmed loss of repository access, hide and delete that repository’s contribution records and mark the connection `access_lost`. Discovery occurs on the next scheduled verification. A manual disconnect deletes the connection and its activity immediately. A workspace stores one connection at a time. Reconnecting a repository requires a new authorization.
