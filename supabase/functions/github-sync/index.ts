// Edge Function: POST /functions/v1/github-sync
// Supports both scheduled sync (x-sync-secret) and manual member "Sync now" (Bearer JWT + workspace_id).
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import {
  createAppJwt,
  createInstallationToken,
  fetchRepoActivity,
  lookupRepoInstallationId,
} from '../_shared/githubApp.ts'

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? ''
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
const SYNC_SECRET = Deno.env.get('GITHUB_SYNC_SECRET') ?? ''
const GITHUB_APP_ID = Deno.env.get('GITHUB_APP_ID') ?? ''
const GITHUB_APP_PRIVATE_KEY = Deno.env.get('GITHUB_APP_PRIVATE_KEY') ?? ''

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-sync-secret',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  })
}

async function syncSingleRepo(
  admin: ReturnType<typeof createClient>,
  appJwt: string,
  repo: { id: string; owner: string; name: string; installation_id: number },
) {
  const nowIso = new Date().toISOString()
  const sinceIso = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString()
  const nextSyncIso = new Date(Date.now() + 60 * 60 * 1000).toISOString()
  const leaseUntil = new Date(Date.now() + 5 * 60 * 1000).toISOString()

  await admin.from('github_repositories').update({ lease_until: leaseUntil }).eq('id', repo.id)

  let installationId = Number(repo.installation_id || 0)
  if (!installationId) {
    const lookup = await lookupRepoInstallationId(appJwt, repo.owner, repo.name)
    if (!lookup.ok) {
      if (lookup.status === 403 || lookup.status === 404) {
        await admin.from('github_contributions').delete().eq('repository_id', repo.id)
        await admin
          .from('github_repositories')
          .update({ status: 'access_lost', lease_until: null, next_sync_at: nextSyncIso })
          .eq('id', repo.id)
        return { id: repo.id, ok: false, error: 'app_not_installed' }
      }
      await admin
        .from('github_repositories')
        .update({ status: 'sync_error', lease_until: null, next_sync_at: nextSyncIso })
        .eq('id', repo.id)
      return { id: repo.id, ok: false, error: `installation_lookup_${lookup.status}` }
    }
    installationId = lookup.installationId
    await admin
      .from('github_repositories')
      .update({ installation_id: installationId })
      .eq('id', repo.id)
  }

  const tokenRes = await createInstallationToken(appJwt, installationId)
  if (!tokenRes.ok) {
    const nextStatus = tokenRes.status === 403 || tokenRes.status === 404 ? 'access_lost' : 'sync_error'
    if (nextStatus === 'access_lost') {
      await admin.from('github_contributions').delete().eq('repository_id', repo.id)
    }
    await admin
      .from('github_repositories')
      .update({ status: nextStatus, lease_until: null, next_sync_at: nextSyncIso })
      .eq('id', repo.id)
    return { id: repo.id, ok: false, error: `token_failed_${tokenRes.status}` }
  }

  const activityRes = await fetchRepoActivity(tokenRes.token, repo.owner, repo.name, sinceIso)
  if (!activityRes.ok) {
    const nextStatus = activityRes.status === 403 || activityRes.status === 404 ? 'access_lost' : 'sync_error'
    if (nextStatus === 'access_lost') {
      await admin.from('github_contributions').delete().eq('repository_id', repo.id)
    }
    await admin
      .from('github_repositories')
      .update({ status: nextStatus, lease_until: null, next_sync_at: nextSyncIso })
      .eq('id', repo.id)
    return { id: repo.id, ok: false, error: `fetch_failed_${activityRes.status}` }
  }

  if (activityRes.items.length > 0) {
    const rows = activityRes.items.map((item) => ({
      repository_id: repo.id,
      kind: item.kind,
      external_id: item.external_id,
      github_user_id: item.github_user_id,
      title: item.title,
      state: item.state,
      occurred_at: item.occurred_at,
    }))
    await admin
      .from('github_contributions')
      .upsert(rows, { onConflict: 'repository_id,kind,external_id' })
  }

  await admin
    .from('github_repositories')
    .update({
      status: 'connected',
      last_synced_at: nowIso,
      lease_until: null,
      next_sync_at: nextSyncIso,
    })
    .eq('id', repo.id)

  return { id: repo.id, ok: true, count: activityRes.items.length }
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS_HEADERS })
  if (req.method !== 'POST') return json(405, { error: 'method_not_allowed' })
  if (!GITHUB_APP_ID || !GITHUB_APP_PRIVATE_KEY) {
    return json(503, { error: 'github_app_not_configured' })
  }

  const admin = createClient(SUPABASE_URL, SERVICE_KEY)
  const syncSecretHeader = req.headers.get('x-sync-secret') ?? ''
  const authHeader = req.headers.get('authorization') ?? ''
  const isScheduler = Boolean(SYNC_SECRET && syncSecretHeader === SYNC_SECRET)

  let targetWorkspaceId = ''
  if (!isScheduler) {
    const jwt = authHeader.replace(/^Bearer\s+/i, '').trim()
    if (!jwt) return json(401, { error: 'unauthorized' })

    const { data: userData, error: userErr } = await admin.auth.getUser(jwt)
    if (userErr || !userData?.user) return json(401, { error: 'unauthorized' })

    const body = await req.json().catch(() => ({}))
    targetWorkspaceId = String(body?.workspace_id || '').trim()
    if (!targetWorkspaceId) return json(400, { error: 'workspace_id_required' })

    const { data: member } = await admin
      .from('workspace_members')
      .select('user_id')
      .eq('workspace_id', targetWorkspaceId)
      .eq('user_id', userData.user.id)
      .maybeSingle()
    if (!member) return json(403, { error: 'forbidden' })
  }

  const nowIso = new Date().toISOString()
  let query = admin
    .from('github_repositories')
    .select('id,owner,name,status,installation_id')
    .limit(10)

  if (targetWorkspaceId) {
    query = query.eq('workspace_id', targetWorkspaceId)
  } else {
    query = query.lte('next_sync_at', nowIso).neq('status', 'access_lost')
  }

  const { data: repos, error } = await query
  if (error) return json(500, { error: 'query_failed' })
  if (!repos || repos.length === 0) return json(200, { processed: 0, results: [] })

  const appJwt = await createAppJwt(GITHUB_APP_ID, GITHUB_APP_PRIVATE_KEY)
  const results = []
  for (const repo of repos) {
    results.push(await syncSingleRepo(admin, appJwt, repo))
  }

  return json(200, { processed: results.length, results })
})
