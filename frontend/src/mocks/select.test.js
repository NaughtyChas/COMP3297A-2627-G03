import { readFileSync, readdirSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { createContract, getActorAccounts, matchRequest } from './contract.js'
import { selectScenario } from './select.js'
import { resolveMockRequest } from './reply.js'

const directory = new URL('../../../Agents/contract/', import.meta.url)
const catalogue = createContract(readdirSync(directory).filter(name => name.endsWith('.json'))
  .map(name => JSON.parse(readFileSync(new URL(name, directory), 'utf8'))))
const request = (url, method = 'GET', body) => ({ url, method, body })
const state = (actor = 'alice', overrides = {}) => ({ actor, overrides })
const select = (url, actor = 'alice', method = 'GET', overrides = {}) =>
  selectScenario(catalogue, request(url, method), state(actor, overrides))

describe('contract selection', () => {
  it('loads all endpoint files and the separate shared errors', () => {
    expect(catalogue.endpoints).toHaveLength(18)
    expect(Object.keys(catalogue.commonErrors.scenarios)).toHaveLength(7)
    expect(matchRequest(catalogue, 'PATCH', 'http://localhost/api/accounts/2/?test=1'))
      .toMatchObject({ endpoint: { key: 'PATCH /accounts/{id}/' }, params: { id: '2' } })
    expect(matchRequest(catalogue, 'GET', '/accounts/2/extra/')).toBeNull()
  })

  it('lets overrides win over permissions, actor, path params and query', () => {
    const chosen = select('/api/leave-applications/999/', 'anonymous', 'PATCH', {
      'PATCH /leave-applications/{id}/': 'extended',
    })
    expect(chosen.name).toBe('extended')
    expect(chosen.response.status).toBe(200)
    expect(select('/api/staff-leave/?date=unknown', 'alice', 'GET', {
      'GET /staff-leave/': 'no_matches',
    }).response.body.data.items).toEqual([])
  })

  it('applies anonymous and staff permission errors before looking up records', () => {
    expect(select('/accounts/999/', 'anonymous').response.body.error.code).toBe('not_authenticated')
    for (const actor of ['alice', 'brian', 'chloe']) {
      expect(select('/accounts/999/', actor).response.body.error.code).toBe('permission_denied')
    }
    expect(select('/accounts/999/', 'kevin').response.status).toBe(404)
  })

  it('chooses the first matching 2xx example by actor and path parameters', () => {
    expect(select('/dashboard/', 'brian').name).toBe('brian_dashboard')
    expect(select('/accounts/1/', 'kevin').name).toBe('own_account')
    expect(select('/leave-applications/102/').name).toBe('record_102')
    expect(select('/leave-applications/', 'alice', 'POST').name).toBe('created')
    expect(select('/health/', 'anonymous').name).toBe('ready')
  })

  it('matches complete query values, including repeated parameters', () => {
    expect(select('/staff-leave/?date=2026-11-30', 'kevin').name).toBe('no_matches')
    expect(select('/staff-leave/?date=2026-11-10', 'kevin').name).toBe('matching_all_statuses')
    expect(select('/leave-applications/?status=APPROVED&applicant=3').name).toBe('unknown_filters_do_not_widen_scope')
    expect(select('/staff-leave/?date=2026-11-10&date=2026-11-16', 'kevin').response.status).toBe(501)
    expect(select('/staff-leave/', 'kevin').response.status).toBe(501)
  })

  it('accepts an actor-independent public success when as is absent', () => {
    const health = structuredClone(catalogue.endpoints.find(endpoint => endpoint.path === '/health/'))
    delete health.scenarios.ready.as
    expect(selectScenario({ ...catalogue, endpoints: [health] }, request('/health/'), state('kevin')).name).toBe('ready')
  })

  it('never defaults to setup scenarios and can explicitly replay each of them', () => {
    for (const endpoint of catalogue.endpoints) {
      for (const [name, scenario] of Object.entries(endpoint.scenarios)) {
        if (!scenario.setup) continue
        const path = endpoint.path.replace(/\{(\w+)\}/g, (_, key) => scenario.params?.[key] ?? '1')
        const baseline = select(path, scenario.as, endpoint.method)
        expect(baseline.name).not.toBe(name)
        expect(select(path, scenario.as, endpoint.method, { [endpoint.key]: name }).response).toEqual(scenario.response)
      }
    }
    expect(select('/leave-applications/', 'daniel').response.status).toBe(501)
  })

  it('never defaults to planned scenarios and can explicitly replay each of them', () => {
    let planned = 0
    for (const endpoint of catalogue.endpoints) {
      for (const [name, scenario] of Object.entries(endpoint.scenarios)) {
        if (scenario.status !== 'planned') continue
        planned += 1
        const path = endpoint.path.replace(/\{(\w+)\}/g, (_, key) => scenario.params?.[key] ?? '1')
        const query = scenario.query ? `?${new URLSearchParams(scenario.query)}` : ''
        expect(select(path + query, scenario.as, endpoint.method).name).not.toBe(name)
        expect(select(path, scenario.as, endpoint.method, { [endpoint.key]: name }).response).toEqual(scenario.response)
      }
    }
    expect(planned).toBeGreaterThan(0)
  })

  it('returns the endpoint 404 for an ID without a matching success', () => {
    expect(select('/leave-applications/999/').name).toBe('missing_record')
    expect(select('/accounts/3/', 'kevin').name).toBe('missing_record')
  })

  it('makes missing examples and unknown overrides explicit without modifying input', () => {
    const input = state('kevin')
    const result = selectScenario(catalogue, request('/leave-applications/', 'POST'), input)
    expect(result.response).toMatchObject({ status: 501, body: { error: { code: 'mock_missing_example', fields: {} } } })
    expect(result.response.body.error.message).toContain('POST /leave-applications/')
    expect(result.response.body.error.message).toContain('kevin')
    expect(input).toEqual(state('kevin'))
    expect(select('/dashboard/', 'alice', 'GET', { 'GET /dashboard/': 'typo' }).response.status).toBe(501)
  })

  it('replays common failures and preserves headers', () => {
    expect(select('/dashboard/', 'alice', 'GET', { 'GET /dashboard/': 'common:database_busy' }).response.status).toBe(503)
    expect(select('/auth/login/', 'anonymous', 'POST', { 'POST /auth/login/': 'attempt_limit' }).response.headers)
      .toEqual({ 'Retry-After': '60' })
    expect(select('/unknown/').response.status).toBe(404)
    expect(select('/health/', 'anonymous', 'DELETE').response.status).toBe(405)
  })
})

describe('session replay shared by MSW and Playwright', () => {
  it('serves each actor from the contract and a public CSRF token', () => {
    for (const [actor, account] of Object.entries(getActorAccounts(catalogue))) {
      expect(resolveMockRequest(catalogue, request('/auth/me/'), state(actor)).response.body.data).toEqual(account)
      expect(resolveMockRequest(catalogue, request('/csrf/'), state(actor)).response.body.data.csrf_token).toBeTruthy()
      expect(resolveMockRequest(catalogue, request('/health/'), state(actor)).response.status).toBe(200)
    }
  })

  it('signs in by normalized email, rejects wrong credentials, and signs out', () => {
    for (const [actor, account] of Object.entries(getActorAccounts(catalogue))) {
      const login = resolveMockRequest(catalogue, request('/auth/login/', 'POST', {
        email: ` ${account.email.toUpperCase()} `, password: 'Cedar!River9-Lantern',
      }), state('anonymous'))
      expect(login.nextActor).toBe(actor)
      expect(login.response.body.data).toEqual(account)
      const logout = resolveMockRequest(catalogue, request('/auth/logout/', 'POST'), state(actor))
      expect(logout).toMatchObject({ nextActor: 'anonymous', response: { status: 204 } })
      expect(logout.response.body).toBeUndefined()
    }
    const bad = resolveMockRequest(catalogue, request('/auth/login/', 'POST', {
      email: 'alice.chan@example.com', password: 'wrong',
    }), state('anonymous'))
    expect(bad.response.body.error.code).toBe('invalid_credentials')
    expect(bad.nextActor).toBeUndefined()
    expect(resolveMockRequest(catalogue, request('/auth/logout/', 'POST'), state('alice', {
      'POST /auth/logout/': 'csrf_missing_or_stale',
    })).nextActor).toBeUndefined()
  })

  it('can force login failure by its contract error code', () => {
    const result = resolveMockRequest(catalogue, request('/auth/login/', 'POST'), state('anonymous', {
      'POST /auth/login/': 'invalid_credentials',
    }))
    expect(result.response.body.error.code).toBe('invalid_credentials')
    expect(result.nextActor).toBeUndefined()
  })

  it('replays mutations without changing later reads', () => {
    const before = select('/leave-applications/')
    select('/leave-applications/101/cancel/', 'alice', 'POST')
    expect(select('/leave-applications/')).toEqual(before)
  })
})
