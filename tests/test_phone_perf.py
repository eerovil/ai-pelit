"""scripts/phone_perf.py queues runs per phone and times out stuck ones (#632). No phone needed."""

import asyncio
import importlib.util
import json
import os
import subprocess
import sys
import threading
import time
import types
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parent.parent
SCRIPT = ROOT / "scripts" / "phone_perf.py"


def load():
    spec = importlib.util.spec_from_file_location("phone_perf", SCRIPT)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def in_thread(fn):
    """Run FN on a thread of its own: other test files leave an event loop running on this one,
    and asyncio.run (which the script uses) refuses to start inside it."""
    out = {}

    def go():
        try:
            out["value"] = fn()
        except BaseException as e:
            out["error"] = e
    t = threading.Thread(target=go, daemon=True)  # a hung test must not keep pytest alive
    t.start()
    t.join(30)
    assert not t.is_alive(), "the test thread hung"
    if "error" in out:
        raise out["error"]
    return out.get("value")


@pytest.fixture
def ws_lib(monkeypatch):
    """The reader imports websockets; CI does not install it, so stand in for it there."""
    try:
        import websockets  # noqa: F401
    except ImportError:
        monkeypatch.setitem(sys.modules, "websockets",
                            types.SimpleNamespace(ConnectionClosed=type("ConnectionClosed", (Exception,), {})))


HOLD = f"""
import importlib.util, sys
spec = importlib.util.spec_from_file_location("p", {str(SCRIPT)!r})
p = importlib.util.module_from_spec(spec); spec.loader.exec_module(p)
f = p.take_lock(sys.argv[1], float(sys.argv[2]))
print("got" if f else "gave up", flush=True)
if f and sys.argv[3] == "hold":
    sys.stdin.read()
"""


def start(home, serial, wait, mode):
    env = {**os.environ, "HOME": str(home)}
    return subprocess.Popen([sys.executable, "-c", HOLD, serial, str(wait), mode], env=env,
                            stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True)


def test_second_run_waits_and_gets_the_phone_when_the_first_is_killed(tmp_path):
    a = start(tmp_path, "49c5e473", 5, "hold")
    assert a.stdout.readline().strip() == "got"
    b = start(tmp_path, "49c5e473", 20, "go")
    assert b.stdout.readline().strip() == "waiting for phone 49c5e473"
    time.sleep(1.5)
    assert b.poll() is None  # still queued while the first holds the phone
    a.kill()  # even kill -9 frees the flock
    a.wait()
    out, _ = b.communicate(timeout=10)
    assert out.strip() == "got"
    assert (tmp_path / ".cache" / "ai-pelit" / "phone-perf-49c5e473.lock").exists()


def test_other_phone_does_not_wait_and_wait_gives_up(tmp_path):
    a = start(tmp_path, "aaa", 5, "hold")
    assert a.stdout.readline().strip() == "got"
    other = start(tmp_path, "192.168.1.2:5555", 5, "go")
    assert other.communicate(timeout=10)[0].strip() == "got"
    t = time.monotonic()
    same = start(tmp_path, "aaa", 1, "go")
    assert same.communicate(timeout=10)[0].split() == ["waiting", "for", "phone", "aaa", "gave", "up"]
    assert time.monotonic() - t < 5
    a.stdin.close()
    a.wait(timeout=5)


class SilentWs:
    """A DevTools socket that takes messages and never answers."""

    async def send(self, _):
        pass

    def __aiter__(self):
        return self

    async def __anext__(self):
        await asyncio.sleep(3600)


def test_devtools_call_times_out(ws_lib):
    p = load()

    async def go():
        tab = p.Tab(SilentWs())
        t = time.monotonic()
        with pytest.raises(TimeoutError, match="Page.navigate: no answer"):
            await tab.call("Page.navigate", url="x", _timeout=0.2)
        assert time.monotonic() - t < 2
        assert tab.waiting == {}
        tab.reader.cancel()
    in_thread(lambda: asyncio.run(go()))


def test_whole_run_stops_at_its_deadline(capsys):
    p = load()

    async def stuck(url, args):
        await asyncio.sleep(3600)
    p.measure = stuck
    args = types.SimpleNamespace(urls=["u1", "u2"], json=False)
    t = time.monotonic()
    assert in_thread(lambda: p.run_urls(args, time.monotonic() + 0.5)) == 124
    assert time.monotonic() - t < 3
    out = capsys.readouterr().out
    assert "u1\n  failed: timeout (whole run out of time)" in out
    assert "u2" not in out


def test_broken_url_does_not_stop_the_rest(capsys):
    p = load()

    async def broken(url, args):
        raise TimeoutError("Page.navigate: no answer in 30 s")
    p.measure = broken
    args = types.SimpleNamespace(urls=["u1", "u2"], json=False)
    assert in_thread(lambda: p.run_urls(args, time.monotonic() + 60)) == 1
    out = capsys.readouterr().out
    assert "u1\n  failed: Page.navigate" in out and "u2\n  failed" in out


def test_default_budget_counts_each_url():
    p = load()
    args = types.SimpleNamespace(load=6, warm=4, seconds=20, tap=None, urls=["a", "b"])
    assert p.run_budget(args) == 2 * (6 + 4 + 20 + 2 + 60)


def test_left_tabs_are_closed_and_only_ours(tmp_path):
    p = load()
    p.LEDGER = str(tmp_path / "x.tabs")
    p.ledger_add("ours-open")
    p.ledger_add("ours-gone")
    p.ledger_add("ours-closed")
    p.ledger_remove("ours-closed")
    calls = []

    def fake_http(path, method="GET"):
        calls.append(path)
        if path == "/json/list":
            return json.dumps([{"id": "owners-tab"}, {"id": "ours-open"}])
        return "Target is closing"
    p.http = fake_http
    assert p.close_left_tabs() == ["ours-open"]
    assert calls == ["/json/list", "/json/close/ours-open"]
    assert p.ledger_read() == []
    calls.clear()
    assert p.close_left_tabs() == [] and calls == []  # nothing listed: no DevTools call at all


def test_a_tab_that_would_not_close_stays_listed(tmp_path):
    p = load()
    p.LEDGER = str(tmp_path / "x.tabs")
    p.ledger_add("stuck")
    p.ledger_add("fine")

    def fake_http(path, method="GET"):
        if path == "/json/list":
            return json.dumps([{"id": "stuck"}, {"id": "fine"}])
        if path == "/json/close/stuck":
            raise OSError("timed out")
        return "Target is closing"
    p.http = fake_http
    with pytest.raises(RuntimeError, match="1 tab"):  # the run measures nothing
        p.close_left_tabs()
    assert p.ledger_read() == ["stuck"]  # the next run tries again


def test_left_tabs_unreadable_keeps_the_list(tmp_path):
    p = load()
    p.LEDGER = str(tmp_path / "x.tabs")
    p.ledger_add("old")

    def down(path, method="GET"):
        raise OSError("connection refused")
    p.http = down
    with pytest.raises(OSError):
        p.close_left_tabs()
    assert p.ledger_read() == ["old"]


def test_run_stops_without_measuring_when_left_tabs_stay(tmp_path, monkeypatch, capsys):
    p = load()
    monkeypatch.setenv("HOME", str(tmp_path))
    os.makedirs(p.state_dir())

    def fake_run(cmd, **kw):
        return types.SimpleNamespace(stdout="41000\n" if cmd[3:5] == ["forward", "tcp:0"] else "", returncode=0)
    monkeypatch.setattr(p.subprocess, "run", fake_run)

    def stuck():
        raise RuntimeError("1 tab(s) an earlier run left would not close")
    p.close_left_tabs = stuck
    measured = []
    p.run_urls = lambda args, deadline: measured.append(1) or 0
    args = types.SimpleNamespace(serial="s1", timeout=30, urls=["u"])
    assert p.run_locked(["adb", "-s", "s1"], args) == 4
    assert measured == []
    assert "not measuring" in capsys.readouterr().err
    assert p.ports_read(os.path.join(p.state_dir(), "phone-perf-s1.port")) == []  # own forward removed


class LateWs:
    """Answers each call 0.3 s late, after the caller has given up."""

    def __init__(self):
        self.q = asyncio.Queue()

    async def send(self, raw):
        n = json.loads(raw)["id"]
        asyncio.get_running_loop().call_later(0.3, self.q.put_nowait, json.dumps({"id": n, "result": {"ok": n}}))

    def __aiter__(self):
        return self

    async def __anext__(self):
        return await self.q.get()


def test_a_late_answer_does_not_kill_the_reader(ws_lib):
    p = load()

    async def go():
        ws = LateWs()
        tab = p.Tab(ws)
        # Keep the timed-out call's future listed, so its late answer meets a cancelled future.
        tab.waiting = KeepCancelled()
        with pytest.raises(TimeoutError):
            await tab.call("A", _timeout=0.1)
        await asyncio.sleep(0.4)  # the late answer arrives
        assert not tab.reader.done()
        assert (await tab.call("B", _timeout=2)) == {"ok": 2}
        tab.reader.cancel()
    in_thread(lambda: asyncio.run(go()))


class KeepCancelled(dict):
    def pop(self, key, *default):
        fut = self.get(key)
        if fut is not None and fut.cancelled() and default:
            return default[0]  # the caller's cleanup: keep it for the reader
        return super().pop(key, *default)


def test_forward_a_killed_run_left_is_removed(tmp_path, monkeypatch):
    p = load()
    port_file = tmp_path / "x.port"
    calls = []
    refuse = set()

    def fake_run(cmd, **kw):
        calls.append(cmd[3:])
        out = ("49c5 tcp:9333 localabstract:chrome_devtools_remote\n"
               "49c5 tcp:41234 localabstract:chrome_devtools_remote\n"
               "49c5 tcp:41235 localabstract:chrome_devtools_remote\n")
        code = 1 if cmd[-1] in refuse else 0
        return types.SimpleNamespace(stdout=out, returncode=code)
    monkeypatch.setattr(p.subprocess, "run", fake_run)
    adb = ["adb", "-s", "49c5"]
    assert p.remove_left_forward(adb, str(port_file)) == [] and calls == []  # no file: nothing to do
    port_file.write_text("41234\n50000\n")  # 50000 is gone already (adb restarted)
    assert p.remove_left_forward(adb, str(port_file)) == ["41234"]
    assert calls == [["forward", "--list"], ["forward", "--remove", "tcp:41234"]]  # 9333 is not ours
    assert p.ports_read(str(port_file)) == []
    port_file.write_text("41235\n")
    refuse.add("tcp:41235")  # adb fails to remove it
    assert p.remove_left_forward(adb, str(port_file)) == []
    assert p.ports_read(str(port_file)) == ["41235"]  # kept for the next run


def test_a_tab_that_would_not_close_stops_the_next_url(tmp_path, capsys):
    p = load()
    p.LEDGER = str(tmp_path / "x.tabs")
    done = []

    async def leaves_tab(url, args):
        done.append(url)
        p.ledger_add("tab-" + url)  # its close failed: still listed
        return {"dt": [16], "perSec": [60], "frames": 1, "dpr": 1, "inner": "1x1", "canvases": [], "bloom": None}
    p.measure = leaves_tab
    args = types.SimpleNamespace(urls=["u1", "u2"], json=False)
    assert in_thread(lambda: p.run_urls(args, time.monotonic() + 60)) == 4
    assert done == ["u1"]
    assert "u2\n  not measured" in capsys.readouterr().out
    assert p.ledger_read() == ["tab-u1"]


def test_a_failed_url_fails_the_run_but_the_rest_are_measured(tmp_path, capsys):
    p = load()
    p.LEDGER = str(tmp_path / "x.tabs")

    async def measure(url, args):
        if url == "bad":
            raise RuntimeError("page broke")
        return {"dt": [16], "perSec": [60], "frames": 1, "dpr": 1, "inner": "1x1", "canvases": [], "bloom": None}
    p.measure = measure

    def run(*urls):
        args = types.SimpleNamespace(urls=list(urls), json=False)
        return in_thread(lambda: p.run_urls(args, time.monotonic() + 60))
    assert run("bad", "good") == 1
    out = capsys.readouterr().out
    assert "bad\n  failed: page broke" in out and "good\n  fps median 60" in out
    assert run("good") == 0


def test_missing_websockets_stops_before_the_phone_is_touched(monkeypatch, capsys):
    p = load()
    monkeypatch.setitem(sys.modules, "websockets", None)  # makes the import fail
    monkeypatch.setattr(sys, "argv", ["phone_perf.py", "u"])

    def touched(*a, **kw):
        raise AssertionError("touched the phone")
    monkeypatch.setattr(p.subprocess, "run", touched)
    p.take_lock = touched
    assert p.main() == 2
    assert "uv run --script" in capsys.readouterr().err


class FakePage:
    """A DevTools connection to a page whose load ended with NAV and HTTP STATUS."""

    def __init__(self, nav, status):
        self.nav, self.status, self.q = nav, status, asyncio.Queue()

    async def __aenter__(self):
        return self

    async def __aexit__(self, *exc):
        pass

    async def send(self, raw):
        msg = json.loads(raw)
        expr = msg["params"].get("expression", "")
        result = self.nav if msg["method"] == "Page.navigate" else {}
        if "responseStatus" in expr:
            result = {"result": {"value": self.status}}
        elif "innerWidth, innerHeight" in expr:
            result = {"result": {"value": "[360, 640]"}}
        elif "requestAnimationFrame" in expr:
            result = {"result": {"value": json.dumps({"dt": [16], "perSec": [60], "frames": 1, "dpr": 1,
                                                      "inner": "360x640", "canvases": [], "bloom": None})}}
        self.q.put_nowait(json.dumps({"id": msg["id"], "result": result}))

    def __aiter__(self):
        return self

    async def __anext__(self):
        return await self.q.get()


@pytest.mark.parametrize("nav, status, code, said", [
    ({"errorText": "net::ERR_CONNECTION_REFUSED"}, 0, 1, "failed: page did not load: net::ERR_CONNECTION_REFUSED"),
    ({}, 404, 1, "failed: page did not load: HTTP 404"),
    ({}, 200, 0, "fps median 60"),
    ({}, 0, 0, "fps median 60"),  # a Chrome too old to report the status
])
def test_a_page_that_did_not_load_is_not_measured(tmp_path, monkeypatch, capsys, nav, status, code, said):
    p = load()
    p.LEDGER = str(tmp_path / "x.tabs")
    p.http = lambda path, method="GET": json.dumps({"id": "t1", "webSocketDebuggerUrl": "ws://x"})
    monkeypatch.setitem(sys.modules, "websockets", types.SimpleNamespace(
        ConnectionClosed=type("ConnectionClosed", (Exception,), {}),
        connect=lambda *a, **kw: FakePage(nav, status)))
    args = types.SimpleNamespace(urls=["u"], json=False, swap=None, gfx=None, load=0, warm=0, seconds=0.1,
                                 tap=["1,1"], after=None, shot=None)
    assert in_thread(lambda: p.run_urls(args, time.monotonic() + 60)) == code
    out = capsys.readouterr().out
    assert said in out and ("fps" in out) == (code == 0)
    assert p.ledger_read() == []  # the tab was closed either way
