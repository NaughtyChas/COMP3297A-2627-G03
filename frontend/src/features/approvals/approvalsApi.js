import { apiRequest } from '../../api/client'

export async function loadApprovalQueue(signal) {
  const data = await apiRequest('/approvals/', { signal })
  if (!Array.isArray(data?.items)) throw new Error('The approval queue response is invalid.')
  return data.items
}
