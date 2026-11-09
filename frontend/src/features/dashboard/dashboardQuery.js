import { useQuery } from '@tanstack/react-query'

import { ApiError, apiRequest } from '../../api/client'
import { queryKeys } from '../../api/query'

const personalFields = ['annual_leave_quota', 'annual_leave_balance', 'sick_days_taken']

/** Reject incomplete responses instead of presenting missing figures as real totals. */
export function validateDashboard(data, role) {
  const fields = [...personalFields, ...(role === 'APPROVER' ? ['pending_application_count'] : [])]
  const valid = data && typeof data === 'object' && !Array.isArray(data)
    && typeof data.business_date === 'string'
    && /^\d{4}-\d{2}-\d{2}$/.test(data.business_date)
    && Number.isInteger(data.year)
    && Number(data.business_date.slice(0, 4)) === data.year
    && fields.every(key => Number.isSafeInteger(data[key]) && data[key] >= 0)

  if (!valid) {
    throw new ApiError(0, 'invalid_response', 'The service returned an unexpected leave summary.')
  }
  return data
}

/** The API owns the totals; the signed-in ID scopes the browser cache. */
export function useDashboardQuery(user, { enabled = true } = {}) {
  return useQuery({
    queryKey: queryKeys.dashboard(user?.id),
    queryFn: async ({ signal }) => validateDashboard(
      await apiRequest('/dashboard/', { signal }), user.role,
    ),
    enabled: enabled && user?.id != null,
  })
}

/** Call after confirmed submit, edit, cancel or approval; a ['users', userId]
 * prefix invalidation also covers this key when other private views changed. */
export function invalidateDashboard(queryClient, userId) {
  return queryClient.invalidateQueries({
    queryKey: queryKeys.dashboard(userId),
    exact: true,
  })
}
