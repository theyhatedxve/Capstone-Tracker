import assert from 'node:assert/strict'
import { test } from 'node:test'
import { syncFixture } from './fixtures/githubSync.js'

function setup(t) {
  t.mock.method(globalThis, 'fetch', async url => {
    if (url.endsWith('/access_tokens')) return Response.json({ token: 'fixture' })
    if (url.includes('/commits?')) return Response.json([{ sha: 'abc', author: { id: 3 } }])
    return Response.json([])
  })
  return syncFixture()
}

for (const failure of ['database error', 'connection failure', 'missing confirmation']) {
  test(failure + ' cannot publish a successful sync', async t => {
    const state = setup(t)
    const save = state.admin.rpc
    const attempts = []
    state.admin.rpc = (name, args) => {
      attempts.push(args.p_status)
      if (args.p_status === 'sync_error') return save(name, args)
      if (failure === 'connection failure') throw new Error('connection dropped')
      return { data: null, error: failure === 'database error' ? { message: 'write failed' } : null }
    }
    const result = await state.run()
    assert.deepEqual(result, { id: 'repo', ok: false, error: 'sync_state_failed' })
    assert.deepEqual(attempts, ['connected', 'sync_error'])
    assert.equal(state.repo.last_synced_at, 'previous')
    assert.equal(state.repo.status, 'sync_error')
    assert.equal(state.repo.lease_until, null)
    assert.equal(state.writes.length, 0)
  })
}

test('a superseded worker does not reset the new lease', async t => {
  const state = setup(t)
  const rpc = t.mock.method(state.admin, 'rpc', () => ({ data: false, error: null }))
  const result = await state.run()
  assert.equal(result.ok, false)
  assert.equal(result.error, 'sync_superseded')
  assert.equal(rpc.mock.callCount(), 1)
})

test('even a failed recovery write returns a failure without exposing database details', async t => {
  const state = setup(t)
  state.admin.rpc = () => ({ error: { message: 'internal details' } })
  assert.deepEqual(await state.run(), { id: 'repo', ok: false, error: 'sync_state_failed' })
  assert.equal(state.repo.last_synced_at, 'previous')
})
