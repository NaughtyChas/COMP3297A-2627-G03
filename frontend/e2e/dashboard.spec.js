import { expect, test } from '@playwright/test'
import { useContract } from './contract.js'

const tile = (page, name) => page.getByRole('region', { name, exact: true })

test('Staff sees their contracted totals on the dashboard at mobile width', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ colorScheme: 'dark' })
  await useContract(page, { actor: 'alice' })
  await page.goto('/')

  await expect(page).toHaveURL(/\/dashboard$/)
  await expect(page.getByRole('heading', { name: 'Overview', exact: true })).toBeVisible()
  await expect(tile(page, 'Annual leave')).toContainText(/7\s*of 12 days left/)
  await expect(tile(page, 'Sick leave')).toContainText(/2\s*of 14 days taken/)
  await expect(page.getByText('Requests to review')).toHaveCount(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  expect(await page.pageErrors()).toEqual([])
})

test('The annual tile splits the reserved days into approved and pending', async ({ page }) => {
  await useContract(page, { actor: 'alice' })
  await page.goto('/')
  await expect(tile(page, 'Annual leave')).toContainText('2 approved')
  await expect(tile(page, 'Annual leave')).toContainText('3 pending')
  await expect(tile(page, 'Annual leave')).toContainText('7 left')
})

test('Approver sees the company Pending count, the queue and their own leave totals', async ({ page }) => {
  await useContract(page, { actor: 'kevin' })
  await page.goto('/')

  await expect(page.getByText('4 requests need your decision.')).toBeVisible()
  await expect(tile(page, 'Annual leave')).toContainText(/11\s*of 12 days left/)
  const review = tile(page, /^Requests to review/)
  await expect(review.getByRole('listitem')).toHaveCount(4)
  await expect(page.getByRole('link', { name: /^Approvals/ })).toContainText('4')
  await review.getByRole('link', { name: /Brian Wong/ }).click()
  await expect(page).toHaveURL(/\/approvals$/)
  await expect(page.getByRole('dialog', { name: 'Request #107', exact: true })).toBeVisible()
  expect(await page.pageErrors()).toEqual([])
})

test('Overview lists recent requests with their status and links to all of them', async ({ page }) => {
  await useContract(page, { actor: 'alice' })
  await page.goto('/')

  const recent = tile(page, 'Recent requests')
  const rows = recent.getByRole('listitem')
  await expect(rows).toHaveCount(5)
  await expect(recent).toContainText('Latest 5 of 7')
  await expect(rows.first()).toContainText('Sick leave')
  await expect(rows.first()).toContainText('24–26 Oct 2026 · 3 days')
  await expect(rows.first()).toContainText('Pending')
  await recent.getByRole('link', { name: 'All requests' }).click()
  await expect(page).toHaveURL(/\/requests$/)
  await expect(page.getByRole('heading', { name: 'My leave', exact: true })).toBeVisible()
  expect(await page.pageErrors()).toEqual([])
})

test('Coming up holds own active leave that has not ended, soonest first', async ({ page }) => {
  await useContract(page, { actor: 'alice' })
  await page.goto('/')

  const rows = tile(page, 'Coming up').getByRole('listitem')
  await expect(rows).toHaveCount(4)
  await expect(rows.first()).toContainText('1–3 Nov 2026')
  await expect(rows.first()).toContainText('Ongoing')
  await expect(rows.nth(1)).toContainText('10–12 Nov 2026')
  await expect(page.getByText('Your next leave: sick leave, 1–3 Nov 2026.')).toBeVisible()
})

test('a new account sees an explanation instead of an empty list', async ({ page }) => {
  await useContract(page, { actor: 'alice', overrides: { 'GET /leave-applications/': 'new_account_empty' } })
  await page.goto('/')

  const recent = tile(page, 'Recent requests')
  await expect(recent).toContainText('No requests yet')
  await expect(recent.getByRole('listitem')).toHaveCount(0)
  await expect(recent.getByRole('link', { name: 'All requests' })).toBeVisible()
  await expect(tile(page, 'Coming up')).toContainText('Nothing coming up')
})

test('a failed history read can be retried while the totals stay', async ({ page }) => {
  await useContract(page, { actor: 'alice' })
  let fail = true
  await page.route('**/api/leave-applications/', route => fail
    ? route.fulfill({ status: 503, json: { error: { code: 'unavailable', message: 'Unavailable', fields: {} } } })
    : route.fallback())
  await page.goto('/')

  const recent = tile(page, 'Recent requests')
  await expect(recent.getByRole('alert')).toContainText('Leave history unavailable')
  await expect(tile(page, 'Annual leave')).toContainText(/7\s*of 12 days left/)
  // Without the history the split is unknown, so the tile does not claim one.
  await expect(tile(page, 'Annual leave')).toContainText('5 approved or pending')
  await expect(tile(page, 'Annual leave')).not.toContainText('0 pending')
  fail = false
  await recent.getByRole('button', { name: 'Try again' }).click()
  await expect(recent.getByRole('listitem')).toHaveCount(5)
  await expect(tile(page, 'Annual leave')).toContainText('2 approved')
})

test('a failed queue read on the Overview can be retried and leaves the totals alone', async ({ page }) => {
  await useContract(page, { actor: 'kevin' })
  let fail = true
  await page.route('**/api/approvals/', route => fail
    ? route.fulfill({ status: 503, json: { error: { code: 'unavailable', message: 'Unavailable', fields: {} } } })
    : route.fallback())
  await page.goto('/')

  const review = tile(page, /^Requests to review/)
  await expect(review.getByRole('alert')).toContainText('Requests unavailable')
  await expect(tile(page, 'Annual leave')).toContainText(/11\s*of 12 days left/)
  fail = false
  await review.getByRole('button', { name: 'Try again' }).click()
  await expect(review.getByRole('listitem')).toHaveCount(4)
})

test('a failed dashboard read can be retried without showing invented totals', async ({ page }) => {
  await useContract(page, { actor: 'alice' })
  let fail = true
  await page.route('**/api/dashboard/', route => fail
    ? route.fulfill({ status: 503, json: { error: { code: 'unavailable', message: 'Unavailable', fields: {} } } })
    : route.fallback())
  await page.goto('/')

  await expect(page.getByRole('alert')).toContainText('Leave summary unavailable')
  await expect(page.locator('.ov-figure')).toHaveCount(0)
  fail = false
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(tile(page, 'Annual leave')).toContainText(/7\s*of 12 days left/)
  expect(await page.pageErrors()).toEqual([])
})

test('refresh keeps totals visible, blocks duplicate clicks and reads updated server values', async ({ page }) => {
  await useContract(page, { actor: 'alice' })
  await page.goto('/')
  const annual = tile(page, 'Annual leave')
  await expect(annual).toContainText(/7\s*of 12 days left/)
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
    await expect(annual).toContainText(/7\s*of 12 days left/)
  } finally {
    release()
  }
  await expect(annual).toContainText(/10\s*of 12 days left/)
  await expect(refresh).toBeEnabled()
})
