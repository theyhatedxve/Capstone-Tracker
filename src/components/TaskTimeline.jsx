import { formatShortDate } from '../data/workspaceData.js'
import { StatusBadge } from './StatusBadge.jsx'

function kindTone(kind) {
  if (kind === 'submission') return 'ready_for_review'
  if (kind === 'progress') return 'in_progress'
  if (kind === 'approve') return 'done'
  if (kind === 'return') return 'access_lost'
  return 'todo'
}

export function TaskTimeline({ history, memberMap }) {
  const timeline = [
    ...history.updates.map((u) => ({
      id: `u-${u.id}`,
      actor: memberMap[u.author_user_id]?.name || 'Member',
      initials: memberMap[u.author_user_id]?.initials || '??',
      kind: u.kind,
      kindLabel: u.kind === 'submission' ? 'Submitted for review' : 'Progress update',
      at: u.created_at,
      note: u.note,
      blocker: u.blocker,
    })),
    ...history.reviews.map((r) => ({
      id: `r-${r.id}`,
      actor: memberMap[r.reviewer_user_id]?.name || 'Leader',
      initials: memberMap[r.reviewer_user_id]?.initials || '??',
      kind: r.decision,
      kindLabel: r.decision === 'approve' ? 'Approved' : 'Returned with feedback',
      at: r.created_at,
      note: r.feedback || 'Marked task done.',
    })),
  ].sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())

  return (
    <section className="panel" aria-label="Progress timeline">
      <div className="panel-header">
        <h2 className="panel-title">Progress timeline</h2>
        <span className="panel-meta tabular-nums">{timeline.length} entries · append-only</span>
      </div>
      {timeline.length === 0 ? (
        <div className="list-row">
          <p className="panel-description">No updates yet.</p>
        </div>
      ) : (
        timeline.map((entry) => (
          <div key={entry.id} className="list-row">
            <div className="list-row-top">
              <div className="assignee-cell">
                <span className="avatar avatar-xs" aria-hidden="true">{entry.initials}</span>
                <span className="workspace-name" style={{ fontSize: 14 }}>{entry.actor}</span>
                <StatusBadge tone={kindTone(entry.kind)}>{entry.kindLabel}</StatusBadge>
              </div>
              <span className="panel-meta">{formatShortDate(entry.at)}</span>
            </div>
            <p className="panel-description" style={{ color: 'var(--color-text-body-muted)' }}>
              {entry.note}
            </p>
            {entry.blocker ? <p className="blocker-box">Blocker: {entry.blocker}</p> : null}
          </div>
        ))
      )}
    </section>
  )
}
