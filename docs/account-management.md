# Account management

Sign in as the Approver and open `/accounts`. Select an account to view its
details, create a Staff account, or edit the selected account. Creation requires
six personal fields and an initial password. Editing sends changed fields and
includes a password only when Change password is selected.

The page uses GET, POST and PATCH endpoints from #43. Account queries include
the current user's ID. Staff see the access message when visiting the route,
and the backend enforces the same permission.

Successful saves reload the list and select the saved account. Editing the
Approver's own details updates the shared identity and header. Their own password
change keeps the current session. The frontend refreshes its CSRF token before
the next write.

Validation errors appear beside the form fields. When a save result is uncertain,
the form closes and further changes wait for Reload accounts. That action
rechecks identity and reads the list so the user can inspect the saved details.
Password changes can be checked by signing in again. If a confirmed save is
followed by a failed list refresh, Account saved remains visible alongside the
list's retry control.

Year joined accepts integers from 1900 through the current year. Birthday must
be before today. Date bounds use Asia/Hong_Kong, matching Django.

## Verification

On 2026-11-02, real browser checks against backend main `14ebb30` covered
Approver list/details and reload, unauthenticated redirect, Staff route denial
and backend 403, creation, duplicate-email validation, edit persistence, own-name
and password updates, retained login after refresh, and login with the new
password. A create request completed on the backend while its response was
discarded in the browser. Reload recovered the new record with one POST.

Frontend lint, 29 unit tests and production build passed. Charlice reviewed the
fictional list/create/edit previews. The real create/edit flow is ready for
manual review.

## Preview and delivery

`/_dev/accounts` provides fictional records and request-state controls during
development. Production routes use the shared session from #40.

PR #42 targets the #40 branch. After the shared foundation merges, retarget it
to main and run final integration checks. Styling will follow the shared revamp.
