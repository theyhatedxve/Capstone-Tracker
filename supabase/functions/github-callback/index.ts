// Edge Function: GET /functions/v1/github-callback
// Consumes single-use state, exchanges OAuth code, verifies identity or repo admin rights.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { createAppJwt, lookupRepoInstallationId } from '../_shared/githubApp.ts'

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? ''
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
const GITHUB_APP_ID = Deno.env.get('GITHUB_APP_ID') ?? ''
const GITHUB_APP_PRIVATE_KEY = Deno.env.get('GITHUB_APP_PRIVATE_KEY') ?? ''
const GITHUB_APP_INSTALL_URL = (
  Deno.env.get('GITHUB_APP_INSTALL_URL') ?? 'https://github.com/apps/capstone-tracker-dev/installations/new'
).trim()
const CLIENT_ID = Deno.env.get('GITHUB_APP_CLIENT_ID') ?? ''
const CLIENT_SECRET = Deno.env.get('GITHUB_APP_CLIENT_SECRET') ?? ''
const APP_ORIGIN = (Deno.env.get('APP_ORIGIN') ?? 'http://localhost:5173').replace(/\/+$/, '')

async function sha256Hex(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value)
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, '0')).join('')
}

function redirect(path: string) {
  return Response.redirect(`${APP_ORIGIN}${path}`, 302)
}

Deno.serve(async (req: Request) => {
  const url = new URL(req.url)
  const code = url.searchParams.get('code') ?? ''
  const state = url.searchParams.get('state') ?? ''
  if (!code || !state) return redirect('/account?github=error')

  const admin = createClient(SUPABASE_URL, SERVICE_KEY)
  const stateDigest = await sha256Hex(state)

  // Consume state once.
  const { data: reqRow } = await admin
    .from('github_authorization_requests')
    .delete()
    .eq('state_digest', stateDigest)
    .select('*')
    .maybeSingle()

  if (!reqRow || new Date(reqRow.expires_at).getTime() <= Date.now()) {
    return redirect('/account?github=expired')
  }

  // Exchange code for a short-lived user access token (discarded after verification).
  const tokenRes = await fetch('https://github.com/login/oauth/access_token', {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({ client_id: CLIENT_ID, client_secret: CLIENT_SECRET, code }),
  })
  const tokenJson = await tokenRes.json().catch(() => null)
  const userToken = tokenJson?.access_token
  if (!userToken) return redirect('/account?github=auth_failed')

  const ghHeaders = {
    Authorization: `Bearer ${userToken}`,
    Accept: 'application/vnd.github+json',
    'User-Agent': 'Capstone-Tracker',
  }

  if (reqRow.purpose === 'link_identity') {
    const meRes = await fetch('https://api.github.com/user', { headers: ghHeaders })
    if (!meRes.ok) return redirect('/account?github=auth_failed')
    const me = await meRes.json()

    const { error } = await admin.from('github_identities').upsert({
      user_id: reqRow.user_id,
      github_user_id: me.id,
      github_login: me.login,
      linked_at: new Date().toISOString(),
    })
    if (error) return redirect('/account?github=duplicate_identity')
    return redirect('/account?github=linked')
  }

  // connect_repository: verify leadership still holds and caller is repo admin.
  const workspaceId = reqRow.workspace_id
  const repoFullName = reqRow.repository_full_name
  const { data: ws } = await admin
    .from('workspaces')
    .select('leader_user_id')
    .eq('id', workspaceId)
    .maybeSingle()
  if (!ws || ws.leader_user_id !== reqRow.user_id) {
    return redirect(`/workspaces/${workspaceId}/github?status=denied`)
  }

  const repoRes = await fetch(`https://api.github.com/repos/${repoFullName}`, { headers: ghHeaders })
  if (!repoRes.ok) return redirect(`/workspaces/${workspaceId}/github?status=repo_unavailable`)
  const repo = await repoRes.json()
  if (!repo?.permissions?.admin) {
    return redirect(`/workspaces/${workspaceId}/github?status=admin_required`)
  }

  const [owner, name] = String(repo.full_name).split('/')
  let installationId = 0
  let needsInstallRedirect = false
  if (GITHUB_APP_ID && GITHUB_APP_PRIVATE_KEY) {
    try {
      const appJwt = await createAppJwt(GITHUB_APP_ID, GITHUB_APP_PRIVATE_KEY)
      const lookup = await lookupRepoInstallationId(appJwt, owner, name)
      if (lookup.ok) {
        installationId = lookup.installationId
      } else if (lookup.status === 404) {
        needsInstallRedirect = true
      }
    } catch {
      // Leave 0 so github-sync can retry installation lookup on first sync.
    }
  }

  const { error: saveErr } = await admin.from('github_repositories').upsert(
    {
      workspace_id: workspaceId,
      github_repository_id: repo.id,
      installation_id: installationId,
      owner,
      name,
      status: 'connected',
      connected_by: reqRow.user_id,
      connected_at: new Date().toISOString(),
      next_sync_at: new Date().toISOString(),
    },
    { onConflict: 'workspace_id' },
  )
  if (saveErr) return redirect(`/workspaces/${workspaceId}/github?status=error`)

  if (needsInstallRedirect) {
    return Response.redirect(GITHUB_APP_INSTALL_URL, 302)
  }

  return redirect(`/workspaces/${workspaceId}/github?status=connected`)
})
