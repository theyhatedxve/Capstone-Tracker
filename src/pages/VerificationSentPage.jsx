import { useState } from 'react'
import { useSession } from '../app/useSession.js'
import { BrandMark } from '../components/BrandMark.jsx'
import { Button } from '../components/Button.jsx'
import { MailIcon } from '../components/Icons.jsx'
import { NoticeBanner } from '../components/NoticeBanner.jsx'
import { resendVerificationEmail } from '../data/auth.js'

export function VerificationSentPage() {
  const { pendingEmail, navigate } = useSession()
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const [sending, setSending] = useState(false)

  const emailLabel = pendingEmail || 'your student email'

  async function handleResend() {
    if (!pendingEmail) {
      setError('Return to sign up to enter your email address again.')
      return
    }
    setSending(true)
    setStatus('')
    setError('')
    try {
      await resendVerificationEmail(pendingEmail)
      setStatus(`Verification link resent to ${pendingEmail}.`)
    } catch (err) {
      setError(err.message || 'Could not resend the verification email.')
    } finally {
      setSending(false)
    }
  }

  return (
    <main className="auth-centered">
      <BrandMark
        href="/sign-in"
        onClick={(event) => {
          event.preventDefault()
          navigate('/sign-in')
        }}
      />
      <section className="auth-card" aria-labelledby="verify-title">
        <div className="auth-icon-tile" aria-hidden="true">
          <MailIcon size={22} />
        </div>
        <h1 id="verify-title" className="auth-card-title">
          Verify your email
        </h1>
        <p className="auth-card-subtitle">
          We sent a verification link to {emailLabel}. Open the link to activate your account
          and resume any pending workspace invite.
        </p>

        {status ? <NoticeBanner tone="success">{status}</NoticeBanner> : null}
        {error ? <NoticeBanner tone="error">{error}</NoticeBanner> : null}

        <div className="auth-actions">
          <Button
            variant="secondary"
            fullWidth
            onClick={handleResend}
            disabled={sending}
          >
            {sending ? 'Sending...' : 'Resend verification email'}
          </Button>
          <Button variant="subtle" fullWidth onClick={() => navigate('/sign-in')}>
            Back to sign in
          </Button>
        </div>
      </section>
    </main>
  )
}
