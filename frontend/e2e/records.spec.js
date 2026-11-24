import { expect, test } from '@playwright/test'

import { useContract as replayContract } from './contract.js'

// The contract has examples for 10 Nov, so that is "today" unless a test says otherwise.
async function openRecords(page, options = {}) {
  await replayContract(page, { actor: 'kevin', today: '2026-11-10', ...options })
  await page.goto('/')
  await page.evaluate(() => {
    window.history.pushState({}, '', '/records')
    window.dispatchEvent(new PopStateEvent('popstate'))
  })
  await expect(page.getByRole('heading', { name: 'Leave records', exact: true })).toBeVisible()
}

async function chooseDate(page, date) {
  await page.getByLabel('Date', { exact: true }).fill(date)
}

const dayButton = (page, name) => page.getByRole('group', { name: 'Choose a day this week' }).getByRole('button', { name })

test.afterEach(async ({ page }) => {
  expect(await page.pageErrors()).toEqual([])
})

test('today opens at once and renders every status returned by the contract', async ({ page }) => {
  await openRecords(page)
  await expect(page.getByRole('heading', { name: 'Tuesday, 10 November 2026' })).toBeVisible()
  await expect(page.locator('.rec-list > li')).toHaveCount(3)
  await expect(page.getByText('Alice Chan', { exact: true })).toHaveCount(2)
  await expect(page.getByText('Chloe Lee', { exact: true })).toBeVisible()
  await expect(page.locator('[data-status="PENDING"]')).toBeVisible()
  await expect(page.locator('[data-status="APPROVED"]')).toBeVisible()
  await expect(page.locator('[data-status="CANCELLED"]')).toBeVisible()
  await expect(page.getByText('Medical procedure.')).toBeVisible()
  await expect(page.getByText('Approver: Approved.')).toBeVisible()
})

test('approved leave counts as away and pending leave is counted apart', async ({ page }) => {
  await openRecords(page)
  await expect(page.getByText('1 person away · 1 pending · 3 records')).toBeVisible()
  await expect(dayButton(page, /10 November 2026, today, 1 away/)).toHaveAttribute('aria-pressed', 'true')
})

test('v1.1 records count Auto-approved leave as away and show Special leave', async ({ page }) => {
  await openRecords(page, { today: '2026-11-09', overrides: { 'GET /staff-leave/': 'auto_approved_cancellable' } })
  await expect(page.locator('[data-status="AUTO_APPROVED"]')).toContainText('Auto-approved')
  await expect(page.getByText('Special', { exact: true })).toBeVisible()
  await expect(page.getByText('1 person away · 1 pending · 2 records')).toBeVisible()
})

test('a second date replaces the list with an explicit empty result', async ({ page }) => {
  await openRecords(page)
  await chooseDate(page, '2026-11-16')
  await expect(page.locator('[data-status="REJECTED"]')).toBeVisible()
  await expect(page.locator('[data-status="PENDING"]')).toBeVisible()
  await chooseDate(page, '2026-11-30')
  await expect(page.getByText('No leave records', { exact: true })).toBeVisible()
  await expect(page.getByText('No staff leave is recorded for 30 Nov 2026.', { exact: true })).toBeVisible()
  await expect(page.locator('.rec-list')).toHaveCount(0)
})

test('a year being typed stays in the box and is not looked up until it is finished', async ({ page }) => {
  const reads = []
  await openRecords(page)
  await page.route(/\/api\/staff-leave\/\?date=/, route => {
    reads.push(new URL(route.request().url()).searchParams.get('date'))
    return route.fulfill({ json: { data: { date: reads.at(-1), items: [] } } })
  })
  const input = page.getByLabel('Date', { exact: true })
  // Chromium orders the date segments by the machine's region, so this sends what each key would.
  const typed = value => input.evaluate((node, next) => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(node, next)
    node.dispatchEvent(new Event('input', { bubbles: true }))
  }, value)
  for (const partial of ['0002-11-10', '0020-11-10', '0202-11-10']) {
    await typed(partial)
    await expect(input).toHaveValue(partial)
  }
  expect(reads).toEqual([])
  await expect(page.getByRole('heading', { name: 'Tuesday, 10 November 2026' })).toBeVisible()

  await typed('2025-11-10')
  await expect(page.getByRole('heading', { name: 'Monday, 10 November 2025' })).toBeVisible()

  await input.focus()
  await typed('0020-11-10')
  await input.blur()
  await expect(input).toHaveValue('2025-11-10')
})

test('the week strip and arrows move between days and weeks', async ({ page }) => {
  await openRecords(page)
  await expect(page.getByRole('heading', { name: '9–15 Nov 2026' })).toBeVisible()
  await page.getByRole('button', { name: 'Next week', exact: true }).click()
  await expect(page.getByRole('heading', { name: '16–22 Nov 2026' })).toBeVisible()
  await dayButton(page, /16 November 2026/).click()
  await expect(page.locator('[data-status="REJECTED"]')).toBeVisible()
  await page.getByRole('button', { name: 'Today', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Tuesday, 10 November 2026' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Today', exact: true })).toBeDisabled()
})

test('a record opens read-only in the shared dialog', async ({ page }) => {
  await openRecords(page)
  await page.locator('.rec-list > li').filter({ hasText: 'Chloe Lee' }).getByRole('button', { name: /Chloe Lee/ }).click()
  const dialog = page.getByRole('dialog', { name: 'Request #111', exact: true })
  await expect(dialog).toContainText('Medical procedure.')
  await expect(dialog).toContainText('Finance')
  await expect(dialog.getByRole('button', { name: 'Approve' })).toHaveCount(0)
})

test('request errors offer retry', async ({ page }) => {
  await openRecords(page, { overrides: { 'GET /staff-leave/': 'common:database_busy' } })
  await expect(page.getByText('Leave records could not be loaded', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Try again', exact: true })).toBeVisible()
})

test('staff never fetches approver records', async ({ page }) => {
  let staffLeaveRequests = 0
  page.on('request', request => {
    if (new URL(request.url()).pathname === '/api/staff-leave/') staffLeaveRequests += 1
  })
  await replayContract(page, { actor: 'alice' })
  await page.goto('/')
  await page.evaluate(() => {
    window.history.pushState({}, '', '/records')
    window.dispatchEvent(new PopStateEvent('popstate'))
  })
  await expect(page.getByText('Leave records are for the Approver', { exact: true })).toBeVisible()
  expect(staffLeaveRequests).toBe(0)
})

test('records remain readable at mobile width', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await openRecords(page)
  await expect(page.locator('.rec-list > li')).toHaveCount(3)
  const bodyWidth = await page.evaluate(() => document.documentElement.scrollWidth)
  expect(bodyWidth).toBeLessThanOrEqual(390)
})
