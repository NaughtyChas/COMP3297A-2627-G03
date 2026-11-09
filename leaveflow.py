# /// script
# requires-python = ">=3.13,<3.14"
# dependencies = []
# ///
"""Set up and start LeaveFlowSE from source on this machine.

    uv run leaveflow.py setup [--demo]
    uv run leaveflow.py start [--demo] [--port PORT]

The normal and demo routes use separate database files, and neither touches the
database used by local development. Setup prints each command before running
it, stops at the first failure, and is safe to run again.
"""

import argparse
import os
from pathlib import Path
import re
import secrets
import shutil
import socket
import subprocess
import sys

ROOT = Path(__file__).resolve().parent
BACKEND = ROOT / "backend"
FRONTEND = ROOT / "frontend"
DEFAULT_PORT = 8000
SERVED_INDEX = BACKEND / "staticfiles" / "index.html"

# Keep these in line with "engines" in frontend/package.json.
NODE_MINIMUM = (24, 6)
NPM_MAJOR = 11

APPROVER_DEFAULTS = {
    "APPROVER_EMAIL": "approver@company.com",
    "APPROVER_NAME": "Approver Name",
    "APPROVER_BIRTHDAY": "1980-05-06",
    "APPROVER_STAFF_ID": "A001",
    "APPROVER_DEPARTMENT": "HR",
    "APPROVER_YEAR_JOINED": "2010",
}


class SetupError(Exception):
    """A problem the user can fix, reported without a traceback."""


def database_path(demo):
    name = "leaveflow-demo.sqlite3" if demo else "leaveflow-clean.sqlite3"
    return BACKEND / ".data" / name


def setup_command(demo):
    return "uv run leaveflow.py setup" + (" --demo" if demo else "")


def server_env(demo, port=DEFAULT_PORT):
    """Return the settings for this route, which take priority over backend/.env."""
    env = os.environ.copy()
    # uv runs this script in its own environment. The backend must use its own.
    env.pop("VIRTUAL_ENV", None)
    env.update(
        DJANGO_DEBUG="false",
        DJANGO_ALLOWED_HOSTS="localhost,127.0.0.1",
        DJANGO_CSRF_TRUSTED_ORIGINS=f"http://localhost:{port},http://127.0.0.1:{port}",
        DJANGO_SECURE_COOKIES="false",
        SQLITE_PATH=str(database_path(demo)),
    )
    return env


def run(command, cwd, env=None, capture=False):
    """Run a command, echoing it first, and stop setup if it fails."""
    print(f"$ {' '.join(command)}", flush=True)
    executable = shutil.which(command[0])
    if executable is None:
        raise SetupError(f"Could not find {command[0]}. Install it and run this again.")
    result = subprocess.run(
        [executable, *command[1:]],
        cwd=cwd,
        env=env or {k: v for k, v in os.environ.items() if k != "VIRTUAL_ENV"},
        stdout=subprocess.PIPE if capture else None,
        text=capture,
    )
    if capture:
        print(result.stdout, end="", flush=True)
    if result.returncode != 0:
        raise SetupError(f"This command failed: {' '.join(command)}")
    return result.stdout if capture else None


def version_of(tool):
    executable = shutil.which(tool)
    if executable is None:
        raise SetupError(f"Could not find {tool}. Install it and run this again.")
    output = subprocess.run(
        [executable, "--version"], capture_output=True, text=True
    ).stdout
    match = re.search(r"(\d+)\.(\d+)", output)
    if match is None:
        raise SetupError(f"Could not read the {tool} version from: {output.strip()}")
    return int(match[1]), int(match[2])


def check_tools():
    node = version_of("node")
    if not NODE_MINIMUM <= node < (NODE_MINIMUM[0] + 1, 0):
        raise SetupError(
            f"Node {NODE_MINIMUM[0]}.x at {NODE_MINIMUM[0]}.{NODE_MINIMUM[1]} or later "
            f"is required, but this machine has {node[0]}.{node[1]}."
        )
    npm = version_of("npm")
    if npm[0] != NPM_MAJOR:
        raise SetupError(
            f"npm {NPM_MAJOR} is required, but this machine has {npm[0]}.{npm[1]}."
        )


def keys_in_backend_env():
    path = BACKEND / ".env"
    if not path.exists():
        return set()
    return {
        line.split("=", 1)[0].strip()
        for line in path.read_text(encoding="utf-8").splitlines()
        if "=" in line and not line.lstrip().startswith("#")
    }


def seed_clean(env):
    """Create the Approver. Return its sign-in details if this run made them up."""
    configured = keys_in_backend_env() | set(os.environ)
    env = env | {
        key: value for key, value in APPROVER_DEFAULTS.items() if key not in configured
    }
    generated = None
    if "APPROVER_PASSWORD" not in configured:
        generated = secrets.token_urlsafe(12)
        env["APPROVER_PASSWORD"] = generated
    output = run(
        ["uv", "run", "--no-dev", "manage.py", "seed_approver"],
        BACKEND,
        env,
        capture=True,
    )
    # seed_approver prints this line only when it made the account.
    created = re.search(r"Created Approver (\S+)\.", output)
    return (created[1], generated) if created and generated else None


def setup(demo):
    check_tools()
    env = server_env(demo)

    print("\n[1/5] Install and build the frontend", flush=True)
    run(["npm", "ci"], FRONTEND)
    run(["npm", "run", "build"], FRONTEND)

    print("\n[2/5] Install the backend and create backend/.env if needed", flush=True)
    run(["uv", "sync", "--locked", "--no-dev"], BACKEND)
    run(["uv", "run", "--no-dev", "python", "configure_local.py"], BACKEND)

    print("\n[3/5] Prepare the database", flush=True)
    print(f"Database file: {database_path(demo)}", flush=True)
    run(["uv", "run", "--no-dev", "manage.py", "migrate", "--noinput"], BACKEND, env)

    print("\n[4/5] Prepare the accounts", flush=True)
    generated = None
    if demo:
        # seed_demo guards against real deployments by requiring DEBUG. This one
        # command may pass that guard because its database is the demo file.
        run(
            ["uv", "run", "--no-dev", "manage.py", "seed_demo"],
            BACKEND,
            env | {"DJANGO_DEBUG": "true"},
        )
    else:
        generated = seed_clean(env)

    print("\n[5/5] Collect the files the server delivers", flush=True)
    run(["uv", "run", "--no-dev", "manage.py", "collectstatic", "--noinput"], BACKEND, env)

    print("\nSetup is complete.")
    if generated:
        print(f"Approver email:    {generated[0]}")
        print(f"Approver password: {generated[1]}")
        print("Save this password now. It is shown only once.")
    print(f"Next, run: uv run leaveflow.py start{' --demo' if demo else ''}")


def port_is_free(port):
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as probe:
        try:
            probe.bind(("127.0.0.1", port))
        except OSError:
            return False
    return True


def start(demo, port):
    if not SERVED_INDEX.exists() or not database_path(demo).exists():
        raise SetupError(f"This route is not set up yet. Run: {setup_command(demo)}")
    if not port_is_free(port):
        raise SetupError(
            f"Port {port} is already in use. Stop the program using it, or add "
            "--port with another number."
        )

    env = server_env(demo, port)
    pending = subprocess.run(
        [shutil.which("uv"), "run", "--no-dev", "manage.py", "migrate", "--check"],
        cwd=BACKEND,
        env=env,
        capture_output=True,
        text=True,
    )
    if pending.returncode != 0:
        raise SetupError(
            f"The database or install is out of date. Run: {setup_command(demo)}"
        )

    print(f"LeaveFlowSE is starting at http://localhost:{port}", flush=True)
    print(f"Database file: {database_path(demo)}", flush=True)
    print("Press Ctrl+C to stop.", flush=True)
    try:
        return subprocess.run(
            [
                shutil.which("uv"),
                "run",
                "--no-dev",
                "waitress-serve",
                f"--listen=127.0.0.1:{port}",
                "config.wsgi:application",
            ],
            cwd=BACKEND,
            env=env,
        ).returncode
    except KeyboardInterrupt:
        print("\nStopped.")
        return 0


def valid_port(value):
    port = int(value)
    if not 1 <= port <= 65535:
        raise argparse.ArgumentTypeError("must be between 1 and 65535")
    return port


def parse_args(argv):
    parser = argparse.ArgumentParser(
        prog="uv run leaveflow.py",
        description="Set up and start LeaveFlowSE from source on this machine.",
    )
    commands = parser.add_subparsers(dest="command", required=True)
    setup_parser = commands.add_parser(
        "setup", help="install, build and prepare the database; safe to run again"
    )
    start_parser = commands.add_parser("start", help="start the server")
    for command in (setup_parser, start_parser):
        command.add_argument(
            "--demo",
            action="store_true",
            help="use the separate demo database with fictional accounts and leave",
        )
    start_parser.add_argument(
        "--port",
        type=valid_port,
        default=DEFAULT_PORT,
        help=f"port on this machine (default: {DEFAULT_PORT})",
    )
    return parser.parse_args(argv)


def main(argv=None):
    args = parse_args(argv)
    try:
        if args.command == "setup":
            setup(args.demo)
            return 0
        return start(args.demo, args.port)
    except SetupError as problem:
        print(f"\nStopped: {problem}", file=sys.stderr)
        if args.command == "setup":
            print(
                "Fix the problem and run the same command again. Finished steps are "
                "safe to repeat.",
                file=sys.stderr,
            )
        return 1


if __name__ == "__main__":
    sys.exit(main())
