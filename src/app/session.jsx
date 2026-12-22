import { useCallback, useEffect, useState } from 'react'
import {
  getDisplayName,
  getTokenExpiryMs,
  isSessionExpired,
  loadPendingEmail,
  loadStoredSession,
  savePendingEmail,
  saveSession,
  signOutSession,
} from '../data/auth.js'
import { setUnauthorizedHandler } from '../data/supabase.js'
import { clearWorkspaceCache } from '../data/workspaceCache.js'
import { getCurrentPath, getInviteFromHash, navigateTo } from './router.js'
import { SessionContext } from './useSession.js'

const PENDING_INVITE_KEY = 'capstone_tracker_pending_invite'
const MAX_TIMEOUT_MS = 2_147_483_647

function readInitialInvite() {
  const fromHash = getInviteFromHash()
  if (fromHash) {
    sessionStorage.setItem(PENDING_INVITE_KEY, fromHash)
    return fromHash
  }
  return sessionStorage.getItem(PENDING_INVITE_KEY) || ''
}

export function SessionProvider({ children }) {
  const [session, setSessionState] = useState(() => loadStoredSession())
  const [sessionExpired, setSessionExpired] = useState(false)
  const [pendingEmail, setPendingEmailState] = useState(() => loadPendingEmail())
  const [pendingInvite, setPendingInviteState] = useState(() => readInitialInvite())
  const [pathname, setPathname] = useState(() => getCurrentPath())

  const expireSession = useCallback(() => {
    saveSession(null)
    clearWorkspaceCache()
    setSessionState(null)
    setSessionExpired(true)
    navigateTo('/sign-in', { replace: true })
  }, [])

  useEffect(() => {
    return setUnauthorizedHandler(() => {
      if (session?.access_token) {
        expireSession()
      }
    })
  }, [session?.access_token, expireSession])

  useEffect(() => {
    if (!session?.access_token) return undefined
    const expiryMs = getTokenExpiryMs(session)
    if (expiryMs === null) return undefined

    let timerId = null
    function scheduleCheck() {
      const remainingMs = expiryMs - Date.now()
      if (remainingMs <= 0) {
        expireSession()
        return
      }
      timerId = window.setTimeout(scheduleCheck, Math.min(remainingMs, MAX_TIMEOUT_MS))
    }

    function handleVisibilityChange() {
      if (document.visibilityState === 'visible' && isSessionExpired(session)) {
        expireSession()
      }
    }

    scheduleCheck()
    document.addEventListener('visibilitychange', handleVisibilityChange)
    return () => {
      if (timerId !== null) window.clearTimeout(timerId)
      document.removeEventListener('visibilitychange', handleVisibilityChange)
    }
  }, [session, expireSession])

  useEffect(() => {
    function handlePopState() {
      setPathname(getCurrentPath())
      const invite = getInviteFromHash()
      if (invite) {
        sessionStorage.setItem(PENDING_INVITE_KEY, invite)
        setPendingInviteState(invite)
      }
    }
    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [])

  function setSession(nextSession) {
    saveSession(nextSession)
    setSessionState(nextSession)
    if (nextSession) {
      setSessionExpired(false)
    }
  }

  function setPendingEmail(email) {
    savePendingEmail(email)
    setPendingEmailState(email)
  }

  function clearPendingInvite() {
    sessionStorage.removeItem(PENDING_INVITE_KEY)
    setPendingInviteState('')
  }

  async function signOut() {
    await signOutSession(session?.access_token)
    clearWorkspaceCache()
    setSessionState(null)
    setSessionExpired(false)
    navigateTo('/sign-in', { replace: true })
  }

  const value = {
    session,
    user: session?.user || null,
    accessToken: session?.access_token || '',
    displayName: getDisplayName(session),
    isAuthenticated: Boolean(session?.access_token),
    sessionExpired,
    pendingEmail,
    pendingInvite,
    pathname,
    navigate: navigateTo,
    setSession,
    setPendingEmail,
    clearPendingInvite,
    signOut,
  }

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
}
