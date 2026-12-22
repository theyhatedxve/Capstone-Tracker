// Lightweight Supabase HTTP client using Vite env vars documented in docs/API.md.
const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL?.trim().replace(/\/+$/, '') || ''
const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() || ''

export const isSupabaseConfigured = Boolean(SUPABASE_URL && SUPABASE_KEY)

export function getSupabaseConfig() {
  return { url: SUPABASE_URL, key: SUPABASE_KEY, configured: isSupabaseConfigured }
}

let unauthorizedHandler = null

export function setUnauthorizedHandler(handler) {
  unauthorizedHandler = handler
  return () => {
    if (unauthorizedHandler === handler) {
      unauthorizedHandler = null
    }
  }
}

export class ApiError extends Error {
  constructor(message, { status = 0, code = 'unknown_error' } = {}) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
  }
}

export async function supabaseRequest(path, { method = 'GET', body, token } = {}) {
  if (!isSupabaseConfigured) {
    throw new ApiError(
      'Supabase is not configured yet. Copy .env.example to .env.local and add your local or staging values.',
      { code: 'supabase_unconfigured' },
    )
  }

  const headers = {
    apikey: SUPABASE_KEY,
    Accept: 'application/json',
  }

  if (token) {
    headers.Authorization = `Bearer ${token}`
  }

  if (body !== undefined) {
    headers['Content-Type'] = 'application/json'
  }

  let response
  try {
    response = await fetch(`${SUPABASE_URL}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    })
  } catch {
    throw new ApiError('Could not reach Supabase. Check that your local stack or URL is running.', {
      code: 'network_error',
    })
  }

  const text = await response.text()
  let payload = null
  if (text) {
    try {
      payload = JSON.parse(text)
    } catch {
      payload = null
    }
  }

  if (!response.ok) {
    if (response.status === 401 && token && path !== '/auth/v1/logout' && unauthorizedHandler) {
      unauthorizedHandler()
    }
    const message =
      payload?.error_description ||
      payload?.msg ||
      payload?.message ||
      (typeof payload?.error === 'string' ? payload.error : null) ||
      `The request could not be completed (HTTP ${response.status}).`
    const code = payload?.error_code || payload?.code || (typeof payload?.error === 'string' ? payload.error : 'request_failed')
    throw new ApiError(message, { status: response.status, code })
  }

  return payload
}
