import { BrandMark } from './BrandMark.jsx'

function getInitials(name) {
  const parts = String(name || 'ST').trim().split(/\s+/)
  return parts
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('') || 'ST'
}

export function TopBar({ currentPath, displayName = 'Student', onNavigate }) {
  function handleNav(event, path) {
    event.preventDefault()
    onNavigate(path)
  }

  return (
    <header className="topbar">
      <BrandMark
        href="/workspaces"
        onClick={(event) => handleNav(event, '/workspaces')}
      />
      <a
        href="/account"
        className="topbar-user"
        aria-label={`Account settings for ${displayName}`}
        aria-current={currentPath === '/account' ? 'page' : undefined}
        onClick={(event) => handleNav(event, '/account')}
      >
        <span className="avatar" aria-hidden="true">
          {getInitials(displayName)}
        </span>
        <span>{displayName}</span>
      </a>
    </header>
  )
}
