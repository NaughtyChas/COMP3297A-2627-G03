import { lazy, Suspense } from 'react'
import { Button, Card } from '@heroui/react'
import { Navigate } from 'react-router'

import AppShell from '../../app/AppShell'
import { visibleScreens } from '../../app/navigation'
import { SkeletonRows } from '../../components'
import { DashboardSummary } from '../dashboard/DashboardSummary'
import { useDashboardQuery } from '../dashboard/dashboardQuery'
import ProfilePage from '../profile/ProfilePage'
import LeaveHistoryActions from '../requests/LeaveHistoryActions'
import SignInPage from './SignInPage'
import { useSession } from './SessionProvider'

// The request form carries the calendar, the largest part of the bundle. Load it on first use.
const NewRequestPage = lazy(() => import('../requests/NewRequestPage'))
const EditRequestPage = lazy(() => import('../requests/EditRequestPage'))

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
  // The sidebar's Approvals badge. It shares the Overview's query, so a decision updates both.
  const dashboard = useDashboardQuery(user, { enabled: user?.role === 'APPROVER' })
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
          badges={{ approvals: dashboard.data?.pending_application_count }}
        >
          {notice && <p className="session-notice" role="status">{notice}</p>}
          <Suspense fallback={<SkeletonRows rows={4} />}>{children}</Suspense>
        </AppShell>
      </div>
      {error && <SessionStatus />}
    </>
  )
}

function ProfileWithBalance({ user }) {
  const dashboard = useDashboardQuery(user)
  return <ProfilePage user={user} summary={dashboard.data} />
}

export function SessionProfile() {
  const { user } = useSession()
  return <AuthenticatedLayout><ProfileWithBalance user={user} /></AuthenticatedLayout>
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
