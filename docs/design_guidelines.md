# Capstone Tracker Design Guidelines

## Interface priorities

Give the leader one clear review queue and give each teammate a clear view of their assigned work. Use the same task status, due date, and assignee presentation on the dashboard, task list, and task detail. Keep progress notes and GitHub activity visible as distinct sources of information. Use plain labels such as **Post update**, **Submit for review**, **Mark done**, and **Return with feedback**.

## Tokens

| Token | Value | Use |
| --- | --- | --- |
| Canvas | `#F8FAFC` | App background |
| Surface | `#FFFFFF` | Forms, panels, dialogs |
| Text | `#0F172A` | Headings and body |
| Secondary text | `#475569` | Metadata and helper text |
| Border | `#CBD5E1` | Decorative dividers |
| Control border | `#64748B` | Inputs and interactive outlines where needed |
| Action and focus | `#1D4ED8` | Primary action and focus indicator |
| Success | `#166534` on `#DCFCE7` | Done or successful outcome |
| Attention | `#92400E` on `#FEF3C7` | Ready for review and stale states |
| Error | `#991B1B` on `#FEE2E2` | Error or unavailable state |

Use a system sans-serif stack with a 16 px body size, 14 px supporting text, and 24–32 px page headings. Use 1.5 line height for body copy. Use 4, 8, 12, 16, 24, 32, and 48 px spacing. Use 8 px radius for controls and 12 px for panels. Use borders for in-page separation and a subtle shadow such as `0 8px 24px rgb(15 23 42 / 0.12)` for dialogs and menus.

## Responsive layout

- Below 768 px, use a single-column layout. Put task filters above the list and show task metadata as stacked labels. Keep the current workspace and navigation easy to reach.
- At 768 px and up, use two columns where related content fits, such as task detail and its timeline. Keep the reading order logical when columns stack.
- At 1024 px and up, use persistent workspace navigation if space allows. Let the dashboard display the review queue and team summary side by side. Cap the width of long notes for readability.
- Check narrow screens and 200% zoom. Wrap long workspace names and notes. Truncate visible commit IDs when necessary and provide the full value through an accessible link name or detail view.

## Reusable controls

| Component | Behavior |
| --- | --- |
| Workspace switcher | Names the active workspace and supports keyboard navigation. |
| Task list item | Shows title, status, due date, and assignee where relevant. Opens the task from a labeled link. |
| Status badge | Uses text for To do, In progress, Ready for review, and Done. Color is supplementary. |
| Progress timeline | Shows actor, event type, time, note, blocker, and feedback as applicable. |
| Form field | Has a visible label and field-level error connected to the input. |
| Review dialog | Explains the action. Requires feedback for a return and restores focus on close. |
| Invite share panel | Shows link and code separately with labeled copy controls and copy feedback. |
| GitHub activity list | Groups commits and pull requests, with last successful sync and a visible stale or disconnected state. |

## Accessibility and feedback

Target WCAG 2.2 AA. Support keyboard-only use, visible focus, semantic landmarks, and text contrast. Make mobile controls at least 44 × 44 CSS px where practical. Keep focus in a modal and return it to the opener. Announce async success and failure without moving focus unless a new page loads or an error summary needs attention. Respect reduced-motion preferences.

Distinguish loading, empty, unavailable, and stale states. Keep previously loaded content visible during a background refresh when the viewer still has access. Use human-readable error text and give users a way to resume common actions such as retrying a connection, entering a fresh invite, or reloading a changed task.
