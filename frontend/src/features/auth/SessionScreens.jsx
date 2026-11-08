import { Button, Card } from '@heroui/react'
import { Navigate } from 'react-router'

import AppShell from '../../app/AppShell'
import { visibleScreens } from '../../app/navigation'
import { DashboardSummary } from '../dashboard/DashboardSummary'
import ProfilePage from '../profile/ProfilePage'
import EditRequestPage from '../requests/EditRequestPage'
import LeaveHistoryActions from '../requests/LeaveHistoryActions'
import NewRequestPage from '../requests/NewRequestPage'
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
  // Only the first check blocks; a routine recheck keeps the form and its input.
  if ((isChecking && user === undefined) || isSigningOut || error) return <SessionStatus />
  if (user) return <Navigate to={paths.dashboard || paths.profile} replace />
  return <SignInPage onSignIn={signIn} notice={notice} />
}

export function AuthenticatedLayout({ children }) {
  const { user, isSigningOut, error, signOut, notice, paths } = useSession()
  if (isSigningOut || user === undefined) return <SessionStatus />
  if (!user) return error ? <SessionStatus /> : <Navigate to={paths.signIn} replace />
  const navigation = visibleScreens(user).map(screen => ({
    ...screen,
    to: screen.key === 'profile' ? paths.profile : screen.path,
  }))
  return (
    <>
      {/* Routine rechecks keep this mounted. A failed one hides it, with its
          state intact, until a retry succeeds. A new id or role remounts it. */}
      <div key={`${user.id}:${user.role}`} hidden={!!error} inert={!!error}>
        <AppShell
          user={user}
          navigation={navigation}
          onSignOut={signOut}
        >
          {notice && <p className="session-notice" role="status">{notice}</p>}
          {children}
        </AppShell>
      </div>
      {error && <SessionStatus />}
    </>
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

export function SessionRequests() {
  const { user } = useSession()
  return <AuthenticatedLayout><LeaveHistoryActions user={user} /></AuthenticatedLayout>
}

export function SessionNewRequest() {
  const { user } = useSession()
  return <AuthenticatedLayout><NewRequestPage user={user} /></AuthenticatedLayout>
}

export function SessionEditRequest() {
  const { user } = useSession()
  return <AuthenticatedLayout><EditRequestPage user={user} /></AuthenticatedLayout>
}
