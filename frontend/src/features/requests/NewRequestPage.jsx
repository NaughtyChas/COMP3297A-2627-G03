import { Button, Card } from '@heroui/react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'

import { appPaths, isScreenAvailable } from '../../app/routes'
import { PageHeader, StatusPill } from '../../components'
import LeaveApplicationForm from './LeaveApplicationForm'
import { createLeaveApplication, findSubmittedLeave } from './leaveCreation'
import './new-request.css'

const typeLabels = { ANNUAL: 'Annual leave', SICK: 'Sick leave' }

export default function NewRequestPage({ user }) {
  const client = useQueryClient()
  const navigate = useNavigate()
  const [created, setCreated] = useState(null)
  const submit = useMutation({ mutationFn: values => createLeaveApplication(values, user.id) })

  function showCreated(record) {
    setCreated(record)
    // Every private view uses this prefix, including dashboard, history and
    // the future approval and records queries. No balance is patched locally.
    void client.invalidateQueries({ queryKey: ['users', user.id] })
  }

  async function checkStatus(values) {
    const found = await findSubmittedLeave(values, user.id)
    if (found) showCreated(found)
    return found
  }

  return (
    <section className="leave-new-page" aria-label="New leave request">
      <PageHeader title="New request" description="Request Annual or Sick leave for yourself." />
      {created ? (
        <Card className="leave-new-success">
          <Card.Content>
            <StatusPill status={created.status} />
            <h2>Request submitted</h2>
            <p>Your {typeLabels[created.type].toLowerCase()} request was saved. Its current status is {created.status === 'APPROVED' ? 'Approved' : 'Pending'}.</p>
            <dl>
              <div><dt>Period</dt><dd><time dateTime={created.start_date}>{created.start_date}</time> to <time dateTime={created.end_date}>{created.end_date}</time></dd></div>
              <div><dt>Calendar days</dt><dd>{created.days}</dd></div>
              <div><dt>Request ID</dt><dd>#{created.id}</dd></div>
            </dl>
            <div className="leave-new-success-actions">
              {isScreenAvailable('requests') && <Link to={appPaths.requests}>View my leave history</Link>}
              <Button variant="secondary" onPress={() => setCreated(null)}>Create another request</Button>
              <Link to={appPaths.dashboard}>Back to overview</Link>
            </div>
          </Card.Content>
        </Card>
      ) : (
        <div className="leave-new-layout">
          <LeaveApplicationForm
            onSubmit={async values => showCreated(await submit.mutateAsync(values))}
            onCheckStatus={checkStatus}
            onCancel={() => navigate(isScreenAvailable('requests') ? appPaths.requests : appPaths.dashboard)}
          />
          <Card className="leave-new-guide">
            <Card.Header><h2>Before you submit</h2></Card.Header>
            <Card.Content>
              <ul>
                <li>Annual leave starts at least one day after today.</li>
                <li>Sick leave may be in the future. For past leave, the end date can be up to seven days ago.</li>
                <li>Five or more calendar days need a reason.</li>
                <li>Your dates cannot cross a calendar year.</li>
              </ul>
              <p>We check your remaining balance and overlapping requests when you submit. The server makes the final decision.</p>
            </Card.Content>
          </Card>
        </div>
      )}
    </section>
  )
}
