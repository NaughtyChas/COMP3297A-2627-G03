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

  // Vite preview redirects / to its build base; source and Docker serve /.
  for (const path of ['/', './smoke/deep-link']) {
    const url = path === '/' ? path : new URL(path, page.url()).href
    const response = await page.goto(url)
    expect(response.status()).toBe(200)
    await expect(page.locator('[data-app-ready]')).toBeVisible()
    await expect(page.getByRole('status')).toHaveText('Backend and database connected.')
    const health = await page.evaluate(async () => {
      const response = await fetch('/api/health/')
      return { status: response.status, type: response.headers.get('content-type'), body: await response.json() }
    })
    expect(health.status).toBe(200)
    expect(health.type).toContain('application/json')
    expect(health.body).toEqual({ data: { status: 'ok' } })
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
