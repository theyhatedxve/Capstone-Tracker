import { useEffect, useState } from 'react'
import { useSession } from '../app/useSession.js'
import { Button } from '../components/Button.jsx'
import { InputField } from '../components/InputField.jsx'
import { NoticeBanner } from '../components/NoticeBanner.jsx'
import { StatusBadge } from '../components/StatusBadge.jsx'
import { TopBar } from '../components/TopBar.jsx'
import { startGitHubAuthorization, unlinkGitHubIdentity } from '../data/github.js'
import { isSupabaseConfigured } from '../data/supabase.js'
import { loadUserGitHubIdentity, updateDisplayName } from '../data/workspaceData.js'

export function AccountPage() {
  const { user, accessToken, displayName, setSession, session, navigate, signOut } = useSession()
  const [nameInput, setNameInput] = useState(displayName)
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
          </div>
        </div>
      </main>
    </div>
  )
}
