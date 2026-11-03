import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'

import AppShell from './AppShell'

const navigation = [
  { label: 'My profile', to: '/profile', end: true },
  { label: 'Approval queue', to: '/approvals', roles: ['APPROVER'] },
]

const render = props => renderToStaticMarkup(
  <MemoryRouter initialEntries={['/profile']}>
    <AppShell navigation={navigation} {...props}>
      <h1>Page content</h1>
    </AppShell>
  </MemoryRouter>,
)

describe('shared application layout', () => {
  it('marks the current route and keeps approver-only navigation out of staff menus', () => {
    const html = render({ user: { name: 'Example Staff', role: 'STAFF' } })
    expect(html).toContain('Example Staff')
    expect(html).toContain('aria-current="page"')
    expect(html).toContain('My profile')
    expect(html).not.toContain('Approval queue')
  })

  it('allows an approver to see staff navigation as well as approver navigation', () => {
    const html = render({ user: { name: 'Example Approver', role: 'APPROVER' } })
    expect(html).toContain('My profile')
    expect(html).toContain('Approval queue')
  })

  it('does not invent an identity or expose private navigation without a current user', () => {
    const html = render({ isPending: true })
    expect(html).toContain('Loading account…')
    expect(html).not.toContain('My profile')
    expect(html).not.toContain('Approval queue')
  })

  it('provides one main content landmark and a keyboard skip destination', () => {
    const html = render({ user: { name: 'Example Staff', role: 'STAFF' } })
    expect(html.match(/<main\b/g)).toHaveLength(1)
    expect(html).toContain('href="#app-content"')
    expect(html).toContain('id="app-content"')
    expect(html).toContain('<h1>Page content</h1>')
  })
})
