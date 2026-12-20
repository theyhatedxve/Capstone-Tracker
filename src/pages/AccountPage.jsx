import { useEffect, useState } from 'react'
import { useSession } from '../app/useSession.js'
import { AppFooter, DEVELOPER } from '../components/AppFooter.jsx'
import { Button } from '../components/Button.jsx'
import { InputField } from '../components/InputField.jsx'
import { NoticeBanner } from '../components/NoticeBanner.jsx'
import { StatusBadge } from '../components/StatusBadge.jsx'
import { TopBar } from '../components/TopBar.jsx'
import { requestEmailChange, requestPasswordReset } from '../data/auth.js'
import { startGitHubAuthorization, unlinkGitHubIdentity } from '../data/github.js'
import { isSupabaseConfigured } from '../data/supabase.js'
import { loadUserGitHubIdentity, updateDisplayName } from '../data/workspaceData.js'

export function AccountPage() {
  const { user, accessToken, displayName, setSession, session, navigate, signOut } = useSession()
  const [nameInput, setNameInput] = useState(displayName)
  const [newEmail, setNewEmail] = useState('')
  const [identity, setIdentity] = useState(null)
  const [feedback, setFeedback] = useState(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!isSupabaseConfigured || !accessToken || !user?.id) return
    let active = true
    loadUserGitHubIdentity({ userId: user.id, accessToken })
      .then((row) => {
        if (active) setIdentity(row)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [accessToken, user?.id])

  async function handleSaveName(event) {
    event.preventDefault()
    const trimmed = nameInput.trim()
    if (!trimmed) {
      setFeedback({ tone: 'error', text: 'Display name cannot be empty.' })
      return
    }
    setBusy(true)
    setFeedback(null)
    try {
      await updateDisplayName({ userId: user?.id, displayName: trimmed, accessToken })
      if (session?.user) {
        setSession({
          ...session,
          user: {
            ...session.user,
            user_metadata: { ...session.user.user_metadata, display_name: trimmed },
          },
        })
      }
      setFeedback({ tone: 'success', text: `Display name saved as "${trimmed}".` })
    } catch (error) {
      setFeedback({ tone: 'error', text: error.message })
    } finally {
      setBusy(false)
    }
  }

  async function handleChangeEmail(event) {
    event.preventDefault()
    const trimmed = newEmail.trim()
    if (!trimmed || !trimmed.includes('@')) {
      setFeedback({ tone: 'error', text: 'Enter a valid new email address.' })
      return
    }
    if (trimmed.toLowerCase() === String(user?.email || '').toLowerCase()) {
      setFeedback({ tone: 'error', text: 'Enter an email address different from your current one.' })
      return
    }
    setBusy(true)
    setFeedback(null)
    try {
      await requestEmailChange({ email: trimmed, accessToken })
      setNewEmail('')
      setFeedback({
        tone: 'success',
        text: `Confirmation link sent to ${trimmed}. Open it to finish changing your email address.`,
      })
    } catch (error) {
      setFeedback({ tone: 'error', text: error.message })
    } finally {
      setBusy(false)
    }
  }

  async function handleSendPasswordReset() {
    if (!user?.email) {
      setFeedback({ tone: 'error', text: 'No email address is linked to this session.' })
      return
    }
    setBusy(true)
    setFeedback(null)
    try {
      await requestPasswordReset(user.email)
      setFeedback({
        tone: 'success',
        text: `Password reset link sent to ${user.email}. Check your inbox to set a new password.`,
      })
    } catch (error) {
      setFeedback({ tone: 'error', text: error.message })
    } finally {
      setBusy(false)
    }
  }

  async function handleLinkGitHub() {
    setBusy(true)
    setFeedback(null)
    try {
      const result = await startGitHubAuthorization({
        purpose: 'link_identity',
        accessToken,
      })
      if (result?.authorization_url) {
        window.location.assign(result.authorization_url)
        return
      }
      setFeedback({ tone: 'error', text: 'GitHub authorization URL was not returned.' })
    } catch (error) {
      setFeedback({ tone: 'error', text: error.message })
    } finally {
      setBusy(false)
    }
  }

  async function handleUnlinkGitHub() {
    setBusy(true)
    setFeedback(null)
    try {
      await unlinkGitHubIdentity(accessToken)
      setIdentity(null)
      setFeedback({ tone: 'info', text: 'GitHub identity unlinked. Imported commits remain without attribution.' })
    } catch (error) {
      setFeedback({ tone: 'error', text: error.message })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <TopBar currentPath="/account" displayName={displayName} onNavigate={navigate} />
      <main className="page-shell">
        <div className="page-container">
          <div className="page-heading-group">
            <div>
              <Button
                variant="subtle"
                className="btn-back"
                onClick={() => navigate('/workspaces')}
              >
                <span className="btn-back-arrow" aria-hidden="true">←</span>
                Back to Workspaces
              </Button>
            </div>
            <h1 className="page-title">Account</h1>
            <p className="page-subtitle">
              Manage your display name, personal GitHub identity link, and session.
            </p>
          </div>

          {feedback ? <NoticeBanner tone={feedback.tone}>{feedback.text}</NoticeBanner> : null}

          <div className="account-stack">
            <form className="panel panel-padded" onSubmit={handleSaveName}>
              <h2 className="panel-title">Profile</h2>
              <InputField
                id="account-display-name"
                label="Display name"
                maxLength={80}
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
              />
              <p className="field-helper">
                Email: {user?.email || 'Not signed in'} (managed by authentication)
              </p>
              <div>
                <Button type="submit" disabled={busy}>Save display name</Button>
              </div>
            </form>

            <form className="panel panel-padded" onSubmit={handleChangeEmail}>
              <h2 className="panel-title">Email address</h2>
              <p className="panel-description">
                Current email: <strong>{user?.email || 'Not signed in'}</strong>. Supabase will
                send a confirmation link before updating your email.
              </p>
              <InputField
                id="account-new-email"
                label="New email address"
                type="email"
                autoComplete="email"
                placeholder="new.email@university.edu"
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
              />
              <div>
                <Button type="submit" variant="secondary" disabled={busy}>
                  Change email
                </Button>
              </div>
            </form>

            <section className="panel panel-padded" aria-label="Password">
              <h2 className="panel-title">Password</h2>
              <p className="panel-description">
                We will email a password reset link to{' '}
                <strong>{user?.email || 'your account email'}</strong>.
              </p>
              <div>
                <Button
                  variant="secondary"
                  onClick={handleSendPasswordReset}
                  disabled={busy || !user?.email}
                >
                  Send password reset email
                </Button>
              </div>
            </section>

            <section className="panel panel-padded" aria-label="GitHub identity">
              <div className="list-row-top">
                <h2 className="panel-title">GitHub identity</h2>
                <StatusBadge tone={identity ? 'done' : 'todo'}>
                  {identity ? 'Verified' : 'Not linked'}
                </StatusBadge>
              </div>
              <p className="panel-description">
                {identity
                  ? `Linked to @${identity.github_login} (ID verified via OAuth). Used to attribute commits and pull requests across all your workspaces.`
                  : 'Link your GitHub account so workspace leaders can see your verified commits and pull requests.'}
              </p>
              <div>
                {identity ? (
                  <Button variant="danger" onClick={handleUnlinkGitHub} disabled={busy}>
                    Unlink GitHub account
                  </Button>
                ) : (
                  <Button variant="secondary" onClick={handleLinkGitHub} disabled={busy}>
                    {busy ? 'Starting OAuth...' : 'Link GitHub account'}
                  </Button>
                )}
              </div>
            </section>

            <section className="panel account-signout-card" aria-label="Session">
              <div className="workspace-meta" style={{ gap: 2 }}>
                <h2 className="panel-title">Sign out</h2>
                <p className="panel-description">End your current session on this browser.</p>
              </div>
              <Button variant="secondary" onClick={signOut}>
                Sign out
              </Button>
            </section>
            <section className="panel panel-padded" aria-label="About Capstone Tracker">
              <h2 className="panel-title">About</h2>
              <p className="panel-description">
                Capstone Tracker is a private workspace for student capstone teams to coordinate
                tasks, progress updates, and verified GitHub activity.
              </p>
              <div className="about-developer-row">
                <p className="field-helper">
                  Developed by <strong>{DEVELOPER.name}</strong>
                </p>
                <a
                  href={DEVELOPER.githubUrl}
                  className="btn btn-secondary"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  GitHub ({DEVELOPER.githubHandle})
                </a>
              </div>
            </section>
          </div>
          <AppFooter />
        </div>
      </main>
    </div>
  )
}
