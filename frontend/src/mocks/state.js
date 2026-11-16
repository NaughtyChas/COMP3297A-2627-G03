import { contract, getActorAccounts } from './contract.js'

export const storageKey = 'leaveflow.mock'
const accounts = getActorAccounts(contract)
export const actors = [
  { key: 'anonymous', label: 'Signed out', role: null },
  ...['kevin', 'alice', 'brian', 'chloe'].map(key => ({
    key, label: accounts[key]?.name ?? key, role: key === 'kevin' ? 'APPROVER' : 'STAFF',
  })),
]
const listeners = new Set()
const initial = () => ({ actor: 'anonymous', overrides: {} })
let state = initial()
try {
  const saved = JSON.parse(globalThis.sessionStorage?.getItem(storageKey) ?? 'null')
  if (saved && actors.some(actor => actor.key === saved.actor)) {
    state = { actor: saved.actor, overrides: Object.fromEntries(Object.entries(saved.overrides ?? {})
      .filter(([, value]) => typeof value === 'string')) }
  }
} catch {
  // Storage may be disabled or contain an obsolete development value.
}

export function getMockState() {
  return { actor: state.actor, overrides: { ...state.overrides } }
}

function publish() {
  try { globalThis.sessionStorage?.setItem(storageKey, JSON.stringify(state)) } catch { /* Keep the in-memory session usable. */ }
  for (const listener of listeners) listener(getMockState())
}

export function setActor(key) {
  if (!actors.some(actor => actor.key === key)) throw new Error(`Unknown mock actor: ${key}`)
  state = { ...state, actor: key }
  publish()
}

export function setOverride(endpointKey, scenarioName) {
  const overrides = { ...state.overrides }
  if (scenarioName === null) delete overrides[endpointKey]
  else overrides[endpointKey] = scenarioName
  state = { ...state, overrides }
  publish()
}

export function resetMockState() {
  state = initial()
  publish()
}

export function subscribe(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function listEndpoints() {
  return contract.endpoints.map(({ key, method, path, status, scenarios }) => ({
    key, method, path, status,
    scenarios: [
      ...Object.entries(scenarios).map(([name, scenario]) => ({
        name, status: scenario.response.status, as: scenario.as, planned: scenario.status === 'planned',
      })),
      ...Object.entries(contract.commonErrors.scenarios).map(([name, scenario]) => ({
        name: `common:${name}`, status: scenario.response.status, as: scenario.as,
      })),
    ],
  }))
}
