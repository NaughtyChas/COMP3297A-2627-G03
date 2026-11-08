import { describe, expect, it } from 'vitest'
import { QueryObserver } from '@tanstack/react-query'

import { createQueryClient, queryKeys } from '../../api/query'
import { invalidateDashboard } from './dashboardQuery'

describe('dashboard refresh', () => {
  it('marks only the affected user’s summary stale', async () => {
    const client = createQueryClient()
    client.setQueryData(queryKeys.dashboard(42), { annual_leave_balance: 7 })
    client.setQueryData(queryKeys.dashboard(43), { annual_leave_balance: 11 })

    await invalidateDashboard(client, 42)

    expect(client.getQueryState(queryKeys.dashboard(42)).isInvalidated).toBe(true)
    expect(client.getQueryState(queryKeys.dashboard(43)).isInvalidated).toBe(false)
  })

  it.each(['dashboard', 'all private data'])('refetches a mounted dashboard after invalidating %s', async scope => {
    const client = createQueryClient()
    let balance = 7
    const observer = new QueryObserver(client, {
      queryKey: queryKeys.dashboard(42),
      queryFn: async () => ({ annual_leave_balance: balance }),
    })
    const unsubscribe = observer.subscribe(() => {})
    try {
      await observer.refetch()
      expect(observer.getCurrentResult().data.annual_leave_balance).toBe(7)
      balance = 10 // The server has confirmed a cancellation or rejection.
      if (scope === 'dashboard') await invalidateDashboard(client, 42)
      else await client.invalidateQueries({ queryKey: ['users', 42] })
      expect(observer.getCurrentResult().data.annual_leave_balance).toBe(10)
    } finally {
      unsubscribe()
      client.clear()
    }
  })
})
