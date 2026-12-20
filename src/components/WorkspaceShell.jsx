import { AppFooter } from './AppFooter.jsx'
import { BrandMark } from './BrandMark.jsx'
import { DashboardIcon, GitHubIcon, MembersIcon, TasksIcon } from './NavIcons.jsx'

export function WorkspaceShell({
  workspaceId,
  workspaceName,
  roleLabel,
  activeSection,
  displayName,
  onNavigate,
  children,
}) {
  const base = `/workspaces/${workspaceId}`
  const items = [
    { id: 'dashboard', label: 'Dashboard', href: base, icon: DashboardIcon },
    { id: 'tasks', label: 'Tasks', href: `${base}/tasks`, icon: TasksIcon },
    { id: 'members', label: 'Members', href: `${base}/members`, icon: MembersIcon },
    { id: 'github', label: 'GitHub', href: `${base}/github`, icon: GitHubIcon },
  ]

  const initials = String(displayName || 'MS')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('')

  function handleNav(event, path) {
    event.preventDefault()
    onNavigate(path)
  }

  return (
    <div className="app-shell">
      <aside className="sidebar" aria-label="Workspace navigation">
        <div className="sidebar-top">
          <div className="sidebar-brand">
            <BrandMark href="/workspaces" onClick={(e) => handleNav(e, '/workspaces')} />
          </div>

          <a
            href="/workspaces"
            className="workspace-switcher"
            onClick={(e) => handleNav(e, '/workspaces')}
          >
            <div className="workspace-switcher-text">
              <span className="workspace-switcher-name">{workspaceName}</span>
              <span className="workspace-switcher-role">{roleLabel}</span>
            </div>
            <span aria-hidden="true">↕</span>
          </a>

          <nav className="sidebar-nav" aria-label="Primary">
            {items.map((item) => {
              const Icon = item.icon
              return (
                <a
                  key={item.id}
                  href={item.href}
                  className="sidebar-link"
                  aria-current={activeSection === item.id ? 'page' : undefined}
                  onClick={(e) => handleNav(e, item.href)}
                >
                  <Icon size={16} />
                  <span>{item.label}</span>
                </a>
              )
            })}
          </nav>
        </div>

        <a
          href="/account"
          className="sidebar-account"
          onClick={(e) => handleNav(e, '/account')}
        >
          <span className="avatar" aria-hidden="true">{initials}</span>
          <span className="sidebar-account-meta">
            <span className="sidebar-account-name">{displayName}</span>
            <span className="sidebar-account-sub">Account settings</span>
          </span>
        </a>
      </aside>

      <main className="app-main">
        {children}
        <AppFooter />
      </main>
    </div>
  )
}
