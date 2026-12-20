import { isWorkspaceDetailPath } from './app/router.js'
import { SessionProvider, useSession } from './app/session.jsx'
import { AccountPage } from './pages/AccountPage.jsx'
import { AuthConfirmPage } from './pages/AuthConfirmPage.jsx'
import { ResetPasswordPage } from './pages/ResetPasswordPage.jsx'
import { SignInPage } from './pages/SignInPage.jsx'
import { SignUpPage } from './pages/SignUpPage.jsx'
import { VerificationSentPage } from './pages/VerificationSentPage.jsx'
import { WorkspacesPage } from './pages/WorkspacesPage.jsx'

function AppRoutes() {
  const { pathname, isAuthenticated } = useSession()

  if (pathname === '/sign-in') {
    return <SignInPage />
  }
  if (pathname === '/sign-up') {
    return <SignUpPage />
  }
  if (pathname === '/sign-up/verify') {
    return <VerificationSentPage />
  }
  if (pathname === '/auth/reset') {
    return <ResetPasswordPage />
  }
  if (pathname === '/auth/confirm') {
    return <AuthConfirmPage />
  }
  if (pathname === '/account') {
    return isAuthenticated ? <AccountPage /> : <SignInPage />
  }
  if (pathname === '/workspaces' || isWorkspaceDetailPath(pathname)) {
    return <WorkspacesPage />
  }
  if (pathname === '/join') {
    return isAuthenticated ? <WorkspacesPage /> : <SignInPage />
  }
  return isAuthenticated ? <WorkspacesPage /> : <SignInPage />
}

export default function App() {
  return (
    <SessionProvider>
      <AppRoutes />
    </SessionProvider>
  )
}
