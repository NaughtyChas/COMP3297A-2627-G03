import { describe, expect, it, vi } from 'vitest'
import { apiRequest } from '../../api/client'
import { submitDecision } from './submitDecision'

vi.mock('../../api/client', () => ({ apiRequest: vi.fn() }))

describe.each(['APPROVED', 'REJECTED'])('%s decision', decision => {
  it('allows four days with no comment', async () => {
    await submitDecision({ id: 7, days: 4 }, decision)
    expect(apiRequest).toHaveBeenCalledWith('/leave-applications/7/decision/', {
      method: 'POST', body: { decision, comment: '' },
    })
  })

  it.each(['', ' \t\n '])('blocks five days with a blank comment', async comment => {
    await expect(submitDecision({ id: 7, days: 5 }, decision, comment)).rejects.toThrow(/Enter a comment/)
    expect(apiRequest).not.toHaveBeenCalled()
  })

  it('submits a supplied comment for five days', async () => {
    await submitDecision({ id: 7, days: 5 }, decision, '  Cover confirmed.  ')
    expect(apiRequest).toHaveBeenCalledWith('/leave-applications/7/decision/', {
      method: 'POST', body: { decision, comment: 'Cover confirmed.' },
    })
  })
})
