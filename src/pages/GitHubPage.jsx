import { useState } from 'react'
import { useSession } from '../app/useSession.js'
import { Button } from '../components/Button.jsx'
import { NoticeBanner } from '../components/NoticeBanner.jsx'
import { StatusBadge } from '../components/StatusBadge.jsx'
import { WorkspaceShell } from '../components/WorkspaceShell.jsx'
import { PREVIEW_GITHUB_COMMITS, PREVIEW_GITHUB_PRS } from '../data/previewGitHub.js'
import { PREVIEW_WORKSPACE } from '../data/previewData.js'
import { disconnectGitHubRepository, startGitHubAuthorization } from '../data/github.js'
import { isSupabaseConfigured } from '../data/supabase.js'

const MEMBERS = [
  { id: 'all', label: 'Member: All linked (3)' },
  { id: '@dcruz-dev', label: '@dcruz-dev' },
  { id: '@priyapatel-cs', label: '@priyapatel-cs' },
  { id: '@maya-santos', label: '@maya-santos' },
]

export function GitHubPage({ workspaceId }) {
  const { accessToken, displayName, navigate } = useSession()
  const [viewMode, setViewMode] = useState('connected')
  const [memberFilter, setMemberFilter] = useState('all')
  const [repoInput, setRepoInput] = useState('')
  const [feedback, setFeedback] = useState(null)
  const [busy, setBusy] = useState(false)

  const prs = PREVIEW_GITHUB_PRS.filter((p) => memberFilter === 'all' || p.author === memberFilter)
  const commits = PREVIEW_GITHUB_COMMITS.filter((c) => memberFilter === 'all' || c.author === memberFilter)

  async function handleConnect() {
    if (!/^[^/\s]+\/[^/\s]+$/.test(repoInput.trim())) {
      setFeedback({ tone: 'error', text: 'Enter the exact owner/repository name.' })
      return
    }
    setBusy(true)
    setFeedback(null)
    try {
      if (isSupabaseConfigured) {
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
      }
      setViewMode('connected')
      setFeedback({ tone: 'success', text: `First sync queued for ${repoInput.trim()}.` })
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
      if (isSupabaseConfigured) {
        await disconnectGitHubRepository({ workspaceId, accessToken })
      }
      setViewMode('not_connected')
      setFeedback({ tone: 'info', text: 'Repository disconnected and imported activity removed.' })
    } catch (error) {
      setFeedback({ tone: 'error', text: error.message })
    } finally {
      setBusy(false)
    }
  }

  return (
    <WorkspaceShell
      workspaceId={workspaceId}
      workspaceName={PREVIEW_WORKSPACE.name}
      roleLabel="Leader"
      activeSection="github"
      displayName={displayName || 'Maya Santos'}
      onNavigate={navigate}
    >
      <div className="app-header">
        <div className="page-heading-group">
          <div className="list-row-title-group">
            <h1 className="page-title">GitHub activity</h1>
            {viewMode === 'connected' ? (
              <StatusBadge tone="done">Connected</StatusBadge>
            ) : viewMode === 'stale' ? (
              <StatusBadge tone="stale">Sync stale</StatusBadge>
            ) : viewMode === 'access_lost' ? (
              <StatusBadge tone="access_lost">Access lost</StatusBadge>
            ) : (
              <StatusBadge tone="todo">Not connected</StatusBadge>
            )}
          </div>
          <p className="field-helper">
            {PREVIEW_WORKSPACE.githubRepo} · Last successful sync: {PREVIEW_WORKSPACE.githubLastSync} · Rolling 30-day window
          </p>
        </div>

        <div className="app-header-actions">
          <label className="sr-only" htmlFor="gh-state-preview">Preview sync state</label>
          <select
            id="gh-state-preview"
            className="filter-select"
            value={viewMode}
            onChange={(e) => setViewMode(e.target.value)}
          >
            <option value="connected">State: Connected</option>
            <option value="stale">State: Sync stale</option>
            <option value="access_lost">State: Access lost</option>
            <option value="not_connected">State: Setup</option>
          </select>
          {viewMode === 'connected' || viewMode === 'stale' ? (
            <Button variant="danger" onClick={handleDisconnect} disabled={busy}>
              Disconnect repo
            </Button>
          ) : null}
        </div>
      </div>

      {feedback ? <NoticeBanner tone={feedback.tone}>{feedback.text}</NoticeBanner> : null}

      {viewMode === 'stale' ? (
        <div className="state-alert-box state-alert-stale" role="status">
          GitHub rate limit delayed the hourly sync. Data below is from 4 hours ago (Dec 20, 1:12 PM).
        </div>
      ) : null}

      {viewMode === 'not_connected' ? (
        <section className="panel panel-padded" style={{ maxWidth: 460 }}>
          <StatusBadge tone="todo">Not connected</StatusBadge>
          <h2 className="panel-title">Connect a GitHub repository</h2>
          <p className="panel-description">
            Connect one repository per workspace to view attributed commits and pull requests
            alongside progress updates. Read-only Contents and Pull requests access.
          </p>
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
        </section>
      ) : null}

      {viewMode === 'access_lost' ? (
        <section className="panel panel-padded" style={{ maxWidth: 460 }}>
          <StatusBadge tone="access_lost">Access lost</StatusBadge>
          <h2 className="panel-title">Repository access was removed</h2>
          <div className="state-alert-box state-alert-error" role="alert">
            Imported activity is hidden because the GitHub App no longer has access to{' '}
            {PREVIEW_WORKSPACE.githubRepo}.
          </div>
          <p className="panel-description">
            Re-authorize the repository connection to resume hourly syncing.
          </p>
          <Button fullWidth onClick={() => setViewMode('connected')}>
            Reconnect repository
          </Button>
        </section>
      ) : null}

      {viewMode === 'connected' || viewMode === 'stale' ? (
        <>
          <div className="filter-bar">
            <p className="panel-description">
              Kept separate from teammate progress notes. Showing verified GitHub accounts only.
            </p>
            <label className="sr-only" htmlFor="gh-member-filter">Filter by member</label>
            <select
              id="gh-member-filter"
              className="filter-select"
              value={memberFilter}
              onChange={(e) => setMemberFilter(e.target.value)}
            >
              {MEMBERS.map((m) => (
                <option key={m.id} value={m.id}>{m.label}</option>
              ))}
            </select>
          </div>

          <div className="github-grid">
            <section className="panel" aria-label="Pull requests">
              <div className="panel-header">
                <h2 className="panel-title">Pull requests</h2>
                <span className="panel-meta tabular-nums">{prs.length} shown</span>
              </div>
              {prs.map((pr) => (
                <div key={pr.id} className="list-row">
                  <div className="list-row-top">
                    <span className="workspace-name" style={{ fontSize: 14 }}>{pr.title}</span>
                    <StatusBadge tone={pr.tone}>{pr.state}</StatusBadge>
                  </div>
                  <p className="field-helper">{pr.author} · {pr.when}</p>
                </div>
              ))}
            </section>

            <section className="panel" aria-label="Commits on default branch">
              <div className="panel-header">
                <h2 className="panel-title">Commits (default branch)</h2>
                <span className="panel-meta tabular-nums">{commits.length} shown</span>
              </div>
              {commits.map((commit) => (
                <div key={commit.sha} className="list-row list-row-inline">
                  <div className="workspace-meta" style={{ gap: 4 }}>
                    <span className="workspace-name" style={{ fontSize: 14 }}>{commit.message}</span>
                    <span className="field-helper">{commit.author} · {commit.when}</span>
                  </div>
                  <span className="sha-pill">{commit.sha}</span>
                </div>
              ))}
            </section>
          </div>
        </>
      ) : null}
    </WorkspaceShell>
  )
}
