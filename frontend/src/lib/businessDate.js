const timeZone = 'Asia/Hong_Kong'
const DAY_MS = 86_400_000
const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/

export function businessToday(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(now)
  const value = type => parts.find(part => part.type === type).value
  return `${value('year')}-${value('month')}-${value('day')}`
}

/** Display only. The backend owns business-date eligibility and validation. */
export function formatBusinessDate(isoDate) {
  const date = new Date(`${isoDate}T00:00:00+08:00`)
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone, weekday: 'short', day: 'numeric', month: 'short',
  }).formatToParts(date)
  const value = type => parts.find(part => part.type === type).value
  return `${value('weekday')} ${value('day')} ${value('month')}`
}

/** Parse a date-only value without the viewer's timezone changing its day. */
export function parseDate(value) {
  const match = DATE_PATTERN.exec(value || '')
  if (!match) return null
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const date = new Date(0)
  date.setUTCHours(0, 0, 0, 0)
  date.setUTCFullYear(year, month - 1, day)
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1
    && date.getUTCDate() === day ? date : null
}

export function shiftDate(value, days) {
  const date = parseDate(value)
  if (!date) return null
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

/** Both ends count. Null when either date is invalid or the end is before the start. */
export function inclusiveDays(start, end) {
  const first = parseDate(start)
  const last = parseDate(end)
  if (!first || !last || last < first) return null
  return Math.round((last - first) / DAY_MS) + 1
}

/** Whole days from one date to another; negative when `to` is earlier. */
export function daysBetween(from, to) {
  const first = parseDate(from)
  const last = parseDate(to)
  if (!first || !last) return null
  return Math.round((last - first) / DAY_MS)
}

/** The Monday of the week holding this date. */
export function mondayOf(value) {
  const date = parseDate(value)
  if (!date) return null
  return shiftDate(value, -((date.getUTCDay() + 6) % 7))
}
