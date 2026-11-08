const DAY_MS = 86_400_000
const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/

/** Parse a date-only value without the viewer's timezone changing its day. */
export function parseLeaveDate(value) {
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

export function shiftLeaveDate(value, days) {
  const date = parseLeaveDate(value)
  if (!date) return null
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

export function inclusiveLeaveDays(start, end) {
  const first = parseLeaveDate(start)
  const last = parseLeaveDate(end)
  if (!first || !last || last < first) return null
  return Math.round((last - first) / DAY_MS) + 1
}

/** Helpful early feedback; the server remains authoritative for every rule. */
export function validateLeaveDraft(values, businessDate) {
  const errors = {}
  const add = (key, message) => { errors[key] = [message] }
  const start = parseLeaveDate(values.start_date)
  const end = parseLeaveDate(values.end_date)
  const today = parseLeaveDate(businessDate)
  const reason = (values.reason || '').trim()

  if (!['ANNUAL', 'SICK'].includes(values.type)) add('type', 'Choose Annual or Sick leave.')
  if (!start) add('start_date', values.start_date ? 'Enter a valid start date.' : 'Choose a start date.')
  if (!end) add('end_date', values.end_date ? 'Enter a valid end date.' : 'Choose an end date.')
  if (start && end) {
    if (end < start) add('end_date', 'End date cannot be before the start date.')
    else if (start.getUTCFullYear() !== end.getUTCFullYear()) add('end_date', 'Leave cannot span two calendar years.')
    else if (inclusiveLeaveDays(values.start_date, values.end_date) > 4 && !reason) {
      add('reason', 'A reason is required for leave longer than 4 days.')
    }
  }
  if (today && start && values.type === 'ANNUAL' && start <= today) {
    add('start_date', 'Annual leave must be requested at least 1 day in advance.')
  }
  if (today && end && values.type === 'SICK' && end < parseLeaveDate(shiftLeaveDate(businessDate, -7))) {
    add('end_date', 'Sick leave cannot end more than 7 days in the past.')
  }
  if (Array.from(reason).length > 1000) add('reason', 'Keep the reason within 1,000 characters.')
  return errors
}
