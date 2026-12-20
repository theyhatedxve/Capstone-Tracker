import { useSession } from '../app/useSession.js'
import { BrandMark } from '../components/BrandMark.jsx'
import { Button } from '../components/Button.jsx'
import { CheckCircleIcon } from '../components/Icons.jsx'

export function AuthConfirmPage() {
  const { isAuthenticated, pendingInvite, navigate } = useSession()

  return (
    <main className="auth-centered">
      <BrandMark
        href="/"
        onClick={(event) => {
          event.preventDefault()
          navigate('/')
        }}
      />
      <section className="auth-card" aria-labelledby="confirm-title">
        <div className="auth-icon-tile" aria-hidden="true">
          <CheckCircleIcon size={22} />
        </div>
        <h1 id="confirm-title" className="auth-card-title">
          Email confirmed
        </h1>
        <p className="auth-card-subtitle">
          Your student email is verified. Continue to sign in or open your workspace.
        </p>
        <Button
          fullWidth
          onClick={() => navigate(isAuthenticated ? (pendingInvite ? '/join' : '/workspaces') : '/sign-in')}
        >
          {isAuthenticated ? 'Continue' : 'Go to sign in'}
        </Button>
      </section>
    </main>
  )
}
