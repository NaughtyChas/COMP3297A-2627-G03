import { Button } from '@heroui/react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'

import AppShell from './AppShell'
import { isScreenAvailable } from './routes'

const navigation = [
  { key: 'profile', label: 'Profile', to: '/profile', end: true, section: 'staff', icon: 'profile', title: 'Profile' },
  { key: 'approvals', label: 'Approvals', to: '/approvals', roles: ['APPROVER'], section: 'approver', icon: 'approvals', title: 'Approvals' },
]

const render = (props, children = <h1>Page content</h1>) => renderToStaticMarkup(
  <MemoryRouter initialEntries={['/profile']}>
    <AppShell navigation={navigation} {...props}>
      {children}
    </AppShell>
  </MemoryRouter>,
)

describe('shared application layout', () => {
  it('keeps the drawer trigger context away from other header controls and page buttons', () => {
    const html = render(
      { user: { name: 'Example Staff', role: 'STAFF' } },
      <Button>Try again</Button>,
    )
    const buttons = html.match(/<button\b[^>]*>.*?<\/button>/g)
    const menu = buttons.find(button => button.includes('aria-label="Open navigation menu"'))
    const theme = buttons.find(button => button.includes('aria-label="Switch to dark theme"'))
    const account = buttons.find(button => button.includes('aria-label="Account menu, Example Staff"'))
    const retry = buttons.find(button => button.includes('Try again'))
    expect(menu).toContain('aria-expanded="false"')
    expect(account).toBeDefined()
    for (const button of [theme, retry]) {
      expect(button).toBeDefined()
      expect(button).not.toContain('aria-expanded=')
    }
    const ids = [menu, theme, account, retry]
      .map(button => button.match(/\bid="([^"]+)"/)?.[1])
      .filter(Boolean)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('marks the current route and keeps approver-only navigation out of staff menus', () => {
    const html = render({ user: { name: 'Example Staff', role: 'STAFF' } })
    expect(html).toContain('Example Staff')
    expect(html).toMatch(/<a\b[^>]*aria-current="page"[^>]*href="\/profile"/)
    expect(html).toContain('app-nav-label">Profile</span>')
    expect(html).not.toContain('href="/approvals"')
  })

  it('allows an approver to see staff navigation as well as approver navigation', () => {
    const html = render({ user: { name: 'Example Approver', role: 'APPROVER' } })
    expect(html).toContain('href="/profile"')
    expect(html).toContain('href="/approvals"')
  })

  it('does not invent an identity or expose private navigation without a current user', () => {
    const html = render({ isPending: true })
    expect(html).toContain('Loading account…')
    expect(html).not.toContain('href="/profile"')
    expect(html).not.toContain('href="/approvals"')
    expect(html).not.toContain('Example Staff')
    expect(html).not.toContain('app-account-trigger')
    expect(html).not.toContain('aria-label="Main navigation"')
  })

  it('provides one main content landmark and a keyboard skip destination', () => {
    const html = render({ user: { name: 'Example Staff', role: 'STAFF' } })
    expect(html.match(/<main\b/g)).toHaveLength(1)
    expect(html).toContain('href="#app-content"')
    expect(html).toContain('id="app-content"')
    expect(html).toContain('<h1>Page content</h1>')
  })

  it('renders a positive badge only on the matching navigation item', () => {
    const html = render({
      user: { name: 'Example Approver', role: 'APPROVER' },
      badges: { approvals: 3, profile: 0, unknown: 7 },
    })
    const links = html.match(/<a\b[^>]*class="app-nav-link[^>]*>.*?<\/a>/g)
    const profile = links.find(link => link.includes('href="/profile"'))
    const approvals = links.find(link => link.includes('href="/approvals"'))
    expect(profile).not.toContain('app-nav-badge')
    expect(approvals).toContain('app-nav-badge">3<span class="sr-only"> pending</span>')
    expect(html.match(/class="app-nav-badge"/g)).toHaveLength(1)
  })

  it('omits badges for missing, zero or negative counts', () => {
    for (const badges of [undefined, {}, { profile: 0, approvals: -1 }]) {
      expect(render({ user: { name: 'Example Approver', role: 'APPROVER' }, badges }))
        .not.toContain('app-nav-badge')
    }
  })

  it('links to New request only once that screen is available', () => {
    const html = render({ user: { name: 'Example Staff', role: 'STAFF' } })
    expect(html.includes('href="/requests/new"')).toBe(isScreenAvailable('requestNew'))
  })
})
