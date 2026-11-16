import { matchRequest } from './contract.js'

const successful = scenario => scenario.response.status >= 200 && scenario.response.status < 300

export function findScenario(catalogue, endpoint, name) {
  if (name?.startsWith('common:')) return catalogue.commonErrors?.scenarios[name.slice(7)]
  return endpoint.scenarios[name] ?? Object.values(endpoint.scenarios)
    .find(scenario => scenario.response.body?.error?.code === name)
}

export function missingExample(endpointKey, actor, detail = '') {
  return {
    status: 501,
    headers: { 'Cache-Control': 'no-store' },
    body: { error: {
      code: 'mock_missing_example',
      message: `Mock only: the contract has no example for ${endpointKey} as ${actor}.${detail} Add a contract example or choose a scenario override.`,
      fields: {},
    } },
  }
}

function matchesQuery(expected = {}, actual) {
  // Compare complete query strings, preserving repeated values and ignoring key order.
  const keys = [...new Set([...Object.keys(expected), ...actual.keys()])]
  return keys.every(key => {
    const values = Object.hasOwn(expected, key) ? [expected[key]].flat().map(String) : []
    const received = actual.getAll(key)
    return values.length === received.length && values.every((value, index) => value === received[index])
  })
}

/** Pure replay selection. Writes deliberately do not simulate validation or mutate reads. */
export function selectScenario(catalogue, request, state) {
  const match = matchRequest(catalogue, request.method, request.url)
  if (!match) {
    const routed = catalogue.endpoints.some(endpoint =>
      matchRequest({ endpoints: [endpoint] }, endpoint.method, request.url))
    const name = routed ? 'method_not_allowed' : 'not_found'
    return { name, response: catalogue.commonErrors.scenarios[name].response }
  }
  const { endpoint, params, query } = match
  const actor = state.actor
  const entries = Object.entries(endpoint.scenarios)
  const result = (name, scenario) => ({ endpoint, name, response: endpoint.status === 'planned'
    ? { ...scenario.response, headers: { ...scenario.response.headers, 'Cache-Control': 'no-store' } }
    : scenario.response })
  const override = state.overrides?.[endpoint.key]
  if (override) {
    const scenario = findScenario(catalogue, endpoint, override)
    return scenario ? result(override, scenario) : {
      endpoint, response: missingExample(endpoint.key, actor, ` Unknown override: ${override}.`),
    }
  }
  const deniedCode = actor === 'anonymous' && endpoint.access !== 'public'
    ? 'not_authenticated'
    : actor !== 'kevin' && endpoint.access === 'approver' ? 'permission_denied' : null
  if (deniedCode) {
    const denied = entries.find(([, scenario]) => scenario.response.body?.error?.code === deniedCode)
    if (denied) return result(...denied)
  }
  // Setup and planned scenarios are replayed only when chosen as an override.
  const success = entries.find(([, scenario]) => !scenario.setup && scenario.status !== 'planned'
    && successful(scenario)
    && (scenario.as === actor || (endpoint.access === 'public' && !scenario.as))
    && Object.entries(scenario.params ?? {}).every(([key, value]) => params[key] === String(value))
    && matchesQuery(scenario.query, query))
  if (success) return result(...success)
  if (Object.keys(params).length) {
    const notFound = entries.find(([, scenario]) => !scenario.setup && scenario.response.status === 404)
    if (notFound) return result(...notFound)
  }
  return { endpoint, response: missingExample(endpoint.key, actor) }
}
