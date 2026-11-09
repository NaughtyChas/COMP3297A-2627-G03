import { matchPath } from 'react-router'
import { screens as registeredScreens } from './routes'

/** Navigation visibility is presentation only; the backend enforces access. */
export function visibleScreens(user, screens = registeredScreens) {
  if (!user) return []
  return screens
    .filter(screen => screen.nav !== false && screen.available && (!screen.roles || screen.roles.includes(user.role)))
    .map(screen => ({
      ...screen,
      label: user.role === 'APPROVER' ? screen.approverLabel || screen.label : screen.label,
    }))
}

/** Find the most specific screen, including its nested feature routes. */
export function screenForPath(pathname, screens = registeredScreens) {
  return screens
    .filter(screen => matchPath({ path: screen.path, end: false }, pathname))
    .sort((left, right) => right.path.length - left.path.length)[0]
}
