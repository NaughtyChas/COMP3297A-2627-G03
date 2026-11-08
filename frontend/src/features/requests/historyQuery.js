import { ApiError, apiRequest } from '../../api/client'
import { queryKeys } from '../../api/query'

const types = new Set(['ANNUAL', 'SICK'])
const statuses = new Set(['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED'])
const datePattern = /^\d{4}-\d{2}-\d{2}$/

/** Keep an incomplete response out of the list instead of silently dropping records. */
export function isLeaveRecord(item) {
  return (
    Number.isSafeInteger(item?.id)
    && Number.isSafeInteger(item.applicant)
    && types.has(item.type)
    && statuses.has(item.status)
    && datePattern.test(item.start_date)
    && datePattern.test(item.end_date)
    && Number.isSafeInteger(item.days) && item.days > 0
    && typeof item.reason === 'string'
    && typeof item.approval_comment === 'string'
    && typeof item.created_at === 'string'
    && typeof item.updated_at === 'string'
    && typeof item.can_edit === 'boolean'
    && typeof item.can_cancel === 'boolean'
  )
}

export function validateLeaveHistory(data) {
  const items = data?.items
  if (!Array.isArray(items) || !items.every(isLeaveRecord)) {
    throw new ApiError(0, 'invalid_response', 'The service returned an unexpected leave history.')
  }
  return items
}

export async function fetchLeaveHistory({ signal }) {
  return validateLeaveHistory(await apiRequest('/leave-applications/', { signal }))
}

/** Call after a confirmed create, edit, cancel or approval mutation. */
export function invalidateLeaveHistory(queryClient, userId) {
  return queryClient.invalidateQueries({
    queryKey: queryKeys.leaveHistory(userId),
    exact: true,
  })
}
