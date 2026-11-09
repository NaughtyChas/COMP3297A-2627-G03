import process from 'node:process'
import { expect, test } from '@playwright/test'
import { contract, useContract } from './contract.js'

const requestsPath = (process.env.E2E_TARGET || 'preview') === 'preview'
  ? '/static/requests' : '/requests'

test('pending history entry opens a prefilled edit form and saves through PATCH', async ({ page }) => {
  await useContract(page, { actor: 'alice' })
  await page.goto(requestsPath)
  await page.locator('.leave-history-list > li').nth(2).getByRole('button', { name: 'Edit' }).click()

  await expect(page).toHaveURL(/\/requests\/101\/edit$/)
  await expect(page.locator('input[name="start_date"]')).toHaveValue('2026-11-10')
  await expect(page.locator('input[name="end_date"]')).toHaveValue('2026-11-12')
  await page.locator('input[name="end_date"]').fill('2026-11-13')
  await page.getByRole('button', { name: 'Save changes' }).click()
  await expect(page.getByRole('heading', { name: 'Changes saved' })).toBeVisible()
  await expect(page.getByText('updated and remains Pending')).toBeVisible()
  expect(await page.pageErrors()).toEqual([])
})

test('eligible cancellation confirms intent and reports backend refusal inline', async ({ page }) => {
  await useContract(page, { actor: 'alice' })
  await page.goto(requestsPath)
  const pending = page.locator('.leave-history-list > li').nth(2)
  page.once('dialog', dialog => dialog.dismiss())
  await pending.getByRole('button', { name: 'Cancel request' }).click()
  await expect(pending.getByRole('alert')).toHaveCount(0)

  page.once('dialog', dialog => dialog.accept())
  await pending.getByRole('button', { name: 'Cancel request' }).click()
  await expect(pending.getByRole('status')).toContainText('Request cancelled')

  const approvedFuture = page.locator('.leave-history-list > li').nth(6)
  await expect(approvedFuture.getByRole('button', { name: 'Cancel request' })).toBeEnabled()
  await expect(page.locator('.leave-history-list > li').nth(3).getByRole('button', { name: 'Cancel request' })).toHaveCount(0)
  await page.route('**/api/leave-applications/102/cancel/', route => route.fulfill({
    status: 409,
    json: { error: { code: 'state_conflict', message: 'This leave can no longer be cancelled.', fields: {} } },
  }))
  page.once('dialog', dialog => dialog.accept())
  await approvedFuture.getByRole('button', { name: 'Cancel request' }).click()
  await expect(approvedFuture.getByRole('alert')).toContainText('This leave can no longer be cancelled.')
  expect(await page.pageErrors()).toEqual([])
})

test('an uncertain edit does not overwrite a different revision found on recheck', async ({ page }) => {
  await useContract(page, { actor: 'alice' })
  const original = contract.endpoints.find(endpoint => endpoint.key === 'GET /leave-applications/{id}/')
    .scenarios.editable_pending.response.body.data
  let changed = false
  let writes = 0
  await page.route('**/api/leave-applications/101/', route => {
    if (route.request().method() === 'PATCH') {
      writes += 1
      changed = true
      return route.fulfill({ status: 503, json: { error: { code: 'unavailable', message: 'Try later.', fields: {} } } })
    }
    if (changed) return route.fulfill({ json: { data: {
      ...original, reason: 'Changed in another tab', updated_at: '2026-11-08T10:00:00+08:00',
    } } })
    return route.fallback()
  })
  await page.goto(`${requestsPath}/101/edit`)
  await page.locator('textarea[name="reason"]').fill('My edit')
  await page.getByRole('button', { name: 'Save changes' }).click()
  await page.getByRole('button', { name: 'Check request status' }).click()

  await expect(page.getByRole('heading', { name: 'Request changed' })).toBeVisible()
  await expect(page.getByText('Open it from your history to see the latest values.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Save changes' })).toHaveCount(0)
  expect(writes).toBe(1)
  expect(await page.pageErrors()).toEqual([])
})

test('other history actions stay disabled while a cancellation is pending', async ({ page }) => {
  await useContract(page, { actor: 'alice' })
  let release
  const hold = new Promise(resolve => { release = resolve })
  await page.route('**/api/leave-applications/101/cancel/', async route => {
    await hold
    return route.fallback()
  })
  await page.goto(requestsPath)
  const rows = page.locator('.leave-history-list > li')
  page.once('dialog', dialog => dialog.accept())
  try {
    await rows.nth(2).getByRole('button', { name: 'Cancel request' }).click()
    await expect(rows.nth(0).getByRole('button', { name: 'Edit' })).toBeDisabled()
    await expect(rows.nth(6).getByRole('button', { name: 'Cancel request' })).toBeDisabled()
  } finally {
    release()
  }
  await expect(rows.nth(2).getByRole('status')).toContainText('Request cancelled')
})

test('an uncertain cancellation keeps its status-check action visible until the check completes', async ({ page }) => {
  await useContract(page, { actor: 'alice' })
  await page.route('**/api/leave-applications/101/cancel/', route => route.fulfill({
    status: 503,
    json: { error: { code: 'unavailable', message: 'Try later.', fields: {} } },
  }))
  let release
  const hold = new Promise(resolve => { release = resolve })
  await page.route('**/api/leave-applications/101/', async route => {
    await hold
    return route.fallback()
  })
  await page.goto(requestsPath)
  const row = page.locator('.leave-history-list > li').nth(2)
  page.once('dialog', dialog => dialog.accept())
  await row.getByRole('button', { name: 'Cancel request' }).click()
  await expect(row.getByRole('button', { name: 'Check request status' })).toBeVisible()
  try {
    await row.getByRole('button', { name: 'Check request status' }).click()
    await expect(row.getByRole('button', { name: 'Check request status' })).toBeVisible()
    await expect(row.getByRole('button', { name: 'Check request status' })).toBeDisabled()
  } finally {
    release()
  }
  await expect(row.getByRole('alert')).toContainText('The request is still active.')
  await expect(row.getByRole('button', { name: 'Cancel request' })).toBeEnabled()
})
