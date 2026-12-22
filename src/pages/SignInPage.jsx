import { useState } from 'react'
import { useSession } from '../app/useSession.js'
import { BrandMark } from '../components/BrandMark.jsx'
import { Button } from '../components/Button.jsx'
import { CheckCircleIcon } from '../components/Icons.jsx'
import { InputField } from '../components/InputField.jsx'
import { NoticeBanner } from '../components/NoticeBanner.jsx'
import { signInWithEmail } from '../data/auth.js'
import { isSupabaseConfigured } from '../data/supabase.js'

const FEATURES = [
  'Assigned tasks with append-only updates and blockers',
  'Explicit leader review: Mark done or Return with feedback',
  'Read-only GitHub App sync kept distinct from progress notes',
]

export function SignInPage() {
  const { pendingInvite, sessionExpired, navigate, setSession } = useSession()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [fieldErrors, setFieldErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    const nextErrors = {}
    if (!email.trim()) {
      nextErrors.email = 'Enter your email address.'
    }
    if (!password) {
      nextErrors.password = 'Enter your password.'
    }
    setFieldErrors(nextErrors)
    setFormError('')
    if (Object.keys(nextErrors).length > 0) {
      return
    }

    setSubmitting(true)
    try {
      const session = await signInWithEmail({ email, password })
      setSession(session)
      navigate(pendingInvite ? '/join' : '/workspaces', { replace: true })
    } catch (error) {
      setFormError(error.message || 'Unable to sign in. Check your email and password.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="auth-split">
      <section className="auth-split-brand" aria-label="About Capstone Tracker">
        <BrandMark
          href="/sign-in"
          onClick={(event) => {
            event.preventDefault()
            navigate('/sign-in')
          }}
        />
        <div className="auth-brand-copy">
          <h1 className="auth-brand-title">
            One workspace for tasks, progress updates, and verified GitHub activity.
          </h1>
          <p className="auth-brand-lead">
            Keep student group reviews clear and grounded. Leaders approve work from a single
            queue, while teammates see assigned tasks and their own commits.
          </p>
          <ul className="auth-feature-list">
            {FEATURES.map((item) => (
              <li key={item} className="auth-feature-item">
                <CheckCircleIcon size={18} />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
        <p className="auth-brand-footer">
          Built for student capstone teams · Private group workspaces
        </p>
      </section>

      <section className="auth-split-form" aria-label="Sign in form">
        <div className="auth-card">
          <div className="auth-card-header">
            <h2 className="auth-card-title">Sign in</h2>
            <p className="auth-card-subtitle">
              Access your capstone workspace and review queue.
            </p>
          </div>

          {sessionExpired ? (
            <NoticeBanner tone="attention">
              Your session expired. Sign in again to continue.
            </NoticeBanner>
          ) : null}

          {pendingInvite ? (
            <NoticeBanner tone="info">
              Pending invite will resume after you sign in.
            </NoticeBanner>
          ) : null}

          {!isSupabaseConfigured ? (
            <NoticeBanner tone="attention">
              Phase 0 setup: add VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY in
              .env.local to sign in with Supabase.
            </NoticeBanner>
          ) : null}

          {formError ? <NoticeBanner tone="error">{formError}</NoticeBanner> : null}

          <form className="auth-card-form" onSubmit={handleSubmit} noValidate>
            <InputField
              id="sign-in-email"
              label="Email"
              type="email"
              autoComplete="email"
              placeholder="maya.santos@university.edu"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              error={fieldErrors.email}
            />
            <InputField
              id="sign-in-password"
              label="Password"
              type="password"
              autoComplete="current-password"
              placeholder="••••••••••••"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              error={fieldErrors.password}
            />
            <div className="auth-row-end">
              <button
                type="button"
                className="link-button"
                onClick={() => navigate('/auth/reset')}
              >
                Forgot password?
              </button>
            </div>
            <Button type="submit" fullWidth disabled={submitting}>
              {submitting ? 'Signing in...' : 'Sign in'}
            </Button>
          </form>

          <p className="auth-card-footer">
            <span>New to Capstone Tracker?</span>
            <button
              type="button"
              className="link-button"
              onClick={() => navigate('/sign-up')}
            >
              Create an account
            </button>
          </p>
        </div>
      </section>
    </main>
  )
}
