import { queryKeys } from '../../api/query'

/** Call after a confirmed leave or approval change for the signed-in user. */
export function invalidateDashboard(queryClient, userId) {
  return queryClient.invalidateQueries({
    queryKey: queryKeys.dashboard(userId),
    exact: true,
  })
}
