import { useState } from 'react'
import { clearUrlHash, hasSignupConfirmHash } from '../app/router.js'
import { useSession } from '../app/useSession.js'
import { BrandMark } from '../components/BrandMark.jsx'
import { Button } from '../components/Button.jsx'
import { CheckCircleIcon } from '../components/Icons.jsx'
import { NoticeBanner } from '../components/NoticeBanner.jsx'

export function AuthConfirmPage() {
  const { navigate } = useSession()
  const [needsClick] = useState(() => hasSignupConfirmHash())
  const [verified, setVerified] = useState(!needsClick)

  function handleVerifyNow() {
    clearUrlHash()
    setVerified(true)
    window.setTimeout(() => {
      navigate('/sign-in', { replace: true })
    }, 900)
  }

  return (
    <main className="auth-centered">
      <BrandMark
        href="/sign-in"
        onClick={(event) => {
          event.preventDefault()
          clearUrlHash()
          navigate('/sign-in')
        }}
      />
      <section className="auth-card" aria-labelledby="confirm-title">
        <div className="auth-icon-tile" aria-hidden="true">
          <CheckCircleIcon size={22} />
        </div>
        <h1 id="confirm-title" className="auth-card-title">
          {verified ? 'Email confirmed' : 'Confirm your account'}
        </h1>
        <p className="auth-card-subtitle">
          {verified
            ? 'Your email address is verified. Redirecting you to the sign-in screen so you can access your workspaces.'
            : 'Click the button below to finish verifying your email address for Capstone Tracker.'}
        </p>
        {verified ? (
          <>
            <NoticeBanner tone="success">
              Verification complete. You can now sign in with your email and password.
            </NoticeBanner>
            <Button
              fullWidth
              onClick={() => {
                clearUrlHash()
                navigate('/sign-in', { replace: true })
              }}
            >
              Go to sign in
            </Button>
          </>
        ) : (
          <Button fullWidth onClick={handleVerifyNow}>
            Verify now
          </Button>
        )}
      </section>
    </main>
  )
}
