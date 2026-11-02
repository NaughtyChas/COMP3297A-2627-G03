import { describe, expect, it } from 'vitest'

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
})
