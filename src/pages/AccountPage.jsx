import { useState } from 'react'
import { useSession } from '../app/session.jsx'
import { Button } from '../components/Button.jsx'
import { NoticeBanner } from '../components/NoticeBanner.jsx'
import { StatusBadge } from '../components/StatusBadge.jsx'
import { TopBar } from '../components/TopBar.jsx'
import { startGitHubAuthorization } from '../data/github.js'
import { isSupabaseConfigured } from '../data/supabase.js'

export function AccountPage() {
  const { user, accessToken, displayName, navigate, signOut } = useSession()
  const [feedback, setFeedback] = useState(null)
  const [busy, setBusy] = useState(false)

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

  return (
    <div>
      <TopBar currentPath="/account" displayName={displayName} onNavigate={navigate} />
      <main className="page-shell">
        <div className="page-container">
          <div className="page-header">
            <div className="page-heading-group">
              <h1 className="page-title">Account</h1>
              <p className="page-subtitle">
                Manage your student profile, GitHub identity link, and session.
              </p>
            </div>
            <Button variant="secondary" onClick={signOut}>
              Sign out
            </Button>
          </div>

          {feedback ? (
            <NoticeBanner tone={feedback.tone}>{feedback.text}</NoticeBanner>
          ) : null}

          <section className="panel panel-padded">
            <h2 className="panel-title">Profile</h2>
            <p className="panel-description">
              Display name: <strong>{displayName}</strong>
            </p>
            <p className="panel-description">
              Email: <strong>{user?.email || 'Not signed in'}</strong>
            </p>
          </section>

          <section className="panel panel-padded">
            <div className="workspace-title-row">
              <h2 className="panel-title">GitHub identity</h2>
              <StatusBadge tone="todo">Not linked</StatusBadge>
            </div>
            <p className="panel-description">
              Link your GitHub account so workspace leaders can see your verified commits and
              pull requests.
            </p>
            <div>
              <Button
                variant="secondary"
                onClick={handleLinkGitHub}
                disabled={busy || !isSupabaseConfigured}
              >
                {busy ? 'Starting GitHub OAuth...' : 'Link GitHub account'}
              </Button>
            </div>
          </section>
        </div>
      </main>
    </div>
  )
}
