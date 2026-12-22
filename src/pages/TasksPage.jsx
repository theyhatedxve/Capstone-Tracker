import { useEffect, useState } from 'react'
import { useSession } from '../app/useSession.js'
import { Button } from '../components/Button.jsx'
import { SkeletonTableRows } from '../components/LoadingSkeleton.jsx'
import { NewTaskDialog } from '../components/NewTaskDialog.jsx'
import { NoticeBanner } from '../components/NoticeBanner.jsx'
import { StatusBadge } from '../components/StatusBadge.jsx'
import { WorkspaceShell } from '../components/WorkspaceShell.jsx'
import { STATUS_LABELS } from '../data/previewData.js'
import { isSupabaseConfigured } from '../data/supabase.js'
import { createTask, listTasks, taskAssignee } from '../data/tasks.js'
import { getCachedWorkspace, setCachedWorkspace } from '../data/workspaceCache.js'
import { formatShortDate, loadWorkspaceBundle } from '../data/workspaceData.js'

const STATUS_FILTERS = ['all', 'todo', 'in_progress', 'ready_for_review', 'done']

export function TasksPage({ workspaceId }) {
  const { user, accessToken, displayName, navigate } = useSession()
  const cached = getCachedWorkspace(workspaceId, user?.id)
  const [workspace, setWorkspace] = useState(cached?.bundle?.workspace || null)
  const [members, setMembers] = useState(cached?.bundle?.members || [])
  const [isLeader, setIsLeader] = useState(Boolean(cached?.bundle?.isLeader))
  const [tasks, setTasks] = useState(cached?.tasks || [])
  const [statusFilter, setStatusFilter] = useState('all')
  const [assigneeFilter, setAssigneeFilter] = useState('all')
  const [loading, setLoading] = useState(isSupabaseConfigured && !cached?.tasks)
  const [feedback, setFeedback] = useState(null)
  const [newTaskOpen, setNewTaskOpen] = useState(false)

  useEffect(() => {
    if (!isSupabaseConfigured || !accessToken) return
    let active = true
    Promise.all([
      loadWorkspaceBundle({ workspaceId, userId: user?.id, accessToken }),
      listTasks({ workspaceId, accessToken }),
    ])
      .then(([bundle, taskRows]) => {
        if (!active) return
        const nextTasks = taskRows || []
        setCachedWorkspace(workspaceId, user?.id, { bundle, tasks: nextTasks })
        setWorkspace(bundle.workspace)
        setMembers(bundle.members)
        setIsLeader(bundle.isLeader)
        setTasks(nextTasks)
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
  const filtered = tasks.filter((task) => {
    const matchStatus = statusFilter === 'all' || task.status === statusFilter
    const matchAssignee = assigneeFilter === 'all' || (assigneeFilter === 'former'
      ? Boolean(task.former_assignee_name)
      : !task.former_assignee_name && task.assignee_user_id === assigneeFilter)
    return matchStatus && matchAssignee
  })

  function countFor(status) {
    if (status === 'all') return tasks.length
    return tasks.filter((t) => t.status === status).length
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
      const nextTasks = refreshed || []
      setCachedWorkspace(workspaceId, user?.id, { tasks: nextTasks })
      setTasks(nextTasks)
      setFeedback({ tone: 'success', text: `Task "${title}" created.` })
    } catch (error) {
      setFeedback({ tone: 'error', text: error.message })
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
      <div className="app-header">
        <div className="page-heading-group">
          <h1 className="page-title">Tasks</h1>
          <p className="page-subtitle">Filter assignments, inspect progress notes, and review submissions.</p>
        </div>
        {isLeader ? (
          <Button onClick={() => setNewTaskOpen(true)} disabled={members.length === 0}>
            New task
          </Button>
        ) : null}
      </div>

      {feedback ? <NoticeBanner tone={feedback.tone}>{feedback.text}</NoticeBanner> : null}

      <div className="filter-bar">
        <div className="filter-pills" role="group" aria-label="Filter tasks by status">
          {STATUS_FILTERS.map((key) => (
            <button
              key={key}
              type="button"
              className="filter-pill tabular-nums"
              aria-pressed={statusFilter === key}
              onClick={() => setStatusFilter(key)}
            >
              {key === 'all' ? 'All' : STATUS_LABELS[key]} ({countFor(key)})
            </button>
          ))}
        </div>

        {isLeader ? (
          <>
            <label className="sr-only" htmlFor="assignee-filter">Filter by assignee</label>
            <select
              id="assignee-filter"
              className="filter-select"
              value={assigneeFilter}
              onChange={(e) => setAssigneeFilter(e.target.value)}
            >
              <option value="all">Assignee: Everyone</option>
              <option value="former">Former members</option>
              {members.map((m) => (
                <option key={m.id} value={m.id}>{m.name}</option>
              ))}
            </select>
          </>
        ) : null}
      </div>

      <section className="panel" aria-label="Task list">
        <table className="tasks-table">
          <thead>
            <tr>
              <th>Task</th>
              <th>Status</th>
              <th>Assignee</th>
              <th>Due date</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <SkeletonTableRows count={4} />
            ) : filtered.length === 0 ? (
              <tr><td colSpan={4}>No tasks yet. {isLeader ? 'Create a task to get started.' : 'Nothing assigned to you yet.'}</td></tr>
            ) : (
              filtered.map((task) => {
                const assignee = taskAssignee(task, memberById)
                return (
                  <tr key={task.id}>
                    <td>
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
                    </td>
                    <td>
                      <StatusBadge tone={task.status}>
                        {STATUS_LABELS[task.status]}
                      </StatusBadge>
                    </td>
                    <td>
                      <span className="assignee-cell">
                        <span className="avatar avatar-sm" aria-hidden="true">
                          {assignee?.initials || '??'}
                        </span>
                        <span>{assignee?.name || 'Member'}</span>
                      </span>
                    </td>
                    <td className="tabular-nums">{formatShortDate(task.due_on)}</td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </section>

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
