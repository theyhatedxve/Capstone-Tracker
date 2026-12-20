import { useState } from 'react'
import { useSession } from '../app/useSession.js'
import { Button } from '../components/Button.jsx'
import { NoticeBanner } from '../components/NoticeBanner.jsx'
import { StatusBadge } from '../components/StatusBadge.jsx'
import { WorkspaceShell } from '../components/WorkspaceShell.jsx'
import { PREVIEW_MEMBERS, PREVIEW_WORKSPACE } from '../data/previewData.js'
import { isSupabaseConfigured } from '../data/supabase.js'
import { issueInvitation, revokeInvitation } from '../data/workspaces.js'

export function MembersPage({ workspaceId }) {
  const { accessToken, displayName, navigate } = useSession()
  const [inviteCode, setInviteCode] = useState(PREVIEW_WORKSPACE.inviteCode)
  const [inviteExpires, setInviteExpires] = useState(PREVIEW_WORKSPACE.inviteExpires)
  const [inviteActive, setInviteActive] = useState(true)
  const [feedback, setFeedback] = useState(null)
  const [busy, setBusy] = useState(false)

  const inviteLink = `${window.location.origin}/join#invite=${inviteCode}`

  async function copyText(value, label) {
    try {
      await navigator.clipboard.writeText(value)
      setFeedback({ tone: 'success', text: `${label} copied to clipboard.` })
    } catch {
      setFeedback({ tone: 'info', text: `${label}: ${value}` })
    }
  }

  async function handleReplaceInvite() {
    setBusy(true)
    setFeedback(null)
    try {
      if (isSupabaseConfigured) {
        const result = await issueInvitation({ workspaceId, accessToken })
        setInviteCode(result.code)
        setInviteExpires(new Date(result.expires_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }))
      } else {
        const suffix = Math.random().toString(36).slice(2, 6).toUpperCase()
        setInviteCode(`CAP-${suffix}-92QM`)
      }
      setInviteActive(true)
      setFeedback({ tone: 'success', text: 'New invitation issued. Previous link and code are revoked.' })
    } catch (error) {
      setFeedback({ tone: 'error', text: error.message })
    } finally {
      setBusy(false)
    }
  }

  async function handleRevokeInvite() {
    setBusy(true)
    setFeedback(null)
    try {
      if (isSupabaseConfigured) {
        await revokeInvitation({ workspaceId, accessToken })
      }
      setInviteActive(false)
      setFeedback({ tone: 'info', text: 'Invitation revoked. Teammates can no longer join with it.' })
    } catch (error) {
      setFeedback({ tone: 'error', text: error.message })
    } finally {
      setBusy(false)
    }
  }

  return (
    <WorkspaceShell
      workspaceId={workspaceId}
      workspaceName={PREVIEW_WORKSPACE.name}
      roleLabel="Leader"
      activeSection="members"
      displayName={displayName || 'Maya Santos'}
      onNavigate={navigate}
    >
      <div className="app-header">
        <div className="page-heading-group">
          <h1 className="page-title">Members</h1>
          <p className="page-subtitle">Manage workspace roster and share a reusable invitation.</p>
        </div>
        <Button onClick={handleReplaceInvite} disabled={busy}>
          {inviteActive ? 'Replace invite' : 'Generate invite'}
        </Button>
      </div>

      {feedback ? <NoticeBanner tone={feedback.tone}>{feedback.text}</NoticeBanner> : null}

      <div className="members-grid">
        <section className="panel" aria-label="Workspace roster">
          <div className="panel-header">
            <h2 className="panel-title">Workspace roster</h2>
            <span className="panel-meta tabular-nums">{PREVIEW_MEMBERS.length} active members</span>
          </div>
          {PREVIEW_MEMBERS.map((member) => (
            <div key={member.id} className="list-row list-row-inline">
              <div className="assignee-cell" style={{ gap: 12 }}>
                <span className="avatar" aria-hidden="true">{member.initials}</span>
                <div className="workspace-meta" style={{ gap: 2 }}>
                  <div className="workspace-title-row" style={{ gap: 8 }}>
                    <span className="workspace-name" style={{ fontSize: 15 }}>{member.name}</span>
                    <StatusBadge tone={member.role}>
                      {member.role === 'leader' ? 'Leader' : 'Teammate'}
                    </StatusBadge>
                  </div>
                  <p
                    className="field-helper"
                    style={member.github ? undefined : { color: 'var(--color-attention-text)' }}
                  >
                    {member.github ? `GitHub: ${member.github}` : 'GitHub not linked'} · Joined {member.joined}
                  </p>
                </div>
              </div>
            </div>
          ))}
        </section>

        <section className="panel panel-padded" aria-label="Active invitation">
          <div className="list-row-top">
            <h2 className="panel-title">Active invitation</h2>
            {inviteActive ? (
              <StatusBadge tone="done">
                <span className="badge-with-dot" style={{ display: 'inline-flex', alignItems: 'center' }}>
                  <span className="status-dot" aria-hidden="true" /> Expires {inviteExpires}
                </span>
              </StatusBadge>
            ) : (
              <StatusBadge tone="todo">Revoked</StatusBadge>
            )}
          </div>
          <p className="field-helper">
            Share either the link or the join code. Generating a replacement immediately revokes
            the older invitation.
          </p>

          {inviteActive ? (
            <>
              <div className="field">
                <span className="field-label" style={{ fontSize: 13 }}>Invite link</span>
                <div className="inline-form-row">
                  <span className="invite-readonly" title={inviteLink}>{inviteLink}</span>
                  <Button variant="secondary" onClick={() => copyText(inviteLink, 'Invite link')}>
                    Copy link
                  </Button>
                </div>
              </div>

              <div className="field">
                <span className="field-label" style={{ fontSize: 13 }}>Join code</span>
                <div className="inline-form-row">
                  <span className="invite-readonly invite-code-value">{inviteCode}</span>
                  <Button variant="secondary" onClick={() => copyText(inviteCode, 'Join code')}>
                    Copy code
                  </Button>
                </div>
              </div>

              <div>
                <Button variant="danger" onClick={handleRevokeInvite} disabled={busy}>
                  Revoke invite
                </Button>
              </div>
            </>
          ) : (
            <p className="panel-description">No active invitation. Select Generate invite to create a new 7-day link and code.</p>
          )}
        </section>
      </div>
    </WorkspaceShell>
  )
}
