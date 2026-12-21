import { supabaseRequest } from './supabase.js'

// Matches docs/API.md GitHub authorization and activity endpoints.
export async function startGitHubAuthorization({
  purpose,
  workspaceId,
  repositoryFullName,
  accessToken,
}) {
  const payload = { purpose }
  if (purpose === 'connect_repository') {
    payload.workspace_id = workspaceId
    payload.repository_full_name = repositoryFullName.trim()
  }

  try {
    return await supabaseRequest('/functions/v1/github-authorize', {
      method: 'POST',
      token: accessToken,
      body: payload,
    })
  } catch (error) {
    if (error?.code === 'network_error') {
      throw new Error(
        'GitHub OAuth Edge Function (github-authorize) is not deployed yet on this Supabase project.',
      )
    }
    throw error
  }
}

export async function unlinkGitHubIdentity(accessToken) {
  return supabaseRequest('/rest/v1/rpc/unlink_github_identity', {
    method: 'POST',
    token: accessToken,
  })
}

export async function readGitHubActivity({ workspaceId, memberUserId, accessToken }) {
  return supabaseRequest('/rest/v1/rpc/read_github_activity', {
    method: 'POST',
    token: accessToken,
    body: {
      p_workspace_id: workspaceId,
      p_member_user_id: memberUserId || null,
    },
  })
}

export async function disconnectGitHubRepository({ workspaceId, accessToken }) {
  return supabaseRequest('/rest/v1/rpc/disconnect_github_repository', {
    method: 'POST',
    token: accessToken,
    body: { p_workspace_id: workspaceId },
  })
}

export async function syncGitHubRepository({ workspaceId, accessToken }) {
  return supabaseRequest('/functions/v1/github-sync', {
    method: 'POST',
    token: accessToken,
    body: { workspace_id: workspaceId },
  })
}
