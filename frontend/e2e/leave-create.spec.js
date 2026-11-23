import process from 'node:process'
import { expect, test } from '@playwright/test'
import { contract, pickRange, useContract } from './contract.js'

const newPath = (process.env.E2E_TARGET || 'preview') === 'preview'
  ? '/static/requests/new' : '/requests/new'

const checks = page => page.getByRole('list', { name: 'Request checks' }).getByRole('listitem')
const check = (page, text) => checks(page).filter({ hasText: text })

test('Staff sees inclusive days and the saved Pending request from the API response', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await useContract(page, { actor: 'alice' })
  await page.goto(newPath)
  await expect(page.getByRole('heading', { name: 'New request' })).toBeVisible()
  await page.locator('.rq-type').filter({ hasText: 'Sick' }).click()
  await pickRange(page, '2027-02-01', '2027-02-03')
  await expect(page.getByRole('status')).toContainText('3 days')
  await page.getByRole('button', { name: 'Submit request' }).click()
  await expect(page.getByRole('heading', { name: 'Request submitted' })).toBeVisible()
  await expect(page.locator('[data-status="PENDING"]')).toBeVisible()
  await expect(page.getByText('Request ID')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  expect(await page.pageErrors()).toEqual([])
})

test('Special keeps the end-date boundary and clears type-specific errors on switching', async ({ page }) => {
  await useContract(page, { actor: 'alice' })
  await page.goto(newPath)
  await page.getByText('Special', { exact: true }).click()
  await pickRange(page, '2026-10-23', '2026-10-25')
  await page.getByRole('button', { name: 'Submit request' }).click()
  await expect(page.getByText('Special leave cannot end more than 7 days in the past.')).toBeVisible()
  await expect(page.getByText('A reason is required for Special leave.')).toBeVisible()
  await expect(page.locator('.rq-balance')).toHaveCount(0)
  await pickRange(page, '2026-10-23', '2026-10-26')
  await expect(check(page, 'Special leave ends')).toHaveAttribute('data-state', 'ok')
  await page.getByText('Sick', { exact: true }).click()
  await expect(page.getByText('A reason is required for Special leave.')).toHaveCount(0)
  await expect(page.locator('.rq-balance')).toContainText('Sick balance')
})

test('recovers a saved automatic Special request without a second submission', async ({ page }) => {
  const scenario = contract.endpoints.find(endpoint => endpoint.key === 'POST /leave-applications/')
    .scenarios.special_birthday_auto_approved
  const saved = scenario.response.body.data
  let writes = 0
  await useContract(page, { actor: 'alice' })
  await page.route('**/api/leave-applications/', route => {
    if (route.request().method() === 'POST') {
      expect(route.request().postDataJSON()).toEqual(scenario.request)
      writes += 1
      return route.abort()
    }
    return writes ? route.fulfill({ json: { data: { items: [saved] } } }) : route.fallback()
  })
  await page.goto(newPath)
  await page.getByText('Special', { exact: true }).click()
  await pickRange(page, saved.start_date, saved.end_date)
  await page.getByRole('textbox', { name: 'Reason' }).fill(saved.reason)
  await page.getByRole('button', { name: 'Submit request' }).click()
  await expect(page.getByRole('button', { name: 'Submit request' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Check request status' }).click()
  await expect(page.locator('[data-status="AUTO_APPROVED"]')).toBeVisible()
  expect(writes).toBe(1)
})

test('five days require a reason and a period cannot cross a year', async ({ page }) => {
  await useContract(page, { actor: 'alice' })
  await page.goto(newPath)
  await pickRange(page, '2027-03-01', '2027-03-05')
  await expect(page.getByRole('status')).toContainText('5 days')
  await expect(check(page, 'Reason for leave over 4 days')).toHaveAttribute('data-state', 'bad')
  await page.getByRole('button', { name: 'Submit request' }).click()
  await expect(page.getByText('A reason is required for leave longer than 4 days.')).toBeVisible()
  await page.locator('textarea[name="reason"]').fill('Family visit')
  await pickRange(page, '2026-12-30', '2027-01-02')
  await expect(check(page, 'Stays within one calendar year')).toHaveAttribute('data-state', 'bad')
  await page.getByRole('button', { name: 'Submit request' }).click()
  await expect(page.getByText('Leave cannot span two calendar years.')).toBeVisible()
})

test('live checks name an overlap and a short balance before anything is sent', async ({ page }) => {
  let posts = 0
  await useContract(page, { actor: 'alice' })
  await page.route('**/api/leave-applications/', route => {
    if (route.request().method() === 'POST') posts += 1
    return route.fallback()
  })
  await page.goto(newPath)
  await expect(page.locator('.rq-type').filter({ hasText: 'Annual' })).toContainText('7 days available')

  await pickRange(page, '2026-11-11', '2026-11-11')
  await expect(page.locator('.rq-summary')).toContainText('11 Nov 2026')
  await expect(check(page, 'No overlap')).toHaveAttribute('data-state', 'bad')
  await expect(check(page, 'No overlap')).toContainText('Clashes with annual leave, 10–12 Nov 2026')

  await pickRange(page, '2026-12-01', '2026-12-08')
  await expect(page.locator('.rq-balance')).toContainText('-1 left')
  await expect(check(page, 'Enough annual balance')).toContainText('8 days chosen, 7 available')
  expect(posts).toBe(0)
})

test('annual leave cannot start today, and sick leave can look back', async ({ page }) => {
  await useContract(page, { actor: 'alice' })
  await page.goto(newPath)
  await expect(page.getByRole('button', { name: /Monday, 2 November 2026/ })).toBeDisabled()
  await page.locator('.rq-type').filter({ hasText: 'Sick' }).click()
  await expect(page.getByRole('button', { name: /Monday, 2 November 2026/ })).toBeEnabled()
})

test('server business-rule errors appear without losing the draft', async ({ page }) => {
  await useContract(page, { actor: 'alice', overrides: { 'POST /leave-applications/': 'quota_exceeded' } })
  await page.goto(newPath)
  await pickRange(page, '2027-01-10', '2027-01-19')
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
    await pickRange(page, '2027-02-01', '2027-02-03')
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
  await pickRange(page, '2027-02-01', '2027-02-03')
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
  await pickRange(page, '2027-02-01', '2027-02-03')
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

test('leaving with a filled form asks first and keeps the draft on Keep editing', async ({ page }) => {
  await useContract(page, { actor: 'alice' })
  await page.goto(newPath)
  await page.locator('textarea[name="reason"]').fill('Draft')
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Keep editing' }).click()
  await expect(page.locator('textarea[name="reason"]')).toHaveValue('Draft')
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Discard' }).click()
  await expect(page).toHaveURL(/\/requests$/)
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
  const annual = page.getByRole('region', { name: 'Annual leave', exact: true })
  await expect(annual).toContainText(/7\s*of 12 days left/)
  await page.getByRole('link', { name: 'New request' }).click()
  await pickRange(page, '2027-02-01', '2027-02-03')
  await page.getByRole('button', { name: 'Submit request' }).click()
  await expect(page.getByRole('heading', { name: 'Request submitted' })).toBeVisible()
  await page.getByRole('link', { name: 'Back to overview' }).click()
  await expect(annual).toContainText(/5\s*of 12 days left/)
})
