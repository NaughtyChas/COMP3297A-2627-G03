import process from 'node:process'
import { expect, test } from '@playwright/test'
import { useContract } from './contract.js'

const newPath = (process.env.E2E_TARGET || 'preview') === 'preview'
  ? '/static/requests/new' : '/requests/new'

async function fillPeriod(page, start, end) {
  await page.locator('input[name="start_date"]').fill(start)
  await page.locator('input[name="end_date"]').fill(end)
}

test('Staff sees inclusive days and the saved Pending request from the API response', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await useContract(page, { actor: 'alice' })
  await page.goto(newPath)
  await expect(page.getByRole('heading', { name: 'New request' })).toBeVisible()
  await page.locator('.leave-form-type').filter({ hasText: 'Sick leave' }).locator('label').click()
  await fillPeriod(page, '2027-02-01', '2027-02-03')
  await expect(page.getByRole('status')).toContainText('3 calendar days')
  await page.getByRole('button', { name: 'Submit request' }).click()
  await expect(page.getByRole('heading', { name: 'Request submitted' })).toBeVisible()
  await expect(page.locator('[data-status="PENDING"]')).toBeVisible()
  await expect(page.getByText('Request ID')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  expect(await page.pageErrors()).toEqual([])
})

test('five days require a reason and a period cannot cross a year', async ({ page }) => {
  await useContract(page, { actor: 'alice' })
  await page.goto(newPath)
  await fillPeriod(page, '2027-03-01', '2027-03-05')
  await expect(page.getByRole('status')).toContainText('5 calendar days')
  await page.getByRole('button', { name: 'Submit request' }).click()
  await expect(page.getByText('A reason is required for leave longer than 4 days.')).toBeVisible()
  await page.locator('textarea[name="reason"]').fill('Family visit')
  await fillPeriod(page, '2026-12-30', '2027-01-02')
  await page.getByRole('button', { name: 'Submit request' }).click()
  await expect(page.getByText('Leave cannot span two calendar years.')).toBeVisible()
})

test('server business-rule errors appear without losing the draft', async ({ page }) => {
  await useContract(page, { actor: 'alice', overrides: { 'POST /leave-applications/': 'quota_exceeded' } })
  await page.goto(newPath)
  await fillPeriod(page, '2027-01-10', '2027-01-19')
  await page.locator('textarea[name="reason"]').fill('Family travel')
  await page.getByRole('button', { name: 'Submit request' }).click()
  await expect(page.getByRole('alert')).toContainText('exceeds your remaining leave balance')
  await expect(page.locator('textarea[name="reason"]')).toHaveValue('Family travel')
  await expect(page.getByRole('button', { name: 'Submit request' })).toBeEnabled()
})

for (const [status, code, message] of [
  [403, 'permission_denied', 'You cannot submit this request.'],
  [429, 'throttled', 'Please wait before trying again.'],
]) {
  test(`${status} is a definite refusal and keeps the form usable`, async ({ page }) => {
    await useContract(page, { actor: 'alice' })
    await page.route('**/api/leave-applications/', route => route.request().method() === 'POST'
      ? route.fulfill({ status, json: { error: { code, message, fields: {} } } })
      : route.fallback())
    await page.goto(newPath)
    await fillPeriod(page, '2027-02-01', '2027-02-03')
    await page.getByRole('button', { name: 'Submit request' }).click()
    await expect(page.getByRole('alert')).toContainText(message)
    await expect(page.getByRole('button', { name: 'Submit request' })).toBeEnabled()
    await expect(page.getByRole('button', { name: 'Check request status' })).toHaveCount(0)
  })
}

test('malformed success remains uncertain until the saved request is checked', async ({ page }) => {
  await useContract(page, { actor: 'alice' })
  await page.route('**/api/leave-applications/', route => route.request().method() === 'POST'
    ? route.fulfill({ status: 201, json: { data: {} } })
    : route.fallback())
  await page.goto(newPath)
  await fillPeriod(page, '2027-02-01', '2027-02-03')
  await page.getByRole('button', { name: 'Submit request' }).click()
  await expect(page.getByRole('alert')).toContainText('could not confirm')
  await expect(page.getByRole('button', { name: 'Check request status' })).toBeVisible()
})

test('uncertain write requires a history recheck before retry', async ({ page }) => {
  await useContract(page, { actor: 'alice' })
  let posts = 0
  await page.route('**/api/leave-applications/', route => {
    if (route.request().method() !== 'POST') return route.fallback()
    posts += 1
    return posts === 1
      ? route.fulfill({ status: 503, json: { error: { code: 'database_busy', message: 'Busy', fields: {} } } })
      : route.fallback()
  })
  await page.goto(newPath)
  await fillPeriod(page, '2027-02-01', '2027-02-03')
  await page.getByRole('button', { name: 'Submit request' }).click()
  await expect(page.getByRole('alert')).toContainText('could not confirm')
  await expect(page.getByRole('button', { name: 'Submit request' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Check request status' }).click()
  await expect(page.getByRole('alert')).toContainText('No matching active request')
  expect(posts).toBe(1)
  await page.getByRole('button', { name: 'Submit request' }).click()
  await expect(page.getByRole('heading', { name: 'Request submitted' })).toBeVisible()
  expect(posts).toBe(2)
})

test('successful submission invalidates the cached dashboard', async ({ page }) => {
  await useContract(page, { actor: 'alice' })
  let submitted = false
  await page.route('**/api/leave-applications/', route => {
    if (route.request().method() === 'POST') submitted = true
    return route.fallback()
  })
  await page.route('**/api/dashboard/', route => submitted
    ? route.fulfill({ json: { data: {
      business_date: '2026-11-02', year: 2026,
      annual_leave_quota: 12, annual_leave_balance: 5, sick_days_taken: 2,
    } } })
    : route.fallback())
  await page.goto('/')
  const remaining = page.locator('.dashboard-card[data-tone="remaining"] .dashboard-value')
  await expect(remaining).toContainText(/7\s*days/)
  await page.getByRole('link', { name: 'New request' }).click()
  await fillPeriod(page, '2027-02-01', '2027-02-03')
  await page.getByRole('button', { name: 'Submit request' }).click()
  await expect(page.getByRole('heading', { name: 'Request submitted' })).toBeVisible()
  await page.getByRole('link', { name: 'Back to overview' }).click()
  await expect(remaining).toContainText(/5\s*days/)
})
