import { apiRequest } from '../../api/client'
import { useSession } from '../auth/SessionProvider'
import { AuthenticatedLayout } from '../auth/SessionScreens'
import PendingQueue from './PendingQueue'

async function loadQueue(signal) {
  const data = await apiRequest('/approvals/', { signal })
  if (!Array.isArray(data?.items)) throw new Error('The approval queue response is invalid.')
  return data.items
}

export default function SessionApprovals() {
  const { user } = useSession()
  return <AuthenticatedLayout>
    {user?.role === 'APPROVER'
      ? <PendingQueue viewerId={user.id} loadQueue={loadQueue} request={apiRequest} />
      : <main><h1>Approval queue</h1><p role="alert">Approval decisions are available to the Approver.</p></main>}
  </AuthenticatedLayout>
}
