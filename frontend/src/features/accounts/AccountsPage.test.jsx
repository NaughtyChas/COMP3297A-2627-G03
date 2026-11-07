import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import AccountsPage from './AccountsPage'

const viewer = { id: 1, role: 'APPROVER' }
const accounts = [
  { id: 1, name: 'Reviewer', email: 'reviewer@example.com', role: 'APPROVER', birthday: '1990-06-12', staff_id: 'A001', department: 'People', year_joined: 2020 },
  { id: 2, name: 'Staff member', email: 'staff@example.com', role: 'STAFF', birthday: '1998-03-04', staff_id: 'S002', department: 'Operations', year_joined: 2024, password: 'never-show-password', password_hash: 'never-show-hash' },
]
const render = props => renderToStaticMarkup(<AccountsPage viewer={viewer} accounts={accounts} selectedId={2} {...props} />)

describe('account selection and private detail display', () => {
  it('shows only the selected account details and never renders password fields or values', () => {
    const html = render()
    expect(html).toContain('<time dateTime="1998-03-04">1998-03-04</time>')
    expect(html).not.toContain('1990-06-12')
    expect(html).toContain('aria-pressed="true"')
    expect(html).not.toMatch(/never-show-password|never-show-hash|<input|<textarea|<select/)
  })
  it('hides supplied accounts for Staff, missing identity and backend access errors', () => {
    for (const props of [{ viewer: { id: 2, role: 'STAFF' } }, { viewer: null }, { error: { code: 'not_authenticated' } }, { error: { code: 'permission_denied' } }]) {
      const html = render(props)
      expect(html).not.toMatch(/staff@example.com|reviewer@example.com|1998-03-04|Try again/)
      expect(html).toContain('role="alert"')
    }
  })
  it('hides prior selection during loading or errors and offers retry only for a request failure', () => {
    for (const props of [{ isPending: true }, { error: { code: 'request_failed', message: 'internal-error' }, onRetry: () => {} }]) {
      expect(render(props)).not.toMatch(/staff@example.com|1998-03-04|internal-error/)
    }
    expect(render({ error: {}, onRetry: () => {} })).toContain('Try again')
  })
  it('does not retain details for a selection missing from the current list', () => {
    expect(render({ selectedId: 999 })).toContain('Select an account')
    expect(render({ selectedId: 999 })).not.toContain('1998-03-04')
    expect(render({ accounts: [] })).toContain('No accounts to display')
  })
})
