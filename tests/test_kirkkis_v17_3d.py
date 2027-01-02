"""Kirkkis v15 (#973): the yard in 3D, seen from behind the player. The rules are v14's; these tests are about
what is drawn, how the thumbs steer, and what a phone shows that cannot draw. A1... are the cases on the issue."""

import json
import math
import shutil

import pytest

from conftest import ROOT, turn
from test_kirkkis_v17_sulava import phones
from test_rooms_lib import Relay

pytestmark = pytest.mark.alone
URL = "games/kirkkis/v17/"
MAPS = ["piha", "koulu", "metsa", "kirkko"]
UP, WIDE = {"width": 360, "height": 640}, {"width": 740, "height": 360}
FINGER = """([t, id, x, y]) => document.getElementById('c').dispatchEvent(new PointerEvent(t,
  { pointerId: id, clientX: x, clientY: y, bubbles: true, pointerType: 'touch' }))"""
# What the last drawn frame holds: words, shapes at the edge and the figures standing in the 3D scene.
SPY = """() => { window.words = []; window.arrows = 0; c.setPointerCapture = () => {}; const f = x.fillText.bind(x), d = draw, p = pointer;
  x.fillText = (t, ...a) => { words.push(String(t)); f(t, ...a); };
  pointer = (...a) => { arrows++; p(...a); };
  draw = () => { words.length = 0; arrows = 0; d(); };
  window.figures = () => [...G3D.rigs].filter(([, g]) => g.man.visible).map(([p]) => people.indexOf(p)); }"""
# Everyone but the player far apart and still, so a test sets the scene.
STILL = "bots.forEach(b => { b.ctrl = 'still'; });"


@pytest.fixture
def play(site, browser):
    shutil.copytree(ROOT / "games" / "kirkkis", site.games / "kirkkis", dirs_exist_ok=True)
    site.build()
    contexts = []

    def go(size=UP, saves=None, before=None, ready=True):
        ctx = browser.new_context(viewport=size, is_mobile=True, has_touch=True, service_workers="block")
        contexts.append(ctx)
        for k, v in (saves or {}).items():
            ctx.add_init_script(f"localStorage.setItem({json.dumps('ai-pelit:kirkkis:' + k)}, {json.dumps(json.dumps(v))})")
        page = ctx.new_page()
        page.errors = []
        page.on("pageerror", lambda e: page.errors.append(str(e)))
        if before:
            before(page)
        page.goto(site.url + URL)
        if ready:
            page.wait_for_function("G3D.ok", timeout=20000)
        page.evaluate(SPY)
        return page
    yield go
    for ctx in contexts:
        ctx.close()


def frames(page, n=3):
    page.evaluate("n => new Promise(r => { const f = () => n-- ? requestAnimationFrame(f) : r(); f(); })", n)


def words(page):
    frames(page)
    return page.evaluate("words.slice()")


@pytest.mark.parametrize("mode", ["kirkkis", "piilosta", "hippa"])
def test_every_game_and_role_plays_on_every_map(play, mode):
    """A1, A2, A6, A15: rounds to the end by the game's own rules; the camera never enters anything solid."""
    page = play()
    page.tap(f"#modes button[data-mode={mode}]")
    for m in MAPS:
        for role in ("hide", "seek"):
            page.evaluate(f"pickSolo('{m}')")
            page.tap("#" + role)
            assert page.evaluate("[phase, mapId, mode, (seeker === player) === (%r === 'seek')]" % role) == ["count", m, mode, True]
            frames(page)
            # The round opens with the player's own figure in the picture, the camera well behind it.
            assert page.evaluate("figures().includes(people.indexOf(player))")
            assert role == "seek" or page.evaluate("G3D.back()") > 3
            bad = page.evaluate("""() => { const bad = []; let n = 0;
              const inside = p => Math.hypot(p.x - BASE.x, p.z - BASE.y) < BASE_POLE || SOLIDS.some(s => p.y < G3D.topOf(s) && (s.r ? Math.hypot(p.x - s.x, p.z - s.y) < s.r
                : p.x > s.x && p.x < s.x + s.w && p.z > s.y && p.z < s.y + s.h));
              // Beside each solid thing, looking every way.
              const spots = SOLIDS.map(s => s.r ? { x: s.x + s.r + .1, y: s.y } : { x: s.x + s.w / 2, y: s.y + s.h + .1 }).concat({ x: BASE.x + .5, y: BASE.y });
              for (const s of spots) for (let a = -3; a < 3.2; a += 0.75) {
                Object.assign(player, { x: s.x, y: s.y, a }); collide(player); G3D.draw([player], 0.016, true); n++;
                if (inside(G3D.cam.position)) bad.push([player.x, player.y, a]);
              }
              return [n > 40, bad]; }""")
            assert bad == [True, []], (m, bad[1][:3])
            end = page.evaluate("""() => { let t = 0; while (phase !== 'menu' && t < 400) { step(1 / 30); t += 1 / 30; } return [phase, played]; }""")
            assert end[0] == "menu", (m, role, end)
    assert page.errors == []


@pytest.mark.parametrize("size", [UP, WIDE])
def test_the_left_thumb_walks_by_the_view_and_the_right_one_turns_it(play, size):
    """A3, A4, A5"""
    page = play(size)
    w, h = size["width"], size["height"]
    page.tap("#hide")
    page.evaluate(f"{STILL} timer = 60; Object.assign(player, {{ x: 14, y: 26, a: -1 }})")
    lx, y = w * 0.25, h * 0.7

    def moved(dx, dy):
        page.evaluate("SOLIDS.length = 0; Object.assign(player, { x: 14, y: 26, breath: 1, winded: false })")
        page.evaluate(FINGER, ["pointerdown", 1, lx, y])
        page.evaluate(FINGER, ["pointermove", 1, lx + dx, y + dy])
        page.wait_for_function("Math.hypot(player.x - 14, player.y - 26) > 0.7")
        at = page.evaluate("[Math.atan2(player.y - 26, player.x - 14), player.a, player.spr]")
        page.evaluate(FINGER, ["pointerup", 1, lx + dx, y + dy])
        return at
    for dx, dy, way in ((0, -45, 0), (45, 0, math.pi / 2), (0, 45, math.pi), (-45, 0, -math.pi / 2)):
        a, view, _ = moved(dx, dy)
        assert view == pytest.approx(-1)  # walking never turns the view
        assert abs(math.remainder(a - (-1 + way), 2 * math.pi)) < 0.05, (dx, dy, a)
    assert moved(0, -100)[2] is True  # past the ring: a sprint
    page.wait_for_function("player.breath < 1")
    # The camera looks where the player looks, from behind.
    frames(page)
    assert page.evaluate("""() => { const d = G3D.cam.getWorldDirection(G3D.cam.position.clone()), p = G3D.cam.position;
      return Math.abs(Math.atan2(d.z, d.x) - player.a) < 0.01 && (player.x - p.x) * Math.cos(player.a) + (player.y - p.z) * Math.sin(player.a) > 2; }""")
    # Both thumbs at once: it walks on along the turning view.
    page.evaluate("Object.assign(player, { x: 14, y: 26 })")
    page.evaluate(FINGER, ["pointerdown", 1, lx, y])
    page.evaluate(FINGER, ["pointermove", 1, lx, y - 45])
    page.evaluate(FINGER, ["pointerdown", 2, w * 0.7, y])
    page.evaluate(FINGER, ["pointermove", 2, w * 0.7 + 60, y])
    assert page.evaluate("player.a") == pytest.approx(-0.4)
    page.evaluate("Object.assign(player, { x: 14, y: 26 })")
    page.wait_for_function("Math.hypot(player.x - 14, player.y - 26) > 0.7")
    assert page.evaluate("Math.atan2(player.y - 26, player.x - 14)") == pytest.approx(-0.4, abs=0.05)
    page.evaluate(FINGER, ["pointerup", 1, lx, y - 45])
    assert page.evaluate("joy === null && eye !== null")
    assert page.errors == []


def test_only_the_yard_itself_hides_people(play):
    """A7, A8, A9, as Eero changed A7 (#973): no rule hides someone round a corner, only what stands in the way does."""
    page = play()
    page.tap("#hide")
    page.evaluate(f"""{STILL} window.wall = {{ x: 12, y: 19, w: 4, h: 1 }}; SOLIDS.length = 0; BUSHES.length = 0; SOLIDS.push(wall);
      startSeek(); Object.assign(seeker, {{ x: 14, y: 40, a: Math.PI / 2, freeze: 99, bt: 0 }});
      window.others = bots.filter(b => b !== seeker); step = () => {{}};
      Object.assign(player, {{ x: 14, y: 24, a: -Math.PI / 2 }}); others.forEach((b, i) => Object.assign(b, {{ x: 27, y: 38 - i, moving: 0 }}));
      Object.assign(others[0], {{ x: 14, y: 16, bt: 0 }}); player.bt = 0; others.forEach(b => b.bt = 0);""")
    name = page.evaluate("others[0].name")
    seen = words(page)
    # Behind the wall: they stand there, but the wall covers them, so no name gives them away.
    assert name not in seen and page.evaluate("figures().length") == page.evaluate("people.length")
    # Round its corner, hidden from the player's own eyes but not from the picture: no rule hides them.
    page.evaluate("Object.assign(player, { x: 11.7, y: 20.2 }); Object.assign(others[0], { x: 14, y: 13 }); Object.assign(wall, { x: 8, y: 19, w: 4, h: 1 })")
    frames(page)
    assert page.evaluate("!canSee(player, others[0]) && cameraSees(others[0])") is True, page.evaluate("[G3D.cam.position.x, G3D.cam.position.z]")
    assert name in words(page)
    # A gravestone is low: someone well behind it shows over it, with the name; someone right behind it does not.
    page.evaluate("""Object.assign(player, { x: 14, y: 24 }); Object.assign(wall, { x: 12, y: 19, w: 4, h: 0.35, k: 'hauta' });
      Object.assign(others[0], { x: 14, y: 13 })""")
    assert name in words(page) and page.evaluate("canSee(player, others[0])") is False
    page.evaluate("others[0].y = 18.5")
    assert name not in words(page)
    page.evaluate("delete wall.k; others[0].y = 13")
    # Someone deep in a bush still is not seen from afar.
    page.evaluate("BUSHES.push({ x: 14, y: 13, r: 1.2 })")
    assert name not in words(page) and page.evaluate("figures().includes(people.indexOf(others[0]))") is False
    page.evaluate("BUSHES.length = 0; Object.assign(player, { x: 14, y: 24 }); Object.assign(others[0], { x: 14, y: 16 })")
    # The wall away: there they are, with their name.
    page.evaluate("SOLIDS.length = 0")
    assert name in words(page)
    assert page.evaluate("figures().includes(people.indexOf(others[0]))")
    # Turned so they are out of the picture yet still seen: a sign at that edge, and the name by it.
    page.evaluate("""() => { const out = () => { G3D.draw([player], 0.016, true); const q = G3D.project(others[0].x, others[0].y, 1.55); return !q || q.x < 0; };
      while (!out()) player.a += 0.05; }""")
    assert page.evaluate("canSee(player, others[0])")
    assert name in words(page)
    assert page.evaluate("arrows") > 0
    assert page.evaluate("spotOn(others[0], 1.55).x") < 120
    # The base has its sign in Kirkkis only.
    assert "⛪" in words(page)
    page.evaluate("mode = 'hippa'")
    assert "⛪" not in words(page)
    page.evaluate("mode = 'piilosta'")
    assert "⛪" not in words(page)
    assert page.errors == []


@pytest.mark.parametrize("mode", ["kirkkis", "piilosta", "hippa"])
def test_eyes_shut_while_the_player_counts(play, mode):
    """A10"""
    page = play()
    page.tap(f"#modes button[data-mode={mode}]")
    page.tap("#seek")
    assert "Silmät kiinni!" in words(page)
    names = page.evaluate("bots.map(b => b.name)")
    assert not set(names) & set(words(page))
    # Nothing of the yard: every pixel of the layer over it is opaque.
    assert page.evaluate("""() => { draw(); const d = x.getImageData(0, 0, c.width, c.height).data;
      for (let i = 3; i < d.length; i += 4) if (d[i] < 250) return false; return true; }""")
    at = page.evaluate("[player.x, player.y, player.a]")
    page.evaluate(FINGER, ["pointerdown", 1, 90, 450])
    page.evaluate(FINGER, ["pointermove", 1, 90, 380])
    page.evaluate(FINGER, ["pointerdown", 2, 250, 450])
    page.evaluate(FINGER, ["pointermove", 2, 330, 450])
    frames(page, 10)
    assert page.evaluate("[player.x, player.y, player.a]") == at
    assert page.errors == []


def test_turning_the_phone_keeps_the_round(play):
    """A11"""
    page = play()
    page.tap("#hide")
    page.evaluate(f"{STILL} timer = 60; Object.assign(player, {{ x: 14, y: 26, a: -1 }}); collide(player)")
    page.evaluate(FINGER, ["pointerdown", 1, 90, 450])
    at = page.evaluate("[player.x, player.y]")
    turn(page, WIDE)
    page.wait_for_function("innerWidth === 740 && W === 740")
    frames(page)
    assert page.evaluate("""[phase, player.x, player.y, player.a, joy, wide, document.getElementById('g').clientWidth,
      document.getElementById('g').clientHeight, Math.abs(G3D.cam.aspect - 740 / 360) < 0.02]""") \
        == ["count", *at, -1, None, True, 740, 360, True]
    assert page.errors == []


def test_the_saves_of_v14_are_read_and_kept(play):
    """A12"""
    saves = {"tilasto": {"kierrokset": 12, "pelastuit": 5, "kirkattiin": 3, "kirkkasit": 4},
             "tilasto-hippa": {"kierrokset": 7, "selvisit": 2, "jait": 3, "hippasit": 9}, "moodi": "hippa", "kentta": "metsa"}
    page = play(saves=saves)
    assert page.evaluate("[mode, mapId, stats.kierrokset, statsH.hippasit]") == ["hippa", "metsa", 12, 9]
    for k, v in saves.items():
        assert page.evaluate("k => JSON.parse(localStorage.getItem('ai-pelit:kirkkis:' + k))", k) == v
    assert page.errors == []


NO_GL = """const real = HTMLCanvasElement.prototype.getContext;
HTMLCanvasElement.prototype.getContext = function (t, ...a) { return /webgl/.test(t) ? null : real.call(this, t, ...a); };"""


# v17 (#1175): why the 3D picture does not start, as a page script and as the words the phone shows. ONCE: only on the first load.
ONCE = "if (!sessionStorage.getItem('broke')) { sessionStorage.setItem('broke', 1); %s }"
NO_GROUND = """const real = HTMLCanvasElement.prototype.getContext;
HTMLCanvasElement.prototype.getContext = function (t, ...a) { return t === '2d' && !this.id ? null : real.call(this, t, ...a); };"""
WHYS = {"no webgl": (NO_GL, "Puhelin ei antanut 3D-grafiikkaa"), "no library": (None, "3D-osan lataus katkesi"), "no memory": (NO_GROUND, "Piirto katkesi")}


def broken(page, why, times=99):
    """The 3D picture does not start on the page's first `times` loads (1 or all)."""
    script, left = WHYS[why][0], [times]
    if script:
        page.add_init_script(ONCE % script if times == 1 else script)
        return

    def cut(route):
        left[0] -= 1
        route.abort() if left[0] >= 0 else route.continue_()
    page.route("**/three.module.js", cut)


@pytest.mark.parametrize("why", WHYS)
def test_a_phone_that_cannot_draw_says_why(play, why):
    """A14, #1175: it has tried once more by itself, tells the reason and offers another try."""
    page = play(before=lambda p: broken(p, why), ready=False)
    page.wait_for_function("document.querySelector('#vika button')", timeout=20000)
    text = page.locator("#vika").inner_text()
    assert text.startswith("3D-kuva ei käynnistynyt. " + WHYS[why][1]) and "Yritä uudelleen" in text, text
    assert page.locator("#hide").is_disabled() and page.locator("#seek").is_disabled() and page.locator("#multi").is_disabled()
    page.evaluate("window.same = 1")
    page.wait_for_timeout(2500)
    assert page.evaluate("window.same") == 1  # not again by itself
    with page.expect_navigation():
        page.tap("#vika button")
    assert page.errors == []


@pytest.mark.parametrize("why", WHYS)
def test_a_3d_picture_that_failed_once_starts_by_itself(play, why):
    """#1175: one cut download or one refusal is not the end."""
    page = play(before=lambda p: broken(p, why, 1), ready=False)
    page.wait_for_function("G3D.failed", timeout=20000)
    page.wait_for_function("window.G3D?.ok && document.getElementById('vika').hidden", timeout=20000)
    page.tap("#hide")
    page.wait_for_function("G3D.ok && phase === 'count'")
    assert page.errors == []


@pytest.mark.parametrize("who", [0, 1])
def test_a_phone_whose_3d_fails_on_the_room_page_stays_in_the_room(site, browser, who):
    """#1175, as on the iPhone: the 3D fails on the game's first load inside the room; then a round is played on both."""
    shutil.copytree(ROOT / "games" / "kirkkis", site.games / "kirkkis", dirs_exist_ok=True)
    site.build()
    relay, pages = Relay(), []
    game = "document.getElementById('game').contentWindow"
    for i, name in enumerate(("Eero", "Aino")):
        ctx = browser.new_context(viewport=UP, is_mobile=True, has_touch=True, service_workers="block")
        ctx.add_init_script("window.__aiPelitHuoneSivu = true;")
        ctx.add_init_script(f"localStorage.setItem('ai-pelit:_pelaaja:nimi', {json.dumps(json.dumps(name))})")
        page = ctx.new_page()
        relay.attach(page)
        if i == who:
            page.add_init_script("if (window.top !== window) { " + ONCE % NO_GL + " }")
        page.goto(site.url + URL + (f"?huone={code}" if i else ""))
        if not i:
            page.wait_for_function("G3D.ok", timeout=20000)
            page.evaluate("AiPelitRooms.create()")
        page.wait_for_url("**/huone/**")
        page.wait_for_function(f"{game}.sessionStorage.getItem('ai-pelit:kirkkis:uusi3d') || {i} !== {who}", timeout=20000)
        page.wait_for_function(f"{game}.G3D?.ok && {game}.AiPelitRooms.joined", timeout=20000)
        code = page.evaluate(f"{game}.AiPelitRooms.code")
        pages.append(page)
    host, aino = pages
    host.wait_for_function(f"{game}.AiPelitRooms.isHost && {game}.AiPelitRooms.members.filter(m => m.on).length === 2")
    host.frame_locator("#game").locator("#aipr-start").click()
    for p in pages:
        p.wait_for_function(f"{game}.eval('racing() && G3D.ok')", timeout=10000)
        p.context.close()


def test_a_guest_whose_3d_breaks_mid_round_comes_back_to_it(site, browser):
    """#1175: the page loads anew and the round goes on with the same player."""
    host, aino = phones(site, browser, seeker=0)
    aino.wait_for_function("G3D.ok")
    aino.evaluate("window.old = 1; G3D.failed = true")
    aino.wait_for_function("!window.old && window.G3D?.ok && racing() && player.name === 'Aino'", timeout=20000)
    assert host.evaluate("racing() && people.length") == 5
    for p in (host, aino):
        p.context.close()


def test_a_host_whose_3d_breaks_mid_search_does_not_take_the_round_away(site, browser):
    """#1175: its reload would end the others' round, so it only tells."""
    host, aino = phones(site, browser, seeker=1)
    host.evaluate("timer = 0")
    host.wait_for_function("phase === 'seek'")
    host.evaluate(SPY)
    host.evaluate("window.old = 1; G3D.failed = true; G3D.why = 'Testi'")
    host.wait_for_timeout(2000)
    host.evaluate(FINGER, ["pointerdown", 1, 90, 450])
    assert "3D-kuva ei käynnistynyt" in words(host)
    assert host.evaluate("window.old && racing()") and aino.evaluate("racing()")
    for p in (host, aino):
        p.context.close()


def test_a_slow_library_shows_loading_and_then_plays(play):
    """A14"""
    held = []
    page = play(before=lambda p: p.route("**/three*.js", lambda route: held.append(route) if not held else route.continue_()), ready=False)
    frames(page)
    assert page.locator("#vika").inner_text() == "Ladataan 3D-maailmaa…"
    assert page.locator("#hide").is_disabled()
    for route in list(held):
        route.continue_()
    page.wait_for_function("G3D.ok", timeout=20000)
    page.tap("#hide")
    frames(page)
    assert page.locator("#vika").is_hidden()
    assert page.evaluate("figures().length") >= 1
    assert page.errors == []


def test_a_picture_lost_mid_round_comes_back(play):
    """A14: alone the round waits for it, and a tap goes to the menu."""
    page = play()
    page.tap("#hide")
    page.evaluate(f"{STILL} timer = 60; window.gl = G3D.rd.getContext().getExtension('WEBGL_lose_context'); gl.loseContext()")
    page.wait_for_function("G3D.lost")
    assert "3D-kuva katkesi. Palautetaan…" in words(page)
    t = page.evaluate("timer")
    frames(page, 10)
    assert page.evaluate("timer") == t
    page.wait_for_timeout(300)
    page.evaluate("gl.restoreContext()")
    page.wait_for_function(f"G3D.ok && timer < {t}")
    frames(page, 5)
    # The yard is really drawn again, not one flat colour.
    assert page.evaluate("""() => { draw(); const t = document.createElement('canvas'); t.width = 36; t.height = 64; const q = t.getContext('2d');
      q.drawImage(document.getElementById('g'), 0, 0, 36, 64); const d = q.getImageData(0, 0, 36, 64).data, s = new Set();
      for (let i = 0; i < d.length; i += 4) s.add(d[i] >> 4 << 8 | d[i + 1] >> 4 << 4 | d[i + 2] >> 4); return s.size; }""") > 20
    page.evaluate("gl.loseContext()")
    page.wait_for_function("G3D.lost")
    page.evaluate(FINGER, ["pointerdown", 1, 90, 450])
    assert page.evaluate("phase") == "menu"
    assert page.errors == []


def test_a_round_with_friends_shows_each_from_behind_their_own_player(site, browser):
    """A13"""
    host, aino = phones(site, browser, seeker=1)
    aino.wait_for_function("G3D.ok && phase === 'count'")
    for p in (host, aino):
        frames(p)
    where = """() => { const c = G3D.cam.position; return Math.hypot(c.x - player.x, c.z - player.y) < 3.7; }"""
    assert host.evaluate(where) and aino.evaluate(where)
    assert host.evaluate("player.name") == "Eero" and aino.evaluate("player.name") == "Aino"
    # The host's own figure and, close by at the base, the counting friend's.
    host.evaluate("Object.assign(player, { x: seeker.x + 1.2, y: seeker.y + 1.2 }); player.a = Math.atan2(-1, -1)")
    host.wait_for_function("[...G3D.rigs].filter(([, g]) => g.man.visible).some(([p]) => p === seeker)")
    # A phone that only watches this guest moves nobody itself: it follows where the host says the guest is.
    host.evaluate("startSeek()")
    aino.wait_for_function("phase === 'seek'")
    aino.evaluate("Object.defineProperty(R, 'watching', { get: () => true }); player.x = 1; player.y = 1")
    aino.wait_for_function("Math.hypot(player.x - 1, player.y - 1) > 2")
    frames(aino)
    assert aino.evaluate(where)
    errors = [e for p in (host, aino) for e in p.errors]
    assert not errors, errors
    for p in (host, aino):
        p.context.close()


def test_no_stray_glow_for_someone_moving_beside_the_player(play):
    """The white glow at the screen's edge is gone (#973): the 2D layer draws the same with and without them."""
    page = play()
    page.tap("#hide")
    page.evaluate(f"""{STILL} SOLIDS.length = 0; BUSHES.length = 0; startSeek(); step = () => {{}}; msgT = 0;
      Object.assign(player, {{ x: 14, y: 24, a: -Math.PI / 2, bt: 0 }}); prints.length = 0;
      bots.forEach((b, i) => Object.assign(b, {{ x: 27, y: 38 - i, a: Math.PI / 2, moving: 0, bt: 0 }}));
      window.pic = () => {{ draw(); return c.toDataURL(); }}; Object.assign(bots[0], {{ x: 20, y: 24.6 }});""")
    frames(page)
    still = page.evaluate("pic()")
    page.evaluate("bots[0].moving = 2")
    assert page.evaluate("glimpses(player, bots[0])")
    assert page.evaluate("pic()") == still
    assert page.errors == []


def test_a_host_that_cannot_draw_takes_everyone_back_to_the_room(site, browser):
    """A14, in a room: the host's 3D fails once the round has started, in the first count."""
    host, aino = phones(site, browser, seeker=1)
    host.evaluate("G3D.failed = true")
    for p in (host, aino):
        p.wait_for_function("!racing() && AiPelitRooms.inRoom", timeout=8000)
    host.locator("#aipr-start").wait_for(state="visible")
    assert aino.evaluate("AiPelitRooms.members.filter(m => m.on).length") == 2
    errors = [e for p in (host, aino) for e in p.errors]
    assert not errors, errors
    for p in (host, aino):
        p.context.close()
