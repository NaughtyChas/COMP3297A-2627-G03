import { QueryClient } from '@tanstack/react-query'

/**
 * Shared defaults: no automatic retries, so failed writes are never replayed. Another person can
 * change any of this data, so a page re-reads it on entry and on focus, showing the last known
 * values meanwhile.
 */
export function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 0,
        retry: false,
        refetchOnWindowFocus: true,
      },
      mutations: { retry: false },
    },
  })
}

// Register every query key here so invalidation stays consistent across pages.
// Private keys must include the signed-in user's ID and any filters, for example
// ['users', userId, 'leave-history'].
export const queryKeys = {
  health: ['health'],
  dashboard: (userId) => ['users', userId, 'dashboard'],
  leaveHistory: (userId) => ['users', userId, 'leave-history'],
  leaveDetail: (userId, leaveId) => ['users', userId, 'leave-detail', leaveId],
  accounts: userId => ['users', userId, 'accounts'],
  approvals: userId => ['users', userId, 'approvals'],
  staffLeave: (userId, date) => ['users', userId, 'staff-leave', date],
  // The single identity bootstrap is the exception to user-scoped private keys.
  currentUser: ['session', 'current-user'],
}
