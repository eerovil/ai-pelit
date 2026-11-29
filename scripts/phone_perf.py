#!/usr/bin/env python3
"""Measure a game's frame rate in Chrome on an Android phone over adb (#617).

    python3 scripts/phone_perf.py [-s SERIAL] [--seconds 20] [--tap X,Y ...] URL [URL ...]

It forwards Chrome's DevTools socket to this host, opens each URL in a new tab of its own
(the phone owner's tabs are left alone), taps the given points (CSS pixels; default the
middle of the screen, twice) to start a round, waits, and then counts the frames the page
draws with requestAnimationFrame. It prints one line per URL: the median and the worst
frame rate per second, the share of frames over 50 ms (a stutter you can see), the device
pixel ratio, the canvas size in pixels and, when the game exposes it, whether the shared
graphics' glow is on. `--shot DIR` saves a screenshot after the measurement.

A URL may be a local build: `adb reverse tcp:8000 tcp:8000` and
`python3 -m http.server -d _site 8000` make http://localhost:8000/ on the phone this host.

One run at a time per phone (#627): several Works measuring at once took turns in the one
foreground tab (frames counted as 0, the library stepping down on a hidden page) and removed
each other's DevTools forward. A run waits for a lock file in /tmp named after the serial.
"""

import argparse
import asyncio
import base64
import fcntl
import json
import os
import subprocess
import sys
import urllib.parse
import urllib.request

PORT = 9333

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
                    self.waiting.pop(msg["id"]).set_result(msg)
                elif msg.get("method") in self.handlers:
                    asyncio.ensure_future(self.handlers[msg["method"]](msg.get("params", {})))
        except websockets.ConnectionClosed:
            pass  # the tab was closed

    async def call(self, method, **params):
        self.n += 1
        fut = asyncio.get_running_loop().create_future()
        self.waiting[self.n] = fut
        await self.ws.send(json.dumps({"id": self.n, "method": method, "params": params}))
        msg = await fut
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
    try:
        http(f"/json/activate/{tid}")
        async with websockets.connect(info["webSocketDebuggerUrl"], max_size=None) as ws:
            tab = Tab(ws)  # its reader ends with the connection
            await tab.call("Page.enable")
            if args.swap:
                await swap_files(tab, args.swap)
            await tab.call("Page.addScriptToEvaluateOnNewDocument", source=HOOK % json.dumps(args.gfx or {}))
            await tab.call("Page.navigate", url=url)
            await asyncio.sleep(args.load)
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
                               awaitPromise=True, returnByValue=True)
            res = json.loads(r["result"]["value"])
            if args.shot:
                os.makedirs(args.shot, exist_ok=True)
                png = await tab.call("Page.captureScreenshot", format="png")
                name = urllib.parse.urlparse(url).path.strip("/").replace("/", "_") or "index"
                path = os.path.join(args.shot, name + ".png")
                with open(path, "wb") as f:
                    f.write(base64.b64decode(png["data"]))
                res["shot"] = path
            return res
    finally:
        try:
            http(f"/json/close/{tid}")
        except Exception:
            pass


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
    ap.add_argument("--gfx", type=json.loads, help='JSON options forced on lib/grafiikka setup, e.g. {"bloom": false}; {"off": true} hides the library; noUpgrade, noToneMap skip those parts')
    args = ap.parse_args()
    adb = ["adb"] + (["-s", args.serial] if args.serial else [])
    lock = open(f"/tmp/ai-pelit-phone-perf-{args.serial or 'default'}.lock", "w")
    try:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except BlockingIOError:
        print("another phone_perf run uses this phone; waiting for it", file=sys.stderr, flush=True)
        fcntl.flock(lock, fcntl.LOCK_EX)
    subprocess.run(adb + ["shell", "input", "keyevent", "KEYCODE_WAKEUP"], check=False)
    subprocess.run(adb + ["shell", "am", "start", "-n", "com.android.chrome/com.google.android.apps.chrome.Main"],
                   check=False, capture_output=True)
    subprocess.run(adb + ["forward", f"tcp:{PORT}", "localabstract:chrome_devtools_remote"], check=True)
    try:
        for url in args.urls:
            try:
                r = asyncio.run(measure(url, args))
            except Exception as e:  # one broken page must not stop the rest
                print(f"{url}\n  failed: {e}", flush=True)
                continue
            print(summary(url, r), flush=True)
            if args.json:
                print(json.dumps({"url": url, **{k: v for k, v in r.items() if k != "dt"}}))
    finally:
        subprocess.run(adb + ["forward", "--remove", f"tcp:{PORT}"], check=False, capture_output=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
