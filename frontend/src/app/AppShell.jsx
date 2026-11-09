import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Button, Drawer, Dropdown, Label, buttonVariants, useOverlayState } from '@heroui/react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router'

import { Icon, UserAvatar, useScreenHidden } from '../components'
import { businessToday, formatBusinessDate } from '../lib/businessDate'
import { screenForPath } from './navigation'
import { appPaths, isScreenAvailable } from './routes'
import { useTheme } from './theme'
import './app-shell.css'

const roleLabels = { STAFF: 'Staff', APPROVER: 'Approver' }
const sectionCaptions = { approver: 'Approver' }

// Keep in step with the sidebar breakpoint in app-shell.css.
const desktopQuery = '(min-width: 901px)'

function groupBySection(items) {
  const groups = []
  for (const item of items) {
    const section = item.section || 'staff'
    let group = groups.find(entry => entry.section === section)
    if (!group) {
      group = { section, items: [] }
      groups.push(group)
    }
    group.items.push(item)
  }
  return groups
}

function currentTitle(pathname, navigation) {
  const screen = screenForPath(pathname)
  if (screen) return screen.title
  const match = navigation
    .filter(item => pathname === item.to || pathname.startsWith(`${item.to}/`))
    .sort((left, right) => right.to.length - left.to.length)[0]
  return match ? match.title || match.label : null
}

function Brand() {
  return (
    <div className="app-brand">
      <img className="app-brand-mark" src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" width="26" height="26" />
      <div className="app-brand-text">
        <span className="app-brand-name">LeaveFlowSE</span>
        <span className="app-brand-company">WorkSmartSE</span>
      </div>
    </div>
  )
}

/** One absolutely positioned pill slides to the item marked aria-current. */
function NavList({ groups, badges, pathname, onNavigate }) {
  const listRef = useRef(null)
  const [top, setTop] = useState(null)
  const [isPlaced, setIsPlaced] = useState(false)
  const itemCount = groups.reduce((total, group) => total + group.items.length, 0)

  useLayoutEffect(() => {
    const active = listRef.current?.querySelector('[aria-current="page"]')
    setTop(active ? active.offsetTop : null)
  }, [pathname, itemCount])

  // Animate only after the pill has a first position, so it does not fly in on load.
  useEffect(() => {
    if (top !== null) setIsPlaced(true)
  }, [top])

  return (
    <nav className="app-nav" aria-label="Main navigation" ref={listRef}>
      <span
        className="app-nav-pill"
        data-placed={isPlaced}
        style={{ transform: `translateY(${top ?? 0}px)`, opacity: top === null ? 0 : 1 }}
        aria-hidden="true"
      />
      {groups.map(group => (
        <div className="app-nav-group" key={group.section}>
          {sectionCaptions[group.section] && (
            <p className="app-nav-caption">{sectionCaptions[group.section]}</p>
          )}
          {group.items.map(item => {
            const count = badges?.[item.key]
            return (
              <NavLink
                className="app-nav-link"
                end={item.end}
                key={item.to}
                to={item.to}
                onClick={onNavigate}
              >
                {item.icon && <Icon name={item.icon} size={20} />}
                <span className="app-nav-label">{item.label}</span>
                {count > 0 && (
                  <span className="app-nav-badge">
                    {count}
                    <span className="sr-only"> pending</span>
                  </span>
                )}
              </NavLink>
            )
          })}
        </div>
      ))}
    </nav>
  )
}

function ThemeToggle() {
  const { theme, toggleTheme } = useTheme()
  const next = theme === 'dark' ? 'light' : 'dark'
  return (
    <Button
      isIconOnly
      variant="ghost"
      aria-label={`Switch to ${next} theme`}
      onPress={toggleTheme}
    >
      <Icon name={theme === 'dark' ? 'sun' : 'moon'} size={18} />
    </Button>
  )
}

function AccountMenu({ user, isPending, profileTo, onSignOut, accountActions }) {
  const navigate = useNavigate()

  if (!user) {
    return (
      <div className="app-account" aria-label="Current account">
        <p className="app-account-name">{isPending ? 'Loading account…' : 'Account'}</p>
      </div>
    )
  }

  const items = []
  if (profileTo) items.push({ id: 'profile', label: 'Profile', icon: 'profile' })
  if (onSignOut) items.push({ id: 'sign-out', label: 'Sign out', icon: 'signOut' })

  function handleAction(key) {
    if (key === 'profile') navigate(profileTo)
    if (key === 'sign-out') onSignOut()
  }

  const identity = (
    <>
      <UserAvatar name={user.name} id={user.id} size={32} />
      <span className="app-account-text">
        <span className="app-account-name">{user.name}</span>
        {roleLabels[user.role] && <span className="app-role">{roleLabels[user.role]}</span>}
      </span>
    </>
  )

  return (
    <div className="app-account" aria-label="Current account">
      {items.length > 0 ? (
        <Dropdown>
          <Dropdown.Trigger className="app-account-trigger" aria-label={`Account menu, ${user.name}`}>
            {identity}
          </Dropdown.Trigger>
          <Dropdown.Popover placement="bottom end">
            <Dropdown.Menu onAction={handleAction}>
              {items.map(item => (
                <Dropdown.Item id={item.id} key={item.id} textValue={item.label}>
                  <Icon name={item.icon} size={18} />
                  <Label>{item.label}</Label>
                </Dropdown.Item>
              ))}
            </Dropdown.Menu>
          </Dropdown.Popover>
        </Dropdown>
      ) : (
        <div className="app-account-static">{identity}</div>
      )}
      {accountActions && <div className="app-account-actions">{accountActions}</div>}
    </div>
  )
}

/**
 * Layout only. The shared session supplies the user; the backend enforces access.
 * `navigation` items: { key, label, to, end, roles, section, icon, title }.
 * `badges` maps an item key to a pending count, for example { approvals: 3 }.
 */
export default function AppShell({
  user,
  isPending = false,
  navigation = [],
  accountActions,
  onSignOut,
  badges,
  children,
}) {
  const { pathname } = useLocation()
  const drawer = useOverlayState()
  const closeDrawer = drawer.close

  const visibleNavigation = user
    ? navigation.filter(item => !item.roles || item.roles.includes(user.role))
    : []
  const groups = groupBySection(visibleNavigation)
  const title = user ? currentTitle(pathname, navigation) : null
  const profileTo = navigation.find(item => item.key === 'profile')?.to
  const canCreateRequest = Boolean(user) && isScreenAvailable('requestNew') && pathname !== appPaths.requestNew

  const screenHidden = useScreenHidden()
  useEffect(() => {
    closeDrawer()
  }, [pathname, screenHidden, closeDrawer])

  // The drawer exists only in the narrow layout. Unmounting it on wider screens
  // removes an open drawer at once instead of waiting on its exit animation.
  const [isDesktop, setIsDesktop] = useState(
    () => typeof window !== 'undefined' && Boolean(window.matchMedia?.(desktopQuery).matches),
  )
  useEffect(() => {
    const query = window.matchMedia?.(desktopQuery)
    if (!query) return undefined
    const onChange = event => {
      setIsDesktop(event.matches)
      if (event.matches) closeDrawer()
    }
    setIsDesktop(query.matches)
    query.addEventListener('change', onChange)
    return () => query.removeEventListener('change', onChange)
  }, [closeDrawer])

  return (
    <div className="app-shell">
      <a className="app-skip-link" href="#app-content">Skip to content</a>
      <aside className="app-sidebar">
        <Brand />
        {groups.length > 0 && <NavList groups={groups} badges={badges} pathname={pathname} />}
      </aside>
      <div className="app-column">
        <header className="app-topbar">
          {/* Only the menu button should inherit the drawer's press handler and ID. */}
          {user && !isDesktop && (
            <Drawer state={drawer}>
              <Drawer.Trigger
                className={`app-menu-button ${buttonVariants({ isIconOnly: true, variant: 'ghost' })}`}
                aria-label="Open navigation menu"
              >
                <Icon name="menu" size={20} />
              </Drawer.Trigger>
              <Drawer.Backdrop>
                <Drawer.Content placement="left">
                  <Drawer.Dialog className="app-drawer" aria-label="Navigation">
                    <div className="app-drawer-head">
                      <Brand />
                      <Drawer.CloseTrigger className="app-drawer-close" aria-label="Close navigation menu">
                        <Icon name="close" size={18} />
                      </Drawer.CloseTrigger>
                    </div>
                    <NavList
                      groups={groups}
                      badges={badges}
                      pathname={pathname}
                      onNavigate={closeDrawer}
                    />
                  </Drawer.Dialog>
                </Drawer.Content>
              </Drawer.Backdrop>
            </Drawer>
          )}
          <nav className="app-crumb" aria-label="Breadcrumb">
            <span className="app-crumb-root">WorkSmartSE</span>
            {title && (
              <>
                <span className="app-crumb-sep" aria-hidden="true">/</span>
                <span className="app-crumb-page">{title}</span>
              </>
            )}
          </nav>
          {user && (
            <span className="app-date" title="Business date (Hong Kong)">
              <Icon name="records" size={16} />
              {formatBusinessDate(businessToday())}
            </span>
          )}
          <ThemeToggle />
          {canCreateRequest && (
            <Link className={`app-new-request ${buttonVariants({ variant: 'primary' })}`} to={appPaths.requestNew}>
              <Icon name="plus" size={16} />
              New request
            </Link>
          )}
          <AccountMenu
            user={user}
            isPending={isPending}
            profileTo={profileTo}
            onSignOut={onSignOut}
            accountActions={accountActions}
          />
        </header>
        <main className="app-content" id="app-content" tabIndex={-1}>
          <div className="app-content-inner lf-rise" key={pathname}>
            {children}
          </div>
        </main>
      </div>
    </div>
  )
}
