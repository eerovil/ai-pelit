"""Koiran ulkoilutus v1 with friends (#886): one holds the leashes, the others are the dogs."""
import json
import shutil

import pytest

from conftest import ROOT
from test_rooms_lib import Relay

URL = "games/koiralenkki/v2/"
TOUCH = """([t, id, x, y]) => document.getElementById('c').dispatchEvent(new PointerEvent(t,
  { pointerId: id, clientX: x, clientY: y, bubbles: true, pointerType: 'touch' }))"""
PRESS = """() => { const b = button(), f = t => document.getElementById('c').dispatchEvent(new PointerEvent(t,
  { pointerId: 5, clientX: b.x, clientY: b.y, bubbles: true, pointerType: 'touch' })); f('pointerdown'); f('pointerup'); }"""
# On the host: the computer's figures stand, and nothing is there to sniff or meet.
QUIET = """() => { walkerThink = () => {}; dogThink = () => {}; for (const o of figures(world)) if (o.cpu) o.ix = o.iy = 0;
  world.smells.forEach(s => { s.done = true; }); world.squirrels.forEach(s => { s.by = 9; }); world.passers = [];
  world.roads.forEach(q => { q.cars = []; }); world.bikes = []; world.hogs.forEach(h => { h.done = true; }); world.choc.forEach(h => { h.done = 2; }); }"""
# What the dangers have cost, the same on every phone.
DANGERS = "[world.hearts, world.dogs.map(d => [d.id, dogPoints(d), d.bad]), world.choc.map(h => h.done), world.hogs.map(h => h.done)]"
HOME = "() => { world.walker.y = world.len - 0.01; world.walker.vy = 2; world.walker.down = 0; step(world, 0.05); }"


@pytest.fixture
def phones(site, browser):
    shutil.copytree(ROOT / "games" / "koiralenkki", site.games / "koiralenkki")
    site.build()
    relay = Relay()
    contexts = []

    def phone(name, width=360, height=740):
        ctx = browser.new_context(viewport={"width": width, "height": height}, is_mobile=True, has_touch=True)
        contexts.append(ctx)
        ctx.add_init_script("localStorage.setItem('ai-pelit:_pelaaja:nimi'," + json.dumps(json.dumps(name)) + ")")
        p = ctx.new_page()
        p.errors = []
        p.on("pageerror", lambda e: p.errors.append(str(e)))
        relay.attach(p)
        p.goto(site.url + URL)
        p.wait_for_function("typeof mode !== 'undefined' && (V3 || no3d)", timeout=20000)
        return p

    phone.relay = relay
    yield phone
    for c in contexts:
        c.close()


def join(phone, name, code):
    p = phone(name)
    p.click("#friends")
    p.fill("#aipr-codeIn", code)
    p.click("#aipr-joinBtn")
    p.wait_for_function("AiPelitRooms.inRoom")
    return p


def room(phone, n=2):
    host = phone("Testi1")
    host.click("#friends")
    host.evaluate("AiPelitRooms.create()")
    host.wait_for_function("AiPelitRooms.isHost && AiPelitRooms.members.length === 1")
    code = host.evaluate("AiPelitRooms.code")
    pages = [host] + [join(phone, f"Testi{i + 1}", code) for i in range(1, n)]
    host.wait_for_function(f"AiPelitRooms.members.filter(p => p.on).length === {n}")
    return pages


def start(pages):
    pages[0].wait_for_function("document.getElementById('aipr-start') && !document.getElementById('aipr-start').disabled")
    pages[0].click("#aipr-start")
    for p in pages:
        p.wait_for_function("mode === 'netplay' && me && world && world.ph === 'play'", timeout=20000)


def his(page):
    """The page's own figure, as an expression for any page."""
    return f"figures(world).find(o => o.id === {json.dumps(page.evaluate('AiPelitRooms.me'))})"


def walkers(pages):
    return [p.evaluate("me === world.walker") for p in pages]


def ended(pages):
    for p in pages:
        p.wait_for_function("mode === 'end'", timeout=10000)


# ---- A6 ----
@pytest.mark.parametrize("n", [2, 3, 6])
def test_friends_are_the_dogs_and_the_next_walk_has_another_walker(phones, n):
    pages = host, g1, *_ = room(phones, n)
    assert "Taluttaa: Testi1" in g1.locator("#klk-room").inner_text()
    assert host.locator("#klk-room button").count() == 4
    start(pages)
    # At least two dogs: the computer's when friends are few.
    assert host.evaluate("[world.dogs.length, world.dogs.filter(d => d.cpu === 1).length]") == [max(2, n - 1), 1 if n == 2 else 0]
    assert walkers(pages) == [True] + [False] * (n - 1)
    assert len({p.evaluate("JSON.stringify([world.seed, world.posts])") for p in pages}) == 1
    host.evaluate(QUIET)
    # A guest's dog runs by its own finger, on every phone.
    x = host.evaluate(his(g1) + ".x")
    g1.evaluate(TOUCH, ["pointerdown", 7, 200, 560])
    g1.evaluate(TOUCH, ["pointermove", 7, 120, 560])
    for p in pages:
        p.wait_for_function(f"{his(g1)}.x < {x} - 1.2", timeout=6000)
    # Its button dashes, and is a dog's button.
    host.evaluate(f"() => {{ window.dashes = 0; const d = {his(g1)}; let was = 0; const f = step; step = (w, dt) => {{ f(w, dt); if (d.dash > 0 && !was) dashes++; was = d.dash > 0; }}; }}")
    g1.evaluate(PRESS)
    host.wait_for_function("dashes === 1", timeout=5000)
    g1.evaluate(TOUCH, ["pointerup", 7, 120, 560])
    host.wait_for_function(f"{his(g1)}.dash === 0")
    host.evaluate(f"() => {{ {his(g1)}.pts = 9; }}")
    host.evaluate(HOME)
    ended(pages)
    rows = [p.evaluate("result.rows.map(o => [o.pts, o.total, o.walker, o.top])") for p in pages]
    assert all(r == rows[0] for r in rows) and [9, 9, False, True] in rows[0]
    assert host.evaluate("dashes") == 1
    assert "Testi2" in host.locator("#endNote").inner_text() and "sinä" in g1.locator("#endNote").inner_text()
    # Nothing of the walk alone is touched.
    assert all(p.evaluate("['auki', 'tahdet', 'ennatys', 'kesken2'].every(k => localStorage.getItem('ai-pelit:koiralenkki:' + k) === null)") for p in pages)
    for p in pages[1:] + [host]:
        p.click("#again")
    start(pages)
    assert walkers(pages) == [False, True] + [False] * (n - 2)
    assert all(p.errors == [] for p in pages)


def test_a_guest_walker_holds_braces_and_gets_the_points(phones):
    pages = host, g1 = room(phones, 2)
    host.evaluate("() => { useHist({ code: AiPelitRooms.code, n: 1, by: { [AiPelitRooms.me]: [1, 1, 4] } }); }")
    start(pages)
    assert walkers(pages) == [False, True]
    host.evaluate(QUIET)
    b = g1.evaluate("button()")
    g1.evaluate(TOUCH, ["pointerdown", 4, b["x"], b["y"]])
    host.wait_for_function("world.walker.hold && world.dogs[0].leash < 2", timeout=5000)
    g1.evaluate(TOUCH, ["pointerdown", 7, 120, 560])
    g1.evaluate(TOUCH, ["pointermove", 7, 120, 490])
    y = host.evaluate("world.walker.y")
    host.wait_for_function(f"world.walker.y > {y} + 2", timeout=6000)
    # Where the guest sees itself is where the host has it.
    assert abs(g1.evaluate("world.walker.y") - host.evaluate("world.walker.y")) < 1
    hearts = host.evaluate("world.hearts")
    host.evaluate(HOME)
    ended(pages)
    assert host.evaluate("result.rows.map(o => [o.name, o.pts, o.total])")[0] == ["Testi2", 5 + 2 * hearts, 5 + 2 * hearts]
    assert host.evaluate("result.rows.find(o => o.me).total") == 4
    assert host.errors == g1.errors == []


def test_old_repeated_and_foreign_messages_change_nothing(phones):
    pages = host, g1 = room(phones, 2)
    start(pages)
    host.evaluate(QUIET)
    g1.evaluate("() => { window.realSend = RM.send; RM.send = () => {}; }")
    got = host.evaluate("""() => { const id = world.dogs[0].id, r = net.recs.get(id), out = [];
      const m = (q, p, x, more) => Object.assign({ t: 'i', round: net.round, pid: 'uusi', q, st: 1, x, y: 0, h: 0, p, o: '' }, more);
      hostInput(m(5, 3, 1), id); out.push(r.x, r.want);          // a page just opened: its old presses are no dash
      hostInput(m(6, 4, 1), id); out.push(r.want > 0); r.want = 0;
      hostInput(m(6, 5, -1), id); hostInput(m(4, 6, -1), id); out.push(r.x, r.want);   // told again, and late
      hostInput(m(7, 4, 'x'), id); out.push(r.x, r.want);
      hostInput(m(9, 9, 1), 'joku'); return out; }""")
    assert got == [1, 0, True, 1, 0, 0, 0]
    # A picture of another round, or an older one, is dropped.
    g1.wait_for_function("net.lastSeq > 0")
    assert g1.evaluate("""() => { const m = JSON.parse(JSON.stringify(net.last)), s = net.lastSeq; m.seq = s - 1; m.w.tt = 70; guestState(m, RM.hostId); return [world.t < 60, net.lastSeq === s]; }""") == [True, True]
    # The end told twice counts once.
    g1.evaluate("() => { RM.send = realSend; window.shown = 0; const f = showEnd; showEnd = () => { shown++; f(); }; }")
    host.evaluate(HOME)
    ended(pages)
    g1.evaluate("() => netEnd(lastEnd)")
    assert g1.evaluate("[shown, hist.n]") == [1, 1]
    assert host.errors == g1.errors == []


# ---- A7 ----
def test_a_guest_that_reloads_gets_its_dog_back(phones):
    pages = host, g1, g2 = room(phones, 3)
    start(pages)
    host.evaluate(QUIET)
    host.evaluate(f"() => {{ {his(g1)}.pts = 6; world.choc[0].done = 0; world.choc[1].done = 1; hurt(world, {his(g1)}, 'siili'); }}")
    g1.reload()
    g1.wait_for_function("mode === 'netplay' && me && !AiPelitRooms.paused && me.pts === 6", timeout=20000)
    assert [p.evaluate(DANGERS) for p in (g1, g2)] == [host.evaluate(DANGERS)] * 2
    assert g1.evaluate("[world.max - world.hearts, dogPoints(me), world.choc[0].done, world.choc[1].done]") == [1, 9, 0, 1]
    host.wait_for_function("!AiPelitRooms.paused")
    x = host.evaluate(his(g1) + ".x")
    g1.evaluate(TOUCH, ["pointerdown", 7, 200, 560])
    g1.evaluate(TOUCH, ["pointermove", 7, 120, 560])
    host.wait_for_function(f"{his(g1)}.x < {x} - 1", timeout=6000)
    assert host.errors == g1.errors == []


def test_a_phone_that_leaves_is_played_by_the_computer(phones):
    pages = host, g1, g2 = room(phones, 3)
    start(pages)
    gone = his(g1)
    t = host.evaluate("world.t")
    g1.evaluate("AiPelitRooms.leave()")
    host.wait_for_function(f"{gone}.cpu === 2", timeout=10000)
    host.wait_for_function(f"!AiPelitRooms.paused && world.t > {t} + 2", timeout=10000)
    assert g1.evaluate("mode") == "menu"
    assert host.errors == g1.errors == g2.errors == []


def test_the_walk_goes_on_when_its_host_leaves(phones):
    phones.relay.lead = True
    pages = host, g1, g2 = room(phones, 3)
    start(pages)
    host.evaluate(QUIET)
    host.evaluate(f"() => {{ {his(g2)}.pts = 5; world.walker.falls = 1; world.choc[0].done = 1; world.choc[1].done = 0; hurt(world, {his(g2)}, 'suklaa'); }}")
    # A hurt dog costs everyone's heart and is its player's mischief, the same on every phone.
    for p in (host, g1, g2):
        p.wait_for_function(f"{his(g2)}.pts === 5 && dogPoints({his(g2)}) === 8 && world.walker.falls === 1 && world.hearts === world.max - 1")
    seed, t, old = g1.evaluate("world.seed"), g1.evaluate("world.t"), his(host)
    host.evaluate("AiPelitRooms.leave()")
    g1.wait_for_function("AiPelitRooms.isHost && !AiPelitRooms.paused", timeout=15000)
    # The same walk, the leaver's walker now the computer's.
    g1.wait_for_function(f"world.t > {t} + 2 && {old}.cpu === 2", timeout=10000)
    assert g1.evaluate(f"[world.seed, mode, {his(g2)}.pts, world.walker.falls >= 1, world.hearts < world.max, dogPoints({his(g2)}) >= 8]") == [seed, "netplay", 5, True, True, True]
    # The eaten chocolate stays eaten, on both phones.
    for p in (g1, g2):
        assert p.evaluate("world.choc[0].done") == 1
    g1.evaluate(QUIET)
    x = g1.evaluate(his(g2) + ".x")
    g2.evaluate(TOUCH, ["pointerdown", 7, 200, 560])
    g2.evaluate(TOUCH, ["pointermove", 7, 120, 560])
    g1.wait_for_function(f"{his(g2)}.x < {x} - 1", timeout=6000)
    g1.evaluate(HOME)
    ended([g1, g2])
    assert g1.evaluate("result.rows") != [] and g1.evaluate("result.rows.map(o => o.pts)") == g2.evaluate("result.rows.map(o => o.pts)")
    assert g1.errors == g2.errors == []


def test_the_crown_moves_mid_walk_and_the_old_host_plays_on(phones):
    phones.relay.lead = True
    pages = host, g1 = room(phones, 2)
    start(pages)
    host.evaluate(QUIET)
    host.evaluate(f"() => {{ {his(g1)}.pts = 4; }}")
    g1.wait_for_function("me.pts === 4")
    phones.relay.crown(g1)
    g1.wait_for_function("AiPelitRooms.isHost && !AiPelitRooms.paused && net.recs.size === 1", timeout=15000)
    g1.evaluate(QUIET)
    host.wait_for_function("!AiPelitRooms.isHost && mode === 'netplay' && me === world.walker && net.mine === me && !AiPelitRooms.paused")
    y = g1.evaluate("world.walker.y")
    host.evaluate(TOUCH, ["pointerdown", 7, 120, 560])
    host.evaluate(TOUCH, ["pointermove", 7, 120, 490])
    g1.wait_for_function(f"world.walker.y > {y} + 1.5", timeout=6000)
    g1.evaluate(HOME)
    ended(pages)
    assert host.evaluate("result.rows.map(o => o.pts)") == g1.evaluate("result.rows.map(o => o.pts)")
    assert host.errors == g1.errors == []


def test_one_who_comes_late_watches_and_plays_the_next(phones):
    pages = host, g1 = room(phones, 2)
    start(pages)
    host.evaluate(QUIET)
    late = join(phones, "Testi3", host.evaluate("AiPelitRooms.code"))
    late.wait_for_function("RM.watching && mode === 'netplay' && world", timeout=15000)
    before = host.evaluate("packWalk(world).who")
    late.evaluate(PRESS)
    late.wait_for_timeout(400)
    assert host.evaluate("packWalk(world).who") == before and not host.evaluate("AiPelitRooms.paused")
    host.evaluate(HOME)
    ended(pages)
    late.wait_for_function("typeof mode !== 'undefined' && window.AiPelitRooms && !AiPelitRooms.watching && AiPelitRooms.inRoom", timeout=12000)
    for p in (g1, host):
        p.click("#again")
    start([host, g1, late])
    assert walkers([host, g1, late]).count(True) == 1
    assert host.errors == g1.errors == late.errors == []


def test_everyone_waits_while_a_phone_is_away(phones):
    pages = host, g1, g2 = room(phones, 3)
    start(pages)
    phones.relay.drop(g1)
    host.wait_for_function("AiPelitRooms.paused", timeout=10000)
    t = host.evaluate("world.t")
    host.wait_for_timeout(800)
    assert host.evaluate("world.t") == t
    phones.relay.back(g1)
    host.wait_for_function(f"!AiPelitRooms.paused && world.t > {t}", timeout=15000)
    assert host.errors == g1.errors == g2.errors == []
