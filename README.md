# Capstone Tracker

Capstone Tracker is a private web workspace for student capstone teams to coordinate tasks, track append-only progress updates and blockers, review completed work, and view verified read-only GitHub activity.

Developed by **Dave Tagadiad** ([@theyhatedxve](https://github.com/theyhatedxve)).

---

## What It Solves

Student group projects often scatter task status across chat apps, spreadsheets, and commit logs. Capstone Tracker brings everything into one structured workspace where:

- **Leaders** assign tasks, track blockers, review submissions from a single queue, manage team invitations, and connect the team's GitHub repository.
- **Teammates** see their assigned tasks, post dated progress updates (with optional blockers), submit finished work for review, and link their own GitHub account for verified attribution.
- **GitHub activity stays distinct from progress notes** — commits and pull requests are synced read-only via a GitHub App and attributed only by verified numeric GitHub account ID.

---

## How the Website Works

1. **Sign up & Sign in**
   - Create an account with your student email, display name, and password, or sign in to an existing account.
   - Supports email verification, password reset links, and resuming a pending workspace invite right after signing in.
2. **Create or Join a Workspace**
   - After signing in, you land on the **Workspaces** home screen.
   - Create a new workspace (you become the **Leader**; capped at 2 owned workspaces per user, with the option to delete an owned workspace to free a slot) or join a team's workspace using an invite link or join code.
3. **Manage Tasks & Progress**
   - Leaders create tasks with a title, description, assignee, and due date.
   - Tasks move through a clear status workflow: `To do` → `In progress` → `Ready for review` → `Done`.
   - Assignees post append-only progress updates and flag blockers directly on the task detail timeline.
4. **Explicit Leader Review**
   - When a task is submitted as **Ready for review**, it appears in the leader's **Dashboard** review queue.
   - Leaders explicitly choose **Mark done** or **Return with feedback** (requiring a note so the assignee knows what to update before resubmitting).
5. **Verified GitHub Activity**
   - Each teammate can link their personal GitHub account under **Account**.
   - Leaders can authorize a single read-only GitHub repository per workspace under **GitHub** to display commits and pull requests alongside workspace progress.
   - Connection health states (`Not connected`, `Connected`, `Sync stale`, `Access lost`) are surfaced clearly.
6. **Account Management**
   - Update your display name, request an email change, send a password reset email, link/unlink your GitHub account, or sign out.

---

## Screens & Routes

| Route | Purpose |
| --- | --- |
| `/sign-in` | Split hero + sign-in screen (with looping ambient background) |
| `/sign-up` | Create a student account |
| `/sign-up/verify` | Confirmation prompt after sign-up |
| `/auth/reset` | Request or finish a password reset |
| `/auth/confirm` | Auth confirmation callback |
| `/join` | Join a workspace via invite link or code |
| `/workspaces` | Signed-in home screen to open, create, join, or delete workspaces |
| `/workspaces/:id` | Workspace dashboard (review queue, in-progress tasks, team summary, GitHub status) |
| `/workspaces/:id/tasks` | Filterable task table with status pills and assignee filter |
| `/workspaces/:id/tasks/:taskId` | Task detail view, update/blocker timeline, and leader review controls |
| `/workspaces/:id/members` | Team roster and leader invitation code management |
| `/workspaces/:id/github` | Repository connection, setup guide, commits, and pull requests |
| `/account` | Profile, email, password reset, GitHub identity link, sign out, and About card |

---

## Tech Stack

- **Frontend:** React 19, Vite 8, custom CSS design system (`tokens.css`, `motion.css`, `authMotion.css`, `skeleton.css`)
- **Backend / Data:** Supabase (Auth, PostgREST, PostgreSQL RPC functions, Row Level Security, Edge Functions for GitHub OAuth & sync)
- **Linting:** Oxlint

---

## Project Structure

```text
capstone-tracker/
├── src/
│   ├── app/          # Client router and session context
│   ├── components/   # Reusable UI (Button, Dialogs, LoadingSkeleton, WorkspaceShell, AppFooter)
│   ├── data/         # Supabase client, auth, workspace, task, and GitHub data helpers
│   ├── pages/        # Screen-level components (SignIn, Workspaces, Dashboard, Tasks, Account, etc.)
│   └── styles/       # Design tokens, layout styles, tactile motion, auth animations, and skeletons
├── supabase/
│   └── migrations/
│       ├── 0001_phase1_workspaces.sql
│       ├── 0002_phase2_tasks.sql
│       ├── 0003_phase3_github.sql
│       └── 0004_workspace_limit_and_delete.sql
└── docs/             # Architecture, API contracts, screen flows, and roadmaps
```

---

## Running Locally

1. **Install dependencies** (from `capstone-tracker/`):

   ```bash
   npm install
   ```

2. **Configure environment variables:**

   Copy `.env.example` to `.env.local` and add your Supabase credentials:

   ```env
   VITE_SUPABASE_URL=http://127.0.0.1:54321
   VITE_SUPABASE_PUBLISHABLE_KEY=your-publishable-key
   ```

   *(Optional: set `VITE_GITHUB_APP_INSTALL_URL` to override the GitHub App install link. Server-side secrets such as `SUPABASE_SERVICE_ROLE_KEY`, `GITHUB_APP_PRIVATE_KEY`, and `GITHUB_SYNC_SECRET` belong in Edge Function secrets — never prefix them with `VITE_`.)*

   If Supabase credentials are omitted, preview rows are shown for local UI review.

3. **Start the dev server:**

   ```bash
   npm run dev
   ```

4. **Build and lint:**

   ```bash
   npm run build
   npm run lint
   ```

---

## UI & Accessibility Notes

- **Tactile controls & motion:** Pure-CSS hover lift, press detent, primary button sheen sweep, tap pulse, native `<dialog>` transitions, and a subtle looping ambient background on auth screens.
- **Loading skeletons:** Layout-matched shimmer placeholders across Workspaces, Dashboard, Tasks, Task Detail, Members, and GitHub while data loads.
- **Reduced motion:** All animations and shimmer loops respect `prefers-reduced-motion: reduce`.

---

## Developer

**Dave Tagadiad**
GitHub: [https://github.com/theyhatedxve](https://github.com/theyhatedxve)
