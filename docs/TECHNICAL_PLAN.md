b# Capstone Tracker Technical Plan

## Release goal

Student groups can run their capstone work in private workspaces. A signed-in student creates a workspace, assigns work as its leader, and reviews each member’s progress. One GitHub repository per workspace supplies additional evidence through commits and pull requests.

The first release supports multiple independent workspaces, invite links and join codes, one assignee per task, required task updates, leader approval, and automatic GitHub sync for public and private repositories. Teacher accounts, institutional dashboards, weekly reporting deadlines, multiple repositories per workspace, and contribution scoring are outside this release.

## Architecture

| Layer | Planned implementation | Responsibility |
| --- | --- | --- |
| Web | Existing ReactJS, Vite and JavaScript scaffold | Routes, forms, task views, and workspace dashboard |
| Identity | Supabase Auth with email and password | Email verification, recovery, and application sessions |
| Data | Supabase PostgreSQL, PostgREST and Row Level Security (RLS) | Durable records, workspace-scoped reads, and transactional write rules |
| GitHub | Read-only GitHub App and Supabase Edge Functions | Verified account linking, repository authorization, and contribution ingestion |
| Scheduling | Supabase Cron | Invoke the sync worker on a schedule |
| Hosting | Static host with HTTPS and SPA fallback | Serve Vite’s `dist/` output |

React reads permitted data through Supabase and calls database functions for workflow mutations. PostgreSQL is authoritative for membership, task state, and progress history. Edge Functions handle calls that need GitHub credentials. GitHub credentials stay server-side.

## Planned project layout

```text
capstone-tracker/
  docs/
  src/
    app/                 Router, session and Supabase client
    features/
      workspaces/        List, create, join and member views
      tasks/             Assignments, updates and review
      github/            Account linking and repository settings
    components/          Shared form and layout components
  supabase/
    migrations/          Schema, constraints, policies and RPCs
    functions/           GitHub authorization and sync
```

Keep screen state local to its feature. Refresh affected workspace records after successful mutations. Show server-reported phase and freshness in the UI. Add shared components when existing screens have a common need. Group membership, invitations, tasks, progress updates, reviews, GitHub identities, repository connections, and contribution records are defined in [SYSTEM_DESIGN.md](SYSTEM_DESIGN.md).

## Delivery sequence

| Phase | Scope | Acceptance |
| --- | --- | --- |
| 0 · Prove the integrations | Configure local Supabase and staging GitHub App. Test HTTPS callbacks, installation selection, the repository-admin check, scheduled invocation, and public/private access with test repos. | A student can sign in locally. A repo admin can authorize each test repo. A GitHub collaborator without repo admin rights cannot connect a repo to a workspace. |
| 1 · Workspaces | Signup, verification, recovery, workspace creation, membership policies, links and codes. | Two groups can work independently. Repeated claims are safe. Expired and revoked invites fail. An unrelated user cannot read either group’s data via the API. |
| 2 · Assignments and review | Leader dashboard, assigned task views, progress notes and blockers, final submission and review feedback. | A leader assigns one teammate. The teammate posts a final update. The leader can return or approve it. Direct API requests obey the same rules. |
| 3 · GitHub contributions | Link member identities, connect a repository, sync activity, and show sync health. | Both test repository types work. Repeat syncs deduplicate results. Linked users see attributable activity, and a failed or revoked connection has a clear state. |
| 4 · Release preparation | Verify CI gates, navigation, screen accessibility, staging isolation, and recovery. | Core flows pass on staging with isolated test data. Deployment and incident recovery rehearsals are recorded. |

## Implementation defaults

Start with signed-in, reusable invitations that expire after seven days. Allow one active invitation per workspace. Use a single workspace leader, one connected repository per workspace, and an hourly sync covering recent activity. Treat these as implementation defaults. The GitHub source scope and the supported failure modes are defined in [SYSTEM_DESIGN.md](SYSTEM_DESIGN.md).

The exact hosting provider and retention periods for deleted accounts, audit records, and backups remain release decisions. The API is specified in [API.md](API.md). [CI_CD_ROADMAP.md](CI_CD_ROADMAP.md) covers deployment and recovery.
