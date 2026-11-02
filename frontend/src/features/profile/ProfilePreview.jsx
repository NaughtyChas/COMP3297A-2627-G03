import { Link, useSearchParams } from 'react-router'

import AppShell from '../../app/AppShell'
import { previewPaths } from '../../app/routes'
import ProfilePage from './ProfilePage'

// Development-only fixture. This is not a real account or authentication flow.
const sampleUser = {
  id: 1,
  name: 'Alex Morgan',
  email: 'alex.morgan@example.com',
  birthday: '1998-03-04',
  staff_id: 'S001',
  department: 'Operations',
  year_joined: 2024,
  role: 'STAFF',
  annual_leave_quota: 12,
  sick_leave_quota: 14,
}

export default function ProfilePreview() {
  const [params, setParams] = useSearchParams()
  const state = params.get('state') || 'ready'
  const error = state === 'error'
    ? { code: 'request_failed' }
    : state === 'signed-out' ? { code: 'not_authenticated' } : undefined

  return (
    <AppShell
      user={state === 'loading' || error ? null : sampleUser}
      isPending={state === 'loading'}
      navigation={[{ key: 'profile', label: 'Profile', title: 'Profile', icon: 'profile', section: 'staff', to: previewPaths.profile }]}
    >
      <aside className="profile-preview-tools">
        <p>Development preview · Fictional sample data</p>
        <nav aria-label="Preview states">
          <Link to="?state=ready">Loaded</Link>
          <Link to="?state=loading">Loading</Link>
          <Link to="?state=error">Request error</Link>
          <Link to="?state=signed-out">Session expired</Link>
        </nav>
      </aside>
      <ProfilePage
        user={sampleUser}
        isPending={state === 'loading'}
        error={error}
        onRetry={() => setParams({ state: 'ready' })}
      />
    </AppShell>
  )
}
