import assert from 'node:assert/strict'
import { syncSingleRepo } from '../../supabase/functions/github-sync/syncRepository.ts'

export function syncFixture(installationId = 42) {
  const repo = {
    id: 'repo', owner: 'team', name: 'project', installation_id: installationId,
    status: 'connected', next_sync_at: new Date(0).toISOString(), last_synced_at: 'previous',
  }
  const writes = []
  let deleted = false
  const admin = {
    from(table) {
      assert.equal(table, 'github_repositories')
      return {
        update(changes) { Object.assign(repo, changes); return this },
        eq() { return this },
        or() { return this },
        select() { return this },
        maybeSingle() { return { data: { id: repo.id } } },
      }
    },
    rpc(name, args) {
      assert.equal(name, 'finish_github_sync')
      assert.equal(args.p_repository_id, repo.id)
      assert.equal(args.p_lease_until, repo.lease_until)
      assert.equal(args.p_expected_next_sync_at, repo.next_sync_at)
      repo.status = args.p_status
      repo.next_sync_at = args.p_next_sync_at
      repo.installation_id = args.p_installation_id
      repo.lease_until = null
      if (repo.status === 'connected') {
        repo.last_synced_at = 'current'
        writes.push(...args.p_items)
      }
      if (repo.status === 'access_lost') deleted = true
      return { data: true, error: null }
    },
  }
  return {
    repo, admin, writes, deleted: () => deleted,
    run: () => syncSingleRepo(admin, 'fixture', { ...repo }),
  }
}
