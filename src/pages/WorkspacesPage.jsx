import { useEffect, useState } from 'react'
import { useSession } from '../app/useSession.js'
import { AppFooter } from '../components/AppFooter.jsx'
import { Button } from '../components/Button.jsx'
import { ConfirmDialog } from '../components/ConfirmDialog.jsx'
import { SkeletonListRows } from '../components/LoadingSkeleton.jsx'
import { NoticeBanner } from '../components/NoticeBanner.jsx'
import { StatusBadge } from '../components/StatusBadge.jsx'
import { TopBar } from '../components/TopBar.jsx'
import { isSupabaseConfigured } from '../data/supabase.js'
import { getCachedUser, setCachedUser } from '../data/workspaceCache.js'
import {
  claimInvitation,
  createWorkspace,
  deleteWorkspace,
  listWorkspaces,
} from '../data/workspaces.js'

const MAX_OWNED_WORKSPACES = 2

const PREVIEW_WORKSPACES = [
  {
    id: 'preview-transit',
    name: 'Smart Campus Transit',
    role: 'leader',
    roleLabel: 'Leader',
    summary: '4 members · 3 ready for review · Synced 12m ago',
  },
  {
    id: 'preview-health',
    name: 'HealthCheck Mobile Triage',
    role: 'teammate',
    roleLabel: 'Teammate',
    summary: '5 members · 2 assigned to you · Synced 1h ago',
  },
]

export function WorkspacesPage() {
  const { accessToken, user, displayName, navigate } = useSession()
  const cachedWorkspaces = isSupabaseConfigured ? getCachedUser(user?.id)?.workspaces : null
  const [workspaces, setWorkspaces] = useState(
    isSupabaseConfigured ? (cachedWorkspaces || []) : PREVIEW_WORKSPACES,
  )
  const [loading, setLoading] = useState(isSupabaseConfigured && !cachedWorkspaces)
  const [joinCode, setJoinCode] = useState('')
  const [workspaceName, setWorkspaceName] = useState('')
  const [feedback, setFeedback] = useState(null)
  const [busy, setBusy] = useState(false)
  const [workspaceToDelete, setWorkspaceToDelete] = useState(null)

  const ownedCount = workspaces.filter((workspace) => workspace.role === 'leader').length
  const atWorkspaceLimit = ownedCount >= MAX_OWNED_WORKSPACES

  useEffect(() => {
    if (!isSupabaseConfigured || !accessToken) {
      return
    }
    let active = true
    listWorkspaces(accessToken)
      .then((rows) => {
        if (!active) return
        const mapped = rows.map((row) => ({
          id: row.id,
          name: row.name,
          role: row.leader_user_id === user?.id ? 'leader' : 'teammate',
          roleLabel: row.leader_user_id === user?.id ? 'Leader' : 'Teammate',
          summary: 'Active workspace',
        }))
        setCachedUser(user?.id, { workspaces: mapped })
        setWorkspaces(mapped)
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
  }, [accessToken, user?.id])

  async function handleJoin(event) {
    event.preventDefault()
    if (!joinCode.trim()) {
      setFeedback({ tone: 'error', text: 'Enter an invite code from your team leader.' })
      return
    }
    setBusy(true)
    setFeedback(null)
    try {
      const workspaceId = await claimInvitation({ code: joinCode, accessToken })
      setJoinCode('')
      navigate(`/workspaces/${workspaceId}`)
    } catch (error) {
      setFeedback({ tone: 'error', text: error.message })
    } finally {
      setBusy(false)
    }
  }

  async function handleCreate(event) {
    event.preventDefault()
    if (atWorkspaceLimit) {
      setFeedback({
        tone: 'error',
        text: `You can create up to ${MAX_OWNED_WORKSPACES} workspaces. Delete one of your owned workspaces to create another.`,
      })
      return
    }
    if (!workspaceName.trim()) {
      setFeedback({ tone: 'error', text: 'Enter a name for your new workspace.' })
      return
    }
    setBusy(true)
    setFeedback(null)
    try {
      const workspaceId = await createWorkspace({ name: workspaceName, accessToken })
      setWorkspaceName('')
      navigate(`/workspaces/${workspaceId}`)
    } catch (error) {
      const message =
        error.message === 'workspace_limit_reached'
          ? `You can create up to ${MAX_OWNED_WORKSPACES} workspaces. Delete one of your owned workspaces to create another.`
          : error.message
      setFeedback({ tone: 'error', text: message })
    } finally {
      setBusy(false)
    }
  }

  async function confirmDeleteWorkspace() {
    const workspace = workspaceToDelete
    if (!workspace) return
    setBusy(true)
    setFeedback(null)
    try {
      if (isSupabaseConfigured) {
        await deleteWorkspace({ workspaceId: workspace.id, accessToken })
      }
      setWorkspaces((prev) => {
        const next = prev.filter((item) => item.id !== workspace.id)
        setCachedUser(user?.id, { workspaces: next })
        return next
      })
      setFeedback({
        tone: 'info',
        text: `Workspace "${workspace.name}" deleted. You can create a new workspace now.`,
      })
      setWorkspaceToDelete(null)
    } catch (error) {
      setFeedback({ tone: 'error', text: error.message })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <TopBar currentPath="/workspaces" displayName={displayName} onNavigate={navigate} />
      <main className="page-shell">
        <div className="page-container">
          <div className="page-header">
            <div className="page-heading-group">
              <h1 className="page-title">Workspaces</h1>
              <p className="page-subtitle">
                Open an active capstone group, start a new one, or join with a code.
              </p>
            </div>
            <Button
              onClick={() => document.getElementById('new-workspace-name')?.focus()}
              disabled={atWorkspaceLimit}
            >
              Create workspace
            </Button>
          </div>

          {!isSupabaseConfigured ? (
            <NoticeBanner tone="info">
              Showing Figma preview rows until Supabase credentials are configured in .env.local.
            </NoticeBanner>
          ) : null}

          {feedback ? (
            <NoticeBanner tone={feedback.tone}>{feedback.text}</NoticeBanner>
          ) : null}

          <section className="panel" aria-label="Your workspaces">
            {loading ? (
              <SkeletonListRows count={2} showAction label="Loading workspaces..." />
            ) : workspaces.length === 0 ? (
              <div className="panel-padded">
                <p className="panel-description">
                  No workspaces yet. Create a workspace or enter an invite code below.
                </p>
              </div>
            ) : (
              workspaces.map((workspace) => (
                <div key={workspace.id} className="workspace-row">
                  <div className="workspace-meta">
                    <div className="workspace-title-row">
                      <h2 className="workspace-name">{workspace.name}</h2>
                      <StatusBadge tone={workspace.role}>{workspace.roleLabel}</StatusBadge>
                    </div>
                    <p className="workspace-summary tabular-nums">{workspace.summary}</p>
                  </div>
                  <div className="app-header-actions">
                    <Button
                      variant="secondary"
                      onClick={() => navigate(`/workspaces/${workspace.id}`)}
                    >
                      Open
                    </Button>
                    {workspace.role === 'leader' ? (
                      <Button
                        variant="danger"
                        onClick={() => setWorkspaceToDelete(workspace)}
                        disabled={busy}
                      >
                        Delete
                      </Button>
                    ) : null}
                  </div>
                </div>
              ))
            )}
          </section>

          <div className="two-col-grid">
            <form className="panel panel-padded" onSubmit={handleJoin}>
              <h2 className="panel-title">Join with a code</h2>
              <p className="panel-description">
                Enter the invite code your team leader shared.
              </p>
              <div className="inline-form-row">
                <label htmlFor="join-code" className="sr-only">
                  Invite code
                </label>
                <input
                  id="join-code"
                  type="text"
                  className="field-input"
                  placeholder="CAP-8F4K-29QM"
                  value={joinCode}
                  onChange={(event) => setJoinCode(event.target.value)}
                />
                <Button variant="secondary" type="submit" disabled={busy}>
                  Join
                </Button>
              </div>
            </form>

            <form className="panel panel-padded" onSubmit={handleCreate}>
              <div className="list-row-top">
                <h2 className="panel-title">Start a new workspace</h2>
                <span className="panel-meta tabular-nums">
                  {ownedCount}/{MAX_OWNED_WORKSPACES} created
                </span>
              </div>
              <p className="panel-description">
                {atWorkspaceLimit
                  ? `You have reached the ${MAX_OWNED_WORKSPACES}-workspace limit. Delete one you lead to create another.`
                  : 'You will become the workspace leader and can invite teammates.'}
              </p>
              <div className="inline-form-row">
                <label htmlFor="new-workspace-name" className="sr-only">
                  Workspace name
                </label>
                <input
                  id="new-workspace-name"
                  type="text"
                  className="field-input"
                  maxLength={120}
                  placeholder="e.g., Automated Greenhouse"
                  value={workspaceName}
                  onChange={(event) => setWorkspaceName(event.target.value)}
                  disabled={atWorkspaceLimit}
                />
                <Button type="submit" disabled={busy || atWorkspaceLimit}>
                  Create
                </Button>
              </div>
            </form>
          </div>
        </div>
      </main>
      <ConfirmDialog
        open={Boolean(workspaceToDelete)}
        title="Delete workspace"
        body={`Delete "${workspaceToDelete?.name || ''}"? This permanently removes its tasks, updates, invitations, and GitHub connection.`}
        confirmLabel="Delete workspace"
        busy={busy}
        onConfirm={confirmDeleteWorkspace}
        onClose={() => setWorkspaceToDelete(null)}
      />
      <AppFooter />
    </div>
  )
}
