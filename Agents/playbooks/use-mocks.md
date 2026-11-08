# Build a screen with mock data

Use this playbook when a frontend ticket needs an endpoint that the backend has
not merged yet, or when you want to see an error case that is hard to trigger
for real. Mock mode answers every `/api` request from the examples in
`Agents/contract/`, so what works here is what the contract promises.

## 1. Start mock mode

From `frontend/`:

```sh
npm run dev:mock
```

Open http://127.0.0.1:5173. No backend is needed. `npm run dev` still uses the
real backend and is unaffected.

Done when the app loads and the "Mock data" pill shows in the bottom-left
corner.

## 2. Choose who is signed in and what the backend answers

Open the "Mock data" panel:

- **Who you are**: the Approver (Kevin) or one of the Staff (Alice, Brian,
  Chloe), or signed out. These are the demo accounts in
  `Agents/contract/README.md`.
- **Endpoint scenarios**: force any endpoint to one of its examples, for
  example `POST /leave-applications/` to `quota_exceeded`. "Default" picks the
  normal success example for the current person.

The choice survives a reload. "Reset all" clears it.

Done when you have shown your teammate the screen as each role the ticket
mentions, plus every error case in the endpoint's contract section.

## 3. Write the screen as if the backend were real

- Call the API only through `apiRequest()` and the shared query keys, exactly
  as the frontend conventions in `docs/development.md` describe.
- Feature code never imports from `src/mocks/`. Mock mode works underneath the
  normal code, so nothing changes when the real endpoint arrives.
- Saving returns the example response but does not change what later reads
  return. To check a full flow such as "submit, then see it in the history",
  use the real backend (see [verify-ticket](verify-ticket.md)).

Done when the screen handles the success example and every error example for
its endpoints, with field errors next to their fields.

## 4. When an example is missing

A response with code `mock_missing_example` means the contract has no example
for that request, for that person. Do not work around it in the screen. Either
the screen is asking for something the contract does not offer, or the
contract is missing a case: follow
[change-the-contract](change-the-contract.md) and add the example in your
ticket PR.

Done when the screen no longer hits a missing example, or the contract change
is part of your PR.

## 5. Before calling the ticket done

Mock mode is for building. A ticket that includes integration is finished only
after it works against the real backend: follow [verify-ticket](verify-ticket.md)
once the endpoint has merged.
