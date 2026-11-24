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
  await expect(page.getByRole('heading', { name: 'Approvals', exact: true })).toBeVisible()
}

const row = (page, id) => page.getByRole('region', { name: `Request #${id}`, exact: true })
const dialog = (page, id) => page.getByRole('dialog', { name: `Request #${id}`, exact: true })
const comment = scope => scope.getByRole('textbox', { name: 'Comment', exact: true })

async function confirmReject(page) {
  await page.getByRole('alertdialog').getByRole('button', { name: 'Reject request', exact: true }).click()
}

test.afterEach(async ({ page }) => {
  expect(await page.pageErrors()).toEqual([])
})

test('backend comment validation opens the dialog and is linked to the textarea', async ({ page }) => {
  await openApprovals(page, {
    overrides: { 'POST /leave-applications/{id}/decision/': 'long_approval_comment_required' },
  })
  await row(page, 106).getByRole('button', { name: 'Approve', exact: true }).click()
  const details = dialog(page, 106)
  const error = details.getByRole('alert')
  await expect(error).toHaveText('A comment is required for leave longer than 4 days.')
  await expect(comment(details)).toHaveAttribute('aria-describedby', await error.getAttribute('id'))
})

test('leave over four days opens the dialog instead of deciding from the row', async ({ page }) => {
  let decisions = 0
  await openApprovals(page)
  await page.route(/\/api\/leave-applications\/107\/decision\/$/, route => {
    decisions += 1
    return route.fallback()
  })
  await expect(row(page, 107)).toContainText('Comment needed')
  await row(page, 107).getByRole('button', { name: 'Approve', exact: true }).click()
  const details = dialog(page, 107)
  await expect(details).toContainText('A comment is required for leave longer than 4 days.')
  await details.getByRole('button', { name: 'Reject', exact: true }).click()
  await expect(page.getByRole('alertdialog')).toHaveCount(0)
  await expect(details.getByRole('alert')).toHaveText('Enter a comment for leave longer than 4 days.')
  expect(decisions).toBe(0)
})

test('Pending Special leave uses the existing manual decision flow', async ({ page }) => {
  await openApprovals(page, { overrides: {
    'GET /approvals/': 'pending_queue_with_special',
    'POST /leave-applications/{id}/decision/': 'special_approved',
  } })
  await expect(row(page, 205)).toContainText('Special')
  await expect(page.locator('[data-status="AUTO_APPROVED"]')).toHaveCount(0)
  await row(page, 205).getByRole('button', { name: 'Approve', exact: true }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Request #205 approved.' })).toBeVisible()
})

test('rejecting asks first, and keeping the request sends nothing', async ({ page }) => {
  let decisions = 0
  await openApprovals(page)
  await page.route(/\/api\/leave-applications\/106\/decision\/$/, route => {
    decisions += 1
    return route.fallback()
  })
  await row(page, 106).getByRole('button', { name: 'Reject', exact: true }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Keep pending', exact: true }).click()
  await expect(page.getByRole('alertdialog')).toHaveCount(0)
  expect(decisions).toBe(0)
})

test('a decision on edited details is refused and the dialog shows the latest details', async ({ page }) => {
  const original = queueResponse.body.data.items
  const edited = original.map(item => item.id === 101
    ? { ...item, end_date: '2026-11-16', days: 7, reason: 'Longer trip.', updated_at: '2026-11-02T09:30:00.123456+08:00' }
    : item)
  const message = 'This application changed after you opened it. Review the latest details, then decide again.'
  let conflictSent = false
  let sentRevision
  await replayContract(page, { actor: 'kevin' })
  await page.route('**/api/approvals/', route => route.fulfill({
    status: queueResponse.status,
    headers: queueResponse.headers,
    json: { data: { items: conflictSent ? edited : original } },
  }))
  await page.route(/\/api\/leave-applications\/101\/decision\/$/, route => {
    sentRevision = route.request().postDataJSON().reviewed_updated_at
    conflictSent = true
    return route.fulfill({
      status: 409,
      json: { error: { code: 'application_changed', message, fields: {} } },
    })
  })
  await page.goto('/')
  await page.evaluate(() => {
    window.history.pushState({}, '', '/approvals')
    window.dispatchEvent(new PopStateEvent('popstate'))
  })
  await expect(row(page, 101)).toContainText('12 Nov 2026')
  await row(page, 101).getByRole('button', { name: /Alice Chan/ }).click()
  const details = dialog(page, 101)
  await comment(details).fill('Keep this draft')
  await details.getByRole('button', { name: 'Approve', exact: true }).click()

  await expect(details.getByRole('alert')).toHaveText(message)
  await expect(details).toContainText('16 Nov 2026')
  await expect(details).toContainText('Longer trip.')
  await expect(comment(details)).toHaveValue('Keep this draft')
  await expect(comment(details)).not.toHaveAttribute('aria-invalid', 'true')
  expect(sentRevision).toBe(original.find(item => item.id === 101).updated_at)
  await expect(page.getByRole('status').filter({ hasText: 'approved' })).toHaveCount(0)
})

test('a changed application that has also left the queue says so', async ({ page }) => {
  let conflictSent = false
  await replayContract(page, { actor: 'kevin' })
  await page.route('**/api/approvals/', route => route.fulfill({
    status: queueResponse.status,
    headers: queueResponse.headers,
    json: { data: { items: queueResponse.body.data.items.filter(item => !conflictSent || item.id !== 101) } },
  }))
  await page.route(/\/api\/leave-applications\/101\/decision\/$/, route => {
    conflictSent = true
    return route.fulfill({
      status: 409,
      json: { error: { code: 'application_changed', message: 'Changed.', fields: {} } },
    })
  })
  await page.goto('/')
  await page.evaluate(() => {
    window.history.pushState({}, '', '/approvals')
    window.dispatchEvent(new PopStateEvent('popstate'))
  })
  await row(page, 101).getByRole('button', { name: 'Reject', exact: true }).click()
  await confirmReject(page)
  await expect(row(page, 101)).toHaveCount(0)
  await expect(page.getByRole('status').filter({ hasText: 'no longer pending' })).toBeVisible()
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
  await row(page, 107).getByRole('button', { name: /Brian Wong/ }).click()
  await comment(dialog(page, 107)).fill('Keep this draft')
  await dialog(page, 107).getByRole('button', { name: 'Close request details' }).click()
  await expect(dialog(page, 107)).toHaveCount(0)
  const readsBefore = queueReads

  await row(page, 106).getByRole('button', { name: 'Approve', exact: true }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Request #106 approved.' })).toBeVisible()
  await expect.poll(() => queueReads).toBeGreaterThan(readsBefore)

  await row(page, 107).getByRole('button', { name: /Brian Wong/ }).click()
  await expect(comment(dialog(page, 107))).toHaveValue('Keep this draft')
})

test('a failed session check hides an open dialog, and retry brings it back with the draft', async ({ page }) => {
  await openApprovals(page)
  await row(page, 107).getByRole('button', { name: /Brian Wong/ }).click()
  await comment(dialog(page, 107)).fill('Keep this draft')
  await page.route('**/api/auth/me/', route => route.fulfill({
    status: 500,
    json: { error: { code: 'server_error', message: 'Failed.', fields: {} } },
  }))
  await page.evaluate(() => window.dispatchEvent(new Event('visibilitychange')))
  await expect(page.getByRole('heading', { name: 'Unable to check your session' })).toBeVisible()
  await expect(dialog(page, 107)).toHaveCount(0)
  await page.unroute('**/api/auth/me/')
  await page.getByRole('button', { name: 'Try again', exact: true }).click()
  await expect(comment(dialog(page, 107))).toHaveValue('Keep this draft')
})

test('Refresh reads the queue again and picks up a new request', async ({ page }) => {
  const items = queueResponse.body.data.items
  let arrived = false
  await replayContract(page, { actor: 'kevin' })
  await page.route('**/api/approvals/', route => route.fulfill({
    status: queueResponse.status,
    headers: queueResponse.headers,
    json: { data: { items: items.filter(item => arrived || item.id !== 107) } },
  }))
  await page.goto('/')
  await page.evaluate(() => {
    window.history.pushState({}, '', '/approvals')
    window.dispatchEvent(new PopStateEvent('popstate'))
  })
  await expect(row(page, 106)).toBeVisible()
  await expect(row(page, 107)).toHaveCount(0)
  arrived = true
  await page.getByRole('button', { name: 'Refresh', exact: true }).click()
  await expect(row(page, 107)).toBeVisible()
})

test('after a decision in the dialog, Review next moves to the next request', async ({ page }) => {
  const items = queueResponse.body.data.items
  let decided = false
  await replayContract(page, { actor: 'kevin' })
  await page.route('**/api/approvals/', route => route.fulfill({
    status: queueResponse.status,
    headers: queueResponse.headers,
    json: { data: { items: items.filter(item => !decided || item.id !== 106) } },
  }))
  await page.route(/\/api\/leave-applications\/106\/decision\/$/, route => {
    decided = true
    return route.fallback()
  })
  await page.goto('/')
  await page.evaluate(() => {
    window.history.pushState({}, '', '/approvals')
    window.dispatchEvent(new PopStateEvent('popstate'))
  })
  await row(page, 106).getByRole('button', { name: /Alice Chan/ }).click()
  const details = dialog(page, 106)
  await details.getByRole('button', { name: 'Approve', exact: true }).click()
  await expect(details).toContainText('Approved.')
  await expect(details).toContainText(`${items.length - 1} left`)
  await details.getByRole('button', { name: 'Review next', exact: true }).click()
  await expect(dialog(page, 110)).toBeVisible()
  // The pressed button is gone, so focus must land back in the dialog for the keyboard to work.
  await expect.poll(() => dialog(page, 110).evaluate(node => node.contains(document.activeElement))).toBe(true)
  await page.keyboard.press('Escape')
  await expect(dialog(page, 110)).toHaveCount(0)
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
  const approve = row(page, 106).getByRole('button', { name: 'Approve', exact: true })
  await approve.click()
  await expect.poll(() => reconciliationReads).toBe(1)
  await expect(page.getByRole('alert')).toHaveText('Could not load the pending queue.')
  await expect(page.getByRole('button', { name: 'Retry', exact: true })).toBeVisible()
  await expect(approve).toHaveCount(0)
  await page.getByRole('button', { name: 'Retry', exact: true }).click()
  await expect(row(page, 106)).toBeVisible()
})

test('Escape on the reject confirmation keeps the request pending', async ({ page }) => {
  let decisions = 0
  await openApprovals(page)
  await page.route(/\/decision\/$/, route => {
    decisions += 1
    return route.fallback()
  })
  await row(page, 101).getByRole('button', { name: 'Reject', exact: true }).click()
  await expect(page.getByRole('alertdialog')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('alertdialog')).toHaveCount(0)
  await expect(row(page, 101)).toBeVisible()
  expect(decisions).toBe(0)
})

test('the sidebar count follows a refreshed queue', async ({ page }) => {
  const items = queueResponse.body.data.items
  const summary = contract.endpoints.find(endpoint => endpoint.key === 'GET /dashboard/').scenarios.kevin_dashboard.response
  let submitted = false
  await replayContract(page, { actor: 'kevin' })
  await page.route('**/api/approvals/', route => route.fulfill({
    status: queueResponse.status,
    headers: queueResponse.headers,
    json: { data: { items: submitted ? items : items.slice(1) } },
  }))
  await page.route('**/api/dashboard/', route => route.fulfill({
    status: summary.status,
    headers: summary.headers,
    json: { data: { ...summary.body.data, pending_application_count: submitted ? items.length : items.length - 1 } },
  }))
  await page.goto('/')
  await page.evaluate(() => {
    window.history.pushState({}, '', '/approvals')
    window.dispatchEvent(new PopStateEvent('popstate'))
  })
  const link = page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: /^Approvals/ })
  await expect(link).toContainText(String(items.length - 1))

  submitted = true
  await page.getByRole('button', { name: 'Refresh', exact: true }).click()
  await expect(page.getByText(`${items.length} pending requests`)).toBeVisible()
  await expect(link).toContainText(String(items.length))
})

test('a long name and department still leave the decision within reach', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 500 })
  const long = queueResponse.body.data.items.map(item => item.id === 101
    ? {
      ...item,
      reason: 'Family visit. '.repeat(120),
      applicant_summary: {
        ...item.applicant_summary,
        name: 'Alexandra '.repeat(25).trim(),
        department: 'International Operations '.repeat(10).trim(),
        staff_id: 'S'.repeat(64),
      },
    }
    : item)
  await replayContract(page, { actor: 'kevin' })
  await page.route('**/api/approvals/', route => route.fulfill({
    status: queueResponse.status,
    headers: queueResponse.headers,
    json: { data: { items: long } },
  }))
  await page.goto('/')
  await page.evaluate(() => {
    window.history.pushState({}, '', '/approvals')
    window.dispatchEvent(new PopStateEvent('popstate'))
  })
  await expect(page.getByRole('heading', { name: 'Approvals', exact: true })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)

  await row(page, 101).getByRole('button', { name: /Alexandra/ }).click()
  const details = dialog(page, 101)
  await expect(details).toBeVisible()
  expect(await details.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true)
  await expect(details.getByRole('button', { name: 'Approve', exact: true })).toBeInViewport({ ratio: 1 })

  await page.setViewportSize({ width: 390, height: 400 })
  await details.getByRole('button', { name: 'Approve', exact: true }).scrollIntoViewIfNeeded()
  await expect(details.getByRole('button', { name: 'Approve', exact: true })).toBeInViewport({ ratio: 1 })
  expect(await details.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true)
})
