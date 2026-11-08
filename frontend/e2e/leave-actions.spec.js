import process from 'node:process'
import { expect, test } from '@playwright/test'
import { useContract } from './contract.js'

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
