import process from 'node:process'
import { expect, test } from '@playwright/test'
import { contract, pickRange, useContract } from './contract.js'

const requestsPath = (process.env.E2E_TARGET || 'preview') === 'preview'
  ? '/static/requests' : '/requests'

const row = (page, id) => page.locator(`[data-request-id="${id}"]`)
const cancelButton = (page, id) => row(page, id).getByRole('button', { name: 'Cancel request' })
const confirmCancel = page => page.getByRole('alertdialog').getByRole('button', { name: 'Cancel request', exact: true }).click()

test('pending history entry opens a prefilled edit form and saves through PATCH', async ({ page }) => {
  await useContract(page, { actor: 'alice' })
  await page.goto(requestsPath)
  await row(page, 101).getByRole('button', { name: 'Edit' }).click()

  await expect(page).toHaveURL(/\/requests\/101\/edit$/)
  const summary = page.locator('.rq-summary')
  await expect(summary).toContainText('Annual leave')
  await expect(summary).toContainText('10–12 Nov 2026')
  await expect(summary.getByRole('status')).toContainText('3 days')
  // Its own days are given back: the balance and overlap checks leave this request out.
  await expect(summary.getByRole('list', { name: 'Request checks' }).getByRole('listitem').filter({ hasText: 'No overlap' })).toHaveAttribute('data-state', 'ok')
  await pickRange(page, '2026-11-10', '2026-11-13')
  await page.getByRole('button', { name: 'Save changes' }).click()
  await expect(page.getByRole('heading', { name: 'Changes saved' })).toBeVisible()
  await expect(page.getByText('updated and remains Pending')).toBeVisible()
  expect(await page.pageErrors()).toEqual([])
})

test('eligible cancellation confirms intent and reports backend refusal inline', async ({ page }) => {
  await useContract(page, { actor: 'alice' })
  await page.goto(requestsPath)
  const pending = row(page, 101)
  await cancelButton(page, 101).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Keep request', exact: true }).click()
  await expect(pending.getByRole('alert')).toHaveCount(0)

  await cancelButton(page, 101).click()
  await confirmCancel(page)
  await expect(pending.getByRole('status')).toContainText('Request cancelled')

  await expect(cancelButton(page, 102)).toBeEnabled()
  await expect(cancelButton(page, 103)).toHaveCount(0)
  await page.route('**/api/leave-applications/102/cancel/', route => route.fulfill({
    status: 409,
    json: { error: { code: 'state_conflict', message: 'This leave can no longer be cancelled.', fields: {} } },
  }))
  await cancelButton(page, 102).click()
  await confirmCancel(page)
  await expect(row(page, 102).getByRole('alert')).toContainText('This leave can no longer be cancelled.')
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

for (const status of ['CANCELLED', 'REJECTED']) {
  test(`an uncertain edit does not treat a matching ${status} record as saved`, async ({ page }) => {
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
        ...original,
        reason: 'My edit',
        status,
        updated_at: '2026-11-08T10:00:00+08:00',
        can_edit: false,
        can_cancel: false,
      } } })
      return route.fallback()
    })
    await page.goto(`${requestsPath}/101/edit`)
    await page.locator('textarea[name="reason"]').fill('My edit')
    await page.getByRole('button', { name: 'Save changes' }).click()
    await page.getByRole('button', { name: 'Check request status' }).click()

    await expect(page.getByRole('heading', { name: 'This request cannot be edited' })).toBeVisible()
    await expect(page.getByRole('alert')).toHaveText('This request changed while you were editing it.')
    await expect(page.getByRole('heading', { name: 'Changes saved' })).toHaveCount(0)
    expect(writes).toBe(1)
    expect(await page.pageErrors()).toEqual([])
  })
}

test('an uncertain edit recognises the matching Auto-approved result', async ({ page }) => {
  await useContract(page, { actor: 'alice' })
  const contracted = contract.endpoints.find(endpoint => endpoint.key === 'PATCH /leave-applications/{id}/')
    .scenarios.pending_edit_auto_approved.response.body.data
  const automatic = { ...contracted, start_date: '2026-11-11', end_date: '2026-11-11', days: 1 }
  let changed = false
  let writes = 0
  await page.route('**/api/leave-applications/101/', route => {
    if (route.request().method() === 'PATCH') {
      writes += 1
      changed = true
      return route.fulfill({ status: 503, json: { error: { code: 'unavailable', message: 'Try later.', fields: {} } } })
    }
    if (changed) return route.fulfill({ json: { data: automatic } })
    return route.fallback()
  })

  await page.goto(`${requestsPath}/101/edit`)
  const day = page.getByRole('button', { name: /Wednesday, 11 November 2026/ })
  await day.click()
  await day.click()
  await expect(page.locator('.rq-summary')).toContainText('11 Nov 2026')
  await page.getByRole('button', { name: 'Save changes' }).click()
  await page.getByRole('button', { name: 'Check request status' }).click()

  await expect(page.getByRole('heading', { name: 'Changes saved' })).toBeVisible()
  await expect(page.getByText('updated and remains Auto-approved')).toBeVisible()
  expect(writes).toBe(1)
  expect(await page.pageErrors()).toEqual([])
})

test('a request that is gone says so without a pointless retry', async ({ page }) => {
  await useContract(page, { actor: 'alice' })
  await page.route('**/api/leave-applications/999/', route => route.fulfill({
    status: 404,
    json: { error: { code: 'not_found', message: 'Not found.', fields: {} } },
  }))
  await page.goto(`${requestsPath}/999/edit`)
  await expect(page.getByRole('heading', { name: 'Request not found' })).toBeVisible()
  await expect(page.getByRole('alert')).toHaveText('This request does not exist or is not yours.')
  await expect(page.getByRole('button', { name: 'Try again' })).toHaveCount(0)
  await expect(page.getByRole('link', { name: 'Back to my leave' })).toBeVisible()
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
  try {
    await cancelButton(page, 101).click()
    await confirmCancel(page)
    await expect(row(page, 106).getByRole('button', { name: 'Edit' })).toBeDisabled()
    await expect(cancelButton(page, 102)).toBeDisabled()
  } finally {
    release()
  }
  await expect(row(page, 101).getByRole('status')).toContainText('Request cancelled')
})

test('the request dialog also waits for the status check after an uncertain cancellation', async ({ page }) => {
  let posts = 0
  await useContract(page, { actor: 'alice' })
  await page.route('**/api/leave-applications/101/cancel/', route => {
    posts += 1
    return route.fulfill({ status: 503, json: { error: { code: 'unavailable', message: 'Try later.', fields: {} } } })
  })
  await page.goto(requestsPath)
  await cancelButton(page, 101).click()
  await confirmCancel(page)
  await expect(row(page, 101).getByRole('button', { name: 'Check request status' })).toBeVisible()

  await row(page, 101).getByRole('button', { name: /Annual leave/ }).click()
  const details = page.getByRole('dialog', { name: 'Request #101', exact: true })
  await expect(details.getByRole('button', { name: 'Cancel request' })).toHaveCount(0)
  await expect(details.getByRole('button', { name: 'Edit', exact: true })).toBeDisabled()
  await details.getByRole('button', { name: 'Check request status' }).click()
  await expect(details.getByRole('alert')).toContainText('The request is still active.')
  await expect(details.getByRole('button', { name: 'Cancel request' })).toBeEnabled()
  await expect(details.getByRole('button', { name: 'Edit', exact: true })).toBeEnabled()
  expect(posts).toBe(1)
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
  const entry = row(page, 101)
  await cancelButton(page, 101).click()
  await confirmCancel(page)
  await expect(entry.getByRole('button', { name: 'Check request status' })).toBeVisible()
  // The cancellation may have gone through, so editing waits for the check.
  await expect(entry.getByRole('button', { name: 'Edit' })).toBeDisabled()
  try {
    await entry.getByRole('button', { name: 'Check request status' }).click()
    await expect(entry.getByRole('button', { name: 'Check request status' })).toBeVisible()
    await expect(entry.getByRole('button', { name: 'Check request status' })).toBeDisabled()
  } finally {
    release()
  }
  await expect(entry.getByRole('alert')).toContainText('The request is still active.')
  await expect(cancelButton(page, 101)).toBeEnabled()
  await expect(entry.getByRole('button', { name: 'Edit' })).toBeEnabled()
})

test('the status check after an uncertain cancellation does not cover the status', async ({ page }) => {
  await useContract(page, { actor: 'alice' })
  await page.route('**/api/leave-applications/101/cancel/', route => route.fulfill({
    status: 503,
    json: { error: { code: 'unavailable', message: 'Try later.', fields: {} } },
  }))
  await page.goto(requestsPath)
  await cancelButton(page, 101).click()
  await confirmCancel(page)
  const check = row(page, 101).getByRole('button', { name: 'Check request status' })
  await expect(check).toBeVisible()
  const button = await check.boundingBox()
  const pill = await row(page, 101).locator('.lh-row__status').boundingBox()
  expect(button.x + button.width <= pill.x || button.y >= pill.y + pill.height).toBe(true)
})
