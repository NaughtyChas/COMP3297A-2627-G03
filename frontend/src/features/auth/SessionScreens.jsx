import { Button, Card } from '@heroui/react'
import { Navigate } from 'react-router'

import AppShell from '../../app/AppShell'
import { visibleScreens } from '../../app/navigation'
import { DashboardSummary } from '../dashboard/DashboardSummary'
import ProfilePage from '../profile/ProfilePage'
import SignInPage from './SignInPage'
import { useSession } from './SessionProvider'

function SessionStatus() {
  const { error, retry, isSigningOut } = useSession()
  return (
    <main className="session-status">
      <Card className="session-status-card">
        <Card.Content>
          <img className="session-status-mark" src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" width="32" height="32" />
          {error ? <>
            <h1>Unable to check your session</h1>
            <p role="alert">Please try again before continuing.</p>
            <Button variant="secondary" onPress={retry}>Try again</Button>
          </> : <p role="status">{isSigningOut ? 'Signing out…' : 'Checking your session…'}</p>}
        </Card.Content>
      </Card>
    </main>
  )
}

export function SessionSignIn() {
  const { user, isChecking, isSigningOut, error, signIn, notice, paths } = useSession()
  if (isChecking || isSigningOut || error) return <SessionStatus />
  if (user) return <Navigate to={paths.dashboard || paths.profile} replace />
  return <SignInPage onSignIn={signIn} notice={notice} />
}

export function AuthenticatedLayout({ children }) {
  const { user, isChecking, isSigningOut, error, signOut, notice, paths } = useSession()
  if (isChecking || isSigningOut || error) return <SessionStatus />
  if (!user) return <Navigate to={paths.signIn} replace />
  const navigation = visibleScreens(user).map(screen => ({
    ...screen,
    to: screen.key === 'profile' ? paths.profile : screen.path,
  }))
  return (
    <AppShell
      user={user}
      navigation={navigation}
      onSignOut={signOut}
    >
      {notice && <p className="session-notice" role="status">{notice}</p>}
      {children}
    </AppShell>
  )
}

export function SessionProfile() {
  const { user } = useSession()
  return <AuthenticatedLayout><ProfilePage user={user} /></AuthenticatedLayout>
}

export function SessionDashboard() {
  const { user } = useSession()
  return <AuthenticatedLayout><DashboardSummary user={user} /></AuthenticatedLayout>
}
