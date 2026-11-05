import { describe, expect, it } from 'vitest'

import { createQueryClient, queryKeys } from '../../api/query'
import { clearPrivateData } from './sessionCache'
import { validateCurrentUser } from './sessionApi'

describe('session boundaries', () => {
  it('removes all private caches and mutation results without losing readiness or identity', () => {
    const client = createQueryClient()
    client.setQueryData(queryKeys.health, { status: 'ok' })
    client.setQueryData(queryKeys.currentUser, { id: 101 })
    client.setQueryData(['users', 101, 'history'], ['old records'])
    client.setQueryData(['users', 102, 'history'], ['other records'])
    client.getMutationCache().build(client, {}, { status: 'success', data: { private: 'result' } })
    clearPrivateData(client)
    expect(client.getQueryData(queryKeys.health)).toEqual({ status: 'ok' })
    expect(client.getQueryData(queryKeys.currentUser)).toEqual({ id: 101 })
    expect(client.getQueriesData({ queryKey: ['users'] })).toEqual([])
    expect(client.getMutationCache().getAll()).toEqual([])
    client.clear()
  })

  it('cancels a pending private read so a late result cannot restore removed data', async () => {
    const client = createQueryClient()
    const key = ['users', 101, 'history']
    let resolveRead
    let signal
    const read = client.fetchQuery({ queryKey: key, queryFn: context => {
      signal = context.signal
      return new Promise(resolve => { resolveRead = resolve })
    } })
    const cancelled = read.catch(error => error)
    clearPrivateData(client)
    expect(signal.aborted).toBe(true)
    resolveRead(['stale private result'])
    await cancelled
    expect(client.getQueryData(key)).toBeUndefined()
    client.clear()
  })

  it('does not accept an incomplete identity as an authenticated account', () => {
    for (const user of [null, {}, { id: 1 }, { id: 1, role: 'ADMIN' }, { id: '1', role: 'STAFF' }]) {
      expect(() => validateCurrentUser(user)).toThrow('unexpected account')
    }
    expect(validateCurrentUser({ id: 1, role: 'STAFF' })).toEqual({ id: 1, role: 'STAFF' })
  })
})
