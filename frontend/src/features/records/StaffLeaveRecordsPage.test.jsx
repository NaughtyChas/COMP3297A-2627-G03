import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import StaffLeaveRecordsPage from './StaffLeaveRecordsPage'

const base = {
  draftDate: '2026-11-10', onDraftDateChange() {}, onSearch() {}, appliedDate: '2026-11-10',
}
const item = (id, status) => ({
  id, applicant: id, type: id % 2 ? 'ANNUAL' : 'SICK',
  start_date: '2026-11-10', end_date: '2026-11-12', days: 3, status,
  applicant_summary: { id, name: `Person ${id}`, staff_id: `S${id}`, department: 'Engineering' },
})
const render = props => renderToStaticMarkup(<StaffLeaveRecordsPage {...base} {...props} />)

describe('StaffLeaveRecordsPage', () => {
  it('asks for a date before making a result claim', () => {
    const html = render({ draftDate: '', appliedDate: '' })
    expect(html).toContain('Choose a date')
    expect(html).not.toContain('No leave records')
  })

  it('renders every status returned by the endpoint', () => {
    const statuses = ['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED']
    const html = render({ data: { date: '2026-11-10', items: statuses.map((status, index) => item(index + 1, status)) } })
    for (const status of statuses) expect(html).toContain(`data-status="${status}"`)
    expect(html).toContain('4 records')
  })

  it('distinguishes an empty result from a failed request', () => {
    expect(render({ data: { date: '2026-11-10', items: [] } })).toContain('No leave records')
    expect(render({ error: new Error('offline') })).toContain('Leave records could not be loaded')
  })

  it('shows backend date validation next to the selector', () => {
    const error = { code: 'validation_error', fields: { date: ['Choose a valid date.'] } }
    expect(render({ error })).toContain('Choose a valid date.')
  })
})
