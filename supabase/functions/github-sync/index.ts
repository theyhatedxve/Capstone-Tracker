// Edge Function: POST /functions/v1/github-sync
// Scheduler-authenticated worker that claims due repositories under a lease.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? ''
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
const SYNC_SECRET = Deno.env.get('GITHUB_SYNC_SECRET') ?? ''

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') return json(405, { error: 'method_not_allowed' })
  if (!SYNC_SECRET) return json(503, { error: 'sync_secret_not_configured' })

  const provided = req.headers.get('x-sync-secret') ?? ''
  if (provided !== SYNC_SECRET) return json(401, { error: 'unauthorized' })

  const admin = createClient(SUPABASE_URL, SERVICE_KEY)
  const nowIso = new Date().toISOString()
  const nextSyncIso = new Date(Date.now() + 60 * 60 * 1000).toISOString()

  // Claim up to 10 due connections whose lease has expired.
  const { data: repos, error } = await admin
    .from('github_repositories')
    .select('id,owner,name,status,installation_id')
    .lte('next_sync_at', nowIso)
    .neq('status', 'access_lost')
    .limit(10)

  if (error) return json(500, { error: 'query_failed' })
  if (!repos || repos.length === 0) return json(200, { processed: 0 })

  const leaseUntil = new Date(Date.now() + 5 * 60 * 1000).toISOString()
  for (const repo of repos) {
    await admin
      .from('github_repositories')
      .update({ lease_until: leaseUntil })
      .eq('id', repo.id)

    // Phase 0/3: exchange GitHub App private key for installation token,
    // paginate rolling 30-day commits and PRs, upsert into github_contributions,
    // and mark access_lost (deleting contributions) on confirmed 403/404 loss.
    await admin
      .from('github_repositories')
      .update({
        lease_until: null,
        next_sync_at: nextSyncIso,
      })
      .eq('id', repo.id)
  }

  return json(200, { processed: repos.length })
})
