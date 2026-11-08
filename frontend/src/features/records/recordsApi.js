import { apiRequest } from '../../api/client'

const statuses = new Set(['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED'])
const leaveTypes = new Set(['ANNUAL', 'SICK'])
const isoDate = /^\d{4}-\d{2}-\d{2}$/

export function validateStaffLeave(data, requestedDate) {
  if (!data || data.date !== requestedDate || !Array.isArray(data.items)) {
    throw new Error('Invalid staff leave response.')
  }
  for (const item of data.items) {
    const person = item?.applicant_summary
    if (!Number.isInteger(item?.id) || !Number.isInteger(item?.applicant)
      || !leaveTypes.has(item?.type) || !statuses.has(item?.status)
      || !isoDate.test(item?.start_date) || !isoDate.test(item?.end_date)
      || typeof item?.days !== 'number' || item.days <= 0
      || !person || person.id !== item.applicant || typeof person.name !== 'string'
      || typeof person.staff_id !== 'string' || typeof person.department !== 'string') {
      throw new Error('Invalid staff leave response.')
    }
  }
  return data
}

export async function getStaffLeave(date, signal) {
  const data = await apiRequest(`/staff-leave/?date=${encodeURIComponent(date)}`, { signal })
  return validateStaffLeave(data, date)
}
