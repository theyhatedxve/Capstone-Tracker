import { useState } from 'react'
import { useSession } from '../app/useSession.js'
import { Button } from '../components/Button.jsx'
import { NoticeBanner } from '../components/NoticeBanner.jsx'
import { ReturnFeedbackDialog } from '../components/ReturnFeedbackDialog.jsx'
import { StatusBadge } from '../components/StatusBadge.jsx'
import { WorkspaceShell } from '../components/WorkspaceShell.jsx'
import { PREVIEW_TASKS, PREVIEW_WORKSPACE, STATUS_LABELS } from '../data/previewData.js'

function kindTone(kind) {
  if (kind === 'submission') return 'ready_for_review'
  if (kind === 'progress') return 'in_progress'
  if (kind === 'approved') return 'done'
  if (kind === 'returned') return 'access_lost'
  return 'todo'
}

export function TaskDetailPage({ workspaceId, taskId }) {
  const { displayName, navigate } = useSession()
  const initialTask = PREVIEW_TASKS.find((t) => t.id === taskId) || PREVIEW_TASKS[0]
  const [task, setTask] = useState(initialTask)
  const [returnOpen, setReturnOpen] = useState(false)
  const [note, setNote] = useState('')
  const [blocker, setBlocker] = useState('')
  const [feedback, setFeedback] = useState(null)

  function handleApprove() {
    setTask((prev) => ({
      ...prev,
      status: 'done',
      version: prev.version + 1,
      timeline: [
        {
          id: `rev-${Date.now()}`,
          actor: displayName || 'Maya Santos',
          initials: 'MS',
          kind: 'approved',
          kindLabel: 'Approved',
          at: 'Just now',
          note: 'Marked task done after reviewing final update.',
        },
        ...prev.timeline,
      ],
    }))
    setFeedback({ tone: 'success', text: 'Task approved and marked Done.' })
  }

  function handleReturn(returnText) {
    setTask((prev) => ({
      ...prev,
      status: 'in_progress',
      version: prev.version + 1,
      timeline: [
        {
          id: `ret-${Date.now()}`,
          actor: displayName || 'Maya Santos',
          initials: 'MS',
          kind: 'returned',
          kindLabel: 'Returned with feedback',
          at: 'Just now',
          note: returnText,
        },
        ...prev.timeline,
      ],
    }))
    setFeedback({ tone: 'attention', text: 'Task returned to In progress with your feedback.' })
  }

  function handlePostUpdate(asSubmission) {
    if (!note.trim()) {
      setFeedback({ tone: 'error', text: 'Write a progress note before posting.' })
      return
    }
    setTask((prev) => ({
      ...prev,
      status: asSubmission ? 'ready_for_review' : 'in_progress',
      version: prev.version + 1,
      timeline: [
        {
          id: `upd-${Date.now()}`,
          actor: displayName || prev.assigneeName,
          initials: prev.assigneeInitials,
          kind: asSubmission ? 'submission' : 'progress',
          kindLabel: asSubmission ? 'Submitted for review' : 'Progress update',
          at: 'Just now',
          note: note.trim(),
          blocker: !asSubmission && blocker.trim() ? blocker.trim() : undefined,
        },
        ...prev.timeline,
      ],
    }))
    setNote('')
    setBlocker('')
    setFeedback({
      tone: 'success',
      text: asSubmission ? 'Submitted for leader review.' : 'Progress update posted.',
    })
  }

  return (
    <WorkspaceShell
      workspaceId={workspaceId}
      workspaceName={PREVIEW_WORKSPACE.name}
      roleLabel="Leader"
      activeSection="tasks"
      displayName={displayName || 'Maya Santos'}
      onNavigate={navigate}
    >
      <div>
        <a
          href={`/workspaces/${workspaceId}/tasks`}
          className="back-link"
          onClick={(e) => {
            e.preventDefault()
            navigate(`/workspaces/${workspaceId}/tasks`)
          }}
        >
          ← Back to Tasks
        </a>
      </div>

      <div className="app-header">
        <div className="page-heading-group">
          <div className="list-row-title-group">
            <h1 className="page-title">{task.title}</h1>
            <StatusBadge tone={task.status}>{STATUS_LABELS[task.status]}</StatusBadge>
          </div>
          <p className="field-helper tabular-nums">
            Assigned to {task.assigneeName} · Due {task.dueLabel} · Version {task.version}
          </p>
        </div>
        {task.status === 'ready_for_review' ? (
          <div className="app-header-actions">
            <Button variant="secondary" onClick={() => setReturnOpen(true)}>
              Return with feedback
            </Button>
            <Button variant="success" onClick={handleApprove}>
              Mark done
            </Button>
          </div>
        ) : null}
      </div>

      {feedback ? <NoticeBanner tone={feedback.tone}>{feedback.text}</NoticeBanner> : null}

      <div className="detail-grid">
        <div className="dash-stack">
          <section className="panel panel-padded">
            <h2 className="panel-title">Task description</h2>
            <p className="panel-description" style={{ color: 'var(--color-text-body-muted)', lineHeight: '23px' }}>
              {task.description}
            </p>
            <p className="field-helper">
              Reassignment locked after the first progress update to preserve task history.
            </p>
          </section>

          {task.status === 'ready_for_review' ? (
            <section className="readonly-banner" aria-label="Review status">
              <h2 className="readonly-banner-title">Ready for your review</h2>
              <p className="readonly-banner-body">
                This task is read-only while awaiting review. Read {task.assigneeName}&apos;s final
                update in the timeline, then Mark done or Return with feedback.
              </p>
            </section>
          ) : null}

          {task.status === 'todo' || task.status === 'in_progress' ? (
            <section className="panel panel-padded" aria-label="Post update">
              <h2 className="panel-title">Post update</h2>
              <div className="field">
                <label className="field-label" htmlFor="task-note">Progress note</label>
                <textarea
                  id="task-note"
                  className="field-input field-textarea"
                  maxLength={4000}
                  placeholder="Share completed work and next steps."
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
              </div>
              <div className="field">
                <label className="field-label" htmlFor="task-blocker">Blocker (optional)</label>
                <input
                  id="task-blocker"
                  type="text"
                  className="field-input"
                  maxLength={4000}
                  placeholder="Note anything blocking progress."
                  value={blocker}
                  onChange={(e) => setBlocker(e.target.value)}
                />
              </div>
              <div className="app-header-actions">
                <Button variant="secondary" onClick={() => handlePostUpdate(false)}>
                  Post update
                </Button>
                <Button onClick={() => handlePostUpdate(true)}>
                  Submit for review
                </Button>
              </div>
            </section>
          ) : null}
        </div>

        <section className="panel" aria-label="Progress timeline">
          <div className="panel-header">
            <h2 className="panel-title">Progress timeline</h2>
            <span className="panel-meta tabular-nums">{task.timeline.length} entries · append-only</span>
          </div>
          {task.timeline.length === 0 ? (
            <div className="list-row">
              <p className="panel-description">No updates yet. Post the first update to move this task to In progress.</p>
            </div>
          ) : (
            task.timeline.map((entry) => (
              <div key={entry.id} className="list-row">
                <div className="list-row-top">
                  <div className="assignee-cell">
                    <span className="avatar avatar-xs" aria-hidden="true">{entry.initials}</span>
                    <span className="workspace-name" style={{ fontSize: 14 }}>{entry.actor}</span>
                    <StatusBadge tone={kindTone(entry.kind)}>{entry.kindLabel}</StatusBadge>
                  </div>
                  <span className="panel-meta">{entry.at}</span>
                </div>
                <p className="panel-description" style={{ color: 'var(--color-text-body-muted)' }}>
                  {entry.note}
                </p>
                {entry.blocker ? (
                  <p className="blocker-box">Blocker: {entry.blocker}</p>
                ) : null}
              </div>
            ))
          )}
        </section>
      </div>

      <ReturnFeedbackDialog
        open={returnOpen}
        taskTitle={task.title}
        assigneeName={task.assigneeName}
        onClose={() => setReturnOpen(false)}
        onConfirm={handleReturn}
      />
    </WorkspaceShell>
  )
}
