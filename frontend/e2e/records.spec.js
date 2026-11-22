import { expect, test } from '@playwright/test'

import { contract, useContract as replayContract } from './contract.js'

const staffEndpoint = contract.endpoints.find(endpoint => endpoint.key === 'GET /staff-leave/')
const cancellableDay = staffEndpoint.scenarios.auto_approved_cancellable.response
const cancelEndpoint = contract.endpoints.find(endpoint => endpoint.key === 'POST /leave-applications/{id}/cancel/')
const approverCancel = cancelEndpoint.scenarios.approver_cancels_auto_approved.response

async function goToRecords(page) {
  await page.goto('/')
  await page.evaluate(() => {
    window.history.pushState({}, '', '/records')
    window.dispatchEvent(new PopStateEvent('popstate'))
  })
  await expect(page.getByRole('heading', { name: 'Leave records', exact: true })).toBeVisible()
}

// The contract has examples for 10 Nov, so that is "today" unless a test says otherwise.
async function openRecords(page, options = {}) {
  await replayContract(page, { actor: 'kevin', today: '2026-11-10', ...options })
  await goToRecords(page)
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

test('the Approver cancels only a record whose server capability allows it', async ({ page }) => {
  let cancelled = false
  let cancelWrites = 0
  const original = cancellableDay.body.data.items
  const started = {
    ...original[0], id: 204, start_date: '2026-11-02', end_date: '2026-11-02', can_cancel: false,
  }
  await replayContract(page, { actor: 'kevin', today: '2026-11-02' })
  await page.route('**/api/staff-leave/?date=*', route => {
    const date = new URL(route.request().url()).searchParams.get('date')
    const items = date === '2026-11-02' ? [started]
      : date === '2026-11-09' ? original.map(item => item.id === 201 && cancelled
        ? { ...item, ...approverCancel.body.data }
        : item) : []
    return route.fulfill({ status: 200, json: { data: { date, items } } })
  })
  await page.route(/\/api\/leave-applications\/201\/cancel\/$/, async route => {
    cancelWrites += 1
    await new Promise(resolve => setTimeout(resolve, 100))
    cancelled = true
    return route.fulfill({ status: approverCancel.status, headers: approverCancel.headers, json: approverCancel.body })
  })
  await goToRecords(page)

  await page.locator('.rec-list > li').filter({ hasText: 'Brian Wong' }).getByRole('button', { name: /Brian Wong/ }).click()
  await expect(page.getByRole('dialog', { name: 'Request #204' }).getByRole('button', { name: 'Cancel leave' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Close request details' }).click()
  await chooseDate(page, '2026-11-09')

  await page.locator('.rec-list > li').filter({ hasText: 'Alice Chan' }).getByRole('button', { name: /Alice Chan/ }).click()
  await expect(page.getByRole('dialog', { name: 'Request #205' }).getByRole('button', { name: 'Cancel leave' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Close request details' }).click()

  await page.locator('.rec-list > li').filter({ hasText: 'Brian Wong' }).getByRole('button', { name: /Brian Wong/ }).click()
  const details = page.getByRole('dialog', { name: 'Request #201' })
  await details.getByRole('button', { name: 'Cancel leave' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Cancel leave' }).click()
  await expect(details.getByRole('button', { name: 'Cancel leave' })).toBeDisabled()
  await expect(details.locator('[data-status="CANCELLED"]')).toBeVisible()
  await expect(details.getByRole('status')).toHaveText('Leave cancelled. Related views are updating.')
  expect(cancelWrites).toBe(1)
})

test('the same capability enables cancellation for Special leave', async ({ page }) => {
  const special = { ...cancellableDay.body.data.items[0], type: 'SPECIAL', reason: 'Birthday.' }
  await replayContract(page, { actor: 'kevin', today: '2026-11-02' })
  await page.route('**/api/staff-leave/?date=*', route => {
    const date = new URL(route.request().url()).searchParams.get('date')
    return route.fulfill({ status: 200, json: { data: { date, items: date === '2026-11-09' ? [special] : [] } } })
  })
  await goToRecords(page)
  await chooseDate(page, '2026-11-09')
  await page.getByRole('button', { name: /Brian Wong/ }).click()
  const details = page.getByRole('dialog', { name: 'Request #201' })
  await expect(details).toContainText('Special leave')
  await expect(details.getByRole('button', { name: 'Cancel leave' })).toBeVisible()
})

test('a lost cancellation response is reconciled by reading records without repeating the write', async ({ page }) => {
  let cancelled = false
  let reconciliationFailed = false
  let cancelWrites = 0
  const original = cancellableDay.body.data.items
  await replayContract(page, { actor: 'kevin', today: '2026-11-02' })
  await page.route('**/api/staff-leave/?date=*', route => {
    const date = new URL(route.request().url()).searchParams.get('date')
    if (cancelled && date === '2026-11-09' && !reconciliationFailed) {
      reconciliationFailed = true
      return route.abort('failed')
    }
    const items = date === '2026-11-09' ? original.map(item => item.id === 201 && cancelled
      ? { ...item, ...approverCancel.body.data }
      : item) : []
    return route.fulfill({ status: 200, json: { data: { date, items } } })
  })
  await page.route(/\/api\/leave-applications\/201\/cancel\/$/, route => {
    cancelWrites += 1
    cancelled = true
    return route.abort('failed')
  })
  await goToRecords(page)
  await chooseDate(page, '2026-11-09')
  await page.locator('.rec-list > li').filter({ hasText: 'Brian Wong' }).getByRole('button', { name: /Brian Wong/ }).click()
  const details = page.getByRole('dialog', { name: 'Request #201' })
  await details.getByRole('button', { name: 'Cancel leave' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Cancel leave' }).click()

  await expect(details.getByRole('alert')).toHaveText('The status could not be checked. Check again before cancelling.')
  await details.getByRole('button', { name: 'Check record status' }).click()
  await expect(details.locator('[data-status="CANCELLED"]')).toBeVisible()
  await expect(details.getByRole('status')).toHaveText('Leave cancelled. Related views are updating.')
  expect(cancelWrites).toBe(1)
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
  await expect(dialog.getByRole('button', { name: 'Cancel leave' })).toHaveCount(0)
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
