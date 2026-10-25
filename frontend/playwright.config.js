import { mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { defineConfig, devices } from '@playwright/test'

const serviceLogs = fileURLToPath(new URL('../ci-artifacts/', import.meta.url))
mkdirSync(serviceLogs, { recursive: true })
const target = process.env.E2E_TARGET || 'preview'
if (!['preview', 'source', 'external'].includes(target)) {
  throw new Error('E2E_TARGET must be preview, source or external.')
}
if (target === 'external' && !process.env.E2E_BASE_URL) {
  throw new Error('The external target requires E2E_BASE_URL.')
}
const baseURL = process.env.E2E_BASE_URL || (target === 'source'
  ? 'http://127.0.0.1:8010' : 'http://127.0.0.1:4173')
const backendURL = process.env.E2E_BACKEND_URL || (target === 'source'
  ? `${baseURL}/api/health/` : 'http://127.0.0.1:8000/api/health/')
const timeout = Number(process.env.E2E_STARTUP_TIMEOUT_MS || 60_000)
const backendCommand = process.env.E2E_BACKEND_COMMAND || (target === 'source'
  ? 'uv run --no-dev waitress-serve --listen=127.0.0.1:8010 config.wsgi:application'
  : 'uv run python manage.py runserver 127.0.0.1:8000 --noreload')

// The source target uses files prepared by the README deployment commands.
// External targets, such as Compose, own their server lifecycle.
// Never reuse an unrelated server: readiness must belong to this run.
// Shell redirection preserves logs on Windows and POSIX, even at startup failure.
const webServer = target === 'external' ? [] : [{
  cwd: '../backend',
  command: `${backendCommand} > "${serviceLogs}/${target}-backend.log" 2>&1`,
  url: backendURL,
  timeout,
  reuseExistingServer: false,
}]
if (target === 'preview') {
  webServer.push({
    command: `${process.env.E2E_FRONTEND_COMMAND || 'npm run preview'} > "${serviceLogs}/preview-frontend.log" 2>&1`,
    url: baseURL,
    timeout,
    reuseExistingServer: false,
  })
}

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
  webServer,
})
