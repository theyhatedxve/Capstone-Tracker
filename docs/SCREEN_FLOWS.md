# Capstone Tracker Screen Flows

## Route map

| Route | Access | Purpose and main actions |
| --- | --- | --- |
| `/sign-in` | Public | Sign in, send a password reset email, or open signup. Resume a pending invitation after authentication. |
| `/sign-up` | Public | Create an account with display name, email, and password. Show the verification step and a resend action. |
| `/auth/confirm`, `/auth/reset` | Auth callback | Complete verification or set a new password with a valid recovery session. |
| `/workspaces` | Signed in | Open a workspace, create one, or enter a join code. |
| `/join` | Public entry, signed-in claim | Show the sign-in or join action. Accept the invite in the URL fragment or use a typed code. |
| `/workspaces/:workspaceId` | Member | Dashboard for the active workspace. Show tasks and GitHub activity according to role. |
| `/workspaces/:workspaceId/tasks` | Member | Filter by status. The leader can filter by assignee and create tasks. A teammate sees their own tasks. |
| `/workspaces/:workspaceId/tasks/:taskId` | Leader or assignee | View the task and its timeline. Show edit, update, submission, or review actions according to role and state. |
| `/workspaces/:workspaceId/members` | Member | View workspace roster. The leader can generate, copy, or revoke an invitation. |
| `/workspaces/:workspaceId/github` | Member | View repository connection status and attributed activity. The leader can select a repository, connect it, or disconnect it. |
| `/account` | Signed in | View account details, link or unlink a GitHub identity, and sign out. |

`/` opens the workspace picker when signed in and sign-in otherwise. The workspace shell provides an active workspace switcher and links to the dashboard, Tasks, Members, and GitHub. Workspace routes use a generic unavailable state when the workspace does not exist or is inaccessible. Task routes apply the same rule to tasks.

## Create and join a workspace

1. A student verifies their email, signs in, and selects **Create workspace**.
2. After entering a workspace name, they land on its dashboard as leader.
3. On **Members**, the leader generates an invitation and sees both **Copy invite link** and **Copy join code** plus the expiry.
4. A teammate opens the link or enters the code. If sign-in is needed, the same-tab flow preserves the pending invite for the return. The app also accepts the join code after verification on another device.
5. The teammate confirms **Join workspace** and lands on the dashboard. Existing members can open the workspace again. Invalid, expired, or revoked invitations show a generic unavailable message and direct the teammate to ask the leader for a fresh invite.

The raw invitation appears only when generated. An active invitation shows its expiry and controls to revoke or replace it. A replacement invalidates both older sharing formats.

## Assign, report, and review

1. The leader opens **Tasks**, selects **New task**, and enters a title, description, due date, and exactly one assignee from the workspace roster. The new task starts **To do**.
2. The assignee opens the task, writes a progress update, and can add a blocker. The task detail shows each update with its actor and time.
3. The assignee selects **Submit for review** and supplies a final update. The status becomes **Ready for review**.
4. The leader opens the dashboard review queue or filters Tasks by **Ready for review**. They read the timeline and choose **Mark done** or **Return with feedback**. Approval changes the status to **Done**.
5. A returned task appears **In progress** with the feedback in its timeline. The assignee can update and submit again.

The dashboard gives leaders a review queue and a per-member view of assignments, recent updates, and blockers. Teammates see their assigned work, latest feedback, and own activity. Forms show field errors and keep entered text when a request fails. A stale edit explains that the task changed and reloads the latest state before retrying.

## Connect GitHub

1. The leader opens **GitHub**, enters the exact `owner/repository` name, and follows the GitHub App installation and authorization steps. If an administrator must approve installation, the leader can return and restart authorization once the selected repository is available to the App.
2. After authorization, the workspace GitHub screen reports the connection and shows that the first sync is pending. Failed or canceled authorization offers a restart.
3. Each teammate selects **Link GitHub account** under **Account**, completes GitHub authorization, and sees the verified handle.
4. The GitHub screen shows attributed commits and pull requests, the last complete sync time, and an empty state for members with no visible activity.
5. If a sync fails, show the last successful snapshot with a stale message. If access is lost, hide the activity and give the leader a reconnect action. If the leader disconnects, confirm that the workspace’s imported activity will be removed.

The connection screen explains that the leader sees attributed contributions for the team. An unlinked member sees a link-account prompt. A repository can be connected while some teammates have yet to link their accounts.
