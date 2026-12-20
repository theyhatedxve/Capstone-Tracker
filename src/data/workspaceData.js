import { supabaseRequest } from './supabase.js'

export function initialsFor(name) {
  const parts = String(name || 'ST').trim().split(/\s+/)
  return parts.slice(0, 2).map((p) => p[0]?.toUpperCase() || '').join('') || 'ST'
}

export function formatShortDate(dateValue) {
  if (!dateValue) return '—'
  const date = new Date(dateValue)
  if (Number.isNaN(date.getTime())) return String(dateValue)
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

export async function loadWorkspaceBundle({ workspaceId, userId, accessToken }) {
  const rows = await supabaseRequest(
    `/rest/v1/workspaces?id=eq.${encodeURIComponent(workspaceId)}&select=id,name,leader_user_id,created_at`,
    { token: accessToken },
  )
  const workspace = rows?.[0] || null
  if (!workspace) {
    return { workspace: null, members: [], isLeader: false }
  }

  const memberRows = await supabaseRequest(
    `/rest/v1/workspace_members?workspace_id=eq.${encodeURIComponent(workspaceId)}&select=user_id,joined_at`,
    { token: accessToken },
  )

  const userIds = (memberRows || []).map((m) => m.user_id)
  let profileMap = {}
  if (userIds.length > 0) {
    const inList = userIds.map((id) => encodeURIComponent(id)).join(',')
    const profiles = await supabaseRequest(
      `/rest/v1/profiles?id=in.(${inList})&select=id,display_name`,
      { token: accessToken },
    )
    profileMap = Object.fromEntries((profiles || []).map((p) => [p.id, p.display_name]))
  }

  const tones = ['blue', 'indigo', 'green', 'amber']
  const members = (memberRows || []).map((m, idx) => {
    const name = profileMap[m.user_id] || 'Member'
    const role = m.user_id === workspace.leader_user_id ? 'leader' : 'teammate'
    return {
      id: m.user_id,
      name,
      initials: initialsFor(name),
      role,
      joined: formatShortDate(m.joined_at),
      tone: tones[idx % tones.length],
    }
  })

  return {
    workspace,
    members,
    isLeader: workspace.leader_user_id === userId,
  }
}

export async function loadUserGitHubIdentity({ userId, accessToken }) {
  const rows = await supabaseRequest(
    `/rest/v1/github_identities?user_id=eq.${encodeURIComponent(userId)}&select=github_user_id,github_login,linked_at`,
    { token: accessToken },
  )
  return rows?.[0] || null
}

export async function updateDisplayName({ userId, displayName, accessToken }) {
  return supabaseRequest('/auth/v1/user', {
    method: 'PUT',
    token: accessToken,
    body: { data: { display_name: displayName.trim() } },
  }).then(async (res) => {
    // Also attempt updating public.profiles if policy allows in the future.
    void userId
    return res
  })
}
