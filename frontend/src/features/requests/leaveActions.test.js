import { afterEach, describe, expect, it, vi } from 'vitest'

import { resetCsrf } from '../../api/client'
import { updateOwnLeave } from './leaveActions'

afterEach(() => {
  vi.unstubAllGlobals()
  resetCsrf()
})

describe('v1.1 edit outcomes', () => {
  it('accepts an eligible Pending edit becoming Auto-approved', async () => {
    const record = {
      id: 101, applicant: 2, type: 'ANNUAL', start_date: '2026-11-10', end_date: '2026-11-11',
      days: 2, reason: '', status: 'AUTO_APPROVED', approval_comment: '',
      created_at: '2026-10-30T09:00:00+08:00', updated_at: '2026-11-02T10:00:00+08:00',
      can_edit: false, can_cancel: true,
    }
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: { csrf_token: 'token' } })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: record }))))

    await expect(updateOwnLeave(101, 2, { end_date: '2026-11-11' })).resolves.toEqual(record)
  })
})
