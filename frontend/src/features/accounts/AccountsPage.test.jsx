import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import AccountsPage, { AccountDetails } from './AccountsPage'

const viewer = { id: 1, role: 'APPROVER' }
const accounts = [
  { id: 1, name: 'Reviewer', email: 'reviewer@example.com', role: 'APPROVER', birthday: '1990-06-12', staff_id: 'A001', department: 'People', year_joined: 2020 },
  { id: 2, name: 'Staff member', email: 'staff@example.com', role: 'STAFF', birthday: '1998-03-04', staff_id: 'S002', department: 'Operations', year_joined: 2024, password: 'never-show-password', password_hash: 'never-show-hash' },
]
const render = props => renderToStaticMarkup(<AccountsPage viewer={viewer} accounts={accounts} {...props} />)

describe('account list and private detail display', () => {
  it('lists accounts without birthdays, password fields or inputs', () => {
    const html = render()
    expect(html).toContain('staff@example.com')
    expect(html).toContain('S002')
    expect(html).not.toMatch(/1998-03-04|1990-06-12|never-show-password|never-show-hash|<input|<textarea|<select/)
  })
  it('shows one account in the drawer details without any password value', () => {
    const html = renderToStaticMarkup(<AccountDetails account={accounts[1]} />)
    expect(html).toContain('<time dateTime="1998-03-04">4 Mar 1998</time>')
    expect(html).toContain('Operations')
    expect(html).not.toMatch(/never-show-password|never-show-hash|<input/)
  })
  it('hides supplied accounts for Staff, missing identity and backend access errors', () => {
    for (const props of [{ viewer: { id: 2, role: 'STAFF' } }, { viewer: null }, { error: { code: 'not_authenticated' } }, { error: { code: 'permission_denied' } }]) {
      const html = render(props)
      expect(html).not.toMatch(/staff@example.com|reviewer@example.com|Try again/)
      expect(html).toContain('role="alert"')
    }
  })
  it('hides the list during loading or errors and offers retry only for a request failure', () => {
    for (const props of [{ isPending: true }, { error: { code: 'request_failed', message: 'internal-error' }, onRetry: () => {} }]) {
      expect(render(props)).not.toMatch(/staff@example.com|internal-error/)
    }
    expect(render({ error: {}, onRetry: () => {} })).toContain('Try again')
  })
  it('explains an empty list', () => {
    expect(render({ accounts: [] })).toContain('No accounts to display')
  })
})
