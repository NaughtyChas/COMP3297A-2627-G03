/** All browser API traffic shares this origin and this error contract. */
export const API_BASE = '/api'

export class ApiError extends Error {
  constructor(status, code, message, fields = {}) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.fields = fields
  }
}

let csrfToken
let csrfRequest

/** Forget the cached token, e.g. after sign-in or sign-out rotates it. */
export function resetCsrf() {
  csrfToken = undefined
}

async function readResponse(response) {
  if (response.status === 204) return undefined
  const body = await response.json().catch(() => null)
  if (!response.ok) {
    const error = body?.error
    throw new ApiError(
      response.status,
      error?.code || 'request_failed',
      error?.message || 'The request could not be completed.',
      error?.fields,
    )
  }
  if (!body || !Object.hasOwn(body, 'data')) {
    throw new ApiError(
      response.status,
      'invalid_response',
      'The service returned an unexpected response.',
    )
  }
  return body.data
}

async function getCsrfToken() {
  if (csrfToken) return csrfToken
  if (!csrfRequest) {
    csrfRequest = fetch(`${API_BASE}/csrf/`, {
      credentials: 'same-origin',
      cache: 'no-store',
    })
      .then(readResponse)
      .then((data) => {
        if (!data.csrf_token)
          throw new ApiError(
            0,
            'csrf_failed',
            'Refresh the page and try again.',
          )
        csrfToken = data.csrf_token
        return csrfToken
      })
      .finally(() => {
        csrfRequest = undefined
      })
  }
  return csrfRequest
}

/** Sends JSON; write failures are never automatically replayed. */
export async function apiRequest(path, { method = 'GET', body, signal } = {}) {
  if (!path.startsWith('/') || path.startsWith('//'))
    throw new Error('Use an API-relative path starting with one slash.')
  const headers = { Accept: 'application/json' }
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  const write = !['GET', 'HEAD', 'OPTIONS'].includes(method)
  if (write) headers['X-CSRFToken'] = await getCsrfToken()
  try {
    return await readResponse(
      await fetch(`${API_BASE}${path}`, {
        method,
        headers,
        credentials: 'same-origin',
        cache: 'no-store',
        body: body === undefined ? undefined : JSON.stringify(body),
        signal,
      }),
    )
  } catch (error) {
    // Session handling (expired sign-in, account changes) is added by #20.
    if (error.code === 'csrf_failed') resetCsrf()
    throw error
  }
}
