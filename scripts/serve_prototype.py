#!/usr/bin/env python3
"""Serve the built site for a prototype on Eero's phone, with no caching (#181).

    python3 scripts/build.py && python3 scripts/serve_prototype.py [port]

The site's service worker (public/sw.js) serves a version folder from its own cache once it
has been played, so a phone never sees the next edit of a prototype, and a phone cannot clear
it easily. This server answers sw.js with a worker that deletes every cache, unregisters itself
and reloads the open pages (a 404 was not enough: Chrome kept serving the old worker's cache),
and tells the browser to keep nothing. It listens on 127.0.0.1 only: put it on
the tailnet with `tailscale serve --bg --https=<other port> http://127.0.0.1:<port>`.

Every game it serves can record itself (nauhuri.js, #1036): the film comes here in pieces and ends up
in FILMS/<slug>/ as an .mp4 that `playtest.py ask` takes.
"""

import functools
import http.server
import re
import subprocess
import sys
import threading
import time
import urllib.parse
from pathlib import Path

SITE = Path(__file__).resolve().parent.parent / "_site"
RECORDER = Path(__file__).resolve().parent / "nauhuri.js"
FILMS = Path("/var/mnt/ssd/tmp/playtest")
BIGGEST = 20_000_000  # one piece, about 2 s of film
QUIET = 15  # seconds without a piece: the page was closed
coming = {}  # film name -> [its next piece's number, when the last one came]
lock = threading.Lock()


def finish(name):
    """The pieces as one ordinary .mp4: what a browser writes has no length and an uneven frame rate."""
    raw = FILMS / "tulossa" / name
    slug = re.fullmatch(r"(.+)-v\d+-\d+", name)[1]
    out = FILMS / slug / f"{name}.mp4"
    out.parent.mkdir(parents=True, exist_ok=True)
    done = subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", raw, "-r", "30", "-c:v", "libx264", "-preset", "veryfast",
                           "-crf", "18", "-pix_fmt", "yuv420p", "-c:a", "aac", "-movflags", "+faststart", out], stdin=subprocess.DEVNULL)
    if not done.returncode:
        raw.unlink()
    print(f"film: {out}" if not done.returncode else f"film failed, pieces kept: {raw}", flush=True)


def finish_the_closed():
    while True:
        time.sleep(5)
        with lock:
            closed = [n for n, (_, at) in coming.items() if time.time() - at > QUIET]
            for name in closed:
                del coming[name]
        for name in closed:
            finish(name)


# The browser checks sw.js for an update on each visit; this new one takes over at once, empties
# every cache, leaves, and reloads the open pages, which from then on come from this server.
KILL_SWITCH = b"""self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) await caches.delete(k);
  await self.registration.unregister();
  for (const c of await self.clients.matchAll({ type: 'window' })) c.navigate(c.url);
})()));
"""


class Handler(http.server.SimpleHTTPRequestHandler):
    def do_GET(self):
        if self.path.split("?")[0].endswith("/sw.js"):
            self.send_response(200)
            self.send_header("Content-Type", "text/javascript")
            self.send_header("Content-Length", str(len(KILL_SWITCH)))
            self.end_headers()
            self.wfile.write(KILL_SWITCH)
            return
        path = self.path.split("?")[0]
        if path == "/nauhuri.js":
            return self.answer(RECORDER.read_bytes(), "text/javascript")
        game = re.fullmatch(r"(/games/[^/]+/v\d+/)(index\.html)?", path)
        if game and (page := Path(self.translate_path(game[1] + "index.html"))).is_file():
            html = page.read_text(encoding="utf-8")
            return self.answer(re.sub(r"(<head[^>]*>|<meta charset[^>]*>)", r'\1<script src="/nauhuri.js"></script>', html, count=1).encode(), "text/html; charset=utf-8")
        if re.fullmatch(r"/[a-z0-9-]+", path) and (SITE / f"{path[1:]}.html").is_file():
            self.path = path + ".html"  # as Cloudflare Pages serves a game's own address (#1073)
        super().do_GET()

    def answer(self, body, kind="text/plain", code=200):
        self.send_response(code)
        self.send_header("Content-Type", kind)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self):
        url = urllib.parse.urlsplit(self.path)
        size = int(self.headers.get("Content-Length") or 0)
        if url.path != "/nauhoitus":
            self.rfile.read(min(size, BIGGEST))
            return self.answer(b"", code=404)
        asked = dict(urllib.parse.parse_qsl(url.query))
        name, n = asked.get("film", ""), asked.get("n", "")
        if not re.fullmatch(r"[a-z0-9-]{1,40}-v\d{1,4}-\d{13}", name) or not n.isdigit() or size > BIGGEST:
            self.close_connection = True
            return self.answer(b"", code=400)
        body = self.rfile.read(size)
        with lock:
            n = int(n)
            if n == 0 and name not in coming:
                (FILMS / "tulossa").mkdir(parents=True, exist_ok=True)
                (FILMS / "tulossa" / name).write_bytes(b"")
                coming[name] = [0, 0]
            if name not in coming or n > coming[name][0]:
                return self.answer(b"", code=409)
            if n == coming[name][0]:  # a piece sent again, whose answer got lost, is there already
                with open(FILMS / "tulossa" / name, "ab") as f:
                    f.write(body)
                coming[name][0] += 1
            coming[name][1] = time.time()
            if last := "last" in asked:
                del coming[name]
        self.answer(b"ok")
        if last:
            finish(name)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


def main() -> int:
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8191
    threading.Thread(target=finish_the_closed, daemon=True).start()
    handler = functools.partial(Handler, directory=str(SITE))
    with http.server.ThreadingHTTPServer(("127.0.0.1", port), handler) as httpd:
        print(f"serve_prototype: {SITE} on http://127.0.0.1:{port}/ (a self-removing service worker, no cache)")
        httpd.serve_forever()
    return 0


if __name__ == "__main__":
    sys.exit(main())
