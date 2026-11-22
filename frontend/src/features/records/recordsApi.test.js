import { describe, expect, it } from 'vitest'

import { validateStaffLeave } from './recordsApi'

const record = status => ({
  id: 101,
  applicant: 2,
  type: 'ANNUAL',
  start_date: '2026-11-10',
  end_date: '2026-11-12',
  days: 3,
  status,
  can_cancel: false,
  applicant_summary: { id: 2, name: 'Alice Chan', staff_id: 'S101', department: 'Engineering' },
})

describe('validateStaffLeave', () => {
  it('keeps every status in the date result', () => {
    const items = ['PENDING', 'APPROVED', 'AUTO_APPROVED', 'REJECTED', 'CANCELLED'].map(record)
    items[2].type = 'SPECIAL'
    const data = { date: '2026-11-10', items }
    expect(validateStaffLeave(data, '2026-11-10').items).toEqual(items)
  })

  it('keeps future enum values readable instead of rejecting the whole result', () => {
    const item = { ...record('ON_HOLD'), type: 'COMPASSIONATE' }
    expect(validateStaffLeave({ date: '2026-11-10', items: [item] }, '2026-11-10').items).toEqual([item])
  })

  it('rejects a response for a different date', () => {
    expect(() => validateStaffLeave({ date: '2026-11-11', items: [] }, '2026-11-10'))
      .toThrow('Invalid staff leave response.')
  })

  it('rejects an applicant summary that does not match the record', () => {
    const item = record('PENDING')
    item.applicant_summary.id = 3
    expect(() => validateStaffLeave({ date: '2026-11-10', items: [item] }, '2026-11-10'))
      .toThrow('Invalid staff leave response.')
  })

  it('requires the server cancellation capability before actions can be shown', () => {
    const item = { ...record('AUTO_APPROVED'), can_cancel: 'true' }
    expect(() => validateStaffLeave({ date: '2026-11-10', items: [item] }, '2026-11-10'))
      .toThrow('Invalid staff leave response.')
  })
})
