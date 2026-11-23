import { afterEach, describe, expect, it, vi } from 'vitest'

import { resetCsrf } from '../../api/client'
import { createLeaveApplication, findSubmittedLeave } from './leaveCreation'

const automatic = {
  id: 203, applicant: 2, type: 'ANNUAL', start_date: '2026-11-05', end_date: '2026-11-05',
  created_at: '2026-11-03T12:00:00+08:00', updated_at: '2026-11-03T12:00:00+08:00', approval_comment: '',
  days: 1, reason: '', status: 'AUTO_APPROVED', can_edit: false, can_cancel: true,
}

afterEach(() => {
  vi.unstubAllGlobals()
  resetCsrf()
})

describe('v1.1 creation outcomes', () => {
  it('accepts an Auto-approved success response', async () => {
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: { csrf_token: 'token' } })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: automatic }), { status: 201 })))

    await expect(createLeaveApplication({
      type: 'ANNUAL', start_date: '2026-11-05', end_date: '2026-11-05', reason: '',
    }, 2)).resolves.toEqual(automatic)
  })

  it('keeps an uncertain write locked when history contains incomplete records', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ data: { items: [{}] } }))))
    await expect(findSubmittedLeave(automatic, 2)).rejects.toMatchObject({ code: 'invalid_response' })
  })

  it('finds Auto-approved and Special records after an uncertain write', async () => {
    const special = { ...automatic, id: 204, type: 'SPECIAL', reason: 'Birthday' }
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ data: { items: [special] } }))))

    await expect(findSubmittedLeave({
      type: 'SPECIAL', start_date: special.start_date, end_date: special.end_date, reason: 'Birthday',
    }, 2)).resolves.toEqual(special)
  })
})
