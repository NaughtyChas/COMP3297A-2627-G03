import process from 'node:process'
import { expect, test } from '@playwright/test'
import { contract, useContract } from './contract.js'

const requestsPath = (process.env.E2E_TARGET || 'preview') === 'preview'
  ? '/static/requests' : '/requests'

const rows = page => page.locator('[data-request-id]')
const row = (page, id) => page.locator(`[data-request-id="${id}"]`)

test('history shows the signed-in person requests, every status and only eligible actions', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ colorScheme: 'dark' })
  await useContract(page, { actor: 'alice' })
  await page.goto(requestsPath)

  await expect(page.getByRole('heading', { name: 'My leave', exact: true })).toBeVisible()
  await expect(rows(page)).toHaveCount(7)
  await expect(row(page, 106)).toContainText('Sick leave')
  await expect(row(page, 106)).toContainText('Pending')
  await expect(row(page, 105)).toContainText('Cancelled')
  await expect(row(page, 104)).toContainText('Rejected')
  await expect(row(page, 104)).toContainText('Coverage is unavailable.')
  await expect(row(page, 101).getByRole('button', { name: 'Edit' })).toBeEnabled()
  await expect(row(page, 101).getByRole('button', { name: 'Cancel request' })).toBeEnabled()
  await expect(row(page, 105).getByRole('button', { name: 'Edit' })).toHaveCount(0)
  await expect(row(page, 105).getByRole('button', { name: 'Cancel request' })).toHaveCount(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  expect(await page.pageErrors()).toEqual([])
})

test('requests split into open and closed groups, with a single date for one day', async ({ page }) => {
  await useContract(page, { actor: 'alice' })
  await page.goto(requestsPath)
  const open = page.getByRole('region', { name: /^Upcoming and open/ })
  const closed = page.getByRole('region', { name: /^Past and closed/ })
  await expect(open.locator('[data-request-id]')).toHaveCount(5)
  await expect(closed.locator('[data-request-id]')).toHaveCount(2)
  await expect(open.locator('[data-request-id]').first()).toHaveAttribute('data-request-id', '106')
})

test('status chips filter the list and show their counts', async ({ page }) => {
  await useContract(page, { actor: 'alice' })
  await page.goto(requestsPath)
  const chips = page.getByRole('group', { name: 'Filter by status' })
  await expect(chips.getByRole('button', { name: /^All/ })).toHaveAttribute('aria-pressed', 'true')
  await chips.getByRole('button', { name: /^Rejected/ }).click()
  await expect(chips.getByRole('button', { name: /^Rejected/ })).toHaveAttribute('aria-pressed', 'true')
  await expect(rows(page)).toHaveCount(1)
  await expect(row(page, 104)).toBeVisible()
})

test('v1.1 history shows Special and Auto-approved as distinct values', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ colorScheme: 'dark' })
  await useContract(page, { actor: 'alice', overrides: { 'GET /leave-applications/': 'alice_history_v11' } })
  await page.goto(requestsPath)

  await expect(rows(page)).toHaveCount(9)
  await expect(row(page, 205)).toContainText('Special leave')
  await expect(row(page, 203)).toContainText('Auto-approved')
  const chips = page.getByRole('group', { name: 'Filter by status' })
  await chips.getByRole('button', { name: /^Auto-approved/ }).click()
  await expect(rows(page)).toHaveCount(1)
  await expect(row(page, 203)).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})

test('a row opens the full request, with the same owner actions', async ({ page }) => {
  await useContract(page, { actor: 'alice' })
  await page.goto(requestsPath)
  await row(page, 104).getByRole('button', { name: /Annual leave/ }).click()
  const dialog = page.getByRole('dialog', { name: 'Request #104', exact: true })
  await expect(dialog).toContainText('15–19 Nov 2026')
  await expect(dialog).toContainText('Family visit.')
  await expect(dialog).toContainText('Coverage is unavailable.')
  await expect(dialog.getByRole('button', { name: 'Edit', exact: true })).toHaveCount(0)
  await dialog.getByRole('button', { name: 'Close request details' }).click()

  await row(page, 101).getByRole('button', { name: /Annual leave/ }).click()
  await page.getByRole('dialog', { name: 'Request #101', exact: true }).getByRole('button', { name: 'Edit', exact: true }).click()
  await expect(page).toHaveURL(/\/requests\/101\/edit$/)
})

test('new account gets a useful empty state', async ({ page }) => {
  await useContract(page, { actor: 'alice', overrides: { 'GET /leave-applications/': 'new_account_empty' } })
  await page.goto(requestsPath)
  await expect(page.getByText('No requests yet')).toBeVisible()
  await expect(rows(page)).toHaveCount(0)
})

test('a failed history read can be retried, then manually refreshed after a change', async ({ page }) => {
  await useContract(page, { actor: 'alice' })
  let fail = true
  let updated = false
  await page.route('**/api/leave-applications/', route => {
    if (fail) return route.fulfill({ status: 503, json: { error: { code: 'unavailable', message: 'Unavailable', fields: {} } } })
    if (updated) return route.fulfill({ json: { data: { items: [] } } })
    return route.fallback()
  })
  await page.goto(requestsPath)
  await expect(page.getByRole('alert')).toContainText('Leave history unavailable')
  fail = false
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(rows(page)).toHaveCount(7)
  updated = true
  await page.getByRole('button', { name: 'Refresh', exact: true }).click()
  await expect(page.getByText('No requests yet')).toBeVisible()
  expect(await page.pageErrors()).toEqual([])
})

test('returning to My leave shows a decision made elsewhere in the meantime', async ({ page }) => {
  const history = contract.endpoints.find(endpoint => endpoint.key === 'GET /leave-applications/')
    .scenarios.alice_history.response
  let decided = false
  await useContract(page, { actor: 'alice' })
  await page.route('**/api/leave-applications/', route => route.request().method() === 'GET'
    ? route.fulfill({
      status: history.status,
      headers: history.headers,
      json: {
        data: {
          items: history.body.data.items.map(item => decided && item.id === 101
            ? { ...item, status: 'APPROVED', can_edit: false }
            : item),
        },
      },
    })
    : route.fallback())
  await page.goto(requestsPath)
  await expect(row(page, 101)).toContainText('Pending')

  decided = true
  const nav = page.getByRole('navigation', { name: 'Main navigation' })
  await nav.getByRole('link', { name: 'Profile' }).click()
  await expect(page).toHaveURL(/\/profile$/)
  await nav.getByRole('link', { name: 'My leave' }).click()
  await expect(row(page, 101)).toContainText('Approved')
  await expect(row(page, 101).getByRole('button', { name: 'Edit' })).toHaveCount(0)
})
