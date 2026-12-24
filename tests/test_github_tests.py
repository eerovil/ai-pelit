"""scripts/github_tests.py, which runs picked 2D test files on GitHub's machines (#837)."""

import json
import subprocess
import sys

import pytest

from conftest import ROOT

sys.path.insert(0, str(ROOT / "scripts"))
import github_tests  # noqa: E402


@pytest.fixture
def pushed(monkeypatch):
    """Starts that would have been pushed; the checkout counts as committed and has the workflow."""
    found = []
    monkeypatch.setattr(github_tests, "push", lambda parts: found.append(parts) or "c" * 40)
    monkeypatch.setattr(github_tests, "git", lambda *args, **_: "" if args[0] == "status" else "x")
    monkeypatch.delenv("AGENTDECK_SESSION_TOKEN", raising=False)
    return found


def test_every_file_runs_once_and_the_parts_are_even():
    counts = {"tests/a.py": 50, "tests/b.py": 30, "tests/c.py": 20, "tests/d.py": 25, "tests/e.py": 25}
    parts = github_tests.split(counts)
    assert sorted(f for part in parts for f in part) == sorted(counts)
    assert sorted(sum(counts[f] for f in part) for part in parts) == [25, 30, 45, 50]
    assert github_tests.split({"tests/a.py": 3}) == [["tests/a.py"]]  # no empty machine


def test_a_3d_file_stays_on_the_host_and_is_named(pushed, capsys):
    github_tests.start(["tests/test_feedback_issue.py", "tests/test_lib_three.py"])
    assert pushed == [[["tests/test_feedback_issue.py"]]]
    out = capsys.readouterr().out
    assert "run these files on this host: tests/test_lib_three.py" in out
    assert "browser-tests-result" in out  # no AgentDeck session: the wait to register is printed


def test_a_file_that_cannot_load_starts_nothing(pushed, tmp_path, monkeypatch):
    (tmp_path / "tests").mkdir()
    (tmp_path / "tests/test_broken.py").write_text("from test_renamed_v1 import helper\n")
    monkeypatch.setattr(github_tests, "ROOT", tmp_path)
    with pytest.raises(SystemExit, match="test_renamed_v1"):
        github_tests.start(["tests/test_broken.py"])
    assert not pushed


@pytest.mark.parametrize("name", ["tests/test_no_such.py", "tests/conftest.py", "tests/test_build.py::test_x", "-k"])
def test_only_whole_test_files_are_taken(pushed, name):
    with pytest.raises(SystemExit, match="Not a test file"):
        github_tests.start([name])
    assert not pushed


def test_uncommitted_work_is_refused(pushed, monkeypatch):
    monkeypatch.setattr(github_tests, "git", lambda *args, **_: " M public/back.js")
    with pytest.raises(SystemExit, match="Commit first"):
        github_tests.start(["tests/test_build.py"])
    assert not pushed


def test_the_pushed_commit_holds_head_and_the_list_and_leaves_the_checkout_alone(tmp_path, monkeypatch):
    def git(*args, cwd=tmp_path / "work"):
        return subprocess.run(["git", "-c", "user.name=t", "-c", "user.email=t@t", *args], cwd=cwd, check=True,
                              stdout=subprocess.PIPE, text=True).stdout.strip()

    git("init", "-q", "--bare", "origin", cwd=tmp_path)
    git("clone", "-q", "origin", "work", cwd=tmp_path)
    (tmp_path / "work/game.txt").write_text("play")
    git("add", ".")
    git("commit", "-qm", "game")
    for name in ("AUTHOR", "COMMITTER"):
        monkeypatch.setenv(f"GIT_{name}_NAME", "t")
        monkeypatch.setenv(f"GIT_{name}_EMAIL", "t@t")
    monkeypatch.setattr(github_tests, "ROOT", tmp_path / "work")
    before = git("rev-parse", "HEAD")
    commit = github_tests.push([["tests/test_build.py"]])
    assert git("rev-parse", "HEAD") == before and git("status", "--porcelain") == ""
    assert git("rev-parse", f"{commit}^") == before
    assert git("diff", "--name-only", before, commit) == github_tests.LIST
    assert git("ls-remote", "origin").split()[0] == commit


def test_the_result_names_the_failures_and_the_count():
    log = ("2026-12-24T14:53:51.1Z tests/test_a.py::test_x PASSED\n"
           "2026-12-24T14:53:51.8Z FAILED tests/test_a.py::test_y - AssertionError: assert 1 < 0\n"
           "2026-12-24T14:53:51.9Z ======== 1 failed, 388 passed in 398.23s (0:06:38) ========\n")
    assert github_tests.summary(log) == [
        "FAILED tests/test_a.py::test_y - AssertionError: assert 1 < 0",
        "======== 1 failed, 388 passed in 398.23s (0:06:38) ========"]


def test_a_red_run_is_read_afresh_and_exits_red(monkeypatch, capsys):
    """AgentDeck's gh answered "in progress" from its cache after the run had finished."""
    answers = {"actions/runs?head_sha=abc": {"workflow_runs": [
                   {"id": 5, "html_url": "https://x/5", "status": "completed", "conclusion": "failure"}]},
               "actions/runs/5/jobs": {"jobs": [{"id": 9, "name": "tests (0)", "status": "completed", "conclusion": "failure"}]},
               "actions/jobs/9/logs": "2026-12-24T14:53:51.8Z FAILED tests/test_a.py::test_y - assert 1 < 0\n"}

    def gh(args, env, **_):
        assert env["AGENTDECK_GH_FRESH"] == "1"
        answer = answers[args[2].removeprefix("repos/eerovil/ai-pelit/")]
        return subprocess.CompletedProcess(args, 0, answer if isinstance(answer, str) else json.dumps(answer))

    monkeypatch.setattr(github_tests.subprocess, "run", gh)
    assert github_tests.result("abc") == 1
    assert "  FAILED tests/test_a.py::test_y" in capsys.readouterr().out
