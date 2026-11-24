import { ApiError, apiRequest } from '../../api/client'
import { isActiveLeaveStatus, LEAVE_TYPES } from '../../lib/leaveFormat'

import { isLeaveRecord, validateLeaveHistory } from './historyQuery'

function validRecord(record, userId) {
  return isLeaveRecord(record) && record.id > 0 && record.applicant === userId
    && LEAVE_TYPES.includes(record.type)
    && ['PENDING', 'AUTO_APPROVED'].includes(record.status)
}

/** A malformed success is uncertain: the write may already have committed. */
export async function createLeaveApplication(values, userId) {
  let record
  try {
    record = await apiRequest('/leave-applications/', { method: 'POST', body: values })
  } catch (error) {
    // A malformed 2xx response cannot prove whether the write committed.
    if (error.code === 'invalid_response' && error.status >= 200 && error.status < 300) {
      throw new ApiError(undefined, 'invalid_response', 'The submitted request could not be confirmed.')
    }
    throw error
  }
  if (!validRecord(record, userId)) {
    throw new ApiError(undefined, 'invalid_response', 'The submitted request could not be confirmed.')
  }
  return record
}

/** Recheck after an uncertain write before the form permits another submission. */
export async function findSubmittedLeave(values, userId) {
  const history = validateLeaveHistory(await apiRequest('/leave-applications/'))
  return history.find(item => item.applicant === userId
    && item.type === values.type
    && item.start_date === values.start_date
    && item.end_date === values.end_date
    && item.reason === values.reason.trim()
    && isActiveLeaveStatus(item.status)) || null
}
