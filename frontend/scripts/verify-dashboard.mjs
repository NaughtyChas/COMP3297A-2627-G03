import { mkdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { chromium, expect } from '@playwright/test'

// Read-only product checks; authentication uses the actual Django session/CSRF flow.
const { values } = parseArgs({ options: {
  base: { type: 'string', default: 'http://127.0.0.1:5173' },
  password: { type: 'string' },
  staff: { type: 'string', default: 'alice.chan@example.com' },
  approver: { type: 'string', default: 'kevin.lau@example.com' },
} })
if (!values.password) throw new Error('Supply --password with the seed_demo password.')
const output = fileURLToPath(new URL(`../verify-output/dashboard-${Date.now()}/`, import.meta.url))
await mkdir(output, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH })
const results = []
const fields = [
  ['annual_leave_quota', 'Annual leave quota'],
  ['annual_leave_balance', 'Annual leave remaining'],
  ['sick_days_taken', 'Sick days taken'],
]
try {
  for (const width of [1280, 390]) {
    for (const theme of ['light', 'dark']) {
      const context = await browser.newContext({
        baseURL: values.base, viewport: { width, height: 900 }, colorScheme: theme,
        reducedMotion: 'reduce',
      })
      await context.addInitScript(theme => localStorage.setItem('leaveflow.theme', theme), theme)
      const page = await context.newPage()
      const errors = []
      page.on('pageerror', error => errors.push(error.message))
      // Approver -> Staff in one context exercises clearing the private account cache.
      for (const [role, email] of [['APPROVER', values.approver], ['STAFF', values.staff]]) {
        await page.goto('/')
        await page.getByRole('textbox', { name: 'Company email' }).fill(email)
        await page.locator('input[name="password"]').fill(values.password)
        const read = page.waitForResponse(response => new URL(response.url()).pathname === '/api/dashboard/')
        await page.getByRole('button', { name: 'Sign in', exact: true }).click()
        const response = await read
        expect(response.status()).toBe(200)
        expect(response.headers()['cache-control']).toContain('no-store')
        const { data } = await response.json()
        await expect(page).toHaveURL(/\/dashboard$/)
        const visibleFields = role === 'APPROVER'
          ? [...fields, ['pending_application_count', 'Pending applications']] : fields
        for (const [key, label] of visibleFields) {
          const card = page.locator('.dashboard-card').filter({ has: page.getByRole('heading', { name: label, exact: true }) })
          await expect(card.locator('.dashboard-value > span').first()).toHaveText(String(data[key]))
        }
        await expect(page.locator('.dashboard-card')).toHaveCount(visibleFields.length)
        if (role === 'STAFF') expect(data).not.toHaveProperty('pending_application_count')
        await expect(page.locator('time[datetime]')).toHaveAttribute('datetime', data.business_date)
        const refreshed = page.waitForResponse(response => new URL(response.url()).pathname === '/api/dashboard/')
        await page.getByRole('button', { name: 'Refresh', exact: true }).click()
        expect((await refreshed).status()).toBe(200)
        await expect(page.getByRole('button', { name: 'Refresh', exact: true })).toBeEnabled()
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
        expect(errors).toEqual([])
        const screenshot = `${output}/${role.toLowerCase()}-${width}-${theme}.png`
        await page.screenshot({ path: screenshot, fullPage: true, animations: 'disabled' })
        results.push({ role, width, theme, data, screenshot, pass: true })
        console.log(`PASS ${role} ${width}px ${theme}: real API totals, refresh, responsive layout`)
        await page.getByRole('button', { name: /^Account menu,/ }).click()
        await page.getByRole('menuitem', { name: /Sign out/ }).click()
        await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toBeVisible()
        await expect(page.locator('.dashboard-value')).toHaveCount(0)
      }
      await context.close()
    }
  }
} finally {
  await writeFile(`${output}/report.json`, JSON.stringify(results, null, 2))
  await browser.close()
  console.log(`Evidence: ${output}`)
}
