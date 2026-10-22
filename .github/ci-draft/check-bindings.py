"""Reject missing wiring files and unresolved placeholders without running the app."""

import argparse
from pathlib import Path
import re


def unresolved(root, mode):
    paths = [Path(f".github/workflows/{mode}.yml")]
    if mode == "ci":
        paths.extend(Path(".github/ci") / name for name in (
            "playwright.config.mjs", "startup.spec.mjs", "app-adapter.mjs",
            "eslint.config.mjs", "ruff.toml", "require-success.mjs",
        ))
    problems = []
    marker = re.compile(r"__TBD_[A-Z0-9_]+__")
    for relative in paths:
        path = root / relative
        if not path.is_file():
            problems.append(f"{relative}: required file is missing")
            continue
        for number, line in enumerate(path.read_text(encoding="utf-8").splitlines(), 1):
            for match in marker.finditer(line):
                problems.append(f"{relative}:{number}: unresolved {match.group()}")
    return problems


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("mode", choices=("ci", "cd"))
    parser.add_argument("--root", type=Path, default=Path.cwd())
    args = parser.parse_args()
    problems = unresolved(args.root, args.mode)
    for problem in problems:
        print(problem)
    if problems:
        return 1
    print(f"{args.mode}: bindings filled; application verification still required")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
