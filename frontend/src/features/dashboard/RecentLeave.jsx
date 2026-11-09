import { Button } from '@heroui/react'
import { Link } from 'react-router'

import { appPaths } from '../../app/routes'
import { EmptyState, SkeletonRows, StatusPill, icons } from '../../components'
import { formatDays, formatPeriod, leaveLabel } from '../../lib/leaveFormat'

export const RECENT_LIMIT = 5

/** The newest requests with their status; the API returns newest first and My leave has the rest. */
export function RecentLeaveView({ history }) {
  const items = history.data ?? []
  const recent = items.slice(0, RECENT_LIMIT)
  let content

  if (history.isPending) {
    content = <SkeletonRows rows={3} />
  } else if (history.isError) {
    content = (
      <div className="ov-tile__state">
        <div role="alert">
          <h3>Leave history unavailable</h3>
          <p>We could not load your requests. Please try again.</p>
        </div>
        <Button variant="secondary" size="sm" onPress={() => history.refetch()}>Try again</Button>
      </div>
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
      <ul className="ov-list">
        {recent.map(item => (
          <li className="ov-row" key={item.id}>
            <div className="ov-row__main">
              <h3>{leaveLabel(item.type)}</h3>
              <p>{formatPeriod(item)} · {formatDays(item.days)}</p>
              {item.approval_comment && <p className="ov-row__comment">Approver: {item.approval_comment}</p>}
            </div>
            <StatusPill status={item.status} />
          </li>
        ))}
      </ul>
    )
  }

  return (
    <section className="ov-tile ov-tile--list ov-tile--recent" aria-labelledby="ov-recent-title">
      <header className="ov-tile__head">
        <div>
          <h2 id="ov-recent-title">Recent requests</h2>
          {items.length > RECENT_LIMIT && <p className="ov-tile__meta">Latest {RECENT_LIMIT} of {items.length}</p>}
        </div>
        <Link to={appPaths.requests} className="ov-link">All requests</Link>
      </header>
      {content}
    </section>
  )
}
