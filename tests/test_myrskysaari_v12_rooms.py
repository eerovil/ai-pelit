"""Myrskysaari v6 with friends (#696): the host runs the round, each phone moves its own player.

What the design asks of the code: every phone ends on the same result, a hit counts once however
many times it is sent, a reload keeps the health and the magazine, and a phone that is away stops
the round, is played by the computer and gets its player back."""
import json
import shutil

import pytest

from conftest import ROOT
from test_rooms_lib import Relay

URL = "games/myrskysaari/v12/"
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
    host.evaluate("AiPelitRooms.create()")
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


# ---- The round moves to another phone (#875) ----
def test_the_host_leaves_and_the_same_round_goes_on_from_a_guests_phone(phones):
    phones.relay.lead = True
    host, g1, g2 = room(phones, 3)
    face(host, g1)
    host.evaluate(f"() => {{ hurt(world, {his(g1)}, 30, null); hurt(world, {his(g2)}, 55, null); me.ko = 2; }}")
    old, k2 = his(host), his(g2)
    g1.wait_for_function(f"Math.abs({k2}.hp - (HP - 55)) < 0.01 && {old}.ko === 2")
    seed, rt = g1.evaluate("[world.seed, world.rt]")
    host.evaluate("AiPelitRooms.leave()")
    g1.wait_for_function("AiPelitRooms.isHost && !AiPelitRooms.paused")
    assert g1.evaluate(f"[world.seed, mode, me.hp < HP, {old}.ko, {rec(g2)}.kind]") == [seed, "netplay", True, 2, "net"]
    assert abs(g1.evaluate("world.rt") - rt) < 3
    # The one who left is the computer's now, like the five that were from the start: they think and move.
    assert g1.evaluate(f"net.recs.get({old}.id).drive && brains.filter(b => b).length === 6")
    was = g1.evaluate("world.ps.map(k => [k.x, k.z])")
    g1.wait_for_function("was => world.ps.filter((k, i) => net.recs.get(k.id).kind !== 'me' && Math.hypot(k.x - was[i][0], k.z - was[i][1]) > 0.5).length >= 3", arg=was, timeout=20000)
    # The other guest plays on: it moves itself, and its hits count once on the new host.
    g1.evaluate(QUIET)
    g2.wait_for_function("net.h >= 0 && !AiPelitRooms.paused")
    g2.evaluate("() => { me.x = 3; me.z = 20; me.hp = 1e5; }")
    g1.wait_for_function(f"Math.hypot({k2}.x - 3, {k2}.z - 20) < 1")
    g1.evaluate("() => { me.hp = 1000; }")
    g2.evaluate(f"() => {{ net.hits.push([++net.hitN, {json.dumps(g1.evaluate('AiPelitRooms.me'))}, 0]); }}")
    g1.wait_for_function("me.hp < 1000")
    g2.wait_for_function("net.hits.length === 0")
    g1.evaluate(f"() => {{ const w = {k2}; world.ps.forEach(k => {{ if (k !== w) hurt(world, k, 1e6, w); }}); }}")
    for p in (g1, g2):
        p.wait_for_function("mode === 'end'", timeout=10000)
    assert g1.evaluate("result.rows.map(r => [r.place, r.name === 'Sinä', r.helped]).length") == 8
    assert g2.evaluate("[result.won, result.rows.find(r => r.name === 'Testi1').helped]") == [True, True]
    for p in (g1, g2):
        p.click("#again")
        p.wait_for_function("AiPelitRooms.inRoom && !net")
        assert p.errors == []


def test_a_live_host_that_gives_the_round_away_plays_on_and_can_get_it_back(phones):
    phones.relay.lead = True
    host, guest = room(phones)
    face(host, guest)
    host.evaluate("() => { world.ps.forEach(k => { k.hp = 1e5; }); }")
    guest.wait_for_function("me.hp === 1e5")
    assert phones.relay.fit(host)["carry"] == phones.relay.fit(guest)["carry"] == host.evaluate("net.round")
    for new, old in ((guest, host), (host, guest)):
        k, r = his(old), rec(old)
        phones.relay.crown(new)
        new.wait_for_function(f"AiPelitRooms.isHost && !{r}.drive && !{r}.hand", timeout=8000)
        new.evaluate(QUIET)
        old.wait_for_function("!AiPelitRooms.isHost && net.h >= 0 && !net.cpuMine && mode === 'netplay'")
        old.evaluate("() => { me.x = 0; me.z = 22; }")
        new.wait_for_function(f"Math.hypot({k}.x, {k}.z - 22) < 1")
        new.evaluate("() => { me.x = 4; me.z = 20; }")
        old.wait_for_function(f"Math.hypot({his(new)}.dx - 4, {his(new)}.dz - 20) < 1")
        n = old.evaluate(f"() => {{ net.hits.push([++net.hitN, {json.dumps(new.evaluate('AiPelitRooms.me'))}, 0]); return net.hitN; }}")
        new.wait_for_function(f"{r}.done >= {n}")
        assert new.evaluate("me.hp") < 1e5
        t = old.evaluate("world.rt")
        old.wait_for_function(f"world.rt > {t} + 0.5")
    assert host.errors == guest.errors == []


@pytest.mark.parametrize("rules", [1, 2, 3, 4])
def test_teams_and_the_crown_go_on_too(phones, rules):
    phones.relay.lead = True
    host, g1, g2 = room(phones, 3, rules=rules)
    host.evaluate("() => { world.ps[3].falls = 2; world.ps[4].ct = 5; world.items[0].taken = true; world.items[0].gone = world.rt; }")
    g1.wait_for_function("world.ps[4].ct >= 5 && world.items[0].taken")
    want = g1.evaluate("[world.m, world.ps.map(k => k.tm), world.ps[3].falls]")
    phones.relay.drop(host)
    phones.relay.crown(g1)
    g1.wait_for_function("AiPelitRooms.isHost && !AiPelitRooms.paused")
    t = g2.evaluate("world.rt")
    g2.wait_for_function(f"world.rt > {t} + 1")
    assert g1.evaluate("[world.m, world.ps.map(k => k.tm), world.ps[3].falls]") == want
    assert g1.evaluate("netRules") == rules
    # A phone that is knocked out later still comes back on every phone, when the rules say so.
    g1.evaluate(f"() => hurt(world, {his(g2)}, 1e6, null)")
    g2.wait_for_function("me.out")
    if g1.evaluate("!!MODES[world.m].back"):
        g2.wait_for_function("!me.out && net.h >= 0", timeout=15000)
    # The old host comes back to its own player.
    phones.relay.back(host)
    host.wait_for_function("!AiPelitRooms.isHost && !AiPelitRooms.paused && world.ph === 'play'", timeout=15000)
    g1.wait_for_function(f"!{rec(host)}.drive && !{rec(host)}.hand", timeout=8000)
    assert host.errors == g1.errors == g2.errors == []


def test_a_round_that_comes_straight_back_is_where_it_was(phones):
    phones.relay.lead = True
    host, g1, g2 = room(phones, 3)
    host.evaluate(f"() => {{ hurt(world, {his(g2)}, 40, null); world.ps[4].ko = 3; }}")
    g2.wait_for_function("me.hp < HP")
    phones.relay.crown(g1)
    phones.relay.crown(host)
    host.wait_for_function("AiPelitRooms.isHost && net.recs.size === 8")
    for p in (g1, g2):
        host.wait_for_function(f"!{rec(p)}.drive && !{rec(p)}.hand", timeout=8000)
        p.wait_for_function("net.h >= 0 && world.ps[4].ko === 3")
    assert host.evaluate(f"Math.abs({his(g2)}.hp - (HP - 40)) < 0.01")
    was = host.evaluate("() => { brains = brains.map(() => null); me.hp = 1e5; return me.hp; }")
    g1.evaluate(f"() => {{ net.hits.push([++net.hitN, {json.dumps(host.evaluate('AiPelitRooms.me'))}, 0]); }}")
    host.wait_for_function(f"me.hp < {was}")
    # A phone the computer stood in for while the round moved plays itself again when it is back.
    phones.relay.drop(g2)
    host.click("#aipr-goOn")
    host.wait_for_function(f"{rec(g2)}.drive")
    phones.relay.crown(g1)
    g1.wait_for_function("AiPelitRooms.isHost")
    phones.relay.back(g2)
    g1.wait_for_function(f"!{rec(g2)}.drive && !{rec(g2)}.hand && !AiPelitRooms.paused", timeout=15000)
    assert host.errors == g1.errors == g2.errors == []
