import { describe, expect, it } from 'vitest'

import { formatDate, formatDays, formatLongDate, formatPeriod, leaveLabel, startUrgency } from './leaveFormat'

const period = (start_date, end_date) => ({ start_date, end_date })

describe('leave formatting', () => {
  it('shows one date for a single day and only repeats what differs in a period', () => {
    expect(formatPeriod(period('2026-11-10', '2026-11-10'))).toBe('10 Nov 2026')
    expect(formatPeriod(period('2026-11-10', '2026-11-12'))).toBe('10–12 Nov 2026')
    expect(formatPeriod(period('2026-11-30', '2026-12-02'))).toBe('30 Nov – 2 Dec 2026')
    expect(formatPeriod(period('2026-12-30', '2027-01-02'))).toBe('30 Dec 2026 – 2 Jan 2027')
  })

  it('never moves a date with the viewer timezone', () => {
    expect(formatDate('2026-01-01')).toBe('1 Jan 2026')
    expect(formatLongDate('2026-11-10')).toBe('Tuesday, 10 November 2026')
  })

  it('counts one day in the singular', () => {
    expect(formatDays(1)).toBe('1 day')
    expect(formatDays(5)).toBe('5 days')
  })

  it('gives Special leave its own readable label', () => {
    expect(leaveLabel('SPECIAL')).toBe('Special leave')
    expect(leaveLabel('COMPASSIONATE')).toBe('COMPASSIONATE')
  })

  it('describes how close a start date is', () => {
    expect(startUrgency('2026-11-07', '2026-11-09')).toEqual({ text: 'Started 2 days ago', soon: true })
    expect(startUrgency('2026-11-09', '2026-11-09')).toEqual({ text: 'Starts today', soon: true })
    expect(startUrgency('2026-11-10', '2026-11-09')).toEqual({ text: 'Starts tomorrow', soon: true })
    expect(startUrgency('2026-11-12', '2026-11-09')).toEqual({ text: 'Starts in 3 days', soon: true })
    expect(startUrgency('2026-11-30', '2026-11-09')).toEqual({ text: 'Starts in 21 days', soon: false })
  })
})
