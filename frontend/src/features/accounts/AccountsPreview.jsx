import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'

import AppShell from '../../app/AppShell'
import { previewPaths } from '../../app/routes'
import AccountsPage from './AccountsPage'

// Full fictional details for view review, not a proposed /accounts/ response.
const accounts = [
  { id: 201, name: 'Taylor Lee', email: 'taylor.lee@example.com', birthday: '1990-06-12', staff_id: 'DEMO-A201', department: 'People Operations', year_joined: 2020, role: 'APPROVER' },
  { id: 202, name: 'Alex Morgan', email: 'alex.morgan@example.com', birthday: '1998-03-04', staff_id: 'DEMO-S202', department: 'Operations', year_joined: 2024, role: 'STAFF' },
  { id: 203, name: 'Jordan Patel', email: 'jordan.patel@example.com', birthday: '1995-11-23', staff_id: 'DEMO-S203', department: 'Customer Services', year_joined: 2022, role: 'STAFF' },
]

function Example({ state, retry }) {
  const [selectedId, setSelectedId] = useState(null)
  const viewer = state === 'signed-out' ? null : state === 'staff' ? accounts[1] : accounts[0]
  return <AppShell
    user={viewer}
    navigation={[
      { label: 'My profile', to: previewPaths.profile, end: true },
      { label: 'Accounts', to: previewPaths.accounts, end: true, roles: ['APPROVER'] },
    ]}
  >
    <aside className="accounts-preview-tools">
      <p>Development preview · Fictional sample data</p>
      <nav aria-label="Account preview states">
        <Link to="?state=ready">Loaded</Link>
        <Link to="?state=loading">Loading</Link>
        <Link to="?state=error">Request error</Link>
        <Link to="?state=empty">Empty list</Link>
        <Link to="?state=staff">Staff access</Link>
        <Link to="?state=signed-out">Session expired</Link>
      </nav>
    </aside>
    <AccountsPage
      viewer={viewer}
      accounts={state === 'empty' ? [] : accounts}
      selectedId={selectedId}
      onSelect={setSelectedId}
      isPending={state === 'loading'}
      error={state === 'error' ? { code: 'request_failed' } : undefined}
      onRetry={retry}
    />
  </AppShell>
}

export default function AccountsPreview() {
  const [params, setParams] = useSearchParams()
  const state = params.get('state') || 'ready'
  return <Example key={state} state={state} retry={() => setParams({ state: 'ready' })} />
}
