#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.10"
# dependencies = ["websockets"]
# ///
"""Measure a game's frame rate in Chrome on an Android phone over adb (#617).

    uv run --script scripts/phone_perf.py [-s SERIAL] [--seconds 20] [--tap X,Y ...] URL [URL ...]

It forwards Chrome's DevTools socket to this host, opens each URL in a new tab of its own
(the phone owner's tabs are left alone), taps the given points (CSS pixels; default the
middle of the screen, twice) to start a round, waits, and then counts the frames the page
draws with requestAnimationFrame. It prints one line per URL: the median and the worst
frame rate per second, the share of frames over 50 ms (a stutter you can see), the device
pixel ratio, the canvas size in pixels and, when the game exposes it, whether the shared
graphics' glow is on. `--shot DIR` saves a screenshot after the measurement.

Runs queue per phone (#632): a run takes a file lock for its phone's serial in
~/.cache/ai-pelit/ before it touches the phone and keeps it until its tabs are closed and its
DevTools forward removed, so a second run prints "waiting for phone <serial>" and waits
(`--wait`, default 30 minutes). Each run forwards its own free host port, so one run's cleanup
never cuts another's connection. Every DevTools and adb call has a time limit, and so does the
whole run once it has the lock (`--timeout`), so a stuck run ends and frees the phone. Tabs
and the forward a killed run left are listed in files next to the lock, and the next run closes
them; the phone owner's own tabs are never touched.

`uv run --script` brings the one package this needs (websockets). The exit code is 0 only when
every URL was measured: 1 when one failed, 2 when websockets is missing, 3 when the phone stayed
busy, 4 when an earlier tab would not close, 124 on a timeout.

A URL may be a local build: `adb reverse tcp:8000 tcp:8000` and
`python3 -m http.server -d _site 8000` make http://localhost:8000/ on the phone this host.
"""

import argparse
import asyncio
import base64
import fcntl
import json
import os
import re
import signal
import subprocess
import sys
import threading
import time
import urllib.parse
import urllib.request

PORT = None  # the host port this run's own `adb forward` got
CALL_TIMEOUT = 30  # seconds for one DevTools call
CONNECT_TIMEOUT = 15
ADB_TIMEOUT = 30
LEDGER = None  # this phone's file of tabs opened and not yet closed

# Keeps the shared graphics' handle as window.__gfx, and lets --gfx override its options
# (for example {"bloom": false}) to find which part costs the frames.
HOOK = r"""
(() => {
  const over = %s;
  let real;
  Object.defineProperty(window, 'AiPelitGrafiikka', {
    configurable: true,
    get() { return over.off ? undefined : real; },
    set(v) {
      if (v && v.setup && !v.__hooked) {
        const setup = v.setup;
        v = Object.assign({}, v, { __hooked: true, setup(T, r, s, o) {
          const g = setup(T, r, s, Object.assign({}, o || {}, over));
          if (over.noUpgrade) for (const M of [T.MeshLambertMaterial, T.MeshPhongMaterial, T.MeshStandardMaterial, T.MeshToonMaterial]) M.prototype.onBeforeCompile = () => {};
          if (over.noToneMap) r.toneMapping = T.NoToneMapping;
          window.__gfx = g; window.__renderer = r; return g;
        } });
      }
      real = v;
    },
  });
})();
"""

MEASURE = r"""
new Promise((done) => {
  const t = [];
  const end = performance.now() + %d;
  function f(now) {
    t.push(now);
    if (now < end) requestAnimationFrame(f);
    else {
      const dt = [];
      for (let i = 1; i < t.length; i++) dt.push(t[i] - t[i - 1]);
      const perSec = [];
      let s = t[0], n = 0;
      // A second with no frame at all (a freeze) counts as 0.
      for (const x of t) { while (x - s >= 1000) { perSec.push(n); s += 1000; n = 0; } n++; }
      const cs = [...document.querySelectorAll('canvas')].map((c) => c.width + 'x' + c.height);
      let bloom = null, tier = null;
      try {
        const g = window.__gfx;
        if (g && g.bloom) bloom = g.bloom();
        if (g && g.tier) tier = g.tier();
      } catch (e) {}
      let pr = null;
      try { if (window.__renderer) pr = __renderer.getPixelRatio(); } catch (e) {}
      done(JSON.stringify({ pr, tier, frames: dt.length, dt, perSec, dpr: devicePixelRatio, canvases: cs, bloom,
        inner: innerWidth + 'x' + innerHeight }));
    }
  }
  requestAnimationFrame(f);
})
"""


def state_dir():
    return os.path.join(os.path.expanduser("~"), ".cache", "ai-pelit")


def safe(serial):
    """A serial as a file name part (a network device's serial has a colon)."""
    return re.sub(r"[^A-Za-z0-9._-]", "_", serial)


def take_lock(serial, wait, say=print):
    """The phone's lock as an open file, or None after WAIT seconds in the queue.

    The OS frees a flock when its process dies, however it dies, so a killed run never
    leaves the phone locked."""
    os.makedirs(state_dir(), exist_ok=True)
    f = open(os.path.join(state_dir(), f"phone-perf-{safe(serial)}.lock"), "a")
    end = time.monotonic() + wait
    said = False
    while True:
        try:
            fcntl.flock(f, fcntl.LOCK_EX | fcntl.LOCK_NB)
            return f
        except BlockingIOError:
            pass
        if not said:
            say(f"waiting for phone {serial}", flush=True)
            said = True
        if time.monotonic() >= end:
            f.close()
            return None
        time.sleep(1)


def ledger_read():
    try:
        with open(LEDGER) as f:
            return [line.strip() for line in f if line.strip()]
    except FileNotFoundError:
        return []


def ledger_write(ids):
    with open(LEDGER, "w") as f:
        f.writelines(i + "\n" for i in ids)


def ledger_add(tid):
    ledger_write(ledger_read() + [tid])


def ledger_remove(tid):
    ledger_write([i for i in ledger_read() if i != tid])


def close_left_tabs():
    """Close the tabs a killed run of this tool left open (only ids it listed), then forget them.

    Returns the closed ids; raises when one is still open or the list could not be read, since a
    game left running in another tab would spoil the measurement. The ledger keeps those ids."""
    left = ledger_read()
    if not left:
        return []
    open_ids = {t.get("id") for t in json.loads(http("/json/list"))}
    closed, kept = [], []
    for tid in left:
        if tid in open_ids:
            try:
                http(f"/json/close/{tid}")
                closed.append(tid)
            except Exception:
                kept.append(tid)  # still open: the next run tries again
    ledger_write(kept)
    if kept:
        raise RuntimeError(f"{len(kept)} tab(s) an earlier run left would not close")
    return closed


def ports_read(port_file):
    try:
        with open(port_file) as f:
            return [line.strip() for line in f if line.strip()]
    except FileNotFoundError:
        return []


def ports_write(port_file, ports):
    with open(port_file, "w") as f:
        f.writelines(p + "\n" for p in ports)


def remove_port(adb, port):
    """True once adb removed the forward on PORT."""
    r = subprocess.run(adb + ["forward", "--remove", f"tcp:{port}"], check=False, capture_output=True,
                       timeout=ADB_TIMEOUT)
    return r.returncode == 0


def remove_left_forward(adb, port_file):
    """Remove the DevTools forwards killed runs of this tool left (their ports are in PORT_FILE).

    Returns the removed ports. A port adb no longer lists is forgotten; one adb would not remove
    stays in the file for the next run."""
    old = ports_read(port_file)
    if not old:
        return []
    listed = subprocess.run(adb + ["forward", "--list"], capture_output=True, text=True, timeout=ADB_TIMEOUT)
    if listed.returncode != 0:
        return []  # can't tell: keep them all
    removed, kept = [], []
    for port in old:
        if f" tcp:{port} localabstract:chrome_devtools_remote" not in listed.stdout:
            continue
        (removed if remove_port(adb, port) else kept).append(port)
    ports_write(port_file, kept)
    return removed


def http(path, method="GET"):
    req = urllib.request.Request(f"http://localhost:{PORT}{path}", method=method)
    with urllib.request.urlopen(req, timeout=10) as r:
        return r.read().decode()


class Tab:
    """One DevTools connection: a reader task hands replies to their callers and events to handlers."""

    def __init__(self, ws):
        self.ws, self.n, self.waiting, self.handlers = ws, 0, {}, {}
        self.reader = asyncio.ensure_future(self.read())

    async def read(self):
        import websockets
        try:
            async for raw in self.ws:
                msg = json.loads(raw)
                if "id" in msg and msg["id"] in self.waiting:
                    fut = self.waiting.pop(msg["id"])
                    if not fut.done():  # its call may have just timed out
                        fut.set_result(msg)
                elif msg.get("method") in self.handlers:
                    asyncio.ensure_future(self.handlers[msg["method"]](msg.get("params", {})))
        except websockets.ConnectionClosed:
            pass  # the tab was closed

    async def call(self, method, _timeout=CALL_TIMEOUT, **params):
        self.n += 1
        n = self.n
        fut = asyncio.get_running_loop().create_future()
        self.waiting[n] = fut

        async def send_and_wait():
            await self.ws.send(json.dumps({"id": n, "method": method, "params": params}))
            return await fut
        try:
            msg = await asyncio.wait_for(send_and_wait(), _timeout)
        except asyncio.TimeoutError:
            raise TimeoutError(f"{method}: no answer in {_timeout:g} s") from None
        finally:
            self.waiting.pop(n, None)
        if "error" in msg:
            raise RuntimeError(f"{method}: {msg['error']}")
        return msg.get("result", {})


async def swap_files(tab, pairs):
    """Serve each URL path ending in FROM with the local file TO (a library not yet published)."""
    bodies = {}
    for pair in pairs:
        frm, to = pair.split("=", 1)
        with open(to, "rb") as f:
            bodies[frm] = base64.b64encode(f.read()).decode()

    async def paused(ev):
        url = ev["request"]["url"].split("?")[0]
        for frm, body in bodies.items():
            if url.endswith(frm):
                await tab.call("Fetch.fulfillRequest", requestId=ev["requestId"], responseCode=200,
                               responseHeaders=[{"name": "Content-Type", "value": "text/javascript"}], body=body)
                return
        await tab.call("Fetch.continueRequest", requestId=ev["requestId"])

    tab.handlers["Fetch.requestPaused"] = paused
    await tab.call("Network.enable")
    await tab.call("Network.setBypassServiceWorker", bypass=True)
    await tab.call("Fetch.enable", patterns=[{"urlPattern": "*" + frm + "*"} for frm in bodies])


async def tap(tab, x, y):
    pt = [{"x": x, "y": y}]
    await tab.call("Input.dispatchTouchEvent", type="touchStart", touchPoints=pt)
    await asyncio.sleep(0.12)
    await tab.call("Input.dispatchTouchEvent", type="touchEnd", touchPoints=[])


async def measure(url, args):
    import websockets
    info = json.loads(http("/json/new?about:blank", "PUT"))
    tid = info["id"]
    ledger_add(tid)  # before the game loads: a killed run's tab is closed by the next run
    try:
        http(f"/json/activate/{tid}")
        async with websockets.connect(info["webSocketDebuggerUrl"], max_size=None,
                                      open_timeout=CONNECT_TIMEOUT) as ws:
            tab = Tab(ws)  # its reader ends with the connection
            await tab.call("Page.enable")
            if args.swap:
                await swap_files(tab, args.swap)
            await tab.call("Page.addScriptToEvaluateOnNewDocument", source=HOOK % json.dumps(args.gfx or {}))
            nav = await tab.call("Page.navigate", url=url)
            if nav.get("errorText"):  # Chrome shows its own error page, which would measure at 60 fps
                raise RuntimeError(f"page did not load: {nav['errorText']}")
            await asyncio.sleep(args.load)
            status = (await tab.call("Runtime.evaluate", returnByValue=True,
                expression="(performance.getEntriesByType('navigation')[0] || {}).responseStatus || 0"))["result"]["value"]
            if status >= 400:  # 0: a Chrome too old to say (before 109)
                raise RuntimeError(f"page did not load: HTTP {status}")
            size = json.loads((await tab.call("Runtime.evaluate",
                expression="JSON.stringify([innerWidth, innerHeight])", returnByValue=True))["result"]["value"])
            taps = args.tap or [f"{size[0] / 2},{size[1] / 2}"] * 2
            for p in taps:
                x, y = (float(v) for v in p.split(","))
                await tap(tab, x, y)
                await asyncio.sleep(0.8)
            if args.after:
                await tab.call("Runtime.evaluate", expression=args.after)
            await asyncio.sleep(args.warm)
            r = await tab.call("Runtime.evaluate", expression=MEASURE % int(args.seconds * 1000),
                               awaitPromise=True, returnByValue=True, _timeout=args.seconds + CALL_TIMEOUT)
            res = json.loads(r["result"]["value"])
            if args.shot:
                os.makedirs(args.shot, exist_ok=True)
                png = await tab.call("Page.captureScreenshot", format="png")
                name = urllib.parse.urlparse(url).path.strip("/").replace("/", "_") or "index"
                stamp = time.strftime("%Y%m%d-%H%M%S")
                path = os.path.join(args.shot, f"{name}-{safe(args.serial)}-{stamp}.png")
                with open(path, "wb") as f:
                    f.write(base64.b64decode(png["data"]))
                res["shot"] = path
            return res
    finally:
        try:
            http(f"/json/close/{tid}")
            ledger_remove(tid)
        except Exception:
            pass  # still listed: the next run closes it


def summary(url, r):
    dt = sorted(r["dt"])
    ps = r["perSec"] or [0]
    med = sorted(ps)[len(ps) // 2]
    slow = sum(1 for d in r["dt"] if d > 50)
    p95 = dt[int(len(dt) * 0.95)] if dt else 0
    return (f"{url}\n  fps median {med}, worst second {min(ps)}, frame p95 {p95:.0f} ms, "
            f"frames >50 ms {slow}/{r['frames']} ({100 * slow / max(1, r['frames']):.0f} %), "
            f"dpr {r['dpr']}, view {r['inner']}, canvases {' '.join(r['canvases'])}, bloom {r['bloom']}, step {r.get('tier')}, renderer ratio {r.get('pr')}"
            + (f"\n  shot {r['shot']}" if r.get("shot") else ""))


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("urls", nargs="+")
    ap.add_argument("-s", "--serial")
    ap.add_argument("--seconds", type=float, default=20)
    ap.add_argument("--load", type=float, default=6, help="seconds to let the page load")
    ap.add_argument("--warm", type=float, default=4, help="seconds after the taps before counting")
    ap.add_argument("--tap", action="append", help="X,Y in CSS pixels; repeatable")
    ap.add_argument("--shot", help="directory for a screenshot after each measurement")
    ap.add_argument("--json", action="store_true", help="print the raw result too")
    ap.add_argument("--swap", action="append",
                    help="FROM=FILE: serve requests whose path ends in FROM with a local file, e.g. "
                         "lib/grafiikka-1/grafiikka.js=public/lib/grafiikka-2/grafiikka.js; repeatable")
    ap.add_argument("--after", help="JavaScript to run in the page after the taps, before counting")
    ap.add_argument("--wait", type=float, default=1800, help="seconds to wait in the queue for the phone")
    ap.add_argument("--timeout", type=float,
                    help="seconds for the whole run once it has the phone (default: each URL's load, warm, "
                         "seconds and taps, plus 60)")
    ap.add_argument("--gfx", type=json.loads, help='JSON options forced on lib/grafiikka setup, e.g. {"bloom": false}; {"off": true} hides the library; noUpgrade, noToneMap skip those parts')
    args = ap.parse_args()
    if not have_websockets():  # said before the phone is touched
        print("the Python package websockets is missing; run this as: uv run --script scripts/phone_perf.py ...",
              file=sys.stderr)
        return 2
    if not args.serial:
        args.serial = serial_of_only_phone()
    adb = ["adb", "-s", args.serial]
    # A plain kill (SIGTERM) runs the cleanup too: tab closed, forward removed, then the lock freed.
    signal.signal(signal.SIGTERM, lambda *_: sys.exit(143))
    lock = take_lock(args.serial, args.wait)
    if lock is None:
        print(f"phone {args.serial} still busy after {args.wait:g} s; try again later", file=sys.stderr)
        return 3
    try:
        return run_locked(adb, args)
    finally:
        lock.close()


def have_websockets():
    try:
        import websockets  # noqa: F401
    except ImportError:
        return False
    return True


def serial_of_only_phone():
    r = subprocess.run(["adb", "get-serialno"], capture_output=True, text=True, timeout=ADB_TIMEOUT)
    serial = r.stdout.strip()
    if r.returncode != 0 or not serial or serial == "unknown":
        sys.exit(f"no single phone found ({(r.stderr or r.stdout).strip()}); pass -s SERIAL")
    return serial


def run_budget(args):
    """The default limit for the whole run: per URL its waits, taps and measuring, plus 60 s."""
    per_url = args.load + args.warm + args.seconds + 1 * len(args.tap or [None, None]) + 60
    return per_url * len(args.urls)


def run_locked(adb, args):
    """Everything done while holding the phone's lock; the run clock starts here."""
    global PORT, LEDGER
    LEDGER = os.path.join(state_dir(), f"phone-perf-{safe(args.serial)}.tabs")
    port_file = os.path.join(state_dir(), f"phone-perf-{safe(args.serial)}.port")
    limit = args.timeout if args.timeout is not None else run_budget(args)
    deadline = time.monotonic() + limit

    def remove_forward():
        if not PORT:
            return
        try:
            if not remove_port(adb, PORT):
                raise RuntimeError("adb refused")
            ports_write(port_file, [p for p in ports_read(port_file) if p != str(PORT)])
        except Exception as e:  # still in the port file: the next run removes it
            print(f"could not remove forward tcp:{PORT}: {e}", file=sys.stderr, flush=True)

    def hard_stop():  # the normal cleanup itself hung: end now, which frees the lock
        print(f"run past {limit:g} s and its cleanup hung; stopping", file=sys.stderr, flush=True)
        try:
            remove_forward()
        finally:
            os._exit(124)

    backstop = threading.Timer(limit + 30, hard_stop)
    backstop.daemon = True
    backstop.start()
    try:
        subprocess.run(adb + ["shell", "input", "keyevent", "KEYCODE_WAKEUP"], check=False, timeout=ADB_TIMEOUT)
        subprocess.run(adb + ["shell", "am", "start", "-n", "com.android.chrome/com.google.android.apps.chrome.Main"],
                       check=False, capture_output=True, timeout=ADB_TIMEOUT)
        if remove_left_forward(adb, port_file):
            print("removed the forward an earlier run left", flush=True)
        out = subprocess.run(adb + ["forward", "tcp:0", "localabstract:chrome_devtools_remote"], check=True,
                             capture_output=True, text=True, timeout=ADB_TIMEOUT).stdout
        PORT = int(out.strip())
        ports_write(port_file, ports_read(port_file) + [str(PORT)])
        try:
            try:
                closed = close_left_tabs()
                if closed:
                    print(f"closed {len(closed)} tab(s) an earlier run left open", flush=True)
            except Exception as e:  # a game left running would spoil the numbers
                print(f"not measuring: could not clear the tabs an earlier run left ({e}); "
                      "the next run tries again", file=sys.stderr, flush=True)
                return 4
            return run_urls(args, deadline)
        finally:
            remove_forward()
    finally:
        backstop.cancel()


def run_urls(args, deadline):
    """Measure each URL in turn; 1 if any failed, 124 once the whole run passes DEADLINE (time.monotonic())."""
    failed = False
    for url in args.urls:
        if LEDGER and ledger_read():  # an earlier URL's tab would not close: its game may still draw
            print(f"{url}\n  not measured: an earlier tab would not close; the next run tries again", flush=True)
            return 4
        left = deadline - time.monotonic()
        if left <= 0:
            print(f"{url}\n  failed: timeout (whole run out of time)", flush=True)
            return 124
        try:
            r = asyncio.run(asyncio.wait_for(measure(url, args), left))
        except Exception as e:  # one broken page must not stop the rest
            if time.monotonic() >= deadline:
                print(f"{url}\n  failed: timeout (whole run out of time)", flush=True)
                return 124
            print(f"{url}\n  failed: {e}", flush=True)
            failed = True
            continue
        print(summary(url, r), flush=True)
        if args.json:
            print(json.dumps({"url": url, **{k: v for k, v in r.items() if k != "dt"}}))
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
