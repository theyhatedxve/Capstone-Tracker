import { supabaseRequest } from './supabase.js'

// Matches docs/API.md POST /functions/v1/github-authorize contract.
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

  return supabaseRequest('/functions/v1/github-authorize', {
    method: 'POST',
    token: accessToken,
    body: payload,
  })
}
