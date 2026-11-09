import { Button, buttonVariants } from '@heroui/react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'

import { appPaths, isScreenAvailable } from '../../app/routes'
import { Icon, PageHeader, STATUS_LABELS, StatusPill } from '../../components'
import { formatDays, formatPeriod, leaveLabel } from '../../lib/leaveFormat'
import LeaveApplicationForm from './LeaveApplicationForm'
import { createLeaveApplication, findSubmittedLeave } from './leaveCreation'
import './requests.css'

export default function NewRequestPage({ user }) {
  const client = useQueryClient()
  const navigate = useNavigate()
  const [created, setCreated] = useState(null)
  const submit = useMutation({ mutationFn: values => createLeaveApplication(values, user.id) })

  function showCreated(record) {
    setCreated(record)
    // Every private view uses this prefix, including dashboard, history,
    // approval and records queries. No balance is patched locally.
    void client.invalidateQueries({ queryKey: ['users', user.id] })
  }

  async function checkStatus(values) {
    const found = await findSubmittedLeave(values, user.id)
    if (found) showCreated(found)
    return found
  }

  return (
    <section className="rq-page" aria-label="New leave request">
      <PageHeader title="New request" />
      {created ? (
        <div className="rq-card rq-done">
          <span className="rq-done__mark" aria-hidden="true"><Icon name="check" size={22} /></span>
          <h2>Request submitted</h2>
          <p>Your {leaveLabel(created.type).toLowerCase()} request was saved. Its current status is {STATUS_LABELS[created.status]}.</p>
          <dl className="rq-done__facts">
            <div><dt>Dates</dt><dd>{formatPeriod(created)}</dd></div>
            <div><dt>Length</dt><dd>{formatDays(created.days)}</dd></div>
            <div><dt>Request ID</dt><dd>#{created.id}</dd></div>
            <div><dt>Status</dt><dd><StatusPill status={created.status} /></dd></div>
          </dl>
          <div className="rq-done__actions">
            {isScreenAvailable('requests') && (
              <Link className={buttonVariants({ variant: 'primary' })} to={appPaths.requests} state={{ highlight: created.id }}>View in My leave</Link>
            )}
            <Button variant="secondary" onPress={() => setCreated(null)}>Create another request</Button>
            <Link className={buttonVariants({ variant: 'ghost' })} to={appPaths.dashboard}>Back to overview</Link>
          </div>
        </div>
      ) : (
        <LeaveApplicationForm
          user={user}
          onSubmit={async values => showCreated(await submit.mutateAsync(values))}
          onCheckStatus={checkStatus}
          onCancel={() => navigate(isScreenAvailable('requests') ? appPaths.requests : appPaths.dashboard)}
        />
      )}
    </section>
  )
}
