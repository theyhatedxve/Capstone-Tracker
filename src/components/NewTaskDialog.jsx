import { useEffect, useRef, useState } from 'react'
import { Button } from './Button.jsx'
import { InputField } from './InputField.jsx'

export function NewTaskDialog({ open, members, onClose, onCreate }) {
  const dialogRef = useRef(null)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [assigneeId, setAssigneeId] = useState(members[1]?.id || members[0]?.id || '')
  const [dueOn, setDueOn] = useState('2026-12-29')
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

  function handleSubmit(event) {
    event.preventDefault()
    if (!title.trim()) {
      setError('Enter a task title.')
      return
    }
    setError('')
    onCreate({ title: title.trim(), description: description.trim(), assigneeId, dueOn })
    setTitle('')
    setDescription('')
    onClose()
  }

  return (
    <dialog
      ref={dialogRef}
      className="app-dialog"
      onCancel={handleClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) handleClose()
      }}
      aria-labelledby="new-task-title"
    >
      <form className="dialog-form" onSubmit={handleSubmit}>
        <h2 id="new-task-title" className="dialog-title">New task</h2>
        <InputField
          id="new-task-name"
          label="Task title"
          maxLength={120}
          placeholder="Implement nightly stop icon set"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          error={error}
        />
        <div className="field">
          <label className="field-label" htmlFor="new-task-desc">Description</label>
          <textarea
            id="new-task-desc"
            className="field-input field-textarea"
            maxLength={4000}
            placeholder="Replace temporary markers with final accessible SVG icons."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>
        <div className="field">
          <label className="field-label" htmlFor="new-task-assignee">Assignee</label>
          <select
            id="new-task-assignee"
            className="field-input"
            value={assigneeId}
            onChange={(e) => setAssigneeId(e.target.value)}
          >
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name} ({m.role === 'leader' ? 'Leader' : 'Teammate'})
              </option>
            ))}
          </select>
        </div>
        <InputField
          id="new-task-due"
          label="Due date"
          type="date"
          value={dueOn}
          onChange={(e) => setDueOn(e.target.value)}
        />
        <div className="dialog-actions">
          <Button variant="subtle" onClick={handleClose}>Cancel</Button>
          <Button type="submit">Create task</Button>
        </div>
      </form>
    </dialog>
  )
}
