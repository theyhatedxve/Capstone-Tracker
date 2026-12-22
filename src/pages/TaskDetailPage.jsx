import { useEffect, useRef, useState } from 'react'
import { useSession } from '../app/useSession.js'
import { Button } from '../components/Button.jsx'
import { SkeletonTaskDetail } from '../components/LoadingSkeleton.jsx'
import { NoticeBanner } from '../components/NoticeBanner.jsx'
import { ReturnFeedbackDialog } from '../components/ReturnFeedbackDialog.jsx'
import { StatusBadge } from '../components/StatusBadge.jsx'
import { TaskTimeline } from '../components/TaskTimeline.jsx'
import { TaskUpdateForm } from '../components/TaskUpdateForm.jsx'
import { TaskProofSection } from '../components/TaskProofSection.jsx'
import { WorkspaceShell } from '../components/WorkspaceShell.jsx'
import { STATUS_LABELS } from '../data/previewData.js'
import { isSupabaseConfigured } from '../data/supabase.js'
import { listTaskAttachments, MAX_FILES_PER_UPLOAD, uploadTaskProofFiles } from '../data/taskFiles.js'
import {
  getTaskById,
  taskAssignee,
  listTaskTimeline,
  postTaskUpdate,
  reviewTask,
  submitTaskReview,
} from '../data/tasks.js'
import { getCachedWorkspace, setCachedTaskDetail } from '../data/workspaceCache.js'
import { formatShortDate, loadWorkspaceBundle } from '../data/workspaceData.js'

export function TaskDetailPage({ workspaceId, taskId }) {
  const { user, accessToken, displayName, navigate } = useSession()
  const cached = getCachedWorkspace(workspaceId, user?.id)
  const cachedDetail = cached?.taskDetails?.[taskId]
  const [workspace, setWorkspace] = useState(cached?.bundle?.workspace || null)
  const [assignee, setAssignee] = useState(cachedDetail?.assignee || null)
  const [isLeader, setIsLeader] = useState(Boolean(cached?.bundle?.isLeader))
  const [task, setTask] = useState(cachedDetail?.task || null)
  const [timeline, setTimeline] = useState(cachedDetail?.timeline || null)
  const [attachments, setAttachments] = useState(cachedDetail?.attachments || [])
  const [proofFiles, setProofFiles] = useState([])
  const [loading, setLoading] = useState(isSupabaseConfigured && !cachedDetail)
  const [returnOpen, setReturnOpen] = useState(false)
  const [note, setNote] = useState('')
  const [blocker, setBlocker] = useState('')
  const [feedback, setFeedback] = useState(null)
  const [busy, setBusy] = useState(false)
  const [needsReload, setNeedsReload] = useState(false)

  const latestRead = useRef(0)

  async function refresh() {
    const read = ++latestRead.current
    const [bundle, taskRow, hist, files] = await Promise.all([
      loadWorkspaceBundle({ workspaceId, userId: user?.id, accessToken }),
      getTaskById({ workspaceId, taskId, accessToken }),
      listTaskTimeline({ workspaceId, taskId, accessToken }),
      listTaskAttachments({ workspaceId, taskId, accessToken }),
    ])
    if (read !== latestRead.current) return
    const memberMap = Object.fromEntries(bundle.members.map((m) => [m.id, m]))
    const assignedMember = taskAssignee(taskRow, memberMap)
    if (taskRow?.former_assignee_name && taskRow.assignee_user_id) {
      memberMap[taskRow.assignee_user_id] = assignedMember
    }
    const nextTimeline = { history: hist, memberMap }
    const detail = { assignee: assignedMember, task: taskRow, timeline: nextTimeline, attachments: files }
    setCachedTaskDetail(workspaceId, user?.id, taskId, detail, bundle)
    setWorkspace(bundle.workspace)
    setAssignee(assignedMember)
    setIsLeader(bundle.isLeader)
    setTask(taskRow)
    setTimeline(nextTimeline)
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

  const isAssignee = Boolean(task && user?.id && task.responsible_user_id === user.id)

  const canWrite = task && !busy && !needsReload
  const editable = isAssignee && (task.status === 'todo' || task.status === 'in_progress')
  const request = { workspaceId, taskId, expectedVersion: task?.version, accessToken }

  async function reloadTask(notice) {
    setBusy(true)
    try {
      await refresh()
      setNeedsReload(false)
      setFeedback(notice)
    } catch {
      setNeedsReload(true)
      setFeedback({ tone: 'error', text: notice.text + ' Could not load the task. Select Reload task to continue.' })
    } finally {
      setBusy(false)
    }
  }

  async function saveTask(write, success) {
    if (!canWrite) return false
    setBusy(true)
    setFeedback(null)
    try {
      await write()
    } catch (error) {
      if (error.code === 'stale_write' || error.message === 'stale_write') {
        await reloadTask({
          tone: 'attention',
          text: 'The task changed. Your action was not saved. Review the latest version before trying again.',
        })
      } else {
        await reloadTask({ tone: 'error', text: error.message })
      }
      return false
    }
    await reloadTask(success)
    return true
  }

  function handleReview(decision, returnText) {
    return saveTask(
      () => reviewTask({ ...request, decision, feedback: returnText }),
      {
        tone: decision === 'approve' ? 'success' : 'attention',
        text: decision === 'approve' ? 'Task approved and marked Done.' : 'Task returned to In progress.',
      },
    )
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
    const saved = await saveTask(async () => {
      if (!asSubmission) return postTaskUpdate({ ...request, note, blocker })
      if (proofFiles.length) {
        await uploadTaskProofFiles({ workspaceId, taskId, files: proofFiles, accessToken })
        setProofFiles([])
      }
      return submitTaskReview({ ...request, note })
    }, {
      tone: 'success',
      text: asSubmission ? 'Submitted for leader review.' : 'Progress update posted.',
    })
    if (saved) {
      setNote('')
      setBlocker('')
      setProofFiles([])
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

      {needsReload && (
        <Button disabled={busy} onClick={() => reloadTask({ tone: 'info', text: 'Latest task loaded. Review it before retrying.' })}>
          Reload task
        </Button>
      )}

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
                Assigned to {assignee?.name || 'Member'}
                {task.former_assignee_name && task.status !== 'done' && ' · Leader responsible'}
                {' · '}Due {formatShortDate(task.due_on)} · Version {task.version}
              </p>
            </div>
            {isLeader && task.status === 'ready_for_review' ? (
              <div className="app-header-actions">
                <Button variant="secondary" onClick={() => setReturnOpen(true)} disabled={!canWrite}>
                  Return with feedback
                </Button>
                <Button variant="success" onClick={() => handleReview('approve')} disabled={!canWrite}>
                  Mark done
                </Button>
              </div>
            ) : null}
          </div>

          <div className="detail-grid">
            <div className="dash-stack">
              <section className="panel panel-padded">
                <h2 className="panel-title">Task description</h2>
                <p className="panel-description body-copy-muted">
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

              {editable ? (
                <TaskUpdateForm
                  note={note} setNote={setNote} blocker={blocker} setBlocker={setBlocker}
                  proofFiles={proofFiles} setProofFiles={setProofFiles} setFeedback={setFeedback}
                  busy={!canWrite} onPost={handlePost}
                />
              ) : null}

              {!editable && (note || blocker) && (
                <section className="panel panel-padded" aria-label="Unsent draft">
                  <h2 className="panel-title">Unsent draft</h2>
                  <p>{note}</p>
                  {blocker && <p>Blocker: {blocker}</p>}
                </section>
              )}

              <TaskProofSection
                workspaceId={workspaceId}
                task={task}
                attachments={attachments}
                isLeader={isLeader && canWrite}
                isAssignee={isAssignee && canWrite}
                accessToken={accessToken}
                onChanged={refresh}
                onFeedback={setFeedback}
              />
            </div>

            <TaskTimeline history={timeline.history} memberMap={timeline.memberMap} />
          </div>

          <ReturnFeedbackDialog
            open={returnOpen}
            taskTitle={task.title}
            assigneeName={task.former_assignee_name ? displayName : assignee?.name || 'the assignee'}
            onClose={() => setReturnOpen(false)}
            onConfirm={(text) => handleReview('return', text)}
          />
        </>
      )}
    </WorkspaceShell>
  )
}
