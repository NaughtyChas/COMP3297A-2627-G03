import { describe, expect, it } from 'vitest'

import { inclusiveLeaveDays, parseLeaveDate, shiftLeaveDate, validateLeaveDraft } from './leaveDraft'

const today = '2026-11-02'
const draft = { type: 'ANNUAL', start_date: '2026-11-23', end_date: '2026-11-26', reason: '' }

describe('leave form date and rule guidance', () => {
  it('counts calendar days inclusively across a leap day without local timezone shifts', () => {
    expect(inclusiveLeaveDays('2028-02-28', '2028-03-01')).toBe(3)
    expect(inclusiveLeaveDays('2026-02-28', '2026-03-01')).toBe(2)
    expect(parseLeaveDate('2026-02-29')).toBeNull()
    expect(shiftLeaveDate('2026-11-02', -7)).toBe('2026-10-26')
  })

  it('allows four days without a reason but asks for one on five days', () => {
    expect(validateLeaveDraft(draft, today)).toEqual({})
    expect(validateLeaveDraft({ ...draft, end_date: '2026-11-27' }, today).reason).toBeDefined()
    expect(validateLeaveDraft({ ...draft, end_date: '2026-11-27', reason: 'Family trip' }, today)).toEqual({})
  })

  it('requires a reason for Special and applies the seven-day limit to its end date', () => {
    const special = { type: 'SPECIAL', start_date: '2026-10-21', end_date: '2026-10-26', reason: 'Family visit' }
    expect(validateLeaveDraft(special, today)).toEqual({})
    expect(validateLeaveDraft({ ...special, end_date: '2026-10-25' }, today).end_date).toBeDefined()
    expect(validateLeaveDraft({ ...draft, type: 'SPECIAL', reason: '   ' }, today).reason).toBeDefined()
  })

  it('keeps single-year periods and uses the Hong Kong business date rules', () => {
    expect(validateLeaveDraft({ ...draft, start_date: today, end_date: today }, today).start_date).toBeDefined()
    expect(validateLeaveDraft({ ...draft, start_date: '2026-12-30', end_date: '2027-01-02' }, today).end_date).toBeDefined()
    expect(validateLeaveDraft({ ...draft, start_date: '2026-11-07', end_date: '2026-11-06' }, today).end_date).toBeDefined()
    expect(validateLeaveDraft({ ...draft, type: 'SICK', start_date: '2026-10-24', end_date: '2026-10-26' }, today)).toEqual({})
    expect(validateLeaveDraft({ ...draft, type: 'SICK', start_date: '2026-10-24', end_date: '2026-10-25' }, today).end_date).toBeDefined()
    expect(validateLeaveDraft({ ...draft, type: 'SICK', start_date: '2026-11-25', end_date: '2026-11-26' }, today)).toEqual({})
  })
})
