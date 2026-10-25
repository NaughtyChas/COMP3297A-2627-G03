# LeaveFlowSE frontend development

This branch proposes a minimal React + Vite workspace using the team's agreed
JavaScript/CSS stack. It provides local development, linting, formatting and a
production build. The current page is a placeholder; no account or leave feature
is implemented.

The `frontend/` location and tooling are provisional until coordinated with the
owner of issue #2 and the other frontend developer. This is partial preparation
related to #2, not completion of the shared application/API setup.

## Requirements and first run

Use Node.js 24.x and npm 11.x. A `.nvmrc` is provided for compatible version
managers; a version manager is optional when Node is already installed.

Open a terminal in this directory (the one containing `package.json`):

```powershell
npm ci
npm run dev
```

Open http://127.0.0.1:5173. Save a change in `src/App.jsx` to see Vite refresh the
page. Stop the server with Ctrl+C. If the port is occupied, stop your previous
server or explicitly choose another port with `npm run dev -- --port 5174`.

No backend, environment file or credentials are needed for this placeholder.
The development and preview servers bind to the local computer only.

## Commands

| Command                | Purpose                                                     |
| ---------------------- | ----------------------------------------------------------- |
| `npm run dev`          | Start development with hot reload                           |
| `npm run lint`         | Check JavaScript/React with Oxlint; warnings fail the check |
| `npm run format`       | Format frontend files with Prettier                         |
| `npm run format:check` | Check formatting without changing files                     |
| `npm run build`        | Build static files in `dist/`                               |
| `npm run check`        | Run lint, formatting validation and build                   |
| `npm run preview`      | Serve a completed build at http://127.0.0.1:4173            |

The preview command is for local verification, not production hosting. Runtime
packaging remains part of issue #3. The `check` command does not run automated
application tests: add meaningful tests with the features they cover.

Commit `package-lock.json` with dependency changes and use `npm ci` to reproduce
the installation. Use `npm install` when intentionally changing dependencies.
Do not commit `node_modules/`, `dist/`, local `.env` files or credentials. Browser
code and Vite's `VITE_*` variables are public, so they must never contain secrets.

## Source files

- `src/main.jsx`: mounts React with StrictMode enabled.
- `src/App.jsx`: temporary starting page; replace it as the shared shell is built.
- `src/index.css`: basic global styles.
- `src/App.css`: starting-page styles.
- `vite.config.js`: React plugin and local server addresses.
- `.oxlintrc.json`: React lint rules from the official Vite template.

Create feature folders when implementing the relevant tickets. Routes, UI
components, authentication, API calls and state management should follow the
shared decisions rather than guessing backend endpoints or session storage.

## Before feature work

1. Coordinate this proposed folder/tooling setup with issue #2's owner.
2. Agree routes and shared components with the owner of issue #20.
3. Use the API contract created in #2 for payloads, errors, authentication and dates.
4. Follow `../CONTRIBUTING.md` for tickets, branches and PR review. Link partial
   setup work using `Refs #2`; do not close #2 with this frontend-only scaffold.

AI assistance: Codex prepared this initial scaffold and setup documentation.

## References

- [React learning guide](https://react.dev/learn)
- [Vite getting started](https://vite.dev/guide/)
- [Vite deployment and local preview](https://vite.dev/guide/static-deploy.html)
