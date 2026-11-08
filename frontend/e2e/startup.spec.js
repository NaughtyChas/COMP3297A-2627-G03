import { expect, test } from '@playwright/test'

test('the built app and a deep link reach Django and SQLite', async ({ page, baseURL }) => {
  const pageErrors = []
  const failedAssets = []
  const isAppAsset = request =>
    new URL(request.url()).origin === new URL(baseURL).origin &&
    ['script', 'stylesheet'].includes(request.resourceType())

  page.on('pageerror', error => pageErrors.push(error.message))
  page.on('requestfailed', request => {
    if (isAppAsset(request)) failedAssets.push(request.url())
  })
  page.on('response', response => {
    if (isAppAsset(response.request()) && response.status() >= 400) {
      failedAssets.push(`${response.status()} ${response.url()}`)
    }
  })

  // Keep the server's entry base for direct deep links in preview and deployment.
  let entryURL
  for (const path of ['/', './profile']) {
    const sessionResponse = page.waitForResponse(response =>
      new URL(response.url()).pathname === '/api/auth/me/',
    )
    const response = await page.goto(path === '/' ? path : new URL(path, entryURL).href)
    entryURL = response.url()
    expect(response.status()).toBe(200)
    await expect(page.locator('[data-app-ready]')).toBeVisible()
    const session = await sessionResponse
    expect(session.status()).toBe(403)
    expect((await session.json()).error.code).toBe('not_authenticated')
    await expect(page.getByRole('heading', { name: 'Sign in to LeaveFlowSE', exact: true })).toBeVisible()
    await expect(page.getByRole('textbox', { name: 'Company email' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Unable to check your session' })).toHaveCount(0)
    const health = await page.evaluate(async () => {
      const response = await fetch('/api/health/')
      return { status: response.status, type: response.headers.get('content-type'), body: await response.json() }
    })
    expect(health.status).toBe(200)
    expect(health.type).toContain('application/json')
    expect(health.body).toEqual({ data: { status: 'ok' } })
    expect(await page.evaluate(() => [localStorage.length, sessionStorage.length])).toEqual([0, 0])
  }
  expect(pageErrors).toEqual([])
  expect(failedAssets).toEqual([])
})

test('unknown API paths keep the JSON error contract', async ({ request }) => {
  const response = await request.get('/api/smoke-not-found/')
  expect(response.status()).toBe(404)
  expect(response.headers()['content-type']).toContain('application/json')
  expect(await response.json()).toEqual({
    error: {
      code: 'not_found',
      message: 'The requested API endpoint does not exist.',
      fields: {},
    },
  })
})
