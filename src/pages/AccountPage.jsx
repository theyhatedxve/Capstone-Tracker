import { useState } from 'react'
import { useSession } from '../app/useSession.js'
import { Button } from '../components/Button.jsx'
import { InputField } from '../components/InputField.jsx'
import { NoticeBanner } from '../components/NoticeBanner.jsx'
import { StatusBadge } from '../components/StatusBadge.jsx'
import { WorkspaceShell } from '../components/WorkspaceShell.jsx'
import { startGitHubAuthorization, unlinkGitHubIdentity } from '../data/github.js'
import { PREVIEW_WORKSPACE } from '../data/previewData.js'
import { isSupabaseConfigured } from '../data/supabase.js'

export function AccountPage() {
  const { user, accessToken, displayName, navigate, signOut } = useSession()
  const [nameInput, setNameInput] = useState(displayName || 'Maya Santos')
  const [githubLinked, setGithubLinked] = useState(!isSupabaseConfigured)
  const [feedback, setFeedback] = useState(null)
  const [busy, setBusy] = useState(false)

  function handleSaveName(event) {
    event.preventDefault()
    if (!nameInput.trim()) {
      setFeedback({ tone: 'error', text: 'Display name cannot be empty.' })
      return
    }
    setFeedback({ tone: 'success', text: `Display name saved as "${nameInput.trim()}".` })
  }

  async function handleLinkGitHub() {
    setBusy(true)
    setFeedback(null)
    try {
      if (isSupabaseConfigured) {
        const result = await startGitHubAuthorization({
          purpose: 'link_identity',
          accessToken,
        })
        if (result?.authorization_url) {
          window.location.assign(result.authorization_url)
          return
        }
        setFeedback({ tone: 'error', text: 'GitHub authorization URL was not returned.' })
      } else {
        setGithubLinked(true)
        setFeedback({ tone: 'success', text: 'GitHub account linked (preview mode).' })
      }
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
      if (isSupabaseConfigured) {
        await unlinkGitHubIdentity(accessToken)
      }
      setGithubLinked(false)
      setFeedback({ tone: 'info', text: 'GitHub identity unlinked. Imported commits remain without attribution.' })
    } catch (error) {
      setFeedback({ tone: 'error', text: error.message })
    } finally {
      setBusy(false)
    }
  }

  return (
    <WorkspaceShell
      workspaceId={PREVIEW_WORKSPACE.id}
      workspaceName={PREVIEW_WORKSPACE.name}
      roleLabel="Leader"
      activeSection="account"
      displayName={displayName || 'Maya Santos'}
      onNavigate={navigate}
    >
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
            Email: {user?.email || 'maya.santos@university.edu'} (managed by authentication)
          </p>
          <div>
            <Button type="submit">Save display name</Button>
          </div>
        </form>

        <section className="panel panel-padded" aria-label="GitHub identity">
          <div className="list-row-top">
            <h2 className="panel-title">GitHub identity</h2>
            <StatusBadge tone={githubLinked ? 'done' : 'todo'}>
              {githubLinked ? 'Verified' : 'Not linked'}
            </StatusBadge>
          </div>
          <p className="panel-description">
            {githubLinked
              ? 'Linked to @maya-santos (ID verified via OAuth). Used to attribute commits and pull requests across all your workspaces.'
              : 'Link your GitHub account so workspace leaders can see your verified commits and pull requests.'}
          </p>
          <div>
            {githubLinked ? (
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
    </WorkspaceShell>
  )
}
