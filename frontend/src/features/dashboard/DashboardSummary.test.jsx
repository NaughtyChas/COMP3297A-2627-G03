import { QueryClientProvider } from '@tanstack/react-query'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'

import { createQueryClient, queryKeys } from '../../api/query'
import { DashboardSummary, DashboardSummaryView } from './DashboardSummary'
import { upcomingLeave } from './ComingUpTile'
import { RecentLeaveView } from './RecentLeave'
import { validateDashboard } from './dashboardQuery'

const summary = {
  business_date: '2026-11-02',
  year: 2026,
  annual_leave_quota: 12,
  annual_leave_balance: 7,
  sick_days_taken: 0,
  pending_application_count: 3,
}

function renderDashboard(role, data = summary) {
  const client = createQueryClient()
  client.setQueryData(queryKeys.dashboard(42), data)
  return renderWithClient(client, { id: 42, role })
}

function renderWithClient(client, user) {
  return renderToStaticMarkup(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <DashboardSummary user={user} />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('dashboard summary', () => {
  it('shows server totals and year, including zero, without the Approver count for Staff', () => {
    const html = renderDashboard('STAFF')
    expect(html).toContain('of 12 days left')
    expect(html).toContain('Sick leave')
    expect(html).toContain('>0</span>')
    expect(html).toContain('2026')
    expect(html).not.toContain('Requests to review')
    expect(html).not.toContain('your decision')
  })

  it('shows the company Pending count only to the Approver', () => {
    const html = renderDashboard('APPROVER')
    expect(html).toContain('Requests to review')
    expect(html).toContain('3 requests need your decision.')
  })

  it('shows card skeletons before the response arrives', () => {
    const html = renderWithClient(createQueryClient(), { id: 42, role: 'STAFF' })
    expect(html).toContain('Loading leave summary')
    expect(html).not.toContain('days left')
  })

  it('does not show the previous account’s cached figures', () => {
    const client = createQueryClient()
    client.setQueryData(queryKeys.dashboard(42), summary)
    const html = renderWithClient(client, { id: 43, role: 'STAFF' })
    expect(html).toContain('Loading leave summary')
    expect(html).not.toContain('>7</span>')
  })

  it('shows a retry state instead of stale figures after a request error', () => {
    const html = renderToStaticMarkup(
      <MemoryRouter>
        <DashboardSummaryView
          user={{ id: 42, role: 'STAFF' }}
          dashboard={{ isPending: false, isError: true, error: new Error('offline'), refetch: vi.fn() }}
          history={{ isPending: true }}
        />
      </MemoryRouter>,
    )
    expect(html).toContain('Leave summary unavailable')
    expect(html).toContain('Try again')
    expect(html).not.toContain('>7</span>')
  })
})

describe('recent leave', () => {
  const record = (id, overrides = {}) => ({
    id, type: 'ANNUAL', start_date: '2026-11-10', end_date: '2026-11-12', days: 3, status: 'PENDING', ...overrides,
  })
  const renderRecent = history => renderToStaticMarkup(
    <MemoryRouter><RecentLeaveView history={history} /></MemoryRouter>,
  )

  it('shows the type, period, days and status of the newest five, in the API order', () => {
    const data = [
      record(8, { type: 'SPECIAL', status: 'AUTO_APPROVED', days: 1, end_date: '2026-11-10' }),
      record(7, { status: 'APPROVED' }),
      record(6, { type: 'SICK', start_date: '2026-11-05', end_date: '2026-11-05', days: 1, status: 'REJECTED' }),
      record(5), record(4), record(3), record(2), record(1),
    ]
    const html = renderRecent({ data })
    expect(html.match(/<li\b/g)).toHaveLength(5)
    expect(html).toContain('Latest 5 of 8')
    expect(html).toContain('Annual leave')
    expect(html).toContain('10–12 Nov 2026 · 3 days')
    expect(html).toContain('Sick leave')
    expect(html).toContain('5 Nov 2026 · 1 day')
    expect(html).toContain('Approved')
    expect(html).toContain('Rejected')
    expect(html).toContain('Special leave')
    expect(html).toContain('Auto-approved')
    expect(html).toContain('href="/requests"')
  })

  it('keeps Auto-approved leave in the upcoming list', () => {
    expect(upcomingLeave([
      record(1, { status: 'AUTO_APPROVED', start_date: '2026-11-10', end_date: '2026-11-10' }),
      record(2, { status: 'REJECTED', start_date: '2026-11-10', end_date: '2026-11-10' }),
    ], '2026-11-09').map(item => item.id)).toEqual([1])
  })

  it('omits the count when every request fits', () => {
    expect(renderRecent({ data: [record(1)] })).not.toContain('Latest')
  })

  it('explains an empty history and still links to My leave', () => {
    const html = renderRecent({ data: [] })
    expect(html).toContain('No requests yet')
    expect(html).toContain('href="/requests"')
  })

  it('shows a retry state instead of an empty list after an error', () => {
    const html = renderRecent({ isError: true, refetch: vi.fn() })
    expect(html).toContain('Leave history unavailable')
    expect(html).toContain('Try again')
    expect(html).not.toContain('No requests yet')
  })
})

describe('dashboard contract guard', () => {
  it('accepts a complete Staff response and requires the extra Approver field', () => {
    const staffData = { ...summary }
    delete staffData.pending_application_count
    expect(validateDashboard(staffData, 'STAFF')).toBe(staffData)
    expect(() => validateDashboard(staffData, 'APPROVER')).toThrow('unexpected leave summary')
  })

  it('rejects missing, negative and inconsistent values', () => {
    for (const data of [
      { ...summary, annual_leave_balance: undefined },
      { ...summary, sick_days_taken: -1 },
      { ...summary, business_date: '2025-11-02' },
    ]) {
      expect(() => validateDashboard(data, 'APPROVER')).toThrow('unexpected leave summary')
    }
  })
})
