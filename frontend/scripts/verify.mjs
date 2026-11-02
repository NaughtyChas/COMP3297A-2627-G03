import { mkdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { join } from 'node:path'
import { chromium } from '@playwright/test'
import { actors, storageKey } from '../src/mocks/state.js'

const { values } = parseArgs({ options: {
  path: { type: 'string' }, as: { type: 'string', default: 'alice' },
  base: { type: 'string', default: 'http://127.0.0.1:5173' },
  email: { type: 'string' }, password: { type: 'string' },
} })

// Git Bash rewrites a leading slash into its install folder, so "profile" works too.
if (/^[A-Za-z]:[\\/]/.test(values.path ?? '')) {
  throw new Error(`Got a Windows path (${values.path}); Git Bash rewrites a leading slash. Use --path profile instead.`)
}
const pagePath = values.path && !values.path.startsWith('/') ? `/${values.path}` : values.path
if (!pagePath || pagePath.startsWith('//')) {
  throw new Error('Usage: npm run verify -- --path /profile [--as alice] [--base http://127.0.0.1:5173] [--email EMAIL --password PASSWORD]')
}
if (Boolean(values.email) !== Boolean(values.password)) throw new Error('Supply both --email and --password.')
if (!actors.some(actor => actor.key === values.as)) throw new Error(`Unknown actor: ${values.as}`)
const base = new URL(values.base)
if (!['http:', 'https:'].includes(base.protocol)) throw new Error('--base must be an HTTP or HTTPS URL.')
const destination = new URL(pagePath, base)
const timestamp = new Date().toISOString().replace(/[:.]/g, '-')
const output = fileURLToPath(new URL(`../verify-output/${timestamp}/`, import.meta.url))
await mkdir(output, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH })
const results = []
try {
  const probe = await browser.newContext()
  const source = await probe.request.get(new URL('/src/main.jsx', base).href)
  const isMock = source.ok() && /["']MODE["']\s*:\s*["']mock["']/.test(await source.text())
  await probe.close()
  console.log(`Checking ${destination.href} against ${isMock ? `mock mode as ${values.as}` : 'the real backend'}.`)

  for (const width of [1280, 390]) {
    for (const theme of ['light', 'dark']) {
      const context = await browser.newContext({ viewport: { width, height: 900 }, colorScheme: theme })
      const page = await context.newPage()
      const result = { width, theme, consoleErrors: [], pageErrors: [], failedApiRequests: [], checks: [] }
      const completedApi = new Set()
      let signingIn = !isMock && Boolean(values.email)
      page.on('console', message => {
        if (message.type() === 'error') result.consoleErrors.push({
          message: message.text(),
          expected: (signingIn || (isMock && values.as === 'anonymous')) && /Failed to load resource:.*403/.test(message.text()),
        })
      })
      page.on('pageerror', error => result.pageErrors.push(error.message))
      page.on('requestfailed', request => {
        if (/^\/api(?:\/|$)/.test(new URL(request.url()).pathname)) {
          result.failedApiRequests.push({ url: request.url(), method: request.method(), error: request.failure()?.errorText })
        }
      })
      page.on('response', response => {
        const path = new URL(response.url()).pathname
        const expected = response.status() === 403 && path === '/api/auth/me/'
          && (signingIn || (isMock && values.as === 'anonymous'))
        if (response.status() < 400 || expected) completedApi.add(`${response.request().method()} ${response.url()}`)
        if (/^\/api(?:\/|$)/.test(path) && response.status() >= 400) {
          result.failedApiRequests.push({
            url: response.url(), method: response.request().method(), status: response.status(),
            expected,
          })
        }
      })
      await context.addInitScript(({ theme, isMock, actor, storageKey }) => {
        localStorage.setItem('leaveflow.theme', theme)
        if (isMock) sessionStorage.setItem(storageKey, JSON.stringify({ actor, overrides: {} }))
      }, { theme, isMock, actor: values.as, storageKey })
      try {
        if (signingIn) {
          await page.goto(new URL('/', base).href)
          await page.getByRole('textbox', { name: 'Company email' }).fill(values.email)
          await page.locator('input[name="password"]').fill(values.password)
          await page.getByRole('button', { name: 'Sign in', exact: true }).click()
          await page.getByRole('button', { name: /^Account menu, / }).waitFor()
          signingIn = false
        }
        await page.goto(destination.href)
        await page.locator('[data-app-ready]').waitFor()
        await page.waitForLoadState('networkidle')
        await page.evaluate(() => document.fonts.ready)
        const dimensions = await page.evaluate(() => ({
          viewport: innerWidth, content: document.documentElement.scrollWidth,
          theme: document.documentElement.dataset.theme,
        }))
        result.checks.push({ name: 'No horizontal overflow', pass: dimensions.content <= dimensions.viewport + 1, ...dimensions })
        result.checks.push({ name: `${theme} theme applied`, pass: dimensions.theme === theme })
        result.checks.push({ name: 'Requested page rendered', pass: new URL(page.url()).pathname === destination.pathname })
      } catch (error) {
        result.checks.push({ name: 'Page loaded', pass: false, error: error.message })
      }
      const screenshot = join(output, `${width}-${theme}.png`)
      await page.screenshot({ path: screenshot, fullPage: true, animations: 'disabled' })
      result.screenshot = screenshot
      // StrictMode cancels its initial session read and starts a replacement.
      // Keep the cancellation in the report, but require a completed replacement.
      for (const request of result.failedApiRequests) {
        if (request.error === 'net::ERR_ABORTED' && completedApi.has(`${request.method} ${request.url}`)) request.expected = true
      }
      result.checks.push(
        { name: 'No console errors', pass: !result.consoleErrors.some(error => !error.expected) },
        { name: 'No page errors', pass: result.pageErrors.length === 0 },
        { name: 'No failed API requests', pass: !result.failedApiRequests.some(request => !request.expected) },
      )
      results.push(result)
      for (const check of result.checks) console.log(`${check.pass ? 'PASS' : 'FAIL'} ${width}px ${theme}: ${check.name}${check.error ? ` (${check.error})` : ''}`)
      console.log(`Screenshot: ${screenshot}`)
      await context.close()
    }
  }
} finally {
  await browser.close()
  const report = join(output, 'report.json')
  await writeFile(report, JSON.stringify({ url: destination.href, results }, null, 2) + '\n')
  console.log(`Report: ${report}`)
}
const passed = results.length === 4 && results.every(result => result.checks.every(check => check.pass))
console.log(`${passed ? 'PASS' : 'FAIL'} Verification completed.`)
if (!passed) process.exitCode = 1
