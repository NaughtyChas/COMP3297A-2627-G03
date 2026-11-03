import { expect, test } from '@playwright/test'

import { useContract as replayContract } from './contract.js'

async function openRecords(page, options = {}) {
  await replayContract(page, { actor: 'kevin', ...options })
  await page.goto('/')
  await page.evaluate(() => {
    window.history.pushState({}, '', '/records')
    window.dispatchEvent(new PopStateEvent('popstate'))
  })
  await expect(page.getByRole('heading', { name: 'Staff leave records', exact: true })).toBeVisible()
}

async function searchDate(page, date) {
  await page.getByLabel('Date', { exact: true }).fill(date)
  await page.getByRole('button', { name: 'View records', exact: true }).click()
}

test.afterEach(async ({ page }) => {
  expect(await page.pageErrors()).toEqual([])
})

test('date search renders every status returned by the contract', async ({ page }) => {
  await openRecords(page)
  await expect(page.getByText('Choose a date', { exact: true })).toBeVisible()
  await searchDate(page, '2026-11-10')
  await expect(page.getByRole('heading', { name: /Records for/ })).toContainText('2026-11-10')
  await expect(page.locator('.records-list > li')).toHaveCount(3)
  await expect(page.getByText('Alice Chan', { exact: true })).toHaveCount(2)
  await expect(page.getByText('Chloe Lee', { exact: true })).toBeVisible()
  await expect(page.locator('[data-status="PENDING"]')).toBeVisible()
  await expect(page.locator('[data-status="APPROVED"]')).toBeVisible()
  await expect(page.locator('[data-status="CANCELLED"]')).toBeVisible()
})

test('a second date replaces the list with an explicit empty result', async ({ page }) => {
  await openRecords(page)
  await searchDate(page, '2026-11-16')
  await expect(page.locator('[data-status="REJECTED"]')).toBeVisible()
  await expect(page.locator('[data-status="PENDING"]')).toBeVisible()
  await searchDate(page, '2026-11-30')
  await expect(page.getByText('No leave records', { exact: true })).toBeVisible()
  await expect(page.getByText('No staff leave is recorded for 2026-11-30.', { exact: true })).toBeVisible()
  await expect(page.locator('.records-list')).toHaveCount(0)
})

test('request errors offer retry', async ({ page }) => {
  await openRecords(page, { overrides: { 'GET /staff-leave/': 'common:database_busy' } })
  await searchDate(page, '2026-11-10')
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
  await searchDate(page, '2026-11-10')
  await expect(page.locator('.records-list > li')).toHaveCount(3)
  const bodyWidth = await page.evaluate(() => document.documentElement.scrollWidth)
  expect(bodyWidth).toBeLessThanOrEqual(390)
})
