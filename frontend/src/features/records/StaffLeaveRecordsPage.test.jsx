import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import StaffLeaveRecordsPage, { absenceCounts } from './StaffLeaveRecordsPage'

const days = ['2026-11-09', '2026-11-10', '2026-11-11', '2026-11-12', '2026-11-13', '2026-11-14', '2026-11-15']
const item = (id, status, applicant = id) => ({
  id, applicant, type: id % 2 ? 'ANNUAL' : 'SICK',
  start_date: '2026-11-10', end_date: '2026-11-12', days: 3, status, reason: '', approval_comment: '',
  applicant_summary: { id: applicant, name: `Person ${applicant}`, staff_id: `S${applicant}`, department: 'Engineering' },
})
const base = {
  today: '2026-11-10',
  date: '2026-11-10',
  onDateChange() {},
  week: days.map(date => ({ date, query: { isPending: false, isError: false, data: { date, items: [] } } })),
}
const render = props => renderToStaticMarkup(<StaffLeaveRecordsPage {...base} {...props} />)

describe('StaffLeaveRecordsPage', () => {
  it('renders every status returned by the endpoint', () => {
    const statuses = ['PENDING', 'APPROVED', 'AUTO_APPROVED', 'REJECTED', 'CANCELLED']
    const html = render({ data: { date: '2026-11-10', items: statuses.map((status, index) => item(index + 1, status)) } })
    for (const status of statuses) expect(html).toContain(`data-status="${status}"`)
    expect(html).toContain('5 records')
    expect(html).toContain('Auto-approved')
  })

  it('counts approved leave as away, pending separately, and each person once', () => {
    expect(absenceCounts([item(1, 'PENDING', 7), item(2, 'APPROVED', 7), item(3, 'CANCELLED', 8), item(4, 'REJECTED', 9)])).toEqual({ away: 1, pending: 0 })
    expect(absenceCounts([item(1, 'PENDING', 7), item(2, 'PENDING', 7), item(3, 'APPROVED', 8)])).toEqual({ away: 1, pending: 1 })
    expect(absenceCounts([item(1, 'APPROVED', 7), item(2, 'AUTO_APPROVED', 7), item(3, 'AUTO_APPROVED', 8), item(4, 'PENDING', 8)])).toEqual({ away: 2, pending: 0 })
    expect(absenceCounts(undefined)).toEqual({ away: 0, pending: 0 })
  })

  it('distinguishes a day with nobody away from an unavailable day', () => {
    const week = days.map((date, index) => ({
      date,
      query: index === 0
        ? { isPending: false, isError: true }
        : { isPending: false, isError: false, data: { date, items: index === 1 ? [item(1, 'APPROVED')] : [] } },
    }))
    const html = render({ week, data: { date: '2026-11-10', items: [item(1, 'APPROVED')] } })
    expect(html).toContain('Unavailable')
    expect(html).toContain('1 away')
    expect(html).toContain('No leave')
  })

  it('distinguishes an empty result from a failed request', () => {
    expect(render({ data: { date: '2026-11-10', items: [] } })).toContain('No leave records')
    expect(render({ error: new Error('offline') })).toContain('Leave records could not be loaded')
  })

  it('shows backend date validation next to the selector', () => {
    const error = { code: 'validation_error', fields: { date: ['Choose a valid date.'] } }
    const html = render({ error })
    expect(html).toContain('Choose a valid date.')
    expect(html).not.toContain('Leave records could not be loaded')
  })
})
