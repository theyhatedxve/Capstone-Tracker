import { useEffect } from 'react'
import { hasAuthRecoveryHash, hasSignupConfirmHash, parseWorkspaceRoute } from './app/router.js'
import { SessionProvider } from './app/session.jsx'
import { useSession } from './app/useSession.js'
import { isSupabaseConfigured } from './data/supabase.js'
import { AccountPage } from './pages/AccountPage.jsx'
import { AuthConfirmPage } from './pages/AuthConfirmPage.jsx'
import { DashboardPage } from './pages/DashboardPage.jsx'
import { GitHubPage } from './pages/GitHubPage.jsx'
import { JoinPage } from './pages/JoinPage.jsx'
import { MembersPage } from './pages/MembersPage.jsx'
import { ResetPasswordPage } from './pages/ResetPasswordPage.jsx'
import { SignInPage } from './pages/SignInPage.jsx'
import { SignUpPage } from './pages/SignUpPage.jsx'
import { TaskDetailPage } from './pages/TaskDetailPage.jsx'
import { TasksPage } from './pages/TasksPage.jsx'
import { VerificationSentPage } from './pages/VerificationSentPage.jsx'
import { WorkspacesPage } from './pages/WorkspacesPage.jsx'

function RedirectToSignUp({ navigate }) {
  useEffect(() => {
    navigate('/sign-up', { replace: true })
  }, [navigate])
  return <SignUpPage />
}

function AppRoutes() {
  const { pathname, isAuthenticated, navigate } = useSession()

  if (pathname === '/sign-in') return <SignInPage />
  if (pathname === '/sign-up') return <SignUpPage />
  if (pathname === '/sign-up/verify') return <VerificationSentPage />
  if (pathname === '/auth/reset' || hasAuthRecoveryHash()) return <ResetPasswordPage />
  if (pathname === '/auth/confirm' || hasSignupConfirmHash()) return <AuthConfirmPage />
  if (pathname === '/join') return <JoinPage />
  if (pathname === '/account') return isAuthenticated ? <AccountPage /> : <SignInPage />
  if (pathname === '/workspaces') {
    return isSupabaseConfigured && !isAuthenticated
      ? <RedirectToSignUp navigate={navigate} />
      : <WorkspacesPage />
  }

  const wsRoute = parseWorkspaceRoute(pathname)
  if (wsRoute) {
    if (isSupabaseConfigured && !isAuthenticated) {
      return <RedirectToSignUp navigate={navigate} />
    }
    if (wsRoute.section === 'members') {
      return <MembersPage workspaceId={wsRoute.workspaceId} />
    }
    if (wsRoute.section === 'github') {
      return <GitHubPage workspaceId={wsRoute.workspaceId} />
    }
    if (wsRoute.section === 'tasks' && wsRoute.taskId) {
      return <TaskDetailPage key={pathname} workspaceId={wsRoute.workspaceId} taskId={wsRoute.taskId} />
    }
    if (wsRoute.section === 'tasks') {
      return <TasksPage workspaceId={wsRoute.workspaceId} />
    }
    return <DashboardPage workspaceId={wsRoute.workspaceId} />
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
