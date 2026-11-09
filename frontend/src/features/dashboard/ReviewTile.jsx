import { Button } from '@heroui/react'
import { Link } from 'react-router'

import { appPaths } from '../../app/routes'
import { EmptyState, Icon, SkeletonRows, TypeChip, UserAvatar, icons } from '../../components'
import { formatDays, formatPeriod, startUrgency } from '../../lib/leaveFormat'

const REVIEW_LIMIT = 4

/** The Approver's first job, so it takes the largest tile. Deciding happens on Approvals. */
export default function ReviewTile({ queue, today }) {
  const items = queue?.data ?? []
  let content
  if (queue?.isPending) {
    content = <SkeletonRows rows={3} />
  } else if (queue?.isError) {
    content = (
      <div className="ov-tile__state">
        <div role="alert">
          <h3>Requests unavailable</h3>
          <p>We could not load the pending requests.</p>
        </div>
        <Button variant="secondary" size="sm" onPress={() => queue.refetch()}>Try again</Button>
      </div>
    )
  } else if (items.length === 0) {
    content = (
      <EmptyState icon={icons.checkDouble} tone="ok" title="All caught up" description="New requests will appear here." />
    )
  } else {
    content = (
      <ul className="ov-list">
        {items.slice(0, REVIEW_LIMIT).map(item => {
          const urgency = startUrgency(item.start_date, today)
          return (
            <li key={item.id}>
              <Link className="ov-row ov-row--link" to={appPaths.approvals} state={{ openRequest: item.id }}>
                <UserAvatar id={item.applicant} name={item.applicant_summary.name} size={32} />
                <div className="ov-row__main">
                  <h3>{item.applicant_summary.name}</h3>
                  <p className="ov-row__facts">
                    <TypeChip type={item.type} />
                    <span>{formatPeriod(item)} · {formatDays(item.days)}</span>
                  </p>
                </div>
                <p className="ov-row__when" data-soon={urgency.soon}>{urgency.text}</p>
                <Icon name="chevronRight" size={16} className="ov-row__chevron" />
              </Link>
            </li>
          )
        })}
      </ul>
    )
  }
  return (
    <section className="ov-tile ov-tile--list ov-tile--review" aria-labelledby="ov-review-title">
      <header className="ov-tile__head">
        <h2 id="ov-review-title">
          Requests to review
          {items.length > 0 && <span className="ov-count">{items.length}</span>}
        </h2>
        <Link to={appPaths.approvals} className="ov-link">Open approvals</Link>
      </header>
      {content}
    </section>
  )
}
