import { describe, expect, it } from 'vitest'

import { validateLeaveHistory } from './historyQuery'

const item = {
  id: 105, applicant: 2, type: 'ANNUAL', start_date: '2026-11-10',
  end_date: '2026-11-11', days: 2, reason: '', status: 'CANCELLED',
  approval_comment: '', created_at: '2026-10-27T09:00:00+08:00',
  updated_at: '2026-10-29T09:00:00+08:00', can_edit: false, can_cancel: false,
}

describe('leave history contract', () => {
  it('accepts an empty list and retains Cancelled applications', () => {
    expect(validateLeaveHistory({ items: [] })).toEqual([])
    expect(validateLeaveHistory({ items: [item] })).toEqual([item])
  })

  it('accepts v1.1 and future enum values without dropping the history', () => {
    const v11 = { ...item, type: 'SPECIAL', status: 'AUTO_APPROVED' }
    const future = { ...item, id: 106, type: 'COMPASSIONATE', status: 'ON_HOLD' }
    expect(validateLeaveHistory({ items: [v11, future] })).toEqual([v11, future])
  })

  it('rejects incomplete records instead of showing a partial history', () => {
    expect(() => validateLeaveHistory({ items: [{ ...item, can_cancel: undefined }] })).toThrow('unexpected leave history')
    expect(() => validateLeaveHistory({ items: null })).toThrow('unexpected leave history')
  })
})
