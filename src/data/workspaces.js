import { isSupabaseConfigured, supabaseRequest } from './supabase.js'

// Matches docs/API.md endpoints for Phase 0/1 workspaces and invitations.
export async function listWorkspaces(accessToken) {
  if (!isSupabaseConfigured || !accessToken) {
    return []
  }
  return supabaseRequest('/rest/v1/workspaces?select=id,name,leader_user_id,created_at', {
    token: accessToken,
  })
}

export async function listWorkspaceMembers({ workspaceId, accessToken }) {
  return supabaseRequest(
    `/rest/v1/workspace_members?workspace_id=eq.${workspaceId}&select=workspace_id,user_id,joined_at`,
    { token: accessToken },
  )
}

export async function createWorkspace({ name, accessToken }) {
  return supabaseRequest('/rest/v1/rpc/create_workspace', {
    method: 'POST',
    token: accessToken,
    body: { workspace_name: name.trim() },
  })
}

export async function deleteWorkspace({ workspaceId, accessToken }) {
  return supabaseRequest('/rest/v1/rpc/delete_workspace', {
    method: 'POST',
    token: accessToken,
    body: { p_workspace_id: workspaceId },
  })
}

export async function readInvitationStatus({ workspaceId, accessToken }) {
  return supabaseRequest('/rest/v1/rpc/read_invitation_status', {
    method: 'POST',
    token: accessToken,
    body: { p_workspace_id: workspaceId },
  })
}

export async function issueInvitation({ workspaceId, accessToken }) {
  return supabaseRequest('/rest/v1/rpc/issue_invitation', {
    method: 'POST',
    token: accessToken,
    body: { p_workspace_id: workspaceId },
  })
}

export async function revokeInvitation({ workspaceId, accessToken }) {
  return supabaseRequest('/rest/v1/rpc/revoke_invitation', {
    method: 'POST',
    token: accessToken,
    body: { p_workspace_id: workspaceId },
  })
}

export async function claimInvitation({ code, accessToken }) {
  return supabaseRequest('/rest/v1/rpc/claim_invitation', {
    method: 'POST',
    token: accessToken,
    body: { invite_code: code.trim() },
  })
}

export async function leaveWorkspace({ workspaceId, accessToken }) {
  return supabaseRequest('/rest/v1/rpc/leave_workspace', {
    method: 'POST',
    token: accessToken,
    body: { p_workspace_id: workspaceId },
  })
}

export async function removeWorkspaceMember({ workspaceId, memberUserId, accessToken }) {
  return supabaseRequest('/rest/v1/rpc/remove_workspace_member', {
    method: 'POST',
    token: accessToken,
    body: {
      p_workspace_id: workspaceId,
      p_member_user_id: memberUserId,
    },
  })
}
