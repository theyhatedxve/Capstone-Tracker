// Edge Function: POST /functions/v1/github-authorize
// Saves a short-lived, single-use OAuth state bound to the caller and purpose.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? ''
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
const GITHUB_CLIENT_ID = Deno.env.get('GITHUB_APP_CLIENT_ID') ?? ''
const APP_ORIGIN = Deno.env.get('APP_ORIGIN') ?? 'http://localhost:5173'

async function sha256Hex(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value)
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, '0')).join('')
}

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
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
  if (!SUPABASE_URL || !SERVICE_KEY || !GITHUB_CLIENT_ID) {
    return json(503, { error: 'github_not_configured' })
  }

  const authHeader = req.headers.get('Authorization') ?? ''
  const token = authHeader.replace(/^Bearer\s+/i, '')
  if (!token) return json(401, { error: 'authentication_required' })

  const admin = createClient(SUPABASE_URL, SERVICE_KEY)
  const { data: userData, error: userErr } = await admin.auth.getUser(token)
  if (userErr || !userData?.user) return json(401, { error: 'invalid_session' })

  const body = await req.json().catch(() => null)
  const purpose = body?.purpose
  if (purpose !== 'link_identity' && purpose !== 'connect_repository') {
    return json(400, { error: 'invalid_purpose' })
  }

  let workspaceId: string | null = null
  let repoFullName: string | null = null

  if (purpose === 'connect_repository') {
    workspaceId = String(body?.workspace_id ?? '').trim()
    repoFullName = String(body?.repository_full_name ?? '').trim()
    if (!workspaceId || !/^[^/\s]+\/[^/\s]+$/.test(repoFullName)) {
      return json(400, { error: 'invalid_fields' })
    }
    const { data: ws } = await admin
      .from('workspaces')
      .select('leader_user_id')
      .eq('id', workspaceId)
      .maybeSingle()
    if (!ws || ws.leader_user_id !== userData.user.id) {
      return json(403, { error: 'not_available' })
    }
  }

  const rawState = crypto.randomUUID() + crypto.randomUUID().replace(/-/g, '')
  const stateDigest = await sha256Hex(rawState)
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString()

  const { error: insertErr } = await admin.from('github_authorization_requests').insert({
    state_digest: stateDigest,
    user_id: userData.user.id,
    purpose,
    workspace_id: workspaceId,
    repository_full_name: repoFullName,
    expires_at: expiresAt,
  })
  if (insertErr) return json(500, { error: 'state_persist_failed' })

  const callbackUrl = `${SUPABASE_URL}/functions/v1/github-callback`
  const params = new URLSearchParams({
    client_id: GITHUB_CLIENT_ID,
    redirect_uri: callbackUrl,
    state: rawState,
  })
  const authorizationUrl = `https://github.com/login/oauth/authorize?${params.toString()}`

  return json(200, { authorization_url: authorizationUrl, return_origin: APP_ORIGIN })
})
