// Run with node --experimental-test-module-mocks --test tests/sessionExpiry.test.js
import assert from 'node:assert/strict'
import { mock, test } from 'node:test'

mock.module('../src/data/supabase.js', {
  exports: { isSupabaseConfigured: true, supabaseRequest: mock.fn() },
})

const storage = new Map()
globalThis.localStorage = {
  getItem: (key) => (storage.has(key) ? storage.get(key) : null),
  setItem: (key, value) => storage.set(key, String(value)),
  removeItem: (key) => storage.delete(key),
}

const { getTokenExpiryMs, isSessionExpired, loadStoredSession, saveSession } = await import(
  '../src/data/auth.js'
)

function makeJwt(payload) {
  const encode = (obj) => Buffer.from(JSON.stringify(obj)).toString('base64url')
  return `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode(payload)}.sig`
}

test('reads JWT exp claim in milliseconds and falls back to expires_at', () => {
  const expSeconds = 1_800_000_000
  const jwtSession = { access_token: makeJwt({ exp: expSeconds }) }
  assert.equal(getTokenExpiryMs(jwtSession), expSeconds * 1000)

  const fallbackSession = { access_token: 'opaque-token', expires_at: expSeconds }
  assert.equal(getTokenExpiryMs(fallbackSession), expSeconds * 1000)
  assert.equal(getTokenExpiryMs({ access_token: 'no-expiry' }), null)
})

test('detects expired and valid sessions accurately', () => {
  const now = 1_700_000_000_000
  const expired = { access_token: makeJwt({ exp: Math.floor(now / 1000) - 1 }) }
  const active = { access_token: makeJwt({ exp: Math.floor(now / 1000) + 60 }) }

  assert.equal(isSessionExpired(expired, now), true)
  assert.equal(isSessionExpired(active, now), false)
  assert.equal(isSessionExpired(null, now), false)
})

test('loadStoredSession clears and ignores an expired stored session', () => {
  const expired = { access_token: makeJwt({ exp: Math.floor(Date.now() / 1000) - 10 }) }
  saveSession(expired)
  assert.equal(loadStoredSession(), null)
  assert.equal(storage.has('capstone_tracker_session'), false)

  const active = { access_token: makeJwt({ exp: Math.floor(Date.now() / 1000) + 300 }) }
  saveSession(active)
  assert.deepEqual(loadStoredSession(), active)
})
