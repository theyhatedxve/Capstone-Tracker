import { useState } from 'react'
import { useSession } from '../app/useSession.js'
import { deleteMyAccount } from '../data/auth.js'
import { Button } from './Button.jsx'
import { InputField } from './InputField.jsx'
import { NoticeBanner } from './NoticeBanner.jsx'

const CONFIRM_WORD = 'DELETE'

export function DeleteAccountSection({ onDeleted }) {
  const { accessToken, setSession, navigate } = useSession()
  const [confirming, setConfirming] = useState(false)
  const [confirmText, setConfirmText] = useState('')
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState('')

  const matches = confirmText.trim() === CONFIRM_WORD

  async function handleConfirmDelete(event) {
    event.preventDefault()
    if (!matches) {
      setError(`Type ${CONFIRM_WORD} to confirm permanent deletion.`)
      return
    }
    setDeleting(true)
    setError('')
    try {
      await deleteMyAccount(accessToken)
      setSession(null)
      if (onDeleted) onDeleted()
      navigate('/sign-in', { replace: true })
    } catch (err) {
      setError(err.message || 'Could not delete your account. Please try again.')
      setDeleting(false)
    }
  }

  return (
    <section
      className="panel panel-padded"
      aria-label="Delete account"
      style={{ borderColor: 'var(--color-error-border)' }}
    >
      <h2 className="panel-title" style={{ color: 'var(--color-error-text)' }}>
        Delete account
      </h2>
      <p className="panel-description">
        Permanently delete your account, profile, GitHub identity link, owned workspaces,
        and your task data. This action cannot be undone.
      </p>

      {error ? <NoticeBanner tone="error">{error}</NoticeBanner> : null}

      {!confirming ? (
        <div>
          <Button variant="danger" onClick={() => setConfirming(true)}>
            Delete account
          </Button>
        </div>
      ) : (
        <form className="dialog-form" onSubmit={handleConfirmDelete}>
          <InputField
            id="delete-account-confirm"
            label={`Type ${CONFIRM_WORD} to confirm`}
            autoComplete="off"
            placeholder={CONFIRM_WORD}
            value={confirmText}
            onChange={(e) => setConfirmText(e.target.value)}
          />
          <div className="app-header-actions">
            <Button
              variant="subtle"
              disabled={deleting}
              onClick={() => {
                setConfirming(false)
                setConfirmText('')
                setError('')
              }}
            >
              Cancel
            </Button>
            <Button type="submit" variant="danger" disabled={!matches || deleting}>
              {deleting ? 'Deleting account...' : 'Permanently delete account'}
            </Button>
          </div>
        </form>
      )}
    </section>
  )
}
