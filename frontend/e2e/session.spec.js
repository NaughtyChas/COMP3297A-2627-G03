import { expect, test } from '@playwright/test'

// Contract-level frontend tests mock authentication for controlled session states.
// startup.spec.js checks the real Django connection.
const staff = {
  id: 101, name: 'Alex Morgan', email: 'staff@example.com', role: 'STAFF',
  birthday: '1998-03-04', staff_id: 'TEST-001', department: 'Operations',
  year_joined: 2024, annual_leave_quota: 12, sick_leave_quota: 14,
}
const approver = { ...staff, id: 102, name: 'Taylor Lee', email: 'approver@example.com', role: 'APPROVER', staff_id: 'TEST-002' }

async function mockAuth(page) {
  const state = { user: null, meFailure: null, loginFailure: null, logoutFailure: null, calls: [], csrf: 0 }
  await page.route('**/api/**', async route => {
    const request = route.request()
    const path = new URL(request.url()).pathname
    const fail = (code, status = 403) => route.fulfill({ status, json: { error: { code, message: 'Test failure.', fields: {} } } })
    if (path === '/api/csrf/') {
      state.csrf += 1
      return route.fulfill({ json: { data: { csrf_token: `test-token-${state.csrf}` } } })
    }
    if (path === '/api/dashboard/') {
      return route.fulfill({ json: { data: {
        business_date: '2026-11-02', year: 2026,
        annual_leave_quota: 12, annual_leave_balance: 7, sick_days_taken: 0,
        ...(state.user?.role === 'APPROVER' ? { pending_application_count: 3 } : {}),
      } } })
    }
    if (path === '/api/leave-applications/') return route.fulfill({ json: { data: { items: [] } } })
    if (path === '/api/approvals/') return route.fulfill({ json: { data: { items: [] } } })
    if (!path.startsWith('/api/auth/')) return route.continue()
    state.calls.push({ path, method: request.method(), csrf: request.headers()['x-csrftoken'] })
    if (path === '/api/auth/me/') {
      if (state.meFailure) return fail(state.meFailure, state.meFailure === 'not_found' ? 404 : 403)
      return state.user ? route.fulfill({ json: { data: state.user } }) : fail('not_authenticated')
    }
    if (path === '/api/auth/login/') {
      const body = request.postDataJSON()
      if (!['staff@example.com', 'approver@example.com'].includes(body.email) || body.password !== 'test-only') {
        return fail('invalid_credentials', 401)
      }
      state.user = body.email === staff.email ? staff : approver
      if (state.loginFailure === 'lost-response') return route.abort('failed')
      return route.fulfill({ json: { data: state.user } })
    }
    if (path === '/api/auth/logout/') {
      if (state.logoutFailure === 'before-write') return route.abort('failed')
      state.user = null
      if (state.logoutFailure === 'lost-response') return route.abort('failed')
      return route.fulfill({ status: 204 })
    }
    return fail('not_found', 404)
  })
  return state
}

async function navigate(page, path) {
  // Vite's production preview has an asset-base redirect at initial load;
  // client navigation uses the same product routes as source/Docker hosting.
  await page.evaluate(path => {
    window.history.pushState({}, '', path)
    window.dispatchEvent(new PopStateEvent('popstate'))
  }, path)
}

async function start(page, path = '/profile') {
  await page.goto('/')
  await expect(page.locator('[data-app-ready]')).toBeVisible()
  await navigate(page, path)
  expect(await page.evaluate(() => [localStorage.length, sessionStorage.length])).toEqual([0, 0])
}

async function signIn(page, email = staff.email, password = 'test-only') {
  await expect(page.getByRole('heading', { name: 'Sign in to LeaveFlowSE', exact: true })).toBeVisible()
  await page.getByRole('textbox', { name: 'Company email' }).fill(email)
  await page.locator('input[name="password"]').fill(password)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
}

async function signOut(page) {
  await page.getByRole('button', { name: /^Account menu, / }).click()
  await page.getByRole('menuitem', { name: 'Sign out', exact: true }).click()
}

test.afterEach(async ({ page }) => {
  expect(await page.pageErrors()).toEqual([])
})

test('shared identity, credentials feedback, sign-out and a different account', async ({ page }) => {
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  const state = await mockAuth(page)
  await start(page)
  await expect(page).toHaveURL(/\/sign-in$/)
  await signIn(page, staff.email, 'wrong')
  await expect(page.getByRole('alert')).toHaveText('The email or password is incorrect.')
  await signIn(page)
  await expect(page).toHaveURL(/\/dashboard$/)
  await expect(page.getByRole('heading', { name: 'Overview', exact: true })).toBeVisible()
  await expect(page.locator('.app-account-name')).toHaveText(staff.name)
  await navigate(page, '/profile')
  await expect(page.locator('.profile-fields')).toContainText(staff.email)
  await expect(page.getByRole('main')).toHaveCount(1)
  await signOut(page)
  await expect(page).toHaveURL(/\/sign-in$/)
  await expect(page.getByText(staff.name, { exact: true })).toHaveCount(0)
  await navigate(page, '/profile')
  await expect(page).toHaveURL(/\/sign-in$/)
  await signIn(page, approver.email)
  await expect(page.locator('.app-account-name')).toHaveText(approver.name)
  await expect(page.locator('.app-role')).toHaveText('Approver')
  await navigate(page, '/profile')
  await expect(page.locator('.profile-fields')).not.toContainText(staff.email)
  const writes = state.calls.filter(call => call.method === 'POST')
  expect(writes.map(call => call.path)).toEqual(['/api/auth/login/', '/api/auth/login/', '/api/auth/logout/', '/api/auth/login/'])
  expect(writes.every(call => call.csrf)).toBe(true)
  expect(writes[2].csrf).not.toBe(writes[1].csrf)
  expect(await page.evaluate(() => [localStorage.length, sessionStorage.length])).toEqual([0, 0])
  expect(errors).toEqual([])
})

test('restores an existing session and hides it when the next check finds expiry', async ({ page }) => {
  const state = await mockAuth(page)
  state.user = staff
  await start(page)
  await expect(page.locator('.app-account-name')).toHaveText(staff.name)
  state.user = null
  await navigate(page, '/')
  await expect(page).toHaveURL(/\/sign-in$/)
  await expect(page.getByRole('heading', { name: 'Sign in to LeaveFlowSE', exact: true })).toBeVisible()
  await expect(page.getByRole('status')).toHaveText('Your session has ended. Please sign in again.')
  await expect(page.getByText(staff.name, { exact: true })).toHaveCount(0)
})

test('a missing or forbidden current-user endpoint is recoverable, not treated as signed out', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  const state = await mockAuth(page)
  state.meFailure = 'not_found'
  await start(page)
  await expect(page.getByRole('heading', { name: 'Unable to check your session' })).toBeVisible()
  await expect(page).toHaveURL(/\/profile$/)
  await expect(page.locator('input[name="password"]')).toHaveCount(0)
  state.meFailure = 'permission_denied'
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.getByRole('heading', { name: 'Unable to check your session' })).toBeVisible()
  await expect(page.getByRole('dialog', { name: 'Navigation', exact: true })).toHaveCount(0)
  state.meFailure = null
  state.user = staff
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.locator('.app-account-name')).toHaveText(staff.name)
  await expect(page.getByRole('dialog', { name: 'Navigation', exact: true })).toHaveCount(0)
})

test('a failed sign-out rechecks the server and does not replay the write', async ({ page }) => {
  const state = await mockAuth(page)
  state.user = staff
  state.logoutFailure = 'before-write'
  await start(page)
  await signOut(page)
  await expect(page.locator('.app-account-name')).toHaveText(staff.name)
  await expect(page.getByRole('status')).toContainText('Sign-out could not be confirmed')
  expect(state.calls.filter(call => call.path === '/api/auth/logout/')).toHaveLength(1)
  state.logoutFailure = 'lost-response'
  await signOut(page)
  await expect(page).toHaveURL(/\/sign-in$/)
  await expect(page.getByText(staff.name, { exact: true })).toHaveCount(0)
  expect(state.calls.filter(call => call.path === '/api/auth/logout/')).toHaveLength(2)
  await expect(page.getByText('Sign-out could not be confirmed.', { exact: false })).toHaveCount(0)
})

test('a lost login response recovers the confirmed identity without replaying credentials', async ({ page }) => {
  const state = await mockAuth(page)
  state.loginFailure = 'lost-response'
  await start(page, '/sign-in')
  await signIn(page)
  await expect(page.locator('.app-account-name')).toHaveText(staff.name)
  expect(state.calls.filter(call => call.path === '/api/auth/login/')).toHaveLength(1)
})

test('staff can open and dismiss the navigation drawer at 390px', async ({ page }) => {
  const consoleMessages = []
  page.on('console', message => {
    if (['warning', 'error'].includes(message.type())) consoleMessages.push(message.text())
  })
  await page.setViewportSize({ width: 390, height: 844 })
  const state = await mockAuth(page)
  state.user = staff
  await start(page)
  await expect(page.locator('.app-account-name')).toHaveText(staff.name)
  await expect(page.locator('.app-sidebar')).toBeHidden()
  const controls = [
    page.getByRole('button', { name: 'Open navigation menu', exact: true }),
    page.getByRole('button', { name: /^Switch to (dark|light) theme$/ }),
    page.getByRole('button', { name: `Account menu, ${staff.name}`, exact: true }),
  ]
  const ids = (await Promise.all(controls.map(control => control.getAttribute('id')))).filter(Boolean)
  expect(new Set(ids).size).toBe(ids.length)
  await page.getByRole('button', { name: 'Open navigation menu', exact: true }).click()
  const drawer = page.getByRole('dialog', { name: 'Navigation', exact: true })
  await expect(drawer).toBeVisible()
  const navigation = drawer.getByRole('navigation', { name: 'Main navigation', exact: true })
  await expect(navigation.getByRole('link', { name: 'Profile', exact: true })).toBeVisible()
  for (let index = 0; index < 6; index += 1) {
    await page.keyboard.press('Tab')
    expect(await drawer.evaluate(element => element.contains(document.activeElement))).toBe(true)
  }
  await page.keyboard.press('Shift+Tab')
  expect(await drawer.evaluate(element => element.contains(document.activeElement))).toBe(true)
  await page.keyboard.press('Escape')
  await expect(drawer).toBeHidden()
  await expect(page.getByRole('button', { name: 'Open navigation menu', exact: true })).toBeFocused()
  await page.getByRole('button', { name: 'Open navigation menu', exact: true }).click()
  await expect(drawer).toBeVisible()
  await navigation.getByRole('link', { name: 'Profile', exact: true }).click()
  await expect(drawer).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Open navigation menu', exact: true })).toBeFocused()
  await page.getByRole('button', { name: 'Open navigation menu', exact: true }).click()
  await expect(drawer).toBeVisible()
  await navigate(page, '/sign-in')
  await expect(page).toHaveURL(/\/dashboard$/)
  await expect(drawer).toHaveCount(0)
  await page.getByRole('button', { name: 'Open navigation menu', exact: true }).click()
  await expect(drawer).toBeVisible()
  await expect(page.locator('[data-slot="drawer-backdrop"]')).not.toHaveAttribute('data-entering', 'true')
  await expect(page.locator('[data-slot="drawer-content"]')).not.toHaveAttribute('data-entering', 'true')
  await page.setViewportSize({ width: 1280, height: 800 })
  await expect(drawer).toHaveCount(0)
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(drawer).toHaveCount(0)
  expect(consoleMessages).toEqual([])
})

test('header controls keep separate identities and theme presses leave navigation closed at 1280px', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.emulateMedia({ colorScheme: 'light' })
  const consoleMessages = []
  page.on('console', message => {
    if (['warning', 'error'].includes(message.type())) consoleMessages.push(message.text())
  })
  const state = await mockAuth(page)
  state.user = staff
  await start(page)
  const account = page.getByRole('button', { name: `Account menu, ${staff.name}`, exact: true })
  const theme = page.getByRole('button', { name: /^Switch to (dark|light) theme$/ })
  const menu = page.getByRole('button', { name: 'Open navigation menu', exact: true, includeHidden: true })
  await expect(account).toBeVisible()
  await expect(page.locator('.app-account-trigger')).toHaveAccessibleName(`Account menu, ${staff.name}`)
  // The drawer and its menu button exist only in the narrow layout.
  await expect(menu).toHaveCount(0)
  const ids = (await Promise.all([theme, account].map(control => control.getAttribute('id')))).filter(Boolean)
  expect(new Set(ids).size).toBe(ids.length)
  const drawer = page.getByRole('dialog', { name: 'Navigation', exact: true })
  await theme.click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await expect(drawer).toHaveCount(0)
  await expect(theme).toBeFocused()
  await theme.press('Enter')
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  await expect(drawer).toHaveCount(0)
  await expect(theme).toBeFocused()
  await account.click()
  await expect(page.getByRole('menuitem', { name: 'Sign out', exact: true })).toBeVisible()
  await expect(drawer).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(account).toBeFocused()
  expect(consoleMessages).toEqual([])
})

test('an explicit dark theme choice survives reload', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' })
  const state = await mockAuth(page)
  state.user = staff
  await start(page)
  await page.getByRole('button', { name: 'Switch to dark theme', exact: true }).click()
  const expectDarkTheme = async () => {
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
    await expect(page.locator('html')).toHaveClass(/\bdark\b/)
    expect(await page.evaluate(() => ({ ...localStorage }))).toEqual({ 'leaveflow.theme': 'dark' })
    expect(await page.evaluate(() => sessionStorage.length)).toBe(0)
  }
  await expectDarkTheme()
  // Reload the preview entry so Vite resolves assets beneath its build base.
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Overview', exact: true })).toBeVisible()
  await expectDarkTheme()
  await expect(page.getByRole('button', { name: 'Switch to light theme', exact: true })).toBeVisible()
})
