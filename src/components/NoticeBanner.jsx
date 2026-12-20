import { InfoIcon } from './Icons.jsx'

export function NoticeBanner({ tone = 'info', children, role }) {
  const liveRole = role ?? (tone === 'error' ? 'alert' : 'status')

  return (
    <div className={`notice notice-${tone}`} role={liveRole}>
      <InfoIcon size={16} />
      <span>{children}</span>
    </div>
  )
}
