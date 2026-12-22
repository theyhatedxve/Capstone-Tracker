import { useEffect, useState } from 'react'
import { useSession } from '../app/useSession.js'
import { Button } from '../components/Button.jsx'
import { ConfirmDialog } from '../components/ConfirmDialog.jsx'
import { SkeletonListRows } from '../components/LoadingSkeleton.jsx'
import { NoticeBanner } from '../components/NoticeBanner.jsx'
import { StatusBadge } from '../components/StatusBadge.jsx'
import { WorkspaceShell } from '../components/WorkspaceShell.jsx'
import { isSupabaseConfigured } from '../data/supabase.js'
import { getCachedWorkspace, setCachedWorkspace } from '../data/workspaceCache.js'
import { formatShortDate, loadWorkspaceBundle } from '../data/workspaceData.js'
import {
  issueInvitation,
  leaveWorkspace,
  readInvitationStatus,
  removeWorkspaceMember,
  revokeInvitation,
} from '../data/workspaces.js'

export function MembersPage({ workspaceId }) {
  const { user, accessToken, displayName, navigate } = useSession()
  const cached = getCachedWorkspace(workspaceId, user?.id)
  const [workspace, setWorkspace] = useState(cached?.bundle?.workspace || null)
  const [members, setMembers] = useState(cached?.bundle?.members || [])
  const [isLeader, setIsLeader] = useState(Boolean(cached?.bundle?.isLeader))
  const [inviteActive, setInviteActive] = useState(Boolean(cached?.inviteStatus?.active))
  const [inviteExpires, setInviteExpires] = useState(cached?.inviteStatus?.expires || '')
  const [issuedCode, setIssuedCode] = useState('')
  const [loading, setLoading] = useState(isSupabaseConfigured && !cached?.bundle)
  const [feedback, setFeedback] = useState(null)
  const [busy, setBusy] = useState(false)
  const [confirmState, setConfirmState] = useState(null)

  useEffect(() => {
    if (!isSupabaseConfigured || !accessToken) return
    let active = true
    loadWorkspaceBundle({ workspaceId, userId: user?.id, accessToken })
      .then(async (bundle) => {
        if (!active) return
        setCachedWorkspace(workspaceId, user?.id, { bundle })
        setWorkspace(bundle.workspace)
        setMembers(bundle.members)
        setIsLeader(bundle.isLeader)
        if (bundle.isLeader) {
          const status = await readInvitationStatus({ workspaceId, accessToken }).catch(() => null)
          if (active && status) {
            const nextInvite = { active: Boolean(status.active), expires: status.expires_at ? formatShortDate(status.expires_at) : '' }
            setCachedWorkspace(workspaceId, user?.id, { inviteStatus: nextInvite })
            setInviteActive(nextInvite.active)
            setInviteExpires(nextInvite.expires)
          }
        }
      })
      .catch((error) => {
        if (active) setFeedback({ tone: 'error', text: error.message })
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [workspaceId, user?.id, accessToken])

  const inviteLink = issuedCode ? `${window.location.origin}/join#invite=${issuedCode}` : ''

  async function copyText(value, label) {
    try {
      await navigator.clipboard.writeText(value)
      setFeedback({ tone: 'success', text: `${label} copied to clipboard.` })
    } catch {
      setFeedback({ tone: 'info', text: `${label}: ${value}` })
    }
  }

  async function handleIssueInvite() {
    setBusy(true)
    setFeedback(null)
    try {
      const result = await issueInvitation({ workspaceId, accessToken })
      const expires = formatShortDate(result.expires_at)
      setCachedWorkspace(workspaceId, user?.id, { inviteStatus: { active: true, expires } })
      setIssuedCode(result.code)
      setInviteActive(true)
      setInviteExpires(expires)
      setFeedback({
        tone: 'success',
        text: 'New invitation issued. Copy it now — the raw code is shown only when generated.',
      })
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
      await revokeInvitation({ workspaceId, accessToken })
      setCachedWorkspace(workspaceId, user?.id, { inviteStatus: { active: false, expires: '' } })
      setInviteActive(false)
      setIssuedCode('')
      setInviteExpires('')
      setFeedback({ tone: 'info', text: 'Invitation revoked. Teammates can no longer join with it.' })
    } catch (error) {
      setFeedback({ tone: 'error', text: error.message })
    } finally {
      setBusy(false)
    }
  }

  async function handleConfirmAction() {
    if (!confirmState) return
    if (confirmState.type === 'leave') {
      setBusy(true)
      setFeedback(null)
      try {
        await leaveWorkspace({ workspaceId, accessToken })
        navigate('/workspaces', { replace: true })
      } catch (error) {
        setFeedback({ tone: 'error', text: error.message })
        setBusy(false)
        setConfirmState(null)
      }
      return
    }
    const { member } = confirmState
    setBusy(true)
    setFeedback(null)
    try {
      await removeWorkspaceMember({ workspaceId, memberUserId: member.id, accessToken })
      setMembers((prev) => {
        const next = prev.filter((item) => item.id !== member.id)
        if (workspace) setCachedWorkspace(workspaceId, user?.id, { bundle: { workspace, members: next, isLeader } })
        return next
      })
      setFeedback({ tone: 'info', text: `${member.name} was removed from this workspace.` })
      setConfirmState(null)
    } catch (error) {
      setFeedback({ tone: 'error', text: error.message })
    } finally {
      setBusy(false)
    }
  }

  return (
    <WorkspaceShell
      workspaceId={workspaceId}
      workspaceName={workspace?.name || (loading ? 'Loading...' : 'Workspace')}
      roleLabel={isLeader ? 'Leader' : 'Teammate'}
      activeSection="members"
      displayName={displayName}
      onNavigate={navigate}
    >
      <div className="app-header">
        <div className="page-heading-group">
          <h1 className="page-title">Members</h1>
          <p className="page-subtitle">Manage workspace roster and share a reusable invitation.</p>
        </div>
        {isLeader ? (
          <Button onClick={handleIssueInvite} disabled={busy}>
            {inviteActive ? 'Replace invite' : 'Generate invite'}
          </Button>
        ) : !loading && workspace ? (
          <Button
            variant="danger"
            onClick={() => setConfirmState({ type: 'leave' })}
            disabled={busy}
          >
            Leave workspace
          </Button>
        ) : null}
      </div>

      {feedback ? <NoticeBanner tone={feedback.tone}>{feedback.text}</NoticeBanner> : null}

      <div className="members-grid">
        <section className="panel" aria-label="Workspace roster">
          <div className="panel-header">
            <h2 className="panel-title">Workspace roster</h2>
            <span className="panel-meta tabular-nums">{members.length} active {members.length === 1 ? 'member' : 'members'}</span>
          </div>
          {loading ? (
            <SkeletonListRows count={3} showAvatar label="Loading roster..." />
          ) : members.length === 0 ? (
            <div className="list-row"><p className="panel-description">No members found.</p></div>
          ) : (
            members.map((member) => (
              <div key={member.id} className="list-row list-row-inline">
                <div className="assignee-cell assignee-cell-lg">
                  <span className="avatar" aria-hidden="true">{member.initials}</span>
                  <div className="row-meta-stack">
                    <div className="workspace-title-row row-title-wrap">
                      <span className="row-title-md">{member.name}</span>
                      <StatusBadge tone={member.role}>
                        {member.role === 'leader' ? 'Leader' : 'Teammate'}
                      </StatusBadge>
                    </div>
                    <p className="field-helper">Joined {member.joined}</p>
                  </div>
                </div>
                {isLeader && member.role !== 'leader' ? (
                  <Button
                    variant="danger"
                    disabled={busy}
                    onClick={() => setConfirmState({ type: 'remove', member })}
                  >
                    Remove
                  </Button>
                ) : null}
              </div>
            ))
          )}
        </section>

        {isLeader ? (
          <section className="panel panel-padded" aria-label="Active invitation">
            <div className="list-row-top">
              <h2 className="panel-title">Active invitation</h2>
              <StatusBadge tone={inviteActive ? 'done' : 'todo'}>
                {inviteActive ? `Expires ${inviteExpires}` : 'None active'}
              </StatusBadge>
            </div>
            <p className="field-helper">
              Share either the link or the join code. Generating a replacement immediately revokes
              the older invitation.
            </p>

            {issuedCode ? (
              <>
                <div className="field">
                  <span className="field-label field-label-sm">Invite link</span>
                  <div className="inline-form-row">
                    <span className="invite-readonly" title={inviteLink}>{inviteLink}</span>
                    <Button variant="secondary" onClick={() => copyText(inviteLink, 'Invite link')}>
                      Copy link
                    </Button>
                  </div>
                </div>
                <div className="field">
                  <span className="field-label field-label-sm">Join code</span>
                  <div className="inline-form-row">
                    <span className="invite-readonly invite-code-value">{issuedCode}</span>
                    <Button variant="secondary" onClick={() => copyText(issuedCode, 'Join code')}>
                      Copy code
                    </Button>
                  </div>
                </div>
              </>
            ) : inviteActive ? (
              <p className="panel-description">
                An invitation is active until {inviteExpires}. For security, raw codes are only shown when generated — select <strong>Replace invite</strong> to generate a new link and code.
              </p>
            ) : (
              <p className="panel-description">
                No active invitation. Select <strong>Generate invite</strong> to create a 7-day link and code.
              </p>
            )}

            {inviteActive ? (
              <div>
                <Button variant="danger" onClick={handleRevokeInvite} disabled={busy}>
                  Revoke invite
                </Button>
              </div>
            ) : null}
          </section>
        ) : null}
      </div>
      <ConfirmDialog
        open={Boolean(confirmState)}
        title={confirmState?.type === 'leave' ? 'Leave workspace' : 'Remove member'}
        body={
          confirmState?.type === 'leave'
            ? `Leave "${workspace?.name || 'this workspace'}"? You will lose access. Your name stays on past work. The leader can continue unfinished tasks.`
            : `Remove ${confirmState?.member?.name || 'this member'} from "${workspace?.name || 'this workspace'}"? They will lose access. Their name stays on past work. You can continue unfinished tasks.`
        }
        confirmLabel={confirmState?.type === 'leave' ? 'Leave workspace' : 'Remove member'}
        busy={busy}
        onConfirm={handleConfirmAction}
        onClose={() => setConfirmState(null)}
      />
    </WorkspaceShell>
  )
}
