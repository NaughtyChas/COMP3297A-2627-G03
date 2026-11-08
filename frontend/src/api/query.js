import { QueryClient } from '@tanstack/react-query'

/** Shared defaults: no automatic retries, so failed writes are never replayed. */
export function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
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
