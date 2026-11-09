import { expect, test } from '@playwright/test'

import { contract, useContract } from './contract.js'

const queueResponse = contract.endpoints.find(endpoint => endpoint.key === 'GET /approvals/').scenarios.pending_queue.response

test('after an account edit the approval queue shows the new details', async ({ page }) => {
  let saved = false
  let queueReads = 0
  await useContract(page, { actor: 'kevin' })
  await page.route('**/api/approvals/', route => {
    queueReads += 1
    const items = queueResponse.body.data.items.map(item => saved && item.applicant === 2
      ? { ...item, applicant_summary: { ...item.applicant_summary, department: 'Research' } }
      : item)
    return route.fulfill({ status: queueResponse.status, headers: queueResponse.headers, json: { data: { items } } })
  })
  await page.route(/\/api\/accounts\/2\/$/, route => {
    saved = true
    return route.fallback()
  })
  await page.goto('/')
  const nav = page.getByRole('navigation')

  await nav.getByRole('link', { name: 'Approvals', exact: true }).click()
  const card = page.getByRole('region', { name: 'Application #101', exact: true })
  await expect(card).toContainText('Engineering')
  expect(queueReads).toBe(1)

  await nav.getByRole('link', { name: 'Accounts', exact: true }).click()
  await page.getByRole('list', { name: /accounts/i }).getByRole('button', { name: /Alice Chan/ }).click()
  await page.getByRole('button', { name: /Edit/ }).click()
  await page.getByRole('textbox', { name: 'Department' }).fill('Research')
  await page.getByRole('button', { name: 'Save changes', exact: true }).click()
  await expect(page.getByText('Account saved.')).toBeVisible()

  // Well inside the 30-second stale time: only the invalidation can cause this read.
  await nav.getByRole('link', { name: 'Approvals', exact: true }).click()
  await expect(card).toContainText('Research')
  expect(queueReads).toBe(2)
  expect(await page.pageErrors()).toEqual([])
})
