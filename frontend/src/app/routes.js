export const appPaths = {
  signIn: '/sign-in',
  dashboard: '/dashboard',
  requests: '/requests',
  requestNew: '/requests/new',
  requestEdit: id => `/requests/${encodeURIComponent(id)}/edit`,
  requestEditRoute: '/requests/:id/edit',
  approvals: '/approvals',
  records: '/records',
  accounts: '/accounts',
  profile: '/profile',
}

// Page owners: set available to true when the screen and its route land.
export const screens = [
  { key: 'dashboard', path: appPaths.dashboard, label: 'Overview', section: 'staff', icon: 'overview', title: 'Overview', available: true },
  { key: 'requests', path: appPaths.requests, label: 'My leave', approverLabel: 'Requests', section: 'staff', icon: 'requests', title: 'My leave', available: true },
  { key: 'requestNew', path: appPaths.requestNew, title: 'New request', nav: false, available: true },
  { key: 'requestEdit', path: appPaths.requestEditRoute, title: 'Edit request', nav: false, available: true },
  { key: 'profile', path: appPaths.profile, label: 'Profile', section: 'staff', icon: 'profile', title: 'Profile', available: true },
  { key: 'approvals', path: appPaths.approvals, label: 'Approvals', roles: ['APPROVER'], section: 'approver', icon: 'approvals', title: 'Approvals', available: true },
  { key: 'records', path: appPaths.records, label: 'Leave records', roles: ['APPROVER'], section: 'approver', icon: 'records', title: 'Leave records', available: true },
  { key: 'accounts', path: appPaths.accounts, label: 'Accounts', roles: ['APPROVER'], section: 'approver', icon: 'accounts', title: 'Accounts', available: true },
]

export function isScreenAvailable(key, list = screens) {
  return list.some(screen => screen.key === key && screen.available)
}

export function homePath(list = screens) {
  return isScreenAvailable('dashboard', list) ? appPaths.dashboard : appPaths.profile
}

export const previewPaths = {
  profile: '/_dev/profile',
  signIn: '/_dev/sign-in',
  accounts: '/_dev/accounts',
  approvals: '/_dev/approvals',
}
