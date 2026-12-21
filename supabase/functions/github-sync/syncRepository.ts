import type { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import {
  createInstallationToken,
  fetchRepoActivity,
  type ContributionRow,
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
  try {
    const { data: claim, error } = await admin.from('github_repositories')
      .update({ lease_until: leaseUntil })
      .eq('id', repo.id)
      .eq('next_sync_at', repo.next_sync_at)
      .or('lease_until.is.null,lease_until.lt.' + nowIso)
      .select('id')
      .maybeSingle()
    if (error || !claim) return { id: repo.id, ok: false, error: error ? 'claim_failed' : 'sync_busy' }
  } catch {
    return { id: repo.id, ok: false, error: 'claim_failed' }
  }

  let installationId = Number(repo.installation_id || 0)

  async function finish(
    status: 'connected' | 'access_lost' | 'sync_error',
    nextSyncAt: string,
    items: ContributionRow[] = [],
  ) {
    try {
      const { data, error } = await admin.rpc('finish_github_sync', {
        p_repository_id: repo.id,
        p_lease_until: leaseUntil,
        p_expected_next_sync_at: repo.next_sync_at,
        p_status: status,
        p_next_sync_at: nextSyncAt,
        p_installation_id: installationId,
        p_items: items,
      })
      if (error || data == null) return 'sync_state_failed'
      return data === true ? null : 'sync_superseded'
    } catch {
      return 'sync_state_failed'
    }
  }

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
    const saveError = await finish(lost ? 'access_lost' : 'sync_error', failure.retryAt || nextSyncIso)
    if (saveError) return { id: repo.id, ok: false, error: saveError }
    if (lost) return { id: repo.id, ok: false, error: 'app_not_installed' }
    return {
      id: repo.id,
      ok: false,
      error: failure.retryAt ? 'rate_limited' : stage + '_' + failure.status,
      retryAt: failure.retryAt,
    }
  }

  if (!installationId) {
    const lookup = await lookupRepoInstallationId(appJwt, repo.owner, repo.name)
    if (!lookup.ok) return failed(lookup, 'installation_lookup')
    installationId = lookup.installationId
  }

  const tokenRes = await createInstallationToken(appJwt, installationId)
  if (!tokenRes.ok) return failed(tokenRes, 'token_failed')

  const activityRes = await fetchRepoActivity(tokenRes.token, repo.owner, repo.name, sinceIso)
  if (!activityRes.ok) return failed(activityRes, 'fetch_failed')

  const saveError = await finish('connected', nextSyncIso, activityRes.items)
  if (saveError) {
    // A rolled-back transaction leaves our lease intact. A newer owner is protected by the RPC.
    if (saveError === 'sync_state_failed') await finish('sync_error', nextSyncIso)
    return { id: repo.id, ok: false, error: saveError }
  }
  return { id: repo.id, ok: true, count: activityRes.items.length }
}
