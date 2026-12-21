import { useState } from 'react'
import { getAuthErrorFromHash, getRecoveryTokenFromHash } from '../app/router.js'
import { useSession } from '../app/useSession.js'
import { BrandMark } from '../components/BrandMark.jsx'
import { Button } from '../components/Button.jsx'
import { InputField } from '../components/InputField.jsx'
import { NoticeBanner } from '../components/NoticeBanner.jsx'
import { requestPasswordReset, updateUserPassword } from '../data/auth.js'

export function ResetPasswordPage() {
  const { accessToken, navigate } = useSession()
  const hashError = getAuthErrorFromHash()
  const recoveryToken = hashError ? '' : getRecoveryTokenFromHash() || accessToken
  const hasRecoverySession = Boolean(recoveryToken)

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [fieldErrors, setFieldErrors] = useState({})
  const [status, setStatus] = useState('')
  const [error, setError] = useState(hashError)
  const [submitting, setSubmitting] = useState(false)

  async function handleRequestReset(event) {
    event.preventDefault()
    if (!email.trim()) {
      setFieldErrors({ email: 'Enter your email address.' })
      return
    }
    setFieldErrors({})
    setError('')
    setStatus('')
    setSubmitting(true)
    try {
      await requestPasswordReset(email)
      setStatus('If an account exists for that email, a password reset link has been sent.')
    } catch (err) {
      setError(err.message || 'Could not send a password reset email.')
    } finally {
      setSubmitting(false)
    }
  }

  async function handleUpdatePassword(event) {
    event.preventDefault()
    const nextErrors = {}
    if (password.length < 8) {
      nextErrors.password = 'Use at least 8 characters.'
    }
    if (confirmPassword !== password) {
      nextErrors.confirmPassword = 'Passwords do not match.'
    }
    setFieldErrors(nextErrors)
    setError('')
    setStatus('')
    if (Object.keys(nextErrors).length > 0) {
      return
    }

    setSubmitting(true)
    try {
      await updateUserPassword({ password, accessToken: recoveryToken })
      setStatus('Password updated. You can now sign in with your new password.')
    } catch (err) {
      setError(err.message || 'Could not update your password. Request a new reset link.')
    } finally {
      setSubmitting(false)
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
      <section className="auth-card" aria-labelledby="reset-title">
        <div className="auth-card-header">
          <h1 id="reset-title" className="auth-card-title">
            Set a new password
          </h1>
          <p className="auth-card-subtitle">
            {hasRecoverySession
              ? 'Choose a new password for your Capstone Tracker account.'
              : 'Enter your email to receive a password recovery link.'}
          </p>
        </div>

        {status ? <NoticeBanner tone="success">{status}</NoticeBanner> : null}
        {error ? <NoticeBanner tone="error">{error}</NoticeBanner> : null}

        {hasRecoverySession ? (
          <form className="auth-card-form" onSubmit={handleUpdatePassword} noValidate>
            <InputField
              id="reset-password"
              label="New password"
              type="password"
              autoComplete="new-password"
              placeholder="At least 8 characters"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              error={fieldErrors.password}
            />
            <InputField
              id="reset-confirm-password"
              label="Confirm password"
              type="password"
              autoComplete="new-password"
              placeholder="Re-enter new password"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              error={fieldErrors.confirmPassword}
            />
            <Button type="submit" fullWidth disabled={submitting}>
              {submitting ? 'Updating...' : 'Update password'}
            </Button>
          </form>
        ) : (
          <form className="auth-card-form" onSubmit={handleRequestReset} noValidate>
            <InputField
              id="reset-email"
              label="Email"
              type="email"
              autoComplete="email"
              placeholder="you@university.edu"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              error={fieldErrors.email}
            />
            <Button type="submit" fullWidth disabled={submitting}>
              {submitting ? 'Sending link...' : 'Send reset link'}
            </Button>
          </form>
        )}

        <Button variant="subtle" fullWidth onClick={() => navigate('/sign-in')}>
          Back to sign in
        </Button>
      </section>
    </main>
  )
}
