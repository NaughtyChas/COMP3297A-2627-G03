import { Button, Card } from '@heroui/react'
import { Navigate } from 'react-router'

import AppShell from '../../app/AppShell'
import ProfilePage from '../profile/ProfilePage'
import SignInPage from './SignInPage'
import { useSession } from './SessionProvider'

function SessionStatus() {
  const { error, retry, isSigningOut } = useSession()
  return (
    <main className="sign-in-page">
      <Card className="sign-in-container sign-in-card">
        <Card.Content>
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
  if (user) return <Navigate to={paths.profile} replace />
  return <SignInPage onSignIn={signIn} notice={notice} />
}

export function AuthenticatedLayout({ children }) {
  const { user, isSigningOut, error, signOut, notice, paths } = useSession()
  if (isSigningOut || user === undefined) return <SessionStatus />
  if (!user) return error ? <SessionStatus /> : <Navigate to={paths.signIn} replace />
  return (
    <>
      {/* Routine rechecks keep this mounted. A failed one hides it, with its
          state intact, until a retry succeeds. A new id or role remounts it. */}
      <div key={`${user.id}:${user.role}`} hidden={!!error} inert={!!error}>
        <AppShell
          user={user}
          navigation={[
            { label: 'My profile', to: paths.profile, end: true },
            ...(paths.accounts ? [{ label: 'Accounts', to: paths.accounts, end: true, roles: ['APPROVER'] }] : []),
          ]}
          accountActions={<Button variant="secondary" size="sm" onPress={signOut}>Sign out</Button>}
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
