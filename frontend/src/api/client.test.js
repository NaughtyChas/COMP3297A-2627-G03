import { afterEach, describe, expect, it, vi } from 'vitest'
import { apiRequest, resetCsrf, resetSessionRequests, subscribeSessionExpired } from './client'

afterEach(() => {
  vi.unstubAllGlobals()
  resetCsrf()
})

describe('shared API transport', () => {
  it('obtains CSRF once and sends JSON writes to the same origin', async () => {
    const request = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ data: { csrf_token: 'masked-token' } })),
      )
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: { id: 1 } })))
    vi.stubGlobal('fetch', request)
    expect(
      await apiRequest('/example/', {
        method: 'POST',
        body: { reason: 'Leave' },
      }),
    ).toEqual({ id: 1 })
    expect(request).toHaveBeenLastCalledWith(
      '/api/example/',
      expect.objectContaining({
        credentials: 'same-origin',
        headers: expect.objectContaining({ 'X-CSRFToken': 'masked-token' }),
        body: '{"reason":"Leave"}',
      }),
    )
  })

  it('rejects HTTP errors and never replays a failed mutation', async () => {
    const request = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ data: { csrf_token: 'token' } })),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: { code: 'database_busy', message: 'Try again.', fields: {} },
          }),
          { status: 503 },
        ),
      )
    vi.stubGlobal('fetch', request)
    await expect(
      apiRequest('/example/', { method: 'POST', body: {} }),
    ).rejects.toMatchObject({ code: 'database_busy', status: 503 })
    expect(request).toHaveBeenCalledTimes(2)
  })

  it('handles empty 204 responses and rejects malformed success payloads', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(
          new Response(JSON.stringify({ data: { csrf_token: 'token' } })),
        )
        .mockResolvedValueOnce(new Response(null, { status: 204 }))
        .mockResolvedValueOnce(new Response('<html>wrong proxy</html>')),
    )
    expect(
      await apiRequest('/example/', { method: 'POST' }),
    ).toBeUndefined()
    await expect(apiRequest('/health/')).rejects.toMatchObject({
      code: 'invalid_response',
    })
  })

  it('gets a fresh CSRF token for the next explicit write after rejection', async () => {
    const request = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ data: { csrf_token: 'old' } })),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: { code: 'csrf_failed', message: 'Refresh.' },
          }),
          { status: 403 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ data: { csrf_token: 'new' } })),
      )
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
    vi.stubGlobal('fetch', request)
    await expect(
      apiRequest('/example/', { method: 'POST' }),
    ).rejects.toMatchObject({ code: 'csrf_failed' })
    expect(request).toHaveBeenCalledTimes(2)
    await apiRequest('/example/', { method: 'POST' })
    expect(request).toHaveBeenCalledTimes(4)
    expect(request).toHaveBeenLastCalledWith(
      '/api/example/',
      expect.objectContaining({
        headers: expect.objectContaining({ 'X-CSRFToken': 'new' }),
      }),
    )
  })

  it('discards a previous session response and does not expire the new session', async () => {
    let respond
    vi.stubGlobal('fetch', vi.fn(() => new Promise(resolve => { respond = resolve })))
    const expired = vi.fn()
    const unsubscribe = subscribeSessionExpired(expired)
    try {
      const pending = apiRequest('/private/')
      resetSessionRequests()
      respond(new Response(JSON.stringify({ error: { code: 'not_authenticated' } }), { status: 403 }))
      await expect(pending).rejects.toMatchObject({ name: 'AbortError' })
      expect(expired).not.toHaveBeenCalled()
    } finally { unsubscribe() }
  })

  it('only expires a session for an unauthenticated feature request', async () => {
    const expired = vi.fn()
    const unsubscribe = subscribeSessionExpired(expired)
    try {
      for (const [path, code] of [['/private/', 'permission_denied'], ['/auth/me/', 'not_authenticated'], ['/private/', 'not_authenticated']]) {
        vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: { code } }), { status: 403 })))
        await expect(apiRequest(path)).rejects.toMatchObject({ code })
      }
      expect(expired).toHaveBeenCalledTimes(1)
    } finally { unsubscribe() }
  })

  it('cannot send an old write or reuse its CSRF response after an account change', async () => {
    let respond
    const request = vi.fn()
      .mockImplementationOnce(() => new Promise(resolve => { respond = resolve }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: { csrf_token: 'fresh' } })))
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
    vi.stubGlobal('fetch', request)
    const oldWrite = apiRequest('/private/', { method: 'POST' })
    resetSessionRequests()
    await apiRequest('/private/', { method: 'POST' })
    respond(new Response(JSON.stringify({ data: { csrf_token: 'stale' } })))
    await expect(oldWrite).rejects.toMatchObject({ name: 'AbortError' })
    expect(request).toHaveBeenCalledTimes(3)
    expect(request).toHaveBeenLastCalledWith('/api/private/', expect.objectContaining({
      headers: expect.objectContaining({ 'X-CSRFToken': 'fresh' }),
    }))
  })
})
