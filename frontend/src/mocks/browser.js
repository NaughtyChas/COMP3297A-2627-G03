import { setupWorker } from 'msw/browser'
import { handlers } from './handlers.js'

export const worker = setupWorker(...handlers)

export async function startMocks() {
  await worker.start({
    serviceWorker: { url: '/mockServiceWorker.js' },
    onUnhandledRequest(request, print) {
      if (/^\/api(?:\/|$)/.test(new URL(request.url).pathname)) print.error()
    },
  })
}
