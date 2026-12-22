import { isSupabaseConfigured, supabaseRequest } from './supabase.js'

const SESSION_KEY = 'capstone_tracker_session'
const PENDING_EMAIL_KEY = 'capstone_tracker_pending_email'

function decodeJwtPayload(token) {
  if (typeof token !== 'string') return null
  const parts = token.split('.')
  if (parts.length !== 3) return null
  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/')
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=')
    return JSON.parse(atob(padded))
  } catch {
    return null
  }
}

export function getTokenExpiryMs(session) {
  if (!session?.access_token) return null
  const payload = decodeJwtPayload(session.access_token)
  if (typeof payload?.exp === 'number' && Number.isFinite(payload.exp)) {
    return payload.exp * 1000
  }
  if (typeof session.expires_at === 'number' && Number.isFinite(session.expires_at)) {
    return session.expires_at * 1000
  }
  return null
}

export function isSessionExpired(session, now = Date.now()) {
  if (!session?.access_token) return false
  const expiryMs = getTokenExpiryMs(session)
  return expiryMs !== null && expiryMs <= now
}

export function loadStoredSession() {
  try {
    const raw = localStorage.getItem(SESSION_KEY)
    const session = raw ? JSON.parse(raw) : null
    if (isSessionExpired(session)) {
      saveSession(null)
      return null
    }
    return session
  } catch {
    return null
  }
}

export function saveSession(session) {
  if (!session) {
    localStorage.removeItem(SESSION_KEY)
    return
  }
  localStorage.setItem(SESSION_KEY, JSON.stringify(session))
}

export function loadPendingEmail() {
  try {
    return sessionStorage.getItem(PENDING_EMAIL_KEY) || ''
  } catch {
    return ''
  }
}

export function savePendingEmail(email) {
  if (!email) {
    sessionStorage.removeItem(PENDING_EMAIL_KEY)
    return
  }
  sessionStorage.setItem(PENDING_EMAIL_KEY, email)
}

export function getDisplayName(session) {
  const metaName = session?.user?.user_metadata?.display_name
  if (metaName && String(metaName).trim()) {
    return String(metaName).trim()
  }
  const email = session?.user?.email || ''
  return email ? email.split('@')[0] : 'Student'
}

export async function signUpWithEmail({ displayName, email, password }) {
  const trimmedName = displayName.trim()
  const trimmedEmail = email.trim()
  const redirectTo = `${window.location.origin}/auth/confirm`
  const data = await supabaseRequest('/auth/v1/signup', {
    method: 'POST',
    body: {
      email: trimmedEmail,
      password,
      data: { display_name: trimmedName },
      redirect_to: redirectTo,
    },
  })
  savePendingEmail(trimmedEmail)
  if (data?.access_token && data?.user) {
    saveSession(data)
    return { session: data, needsVerification: false }
  }
  return { session: null, needsVerification: true }
}

export async function signInWithEmail({ email, password }) {
  const session = await supabaseRequest('/auth/v1/token?grant_type=password', {
    method: 'POST',
    body: { email: email.trim(), password },
  })
  saveSession(session)
  return session
}

export async function requestPasswordReset(email) {
  const redirectTo = `${window.location.origin}/auth/reset`
  await supabaseRequest(`/auth/v1/recover?redirect_to=${encodeURIComponent(redirectTo)}`, {
    method: 'POST',
    body: { email: email.trim() },
  })
}

export async function resendVerificationEmail(email) {
  const redirectTo = `${window.location.origin}/auth/confirm`
  await supabaseRequest('/auth/v1/resend', {
    method: 'POST',
    body: { type: 'signup', email: email.trim(), redirect_to: redirectTo },
  })
}

export async function updateUserPassword({ password, accessToken }) {
  await supabaseRequest('/auth/v1/user', {
    method: 'PUT',
    token: accessToken,
    body: { password },
  })
}

export async function requestEmailChange({ email, accessToken }) {
  const redirectTo = `${window.location.origin}/auth/confirm`
  await supabaseRequest(`/auth/v1/user?redirect_to=${encodeURIComponent(redirectTo)}`, {
    method: 'PUT',
    token: accessToken,
    body: { email: email.trim() },
  })
}

export async function signOutSession(accessToken) {
  if (isSupabaseConfigured && accessToken) {
    try {
      await supabaseRequest('/auth/v1/logout', {
        method: 'POST',
        token: accessToken,
      })
    } catch {
      // Clear local session even if server logout fails.
    }
  }
  saveSession(null)
}

export async function deleteMyAccount(accessToken) {
  if (isSupabaseConfigured) {
    await supabaseRequest('/rest/v1/rpc/delete_my_account', {
      method: 'POST',
      token: accessToken,
      body: {},
    })
  }
  saveSession(null)
}
