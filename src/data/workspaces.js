import { isSupabaseConfigured, supabaseRequest } from './supabase.js'

// Matches docs/API.md endpoints for Phase 0/1 workspace checks.
export async function listWorkspaces(accessToken) {
  if (!isSupabaseConfigured || !accessToken) {
    return []
  }
  return supabaseRequest('/rest/v1/workspaces?select=id,name,leader_user_id,created_at', {
    token: accessToken,
  })
}

export async function createWorkspace({ name, accessToken }) {
  return supabaseRequest('/rest/v1/rpc/create_workspace', {
    method: 'POST',
    token: accessToken,
    body: { workspace_name: name.trim() },
  })
}

export async function claimInvitation({ code, accessToken }) {
  return supabaseRequest('/rest/v1/rpc/claim_invitation', {
    method: 'POST',
    token: accessToken,
    body: { invite_code: code.trim() },
  })
}
