import assert from 'node:assert/strict'
import { test } from 'node:test'
import { syncSingleRepo } from '../supabase/functions/github-sync/syncRepository.ts'

function page(rows, next) {
  const headers = next ? { Link: `<https://api.github.com/repositories/42/items?page=${next}>; rel="next"` } : {}
  return Response.json(rows, { headers })
}

function commit(id) {
  return { sha: String(id), author: { id: 1 }, commit: { message: 'change' } }
}

function pull(number, updated = new Date().toISOString()) {
  return { number, user: { id: 2 }, updated_at: updated, state: 'closed' }
}

function setup(t, respond) {
  const repo = {
    id: 'repo', owner: 'team', name: 'project', installation_id: 42,
    status: 'connected', next_sync_at: new Date(0).toISOString(), last_synced_at: 'previous',
  }
  const requests = []
  const writes = []
  t.mock.method(globalThis, 'fetch', async url => {
    const { pathname, searchParams } = new URL(url)
    const endpoint = pathname.split('/').at(-1)
    if (endpoint === 'access_tokens') return Response.json({ token: 'fixture' })
    requests.push({ endpoint, searchParams })
    return respond(endpoint, Number(searchParams.get('page') || 1))
  })
  const admin = {
    from(table) {
      return {
        update(changes) {
          assert.equal(table, 'github_repositories')
          Object.assign(repo, changes)
          return this
        },
        eq() { return this },
        or() { return this },
        select() { return this },
        maybeSingle() { return { data: { id: repo.id } } },
        upsert(rows) {
          assert.equal(table, 'github_contributions')
          writes.push(...rows)
          return { error: null }
        },
      }
    },
  }
  return { requests, writes, repo, run: () => syncSingleRepo(admin, 'fixture', { ...repo }) }
}

test('sync imports 205 commits and 101 pull requests, including closed PRs, without duplicates', async t => {
  const state = setup(t, (endpoint, number) => {
    if (endpoint === 'commits') {
      if (number === 3) return page([200, 201, 202, 203, 204, 205].map(commit))
      if (number <= 2) return page(Array.from({ length: 100 }, (_, i) => commit((number - 1) * 100 + i + 1)), number + 1)
    }
    if (endpoint === 'pulls') {
      if (number === 1) return page(Array.from({ length: 100 }, (_, i) => pull(i + 1)), 2)
      if (number === 2) return page([pull(100), pull(101), pull(102, '2000-01-01')], 3)
    }
    throw new Error('Unexpected page')
  })
  const result = await state.run()
  assert.equal(result.count, 306)
  const commits = state.writes.filter(row => row.kind === 'commit')
  const pulls = state.writes.filter(row => row.kind === 'pull_request')
  assert.equal(new Set(commits.map(row => row.external_id)).size, 205)
  assert.equal(new Set(pulls.map(row => row.external_id)).size, 101)
  assert.equal(pulls.at(-1).external_id, '101')
  assert.equal(pulls.at(-1).state, 'Closed')
  assert.equal(state.requests.length, 5)
  const since = state.requests[0].searchParams.get('since')
  assert.ok(since)
  for (const { endpoint, searchParams } of state.requests) {
    assert.equal(searchParams.get('per_page'), '100')
    if (endpoint === 'commits') assert.equal(searchParams.get('since'), since)
    else {
      assert.equal(searchParams.get('state'), 'all')
      assert.equal(searchParams.get('sort'), 'updated')
      assert.equal(searchParams.get('direction'), 'desc')
    }
  }
})

for (const status of [429, 503]) {
  test('page two HTTP ' + status + ' leaves the previous snapshot untouched', async t => {
    const state = setup(t, (endpoint, number) => {
      if (endpoint === 'commits') return page([commit(1)])
      if (number === 1) return page([pull(1)], 2)
      return new Response(null, { status, headers: { 'retry-after': '90' } })
    })
    const result = await state.run()
    assert.equal(result.error, status === 429 ? 'rate_limited' : 'fetch_failed_503')
    assert.equal(state.repo.status, 'sync_error')
    assert.equal(state.repo.last_synced_at, 'previous')
    assert.equal(state.writes.length, 0)
    if (status === 429) assert.equal(state.repo.next_sync_at, result.retryAt)
  })
}
