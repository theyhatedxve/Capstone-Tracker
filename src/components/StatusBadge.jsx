const BADGE_CLASSES = {
  leader: 'badge-leader',
  teammate: 'badge-teammate',
  todo: 'badge-todo',
  in_progress: 'badge-in-progress',
  ready_for_review: 'badge-review',
  done: 'badge-done',
  stale: 'badge-stale',
  access_lost: 'badge-access-lost',
}

export function StatusBadge({ tone = 'todo', children }) {
  const toneClass = BADGE_CLASSES[tone] || 'badge-todo'
  return <span className={`badge ${toneClass}`}>{children}</span>
}
