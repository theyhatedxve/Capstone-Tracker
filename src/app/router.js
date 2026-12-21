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

export function getAuthErrorFromHash() {
  const hash = window.location.hash || ''
  const params = new URLSearchParams(hash.replace(/^#/, ''))
  const code = params.get('error_code') || params.get('error') || ''
  const description = params.get('error_description') || ''
  if (!code && !description) return ''
  if (code === 'otp_expired') {
    return 'Email link is invalid or has expired. Request a new password reset link below.'
  }
  return description.replace(/\+/g, ' ') || 'The email link could not be verified. Request a new one below.'
}

export function hasAuthRecoveryHash() {
  const hash = window.location.hash || ''
  const params = new URLSearchParams(hash.replace(/^#/, ''))
  return params.get('type') === 'recovery' || params.has('error_code') || params.has('error')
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
