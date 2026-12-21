import assert from 'node:assert/strict'
import { test } from 'node:test'
import { syncFixture } from './fixtures/githubSync.js'

function fixture(t, responses, installationId = 12) {
  const fetch = t.mock.method(globalThis, 'fetch', async url => {
    const endpoint = new URL(url).pathname.split('/').at(-1)
    if (responses[endpoint]) return responses[endpoint]
    if (endpoint === 'access_tokens') return Response.json({ token: 'fixture' })
    if (endpoint === 'installation') return Response.json({ id: 12 })
    return Response.json([])
  })
  const state = syncFixture(installationId)
  return {
    ...state,
    fetch,
    assertPreserved() {
      assert.equal(state.deleted(), false)
      assert.equal(state.repo.status, 'sync_error')
      assert.equal(state.repo.last_synced_at, 'previous')
      assert.equal(state.repo.lease_until, null)
    },
  }
}

for (const endpoint of ['installation', 'access_tokens', 'commits', 'pulls']) {
  test(endpoint + ' rate limit keeps history and blocks early manual retry', async t => {
    const reset = Math.floor(Date.now() / 1000) + 600
    const response = new Response(null, {
      status: 403,
      headers: { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': String(reset), 'retry-after': '30' },
    })
    const state = fixture(t, { [endpoint]: response }, endpoint === 'installation' ? 0 : 12)
    const result = await state.run()
    assert.equal(result.error, 'rate_limited')
    assert.equal(result.retryAt, new Date(reset * 1000).toISOString())
    assert.equal(state.repo.next_sync_at, result.retryAt)
    state.assertPreserved()
    const count = state.fetch.mock.callCount()
    assert.equal((await state.run()).error, 'sync_deferred')
    assert.equal(state.fetch.mock.callCount(), count)
  })
}

test('a 429 on pull requests takes priority over a commit 404 and permits later recovery', async t => {
  const responses = {
    commits: new Response(null, { status: 404 }),
    pulls: new Response(null, { status: 429, headers: { 'Retry-After': '120' } }),
  }
  const state = fixture(t, responses)
  const start = Date.now()
  const result = await state.run()
  assert.equal(result.error, 'rate_limited')
  assert.ok(Date.parse(result.retryAt) >= start + 120000)
  state.assertPreserved()
  delete responses.commits
  delete responses.pulls
  state.repo.next_sync_at = new Date(0).toISOString()
  assert.equal((await state.run()).ok, true)
  assert.equal(state.repo.status, 'connected')
})

test('secondary limits without timing headers defer for at least a minute', async t => {
  const state = fixture(t, {
    commits: Response.json({ message: 'You have exceeded a secondary rate limit.' }, { status: 403 }),
  })
  const start = Date.now()
  const result = await state.run()
  assert.equal(result.error, 'rate_limited')
  assert.ok(Date.parse(result.retryAt) >= start + 60000)
  state.assertPreserved()
})

for (const status of [403, 404, 503]) {
  test('activity HTTP ' + status + ' alone does not confirm lost access', async t => {
    const state = fixture(t, { commits: new Response(null, { status }) })
    assert.equal((await state.run()).ok, false)
    state.assertPreserved()
  })
}

test('confirmed missing installation still removes activity', async t => {
  const state = fixture(t, {
    access_tokens: new Response(null, { status: 404 }),
    installation: new Response(null, { status: 404 }),
  })
  assert.equal((await state.run()).error, 'app_not_installed')
  assert.equal(state.repo.status, 'access_lost')
  assert.equal(state.deleted(), true)
})
