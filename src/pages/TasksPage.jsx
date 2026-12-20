import { useState } from 'react'
import { useSession } from '../app/useSession.js'
import { Button } from '../components/Button.jsx'
import { NewTaskDialog } from '../components/NewTaskDialog.jsx'
import { StatusBadge } from '../components/StatusBadge.jsx'
import { WorkspaceShell } from '../components/WorkspaceShell.jsx'
import {
  PREVIEW_MEMBERS,
  PREVIEW_TASKS,
  PREVIEW_WORKSPACE,
  STATUS_LABELS,
} from '../data/previewData.js'

const STATUS_FILTERS = ['all', 'todo', 'in_progress', 'ready_for_review', 'done']

export function TasksPage({ workspaceId }) {
  const { displayName, navigate } = useSession()
  const [tasks, setTasks] = useState(PREVIEW_TASKS)
  const [statusFilter, setStatusFilter] = useState('all')
  const [assigneeFilter, setAssigneeFilter] = useState('all')
  const [newTaskOpen, setNewTaskOpen] = useState(false)

  const filtered = tasks.filter((task) => {
    const matchStatus = statusFilter === 'all' || task.status === statusFilter
    const matchAssignee = assigneeFilter === 'all' || task.assigneeId === assigneeFilter
    return matchStatus && matchAssignee
  })

  function countFor(status) {
    if (status === 'all') return tasks.length
    return tasks.filter((t) => t.status === status).length
  }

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
      activeSection="tasks"
      displayName={displayName || 'Maya Santos'}
      onNavigate={navigate}
    >
      <div className="app-header">
        <div className="page-heading-group">
          <h1 className="page-title">Tasks</h1>
          <p className="page-subtitle">Filter assignments, inspect progress notes, and review submissions.</p>
        </div>
        <Button onClick={() => setNewTaskOpen(true)}>New task</Button>
      </div>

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

        <label className="sr-only" htmlFor="assignee-filter">Filter by assignee</label>
        <select
          id="assignee-filter"
          className="filter-select"
          value={assigneeFilter}
          onChange={(e) => setAssigneeFilter(e.target.value)}
        >
          <option value="all">Assignee: Everyone</option>
          {PREVIEW_MEMBERS.map((m) => (
            <option key={m.id} value={m.id}>{m.name}</option>
          ))}
        </select>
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
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={4}>No tasks match the selected filters.</td>
              </tr>
            ) : (
              filtered.map((task) => (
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
                      <span className="avatar avatar-sm" aria-hidden="true">{task.assigneeInitials}</span>
                      <span>{task.assigneeName}</span>
                    </span>
                  </td>
                  <td className="tabular-nums">{task.dueLabel}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </section>

      <NewTaskDialog
        open={newTaskOpen}
        members={PREVIEW_MEMBERS}
        onClose={() => setNewTaskOpen(false)}
        onCreate={handleCreateTask}
      />
    </WorkspaceShell>
  )
}
