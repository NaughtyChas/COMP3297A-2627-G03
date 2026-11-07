# Personal profile: #21 work in progress

The read-only profile view is ready for layout review. **#21 is not complete:**
the shared shell/current-user state (#20) now supplies it on this branch, but
the real profile endpoint (#7) still needs to be integrated and checked.

## Preview

With the frontend development server running, open
`http://127.0.0.1:5173/_dev/profile`. The banner explicitly labels fictional
sample data. The links demonstrate loaded, loading, request-error and
expired-session states. Retry in this preview only returns to the sample view.
The preview route and its fixture are excluded from production builds.

## Connection with #20

`src/features/profile/ProfilePage.jsx` accepts these props:

- `user`: the current-user object in the API contract, already unwrapped from
  `data` by the shared API client.
- `isPending`: whether initial current-user loading is pending.
- `error`: the current-user request error, including its `code`.
- `onRetry`: an optional callback that refetches current-user data.

`SessionProfile` passes the user from the shared session/current-user state.
This page adds no second session provider, authentication request or query key.
The API-connected route is `/profile`; the development preview
route is not a product URL. The shell owns sign-in redirects and cache
clearing on account changes, sign-out and expired authentication.

`AuthenticatedLayout` handles session loading/errors before rendering the
private profile. The standalone preview still exercises the view's own state
props. See `docs/app-shell.md` for full-flow previews and shared-session checks.

## Completion checks still needed

- Sign in as Staff and Approver and display each user's six real personal fields.
- Show returned annual/sick entitlements (12/14), not remaining balances.
- Confirm loading, failure/retry, sign-out and account-switch behaviour with
  the shared shell and real API; previous users' data must not remain visible.
- Confirm the page is read-only and usable at mobile/desktop widths.
- Complete the project checks and teammate review before closing #21.

Personal account editing is #22. Profile entitlements are not the dashboard's
remaining balance. Missing values display “Not available”; the page does not
invent 12/14 if those fields are absent. Date-only birthdays remain YYYY-MM-DD
without browser-timezone conversion.

## Local verification of this first view

- Frontend lint, 9 unit tests (including 5 profile cases), and production build passed.
- Backend checks, migration consistency, Ruff and 10 existing tests passed.
- Both existing Playwright startup tests passed against Vite's production preview
  connected to the real local backend/database.
- Browser checks exercised all development preview states and Retry, with no
  page errors or horizontal overflow at 390px/320px. Desktop and 320px screenshots
  were visually reviewed. Fictional profile values were absent from build output.

These checks validate the view and existing startup flow, not real profile API
integration. Docker/source-deployment checks have not been rerun for this draft.
