import { readFileSync, readdirSync } from 'node:fs'
import { createContract } from '../src/mocks/contract.js'
import { resolveMockRequest } from '../src/mocks/reply.js'

const directory = new URL('../../Agents/contract/', import.meta.url)
export const contract = createContract(readdirSync(directory)
  .filter(name => name.endsWith('.json'))
  .map(name => JSON.parse(readFileSync(new URL(name, directory), 'utf8'))))

/**
 * Route every API request locally; no worker or backend is needed by these tests.
 * `today` fixes the browser's business date, because Records and the request form start from it.
 * The default matches the contract's own business date.
 */
export async function useContract(page, { actor = 'anonymous', overrides = {}, today = '2026-11-02' } = {}) {
  const state = { actor, overrides: { ...overrides } }
  await page.clock.setFixedTime(new Date(`${today}T10:00:00+08:00`))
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

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

/** Finds one day in the request calendar, paging by month until it is on screen. */
async function dayCell(page, iso) {
  const [year, month, day] = iso.split('-').map(Number)
  const cell = page.getByRole('button', { name: new RegExp(`(^|\\s)${day} ${MONTHS[month - 1]} ${year}`) })
  for (let attempt = 0; attempt < 48; attempt += 1) {
    if (await cell.count()) return cell
    const shown = await page.locator('.rq-cal__title').first().textContent()
    const [shownMonth, shownYear] = shown.trim().split(' ')
    const isLater = year * 12 + month > Number(shownYear) * 12 + MONTHS.indexOf(shownMonth) + 1
    await page.getByRole('button', { name: isLater ? 'Next month' : 'Previous month' }).click()
  }
  throw new Error(`The calendar never showed ${iso}.`)
}

/** Chooses leave dates the way a person does: click the first day, then the last. */
export async function pickRange(page, start, end) {
  await (await dayCell(page, start)).click()
  await (await dayCell(page, end)).click()
}
