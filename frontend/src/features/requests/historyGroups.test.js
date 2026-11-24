import { describe, expect, it } from 'vitest'

import { countByStatus, groupRequests } from './historyGroups'

const today = '2026-11-09'
const item = (id, status, start_date, end_date = start_date) => ({ id, status, start_date, end_date })
const items = [
  item(1, 'PENDING', '2026-10-24', '2026-10-26'),
  item(2, 'APPROVED', '2026-11-20'),
  item(3, 'APPROVED', '2026-11-01', '2026-11-03'),
  item(4, 'APPROVED', '2026-11-08', '2026-11-09'),
  item(5, 'REJECTED', '2026-12-01'),
  item(6, 'CANCELLED', '2026-10-01'),
  item(7, 'AUTO_APPROVED', '2026-11-12'),
]

describe('leave history groups', () => {
  it('keeps waiting and unfinished leave open, soonest first', () => {
    const [open] = groupRequests(items, today)
    expect(open.key).toBe('open')
    expect(open.items.map(entry => entry.id)).toEqual([1, 4, 7, 2])
  })

  it('closes finished, rejected and cancelled requests, newest first', () => {
    const [, closed] = groupRequests(items, today)
    expect(closed.items.map(entry => entry.id)).toEqual([5, 3, 6])
  })

  it('leaves out a group with nothing in it', () => {
    expect(groupRequests([item(5, 'REJECTED', '2026-12-01')], today).map(group => group.key)).toEqual(['closed'])
    expect(groupRequests([], today)).toEqual([])
  })

  it('counts every status for the filter chips', () => {
    expect(countByStatus(items)).toEqual({ ALL: 7, PENDING: 1, APPROVED: 3, AUTO_APPROVED: 1, REJECTED: 1, CANCELLED: 1 })
  })
})
