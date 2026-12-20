import { useState } from 'react'
import { useSession } from '../app/useSession.js'
import { BrandMark } from '../components/BrandMark.jsx'
import { Button } from '../components/Button.jsx'
import { InputField } from '../components/InputField.jsx'
import { NoticeBanner } from '../components/NoticeBanner.jsx'
import { signUpWithEmail } from '../data/auth.js'

const MAX_DISPLAY_NAME = 80

export function SignUpPage() {
  const { pendingInvite, navigate, setSession, setPendingEmail } = useSession()
  const [displayName, setDisplayName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [fieldErrors, setFieldErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    const nextErrors = {}
    const trimmedName = displayName.trim()

    if (!trimmedName) {
      nextErrors.displayName = 'Enter your display name.'
    } else if (trimmedName.length > MAX_DISPLAY_NAME) {
      nextErrors.displayName = `Display name must be ${MAX_DISPLAY_NAME} characters or fewer.`
    }
    if (!email.trim()) {
      nextErrors.email = 'Enter your student email address.'
    }
    if (password.length < 8) {
      nextErrors.password = 'Use at least 8 characters for your password.'
    }

    setFieldErrors(nextErrors)
    setFormError('')
    if (Object.keys(nextErrors).length > 0) {
      return
    }

    setSubmitting(true)
    try {
      const result = await signUpWithEmail({ displayName: trimmedName, email, password })
      if (result.session) {
        setSession(result.session)
        navigate(pendingInvite ? '/join' : '/workspaces', { replace: true })
        return
      }
      setPendingEmail(email.trim())
      navigate('/sign-up/verify', { replace: true })
    } catch (error) {
      setFormError(error.message || 'Could not create your account. Please try again.')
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
      <section className="auth-card" aria-labelledby="sign-up-title">
        <div className="auth-card-header">
          <h1 id="sign-up-title" className="auth-card-title">
            Create an account
          </h1>
          <p className="auth-card-subtitle">
            Use your student email to create or join a workspace.
          </p>
        </div>

        {formError ? <NoticeBanner tone="error">{formError}</NoticeBanner> : null}

        <form className="auth-card-form" onSubmit={handleSubmit} noValidate>
          <InputField
            id="sign-up-name"
            label="Display name"
            type="text"
            autoComplete="name"
            maxLength={MAX_DISPLAY_NAME}
            placeholder="Daniel Cruz"
            helper="Shown to teammates inside your workspaces (max 80 characters)."
            value={displayName}
            onChange={(event) => setDisplayName(event.target.value)}
            error={fieldErrors.displayName}
          />
          <InputField
            id="sign-up-email"
            label="Email"
            type="email"
            autoComplete="email"
            placeholder="you@university.edu"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            error={fieldErrors.email}
          />
          <InputField
            id="sign-up-password"
            label="Password"
            type="password"
            autoComplete="new-password"
            placeholder="At least 8 characters"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            error={fieldErrors.password}
          />
          <Button type="submit" fullWidth disabled={submitting}>
            {submitting ? 'Creating account...' : 'Create account'}
          </Button>
        </form>

        <p className="auth-card-footer">
          <span>Already have an account?</span>
          <button
            type="button"
            className="link-button"
            onClick={() => navigate('/sign-in')}
          >
            Sign in
          </button>
        </p>
      </section>
    </main>
  )
}
