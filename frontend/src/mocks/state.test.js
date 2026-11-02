import { afterEach, expect, it, vi } from 'vitest'

afterEach(() => { vi.unstubAllGlobals(); vi.resetModules() })

it('persists fresh snapshots, notifies every change, and unsubscribes', async () => {
  const values = new Map()
  vi.stubGlobal('sessionStorage', {
    getItem: key => values.get(key),
    setItem: (key, value) => values.set(key, value),
  })
  vi.resetModules()
  const state = await import('./state.js')
  const listener = vi.fn()
  const unsubscribe = state.subscribe(listener)
  state.setActor('alice')
  state.setOverride('POST /leave-applications/', 'quota_exceeded')
  const snapshot = state.getMockState()
  snapshot.overrides['GET /auth/me/'] = 'not_authenticated'
  expect(state.getMockState().overrides).not.toHaveProperty('GET /auth/me/')
  expect(JSON.parse(values.get(state.storageKey))).toEqual(state.getMockState())
  vi.resetModules()
  expect((await import('./state.js')).getMockState()).toEqual(state.getMockState())
  state.setOverride('POST /leave-applications/', null)
  expect(state.getMockState().overrides).toEqual({})
  state.resetMockState()
  expect(state.getMockState()).toEqual({ actor: 'anonymous', overrides: {} })
  expect(listener).toHaveBeenCalledTimes(4)
  unsubscribe()
  state.setActor('kevin')
  expect(listener).toHaveBeenCalledTimes(4)
  expect(state.listEndpoints()).toHaveLength(18)
  expect(state.listEndpoints()[0].scenarios.some(scenario => scenario.name === 'common:database_busy')).toBe(true)
})

it('survives unavailable or corrupt storage and rejects an unknown actor', async () => {
  vi.stubGlobal('sessionStorage', {
    getItem: () => '{broken',
    setItem: () => { throw new Error('Storage blocked') },
  })
  const state = await import('./state.js')
  expect(state.getMockState().actor).toBe('anonymous')
  expect(() => state.setActor('alice')).not.toThrow()
  expect(() => state.setActor('daniel')).toThrow('Unknown mock actor')
})
