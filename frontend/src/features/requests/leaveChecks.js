import { daysBetween, inclusiveDays, shiftDate } from '../../lib/businessDate'
import { formatDays, formatPeriod, isActiveLeaveStatus, leaveLabel } from '../../lib/leaveFormat'

// Live hints for the request form. These mirror backend/leave/rules.py so people see a problem
// while they choose dates, but the server still decides: it may refuse what these allow.
const REASON_OVER_DAYS = 4
const SICK_LOOKBACK_DAYS = 7

const yearOf = date => Number(String(date).slice(0, 4))

/** Own requests that hold dates and balance, without the one being edited. */
export function activeRequests(history, excludeId) {
  return (history ?? []).filter(item => isActiveLeaveStatus(item.status) && item.id !== excludeId)
}

/** What is left of a quota in one calendar year. Null until the history and quota are known. */
export function availableDays({ type, year, quota, history, excludeId }) {
  if (type !== 'ANNUAL' && type !== 'SICK') return null
  if (!history || !Number.isSafeInteger(quota)) return null
  const reserved = activeRequests(history, excludeId)
    .filter(item => item.type === type && yearOf(item.start_date) === year)
    .reduce((total, item) => total + item.days, 0)
  return quota - reserved
}

/** Own requests that share at least one day with the chosen dates, of either type. */
export function findOverlaps({ start, end, history, excludeId }) {
  if (!start || !end) return []
  return activeRequests(history, excludeId)
    .filter(item => item.start_date <= end && item.end_date >= start)
}

/** Maps each date holding own active leave to its status, for the calendar's dots. */
export function leaveMarks(history, excludeId) {
  const marks = new Map()
  for (const item of activeRequests(history, excludeId)) {
    const days = inclusiveDays(item.start_date, item.end_date)
    for (let offset = 0; offset < (days ?? 0); offset += 1) {
      const date = shiftDate(item.start_date, offset)
      // A pending dot is the one that still needs attention, so it wins a shared day.
      if (marks.get(date) !== 'PENDING') marks.set(date, item.status)
    }
  }
  return marks
}

function dateRangeCheck(start, end) {
  const crossesYear = start && end && yearOf(start) !== yearOf(end)
  return {
    key: 'range',
    label: 'Stays within one calendar year',
    state: !start || !end ? 'idle' : crossesYear ? 'bad' : 'ok',
    detail: crossesYear ? 'Split it into one request per year' : '',
  }
}

function typeRuleCheck(type, start, end, today) {
  if (type === 'ANNUAL') {
    const late = start && daysBetween(today, start) < 1
    return {
      key: 'notice',
      label: "At least 1 day's notice",
      state: !start ? 'idle' : late ? 'bad' : 'ok',
      detail: late ? 'Choose a start date after today' : '',
    }
  }
  const tooOld = end && daysBetween(end, today) > SICK_LOOKBACK_DAYS
  return {
    key: 'recent',
    label: `${type === 'SPECIAL' ? 'Special' : 'Sick'} leave ends no more than 7 days ago`,
    state: !end ? 'idle' : tooOld ? 'bad' : 'ok',
    detail: tooOld ? 'Choose a more recent end date' : '',
  }
}

function overlapCheck(overlaps, ready, known) {
  const clash = overlaps[0]
  return {
    key: 'overlap',
    label: 'No overlap with your other leave',
    state: !ready || !known ? 'idle' : clash ? 'bad' : 'ok',
    detail: clash
      ? `Clashes with ${leaveLabel(clash.type).toLowerCase()}, ${formatPeriod(clash)}`
      : known ? '' : 'Checked when you submit',
  }
}

function balanceCheck(type, days, available) {
  if (type === 'SPECIAL') return null
  const short = days != null && available != null && days > available
  return {
    key: 'balance',
    label: `Enough ${type === 'ANNUAL' ? 'annual' : 'sick'} balance`,
    state: days == null || available == null ? 'idle' : short ? 'bad' : 'ok',
    detail: short
      ? `${formatDays(days)} chosen, ${Math.max(available, 0)} available`
      : available == null ? 'Checked when you submit' : '',
  }
}

/** The form's whole picture of the current draft: length, balance and one row per rule. */
export function evaluateDraft({ values, today, history, quotas, excludeId }) {
  const { type, start_date: start, end_date: end, reason } = values
  const days = inclusiveDays(start, end)
  const ready = days != null
  const year = yearOf(start || today)
  const quota = type === 'ANNUAL' ? quotas?.annual : type === 'SICK' ? quotas?.sick : null
  const available = availableDays({ type, year, quota, history, excludeId })
  const overlaps = ready ? findOverlaps({ start, end, history, excludeId }) : []

  const checks = [
    dateRangeCheck(start, end),
    typeRuleCheck(type, start, end, today),
    overlapCheck(overlaps, ready, Boolean(history)),
    balanceCheck(type, days, available),
  ].filter(Boolean)
  const reasonRequired = type === 'SPECIAL' || (days != null && days > REASON_OVER_DAYS)
  if (reasonRequired) {
    const hasReason = Boolean((reason || '').trim())
    checks.push({
      key: 'reason',
      label: type === 'SPECIAL' ? 'Reason for Special leave' : 'Reason for leave over 4 days',
      state: hasReason ? 'ok' : 'bad',
      detail: hasReason ? '' : 'Add a reason below',
    })
  }
  return {
    days,
    available,
    after: days != null && available != null ? available - days : null,
    overlaps,
    reasonRequired,
    checks,
  }
}
