import { lazy, Suspense, useEffect } from 'react'
import { buttonVariants } from '@heroui/react'
import { Link, Navigate, Outlet, Route, Routes, useLocation } from 'react-router'
import SessionAccounts from './features/accounts/SessionAccounts'
import SessionApprovals from './features/approvals/SessionApprovals'
import SessionStaffLeave from './features/records/SessionStaffLeave'

import { appPaths, homePath, previewPaths } from './app/routes'
import { EmptyState, icons } from './components'
import SessionProvider from './features/auth/SessionProvider'
import { SessionDashboard, SessionEditRequest, SessionNewRequest, SessionProfile, SessionRequests, SessionSignIn } from './features/auth/SessionScreens'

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

const ComponentsPreview = import.meta.env.DEV
  ? lazy(() => import('./components/ComponentsPreview'))
  : null

function ScrollToTop() {
  const { pathname, search } = useLocation()
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' })
  }, [pathname, search])
  return null
}

// Vite preview serves SPA deep links beneath the production asset base.
function BuildBaseRedirect() {
  const { pathname, search, hash } = useLocation()
  const path = pathname.slice(import.meta.env.BASE_URL.length - 1) || '/'
  return <Navigate to={`${path}${search}${hash}`} replace />
}

function NotFound() {
  return (
    <main className="lf-not-found">
      <EmptyState
        icon={icons.search}
        title="Page not found"
        titleAs="h1"
        description="The page you are looking for does not exist or has moved."
        action={
          <Link className={buttonVariants({ variant: 'secondary', size: 'sm' })} to={homePath()}>
            Go home
          </Link>
        }
      />
    </main>
  )
}

export default function App() {
  return (
    <div data-app-ready>
      <ScrollToTop />
      <Routes>
        <Route path="/" element={<Navigate to={homePath()} replace />} />
        {import.meta.env.BASE_URL !== '/' && (
          <Route path={`${import.meta.env.BASE_URL}*`} element={<BuildBaseRedirect />} />
        )}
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
          <Route path={appPaths.dashboard} element={<SessionDashboard />} />
          <Route path={appPaths.requests} element={<SessionRequests />} />
          <Route path={appPaths.requestNew} element={<SessionNewRequest />} />
          <Route path={appPaths.requestEditRoute} element={<SessionEditRequest />} />
          <Route path={appPaths.profile} element={<SessionProfile />} />
          <Route path={appPaths.accounts} element={<SessionAccounts />} />
          <Route path={appPaths.approvals} element={<SessionApprovals />} />
          <Route path={appPaths.records} element={<SessionStaffLeave />} />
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
        {import.meta.env.DEV && (
          <Route path="/_dev/components" element={
            <Suspense fallback={<p role="status">Loading preview…</p>}>
              <ComponentsPreview />
            </Suspense>
          } />
        )}
        <Route path="*" element={<NotFound />} />
      </Routes>
    </div>
  )
}
