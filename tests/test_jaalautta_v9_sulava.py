"""Jäälautta v3 (#480): on a guest, the other seals glide, drawn from lib/sulava-1 between the host's states a
moment back, instead of sliding on at their last speed until the next state and jumping to it (v2). The seals
keep the newest spot heard between frames; only the picture uses the drawn one. A new erä and a move longer than
any seal slides between two states are drawn at once, not glided."""
import json
import math
import shutil
from datetime import datetime, timedelta, timezone
from statistics import mean, pstdev

import pytest

from conftest import ROOT
from test_rooms_lib import Relay

URL = "games/jaalautta/v9/"

# A phone network: each message leaves 0-90 ms late, in order, as on a busy mobile connection.
JITTER = """() => { const send = AiPelitRooms.send.bind(AiPelitRooms); let free = 0, seed = 3;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  AiPelitRooms.send = (m, to) => { const now = performance.now(), at = Math.max(free, now + rnd() * 90); free = at;
    setTimeout(() => send(m, to), at - now); }; }"""
# On the host: nobody bumps, thinks, picks up or breaks the ice, and the host's own seal goes round a circle of
# radius 4 at 4 units/s while `window.__run` is on, and stands where it is when off. It goes by the real clock, not
# by the world's steps: a loaded test machine's slow frames lose world time (a frame counts at most 0.1 s), which
# would show as a change of speed on the stamps the host sends.
STEADY = """() => { const mv = window.moveSeal; window.__run = false; window.__a = 0;
  window.collide = () => {}; window.cpuThink = () => {}; window.powers = () => {}; window.shrink = () => {};
  window.moveSeal = (w, sl, h) => {
    if (sl !== me) return mv(w, sl, h);
    if (!window.__run) { sl.vx = sl.vy = 0; window.__t0 = null; return; }
    const t = performance.now() / 1000;
    if (window.__t0 == null) window.__t0 = t - window.__a;
    window.__a = t - window.__t0;
    Object.assign(sl, { x: 4 * Math.cos(window.__a), y: 4 * Math.sin(window.__a), vx: -4 * Math.sin(window.__a),
      vy: 4 * Math.cos(window.__a), face: window.__a + Math.PI / 2 });
  }; }"""
# On a guest: each time the screen is drawn, where seal `i` is drawn and the newest spot heard for it; and when
# each state arrived, with the host's stamp (so a stall of the test machine, on either phone, can be told from a
# jerk).
SAMPLE = """(i) => { window.__xs = []; window.__got = []; window.__new = null; window.__back = [];
  AiPelitRooms.on('message', m => { if (m.t !== 's') return; window.__got.push([performance.now() / 1000, m.st]);
    if (net && m.seq === net.lastSeq) window.__new = [m.sk[i][6], m.sk[i][7]];  // a state the game took (a late one it drops)
    const tr = world.seals[i].tr; if (tr && tr.time !== null) window.__back.push(m.st - tr.time); });
  const d = window.draw;
  window.draw = dt => { const t = performance.now() / 1000, sl = world && world.seals[i];
    if (sl && !window.__stop) window.__xs.push([t, sl.x, sl.y]); d(dt); }; }"""


@pytest.fixture
def pair(site, browser):
    yield from phones(site, browser, controlled=False)


@pytest.fixture
def timed_pair(site, browser):
    yield from phones(site, browser, controlled=True)


def phones(site, browser, *, controlled):
    """A host and a guest on the first floe, the erä on, the host's seal steady (STEADY)."""
    shutil.copytree(ROOT / "games" / "jaalautta", site.games / "jaalautta")
    site.build()
    relay, contexts, pages = Relay(), [], []
    for name in ("Testi A", "Testi B"):
        ctx = browser.new_context(viewport={"width": 360, "height": 740}, is_mobile=True, has_touch=True,
                                  service_workers="block")
        contexts.append(ctx)
        ctx.add_init_script("localStorage.setItem('ai-pelit:_pelaaja:nimi'," + json.dumps(json.dumps(name)) + ")")
        p = ctx.new_page()
        p.errors = []
        p.on("pageerror", lambda e, p=p: p.errors.append(str(e)))
        if controlled:
            p.clock.install()
        relay.attach(p)
        p.goto(site.url + URL)
        p.wait_for_function("typeof mode !== 'undefined'")
        p.click("#friends")
        pages.append(p)
    host, guest = pages
    host.evaluate("AiPelitRooms.create()")
    host.wait_for_function("AiPelitRooms.isHost && AiPelitRooms.members.length === 1")
    guest.fill("#aipr-codeIn", host.evaluate("AiPelitRooms.code"))
    guest.click("#aipr-joinBtn")
    guest.wait_for_function("AiPelitRooms.inRoom")
    host.wait_for_function("AiPelitRooms.members.filter(p => p.on).length === 2")
    host.click("#aipr-start")
    host.wait_for_function("mode === 'netplay' && me && world")
    host.evaluate(STEADY)
    for p in pages:
        p.wait_for_function("mode === 'netplay' && me && world && world.ph === 'play'", timeout=12000)
    i = guest.evaluate(f"world.seals.findIndex(s => s.id === {json.dumps(host.evaluate('AiPelitRooms.me'))})")
    yield host, guest, i
    errors = [e for p in pages for e in p.errors]
    assert not errors, errors
    for c in contexts:
        c.close()


def drive_and_watch(host, guest, i, seconds=4):
    """The host's seal goes round for `seconds` over a jittery network while the guest samples it."""
    host.evaluate(JITTER)
    guest.evaluate(SAMPLE, i)
    host.evaluate("window.__run = true")
    guest.wait_for_timeout(seconds * 1000)
    guest.evaluate("window.__stop = true")
    host.evaluate("window.__run = false")
    assert host.evaluate("window.__a") > 0.7 * seconds  # it really went round (by the real clock)


def test_a_friend_s_seal_glides_on_the_guest(pair):
    """The speed over each two drawn frames, while the friend slid round at 4 units/s, is about the same: no
    frame stands still waiting for the next state, and none jumps to catch up with it."""
    host, guest, i = pair
    drive_and_watch(host, guest, i)
    xs, got = guest.evaluate("[window.__xs, window.__got]")
    sp = [(t2, math.hypot(c - a, d - b) / (t2 - t0)) for (t0, a, b), (t2, c, d) in zip(xs, xs[2:]) if t2 > t0]
    moving = [t for t, v in sp if v > 1]
    assert len(moving) > 40, len(moving)
    # Past the first half second (the glide picks up from standing) and before the last frames.
    middle = [(t, v) for t, v in sp if moving[0] + 0.5 <= t <= moving[-1] - 0.3]

    def heard(t):
        """States came in steadily over the half second before: the last at most 0.15 s back, and each under
        0.2 s after the one before, both as they arrived and on the host's clock. A loaded test machine sometimes
        holds the host's frames or the messages back longer than the track's longest delay (0.25 s), and nothing
        can glide through such a hole; a jerk with the states coming in steadily is the game's."""
        before = [g for g in got if t - 0.5 <= g[0] <= t]
        return (len(before) > 3 and t - before[-1][0] < 0.15
                and all(b[0] - a[0] < 0.2 and b[1] - a[1] < 0.2 for a, b in zip(before, before[1:])))
    kept = [v for t, v in middle if heard(t)]
    shown = [round(v, 1) for _, v in middle]
    assert len(kept) > 25 and len(kept) > 0.5 * len(middle), (len(kept), len(middle))
    m, sd = mean(kept), pstdev(kept)
    assert 3 < m < 5, (m, shown)
    assert min(kept) > 0.4 * m, shown
    assert sd < 0.25 * m, (sd, m, shown)
    assert max(kept) < 2 * m, (max(kept), m, shown)


def test_between_frames_the_guest_keeps_the_newest_spot_and_draws_one_a_moment_back(pair):
    """The guest's own rules and HUD read where the host last said the seal is; only the picture is a moment
    back, on the host's clock."""
    host, guest, i = pair
    guest.evaluate("""(i) => { window.__rule = []; setInterval(() => { const sl = world && world.seals[i];
      if (sl && window.__new && !window.__stop) window.__rule.push([sl.x === window.__new[0] && sl.y === window.__new[1] || [sl.x, sl.y, ...window.__new],
        window.__xs.length ? Math.hypot(sl.x - window.__xs[window.__xs.length - 1][1], sl.y - window.__xs[window.__xs.length - 1][2]) : 0]); }, 37); }""", i)
    drive_and_watch(host, guest, i, seconds=3)
    rule, back = guest.evaluate("[window.__rule, window.__back]")
    assert len(rule) > 20, rule
    assert all(r[0] is True for r in rule), [(n, r) for n, r in enumerate(rule) if r[0] is not True]  # between frames the seal is at the newest spot heard
    behind = [d for _, d in rule[5:]]
    assert mean(behind) > 0.1 and sum(d > 0.02 for d in behind) > 0.7 * len(behind), behind  # not the drawn one
    # On the host's clock, when each state came: the drawn moment's lag behind the host is its gap to the
    # state's stamp plus how late the state came (over the quickest one): a late state (the jitter, a loaded
    # test machine) comes near the drawn moment, but the moment is still a delay behind the host.
    got = guest.evaluate("window.__got")[-len(back):]
    quickest = min(g[0] - g[1] for g in got)
    lag = [b + (g[0] - g[1] - quickest) for b, g in zip(back, got)]
    assert len(back) > 15 and all(d > 0.03 for d in lag[5:]), list(zip(back, lag))  # drawn at least 30 ms back
    assert mean(back[5:]) > 0.05, back


# On the guest: when a state moves seal `i` by more than 0.5 units from the one before it (a new erä, or a move
# of the test's own), the spot it brought and where the next frame drew the seal.
WATCH_JUMP = """(i) => { window.__sw = []; let was = null, want = null; const d = window.draw;
  AiPelitRooms.on('message', m => { if (m.t !== 's') return; const a = m.sk[i]; window.__heard = (window.__heard || 0) + 1;
    if (was && Math.hypot(a[6] - was[0], a[7] - was[1]) > 0.5) want = [m.era, a[6], a[7]];
    was = [a[6], a[7]]; });
  window.draw = dt => { d(dt); if (want) { const sl = world.seals[i]; window.__sw.push([...want, sl.x, sl.y]); want = null; } }; }"""


@pytest.mark.parametrize("how", ["new era", "far move"])
def test_a_seal_put_somewhere_new_is_drawn_there_at_once(pair, how):
    """A new erä puts every seal back in its ring; a move of over 8 units between two states (no seal slides
    that far in a state's gap) is a jump. Either way the guest draws the seal at its new spot on the next frame,
    not sliding across the ice to it."""
    host, guest, i = pair
    # The host's seal stands at (2, 0), under 8 units from its ring spot (0, -5.5), so only the new erä can say
    # it is a jump; for the far move it stands at (-4, 0) and goes to (4.5, 0).
    start = "[2, 0]" if how == "new era" else "[-4, 0]"
    host.evaluate(f"() => {{ [me.x, me.y] = {start}; me.vx = me.vy = 0; }}")
    guest.wait_for_timeout(700)  # a few states heard there, the track settled
    guest.evaluate(WATCH_JUMP, i)
    guest.wait_for_function("window.__heard > 2", timeout=5000)  # the watch has a spot to compare with
    if how == "new era":
        host.evaluate("world.seals.filter(s => s !== me).forEach(s => fall(world, s))")
        guest.wait_for_function("window.__sw.length >= 1", timeout=12000)
    else:
        host.evaluate("() => { me.x = 4.5; me.y = 0; }")
        guest.wait_for_function("window.__sw.length >= 1", timeout=5000)
    sw = guest.evaluate("window.__sw")
    era, ax, ay, x, y = sw[0]
    if how == "new era":
        assert era == 2, sw
        assert abs(ax) < 0.01 and abs(ay + 5.5) < 0.01, sw  # its ring spot
    assert abs(x - ax) < 0.01 and abs(y - ay) < 0.01, sw


# On the host: its seal slides along y = 0 from x = -6 at 8 units/s by the real clock while `window.__dash` is
# on, and goes in at x = 5 (fall(), which keeps outX, outY where it went in).
DASH = """() => { const mv = window.moveSeal;
  window.moveSeal = (w, sl, h) => {
    if (sl !== me || !window.__dash) return mv(w, sl, h);
    if (sl.out) return;
    const t = performance.now() / 1000;
    if (window.__d0 == null) window.__d0 = t;
    Object.assign(sl, { x: -6 + 8 * (t - window.__d0), y: 0, vx: 8, vy: 0, face: 0 });
    if (sl.x > 5) fall(w, sl);
  }; }"""
# On a guest: each drawn frame of seal `i` (where, and its `out` as drawn: 0 dry), and the spot the host said it
# went in at.
WATCH_FALL = """(i) => { window.__fr = []; window.__in = null; const d = window.draw;
  AiPelitRooms.on('message', m => { if (m.t !== 's') return; const a = m.sk[i];
    if (a[14] > 0 && !window.__in) window.__in = [a[15], a[16]]; });
  window.draw = dt => { const sl = world.seals[i]; window.__fr.push([sl.x, sl.y, sl.out]); d(dt); }; }"""


def test_a_friend_s_seal_splashes_where_it_is_drawn_going_in(pair):
    """The state that says a seal went in is ahead of the moment its track draws, so the guest keeps drawing it
    dry, gliding on to the edge, until the track reaches that moment, and then splashes it where it went in:
    the last dry frame is beside the splash, not up to a quarter of a second of its slide (2 units) short."""
    host, guest, i = pair
    host.evaluate("() => { me.x = -6; me.y = 0; me.vx = me.vy = 0; }")
    guest.wait_for_timeout(700)  # a few states heard there, the track settled
    host.evaluate(JITTER)
    host.evaluate(DASH)
    guest.evaluate(WATCH_FALL, i)
    host.evaluate("window.__dash = true")
    guest.wait_for_function("window.__in && window.__fr.filter(f => f[2] > 0).length > 5", timeout=8000)
    fr, (ox, oy) = guest.evaluate("[window.__fr, window.__in]")
    first = next(n for n, f in enumerate(fr) if f[2] > 0)
    dry = fr[first - 1]
    assert abs(ox - 5) < 0.6 and abs(oy) < 0.01, (ox, oy)
    assert fr[first - 10][0] < dry[0] - 0.3, fr[first - 10:first + 2]  # it was sliding up to the edge
    assert math.hypot(dry[0] - ox, dry[1] - oy) < 0.6, (dry, ox, oy, fr[first - 5:first + 2])
    assert fr[first][2] < 0.1, fr[first:first + 3]  # the splash starts from its beginning
    assert all(f[2] > 0 for f in fr[first:]), fr[first:]  # and then stays in the water


# Fakes the room's pause (a phone away), which rooms.js sets: `window.__pz` on a phone is its AiPelitRooms.paused.
PAUSE = """() => { window.__pz = false;
  Object.defineProperty(AiPelitRooms, 'paused', { get: () => window.__pz, configurable: true }); }"""


@pytest.mark.parametrize("first", ["host", "guest"])
def test_a_paused_round_holds_the_friend_s_seal_where_it_is_drawn(timed_pair, first):
    """While the room is paused the host's world stands and sends nothing; the guest's tracks wait too, so the
    seal sliding round is not guessed on beyond its last state and pulled back when the round goes on: it stands
    where it was drawn, and goes on from there at its speed. The two phones hear the pause a moment apart, in
    either order: a guest that hears it first still gets the host's last states, sent before the host stopped,
    and they go on its tracks only once the round goes on, not ahead of the drawn moment."""
    host, guest, i = timed_pair
    # At 4 units/s a missed 125 ms of rendering alone spans the 0.5-unit limit.
    # Give both phones every frame, including while delayed messages are in flight.
    start = datetime.now(timezone.utc) + timedelta(seconds=1)
    for p in (host, guest):
        p.clock.pause_at(start)

    def advance(ms):
        for elapsed in range(0, ms, 16):
            for phone in (host, guest):
                phone.clock.run_for(min(16, ms - elapsed))

    for p in (host, guest):
        p.evaluate(PAUSE)
    host.evaluate(JITTER)
    guest.evaluate(SAMPLE, i)
    host.evaluate("window.__run = true")
    advance(1500)
    stop_host = lambda: host.evaluate("window.__pz = true")
    stop_guest = lambda: guest.evaluate("window.__pzAt = performance.now() / 1000; window.__pz = true")
    go_host = lambda: host.evaluate("window.__t0 = null; window.__pz = false")  # it slides on from where it stood
    go_guest = lambda: guest.evaluate("window.__goAt = performance.now() / 1000; window.__pz = false")
    order = [(stop_host, stop_guest), (go_host, go_guest)] if first == "host" else [(stop_guest, stop_host), (go_guest, go_host)]
    for a, b in order:
        a()
        advance(250)  # the other phone hears it a quarter of a second later
        b()
        advance(1500)
    guest.evaluate("window.__stop = true")
    host.evaluate("window.__run = false")
    xs, pz_at, go_at = guest.evaluate("[window.__xs, window.__pzAt, window.__goAt]")
    held = [(x, y) for t, x, y in xs if pz_at + 0.02 <= t <= go_at]
    assert len(held) > 30, len(held)
    spread = max(math.hypot(x - held[0][0], y - held[0][1]) for x, y in held)
    assert spread < 0.01, spread  # it stood still all through the pause
    after = [f for f in xs if f[0] > pz_at - 0.3]
    steps = [math.hypot(c - a, d - b) for (_, a, b), (_, c, d) in zip(after, after[1:])]
    assert max(steps) < 0.5, (max(steps), steps)  # and went on with no jump, back or forward
    moved = [f for f in xs if f[0] > go_at + 0.6]
    assert moved and math.hypot(moved[-1][1] - held[-1][0], moved[-1][2] - held[-1][1]) > 1, moved[-1:]


# On the host: its seal, standing at (-2, 0), is mashed back onto the ice 3.5 units on (`saved` rises), as
# teeter() does; under the 8-unit jump, so only the rescue can say it is a jump.
RESCUE = "() => { me.x = 1.5; me.y = 0; me.vx = me.vy = 0; me.saved++; }"


def test_a_rescued_seal_is_drawn_back_on_the_ice_at_once(pair):
    """A wobbling seal mashed back onto the ice is put there, not slid: the guest draws it at its rescued spot
    on the next frame."""
    host, guest, i = pair
    host.evaluate("() => { me.x = -2; me.y = 0; me.vx = me.vy = 0; }")
    guest.wait_for_timeout(700)  # a few states heard there, the track settled
    guest.evaluate(WATCH_JUMP, i)
    guest.wait_for_function("window.__heard > 2", timeout=5000)
    host.evaluate(RESCUE)
    guest.wait_for_function("window.__sw.length >= 1", timeout=5000)
    sw = guest.evaluate("window.__sw")
    era, ax, ay, x, y = sw[0]
    assert abs(ax - 1.5) < 0.01 and abs(ay) < 0.01, sw
    assert abs(x - ax) < 0.01 and abs(y - ay) < 0.01, sw


def test_a_rescue_heard_while_paused_is_drawn_at_once_when_the_round_goes_on(pair):
    """A guest that hears the pause first holds the host's last states until it ends (heldOn()); a rescue among
    them is still a jump then: the first frame after the pause draws the seal at its rescued spot, not gliding
    there from where it stood."""
    host, guest, i = pair
    for p in (host, guest):
        p.evaluate(PAUSE)
    host.evaluate("() => { me.x = -2; me.y = 0; me.vx = me.vy = 0; }")
    guest.wait_for_timeout(700)
    guest.evaluate(SAMPLE, i)
    guest.evaluate("window.__pz = true")
    host.evaluate(RESCUE)
    guest.wait_for_timeout(300)  # the host's states with the rescue come while the guest is paused
    host.evaluate("window.__pz = true")
    guest.wait_for_timeout(700)
    guest.evaluate("window.__goAt = performance.now() / 1000; window.__pz = false")
    host.evaluate("window.__pz = false")
    guest.wait_for_timeout(500)
    guest.evaluate("window.__stop = true")
    xs, go_at = guest.evaluate("[window.__xs, window.__goAt]")
    before = [f for f in xs if f[0] < go_at]
    after = [f for f in xs if f[0] > go_at]
    assert before and abs(before[-1][1] + 2) < 0.01, before[-3:]  # held where it stood during the pause
    assert after and abs(after[0][1] - 1.5) < 0.01 and abs(after[0][2]) < 0.01, after[:5]


def test_after_a_pause_heard_first_the_friend_s_seal_is_drawn_behind_its_newest_state(pair):
    """The host's last states, heard while the guest was already paused, go on the track when the pause ends as
    if they had come when they would have (their stamp plus the lag before the pause), not as early as the held
    clock says. Otherwise for 2 s the track takes the states for quicker than they are and draws the seal ahead
    of the newest one heard, on a guess (0.065 s ahead on average and up to 0.2 s, where it drew 0.05 s behind
    before the pause)."""
    host, guest, i = pair
    for p in (host, guest):
        p.evaluate(PAUSE)
    host.evaluate(JITTER)
    guest.evaluate("""(i) => { window.__dl = []; let newest = null;
      AiPelitRooms.on('message', m => { if (m.t === 's') newest = m.st; });
      const d = window.draw; window.draw = dt => { d(dt); const tr = world.seals[i].tr;
        if (tr && tr.time !== null && newest !== null) window.__dl.push([performance.now() / 1000, newest - tr.time]); }; }""", i)
    host.evaluate("window.__run = true")
    guest.wait_for_timeout(2500)
    guest.evaluate("window.__pzAt = performance.now() / 1000; window.__pz = true")
    guest.wait_for_timeout(250)  # the host hears the pause a quarter of a second later, sending on till then
    host.evaluate("window.__pz = true")
    guest.wait_for_timeout(1500)
    guest.evaluate("window.__goAt = performance.now() / 1000; window.__pz = false")
    guest.wait_for_timeout(250)
    host.evaluate("window.__t0 = null; window.__pz = false")
    guest.wait_for_timeout(2500)
    host.evaluate("window.__run = false")
    dl, pz_at, go_at = guest.evaluate("[window.__dl, window.__pzAt, window.__goAt]")
    pre = [b for t, b in dl if pz_at - 1 <= t < pz_at]  # how far behind the newest state heard it is drawn
    post = [b for t, b in dl if go_at + 1 <= t <= go_at + 2]
    assert len(pre) > 20 and len(post) > 20, (len(pre), len(post))
    assert mean(post) > mean(pre) - 0.05, (mean(pre), mean(post), min(post))


# On the host: its seal goes round a circle of radius 4 at 8 units/s by the real clock while `window.__run` is
# on; while `window.__hold` is on its states wait (a stalled link), and `window.__let()` sends the waiting ones.
STALL = """() => { const mv = window.moveSeal, send = AiPelitRooms.send.bind(AiPelitRooms), q = [];
  window.__hold = false;
  AiPelitRooms.send = (m, to) => { if (window.__hold) q.push([m, to]); else send(m, to); };
  window.__let = () => { for (const [m, to] of q.splice(0)) send(m, to); };
  window.moveSeal = (w, sl, h) => {
    if (sl !== me) return mv(w, sl, h);
    if (!window.__run) { sl.vx = sl.vy = 0; window.__t0 = null; return; }
    const t = performance.now() / 1000;
    if (window.__t0 == null) window.__t0 = t - window.__a / 2;
    window.__a = 2 * (t - window.__t0);
    Object.assign(sl, { x: 4 * Math.cos(window.__a), y: 4 * Math.sin(window.__a), vx: -8 * Math.sin(window.__a),
      vy: 8 * Math.cos(window.__a), face: window.__a + Math.PI / 2 });
  }; }"""
# On a guest: each frame of seal `i`, [real time, x, y drawn, paused, the track's drawn moment], and each state
# heard, [stamp, x, y].
WATCH_EASE = """(i) => { window.__fe = []; window.__sts = []; const d = window.draw;
  AiPelitRooms.on('message', m => { if (m.t === 's') window.__sts.push([m.st, m.sk[i][6], m.sk[i][7]]); });
  window.draw = dt => { const sl = world.seals[i];
    window.__fe.push([performance.now() / 1000, sl.x, sl.y, !!window.__pz, sl.tr ? sl.tr.time : null]); d(dt); }; }"""


@pytest.mark.parametrize("clock", ["chromium", "whole-ms", "frame"], ids=["chromium-clock", "whole-ms-clock", "frame-clock"])
def test_states_landing_after_a_guest_paused_are_eased_in_after_the_pause(pair, clock):
    """The link stalls for 0.6 s, longer than the track guesses past its newest state, so the guest draws the
    seal standing short of where it is; then the guest pauses, the stalled states land and wait (held), and the
    host pauses too. Once the pause ends the drawing eases to the spot the states say (the track's 0.1 s), on at
    most 1.2 times the seal's speed: never the whole gap in one frame. Also on a clock in whole milliseconds
    (Safari's, Firefox's), where the first frame after the pause would read the paused moment again whenever the
    frame takes under a millisecond, as on a quick phone. On this loaded machine a frame mostly takes longer, so
    the frame clock (whole milliseconds, read once at the start of each frame) is that quick phone every time."""
    host, guest, i = pair
    for p in (host, guest):
        p.evaluate(PAUSE)
    if clock == "whole-ms":
        guest.evaluate("""() => { const n = performance.now.bind(performance);
          AiPelitSulava.now = () => Math.floor(n()) / 1000; }""")
    if clock == "frame":
        guest.evaluate("""() => { let f = Math.floor(performance.now()) / 1000;
          const tick = ts => { f = Math.floor(ts) / 1000; requestAnimationFrame(tick); }; requestAnimationFrame(tick);
          AiPelitSulava.now = () => f; }""")
    host.evaluate(STALL)
    host.evaluate("window.__run = true")
    guest.wait_for_timeout(1200)
    guest.evaluate(WATCH_EASE, i)
    guest.wait_for_timeout(300)
    host.evaluate("window.__hold = true")
    guest.wait_for_timeout(600)
    guest.evaluate("window.__pz = true")
    host.evaluate("() => { window.__let(); window.__pz = true; }")  # they land with the guest paused
    guest.wait_for_timeout(500)
    guest.evaluate("window.__pz = false")
    host.evaluate("() => { window.__hold = false; window.__t0 = null; window.__pz = false; }")
    guest.wait_for_timeout(800)
    host.evaluate("window.__run = false")
    fe, sts = guest.evaluate("[window.__fe, window.__sts]")
    sts.sort()

    def truth(t):
        """Where the states put the seal at the host's moment t."""
        for (t0, x0, y0), (t1, x1, y1) in zip(sts, sts[1:]):
            if t0 <= t <= t1 and t1 > t0:
                f = (t - t0) / (t1 - t0)
                return x0 + (x1 - x0) * f, y0 + (y1 - y0) * f
        return None
    first = next(k for k, e in enumerate(fe) if e[3])
    last = max(k for k, e in enumerate(fe) if e[3])
    held = fe[last]
    assert all(math.hypot(e[1] - held[1], e[2] - held[2]) < 0.01 for e in fe[first:last + 1]), fe[first:last + 1]
    want = truth(fe[first][4])
    assert want, (fe[first][4], sts[0][0], sts[-1][0])
    gap = math.hypot(want[0] - held[1], want[1] - held[2])
    assert gap > 1, gap  # the stall left the drawing standing short
    t1 = held[0]
    over = [(round(t - t1, 3), round(math.hypot(x - held[1], y - held[2]), 2)) for t, x, y, *_ in fe[last + 1:last + 7]
            if math.hypot(x - held[1], y - held[2]) > gap * (1 - math.exp(-(t - t1) / 0.1)) + 1.2 * 8 * (t - t1) + 0.3]
    assert not over, (over, gap)
