# Verify a ticket

Use this playbook before you tell your teammate a ticket is done, and before
you suggest opening or marking a PR ready. The goal is evidence they can see,
not a claim.

## 1. Pick the target

- **Real backend**: required whenever the ticket's endpoints have merged, and
  always for a ticket that includes integration.
- **Mock mode**: only while the backend endpoint is still missing. Say clearly
  in your report that it was checked against mocks.

Done when you have told your teammate which target you are using and why.

## 2. Prepare a fresh local database (real backend only)

Use a throwaway database so the check starts from known data. In `backend/`,
PowerShell:

```powershell
$env:SQLITE_PATH = '.data/verify.sqlite3'
uv run manage.py migrate
uv run manage.py seed_demo
uv run manage.py runserver 127.0.0.1:8000
```

POSIX shells use `SQLITE_PATH=.data/verify.sqlite3 uv run ...` for each
command. `seed_demo` prints the demo accounts and their password. Then start the
frontend with `npm run dev` in `frontend/`.

Done when you can sign in as the Approver and as a Staff account.

## 3. Run the checks

Run the [local verification](../../docs/development.md#local-verification)
commands that apply to the files you changed.

Done when every command has passed, or you have the failing output to report.

## 4. Capture every screen the ticket touches

From `frontend/`, for each path the ticket changes:

```sh
npm run verify -- --path /profile --as alice
```

In Git Bash, leave out the leading slash (`--path profile`), because Git Bash
rewrites it into a Windows folder. With the real backend, sign in instead with
`--email alice.chan@example.com --password <the seed_demo password>`. The
script takes screenshots at desktop and phone widths in light and dark themes,
and lists console errors, failed API requests and horizontal overflow.

Done when every path the ticket touches has a PASS, or you have the FAIL lines
to report.

## 5. Walk the acceptance criteria

Open the ticket with `gh issue view N`. For each acceptance criterion, do it in
the browser as the right person and note the evidence: a screenshot path, a test
name or a command result.

Done when every criterion has evidence or is marked as not working.

## 6. Report in plain words

Send your teammate this, filled in:

```md
Checked against: real backend | mock mode

Works:
- <criterion>: <evidence>

Does not work yet:
- <criterion>: <what happens instead>

Not checked:
- <anything you skipped, and why>

Screenshots: <folder>
```

Done when your teammate has the report. Leave committing, pushing and opening
a PR until they ask.
