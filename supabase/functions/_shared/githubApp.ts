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

function pemToDer(pem: string): ArrayBuffer {
  const normalized = pem.replace(/\\n/g, '\n')
  const base64 = normalized
    .replace(/-----BEGIN [A-Z ]+-----/g, '')
    .replace(/-----END [A-Z ]+-----/g, '')
    .replace(/\s+/g, '')
  const binary = atob(base64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i)
  }
  return bytes.buffer
}

export async function createAppJwt(appId: string, privateKeyPem: string): Promise<string> {
  const now = Math.floor(Date.now() / 1000)
  const header = base64UrlEncode(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))
  const payload = base64UrlEncode(JSON.stringify({ iat: now - 60, exp: now + 540, iss: appId }))
  const unsigned = `${header}.${payload}`

  const key = await crypto.subtle.importKey(
    'pkcs8',
    pemToDer(privateKeyPem),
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

export async function lookupRepoInstallationId(
  appJwt: string,
  owner: string,
  name: string,
): Promise<{ ok: true; installationId: number } | { ok: false; status: number }> {
  const res = await fetch(`${GH_API}/repos/${owner}/${name}/installation`, {
    headers: ghHeaders(appJwt),
  })
  if (!res.ok) return { ok: false, status: res.status }
  const data = await res.json()
  return { ok: true, installationId: Number(data.id) }
}

export async function createInstallationToken(
  appJwt: string,
  installationId: number,
): Promise<{ ok: true; token: string } | { ok: false; status: number }> {
  const res = await fetch(`${GH_API}/app/installations/${installationId}/access_tokens`, {
    method: 'POST',
    headers: ghHeaders(appJwt),
  })
  if (!res.ok) return { ok: false, status: res.status }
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
): Promise<{ ok: true; items: ContributionRow[] } | { ok: false; status: number }> {
  const sinceMs = new Date(sinceIso).getTime()
  const headers = ghHeaders(token)

  const [commitsRes, pullsRes] = await Promise.all([
    fetch(`${GH_API}/repos/${owner}/${name}/commits?since=${encodeURIComponent(sinceIso)}&per_page=100`, { headers }),
    fetch(`${GH_API}/repos/${owner}/${name}/pulls?state=all&sort=updated&direction=desc&per_page=100`, { headers }),
  ])

  if (!commitsRes.ok) return { ok: false, status: commitsRes.status }
  if (!pullsRes.ok) return { ok: false, status: pullsRes.status }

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
