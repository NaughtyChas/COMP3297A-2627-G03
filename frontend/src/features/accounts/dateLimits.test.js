import { expect, test } from 'vitest'
import { accountDateLimits } from './dateLimits'

test('uses the Hong Kong new year even while UTC is in the previous year', () => {
  expect(accountDateLimits(new Date('2026-12-31T16:00:00Z'))).toEqual({ minYear: 1900, maxYear: 2027, maxBirthday: '2026-12-31' })
  expect(accountDateLimits(new Date('2026-12-31T15:59:59Z'))).toEqual({ minYear: 1900, maxYear: 2026, maxBirthday: '2026-12-30' })
})

test('birthday maximum handles a leap day', () => {
  expect(accountDateLimits(new Date('2024-03-01T00:00:00+08:00')).maxBirthday).toBe('2024-02-29')
})
