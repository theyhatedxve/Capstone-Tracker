import { useEffect, useState } from 'react'
import { useSession } from '../app/useSession.js'
import { Button } from '../components/Button.jsx'
import { GitHubInstallGuide } from '../components/GitHubInstallGuide.jsx'
import { SkeletonGitHub } from '../components/LoadingSkeleton.jsx'
import { NoticeBanner } from '../components/NoticeBanner.jsx'
import { StatusBadge } from '../components/StatusBadge.jsx'
import { WorkspaceShell } from '../components/WorkspaceShell.jsx'
import {
  disconnectGitHubRepository,
  readGitHubActivity,
  startGitHubAuthorization,
  syncGitHubRepository,
} from '../data/github.js'
import { isSupabaseConfigured } from '../data/supabase.js'
import { formatShortDate, loadWorkspaceBundle } from '../data/workspaceData.js'

const STATUS_MESSAGES = {
  connected: { tone: 'success', text: 'Repository connected! First sync is pending.' },
  repo_unavailable: {
    tone: 'error',
    text: 'Could not access that repository. Check the exact owner/repository name and make sure the GitHub App is installed on it.',
  },
  admin_required: {
    tone: 'error',
    text: 'Repository admin permissions are required to connect a repository.',
  },
  denied: {
    tone: 'error',
    text: 'Only the workspace leader can connect a repository.',
  },
  error: {
    tone: 'error',
    text: 'Could not save the repository connection. Please try again.',
  },
}

function readInitialStatusNotice() {
  const code = new URLSearchParams(window.location.search).get('status')
  return code && STATUS_MESSAGES[code] ? STATUS_MESSAGES[code] : null
}

export function GitHubPage({ workspaceId }) {
  const { user, accessToken, displayName, navigate } = useSession()
  const [workspace, setWorkspace] = useState(null)
  const [members, setMembers] = useState([])
  const [isLeader, setIsLeader] = useState(false)
  const [activityState, setActivityState] = useState({
    connected: false,
    status: 'not_connected',
    repository: '',
    last_synced_at: null,
    activity: [],
  })
  const [memberFilter, setMemberFilter] = useState('')
  const [repoInput, setRepoInput] = useState('')
  const [loading, setLoading] = useState(isSupabaseConfigured)
  const [feedback, setFeedback] = useState(() => readInitialStatusNotice())
  const [busy, setBusy] = useState(false)

  async function refresh(selectedMemberId = memberFilter) {
    const [bundle, gh] = await Promise.all([
      loadWorkspaceBundle({ workspaceId, userId: user?.id, accessToken }),
      readGitHubActivity({
        workspaceId,
        memberUserId: selectedMemberId || null,
        accessToken,
      }),
    ])
    setWorkspace(bundle.workspace)
    setMembers(bundle.members)
    setIsLeader(bundle.isLeader)
    setActivityState(
      gh || { connected: false, status: 'not_connected', repository: '', last_synced_at: null, activity: [] },
    )
  }

  useEffect(() => {
    if (!isSupabaseConfigured || !accessToken) return
    let active = true
    refresh()
      .catch((error) => {
        if (active) setFeedback({ tone: 'error', text: error.message })
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workspaceId, user?.id, accessToken, memberFilter])

  const items = Array.isArray(activityState.activity) ? activityState.activity : []
  const prs = items.filter((item) => item.kind === 'pull_request')
  const commits = items.filter((item) => item.kind === 'commit')
  const status = activityState.status || 'not_connected'

  async function handleConnect() {
    if (!/^[^/\s]+\/[^/\s]+$/.test(repoInput.trim())) {
      setFeedback({ tone: 'error', text: 'Enter the exact owner/repository name.' })
      return
    }
    setBusy(true)
    setFeedback(null)
    try {
      const res = await startGitHubAuthorization({
        purpose: 'connect_repository',
        workspaceId,
        repositoryFullName: repoInput,
        accessToken,
      })
      if (res?.authorization_url) {
        window.location.assign(res.authorization_url)
        return
      }
      setFeedback({ tone: 'error', text: 'GitHub authorization URL was not returned.' })
    } catch (error) {
      setFeedback({ tone: 'error', text: error.message })
    } finally {
      setBusy(false)
    }
  }

  async function handleDisconnect() {
    setBusy(true)
    setFeedback(null)
    try {
      await disconnectGitHubRepository({ workspaceId, accessToken })
      setRepoInput('')
      await refresh('')
      setFeedback({ tone: 'info', text: 'Repository disconnected and imported activity removed.' })
    } catch (error) {
      setFeedback({ tone: 'error', text: error.message })
    } finally {
      setBusy(false)
    }
  }

  async function handleSyncNow() {
    setBusy(true)
    setFeedback(null)
    try {
      const res = await syncGitHubRepository({ workspaceId, accessToken })
      const first = res?.results?.[0]
      await refresh(memberFilter)
      if (first && !first.ok) {
        setFeedback({ tone: 'error', text: `Sync failed (${first.error}). Verify the GitHub App is installed on this repository.` })
      } else {
        setFeedback({ tone: 'success', text: `GitHub sync complete (${first?.count ?? 0} items fetched).` })
      }
    } catch (error) {
      setFeedback({ tone: 'error', text: error.message })
    } finally {
      setBusy(false)
    }
  }

  return (
    <WorkspaceShell
      workspaceId={workspaceId}
      workspaceName={workspace?.name || (loading ? 'Loading...' : 'Workspace')}
      roleLabel={isLeader ? 'Leader' : 'Teammate'}
      activeSection="github"
      displayName={displayName}
      onNavigate={navigate}
    >
      <div className="app-header">
        <div className="page-heading-group">
          <div className="list-row-title-group">
            <h1 className="page-title">GitHub activity</h1>
            {status === 'connected' ? (
              <StatusBadge tone="done">Connected</StatusBadge>
            ) : status === 'sync_error' ? (
              <StatusBadge tone="stale">Sync stale</StatusBadge>
            ) : status === 'access_lost' ? (
              <StatusBadge tone="access_lost">Access lost</StatusBadge>
            ) : (
              <StatusBadge tone="todo">Not connected</StatusBadge>
            )}
          </div>
          <p className="field-helper">
            {activityState.repository
              ? `${activityState.repository} · Last successful sync: ${activityState.last_synced_at ? formatShortDate(activityState.last_synced_at) : 'Pending first sync'} · Rolling 30-day window`
              : 'Connect a single GitHub repository for this workspace.'}
          </p>
        </div>

        {status === 'connected' || status === 'sync_error' ? (
          <div className="app-header-actions">
            <Button variant="secondary" onClick={handleSyncNow} disabled={busy}>
              {busy ? 'Syncing...' : 'Sync now'}
            </Button>
            {isLeader ? (
              <Button variant="danger" onClick={handleDisconnect} disabled={busy}>
                Disconnect repo
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>

      {feedback ? <NoticeBanner tone={feedback.tone}>{feedback.text}</NoticeBanner> : null}

      {loading ? (
        <SkeletonGitHub />
      ) : status === 'not_connected' ? (
        <div className={isLeader ? 'github-grid' : undefined}>
          <section className="panel panel-padded">
            <div><StatusBadge tone="todo">Not connected</StatusBadge></div>
            <h2 className="panel-title">Connect a GitHub repository</h2>
            <p className="panel-description">
              Connect one repository per workspace to view attributed commits and pull requests
              alongside progress updates. Read-only Contents and Pull requests access.
            </p>
            {isLeader ? (
              <>
                <label className="sr-only" htmlFor="repo-full-name">Repository name</label>
                <input
                  id="repo-full-name"
                  type="text"
                  className="field-input"
                  placeholder="owner/repository"
                  value={repoInput}
                  onChange={(e) => setRepoInput(e.target.value)}
                />
                <Button fullWidth onClick={handleConnect} disabled={busy}>
                  Authorize GitHub App
                </Button>
              </>
            ) : (
              <p className="field-helper">Ask your workspace leader to connect the team repository.</p>
            )}
          </section>
          {isLeader ? <GitHubInstallGuide /> : null}
        </div>
      ) : status === 'access_lost' ? (
        <div className={isLeader ? 'github-grid' : undefined}>
          <section className="panel panel-padded">
            <div><StatusBadge tone="access_lost">Access lost</StatusBadge></div>
            <h2 className="panel-title">Repository access was removed</h2>
            <div className="state-alert-box state-alert-error" role="alert">
              Imported activity is hidden because the GitHub App no longer has access to{' '}
              {activityState.repository}.
            </div>
            {isLeader ? (
              <Button fullWidth onClick={handleDisconnect} disabled={busy}>
                Reset connection
              </Button>
            ) : null}
          </section>
          {isLeader ? <GitHubInstallGuide /> : null}
        </div>
      ) : (
        <>
          {status === 'sync_error' ? (
            <div className="state-alert-box state-alert-stale" role="status">
              Showing last successful snapshot while the next scheduled sync retries.
            </div>
          ) : null}

          <div className="filter-bar">
            <p className="panel-description">
              Kept separate from teammate progress notes. Showing verified GitHub accounts only.
            </p>
            {isLeader ? (
              <>
                <label className="sr-only" htmlFor="gh-member-filter">Filter by member</label>
                <select
                  id="gh-member-filter"
                  className="filter-select"
                  value={memberFilter}
                  onChange={(e) => setMemberFilter(e.target.value)}
                >
                  <option value="">Member: All linked</option>
                  {members.map((m) => (
                    <option key={m.id} value={m.id}>{m.name}</option>
                  ))}
                </select>
              </>
            ) : null}
          </div>

          <div className="github-grid">
            <section className="panel" aria-label="Pull requests">
              <div className="panel-header">
                <h2 className="panel-title">Pull requests</h2>
                <span className="panel-meta tabular-nums">{prs.length} shown</span>
              </div>
              {prs.length === 0 ? (
                <div className="list-row"><p className="panel-description">No attributed pull requests yet.</p></div>
              ) : (
                prs.map((pr) => (
                  <div key={pr.external_id} className="list-row">
                    <div className="list-row-top">
                      <span className="workspace-name" style={{ fontSize: 14 }}>{pr.title || `PR #${pr.external_id}`}</span>
                      <StatusBadge tone={pr.state === 'merged' ? 'done' : pr.state === 'open' ? 'in_progress' : 'todo'}>
                        {pr.state || 'Synced'}
                      </StatusBadge>
                    </div>
                    <p className="field-helper">@{pr.github_login} · {formatShortDate(pr.occurred_at)}</p>
                  </div>
                ))
              )}
            </section>

            <section className="panel" aria-label="Commits on default branch">
              <div className="panel-header">
                <h2 className="panel-title">Commits (default branch)</h2>
                <span className="panel-meta tabular-nums">{commits.length} shown</span>
              </div>
              {commits.length === 0 ? (
                <div className="list-row"><p className="panel-description">No attributed commits yet.</p></div>
              ) : (
                commits.map((commit) => (
                  <div key={commit.external_id} className="list-row list-row-inline">
                    <div className="workspace-meta" style={{ gap: 4 }}>
                      <span className="workspace-name" style={{ fontSize: 14 }}>{commit.title || 'Commit'}</span>
                      <span className="field-helper">@{commit.github_login} · {formatShortDate(commit.occurred_at)}</span>
                    </div>
                    <span className="sha-pill">{String(commit.external_id).slice(0, 7)}</span>
                  </div>
                ))
              )}
            </section>
          </div>
        </>
      )}
    </WorkspaceShell>
  )
}
