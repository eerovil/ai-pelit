"""Hiihto v13 (#480): a friend's skier glides along the trail on the other phones' screens, drawn from lib/sulava-1
between the spots their phone sends, instead of being carried on at their last speed between messages (v12). The
places and the end use the newest spot heard; only the drawing lags."""

import json
from statistics import mean, pstdev

from conftest import ROOT
from test_rooms_lib import Relay

URL = "games/hiihto/v20/"

# A phone network: each message leaves 0-90 ms late, in order, as on a busy mobile connection.
JITTER = """() => { const send = AiPelitRooms.send.bind(AiPelitRooms); let free = 0, seed = 3;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  AiPelitRooms.send = (m, to) => { const now = performance.now(), at = Math.max(free, now + rnd() * 90); free = at;
    setTimeout(() => send(m, to), at - now); }; }"""
# The phone's own skier goes straight on at 6 m/s while `window.__run` is on, and stands still while it is off;
# no grannies or skaters on the trail to get in the way.
STRAIGHT = """() => { const ph = window.physics; window.__run = false; window.world = () => { npcs = []; };
  window.physics = (p, dt) => { if (p !== P) return ph(p, dt); p.v = window.__run ? 6 : 0; p.z += p.v * dt; }; }"""
# Records, each time the screen is drawn, where skier `i` is drawn along the trail and the moment their track drew
# (on the sender's clock), and each spot the track was given, so a stall of the test machine can be told from a jerk.
# #651: v13-v15 told them apart by whether any message had arrived in the last 0.3 s, which failed on a loaded host
# (load 40-65). The track stops a skier 0.25 s past the newest spot it has (lib/sulava-1, `extra`), so a spot heard
# within 0.3 s does not mean one was there to glide to; and on a third phone the host's rows come ten times a second
# whether or not the friend's spot has reached the host. A loaded sender's own spots stand still too: the game moves
# its skier at most 0.05 s a frame, so a 200 ms stall there moves them 0.3 m on a clock that went on 0.2 s.
SAMPLE = """(i) => { window.__zs = []; window.__sp = []; const k = net.skiers[i], tr = k.tr; let top = -Infinity, n = 0;
  const push = tr.push, snap = tr.snap;
  // A push the track takes as a restart (a jump, a clock gone back) leaves it one spot: a new segment, like a snap.
  tr.push = (t, v, a) => { const r = push(t, v, a); if (tr.size() === 1) { n++; top = t; } else top = Math.max(top, t);
    window.__sp.push([n, t, v.z]); return r; };
  tr.snap = (t, v, a) => { window.__sp.push([++n, t, v.z]); top = t; return snap(t, v, a); };
  const d = window.draw;
  window.draw = () => { const f = [performance.now() / 1000, k.z, tr.time, top, n]; window.__last = f;
    if (window.__zs.length < 700) window.__zs.push(f); d(); }; }"""


def phones(site, browser, names=("Testi A", "Testi B")):
    """Phones in a room, each waxed, the race running."""
    site.build(ROOT / "games")
    relay, pages = Relay(), []
    for name in names:
        ctx = browser.new_context(viewport={"width": 360, "height": 740}, is_mobile=True, has_touch=True,
                                  service_workers="block")
        ctx.add_init_script(f"localStorage.setItem('ai-pelit:_pelaaja:nimi', {json.dumps(json.dumps(name))})")
        page = ctx.new_page()
        page.errors = []
        page.on("pageerror", lambda e, page=page: page.errors.append(str(e)))
        relay.attach(page)
        page.goto(site.url + URL)
        page.wait_for_function("typeof course === 'object' && ui.wax.length === 4")
        page.evaluate("AiPelitRooms.open()")
        pages.append(page)
    host, guests = pages[0], pages[1:]
    host.evaluate("AiPelitRooms.create()")
    host.wait_for_function("AiPelitRooms.isHost && AiPelitRooms.members.length === 1")
    for g in guests:
        g.fill("#aipr-codeIn", host.evaluate("AiPelitRooms.code"))
        g.click("#aipr-joinBtn")
        g.wait_for_function("AiPelitRooms.inRoom")
    host.wait_for_function(f"AiPelitRooms.members.filter(m => m.on).length === {len(pages)}")
    host.click("#aipr-start")
    for p in pages:
        p.wait_for_function("net && net.cfg && mode === 'wax'", timeout=10000)
        p.evaluate("chooseWax(bestWax(course.weather.T))")
    for p in pages:
        p.wait_for_function("mode === 'race'", timeout=15000)
        p.evaluate(STRAIGHT)
    host.relay = relay
    return pages


def index(page):
    return page.evaluate("net.skiers.findIndex(k => k.kind === 'me')")


def spot_at(spots, n, p):
    """Where the spots the track had since its restart `n` put the skier at moment p on the sender's clock."""
    seg = [(t, z) for m, t, z in spots if m == n]
    for (t0, z0), (t1, z1) in zip(seg, seg[1:]):
        if t0 < t1 and t0 <= p <= t1:
            return z0 + (z1 - z0) * (p - t0) / (t1 - t0)
    return None


def glides(page):
    """The speed over each two drawn frames while the friend skied: always forward and about the same, wherever the
    track had their spots past the moments it drew and those spots went on (#651)."""
    zs, got = page.evaluate("[window.__zs, window.__sp]")
    spots = []
    for n, t, z in got:  # as the track keeps them: rising stamps since each restart
        if t is not None and (not spots or spots[-1][0] != n or t > spots[-1][1]):
            spots.append((n, t, z))
    pairs = [(f0, f2, abs(f2[1] - f0[1]) / (f2[0] - f0[0])) for f0, f2 in zip(zs, zs[2:]) if f2[0] > f0[0]]
    moving = [i for i, (*_, v) in enumerate(pairs) if v > 0.01]
    assert len(moving) > 60, len(moving)
    middle = pairs[moving[0] + 8:moving[-1] - 8]

    # Frames drawn past the newest spot: it was late (the test machine), and the track carried the skier on a guess,
    # then stops them. When the next spot shows the guess was off, the difference is drawn away over about 0.1 s.
    guessed = [t for t, _, p, top, _ in zs if p is None or p > top]

    def fed(f0, f2):
        """The track had a spot past both drawn moments and had not guessed in the last 0.3 s, and the friend's own
        spots went on at their speed between them."""
        (t0, _, p0, top0, n0), (t2, _, p2, top2, n2) = f0, f2
        if p0 is None or p2 is None or n0 != n2 or p2 <= p0 or p0 > top0 or p2 > top2:
            return False
        if any(t0 - 0.3 <= t <= t2 for t in guessed):
            return False
        z0, z2 = spot_at(spots, n0, p0), spot_at(spots, n0, p2)
        # The friend's own spots moved about 6 m/s on their clock: a loaded sender's do not, as its game moves at most
        # 0.05 s a frame.
        return z0 is not None and z2 is not None and 4.5 < (z2 - z0) / (p2 - p0) < 7.5
    kept = [v for f0, f2, v in middle if fed(f0, f2)]
    shown = [(round(v, 2), fed(f0, f2)) for f0, f2, v in middle]
    # At load 56 the track was past the newest spot for 42% of a third phone's frames (one run of 200 frames, before
    # the run was made 600). With the test's own pages stopped for up to 0.2 s each 0.1-0.5 s, far past any load
    # seen, 45-52 of 575 were left; with stops of up to 0.1 s every check passed. A sender held under 15 frames a
    # second the whole run gives no spots at 6 m/s to judge by, and fails here rather than passing on nothing.
    assert len(kept) > 40, (len(kept), len(middle), shown)
    assert min(kept) > 1.5, shown
    m, sd = mean(kept), pstdev(kept)
    assert sd < 0.25 * m, (sd, m, shown)
    assert max(kept) < 2 * m, (max(kept), m, shown)


def ski_and_watch(host, run, watch, others):
    me = index(run)
    run.evaluate(JITTER)
    watch.evaluate(SAMPLE, me)
    if run is not host and watch is not host:
        host.evaluate(SAMPLE, me)  # the host's drawn spots, for its check below
    if run is not host:
        # Between frames the host keeps the friend's newest spot (ahead of where it last drew them, as they ski on),
        # and each of their spots is drawn a moment back on their clock.
        # v14 (#570): the check is the newest spot itself, the one the friend's last message brought. v13 asked
        # for it to be 0.15 m ahead of the drawn one nine times in ten, which a late message (the track then
        # carries the drawing on up to it, or a little past) failed on this host about one run in three, from
        # v13's own merge on.
        host.evaluate("""(me) => { const k = net.skiers[me]; window.__rule = []; window.__back = []; let heard = null;
          // The moment drawn as the spot arrives: the last frame's, gone on since then (tr.time is set only by a frame).
          AiPelitRooms.on('message', (m, from) => { if (m.t === 'p' && from === k.id) { heard = m.s[0];
            const now = performance.now() / 1000, f = window.__last;
            if (f && f[2] !== null) window.__back.push([m.st - (f[2] + now - f[0]), now - m.st]); } });
          setInterval(() => { if (window.__zs.length && heard !== null) window.__rule.push([k.z, window.__zs[window.__zs.length - 1][1], heard]); }, 37); }""", me)
    z0 = run.evaluate("P.z")
    run.evaluate("window.__run = true")
    # #651: 600 frames (v13-v15: 200), so enough of them are left to judge on a loaded test machine.
    watch.wait_for_function("window.__zs.length >= 600", timeout=120000)
    run.evaluate("window.__run = false")
    assert run.evaluate("P.z") > z0 + 8  # it really skied
    glides(watch)
    if run is not host:
        rule, back = host.evaluate("[window.__rule, window.__back]")
        moving = [(kept, drawn, heard) for kept, drawn, heard in rule if drawn > z0 + 2 and kept < z0 + 12]
        assert len(moving) > 30, rule
        assert all(kept == heard for kept, _, heard in moving), moving  # the newest spot, not the drawn one
        assert sum(kept != drawn for kept, drawn, _ in moving) > 0.5 * len(moving), moving  # and the drawing lags
        # Drawn at least 30 ms back: each spot, as it arrives, is ahead of the moment drawn. #651: of the spots that
        # came no later than the phone network above makes them (90 ms past the quickest); one held up longer by a
        # loaded test machine can arrive after the drawing passed its moment.
        quick = min(lag for _, lag in back)
        on_time = [b for b, lag in back[5:] if lag - quick <= 0.09]
        assert len(on_time) > 15 and all(b > 0.03 for b in on_time), back
    errors = [e for p in (host, *others) for e in p.errors]
    assert not errors, errors


def test_a_friend_skiing_glides_on_the_host(site, browser):
    host, guest = phones(site, browser)
    ski_and_watch(host, guest, host, others=[guest])


def test_the_host_skiing_glides_on_a_guest(site, browser):
    host, guest = phones(site, browser)
    ski_and_watch(host, host, guest, others=[guest])


def test_a_friend_skiing_glides_on_a_third_phone_too(site, browser):
    """The host sends a friend's spots on as they came, with the friend's own clock, so a third phone draws them
    as smoothly (v12 sent where its own guess had carried them)."""
    host, aino, ville = phones(site, browser, names=("Testi A", "Testi B", "Testi C"))
    host.evaluate(JITTER)
    ski_and_watch(host, aino, ville, others=[aino, ville])


# On a phone: each time a message changes whose clock skier `i`'s spot carries (the computer took over a friend, or
# gave them back), the spot it brought and where the next frame drew them.
SWITCH = """(i) => { window.__sw = []; const k = net.skiers[i]; let src = k.src, want = null; const d = window.draw;
  AiPelitRooms.on('message', m => { if (m.t !== 's' || k.src === src) return; src = k.src; want = [src, m.sk[i][0]]; });
  window.draw = () => { d(); if (want) { window.__sw.push([...want, k.z]); want = null; } }; }"""


def test_a_friend_taken_over_by_the_computer_and_given_back_is_drawn_where_the_host_says(site, browser):
    """A friend's phone drops mid-race: the host's computer skis for them, so the rows carry the host's clock and no
    longer the friend's; when the phone is back, the friend's again. A third phone starts the track again at each
    change, drawing the row's spot from the next frame, not a guess from the other clock."""
    host, aino, ville = phones(site, browser, names=("Testi A", "Testi B", "Testi C"))
    me = index(aino)
    aino.evaluate("window.__run = true")
    ville.wait_for_function(f"net.skiers[{me}].src === 'f' && net.skiers[{me}].z > 4", timeout=5000)
    ville.evaluate(SWITCH, me)
    host.relay.drop(aino)
    host.wait_for_selector("#aipr-goOn", state="visible", timeout=10000)
    host.click("#aipr-goOn")
    host.wait_for_function(f"net.skiers[{me}].kind === 'cpu'")
    ville.wait_for_function("window.__sw.some(s => s[0] === 'h')", timeout=5000)
    host.relay.back(aino)
    host.wait_for_function(f"net.skiers[{me}].kind === 'net' && net.skiers[{me}].ts !== null", timeout=20000)
    ville.wait_for_function("window.__sw.some(s => s[0] === 'f')", timeout=5000)
    sw = ville.evaluate("window.__sw")
    assert [s[0] for s in sw][:2] == ["h", "f"], sw
    assert all(abs(drawn - said) < 0.01 for _, said, drawn in sw), sw
    errors = [e for p in (host, aino, ville) for e in p.errors]
    assert not errors, errors


def test_the_place_on_screen_goes_by_the_newest_spot_not_the_drawn_one(site, browser):
    """While a frame draws a friend a moment back, "sija" and the waiting list still count them where their phone last
    said, like the end does: a friend who has just passed you is ahead at once."""
    host, guest = phones(site, browser)
    me = index(guest)
    host.evaluate("""(i) => { window.__pl = []; const d = window.draw, k = net.skiers[i];
      window.draw = () => { const own = synced(meK()).z; window.__pl.push([k.z, k.zNew ?? k.z, own, livePlace(),
        standings()[0].id === k.id]); d(); };
      // v15 (#583): a frame also right as each spot arrives, after the game took it in, drawn as frame() draws. The drawing is still where
      // it was, behind the spot just heard; with frames alone that moment lasts 50-80 ms, and a stall of a loaded
      // test machine (94 ms seen on main) could skip every frame in it.
      // #651: then the host stands 5 cm ahead of the spot just heard, so the next spot passes them while the drawing
      // is still behind, every 0.1 s. v14 (#570) stood the host still 1 m on, one chance a run, which a late spot on
      // a loaded test machine (the drawing caught up with the newest spot and stopped there) could take away.
      AiPelitRooms.on('message', m => { if (m && m.t === 'p') { const kept = asDrawn(); window.draw(); putBack(kept);
        if (k.z < 6) P.z = k.z + 0.05; } }); }""", me)
    guest.evaluate("window.__run = true")
    host.wait_for_function(f"net.skiers[{me}].z > 6", timeout=10000)
    guest.evaluate("window.__run = false")
    pl = host.evaluate("window.__pl")
    split = [p for p in pl if p[0] <= p[2] < p[1]]  # drawn behind the host, but heard ahead of them
    assert split, pl[:40]
    for drawn, heard, own, place, first in pl:
        ahead = heard > own
        assert place == (2 if ahead else 1), (drawn, heard, own, place)
        if ahead:
            assert first, (drawn, heard, own)
    assert not host.errors + guest.errors
