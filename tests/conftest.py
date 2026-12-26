import base64
import fcntl
import functools
import http.server
import json
import os
import shutil
import re
import subprocess
import sys
import tempfile
import threading
import time
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))

import build  # noqa: E402

BACK = build.BACK_SCRIPT
# A plain 360 x 480 WebP, every test game's shelf picture.
THUMB = base64.b64decode("UklGRi4AAABXRUJQVlA4TCEAAAAvZ8F3AAdQvKIUuf8BAkmb98+/7RH9z93/+3//7//9ZwwA")

# `--changed-since` runs a game's own tests only when the change touches that game (#37): every version folder
# is self-contained, so a change to one game cannot break another. A change outside games/
# (public/, scripts/, server/, the tests' own helpers...) runs only the shared tests, the ones tied
# to no game: the full suite never runs (#65, Eero's choice), it took about 6 minutes.
# A game's tests are tests/test_<slug>.py or tests/test_<slug>_<more>.py (dashes as underscores),
# or any test module that says `pytestmark = pytest.mark.games("<slug>", ...)`.
# Within a game, a test file runs only for the versions it tests (#116): a published version never
# changes, so a new v9 does not run v1-v8's tests again. A file's versions are the _v<N> in its name
# and every games/<slug>/v<N> written in it. Everything of the game runs when one of its test files
# changes (they import each other's helpers), when a file under games/<slug>/ other than a version
# folder, game.json or thumb.webp changes, or when a changed version is named by no test file.
CHANGES = pytest.StashKey["Changes"]()
REAL_GAMES = sorted((p.name for p in (ROOT / "games").iterdir() if p.is_dir()), key=len, reverse=True)
# Files beside a game's version folders that scripts/build.py already checks: changing only them
# runs none of the game's browser tests.
GAME_FILES_BUILD_CHECKS = {"game.json", build.THUMB}


class Changes:
    """What a pull request changes, as far as choosing its tests goes."""

    def __init__(self, paths: list[str], new: list[str] = ()):
        self.games = changed_games(paths)
        self.versions = changed_versions(paths)
        # A test file new on this branch runs itself only: no other test imports it yet, and a new
        # version always brings one (#116). An edited test file may be imported, so it runs its game.
        self.whole_games = whole_games_changed([p for p in paths if p not in set(new)])
        self.test_files = {p.split("/")[1] for p in paths if p.startswith("tests/") and p.count("/") == 1}


def pytest_addoption(parser):
    parser.addoption(
        "--changed-since", metavar="REF",
        help="run each game's own tests only if the changes since REF (and uncommitted ones) touch that game",
    )


def pytest_configure(config):
    config.addinivalue_line("markers", "games(*slugs): the games whose folders these tests play")
    config.addinivalue_line("markers", "alone: a heavy 3D test that runs one at a time, never beside others")
    ref = config.getoption("--changed-since")
    if ref:
        config.stash[CHANGES] = Changes(changed_paths(ref), changed_paths(ref, only_new=True))


def changed_paths(ref: str, only_new: bool = False) -> list[str]:
    """Every path changed on this branch since it left REF, committed or not; none if git can't say.
    With only_new, just the paths that did not exist at REF (added, or not yet known to git)."""
    paths = []
    added = ["--diff-filter=A"] if only_new else []
    # -z: names as they are, never split at a space or quoted for a letter like ä.
    for cmd in (["diff", "-z", "--name-only", *added, f"{ref}...HEAD"], ["diff", "-z", "--name-only", *added, "HEAD"],
                ["ls-files", "-z", "--others", "--exclude-standard"]):
        run = subprocess.run(["git", *cmd], cwd=ROOT, capture_output=True, text=True, encoding="utf-8")
        if run.returncode != 0:
            return []
        paths += [p for p in run.stdout.split("\0") if p]
    return paths


def _split(paths: list[str]):
    for path in paths:
        parts = path.split("/")
        if "__pycache__" not in parts:
            yield parts


def changed_games(paths: list[str]) -> set[str]:
    """The games these paths touch; a path outside any one game adds none."""
    games = set()
    for parts in _split(paths):
        if parts[0] == "games" and len(parts) > 2:
            games.add(parts[1])
        elif parts[0] == "tests" and len(parts) == 2 and (game := game_of_test_file(parts[1])):
            games.add(game)
    return games


def changed_versions(paths: list[str]) -> dict[str, set[int]]:
    """Each game's version folders these paths touch: {"hiihto": {9}}."""
    versions: dict[str, set[int]] = {}
    for parts in _split(paths):
        if parts[0] == "games" and len(parts) > 3 and (m := re.fullmatch(r"v(\d+)", parts[2])):
            versions.setdefault(parts[1], set()).add(int(m[1]))
    return versions


def whole_games_changed(paths: list[str]) -> set[str]:
    """The games whose every test runs: one of their test files changed, or a file of the game
    outside its version folders that the build does not check."""
    games = set()
    for parts in _split(paths):
        if parts[0] == "tests" and len(parts) == 2 and (game := game_of_test_file(parts[1])):
            games.add(game)
        elif (parts[0] == "games" and len(parts) > 2 and not re.fullmatch(r"v\d+", parts[2])
              and not (len(parts) == 3 and parts[2] in GAME_FILES_BUILD_CHECKS)):
            games.add(parts[1])
    return games


def game_of_test_file(name: str) -> str | None:
    stem = name.removesuffix(".py").removeprefix("test_")
    for slug in REAL_GAMES:
        under = slug.replace("-", "_")
        if stem == under or stem.startswith(under + "_"):
            return slug
    return None


@functools.cache
def versions_of_test_file(path: Path, slug: str) -> frozenset[int]:
    """The versions of SLUG a test file tests: the _v<N> in its name, and every games/<slug>/v<N> in it."""
    rest = path.name.removesuffix(".py").removeprefix("test_")[len(slug):]
    versions = {int(m[1])} if (m := re.match(r"_v(\d+)(?:_|$)", rest)) else set()
    versions |= {int(n) for n in re.findall(rf"games/{re.escape(slug)}/v(\d+)", path.read_text(encoding="utf-8"))}
    return frozenset(versions)


def versions_with_tests(tests: Path, slug: str) -> frozenset[int]:
    """Every version of SLUG that some test file of it in TESTS names."""
    return frozenset().union(*(versions_of_test_file(p, slug) for p in tests.glob("test_*.py")
                               if game_of_test_file(p.name) == slug))


def games_of(item) -> set[str]:
    marker = item.get_closest_marker("games")
    if marker:
        return set(marker.args)
    game = game_of_test_file(item.path.name)
    return {game} if game else set()


def runs(item, changes: Changes) -> bool:
    """Whether a pull request with these changes runs this test."""
    games = games_of(item)
    if not games:
        return True  # a shared test
    if item.get_closest_marker("games"):
        return bool(games & changes.games)
    (slug,) = games
    if slug in changes.whole_games or item.path.name in changes.test_files:
        return True
    changed = changes.versions.get(slug, set())
    if not changed:
        return False  # nothing of the game, or only its game.json or thumbnail
    mine = versions_of_test_file(item.path, slug)
    return not mine or bool(mine & changed) or bool(changed - versions_with_tests(item.path.parent, slug))


@functools.cache
def is_3d(path: Path, slug: str) -> bool:
    """Whether a game's test file plays a version drawn with three.js (one that loads lib/three)."""
    versions = versions_of_test_file(path, slug) or {
        int(d.name[1:]) for d in (ROOT / "games" / slug).glob("v*") if d.name[1:].isdigit()}
    return any("lib/three" in page.read_text(encoding="utf-8")
               for v in versions if (page := ROOT / "games" / slug / f"v{v}" / "index.html").exists())


# Tests of 3D games are marked `alone` (#116): they draw WebGL and need the AgentDeck host's graphics
# card. scripts/host-tests.sh runs only these; GitHub CI runs no browser tests
# (eerovil/agentdeck#6204).
@pytest.hookimpl(tryfirst=True)
def pytest_collection_modifyitems(config, items):
    for item in items:
        if not item.get_closest_marker("games") and (slug := game_of_test_file(item.path.name)) \
                and is_3d(item.path, slug):
            item.add_marker("alone")
    if CHANGES not in config.stash:
        return
    changes = config.stash[CHANGES]
    keep, drop = [], []
    for item in items:
        (keep if runs(item, changes) else drop).append(item)
    if drop:
        config.hook.pytest_deselected(items=drop)
        items[:] = keep


def webgl_renderer() -> str:
    """The WebGL renderer the tests' Chromium gets: the graphics card, or SwiftShader (software)."""
    from playwright.sync_api import sync_playwright

    with sync_playwright() as p:
        b = p.chromium.launch(args=GPU_ARGS + AUDIO_ARGS)
        try:
            return b.new_page().evaluate("""() => {
                const g = document.createElement('canvas').getContext('webgl');
                if (!g) return 'none';
                const e = g.getExtension('WEBGL_debug_renderer_info');
                return g.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : g.RENDERER);
            }""")
        finally:
            b.close()


def pytest_terminal_summary(terminalreporter, config):
    # Summary lines, not a report header: `pytest -q`, as host-tests.sh runs it, leaves the
    # header out.
    # After a run with 3D tests, name the renderer they drew with, so a silent fall back to
    # software WebGL (no card, a driver update) shows (#248).
    if GPU_ARGS and any("alone" in r.keywords for k in ("passed", "failed") for r in terminalreporter.stats.get(k, [])):
        try:
            terminalreporter.write_line(f"WebGL: {webgl_renderer()}")
        except Exception as e:  # never fail a run over this line
            terminalreporter.write_line(f"WebGL: unknown ({e.__class__.__name__})")
    if not config.getoption("--changed-since"):
        return
    changes = config.stash[CHANGES]
    games = [
        f"{g} ({', '.join(f'v{v}' for v in sorted(changes.versions[g]))})" if changes.versions.get(g) else g
        for g in sorted(changes.games)
    ]
    terminalreporter.write_line(
        f"games changed: {', '.join(games) or 'none'}; other games' and versions' own tests were skipped")


@pytest.fixture
def changed_games_only(request):
    """The games a --changed-since run tests, or None for all of them."""
    changes = request.config.stash.get(CHANGES, None)
    return changes.games if changes else None


def game_page(title: str, body: str = "", script: str = "") -> str:
    return (
        f'<!doctype html><html lang="fi"><head><meta charset="utf-8"><title>{title}</title></head>'
        f"<body>{body}<script>{script}</script>\n{BACK}\n</body></html>\n"
    )


def make_game(games: Path, slug: str, pages: list[str], title: str | None = None, dates=None, group: str | None = None,
              only_newest: bool = True, category: str | None = "rauhalliset") -> None:
    """A game with a version per page. Only the newest has a folder (#346): an older one's is removed."""
    d = games / slug
    d.mkdir(parents=True, exist_ok=True)
    versions = []
    for i, page in enumerate(pages, start=1):
        if only_newest and i < len(pages):
            shutil.rmtree(d / f"v{i}", ignore_errors=True)
        else:
            (d / f"v{i}").mkdir(exist_ok=True)
            (d / f"v{i}" / "index.html").write_text(page)
        date = dates[i - 1] if dates else f"2026-10-{i:02d}"
        versions.append({"n": i, "date": date, "note": f"Versio {i}", "request": "", "issue": None})
    meta = {"title": title or slug.capitalize(), "description": f"Peli {slug}", "versions": versions}
    if group:
        meta["group"] = group
    if category and group not in build.CATEGORIES:
        meta["category"] = category  # a grouped game takes its group's category (#523)
    (d / "game.json").write_text(json.dumps(meta))
    (d / build.THUMB).write_bytes(THUMB)


class Site:
    """A built site served at the root of http://127.0.0.1:<port>/, as pelit.vilpponen.fi serves it.

    lib/ is served from public/lib/ and not copied: 9 MB for every test kept the host's disk busy
    (eerovil/agentdeck#6314). A test that changes a library's file calls own_lib() first."""

    def __init__(self, tmp: Path):
        self.games = tmp / "games"
        self.games.mkdir()
        self.out = tmp / "www"
        self.root = self.out
        handler = functools.partial(QuietHandler, directory=str(self.root))
        self.server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
        threading.Thread(target=self.server.serve_forever, daemon=True).start()
        self.url = f"http://127.0.0.1:{self.server.server_address[1]}/"

    def build(self, games: Path | None = None) -> dict:
        return build.build(games or self.games, ROOT / "public", self.out, with_lib=False)

    def own_lib(self) -> Path:
        """Copies lib/ into the built site and serves that copy, until the next build."""
        return shutil.copytree(ROOT / "public" / "lib", self.out / "lib")

    def close(self) -> None:
        self.server.shutdown()


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, ".webmanifest": "application/manifest+json"}

    def translate_path(self, path):
        local = super().translate_path(path)
        if local.startswith(os.path.join(self.directory, "lib", "")) and not os.path.exists(
                os.path.join(self.directory, "lib")):
            return str(ROOT / "public") + local[len(self.directory):]
        return local

    def send_head(self):
        # The stdlib compares If-Modified-Since in whole seconds, so a rebuild in the same second
        # would answer 304 with the old file. GitHub Pages compares ETags and has no such gap.
        del self.headers["If-Modified-Since"]
        return super().send_head()

    def end_headers(self):
        # GitHub Pages sends max-age=600; the app must update in spite of it.
        self.send_header("Cache-Control", "max-age=600")
        super().end_headers()

    def log_message(self, *args):
        pass


@pytest.fixture
def site(tmp_path):
    s = Site(tmp_path)
    yield s
    s.close()


@pytest.fixture(scope="session")
def _playwright():
    from playwright.sync_api import sync_playwright

    with sync_playwright() as p:
        yield p


# Waits in a game's own frame poll on a clock, not on the frame's animation frames (Playwright's
# default). Under a loaded test run Chromium drew an empty frame no frame for seconds, so a wait
# never looked again although the frame's sound was running 50 ms after the tap (#512).
FRAME_POLL = 50

# The tests' Chromium plays to a fake sound output, not the host's sound server (#512). On the
# AgentDeck host it played to Eero's PulseAudio; while that server was busy, a page's
# AudioContext.resume() after a tap never settled and the context stayed 'suspended' for good
# (test_ios_aani's last wait failed 4 times in 180 runs with the server under load, 0 in 180 with
# this flag). Contexts still run, and their clocks still move, on the fake output.
AUDIO_ARGS = ["--disable-audio-output"]

# Chromium draws WebGL through Vulkan already, but headless it picks SwiftShader, software on the
# processor. These flags let it pick the graphics card (#248): on the AgentDeck host's GTX 1660
# SUPER three 3D test files took 1 min 12 s of processor time instead of 20 min 52 s. With no card
# it still gets SwiftShader. Off where `CI` is set: GitHub's runners have no card.
GPU_ARGS = [] if os.environ.get("CI") else [
    "--use-angle=vulkan", "--enable-features=Vulkan", "--enable-gpu", "--ignore-gpu-blocklist"]


# A fresh Chromium for each test file (#95). With one browser for the whole run, the 3D games'
# WebGL pages (Hiihto from v7, Pallorata) slowed it down for every file after them on CI, until
# their rounds timed out.
# A game page that makes or joins a room moves onto the room page (/huone/, #388), with the game in
# its frame. The tests written before it play the room in the game's own page: rooms.js keeps it
# there while this flag is false. A test of the room page sets it true in its page first.
ROOMS_IN_GAME = "if (!('__aiPelitHuoneSivu' in window)) window.__aiPelitHuoneSivu = false;"


def keep_rooms_in_game(b):
    """Makes every page of browser b keep its room in the game's own page (see ROOMS_IN_GAME)."""
    new_context, new_page = b.new_context, b.new_page

    def context(*args, **kwargs):
        ctx = new_context(*args, **kwargs)
        ctx.add_init_script(ROOMS_IN_GAME)
        return ctx

    def page(*args, **kwargs):
        pg = new_page(*args, **kwargs)
        pg.add_init_script(ROOMS_IN_GAME)
        return pg

    b.new_context, b.new_page = context, page
    return b


@pytest.fixture(scope="module")
def browser(_playwright):
    b = keep_rooms_in_game(_playwright.chromium.launch(args=GPU_ARGS + AUDIO_ARGS))
    yield b
    b.close()


# The 3D tests of every run on the host share one graphics card, and the deck's speech service keeps
# 3.8 of its 6 GB. When it was full, WebGL ran out of memory and Chromium gave the page no new one, so
# tests waited their 30 s for G3D.ready and failed like a broken game (eerovil/agentdeck#6290).
# A 3D test therefore waits here, before its page opens, until the card has room.
CARD_ROOM = 500  # MiB free that a 3D test starts with; runs passed with 339 free at the least
CARD_EACH = 100  # and this much more for each 3D test already running, whose use may not show yet
CARD_WAIT = 600  # seconds, then the test fails and names the card
CARD_LOCKS = Path.home() / ".cache" / "ai-pelit" / "graphics-card"  # one place for every run on the host
CARD_CLAIMS = 40  # more than a 6 GB card can admit


def card_free() -> int | None:
    """The graphics card's free memory in MiB; None on a machine without one. ValueError if it can't say."""
    if not shutil.which("nvidia-smi"):
        return None
    try:
        run = subprocess.run(["nvidia-smi", "--query-gpu=memory.free", "--format=csv,noheader,nounits"],
                             capture_output=True, text=True, timeout=10)
    except (OSError, subprocess.TimeoutExpired) as e:
        raise ValueError(f"nvidia-smi failed: {e}") from e
    if run.returncode or not run.stdout.strip().isdigit():
        raise ValueError(f"nvidia-smi said {(run.stdout + run.stderr).strip()[:200]!r}")
    return int(run.stdout)


def try_lock(path: Path):
    """The open file, locked for as long as it stays open, or None when another test has it."""
    held = open(path, "a")
    try:
        fcntl.flock(held, fcntl.LOCK_EX | fcntl.LOCK_NB)
        return held
    except BlockingIOError:
        held.close()
        return None


def claim_card(free, locks: Path):
    """(claim, None) when the card has room for one more 3D test, else (None, why not)."""
    decision = try_lock(locks / "decision.lock")  # one test on the host decides at a time
    if not decision:
        return None, "another test was looking"
    with decision:
        try:
            room = free()
        except ValueError as e:
            return None, str(e)
        mine, running = None, 0
        for n in range(CARD_CLAIMS):
            held = try_lock(locks / f"{n}.lock")
            if not held:
                running += 1
            elif mine:
                held.close()
            else:
                mine = held
        need = CARD_ROOM + CARD_EACH * running
        if mine and (room is None or room >= need):
            return mine, None
        if mine:
            mine.close()
        return None, f"{room} MiB free, {need} needed with {running} other 3D tests running"


def wait_for_card(free=card_free, locks=CARD_LOCKS, limit=CARD_WAIT):
    """Waits until the graphics card has room for one more 3D test and returns its claim: close it when
    the test ends. The locks of a killed run go with it."""
    locks.mkdir(parents=True, exist_ok=True)
    start = time.monotonic()
    while True:
        claim, why = claim_card(free, locks)
        if claim:
            return claim
        if time.monotonic() - start >= limit:
            pytest.fail(f"The graphics card had no room in {limit:.0f} s ({why}). This is the host, not the "
                        "game: see nvidia-smi.", pytrace=False)
        time.sleep(0.5)


# Whole-file 3D runs side by side finish no sooner than one after another: three copies ran about as many
# tests a minute as one, and each test took 1.4 times as long, so some hit their time limits
# (eerovil/agentdeck#6304). A run with this many 3D tests therefore waits for the one before it, before
# its first test starts. A queued job names the same file with `agentdeck job submit --lock`.
WHOLE_RUN = 100
WHOLE_RUN_WAIT = 1800  # seconds, then it starts anyway: the run ahead may hang
WHOLE_RUN_LOCK = "whole-run.lock"
whole_run_turn = []  # what the one wait gave: the open lock file, kept until the process ends, or None


def wait_for_turn(count, say, locks=CARD_LOCKS, limit=WHOLE_RUN_WAIT):
    """Returns the lock of the host's one whole-file 3D run, None when COUNT 3D tests are too few to need it."""
    if not GPU_ARGS or count < WHOLE_RUN:
        return None
    locks.mkdir(parents=True, exist_ok=True)
    start, told = time.monotonic(), False
    while not (mine := try_lock(locks / WHOLE_RUN_LOCK)):
        if time.monotonic() - start >= limit:
            say(f"Another whole-file 3D run has kept its turn for {limit:.0f} s; starting beside it.")
            return None
        if not told:
            say("Waiting for another whole-file 3D run on this host to end; no test has started yet.")
            told = True
        time.sleep(0.5)
    return mine


def take_turn(config, count):
    if whole_run_turn or config.option.collectonly:
        return
    reporter = config.pluginmanager.get_plugin("terminalreporter")

    def say(line):
        reporter.write_line(line)
        reporter.flush()

    whole_run_turn.append(wait_for_turn(count, say))


def count_file(workerinput) -> Path:
    return Path(tempfile.gettempdir(), f"ai-pelit-3d-{workerinput['testrunuid']}-{workerinput['workerid']}")


# With -n only the workers see the tests' marks, and only the main process, which hands the tests out,
# can wait for all of them. So each worker leaves its count (each collects every test) in a file, first
# of all: xdist's own hook then tells the main process that the worker is ready.
@pytest.hookimpl(tryfirst=True)
def pytest_collection_finish(session):
    count = sum(item.get_closest_marker("alone") is not None for item in session.items)
    if hasattr(session.config, "workerinput"):
        count_file(session.config.workerinput).write_text(str(count))
    else:
        take_turn(session.config, count)


# In the main process, once for each worker, before any test is handed out.
@pytest.hookimpl(optionalhook=True)
def pytest_xdist_node_collection_finished(node):
    left = count_file(node.workerinput)
    count = int(left.read_text())
    left.unlink()
    take_turn(node.config, count)


card_gave_up = False  # after one full wait, this worker's later tests ask for 5 s only, not 10 min each


# For every test, not only those with a `context`: many 3D tests open their pages from `browser`.
@pytest.fixture(autouse=True)
def card_room(request):
    global card_gave_up
    if not GPU_ARGS or not request.node.get_closest_marker("alone"):
        yield
        return
    try:
        claim = wait_for_card(limit=5 if card_gave_up else CARD_WAIT)
    except pytest.fail.Exception:
        card_gave_up = True
        raise
    card_gave_up = False
    with claim:
        yield


@pytest.fixture
def context(browser):
    ctx = browser.new_context(viewport={"width": 360, "height": 740}, is_mobile=True, has_touch=True)
    yield ctx
    ctx.close()


def turn(page, size: dict) -> None:
    """Turns the phone: resizes the page's window to size, {"width": ..., "height": ...} (#95).

    back.js puts the page in full screen on the first tap, and Chromium refuses to resize a
    full-screen window. Leaving it from the page (document.exitFullscreen()) finishes some time
    later, too late on a busy machine; so the window is set back to normal through the browser
    itself first, which takes effect before the resize.
    """
    cdp = page.context.new_cdp_session(page)
    try:
        win = cdp.send("Browser.getWindowForTarget")["windowId"]
        if cdp.send("Browser.getWindowBounds", {"windowId": win})["bounds"].get("windowState") != "normal":
            cdp.send("Browser.setWindowBounds", {"windowId": win, "bounds": {"windowState": "normal"}})
    finally:
        cdp.detach()
    page.set_viewport_size(size)


def wait_for_worker(page) -> None:
    page.wait_for_function("navigator.serviceWorker && navigator.serviceWorker.controller !== null", timeout=10000)
