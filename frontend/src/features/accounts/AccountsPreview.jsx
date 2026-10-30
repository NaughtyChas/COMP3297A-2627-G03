import { useState } from 'react'
import { Button } from '@heroui/react'
import { Link, useSearchParams } from 'react-router'

import AppShell from '../../app/AppShell'
import { previewPaths } from '../../app/routes'
import AccountsPage from './AccountsPage'
import CreateAccountForm from './CreateAccountForm'

// Full fictional details for view review, not a proposed /accounts/ response.
const accounts = [
  { id: 201, name: 'Taylor Lee', email: 'taylor.lee@example.com', birthday: '1990-06-12', staff_id: 'DEMO-A201', department: 'People Operations', year_joined: 2020, role: 'APPROVER' },
  { id: 202, name: 'Alex Morgan', email: 'alex.morgan@example.com', birthday: '1998-03-04', staff_id: 'DEMO-S202', department: 'Operations', year_joined: 2024, role: 'STAFF' },
  { id: 203, name: 'Jordan Patel', email: 'jordan.patel@example.com', birthday: '1995-11-23', staff_id: 'DEMO-S203', department: 'Customer Services', year_joined: 2022, role: 'STAFF' },
]

function Example({ state, retry }) {
  const [selectedId, setSelectedId] = useState(null)
  const [items, setItems] = useState(state === 'empty' ? [] : accounts)
  const [creating, setCreating] = useState(false)
  const [created, setCreated] = useState(false)
  async function createAccount(payload) {
    await new Promise(resolve => setTimeout(resolve, 700))
    if (items.some(account => account.email.toLowerCase() === payload.email.toLowerCase())) {
      throw { code: 'validation_error', fields: { email: ['An account with this email already exists.'] } }
    }
    if (state === 'create-error') throw new TypeError('Simulated request failure')
    const details = Object.fromEntries(['name', 'email', 'birthday', 'staff_id', 'department', 'year_joined'].map(key => [key, payload[key]]))
    const id = Math.max(200, ...items.map(item => item.id)) + 1
    setItems(previous => [...previous, { ...details, id, role: 'STAFF' }])
    setSelectedId(id)
    setCreating(false)
    setCreated(true)
  }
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
        <Link to="?state=create-error">Create failure</Link>
        <Link to="?state=staff">Staff access</Link>
        <Link to="?state=signed-out">Session expired</Link>
      </nav>
    </aside>
    {['ready', 'empty', 'create-error'].includes(state) && !creating && <div className="accounts-create-toolbar">
      <Button onPress={() => { setCreating(true); setCreated(false) }}>Create staff account</Button>
    </div>}
    {created && <p role="status">Sample account created for this preview.</p>}
    {creating ? <CreateAccountForm onCreate={createAccount} onCancel={() => setCreating(false)} /> :
    <AccountsPage
      viewer={viewer}
      accounts={items}
      selectedId={selectedId}
      onSelect={setSelectedId}
      isPending={state === 'loading'}
      error={state === 'error' ? { code: 'request_failed' } : undefined}
      onRetry={retry}
    />}
  </AppShell>
}

export default function AccountsPreview() {
  const [params, setParams] = useSearchParams()
  const state = params.get('state') || 'ready'
  return <Example key={state} state={state} retry={() => setParams({ state: 'ready' })} />
}
