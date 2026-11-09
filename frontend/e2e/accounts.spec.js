import { expect, test } from '@playwright/test'

import { contract, useContract } from './contract.js'

const queueResponse = contract.endpoints.find(endpoint => endpoint.key === 'GET /approvals/').scenarios.pending_queue.response

test('after an account edit the approval queue shows the new details', async ({ page }) => {
  let saved = false
  await useContract(page, { actor: 'kevin' })
  await page.route('**/api/approvals/', route => {
    const items = queueResponse.body.data.items.map(item => saved && item.applicant === 2
      ? { ...item, applicant_summary: { ...item.applicant_summary, department: 'Research' } }
      : item)
    return route.fulfill({ status: queueResponse.status, headers: queueResponse.headers, json: { data: { items } } })
  })
  await page.route(/\/api\/accounts\/2\/$/, route => {
    saved = true
    return route.fallback()
  })
  // Start away from the Overview, which also reads the queue.
  await page.goto('/')
  const nav = page.getByRole('navigation', { name: 'Main navigation' })
  await nav.getByRole('link', { name: 'Profile', exact: true }).click()

  await nav.getByRole('link', { name: /^Approvals/ }).click()
  const card = page.getByRole('region', { name: 'Request #101', exact: true })
  await expect(card).toContainText('Engineering')

  await nav.getByRole('link', { name: 'Accounts', exact: true }).click()
  await page.getByRole('table', { name: 'Accounts' }).getByRole('button', { name: /Alice Chan/ }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Edit', exact: true }).click()
  await page.getByRole('textbox', { name: 'Department' }).fill('Research')
  await page.getByRole('button', { name: 'Save changes', exact: true }).click()
  await expect(page.getByText('Account saved.')).toBeVisible()

  await nav.getByRole('link', { name: /^Approvals/ }).click()
  await expect(card).toContainText('Research')
  expect(await page.pageErrors()).toEqual([])
})

async function openAlice(page) {
  await page.getByRole('table', { name: 'Accounts' }).getByRole('button', { name: /Alice Chan/ }).click()
}

test('an uncertain save allows no further edit until the accounts are reloaded', async ({ page }) => {
  await useContract(page, { actor: 'kevin' })
  await page.route(/\/api\/accounts\/2\/$/, route => route.fulfill({
    status: 503,
    json: { error: { code: 'unavailable', message: 'Try later.', fields: {} } },
  }))
  await page.goto('/')
  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'Accounts', exact: true }).click()
  await openAlice(page)
  await page.getByRole('dialog').getByRole('button', { name: 'Edit', exact: true }).click()
  await page.getByRole('textbox', { name: 'Department' }).fill('Research')
  await page.getByRole('button', { name: 'Save changes', exact: true }).click()
  await expect(page.getByText('Saving could not be confirmed.')).toBeVisible()

  await openAlice(page)
  const details = page.getByRole('dialog', { name: 'Account details' })
  await expect(details).toContainText('Reload accounts before making further changes.')
  await expect(details.getByRole('button', { name: 'Edit', exact: true })).toHaveCount(0)
  await details.getByRole('button', { name: 'Close account details' }).click()
  await expect(details).toHaveCount(0)

  await page.getByRole('button', { name: 'Reload accounts', exact: true }).click()
  await expect(page.getByText('Accounts reloaded.')).toBeVisible()
  await openAlice(page)
  await expect(details.getByRole('button', { name: 'Edit', exact: true })).toBeVisible()
})

test('a failed session check keeps the account form input for after the retry', async ({ page }) => {
  await useContract(page, { actor: 'kevin' })
  await page.goto('/')
  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'Accounts', exact: true }).click()
  await openAlice(page)
  await page.getByRole('dialog').getByRole('button', { name: 'Edit', exact: true }).click()
  await page.getByRole('textbox', { name: 'Department' }).fill('Research')
  await page.route('**/api/auth/me/', route => route.fulfill({
    status: 500,
    json: { error: { code: 'server_error', message: 'Failed.', fields: {} } },
  }))
  await page.evaluate(() => window.dispatchEvent(new Event('visibilitychange')))
  await expect(page.getByRole('heading', { name: 'Unable to check your session' })).toBeVisible()
  await expect(page.getByRole('dialog', { name: 'Account form' })).toHaveCount(0)
  await page.unroute('**/api/auth/me/')
  await page.getByRole('button', { name: 'Try again', exact: true }).click()
  await expect(page.getByRole('textbox', { name: 'Department' })).toHaveValue('Research')

  // A form opened afresh starts from the account, not from an old draft.
  await page.getByRole('button', { name: 'Cancel', exact: true }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Discard' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Edit', exact: true }).click()
  await expect(page.getByRole('textbox', { name: 'Department' })).toHaveValue('Engineering')
})

test('the account drawer shows details and keeps unsaved input until discard is confirmed', async ({ page }) => {
  await useContract(page, { actor: 'kevin' })
  await page.goto('/')
  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'Accounts', exact: true }).click()
  await page.getByRole('table', { name: 'Accounts' }).getByRole('button', { name: /Alice Chan/ }).click()

  const drawer = page.getByRole('dialog', { name: 'Account details' })
  await expect(drawer).toContainText('alice.chan@example.com')
  await expect(drawer).toContainText('14 Mar 1995')
  await expect(drawer).not.toContainText(/password/i)
  await drawer.getByRole('button', { name: 'Edit', exact: true }).click()

  const form = page.getByRole('dialog', { name: 'Account form' })
  await form.getByRole('textbox', { name: 'Department' }).fill('Research')
  await page.keyboard.press('Escape')
  await expect(form).toBeVisible()
  await form.getByRole('button', { name: 'Cancel', exact: true }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Keep editing' }).click()
  await expect(form.getByRole('textbox', { name: 'Department' })).toHaveValue('Research')
  await form.getByRole('button', { name: 'Cancel', exact: true }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Discard' }).click()
  await expect(form).toHaveCount(0)
  expect(await page.pageErrors()).toEqual([])
})

test('long account details wrap and keep the table inside the page', async ({ page }) => {
  const listed = contract.endpoints.find(endpoint => endpoint.key === 'GET /accounts/').scenarios.all_accounts.response
  const items = listed.body.data.items.map((item, index) => index === 0
    ? { ...item, name: 'Alexandra '.repeat(25).trim(), department: 'International Operations '.repeat(10).trim(), staff_id: 'S'.repeat(64) }
    : item)
  await useContract(page, { actor: 'kevin' })
  await page.route('**/api/accounts/', route => route.request().method() === 'GET'
    ? route.fulfill({ status: listed.status, headers: listed.headers, json: { data: { items } } })
    : route.fallback())
  await page.goto('/')
  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'Accounts', exact: true }).click()
  const table = page.getByRole('table', { name: 'Accounts' })
  for (const width of [1440, 1024, 390]) {
    await page.setViewportSize({ width, height: 800 })
    await expect(table).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `page at ${width}`).toBe(true)
    expect(await table.evaluate(node => node.scrollWidth <= node.clientWidth), `table at ${width}`).toBe(true)
  }
})
