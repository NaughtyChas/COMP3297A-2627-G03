import { readFileSync, readdirSync } from 'node:fs'
import { createContract } from '../src/mocks/contract.js'
import { resolveMockRequest } from '../src/mocks/reply.js'

const directory = new URL('../../Agents/contract/', import.meta.url)
export const contract = createContract(readdirSync(directory)
  .filter(name => name.endsWith('.json'))
  .map(name => JSON.parse(readFileSync(new URL(name, directory), 'utf8'))))

/** Route every API request locally; no worker or backend is needed by these tests. */
export async function useContract(page, { actor = 'anonymous', overrides = {} } = {}) {
  const state = { actor, overrides: { ...overrides } }
  await page.route(/^https?:\/\/[^/]+\/api(?:\/|$)/, async route => {
    const request = route.request()
    let body
    try { body = request.postDataJSON() } catch { /* Non-JSON requests have no replay body. */ }
    const { response, nextActor } = resolveMockRequest(contract, {
      method: request.method(), url: request.url(), body,
    }, state)
    if (nextActor !== undefined) state.actor = nextActor
    await route.fulfill({
      status: response.status,
      headers: response.headers,
      ...(response.body === undefined ? {} : { json: response.body }),
    })
  })
  return state
}
