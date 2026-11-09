import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import ProfilePage from './ProfilePage'

const user = {
  id: 3,
  name: 'Example Staff',
  email: 'staff@example.com',
  birthday: '1998-03-04',
  staff_id: 'S003',
  department: 'Operations',
  year_joined: 2024,
  annual_leave_quota: 12,
  sick_leave_quota: 14,
}

const render = props => renderToStaticMarkup(<ProfilePage {...props} />)

describe('personal profile display', () => {
  it('shows the six fields, preserves the date-only birthday, and remains read-only', () => {
    const html = render({ user: { ...user, password: 'never-display-this' } })
    for (const value of ['Example Staff', 'staff@example.com', 'S003', 'Operations', '2024']) {
      expect(html).toContain(value)
    }
    expect(html).toContain('<time dateTime="1998-03-04">4 Mar 1998</time>')
    expect(html).not.toMatch(/<input|<textarea|<select|never-display-this/)
  })

  it('uses returned entitlement values, including zero, without calculating balances', () => {
    const html = render({ user: { ...user, annual_leave_quota: 0, sick_leave_quota: 9 } })
    expect(html).toContain('profile-quota-value">0</span>')
    expect(html).toContain('profile-quota-value">9</span>')
    expect(html).not.toContain('profile-quota-value">12</span>')
    expect(html).not.toContain('profile-quota-value">14</span>')
  })

  it('does not invent default quotas if the response omits them', () => {
    const html = render({ user: { ...user, annual_leave_quota: undefined, sick_leave_quota: null } })
    expect(html.match(/Not available/g)).toHaveLength(2)
    expect(html).not.toContain('days / year')
  })

  it('hides supplied private details while pending or after a request error', () => {
    for (const state of [{ isPending: true }, { error: { code: 'request_failed' } }]) {
      const html = render({ user, ...state, onRetry: () => {} })
      expect(html).not.toContain('staff@example.com')
      expect(html).not.toContain('S003')
    }
    expect(render({ user, isPending: true })).toContain('role="status"')
    expect(render({ user, error: {}, onRetry: () => {} })).toContain('Try again')
  })

  it('handles an expired session without showing stale data or a misleading retry', () => {
    const html = render({ user, error: { code: 'not_authenticated' }, onRetry: () => {} })
    expect(html).toContain('Sign in to view your profile')
    expect(html).not.toContain('staff@example.com')
    expect(html).not.toContain('Try again')
  })
})
