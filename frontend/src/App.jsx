import { Button } from '@heroui/react'
import { lazy, Suspense } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Route, Routes } from 'react-router'

import { apiRequest } from './api/client'
import { queryKeys } from './api/query'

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
    <main data-app-ready>
      <Routes>
        {ApprovalPreview && <Route path="/_dev/approvals" element={<Suspense fallback={<p>Loading…</p>}><ApprovalPreview /></Suspense>} />}
        <Route path="*" element={<FoundationStatus />} />
      </Routes>
    </main>
  )
}
