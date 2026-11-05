import { QueryClientProvider } from '@tanstack/react-query'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

import { createQueryClient, queryKeys } from '../../api/query'
import { DashboardSummary, DashboardSummaryView, validateDashboard } from './DashboardSummary'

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
      <DashboardSummary user={user} />
    </QueryClientProvider>,
  )
}

describe('dashboard summary', () => {
  it('shows server totals and year, including zero, without the Approver count for Staff', () => {
    const html = renderDashboard('STAFF')
    expect(html).toContain('Annual leave remaining')
    expect(html).toContain('Sick days taken')
    expect(html).toContain('>0</span>')
    expect(html).toContain('2026 summary')
    expect(html).not.toContain('Pending applications')
  })

  it('shows the company Pending count only to the Approver', () => {
    const html = renderDashboard('APPROVER')
    expect(html).toContain('Pending applications')
    expect(html).toContain('>3</span>')
  })

  it('shows card skeletons before the response arrives', () => {
    const html = renderWithClient(createQueryClient(), { id: 42, role: 'STAFF' })
    expect(html).toContain('Loading leave summary')
    expect(html).not.toContain('Annual leave remaining')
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
      <DashboardSummaryView
        user={{ id: 42, role: 'STAFF' }}
        dashboard={{ isPending: false, isError: true, error: new Error('offline'), refetch: vi.fn() }}
      />,
    )
    expect(html).toContain('Leave summary unavailable')
    expect(html).toContain('Try again')
    expect(html).not.toContain('>7</span>')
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
