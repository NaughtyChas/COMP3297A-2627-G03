import { queryKeys } from '../../api/query'

/** Call after confirmed submit, edit, cancel or approval; a ['users', userId]
 * prefix invalidation also covers this key when other private views changed. */
export function invalidateDashboard(queryClient, userId) {
  return queryClient.invalidateQueries({
    queryKey: queryKeys.dashboard(userId),
    exact: true,
  })
}
