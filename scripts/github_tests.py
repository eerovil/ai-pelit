#!/usr/bin/env python3
"""Runs picked browser tests of 2D games on four GitHub machines instead of the AgentDeck host (#837).

    python3 scripts/github_tests.py tests/test_shakki_v5*.py tests/test_build.py   # start
    python3 scripts/github_tests.py --result <commit>                              # read the result

Starting takes seconds: it counts the files' tests, splits the files evenly, and pushes the committed
HEAD plus one commit listing them to a throwaway branch, which .github/workflows/browser-tests.yml
runs and deletes. The pull request's own branch and checks are not touched. AgentDeck then messages
the chat when the run finishes. Files with 3D tests need the host's graphics card: they are named and
left for the host.
"""

import argparse
import functools
import json
import os
import re
import subprocess
import sys
import tempfile
import uuid
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
REPO = "eerovil/ai-pelit"
WORKFLOW = ".github/workflows/browser-tests.yml"
LIST = ".github/browser-tests.json"
MACHINES = 4
AGENTDECK = Path.home() / "agentdeck/.venv/bin"


def git(*args: str, stdin: str | None = None, env: dict | None = None) -> str:
    return subprocess.run(["git", *args], cwd=ROOT, input=stdin, env={**os.environ, **(env or {})},
                          check=True, stdout=subprocess.PIPE, text=True).stdout.strip()


def count_tests(output: str) -> dict[str, int]:
    """Tests per file in `pytest --collect-only -q` output."""
    counts: dict[str, int] = {}
    for file in re.findall(r"^(tests/\w+\.py)::", output, re.M):
        counts[file] = counts.get(file, 0) + 1
    return counts


@functools.cache
def python() -> str:
    """A Python with the tests' packages: this one, or AgentDeck's on its host."""
    for path in (sys.executable, str(AGENTDECK / "python3")):
        if Path(path).exists() and not subprocess.run(
                [path, "-c", "import pytest, playwright"], stderr=subprocess.DEVNULL).returncode:
            return path
    sys.exit("No Python with pytest and playwright here: pip install -r requirements-dev.txt")


def collect(files: list[str], *more: str) -> dict[str, int]:
    """Collects the files, and stops when one cannot load: better here than minutes later."""
    run = subprocess.run([python(), "-m", "pytest", "--collect-only", "-q", "-p", "no:cacheprovider", *more, *files],
                         cwd=ROOT, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
    if run.returncode not in (0, 5):  # 5: no test was selected
        sys.exit(f"{run.stdout}\nThese files do not load; nothing was started.")
    return count_tests(run.stdout)


def split(counts: dict[str, int], machines: int = MACHINES) -> list[list[str]]:
    """The files in even parts by test count: the biggest first, each to the emptiest machine."""
    parts: list[list[str]] = [[] for _ in range(min(machines, len(counts)))]
    for file in sorted(counts, key=lambda f: (-counts[f], f)):
        min(parts, key=lambda part: sum(counts[f] for f in part)).append(file)
    return parts


def push(parts: list[list[str]]) -> str:
    """Pushes HEAD plus the list as a new commit, leaving the checkout and its index alone."""
    with tempfile.TemporaryDirectory() as tmp:
        index = {"GIT_INDEX_FILE": f"{tmp}/index"}
        blob = git("hash-object", "-w", "--stdin", stdin=json.dumps(parts, indent=1))
        git("read-tree", "HEAD", env=index)
        git("update-index", "--add", "--cacheinfo", f"100644,{blob},{LIST}", env=index)
        tree = git("write-tree", env=index)
    commit = git("commit-tree", tree, "-p", "HEAD", "-m", "Browser tests to run (never merged)")
    git("push", "-q", "origin", f"{commit}:refs/heads/browser-tests/{commit[:8]}-{uuid.uuid4().hex[:6]}")
    return commit


def start(files: list[str]) -> None:
    files = sorted({str(Path(f).resolve().relative_to(ROOT)) if Path(f).exists() else f for f in files})
    if bad := [f for f in files if not re.fullmatch(r"tests/test_\w+\.py", f) or not (ROOT / f).is_file()]:
        sys.exit(f"Not a test file: {', '.join(bad)}. Give whole files, like tests/test_build.py.")
    if git("status", "--porcelain"):
        sys.exit("Commit first: GitHub runs only what is committed.")
    if not git("ls-tree", "HEAD", WORKFLOW):
        sys.exit("Merge origin/main first: this branch has no " + WORKFLOW)
    counts, heavy = collect(files), collect(files, "-m", "alone")
    if heavy:
        print(f"3D tests, run these files on this host: {' '.join(sorted(heavy))}")
    light = {f: n for f, n in counts.items() if f not in heavy}
    if empty := [f for f in files if f not in counts]:
        print(f"No tests in: {' '.join(empty)}")
    if not light:
        sys.exit("Nothing to run on GitHub.")
    head, parts = git("rev-parse", "HEAD"), split(light)
    commit = push(parts)
    print(f"Started {sum(light.values())} tests in {len(light)} files on {len(parts)} machines, for {head}.")
    print(f"Read the result with: python3 scripts/github_tests.py --result {commit}")
    wait = json.dumps({"commit": f"{REPO}@{commit}", "name": "browser-tests-result", "timeout_minutes": 40})
    if not os.environ.get("AGENTDECK_SESSION_TOKEN") or subprocess.run(
            [AGENTDECK / "agentdeck", "bookkeep", "--wake-on", wait]).returncode:
        print(f"No wake-on was registered. Register it yourself: {wait}")


def summary(log: str) -> list[str]:
    """The failed tests and the closing count of one machine's log."""
    lines = [re.sub(r"^\S+Z ", "", line) for line in log.splitlines()]
    return [line for line in lines if re.match(r"(FAILED|ERROR) tests/|=+ .*\d+ (passed|failed|error).* =+$", line)]


def result(commit: str) -> int:
    def api(path: str) -> str:
        # AgentDeck's gh reuses answers for minutes: ask for a new one, or a finished run reads as running.
        return subprocess.run(["gh", "api", f"repos/{REPO}/{path}"], env={**os.environ, "AGENTDECK_GH_FRESH": "1"},
                              check=True, stdout=subprocess.PIPE, text=True).stdout

    runs = json.loads(api(f"actions/runs?head_sha={commit}"))["workflow_runs"]
    if not runs:
        sys.exit("GitHub has no run for that commit.")
    print(runs[0]["html_url"], runs[0]["status"], runs[0]["conclusion"] or "")
    for job in json.loads(api(f"actions/runs/{runs[0]['id']}/jobs"))["jobs"]:
        print(f"{job['name']}: {job['conclusion'] or job['status']}")
        if job["name"].startswith("tests") and job["status"] == "completed":
            print("".join(f"  {line}\n" for line in summary(api(f"actions/jobs/{job['id']}/logs"))), end="")
    return 0 if runs[0]["conclusion"] == "success" else 1


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("files", nargs="*", help="whole test files")
    parser.add_argument("--result", metavar="COMMIT", help="print what a started run found")
    args = parser.parse_args()
    if args.result:
        sys.exit(result(args.result))
    if not args.files:
        parser.error("name the test files to run")
    start(args.files)
