import { useRef } from 'react'
import PendingQueue from './PendingQueue'

const fixtures = [
  { id: 12, applicant_id: 2, applicantName: 'Alex Morgan', start_date: '2026-11-03', end_date: '2026-11-06', days: 4, type: 'ANNUAL', reason: 'Family trip' },
  { id: 16, applicant_id: 1, applicantName: 'Taylor Lee', start_date: '2026-11-03', end_date: '2026-11-07', days: 5, type: 'ANNUAL', reason: 'Family visit' },
  { id: 15, applicant_id: 3, applicantName: 'Jordan Hill', start_date: '2026-11-10', end_date: '2026-11-11', days: 2, type: 'SICK', reason: '' },
]

export default function QueuePreview() {
  const records = useRef(fixtures)
  const failNextRead = useRef(false)
  async function loadQueue() {
    if (failNextRead.current) {
      failNextRead.current = false
      throw new Error('Simulated read failure')
    }
    return records.current
  }
  async function request(path) {
    const application = records.current.find(item => path === `/leave-applications/${item.id}/decision/`)
    if (!application) throw new Error('This application is no longer pending.')
    records.current = records.current.filter(item => item.id !== application.id)
  }
  return <article>
    <h1>Approval queue preview</h1>
    <p>Fictional sample data · Refresh to reset the queue.</p>
    <button onClick={() => { failNextRead.current = true }}>Fail next queue read</button>
    <PendingQueue viewerId={1} loadQueue={loadQueue} request={request} />
  </article>
}
