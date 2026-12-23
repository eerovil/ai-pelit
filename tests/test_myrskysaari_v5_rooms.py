"""Myrskysaari v5 with friends (#696): the host runs the round, each phone moves its own player.

What the design asks of the code: every phone ends on the same result, a hit counts once however
many times it is sent, a reload keeps the health and the magazine, and a phone that is away stops
the round, is played by the computer and gets its player back."""
import json
import shutil

import pytest

from conftest import ROOT
from test_rooms_lib import Relay

URL = "games/myrskysaari/v5/"
# On the host: the computer's players stand far away and think no more; me and the first guest face
# each other 8 m apart in the open.
# Down from the parachute at once.
LAND = "() => { me.chute = false; me.y = groundAt(me.x, me.z); }"
QUIET = """() => { brains = brains.map(() => null); let n = 0;
  world.ps.forEach(k => { if (k.kind === 'cpu') Object.assign(k, { x: 24, z: -14 + n++ * 1.5, y: 0, chute: false, ix: 0, iz: 0, vx: 0, vz: 0 }); }); }"""


@pytest.fixture
def phones(site, browser):
    shutil.copytree(ROOT / "games" / "myrskysaari", site.games / "myrskysaari")
    site.build()
    relay = Relay()
    contexts = []

    def phone(name):
        ctx = browser.new_context(viewport={"width": 360, "height": 740}, is_mobile=True, has_touch=True)
        contexts.append(ctx)
        ctx.add_init_script("localStorage.setItem('ai-pelit:_pelaaja:nimi'," + json.dumps(json.dumps(name)) + ")")
        p = ctx.new_page()
        p.errors = []
        p.on("pageerror", lambda e: p.errors.append(str(e)))
        relay.attach(p)
        p.goto(site.url + URL)
        p.wait_for_function("typeof mode !== 'undefined'")
        return p

    phone.relay = relay
    yield phone
    for c in contexts:
        c.close()


def room(phone, n=2, land=True, rules=0, split=False):
    host = phone("Testi1")
    host.click("#friends")
    host.click("#aipr-create")
    host.wait_for_function("AiPelitRooms.isHost && AiPelitRooms.members.length === 1")
    code = host.evaluate("AiPelitRooms.code")
    pages = [host]
    for i in range(1, n):
        p = phone("Testi" + str(i + 1))
        p.click("#friends")
        p.fill("#aipr-codeIn", code)
        p.click("#aipr-joinBtn")
        p.wait_for_function("AiPelitRooms.inRoom")
        pages.append(p)
    host.wait_for_function(f"AiPelitRooms.members.filter(p => p.on).length === {n}")
    if rules:
        host.click(f"#aipr-extra [data-m='{rules}']")
    if split:
        host.click("#aipr-extra [data-s='1']")
    host.click("#aipr-start")
    for p in pages:
        p.wait_for_function("mode === 'netplay' && me && world && world.ph === 'play'", timeout=20000)
    if land:
        for p in pages:
            p.evaluate(LAND)
        host.wait_for_function("world.ps.every(k => k.kind === 'cpu' || !k.chute)")
    return pages


def his(page):
    """The page's own player, as an expression for the host's page."""
    return f"byId(world, {json.dumps(page.evaluate('AiPelitRooms.me'))})"


def rec(page):
    return f"net.recs.get({json.dumps(page.evaluate('AiPelitRooms.me'))})"


def face(host, guest):
    host.evaluate(QUIET)
    host.evaluate("() => Object.assign(me, { x: 0.6, z: 16, y: 0, yaw: Math.PI / 2, vx: 0, vz: 0 })")
    guest.evaluate("() => Object.assign(me, { x: 0, z: 24, y: 0, yaw: 2, pitch: -0.06, vx: 0, vz: 0 })")
    host.wait_for_function(f"Math.abs({his(guest)}.z - 24) < 0.5")
    guest.wait_for_function("Math.abs(byId(world, AiPelitRooms.hostId).dz - 16) < 0.3")


def test_friends_fill_up_with_the_computer_and_all_end_on_one_result(phones):
    host, g1, g2 = pages = room(phones, 3)
    for p in pages:
        assert p.evaluate("[world.ps.length, world.ps.filter(k => k.kind === 'cpu').length]") == [8, 5]
    assert len({json.dumps(p.evaluate("[world.seed, world.circles]")) for p in pages}) == 1
    host.evaluate(QUIET)
    # A guest's run shows on the host and on the other guest.
    g1.evaluate("() => { me.x = 0; me.z = 22; }")
    for p in (host, g2):
        p.wait_for_function(f"Math.hypot({his(g1)}.dx, {his(g1)}.dz - 22) < 0.5")
    # The host's own player goes out first: the round goes on without it.
    host.evaluate("() => hurt(world, me, 500, null)")
    host.wait_for_function("viewed(world) !== me", timeout=5000)
    g1.wait_for_function("byId(world, AiPelitRooms.hostId).out")
    host.evaluate(f"() => {{ const w = {his(g2)}; world.ps.forEach(k => {{ if (k !== w) hurt(world, k, 500, w); }}); }}")
    for p in pages:
        p.wait_for_function("mode === 'end'", timeout=10000)
    assert g2.locator("#endTitle").inner_text() == "Voitit!"
    assert g1.locator("#endTitle").inner_text() == "Testi3 voitti"
    rows = [p.evaluate("result.rows.map(r => [r.place, r.ko, r.col])") for p in pages]
    assert rows[0] == rows[1] == rows[2]
    assert [r[0] for r in rows[0]] == [1, 2, 3, 4, 5, 6, 7, 8]
    assert host.evaluate("localStorage.getItem('ai-pelit:myrskysaari:voitot')") is None
    for p in pages:
        p.click("#again")
        p.wait_for_function("AiPelitRooms.inRoom && !net")
        assert p.errors == []


def test_eight_phones_leave_no_place_for_the_computer(phones):
    pages = room(phones, 8)
    for p in pages:
        assert p.evaluate("[world.ps.length, world.ps.filter(k => k.kind === 'cpu').length]") == [8, 0]
        assert p.errors == []


def test_a_guests_shots_take_health_once_each_and_a_repeated_message_nothing(phones):
    host, guest = room(phones)
    face(host, guest)
    host.evaluate("() => { me.hp = 100; const h = hostSpot; window.spots = []; hostSpot = (m, f) => { if (m.hits.length) spots.push([m, f]); h(m, f); h(m, f); }; }")
    guest.evaluate("() => { me.yaw = 0; me.mag = 5; me.reload = 0; }")
    guest.wait_for_function("me.reload > 0", timeout=6000)
    guest.evaluate("() => { me.yaw = 2; }")
    guest.wait_for_function("net.hitN > 0 && net.hits.length === 0 && !world.balls.some(b => b.real)")
    n = guest.evaluate("net.hitN")
    assert n >= 3
    assert host.evaluate("[Math.round((100 - me.hp) / DMG * 100) / 100, spots.length > 0]") == [n, True]
    # The same words again later: nothing.
    host.evaluate("() => spots.forEach(([m, f]) => hostSpot(m, f))")
    assert host.evaluate("Math.round((100 - me.hp) / DMG * 100) / 100") == n
    guest.wait_for_function(f"Math.abs(byId(world, AiPelitRooms.hostId).hp - {host.evaluate('me.hp')}) < 0.01")
    assert host.errors == guest.errors == []


def test_bad_words_from_a_phone_do_nothing(phones):
    host, guest = room(phones)
    face(host, guest)
    r = host.evaluate("""([g]) => { const k = byId(world, g), hp = () => world.ps.reduce((n, o) => n + o.hp, 0);
      const p = [k.x, k.y, k.z, 0, 0, 0, 0, 0], say = o => hostSpot(Object.assign({ t: 'p', h: k.own, pid: 'x', s: 1e9 + Math.random(), p, sh: 0, d: [0, 0, 1], hits: [] }, o), g);
      const a = hp(), x = k.x;
      say({ h: k.own - 1, hits: [[1, me.id]] }); say({ p: [NaN, 0, 0, 0, 0, 0, 0, 0], hits: [[1, me.id]] }); say({ hits: [[1, 'nobody'], [2, g], ['3', me.id]] });
      const same = hp() === a && k.x === x;
      // More hits than a blaster can fire: no more than a magazine and a little.
      me.hp = 1000; say({ hits: Array.from({ length: 200 }, (_, i) => [10 + i, me.id]) });
      const some = 1000 - me.hp;
      // Hits still coming from a player who is out: nothing, and no knock-out for it.
      const rec = net.recs.get(g); rec.bud = HIT_CAP; me.hp = 5; hurt(world, k, 1e6, null);
      say({ hits: [[1000, me.id]] });
      return [some > 0, same, some / DMG <= HIT_CAP, k.out, rec.done === 1000, me.hp, me.out, k.ko]; }""", [guest.evaluate("AiPelitRooms.me")])
    assert r == [True, True, True, True, True, 5, False, 0]
    assert host.errors == []


def test_a_reload_keeps_the_health_the_place_and_the_magazine(phones):
    host, guest = room(phones)
    face(host, guest)
    host.evaluate(f"() => hurt(world, {his(guest)}, 30, null)")
    guest.evaluate("() => { me.mag = 3; me.idle = -1e9; }")
    host.wait_for_function(f"{his(guest)}.mag === 3")
    k = his(guest)
    guest.reload()
    guest.wait_for_function("mode === 'netplay' && me && net.h >= 0", timeout=20000)
    hp, mag = guest.evaluate("[me.hp, me.mag]")
    assert abs(hp - 70) < 0.01 and mag == 3
    assert guest.evaluate("Math.hypot(me.x, me.z - 24) < 1")
    # Its new page's hits count from one again.
    host.wait_for_function(f"!{rec(guest)}.hand")
    host.evaluate("() => { me.hp = 100; }")
    guest.evaluate("() => { net.hits.push([++net.hitN, AiPelitRooms.hostId]); }")
    host.wait_for_function("me.hp < 100", timeout=5000)
    assert not host.evaluate(f"{k}.out")
    assert host.errors == []


def test_away_waits_then_the_computer_plays_and_gives_the_player_back(phones):
    host, guest = room(phones)
    face(host, guest)
    host.evaluate("() => { world.ps.forEach(k => { k.hp = 1e5; }); }")
    k, r = his(guest), rec(guest)
    phones.relay.drop(guest)
    host.wait_for_function("AiPelitRooms.paused && AiPelitRooms.waiting.length === 1", timeout=10000)
    rt, hp = host.evaluate("[world.rt, me.hp]")
    host.wait_for_timeout(600)
    assert host.evaluate("[world.rt, me.hp]") == [rt, hp]
    # Hits the phone never got through belong to the time before the computer took over.
    guest.evaluate("() => { net.hits.push([++net.hitN, AiPelitRooms.hostId]); }")
    host.click("#aipr-goOn")
    host.wait_for_function(f"{r}.drive && !AiPelitRooms.paused && world.rt > {rt} + 0.5")
    phones.relay.back(guest)
    host.wait_for_function(f"!{r}.drive && !{r}.hand", timeout=20000)
    guest.wait_for_function("net.h >= 0 && !net.cpuMine && net.hits.length === 0 && mode === 'netplay'")
    # Its own finger moves it again, and its later hits count.
    guest.evaluate("() => { me.x = 0; me.z = 22; }")
    host.wait_for_function(f"Math.hypot({k}.x, {k}.z - 22) < 1")
    n = guest.evaluate("() => { net.hits.push([++net.hitN, AiPelitRooms.hostId]); return net.hitN; }")
    host.wait_for_function(f"{r}.done >= {n}")
    host.evaluate(f"() => world.ps.forEach(o => {{ if (o !== {k}) hurt(world, o, 1e6, null); }})")
    guest.wait_for_function("mode === 'end' && result.won && result.helped", timeout=10000)
    assert host.errors == guest.errors == []


def test_a_guest_back_after_the_end_gets_the_result(phones):
    host, guest = room(phones)
    host.evaluate(QUIET)
    phones.relay.drop(guest)
    host.wait_for_function("AiPelitRooms.paused", timeout=10000)
    host.click("#aipr-goOn")
    host.wait_for_function("!AiPelitRooms.paused")
    host.evaluate("() => world.ps.forEach(o => { if (o !== me) hurt(world, o, 500, me); })")
    host.wait_for_function("mode === 'end'")
    phones.relay.back(guest)
    guest.wait_for_function("mode === 'end' && result.winnerName === 'Testi1'", timeout=20000)
    assert guest.errors == []
