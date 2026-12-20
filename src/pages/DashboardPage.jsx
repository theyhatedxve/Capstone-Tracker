import { useState } from 'react'
import { useSession } from '../app/useSession.js'
import { Button } from '../components/Button.jsx'
import { NewTaskDialog } from '../components/NewTaskDialog.jsx'
import { StatusBadge } from '../components/StatusBadge.jsx'
import { WorkspaceShell } from '../components/WorkspaceShell.jsx'
import { PREVIEW_MEMBERS, PREVIEW_TASKS, PREVIEW_WORKSPACE } from '../data/previewData.js'

const AVATAR_TONES = {
  blue: '',
  indigo: 'avatar-indigo',
  green: 'avatar-green',
  amber: 'avatar-amber',
}

export function DashboardPage({ workspaceId }) {
  const { displayName, navigate } = useSession()
  const [tasks, setTasks] = useState(PREVIEW_TASKS)
  const [newTaskOpen, setNewTaskOpen] = useState(false)

  const reviewQueue = tasks.filter((t) => t.status === 'ready_for_review')
  const recentUpdates = tasks.filter((t) => t.status === 'in_progress')

  function handleCreateTask({ title, description, assigneeId, dueOn }) {
    const member = PREVIEW_MEMBERS.find((m) => m.id === assigneeId) || PREVIEW_MEMBERS[0]
    setTasks((prev) => [
      {
        id: `task-${Date.now()}`,
        title,
        description,
        status: 'todo',
        assigneeId: member.id,
        assigneeName: member.name,
        assigneeInitials: member.initials,
        dueOn,
        dueLabel: dueOn,
        version: 1,
        timeline: [],
      },
      ...prev,
    ])
  }

  return (
    <WorkspaceShell
      workspaceId={workspaceId}
      workspaceName={PREVIEW_WORKSPACE.name}
      roleLabel="Leader"
      activeSection="dashboard"
      displayName={displayName || 'Maya Santos'}
      onNavigate={navigate}
    >
      <div className="app-header">
        <div className="page-heading-group">
          <h1 className="page-title">Dashboard</h1>
          <p className="page-subtitle tabular-nums">
            {PREVIEW_WORKSPACE.name} · {reviewQueue.length} tasks ready for your review
          </p>
        </div>
        <div className="app-header-actions">
          <Button variant="secondary" onClick={() => navigate(`/workspaces/${workspaceId}/members`)}>
            Invite member
          </Button>
          <Button onClick={() => setNewTaskOpen(true)}>New task</Button>
        </div>
      </div>

      <div className="dash-grid">
        <div className="dash-stack">
          <section className="panel" aria-label="Review queue">
            <div className="panel-header">
              <h2 className="panel-title">Review queue</h2>
              <button
                type="button"
                className="link-button"
                onClick={() => navigate(`/workspaces/${workspaceId}/tasks`)}
              >
                View all in Tasks →
              </button>
            </div>
            {reviewQueue.length === 0 ? (
              <div className="list-row">
                <p className="panel-description">No tasks are waiting for review.</p>
              </div>
            ) : (
              reviewQueue.map((task) => (
                <div key={task.id} className="list-row">
                  <div className="list-row-top">
                    <div className="list-row-title-group">
                      <a
                        href={`/workspaces/${workspaceId}/tasks/${task.id}`}
                        className="task-title-link"
                        onClick={(e) => {
                          e.preventDefault()
                          navigate(`/workspaces/${workspaceId}/tasks/${task.id}`)
                        }}
                      >
                        {task.title}
                      </a>
                      <StatusBadge tone="ready_for_review">
                        <span className="badge-with-dot" style={{ display: 'inline-flex', alignItems: 'center' }}>
                          <span className="status-dot" aria-hidden="true" /> Ready for review
                        </span>
                      </StatusBadge>
                    </div>
                    <button
                      type="button"
                      className="link-button"
                      onClick={() => navigate(`/workspaces/${workspaceId}/tasks/${task.id}`)}
                    >
                      Review
                    </button>
                  </div>
                  <p className="panel-description">{task.latestSummary}</p>
                  <p className="field-helper">{task.assigneeName} · Due {task.dueLabel}</p>
                </div>
              ))
            )}
          </section>

          <section className="panel" aria-label="Recent progress updates">
            <div className="panel-header">
              <h2 className="panel-title">Recent progress updates</h2>
              <span className="panel-meta">Reported by teammates</span>
            </div>
            {recentUpdates.map((task) => (
              <div key={task.id} className="list-row">
                <div className="list-row-top">
                  <a
                    href={`/workspaces/${workspaceId}/tasks/${task.id}`}
                    className="task-title-link"
                    onClick={(e) => {
                      e.preventDefault()
                      navigate(`/workspaces/${workspaceId}/tasks/${task.id}`)
                    }}
                  >
                    {task.assigneeName} · {task.title}
                  </a>
                  <span className="panel-meta">{task.dueLabel}</span>
                </div>
                <p className="panel-description">{task.latestSummary}</p>
                {task.blocker ? <p className="blocker-line">Blocker: {task.blocker}</p> : null}
              </div>
            ))}
          </section>
        </div>

        <div className="dash-stack">
          <section className="panel" aria-label="Team summary">
            <div className="panel-header panel-header-compact">
              <h2 className="panel-title">Team summary</h2>
              <span className="panel-meta tabular-nums">{PREVIEW_MEMBERS.length} members</span>
            </div>
            {PREVIEW_MEMBERS.map((member) => (
              <div key={member.id} className="list-row list-row-inline" style={{ padding: '12px 20px' }}>
                <div className="assignee-cell" style={{ gap: 12 }}>
                  <span className={`avatar ${AVATAR_TONES[member.tone] || ''}`} aria-hidden="true">
                    {member.initials}
                  </span>
                  <div className="workspace-meta" style={{ gap: 2 }}>
                    <span className="workspace-name" style={{ fontSize: 14 }}>{member.name}</span>
                    <span className="field-helper">{member.summary}</span>
                  </div>
                </div>
              </div>
            ))}
          </section>

          <section className="panel panel-padded" aria-label="GitHub activity summary">
            <div className="list-row-top">
              <h2 className="panel-title">GitHub activity</h2>
              <StatusBadge tone="done">
                <span className="badge-with-dot" style={{ display: 'inline-flex', alignItems: 'center' }}>
                  <span className="status-dot" aria-hidden="true" /> Connected
                </span>
              </StatusBadge>
            </div>
            <p className="workspace-name" style={{ fontSize: 14 }}>{PREVIEW_WORKSPACE.githubRepo}</p>
            <p className="field-helper">
              Last successful sync: {PREVIEW_WORKSPACE.githubLastSync}
              <br />
              {PREVIEW_WORKSPACE.githubCounts}
            </p>
            <div>
              <button
                type="button"
                className="link-button"
                onClick={() => navigate(`/workspaces/${workspaceId}/github`)}
              >
                Open GitHub activity →
              </button>
            </div>
          </section>
        </div>
      </div>

      <NewTaskDialog
        open={newTaskOpen}
        members={PREVIEW_MEMBERS}
        onClose={() => setNewTaskOpen(false)}
        onCreate={handleCreateTask}
      />
    </WorkspaceShell>
  )
}
