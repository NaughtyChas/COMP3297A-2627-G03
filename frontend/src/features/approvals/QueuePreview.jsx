import { useRef } from 'react'
import PendingQueue from './PendingQueue'

const fixtures = [
  { id: 106, applicant: 2, applicant_summary: { name: 'Alice Chan', staff_id: 'S101', department: 'Engineering' }, start_date: '2026-10-24', end_date: '2026-10-26', days: 3, type: 'SICK', reason: '', updated_at: '2026-11-01T09:00:00+08:00' },
  { id: 110, applicant: 1, applicant_summary: { name: 'Kevin Lau', staff_id: 'A001', department: 'Management' }, start_date: '2026-11-05', end_date: '2026-11-05', days: 1, type: 'ANNUAL', reason: '', updated_at: '2026-11-01T09:00:00+08:00' },
  { id: 101, applicant: 2, applicant_summary: { name: 'Alice Chan', staff_id: 'S101', department: 'Engineering' }, start_date: '2026-11-10', end_date: '2026-11-12', days: 3, type: 'ANNUAL', reason: '', updated_at: '2026-11-01T09:00:00+08:00' },
  { id: 107, applicant: 3, applicant_summary: { name: 'Brian Wong', staff_id: 'S102', department: 'Operations' }, start_date: '2026-11-16', end_date: '2026-11-20', days: 5, type: 'ANNUAL', reason: 'Family trip.', updated_at: '2026-11-01T09:00:00+08:00' },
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
