import { ApiError, apiRequest } from '../../api/client'
import { isActiveLeaveStatus, LEAVE_TYPES } from '../../lib/leaveFormat'

function validRecord(record, userId) {
  return Number.isSafeInteger(record?.id) && record.id > 0
    && record.applicant === userId
    && LEAVE_TYPES.includes(record.type)
    && typeof record.start_date === 'string'
    && typeof record.end_date === 'string'
    && Number.isSafeInteger(record.days) && record.days > 0
    && ((record.status === 'PENDING' && record.can_edit === true && record.can_cancel === true)
      || (record.status === 'AUTO_APPROVED' && record.can_edit === false && record.can_cancel === true))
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
  const history = await apiRequest('/leave-applications/')
  if (!Array.isArray(history?.items)) {
    throw new ApiError(0, 'invalid_response', 'The request history could not be checked.')
  }
  return history.items.find(item => item.applicant === userId
    && item.type === values.type
    && item.start_date === values.start_date
    && item.end_date === values.end_date
    && item.reason === values.reason.trim()
    && isActiveLeaveStatus(item.status)) || null
}
