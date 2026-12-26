"""A 3D test waits for room on the host's graphics card before its page opens (eerovil/agentdeck#6290),
and a whole-file 3D run waits for the one before it (eerovil/agentdeck#6304)."""
import subprocess
import sys
import time
from types import SimpleNamespace

import conftest
import graphics_card
import pytest

ROOM, EACH = graphics_card.CARD_ROOM, graphics_card.CARD_EACH
Full = graphics_card.CardFull
HOLD = "import fcntl,sys,time; f=open(sys.argv[1],'a'); fcntl.flock(f,fcntl.LOCK_EX); print('held',flush=True); time.sleep(60)"


@pytest.fixture
def hold(tmp_path):
    """hold(name): another run's process that has that lock."""
    held = []

    def start(name):
        held.append(p := subprocess.Popen([sys.executable, "-c", HOLD, str(tmp_path / name)],
                                          stdout=subprocess.PIPE, text=True))
        assert p.stdout.readline() == "held\n"
        return p

    yield start
    for p in held:
        p.kill()
        p.wait()


def test_starts_at_once_with_room(tmp_path):
    reads = []
    start = time.monotonic()
    graphics_card.wait_for_card(lambda: reads.append(1) or 1700, tmp_path).close()
    assert len(reads) == 1 and time.monotonic() - start < 0.4


def test_waits_until_there_is_room(tmp_path):
    rooms = [ROOM - 1, 900]
    graphics_card.wait_for_card(lambda: rooms.pop(0), tmp_path).close()
    assert rooms == []


def test_tests_starting_together_count_before_their_memory_shows(tmp_path):
    """The reading never changes, as when nobody has drawn yet: only as many start as fit."""
    claims = [graphics_card.wait_for_card(lambda: ROOM + 2 * EACH, tmp_path, limit=0) for _ in range(3)]
    with pytest.raises(Full, match="with 3 other 3D tests running"):
        graphics_card.wait_for_card(lambda: ROOM + 2 * EACH, tmp_path, limit=0)
    claims[1].close()  # a gap in the middle
    graphics_card.wait_for_card(lambda: ROOM + 2 * EACH, tmp_path, limit=0).close()
    for c in claims:
        c.close()


@pytest.mark.parametrize("name, why", [("decision.lock", "another test was looking"), ("0.lock", "1 other 3D test")])
def test_another_runs_lock_counts_until_it_is_killed(tmp_path, hold, name, why):
    other = hold(name)
    with pytest.raises(Full, match=why):
        graphics_card.wait_for_card(lambda: ROOM, tmp_path, limit=0)
    other.kill()
    other.wait()
    graphics_card.wait_for_card(lambda: ROOM, tmp_path, limit=0).close()


def test_a_full_card_fails_by_name(tmp_path):
    with pytest.raises(Full, match="graphics card had no room.*100 MiB free"):
        graphics_card.wait_for_card(lambda: 100, tmp_path, limit=0)


def test_no_card_no_wait_but_a_broken_reading_is_not_room(tmp_path, monkeypatch):
    monkeypatch.setenv("PATH", str(tmp_path))
    assert graphics_card.card_free() is None
    graphics_card.wait_for_card(locks=tmp_path / "a", limit=0).close()
    smi = tmp_path / "nvidia-smi"
    for says in ("echo driver mismatch; exit 9", "echo 900; echo 800", "true"):
        smi.write_text(f"#!/bin/sh\n{says}\n")
        smi.chmod(0o755)
        with pytest.raises(Full, match="nvidia-smi said"):
            graphics_card.wait_for_card(locks=tmp_path / "a", limit=0)
    smi.write_text("#!/bin/sh\necho 900\n")
    assert graphics_card.card_free() == 900


@pytest.mark.parametrize("args, alone, waits", [(["--gpu"], True, 1), (["--gpu"], False, 0), ([], True, 0)])
def test_only_3d_tests_on_the_host_claim_and_let_go(monkeypatch, tmp_path, args, alone, waits):
    claims = []
    monkeypatch.setattr(conftest, "GPU_ARGS", args)
    monkeypatch.setattr(conftest, "wait_for_card", lambda limit: claims.append(open(tmp_path / "c", "a")) or claims[-1])
    node = SimpleNamespace(get_closest_marker=lambda name: alone and name == "alone")
    run = conftest.card_room.__wrapped__(SimpleNamespace(node=node))
    next(run)
    assert [c.closed for c in claims] == [False] * waits
    run.close()  # what pytest does last, whatever the test did
    assert all(c.closed for c in claims)


def test_a_film_counts_as_two_tests_until_it_ends(tmp_path):
    """Six films opened at once beside four tests filled the card: only as many start as fit."""
    free = lambda: ROOM + 4 * EACH  # noqa: E731
    film = graphics_card.wait_for_card(free, tmp_path, limit=0, size=graphics_card.FILM)
    second = graphics_card.wait_for_card(free, tmp_path, limit=0, size=graphics_card.FILM)
    with pytest.raises(Full, match="with 4 other"):
        graphics_card.wait_for_card(free, tmp_path, limit=0, size=graphics_card.FILM)
    test = graphics_card.wait_for_card(free, tmp_path, limit=0)  # a test needs less
    test.close()
    film.close()
    graphics_card.wait_for_card(free, tmp_path, limit=0, size=graphics_card.FILM).close()
    second.close()


def test_after_one_full_wait_the_next_tests_fail_fast(monkeypatch):
    limits = []

    def full(limit):
        limits.append(limit)
        raise Full("full")

    monkeypatch.setattr(conftest, "GPU_ARGS", ["--gpu"])
    monkeypatch.setattr(conftest, "wait_for_card", full)
    monkeypatch.setattr(conftest, "card_gave_up", False)
    for _ in range(2):
        with pytest.raises(pytest.fail.Exception, match="full"):
            next(conftest.card_room.__wrapped__(SimpleNamespace(node=SimpleNamespace(get_closest_marker=lambda n: True))))
    assert limits == [conftest.CARD_WAIT, 5]


WHOLE = conftest.WHOLE_RUN


def test_whole_3d_runs_take_turns(monkeypatch, tmp_path, hold):
    monkeypatch.setattr(conftest, "GPU_ARGS", ["--gpu"])
    said = []
    mine = conftest.wait_for_turn(WHOLE, said.append, tmp_path, limit=0)
    assert mine and not said
    mine.close()
    other = hold(conftest.WHOLE_RUN_LOCK)
    assert conftest.wait_for_turn(WHOLE, said.append, tmp_path, limit=0) is None  # starts all the same
    assert "kept its turn" in said.pop()

    def say(line):  # the run ahead dies while this one waits
        said.append(line)
        other.kill()
        other.wait()

    conftest.wait_for_turn(WHOLE, say, tmp_path, limit=20).close()
    assert len(said) == 1 and "Waiting for another whole-file 3D run" in said[0]


@pytest.mark.parametrize("args, count", [(["--gpu"], WHOLE - 1), ([], WHOLE)])
def test_small_and_ci_runs_take_no_turn(monkeypatch, tmp_path, hold, args, count):
    monkeypatch.setattr(conftest, "GPU_ARGS", args)
    hold(conftest.WHOLE_RUN_LOCK)
    assert conftest.wait_for_turn(count, pytest.fail, tmp_path) is None


def test_the_run_asks_once_with_the_workers_count_of_3d_tests(monkeypatch, tmp_path):
    """Not again for each worker, or a run that gave up waiting would wait once more for every one."""
    asked = []
    monkeypatch.setattr(conftest, "whole_run_turn", [])
    monkeypatch.setattr(conftest, "wait_for_turn", lambda count, say: asked.append(count))
    monkeypatch.setattr(conftest.tempfile, "gettempdir", lambda: str(tmp_path))
    config = SimpleNamespace(option=SimpleNamespace(collectonly=True), pluginmanager=SimpleNamespace(get_plugin=lambda n: None))
    items = [SimpleNamespace(get_closest_marker=lambda name, d=d: d if name == "alone" else None) for d in (1, None, 1)]
    conftest.pytest_collection_finish(SimpleNamespace(config=config, items=items))
    assert not asked
    config.option.collectonly = False
    for n in range(4):
        mine = {"testrunuid": "run", "workerid": f"gw{n}"}
        conftest.pytest_collection_finish(SimpleNamespace(config=SimpleNamespace(workerinput=mine), items=items))
        conftest.pytest_xdist_node_collection_finished(SimpleNamespace(config=config, workerinput=mine))
    assert asked == [2] and not list(tmp_path.iterdir())
