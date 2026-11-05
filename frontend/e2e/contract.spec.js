import { expect, test } from '@playwright/test'
import { useContract } from './contract.js'

test('staff profile renders the contract user', async ({ page }) => {
  await useContract(page, { actor: 'alice' })
  await page.goto('/')
  // Preview serves the app only at "/", so open the profile by client navigation.
  await page.evaluate(() => {
    window.history.pushState({}, '', '/profile')
    window.dispatchEvent(new PopStateEvent('popstate'))
  })
  await expect(page.getByRole('heading', { name: 'Alice Chan', exact: true })).toBeVisible()
  await expect(page.locator('.profile-fields')).toContainText('alice.chan@example.com')
  await expect(page.locator('.profile-fields')).toContainText('S101')
  expect(await page.pageErrors()).toEqual([])
})

test('approver sees the Accounts navigation entry', async ({ page }) => {
  await useContract(page, { actor: 'kevin' })
  await page.goto('/')
  await expect(page.getByRole('link', { name: 'Accounts', exact: true })).toBeVisible()
  await expect(page.locator('.app-account-name')).toHaveText('Kevin Lau')
  expect(await page.pageErrors()).toEqual([])
})

test('invalid credentials from the contract appear inline on sign-in', async ({ page }) => {
  await useContract(page, {
    actor: 'anonymous', overrides: { 'POST /auth/login/': 'wrong_password' },
  })
  await page.goto('/')
  await page.getByRole('textbox', { name: 'Company email' }).fill('alice.chan@example.com')
  await page.locator('input[name="password"]').fill('Cedar!River9-Lantern')
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page.getByRole('alert')).toHaveText('The email or password is incorrect.')
  await expect(page).toHaveURL(/\/sign-in$/)
  expect(await page.pageErrors()).toEqual([])
})
