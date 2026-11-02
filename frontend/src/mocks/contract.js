/** Build the same catalogue from Vite imports or JSON read by a Node caller. */
export function createContract(files) {
  const documents = Object.values(files)
  return {
    endpoints: documents.filter(file => file.method !== '*').map(file => ({
      ...file,
      key: `${file.method} ${file.path}`,
    })),
    commonErrors: documents.find(file => file.method === '*'),
  }
}

// Node consumers supply files to createContract; only Vite loads this glob.
const files = import.meta.env
  ? import.meta.glob('../../../Agents/contract/*.json', { eager: true, import: 'default' })
  : {}

export const contract = createContract(files)

/** Match an API-relative or absolute URL without treating a concrete ID as a template. */
export function matchRequest(catalogue, method, url) {
  const parsed = new URL(url, 'http://mock.local')
  const path = parsed.pathname.replace(/^\/api(?=\/|$)/, '') || '/'
  for (const endpoint of catalogue.endpoints) {
    if (endpoint.method !== method.toUpperCase()) continue
    const segments = endpoint.path.split('/')
    const actual = path.split('/')
    if (segments.length !== actual.length) continue
    const params = {}
    const matches = segments.every((segment, index) => {
      const parameter = /^\{(\w+)\}$/.exec(segment)
      if (!parameter) return segment === actual[index]
      if (!actual[index]) return false
      params[parameter[1]] = decodeURIComponent(actual[index])
      return true
    })
    if (matches) return { endpoint, params, query: parsed.searchParams }
  }
  return null
}

/** Session identities come from the baseline contract, never a second fixture. */
export function getActorAccounts(catalogue) {
  const accounts = catalogue.endpoints.find(endpoint => endpoint.key === 'GET /accounts/')
    ?.scenarios.all_accounts.response.body.data.items ?? []
  return Object.fromEntries(accounts.map(account => [account.email.split('.')[0], account]))
}
