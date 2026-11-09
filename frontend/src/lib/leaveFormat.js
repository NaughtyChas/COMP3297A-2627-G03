import { daysBetween, parseDate } from './businessDate'

// Every leave date, period and label on screen comes from this file, so they read the same
// everywhere. Dates are read field by field and never shift with the viewer's timezone.
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export const LEAVE_LABELS = { ANNUAL: 'Annual leave', SICK: 'Sick leave' }
export const LEAVE_SHORT_LABELS = { ANNUAL: 'Annual', SICK: 'Sick' }
export const ROLE_LABELS = { STAFF: 'Staff', APPROVER: 'Approver' }

export function parseDateParts(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value ?? ''))
  if (!match) return null
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])]
  if (month < 1 || month > 12 || day < 1 || day > 31) return null
  return { year, month, day, monthLabel: MONTHS[month - 1] }
}

/** 10 Nov 2026 */
export function formatDate(value) {
  const parts = parseDateParts(value)
  return parts ? `${parts.day} ${parts.monthLabel} ${parts.year}` : String(value ?? '')
}

/** 10 Nov */
/** Tuesday, 10 November 2026 */
export function formatLongDate(value) {
  const date = parseDate(value)
  if (!date) return String(value ?? '')
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
  }).format(date).replace(/^(\w+) /, '$1, ')
}

/** Takes the record's dates: 10 Nov 2026, 10–12 Nov 2026 or 30 Nov – 2 Dec 2026. */
export function formatPeriod({ start_date: start, end_date: end }) {
  if (start === end) return formatDate(start)
  const first = parseDateParts(start)
  const last = parseDateParts(end)
  if (!first || !last || first.year !== last.year) return `${formatDate(start)} – ${formatDate(end)}`
  if (first.month === last.month) return `${first.day}–${last.day} ${last.monthLabel} ${last.year}`
  return `${first.day} ${first.monthLabel} – ${last.day} ${last.monthLabel} ${last.year}`
}

export function formatDays(days) {
  return `${days} ${days === 1 ? 'day' : 'days'}`
}

export function leaveLabel(type) {
  return LEAVE_LABELS[type] ?? String(type ?? '')
}

const SOON_DAYS = 3

/** How close a request's start is. `soon` drives the attention colour. */
export function startUrgency(start, today) {
  const days = daysBetween(today, start)
  if (days === null) return { text: '', soon: false }
  if (days < 0) return { text: `Started ${formatDays(-days)} ago`, soon: true }
  if (days === 0) return { text: 'Starts today', soon: true }
  if (days === 1) return { text: 'Starts tomorrow', soon: true }
  return { text: `Starts in ${days} days`, soon: days <= SOON_DAYS }
}
