"""A 3D test waits for room on the host's graphics card before its page opens (eerovil/agentdeck#6290)."""
import signal
import subprocess
import sys
import time
from types import SimpleNamespace

import conftest
import pytest

HOLD = "import fcntl,sys,time; f=open(sys.argv[1],'a'); fcntl.flock(f,fcntl.LOCK_EX); print('held',flush=True); time.sleep(60)"


@pytest.fixture
def lock(tmp_path):
    return tmp_path / "card.lock"


@pytest.fixture
def holder(lock):
    """Another run's process that has the lock."""
    p = subprocess.Popen([sys.executable, "-c", HOLD, str(lock)], stdout=subprocess.PIPE, text=True)
    assert p.stdout.readline() == "held\n"
    yield p
    p.kill()
    p.wait()


def test_starts_at_once_with_room(lock):
    reads = []
    start = time.monotonic()
    conftest.wait_for_card(lambda: reads.append(1) or 1700, lock)
    assert len(reads) == 1 and time.monotonic() - start < 0.4


def test_waits_until_there_is_room(lock):
    rooms = [100, conftest.CARD_ROOM - 1, 900]
    conftest.wait_for_card(lambda: rooms.pop(0), lock, settle=0)
    assert rooms == []


def test_a_tight_start_keeps_the_next_one_waiting(lock):
    start = time.monotonic()
    conftest.wait_for_card(lambda: conftest.CARD_ROOM, lock, settle=0.3)
    assert time.monotonic() - start >= 0.3


def test_a_full_card_fails_by_name(lock):
    with pytest.raises(pytest.fail.Exception, match="graphics card stayed full.*100 MiB free"):
        conftest.wait_for_card(lambda: 100, lock, limit=0)


def test_another_run_looks_first_and_a_killed_one_lets_go(lock, holder):
    def never():
        raise AssertionError("looked while another run had the lock")

    with pytest.raises(pytest.fail.Exception, match="other 3D tests"):
        conftest.wait_for_card(never, lock, limit=0)
    holder.send_signal(signal.SIGKILL)
    holder.wait()
    conftest.wait_for_card(lambda: 1700, lock, limit=5)


def test_no_card_no_wait(lock, monkeypatch):
    conftest.wait_for_card(lambda: None, lock, limit=0)
    monkeypatch.setenv("PATH", "")
    assert conftest.card_free() is None


@pytest.mark.parametrize("args, alone, waits", [(["--gpu"], True, 1), (["--gpu"], False, 0), ([], True, 0)])
def test_only_3d_tests_on_the_host_wait(monkeypatch, args, alone, waits):
    calls = []
    monkeypatch.setattr(conftest, "GPU_ARGS", args)
    monkeypatch.setattr(conftest, "wait_for_card", lambda: calls.append(1))
    node = SimpleNamespace(get_closest_marker=lambda name: alone and name == "alone")
    conftest.card_room.__wrapped__(SimpleNamespace(node=node))
    assert len(calls) == waits
