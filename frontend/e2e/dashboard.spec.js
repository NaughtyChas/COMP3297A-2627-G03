import { expect, test } from '@playwright/test'
import { useContract } from './contract.js'

test('Staff sees their contracted totals on the dashboard at mobile width', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ colorScheme: 'dark' })
  await useContract(page, { actor: 'alice' })
  await page.goto('/')

  await expect(page).toHaveURL(/\/dashboard$/)
  await expect(page.getByRole('heading', { name: 'Overview', exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Annual leave remaining' })).toBeVisible()
  await expect(page.locator('.dashboard-card').filter({ hasText: 'Annual leave remaining' }).locator('.dashboard-value')).toContainText(/7\s*days/)
  await expect(page.locator('.dashboard-card').filter({ hasText: 'Sick days taken' }).locator('.dashboard-value')).toContainText(/2\s*days/)
  await expect(page.getByText('Pending applications')).toHaveCount(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  expect(await page.pageErrors()).toEqual([])
})

test('Approver sees the company Pending count and their own leave totals', async ({ page }) => {
  await useContract(page, { actor: 'kevin' })
  await page.goto('/')

  await expect(page.locator('.dashboard-card')).toHaveCount(4)
  await expect(page.locator('.dashboard-card').filter({ hasText: 'Annual leave remaining' }).locator('.dashboard-value')).toContainText(/11\s*days/)
  await expect(page.locator('.dashboard-card').filter({ hasText: 'Pending applications' }).locator('.dashboard-value')).toContainText(/4\s*requests/)
  expect(await page.pageErrors()).toEqual([])
})

test('a failed dashboard read can be retried without showing invented totals', async ({ page }) => {
  await useContract(page, { actor: 'alice' })
  let fail = true
  await page.route('**/api/dashboard/', route => fail
    ? route.fulfill({ status: 503, json: { error: { code: 'unavailable', message: 'Unavailable', fields: {} } } })
    : route.fallback())
  await page.goto('/')

  await expect(page.getByRole('alert')).toContainText('Leave summary unavailable')
  await expect(page.locator('.dashboard-value')).toHaveCount(0)
  fail = false
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.locator('.dashboard-card').filter({ hasText: 'Annual leave remaining' }).locator('.dashboard-value')).toContainText(/7\s*days/)
  expect(await page.pageErrors()).toEqual([])
})

test('refresh keeps totals visible, blocks duplicate clicks and reads updated server values', async ({ page }) => {
  await useContract(page, { actor: 'alice' })
  await page.goto('/')
  const remaining = page.locator('.dashboard-card[data-tone="remaining"] .dashboard-value')
  await expect(remaining).toContainText(/7\s*days/)
  let release
  const responseReady = new Promise(resolve => { release = resolve })
  await page.route('**/api/dashboard/', async route => {
    await responseReady
    await route.fulfill({ json: { data: {
      business_date: '2026-11-02', year: 2026,
      annual_leave_quota: 12, annual_leave_balance: 10, sick_days_taken: 2,
    } } })
  })
  const refresh = page.getByRole('button', { name: 'Refresh', exact: true })
  try {
    await refresh.click()
    await expect(refresh).toBeDisabled()
    await expect(page.getByRole('status')).toContainText('Updating')
    await expect(remaining).toContainText(/7\s*days/)
  } finally {
    release()
  }
  await expect(remaining).toContainText(/10\s*days/)
  await expect(refresh).toBeEnabled()
})
