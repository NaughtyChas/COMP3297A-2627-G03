> [!NOTE] 
> **Public Archive**  
> Group project repo for HKU COMP3297A Fall 2026, group G03; grades to be released.  
> We changed visibility to "*Public*" on 2026/11/30.

# LeaveFlowSE

LeaveFlowSE is a staff leave-management web application for WorkSmartSE, a company of about 40 people. It replaces paper forms, WhatsApp messages and a shared spreadsheet with one place to apply for leave, decide applications and look up who is away.

Built by Group G03 for COMP3297A Software Engineering at the University of Hong Kong, 2026-27.

## What it does

**Staff can:**

- Sign in with a company email and password
- See their personal details and yearly entitlements of 12 annual and 14 sick days
- Check their annual quota, remaining balance, sick days taken and leave history on a dashboard
- Apply for annual, sick or Special leave, with the rules checked before the application is accepted. Special leave needs a reason and uses no quota
- Get annual leave of up to 2 days, and one-day Special leave booked in advance within 7 days of their birthday, approved automatically when at most one other person is on approved leave each day. Other applications wait for the Approver
- Edit or cancel a pending application, and cancel approved or auto-approved leave up to the day before it starts

**The Approver can also:**

- Create and edit staff accounts
- See how many applications are waiting
- Review all pending applications by start date, then approve or reject them with a comment
- Choose a date and see the leave records of all staff for that date
- Cancel another person's auto-approved leave before it starts

The company has exactly one Approver. That account is created at deployment, and it can apply for and decide its own leave.

[USER_STORIES.md](USER_STORIES.md) has the full requirements, with acceptance criteria for each one.

This is version 1.1. It adds the changes from the
[requirement-change memo](Agents/docs/full_spec.md#v11-requirement-changes) and the recorded client clarification: Special leave, automatic approval, and the Approver's cancellation of auto-approved leave. The user stories and the demo data include them. [test_report.md](test_report.md) describes how this release was tested. To upgrade an existing v1.0 installation, see [Back up, restore and upgrade](#back-up-restore-and-upgrade).

## Deployment

There are two ways to deploy, and both give the same result: one server process at <http://localhost:8000> that serves the application and its API. There is no hosted cloud version, so every deployment runs on a machine you control. Docker needs only Docker. Local source needs no container, and it can also load a demo database.

| | Local source | Docker |
| --- | --- | --- |
| Install first | Node 24.6 or later in the 24.x line, npm 11, [uv](https://docs.astral.sh/uv/getting-started/installation/) (uv fetches Python 3.13 if needed) | Docker Desktop, or Docker Engine with the Compose plugin |
| Operating system | Windows, macOS or Linux | Any that runs Linux containers |
| Demo database | Yes | No |
| Database location | `backend/.data/` | The `leaveflow-data` Docker volume |

Either way, start by cloning the repository and opening a terminal in its root folder.

```sh
git clone https://github.com/NaughtyChas/COMP3297A-2627-G03.git
cd COMP3297A-2627-G03
```

### Local source

```sh
uv run leaveflow.py setup
uv run leaveflow.py start
```

Then open <http://localhost:8000>. This database is empty apart from the Approver account. `setup` prints that account's email and a generated password at the end, **once**, so save the password before you continue. Then follow [First sign-in](#first-sign-in).

Press Ctrl+C in the terminal to stop the server. Run `uv run leaveflow.py start` to start it again.

#### Try it with demo data

To look around without creating anything yourself, use the demo database instead.

```sh
uv run leaveflow.py setup --demo
uv run leaveflow.py start --demo
```

Sign in with any of these fictional accounts. They all use the password `Cedar!River9-Lantern`.

| Name | Email | Role |
| --- | --- | --- |
| Kevin Lau | `kevin.lau@example.com` | Approver |
| Alice Chan | `alice.chan@example.com` | Staff |
| Brian Wong | `brian.wong@example.com` | Staff |
| Chloe Lee | `chloe.lee@example.com` | Staff |

They come with 20 sample leave applications across all three types and all five statuses, including Auto-approved. The sample dates are fixed around November 2026 while the application uses the real date, so what counts as past, or can still be cancelled, depends on when you run it.

The demo uses its own file, `backend/.data/leaveflow-demo.sqlite3`, and never touches the empty database. To restore the original demo data, stop the server, delete that file and run `setup --demo` again. The demo password is public, so do not keep real information in this database.

#### What the commands do

`setup` runs these commands in order and prints each one first. If one fails, it stops and shows the error. Fix the problem and run `setup` again: finished steps are safe to repeat, and existing accounts and leave are kept.

| Step | From | Command | Purpose |
| --- | --- | --- | --- |
| 1 | `frontend/` | `npm ci`, `npm run build` | Install the locked packages and build the frontend |
| 2 | `backend/` | `uv sync --locked --no-dev`, `python configure_local.py` | Install the locked packages and create `backend/.env` with a random secret key, if that file is missing |
| 3 | `backend/` | `manage.py migrate --noinput` | Create or update the database |
| 4 | `backend/` | `manage.py seed_approver`, or `manage.py seed_demo` with `--demo` | Create the Approver, or the demo accounts and leave |
| 5 | `backend/` | `manage.py collectstatic --noinput` | Collect the built frontend for the server |

`start` first checks that this route is set up, the port is free and the database is up to date, and it tells you what to do if not. It then runs Waitress on `127.0.0.1`. To use another port, add `--port`, for example `uv run leaveflow.py start --port 8080`.

### Docker

Run these commands from the repository root.

1. Create the configuration file.

   ```sh
   # macOS, Linux, Git Bash
   cp .env.docker.example .env.docker
   ```

   ```powershell
   # PowerShell
   Copy-Item .env.docker.example .env.docker
   ```

2. Generate a secret key.

   ```sh
   docker run --rm python:3.13.14-slim-bookworm python -c "import secrets; print(secrets.token_urlsafe(48))"
   ```

3. Open `.env.docker`, paste the key into `DJANGO_SECRET_KEY`, and fill in `APPROVER_PASSWORD`. Change the other `APPROVER_*` values to the real Approver's details. See [Configuration](#configuration) for the rules.

4. Build and start the application. This waits until it passes its health check.

   ```sh
   docker compose up --build -d --wait
   ```

5. Open <http://localhost:8000> and [sign in](#first-sign-in).

If startup fails, `docker compose logs app` shows why. The most common cause is a missing or too-weak `APPROVER_*` value.

To stop the application, run `docker compose down`. Your data stays in the volume. Adding `-v` to that command **deletes all data**.

### First sign-in

Sign in as the Approver, then open **Accounts** to create an account for each staff member. You choose each person's initial password and give it to them yourself, because the application sends no email.

To check that the server and database are up without signing in, open <http://localhost:8000/api/health/>. It returns `{"data": {"status": "ok"}}`.

### Configuration

**Local source** needs no configuration. For this route, `leaveflow.py` sets the debug, host, origin, secure-cookie and database settings itself and ignores any values for them in `backend/.env`. That file holds the secret key, and you can add two optional things to it:

- To choose the Approver's details, add any of the `APPROVER_*` settings below before the first `setup`. If you add `APPROVER_PASSWORD`, `setup` uses it and does not print a password.
- `SQLITE_TIMEOUT` and `LOGIN_THROTTLE_RATE` work as described below.

**Docker** reads these settings from `.env.docker`, which is not committed to Git.

| Setting | Required | Meaning |
| --- | --- | --- |
| `DJANGO_SECRET_KEY` | Yes | A long random secret. Keep it the same across restarts and out of Git. |
| `DJANGO_ALLOWED_HOSTS` | Yes | Comma-separated hostnames, with no scheme or port. |
| `DJANGO_CSRF_TRUSTED_ORIGINS` | Yes | Comma-separated origins, with scheme and port, such as `http://localhost:8000`. |
| `DJANGO_SECURE_COOKIES` | No | `true` when browsers reach the application over HTTPS, including through a reverse proxy. Defaults to `false`. |
| `SQLITE_TIMEOUT` | No | Seconds a write waits for the database before failing. Defaults to `5`. |
| `LOGIN_THROTTLE_RATE` | No | Sign-in attempts allowed per client IP address. Defaults to `10/min`. |
| `APPROVER_EMAIL`, `APPROVER_NAME`, `APPROVER_STAFF_ID`, `APPROVER_DEPARTMENT` | First start | The Approver's details. |
| `APPROVER_BIRTHDAY` | First start | The Approver's birthday, as `YYYY-MM-DD`. |
| `APPROVER_YEAR_JOINED` | First start | The year the Approver joined. |
| `APPROVER_PASSWORD` | First start | At least 8 characters, not common, not all numbers, and not similar to the Approver's other details. |

The `APPROVER_*` values are used once. After the Approver account exists, later starts leave it unchanged and no longer need them, so you can remove the password from the file.

Both routes accept connections from this machine only. To let other machines reach a Docker deployment, run a reverse proxy on the same machine and add the public hostname to both `DJANGO_ALLOWED_HOSTS` and `DJANGO_CSRF_TRUSTED_ORIGINS`.

### Back up, restore and upgrade

All data is in one SQLite file. Keep backups outside the repository.

**With local source**, the database is `backend/.data/leaveflow-clean.sqlite3`. Stop the server and copy that file somewhere safe. To restore, stop the server and copy it back.

To upgrade, stop the server, back up the database and run `git pull`. Then run `uv run leaveflow.py setup` and `uv run leaveflow.py start` again. Accounts and leave are kept.

The application cannot show a generated Approver password again. If you lose it and the database has nothing worth keeping, stop the server, delete the file and run `setup` again to get a new Approver and password.

**With Docker**, back up with:

```sh
docker compose stop app
docker compose cp app:/data/leaveflow.sqlite3 ../leaveflow-backup.sqlite3
docker compose start app
```

To restore a backup:

```sh
docker compose stop app
docker compose cp ../leaveflow-backup.sqlite3 app:/data/leaveflow.sqlite3
docker compose run --rm --no-deps --user root --entrypoint chown app 10001:10001 /data/leaveflow.sqlite3
docker compose start app
```

To upgrade, back up, update the source, then run `docker compose up --build -d --wait`. Migrations run against the existing volume when the application starts.

## Accounts and passwords

Only the Approver creates accounts, and new accounts are always Staff. Staff cannot change their own password, and there is no forgotten-password flow. To reset a password, the Approver edits the account and sets a new one, which signs that person out everywhere. When the Approver changes their own password, the session they used stays signed in and their other sessions end.

The Approver account cannot be demoted, deactivated or deleted through the application.

## Local development

Development runs the backend and a hot-reloading frontend side by side, with its own database at `backend/.data/leaveflow.sqlite3`, separate from both `leaveflow.py` databases. Install the local source tools listed under [Deployment](#deployment) first.

From `backend/`, once:

```sh
uv sync --locked
uv run python configure_local.py
uv run manage.py migrate
uv run manage.py seed_demo
```

`seed_demo` creates four fictional accounts with sample leave and prints their password. It refuses to run unless `DJANGO_DEBUG=true`, which is what `configure_local.py` sets.

From `frontend/`, once:

```sh
npm ci
```

Then start each side in its own terminal, and open <http://127.0.0.1:5173>.

```sh
# From backend/
uv run manage.py runserver 127.0.0.1:8000

# From frontend/
npm run dev
```

To start again with a clean local database, stop the servers, delete `backend/.data/leaveflow.sqlite3`, and repeat `migrate` and `seed_demo`.

### Tests

```sh
# From backend/
uv run manage.py test --noinput

# From frontend/
npm run check          # lint, unit tests and production build
npm run test:e2e       # browser tests; first run: npx playwright install chromium
```

GitHub Actions runs these checks on every pull request, along with both deployment routes.

## Built with

| Part | Technology |
| --- | --- |
| Frontend | React 19, Vite, HeroUI v3, Tailwind CSS v4, React Router, TanStack Query |
| Backend | Django 5.2, Django REST Framework, Waitress |
| Database | SQLite |

The browser talks only to the same origin, through `/api`. Both deployment routes serve the built frontend from Django, with no separate web server.

## Project layout

```text
backend/          Django project: accounts, leave rules and the API
frontend/         React application and browser tests
docs/             Developer guides
Agents/           API contract, requirements and shared team references
docker/           Container start-up script
leaveflow.py      One-command local setup and start
USER_STORIES.md   Requirements as user stories with acceptance criteria
test_report.md    How the team validated the product
CONTRIBUTING.md   How the team works: tickets, branches and reviews
```

## Further reading

- [User stories and acceptance criteria](USER_STORIES.md)
- [Test report](test_report.md)
- [Contributing](CONTRIBUTING.md)
- [Developer guide](docs/development.md)
- [API contract](Agents/docs/api_contract.md)
- [Product specification and client clarifications](Agents/docs/full_spec.md)

## Developers / Contributors

[Naucha](https://github.com/NaughtyChas)
[antyc](https://github.com/antyc)
[xzanovsky](https://github.com/xzanovsky)
[charlice-du](https://github.com/charlice-du)
[rachelye2005](https://github.com/rachelye2005)

## License

[MIT](LICENSE)
