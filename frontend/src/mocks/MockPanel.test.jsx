import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

vi.mock('./state', () => ({
  actors: [
    { key: 'anonymous', label: 'Signed out', role: null },
    { key: 'kevin', label: 'Approver Kevin', role: 'APPROVER' },
    { key: 'alice', label: 'Staff Alice', role: 'STAFF' },
  ],
  getMockState: () => ({ actor: 'alice', overrides: { 'POST /leave-applications/': 'quota_exceeded' } }),
  setActor: vi.fn(),
  setOverride: vi.fn(),
  resetMockState: vi.fn(),
  subscribe: vi.fn(() => () => {}),
  listEndpoints: () => [
    {
      key: 'GET /leave-applications/', method: 'GET', path: '/leave-applications/', status: 'planned',
      scenarios: [{ name: 'empty', status: 200 }],
    },
    {
      key: 'POST /leave-applications/', method: 'POST', path: '/leave-applications/', status: 'planned',
      scenarios: [{ name: 'created', status: 201 }, { name: 'quota_exceeded', status: 422 }],
    },
    {
      key: 'GET /auth/me/', method: 'GET', path: '/auth/me/', status: 'implemented',
      scenarios: [{ name: 'staff', status: 200, as: 'alice' }],
    },
  ],
}))

const { default: MockPanel, groupEndpoints } = await import('./MockPanel')
const queryClient = { invalidateQueries: vi.fn() }

describe('MockPanel', () => {
  it('starts as a collapsed pill that shows the number of active overrides', () => {
    const html = renderToStaticMarkup(<MockPanel queryClient={queryClient} />)
    expect(html).toContain('Mock data')
    expect(html).toContain('aria-expanded="false"')
    expect(html).toContain('1 active overrides')
    expect(html).not.toContain('Who you are')
  })

  it('opens to the actor select, endpoints grouped by path, reset and the note', () => {
    const html = renderToStaticMarkup(<MockPanel queryClient={queryClient} defaultOpen />)
    expect(html).toContain('aria-expanded="true"')
    expect(html).toContain('Who you are')
    expect(html).toContain('Staff Alice')
    expect(html).toContain('Search endpoints')
    expect(html).toContain('Reset all')
    expect(html).toContain('Scenario for GET /leave-applications/')
    expect(html).toContain('Scenario for POST /leave-applications/')
    expect(html.match(/class="mock-panel__path"/g)).toHaveLength(2)
    expect(html).toContain('quota_exceeded')
    expect(html).toContain('Responses come from Agents/contract. Saving does not change later reads.')
  })
})

describe('groupEndpoints', () => {
  const endpoints = [
    { key: 'GET /a/', path: '/a/', scenarios: [{ name: 'ok' }] },
    { key: 'POST /a/', path: '/a/', scenarios: [{ name: 'quota_exceeded' }] },
    { key: 'GET /b/', path: '/b/', scenarios: [{ name: 'ok' }] },
  ]

  it('groups by path and keeps the original order', () => {
    expect(groupEndpoints(endpoints).map(group => [group.path, group.items.length])).toEqual([['/a/', 2], ['/b/', 1]])
  })

  it('matches every typed word against the endpoint key and scenario names', () => {
    expect(groupEndpoints(endpoints, 'post quota').map(group => group.items.map(item => item.key))).toEqual([['POST /a/']])
    expect(groupEndpoints(endpoints, '  /B/ ').map(group => group.path)).toEqual(['/b/'])
    expect(groupEndpoints(endpoints, 'missing')).toEqual([])
  })
})
