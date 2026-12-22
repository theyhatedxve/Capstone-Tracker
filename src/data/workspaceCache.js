const workspaceCache = new Map()

function cacheKey(workspaceId, userId) {
  return `${userId || 'anon'}:${workspaceId}`
}

export function getCachedWorkspace(workspaceId, userId) {
  if (!workspaceId) return null
  return workspaceCache.get(cacheKey(workspaceId, userId)) || null
}

export function setCachedWorkspace(workspaceId, userId, patch) {
  if (!workspaceId) return
  const key = cacheKey(workspaceId, userId)
  const current = workspaceCache.get(key) || {}
  workspaceCache.set(key, { ...current, ...patch })
}

export function clearWorkspaceCache() {
  workspaceCache.clear()
}
