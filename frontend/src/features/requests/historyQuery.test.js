import { describe, expect, it, vi } from 'vitest'

import { createQueryClient, queryKeys } from '../../api/query'
import { invalidateLeaveHistory, validateLeaveHistory } from './historyQuery'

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

  it('rejects incomplete records instead of showing a partial history', () => {
    expect(() => validateLeaveHistory({ items: [{ ...item, can_cancel: undefined }] })).toThrow('unexpected leave history')
    expect(() => validateLeaveHistory({ items: null })).toThrow('unexpected leave history')
  })

  it('invalidates only the current user history', async () => {
    const client = createQueryClient()
    const stale = vi.fn()
    const other = vi.fn()
    client.getQueryCache().subscribe(event => {
      if (event.type === 'updated' && event.action.type === 'invalidate') {
        if (event.query.queryHash === JSON.stringify(queryKeys.leaveHistory(2))) stale()
        if (event.query.queryHash === JSON.stringify(queryKeys.leaveHistory(3))) other()
      }
    })
    client.setQueryData(queryKeys.leaveHistory(2), [item])
    client.setQueryData(queryKeys.leaveHistory(3), [])
    await invalidateLeaveHistory(client, 2)
    expect(stale).toHaveBeenCalledOnce()
    expect(other).not.toHaveBeenCalled()
    client.clear()
  })
})
