import { afterEach, describe, expect, it, vi } from 'vitest'

import { businessToday, formatBusinessDate } from './businessDate'

afterEach(() => vi.useRealTimers())

describe('Hong Kong display dates', () => {
  it('uses the Hong Kong day when UTC is still on the previous day', () => {
    expect(businessToday(new Date('2026-11-01T16:00:00Z'))).toBe('2026-11-02')
    expect(businessToday(new Date('2026-11-01T15:59:59Z'))).toBe('2026-11-01')
    expect(businessToday(new Date('2026-12-31T17:00:00Z'))).toBe('2027-01-01')
  })

  it('defaults to the current instant', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-11-01T20:00:00Z'))
    expect(businessToday()).toBe('2026-11-02')
  })

  it('formats date-only values without moving their calendar day', () => {
    expect(formatBusinessDate('2026-11-02')).toBe('Mon 2 Nov')
    expect(formatBusinessDate('2027-01-01')).toBe('Fri 1 Jan')
    expect(formatBusinessDate('2024-02-29')).toBe('Thu 29 Feb')
  })
})
