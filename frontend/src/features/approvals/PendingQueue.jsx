import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import DecisionForm from './DecisionForm'

export default function PendingQueue({ viewerId, loadQueue, request }) {
  const [notice, setNotice] = useState('')
  const queue = useQuery({
    queryKey: ['users', viewerId, 'approvals'],
    queryFn: ({ signal }) => loadQueue(signal),
  })

  async function afterDecision(id, decision) {
    const result = decision === 'APPROVED' ? 'approved' : 'rejected'
    setNotice(`Application #${id} ${result}.`)
    await queue.refetch()
  }

  return <section aria-label="Pending queue">
    <h2>Pending applications</h2>
    {notice && <p role="status">{notice}</p>}
    {queue.isError ? <div>
      <p role="alert">Could not load the pending queue.</p>
      <button onClick={() => queue.refetch()}>Retry</button>
    </div> : queue.isFetching || queue.isPending ? <p role="status">Loading queue…</p> : <>
      <p>{queue.data.length} pending</p>
      {queue.data.length === 0 && <p>No pending applications.</p>}
      {queue.data.map(application => <section key={application.id} aria-label={`Application #${application.id}`}>
        <h3>{application.applicantName}{application.applicant_id === viewerId && ' (You)'}</h3>
        <p>{application.type} · {application.start_date} – {application.end_date} · {application.days} days</p>
        <p>Reason: {application.reason || 'None provided'}</p>
        <DecisionForm application={application} request={request}
          onSaved={decision => afterDecision(application.id, decision)} />
      </section>)}
    </>}
  </section>
}
