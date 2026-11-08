# Personal leave history (#25 draft)

`/requests` reads the signed-in person's records from `GET /leave-applications/`
through `apiRequest`. The backend owns applicant filtering, ordering, action
eligibility, and the `days` value. The page renders every returned year and
status, including Cancelled, without changing the server order. It uses the
shared session, `StatusPill`, `DateTile`, and HeroUI components.

The list query uses `queryKeys.leaveHistory(user.id)`. After a confirmed create,
edit, cancel, or approval, call `invalidateLeaveHistory(queryClient, user.id)`
from `frontend/src/features/requests/historyQuery.js`. When the same write also
changes the dashboard, invalidate its key as well. A visible Refresh button
re-reads the server for changes from another session; focus revalidation is
also enabled by the shared query client.

`LeaveHistoryPage` accepts `onEdit(item)` and `onCancel(item)` callbacks. It only
renders the relevant action when the API returns `can_edit` or `can_cancel`.
Until #28 wires the edit route and cancel flow, these controls stay disabled and
the page explains why. #27 owns the new-request screen. No mutation or balance
calculation belongs to this page.

## Verification

- `npm run lint`, `npm test`, and `npm run build` pass.
- `npm run test:e2e -- leave-history.spec.js` covers the repository contract's
  personal history, Cancelled, empty and failure states, retry, refresh, and
  mobile overflow.
- The real backend check uses a disposable SQLite database migrated with
  `manage.py migrate`, and accounts and leave records from `manage.py seed_demo`.
  Run
  `npm run verify -- --path requests --email alice.chan@example.com --password
  <seed_demo password>` while the backend and Vite are running. It saves four
  desktop/mobile, light/dark screenshots in the ignored `verify-output/` folder.

The client confirmed that personal history includes all application records
across all periods. Remaining before #25 can close: integrate #28's edit and
cancel actions, and confirm that the approval flow invalidates history after
decisions. #27 already invalidates the signed-in user's queries after creation.
