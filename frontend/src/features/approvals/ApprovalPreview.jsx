import { useState } from 'react'
import DecisionForm from './DecisionForm'
import QueuePreview from './QueuePreview'

function Sample({ application }) {
  const [decision, setDecision] = useState(null)
  const [count, setCount] = useState(0)
  async function simulateRequest() {
    setCount(previous => previous + 1)
    await new Promise(resolve => setTimeout(resolve, 800))
  }
  return <section aria-label={`${application.days}-day application`}>
    <h2>{application.days}-day application</h2>
    {decision ? <p role="status">{decision === 'APPROVED' ? 'Approved' : 'Rejected'}</p>
      : <DecisionForm application={application} request={simulateRequest} onSaved={setDecision} />}
    <p>Simulated submissions: {count}</p>
  </section>
}

export default function ApprovalPreview() {
  if (new URLSearchParams(window.location.search).get('view') === 'queue') return <QueuePreview />
  return <article>
    <h1>Approval preview</h1>
    <a href="?view=queue">Open pending queue preview</a>
    <p>Fictional sample data · Refresh to reset both applications.</p>
    <Sample application={{ id: 1, days: 4 }} />
    <Sample application={{ id: 2, days: 5 }} />
  </article>
}
