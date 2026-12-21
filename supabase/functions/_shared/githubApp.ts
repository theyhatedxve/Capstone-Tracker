// Shared GitHub App authentication and read-only activity helpers for Edge Functions.

const GH_API = 'https://api.github.com'

function base64UrlEncode(input: Uint8Array | string): string {
  const bytes = typeof input === 'string' ? new TextEncoder().encode(input) : input
  let binary = ''
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i])
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')
}

function derLen(len: number): Uint8Array {
  if (len < 128) return new Uint8Array([len])
  const bytes: number[] = []
  let n = len
  while (n > 0) {
    bytes.unshift(n & 0xff)
    n >>= 8
  }
  return new Uint8Array([0x80 | bytes.length, ...bytes])
}

function concatBytes(...parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((sum, p) => sum + p.length, 0)
  const out = new Uint8Array(total)
  let offset = 0
  for (const part of parts) {
    out.set(part, offset)
    offset += part.length
  }
  return out
}

function wrapPkcs1AsPkcs8(pkcs1: Uint8Array): ArrayBuffer {
  const version = new Uint8Array([0x02, 0x01, 0x00])
  const rsaOid = new Uint8Array([0x30, 0x0d, 0x06, 0x09, 0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x01, 0x01, 0x01, 0x05, 0x00])
  const keyOctet = concatBytes(new Uint8Array([0x04]), derLen(pkcs1.length), pkcs1)
  const body = concatBytes(version, rsaOid, keyOctet)
  return concatBytes(new Uint8Array([0x30]), derLen(body.length), body).buffer
}

function pemToPkcs8Der(pem: string): ArrayBuffer {
  const normalized = pem.replace(/\\n/g, '\n')
  const isPkcs1 = normalized.includes('BEGIN RSA PRIVATE KEY')
  const base64 = normalized
    .replace(/-----BEGIN [A-Z ]+-----/g, '')
    .replace(/-----END [A-Z ]+-----/g, '')
    .replace(/\s+/g, '')
  const binary = atob(base64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i)
  }
  return isPkcs1 ? wrapPkcs1AsPkcs8(bytes) : bytes.buffer
}

export async function createAppJwt(appId: string, privateKeyPem: string): Promise<string> {
  const now = Math.floor(Date.now() / 1000)
  const header = base64UrlEncode(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))
  const payload = base64UrlEncode(JSON.stringify({ iat: now - 60, exp: now + 540, iss: appId }))
  const unsigned = `${header}.${payload}`

  const key = await crypto.subtle.importKey(
    'pkcs8',
    pemToPkcs8Der(privateKeyPem),
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  const sig = await crypto.subtle.sign(
    'RSASSA-PKCS1-v1_5',
    key,
    new TextEncoder().encode(unsigned),
  )
  return `${unsigned}.${base64UrlEncode(new Uint8Array(sig))}`
}

function ghHeaders(token: string) {
  return {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'User-Agent': 'Capstone-Tracker',
  }
}

export type GitHubFailure = { ok: false; status: number; retryAt?: string }

async function githubFailure(response: Response): Promise<GitHubFailure> {
  const { status, headers } = response
  const failure: GitHubFailure = { ok: false, status }
  if (status !== 403 && status !== 429) return failure

  const retryAfter = headers.get('retry-after')
  const exhausted = headers.get('x-ratelimit-remaining') === '0'
  if (status === 403 && !exhausted && !retryAfter) {
    // Secondary limits can arrive with only a message, even with quota left.
    const message = await response.text().catch(() => '')
    if (!/rate limit|abuse detection/i.test(message)) return failure
  }

  const now = Date.now()
  const retry = retryAfter && /^\d+$/.test(retryAfter)
    ? now + Number(retryAfter) * 1000
    : Date.parse(retryAfter || '')
  const reset = exhausted ? Number(headers.get('x-ratelimit-reset')) * 1000 : 0
  const deadlines = [retry, reset].filter(time => time > now && Number.isFinite(new Date(time).getTime()))
  failure.retryAt = new Date(deadlines.length ? Math.max(...deadlines) : now + 60_000).toISOString()
  return failure
}

export async function lookupRepoInstallationId(
  appJwt: string,
  owner: string,
  name: string,
): Promise<{ ok: true; installationId: number } | GitHubFailure> {
  const res = await fetch(`${GH_API}/repos/${owner}/${name}/installation`, {
    headers: ghHeaders(appJwt),
  })
  if (!res.ok) return githubFailure(res)
  const data = await res.json()
  return { ok: true, installationId: Number(data.id) }
}

export async function createInstallationToken(
  appJwt: string,
  installationId: number,
): Promise<{ ok: true; token: string } | GitHubFailure> {
  const res = await fetch(`${GH_API}/app/installations/${installationId}/access_tokens`, {
    method: 'POST',
    headers: ghHeaders(appJwt),
  })
  if (!res.ok) return githubFailure(res)
  const data = await res.json()
  return { ok: true, token: String(data.token) }
}

export interface ContributionRow {
  kind: 'commit' | 'pull_request'
  external_id: string
  github_user_id: number
  title: string
  state: string
  occurred_at: string
}

export async function fetchRepoActivity(
  token: string,
  owner: string,
  name: string,
  sinceIso: string,
): Promise<{ ok: true; items: ContributionRow[] } | GitHubFailure> {
  const sinceMs = new Date(sinceIso).getTime()
  const headers = ghHeaders(token)

  const [commitsRes, pullsRes] = await Promise.all([
    fetch(`${GH_API}/repos/${owner}/${name}/commits?since=${encodeURIComponent(sinceIso)}&per_page=100`, { headers }),
    fetch(`${GH_API}/repos/${owner}/${name}/pulls?state=all&sort=updated&direction=desc&per_page=100`, { headers }),
  ])

  const failures = await Promise.all([commitsRes, pullsRes].filter(res => !res.ok).map(githubFailure))
  if (failures.length) {
    // A simultaneous 404 must never mask a rate limit on the other request.
    return failures.reduce((latest, next) => (next.retryAt || '') > (latest.retryAt || '') ? next : latest)
  }

  const commits = (await commitsRes.json()) as Array<Record<string, any>>
  const pulls = (await pullsRes.json()) as Array<Record<string, any>>
  const items: ContributionRow[] = []

  for (const c of commits) {
    const ghId = c?.author?.id
    const sha = c?.sha
    if (!ghId || !sha) continue
    const message = String(c?.commit?.message || '').split('\n')[0].trim().slice(0, 200)
    const occurredAt = c?.commit?.author?.date || c?.commit?.committer?.date || new Date().toISOString()
    items.push({
      kind: 'commit',
      external_id: String(sha),
      github_user_id: Number(ghId),
      title: message || String(sha).slice(0, 7),
      state: 'committed',
      occurred_at: occurredAt,
    })
  }

  for (const pr of pulls) {
    const ghId = pr?.user?.id
    const updatedAt = pr?.updated_at || pr?.created_at
    if (!ghId || !pr?.number) continue
    if (updatedAt && new Date(updatedAt).getTime() < sinceMs) continue
    const state = pr.merged_at ? 'Merged' : pr.state === 'open' ? 'Open' : 'Closed'
    items.push({
      kind: 'pull_request',
      external_id: String(pr.number),
      github_user_id: Number(ghId),
      title: `PR #${pr.number} · ${String(pr.title || '').slice(0, 180)}`,
      state,
      occurred_at: updatedAt || new Date().toISOString(),
    })
  }

  return { ok: true, items }
}
