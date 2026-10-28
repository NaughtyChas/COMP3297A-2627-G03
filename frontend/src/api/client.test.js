import { afterEach, describe, expect, it, vi } from 'vitest'
import { apiRequest, resetCsrf } from './client'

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
})
