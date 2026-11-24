import { inclusiveDays, parseDate, shiftDate } from '../../lib/businessDate'

import { LEAVE_TYPES, LEAVE_SHORT_LABELS } from '../../lib/leaveFormat'

export { inclusiveDays as inclusiveLeaveDays, parseDate as parseLeaveDate, shiftDate as shiftLeaveDate }

/** Helpful early feedback; the server remains authoritative for every rule. */
export function validateLeaveDraft(values, businessDate) {
  const errors = {}
  const add = (key, message) => { errors[key] = [message] }
  const start = parseDate(values.start_date)
  const end = parseDate(values.end_date)
  const today = parseDate(businessDate)
  const reason = (values.reason || '').trim()

  if (!LEAVE_TYPES.includes(values.type)) add('type', 'Choose a leave type.')
  if (!start) add('start_date', values.start_date ? 'Enter a valid start date.' : 'Choose a start date.')
  if (!end) add('end_date', values.end_date ? 'Enter a valid end date.' : 'Choose an end date.')
  if (start && end) {
    if (end < start) add('end_date', 'End date cannot be before the start date.')
    else if (start.getUTCFullYear() !== end.getUTCFullYear()) add('end_date', 'Leave cannot span two calendar years.')
    else if (inclusiveDays(values.start_date, values.end_date) > 4 && !reason) {
      add('reason', 'A reason is required for leave longer than 4 days.')
    }
  }
  if (today && start && values.type === 'ANNUAL' && start <= today) {
    add('start_date', 'Annual leave must be requested at least 1 day in advance.')
  }
  if (today && end && ['SICK', 'SPECIAL'].includes(values.type) && end < parseDate(shiftDate(businessDate, -7))) {
    add('end_date', `${LEAVE_SHORT_LABELS[values.type]} leave cannot end more than 7 days in the past.`)
  }
  if (values.type === 'SPECIAL' && !reason) add('reason', 'A reason is required for Special leave.')
  if (Array.from(reason).length > 1000) add('reason', 'Keep the reason within 1,000 characters.')
  return errors
}
