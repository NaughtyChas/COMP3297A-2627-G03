import { Button, Card, Skeleton } from '@heroui/react'
import { useQuery } from '@tanstack/react-query'

import { ApiError, apiRequest } from '../../api/client'
import { queryKeys } from '../../api/query'
import { PageHeader } from '../../components'
import './dashboard.css'

const personalItems = [
  { key: 'annual_leave_quota', label: 'Annual leave quota', detail: 'Days available this year', tone: 'annual' },
  { key: 'annual_leave_balance', label: 'Annual leave remaining', detail: 'After pending and approved requests', tone: 'remaining' },
  { key: 'sick_days_taken', label: 'Sick days taken', detail: 'Approved days through today; future days excluded', tone: 'sick' },
]

const pendingItem = {
  key: 'pending_application_count',
  label: 'Pending applications',
  detail: 'Across all staff, including your own requests',
  tone: 'pending',
}

/** Reject incomplete responses instead of presenting missing figures as real totals. */
export function validateDashboard(data, role) {
  const fields = [...personalItems, ...(role === 'APPROVER' ? [pendingItem] : [])]
  const valid = data && typeof data === 'object' && !Array.isArray(data)
    && typeof data.business_date === 'string'
    && /^\d{4}-\d{2}-\d{2}$/.test(data.business_date)
    && Number.isInteger(data.year)
    && Number(data.business_date.slice(0, 4)) === data.year
    && fields.every(({ key }) => Number.isSafeInteger(data[key]) && data[key] >= 0)

  if (!valid) {
    throw new ApiError(0, 'invalid_response', 'The service returned an unexpected leave summary.')
  }
  return data
}

/** The API owns the totals; the signed-in ID scopes the browser cache. */
export function DashboardSummary({ user }) {
  const dashboard = useQuery({
    queryKey: queryKeys.dashboard(user?.id),
    queryFn: async ({ signal }) => validateDashboard(
      await apiRequest('/dashboard/', { signal }), user.role,
    ),
    enabled: user?.id != null,
  })

  return <DashboardSummaryView user={user} dashboard={dashboard} />
}

export function DashboardSummaryView({ user, dashboard }) {
  if (user?.id == null) return null

  const items = user.role === 'APPROVER' ? [...personalItems, pendingItem] : personalItems
  let content

  if (dashboard.isPending) {
    content = (
      <div className="dashboard-grid" role="status" aria-label="Loading leave summary">
        {items.map(({ key }) => (
          <Card className="dashboard-card" key={key} aria-hidden="true">
            <Card.Content className="dashboard-card-content">
              <Skeleton className="dashboard-skeleton-label" />
              <Skeleton className="dashboard-skeleton-value" />
              <Skeleton className="dashboard-skeleton-detail" />
            </Card.Content>
          </Card>
        ))}
      </div>
    )
  } else if (dashboard.isError) {
    content = (
      <Card className="dashboard-state">
        <Card.Content>
          <div role="alert">
            <h3>Leave summary unavailable</h3>
            <p>We could not load your current figures. Please try again.</p>
          </div>
          <Button variant="secondary" onPress={() => dashboard.refetch()}>Try again</Button>
        </Card.Content>
      </Card>
    )
  } else {
    content = (
      <>
        <p className="dashboard-period">
          <span>{dashboard.data.year} summary</span>
          <span>As of <time dateTime={dashboard.data.business_date}>{dashboard.data.business_date}</time></span>
        </p>
        <div className="dashboard-grid">
          {items.map(({ key, label, detail, tone }) => (
            <Card className="dashboard-card" data-tone={tone} key={key}>
              <Card.Content className="dashboard-card-content">
                <h3>{label}</h3>
                <p className="dashboard-value">
                  <span>{dashboard.data[key]}</span>
                  <span className="dashboard-unit">{key === 'pending_application_count' ? 'requests' : 'days'}</span>
                </p>
                <p className="dashboard-detail">{detail}</p>
              </Card.Content>
            </Card>
          ))}
        </div>
      </>
    )
  }

  return (
    <section className="dashboard-page" aria-label="Overview" aria-busy={dashboard.isFetching}>
      <PageHeader title="Overview" description="Your leave at a glance." />
      <section aria-labelledby="dashboard-summary-title">
        <div className="dashboard-toolbar">
          <h2 className="dashboard-heading" id="dashboard-summary-title">Leave summary</h2>
          <div className="dashboard-refresh">
            <span role="status" className="dashboard-refresh-status">
              {dashboard.isFetching && !dashboard.isPending ? 'Updating…' : ''}
            </span>
            {!dashboard.isPending && !dashboard.isError && (
              <Button size="sm" variant="secondary" isDisabled={dashboard.isFetching} onPress={() => dashboard.refetch()}>
                Refresh
              </Button>
            )}
          </div>
        </div>
        {content}
      </section>
    </section>
  )
}
