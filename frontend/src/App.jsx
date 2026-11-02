import { lazy, Suspense, useEffect } from 'react'
import { Link, Navigate, Outlet, Route, Routes, useLocation } from 'react-router'

import { appPaths, homePath, previewPaths } from './app/routes'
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
    <main className="not-found">
      <h1>Page not found</h1>
      <Link to={homePath()}>Go home</Link>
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
        <Route element={<SessionProvider><Outlet /></SessionProvider>}>
          <Route path={appPaths.signIn} element={<SessionSignIn />} />
          <Route path={appPaths.profile} element={<SessionProfile />} />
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
        <Route path="*" element={<NotFound />} />
      </Routes>
    </div>
  )
}
