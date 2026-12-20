import { useState } from 'react'
import { useSession } from '../app/useSession.js'
import { BrandMark } from '../components/BrandMark.jsx'
import { Button } from '../components/Button.jsx'
import { InputField } from '../components/InputField.jsx'
import { NoticeBanner } from '../components/NoticeBanner.jsx'
import { StatusBadge } from '../components/StatusBadge.jsx'
import { PREVIEW_WORKSPACE } from '../data/previewData.js'
import { isSupabaseConfigured } from '../data/supabase.js'
import { claimInvitation } from '../data/workspaces.js'

export function JoinPage() {
  const { pendingInvite, isAuthenticated, accessToken, clearPendingInvite, navigate } = useSession()
  const [code, setCode] = useState(pendingInvite)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function handleJoin(targetCode) {
    const trimmed = String(targetCode || '').trim()
    if (!trimmed) {
      setError('Enter the invite code from your team leader.')
      return
    }
    if (!isAuthenticated) {
      navigate('/sign-in')
      return
    }
    setBusy(true)
    setError('')
    try {
      const workspaceId = isSupabaseConfigured
        ? await claimInvitation({ code: trimmed, accessToken })
        : PREVIEW_WORKSPACE.id
      clearPendingInvite()
      navigate(`/workspaces/${workspaceId}`, { replace: true })
    } catch (err) {
      setError(err.message || 'This invite is no longer valid.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="auth-centered">
      <BrandMark
        href="/"
        onClick={(e) => {
          e.preventDefault()
          navigate('/')
        }}
      />

      {error ? (
        <div style={{ maxWidth: 440, width: '100%' }}>
          <NoticeBanner tone="error">{error}</NoticeBanner>
        </div>
      ) : null}

      <div className="join-grid">
        <section className="auth-card" aria-labelledby="join-ready-title">
          <div>
            <StatusBadge tone="done">Invitation ready</StatusBadge>
          </div>
          <h1 id="join-ready-title" className="auth-card-title">
            Join {PREVIEW_WORKSPACE.name}
          </h1>
          <p className="auth-card-subtitle">
            You were invited as a teammate. Once you join, you can view assigned tasks, post
            updates, and link your GitHub identity.
          </p>
          <div className="join-meta-box">
            <p className="workspace-summary" style={{ color: 'var(--color-text)', fontWeight: 500 }}>
              Leader: {PREVIEW_WORKSPACE.leaderName}
            </p>
            <p className="field-helper">Invite expires {PREVIEW_WORKSPACE.inviteExpires}</p>
          </div>
          <Button
            fullWidth
            disabled={busy}
            onClick={() => handleJoin(pendingInvite || PREVIEW_WORKSPACE.inviteCode)}
          >
            {isAuthenticated ? 'Join workspace' : 'Sign in to join'}
          </Button>
        </section>

        <section className="auth-card" aria-labelledby="join-invalid-title">
          <div>
            <StatusBadge tone="access_lost">Unavailable</StatusBadge>
          </div>
          <h2 id="join-invalid-title" className="auth-card-title">
            This invite is no longer valid
          </h2>
          <p className="auth-card-subtitle">
            The link or code may be expired, revoked, or mistyped. Ask your team leader for a
            fresh invitation, or enter a new code below.
          </p>
          <form
            className="auth-card-form"
            onSubmit={(e) => {
              e.preventDefault()
              handleJoin(code)
            }}
          >
            <InputField
              id="join-different-code"
              label="Enter a different join code"
              placeholder="e.g., CAP-9J2L-44RT"
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
            <Button type="submit" variant="secondary" fullWidth disabled={busy}>
              Check code
            </Button>
          </form>
        </section>
      </div>
    </main>
  )
}
