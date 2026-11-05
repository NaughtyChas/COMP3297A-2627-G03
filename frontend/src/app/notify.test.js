import { describe, expect, it } from 'vitest'

import { ApiError } from '../api/client'
import { apiErrorMessage } from './notify'

describe('safe toast messages', () => {
  it('maps database contention to brief retry feedback', () => {
    expect(apiErrorMessage(new ApiError(503, 'database_busy', 'Internal database details')))
      .toBe('Busy. Try again in a moment.')
  })

  it('never forwards server or network internals for other errors', () => {
    for (const error of [
      new ApiError(500, 'server_error', 'Internal server details'),
      new TypeError('Internal network details'),
      { code: 'database_busy', message: 'Untrusted detail' },
      null,
      undefined,
    ]) {
      expect(apiErrorMessage(error)).toBe('Something went wrong. Please try again.')
    }
  })
})
