import { toast } from '@heroui/react'

import { ApiError } from '../api/client'

export function apiErrorMessage(error) {
  return error instanceof ApiError && error.code === 'database_busy'
    ? 'Busy. Try again in a moment.'
    : 'Something went wrong. Please try again.'
}

/** Show safe feedback without exposing server details or retrying a write. */
export function notifyApiError(error) {
  return toast.danger(apiErrorMessage(error))
}

export function notify(message) {
  return toast.info(message)
}
