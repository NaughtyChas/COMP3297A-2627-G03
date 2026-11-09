import { useState } from 'react'
import { Button, Card } from '@heroui/react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { queryKeys } from '../../api/query'
import { DateTile, EmptyState, PageHeader, SkeletonRows, UserAvatar, icons } from '../../components'
import { parseDateParts } from '../../components/DateTile'
import DecisionForm from './DecisionForm'
import './approvals.css'

const leaveLabels = { ANNUAL: 'Annual leave', SICK: 'Sick leave' }
const NO_LONGER_PENDING = 'That application is no longer pending. The queue was refreshed.'

function readableDate(value) {
  const parts = parseDateParts(value)
  return parts ? `${parts.day} ${parts.monthLabel} ${parts.year}` : value
}

function formatPeriod({ start_date: start, end_date: end }) {
  return start === end ? readableDate(start) : `${readableDate(start)} – ${readableDate(end)}`
}

function pendingLabel(count) {
  if (count === 0) return 'Nothing is waiting for a decision.'
  return `${count} ${count === 1 ? 'application' : 'applications'} waiting, earliest start first.`
}

function ApplicationRow({ application, isOwn, request, onSaved, onFailure }) {
  const person = application.applicant_summary
  return <section aria-label={`Application #${application.id}`}>
    <Card className="approvals-row">
      <Card.Content>
        <div className="approvals-summary">
          <DateTile date={application.start_date} />
          <div className="approvals-person">
            <UserAvatar id={application.applicant} name={person.name} size={32} />
            <div>
              <h2>{person.name}{isOwn && <span className="approvals-you">You</span>}</h2>
              <p>{person.staff_id} · {person.department}</p>
            </div>
          </div>
          <dl className="approvals-details">
            <div><dt>Leave</dt><dd><span className="approvals-type" data-type={application.type}>{leaveLabels[application.type] ?? application.type}</span></dd></div>
            <div><dt>Period</dt><dd>{formatPeriod(application)}</dd></div>
            <div><dt>Days</dt><dd>{application.days}</dd></div>
          </dl>
        </div>
        <p className="approvals-reason">
          <strong>Reason:</strong> {application.reason || 'None provided'}
        </p>
        <DecisionForm application={application} request={request} onSaved={onSaved} onFailure={onFailure} />
      </Card.Content>
    </Card>
  </section>
}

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

  async function afterFailure(error, id) {
    if (['state_conflict', 'not_found'].includes(error.code)) {
      setNotice(NO_LONGER_PENDING)
      await queue.refetch()
      return true
    }
    if (error.code === 'application_changed') {
      const result = await queue.refetch()
      // Still waiting: its card now shows the latest details and explains the refusal.
      if (result.data?.some(item => item.id === id)) return false
      setNotice(NO_LONGER_PENDING)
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

  return <section className="approvals-page" aria-label="Pending queue">
    <p className="lf-caption approvals-eyebrow">APPROVER</p>
    <PageHeader
      title="Pending applications"
      description={queue.data ? pendingLabel(queue.data.length) : 'Review applications and record your decision.'}
      actions={queue.isFetching && !queue.isPending
        ? <span className="approvals-refreshing" role="status">Refreshing queue…</span>
        : null}
    />
    {notice && <p className="approvals-notice" role="status">{notice}</p>}
    {queue.isError ? <Card className="approvals-state"><Card.Content>
      <p role="alert">Could not load the pending queue.</p>
      <Button variant="secondary" onPress={() => queue.refetch()}>Retry</Button>
    </Card.Content></Card>
      : queue.isPending ? <Card className="approvals-state"><Card.Content><SkeletonRows rows={3} /></Card.Content></Card>
        : queue.data.length === 0 ? <EmptyState
          icon={icons.approvals}
          tone="ok"
          title="No pending applications."
          description="New requests will appear here."
        /> : <div className="approvals-list">
          {queue.data.map(application => <ApplicationRow
            key={application.id}
            application={application}
            isOwn={application.applicant === viewerId}
            request={request}
            onSaved={decision => afterDecision(application.id, decision)}
            onFailure={error => afterFailure(error, application.id)}
          />)}
        </div>}
  </section>
}
