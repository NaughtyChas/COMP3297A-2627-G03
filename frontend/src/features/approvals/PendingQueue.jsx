import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { queryKeys } from '../../api/query'
import DecisionForm from './DecisionForm'

export default function PendingQueue({ viewerId, loadQueue, request }) {
  const [notice, setNotice] = useState('')
  const client = useQueryClient()
  const queue = useQuery({
    queryKey: queryKeys.approvals(viewerId),
    queryFn: ({ signal }) => loadQueue(signal),
  })

  async function afterDecision(id, decision) {
    const result = decision === 'APPROVED' ? 'approved' : 'rejected'
    setNotice(`Application #${id} ${result}.`)
    await client.invalidateQueries({ queryKey: ['users', viewerId] })
  }

  async function afterFailure(error) {
    if (['state_conflict', 'not_found'].includes(error.code)) {
      setNotice('That application is no longer pending. The queue was refreshed.')
      await queue.refetch()
      return true
    }
    if (error.status === undefined || error.status >= 500) {
      setNotice('The decision could not be confirmed. Checking the queue…')
      const result = await queue.refetch()
      setNotice(result.isError
        ? 'The decision could not be confirmed. Reload the queue before deciding again.'
        : 'The decision could not be confirmed. The queue was refreshed.')
      return true
    }
    return false
  }

  return <section aria-label="Pending queue">
    <h2>Pending applications</h2>
    {notice && <p role="status">{notice}</p>}
    {queue.isError ? <div>
      <p role="alert">Could not load the pending queue.</p>
      <button onClick={() => queue.refetch()}>Retry</button>
    </div> : queue.isPending ? <p role="status">Loading queue…</p> : <>
      {queue.isFetching && <p role="status">Refreshing queue…</p>}
      <p>{queue.data.length} pending</p>
      {queue.data.length === 0 && <p>No pending applications.</p>}
      {queue.data.map(application => <section key={application.id} aria-label={`Application #${application.id}`}>
        <h3>{application.applicant_summary.name}{application.applicant === viewerId && ' (You)'}</h3>
        <p>{application.applicant_summary.staff_id} · {application.applicant_summary.department}</p>
        <p>{application.type} · {application.start_date} – {application.end_date} · {application.days} days</p>
        <p>Reason: {application.reason || 'None provided'}</p>
        <DecisionForm application={application} request={request}
          onSaved={decision => afterDecision(application.id, decision)}
          onFailure={afterFailure} />
      </section>)}
    </>}
  </section>
}
