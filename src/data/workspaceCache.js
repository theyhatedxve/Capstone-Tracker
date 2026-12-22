const workspaceCache = new Map()
const userCache = new Map()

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

export function setCachedTaskDetail(workspaceId, userId, taskId, detail, bundle) {
  const currentDetails = getCachedWorkspace(workspaceId, userId)?.taskDetails || {}
  setCachedWorkspace(workspaceId, userId, {
    bundle,
    taskDetails: { ...currentDetails, [taskId]: detail },
  })
}

export function getCachedUser(userId) {
  if (!userId) return null
  return userCache.get(userId) || null
}

export function setCachedUser(userId, patch) {
  if (!userId) return
  const current = userCache.get(userId) || {}
  userCache.set(userId, { ...current, ...patch })
}

export function clearWorkspaceCache() {
  workspaceCache.clear()
  userCache.clear()
}
