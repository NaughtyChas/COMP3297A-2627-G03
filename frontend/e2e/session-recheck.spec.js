import { expect, test } from '@playwright/test'
import { createServer } from 'vite'

const staff = { id: 101, role: 'STAFF', name: 'Example Staff' }
let server

test.beforeAll(async () => {
  server = await createServer({
    configFile: false,
    oxc: { jsx: { runtime: 'automatic' } },
    plugins: [{
      name: 'session-test-page',
      configureServer(server) {
        server.middlewares.use('/session-test', (_request, response) => {
          response.setHeader('Content-Type', 'text/html')
          response.end(`<div id="root"></div><script type="module">
            import { mountSession } from '/e2e/fixtures/session-screens.jsx';
            window.mountSession = mountSession;
          </script>`)
        })
      },
    }],
    server: { host: '127.0.0.1', port: 0, strictPort: false },
  })
  await server.listen()
})

test.afterAll(async () => {
  await server?.close()
})

test.beforeEach(async ({ page }) => {
  await page.goto(`${server.resolvedUrls.local[0]}session-test`)
  await page.waitForFunction(() => !!window.mountSession)
})

async function mount(page, signedOut = false) {
  await page.evaluate(signedOut => {
    window.sessionTest = window.mountSession({ signedOut })
  }, signedOut)
  await pending(page)
  await expect(page.getByRole('status')).toHaveText('Checking your session…')
  await page.evaluate(({ signedOut, staff }) => {
    if (signedOut) window.sessionTest.fail('not_authenticated')
    else window.sessionTest.succeed(staff)
  }, { signedOut, staff })
  await expect(page.getByRole('textbox', { name: signedOut ? 'Company email' : 'Draft' })).toBeVisible()
}

async function pending(page) {
  await page.waitForFunction(() => window.sessionTest.pending.length === 1)
}

async function refocus(page) {
  await page.evaluate(() => window.sessionTest.focus())
  await pending(page)
}

async function settle(page, user = staff) {
  await page.evaluate(user => window.sessionTest.succeed(user), user)
  await page.waitForFunction(() => window.sessionTest.isSettled())
}

test.describe('session screen state across identity checks', () => {
  test('keeps a draft mounted and visible through a focus recheck of the same identity', async ({ page }) => {
    await mount(page)
    const draft = page.getByRole('textbox', { name: 'Draft' })
    await draft.fill('Uncertain save: reload before writing')
    await draft.evaluate(node => { window.originalDraft = node })
    await refocus(page)
    await expect(draft).toBeVisible()
    await expect(page.getByText('Checking your session…')).toHaveCount(0)
    await settle(page)
    await expect(draft).toHaveValue('Uncertain save: reload before writing')
    expect(await draft.evaluate(node => node === window.originalDraft)).toBe(true)
  })

  for (const identity of [
    { id: 102, role: 'STAFF' },
    { id: 101, role: 'APPROVER' },
  ]) {
    test(`remounts and clears private data for ${identity.id}:${identity.role}`, async ({ page }) => {
      await mount(page)
      const draft = page.getByRole('textbox', { name: 'Draft' })
      await draft.fill('Private draft')
      await draft.evaluate(node => { window.originalDraft = node })
      await page.evaluate(() => window.sessionTest.seedPrivateData())
      await refocus(page)
      await settle(page, { ...staff, ...identity })
      await expect(draft).toHaveValue('')
      expect(await draft.evaluate(node => node === window.originalDraft)).toBe(false)
      expect(await page.evaluate(() => window.sessionTest.hasPrivateData())).toBe(false)
    })
  }

  for (const identity of ['same', 'different']) {
    test(`hides a failed check and preserves state only for a ${identity} identity retry`, async ({ page }) => {
      await mount(page)
      const draft = page.locator('input[aria-label="Draft"]')
      await draft.fill('Keep this draft')
      await draft.evaluate(node => { window.originalDraft = node })
      await refocus(page)
      await page.evaluate(() => window.sessionTest.fail())
      await expect(page.getByRole('heading', { name: 'Unable to check your session' })).toBeVisible()
      await expect(draft).toBeHidden()
      expect(await draft.evaluate(node => !!node.closest('[hidden][inert]'))).toBe(true)
      await draft.evaluate(node => node.focus())
      expect(await draft.evaluate(node => document.activeElement === node)).toBe(false)
      await page.getByRole('button', { name: 'Try again' }).click()
      await pending(page)
      await expect(draft).toBeHidden()
      await settle(page, identity === 'same' ? staff : { ...staff, id: 102 })
      await expect(draft).toBeVisible()
      await expect(draft).toHaveValue(identity === 'same' ? 'Keep this draft' : '')
      expect(await draft.evaluate(node => node === window.originalDraft)).toBe(identity === 'same')
    })
  }

  test('redirects an expired identity to sign-in with the existing notice', async ({ page }) => {
    await mount(page)
    await refocus(page)
    await page.evaluate(() => window.sessionTest.fail('not_authenticated'))
    await expect(page.getByRole('textbox', { name: 'Company email' })).toBeVisible()
    await expect(page.getByRole('status')).toHaveText('Your session has ended. Please sign in again.')
    await expect(page.locator('input[aria-label="Draft"]')).toHaveCount(0)
  })

  test('keeps the signed-out form mounted during a focus recheck', async ({ page }) => {
    await mount(page, true)
    const email = page.getByRole('textbox', { name: 'Company email' })
    await email.fill('unfinished@example.com')
    await email.evaluate(node => { window.originalEmail = node })
    await refocus(page)
    await expect(email).toBeVisible()
    await expect(page.getByText('Checking your session…')).toHaveCount(0)
    await page.evaluate(() => window.sessionTest.fail('not_authenticated'))
    await page.waitForFunction(() => window.sessionTest.isSettled())
    await expect(email).toHaveValue('unfinished@example.com')
    expect(await email.evaluate(node => node === window.originalEmail)).toBe(true)
  })
})
