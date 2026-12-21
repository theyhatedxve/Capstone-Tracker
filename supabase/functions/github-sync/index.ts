// Edge Function: POST /functions/v1/github-sync
// Supports both scheduled sync (x-sync-secret) and manual member "Sync now" (Bearer JWT + workspace_id).
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { createAppJwt } from '../_shared/githubApp.ts'
import { syncSingleRepo } from './syncRepository.ts'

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
    .select('id,owner,name,status,installation_id,next_sync_at')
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

  const writeFailed = results.some(result =>
    'error' in result && (result.error === 'claim_failed' || result.error === 'sync_state_failed')
  )
  if (writeFailed) {
    return json(500, { error: 'sync_write_failed', message: 'Could not save GitHub sync results. Try again later.', results })
  }
  return json(200, { processed: results.length, results })
})
