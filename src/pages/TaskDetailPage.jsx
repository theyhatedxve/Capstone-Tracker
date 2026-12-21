import { useEffect, useState } from 'react'
import { useSession } from '../app/useSession.js'
import { Button } from '../components/Button.jsx'
import { SkeletonTaskDetail } from '../components/LoadingSkeleton.jsx'
import { NoticeBanner } from '../components/NoticeBanner.jsx'
import { ReturnFeedbackDialog } from '../components/ReturnFeedbackDialog.jsx'
import { StatusBadge } from '../components/StatusBadge.jsx'
import { TaskProofSection } from '../components/TaskProofSection.jsx'
import { WorkspaceShell } from '../components/WorkspaceShell.jsx'
import { STATUS_LABELS } from '../data/previewData.js'
import { isSupabaseConfigured } from '../data/supabase.js'
import { listTaskAttachments, MAX_FILES_PER_UPLOAD, uploadTaskProofFiles } from '../data/taskFiles.js'
import {
  getTaskById,
  listTaskTimeline,
  postTaskUpdate,
  reviewTask,
  submitTaskReview,
} from '../data/tasks.js'
import { formatShortDate, loadWorkspaceBundle } from '../data/workspaceData.js'

function kindTone(kind) {
  if (kind === 'submission') return 'ready_for_review'
  if (kind === 'progress') return 'in_progress'
  if (kind === 'approve') return 'done'
  if (kind === 'return') return 'access_lost'
  return 'todo'
}

export function TaskDetailPage({ workspaceId, taskId }) {
  const { user, accessToken, displayName, navigate } = useSession()
  const [workspace, setWorkspace] = useState(null)
  const [members, setMembers] = useState([])
  const [isLeader, setIsLeader] = useState(false)
  const [task, setTask] = useState(null)
  const [timeline, setTimeline] = useState([])
  const [attachments, setAttachments] = useState([])
  const [proofFiles, setProofFiles] = useState([])
  const [loading, setLoading] = useState(isSupabaseConfigured)
  const [returnOpen, setReturnOpen] = useState(false)
  const [note, setNote] = useState('')
  const [blocker, setBlocker] = useState('')
  const [feedback, setFeedback] = useState(null)
  const [busy, setBusy] = useState(false)

  async function refresh() {
    const [bundle, taskRow, hist, files] = await Promise.all([
      loadWorkspaceBundle({ workspaceId, userId: user?.id, accessToken }),
      getTaskById({ workspaceId, taskId, accessToken }),
      listTaskTimeline({ workspaceId, taskId, accessToken }),
      listTaskAttachments({ workspaceId, taskId, accessToken }),
    ])
    const memberMap = Object.fromEntries(bundle.members.map((m) => [m.id, m]))
    const entries = [
      ...hist.updates.map((u) => ({
        id: `u-${u.id}`,
        actor: memberMap[u.author_user_id]?.name || 'Member',
        initials: memberMap[u.author_user_id]?.initials || '??',
        kind: u.kind,
        kindLabel: u.kind === 'submission' ? 'Submitted for review' : 'Progress update',
        at: u.created_at,
        note: u.note,
        blocker: u.blocker,
      })),
      ...hist.reviews.map((r) => ({
        id: `r-${r.id}`,
        actor: memberMap[r.reviewer_user_id]?.name || 'Leader',
        initials: memberMap[r.reviewer_user_id]?.initials || '??',
        kind: r.decision,
        kindLabel: r.decision === 'approve' ? 'Approved' : 'Returned with feedback',
        at: r.created_at,
        note: r.feedback || 'Marked task done.',
      })),
    ].sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())

    setWorkspace(bundle.workspace)
    setMembers(bundle.members)
    setIsLeader(bundle.isLeader)
    setTask(taskRow)
    setTimeline(entries)
    setAttachments(files)
  }

  useEffect(() => {
    if (!isSupabaseConfigured || !accessToken) return
    let active = true
    refresh()
      .catch((error) => {
        if (active) setFeedback({ tone: 'error', text: error.message })
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workspaceId, taskId, user?.id, accessToken])

  const assignee = members.find((m) => m.id === task?.assignee_user_id)
  const isAssignee = Boolean(task && user?.id && task.assignee_user_id === user.id)

  async function handleReview(decision, returnText) {
    if (!task) return
    setBusy(true)
    setFeedback(null)
    try {
      await reviewTask({
        workspaceId,
        taskId,
        expectedVersion: task.version,
        decision,
        feedback: returnText,
        accessToken,
      })
      await refresh()
      setFeedback({
        tone: decision === 'approve' ? 'success' : 'attention',
        text: decision === 'approve' ? 'Task approved and marked Done.' : 'Task returned to In progress.',
      })
    } catch (error) {
      setFeedback({ tone: 'error', text: error.message })
    } finally {
      setBusy(false)
    }
  }

  async function handlePost(asSubmission) {
    if (!task) return
    if (!note.trim()) {
      setFeedback({ tone: 'error', text: 'Write a progress note before posting.' })
      return
    }
    if (asSubmission && proofFiles.length === 0 && attachments.length === 0) {
      setFeedback({
        tone: 'error',
        text: `Upload 1 to ${MAX_FILES_PER_UPLOAD} proof files (document or image) before submitting for review.`,
      })
      return
    }
    if (proofFiles.length > MAX_FILES_PER_UPLOAD) {
      setFeedback({ tone: 'error', text: `You can only upload up to ${MAX_FILES_PER_UPLOAD} files per upload.` })
      return
    }
    setBusy(true)
    setFeedback(null)
    try {
      if (asSubmission) {
        if (proofFiles.length > 0) {
          await uploadTaskProofFiles({ workspaceId, taskId, files: proofFiles, uploadBatch: 1, accessToken })
        }
        await submitTaskReview({
          workspaceId,
          taskId,
          expectedVersion: task.version,
          note,
          accessToken,
        })
      } else {
        await postTaskUpdate({
          workspaceId,
          taskId,
          expectedVersion: task.version,
          note,
          blocker,
          accessToken,
        })
      }
      setNote('')
      setBlocker('')
      setProofFiles([])
      await refresh()
      setFeedback({
        tone: 'success',
        text: asSubmission ? 'Submitted for leader review.' : 'Progress update posted.',
      })
    } catch (error) {
      setFeedback({ tone: 'error', text: error.message })
    } finally {
      setBusy(false)
    }
  }

  return (
    <WorkspaceShell
      workspaceId={workspaceId}
      workspaceName={workspace?.name || (loading ? 'Loading...' : 'Workspace')}
      roleLabel={isLeader ? 'Leader' : 'Teammate'}
      activeSection="tasks"
      displayName={displayName}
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

      {feedback ? <NoticeBanner tone={feedback.tone}>{feedback.text}</NoticeBanner> : null}

      {loading ? (
        <SkeletonTaskDetail />
      ) : !task ? (
        <section className="panel panel-padded">
          <h1 className="panel-title">Task unavailable</h1>
          <p className="panel-description">This task does not exist or you do not have access to it.</p>
        </section>
      ) : (
        <>
          <div className="app-header">
            <div className="page-heading-group">
              <div className="list-row-title-group">
                <h1 className="page-title">{task.title}</h1>
                <StatusBadge tone={task.status}>{STATUS_LABELS[task.status]}</StatusBadge>
              </div>
              <p className="field-helper tabular-nums">
                Assigned to {assignee?.name || 'Member'} · Due {formatShortDate(task.due_on)} · Version {task.version}
              </p>
            </div>
            {isLeader && task.status === 'ready_for_review' ? (
              <div className="app-header-actions">
                <Button variant="secondary" onClick={() => setReturnOpen(true)} disabled={busy}>
                  Return with feedback
                </Button>
                <Button variant="success" onClick={() => handleReview('approve')} disabled={busy}>
                  Mark done
                </Button>
              </div>
            ) : null}
          </div>

          <div className="detail-grid">
            <div className="dash-stack">
              <section className="panel panel-padded">
                <h2 className="panel-title">Task description</h2>
                <p className="panel-description" style={{ color: 'var(--color-text-body-muted)', lineHeight: '23px' }}>
                  {task.description || 'No description provided.'}
                </p>
                <p className="field-helper">
                  Reassignment locked after the first progress update to preserve task history.
                </p>
              </section>

              {task.status === 'ready_for_review' ? (
                <section className="readonly-banner" aria-label="Review status">
                  <h2 className="readonly-banner-title">Ready for review</h2>
                  <p className="readonly-banner-body">
                    This task is read-only while awaiting review.
                  </p>
                </section>
              ) : null}

              {isAssignee && (task.status === 'todo' || task.status === 'in_progress') ? (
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
                  <div className="field">
                    <label className="field-label" htmlFor="task-proof-files">
                      Proof files (required to submit, max {MAX_FILES_PER_UPLOAD})
                    </label>
                    <input
                      id="task-proof-files"
                      type="file"
                      multiple
                      accept="image/*,.pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.zip"
                      className="field-input"
                      onChange={(e) => {
                        const picked = Array.from(e.target.files || [])
                        if (picked.length > MAX_FILES_PER_UPLOAD) {
                          setFeedback({
                            tone: 'error',
                            text: `Only ${MAX_FILES_PER_UPLOAD} files allowed per upload. Selected the first ${MAX_FILES_PER_UPLOAD}.`,
                          })
                        }
                        setProofFiles(picked.slice(0, MAX_FILES_PER_UPLOAD))
                      }}
                    />
                    <p className="field-helper">
                      {proofFiles.length > 0
                        ? `Selected: ${proofFiles.map((f) => f.name).join(', ')}`
                        : 'Upload a document or image showing your completed work (max 10 MB each).'}
                    </p>
                  </div>
                  <div className="app-header-actions">
                    <Button variant="secondary" onClick={() => handlePost(false)} disabled={busy}>
                      Post update
                    </Button>
                    <Button onClick={() => handlePost(true)} disabled={busy}>
                      {busy ? 'Submitting...' : 'Submit for review'}
                    </Button>
                  </div>
                </section>
              ) : null}

              <TaskProofSection
                workspaceId={workspaceId}
                task={task}
                attachments={attachments}
                isLeader={isLeader}
                isAssignee={isAssignee}
                accessToken={accessToken}
                onChanged={refresh}
                onFeedback={setFeedback}
              />
            </div>

            <section className="panel" aria-label="Progress timeline">
              <div className="panel-header">
                <h2 className="panel-title">Progress timeline</h2>
                <span className="panel-meta tabular-nums">{timeline.length} entries · append-only</span>
              </div>
              {timeline.length === 0 ? (
                <div className="list-row">
                  <p className="panel-description">No updates yet.</p>
                </div>
              ) : (
                timeline.map((entry) => (
                  <div key={entry.id} className="list-row">
                    <div className="list-row-top">
                      <div className="assignee-cell">
                        <span className="avatar avatar-xs" aria-hidden="true">{entry.initials}</span>
                        <span className="workspace-name" style={{ fontSize: 14 }}>{entry.actor}</span>
                        <StatusBadge tone={kindTone(entry.kind)}>{entry.kindLabel}</StatusBadge>
                      </div>
                      <span className="panel-meta">{formatShortDate(entry.at)}</span>
                    </div>
                    <p className="panel-description" style={{ color: 'var(--color-text-body-muted)' }}>
                      {entry.note}
                    </p>
                    {entry.blocker ? <p className="blocker-box">Blocker: {entry.blocker}</p> : null}
                  </div>
                ))
              )}
            </section>
          </div>

          <ReturnFeedbackDialog
            open={returnOpen}
            taskTitle={task.title}
            assigneeName={assignee?.name || 'the assignee'}
            onClose={() => setReturnOpen(false)}
            onConfirm={(text) => handleReview('return', text)}
          />
        </>
      )}
    </WorkspaceShell>
  )
}
