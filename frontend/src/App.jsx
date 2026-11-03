import { Button } from '@heroui/react'
import SessionAccounts from './features/accounts/SessionAccounts'
import SessionApprovals from './features/approvals/SessionApprovals'
import { useQuery } from '@tanstack/react-query'
import { lazy, Suspense } from 'react'
import { Outlet, Route, Routes } from 'react-router'

import { apiRequest } from './api/client'
import { queryKeys } from './api/query'
import { appPaths, previewPaths } from './app/routes'
import SessionProvider from './features/auth/SessionProvider'
import { SessionProfile, SessionSignIn } from './features/auth/SessionScreens'

// Keep fixture data and the preview screen out of production builds.
const ProfilePreview = import.meta.env.DEV
  ? lazy(() => import('./features/profile/ProfilePreview'))
  : null

const SignInPreview = import.meta.env.DEV
  ? lazy(() => import('./features/auth/SignInPreview'))
  : null

const SessionPreview = import.meta.env.DEV
  ? lazy(() => import('./features/auth/SessionPreview'))
  : null

const AccountsPreview = import.meta.env.DEV
  ? lazy(() => import('./features/accounts/AccountsPreview'))
  : null

const ApprovalPreview = import.meta.env.DEV
  ? lazy(() => import('./features/approvals/ApprovalPreview'))
  : null

/**
 * Temporary landing page proving that the browser reaches Django and SQLite
 * through the same-origin /api proxy. #20 replaces it with the real shell and
 * sign-in flow.
 */
function FoundationStatus() {
  const health = useQuery({
    queryKey: queryKeys.health,
    queryFn: ({ signal }) => apiRequest('/health/', { signal }),
  })
  const state = health.isPending
    ? 'Checking the backend and database...'
    : health.isSuccess
      ? 'Backend and database connected.'
      : `Connection unavailable: ${health.error.message}`
  return (
    <section className="foundation" aria-labelledby="foundation-title">
      <p className="eyebrow">WORKSMARTSE</p>
      <h1 id="foundation-title">LeaveFlowSE</h1>
      <p className="intro">
        The development foundation is running. Feature pages are added by their
        own tickets.
      </p>
      <p className="connection-status" role="status">
        <span
          className={`status-dot ${health.isSuccess ? 'connected' : ''}`}
        />
        {state}
      </p>
      {health.isError && (
        <Button onPress={() => health.refetch()}>Try again</Button>
      )}
    </section>
  )
}

export default function App() {
  return (
    <div data-app-ready>
      <Routes>
        {ApprovalPreview && <Route path={previewPaths.approvals} element={<Suspense fallback={<p role="status">Loading preview…</p>}><ApprovalPreview /></Suspense>} />}
        {import.meta.env.DEV && (
          <Route path={previewPaths.accounts} element={
            <Suspense fallback={<p role="status">Loading preview…</p>}>
              <AccountsPreview />
            </Suspense>
          } />
        )}
        <Route element={<SessionProvider><Outlet /></SessionProvider>}>
          <Route path={appPaths.signIn} element={<SessionSignIn />} />
          <Route path={appPaths.profile} element={<SessionProfile />} />
          <Route path={appPaths.accounts} element={<SessionAccounts />} />
          <Route path={appPaths.approvals} element={<SessionApprovals />} />
        </Route>
        {import.meta.env.DEV && (
          <Route path="/_dev/session/*" element={
            <Suspense fallback={<p role="status">Loading preview…</p>}>
              <SessionPreview />
            </Suspense>
          } />
        )}
        {import.meta.env.DEV && (
          <Route path={previewPaths.profile} element={
            <Suspense fallback={<p role="status">Loading preview…</p>}>
              <ProfilePreview />
            </Suspense>
          } />
        )}
        {import.meta.env.DEV && (
          <Route path={previewPaths.signIn} element={
            <Suspense fallback={<p role="status">Loading preview…</p>}>
              <SignInPreview />
            </Suspense>
          } />
        )}
        <Route path="*" element={<main className="foundation-page"><FoundationStatus /></main>} />
      </Routes>
    </div>
  )
}
