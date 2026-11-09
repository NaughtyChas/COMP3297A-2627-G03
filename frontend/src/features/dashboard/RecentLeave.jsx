import { Button, Card } from '@heroui/react'
import { Link } from 'react-router'

import { appPaths } from '../../app/routes'
import { EmptyState, SkeletonRows, StatusPill, icons } from '../../components'
import { parseDateParts } from '../../components/DateTile'

export const RECENT_LIMIT = 5

const typeLabels = { ANNUAL: 'Annual leave', SICK: 'Sick leave' }

function readableDate(value) {
  const parts = parseDateParts(value)
  return parts ? `${parts.day} ${parts.monthLabel} ${parts.year}` : value
}

function formatPeriod({ start_date: start, end_date: end }) {
  return start === end ? readableDate(start) : `${readableDate(start)} – ${readableDate(end)}`
}

/** The newest requests with their status; the API returns newest first and My leave has the rest. */
export function RecentLeaveView({ history }) {
  const items = history.data ?? []
  const recent = items.slice(0, RECENT_LIMIT)
  let content

  if (history.isPending) {
    content = <Card><Card.Content><SkeletonRows rows={3} /></Card.Content></Card>
  } else if (history.isError) {
    content = (
      <Card className="dashboard-state">
        <Card.Content>
          <div role="alert">
            <h3>Leave history unavailable</h3>
            <p>We could not load your requests. Please try again.</p>
          </div>
          <Button variant="secondary" onPress={() => history.refetch()}>Try again</Button>
        </Card.Content>
      </Card>
    )
  } else if (recent.length === 0) {
    content = (
      <EmptyState
        icon={icons.requests}
        title="No requests yet"
        description="Requests you submit will appear here with their status."
      />
    )
  } else {
    content = (
      <Card>
        <Card.Content className="dashboard-history-content">
          <ul className="dashboard-history">
            {recent.map(item => (
              <li key={item.id}>
                <div>
                  <h3>{typeLabels[item.type]}</h3>
                  <p>{formatPeriod(item)} · {item.days} {item.days === 1 ? 'day' : 'days'}</p>
                </div>
                <StatusPill status={item.status} size="sm" />
              </li>
            ))}
          </ul>
        </Card.Content>
      </Card>
    )
  }

  return (
    <section className="dashboard-recent" aria-labelledby="dashboard-recent-title">
      <div className="dashboard-toolbar">
        <div>
          <h2 className="dashboard-heading" id="dashboard-recent-title">Recent requests</h2>
          {items.length > RECENT_LIMIT && (
            <p className="dashboard-recent-count">Latest {RECENT_LIMIT} of {items.length}</p>
          )}
        </div>
        <Link to={appPaths.requests} className="dashboard-recent-link">All requests</Link>
      </div>
      {content}
    </section>
  )
}
