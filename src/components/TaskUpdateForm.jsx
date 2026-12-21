import { MAX_FILES_PER_UPLOAD } from '../data/taskFiles.js'
import { Button } from './Button.jsx'

export function TaskUpdateForm({
  note, setNote, blocker, setBlocker, proofFiles, setProofFiles, setFeedback, busy, onPost,
}) {
  return (
    <section className="panel panel-padded" aria-label="Post update">
      <h2 className="panel-title">Post update</h2>
      <div className="field">
        <label className="field-label" htmlFor="task-note">Progress note</label>
        <textarea
          id="task-note"
          className="field-input field-textarea"
          maxLength={4000}
          placeholder="Share completed work and next steps."
          value={note}
          disabled={busy}
          onChange={(e) => setNote(e.target.value)}
        />
      </div>
      <div className="field">
        <label className="field-label" htmlFor="task-blocker">Blocker (optional)</label>
        <input
          id="task-blocker"
          type="text"
          className="field-input"
          maxLength={4000}
          placeholder="Note anything blocking progress."
          value={blocker}
          disabled={busy}
          onChange={(e) => setBlocker(e.target.value)}
        />
      </div>
      <div className="field">
        <label className="field-label" htmlFor="task-proof-files">
          Proof files (required to submit, max {MAX_FILES_PER_UPLOAD})
        </label>
        <input
          id="task-proof-files"
          type="file"
          multiple
          accept="image/*,.pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.zip"
          className="field-input"
          disabled={busy}
          onChange={(e) => {
            const picked = Array.from(e.target.files || [])
            e.target.value = ''
            if (picked.length > MAX_FILES_PER_UPLOAD) {
              setFeedback({
                tone: 'error',
                text: `Only ${MAX_FILES_PER_UPLOAD} files allowed per upload. Selected the first ${MAX_FILES_PER_UPLOAD}.`,
              })
            }
            setProofFiles(picked.slice(0, MAX_FILES_PER_UPLOAD))
          }}
        />
        <p className="field-helper">
          {proofFiles.length > 0
            ? `Selected: ${proofFiles.map((f) => f.name).join(', ')}`
            : 'Upload a document or image showing your completed work (max 10 MB each).'}
        </p>
      </div>
      <div className="app-header-actions">
        <Button variant="secondary" onClick={() => onPost(false)} disabled={busy}>
          Post update
        </Button>
        <Button onClick={() => onPost(true)} disabled={busy}>
          Submit for review
        </Button>
      </div>
    </section>
  )
}
