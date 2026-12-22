import { useEffect, useRef, useState } from 'react'
import { Button } from './Button.jsx'

export function ReturnFeedbackDialog({ open, taskTitle, assigneeName, onClose, onConfirm }) {
  const dialogRef = useRef(null)
  const [feedback, setFeedback] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (open && !dialog.open) {
      dialog.showModal()
    } else if (!open && dialog.open) {
      dialog.close()
    }
  }, [open])

  function handleClose() {
    setError('')
    onClose()
  }

  async function handleSubmit(event) {
    event.preventDefault()
    if (!feedback.trim()) {
      setError('Feedback is required when returning a task.')
      return
    }
    setError('')
    onClose()
    if (await onConfirm(feedback.trim())) setFeedback('')
  }

  return (
    <dialog
      ref={dialogRef}
      className="app-dialog"
      onCancel={handleClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) handleClose()
      }}
      aria-labelledby="return-dialog-title"
    >
      <form className="dialog-form" onSubmit={handleSubmit}>
        <h2 id="return-dialog-title" className="dialog-title">Return with feedback</h2>
        <p className="dialog-body">
          This moves &ldquo;{taskTitle}&rdquo; back to In progress so {assigneeName} can address your
          feedback and resubmit.
        </p>
        <div className="field">
          <label className="field-label" htmlFor="return-feedback-text">
            Feedback (required)
          </label>
          <textarea
            id="return-feedback-text"
            className="field-input field-textarea"
            maxLength={4000}
            placeholder="Describe what needs to be updated before resubmitting."
            value={feedback}
            onChange={(e) => setFeedback(e.target.value)}
            aria-invalid={error ? 'true' : undefined}
          />
          {error ? <p className="field-error" role="alert">{error}</p> : null}
        </div>
        <div className="dialog-actions">
          <Button variant="subtle" onClick={handleClose}>Cancel</Button>
          <Button type="submit">Return task</Button>
        </div>
      </form>
    </dialog>
  )
}
