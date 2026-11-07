import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import { focusManager, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes } from 'react-router'

import { createQueryClient, queryKeys } from '../../src/api/query'
import SessionProvider, { useSession } from '../../src/features/auth/SessionProvider'
import { AuthenticatedLayout, SessionSignIn } from '../../src/features/auth/SessionScreens'

// Browser fixture for session recheck tests; no real API is used.
export function mountSession({ signedOut = false } = {}) {
  const client = createQueryClient()
  const pending = []
  const api = {
    currentUser: () => new Promise((resolve, reject) => pending.push({ resolve, reject })),
    reset() {},
    subscribeExpired: () => () => {},
  }
  function Draft() {
    const [value, setValue] = useState('')
    return <input aria-label="Draft" value={value} onChange={event => setValue(event.target.value)} />
  }
  // Reads the user outside the layout, like the real pages do.
  function RolePage() {
    const { user } = useSession()
    return <AuthenticatedLayout>
      {user?.role === 'STAFF' || user?.role === 'APPROVER'
        ? <Draft key={`${user.id}:${user.role}`} />
        : <p>Access unavailable</p>}
    </AuthenticatedLayout>
  }
  const root = createRoot(document.getElementById('root'))
  root.render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[signedOut ? '/sign-in' : '/profile']}>
        <SessionProvider api={api}>
          <Routes>
            <Route path="/profile" element={<RolePage />} />
            <Route path="/sign-in" element={<SessionSignIn />} />
          </Routes>
        </SessionProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  )
  return {
    pending,
    focus() {
      focusManager.setFocused(false)
      focusManager.setFocused(true)
    },
    succeed(user) { pending.shift().resolve(user) },
    fail(code = 'network_error') { pending.shift().reject({ code }) },
    seedPrivateData() { client.setQueryData(['users', 101, 'history'], ['private']) },
    hasPrivateData() { return client.getQueryData(['users', 101, 'history']) !== undefined },
    isSettled() { return client.getQueryState(queryKeys.currentUser)?.fetchStatus === 'idle' },
  }
}
