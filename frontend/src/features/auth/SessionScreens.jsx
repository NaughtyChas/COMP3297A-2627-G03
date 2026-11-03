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
  if (isChecking || isSigningOut || error) return <SessionStatus />
  if (user) return <Navigate to={paths.profile} replace />
  return <SignInPage onSignIn={signIn} notice={notice} />
}

export function AuthenticatedLayout({ children }) {
  const { user, isChecking, isSigningOut, error, signOut, notice, paths } = useSession()
  if (isChecking || isSigningOut || error) return <SessionStatus />
  if (!user) return <Navigate to={paths.signIn} replace />
  return (
    <AppShell
      user={user}
      navigation={[
        { label: 'My profile', to: paths.profile, end: true },
        ...(paths.accounts ? [{ label: 'Accounts', to: paths.accounts, end: true, roles: ['APPROVER'] }] : []),
        ...(paths.approvals ? [{ label: 'Approvals', to: paths.approvals, end: true, roles: ['APPROVER'] }] : []),
      ]}
      accountActions={<Button variant="secondary" size="sm" onPress={signOut}>Sign out</Button>}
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
