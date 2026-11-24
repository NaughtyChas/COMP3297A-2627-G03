import { describe, expect, it } from 'vitest'

import { availableDays, evaluateDraft, findOverlaps, leaveMarks } from './leaveChecks'

const today = '2026-11-09'
const quotas = { annual: 12, sick: 14 }
const record = (id, type, status, start_date, end_date, days) => ({ id, type, status, start_date, end_date, days })
const history = [
  record(1, 'ANNUAL', 'APPROVED', '2026-12-01', '2026-12-02', 2),
  record(2, 'ANNUAL', 'PENDING', '2026-11-20', '2026-11-22', 3),
  record(3, 'ANNUAL', 'REJECTED', '2026-11-25', '2026-11-27', 3),
  record(4, 'SICK', 'CANCELLED', '2026-11-16', '2026-11-16', 1),
  record(5, 'ANNUAL', 'APPROVED', '2027-01-05', '2027-01-06', 2),
]
const draft = (type, start_date, end_date, reason = '') => ({ type, start_date, end_date, reason })
const evaluate = (values, extra = {}) => evaluateDraft({ values, today, history, quotas, ...extra })
const check = (result, key) => result.checks.find(item => item.key === key)

describe('balance', () => {
  it('reserves pending and approved days in the same calendar year only', () => {
    expect(availableDays({ type: 'ANNUAL', year: 2026, quota: 12, history })).toBe(7)
    expect(availableDays({ type: 'ANNUAL', year: 2027, quota: 12, history })).toBe(10)
    expect(availableDays({ type: 'SICK', year: 2026, quota: 14, history })).toBe(14)
    expect(availableDays({
      type: 'ANNUAL', year: 2026, quota: 12,
      history: [...history, record(6, 'ANNUAL', 'AUTO_APPROVED', '2026-12-03', '2026-12-03', 1)],
    })).toBe(6)
    expect(availableDays({ type: 'SPECIAL', year: 2026, quota: 12, history })).toBeNull()
  })

  it('gives back the days of the request being edited', () => {
    expect(availableDays({ type: 'ANNUAL', year: 2026, quota: 12, history, excludeId: 2 })).toBe(10)
  })

  it('is unknown until the history has loaded', () => {
    expect(availableDays({ type: 'ANNUAL', year: 2026, quota: 12, history: undefined })).toBeNull()
  })

  it('flags a draft that is longer than the balance of its own year', () => {
    const over = evaluate(draft('ANNUAL', '2026-12-10', '2026-12-17', 'Trip'))
    expect(over.after).toBe(-1)
    expect(check(over, 'balance')).toMatchObject({ state: 'bad', detail: '8 days chosen, 7 available' })
    expect(check(evaluate(draft('ANNUAL', '2027-02-01', '2027-02-08', 'Trip')), 'balance').state).toBe('ok')
  })
})

describe('overlap', () => {
  it('finds own active leave of either type on any shared day', () => {
    const found = findOverlaps({ start: '2026-11-22', end: '2026-11-24', history })
    expect(found.map(item => item.id)).toEqual([2])
    expect(findOverlaps({ start: '2026-11-25', end: '2026-11-27', history })).toEqual([])
    const automatic = record(6, 'ANNUAL', 'AUTO_APPROVED', '2026-11-28', '2026-11-28', 1)
    expect(findOverlaps({ start: '2026-11-28', end: '2026-11-28', history: [...history, automatic] })).toEqual([automatic])
  })

  it('names the clash and ignores the request being edited', () => {
    const values = draft('SICK', '2026-11-21', '2026-11-21')
    expect(check(evaluate(values), 'overlap').detail).toBe('Clashes with annual leave, 20–22 Nov 2026')
    expect(check(evaluate(values, { excludeId: 2 }), 'overlap').state).toBe('ok')
  })
})

describe('date rules', () => {
  it('needs annual leave to start after today', () => {
    expect(check(evaluate(draft('ANNUAL', today, today)), 'notice').state).toBe('bad')
    expect(check(evaluate(draft('ANNUAL', '2026-11-10', '2026-11-10')), 'notice').state).toBe('ok')
  })

  it('limits only the end of sick leave to seven days ago', () => {
    expect(check(evaluate(draft('SICK', '2026-10-20', '2026-11-02')), 'recent').state).toBe('ok')
    expect(check(evaluate(draft('SICK', '2026-10-20', '2026-11-01')), 'recent').state).toBe('bad')
  })

  it('uses the same seven-day lookback for Special leave without a quota check', () => {
    const result = evaluate(draft('SPECIAL', '2026-11-02', '2026-11-02', 'Wedding'))
    expect(check(result, 'recent').state).toBe('ok')
    expect(check(result, 'balance')).toBeUndefined()
    expect(result.available).toBeNull()
    expect(result.after).toBeNull()
  })

  it('refuses a period that crosses a calendar year', () => {
    expect(check(evaluate(draft('ANNUAL', '2026-12-30', '2027-01-02')), 'range').state).toBe('bad')
  })

  it('stays idle until both dates are chosen', () => {
    const empty = evaluate(draft('ANNUAL', '', ''))
    expect(empty.days).toBeNull()
    expect(empty.checks.every(item => item.state === 'idle')).toBe(true)
  })
})

describe('reason', () => {
  it('is asked for only above four days', () => {
    expect(check(evaluate(draft('ANNUAL', '2026-11-10', '2026-11-13')), 'reason')).toBeUndefined()
    const five = draft('ANNUAL', '2026-11-10', '2026-11-14')
    expect(check(evaluate(five), 'reason').state).toBe('bad')
    expect(check(evaluate({ ...five, reason: '   ' }), 'reason').state).toBe('bad')
    expect(check(evaluate({ ...five, reason: 'Trip' }), 'reason').state).toBe('ok')
  })

  it('is required for Special leave at every length', () => {
    const missing = evaluate(draft('SPECIAL', '2026-11-10', '2026-11-10'))
    expect(missing.reasonRequired).toBe(true)
    expect(check(missing, 'reason')).toMatchObject({ state: 'bad', label: 'Reason for Special leave' })
    expect(check(evaluate(draft('SPECIAL', '2026-11-10', '2026-11-10', 'Birthday')), 'reason').state).toBe('ok')
  })
})

describe('calendar marks', () => {
  it('marks every day of active leave and lets pending win a shared day', () => {
    const marks = leaveMarks([
      record(1, 'ANNUAL', 'APPROVED', '2026-11-20', '2026-11-21', 2),
      record(2, 'SICK', 'PENDING', '2026-11-21', '2026-11-22', 2),
      record(4, 'ANNUAL', 'AUTO_APPROVED', '2026-11-23', '2026-11-23', 1),
      record(3, 'SICK', 'REJECTED', '2026-11-30', '2026-11-30', 1),
    ])
    expect(Object.fromEntries(marks)).toEqual({
      '2026-11-20': 'APPROVED', '2026-11-21': 'PENDING', '2026-11-22': 'PENDING', '2026-11-23': 'AUTO_APPROVED',
    })
  })
})
