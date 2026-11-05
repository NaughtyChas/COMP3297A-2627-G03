# LeaveFlowSE

COMP3297A 2026-27, Group G03. A staff leave-management web application for WorkSmartSE.

## Start here

| I want to... | Open |
| --- | --- |
| Pick up work | [Ready to start](https://github.com/NaughtyChas/COMP3297A-2627-G03/issues/views/MDQ6VmlldzI0MzYz) |
| See my assigned tickets | [My tickets](https://github.com/NaughtyChas/COMP3297A-2627-G03/issues/views/MDQ6VmlldzI0MzY1) |
| Browse implementation work | [Development tickets](https://github.com/NaughtyChas/COMP3297A-2627-G03/issues/views/MDQ6VmlldzI0MzY2) |
| Understand feature scope and progress | [Feature overview](https://github.com/NaughtyChas/COMP3297A-2627-G03/issues/views/MDQ6VmlldzI0MzY3) |
| Review a teammate's work | [PRs needing review](https://github.com/NaughtyChas/COMP3297A-2627-G03/pulls?q=is%3Apr%20is%3Aopen%20-is%3Adraft%20review%3Arequired) |
| Follow ongoing changes | [Open pull requests](https://github.com/NaughtyChas/COMP3297A-2627-G03/pulls?q=is%3Apr%20is%3Aopen) |

The four Issue views are shared with everyone who can access this repository.
Pin the views you use from their options menu. My tickets uses the signed-in
member's account automatically. Ready to start excludes claimed or blocked
tickets, so its list changes as work is assigned and prerequisites finish.

[LeaveFlowSE Development](https://github.com/users/NaughtyChas/projects/6)
provides the Project tables and feature progress. Project access is managed
separately; the shared repository views remain available without it.

## Work through pull requests

1. Read an available ticket and its native dependencies, then assign it to yourself.
2. Branch from `main` and open a Draft PR when there is useful work to share.
3. Put `Closes #N` in the **PR description** if that PR is intended to deliver the whole ticket. Use `Refs #N` for partial work and state what remains.
4. Discuss and review the change in the PR. A teammate approves, applicable checks pass, and a human merges.

A Draft can carry `Closes #N` from the start. GitHub creates the relationship
then, but closes the issue only after the PR merges into `main`. Keep auto-merge
disabled. The [contributor guide](CONTRIBUTING.md) explains the remaining details.

## Requirements and shared references

AI coding agents start with the [agent guide](Agents/README.md).

- [G03 product requirements and client clarifications](Agents/docs/full_spec.md)
- [Course deliverables, assessment and deployment requirements](Agents/docs/project_spec.md)
- [Optional PR writing reference](Agents/docs/PR_template.md)

The product specification and explicit later client clarifications define
functional scope. The writing reference is guidance, not a mandatory PR format.

## Local development

The foundation uses React/JavaScript + Vite, HeroUI v3 + Tailwind CSS v4,
React Router, TanStack Query, Django 5.2 + Django REST Framework and SQLite.
The browser reaches Django through the same-origin `/api` path.

Install Node **24.6+ in the 24.x line**, npm **11**, Python **3.13** and
[uv](https://docs.astral.sh/uv/getting-started/installation/). The frontend npm
lockfile and backend uv lockfile pin dependencies. Commands below work in
PowerShell and POSIX shells, without activating a virtual environment.

### First-time setup

From `backend/`:

```sh
uv sync --locked
uv run python configure_local.py
uv run manage.py migrate
```

To create the local Approver account, add the `APPROVER_*` values shown under
[Local source deployment](#local-source-deployment) to `backend/.env`, then run
`uv run manage.py seed_approver`. For a local walkthrough with the shared demo
accounts instead, run `uv run manage.py seed_demo`; it prints their sign-in
details.

From `frontend/`:

```sh
npm ci
```

### Start the application

Start the backend from `backend/`:

```sh
uv run manage.py runserver 127.0.0.1:8000
```

In a second terminal, start the frontend from `frontend/`:

```sh
npm run dev
```

Open **http://127.0.0.1:5173** and sign in. Vite proxies `/api` to Django; do
not call port 8000 directly from frontend code. The database lives in
`backend/.data/leaveflow.sqlite3`. Dependencies, local configuration and SQLite
state are ignored by Git.

To work on a screen whose endpoint is not built yet, run `npm run dev:mock`
instead of `npm run dev`; no backend is needed. See
[mock mode and demo data](docs/development.md#mock-mode-and-demo-data).

### After pulling changes

Repeat only the steps affected by the changes:

| Changed | Run in |
| --- | --- |
| `backend/uv.lock` | `backend/`: `uv sync --locked` |
| A migration under `backend/*/migrations/` | `backend/`: `uv run manage.py migrate` |
| `frontend/package-lock.json` | `frontend/`: `npm ci` |

`npm ci` deletes and reinstalls `frontend/node_modules`. Stop the frontend dev
server first; on Windows, a running server locks native modules and the
reinstall fails with `EPERM`.

This is a development foundation. The sign-in and account-management APIs
are implemented. Their screens and the leave features are delivered by their own
tickets. See the [development guide](docs/development.md)
for the project layout, shared helpers and checks, and the
[API contract](Agents/docs/api_contract.md) for the interfaces both teams maintain.

### Accounts and passwords

`seed_approver` creates the single Approver. Every other account is created by
the Approver inside the application, with an initial password the Approver
chooses and passes on themselves; the application sends no email. To reset a
password, the Approver edits the account and sets a new one, which signs that
person out of every session. When the Approver changes their own password, the
session they used stays signed in and their other sessions end. Staff cannot
change their own password, and there is no forgotten-password flow in this
release. The
[API contract](Agents/docs/api_contract.md#implemented-account-management-endpoints)
describes the endpoints; their screens come with #22.

The Approver account cannot be demoted, deactivated or deleted through the
application. To start over locally, stop the servers, delete
`backend/.data/leaveflow.sqlite3`, then repeat `migrate` and `seed_approver`.
With Docker, `docker compose down -v` deletes the volume, so use it only when
you want to lose the data.

## Deployment

Choose local source deployment or Docker. Both serve the built frontend and
`/api` from one Waitress process at **http://localhost:8000**. Vite's development
server is not needed. The sign-in and account screens and the leave features still
arrive in their own tickets. Both routes create the single initial Approver account
from the `APPROVER_*` settings described below.

### Local source deployment

Install the same Node, npm, Python and uv versions listed under Local development.
These commands work in PowerShell and POSIX shells. From `frontend/`:

```sh
npm ci
npm run build
```

From `backend/`:

```sh
uv sync --locked --no-dev
uv run --no-dev python configure_local.py
```

The configuration helper creates a random secret in the ignored `backend/.env`.
If that file already exists, it leaves it alone. Edit it for production:

```dotenv
DJANGO_SECRET_KEY=<keep the generated random secret>
DJANGO_DEBUG=false
DJANGO_ALLOWED_HOSTS=localhost,127.0.0.1
DJANGO_CSRF_TRUSTED_ORIGINS=http://localhost:8000,http://127.0.0.1:8000
DJANGO_SECURE_COOKIES=false
SQLITE_PATH=.data/leaveflow.sqlite3
SQLITE_TIMEOUT=5
APPROVER_EMAIL=approver@company.com
APPROVER_PASSWORD=<a strong password>
APPROVER_NAME=Approver Name
APPROVER_BIRTHDAY=1980-05-06
APPROVER_STAFF_ID=A001
APPROVER_DEPARTMENT=HR
APPROVER_YEAR_JOINED=2010
```

Use the actual hostname and origin if serving elsewhere. Hosts have no scheme
or port; trusted origins include both. `DJANGO_SECURE_COOKIES` defaults to false
for local HTTP. Set it to true when the browser uses HTTPS, including behind an
HTTPS reverse proxy. Keep the secret stable across restarts and out of Git.
Production requires an explicit secret, allowed hosts, trusted origins and
database path. Relative SQLite paths are resolved from `backend/`.

The `APPROVER_*` values describe the single Approver account. All of them are
required the first time, the birthday uses `YYYY-MM-DD`, and the password must
pass Django's password checks. Once the Approver exists, `seed_approver` makes
no changes and no longer needs these values, so you may remove the password
from `.env` afterwards.

Sign-in attempts are limited to 10 per minute per client IP. To change this,
set `LOGIN_THROTTLE_RATE` (for example `20/min`) in `.env` or `.env.docker`.

Then, still in `backend/`:

```sh
uv run --no-dev manage.py migrate --noinput
uv run --no-dev manage.py seed_approver
uv run --no-dev manage.py collectstatic --noinput
uv run --no-dev waitress-serve --listen=127.0.0.1:8000 config.wsgi:application
```

Open http://localhost:8000 and check that the page reports a connected backend
and database. Stop with Ctrl+C. The SQLite file is
`backend/.data/leaveflow.sqlite3`; collected frontend files are in the ignored
`backend/staticfiles/`. To back up, stop the server and copy the SQLite file to
a safe location. Restore it only while the server is stopped.

To upgrade, stop Waitress, back up the database, update the source, and repeat
the build, locked dependency install, migration, `seed_approver` and
collectstatic commands above. Then start Waitress again. Keep `.env` and the
database when upgrading.

### Docker

Install Docker Engine with the Compose plugin, or Docker Desktop with Linux
containers. No local Node or Python installation is needed. From the repository
root, copy the example configuration with the command for your shell:

PowerShell:

```powershell
Copy-Item .env.docker.example .env.docker
```

POSIX:

```sh
cp .env.docker.example .env.docker
```

Generate a random secret:

```sh
docker run --rm python:3.13.14-slim-bookworm python -c "import secrets; print(secrets.token_urlsafe(48))"
```

Paste it into `DJANGO_SECRET_KEY` in `.env.docker`. Set the hosts, origins and
secure-cookie flag as described above. Fill in `APPROVER_PASSWORD` and adjust the
other `APPROVER_*` values for the initial Approver; the first start fails until
they are complete. `.env.docker` is ignored and is never copied into the image.
Compose fixes `DEBUG=false` and stores SQLite at `/data/leaveflow.sqlite3` on
the named `leaveflow-data` volume.

```sh
docker compose up --build -d
docker compose ps
docker compose logs app
```

Wait for `healthy`, then open http://localhost:8000. The entrypoint runs
migrations and `seed_approver` before starting Waitress. If startup fails,
inspect the logs. The healthcheck queries `/api/health/`, including the database schema.

Stop the app with `docker compose down`. This keeps the volume. Do not add `-v`
unless you intend to delete its data. To back up while the app is stopped:

```sh
docker compose stop app
docker compose cp app:/data/leaveflow.sqlite3 ./leaveflow-backup.sqlite3
docker compose start app
```

Keep the backup outside Git. To restore, stop the app and copy the backup back
with `docker compose cp ./leaveflow-backup.sqlite3 app:/data/leaveflow.sqlite3`.
Restore the non-root user's ownership before starting it:

```sh
docker compose run --rm --no-deps --user root --entrypoint chown app 10001:10001 /data/leaveflow.sqlite3
docker compose start app
```

To upgrade, back up first, update the source, then run
`docker compose up --build -d`. The image is rebuilt and migrations run against
the existing volume. Take the app offline during upgrades to avoid overlapping
old and new processes writing to SQLite.

The image uses versioned Node, Python and uv bases rather than floating `latest`
tags. Tags can receive upstream rebuilds; digest pinning can be added if exact
image reproducibility is needed. Releases are manual Git tags and GitHub
Releases. There is no cloud route or deployment pipeline.

## Collaboration setup

Shared Issue views, labels and native Project workflows are configured. The
parent-issue helper from [PR #33](https://github.com/NaughtyChas/COMP3297A-2627-G03/pull/33)
is merged and active. Application CI checks the backend, frontend, Vite preview,
production source deployment and Docker on every pull request and pushes to main.
It checks browser startup and Docker data persistence after restart. See
[Local verification](docs/development.md#local-verification) for the same checks
on your machine. After real Actions acceptance, the owner selects `CI / required`
as a required check. Remaining merge-rule settings are tracked in
[#4](https://github.com/NaughtyChas/COMP3297A-2627-G03/issues/4).
