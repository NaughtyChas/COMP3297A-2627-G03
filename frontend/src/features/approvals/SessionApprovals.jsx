import { Card } from '@heroui/react'
import { apiRequest } from '../../api/client'
import { PageHeader } from '../../components'
import { useSession } from '../auth/SessionProvider'
import { AuthenticatedLayout } from '../auth/SessionScreens'
import PendingQueue from './PendingQueue'
import './approvals.css'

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
      : <section className="approvals-page">
        <p className="lf-caption approvals-eyebrow">APPROVER</p>
        <PageHeader title="Approval queue" description="Review applications and record your decision." />
        <Card className="approvals-state"><Card.Content>
          <p role="alert">Approval decisions are available to the Approver.</p>
        </Card.Content></Card>
      </section>}
  </AuthenticatedLayout>
}
