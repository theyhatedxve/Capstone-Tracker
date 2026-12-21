import { supabaseRequest } from './supabase.js'
import { initialsFor } from './workspaceData.js'

const TASK_FIELDS = [
  'id,workspace_id,assignee_user_id,responsible_user_id,former_assignee_name',
  'title,description,due_on,status,version,more_files_requested,more_files_note,created_at,updated_at',
].join(',')

export function taskAssignee(task, memberById) {
  if (!task) return null
  if (!task.former_assignee_name) return memberById[task.assignee_user_id]
  return {
    name: task.former_assignee_name + ' (former member)',
    initials: initialsFor(task.former_assignee_name),
  }
}

export async function listTasks({ workspaceId, status, assigneeId, accessToken }) {
  const params = new URLSearchParams({
    workspace_id: `eq.${workspaceId}`,
    select: 'id,assignee_user_id,former_assignee_name,title,due_on,status',
    order: 'id.asc',
    limit: '500',
  })
  if (status && status !== 'all') {
    params.set('status', `eq.${status}`)
  }
  if (assigneeId && assigneeId !== 'all') {
    params.set('assignee_user_id', `eq.${assigneeId}`)
  }

  // Page by immutable ID so edits to a due date cannot move a task past the cursor.
  const tasks = []
  while (true) {
    const page = await supabaseRequest(`/rest/v1/tasks?${params}`, { token: accessToken })
    if (!Array.isArray(page)) throw new Error('Could not load the task list.')
    // Supabase may enforce a smaller limit than requested.
    if (page.length === 0) break
    const lastId = page.at(-1).id
    if (!lastId || (tasks.length && lastId <= tasks.at(-1).id)) {
      throw new Error('Could not load the next page of tasks.')
    }
    tasks.push(...page)
    params.set('id', `gt.${lastId}`)
  }
  return tasks.sort((a, b) => a.due_on.localeCompare(b.due_on))
}

export async function createTask({ workspaceId, title, description, dueOn, assigneeUserId, accessToken }) {
  return supabaseRequest('/rest/v1/rpc/create_task', {
    method: 'POST',
    token: accessToken,
    body: {
      p_workspace_id: workspaceId,
      p_title: title.trim(),
      p_description: description.trim(),
      p_due_on: dueOn,
      p_assignee_user_id: assigneeUserId,
    },
  })
}

export async function postTaskUpdate({ workspaceId, taskId, expectedVersion, note, blocker, accessToken }) {
  return supabaseRequest('/rest/v1/rpc/post_task_update', {
    method: 'POST',
    token: accessToken,
    body: {
      p_workspace_id: workspaceId,
      p_task_id: taskId,
      p_expected_version: expectedVersion,
      p_note: note.trim(),
      p_blocker: blocker?.trim() || null,
    },
  })
}

export async function submitTaskReview({ workspaceId, taskId, expectedVersion, note, accessToken }) {
  return supabaseRequest('/rest/v1/rpc/submit_task_review', {
    method: 'POST',
    token: accessToken,
    body: {
      p_workspace_id: workspaceId,
      p_task_id: taskId,
      p_expected_version: expectedVersion,
      p_note: note.trim(),
    },
  })
}

export async function getTaskById({ workspaceId, taskId, accessToken }) {
  const params = new URLSearchParams({
    workspace_id: `eq.${workspaceId}`,
    id: `eq.${taskId}`,
    select: TASK_FIELDS,
  })
  const rows = await supabaseRequest(`/rest/v1/tasks?${params.toString()}`, { token: accessToken })
  return rows?.[0] || null
}

export async function listTaskTimeline({ workspaceId, taskId, accessToken }) {
  const params = new URLSearchParams({
    workspace_id: `eq.${workspaceId}`,
    task_id: `eq.${taskId}`,
    order: 'created_at.desc',
  })
  const [updates, reviews] = await Promise.all([
    supabaseRequest(
      `/rest/v1/task_updates?${params.toString()}&select=id,author_user_id,kind,note,blocker,created_at`,
      { token: accessToken },
    ),
    supabaseRequest(
      `/rest/v1/task_reviews?${params.toString()}&select=id,reviewer_user_id,decision,feedback,created_at`,
      { token: accessToken },
    ),
  ])
  return { updates: updates || [], reviews: reviews || [] }
}

export async function reviewTask({ workspaceId, taskId, expectedVersion, decision, feedback, accessToken }) {
  return supabaseRequest('/rest/v1/rpc/review_task', {
    method: 'POST',
    token: accessToken,
    body: {
      p_workspace_id: workspaceId,
      p_task_id: taskId,
      p_expected_version: expectedVersion,
      p_decision: decision,
      p_feedback: feedback?.trim() || null,
    },
  })
}
