import { ApiError, apiRequest } from '../../api/client'
import { isLeaveRecord } from './historyQuery'

function checkOwnRecord(record, id, userId) {
  if (!isLeaveRecord(record) || record.id !== id || record.applicant !== userId) {
    throw new ApiError(0, 'invalid_response', 'The service returned an unexpected leave request.')
  }
  return record
}

export async function fetchOwnLeave(id, userId, { signal } = {}) {
  return checkOwnRecord(await apiRequest(`/leave-applications/${id}/`, { signal }), id, userId)
}

async function writeLeave(path, method, body, id, userId, expectedStatuses) {
  let record
  try {
    record = await apiRequest(path, { method, body })
  } catch (error) {
    // A malformed 2xx response cannot confirm whether the mutation committed.
    if (error.code === 'invalid_response' && error.status >= 200 && error.status < 300) {
      throw new ApiError(undefined, 'invalid_response', 'The change could not be confirmed.')
    }
    throw error
  }
  if (!isLeaveRecord(record) || record.id !== id || record.applicant !== userId || !expectedStatuses.includes(record.status)) {
    throw new ApiError(undefined, 'invalid_response', 'The change could not be confirmed.')
  }
  return record
}

export function updateOwnLeave(id, userId, values) {
  return writeLeave(`/leave-applications/${id}/`, 'PATCH', values, id, userId, ['PENDING', 'AUTO_APPROVED'])
}

export function cancelLeave(id, applicantId) {
  return writeLeave(`/leave-applications/${id}/cancel/`, 'POST', undefined, id, applicantId, ['CANCELLED'])
}

export function cancelOwnLeave(id, userId) {
  return cancelLeave(id, userId)
}
