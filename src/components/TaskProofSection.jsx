import { useState } from 'react'
import {
  downloadTaskAttachment,
  fetchAttachmentBlobUrl,
  formatFileSize,
  MAX_FILES_PER_UPLOAD,
  requestMoreFiles,
  uploadTaskProofFiles,
} from '../data/taskFiles.js'
import { formatShortDate } from '../data/workspaceData.js'
import { Button } from './Button.jsx'
import { NoticeBanner } from './NoticeBanner.jsx'

export function TaskProofSection({
  workspaceId,
  task,
  attachments,
  isLeader,
  isAssignee,
  accessToken,
  onChanged,
  onFeedback,
}) {
  const [preview, setPreview] = useState(null)
  const [requestOpen, setRequestOpen] = useState(false)
  const [requestNote, setRequestNote] = useState('')
  const [extraFiles, setExtraFiles] = useState([])
  const [busy, setBusy] = useState(false)

  const highestBatch = attachments.reduce((max, item) => Math.max(max, Number(item.upload_batch || 1)), 1)
  const nextBatch = highestBatch + 1

  async function handleView(file) {
    try {
      const objectUrl = await fetchAttachmentBlobUrl({
        storagePath: file.storage_path,
        accessToken,
      })
      if (String(file.mime_type || '').startsWith('image/')) {
        if (preview?.url) URL.revokeObjectURL(preview.url)
        setPreview({ name: file.file_name, url: objectUrl })
      } else {
        window.open(objectUrl, '_blank', 'noopener,noreferrer')
        window.setTimeout(() => URL.revokeObjectURL(objectUrl), 60000)
      }
    } catch (error) {
      onFeedback?.({ tone: 'error', text: error.message })
    }
  }

  async function handleDownload(file) {
    try {
      await downloadTaskAttachment({
        storagePath: file.storage_path,
        fileName: file.file_name,
        accessToken,
      })
    } catch (error) {
      onFeedback?.({ tone: 'error', text: error.message })
    }
  }

  async function handleRequestMore(event) {
    event.preventDefault()
    setBusy(true)
    try {
      await requestMoreFiles({
        workspaceId,
        taskId: task.id,
        note: requestNote,
        accessToken,
      })
      setRequestNote('')
      setRequestOpen(false)
      await onChanged?.()
      onFeedback?.({
        tone: 'info',
        text: 'Requested up to 2 more proof files. The teammate can now upload them.',
      })
    } catch (error) {
      onFeedback?.({ tone: 'error', text: error.message })
    } finally {
      setBusy(false)
    }
  }

  async function handleExtraUpload(event) {
    event.preventDefault()
    if (extraFiles.length === 0) {
      onFeedback?.({ tone: 'error', text: 'Select 1 to 2 files to upload.' })
      return
    }
    setBusy(true)
    try {
      await uploadTaskProofFiles({
        workspaceId,
        taskId: task.id,
        files: extraFiles,
        uploadBatch: nextBatch,
        clearRequestAfter: true,
        accessToken,
      })
      setExtraFiles([])
      await onChanged?.()
      onFeedback?.({ tone: 'success', text: 'Additional proof files uploaded.' })
    } catch (error) {
      onFeedback?.({ tone: 'error', text: error.message })
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="panel" aria-label="Uploaded proof files">
      <div className="panel-header">
        <h2 className="panel-title">Proof files</h2>
        <span className="panel-meta tabular-nums">
          {attachments.length} {attachments.length === 1 ? 'file' : 'files'}
        </span>
      </div>

      {task.more_files_requested ? (
        <div className="list-row">
          <NoticeBanner tone="attention">
            Leader requested up to {MAX_FILES_PER_UPLOAD} more files
            {task.more_files_note ? `: "${task.more_files_note}"` : '.'}
          </NoticeBanner>
        </div>
      ) : null}

      {attachments.length === 0 ? (
        <div className="list-row">
          <p className="panel-description">No proof files uploaded yet.</p>
        </div>
      ) : (
        attachments.map((file) => (
          <div key={file.id} className="list-row list-row-inline">
            <div className="workspace-meta" style={{ gap: 2, minWidth: 0 }}>
              <span className="workspace-name" style={{ fontSize: 14, wordBreak: 'break-word' }}>
                {file.file_name}
              </span>
              <span className="field-helper tabular-nums">
                {formatFileSize(file.file_size)} · Uploaded {formatShortDate(file.created_at)}
              </span>
            </div>
            <div className="app-header-actions">
              <Button variant="subtle" onClick={() => handleView(file)}>
                View
              </Button>
              <Button variant="secondary" onClick={() => handleDownload(file)}>
                Download
              </Button>
            </div>
          </div>
        ))
      )}

      {preview ? (
        <div className="list-row">
          <div className="list-row-top">
            <span className="field-label">{preview.name}</span>
            <Button
              variant="subtle"
              onClick={() => {
                URL.revokeObjectURL(preview.url)
                setPreview(null)
              }}
            >
              Close preview
            </Button>
          </div>
          <img
            src={preview.url}
            alt={preview.name}
            style={{ width: '100%', maxHeight: 420, objectFit: 'contain', borderRadius: 8, marginTop: 8 }}
          />
        </div>
      ) : null}

      {isAssignee && task.more_files_requested ? (
        <form className="list-row" onSubmit={handleExtraUpload}>
          <label className="field-label" htmlFor="extra-proof-files">
            Upload additional proof (up to {MAX_FILES_PER_UPLOAD} files)
          </label>
          <input
            id="extra-proof-files"
            type="file"
            multiple
            accept="image/*,.pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.zip"
            className="field-input"
            onChange={(e) => {
              const picked = Array.from(e.target.files || []).slice(0, MAX_FILES_PER_UPLOAD)
              setExtraFiles(picked)
            }}
          />
          <p className="field-helper">
            {extraFiles.length > 0
              ? `Selected: ${extraFiles.map((f) => f.name).join(', ')}`
              : `Max ${MAX_FILES_PER_UPLOAD} files, 10 MB each.`}
          </p>
          <div>
            <Button type="submit" disabled={busy || extraFiles.length === 0}>
              {busy ? 'Uploading...' : 'Upload additional files'}
            </Button>
          </div>
        </form>
      ) : null}

      {isLeader && !task.more_files_requested ? (
        <div className="list-row">
          {!requestOpen ? (
            <div>
              <Button variant="secondary" onClick={() => setRequestOpen(true)}>
                Request 2 more files
              </Button>
            </div>
          ) : (
            <form className="dialog-form" onSubmit={handleRequestMore}>
              <label className="field-label" htmlFor="more-files-note">
                Message to teammate (optional)
              </label>
              <input
                id="more-files-note"
                type="text"
                maxLength={1000}
                className="field-input"
                placeholder="e.g. Please attach the updated ERD screenshot."
                value={requestNote}
                onChange={(e) => setRequestNote(e.target.value)}
              />
              <div className="app-header-actions">
                <Button variant="subtle" disabled={busy} onClick={() => setRequestOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={busy}>
                  {busy ? 'Sending...' : 'Notify & unlock 2 more files'}
                </Button>
              </div>
            </form>
          )}
        </div>
      ) : null}
    </section>
  )
}
