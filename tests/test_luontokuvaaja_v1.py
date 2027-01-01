"""Luontokuvaaja v1 (#1138): walk quietly through six places and photograph their animals.

The rules (world.js is plain functions) run in the page on trips of their own; the rest is played with
fingers. A1... are the acceptance cases on the issue."""
import json
import shutil

import pytest

from conftest import ROOT, turn

pytestmark = pytest.mark.alone
URL = "games/luontokuvaaja/v1/"
KEY = "ai-pelit:luontokuvaaja:"
FINGER = """([t, id, x, y]) => document.getElementById('c').dispatchEvent(new PointerEvent(t,
  { pointerId: id, clientX: x, clientY: y, bubbles: true, pointerType: 'touch' }))"""
# bare(n): a trip without plants, land forms or other animals but one of each kind, far away.
# put(g, id, d): that animal d metres in front, side on and calm. aim(g, q, zoom): the view straight at it.
TOOLS = r"""
const bare = (n, seed = 3) => { const g = newTrip(n, seed); g.plants = []; g.grass = []; g.solids = []; g.screens = []; g.h = () => 1; g.x = 0; g.z = 20; g.y = g.place.under ? 4 : 1 + EYE; g.beasts = g.place.animals.map(id => g.beasts.find(q => q.id === id)); g.beasts.forEach((q, i) => { q.x = 500 + i * 99; q.z = 500; q.far = 999; q.spots = null; }); return g; };
const put = (g, id, d) => { const q = g.beasts.find(q => q.id === id); Object.assign(q, { x: g.x, z: g.z - d, y: g.place.under ? 3.5 : q.A.move === 'whale' ? 1 : 1, yaw: Math.PI / 2, act: 'idle', t: 0, len: 999, next: 999, alarm: 0, home: [g.x, g.z - d], far: d }); return q; };
const aim = (g, q, zoom = 2.5) => { const dx = q.x - g.x, dz = q.z - g.z, dy = q.y + q.A.tall / 2 + rise(q) - g.y; return { x: g.x, y: g.y, z: g.z, yaw: Math.atan2(-dx, -dz), pitch: Math.atan2(dy, Math.hypot(dx, dz)), zoom }; };
const full = A => A.r * 11;
"""


def rules(page, body):
    return page.evaluate("() => {" + TOOLS + body + "}")


def open_game(site, context, **saves):
    if not (site.games / "luontokuvaaja").exists():
        shutil.copytree(ROOT / "games" / "luontokuvaaja", site.games / "luontokuvaaja")
        site.build()
    page = context.new_page()
    # back.js's full screen comes some time after the tap and its resize lifts the fingers.
    page.add_init_script("Element.prototype.requestFullscreen = () => Promise.resolve()")
    page.errors = []
    page.on("pageerror", lambda e: page.errors.append(str(e)))
    page.goto(site.url)
    page.evaluate("s => { for (const k in s) localStorage.setItem(k, s[k]); }", {KEY + k: json.dumps(v) for k, v in saves.items()})
    page.goto(site.url + URL)
    page.wait_for_function("window.G3D && G3D.ready && !!faces.hirvi")
    return page


@pytest.fixture
def page(site, context):
    p = open_game(site, context)
    yield p
    assert p.errors == []


def start(page):
    page.tap("#paikat button")
    page.wait_for_function("mode === 'play'")
    page.evaluate("window.HOLD = true")   # from here on the test moves the time


def test_a1_six_different_terrains_each_with_four_animals_of_its_own(page):
    places = page.evaluate("PLACES.map(p => [p.id, p.sky, p.ground.join(), p.plants.map(q => q[0]).join(), p.animals])")
    assert len(places) == 6
    for column in range(4):
        assert len({p[column] for p in places}) == 6
    animals = [a for p in places for a in p[4]]
    assert len(animals) == len(set(animals)) == 24
    assert page.evaluate("PLACES.filter(p => p.under).length") == 1
    # Every trip has all its animals, on land they can stand on, and the first kind is in sight.
    assert rules(page, """const bad = []; for (let n = 0; n < 6; n++) for (let s = 1; s <= 12; s++) { const g = newTrip(n, s);
      for (const id of g.place.animals) if (g.beasts.filter(q => q.id === id).length !== ANIMALS[id].n) bad.push([n, s, id]);
      for (const q of g.beasts) if (q.A.move !== 'whale' && g.h(q.x, q.z) < 0) bad.push([n, s, q.id, 'wet']);
      const q = g.beasts[0]; if (!shows(g, g.x, g.y, g.z, q) || !project({ ...g, zoom: 1 }, q.x, q.y, q.z)) bad.push([n, s, 'first not in sight']); } return bad;""") == []


def test_a2_a_photo_of_an_animal_gives_stars_and_goes_to_the_album(page):
    start(page)
    page.evaluate("() => {" + TOOLS + """ trip = bare(0); const q = put(trip, 'hirvi', 15); q.act = 'special'; q.t = 1.5;
      const v = aim(trip, q); trip.yaw = v.yaw; trip.pitch = v.pitch; }""")
    page.tap("#kamera")
    page.evaluate("setZoom(1); tickFrame(0)")
    page.locator("#laukaisin").dispatch_event("pointerdown")
    assert page.evaluate("trip.film") == 11
    assert page.inner_text("#vedos b") == "★★★" and "mylvii" in page.inner_text("#vedos")
    saved = json.loads(page.evaluate(f"localStorage.getItem('{KEY}tahdet')"))
    assert saved["hirvi"]["stars"] == 3
    # The picture is a real one: the moose's brown in the middle, not one flat colour.
    spread = page.evaluate("""async () => { const i = new Image(); i.src = JSON.parse(localStorage.getItem('ai-pelit:luontokuvaaja:kuva:hirvi')); await i.decode();
      const c = document.createElement('canvas'); c.width = c.height = 200; const x = c.getContext('2d'); x.drawImage(i, 0, 0);
      const at = (a, b) => [...x.getImageData(a, b, 1, 1).data].slice(0, 3); return [at(100, 100), at(100, 15)]; }""")
    assert sum(spread[0]) + 150 < sum(spread[1])
    # Nothing in the picture: a shot is used, no star.
    page.evaluate("shotT = 0; trip.yaw += Math.PI; tickFrame(0)")
    page.locator("#laukaisin").dispatch_event("pointerdown")
    assert page.evaluate("trip.film") == 10 and "ei ole eläintä" in page.inner_text("#vedos")


def test_a3_two_thumbs_walk_and_look_at_once_and_the_view_never_moves_by_itself(page):
    start(page)
    page.evaluate("() => {" + TOOLS + "trip = bare(0); }")
    page.evaluate(FINGER, ["pointerdown", 1, 80, 560])
    page.evaluate(FINGER, ["pointerdown", 2, 280, 400])
    page.evaluate(FINGER, ["pointermove", 1, 80, 500])
    before = page.evaluate("[trip.z, trip.yaw]")
    page.evaluate(FINGER, ["pointermove", 2, 220, 400])
    page.evaluate("for (let i = 0; i < 30; i++) tickFrame(1 / 30)")
    z, yaw = page.evaluate("[trip.z, trip.yaw]")
    assert before[0] - z > 1.5 and yaw != before[1]
    page.evaluate(FINGER, ["pointerup", 2, 220, 400])
    looks = page.evaluate("(() => { const s = new Set(); for (let i = 0; i < 40; i++) { tickFrame(1 / 30); s.add([G3D.cam.rotation.x, G3D.cam.rotation.y, G3D.cam.rotation.z, (G3D.cam.position.y - trip.h(trip.x, trip.z)).toFixed(4)].join()); } return s.size; })()")
    assert looks == 1


def test_a3_the_camera_goes_up_and_down_while_the_other_thumb_walks(page):
    """Real touches: a phone sends no click for a second finger, so the button must answer the press."""
    start(page)
    cdp = page.context.new_cdp_session(page)
    thumb = {"x": 80, "y": 560, "id": 1}

    def touch(kind, *points):
        cdp.send("Input.dispatchTouchEvent", {"type": kind, "touchPoints": list(points)})

    touch("touchStart", {**thumb, "y": 590})
    touch("touchMove", thumb)
    for raised in (True, False):
        box = page.locator("#kamera").bounding_box()
        touch("touchStart", thumb, {"x": box["x"] + box["width"] / 2, "y": box["y"] + box["height"] / 2, "id": 2})
        touch("touchEnd", {"x": box["x"] + box["width"] / 2, "y": box["y"] + box["height"] / 2, "id": 2})
        page.wait_for_timeout(50)
        assert page.evaluate("[up, !!stick, stickInput()[1] !== 0, trip.film, mode]") == [raised, True, True, 12, "play"]
    touch("touchEnd")
    assert page.evaluate("stick") is None


def test_a4_walking_scares_an_animal_and_sneaking_or_hiding_gets_closer(page):
    # How near each animal lets one come before it runs: walking, sneaking with stops when it looks up.
    near = rules(page, """const out = {}; for (const [n, p] of PLACES.entries()) for (const id of p.animals) { if (ANIMALS[id].move === 'whale') continue; out[id] = ['walk', 'sneak'].map(how => {
      const g = bare(n), q = put(g, id, 45); q.act = 'idle'; let least = 99; for (let i = 0; i < 30 * 200 && q.act !== 'flee' && least > q.A.r * 2; i++) { q.t = 0; q.next = 999; g.time = 99; step(g, 1 / 30, 0, how === 'walk' ? -1 : q.alarm > 0.3 || q.far < full(q.A) ? 0 : -0.5); least = Math.min(least, q.far); if (how === 'sneak' && q.far < full(q.A) && i > 30 * 150) break; }
      return [least / q.A.r, q.act === 'flee']; }); } return out;""")
    for animal, ((walk, ran), (sneak, ran_too)) in near.items():
        assert ran and walk > (8 if animal == 'vuokkokala' else 12), animal   # too far for a good picture, except the tiny clownfish
        assert not ran_too and sneak <= 11, animal   # near enough for three stars, and it stays
    # A wall between, or tall grass around: noticed from nearer.
    assert rules(page, """const g = bare(0), q = put(g, 'karhu', 9), far = reach(g, q); g.screens = [{ x: 0, z: 15, see: 3, top: 9 }]; g.seeT = 0; q.seeT = 0; notice(g, q, 0.1);
      const hidden = reach(g, q); g.screens = []; q.hidden = false; g.inGrass = true; return [hidden < far * 0.5, reach(g, q) < far * 0.7];""") == [True, True]


def test_a4_the_warning_stays_long_enough_to_read(page):
    """An animal wary for one picture only still leaves the words up for over a second."""
    shown = page.evaluate("""() => { begin(0); const told = [], real = cx.fillText; cx.fillText = function (t, ...a) { told.push(t); real.call(cx, t, ...a); };
        const q = trip.beasts[0]; trip.beasts = [q]; trip.x = q.x; trip.z = q.z + 12; trip.yaw = 0; trip.pitch = 0; q.act = 'idle'; let n = 0;
        q.alarm = 0.6; hud(0.05); if (told.includes('Pysähdy! Se huomasi jotain.')) n++;
        for (let i = 0; i < 60; i++) { q.alarm = 0; told.length = 0; hud(0.05); if (told.includes('Pysähdy! Se huomasi jotain.')) n++; } return n * 0.05; }""")
    assert 1.2 < shown < 2


def test_a3_one_never_walks_inside_a_spruce(page):
    """From every side the eye stays outside the branches at its own height."""
    near = page.evaluate("""() => { const g = newTrip(0, 5); let least = 9;
        for (const p of g.plants.filter(p => p.kind === 'kuusi').slice(0, 20)) for (let a = 0; a < 6.2; a += 0.8) {
          g.x = p.x + Math.sin(a) * 4; g.z = p.z + Math.cos(a) * 4; g.yaw = a; g.beasts = [];
          for (let i = 0; i < 90; i++) { step(g, 1 / 30, 0, -1, false); g.time = 200; const e = Math.hypot(g.x - p.x, g.z - p.z), up = (g.y - g.h(p.x, p.z)) / p.s; least = Math.min(least, e / p.s - Math.max(0, 1.35 * (1 - (up - 0.55) / 1.9))); } }
        return least; }""")
    assert near > 0.1


def test_a5_under_water_one_swims_where_one_looks_but_not_through_the_bottom_or_the_top(page):
    up, down, level = rules(page, """return [1, -1, 0].map(way => { const g = newTrip(4, 2); g.beasts = []; g.solids = []; g.pitch = way; const y = g.y; let worst = 9; for (let i = 0; i < 900; i++) { step(g, 1 / 30, 0, -1); worst = Math.min(worst, g.y - g.h(g.x, g.z), g.place.under - g.y); } return [g.y - y, worst, g.y]; });""")
    assert up[0] > 2 and up[2] == pytest.approx(10.4) and down[1] >= 0.59 and up[1] >= 0.59
    assert down[2] < up[2] - 4


def test_a6_every_animal_can_give_three_stars_and_only_at_its_moment(page):
    bad = rules(page, """const bad = []; for (const [n, p] of PLACES.entries()) for (const id of p.animals) { const g = bare(n), q = put(g, id, full(ANIMALS[id]));
      for (const t of [0.5, 1.8, 3]) { q.act = 'special'; q.t = t; const j = judge(g, aim(g, q), q); if (!j || j.stars !== 3) bad.push([id, t, j && j.points, j && j.why]); }
      q.act = 'idle'; q.t = 0; const j = judge(g, aim(g, q), q); if (!j || j.stars !== 2) bad.push([id, 'calm', j && j.points]); } return bad;""")
    assert bad == []


def test_a6_what_spoils_a_picture_is_told(page):
    told = rules(page, """const g = bare(0), q = put(g, 'hirvi', 15), v = aim(g, q), tell = (w = v) => { const j = judge(g, w, q); return j && j.why; }, out = {};
      out.good = tell(); out.far = tell({ ...v, zoom: 1 }); out.cut = tell({ ...v, yaw: v.yaw + 0.17 }); out.away = tell({ ...v, yaw: v.yaw + 1 });
      q.yaw = Math.PI; out.back = tell(); q.yaw = 1.5; g.screens = [{ x: 0.5, z: 12, see: 0.6, top: 9 }]; out.tree = tell(); g.screens = [{ x: 0, z: 12, see: 9, top: 9 }]; out.wall = tell(); return out;""")
    assert told == {"good": "Hyvä! Odota vielä erikoista hetkeä", "far": "Liian kaukana", "cut": "Ei mahtunut kuvaan", "away": None, "back": "Se katsoo poispäin", "tree": "Jotain on edessä", "wall": None}


def test_a6_the_moment_is_announced_and_comes_to_every_animal_left_in_peace(page):
    assert rules(page, """const bad = []; for (const [n, p] of PLACES.entries()) for (const id of p.animals) { const g = bare(n), q = put(g, id, 30); q.next = 2; const acts = []; for (let i = 0; i < 30 * 12; i++) { step(g, 1 / 30, 0, 0); if (acts.at(-1) !== q.act) acts.push(q.act); }
      const k = acts.indexOf('special'); if (k < 1 || acts[k - 1] !== 'cue') bad.push([id, acts]); } return bad;""") == []


def test_a7_a_trip_ends_once_at_twelve_shots_or_four_minutes(page):
    assert rules(page, """const g = bare(0), v = { ...g, zoom: 1 }; for (let i = 0; i < 20; i++) shoot(g, v); const t = g.time; step(g, 1, 0, 0);
      const h = bare(0); h.film = 1; h.time = 0.01; shoot(h, v); step(h, 0.02, 0, 0); const k = bare(0); for (let i = 0; i < 30 * 241; i++) step(k, 1 / 30, 0, 0);
      return [g.film, g.over, g.time === t, h.film, h.over, k.over, k.time, k.film, shoot(k, v)];""") == [0, True, True, 0, True, True, 0, 12, None]
    start(page)
    ends = page.evaluate("""() => { let n = 0; const real = finish; finish = () => { n++; real(); }; trip.time = 0.01; for (let i = 0; i < 90; i++) tickFrame(0.05); return [n, mode, document.getElementById('loppu').hidden]; }""")
    assert ends == [1, "end", False]
    page.tap("#uudestaan") if page.is_visible("#uudestaan") else page.tap("#eteenpain")
    assert page.evaluate("[mode, trip.film, trip.time, trip.over, Object.keys(taken).length]") == ["play", 12, 240, False, 0]


def test_a8_six_stars_open_the_next_place_and_the_album_survives_a_reload(site, context):
    stars = {"hirvi": {"stars": 3, "points": 95}, "kurki": {"stars": 2, "points": 80}}
    page = open_game(site, context, tahdet=stars, osattu=True)
    assert page.evaluate("[...document.querySelectorAll('#paikat button')].map(b => b.disabled)") == [False] + [True] * 5
    start(page)
    # A worse picture keeps the better one; a better one replaces it.
    page.evaluate("() => {" + TOOLS + """ trip = bare(0); setCamera(true); setZoom(1); for (const [id, calm] of [['hirvi', true], ['karhu', true]]) { trip.beasts.forEach(q => { q.x = 500; }); const q = put(trip, id, full(ANIMALS[id])), v = aim(trip, q); trip.yaw = v.yaw; trip.pitch = v.pitch; shotT = 0; press(); } }""")
    page.reload()
    page.wait_for_function("window.G3D && G3D.ready && !!faces.hirvi")
    assert page.evaluate("[album.hirvi.points, album.karhu.stars, album.kurki.stars]") == [95, 2, 2]
    assert page.evaluate("[...document.querySelectorAll('#paikat button')].map(b => b.disabled)") == [False, False] + [True] * 4
    page.tap("#albumiin")
    assert page.evaluate("document.querySelectorAll('#kuvat .puuttuu').length") == 1
    page.tap("#kuvat .kortti:nth-child(4)")
    assert "takajaloilleen" in page.inner_text("#tieto")
    assert page.errors == []


def test_a8_a_full_storage_drops_the_picture_and_keeps_the_stars(page):
    start(page)
    page.evaluate("() => {" + TOOLS + """ const real = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (k.includes(':kuva:')) throw new DOMException('full', 'QuotaExceededError'); return real.call(this, k, v); };
      trip = bare(0); const q = put(trip, 'hirvi', 15), v = aim(trip, q); trip.yaw = v.yaw; trip.pitch = v.pitch; setCamera(true); setZoom(1); press(); }""")
    page.reload()
    page.wait_for_function("window.G3D && G3D.ready && !!faces.hirvi")
    assert page.evaluate("[album.hirvi.stars, localStorage.getItem('ai-pelit:luontokuvaaja:kuva:hirvi')]") == [2, None]
    page.tap("#albumiin")
    assert page.is_visible("#kuvat")


def test_a9_the_whole_album_stays_under_the_limit_for_joined_phones(page):
    start(page)
    # The busiest pictures there are: noise. Each of the 24 is at most this long.
    longest = page.evaluate("""() => { const c = document.createElement('canvas'); c.width = c.height = 200; const x = c.getContext('2d'), im = x.createImageData(200, 200); for (let i = 0; i < im.data.length; i++) im.data[i] = i % 4 === 3 ? 255 : (i * 7919 % 251); x.putImageData(im, 0, 0);
      const real = Math.max(...PLACES.map((p, n) => { begin(n); tickFrame(0.03); return small(G3D.photo(frameSide(), 200)).length; })); return [small(c).length, real]; }""")
    assert longest[1] <= 7000 and longest[0] < 20000
    assert 24 * 7000 + 3000 < 200_000


def test_a7_leaving_right_after_the_last_shot_still_shows_the_pictures(page):
    """The trip is over but its results are not up yet: the menu button shows them, and the shutter does nothing more."""
    seen = page.evaluate("""() => { begin(0); trip.time = 0.01; tickFrame(0.05); setCamera(true); press(); const white = flash;
        document.getElementById('tauko').click(); return [trip.over, white, mode, document.getElementById('loppu').hidden]; }""")
    assert seen == [True, 0, "end", False]


@pytest.mark.parametrize("size", [(360, 640), (740, 360)], ids=["portrait", "landscape"])
def test_a9_everything_fits_and_turning_keeps_the_trip(site, context, size):
    page = open_game(site, context, tahdet={"hirvi": {"stars": 3, "points": 95}, "karhu": {"stars": 3, "points": 95}})
    page.set_viewport_size({"width": size[0], "height": size[1]})
    outside = """() => [...document.querySelectorAll('button, #zoomi, .kortti, h1, p')].filter(b => b.offsetParent !== null || getComputedStyle(b).position === 'fixed').filter(b => { const r = b.getBoundingClientRect(); return r.width && (r.left < -4 || r.top < -4 || r.right > innerWidth + 4 || r.bottom > innerHeight + 4); }).map(b => b.id || b.className || b.textContent)"""
    overlap = """() => { const b = [...document.querySelectorAll('button, #zoomi, .kortti')].filter(b => b.getBoundingClientRect().width).map(b => [b.id || b.textContent, b.getBoundingClientRect()]); const bad = []; b.forEach(([n, r], i) => b.slice(i + 1).forEach(([m, s]) => { if (Math.min(r.right, s.right) - Math.max(r.left, s.left) > 5 && Math.min(r.bottom, s.bottom) - Math.max(r.top, s.top) > 5) bad.push([n, m]); })); return bad; }"""
    check = lambda: (page.evaluate(outside), page.evaluate(overlap))
    page.wait_for_timeout(100)
    assert check() == ([], [])
    page.tap("#albumiin")
    assert check() == ([], [])
    page.tap("#albumista")
    start(page)
    page.tap("#kamera")
    assert check() == ([], [])
    page.evaluate("trip.film = 7; tickFrame(0.03)")
    left = page.evaluate("trip.time")
    turn(page, {"width": size[1], "height": size[0]})
    page.evaluate("tickFrame(0.03)")
    assert page.evaluate("[mode, trip.film]") == ["play", 7] and left - page.evaluate("trip.time") < 1
    turn(page, {"width": size[0], "height": size[1]})
    page.evaluate("trip.over = true; finish()")
    assert check() == ([], [])


def test_a9_leaving_the_page_pauses_and_the_trip_goes_on_from_there(page):
    start(page)
    page.evaluate("tickFrame(0.1); dispatchEvent(new Event('pagehide')); tickFrame(0.1)")
    left = page.evaluate("trip.time")
    page.evaluate("for (let i = 0; i < 20; i++) tickFrame(0.1)")
    assert page.evaluate("[mode, trip.time]") == ["menu", left]
    page.tap("#jatka")
    page.evaluate("tickFrame(0.1)")
    assert page.evaluate("trip.time") < left


def test_a10_losing_the_3d_picture_pauses_the_trip_and_keeps_the_album(page):
    """A phone may take the graphics away mid-trip: time stops, no black photo is taken, and the land comes back."""
    start(page)
    page.evaluate("""() => { tickFrame(0.05); setCamera(true); window.was = [trip.time, trip.film];
        window.ext = document.getElementById('g').getContext('webgl2').getExtension('WEBGL_lose_context'); ext.loseContext(); }""")
    page.wait_for_function("G3D.lost()")
    kept = page.evaluate("""() => { for (let i = 0; i < 40; i++) tickFrame(0.05); press(); tickFrame(0.05);
        return [trip.time === was[0], trip.film === was[1], Object.keys(album).length, mode]; }""")
    assert kept == [True, True, 0, "play"]
    page.wait_for_timeout(100)
    page.evaluate("ext.restoreContext()")
    page.wait_for_function("!G3D.lost()")
    page.wait_for_timeout(200)
    lit, film, time = page.evaluate("""() => { for (let i = 0; i < 4; i++) tickFrame(0.05); G3D.draw(trip, view(), frameSide(), clock, false);
        const c = G3D.photo(200, 50), d = c.getContext('2d').getImageData(0, 0, 50, 50).data, seen = new Set(); let sum = 0;
        for (let i = 0; i < d.length; i += 4) { sum += d[i] + d[i + 1] + d[i + 2]; seen.add(d[i] >> 3); }
        press(); return [sum / 2500 > 60 && seen.size > 4, trip.film - was[1], trip.time < was[0]]; }""")
    assert (lit, film, time) == (True, -1, True)


def test_a10_a_phone_without_3d_is_told_so(site, context):
    if not (site.games / "luontokuvaaja").exists():
        shutil.copytree(ROOT / "games" / "luontokuvaaja", site.games / "luontokuvaaja")
        site.build()
    page = context.new_page()
    page.add_init_script("const real = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (k, ...a) { return k.startsWith('webgl') ? null : real.call(this, k, ...a); }")
    page.goto(site.url + URL)
    page.wait_for_selector("#vika:visible")
    assert "3D" in page.inner_text("#vika")
