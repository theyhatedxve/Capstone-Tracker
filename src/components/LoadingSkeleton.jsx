/* Reusable loading skeletons matching existing page layouts */

export function SkeletonListRows({
  count = 3,
  showAvatar = false,
  showAction = false,
  compact = false,
  label = 'Loading...',
}) {
  return (
    <div role="status" aria-busy="true" aria-label={label}>
      <span className="sr-only">{label}</span>
      {Array.from({ length: count }, (_, index) => {
        const titleWidth = index % 2 === 0 ? '62%' : '48%'
        const metaWidth = index % 2 === 0 ? '36%' : '44%'
        return (
          <div
            key={index}
            className={compact ? 'skeleton-row skeleton-row-compact' : 'skeleton-row'}
          >
            <div className="skeleton-row-left">
              {showAvatar ? <span className="skeleton skeleton-avatar" /> : null}
              <div className="skeleton-stack">
                <span className="skeleton skeleton-line-lg" style={{ width: titleWidth }} />
                <span className="skeleton skeleton-line-sm" style={{ width: metaWidth }} />
              </div>
            </div>
            {showAction ? <span className="skeleton skeleton-btn" /> : null}
          </div>
        )
      })}
    </div>
  )
}

export function SkeletonTableRows({ count = 4 }) {
  return Array.from({ length: count }, (_, index) => (
    <tr key={index} aria-hidden="true">
      <td>
        <span
          className="skeleton skeleton-line"
          style={{ width: index % 2 === 0 ? '72%' : '56%' }}
        />
      </td>
      <td>
        <span className="skeleton skeleton-pill" />
      </td>
      <td>
        <span className="assignee-cell">
          <span className="skeleton skeleton-avatar skeleton-avatar-sm" />
          <span className="skeleton skeleton-line" style={{ width: '92px' }} />
        </span>
      </td>
      <td>
        <span className="skeleton skeleton-line" style={{ width: '76px' }} />
      </td>
    </tr>
  ))
}

export function SkeletonGitHub() {
  return (
    <div className="github-grid" role="status" aria-busy="true" aria-label="Loading GitHub activity">
      <span className="sr-only">Loading GitHub activity...</span>
      {[0, 1].map((card) => (
        <section key={card} className="panel skeleton-card" aria-hidden="true">
          <span className="skeleton skeleton-pill" />
          <span className="skeleton skeleton-line-lg" style={{ width: '58%' }} />
          <span className="skeleton skeleton-line" style={{ width: '92%' }} />
          <span className="skeleton skeleton-line" style={{ width: '78%' }} />
          <span className="skeleton skeleton-btn" style={{ width: '100%' }} />
        </section>
      ))}
    </div>
  )
}

export function SkeletonTaskDetail() {
  return (
    <div className="dash-stack" role="status" aria-busy="true" aria-label="Loading task">
      <span className="sr-only">Loading task...</span>
      <div className="page-heading-group" aria-hidden="true" style={{ gap: 10 }}>
        <div className="list-row-title-group">
          <span className="skeleton skeleton-title" />
          <span className="skeleton skeleton-pill" />
        </div>
        <span className="skeleton skeleton-line-sm" style={{ width: '260px' }} />
      </div>
      <div className="detail-grid" aria-hidden="true">
        <section className="panel skeleton-card">
          <span className="skeleton skeleton-line-lg" style={{ width: '40%' }} />
          <span className="skeleton skeleton-line" style={{ width: '96%' }} />
          <span className="skeleton skeleton-line" style={{ width: '88%' }} />
          <span className="skeleton skeleton-line" style={{ width: '64%' }} />
        </section>
        <section className="panel">
          <div className="panel-header">
            <span className="skeleton skeleton-line-lg" style={{ width: '140px' }} />
          </div>
          <SkeletonListRows count={3} showAvatar compact label="Loading timeline" />
        </section>
      </div>
    </div>
  )
}
