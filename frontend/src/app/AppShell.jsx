import { NavLink } from 'react-router'

import './app-shell.css'

const roleLabels = { STAFF: 'Staff', APPROVER: 'Approver' }

/** Layout only. The shared session will supply the user; backend enforces access. */
export default function AppShell({ user, isPending = false, navigation = [], accountActions, children }) {
  const visibleNavigation = user
    ? navigation.filter(item => !item.roles || item.roles.includes(user.role))
    : []

  return (
    <div className="app-shell">
      <a className="app-skip-link" href="#app-content">Skip to content</a>
      <header className="app-header">
        <div className="app-brand">
          <span className="app-brand-mark" aria-hidden="true">LF</span>
          <div>
            <p className="app-brand-name">LeaveFlowSE</p>
            <p className="app-brand-company">WorkSmartSE</p>
          </div>
        </div>
        <div className="app-account" aria-label="Current account">
          <p className="app-account-name">{user?.name || (isPending ? 'Loading account…' : 'Account')}</p>
          {user && roleLabels[user.role] && <p className="app-role">{roleLabels[user.role]}</p>}
          {user && accountActions && <div className="app-account-actions">{accountActions}</div>}
        </div>
      </header>
      <div className="app-body">
        <aside className="app-sidebar">
          <p className="app-nav-label">WORKSPACE</p>
          {visibleNavigation.length > 0 && (
            <nav aria-label="Main navigation">
              {visibleNavigation.map(item => (
                <NavLink
                  className={({ isActive }) => `app-nav-link${isActive ? ' is-active' : ''}`}
                  end={item.end}
                  key={item.to}
                  to={item.to}
                >
                  {item.label}
                </NavLink>
              ))}
            </nav>
          )}
        </aside>
        <main className="app-content" id="app-content" tabIndex={-1}>
          {children}
        </main>
      </div>
    </div>
  )
}
