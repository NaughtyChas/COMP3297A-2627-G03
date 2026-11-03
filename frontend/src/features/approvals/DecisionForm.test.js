import { describe, expect, it } from 'vitest'

import { decisionErrorMessage } from './DecisionForm'

describe('decisionErrorMessage', () => {
  it('prefers the backend comment field message', () => {
    const failure = {
      code: 'validation_error',
      message: 'Check the submitted fields.',
      fields: { comment: ['A comment is required for leave longer than 4 days.'] },
    }
    expect(decisionErrorMessage(failure)).toBe('A comment is required for leave longer than 4 days.')
  })

  it('falls back to the general error message', () => {
    expect(decisionErrorMessage({ message: 'Not found.' })).toBe('Not found.')
  })
})
