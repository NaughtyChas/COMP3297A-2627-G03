import process from 'node:process'
import { expect, test } from '@playwright/test'
import { useContract } from './contract.js'

const requestsPath = (process.env.E2E_TARGET || 'preview') === 'preview'
  ? '/static/requests' : '/requests'

test('history shows the signed-in person requests, every status and only eligible actions', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ colorScheme: 'dark' })
  await useContract(page, { actor: 'alice' })
  await page.goto(requestsPath)

  await expect(page.getByRole('heading', { name: 'My leave', exact: true })).toBeVisible()
  const rows = page.locator('.leave-history-list > li')
  await expect(rows).toHaveCount(7)
  await expect(rows.nth(0)).toContainText('Sick leave')
  await expect(rows.nth(0)).toContainText('Pending')
  await expect(rows.nth(4)).toContainText('Cancelled')
  await expect(rows.nth(5)).toContainText('Rejected')
  await expect(rows.nth(5)).toContainText('Coverage is unavailable.')
  await expect(rows.nth(2).getByRole('button', { name: 'Edit' })).toBeDisabled()
  await expect(rows.nth(2).getByRole('button', { name: 'Cancel request' })).toBeDisabled()
  await expect(rows.nth(4).getByRole('button')).toHaveCount(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  expect(await page.pageErrors()).toEqual([])
})

test('new account gets a useful empty state', async ({ page }) => {
  await useContract(page, { actor: 'alice', overrides: { 'GET /leave-applications/': 'new_account_empty' } })
  await page.goto(requestsPath)
  await expect(page.getByText('No requests yet')).toBeVisible()
  await expect(page.locator('.leave-history-list')).toHaveCount(0)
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
  await expect(page.locator('.leave-history-list > li')).toHaveCount(7)
  updated = true
  await page.getByRole('button', { name: 'Refresh', exact: true }).click()
  await expect(page.getByText('No requests yet')).toBeVisible()
  expect(await page.pageErrors()).toEqual([])
})
