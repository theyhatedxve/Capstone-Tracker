import { useEffect, useState } from 'react'
import { useSession } from '../app/useSession.js'
import { Button } from '../components/Button.jsx'
import { SkeletonListRows } from '../components/LoadingSkeleton.jsx'
import { NewTaskDialog } from '../components/NewTaskDialog.jsx'
import { NoticeBanner } from '../components/NoticeBanner.jsx'
import { StatusBadge } from '../components/StatusBadge.jsx'
import { WorkspaceShell } from '../components/WorkspaceShell.jsx'
import { readGitHubActivity } from '../data/github.js'
import { isSupabaseConfigured } from '../data/supabase.js'
import { createTask, listTasks, taskAssignee } from '../data/tasks.js'
import { formatShortDate, loadWorkspaceBundle } from '../data/workspaceData.js'

const AVATAR_TONES = {
  blue: '',
  indigo: 'avatar-indigo',
  green: 'avatar-green',
  amber: 'avatar-amber',
}

export function DashboardPage({ workspaceId }) {
  const { user, accessToken, displayName, navigate } = useSession()
  const [workspace, setWorkspace] = useState(null)
  const [members, setMembers] = useState([])
  const [isLeader, setIsLeader] = useState(false)
  const [tasks, setTasks] = useState([])
  const [githubState, setGithubState] = useState({ status: 'not_connected', repository: '', activity: [] })
  const [loading, setLoading] = useState(isSupabaseConfigured)
  const [feedback, setFeedback] = useState(null)
  const [newTaskOpen, setNewTaskOpen] = useState(false)

  useEffect(() => {
    if (!isSupabaseConfigured || !accessToken) return
    let active = true
    Promise.all([
      loadWorkspaceBundle({ workspaceId, userId: user?.id, accessToken }),
      listTasks({ workspaceId, accessToken }),
      readGitHubActivity({ workspaceId, accessToken }).catch(() => ({
        status: 'not_connected',
        activity: [],
      })),
    ])
      .then(([bundle, taskRows, gh]) => {
        if (!active) return
        setWorkspace(bundle.workspace)
        setMembers(bundle.members)
        setIsLeader(bundle.isLeader)
        setTasks(taskRows || [])
        setGithubState(gh || { status: 'not_connected', activity: [] })
      })
      .catch((error) => {
        if (active) setFeedback({ tone: 'error', text: error.message })
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [workspaceId, user?.id, accessToken])

  const memberById = Object.fromEntries(members.map((m) => [m.id, m]))
  const reviewQueue = tasks.filter((t) => t.status === 'ready_for_review')
  const inProgressTasks = tasks.filter((t) => t.status === 'in_progress')

  function memberSummary(member) {
    const mine = tasks.filter((t) => !t.former_assignee_name && t.assignee_user_id === member.id)
    const ready = mine.filter((t) => t.status === 'ready_for_review').length
    const active = mine.filter((t) => t.status === 'in_progress').length
    const todo = mine.filter((t) => t.status === 'todo').length
    const done = mine.filter((t) => t.status === 'done').length
    if (mine.length === 0) return 'No tasks assigned yet'
    const parts = []
    if (ready) parts.push(`${ready} ready`)
    if (active) parts.push(`${active} in progress`)
    if (todo) parts.push(`${todo} to do`)
    if (done) parts.push(`${done} done`)
    return parts.join(' · ')
  }

  async function handleCreateTask({ title, description, assigneeId, dueOn }) {
    setFeedback(null)
    try {
      await createTask({
        workspaceId,
        title,
        description,
        dueOn,
        assigneeUserId: assigneeId,
        accessToken,
      })
      const refreshed = await listTasks({ workspaceId, accessToken })
      setTasks(refreshed || [])
      setFeedback({ tone: 'success', text: `Task "${title}" created.` })
    } catch (error) {
      setFeedback({ tone: 'error', text: error.message })
    }
  }

  const wsName = workspace?.name || (loading ? 'Loading...' : 'Unavailable workspace')
  const roleLabel = isLeader ? 'Leader' : 'Teammate'

  return (
    <WorkspaceShell
      workspaceId={workspaceId}
      workspaceName={wsName}
      roleLabel={roleLabel}
      activeSection="dashboard"
      displayName={displayName}
      onNavigate={navigate}
    >
      <div className="app-header">
        <div className="page-heading-group">
          <h1 className="page-title">Dashboard</h1>
          <p className="page-subtitle tabular-nums">
            {loading
              ? 'Loading workspace data...'
              : `${wsName} · ${reviewQueue.length} ${reviewQueue.length === 1 ? 'task' : 'tasks'} ready for review`}
          </p>
        </div>
        {isLeader ? (
          <div className="app-header-actions">
            <Button variant="secondary" onClick={() => navigate(`/workspaces/${workspaceId}/members`)}>
              Invite member
            </Button>
            <Button onClick={() => setNewTaskOpen(true)} disabled={members.length === 0}>
              New task
            </Button>
          </div>
        ) : null}
      </div>

      {feedback ? <NoticeBanner tone={feedback.tone}>{feedback.text}</NoticeBanner> : null}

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
            {loading ? (
              <SkeletonListRows count={2} label="Loading review queue..." />
            ) : reviewQueue.length === 0 ? (
              <div className="list-row"><p className="panel-description">No tasks are waiting for review.</p></div>
            ) : (
              reviewQueue.map((task) => {
                const assignee = taskAssignee(task, memberById)
                return (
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
                        <StatusBadge tone="ready_for_review">Ready for review</StatusBadge>
                      </div>
                      <button
                        type="button"
                        className="link-button"
                        onClick={() => navigate(`/workspaces/${workspaceId}/tasks/${task.id}`)}
                      >
                        Review
                      </button>
                    </div>
                    <p className="field-helper">
                      {assignee?.name || 'Member'} · Due {formatShortDate(task.due_on)}
                    </p>
                  </div>
                )
              })
            )}
          </section>

          <section className="panel" aria-label="In progress tasks">
            <div className="panel-header">
              <h2 className="panel-title">In progress</h2>
              <span className="panel-meta tabular-nums">{inProgressTasks.length} active</span>
            </div>
            {loading ? (
              <SkeletonListRows count={2} label="Loading in progress tasks..." />
            ) : inProgressTasks.length === 0 ? (
              <div className="list-row"><p className="panel-description">No tasks are currently in progress.</p></div>
            ) : (
              inProgressTasks.map((task) => {
                const assignee = taskAssignee(task, memberById)
                return (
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
                        {assignee?.name || 'Member'} · {task.title}
                      </a>
                      <span className="panel-meta tabular-nums">Due {formatShortDate(task.due_on)}</span>
                    </div>
                  </div>
                )
              })
            )}
          </section>
        </div>

        <div className="dash-stack">
          <section className="panel" aria-label="Team summary">
            <div className="panel-header panel-header-compact">
              <h2 className="panel-title">Team summary</h2>
              <span className="panel-meta tabular-nums">{members.length} members</span>
            </div>
            {loading ? (
              <SkeletonListRows count={3} showAvatar compact label="Loading team summary..." />
            ) : members.length === 0 ? (
              <div className="list-row"><p className="panel-description">No members loaded yet.</p></div>
            ) : (
              members.map((member) => (
                <div key={member.id} className="list-row list-row-inline" style={{ padding: '12px 20px' }}>
                  <div className="assignee-cell" style={{ gap: 12 }}>
                    <span className={`avatar ${AVATAR_TONES[member.tone] || ''}`} aria-hidden="true">
                      {member.initials}
                    </span>
                    <div className="workspace-meta" style={{ gap: 2 }}>
                      <span className="workspace-name" style={{ fontSize: 14 }}>{member.name}</span>
                      <span className="field-helper">{memberSummary(member)}</span>
                    </div>
                  </div>
                </div>
              ))
            )}
          </section>

          <section className="panel panel-padded" aria-label="GitHub activity summary">
            <div className="list-row-top">
              <h2 className="panel-title">GitHub activity</h2>
              <StatusBadge
                tone={
                  githubState.status === 'connected'
                    ? 'done'
                    : githubState.status === 'sync_error'
                      ? 'stale'
                      : githubState.status === 'access_lost'
                        ? 'access_lost'
                        : 'todo'
                }
              >
                {githubState.status === 'connected'
                  ? 'Connected'
                  : githubState.status === 'sync_error'
                    ? 'Sync stale'
                    : githubState.status === 'access_lost'
                      ? 'Access lost'
                      : 'Not connected'}
              </StatusBadge>
            </div>
            <p className="panel-description">
              {githubState.repository
                ? githubState.repository
                : 'No repository connected to this workspace yet.'}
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

      {isLeader && members.length > 0 ? (
        <NewTaskDialog
          open={newTaskOpen}
          members={members}
          onClose={() => setNewTaskOpen(false)}
          onCreate={handleCreateTask}
        />
      ) : null}
    </WorkspaceShell>
  )
}
