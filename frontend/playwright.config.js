import { mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { defineConfig, devices } from '@playwright/test'

const serviceLogs = fileURLToPath(new URL('../ci-artifacts/', import.meta.url))
mkdirSync(serviceLogs, { recursive: true })
const baseURL = process.env.E2E_BASE_URL || 'http://127.0.0.1:4173'
const backendURL = process.env.E2E_BACKEND_URL || 'http://127.0.0.1:8000/api/health/'
const timeout = Number(process.env.E2E_STARTUP_TIMEOUT_MS || 60_000)

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  forbidOnly: !!process.env.CI,
  timeout: 30_000,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [{
    name: 'chromium',
    use: {
      ...devices['Desktop Chrome'],
      launchOptions: {
        executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
      },
    },
  }],
  // Never reuse an unrelated server: readiness must belong to this run.
  // Redirection works in both Windows cmd and POSIX shells and preserves logs
  // even when a service fails before Playwright can open the page.
  webServer: [
    {
      cwd: '../backend',
      command: `${process.env.E2E_BACKEND_COMMAND || 'uv run python manage.py runserver 127.0.0.1:8000 --noreload'} > "${serviceLogs}/backend.log" 2>&1`,
      url: backendURL,
      timeout,
      reuseExistingServer: false,
    },
    {
      command: `${process.env.E2E_FRONTEND_COMMAND || 'npm run preview'} > "${serviceLogs}/frontend.log" 2>&1`,
      url: baseURL,
      timeout,
      reuseExistingServer: false,
    },
  ],
})
