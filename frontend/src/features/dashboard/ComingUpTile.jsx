import { DateTile, EmptyState, SkeletonRows, StatusPill, icons } from '../../components'
import { daysBetween } from '../../lib/businessDate'
import { formatDays, formatPeriod, isActiveLeaveStatus, leaveLabel, startUrgency } from '../../lib/leaveFormat'

const COMING_UP_LIMIT = 4

/** Own active leave that has not ended, soonest first. */
export function upcomingLeave(history, today) {
  return (history ?? [])
    .filter(item => isActiveLeaveStatus(item.status) && item.end_date >= today)
    .sort((left, right) => left.start_date.localeCompare(right.start_date))
}

function whenText(item, today) {
  if (item.start_date > today) return startUrgency(item.start_date, today)
  const last = daysBetween(today, item.end_date)
  return { text: last === 0 ? 'Ends today' : `Ongoing, ${formatDays(last)} to go`, soon: true }
}

export default function ComingUpTile({ history, today }) {
  const items = upcomingLeave(history.data, today).slice(0, COMING_UP_LIMIT)
  let content
  if (history.isPending) {
    content = <SkeletonRows rows={2} />
  } else if (history.isError) {
    // The Recent requests tile beside this one explains the failure and offers the retry.
    content = <p className="ov-tile__note ov-tile__pad">Unavailable until your requests load.</p>
  } else if (items.length === 0) {
    content = (
      <EmptyState
        icon={icons.records}
        title="Nothing coming up"
        description="Pending and approved leave will appear here."
      />
    )
  } else {
    content = (
      <ul className="ov-list">
        {items.map(item => {
          const when = whenText(item, today)
          return (
            <li className="ov-row" key={item.id}>
              <DateTile date={item.start_date} soon={when.soon} />
              <div className="ov-row__main">
                <h3>{leaveLabel(item.type)}</h3>
                <p>{formatPeriod(item)}</p>
                <p className="ov-row__when" data-soon={when.soon}>{when.text}</p>
              </div>
              <StatusPill status={item.status} />
            </li>
          )
        })}
      </ul>
    )
  }
  return (
    <section className="ov-tile ov-tile--list ov-tile--coming" aria-labelledby="ov-coming-title">
      <header className="ov-tile__head"><h2 id="ov-coming-title">Coming up</h2></header>
      {content}
    </section>
  )
}
