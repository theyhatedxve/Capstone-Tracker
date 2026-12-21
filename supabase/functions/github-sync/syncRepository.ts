import type { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import {
  createInstallationToken,
  fetchRepoActivity,
  type GitHubFailure,
  lookupRepoInstallationId,
} from '../_shared/githubApp.ts'

type Repository = {
  id: string
  owner: string
  name: string
  installation_id: number
  status: string
  next_sync_at: string
}

export async function syncSingleRepo(admin: ReturnType<typeof createClient>, appJwt: string, repo: Repository) {
  if (repo.status === 'access_lost') return { id: repo.id, ok: false, error: 'access_lost' }
  if (repo.status === 'sync_error' && Date.parse(repo.next_sync_at) > Date.now()) {
    return { id: repo.id, ok: false, error: 'sync_deferred', retryAt: repo.next_sync_at }
  }

  const nowIso = new Date().toISOString()
  const sinceIso = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString()
  const nextSyncIso = new Date(Date.now() + 60 * 60 * 1000).toISOString()
  const leaseUntil = new Date(Date.now() + 5 * 60 * 1000).toISOString()

  // Claim only the snapshot we read. A concurrent sync may have scheduled a retry.
  const { data: claim, error } = await admin.from('github_repositories')
    .update({ lease_until: leaseUntil })
    .eq('id', repo.id)
    .eq('next_sync_at', repo.next_sync_at)
    .or('lease_until.is.null,lease_until.lt.' + nowIso)
    .select('id')
    .maybeSingle()
  if (error || !claim) return { id: repo.id, ok: false, error: error ? 'claim_failed' : 'sync_busy' }

  async function failed(failure: GitHubFailure, stage: string) {
    // Only a missing repository installation confirms lost access.
    if (failure.status === 404 && stage !== 'installation_lookup') {
      const check = await lookupRepoInstallationId(appJwt, repo.owner, repo.name)
      if (!check.ok) {
        failure = check
        stage = 'installation_lookup'
      }
    }
    const lost = stage === 'installation_lookup' && failure.status === 404
    const { error: saveError } = await admin.from('github_repositories')
      .update({
        status: lost ? 'access_lost' : 'sync_error',
        lease_until: null,
        next_sync_at: failure.retryAt || nextSyncIso,
      })
      .eq('id', repo.id)
    if (saveError) return { id: repo.id, ok: false, error: 'sync_state_failed' }
    if (lost) {
      await admin.from('github_contributions').delete().eq('repository_id', repo.id)
      return { id: repo.id, ok: false, error: 'app_not_installed' }
    }
    return {
      id: repo.id,
      ok: false,
      error: failure.retryAt ? 'rate_limited' : stage + '_' + failure.status,
      retryAt: failure.retryAt,
    }
  }

  let installationId = Number(repo.installation_id || 0)
  if (!installationId) {
    const lookup = await lookupRepoInstallationId(appJwt, repo.owner, repo.name)
    if (!lookup.ok) return failed(lookup, 'installation_lookup')
    installationId = lookup.installationId
    await admin.from('github_repositories').update({ installation_id: installationId }).eq('id', repo.id)
  }

  const tokenRes = await createInstallationToken(appJwt, installationId)
  if (!tokenRes.ok) return failed(tokenRes, 'token_failed')

  const activityRes = await fetchRepoActivity(tokenRes.token, repo.owner, repo.name, sinceIso)
  if (!activityRes.ok) return failed(activityRes, 'fetch_failed')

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
