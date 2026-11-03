import { expect, test } from '@playwright/test'

import { contract, useContract as replayContract } from './contract.js'

const queueEndpoint = contract.endpoints.find(endpoint => endpoint.key === 'GET /approvals/')
const queueResponse = queueEndpoint.scenarios.pending_queue.response

async function openApprovals(page, options = {}) {
  await replayContract(page, { actor: 'kevin', ...options })
  await page.goto('/')
  await page.evaluate(() => {
    window.history.pushState({}, '', '/approvals')
    window.dispatchEvent(new PopStateEvent('popstate'))
  })
  await expect(page.getByRole('heading', { name: 'Pending applications', exact: true })).toBeVisible()
}

test.afterEach(async ({ page }) => {
  expect(await page.pageErrors()).toEqual([])
})

test('backend comment validation is linked to the textarea', async ({ page }) => {
  await openApprovals(page, {
    overrides: { 'POST /leave-applications/{id}/decision/': 'long_approval_comment_required' },
  })
  const application = page.getByRole('region', { name: 'Application #106', exact: true })
  const comment = application.getByRole('textbox', { name: 'Comment', exact: true })
  await application.getByRole('button', { name: 'Approve', exact: true }).click()
  const error = application.getByRole('alert')
  await expect(error).toHaveText('A comment is required for leave longer than 4 days.')
  await expect(comment).toHaveAttribute('aria-describedby', await error.getAttribute('id'))
})

test('refresh after another decision preserves an unsaved comment', async ({ page }) => {
  let queueReads = 0
  await replayContract(page, { actor: 'kevin' })
  await page.route('**/api/approvals/', async route => {
    queueReads += 1
    await route.fulfill({ status: queueResponse.status, headers: queueResponse.headers, json: queueResponse.body })
  })
  await page.goto('/')
  await page.evaluate(() => {
    window.history.pushState({}, '', '/approvals')
    window.dispatchEvent(new PopStateEvent('popstate'))
  })
  const draft = page.getByRole('region', { name: 'Application #107', exact: true })
    .getByRole('textbox', { name: 'Comment', exact: true })
  await draft.fill('Keep this draft')
  await page.getByRole('region', { name: 'Application #106', exact: true })
    .getByRole('button', { name: 'Approve', exact: true }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Application #106 approved.' })).toBeVisible()
  await expect.poll(() => queueReads).toBeGreaterThan(1)
  await expect(draft).toHaveValue('Keep this draft')
})

test('an uncertain decision reconciles before actions return', async ({ page }) => {
  let decisionAttempted = false
  let reconciliationReads = 0
  let reconciliationFailed = false
  await replayContract(page, { actor: 'kevin' })
  await page.route('**/api/approvals/', async route => {
    if (decisionAttempted) {
      reconciliationReads += 1
      if (!reconciliationFailed) {
        reconciliationFailed = true
        return route.abort('failed')
      }
    }
    await route.fulfill({ status: queueResponse.status, headers: queueResponse.headers, json: queueResponse.body })
  })
  await page.route(/\/api\/leave-applications\/106\/decision\/$/, route => {
    decisionAttempted = true
    return route.abort('failed')
  })
  await page.goto('/')
  await page.evaluate(() => {
    window.history.pushState({}, '', '/approvals')
    window.dispatchEvent(new PopStateEvent('popstate'))
  })
  const approve = page.getByRole('region', { name: 'Application #106', exact: true })
    .getByRole('button', { name: 'Approve', exact: true })
  await approve.click()
  await expect.poll(() => reconciliationReads).toBe(1)
  await expect(page.getByRole('alert')).toHaveText('Could not load the pending queue.')
  await expect(page.getByRole('button', { name: 'Retry', exact: true })).toBeVisible()
  await expect(approve).toHaveCount(0)
  await page.getByRole('button', { name: 'Retry', exact: true }).click()
  await expect(page.getByRole('region', { name: 'Application #106', exact: true })).toBeVisible()
})
