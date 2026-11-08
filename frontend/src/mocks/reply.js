import { getActorAccounts, matchRequest } from './contract.js'
import { selectScenario } from './select.js'

/** The only stateful replay effects are signing in and out. Both transports use this. */
export function resolveMockRequest(catalogue, request, state) {
  const match = matchRequest(catalogue, request.method, request.url)
  const endpoint = match?.endpoint
  const overridden = state.overrides?.[endpoint?.key]
  let selection
  let nextActor
  const accounts = getActorAccounts(catalogue)
  const choose = name => ({ endpoint, name, response: endpoint.scenarios[name].response })
  const withAccount = (response, account) => ({ ...response, body: { data: account } })

  if (!overridden && endpoint?.key === 'POST /auth/login/') {
    const email = String(request.body?.email ?? '').trim().toLowerCase()
    const account = Object.entries(accounts).find(([, user]) => user.email === email)
    // Use the illustrative password in the contract, not real credentials.
    const password = endpoint.scenarios.signed_in.request.password
    if (!email || !request.body?.password) selection = choose('missing_credentials')
    else if (!account || request.body.password !== password) selection = choose('wrong_password')
    else {
      selection = choose('signed_in')
      selection.response = withAccount(selection.response, account[1])
    }
  } else if (!overridden && endpoint?.key === 'GET /auth/me/' && accounts[state.actor]) {
    // Brian and Chloe have account-list examples but no separate /me scenario.
    selection = choose(state.actor === 'kevin' ? 'approver' : 'staff')
    selection.response = withAccount(selection.response, accounts[state.actor])
  } else if (!overridden && endpoint?.key === 'POST /auth/logout/') {
    selection = choose(state.actor === 'anonymous' ? 'already_signed_out' : 'signed_out')
  } else {
    // CSRF and health examples are public and independent of session identity.
    const publicFixture = ['GET /csrf/', 'GET /health/'].includes(endpoint?.key)
    selection = selectScenario(catalogue, request, publicFixture ? { ...state, actor: 'anonymous' } : state)
  }

  if (selection.response.status >= 200 && selection.response.status < 300) {
    if (endpoint?.key === 'POST /auth/logout/') nextActor = 'anonymous'
    if (endpoint?.key === 'POST /auth/login/') {
      nextActor = Object.entries(accounts).find(([, user]) => user.id === selection.response.body?.data?.id)?.[0]
    }
  }
  return { ...selection, nextActor }
}
