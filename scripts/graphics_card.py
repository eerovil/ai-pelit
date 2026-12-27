"""Room on the host's one graphics card, for tests and for scripts that draw a 3D game."""
import contextlib
import fcntl
import shutil
import subprocess
import time
from pathlib import Path

# The 3D tests of every run on the host share one graphics card, and the deck's speech service keeps
# 3.8 of its 6 GB. When it was full, WebGL ran out of memory and Chromium gave the page no new one, so
# tests waited their 30 s for G3D.ready and failed like a broken game (eerovil/agentdeck#6290).
# A 3D test, or a script that draws a game, therefore waits here, before its page opens, until the card has room.
CARD_ROOM = 500  # MiB free that a 3D test starts with; runs passed with 339 free at the least
CARD_EACH = 100  # and this much more for each 3D test already running, whose use may not show yet
CARD_WAIT = 600  # seconds, then the test fails and names the card
CARD_LOCKS = Path.home() / ".cache" / "ai-pelit" / "graphics-card"  # one place for every run on the host
CARD_CLAIMS = 40  # more than a 6 GB card can admit
FILM = 2  # a film keeps 250-290 MiB from start to end, about twice a test


class CardFull(RuntimeError):
    pass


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


def claim_card(free, locks: Path, size: int):
    """(claim, None) when the card has room for as much as SIZE more 3D tests, else (None, why not)."""
    decision = try_lock(locks / "decision.lock")  # one test on the host decides at a time
    if not decision:
        return None, "another test was looking"
    with decision:
        try:
            room = free()
        except ValueError as e:
            return None, str(e)
        mine, running = [], 0
        for n in range(CARD_CLAIMS):
            held = try_lock(locks / f"{n}.lock")
            if not held:
                running += 1
            elif len(mine) == size:
                held.close()
            else:
                mine.append(held)
        need = CARD_ROOM + CARD_EACH * (running + size - 1)
        claim = contextlib.ExitStack()
        for held in mine:
            claim.enter_context(held)
        if len(mine) == size and (room is None or room >= need):
            return claim, None
        claim.close()
        return None, f"{room} MiB free, {need} needed with {running} other 3D tests running"


def wait_for_card(free=card_free, locks=CARD_LOCKS, limit=CARD_WAIT, size=1):
    """Waits until the graphics card has room for one more 3D test, or SIZE of them, and returns the claim: close
    it when the test ends. The locks of a killed run go with it. A script holds it around its browser:

        with wait_for_card(size=FILM), sync_playwright() as pw:
    """
    locks.mkdir(parents=True, exist_ok=True)
    start = time.monotonic()
    while True:
        claim, why = claim_card(free, locks, size)
        if claim:
            return claim
        if time.monotonic() - start >= limit:
            raise CardFull(f"The graphics card had no room in {limit:.0f} s ({why}). This is the host, not the "
                           "game: see nvidia-smi.")
        time.sleep(0.5)
