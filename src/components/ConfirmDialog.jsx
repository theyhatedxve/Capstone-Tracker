import { useEffect, useRef } from 'react'
import { Button } from './Button.jsx'

export function ConfirmDialog({
  open,
  title,
  body,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  variant = 'danger',
  busy = false,
  onConfirm,
  onClose,
}) {
  const dialogRef = useRef(null)

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (open && !dialog.open) {
      dialog.showModal()
    } else if (!open && dialog.open) {
      dialog.close()
    }
  }, [open])

  function handleBackdropClick(event) {
    if (event.target === event.currentTarget && !busy) {
      onClose()
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className="app-dialog"
      onCancel={(event) => {
        if (busy) {
          event.preventDefault()
          return
        }
        onClose()
      }}
      onClick={handleBackdropClick}
      aria-labelledby="confirm-dialog-title"
    >
      <div className="dialog-form">
        <h2 id="confirm-dialog-title" className="dialog-title">
          {title}
        </h2>
        <p className="dialog-body">{body}</p>
        <div className="dialog-actions">
          <Button variant="subtle" onClick={onClose} disabled={busy}>
            {cancelLabel}
          </Button>
          <Button variant={variant} onClick={onConfirm} disabled={busy}>
            {busy ? 'Working...' : confirmLabel}
          </Button>
        </div>
      </div>
    </dialog>
  )
}
