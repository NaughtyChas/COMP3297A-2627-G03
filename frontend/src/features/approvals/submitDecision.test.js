import { describe, expect, it, vi } from 'vitest'
import { apiRequest } from '../../api/client'
import { submitDecision } from './submitDecision'

vi.mock('../../api/client', () => ({ apiRequest: vi.fn() }))

const reviewed = '2026-11-02T09:00:00+08:00'
const application = days => ({ id: 7, days, updated_at: reviewed })

describe.each(['APPROVED', 'REJECTED'])('%s decision', decision => {
  it('allows four days with no comment', async () => {
    await submitDecision(application(4), decision)
    expect(apiRequest).toHaveBeenCalledWith('/leave-applications/7/decision/', {
      method: 'POST', body: { decision, comment: '', reviewed_updated_at: reviewed },
    })
  })

  it.each(['', ' \t\n '])('blocks five days with a blank comment', async comment => {
    await expect(submitDecision(application(5), decision, comment)).rejects.toMatchObject({
      status: 400, code: 'validation_error', message: expect.stringMatching(/Enter a comment/),
    })
    expect(apiRequest).not.toHaveBeenCalled()
  })

  it('submits a supplied comment for five days', async () => {
    await submitDecision(application(5), decision, '  Cover confirmed.  ')
    expect(apiRequest).toHaveBeenCalledWith('/leave-applications/7/decision/', {
      method: 'POST', body: { decision, comment: 'Cover confirmed.', reviewed_updated_at: reviewed },
    })
  })

  it('blocks comments longer than the contract limit', async () => {
    await expect(submitDecision(application(4), decision, 'a'.repeat(1001)))
      .rejects.toMatchObject({
        status: 400, code: 'validation_error', message: expect.stringMatching(/1000 characters/),
      })
    expect(apiRequest).not.toHaveBeenCalled()
  })

  it('refuses to send a decision without the reviewed revision', async () => {
    await expect(submitDecision({ id: 7, days: 4 }, decision)).rejects.toMatchObject({
      status: 400, code: 'validation_error', message: expect.stringMatching(/Refresh the queue/),
    })
    expect(apiRequest).not.toHaveBeenCalled()
  })
})
