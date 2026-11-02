import { QueryClientProvider } from '@tanstack/react-query'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

import { createQueryClient, queryKeys } from '../../api/query'
import { DashboardSummary, DashboardSummaryView } from './DashboardSummary'

const summary = {
  annual_leave_quota: 12,
  annual_leave_balance: 7,
  sick_days_taken: 0,
  pending_application_count: 3,
}

function renderDashboard(role, data = summary) {
  const client = createQueryClient()
  client.setQueryData(queryKeys.dashboard(42), data)
  return renderToStaticMarkup(
    <QueryClientProvider client={client}>
      <DashboardSummary user={{ id: 42, role }} />
    </QueryClientProvider>,
  )
}

function renderWithClient(client, user) {
  return renderToStaticMarkup(
    <QueryClientProvider client={client}>
      <DashboardSummary user={user} />
    </QueryClientProvider>,
  )
}

describe('dashboard summary', () => {
  it('shows backend totals, including zero, without the approver count for Staff', () => {
    const html = renderDashboard('STAFF')
    expect(html).toContain('Annual leave remaining')
    expect(html).toContain('Sick days taken')
    expect(html).toContain('>0</p>')
    expect(html).not.toContain('Pending applications')
  })

  it('shows the pending count to the Approver', () => {
    const html = renderDashboard('APPROVER')
    expect(html).toContain('Pending applications')
    expect(html).toContain('>3</p>')
  })

  it('shows a loading message before the backend responds', () => {
    const html = renderWithClient(createQueryClient(), {
      id: 42,
      role: 'STAFF',
    })
    expect(html).toContain('Loading leave summary')
    expect(html).not.toContain('Annual leave remaining')
  })

  it('does not show the previous account’s cached figures', () => {
    const client = createQueryClient()
    client.setQueryData(queryKeys.dashboard(42), summary)
    const html = renderWithClient(client, { id: 43, role: 'STAFF' })
    expect(html).toContain('Loading leave summary')
    expect(html).not.toContain('>7</p>')
  })

  it('shows a recoverable error when the dashboard request fails', () => {
    const html = renderToStaticMarkup(
      <DashboardSummaryView
        user={{ id: 42, role: 'STAFF' }}
        dashboard={{
          isPending: false,
          isError: true,
          error: new Error('Service unavailable'),
          refetch: vi.fn(),
        }}
      />,
    )
    expect(html).toContain('Service unavailable')
    expect(html).toContain('Try again')
  })
})
