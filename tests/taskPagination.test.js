// Run with node --experimental-test-module-mocks --test tests/taskPagination.test.js
import assert from 'node:assert/strict'
import { mock, test } from 'node:test'

const request = mock.fn()
mock.module('../src/data/supabase.js', { exports: { supabaseRequest: request } })
const { listTasks } = await import('../src/data/tasks.js')
const options = { workspaceId: 'team', accessToken: 'test-token' }

test('includes late submissions exactly once even when the server caps pages below the requested limit', async () => {
  const rows = Array.from({ length: 1001 }, (_, index) => ({
    id: String(index).padStart(4, '0'),
    status: index === 1000 ? 'ready_for_review' : 'todo',
    due_on: index === 1000 ? '2027-01-01' : '2027-01-02',
  }))
  request.mock.mockImplementation((path, { token }) => {
    const params = new URL(path, 'https://example.test').searchParams
    assert.equal(token, options.accessToken)
    assert.equal(params.get('workspace_id'), 'eq.team')
    assert.equal(params.get('order'), 'id.asc')
    const cursor = params.get('id')?.slice(3) ?? ''
    return rows.filter(row => row.id > cursor).slice(0, Math.min(250, Number(params.get('limit'))))
  })

  const tasks = await listTasks(options)
  assert.equal(tasks.length, rows.length)
  assert.equal(new Set(tasks.map(task => task.id)).size, rows.length)
  assert.equal(tasks[0].status, 'ready_for_review')
  assert.equal(tasks[1].id, '0000')
})

test('preserves filters and rejects a partial review queue when the next request fails', async () => {
  request.mock.mockImplementation(path => {
    const params = new URL(path, 'https://example.test').searchParams
    assert.equal(params.get('status'), 'eq.ready_for_review')
    assert.equal(params.get('assignee_user_id'), 'eq.member')
    if (params.get('id') === 'gt.001') throw new Error('Page unavailable')
    return [{ id: '001' }]
  })
  await assert.rejects(
    listTasks({ ...options, status: 'ready_for_review', assigneeId: 'member' }),
    /Page unavailable/,
  )
})

test('handles empty workspaces and stops if a server repeats the same page', async () => {
  request.mock.mockImplementation(() => [])
  assert.deepEqual(await listTasks(options), [])
  request.mock.mockImplementation(() => [{ id: '001' }])
  await assert.rejects(listTasks(options), /next page/)
})
