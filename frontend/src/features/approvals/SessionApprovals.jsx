import { apiRequest } from '../../api/client'
import { PageHeader } from '../../components'
import { useSession } from '../auth/SessionProvider'
import { AuthenticatedLayout } from '../auth/SessionScreens'
import PendingQueue from './PendingQueue'
import { loadApprovalQueue } from './approvalsApi'
import './approvals.css'

export default function SessionApprovals() {
  const { user } = useSession()
  return <AuthenticatedLayout>
    {user?.role === 'APPROVER'
      ? <PendingQueue viewerId={user.id} loadQueue={loadApprovalQueue} request={apiRequest} />
      : <section className="ap-page">
        <PageHeader title="Approvals" />
        <div className="ap-card ap-state">
          <p role="alert">Approval decisions are available to the Approver.</p>
        </div>
      </section>}
  </AuthenticatedLayout>
}
