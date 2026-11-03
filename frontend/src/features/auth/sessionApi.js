import { ApiError, apiRequest, resetSessionRequests, subscribeSessionExpired } from '../../api/client'

export function validateCurrentUser(user) {
  if (!Number.isInteger(user?.id) || !['STAFF', 'APPROVER'].includes(user?.role)) {
    throw new ApiError(0, 'invalid_response', 'The service returned an unexpected account.')
  }
  return user
}

export const sessionApi = {
  currentUser: ({ signal }) => apiRequest('/auth/me/', { signal }),
  signIn: credentials => apiRequest('/auth/login/', { method: 'POST', body: credentials }),
  signOut: () => apiRequest('/auth/logout/', { method: 'POST' }),
  reset: resetSessionRequests,
  subscribeExpired: subscribeSessionExpired,
}
