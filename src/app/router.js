// Minimal History API router matching routes in docs/SCREEN_FLOWS.md.
export function getCurrentPath() {
  return window.location.pathname || '/'
}

export function getInviteFromHash() {
  const hash = window.location.hash || ''
  const match = hash.match(/invite=([^&]+)/)
  return match ? decodeURIComponent(match[1]) : ''
}

export function getRecoveryTokenFromHash() {
  const hash = window.location.hash || ''
  const params = new URLSearchParams(hash.replace(/^#/, ''))
  return params.get('access_token') || ''
}

export function hasSignupConfirmHash() {
  const hash = window.location.hash || ''
  const params = new URLSearchParams(hash.replace(/^#/, ''))
  return params.get('type') === 'signup' && Boolean(params.get('access_token'))
}

export function clearUrlHash() {
  if (window.location.hash) {
    window.history.replaceState({}, '', window.location.pathname + window.location.search)
  }
}

export function navigateTo(path, { replace = false } = {}) {
  if (replace) {
    window.history.replaceState({}, '', path)
  } else {
    window.history.pushState({}, '', path)
  }
  window.dispatchEvent(new PopStateEvent('popstate'))
}

export function isWorkspaceDetailPath(pathname) {
  return /^\/workspaces\/[^/]+/.test(pathname)
}

export function parseWorkspaceRoute(pathname) {
  const match = pathname.match(/^\/workspaces\/([^/]+)(?:\/(tasks|members|github))?(?:\/([^/]+))?/)
  if (!match) return null
  return {
    workspaceId: decodeURIComponent(match[1]),
    section: match[2] || 'dashboard',
    taskId: match[3] ? decodeURIComponent(match[3]) : null,
  }
}
