import { ApiError, getSupabaseConfig, supabaseRequest } from './supabase.js'

export const MAX_FILES_PER_UPLOAD = 2
export const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024
const BUCKET = 'task-proof'

function sanitizeFileName(name) {
  return String(name || 'file')
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120) || 'file'
}

export function formatFileSize(bytes) {
  const value = Number(bytes || 0)
  if (value < 1024) return `${value} B`
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`
  return `${(value / (1024 * 1024)).toFixed(1)} MB`
}

export async function listTaskAttachments({ workspaceId, taskId, accessToken }) {
  const params = new URLSearchParams({
    workspace_id: `eq.${workspaceId}`,
    task_id: `eq.${taskId}`,
    select: 'id,workspace_id,task_id,uploaded_by,storage_path,file_name,mime_type,file_size,upload_batch,created_at',
    order: 'created_at.desc',
  })
  return (await supabaseRequest(`/rest/v1/task_attachments?${params.toString()}`, { token: accessToken })) || []
}

export async function uploadTaskProofFiles({
  workspaceId,
  taskId,
  files,
  uploadBatch = 1,
  clearRequestAfter = false,
  accessToken,
}) {
  const list = Array.from(files || [])
  if (list.length === 0) {
    throw new ApiError('Select at least 1 proof file or image.', { code: 'invalid_fields' })
  }
  if (list.length > MAX_FILES_PER_UPLOAD) {
    throw new ApiError(`You can only upload up to ${MAX_FILES_PER_UPLOAD} files per upload.`, {
      code: 'file_limit_reached',
    })
  }
  for (const file of list) {
    if (file.size > MAX_FILE_SIZE_BYTES) {
      throw new ApiError(`"${file.name}" exceeds the 10 MB size limit.`, { code: 'file_too_large' })
    }
  }

  const { url, key } = getSupabaseConfig()
  const uploaded = []

  for (const file of list) {
    const safeName = sanitizeFileName(file.name)
    const uniqueId = crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`
    const storagePath = `${workspaceId}/${taskId}/${uniqueId}-${safeName}`

    const response = await fetch(`${url}/storage/v1/object/${BUCKET}/${storagePath}`, {
      method: 'POST',
      headers: {
        apikey: key,
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': file.type || 'application/octet-stream',
        'x-upsert': 'false',
      },
      body: file,
    })

    if (!response.ok) {
      const errText = await response.text().catch(() => '')
      throw new ApiError(`Failed to upload "${file.name}". ${errText || `HTTP ${response.status}`}`, {
        status: response.status,
        code: 'upload_failed',
      })
    }

    const row = await supabaseRequest('/rest/v1/rpc/record_task_attachment', {
      method: 'POST',
      token: accessToken,
      body: {
        p_workspace_id: workspaceId,
        p_task_id: taskId,
        p_storage_path: storagePath,
        p_file_name: file.name,
        p_mime_type: file.type || 'application/octet-stream',
        p_file_size: file.size,
        p_upload_batch: uploadBatch,
      },
    })
    uploaded.push(row)
  }

  if (clearRequestAfter) {
    await supabaseRequest('/rest/v1/rpc/clear_more_files_request', {
      method: 'POST',
      token: accessToken,
      body: { p_workspace_id: workspaceId, p_task_id: taskId },
    })
  }

  return uploaded
}

export async function fetchAttachmentBlobUrl({ storagePath, accessToken }) {
  const { url, key } = getSupabaseConfig()
  const response = await fetch(`${url}/storage/v1/object/authenticated/${BUCKET}/${storagePath}`, {
    method: 'GET',
    headers: {
      apikey: key,
      Authorization: `Bearer ${accessToken}`,
    },
  })
  if (!response.ok) {
    throw new ApiError(`Could not open file (HTTP ${response.status}).`, {
      status: response.status,
      code: 'download_failed',
    })
  }
  const blob = await response.blob()
  return URL.createObjectURL(blob)
}

export async function downloadTaskAttachment({ storagePath, fileName, accessToken }) {
  const objectUrl = await fetchAttachmentBlobUrl({ storagePath, accessToken })
  const link = document.createElement('a')
  link.href = objectUrl
  link.download = fileName || 'download'
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500)
}

export async function requestMoreFiles({ workspaceId, taskId, note, accessToken }) {
  return supabaseRequest('/rest/v1/rpc/request_more_files', {
    method: 'POST',
    token: accessToken,
    body: {
      p_workspace_id: workspaceId,
      p_task_id: taskId,
      p_note: note?.trim() || null,
    },
  })
}
