import { http, HttpResponse } from 'msw'
import { contract } from './contract.js'
import { resolveMockRequest } from './reply.js'
import { getMockState, setActor } from './state.js'

export const handlers = [http.all(/^https?:\/\/[^/]+\/api(?:\/|$)/, async ({ request }) => {
  const body = ['GET', 'HEAD'].includes(request.method) ? undefined : await request.json().catch(() => undefined)
  const { response, nextActor } = resolveMockRequest(contract, {
    method: request.method, url: request.url, body,
  }, getMockState())
  if (nextActor !== undefined) setActor(nextActor)
  const options = { status: response.status, headers: response.headers }
  return response.body === undefined
    ? new HttpResponse(null, options)
    : HttpResponse.json(response.body, options)
})]
