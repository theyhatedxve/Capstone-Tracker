import { formatShortDate } from '../data/workspaceData.js'
import { StatusBadge } from './StatusBadge.jsx'

export function GitHubActivityGrid({ activity }) {
  const items = Array.isArray(activity) ? activity : []
  const prs = items.filter((item) => item.kind === 'pull_request')
  const commits = items.filter((item) => item.kind === 'commit')
  return (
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
  )
}
