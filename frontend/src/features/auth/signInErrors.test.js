import { describe, expect, it } from 'vitest'

import { getSignInError } from './signInErrors'

describe('sign-in error feedback', () => {
  it('distinguishes invalid credentials, throttling and CSRF recovery', () => {
    expect(getSignInError({ code: 'invalid_credentials' }).message).toContain('email or password')
    expect(getSignInError({ code: 'throttled' }).message).toContain('Please wait')
    expect(getSignInError({ code: 'csrf_failed' }).message).toContain('refresh')
  })

  it('does not render raw network, unexpected, or server error text', () => {
    for (const error of [undefined, new TypeError('internal detail'), { code: 'unknown', message: 'internal detail' }, { code: '__proto__' }]) {
      expect(getSignInError(error)).toEqual({ message: 'Unable to sign in. Please try again.', fields: {} })
    }
  })

  it('only forwards meaningful validation messages for the two sign-in fields', () => {
    expect(getSignInError({
      code: 'validation_error',
      fields: { email: ['Use company email.', null, 7, ''], password: 'Required.', internal: ['Hidden detail.'] },
    })).toEqual({
      message: 'Check the highlighted fields and try again.',
      fields: { email: ['Use company email.'], password: ['Required.'] },
    })
  })

  it('does not tell users to find highlighted fields when there are none', () => {
    expect(getSignInError({ code: 'validation_error', fields: { non_field_errors: ['Invalid.'] } })).toEqual({
      message: 'Please check your details and try again.', fields: {},
    })
  })
})
