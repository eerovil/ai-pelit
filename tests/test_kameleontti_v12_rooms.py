"""Kameleontti v2 with friends (#713): the host runs the round, each phone moves and paints its own player.

What the design asks of the code: the same paint and the same things on every phone, also after a
reload; a guest's miss costs five seconds once however many times it is sent; a found guest seeks;
the seeker's turn goes round by who has done it least lately; every phone ends on one result; and a
phone that is away stops the round, is played by the computer and gets its player back."""
import json
import shutil

import pytest

from conftest import ROOT
from test_rooms_lib import Relay

URL = "games/kameleontti/v12/"
QUIET = "() => { window.aiStep = () => ({ mx: 0, mz: 0 }); }"


@pytest.fixture
def phones(site, browser):
    shutil.copytree(ROOT / "games" / "kameleontti", site.games / "kameleontti")
    site.build()
    relay = Relay()
    contexts = []

    def phone(name):
        ctx = browser.new_context(viewport={"width": 360, "height": 740}, is_mobile=True, has_touch=True)
        contexts.append(ctx)
        ctx.add_init_script("localStorage.setItem('ai-pelit:_pelaaja:nimi'," + json.dumps(json.dumps(name)) + ")")
        # These are phones. For page.click, a mouse, nappaimet.js takes the pointer to look around and gives it back up
        # to 0.1 s after the round: a click on the end screen before that goes to the canvas (#1047).
        ctx.add_init_script("delete Element.prototype.requestPointerLock")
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


def playing(pages):
    for p in pages:
        p.wait_for_function("mode === 'netplay' && me && world && world.phase === 'hide' && (AiPelitRooms.isHost || net.h >= 0)", timeout=20000)


def room(phone, n=2, kind="maalaus", seeker=0, place="koti"):
    """n phones in one round; pages[seeker] seeks first."""
    host = phone("Testi1")
    host.evaluate(QUIET)
    host.evaluate(f"pickMode = '{kind}'; pickMap = 'koti'")
    host.click("#friends")
    host.evaluate("AiPelitRooms.create()")
    host.wait_for_function("AiPelitRooms.isHost && AiPelitRooms.members.length === 1")
    if place != "koti":   # the host's own buttons on the room page
        host.locator("button:not([data-map])", has_text=place.capitalize()).click()
        assert host.evaluate("pickMap") == place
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
    ids = [p.evaluate("AiPelitRooms.me") for p in pages]
    if seeker is not None:   # the others have just had their turn
        host.evaluate("ids => ids.forEach(id => seekTurn.set(id, 1))", [i for i in ids if i != ids[seeker]])
    host.click("#aipr-start")
    playing(pages)
    return pages


def his(page):
    """The page's own player, as an expression for any page."""
    return f"byId(world, {json.dumps(page.evaluate('AiPelitRooms.me'))})"


def rec(page):
    return f"net.recs.get({json.dumps(page.evaluate('AiPelitRooms.me'))})"


def hunt(pages):
    pages[0].evaluate("() => { for (const k of hiders(world)) k.ready = true; for (const k of world.ks) if (k.cpu) { k.x = -HX + 1; k.z = -HZ + 1; } }")
    pages[0].evaluate("() => { const f = hostSpot; window.hostSpot = (m, id) => { f(m, id); if (world.phase === 'hide') byId(world, id).ready = true; }; }")
    for p in pages:
        p.wait_for_function("world.phase === 'hunt'", timeout=10000)


INK = "k => { const c = {}; for (const i of k.col) { const h = k.pal[i]; c[h] = (c[h] || 0) + 1; } return c; }"


def paint(page, colour, group=1):
    page.evaluate("([g, c]) => { fillGroup(me, g, c); if (net) net.mine = true; }", [group, colour])


def sees(page, other, colour, timeout=8000):
    page.wait_for_function(f"(k => k.pal.includes('{colour}') && Array.from(k.col).some(i => k.pal[i] === '{colour}'))({his(other)})", timeout=timeout)


def test_two_phones_fill_up_with_the_computer_and_more_phones_with_themselves(phones):
    host, guest = room(phones)
    for p in (host, guest):
        assert p.evaluate("[world.ks.length, world.ks.filter(k => k.cpu).length, world.ks.filter(k => k.first).length]") == [5, 3, 1]
    assert len({json.dumps(p.evaluate("[world.seed, world.mode, world.house.props]")) for p in (host, guest)}) == 1
    assert host.errors == guest.errors == []


def test_eight_phones_have_two_seekers_and_no_computer(phones):
    pages = room(phones, 8, seeker=None)
    for p in pages:
        assert p.evaluate("[world.ks.length, world.ks.filter(k => k.cpu).length, world.ks.filter(k => k.first).length]") == [8, 0, 2]
        assert p.errors == []


def test_paint_and_pose_look_the_same_on_every_phone_also_after_a_reload(phones):
    pages = host, g1, g2 = room(phones, 3)
    paint(g1, "#123456")
    paint(g1, "#abcdef", 0)
    g1.evaluate("() => { me.x = 2; me.z = 1; takePose(world, me, 1); }")
    for p in (host, g2):
        sees(p, g1, "#123456")
        p.wait_for_function(f"{his(g1)}.pose === 1")
    want = g1.evaluate(f"({INK})(me)")
    for p in (host, g2):
        assert p.evaluate(f"({INK})({his(g1)})") == want
    # A phone that loads again gets the others' paint, and its own.
    for p in (g2, g1):
        k = his(g1)
        p.reload()
        playing([p])
        p.wait_for_function(f"{k}.pal.includes('#123456')", timeout=8000)
        assert p.evaluate(f"({INK})({k})") == want
    # And goes on painting from there, in the hunt too.
    hunt(pages)
    paint(g1, "#00ff00", 4)
    for p in (host, g2):
        sees(p, g1, "#00ff00")
    assert host.errors == g1.errors == g2.errors == []


def test_a_phone_is_ready_only_when_its_last_paint_has_come_through(phones):
    host, guest = room(phones)
    host.evaluate("() => { window.keep = hostPicture; window.hostPicture = () => {}; }")
    paint(guest, "#123456")
    guest.evaluate("() => { me.ready = true; }")
    host.wait_for_timeout(700)
    assert not host.evaluate(f"{his(guest)}.ready")
    host.evaluate("() => { window.hostPicture = window.keep; }")
    host.wait_for_function(f"{his(guest)}.ready || world.phase === 'hunt'")
    sees(host, guest, "#123456")
    assert host.errors == guest.errors == []


def test_a_phone_that_loads_again_can_say_ready_without_painting_again(phones):
    host, guest = room(phones)
    paint(guest, "#123456")
    sees(host, guest, "#123456")
    guest.reload()
    playing([guest])
    guest.wait_for_function("me.pal.includes('#123456')", timeout=8000)
    guest.wait_for_timeout(500)   # the host's next words come after the picture
    x, y = guest.evaluate("(b => [b.x + b.w / 2, b.y + b.h / 2])(buttons().find(b => b.id === 'valmis'))")
    guest.touchscreen.tap(x, y)
    assert guest.evaluate("me.ready")
    host.wait_for_function(f"{his(guest)}.ready || world.phase === 'hunt'", timeout=5000)
    # A later stroke still goes to the host.
    paint(guest, "#00ff00", 4)
    sees(host, guest, "#00ff00")
    assert host.errors == guest.errors == []


def test_a_phone_that_loads_again_while_the_host_is_away_joins_the_round_when_the_host_is_back(phones):
    host, guest = room(phones)
    paint(guest, "#123456")
    sees(host, guest, "#123456")
    seed = host.evaluate("world.seed")
    phones.relay.drop(host)
    guest.wait_for_function("!AiPelitRooms.members.find(p => p.id !== AiPelitRooms.me).on", timeout=10000)
    guest.reload()
    guest.wait_for_function("typeof mode !== 'undefined' && AiPelitRooms.inRoom", timeout=10000)
    guest.wait_for_timeout(1500)
    assert guest.evaluate("mode") != "netplay"   # nobody to hear the round from yet
    phones.relay.back(host)
    playing([guest])
    assert guest.evaluate("world.seed") == seed
    guest.wait_for_function("me.pal.includes('#123456')", timeout=8000)
    guest.evaluate("() => { me.x = 2; me.z = 1; }")
    host.wait_for_function(f"!AiPelitRooms.paused && Math.hypot({his(guest)}.x - 2, {his(guest)}.z - 1) < 0.1", timeout=10000)
    assert host.errors == guest.errors == []


def test_prop_hunt_things_show_on_every_phone_and_nobody_can_paint(phones):
    host, g1, g2 = room(phones, 3, "esine")
    assert g1.evaluate("[world.mode, buttons().some(b => b.id === 'maalaa')]") == ["esine", False]
    kind = g1.evaluate("() => { me.x = START[0]; me.z = START[1] - 1; become(world, me, 'tuoli') || become(world, me, world.map.kinds[0]); return me.prop; }")
    assert kind
    for p in (host, g2):
        p.wait_for_function(f"{his(g1)}.prop === '{kind}'")
    g1.reload()
    playing([g1])
    assert g1.evaluate("me.prop") == kind
    assert host.errors == g1.errors == g2.errors == []


def test_a_guests_miss_costs_five_seconds_once_and_a_repeated_message_nothing(phones):
    pages = host, guest = room(phones, seeker=1)
    # Before the hunt a shot does nothing.
    guest.evaluate("() => { fire(); }")
    hunt(pages)
    host.evaluate("() => { window.spots = []; const h = hostSpot; window.hostSpot = (m, f) => { if (m.shots.length) spots.push([m, f]); h(m, f); h(m, f); }; }")
    assert host.evaluate(f"{his(guest)}.misses") == 0
    end = host.evaluate("world.time + world.t")
    guest.evaluate("() => { view.pitch = 0.8; fire(); }")
    host.wait_for_function("world.shotN === 1")
    guest.wait_for_function("net.shots.length === 0 && world.shots.length === 1")
    host.evaluate("() => spots.forEach(([m, f]) => hostSpot(m, f))")
    assert host.evaluate(f"[spots.length > 0, world.shotN, {his(guest)}.misses]") == [True, 1, 1]
    assert abs(end - host.evaluate("world.time + world.t") - 5) < 0.01
    assert host.errors == guest.errors == []


def test_a_found_guest_becomes_a_seeker_who_finds_the_rest_and_all_see_one_result(phones):
    pages = host, g1, g2 = room(phones, 3)
    hunt(pages)
    # The host finds the first guest.
    g1.evaluate("() => { me.x = START[0]; me.z = START[1]; me.pose = 0; }")
    host.wait_for_function(f"Math.hypot({his(g1)}.x - START[0], {his(g1)}.z - START[1]) < 0.1")
    host.evaluate("() => { me.x = START[0]; me.z = START[1] + 1.6; view.yaw = 0; view.pitch = -0.63; fire(); }")
    assert host.evaluate(f"[me.finds, {his(g1)}.role]") == [1, "etsii"]
    g1.wait_for_function("me.role === 'etsii' && me.freeze === 0", timeout=8000)
    # That guest then finds the other one, with a shot of its own.
    g2.evaluate("() => { me.x = START[0]; me.z = START[1] - 1.6; me.pose = 0; }")
    g1.wait_for_function(f"Math.hypot({his(g2)}.x - START[0], {his(g2)}.z - START[1] + 1.6) < 0.1")
    g1.evaluate("() => { me.x = START[0]; me.z = START[1]; view.yaw = 0; view.pitch = -0.63; }")
    host.wait_for_function(f"Math.hypot({his(g1)}.x - START[0], {his(g1)}.z - START[1]) < 0.1")
    g1.evaluate("() => { fire(); }")
    host.wait_for_function(f"{his(g1)}.finds === 1 && {his(g2)}.role === 'etsii'")
    g2.wait_for_function("me.role === 'etsii'")
    host.evaluate("() => { for (const h of hiders(world)) found(world, h); }")
    for p in pages:
        p.wait_for_function("mode === 'end'", timeout=10000)
    rows = [p.evaluate("result.rows") for p in pages]
    assert rows[0] == rows[1] == rows[2]
    assert [p.evaluate("result.won") for p in pages] == [True, False, False]
    assert [r["f"] for r in rows[0] if not r["b"]].count(1) == 2
    for p in pages:
        # A found hider reads on every phone why it lost, on the end screen and in the room after it (#1040).
        why = p.evaluate("(r => r.s ? '' : 'Sinut löydettiin ajassa ' + mmss(r.at))(result.rows.find(r => r.id === AiPelitRooms.me))")
        assert bool(why) == (p is not host)
        assert p.locator("#endWhy").inner_text() == why
        assert p.locator("#endNote").inner_text() == "Etsijät löysivät kaikki"
        p.click("#again")
        # True as soon as the button is pressed. A wait would need animation frames, which a busy machine can hold back.
        assert p.evaluate("AiPelitRooms.inRoom && !net")
        said = "Voitit! Etsijät löysivät kaikki" if p is host else why + " · Etsijät löysivät kaikki"
        assert said in p.evaluate("document.body.innerText")
        assert p.errors == []


def test_the_host_picks_the_map_in_the_room_and_every_phone_plays_it_also_after_a_reload(phones):
    host, guest = room(phones, 2, "esine", place="maatila")
    guest.evaluate("() => { pickMap = 'koti'; }")
    for p in (host, guest):
        assert p.evaluate("world.map.id") == "maatila"
    assert host.evaluate("JSON.stringify(world.house.props)") == guest.evaluate("JSON.stringify(world.house.props)")
    # A thing of another map does nothing, one of this map does.
    r = host.evaluate("""g => { const k = byId(world, g), rec = net.recs.get(g), old = k.prop, mine = world.map.kinds.find(x => x !== old);
      const say = pr => { hostSpot({ t: 'p', h: k.own, pid: rec.pid, s: 1e9, p: [k.x, k.y, k.z, 0, 0, 0], r: 0, pr, shots: [] }, g); return k.prop; };
      return [say('sohva') === old, say('kassa') === old]; }""", guest.evaluate("AiPelitRooms.me"))
    assert r == [True, True]
    guest.reload()
    playing([guest])
    assert guest.evaluate("world.map.id") == "maatila"
    assert host.errors == guest.errors == []


def test_a_guest_up_high_is_as_high_on_every_phone_also_after_a_reload(phones):
    pages = host, g1, g2 = room(phones, 3, place="linna")
    g1.evaluate("() => { Object.assign(me, { x: 6.4, y: 3, z: -5, vy: 0 }); }")      # up in the main tower
    for p in (host, g2):
        p.wait_for_function(f"Math.abs({his(g1)}.y - 3) < 0.02 && {his(g1)}.x > 6", timeout=8000)
    g1.reload()
    playing([g1])
    assert g1.evaluate("me.y") == pytest.approx(3, abs=0.02)
    assert host.evaluate(f"{his(g1)}.y") == pytest.approx(3, abs=0.02)
    assert all(p.errors == [] for p in pages)


def test_a_new_room_shows_what_the_host_picked_in_the_menu_after_leaving_the_last_one(phones):
    host = phones("Testi1")
    lit = "[...document.querySelectorAll('#aipr-extra [aria-pressed=true]')].map(b => b.textContent.split(' ').slice(1).join(' '))"

    def make():
        host.click("#friends")
        host.evaluate("AiPelitRooms.create()")
        host.wait_for_function("AiPelitRooms.isHost && AiPelitRooms.members.length === 1")
        return host.evaluate(lit)

    assert make() == ["Maalaus", "Satunnainen"]
    host.click("#aipr-back")
    host.wait_for_function("!AiPelitRooms.inRoom")
    if host.locator("#aipr-back").is_visible():
        host.click("#aipr-back")
    host.click("#k-koulu")
    host.click("#m-esine")
    assert make() == ["Prop hunt", "Koulu"]
    assert host.errors == []


def test_the_seekers_turn_goes_round(phones):
    pages = room(phones, 3, seeker=None)
    seen = []
    for i in range(3):
        seen += pages[0].evaluate("world.ks.filter(k => k.first).map(k => k.id)")
        pages[0].evaluate("() => { for (const h of hiders(world)) found(world, h); world.phase = 'hunt'; }")
        for p in pages:
            p.wait_for_function("mode === 'end'", timeout=10000)
            p.click("#again")
            p.wait_for_function("AiPelitRooms.inRoom && !net")
        if i < 2:
            pages[0].click("#aipr-start")
            playing(pages)
    assert sorted(seen) == sorted(p.evaluate("AiPelitRooms.me") for p in pages)


def test_away_waits_then_the_hider_stays_put_and_gets_its_player_back(phones):
    pages = host, guest = room(phones)
    paint(guest, "#123456")
    sees(host, guest, "#123456")
    guest.evaluate("() => { me.x = 2; me.z = 1; }")
    k, r = his(guest), rec(guest)
    host.wait_for_function(f"Math.hypot({k}.x - 2, {k}.z - 1) < 0.1")
    hunt(pages)
    phones.relay.drop(guest)
    host.wait_for_function("AiPelitRooms.paused && AiPelitRooms.waiting.length === 1", timeout=10000)
    t = host.evaluate("world.t")
    host.wait_for_timeout(500)
    assert host.evaluate("world.t") == t
    host.click("#aipr-goOn")
    host.wait_for_function(f"{r}.drive && !AiPelitRooms.paused && world.t < {t} - 0.4")
    assert host.evaluate(f"[Math.hypot({k}.x - 2, {k}.z - 1) < 0.1, {k}.role, {k}.pal.includes('#123456')]") == [True, "piilo", True]
    phones.relay.back(guest)
    host.wait_for_function(f"!{r}.drive && !{r}.hand", timeout=20000)
    guest.wait_for_function("net.h >= 0 && !net.cpuMine && mode === 'netplay'")
    guest.evaluate("() => { me.x = 1; me.z = 1; }")
    host.wait_for_function(f"Math.hypot({k}.x - 1, {k}.z - 1) < 0.3")
    assert host.errors == guest.errors == []


def test_a_seeker_who_is_away_is_played_by_the_computer(phones):
    pages = host, guest = room(phones, seeker=1)
    hunt(pages)
    k, r = his(guest), rec(guest)
    host.evaluate("() => { window.asked = {}; window.aiStep = (w, k) => { asked[k.id] = 1; return { mx: 0, mz: 0 }; }; }")
    phones.relay.drop(guest)
    host.wait_for_function("AiPelitRooms.paused", timeout=10000)
    host.click("#aipr-goOn")
    host.wait_for_function(f"{r}.drive && asked[{k}.id]")
    # The round ends while it is away: the result waits for it.
    host.evaluate("() => { world.t = 0.05; }")
    host.wait_for_function("mode === 'end' && result.won")
    phones.relay.back(guest)
    guest.wait_for_function("mode === 'end' && !result.won", timeout=20000)
    assert host.errors == guest.errors == []


def test_bad_words_from_a_phone_do_nothing(phones):
    host, guest = room(phones, seeker=1)
    hunt([host, guest])
    r = host.evaluate("""g => { const k = byId(world, g), rec = net.recs.get(g), n = world.shotN, x = k.x;
      const say = o => hostSpot(Object.assign({ t: 'p', h: k.own, pid: rec.pid, s: 1e9, p: [k.x, k.y, k.z, 0, 0, 0], r: 1, shots: [] }, o), g);
      say({ h: k.own - 1, shots: [[rec.done + 1, eyeOf(k), [0, 1, 0]]] }); say({ p: [NaN, 0, 0, 0, 0, 0] }); say({ p: 'x' });
      say({ shots: [[rec.done + 5, eyeOf(k), [0, 1, 0]], 'x', [rec.done + 1, null, [0, 1, 0]]] });
      hostPicture({ t: 'pic', h: k.own, pid: rec.pid, v: 99, pal: 'zz', col: {} }, g);
      const same = world.shotN === n && k.x === x;
      // More shots than a blaster can fire: only a few count.
      world.t = 1000; const d = rec.done; say({ shots: Array.from({ length: 50 }, (_, i) => [d + 1 + i, eyeOf(k), [0, 1, 0]]) });
      return [same, world.shotN - n <= 3]; }""", guest.evaluate("AiPelitRooms.me"))
    assert r == [True, True]
    assert host.errors == []


# ---- The round moves to another phone (#875) ----
def test_the_host_leaves_and_the_hunt_goes_on_from_a_guests_phone(phones):
    phones.relay.lead = True
    pages = host, g1, g2 = room(phones, 3)
    paint(host, "#445566")
    paint(g2, "#123456")
    sees(g1, g2, "#123456")
    hunt(pages)
    assert phones.relay.fit(host)["carry"] == phones.relay.fit(g1)["carry"] == host.evaluate("net.round")
    seed, left = g1.evaluate("[world.seed, world.time + world.t]")
    old, k2 = his(host), his(g2)
    g2.evaluate("() => { me.x = 2; me.z = 1; }")
    g1.wait_for_function(f"Math.hypot({k2}.x - 2, {k2}.z - 1) < 0.1")
    host.evaluate("AiPelitRooms.leave()")
    g1.wait_for_function("AiPelitRooms.isHost && !AiPelitRooms.paused")
    assert g1.evaluate(f"[world.seed, mode, world.phase, {old}.role, net.recs.get({old}.id).drive]") == [seed, "netplay", "hunt", "etsii", True]
    t = g2.evaluate("world.t")
    g2.wait_for_function(f"world.t < {t} - 0.7 && net.h >= 0")
    # The clock is the same one; each miss of the computer's seekers since then has cost its five seconds.
    assert abs(g1.evaluate("world.time + world.t + MISS * world.ks.reduce((n, k) => n + k.misses, 0)") - left) < 0.5
    # The paint is as it was, also on a phone that loads again, and a new stroke goes through.
    assert g1.evaluate(f"{k2}.pal.includes('#123456')")
    paint(g2, "#00ff00", 4)
    sees(g1, g2, "#00ff00")
    g2.reload()
    playing_on(g2)
    g2.wait_for_function("me.pal.includes('#123456') && me.pal.includes('#00ff00')", timeout=8000)
    g1.evaluate("() => { for (const h of hiders(world)) found(world, h); }")
    for p in (g1, g2):
        p.wait_for_function("mode === 'end'", timeout=10000)
    assert g1.evaluate("result.rows") == g2.evaluate("result.rows")
    assert g1.errors == g2.errors == []


def playing_on(p):
    p.wait_for_function("mode === 'netplay' && me && world && (AiPelitRooms.isHost || net.h >= 0)", timeout=20000)


def test_a_seekers_shots_count_once_when_the_round_moves_and_the_old_host_plays_on(phones):
    phones.relay.lead = True
    pages = host, g1, g2 = room(phones, 3, seeker=1)
    paint(host, "#abcdef")
    hunt(pages)
    # A miss the old host has judged, and one it never heard: the new host is the seeker itself.
    g1.evaluate("() => { view.pitch = 0.8; fire(); }")
    host.wait_for_function("world.shotN === 1")
    g1.wait_for_function("net.shots.length === 0 && world.shots.length === 1 && me.cool === 0")
    end = g1.evaluate("world.time + world.t")
    host.evaluate("() => { window.hears = hostSpot; hostSpot = () => {}; }")
    g1.evaluate("() => { fire(); }")
    assert g1.evaluate("net.shots.length") == 1
    phones.relay.crown(g1)
    g1.wait_for_function("AiPelitRooms.isHost && !AiPelitRooms.paused")
    assert g1.evaluate("[world.shotN, world.shots.length, net.shots.length]") == [2, 2, 0]
    assert abs(end - g1.evaluate("world.time + world.t") - 5) < 0.3
    # The old host hides on as itself, in its own paint.
    host.wait_for_function("!AiPelitRooms.isHost && net.h >= 0 && !net.cpuMine", timeout=8000)
    g1.wait_for_function(f"!{rec(host)}.drive && !{rec(host)}.hand")
    host.evaluate("() => { me.x = 2; me.z = 1; }")
    for p in (g1, g2):
        p.wait_for_function(f"Math.hypot({his(host)}.x - 2, {his(host)}.z - 1) < 0.1")
    paint(host, "#010203", 3)
    for p in (g1, g2):
        sees(p, host, "#abcdef")
        sees(p, host, "#010203")
    # And the round moves back.
    host.evaluate("() => { hostSpot = window.hears; }")
    phones.relay.crown(host)
    host.wait_for_function(f"AiPelitRooms.isHost && !{rec(g1)}.drive && !{rec(g1)}.hand", timeout=8000)
    g1.wait_for_function("net.h >= 0 && me.role === 'etsii' && me.cool === 0")
    n = host.evaluate("world.shotN")
    g1.evaluate("() => { view.pitch = 0.8; fire(); }")
    host.wait_for_function(f"world.shotN === {n} + 1")
    assert [p.errors for p in pages] == [[], [], []]


@pytest.mark.parametrize("kind", ["maalaus", "esine"])
def test_the_host_leaves_while_all_hide_and_the_computer_still_hides(phones, kind):
    phones.relay.lead = True
    host, g1, g2 = room(phones, 3, kind)
    if kind == "esine":
        thing = g2.evaluate("() => { me.x = START[0]; me.z = START[1] - 1; become(world, me, 'tuoli') || become(world, me, world.map.kinds[0]); return me.prop; }")
        g1.wait_for_function(f"{his(g2)}.prop === '{thing}'")
    first = g1.evaluate("world.ks.filter(k => k.first).map(k => k.id)")
    host.evaluate("AiPelitRooms.leave()")
    g1.wait_for_function("AiPelitRooms.isHost && !AiPelitRooms.paused")
    assert g1.evaluate("world.phase") == "hide"
    g1.wait_for_function("world.ks.filter(k => k.cpu && k.role === 'piilo').every(k => k.ready)", timeout=30000)
    if kind == "esine":
        assert g1.evaluate(f"{his(g2)}.prop") == thing
    # The next round's seeker is somebody else.
    assert g1.evaluate("f => { const ids = AiPelitRooms.members.map(p => p.id); return pickSeekers(ids, 1, new Map(seekTurn)).some(i => f.includes(i)); }", first) is False
    assert g1.errors == g2.errors == []


def test_solo_can_be_watched(phones):
    host = phones('Aino')
    host.tap('#go')
    assert host.evaluate('!!RM.soloSession')
    play = host.evaluate('RM.soloSession')
    host.context.set_offline(True)
    host.evaluate("window.WebSocket = class {constructor() {throw Error('offline')}}; RM.openSolo(RM.soloSession)")
    host.wait_for_function('world.time > .5')
    host.evaluate('RM.leave()')
    assert host.evaluate('[mode,RM.soloSession]') == ['play',play]
    host.evaluate("world.phase='hunt';world.t=.01")
    host.tap('#again')
    assert host.evaluate("mode==='play' && !RM.inRoom && RM.soloSession !== " + json.dumps(play))
    assert not host.errors


def test_a_flying_guests_body_stays_put_on_every_phone(phones):
    host, guest = pages = room(phones)
    hunt(pages)
    guest.wait_for_function("mayFly()")
    spot = "(k => [k.x, k.y, k.z, k.yaw, k.look, k.pitch].map(v => +v.toFixed(2)))"
    guest.wait_for_timeout(500)
    before = host.evaluate(f"{spot}({his(guest)})")
    guest.evaluate("press('lennä'); fly.x += 4; view.yaw += 1; view.pitch = 0.5")
    guest.wait_for_timeout(800)
    assert guest.evaluate("!!fly")
    assert host.evaluate(f"{spot}({his(guest)})") == before
    # The computer takes over a phone that is away: its flight is over.
    host.evaluate(f"{rec(guest)}.drive = true; {his(guest)}.own++; {rec(guest)}.ep++")
    guest.wait_for_function("net.cpuMine && !fly")
    assert host.errors == guest.errors == []


def test_every_phone_has_the_same_points_also_when_the_round_moves(phones):
    """The host counts (#1047): a guest it looks at sees its own points run, they go on from another phone, and the end is one."""
    phones.relay.lead = True
    pages = host, g1, g2 = room(phones, 3)
    hunt(pages)
    g2.evaluate("() => { me.x = START[0]; me.z = START[1] - 1.6; me.pose = 0; }")
    host.wait_for_function(f"Math.hypot({his(g2)}.x - START[0], {his(g2)}.z - START[1] + 1.6) < 0.1")
    host.evaluate("() => { me.x = START[0]; me.z = START[1]; view.yaw = 0; view.pitch = -0.3; }")
    g2.wait_for_function("me.watch > 0 && me.pts > 25", timeout=10000)
    host.evaluate("() => { view.yaw = Math.PI; }")
    g2.wait_for_function("me.watch === 0")
    had = host.evaluate(f"{his(g2)}.pts")
    for p in (g1, g2):
        p.wait_for_function(f"Math.abs({his(g2)}.pts - {had}) < 0.01")
    for p in (g1, g2):
        p.evaluate(QUIET)
    host.evaluate("AiPelitRooms.leave()")
    g1.wait_for_function("AiPelitRooms.isHost && !AiPelitRooms.paused")
    assert g1.evaluate(f"{his(g2)}.pts") >= had - 0.01
    g1.evaluate("() => { for (const h of hiders(world)) found(world, h); }")
    for p in (g1, g2):
        p.wait_for_function("mode === 'end'", timeout=10000)
    rows = g1.evaluate("result.rows")
    assert rows == g2.evaluate("result.rows")
    assert next(r["p"] for r in rows if r["id"] == g2.evaluate("AiPelitRooms.me")) >= round(had) - 1
    assert g1.errors == g2.errors == []


def test_a_guest_right_against_the_outer_wall_is_there_on_the_hosts_phone_too(phones):
    host, guest = pages = room(phones, 2)
    hunt(pages)
    guest.evaluate("() => { world.solids = world.solids.filter(s => s.kind === 'wall'); }")
    for pose in (0, 1, 4, 5):
        # Pushed up to the outer wall by the guest's own rules, then left there.
        guest.evaluate("""p => { Object.assign(me, { x: HX - 1.2, z: 4.5, y: 0, vy: 0, yaw: -Math.PI / 2, pose: 0, from: null }); takePose(world, me, p);
          for (let i = 0; i < 200; i++) movePlayer(world, me, { mx: 1, mz: 0 }, STEP); }""", pose)
        x, half = guest.evaluate("[me.x, sizeOf(me).w / 2]")
        assert x > guest.evaluate("HX") - 0.1 - half - 0.01, (pose, x, half)      # it touches the wall, 10 cm thick
        host.wait_for_function(f"([p, x]) => {his(guest)}.pose === p && Math.abs({his(guest)}.x - x) < 0.002", arg=[pose, x], timeout=8000)
    # And a guest that says it is outside is held inside, by its own box.
    guest.evaluate("() => { me.pose = 0; me.x = HX + 1; }")
    host.wait_for_function(f"{his(guest)}.pose === 0 && Math.abs({his(guest)}.x + sizeOf({his(guest)}).w / 2 - HX) < 0.001", timeout=8000)
    assert host.errors == guest.errors == []
