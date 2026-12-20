import { createContext, useContext, useEffect, useState } from 'react'
import {
  getDisplayName,
  loadPendingEmail,
  loadStoredSession,
  savePendingEmail,
  saveSession,
  signOutSession,
} from '../data/auth.js'
import { getCurrentPath, getInviteFromHash, navigateTo } from './router.js'

const PENDING_INVITE_KEY = 'capstone_tracker_pending_invite'
const SessionContext = createContext(null)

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
  const [pendingEmail, setPendingEmailState] = useState(() => loadPendingEmail())
  const [pendingInvite, setPendingInviteState] = useState(() => readInitialInvite())
  const [pathname, setPathname] = useState(() => getCurrentPath())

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
    setSessionState(null)
    navigateTo('/sign-in', { replace: true })
  }

  const value = {
    session,
    user: session?.user || null,
    accessToken: session?.access_token || '',
    displayName: getDisplayName(session),
    isAuthenticated: Boolean(session?.access_token),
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

export function useSession() {
  const ctx = useContext(SessionContext)
  if (!ctx) {
    throw new Error('useSession must be used inside SessionProvider')
  }
  return ctx
}
