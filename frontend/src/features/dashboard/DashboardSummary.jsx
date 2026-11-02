import { Button, Card } from '@heroui/react'
import { useQuery } from '@tanstack/react-query'

import { apiRequest } from '../../api/client'
import { queryKeys } from '../../api/query'

const summaryItems = [
  { key: 'annual_leave_quota', label: 'Annual leave quota' },
  { key: 'annual_leave_balance', label: 'Annual leave remaining' },
  { key: 'sick_days_taken', label: 'Sick days taken' },
]

/** The backend owns every total and its business definition. */
export function DashboardSummary({ user }) {
  const dashboard = useQuery({
    queryKey: queryKeys.dashboard(user?.id),
    queryFn: ({ signal }) => apiRequest('/dashboard/', { signal }),
    enabled: user?.id != null,
  })

  return <DashboardSummaryView user={user} dashboard={dashboard} />
}

export function DashboardSummaryView({ user, dashboard }) {
  if (user?.id == null) return null

  if (dashboard.isPending) {
    return <p role="status">Loading leave summary...</p>
  }

  if (dashboard.isError) {
    return (
      <div role="alert">
        <p>Leave summary unavailable: {dashboard.error.message}</p>
        <Button variant="secondary" onPress={() => dashboard.refetch()}>
          Try again
        </Button>
      </div>
    )
  }

  const items =
    user.role === 'APPROVER'
      ? [
          ...summaryItems,
          { key: 'pending_application_count', label: 'Pending applications' },
        ]
      : summaryItems

  return (
    <section aria-labelledby="dashboard-summary-title">
      <h2 id="dashboard-summary-title">Leave summary</h2>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {items.map(({ key, label }) => (
          <Card key={key} variant="default">
            <Card.Header>
              <Card.Title>{label}</Card.Title>
            </Card.Header>
            <Card.Content>
              <p className="text-3xl font-semibold">
                {dashboard.data[key] ?? '—'}
              </p>
            </Card.Content>
          </Card>
        ))}
      </div>
    </section>
  )
}
