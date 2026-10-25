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

Open **http://127.0.0.1:5173**. The page reports whether the browser reached
Django and the SQLite database. Vite proxies `/api` to Django; do not call port
8000 directly from frontend code. The database lives in
`backend/.data/leaveflow.sqlite3`. Dependencies, local configuration and SQLite
state are ignored by Git.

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

This is a development foundation only. Sign-in, accounts and leave features are
delivered by their own tickets. See the [development guide](docs/development.md)
for the project layout, shared helpers and checks, and the
[API contract](Agents/docs/api_contract.md) for the interfaces both teams maintain.

Production packaging and complete deployment instructions belong to
[#3](https://github.com/NaughtyChas/COMP3297A-2627-G03/issues/3). The development
servers above are not a production deployment.

## Collaboration setup

Shared Issue views, labels and native Project workflows are configured. The
parent-issue helper from [PR #33](https://github.com/NaughtyChas/COMP3297A-2627-G03/pull/33)
is merged and active. Application CI checks the backend, frontend and fresh
runtime startup on every pull request and pushes to main. See
[Local verification](docs/development.md#local-verification) for the same checks
on your machine. After real Actions acceptance, the owner selects `CI / required`
as a required check. Remaining merge-rule settings are tracked in
[#4](https://github.com/NaughtyChas/COMP3297A-2627-G03/issues/4).
