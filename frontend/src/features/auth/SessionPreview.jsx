import { useEffect, useState } from 'react'
import { QueryClientProvider } from '@tanstack/react-query'
import { Button } from '@heroui/react'
import { Navigate, Route, Routes } from 'react-router'

import { createQueryClient } from '../../api/query'
import SessionProvider, { useSession } from './SessionProvider'
import { SessionProfile, SessionSignIn } from './SessionScreens'

const paths = { signIn: '/_dev/session/sign-in', profile: '/_dev/session/profile' }

// Development-only, isolated from real API traffic and the app's query cache.
function createPreviewApi() {
  let user = null
  let failCheck = false
  let failLogout = false
  const listeners = new Set()
  const delay = () => new Promise(resolve => setTimeout(resolve, 450))
  return {
    async currentUser({ signal }) {
      await delay()
      if (signal.aborted) throw new DOMException('Cancelled.', 'AbortError')
      if (failCheck) {
        failCheck = false
        throw new TypeError('Simulated network failure')
      }
      if (!user) throw { code: 'not_authenticated' }
      return user
    },
    async signIn({ email, password }) {
      await delay()
      if (!['staff@example.com', 'approver@example.com'].includes(email) || password !== 'preview-only') {
        throw { code: 'invalid_credentials' }
      }
      const approver = email === 'approver@example.com'
      user = {
        id: approver ? 102 : 101,
        name: approver ? 'Taylor Lee' : 'Alex Morgan',
        email,
        birthday: approver ? '1990-06-12' : '1998-03-04',
        staff_id: approver ? 'PREVIEW-002' : 'PREVIEW-001',
        department: approver ? 'People Operations' : 'Operations',
        year_joined: approver ? 2020 : 2024,
        role: approver ? 'APPROVER' : 'STAFF',
        annual_leave_quota: 12,
        sick_leave_quota: 14,
      }
      return user
    },
    async signOut() {
      await delay()
      if (failLogout) {
        failLogout = false
        throw new TypeError('Simulated network failure')
      }
      user = null
    },
    reset() {},
    subscribeExpired(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    expire() {
      user = null
      for (const listener of listeners) listener()
    },
    failNextCheck() { failCheck = true },
    failNextLogout() { failLogout = true },
  }
}

function PreviewControls({ api }) {
  const { user, retry, isChecking, isSigningOut } = useSession()
  const [logoutFailureReady, setLogoutFailureReady] = useState(false)
  useEffect(() => {
    if (isSigningOut) setLogoutFailureReady(false)
  }, [isSigningOut])
  return (
    <aside className="sign-in-preview-tools">
      <p>Development preview · Fictional accounts</p>
      <p>Use staff@example.com or approver@example.com with password preview-only.</p>
      <nav aria-label="Session preview scenarios">
        <Button size="sm" variant="secondary" isDisabled={!user || isChecking || isSigningOut} onPress={() => api.expire()}>Expire session</Button>
        <Button size="sm" variant="secondary" isDisabled={isChecking || isSigningOut} onPress={() => { api.failNextCheck(); void retry() }}>Fail session check</Button>
        <Button size="sm" variant="secondary" isDisabled={!user || isChecking || isSigningOut} onPress={() => { api.failNextLogout(); setLogoutFailureReady(true) }}>Fail next sign-out</Button>
      </nav>
      {logoutFailureReady && user && <p>The next sign-out will simulate a network failure.</p>}
    </aside>
  )
}

export default function SessionPreview() {
  const [client] = useState(createQueryClient)
  const [api] = useState(createPreviewApi)
  return (
    <QueryClientProvider client={client}>
      <SessionProvider api={api} paths={paths}>
        <div className="sign-in-preview">
          <PreviewControls api={api} />
          <Routes>
            <Route path="sign-in" element={<SessionSignIn />} />
            <Route path="profile" element={<SessionProfile />} />
            <Route path="*" element={<Navigate to={paths.profile} replace />} />
          </Routes>
        </div>
      </SessionProvider>
    </QueryClientProvider>
  )
}
