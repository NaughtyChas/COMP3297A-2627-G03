import { isApprovedAbsence, LEAVE_STATUSES } from '../../lib/leaveFormat'

export const STATUS_FILTERS = ['ALL', ...LEAVE_STATUSES]

/** How many requests each status chip stands for. */
export function countByStatus(items) {
  const counts = Object.fromEntries(STATUS_FILTERS.map(status => [status, status === 'ALL' ? items.length : 0]))
  for (const item of items) {
    if (Object.hasOwn(counts, item.status)) counts[item.status] += 1
  }
  return counts
}

/**
 * Open: anything still waiting, or approved and not finished. Sorted soonest first.
 * Closed: everything else, newest first. A late sick request stays open while it is Pending.
 */
export function groupRequests(items, today) {
  const open = []
  const closed = []
  for (const item of items) {
    const isOpen = item.status === 'PENDING' || (isApprovedAbsence(item.status) && item.end_date >= today)
    ;(isOpen ? open : closed).push(item)
  }
  open.sort((left, right) => left.start_date.localeCompare(right.start_date))
  closed.sort((left, right) => right.start_date.localeCompare(left.start_date))
  return [
    { key: 'open', title: 'Upcoming and open', items: open },
    { key: 'closed', title: 'Past and closed', items: closed },
  ].filter(group => group.items.length > 0)
}
