"""Tähtipaja v9 (#1143): a 3D planet sandbox. The rules (world.js, tasks.js) are plain functions and run on
worlds of the test's own; the rest is played with fingers. A1... are the acceptance cases on the issue."""
import time
import json
import math
import shutil

import pytest

from conftest import ROOT, turn

pytestmark = pytest.mark.alone
URL = "games/tahtipaja/v13/"
KEY = "ai-pelit:tahtipaja:"
FINGER = """([t, id, x, y]) => document.getElementById('c').dispatchEvent(new PointerEvent(t,
  { pointerId: id, clientX: x, clientY: y, bubbles: true, pointerType: 'touch' }))"""
# go: a world run by seconds. sum: its mass and momentum. lone: a world with just one star of mass 2000.
TOOLS = r"""
const go = (w, s, h = 0.02) => { for (let i = 0; i < s / h; i++) step(w, h); return w; };
const sum = w => w.bodies.reduce((s, b) => (m => [s[0] + m, s[1] + m * b.vx, s[2] + m * b.vy, s[3] + m * b.vz])(weight(w, b)), [0, 0, 0, 0]);
const lone = () => { const w = newWorld(); w.bodies.push(makeBody(w, 'tahti', { m: 2000 })); return w; };
const put = (w, type, o) => { const b = makeBody(w, type, o); w.bodies.push(b); return b; };
const named = (w, n) => w.bodies.find(b => b.name === n);
"""


def rules(page, body):
    return page.evaluate("() => {" + TOOLS + body + "}")


def open_game(site, context, **saves):
    if not (site.games / "tahtipaja").exists():
        shutil.copytree(ROOT / "games" / "tahtipaja", site.games / "tahtipaja")
        site.build()
    page = context.new_page()
    # back.js's full screen comes some time after the tap and its resize would move the picture under the fingers.
    page.add_init_script("Element.prototype.requestFullscreen = () => Promise.resolve()")
    page.errors = []
    page.on("pageerror", lambda e: page.errors.append(str(e)))
    page.goto(site.url)
    page.evaluate("s => { for (const k in s) localStorage.setItem(k, s[k]); }", {KEY + k: v for k, v in saves.items()})
    page.goto(site.url + URL)
    page.wait_for_function("window.G3D && G3D.ready && sized")
    return page


def hold(page):
    """From here on the test moves the time: run(s) seconds of frames."""
    page.evaluate("""() => { window.HOLD = true; setSpeed(16); window.frames72 = s => { for (let i = 0; i < s * 30; i++) tickFrame(1 / 30); }; frames72(0.5); }""")


@pytest.fixture
def page(site, context):
    p = open_game(site, context)
    yield p
    assert p.errors == []


def touch(page, *moves):
    for m in moves:
        page.evaluate(FINGER, list(m))


def spot(page, name):
    return page.evaluate("n => { const b = world.bodies.find(b => b.name === n); return G3D.project(b.x, b.y, b.z); }", name)


def tap(page, x, y):
    touch(page, ("pointerdown", 1, x, y), ("pointerup", 1, x, y))


# ---- Undo ----
def test_undo_and_a_new_world_start_the_trails_afresh(page):
    hold(page)
    page.evaluate("""() => THREE_LIB.then(T => { const add = T.Object3D.prototype.add; T.Object3D.prototype.add = function (...o) { if (this.isScene) window.scene72 = this; return add.apply(this, o); }; begin(startScene('aurinko')); frames72(1); })""")
    # the longest piece of any trail, against its distance from the middle
    jump = """() => { let top = 0, n = 0; scene72.traverse(o => { const p = o.isLine && o.visible && o.geometry.attributes.position; if (!p || p.count !== 111) return; n++; for (let i = 1; i < p.count; i++) top = Math.max(top, Math.hypot(p.getX(i) - p.getX(i - 1), p.getY(i) - p.getY(i - 1), p.getZ(i) - p.getZ(i - 1)) / Math.hypot(p.getX(i), p.getY(i), p.getZ(i))); }); return [n > 8, top]; }"""
    page.evaluate("remember(); frames72(5)")
    ok, top = page.evaluate(jump)
    assert ok and 0.02 < top < 0.2
    for deed in ["document.getElementById('kumoa').click()", "begin(startScene('synty'))"]:
        page.evaluate(f"{deed}; frames72(0.1)")
        ok, top = page.evaluate(jump)
        assert ok and top < 0.2, deed
        page.evaluate("frames72(3)")


DRAG = """() => { pick(4); look.turn = null; frames72(1); const b = byId(world, 4), p = G3D.project(b.x, b.y, b.z), f = (t, x) => document.getElementById('c').dispatchEvent(new PointerEvent(t, { pointerId: 1, clientX: x, clientY: p[1], bubbles: true }));
  f('pointerdown', p[0]); f('pointermove', p[0] + 20); f('pointermove', p[0] + 50); return [!!held, undo.length]; }"""


@pytest.mark.parametrize("button,left,earth", [("kumoa", 0, True), ("poista", 2, False)])
def test_undo_and_delete_tapped_during_a_drag_end_the_drag_first(page, button, left, earth):
    hold(page)
    assert page.evaluate(DRAG) == [True, 1]
    got = page.evaluate("""n => { const e = document.getElementById(n); e.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 2 })); e.click();
      const c = document.getElementById('c'); for (const t of ['pointermove', 'pointerup', 'pointercancel']) c.dispatchEvent(new PointerEvent(t, { pointerId: 1, clientX: 200, clientY: 300, bubbles: true }));
      frames72(0.2); return [undo.length, !!byId(world, 4), held]; }""", button)
    assert got == [left, earth, None]


def test_touching_the_size_slider_without_moving_it_is_not_an_undo_step(page):
    page.evaluate("pick(4); const e = document.getElementById('kokoa'); e.dispatchEvent(new PointerEvent('pointerdown')); e.dispatchEvent(new PointerEvent('pointerup'))")
    assert page.evaluate("undo.length") == 0


# ---- A1 ----
def test_a1_the_solar_system_moves_at_once(page):
    assert page.locator("#lehti").is_hidden()
    t = page.evaluate("world.t")
    page.wait_for_function("t => world.t > t", arg=t)
    assert page.evaluate("world.scene") == "aurinko"


def test_a1_all_planets_and_the_moon_still_circle_after_200_years(page):
    got = rules(page, """const w = startScene('aurinko'), n = w.bodies.length; go(w, 200 * YEAR, .08); const sun = named(w, 'Aurinko');
      return { n, left: w.bodies.length, d: Object.fromEntries(w.bodies.map(b => [b.name, gap(b, sun)])), moon: named(w, 'Kuu').parent === named(w, 'Maa').id, T: named(w, 'Maa').T, water: named(w, 'Maa').water };""")
    assert got["left"] == got["n"] and got["moon"]
    for name, d in {"Merkurius": 15.5, "Venus": 28.9, "Maa": 40, "Mars": 61, "Jupiter": 208, "Saturnus": 383, "Uranus": 769, "Neptunus": 1203}.items():
        assert abs(got["d"][name] - d) < d * 0.02, name
    assert 5 < got["T"] < 30 and got["water"] > 0.6


@pytest.mark.parametrize("pace", [1, 4, 16, 64])
def test_a1_the_galaxies_become_one_at_every_speed(page, pace):
    """In the steps the game takes: a fixed one of 0.02 happened to merge where these flung the two apart."""
    got = rules(page, f"""const R = rng(3), out = []; for (let i = 0; i < 4; i++) {{ const w = startScene('galaksit'); while (w.t < 40 && w.bodies.length > 1) step(w, {pace} / 60 * PACE * (0.97 + 0.06 * R())); out.push(w.bodies.length); }} return out;""")
    assert got == [1, 1, 1, 1]


def test_a1_a_light_gas_giant_is_a_planet(page):
    """Uranus weighs under PLANET, yet it is no moon: its size moves softly, a hit on it is foretold and counts, and a near supernova leaves it."""
    was, small, grown = page.evaluate("""() => { const u = world.bodies.find(b => b.name === 'Uranus'), was = u.m, e = document.getElementById('kokoa'), to = d => { e.dispatchEvent(new PointerEvent('pointerdown')); e.value = +e.value + d; e.dispatchEvent(new Event('input')); e.dispatchEvent(new Event('change')); return u.m; };
      setSpeed(0); pick(u.id); return [was, to(-5), to(10)]; }""")
    assert was * 0.9 < small < was < grown < was * 1.1
    for name in ["Uranus", "Neptunus", "Saturnus"]:
        hit, done = rules(page, f"""const w = startScene('aurinko'), u = named(w, '{name}'), sun = named(w, 'Aurinko'), d = gap(u, sun), b = makeBody(w, 'vesi', {{ m: 1, x: u.x + (u.x - sun.x) / d * 12, z: u.z + (u.z - sun.z) / d * 12, y: u.y, made: true, touched: true }});
          const v = [(u.x - b.x) * 2, (u.z - b.z) * 2], f = foresee(w, b, v[0], v[1], false, 1), me = add(w, 'vesi', 1, b.x, b.y, b.z, {{ x: v[0], z: v[1] }}, 1); w.touched = true; let done = [];
          for (let i = 0; i < 400 && w.bodies.includes(me) && w.bodies.includes(u); i++) {{ w.fx.length = 0; step(w, 0.01); done = doneNow(w, []); if (done.some(t => t.id === 'kolari')) break; }}
          return [f.hit === u.id, done.map(t => t.id)];""")
        assert hit and "kolari" in done, name
    assert rules(page, """const w = lone(), u = put(w, 'kaasu', { m: 0.183, x: 20 }), m = u.m, moon = put(w, 'kivi', { m: 0.02, z: 20 }); scorch(w, u, { x: 0, y: 0, z: 0, m: NOVA }, 20); scorch(w, moon, { x: 0, y: 0, z: 0, m: NOVA }, 20); return [w.bodies.includes(u), u.m < m, w.bodies.includes(moon)];""") == [True, True, False]


def test_a1_every_starting_scene_opens_and_runs(page):
    page.click("#maailmat")
    names = page.locator("#lista button").all_inner_texts()
    assert len(names) == 6
    for i in range(6):
        if i:
            page.click("#maailmat")
        page.locator("#lista button").nth(i).click()
        page.wait_for_function("world.scene === Object.keys(SCENES)[%d]" % i)
    assert page.evaluate("world.bodies.length") == 0 and page.locator("#lisays").is_visible()
    merged = rules(page, "const w = startScene('galaksit'), n = w.dust.n; go(w, 60); return [n, w.bodies.length, w.dust.n];")
    assert merged[0] > 2000 and merged[1] == 1 and merged[2] > merged[0] * 0.5   # the two galaxies end as one
    born = rules(page, "Math.random = rng(7); const w = startScene('synty'); go(w, 6 * YEAR); return [w.bodies.length, w.fx.filter(f => f.what === 'hit').length];")
    assert born[0] < 40 and born[1] > 8


# ---- A2 ----
def test_a2_one_finger_turns_two_zoom_and_a_tap_picks(page):
    hold(page)
    yaw, dist = page.evaluate("[look.yaw, look.to]")
    touch(page, ("pointerdown", 1, 60, 200), ("pointermove", 1, 160, 200), ("pointerup", 1, 160, 200))
    assert page.evaluate("look.yaw") < yaw - 0.5
    touch(page, ("pointerdown", 1, 150, 300), ("pointerdown", 2, 210, 300), ("pointermove", 1, 90, 300), ("pointermove", 2, 270, 300), ("pointerup", 1, 90, 300), ("pointerup", 2, 270, 300))
    assert page.evaluate("look.to") < dist * 0.5
    assert page.locator("#kortti").is_hidden()
    page.evaluate("look.to = look.dist = 190; frames72(.2)")
    x, y, _ = spot(page, "Mars")
    tap(page, x + 6, y - 6)
    page.evaluate("frames72(2)")
    assert page.locator("#nimi").inner_text() == "Mars" and "kuiva" in page.locator("#tila").inner_text()
    assert page.evaluate("(m => Math.hypot(look.x - m.x, look.z - m.z))(byId(world, picked))") < 0.5   # the eye follows it
    page.click("#lahelle")
    page.evaluate("frames72(2)")
    assert page.evaluate("look.dist < byId(world, picked).r * 6")
    page.click("#kiinni")
    page.evaluate("frames72(2)")
    assert page.locator("#kortti").is_hidden() and page.evaluate("look.dist") > 60


# ---- A3 ----
@pytest.mark.parametrize("place", ["star", "planet"])
def test_a3_a_tap_gives_a_round_orbit_round_what_rules_there(page, place):
    got = rules(page, """const w = startScene('aurinko'), near = '%s' === 'planet', jup = named(w, 'Jupiter');
      const at = near ? moonSpot(w, jup) : { x: -70, y: 0, z: 0 }, b = add(w, near ? 'kuu' : 'vesi', near ? 0.01 : 2, at.x, at.y, at.z, null), home = byId(w, b.parent);
      let lo = Infinity, hi = 0; for (let i = 0; i < 900; i++) { go(w, 0.02); const d = gap(b, home); lo = Math.min(lo, d); hi = Math.max(hi, d); } return [home.name, lo / hi, w.bodies.includes(b)];""" % place)
    assert got[0] == ("Jupiter" if place == "planet" else "Aurinko") and got[1] > 0.8 and got[2]


@pytest.mark.parametrize("planet", ["Maa", "Jupiter", "Saturnus"])
def test_a3_a_second_moon_stays_as_well(page, planet):
    got = rules(page, """const w = startScene('aurinko'), p = named(w, '%s'), old = w.bodies.find(b => b.parent === p.id), s = moonSpot(w, p), b = add(w, 'kuu', 0.006, s.x, s.y, s.z, null);
      go(w, 15 * YEAR); return [old, b].map(o => w.bodies.includes(o) && o.parent === p.id);""" % planet)
    assert got == [True, True]


@pytest.mark.parametrize("throw", [None, (40, 0), (-6, 9), (0, -25)])
def test_a3_the_drawn_path_is_the_path_it_takes(page, throw):
    off = rules(page, """const w = startScene('aurinko'), v = %s, b = makeBody(w, 'vesi', { x: 50, y: 0, z: 45 }); w.next--; const o = round(w, b);
      const u = v ? { x: v[0], z: v[1] } : { x: o.x * o.v, z: o.z * o.v }, path = foresee(w, b, u.x, u.z), real = add(w, 'vesi', b.m, b.x, b.y, b.z, v && u), home = byId(w, path.home);
      const dt = Math.max(0.01, Math.min(0.5, TAU * o.d / o.v / 120)); let worst = 0;
      for (let i = 1; i < path.at.length / 3 && i < 60 && w.bodies.includes(real); i++) { step(w, dt); worst = Math.max(worst, Math.hypot(real.x - home.x - path.at[i * 3], real.z - home.z - path.at[i * 3 + 2])); }
      return worst;""" % json.dumps(throw))
    assert off < 1.5


def test_a3_fingers_add_by_a_tap_and_throw_by_a_drag(page):
    hold(page)
    n = page.evaluate("world.bodies.length")
    page.click("#lisaa")
    page.locator("#lajit button", has_text="Kiviplaneetta").click()
    tap(page, 100, 420)
    a = page.evaluate("(b => [world.bodies.length, b.made, b.kind, Math.hypot(b.vx, b.vz)])(world.bodies.at(-1))")
    assert a[0] == n + 1 and a[1] and a[2] == "rock" and a[3] > 5
    touch(page, ("pointerdown", 1, 110, 200), ("pointermove", 1, 150, 200), ("pointermove", 1, 230, 200))
    t = page.evaluate("world.t")
    page.evaluate("frames72(.5)")
    assert page.evaluate("world.t") == t and page.evaluate("world.bodies.length") == n + 1   # time waits while one aims
    want = page.evaluate("[aim.v.x, aim.v.z]")
    touch(page, ("pointerup", 1, 230, 200))
    b = page.evaluate("(b => [b.vx, b.vz])(world.bodies.at(-1))")
    assert page.evaluate("world.bodies.length") == n + 2
    assert abs(b[0] - want[0]) + abs(b[1] - want[1]) < 1.5 and want[0] ** 2 + want[1] ** 2 > 100
    # a second finger means zooming: nothing is added
    touch(page, ("pointerdown", 1, 100, 300), ("pointerdown", 2, 200, 300), ("pointerup", 1, 100, 300), ("pointerup", 2, 200, 300))
    assert page.evaluate("world.bodies.length") == n + 2


# ---- A4 ----
def test_a4_size_delete_and_undo(page):
    hold(page)
    page.evaluate("pick(world.bodies.find(b => b.name === 'Maa').id); frames72(.1)")
    r, v = page.evaluate("[byId(world, picked).r, +document.getElementById('kokoa').value]")
    page.evaluate("v => { const e = document.getElementById('kokoa'); e.dispatchEvent(new PointerEvent('pointerdown')); e.value = v; e.dispatchEvent(new Event('input')); e.dispatchEvent(new Event('change')); }", v + 150)
    assert page.evaluate("byId(world, picked).r") > r * 1.3
    n = page.evaluate("world.bodies.length")
    page.click("#poista")
    assert page.evaluate("world.bodies.length") == n - 1 and page.locator("#kortti").is_hidden()
    page.click("#kumoa")
    assert page.evaluate("world.bodies.length") == n
    page.click("#kumoa")
    assert page.evaluate("world.bodies.find(b => b.name === 'Maa').r") == pytest.approx(r)
    assert page.locator("#kumoa").is_disabled()


# ---- A5 ----
def test_a5_dragging_a_planet_moves_its_moon_too_and_changes_its_heat(page):
    hold(page)
    x, y, _ = spot(page, "Maa")
    tap(page, x, y)
    page.evaluate("frames72(2)")
    x, y, _ = spot(page, "Maa")
    sx, sy, _ = spot(page, "Aurinko")
    k = -0.9   # away from the Sun
    touch(page, ("pointerdown", 1, x, y), ("pointermove", 1, x + (sx - x) * k / 2, y + (sy - y) * k / 2), ("pointermove", 1, x + (sx - x) * k, y + (sy - y) * k))
    touch(page, ("pointerup", 1, x + (sx - x) * k, y + (sy - y) * k))
    got = page.evaluate("""() => { const f = n => world.bodies.find(b => b.name === n), m = f('Maa'), s = f('Aurinko'), d = gap(m, s), cold = warmth(world, m); for (let i = 0; i < 1500; i++) step(world, .02);
      return [d, gap(m, s), gap(f('Kuu'), m), cold, m.T, m.turns]; }""")
    assert got[0] > 60 and abs(got[1] - got[0]) < got[0] * 0.15 and got[2] < 1.5
    assert got[3] < -20 and got[4] < -15


def test_a5_a_second_finger_cancels_the_move(page):
    hold(page)
    x, y, _ = spot(page, "Mars")
    tap(page, x, y)
    page.evaluate("frames72(2)")
    x, y, _ = spot(page, "Mars")
    was = page.evaluate("JSON.stringify(world.bodies.map(b => [b.x, b.z, b.vx]))")
    touch(page, ("pointerdown", 1, x, y), ("pointermove", 1, x + 60, y), ("pointerdown", 2, 300, 200), ("pointerup", 1, x + 60, y), ("pointerup", 2, 300, 200))
    assert page.evaluate("JSON.stringify(world.bodies.map(b => [b.x, b.z, b.vx]))") == was and page.evaluate("held") is None


# ---- A6 ----
CRASH = """const w = newWorld(), a = put(w, '%s', { m: %s, water: 0 }), b = put(w, '%s', { m: %s, x: %s, vx: %s, water: 0, wide: 9 }), was = sum(w);
  go(w, 1.2); const now = sum(w); return { what: w.fx.map(f => f.what), n: w.bodies.length, was, now, kind: w.bodies[0].kind, pits: w.bodies[0].pits.map(p => p.h), T: w.bodies[0].T };"""


@pytest.mark.parametrize("a,ma,b,mb,x,v,what,n", [
    ("kivi", 2, "kuu", 0.05, 4, -12, "hit", 1),
    ("kivi", 2, "kivi", 1.5, 6, -45, "shatter", None),
    ("kivi", 2, "kivi", 1.5, 3, -6, "hit", 1),        # slow: they melt into one
    ("kaasu", 6, "kivi", 2, 6, -30, "hit", 1),
    ("tahti", 2000, "kivi", 2, 20, -30, "swallow", 1),
    ("aukko", 3000, "tahti", 1000, 20, -30, "swallow", 1),
])
def test_a6_crashes_keep_mass_and_momentum(page, a, ma, b, mb, x, v, what, n):
    got = rules(page, CRASH % (a, ma, b, mb, x, v))
    assert what in got["what"]
    assert got["n"] == n if n else got["n"] > 2
    for p, q in zip(got["was"], got["now"]):
        assert q == pytest.approx(p, rel=1e-6, abs=1e-6 * max(1, abs(v) * mb))


@pytest.mark.parametrize("dt", [1e-5, 1e-4, 1e-3])
def test_a6_a_crash_is_a_crash_in_slow_time_too(page, dt):
    got = rules(page, """const w = newWorld('aurinko'); w.bodies.push(makeBody(w, 'tahti', { m: 2000 })); const a = put(w, 'kivi', { m: 2, x: 40 }); orbit(w, a);
      put(w, 'kivi', { m: .01, x: 40 + a.r * 4, vx: a.vx - 5, vz: a.vz }); for (let t = 0; t < .004; t += %g) step(w, %g); return [w.bodies.length, a.pits.length];""" % (dt, dt))
    assert got == [2, 1]


def test_a6_a_crater_glows_and_cools(page):
    got = rules(page, """const w = lone(), a = put(w, 'kivi', { m: 2, x: 40 }); orbit(w, a); a.T = warmth(w, a); const T0 = a.T; put(w, 'kuu', { m: 0.05, x: 42,  vx: a.vx - 10, vz: a.vz });
      while (!a.pits.length && w.t < 2) step(w, 0.005); const p = a.pits[0], T1 = a.T, h = p.h; go(w, 20); return [T0, T1, a.T, h, a.pits[0].h, a.pits.length, Math.hypot(p.x, p.y, p.z)];""")
    assert got[1] > got[0] + 20 and abs(got[2] - got[0]) < 8
    assert got[3] > 0.9 and got[4] < 0.05 and got[5] == 1 and got[6] == pytest.approx(1, abs=1e-6)


@pytest.mark.parametrize("dt", [0.01, 0.1, 0.5])
def test_a6_nothing_passes_through_however_long_the_step(page, dt):
    got = rules(page, """const w = newWorld(); put(w, 'kivi', { m: 1 }); put(w, 'kuu', { m: 0.01, x: 30, vx: -900 }); for (let t = 0; t < 1; t += %s) step(w, %s); return w.bodies.length;""" % (dt, dt))
    assert got == 1


def test_a6_the_first_of_two_meetings_in_one_step_happens_first(page):
    got = rules(page, """const w = newWorld(); w.ghost = true; put(w, 'kuu', { m: 0.001, name: 'luoti', x: -3, vx: 900 }); put(w, 'kivi', { m: 1, name: 'toka', x: 2.4 }); put(w, 'kivi', { m: 1, name: 'eka', x: 0 });
      step(w, 0.01); return w.fx.map(f => f.a.name);""")
    assert got[0] == "eka"


# ---- A7 ----
@pytest.mark.parametrize("d,ends", [(16, "dry"), (40, "liquid"), (75, "ice")])
def test_a7_oceans_by_distance(page, d, ends):
    T, water, words = rules(page, "const w = lone(); const b = add(w, 'vesi', 2, %s, 0, 0, null); go(w, 40); return [b.T, b.water, state(b)];" % d)
    assert {"dry": water == 0 and "kuiva" in words, "liquid": water == 0.65 and "sulina" in words, "ice": water == 0.65 and "jäässä" in words}[ends], (T, water, words)


def test_a7_a_comet_brings_water_to_a_dry_planet(page):
    got = rules(page, "const w = lone(), a = add(w, 'kivi', 1, 45, 0, 0, null); put(w, 'komeetta', { x: 47, vx: a.vx - 8, vz: a.vz }); go(w, 1); return [w.bodies.length, a.water, a.kind, doneNow(w, []).map(t => t.id)];")
    assert got[0] == 2 and got[1] == pytest.approx(0.25, abs=0.03) and got[2] == "rock" and "vesi" in got[3]


def test_a7_a_comet_grows_a_tail_away_from_the_star(page):
    got = rules(page, "const w = lone(), b = add(w, 'komeetta', 0.005, 25, 0, 0, null); go(w, 1.5); let out = 0; for (let i = 0; i < w.dust.n; i++) out += Math.hypot(w.dust.at[i * 3], w.dust.at[i * 3 + 2]) > 25 ? 1 : 0; return [w.dust.n, out];")
    assert got[0] > 15 and got[1] > got[0] * 0.8


# ---- A8 ----
def test_a8_too_heavy_bodies_become_the_next_kind(page):
    got = rules(page, """const w = newWorld(), g = put(w, 'kaasu', { m: 100 }), s = put(w, 'tahti', { m: 7000, x: 300 }), out = [];
      resize(w, g, 159.9); out.push(g.kind); resize(w, g, 160); out.push(g.kind, g.T, light(g) > 0); resize(w, s, 7999); out.push(s.kind); resize(w, s, 8000); out.push(s.kind, light(s)); resize(w, s, 4000); out.push(s.kind); return [out, w.fx.map(f => f.what), doneNow(w, []).map(t => t.id)];""")
    assert got[0][0] == "gas" and got[0][1] == "star" and got[0][3] and got[0][4] == "star" and got[0][5] == "neutron" and got[0][6] == 0 and got[0][7] == "hole"
    assert got[1] == ["ignite", "nova", "collapse"] and "sytytys" in got[2]


def test_a8_the_slider_lights_a_gas_giant_without_a_jump(page):
    page.evaluate("setSpeed(0); pick(world.bodies.find(b => b.name === 'Jupiter').id); window.seen72 = []; document.getElementById('kokoa').addEventListener('input', () => { const b = byId(world, picked); seen72.push([b.m, b.kind]); })")
    r = page.locator("#kokoa").bounding_box()
    y, x = r["y"] + r["height"] / 2, r["x"] + r["width"] * 0.7
    page.mouse.move(x, y)
    page.mouse.down()
    while x < r["x"] + r["width"]:
        x += 1
        page.mouse.move(x, y)
    page.mouse.up()
    seen = page.evaluate("seen72")
    assert {k for _, k in seen} == {"gas", "star"} and seen[-1][0] <= 401
    assert all(b[0] < a[0] * 1.2 for a, b in zip(seen, seen[1:]))
    # the next drag has the star's own range, and the thumb shows it
    assert page.evaluate("card(), +document.getElementById('kokoa').value === toSlide(byId(world, picked).m, [160, 12000])")
    assert page.evaluate("undo.length") == 1


# ---- A9 ----
def test_a9_time_stops_slows_and_speeds_up(page):
    assert page.evaluate("speed") == 1 and page.locator("#nopeus").inner_text() == "1×"   # the owner: a year in 320 s to start with
    hold(page)
    page.evaluate("setSpeed(1)")
    seen = []
    for _ in range(4):
        page.click("#hitaammin")
        seen.append(page.locator("#nopeus").inner_text())
    assert seen[:3] == ["1/4×", "1/16×", "1/64×"]
    assert page.locator("#hitaammin").is_disabled() and "aika" in page.locator("#nopeus").inner_text()
    for _ in range(4):
        page.click("#nopeammin")
    assert page.locator("#nopeus").inner_text() == "1×"
    for want in [1, 4, 16, 64, 256, 1024]:
        ran = page.evaluate("() => { const t = world.t; for (let i = 0; i < 60; i++) advance(1 / 60); return [speed, (world.t - t) / YEAR]; }")
        assert ran[0] == want and ran[1] == pytest.approx(want / 320, rel=0.01)
        if want < 1024:
            page.click("#nopeammin")
    assert page.locator("#nopeammin").is_disabled() and page.locator("#nopeus").inner_text() == "1024×"
    page.click("#seis")
    assert page.evaluate("() => { const t = world.t; advance(1); return [speed, world.t - t]; }") == [0, 0]
    page.click("#seis")   # goes on at the speed it had
    assert page.evaluate("speed") == 1024
    page.click("#seis")
    page.click("#lisaa")
    page.locator("#lajit button", has_text="Kuu").click()
    n, t = page.evaluate("[world.bodies.length, world.t]")
    tap(page, 90, 430)
    page.evaluate("frames72(1)")
    assert page.evaluate("[world.bodies.length, world.t]") == [n + 1, t]   # a stopped world can be built in


def test_a9_a_stopped_world_is_not_drawn_over_and_over(page):
    hold(page)
    page.click("#seis")
    page.evaluate("frames72(3); window.drawn72 = 0; const d = G3D.draw; G3D.draw = (...a) => { drawn72++; d(...a); }; frames72(2)")
    assert page.evaluate("drawn72") == 0
    touch(page, ("pointerdown", 1, 60, 200), ("pointermove", 1, 160, 200), ("pointerup", 1, 160, 200))
    page.evaluate("frames72(.2)")
    assert page.evaluate("drawn72") > 3


# ---- A10 ----
DEEDS = {
    "kierto": "const w = startScene('aurinko'); add(w, 'kivi', 1, 0, 0, -22, null); go(w, 6);",
    "kuu": "const w = startScene('aurinko'), p = moonSpot(w, named(w, 'Maa')); add(w, 'kuu', 0.01, p.x, p.y, p.z, null); go(w, 4);",
    "jaa": "const w = startScene('aurinko'), m = named(w, 'Maa'); carry(w, m, 80, 0, 0, []); settle(w, m, []); go(w, 12);",
    "kuiva": "const w = startScene('aurinko'), m = named(w, 'Maa'); carry(w, m, 8, 0, 0, []); settle(w, m, []); go(w, 20);",
    "elo": "const w = startScene('aurinko'); add(w, 'vesi', 1, 0, 0, -33, null); go(w, 10);",
    "kolari": "const w = startScene('aurinko'), m = named(w, 'Mars'); add(w, 'kivi', 1, m.x + 3, 0, m.z, { x: m.vx - 20, z: m.vz }, 9); go(w, 2);",
    "vesi": "const w = startScene('aurinko'), m = named(w, 'Mars'); add(w, 'komeetta', 0.005, m.x + 2, 0, m.z, { x: m.vx - 12, z: m.vz }, 9); go(w, 1);",
    "sytytys": "const w = startScene('aurinko'); resize(w, named(w, 'Jupiter'), 200);",
    "kaksoset": "const w = newWorld(); add(w, 'tahti', 1000, 0, 0, 0, null); add(w, 'tahti', 900, 12, 0, 0, null); go(w, 4);",
    "aukko": "const w = newWorld(); add(w, 'aukko', 3000, 0, 0, 0, null); add(w, 'kivi', 1, 10, 0, 0, { x: -5, z: 0 }); go(w, 2);",
}


@pytest.mark.parametrize("task", DEEDS)
def test_a10_each_task_is_done_by_its_deed(page, task):
    assert task in rules(page, DEEDS[task] + "return doneNow(w, []).map(t => t.id);")
    assert task not in rules(page, DEEDS[task] + f"return doneNow(w, ['{task}']).map(t => t.id);")


def test_a10_an_untouched_world_does_no_task(page):
    assert set(DEEDS) == set(page.evaluate("TASKS.map(t => t.id)"))
    for s in ["aurinko", "kaksoset", "synty", "galaksit"]:
        assert rules(page, f"const w = startScene('{s}'); go(w, 3 * YEAR); return doneNow(w, []).length;") == 0, s


@pytest.mark.parametrize("part", range(4))
def test_a10_no_star_of_the_map_does_a_task_by_itself(page, part):
    got = rules(page, f"const out = []; for (let n = 1 + {part}; n < KNOWN + 60; n += 4) {{ const w = startStar(n), did = new Set(); w.touched = true;"
                " while (w.t < 30 * YEAR) { step(w, 0.08, 0.04); doneNow(w, []).forEach(t => did.add(t.id)); w.fx.length = 0; } if (did.size) out.push([starInfo(n).name, ...did]); } return out;")
    assert got == []


def test_a10_building_something_else_in_a_growing_world_is_no_crash_of_ones_own(page):
    got = rules(page, "const w = startScene('synty'); add(w, 'kuu', 0.01, 300, 0, 0, null); go(w, 2 * YEAR); return [w.fx.some(f => f.what === 'hit'), doneNow(w, []).map(t => t.id)];")
    assert got[0] and "kolari" not in got[1]


def test_a10_a_growing_world_dries_and_breaks_unaided_without_doing_a_task(page):
    for seed in range(4):
        got = rules(page, f"let s = {seed} + 5; Math.random = () => (s = s * 16807 % 2147483647) / 2147483647; const w = startScene('synty'), out = new Set(); let dry = 0; add(w, 'kuu', 0.01, 300, 0, 0, null);"
                    " for (let i = 0; i < 150; i++) { go(w, 0.2); dry += w.fx.filter(f => f.what === 'dry').length; doneNow(w, []).forEach(t => out.add(t.id)); w.fx = []; } return [dry, [...out]];")
        assert got[0] > 0 and not {"kuiva", "kolari"} & set(got[1]), got


@pytest.mark.parametrize("world,never", [
    ("const w = startScene('aurinko'), m = named(w, 'Maa'); add(w, 'komeetta', 0.005, m.x + 2, 0, m.z, { x: m.vx - 12, z: m.vz }, 9); go(w, 3 * YEAR);", {"kierto", "elo"}),
    ("const w = startScene('aurinko'), m = named(w, 'Mars'); add(w, 'komeetta', 0.005, m.x + 2, 0, m.z, { x: m.vx - 12, z: m.vz }, 9); go(w, 3 * YEAR);", {"kierto", "elo"}),
    ("const w = startScene('kaksoset'), s = w.bodies[0]; add(w, 'kuu', 0.01, s.x + 9, s.y, s.z, { x: -40, z: 0 }); go(w, 2 * YEAR);", {"kaksoset"}),
])
def test_a10_what_is_hit_does_not_become_the_players_own(page, world, never):
    got = rules(page, world + "return [w.fx.some(f => (f.what === 'hit' || f.what === 'swallow') && f.b.made), doneNow(w, []).map(t => t.id)];")
    assert got[0] and not never & set(got[1]), got


def test_a10_a_done_task_is_told_and_saved(page):
    hold(page)
    page.evaluate("resize(world, world.bodies.find(b => b.name === 'Jupiter'), 200); frames72(4)")
    assert page.locator("#tehtavat").inner_text() == "⭐ 1/10"
    assert "syttyy" in page.locator("#viesti").inner_text()
    page.reload()
    page.wait_for_function("G3D.ready && sized")
    assert page.locator("#tehtavat").inner_text() == "⭐ 1/10"
    page.click("#tehtavat")
    assert page.locator("#lista p.tehty").count() == 1 and page.locator("#lista p").count() == 10


# ---- A11 ----
def test_a11_a_reload_brings_the_same_world(page):
    hold(page)
    page.evaluate("add(world, 'vesi', 3, 60, 0, 10, null); frames72(1)")
    was = page.evaluate("world.bodies.map(b => [b.name, b.x, b.z, b.m])")
    page.reload()
    page.wait_for_function("window.G3D && G3D.ready")
    page.evaluate("window.HOLD = true")
    now = page.evaluate("unpack(localStorage.getItem('ai-pelit:tahtipaja:maailma')) && world.bodies.map(b => [b.name, b.x, b.z, b.m])")
    assert [b[0] for b in now] == [b[0] for b in was]
    assert now[-1][3] == pytest.approx(3, rel=1e-5)
    size = rules(page, "return ['aurinko', 'synty', 'galaksit'].map(s => pack(startScene(s)).length)")
    assert max(size) < 130_000   # a joined phone gets all games' saves in one piece of 200 KB at most


@pytest.mark.parametrize("save", ["{", "null", '{"scene":"aurinko"}', '{"scene":"x","t":0,"next":1,"bodies":[],"stars":[]}',
                                  '{"scene":"aurinko","t":0,"next":2,"stars":[],"bodies":[{"kind":"rock","m":null,"pits":[]}]}'])
def test_a11_a_broken_save_opens_the_solar_system(site, context, save):
    p = open_game(site, context, maailma=save, tehtavat='{"a":1}')
    assert p.evaluate("world.scene === 'aurinko' && world.bodies.length > 8") and p.locator("#tehtavat").inner_text() == "⭐ 0/10"
    assert p.errors == []


def test_a11_turning_the_phone_keeps_the_world(page):
    page.evaluate("window.mark72 = world; pick(4)")
    turn(page, {"width": 740, "height": 360})
    page.wait_for_function("W === 740 && H === 360")
    assert page.evaluate("world === mark72 && picked === 4") and page.locator("#kortti").is_visible()


# ---- A12 ----
@pytest.mark.parametrize("size", [(360, 640), (360, 740), (740, 360)])
def test_a12_everything_fits(site, browser, size):
    ctx = browser.new_context(viewport={"width": size[0], "height": size[1]}, has_touch=True)
    try:
        p = open_game(site, ctx)
        hold(p)
        for opened in ["1", "pick(4); frames72(.1)", "setPush(true); frames72(.1)", "landOn(byId(world, 4)); frames72(1)", "frames72(3)", "leaveGround(); pick(1); resize(world, byId(world, 1), 8000); events(); frames72(.1)", "openTool()", "choose('vesi')", "choose('aukko')", "closeTool(); document.getElementById('tehtavat').click()", "document.getElementById('maailmat').click()"]:
            p.evaluate(opened)
            bad = p.evaluate("""() => { const all = [...document.querySelectorAll('button, input, #tila, #nimi, #lista p')].filter(e => e.offsetParent && !e.closest('[id^=ai]')), out = [];
              for (const e of all) { const r = e.getBoundingClientRect(); if (r.left < 0 || r.top < 0 || r.right > innerWidth + .5 || r.bottom > innerHeight + .5) out.push('off ' + (e.id || e.textContent)); if (e.scrollWidth > e.clientWidth + 1 && e.clientWidth) out.push('cut ' + (e.id || e.textContent));
                if (e.tagName === 'BUTTON' && r.height < 43) out.push('small ' + e.id); }
              const sheet = document.getElementById('lehti'), on = all.filter(e => e.tagName === 'BUTTON' && (sheet.hidden || sheet.contains(e)));
              for (const a of on) for (const b of on) if (a !== b && !a.contains(b) && !b.contains(a)) { const p = a.getBoundingClientRect(), q = b.getBoundingClientRect(); if (p.left < q.right - 1 && q.left < p.right - 1 && p.top < q.bottom - 1 && q.top < p.bottom - 1) out.push('over ' + a.id + ' ' + b.id); }
              return out; }""")
            assert bad == [], opened
        assert p.errors == []
    finally:
        ctx.close()


# ---- A13 ----
def test_a13_a_phone_without_3d_gets_a_note(site, context):
    page = context.new_page()
    page.add_init_script("const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t, ...a) { return /webgl/.test(t) ? null : g.call(this, t, ...a); };")
    shutil.copytree(ROOT / "games" / "tahtipaja", site.games / "tahtipaja")
    site.build()
    page.goto(site.url + URL)
    page.wait_for_selector("#vika:not([hidden])")
    assert "3D" in page.locator("#vika").inner_text() and page.locator("#ala").is_hidden()


def test_a13_a_lost_picture_stops_the_world_and_comes_back(page):
    page.evaluate("window.ext72 = document.getElementById('g').getContext('webgl2').getExtension('WEBGL_lose_context'); ext72.loseContext()")
    page.wait_for_function("G3D.lost()")
    t = page.evaluate("world.t")
    page.wait_for_timeout(200)
    assert page.evaluate("world.t") == t
    page.evaluate("ext72.restoreContext()")
    page.wait_for_function("t => !G3D.lost() && world.t > t", arg=t)
    # the planets' shared noise is painted again: the Earth is not one flat colour
    hold(page)
    page.evaluate("pick(4); closeUp(byId(world, 4)); frames72(2)")
    colours = page.evaluate("""() => { tickFrame(1 / 30); const g = document.getElementById('g'), c = document.createElement('canvas'); c.width = c.height = 40; const x = c.getContext('2d'), p = G3D.project(look.x, look.y, look.z), k = g.width / W, r = p[2] * byId(world, 4).r * 0.6;
      x.drawImage(g, (p[0] - r) * k, (p[1] - r) * k, 2 * r * k, 2 * r * k, 0, 0, 40, 40); const d = x.getImageData(0, 0, 40, 40).data, s = new Set(); for (let i = 0; i < d.length; i += 4) s.add((d[i] >> 4) + ',' + (d[i + 1] >> 4) + ',' + (d[i + 2] >> 4)); return s.size; }""")
    assert colours > 12


def test_a13_a_full_world_says_so_and_still_survives_crashes(page):
    hold(page)
    page.evaluate("for (let i = 0; world.bodies.length < MAX; i++) add(world, 'kuu', 0.004, 300 + i * 3, 0, 0, null); openTool(); choose('kivi')")
    tap(page, 100, 420)
    assert page.evaluate("world.bodies.length") == 70 and "täynnä" in page.locator("#viesti").inner_text()
    got = rules(page, "const w = newWorld(); put(w, 'kivi', { m: 2 }); put(w, 'kivi', { m: 1.5, x: 3, vx: -60 }); for (let i = 0; w.bodies.length < MAX; i++) put(w, 'kuu', { m: 0.004, x: 300 + i * 5 }); go(w, 0.2); return [w.bodies.length, w.fx[0].what];")
    assert got == [69, "hit"]


# ---- Version 2 (acceptance v2: A9, B1-B4) ----
def test_a9_planets_keep_their_orbits_at_64_times(page):
    hold(page)
    got = page.evaluate("""() => { setSpeed(1024); const far = () => world.bodies.map(b => [b.name, gap(b, heaviest(world))]), was = far(); for (let i = 0; i < 60 * 16; i++) advance(1 / 60); return [was, far(), world.t / YEAR]; }""")
    assert got[2] > 50 and len(got[1]) == 15
    for (name, a), (same, b) in zip(*got[:2]):
        assert name == same and abs(a - b) <= a * 0.15, name


def test_b1_the_birth_of_planets_settles_in_about_a_minute_at_64_times(page):
    for seed in range(5):
        got = rules(page, f"let s = {seed * 77 + 5}; Math.random = () => (s = s * 16807 % 2147483647) / 2147483647; const w = startScene('synty'); let top = 0, t = performance.now();"
                    " while (w.t < 120 * YEAR) { step(w, 0.08, 0.04); w.fx = []; top = Math.max(top, w.bodies.length); } return [top, w.bodies.filter(b => b.m >= PLANET).length, performance.now() - t];")
        assert got[0] < 56 and 3 <= got[1] <= 18, got
        assert got[2] < 30000, got


@pytest.mark.parametrize("name", ["Maa", "Jupiter", "Mars"])
@pytest.mark.parametrize("how", ["beside", "on", "throw"])
def test_b2_a_moon_is_added_in_the_close_up(page, name, how):
    hold(page)
    if how == "throw":   # its other moons are away: at some starting moments Ganymede is right where the new one is thrown, and takes it
        page.evaluate("n => { const b = world.bodies.find(b => b.name === n), own = moonsOf(world, b); world.bodies = world.bodies.filter(o => !own.includes(o)); }", name)
    page.evaluate("n => { const b = world.bodies.find(b => b.name === n); pick(b.id); closeUp(b); frames72(2); }", name)
    page.click("#lisaa")
    page.locator("#lajit button", has_text="Kuu").click()
    page.evaluate("frames72(1.5)")
    far = "n => { const b = world.bodies.find(b => b.name === n), s = brightest(world, b); return [Math.hypot(look.x - b.x, look.z - b.z), look.dist / hillOf(world, b), hillOf(world, b), world.next]; }"
    away, dist, hill, born = page.evaluate(far, name)
    assert away < 0.1 and dist < 3   # the eye is still on the planet, near
    x, y = page.evaluate("([n, d]) => { const b = world.bodies.find(b => b.name === n), p = G3D.project(b.x + d * Math.cos(look.yaw), b.y, b.z - d * Math.sin(look.yaw)); return p; }", [name, 0 if how == "on" else hill * (0.33 if how == "throw" else 0.12)])[:2]
    assert 0 < x < 360 and 60 < y < 560
    if how == "throw":   # a short pull straight away from the eye
        touch(page, ("pointerdown", 1, x, y), ("pointermove", 1, x, y - 50), ("pointermove", 1, x, y - 90), ("pointerup", 1, x, y - 90))
    else:
        tap(page, x, y)
    got = page.evaluate("([n, id]) => { const b = world.bodies.find(b => b.name === n), m = byId(world, id); for (let i = 0; i < N; i++) step(world, 0.01); return [!!m && m.made, m.parent === b.id, world.bodies.includes(m), m.turns]; }".replace("N;", "30;" if how == "throw" else "2500;"), [name, born])
    assert got[0] and got[1] and got[2], got
    assert how == "throw" or got[3] > 0
    page.click("#sulje")
    assert page.locator("#nimi").inner_text() == name and page.evaluate("look.dist") < 60


def test_b2_without_a_picked_planet_the_panel_keeps_the_whole_view(page):
    hold(page)
    was = page.evaluate("look.to")
    page.click("#lisaa")
    page.evaluate("frames72(1)")
    assert page.evaluate("[look.to, anchor]") == [was, 0]


def test_b2_when_the_planet_by_the_panel_is_gone_the_whole_view_comes_back(page):
    hold(page)
    page.evaluate("remember(); const b = add(world, 'kivi', 1, 0, 0, -22, null); pick(b.id); closeUp(b); frames72(2); openTool(); frames72(1)")
    page.click("#kumoa")
    page.evaluate("frames72(2)")
    assert page.evaluate("[anchor, look.dist > 100]") == [0, True]


def test_b1_splinters_grown_to_planets_shatter_again(page):
    crash = "const w = newWorld(), a = put(w, 'kivi', { m: %s, shard: true }); put(w, 'kivi', { m: %s, x: 3, vx: -60, shard: true }); go(w, 0.2); return w.fx[0].what;"
    assert rules(page, crash % (2, 1.5)) == "shatter" and rules(page, crash % (0.1, 0.08)) == "hit"


@pytest.mark.parametrize("part", range(4))
def test_b3_every_star_has_a_system_that_holds(page, part):
    bad = rules(page, f"const bad = []; for (let n = 1 + {part}; n < KNOWN + 60; n += 4) {{ const i = starInfo(n), w = startStar(n), same = JSON.stringify(startStar(n).bodies) === JSON.stringify(w.bodies), was = w.bodies.length; if (!same || (was > (i.far ? 4 : i.kind && i.kind !== 'synty' ? 2 : 1)) !== i.worlds) bad.push([n, 'same', was]); if (i.kind === 'synty') continue;"
                " while (w.t < 50 * YEAR) step(w, 0.08, 0.04); if (w.bodies.length !== was || w.bodies.some((b, k) => k && !b.parent)) bad.push([n, i.name, was, w.bodies.length]); } return bad;")
    assert bad == []


def test_b3_real_systems_have_their_planets_and_warmth(page):
    got = rules(page, "const out = {}; for (let n = 1; n <= REAL.length; n++) { const w = startStar(n), s = w.bodies.filter(b => b.kind === 'star').length; out[starInfo(n).name.replace('‑', '-')] = [s, w.bodies.slice(s).map(b => b.T)]; } return out;")
    assert {k: (v[0], len(v[1])) for k, v in got.items()} == {"Proxima Centauri": (1, 2), "TRAPPIST-1": (1, 7), "51 Pegasi": (1, 1), "HR 8799": (1, 4), "Kepler-16": (2, 1), "Kepler-186": (1, 5), "Kepler-90": (1, 8)}
    assert got["51 Pegasi"][1][0] > 700 and min(got["HR 8799"][1]) > 500 and got["Kepler-16"][1][0] < -50
    for name in ["TRAPPIST-1", "Kepler-90"]:
        assert got[name][1] == sorted(got[name][1], reverse=True)
    assert 0 < got["Kepler-186"][1][4] < 40


def test_d4_no_planet_is_invented(page):
    """The owner: take the invented planets away, unless they are realistic guesses. The list is NASA's of 2027-01-01,
    and the two suspected ones (Alfa Centauri, Vega) are told to be uncertain."""
    got = page.evaluate("""() => Object.fromEntries(Array.from({ length: KNOWN - 1 }, (_, i) => i + 1).filter(n => starInfo(n).kind !== 'synty')
      .map(n => [starInfo(n).name, startStar(n).bodies.filter(b => b.kind === 'rock' || b.kind === 'gas').length]).filter(([, many]) => many))""")
    assert got == {"Proxima Centauri": 2, "TRAPPIST‑1": 7, "51 Pegasi": 1, "HR 8799": 4, "Kepler‑16": 1, "Kepler‑186": 5, "Kepler‑90": 8,
                   "Ypsilon Andromedae": 3, "Edasich": 2, **{n: 1 for n in ["Alfa Centauri", "Vega", "Aldebaran", "Pollux", "Errai", "Hamal", "Ain",
                   "Muscida", "Kochab", "Mirach", "κ Andromedae", "τ Geminorum", "Algieba", "Rasalas", "τ Bootis", "Minelauva"]}}
    about = page.evaluate("Object.fromEntries(Array.from({ length: STARS }, (_, n) => starInfo(n)).map(s => [s.name, s.about]))")
    assert all("ei ole varmaa" in about[n] for n in ["Alfa Centauri", "Vega", "Aldebaran"])
    heat = page.evaluate("['Pollux', 'Errai', 'Alfa Centauri'].map(a => startStar(SKY.findIndex(s => s[0] === a) + 1).bodies.at(-1).T)")
    assert heat == pytest.approx([280, 80, -48], abs=1)


def test_d4_the_map_tells_which_stars_have_planets(page):
    hold(page)
    page.click("#kartta")
    assert "Renkaalla" in page.locator("#tahdesta").inner_text()
    told = page.evaluate("['Pollux', 'Betelgeuse'].map(a => { choosestar(CHART.find(s => s.name === a).n); return $('tahdesta').textContent.includes('Planeettoja ei ole löydetty'); })")
    assert told == [False, True]


def test_b5_the_stars_are_the_real_ones_at_their_places_in_the_sky(page):
    stars = {s["name"]: s for s in page.evaluate("Array.from({ length: STARS }, (_, n) => starInfo(n))")}
    assert len(stars) == page.evaluate("STARS") == 8854
    # every star of version 4 has kept its number, as saves go by it
    assert page.evaluate("KNOWN === 296 && [...Array(KNOWN).keys()].slice(1).every(n => SKY[n - 1][0] === starInfo(n).name)")
    for name, own in [("Betelgeuse", False), ("Pollux", True), ("TRAPPIST‑1", True), ("Vega", True), ("Cygnus X‑1", False), ("HL Tauri", True)]:
        assert stars[name]["worlds"] is own, name

    def apart(p, q):
        u, v = [[stars[n][k] / math.hypot(*(stars[n][j] for j in "xyz")) for k in "xyz"] for n in (p, q)]
        return math.degrees(math.acos(sum(i * j for i, j in zip(u, v))))
    for p, q, deg in [("Dubhe", "Merak", 5.4), ("Betelgeuse", "Rigel", 18.6), ("Vega", "Deneb", 23.8), ("Dubhe", "Pohjantähti", 28.7)]:
        assert abs(apart(p, q) - deg) < 0.3, (p, q)
    assert stars["Betelgeuse"]["like"] < 1000 < 6000 < stars["Rigel"]["like"]


def test_b5_the_sky_is_not_a_mirror_image_and_has_the_constellations(page):
    hold(page)
    page.click("#kartta")
    page.evaluate("frames72(2)")
    for _ in range(24):
        if page.locator("#kuvio").inner_text() != "Orion":
            page.click("#seuraava")
            page.evaluate("frames72(2)")
    assert page.locator("#kuvio").inner_text() == "Orion"
    at = page.evaluate("Object.fromEntries(['Betelgeuse', 'Bellatrix', 'Rigel', 'Saiph'].map(n => { const s = CHART.find(s => s.name === n); return [n, G3D.sky(s)]; }))")
    # as in the winter sky of Finland: Betelgeuse up on the left, Rigel down on the right
    assert at["Betelgeuse"][0] < at["Bellatrix"][0] and at["Saiph"][0] < at["Rigel"][0] and at["Betelgeuse"][1] < at["Rigel"][1]
    shapes = page.evaluate("SHAPES.map(s => [s.name, s.lines.flat().every(n => CHART[n] && n > 0)])")
    assert len(shapes) == 24 and all(ok for _, ok in shapes)
    seen = set()
    for _ in range(24):   # all the way round, each in the middle when its turn comes
        page.click("#seuraava")
        page.evaluate("frames72(3)")
        seen.add(page.locator("#kuvio").inner_text())
    assert len(seen) == 24


def test_b5_the_sky_follows_the_finger(page):
    hold(page)
    page.click("#kartta")
    page.evaluate("const s = charted().find(s => s.name === 'Megrez'); Object.assign(look, facing(s.x, s.y, s.z)); frames72(2)")
    where = lambda: page.evaluate("(() => { const s = CHART.find(s => s.name === 'Megrez'); return G3D.sky(s); })()")
    x, y, _ = where()
    touch(page, ("pointerdown", 1, 180, 300), *[("pointermove", 1, 180 + 6 * i, 300 + 4 * i) for i in range(1, 11)], ("pointerup", 1, 240, 340))
    page.evaluate("frames72(1)")
    x2, y2, _ = where()
    assert 35 < x2 - x < 80 and 20 < y2 - y < 60


def test_b5_a_drag_during_the_glide_to_the_next_constellation_does_not_jump(page):
    hold(page)
    page.click("#kartta")
    page.evaluate("frames72(2)")
    for _ in range(9):
        page.click("#seuraava")
    yaw = page.evaluate("look.yaw")
    touch(page, ("pointerdown", 1, 180, 300), ("pointermove", 1, 192, 300), ("pointerup", 1, 192, 300))
    assert 0 < page.evaluate("look.yaw") - yaw < 0.2
    page.evaluate("frames72(1)")
    assert abs(page.evaluate("look.yaw") - yaw) < 0.2


def test_b5_the_flash_of_a_planet_falling_into_a_giant_star_is_on_its_surface(page):
    far, r = rules(page, "const w = startStar(SKY.findIndex(s => s[0] === 'Rigel') + 1), s = w.bodies[0], p = at(w, 'kaasu', 90, 0); p.x = s.x + s.r * .95; p.y = s.y; p.z = s.z; p.vx = -20; p.vy = p.vz = 0; w.fx.length = 0; step(w, .05);"
                   " const f = w.fx.find(f => f.what === 'swallow'); return [Math.hypot(f.x - s.x, f.y - s.y, f.z - s.z), s.r];")
    assert r > 14 and abs(far - r) < 1


def fly(page, n):
    page.click("#kartta")
    page.evaluate("frames72(1)")
    if not n:
        page.click("#kotiin")
    else:
        x, y, _ = page.evaluate("n => { const s = CHART[n], e = G3D.eye; Object.assign(look, facing(s.x - e.x, s.y - e.y, s.z - e.z)); look.yaw += .12; frames72(.5); return G3D.sky(s); }", n)
        tap(page, x, y)
        assert page.evaluate("map.picked") == n
        page.click("#lenna")
    page.evaluate("frames72(8)")


def test_b3_fly_away_change_something_come_back_and_reload(page):
    hold(page)
    page.evaluate("add(world, 'kivi', 1, 0, 0, -22, null)")
    home = page.evaluate("world.bodies.length")
    t = page.evaluate("world.t")
    page.click("#kartta")
    page.evaluate("frames72(1)")
    assert page.evaluate("world.t") == t and page.locator("#tahtikortti").is_visible() and not page.locator("#ala").is_visible()
    page.click("#takaisin")
    fly(page, 2)
    assert page.evaluate("[place, world.bodies.length, map]") == [2, 8, None] and page.locator("#vuosi").inner_text().startswith("TRAPPIST")
    assert page.locator("#kumoa").is_disabled()
    page.evaluate("pick(3)")
    page.click("#poista")
    fly(page, 30)
    assert page.evaluate("place") == 30
    page.evaluate("openMap(); choosestar(2)")
    assert page.locator("#tahdesta").inner_text().startswith("Olet muokannut tätä. Pieni punainen")
    page.click("#takaisin")
    fly(page, 2)
    assert page.evaluate("world.bodies.length") == 7
    page.evaluate("save()")
    page.reload()
    page.wait_for_function("window.G3D && G3D.ready && sized")
    hold(page)
    assert page.evaluate("[place, world.bodies.length]") == [2, 7]
    assert page.evaluate("k => localStorage.getItem(k + 'tahti:30')", KEY) is None   # only looked at: nothing to keep
    fly(page, 0)
    assert page.evaluate("[place, world.bodies.length]") == [0, home] and page.locator("#vuosi").inner_text().startswith("Vuosi")
    # the changed system can be started afresh, and that can be undone
    fly(page, 2)
    page.click("#maailmat")
    page.locator("#lista button", has_text="alusta").click()
    assert page.evaluate("world.bodies.length") == 8
    page.click("#kumoa")
    assert page.evaluate("world.bodies.length") == 7


def test_b3_pinching_out_goes_on_into_the_map_and_back(page):
    """The owner: the Sun stays in the middle and the view does not change, but the other stars can be tapped."""
    hold(page)
    pinch = lambda a, b: touch(page, ("pointerdown", 1, 180 - a, 300), ("pointerdown", 2, 180 + a, 300), *[(k, f, 180 + d * (a + (b - a) * i / 8), 300) for i in range(1, 9) for k, f, d in [("pointermove", 1, -1), ("pointermove", 2, 1)]], ("pointerup", 1, 180 - b, 300), ("pointerup", 2, 180 + b, 300))
    was = page.evaluate("[look.yaw, look.pitch]")
    sky = "(() => { const s = charted().find(s => s.name === 'Vega'); return G3D.sky(s); })()"
    for _ in range(8):
        if not page.evaluate("!!map"):
            page.evaluate("frames72(1)")
            before = page.evaluate(sky)
            pinch(110, 50)
    assert page.evaluate("!!map")
    first = page.evaluate("look.dist / farthest()")
    page.evaluate("frames72(.05)")
    assert 1.2 < first < 3 and page.evaluate("[look.yaw, look.pitch]") == pytest.approx(was, abs=.08)     # no jump: only what the fingers turned
    after = page.evaluate(sky)
    assert (before is None) == (after is None) and (before is None or abs(before[0] - after[0]) < 40)
    page.evaluate("frames72(2)")
    x, y, _ = page.evaluate("middle()")
    assert abs(x - 180) < 3 and 60 < y < page.evaluate("$('tahtikortti').offsetTop")              # the Sun is in the middle
    touch(page, ("pointerdown", 1, 100, 300), ("pointermove", 1, 160, 360), ("pointermove", 1, 260, 420), ("pointerup", 1, 260, 420))
    page.evaluate("frames72(1)")
    assert page.evaluate("middle()")[:2] == pytest.approx([x, y], abs=3)                         # and stays there
    for _ in range(4):
        if page.evaluate("!!map"):
            pinch(20, 150)
            page.evaluate("frames72(.5)")
    assert page.evaluate("[map, place]") == [None, 0]
    page.evaluate("frames72(1)")
    assert page.evaluate("look.pitch") >= .09


@pytest.mark.parametrize("scene", ["aurinko", "kaksoset", "galaksit", "tyhja"])
def test_b3_the_map_names_what_is_at_home(page, scene):
    hold(page)
    said = page.evaluate("""s => { begin(startScene(s)); frames72(1); openMap(); const was = cx.fillText, said = new Set(); cx.fillText = function (t) { said.add(t); return was.apply(this, arguments); }; frames72(2); cx.fillText = was; return [...said].filter(t => t.includes('(olet')); }""", scene)
    assert said == [(page.evaluate("heaviest(world)?.name") or "Koti") + " (olet täällä)"]
    assert (said == ["Aurinko (olet täällä)"]) == (scene == "aurinko")


def test_b3_old_and_broken_saves(site, context):
    v1 = '{"scene":"kaksoset","t":50,"next":9,"touched":true,"bodies":[{"id":1,"name":"Vanha","kind":"star","x":0,"y":0,"z":0,"vx":0,"vy":0,"vz":0,"water":0,"warm":0,"T":5500,"seed":0.1,"hue":0.1,"ring":0,"spin":1,"tilt":0.1,"pits":[],"parent":0,"turn":0,"turns":0,"mild":true,"made":true,"m":2000,"r":4}],"stars":[]}'
    page = open_game(site, context, maailma=v1, **{"tahti:2": "{broken", "tahdet": "[2]"})
    hold(page)
    assert page.evaluate("[place, world.bodies.length, world.bodies[0].name, world.view]") == [0, 1, "Vanha", 150]
    fly(page, 2)
    assert page.evaluate("[place, world.bodies.length]") == [2, 8] and page.errors == []


def test_b3_only_the_forty_latest_changed_systems_are_kept(page):
    hold(page)
    page.evaluate("for (let n = 1; n <= 43; n++) { place = n; world = startStar(n); world.touched = true; save(); }")
    have = page.evaluate("k => Object.keys(localStorage).filter(x => x.startsWith(k + 'tahti:')).map(x => +x.split(':').pop()).sort((a, b) => a - b)", KEY)
    assert have == list(range(4, 44)) and page.evaluate("k => !!localStorage.getItem(k + 'paikka')", KEY)


@pytest.mark.parametrize("size", [(360, 640), (360, 740), (740, 360)])
def test_b4_the_map_fits(site, browser, size):
    ctx = browser.new_context(viewport={"width": size[0], "height": size[1]}, has_touch=True)
    try:
        page = open_game(site, ctx)
        hold(page)
        page.click("#kartta")
        longest = page.evaluate("CHART.reduce((a, s) => s.about.length > a.about.length ? s : a).n")
        page.evaluate("n => { choosestar(n); frames72(.5); }", longest)
        for sel in ["#takaisin", "#lenna", "#tahtikortti"]:
            b = page.locator(sel).bounding_box()
            assert b["x"] >= 0 and b["y"] >= 0 and b["x"] + b["width"] <= size[0] and b["y"] + b["height"] <= size[1]
        back = page.locator("#ai-pelit-back").bounding_box()
        assert back["y"] + back["height"] < page.locator("#tahtikortti").bounding_box()["y"] or size[0] > size[1]
        page.click("#takaisin")
        boxes = [page.locator(f"#{i}").bounding_box() for i in ["tehtavat", "kartta", "maailmat", "ai-pelit-back"]]
        row = sorted(boxes, key=lambda b: b["x"])
        assert all(a["x"] + a["width"] <= b["x"] for a, b in zip(row, row[1:]))
    finally:
        ctx.close()


# ---- C1: a star explodes ----
@pytest.mark.parametrize("how,left", [
    ("const s = put(w, 'tahti', { m: 7000 }); resize(w, s, 7999); if (w.blasts.length) throw 1; resize(w, s, 8000);", "neutron"),
    ("const s = add(w, 'tahti', 9999, 0, 0, 0, null);", "neutron"),
    ("const s = add(w, 'tahti', 10000, 0, 0, 0, null);", "hole"),
    ("const s = put(w, 'tahti', { m: 6000 }); put(w, 'tahti', { m: 3000, x: 30, vx: -60 }); go(w, 1);", "neutron"),
    ("const s = put(w, 'tahti', { m: 7000 }); put(w, 'tahti', { m: 5000, x: 30, vx: -60 }); go(w, 1);", "hole"),
])
def test_c1_a_too_heavy_star_explodes_once(page, how, left):
    kind, m, novas, blasts = rules(page, "const w = newWorld(); " + how + " return [s.kind, s.m, w.fx.filter(f => f.what === 'nova').length, w.blasts.map(q => q.m)];")
    assert kind == left and novas == 1 and len(blasts) == 1 and 0.15 < m / blasts[0] < 0.45


def test_c1_three_clouds_at_most(page):
    assert rules(page, "const w = newWorld(); for (let i = 0; i < 5; i++) add(w, 'tahti', 9000, i * 200, 0, 0, null); return w.blasts.map(q => q.id);") == [3, 4, 5]


def test_c1_a_giant_of_the_map_explodes_too(page):
    got = rules(page, "const n = Array.from({ length: STARS }, (_, n) => n).find(n => n && starInfo(n).name === 'Betelgeuse'), w = startStar(n), s = w.bodies[0], r = s.r; resize(w, s, 8000); return [s.kind, r, s.r, light(s)];")
    assert got[0] == "neutron" and got[2] < 1 < got[1] and got[3] == 0


def test_c1_the_slider_does_nothing_more_until_the_finger_is_lifted(page):
    hold(page)
    got = page.evaluate("""() => { pick(1); const e = document.getElementById('kokoa'), out = [], to = v => { e.value = v; e.dispatchEvent(new Event('input')); const b = byId(world, 1); out.push([b.kind, Math.round(b.m)]); };
      to(900); to(950); to(1000); to(1000); e.dispatchEvent(new Event('change')); frames72(.1); out.push(+e.value, undo.length); to(1000); takeBack(); takeBack(); out.push(byId(world, 1).m, world.blasts.length); return out; }""")
    assert got[0][0] == "star" and got[1] == got[2] == got[3] and got[1][0] == "neutron"
    assert 500 < got[4] < 1000 and got[5] == 1 and got[6][0] == "hole" and got[7:] == [2000, 0]
    assert page.locator("#kortti button").all_inner_texts() == ["Lähelle", "🗑", "✕", "Tönäise", "Laskeudu", "Vertaa Aurinkoon"]   # no button that explodes


# ---- C2: its shell ----
def test_c2_the_shell_reaches_each_body_once_near_ones_worst(page):
    got = rules(page, """const w = newWorld(), s = put(w, 'tahti', { m: 7000 }), at = (n, t, d, o) => put(w, t, { name: n, x: d, ...o });
      at('kuu', 'kuu', 30); at('maa', 'vesi', 45, { T: 15 }); at('jatti', 'kaasu', 60, { m: 4 }); at('kauas', 'vesi', 220, { T: 15 }); at('kaukokuu', 'kuu', 150); resize(w, s, 8000); w.fx = [];
      const real = scorch, hits = [], after = {}; scorch = (w, b, q, d) => { hits.push([b.name, w.t - w.blasts[0].t, shell(w.t - w.blasts[0].t) - d]); real(w, b, q, d); after[b.name] = [b.T, b.water, b.m]; };
      try { step(w, 0.05); const first = [hits.length, named(w, 'maa').T]; for (let i = 0; i < 1000; i++) step(w, 0.05);
        return { first, hits, after, gone: w.fx.filter(f => f.what === 'gone').map(f => f.a.name) }; } finally { scorch = real; }""")
    assert got["first"][0] == 0 and got["first"][1] < 30            # nothing before it gets there
    names = [h[0] for h in got["hits"]]
    assert sorted(names) == sorted(set(names)) and names.index("kuu") < names.index("maa") < names.index("kauas")
    assert all(0 <= h[2] < 4 for h in got["hits"])
    near, gas, far = (got["after"][n] for n in ["maa", "jatti", "kauas"])
    assert got["gone"] == ["kuu"] and "kaukokuu" in names
    assert near[0] > 700 and near[1] < 0.2 and gas[2] < 3.9 and far[0] < 120 and far[1] > 0.55


@pytest.mark.parametrize("dt", [0.02, 0.08])
def test_c2_planets_that_fly_out_with_the_shell_are_hit_once(page, dt):
    """Without the Sun's pull they run along with the shell: it used to hit some twice and pass others."""
    got = rules(page, """const real = scorch, out = []; try { for (let k = 0; k < 12; k++) {
        let w = startScene('aurinko'); go(w, k * 0.7); const ids = w.bodies.slice(1).map(b => b.id), hits = {}, lost = new Set(); scorch = (w, b, q, d) => { hits[b.id] = (hits[b.id] || 0) + 1; real(w, b, q, d); };
        resize(w, w.bodies[0], 8000); for (let t = 0, n = 0; t < 60; t += DT) { step(w, DT); if (n++ === 40) w = unpack(pack(w)); for (const id of ids) if (!byId(w, id) && !hits[id]) lost.add(id); }
        const q = w.blasts[0]; out.push([Math.max(...Object.values(hits)), Object.keys(hits).length, ids.filter(id => !hits[id] && !lost.has(id) && gap(byId(w, id), q) <= shell(w.t - q.t)).length]); } } finally { scorch = real; } return out;""".replace("DT", str(dt)))
    assert len(got) == 12 and all(most == 1 and bodies > 5 and missed == 0 for most, bodies, missed in got), got


def test_c2_the_cloud_fades_away_and_a_save_keeps_it(page):
    got = rules(page, """const w = startScene('aurinko'); resize(w, w.bodies[0], 8000); go(w, 2); const a = unpack(pack(w)), t = a.blasts[0].t, same = a.t - t; w.bodies = [w.bodies[0]]; go(w, 20 * YEAR - 3, 0.1); const before = w.blasts.length; go(w, 2, 0.1);
      const old = JSON.parse(pack(w)); delete old.blasts; const o = unpack(JSON.stringify(old)).blasts.length; old.blasts = [null, { x: 'a' }, 3]; return [same, before, w.blasts.length, o, unpack(JSON.stringify(old)).blasts.length];""")
    assert got[0] == pytest.approx(2, abs=0.05) and got[1:] == [1, 0, 0, 0]


# ---- C3: life ----
def test_c3_liquid_seas_turn_green_then_light_up(page):
    got = rules(page, """const w = lone(), b = add(w, 'vesi', 2, 40, 0, 0, null), dry = add(w, 'kivi', 2, 0, 0, 60, null), at = []; for (let i = 0; i < 20 * YEAR / 0.05; i++) { step(w, 0.05); for (const f of w.fx) if (f.what in LIVES) at.push([f.what, f.a.id === b.id, w.t / YEAR]); w.fx = []; }
      return [at, dry.life, state(b)];""")
    assert [(a, own) for a, own, _ in got[0]] == [("life", True), ("city", True)]
    assert got[0][0][2] == pytest.approx(2, abs=0.3) and got[0][1][2] == pytest.approx(12, abs=0.3) and got[1] == 0 and "kaupunkeja" in got[2]


@pytest.mark.parametrize("deed,what", [
    ("carry(w, b, 90, 0, 0, []); settle(w, b, []); go(w, 30);", "dead"),
    ("carry(w, b, 15, 0, 0, []); settle(w, b, []); go(w, 30);", "dead"),
    ("put(w, 'kivi', { m: 0.6, wide: 9, x: b.x + 3, vx: b.vx - 8, vz: b.vz }); go(w, 1);", "dead"),
    ("put(w, 'komeetta', { wide: 9, x: b.x + 3, vx: b.vx - 8, vz: b.vz }); go(w, 1);", "dark"),
    ("go(w, 5);", None),
])
def test_c3_what_ends_it(page, deed, what):
    life, did = rules(page, "const w = lone(), b = add(w, 'vesi', 2, 40, 0, 0, null); b.life = 30; " + deed + " return [b.life, w.fx.map(f => f.what).filter(k => k in LIVES)];")
    assert did == ([what] if what else []) and (life == 0 if what == "dead" else 9 < life < 12 if what else life == 30)


def test_c3_no_cities_on_lava_after_the_sun_explodes(page):
    got = rules(page, """const w = startScene('aurinko'), b = named(w, 'Maa'), texts = new Set(); resize(w, w.bodies[0], 8000); w.fx = []; let dead = 0;
      for (let i = 0; i < 1500; i++) { step(w, 0.02); dead += w.fx.filter(f => f.what === 'dead' && f.a.id === b.id).length; w.fx = []; if (w.bodies.includes(b)) texts.add(state(b).replace(/^.*?· /, '')); } return [dead, [...texts]];""")
    assert got[0] == 1 and "pinta on laavaa" in got[1] and not any(("laavaa" in t or "kuiva" in t) and "," in t for t in got[1]), got


def test_c3_the_earth_of_an_older_save_lives(page):
    got = rules(page, """const w = startScene('aurinko'), was = named(w, 'Maa').life; add(w, 'vesi', 2, 0, 0, 48, null); const old = JSON.parse(pack(w)); old.bodies.forEach(b => delete b.life); const a = unpack(JSON.stringify(old)); named(a, 'Maa').T = -60; const c = JSON.parse(pack(a)); c.bodies.forEach(b => delete b.life);
      return [was, named(a, 'Maa').life, a.bodies.filter(b => b.life).length, unpack(JSON.stringify(c)).bodies.filter(b => b.life).length];""")
    assert got == [30, 30, 1, 0]


# ---- C4: a push ----
@pytest.mark.parametrize("name,dx,dz", [("Maa", 3, 0), ("Maa", -4, 5), ("Mars", 0, -7), ("Kuu", 1, 0)])
def test_c4_the_drawn_path_is_the_path_it_takes(page, name, dx, dz):
    got = rules(page, f"""const w = startScene('aurinko'), b = named(w, '{name}'), f = foresee(w, b, {dx}, {dz}, true), home = byId(w, f.home), whole = TAU * round(w, b).d / round(w, b).v, h = clamp(whole / 120, 0.01, 0.5), n = Math.min(f.at.length / 3 - 1, 50), kuu = gap(named(w, 'Maa'), named(w, 'Kuu'));
      const v = [b.vx, b.vz]; shove(w, b, {dx}, {dz}); const dv = [b.vx - v[0], b.vz - v[1]]; let off = 0, far = 0; for (let i = 1; i <= n; i++) {{ step(w, h, Math.max(STEP, whole / 600)); off = Math.max(off, Math.hypot(b.x - home.x - f.at[i * 3], b.z - home.z - f.at[i * 3 + 2])); far = Math.max(far, gap(b, home)); }}
      return [off / far, dv, gap(named(w, 'Maa'), named(w, 'Kuu')) / kuu];""")
    assert got[0] < 0.05 and got[1] == pytest.approx([dx, dz])
    if name == "Maa":
        assert 0.6 < got[2] < 1.5   # the Moon came along


def test_c4_a_push_with_the_finger(page):
    hold(page)
    page.evaluate("pick(4); setSpeed(0); look.turn = null; frames72(1)")
    speed_of = "(() => { const b = byId(world, 4); return [b.vx, b.vz]; })()"
    was = page.evaluate(speed_of)
    page.click("#tonaise")
    assert page.locator("#ohje").is_visible()
    tap(page, 180, 300)                                                       # no drag, no push
    touch(page, ("pointerdown", 1, 100, 300), ("pointermove", 1, 170, 300), ("pointerdown", 2, 200, 300), ("pointerup", 1, 170, 300), ("pointerup", 2, 200, 300))
    assert page.evaluate(speed_of) == was and page.evaluate("[undo.length, pushing, aim]") == [0, True, None]
    touch(page, ("pointerdown", 1, 100, 300), ("pointermove", 1, 140, 300), ("pointermove", 1, 170, 300))
    page.evaluate("frames72(.1)")
    assert page.evaluate("aim.path.at.length") > 30 and page.evaluate(speed_of) == was
    touch(page, ("pointerup", 1, 170, 300))
    now = page.evaluate(speed_of)
    assert abs(now[0] - was[0]) + abs(now[1] - was[1]) > 1 and page.evaluate("[undo.length, pushing, picked]") == [1, False, 4]
    page.click("#kumoa")
    assert page.evaluate(speed_of) == was


def test_close_up_a_drag_on_the_globe_turns_the_view(page):
    """It used to fling the planet out of its orbit, unseen: the view follows it."""
    hold(page)
    page.evaluate("setSpeed(0); pick(4); closeUp(byId(world, 4)); frames72(3)")
    was = page.evaluate("[byId(world, 4).x, byId(world, 4).z]")
    yaw = page.evaluate("look.yaw")
    touch(page, ("pointerdown", 1, 150, 260), ("pointermove", 1, 190, 260), ("pointermove", 1, 250, 260), ("pointerup", 1, 250, 260))
    assert page.evaluate("[byId(world, 4).x, byId(world, 4).z]") == was
    assert page.evaluate("[undo.length, held]") == [0, None] and page.evaluate("look.yaw") < yaw - 0.3


@pytest.mark.parametrize("button,left,earth,ground", [("kumoa", 0, True, False), ("poista", 2, False, False), ("laskeudu", 1, True, True)])
def test_c4_a_button_tapped_during_a_push_drops_the_push(page, button, left, earth, ground):
    hold(page)
    page.evaluate("setSpeed(16); pick(4); look.turn = null; frames72(.1); remember()")
    page.click("#tonaise")
    touch(page, ("pointerdown", 1, 100, 300), ("pointermove", 1, 140, 300), ("pointermove", 1, 170, 300))
    assert page.evaluate("!!aim?.push")
    got = page.evaluate("""n => { const moon = world.bodies.find(b => b.name === 'Kuu'), was = [moon.vx, moon.vz].join(), e = document.getElementById(n); e.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 2 })); e.click();
      const c = document.getElementById('c'); for (const t of ['pointermove', 'pointerup']) c.dispatchEvent(new PointerEvent(t, { pointerId: 1, clientX: 220, clientY: 300, bubbles: true }));
      const now = world.bodies.find(b => b.name === 'Kuu'), same = [now.vx, now.vz].join() === was, t = world.t; frames72(4); return [undo.length, !!byId(world, 4), !!land, aim, same, world.t > t]; }""", button)
    assert got == [left, earth, ground, None, True, True]


# ---- D2: real time (the owner's wish) ----
def test_d2_in_real_time_a_year_takes_a_year(page):
    hold(page)
    page.evaluate("setSpeed(1 / 64)")
    page.click("#hitaammin")
    assert "vuosi kestää vuoden" in page.locator("#viesti").inner_text()
    got = page.evaluate("() => { const t = world.t; for (let i = 0; i < 36000; i++) advance(0.1); return (world.t - t) / YEAR; }")    # an hour
    assert got == pytest.approx(1 / (365.25 * 24), rel=0.01)
    # what the player does still happens at once
    assert page.evaluate("() => { resize(world, byId(world, 1), 8000); advance(1 / 60); return document.getElementById('viesti').textContent; }") == "Aurinko räjähti supernovana!"


def test_d2_the_clouds_follow_the_speed(page):
    """The owner: in real time they moved too fast."""
    hold(page)
    got = page.evaluate("() => [0, ...SPEEDS].map(s => { setSpeed(s); const was = drift; frames72(1); return drift - was; })")
    assert got == pytest.approx([0, 0.1, 0.1, 0.1, 0.1, 0.25, 1, 1, 1, 1, 1])


def test_d2_real_time_stays_on_the_ground_and_back(page):
    hold(page)
    page.evaluate("setSpeed(SPEEDS[0]); pick(4)")
    page.click("#laskeudu")
    page.evaluate("frames72(3.5)")
    assert page.evaluate("[land.k, speed === REALTIME]") == [1, True]
    page.click("#nouse")
    page.evaluate("frames72(3.5)")
    assert page.evaluate("[land, speed === REALTIME]") == [None, True]


# ---- D3: the sky's bodies are as wide as in the real sky (the owner: "way too big") ----
@pytest.mark.parametrize("ground,body,real", [("Maa", "Aurinko", 0.53), ("Maa", "Kuu", 0.52), ("Kuu", "Maa", 1.9), ("Mars", "Aurinko", 0.35)])
def test_d3_the_sun_and_the_moon_are_small_from_the_ground(page, ground, body, real):
    hold(page)
    page.evaluate("n => { setSpeed(0); landOn(world.bodies.find(b => b.name === n)); frames72(3.5); }", ground)
    got = page.evaluate("""n => { const b = world.bodies.find(b => b.name === n), on = byId(world, land.id); return [2 * Math.asin(G3D.size(b.id) / gap(b, on)) * 180 / Math.PI, G3D.size(b.id) / b.r]; }""", body)
    assert real * 0.7 < got[0] < real * 1.4, got
    page.evaluate("takeOff(); frames72(3.5)")
    assert page.evaluate("n => { const b = world.bodies.find(b => b.name === n); return G3D.size(b.id) / b.r; }", body) == pytest.approx(1)


# ---- C5: on the ground ----
def test_c5_down_look_around_and_back(page):
    hold(page)
    page.evaluate("setSpeed(256); pick(4); frames72(.1)")
    page.click("#laskeudu")
    page.evaluate("frames72(3.5)")
    assert page.evaluate("[speed, G3D.risen(byId(world, 1)), document.getElementById('nopeammin').disabled]") == [1 / 64, True, False]
    x, y = page.evaluate("(() => { const b = byId(world, 1); return G3D.project(b.x, b.y, b.z); })()")[:2]
    assert 0 < x < 360 and 0 < y < 480                                        # one faces the Sun
    assert not page.locator("#kortti").is_visible() and not page.locator("#lisaa").is_visible() and not page.locator("#yla").is_visible()
    page.click("#nopeammin")
    page.click("#nopeammin")
    assert page.evaluate("[speed, document.getElementById('nopeammin').disabled]") == [1 / 4, True]   # faster, a day would only flicker
    page.evaluate("setSpeed(1 / 64)")
    yaw, pitch, fov = page.evaluate("[land.yaw, land.pitch, land.fov]")
    touch(page, ("pointerdown", 1, 100, 300), ("pointermove", 1, 160, 300), ("pointermove", 1, 160, 340), ("pointerup", 1, 160, 340))
    touch(page, ("pointerdown", 1, 100, 300), ("pointerdown", 2, 200, 300), ("pointermove", 2, 300, 300), ("pointerup", 1, 100, 300), ("pointerup", 2, 300, 300))
    got = page.evaluate("[land.yaw, land.pitch, land.fov, picked]")
    # the eyes turn the way the finger went: right and down (the owner's words: it was "inverted")
    assert got[0] < yaw and got[1] < pitch and got[2] < fov * 0.6 and got[3] == 4
    page.evaluate("for (let i = 0; i < 1500 && G3D.risen(byId(world, 1)); i++) tickFrame(1 / 30)")
    assert page.evaluate("G3D.risen(byId(world, 1))") is False                # evening comes
    page.click("#nouse")
    page.evaluate("frames72(3.5)")
    assert page.evaluate("[land, speed, picked, document.body.className]") == [None, 256, 4, ""] and page.locator("#kortti").is_visible()


@pytest.mark.parametrize("pace", [256, 1024])
def test_c5_landing_with_the_time_stopped_is_slow_too(page, pace):
    hold(page)
    page.evaluate(f"setSpeed({pace}); setSpeed(0); pick(4); frames72(.1)")
    page.click("#laskeudu")
    assert page.evaluate("speed") == 0
    page.click("#seis")
    assert page.evaluate("speed") == 1 / 64
    page.click("#nopeammin")
    page.click("#nopeammin")
    assert page.evaluate("[speed, document.getElementById('nopeammin').disabled]") == [1 / 4, True]   # faster, a day would only flicker
    page.click("#nouse")
    page.evaluate("frames72(.1)")
    assert page.evaluate("speed") == pace


@pytest.mark.parametrize("name", ["Maa", "Kuu"])
@pytest.mark.parametrize("pace", [0, 64])
def test_d1_one_flies_down_and_up(page, name, pace):
    """The owner's wish: landing is animated. The planet stays in the middle, comes nearer all the time, then the ground does."""
    hold(page)
    page.evaluate("([n, p]) => { setSpeed(p); const b = world.bodies.find(b => b.name === n); pick(b.id); closeUp(b); frames72(3); window.B = b; window.T0 = world.t; }", [name, pace])
    page.click("#laskeudu")
    state = """() => { tickFrame(1 / 30); const p = G3D.project(B.x, B.y, B.z); return land && { k: land.k, x: p && p[0], y: p && p[1], big: p && p[2] * B.r, still: world.t === window.T0 }; }"""
    down = page.evaluate("() => { const f = " + state + ", out = []; for (let i = 0; i < 110; i++) out.push(f()); return out; }")
    space = [f for f in down if f["k"] < 0.5]
    assert 40 < len(space) < 60 and down[90]["k"] < 1 and down[-1]["k"] == 1                      # about three seconds
    assert all(b["big"] > a["big"] for a, b in zip(space, space[1:])) and space[-1]["big"] > space[0]["big"] * 3
    assert all(abs(f["x"] - 180) < 3 and 200 < f["y"] < 373 for f in space) and abs(space[-1]["y"] - 370) < 6
    assert all(f["still"] for f in down if f["k"] < 1)                                            # the Sun waits
    x, y = page.evaluate("n => { const b = byId(world, n === 'Kuu' ? 4 : 1); return G3D.project(b.x, b.y, b.z); }", name)[:2]   # the Sun, and on the Moon the Earth (K3)
    assert 0 < x < 360 and 0 < y < 480
    page.click("#nouse")
    up = page.evaluate("() => { const f = " + state + ", out = []; for (let i = 0; i < 110; i++) out.push(f()); return out; }")
    flown = [f for f in up if f]
    assert 85 < len(flown) < 100 and up[-1] is None
    space = [f for f in flown if f["k"] < 0.5]
    assert all(b["big"] < a["big"] for a, b in zip(space, space[1:]))
    assert page.evaluate("[picked === B.id, speed, look.dist / B.r < 6]") == [True, pace, True] and page.locator("#kortti").is_visible()


@pytest.mark.parametrize("when", [0.5, 2.5])
def test_d1_turning_back_in_flight(page, when):
    hold(page)
    page.evaluate("when => { setSpeed(256); pick(4); closeUp(byId(world, 4)); frames72(2); document.getElementById('laskeudu').click(); frames72(when); }", when)
    was = page.evaluate("[land.yaw, land.pitch, land.fov]")
    touch(page, ("pointerdown", 1, 100, 300), ("pointermove", 1, 200, 340), ("pointerup", 1, 200, 340))    # no looking around in flight
    assert page.evaluate("[land.yaw, land.pitch, land.fov]") == was
    page.click("#nouse")
    page.evaluate("frames72(.2)")
    page.click("#nouse")                                                                                 # a second tap changes nothing
    assert page.evaluate("!!land")
    page.evaluate("when => frames72(when)", when)
    assert page.evaluate("[land, speed, picked, document.body.className]") == [None, 256, 4, ""]


def test_c5_where_one_can_land(page):
    hold(page)
    got = page.evaluate("() => world.bodies.map(b => { pick(b.id); return [b.kind, document.getElementById('laskeudu').disabled]; })")
    assert all(off == (kind not in ("rock", "gas")) for kind, off in got) and {k for k, _ in got} == {"star", "rock", "gas"}


@pytest.mark.parametrize("end", [
    "world.bodies = world.bodies.filter(b => b.id !== 4)",
    "const b = byId(world, 4); resize(world, byId(world, 1), 8000); world.blasts[0].t = world.t - 1; b.m = 0.2; b.x = world.blasts[0].x + shell(1) + 1; b.y = b.z = b.vx = b.vy = b.vz = 0",
    "byId(world, 4).kind = 'gas'",
    "const b = byId(world, 4); world.bodies.push(makeBody(world, 'kaasu', { m: 50, x: b.x + 4, y: b.y, z: b.z, vx: b.vx - 20, vz: b.vz }))",
])
def test_c5_when_the_ground_goes_one_is_back_in_space(page, end):
    hold(page)
    page.evaluate("setSpeed(16); pick(4); landOn(byId(world, 4)); frames72(3.5)")
    page.evaluate("() => {" + end + "; setSpeed(16); frames72(3); }")
    assert page.evaluate("[land, document.body.className]") == [None, ""]


def test_c5_the_ground_is_what_the_planet_is_now(page):
    """The middle of the lower half of the picture, on the same spot: green, ice, lava."""
    hold(page)
    page.evaluate("setSpeed(0); landOn(byId(world, 4)); frames72(3.5)")
    look = """set => { const b = byId(world, 4); Object.assign(b, set); G3D.draw(world, look, 0, clock, land); const g = document.getElementById('g').getContext('webgl2'), p = new Uint8Array(4 * 40 * 20), s = [0, 0, 0];
      g.readPixels(g.drawingBufferWidth / 2 - 20, g.drawingBufferHeight * 0.12 | 0, 40, 20, g.RGBA, g.UNSIGNED_BYTE, p); for (let i = 0; i < p.length; i++) if (i % 4 < 3) s[i % 4] += p[i] / 800; return s; }"""
    green, bare, ice, lava = (page.evaluate(look, s) for s in [{"T": 15, "life": 30, "water": 0.65}, {"T": 15, "life": 0}, {"T": -40, "life": 0}, {"T": 1500, "water": 0}])
    assert green[1] > green[0] * 1.15 and green[1] > green[2] * 1.5
    assert bare[0] > bare[1]
    assert min(ice) > 100 and ice[2] >= ice[0]
    assert lava[0] > 120 and lava[0] > lava[2] * 2



# ---- D5: true distances, and pulls to go with them (the owner's wish) ----
def test_d5_the_solar_system_is_as_it_is(page):
    got = rules(page, """const w = startScene('aurinko'), km = 149.6e6 / AU, out = {}; for (const b of w.bodies) { const p = byId(w, b.parent); out[b.name] = [Math.round(b.r * km), p ? gap(b, p) / AU : 0]; }
      go(w, 3 * YEAR); for (const b of w.bodies) out[b.name].push(b.turns / 3); return out;""")
    real = {"Maa": (6371, 1, 1), "Mars": (3390, 1.52, .53), "Jupiter": (69911, 5.2, 0), "Neptunus": (24622, 30.1, 0), "Aurinko": (695700, 0, 0),
            "Kuu": (1737, .00257, 13.4), "Io": (1822, .00282, 206), "Europa": (1561, .00448, 103), "Ganymedes": (2634, .00715, 51), "Kallisto": (2410, .0126, 21.9), "Titan": (2575, .00817, 22.9)}
    for name, (r, far, rounds) in real.items():
        assert got[name][0] == pytest.approx(r, rel=.07) and got[name][1] == pytest.approx(far, rel=.01, abs=1e-9), (name, got[name])
        assert got[name][2] == pytest.approx(rounds, rel=.03, abs=.7), (name, got[name])


@pytest.mark.parametrize("name", ["Maa", "Jupiter"])
def test_d5_two_more_moons_stay(page, name):
    assert rules(page, f"""const w = startScene('aurinko'), p = named(w, '{name}'), had = w.bodies.filter(b => b.parent === p.id).length;
      for (let i = 0; i < 2; i++) {{ const q = moonSpot(w, p); add(w, 'kuu', .006, q.x, q.y, q.z, null); }} go(w, 5 * YEAR, .08); return w.bodies.filter(b => b.parent === p.id).length - had;""") == 2


def old_save(page, touched):
    """The home of version 3: far moons and heavy planets, without the mark of a true world."""
    return rules(page, f"""const w = newWorld('aurinko'); w.heavy = true; w.touched = {str(touched).lower()}; w.t = 100; w.bodies.push(makeBody(w, 'tahti', {{ m: 2000, name: 'Aurinko' }}));
      const maa = at(w, 'vesi', 40, 4.1, {{ name: 'Maa', home: true }}); moon(w, maa, .95, 1, {{ name: 'Kuu' }}); start(w); const s = JSON.parse(pack(w)); delete s.heavy; return JSON.stringify(s);""")


def test_d5_a_world_built_before_keeps_its_rules(site, context, page):
    p = open_game(site, context, maailma=old_save(page, True))
    assert p.evaluate("[world.heavy, world.bodies.length, place]") == [True, 3, 0]
    assert p.evaluate("(() => { while (world.t < 20 * YEAR) step(world, .08, .04); const b = n => world.bodies.find(b => b.name === n); return b('Kuu').parent === b('Maa').id && unpack(pack(world)).heavy; })()")
    assert p.errors == []


def test_d5_an_untouched_old_world_gets_the_true_distances(site, context, page):
    p = open_game(site, context, maailma=old_save(page, False))
    assert p.evaluate("[world.heavy, world.bodies.length]") == [False, 15]


def test_d5_every_real_system_holds(page):
    lost = rules(page, """const lost = []; for (const n of [1, 2, 3, 4, 5, 6, 7, ...SKY.map((s, i) => FACTS[s[0]]?.[1]?.giants || FACTS[s[0]]?.[1]?.twin ? i + 1 : 0).filter(Boolean)]) { const w = startStar(n), ids = w.bodies.map(b => b.id + ':' + b.parent).join(), sun = w.bodies[0];
      for (const b of w.bodies.slice(1)) if (gap(b, sun) < (b.r + sun.r) * 1.2) lost.push(b.name + ' inside'); go(w, YEAR, .08); if (w.bodies.map(b => b.id + ':' + b.parent).join() !== ids) lost.push(starInfo(n).name); } return lost;""")
    assert lost == []


# ---- D6: days as long as they are (the owner: "the Earth spins at quite the wrong speed") ----
def test_d6_days_are_as_long_as_they_are(page):
    got = rules(page, """const w = startScene('aurinko'), names = ['Maa', 'Mars', 'Jupiter', 'Merkurius', 'Venus', 'Kuu'], far = {}; let was = {}; for (const n of names) { far[n] = 0; was[n] = named(w, n).way; }
      const t = w.t; while (w.t - t < 30 * DAY) { step(w, DAY / 20); for (const n of names) { const a = named(w, n).way, d = a - was[n]; far[n] += Math.atan2(Math.sin(d), Math.cos(d)); was[n] = a; } }
      const m = named(w, 'Kuu'), e = named(w, 'Maa'); return [far, 30 * TAU, Math.cos(m.way) * (e.x - m.x) - Math.sin(m.way) * (e.z - m.z), gap(e, m)];""")
    far, month = got[0], got[1]
    for name, days in {"Maa": .997, "Mars": 1.026, "Jupiter": .414, "Merkurius": 58.6, "Venus": -243, "Kuu": 27.3}.items():
        assert far[name] == pytest.approx(month / days, rel=.05), name
    assert got[2] == pytest.approx(got[3], rel=.01)   # the Moon's same side is always towards the Earth


def test_d6_the_earth_turns_once_a_day_at_1x_and_never_flickers(page):
    hold(page)
    turns = """s => { setSpeed(s); const b = byId(world, 4); let was = b.way, far = 0, top = 0; for (let i = 0; i < 180; i++) { advance(1 / 60); const d = Math.abs(Math.atan2(Math.sin(b.way - was), Math.cos(b.way - was))); far += d; top = Math.max(top, d); was = b.way; } return [far / TAU, top]; }"""
    assert page.evaluate(turns, 1)[0] == pytest.approx(3 * 365.25 / 320, rel=.03)
    assert page.evaluate(turns, 1 / 64)[0] == pytest.approx(3 * 365.25 / 320 / 64, rel=.03)
    assert page.evaluate(turns, 64)[1] < .5


def test_d6_a_path_past_twin_stars_has_no_kink(page):
    """Seen in the owner's picture at Capella: a path jumped where its middle changed from one star to both."""
    hold(page)
    page.evaluate("""() => THREE_LIB.then(T => { const add = T.Object3D.prototype.add; T.Object3D.prototype.add = function (...o) { if (this.isScene) window.scene72 = this; return add.apply(this, o); };
      begin(startStar(SKY.findIndex(s => s[0] === 'Capella') + 1)); const a = world.bodies[0]; window.K = (0, eval)("add")(world, 'kivi', 1, a.x - 20, 0, a.z, { x: -60, z: 40 }); })""")
    top = page.evaluate("""() => { let top = 0, seen = new Set(); for (let i = 0; i < 240; i++) { tickFrame(1 / 30); const p = byId(world, K.parent); if (!p) break; seen.add(centre(world, K, p).all.length);
      scene72.traverse(o => { const q = o.isLine && o.visible && o.geometry.attributes.position; if (!q || q.count !== 111 || Math.hypot(o.position.x + q.getX(110) - K.x, o.position.z + q.getZ(110) - K.z) > .01) return;
        for (let j = 1; j < 111; j++) top = Math.max(top, Math.hypot(q.getX(j) - q.getX(j - 1), q.getZ(j) - q.getZ(j - 1)) / Math.hypot(q.getX(j), q.getZ(j))); }); } return [top, seen.size]; }""")
    assert top[1] == 2 and top[0] < .16, top


def test_d7_capellas_far_pair(page):
    """The owner: "it's missing Capella H". It is ten thousand times as far from the bright pair as the Earth from the Sun."""
    hold(page)
    page.evaluate("begin(startStar(SKY.findIndex(s => s[0] === 'Capella') + 1))")
    assert page.evaluate("world.bodies.map(b => b.name.slice(8))") == ["", "B", "H", "L"]
    far = page.evaluate("[gap(world.bodies[0], world.bodies[2]) / AU, gap(world.bodies[2], world.bodies[3]) / AU, byId(world, world.bodies[3].parent).name, farthest()]")
    assert far[:3] == [pytest.approx(10000, rel=.01), pytest.approx(40, rel=.01), "Capella H"] and far[3] < 1000
    page.evaluate("const h = world.bodies[2], a = world.bodies[0]; Object.assign(look, facing(h.x - a.x, h.y - a.y, h.z - a.z)); look.yaw += .15; frames72(1)")
    x, y, _ = spot(page, "Capella H")
    tap(page, x, y)
    assert page.locator("#nimi").inner_text() in ("Capella H", "Capella L")
    page.click("#lahelle")
    page.evaluate("frames72(4)")
    x, y, one = page.evaluate("(() => { const b = byId(world, picked); return [...G3D.project(b.x, b.y, b.z).slice(0, 2), G3D.project(b.x, b.y, b.z)[2] * b.r]; })()")
    assert abs(x - 180) < 3 and 100 < y < 500 and one > 40
    # a planet of one's own stays there, and the save keeps it all
    page.evaluate("const h = world.bodies[2]; window.P = add(world, 'kivi', 1, h.x + 20, h.y, h.z, null); setSpeed(64); frames72(4)")
    assert page.evaluate("world.bodies.includes(P) && byId(world, P.parent).name === 'Capella H' && unpack(pack(world)).bodies.length") == 5


# ---- E: the star map is space itself ----
def test_e1_all_stars_the_eye_can_see(page):
    got = page.evaluate("""() => { const A = charted().slice(1), at = n => A.find(s => s.name === n); return { dim: A.filter(s => s.mag <= 6.5).length, odd: A.filter(s => !(s.mag < 19) || !(long(s) > 4 && long(s) < 20000) || !s.name || /undefined|NaN/.test(s.name + s.about + s.away)).map(s => s.name),
      far: ['Sirius', 'Rigel', 'Vega', 'η Carinae', '61 Cygni'].map(n => at(n) && long(at(n))), unsure: A.filter(s => s.about.includes('arvio')).map(s => s.away.startsWith('noin')) }; }""")
    assert got["dim"] > 8800 and got["odd"] == []
    assert got["far"][0] == pytest.approx(8.6, abs=.1) and got["far"][1] == pytest.approx(860, rel=.1) and got["far"][2] == pytest.approx(25, abs=1)
    assert 150 < len(got["unsure"]) < 260 and all(got["unsure"])   # E6


def test_e1_the_sky_is_the_one_seen_from_there(page):
    """From Proxima the Sun is a bright star in Cassiopeia, and Sirius stands beside Betelgeuse; at home all is as from the Earth."""
    hold(page)
    got = page.evaluate("""() => { const way = (n, e) => { const s = CHART[n], v = { x: s.x - e.x, y: s.y - e.y, z: s.z - e.z }, l = long(v); return [v.x / l, v.y / l, v.z / l]; }, apart = (a, b) => Math.acos(a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) * 360 / TAU, num = n => CHART.find(s => s.name === n).n;
      const near = Math.max(...CHART.slice(1, KNOWN).map(s => Math.abs(magnitude(s.n) - s.mag))); enter(num('Proxima Centauri')); frames72(.1); const e = { ...G3D.eye };
      return [near, long(e), apart(way(0, e), way(num('Ruchbah'), e)), magnitude(0), apart(way(num('Sirius'), e), way(num('Betelgeuse'), e))]; }""")
    assert got[0] < .1 and got[1] == pytest.approx(4.2, abs=.1) and got[2] < 12 and .2 < got[3] < .7 and got[4] < 15


def test_e2_out_to_the_edge_and_back_without_a_jump(page):
    hold(page)
    page.evaluate("window.at72 = s => { const p = G3D.sky(s); return p && p.slice(0, 2); }; openMap(); frames72(1)")
    said, last = [], None
    for i in range(120):                                             # small pinches, all the way
        far, mid, name, wide = page.evaluate("() => { zoom(1.22); look.dist = look.to; frames72(1 / 30); return [look.dist / LY, middle() || G3D.sky(CHART[0]), $('tahti').textContent, $('vuosi').textContent]; }")
        assert abs(mid[0] - 180) < 3 and "NaN" not in wide
        if name not in said:
            said.append(name)
    assert said == ["Tähtitaivas", "Auringon naapurusto", "Linnunrata", "Naapurigalaksit", "Galaksien verkko", "Näkyvä maailmankaikkeus"]
    assert far == pytest.approx(1.3e11, rel=.01)
    assert page.evaluate("$('kuviot').style.visibility") == "hidden"
    page.evaluate("() => { for (let i = 0; i < 200 && map; i++) { zoom(1 / 1.3); frames72(1 / 30); } frames72(3); }")
    assert page.evaluate("[map, place, look.eye ?? null]") == [None, 0, None] and page.evaluate("look.dist <= farthest() * 1.25")


def test_e2_the_slider_zooms_as_well(page):
    hold(page)
    page.evaluate("openMap(); frames72(.5); const e = $('kauko'); e.value = 1000; e.dispatchEvent(new Event('input')); e.dispatchEvent(new Event('change')); frames72(3)")
    assert page.evaluate("look.dist / LY") == pytest.approx(1.3e11, rel=.02) and page.evaluate("+$('kauko').value") > 990
    page.evaluate("$('kauko').value = 0; $('kauko').dispatchEvent(new Event('input')); frames72(4)")
    assert page.evaluate("!!map && look.dist / farthest()") == pytest.approx(1.12, abs=.05)


@pytest.mark.parametrize("name", ["Vega", "HR 3525", "Betelgeuse"])
def test_e3_the_flight_has_no_jump(page, name):
    hold(page)
    got = page.evaluate("""name => { openMap(); frames72(1); const s = CHART.find(s => s.name === name), was = { ...G3D.eye }; fly(s.n); const out = []; let e = was, left = long({ x: s.x - e.x, y: s.y - e.y, z: s.z - e.z }), worst = 0, turn = 0, yaw = look.yaw;
      for (let i = 0; i < 400 && (map || i < 200); i++) { frames72(1 / 30); const n = G3D.eye, now = Math.hypot(s.x - n.x, s.y - n.y, s.z - n.z); worst = Math.max(worst, left / now); turn = Math.max(turn, Math.abs(look.yaw - yaw)); if (now > left * 1.001) out.push([i, left, now]); left = now; yaw = look.yaw; }
      return [out, worst, turn, place === s.n, map, $('viesti').textContent]; }""", name)
    assert got[0] == [] and got[1] < 2.2 and got[2] < .2 and got[3:5] == [True, None] and name in got[5]


@pytest.mark.parametrize("size", [(360, 640), (360, 740), (740, 360)])
def test_e3_a_galaxy_can_be_flown_to_and_home_again(page, size):
    page.set_viewport_size({"width": size[0], "height": size[1]})
    page.wait_for_function("w => W === w", arg=size[0])
    hold(page)
    x, y, _ = page.evaluate("() => { openMap(); const g = GALAXIES[3]; Object.assign(look, facing(g.x, g.y, g.z)); look.yaw += .05; look.to = look.dist = 3e6 * LY; frames72(1); return G3D.sky(g); }")
    tap(page, x, y)
    assert page.locator("#tahti").inner_text().startswith("Andromedan galaksi · 2,5 milj. valovuotta")
    page.click("#lenna")
    page.evaluate("frames72(6)")
    at, across = page.evaluate("""() => { const g = GALAXIES[3], off = Math.hypot(g.x - G3D.eye.x, g.y - G3D.eye.y, g.z - G3D.eye.z), tall = 2 * off * Math.tan((W > H ? 42 : 58) * TAU / 720);
      return [map.at === g, Math.min(tall, tall * W / H) / g.wide]; }""")
    assert at and 1.05 < across < 1.25                               # seen whole: as wide as the screen's shorter side, or a little less
    assert not page.locator("#lenna").is_visible() and not page.locator("#matka").is_visible() and page.locator("#tahdesta").inner_text().startswith("Olet täällä.")
    page.click("#takaisin")
    page.evaluate("frames72(8)")
    assert page.evaluate("[map, place, world.bodies.length]") == [None, 0, 15] and page.evaluate("look.dist") < 1000


def test_e3_a_pinch_right_after_arrival_does_not_jump(page):
    hold(page)
    was = page.evaluate("""() => { openMap(); frames72(1); fly(CHART.find(s => s.name === 'Vega').n); for (let i = 0; i < 400 && map; i++) frames72(1 / 30); frames72(.2); return [map, look.dist, look.to]; }""")
    assert was[0] is None and was[1] > was[2] * 50                   # still gliding in
    touch(page, ("pointerdown", 1, 150, 300), ("pointerdown", 2, 210, 300), ("pointermove", 2, 214, 300))
    assert page.evaluate("look.dist") > was[1] * .8
    touch(page, ("pointerup", 2, 214, 300), ("pointerup", 1, 150, 300))
    page.evaluate("frames72(4)")
    assert page.evaluate("look.dist / look.to") == pytest.approx(1, rel=.05)


def test_e3_the_card_does_not_say_one_is_there_on_the_way_back(page):
    hold(page)
    page.evaluate("() => { enter(CHART.find(s => s.name === 'Vega').n); openMap(); frames72(1); fly(GALAXIES[3]); frames72(7); }")
    page.click("#takaisin")
    page.evaluate("frames72(.5)")
    assert page.evaluate("!!map.fly") and page.locator("#tahti").inner_text().startswith("Vega") and "Olet täällä" not in page.locator("#tahdesta").inner_text()


def test_e4_no_steering_by_oneself(page):
    """Eero, 2.1.2027: "Ehkä toi vapaa lento on vähän turha"."""
    hold(page)
    page.click("#kartta")
    page.evaluate("frames72(1)")
    assert page.locator("#kauko").is_visible() and "Ohjaa itse" not in page.locator("body").inner_text()


def test_e3_from_one_galaxy_to_another(page):
    hold(page)
    got = page.evaluate("""() => { openMap(); frames72(1); fly(GALAXIES[3]); frames72(7); const yaw = look.yaw; mapTurn(50, 0); const turned = look.yaw > yaw; choosegalaxy(GALAXIES[0]); const go = !$('lenna').hidden; $('lenna').click(); frames72(7);
      return [turned, go, map.at === GALAXIES[0], !!map.fly, $('tahdesta').textContent.startsWith('Olet täällä.'), place]; }""")
    assert got == [True, True, True, False, True, 0]


def test_e5_a_changed_world_is_kept_when_one_flies_into_another(page):
    hold(page)
    page.evaluate("add(world, 'vesi', 1, 30, 0, 0, null); world.touched = true; openMap(); frames72(.5); fly(1); frames72(8)")
    assert page.evaluate("place") == 1
    page.evaluate("openMap(); frames72(.5); fly(0); frames72(8)")
    assert page.evaluate("[place, world.bodies.length, world.touched]") == [0, 16, True]


# ---- F: a star beside the Sun, and the special stars ----
GO = "n => { enter(CHART.findIndex(s => s.name === n)); pick(0); look.to = look.dist = world.view; frames72(.3); }"


def beside_the_sun(page, name, seconds=8):
    page.evaluate("charted()")
    page.evaluate(GO, name)
    page.evaluate("pick(world.bodies.find(b => b.kind === 'star').id); frames72(.1)")
    page.click("#vertaa")
    page.evaluate("s => frames72(s)", seconds)


@pytest.mark.parametrize("size", [(360, 640), (360, 740), (740, 360)])
@pytest.mark.parametrize("name,times", [("Betelgeuse", 760), ("Proxima Centauri", 1 / 6.5), ("Altair", 2)])
def test_f1_a_star_and_the_sun_in_their_true_sizes(page, size, name, times):
    page.set_viewport_size({"width": size[0], "height": size[1]})
    page.wait_for_function("w => W === w", arg=size[0])
    hold(page)
    beside_the_sun(page, name)
    both_whole(page, times)
    said = page.locator("#kumpi").inner_text()
    assert said == {"Betelgeuse": "Betelgeuse on 760 kertaa Auringon levyinen", "Proxima Centauri": "Aurinko on 6,5 kertaa niin leveä kuin Proxima Centauri", "Altair": "Altair on 2 kertaa Auringon levyinen"}[name]


@pytest.mark.parametrize("name,times", [("Betelgeuse", 760), ("Proxima Centauri", 1 / 6.5), ("Altair", 2)])
@pytest.mark.parametrize("seconds", [8, .5])                         # after the opening, and in the middle of it
def test_f1_both_stay_in_sight_when_the_phone_is_turned(page, name, times, seconds):
    hold(page)
    for nth, (w, h) in enumerate([(740, 360), (360, 740), (740, 360), (360, 640)]):
        turn(page, {"width": w, "height": h})
        page.wait_for_function("w => W === w", arg=w)
        if nth == 0:
            beside_the_sun(page, name, seconds)
        else:
            page.evaluate("frames72(8)")
            both_whole(page, times)


def both_whole(page, times):
    wide, spots, free = page.evaluate("""() => { const B = beside.w.bodies, panel = $('vertailu').getBoundingClientRect();
      return [B[0].r / B[1].r, B.map(b => { const p = G3D.project(b.x, b.y, b.z); return [p[0], p[1], p[2] * b.r]; }), W > H ? [panel.left, H] : [W, panel.top]]; }""")
    assert wide == pytest.approx(times, rel=.03)
    for x, y, r in spots:                                            # both are seen whole, and neither is behind the other or the panel
        assert r - 1 < x < free[0] - r + 1 and r < y < free[1] - r
    assert abs(spots[0][0] - spots[1][0]) > spots[0][2] + spots[1][2]


def test_f1_the_world_is_not_touched(page):
    hold(page)
    page.evaluate("charted()")
    page.evaluate(GO, "Betelgeuse")
    was = page.evaluate("pick(world.bodies[0].id); frames72(.5); window.w72 = pack(world); [look.dist, look.yaw]")
    page.evaluate("window.w72 = pack(world)")
    page.click("#vertaa")
    page.evaluate("frames72(5)")
    touch(page, ("pointerdown", 1, 150, 300), ("pointermove", 1, 220, 320), ("pointerup", 1, 220, 320))
    touch(page, ("pointerdown", 1, 150, 300), ("pointerdown", 2, 210, 300), ("pointermove", 2, 300, 300), ("pointerup", 2, 300, 300), ("pointerup", 1, 150, 300))
    tap(page, 180, 300)
    page.evaluate("frames72(1); save()")
    assert page.evaluate("pack(world) === w72 && !!beside") and not page.locator("#palkki").is_visible()
    page.click("#vertailukiinni")
    assert page.evaluate("[look.dist, look.yaw]") == pytest.approx(was) and page.evaluate("beside") is None
    assert page.locator("#kortti").is_visible() and page.locator("#palkki").is_visible()


def test_f1_only_stars_are_compared_and_not_the_sun_with_itself(page):
    hold(page)
    page.evaluate("pick(world.bodies.find(b => b.name === 'Aurinko').id)")
    assert page.locator("#vertaa").is_disabled() and not page.locator("#laskeudu").is_visible()
    page.evaluate("resize(world, world.bodies.find(b => b.name === 'Aurinko'), 4000); card()")
    page.click("#vertaa")
    assert page.locator("#kumpi").inner_text().startswith("Oma Aurinkosi on 1,")
    page.click("#vertailukiinni")
    page.evaluate("pick(world.bodies.find(b => b.name === 'Maa').id)")
    assert not page.locator("#vertaa").is_visible() and page.locator("#laskeudu").is_enabled()


def test_f2_every_special_star_is_in_the_sky(page):
    got = page.evaluate("SPECIAL.map(([n, why, see]) => [n, !!(charted().find(s => s.name === n)?.known || Object.values(HOLE_NAMES).includes(n)), why.length, see.length])")
    assert len(got) == 18 and all(known and 10 < a < 70 and 20 < b < 110 for _, known, a, b in got)
    assert page.evaluate("charted().filter(s => s.name === 'η Carinae').map(s => [s.away, Math.round(long(s))])") == [["7 500 valovuotta".replace(" ", "\u00a0", 1), 7500]]


def test_f2_seven_planets_of_kepler_90_are_nearer_than_venus(page):
    hold(page)
    page.evaluate("charted()")
    page.evaluate(GO, "Kepler‑90")
    near = page.evaluate("""() => { const V = startScene('aurinko').bodies, d = (b, s) => Math.hypot(b.x - s.x, b.y - s.y, b.z - s.z), venus = d(V.find(b => b.name === 'Venus'), V[0]);
      const s = world.bodies.find(b => b.kind === 'star'); return world.bodies.filter(b => b !== s && d(b, s) < venus).length; }""")
    assert near == 7 and "seitsemän planeettaa" in page.evaluate("SPECIAL.find(s => s[0] === 'Kepler‑90')[2]")


def test_f2_the_list_takes_one_to_see_them(page):
    hold(page)
    page.click("#kartta")
    page.evaluate("frames72(1)")
    page.click("#erikoiset")
    assert page.locator("#otsikko").inner_text() == "Erikoiset tähdet 0/18" and page.locator("#lista button").count() == 18
    page.click("#lista button:has-text('Cygnus X‑1')")
    assert page.evaluate("!!map.fly") and not page.locator("#lehti").is_visible()
    page.evaluate("frames72(9)")
    assert page.evaluate("[map, CHART[place].name]") == [None, "Cygnus X‑1"] and page.locator("#neuvo").inner_text() == "Napauta mustaa aukkoa ja mene lähelle."
    page.evaluate("pick(world.bodies[0].id); frames72(.5); pick(0); frames72(.1)")
    assert page.evaluate("guide") == ""
    page.click("#kartta")
    page.evaluate("frames72(1)")
    page.click("#erikoiset")
    assert page.locator("#otsikko").inner_text() == "Erikoiset tähdet 1/18" and page.locator("#lista .nahty").count() == 1
    page.click("#lista button:has-text('Cygnus X‑1')")               # one is there already
    page.evaluate("frames72(.5)")
    assert page.evaluate("map") is None and page.locator("#neuvo").inner_text() == "Napauta mustaa aukkoa ja mene lähelle."
    assert page.evaluate("localStorage.getItem('ai-pelit:tahtipaja:erikoiset')") == '["Cygnus X‑1"]'


def test_f2_a_broken_list_of_seen_stars(site, context):
    page = open_game(site, context, erikoiset='{"a":1}')
    assert page.evaluate("seen") == [] and page.errors == []


def test_f3_a_fast_star_is_flat(page):
    hold(page)
    page.evaluate("charted()")
    page.evaluate(GO, "Altair")
    assert page.evaluate("unpack(pack(world)).bodies[0].flat") == .8


def test_f1_numbers_as_one_says_them(page):
    assert [t.replace("\u00a0", " ") for t in page.evaluate("[2.04, 12.3, 1730, 999000, 4.4e8, 1e9, 2.3e9].map(times)")] == ["2", "12", "2 000", "miljoona", "440 miljoonaa", "miljardi", "2,3 miljardia"]


# ---- G: a black hole bends light ----
# The brightness (0-255) at a place on the screen, given in the hole's drawn radii from its middle: right, up.
SEEN = """(async ([list]) => { awake = 2; frames72(.05); const g = document.getElementById('g'), c = document.createElement('canvas'); c.width = g.width; c.height = g.height; const x = c.getContext('2d'); x.drawImage(g, 0, 0);
  const h = hole72, p = G3D.project(h.x, h.y, h.z), k = g.width / W; return list.map(([a, b]) => { const d = x.getImageData(Math.round((p[0] + a * p[2] * h.r) * k) - 1, Math.round((p[1] - b * p[2] * h.r) * k) - 1, 3, 3).data; let s = 0; for (let i = 0; i < 36; i += 4) s += Math.max(d[i], d[i + 1], d[i + 2]); return s / 9; }); })"""


def a_hole(page, more="", dist=30, pitch=0, yaw=0):
    hold(page)
    page.evaluate("""([more, dist, pitch, yaw]) => { const w = newWorld('tyhja'); begin(w); setSpeed(0); window.hole72 = add(world, 'aukko', 3000, 0, 0, 0, null); eval(more); pick(0);
      Object.assign(look, { x: 0, y: 0, z: 0, pitch, yaw, dist: hole72.r * dist, to: hole72.r * dist, turn: null }); shineOf = () => 1; clock = 2; frames72(2); }""", [more, dist, pitch, yaw])   # as if gas fell in all the time: a hole alone is dark. The disk's pattern turns with the clock, which ran since the page opened


def seen(page, *places):
    return page.evaluate(SEEN, [list(places)])


def test_g1_rays_bend_as_einstein_says(page):
    bend = page.evaluate("[2.3, 2.7, 10, 1000].map(b => ray(b))")
    assert bend[0] > 10                                              # nearer than 2.6 radii it falls in
    assert bend[1] > 2.5
    assert bend[2] == pytest.approx(.2361, abs=.001)                 # 2/b + 2.945/b² + 5.33/b³ ...
    assert bend[3] == pytest.approx(2 / 1000, rel=.01)


def test_g1_the_hole_is_black_and_the_disk_shows_over_and_under_it(page):
    a_hole(page, dist=14, pitch=.05, yaw=math.pi / 2)
    middle_up, middle_down, over, under, *ends = seen(page, [0, .9], [0, -.9], [0, 2], [0, -2], [3.5, .75], [-3.5, .75], [3.5, -.75], [-3.5, -.75])
    assert middle_up < 60 and middle_down < 60
    assert over > 90 and under > 90                                  # the disk lies level: without bending nothing would be there
    assert max(ends) > 90


def test_g1_a_star_right_behind_is_a_ring(page):
    a_hole(page, "add(world, 'tahti', 1000, 0, 0, -10, null)", dist=40, pitch=.3)
    page.evaluate("Object.assign(world.bodies[1], { y: -10 * Math.sin(look.pitch), z: -10 * Math.cos(look.pitch), vx: 0, vy: 0, vz: 0 })")
    at = [[math.cos(a) * 6, math.sin(a) * 6] for a in (.6, 1.2, 1.9, 2.5, 3.8, 4.4, 5.1, 5.7)]
    with_hole = [max(c) for c in zip(*[seen(page, *[[x * k, y * k] for x, y in at]) for k in (.45, .5, .55, .6, .65, .7, .75, .8, .85, .9, .95, 1)])]
    assert min(with_hole) > 120, with_hole
    page.evaluate("world.bodies = world.bodies.filter(b => b !== hole72)")
    assert max(seen(page, *at)) < 120                                # the star itself is small, and hid behind it


def test_g1_a_star_beside_the_screen_is_seen_bent(page):
    a_hole(page, "window.star72 = add(world, 'tahti', 1000, 0, 0, -10, null)", dist=11, pitch=.3)
    places = [[x / 20, y / 5] for x in range(26, 40) for y in range(-2, 5)]   # its light comes round the other side
    put = """on => { const R = hole72.r * 60; Object.assign(star72, { r: R * .4, x: on ? -R * Math.sin(1) : 0, y: 0, z: on ? -R * Math.cos(1) : R * 50, vx: 0, vy: 0, vz: 0 }); }"""
    page.evaluate(put, False)
    without = seen(page, *places)
    page.evaluate(put, True)
    left = page.evaluate("(() => { const p = G3D.project(star72.x, star72.y, star72.z); return -p[0] - p[2] * star72.r; })()")
    assert left > 0                                                  # all of it is beside the screen
    lit = [b - a for a, b in zip(without, seen(page, *places))]
    assert sum(d > 50 for d in lit) >= 4, sorted(lit)[-12:]


def test_g2_what_is_in_front_is_not_bent(page):
    a_hole(page, "window.star72 = add(world, 'tahti', 1000, 0, 0, 1, null)", dist=40)
    before = page.evaluate("G3D.project(star72.x, star72.y, star72.z)")
    assert page.evaluate("world.bodies.length") == 2 and before
    assert seen(page, [0, 0])[0] > 150


@pytest.mark.parametrize("size", [(360, 740), (740, 360)])
def test_g2_many_holes_and_none_draw_without_errors(page, size):
    turn(page, {"width": size[0], "height": size[1]})
    page.wait_for_function("w => W === w", arg=size[0])
    a_hole(page, "for (let i = 0; i < 5; i++) add(world, 'aukko', 1000 + i * 3000, i - 2, 0, -i, null)", dist=60)
    gl = "document.getElementById('g').getContext('webgl2').getError()"
    assert page.evaluate(gl) == 0 and page.evaluate("world.bodies.length") >= 2
    page.evaluate("begin(startScene('aurinko')); frames72(.2)")
    assert page.evaluate(gl) == 0 and not page.evaluate("G3D.lost()")


def test_g2_another_hole_becomes_the_largest(page):
    a_hole(page, "window.other72 = add(world, 'aukko', 3000, 0, 0, -hole72.r * 12, null)", dist=14, pitch=.1)
    gl = "document.getElementById('g').getContext('webgl2').getError()"
    for _ in range(2):
        for hole in ("hole72", "other72"):
            page.evaluate("""([name, yaw]) => { const h = window[name]; Object.assign(look, { x: h.x, y: h.y, z: h.z, yaw, dist: h.r * 14, to: h.r * 14, turn: null }); pick(0); frames72(.2); }""", [hole, 0 if hole == "hole72" else math.pi])
            assert page.evaluate(gl) == 0
    assert page.evaluate("world.bodies.length") == 2


def test_g2_nothing_is_drawn_twice_without_a_hole(page):
    count = """() => { const g = document.getElementById('g').getContext('webgl2'), d = g.drawArrays; let n = 0; awake = 2; g.drawArrays = function (m, f, k) { if (k > 8000) n++; return d.apply(this, arguments); }; tickFrame(1 / 30); delete g.drawArrays; return n; }"""
    a_hole(page, dist=60)
    twice = page.evaluate(count)
    page.evaluate("look.to = look.dist = hole72.r * 8; frames72(.1)")
    covered = page.evaluate(count)                                   # the hole's glass fills the screen: the sky once
    page.evaluate("begin(startScene('aurinko')); frames72(.2)")
    once = page.evaluate(count)
    assert once > 0 and twice == 2 * once and covered == once


def test_g2_the_disk_is_there_again_after_the_card_lost_the_picture(page):
    a_hole(page, dist=14, pitch=.05)
    assert seen(page, [0, 2])[0] > 90
    page.evaluate("""async () => { const x = document.getElementById('g').getContext('webgl2').getExtension('WEBGL_lose_context'); x.loseContext(); await new Promise(r => setTimeout(r, 200)); x.restoreContext(); await new Promise(r => setTimeout(r, 600)); frames72(.1); }""")
    assert seen(page, [0, 2])[0] > 90


# ---- H: the light of a changed star takes its time ----
def star(page, name):
    return page.evaluate("name => { charted(); return CHART.findIndex(s => s.name === name); }", name)


def change_star(page, name, what):
    """Goes to the star, does `what` to it and comes home, as a flight does."""
    hold(page)
    n = star(page, name)
    page.evaluate("([n, what]) => { setSpeed(0); arrive(n, .1); frames72(.2); const sun = world.bodies[0]; eval(what); frames72(.2); arrive(0, .1); setSpeed(0); frames72(3); }", [n, what])
    return n


REMOVE = "pick(sun.id); document.getElementById('poista').onclick()"
# How bright it is on the screen (0-255).
BRIGHT = """async n => { awake = 2; frames72(.05); const g = document.getElementById('g'), c = document.createElement('canvas'); c.width = g.width; c.height = g.height; const x = c.getContext('2d'); x.drawImage(g, 0, 0);
  const p = G3D.sky(CHART[n]), k = g.width / W; if (!p || p[0] < 9 || p[0] > W - 9 || p[1] < 9 || p[1] > H - 9) return null; const d = x.getImageData(Math.round(p[0] * k) - 3, Math.round(p[1] * k) - 3, 7, 7).data; let m = 0; for (let i = 0; i < d.length; i += 4) m = Math.max(m, d[i], d[i + 1], d[i + 2]); return m; }"""
YEARS = "y => { world.t += y * YEAR; lightFrame(0); }"


def test_h1_a_removed_star_shines_until_its_last_light_is_here(page):
    n = change_star(page, "Sirius", REMOVE)
    far = page.evaluate("n => long(CHART[n])", n)
    assert far == pytest.approx(8.6, abs=.05)
    assert page.evaluate(BRIGHT, n) > 150                            # one looks towards it on coming home, and it is there
    assert page.evaluate("lightHint()") == "Sirius: vanha valo näkyy täällä vielä 8,6 vuotta. Nopeuta aikaa!"
    page.evaluate(YEARS, far - .2)
    assert page.evaluate(BRIGHT, n) > 150 and "alle vuoden" in page.evaluate("lightHint()")
    page.evaluate(YEARS, .3)
    assert page.evaluate(BRIGHT, n) < 60
    assert page.locator("#viesti").inner_text() == "Sirius sammui taivaalta" and page.evaluate("lightHint()") == ""


def test_h1_exactly_as_many_years_as_light_years(page):
    n = change_star(page, "Sirius", REMOVE)
    assert page.evaluate("n => { const q = lights[n][0], d = long(CHART[n]); return [d - 1e-6, d, d + 1e-6].map(a => { q.age = a; return seenAt(n, d).i; }); }", n) == [-1, 0, 0]


def test_h1_time_runs_it_out_by_itself(page):
    n = change_star(page, "Sirius", REMOVE)
    page.evaluate("setSpeed(1024); frames72(6)")
    assert page.evaluate("n => seenAt(n, long(CHART[n])).i", n) == 0


def test_h1_years_pass_everywhere_at_once(page):
    n = change_star(page, "Sirius", REMOVE)
    vega = star(page, "Vega")
    page.evaluate("v => { arrive(v, .1); frames72(.1); }", vega)
    page.evaluate(YEARS, 9)
    page.evaluate("arrive(0, .1)")
    assert page.evaluate("n => seenAt(n, long(CHART[n])).i", n) == 0


def test_h1_flying_off_one_overtakes_the_light(page):
    n = change_star(page, "Sirius", REMOVE)
    page.evaluate("n => { lights[n][0].age = 3; }", n)
    assert page.evaluate("n => [2.9, 3.1, 8.6].map(d => seenAt(n, d).i)", n) == [0, -1, -1]


def test_h2_a_star_that_blew_up_flares_and_is_then_a_dark_hole(page):
    n = change_star(page, "Betelgeuse", "sun.m = 60000; delete sun.like; explode(world, sun); world.touched = true; setSpeed(1); frames72(.1)")
    assert page.evaluate("n => lights[n].at(-1).nova && lights[n].at(-1).k === 0", n)
    page.evaluate("n => { const d = long(CHART[n]), a = d - .01 - lights[n].at(-1).age; for (const q of lights[n]) q.age += a; frames72(.1); window.before72 = magnitude(n, CHART[0]); }", n)
    assert 0 < page.evaluate("before72") < 2
    page.evaluate(YEARS, .02)
    assert page.evaluate("n => magnitude(n, CHART[0])", n) < -9 and page.locator("#viesti").inner_text() == "Betelgeuse räjähti taivaalla!"
    assert page.evaluate(BRIGHT, n) > 200
    page.evaluate(YEARS, 30)
    page.evaluate("frames72(8)")
    assert page.evaluate("n => magnitude(n, CHART[0])", n) > 15 and page.evaluate(BRIGHT, n) < 60


def test_h3_taken_back_at_once_nothing_is_ever_seen(page):
    n = change_star(page, "Sirius", REMOVE + "; frames72(.2); document.getElementById('kumoa').onclick()")
    assert page.evaluate("n => [lights[n] || null, coming]", n) == [None, None]


def test_h3_a_planet_changes_nothing_in_the_sky(page):
    n = change_star(page, "Sirius", "add(world, 'kivi', 1, 60, 0, 0, null)")
    assert page.evaluate("n => [world.touched, kept.includes(n), lights[n] || null]", n)[1:] == [True, None]


def test_h3_started_again_the_star_comes_back_later(page):
    n = change_star(page, "Sirius", REMOVE)
    page.evaluate(YEARS, 20)
    page.evaluate("n => { arrive(n, .1); begin(startStar(n)); setSpeed(0); frames72(.2); arrive(0, .1); setSpeed(0); frames72(.2); }", n)
    assert page.evaluate("n => [lights[n].length, seenAt(n, long(CHART[n])).now.k]", n) == [2, 0]
    assert page.evaluate("lightHint()") == "Sirius: uusi valo matkaa tänne vielä 8,6 vuotta. Nopeuta aikaa!"
    assert page.evaluate("n => oldLight(n)", n) == "Uusi valo matkaa Maahan vielä 8,6 vuotta. "
    page.evaluate(YEARS, 9)
    page.evaluate("frames72(3)")
    assert page.evaluate("n => seenAt(n, long(CHART[n])).now.k", n) == pytest.approx(1) and page.evaluate("n => magnitude(n, CHART[0])", n) == pytest.approx(-1.44, abs=.05)


@pytest.mark.parametrize("scene, left", [("tyhja", 0), ("galaksit", 0), ("aurinko", .04)])
def test_h3_another_world_in_the_star_s_place(page, scene, left):
    n = change_star(page, "Sirius", f"begin(startScene('{scene}')); setSpeed(0)")
    assert page.evaluate("n => lights[n].map(q => q.k)", n) == [pytest.approx(left, abs=.02)]
    assert "vanha valo" in page.evaluate("lightHint()") and page.evaluate("n => seenAt(n, long(CHART[n])).i", n) == -1
    page.evaluate(YEARS, 8.7)
    assert page.evaluate("n => seenAt(n, long(CHART[n])).i", n) == 0


def test_h3_the_same_world_from_the_start_changes_nothing(page):
    n = change_star(page, "Sirius", "begin(startStar(place)); setSpeed(0)")
    assert page.evaluate("n => [kept.includes(n), lights[n] || null]", n) == [True, None]


def test_h4_the_light_is_kept_over_a_restart(site, context, page):
    n = change_star(page, "Sirius", REMOVE)
    page.evaluate(YEARS, 4)
    page.evaluate("save()")
    page.reload()
    page.wait_for_function("window.G3D && G3D.ready && sized")
    assert page.evaluate("n => long(charted()[n]) - lights[n][0].age", n) == pytest.approx(4.6, abs=.1)


def test_h4_a_star_changed_in_version_7_sets_out_now(site, context, page):
    n = change_star(page, "Sirius", REMOVE)
    page.evaluate("save(); window.save = () => {}; localStorage.removeItem('ai-pelit:tahtipaja:valot')")
    page.evaluate("Storage.prototype.setItem = () => {}")
    page.reload()
    page.wait_for_function("window.G3D && G3D.ready && sized")
    assert page.evaluate("n => [lights[n].length, lights[n][0].k, lights[n][0].age < .1]", n) == [1, 0, True]


@pytest.mark.parametrize("broken", ['[1]', '"x"', '{"164":[{"age":null}],"99999":[],"5":3}'])
def test_h4_a_broken_list_of_lights(site, context, broken):
    page = open_game(site, context, valot=broken)
    assert page.evaluate("lights") == {} and page.errors == []


def test_h5_the_mark_on_the_ground_only_when_the_star_is_up(page):
    n = change_star(page, "Sirius", REMOVE)
    page.evaluate("pick(world.bodies.find(b => b.home).id); frames72(.5); document.getElementById('laskeudu').onclick(); frames72(9); telling = 0")
    up = page.evaluate("""n => { const s = CHART[n], was = text, out = new Set(); window.words72 = []; const said = CanvasRenderingContext2D.prototype.fillText; CanvasRenderingContext2D.prototype.fillText = function (t) { if (t.startsWith('Sirius')) words72.push(t); return said.apply(this, arguments); };
      for (let i = 0; i < 60; i++) { land.yaw = i * TAU / 60; for (const p of [-.3, .3, .9, 1.4]) { land.pitch = p; words72 = []; awake = 2; tickFrame(1e-4); const q = G3D.sky(s), risen = G3D.risen({ x: s.x * LY, y: s.y * LY, z: s.z * LY }); out.add([!!(q && risen), words72.length > 0].join()); } if (i === 29) { world.bodies.find(b => b.home).way += Math.PI; } } CanvasRenderingContext2D.prototype.fillText = said; return [...out].sort(); }""", n)
    assert up == ["false,false", "true,true"]


# ---- I: inside the galaxies, to any star ----
# Flies to a galaxy, taps it so many pixels from its middle and flies to the star there.
def tap_sky(page, x, y):
    touch(page, ["pointerdown", 1, x, y], ["pointerup", 1, x, y])
    page.evaluate("frames72(.3)")


def to_galaxy(page, name):
    hold(page)
    page.evaluate("n => { if (!map) openMap(); fly(GALAXIES.find(g => g.name === n)); frames72(9); }", name)
    return page.evaluate("G3D.sky(map.at)")


def into(page, name, dx=12, dy=-10):
    x, y, _ = to_galaxy(page, name)
    tap_sky(page, x + dx, y + dy)
    n = page.evaluate("map.picked")
    page.evaluate("document.getElementById('lenna').onclick(); frames72(12)")
    assert page.evaluate("[place, map]") == [n, None]
    return n


def test_i1_the_same_place_has_the_same_stars(site, context, page):
    look = """() => { const s = starAt(starUnder2()), all = o => JSON.stringify(starsRound(o).slice(0, 400).map(o => [o.id, o.abs, o.x, o.y, o.z])); const w = startStar(s.n); return [s.n, s.name, s.about, all(s), JSON.stringify(w.bodies.map(b => [b.name, b.x, b.z, b.m, b.T, b.seed]))]; }"""
    find = "window.starUnder2 = () => starsIn(3, 1, 900, -500, 3).concat(starsIn(3, 1, 901, -500, 3), starsIn(3, 1, 902, -500, 3))[0].id"
    page.evaluate(find)
    first = page.evaluate(look)
    other = open_game(site, context)
    other.evaluate("starsRound(starAt(1)); starsIn(3, 2, 5, 5, 0); Math.random()")
    other.evaluate(find)
    assert other.evaluate(look) == first
    # From a neighbour the shared stars are in the same places.
    near = page.evaluate("""() => { const a = starAt(starUnder2()), o = starsRound(a).find(o => o.id !== a.n && apart(o, a) > 5 && apart(o, a) < 20), A = new Map(starsRound(a).map(s => [s.id, s])); let same = 0, off = 0;
      for (const s of starsRound(starAt(o.id))) if (A.has(s.id)) { same++; off = Math.max(off, apart(s, A.get(s.id))); } return [same, off]; }""")
    assert near[0] > 300 and near[1] < 1e-6


@pytest.mark.parametrize("size", [(360, 740), (740, 360)])
@pytest.mark.parametrize("name", ["Andromedan galaksi", "M87", "Suuri Magellanin pilvi"])
def test_i2_a_tap_on_a_galaxy_takes_one_to_a_star_in_it(page, size, name):
    page.set_viewport_size({"width": size[0], "height": size[1]})
    x, y, _ = to_galaxy(page, name)
    tap_sky(page, 20, 130)
    assert page.evaluate("[map.picked, map.galaxy === map.at]") == [0, True]
    tap_sky(page, x - 6, y + 20)
    n = page.evaluate("map.picked")
    assert n.startswith("m") and name in page.locator("#tahti").inner_text() and "arvottu" in page.locator("#tahdesta").inner_text()
    p = page.evaluate("n => G3D.sky(starAt(n))", n)
    assert math.hypot(p[0] - x + 6, p[1] - y - 20) < 20
    page.locator("#lenna").tap()
    page.evaluate("frames72(12)")
    assert page.evaluate("[place, map, world.bodies[0].name === starAt(place).name, apart(starAt(place), galaxyOf(place)) < galaxyOf(place).wide / 2]") == [n, None, True, True]


def test_i2_any_galaxy_has_a_star_under_the_finger(page):
    hold(page)
    lost = page.evaluate("""() => { openMap(); const out = []; for (const g of GALAXIES.slice(1, 60)) { fly(g); frames72(8); const p = G3D.sky(g); mapTap(p[0] + 3, p[1] + 3); if (typeof map.picked !== 'string' || starAt(map.picked).galaxy !== g) out.push(g.name); } return out; }""")
    assert lost == []


def test_i3_from_star_to_star_and_home(page):
    into(page, "Andromedan galaksi")
    for _ in range(3):
        was = page.evaluate("place")
        page.evaluate("openMap(); frames72(1)")
        x, y = page.evaluate("""() => { for (let i = 0; i < 24; i++) { look.yaw += .5; frames72(.1); const s = G3D.madeStars().filter(s => s.id !== place && magnitude(s.id) < 5).map(s => G3D.sky(s)).find(p => p && p[0] > 40 && p[0] < 320 && p[1] > 110 && p[1] < 420); if (s) return s.slice(0, 2); } }""")
        tap_sky(page, x, y)
        n = page.evaluate("map.picked")
        assert isinstance(n, str) and n != was
        page.locator("#lenna").tap()
        # No jump: the way left shrinks evenly, and so goes the brightness of the sky.
        jump = page.evaluate("""n => { let top = 0, was = apart(G3D.eye, starAt(n)), x = exposure(outside()); for (let i = 0; i < 500 && map; i++) { tickFrame(1 / 30); const d = apart(G3D.eye, starAt(n)), e = exposure(outside()); top = Math.max(top, Math.abs(Math.log(d / was)), Math.abs(e - x) * .3); was = d; x = e; } return top; }""", n)
        assert page.evaluate("place") == n and jump < 0.45
    page.evaluate("openMap(); frames72(.5)")
    page.locator("#kotiin").tap()
    page.evaluate("frames72(14)")
    assert page.evaluate("[place, map, world.bodies[0].name]") == [0, None, "Aurinko"]


def test_i3_no_star_is_drawn_twice_in_flight(page):
    into(page, "Andromedan galaksi")
    twice = page.evaluate("""() => { openMap(); frames72(.5); const a = starAt(place), o = starsRound(a).find(o => apart(o, a) > 20); choosestar(o.id); fly(o.id); let bad = 0, most = 0; for (let i = 0; i < 400 && map; i++) { tickFrame(1 / 30); const ids = G3D.madeStars().map(s => s.id); most = Math.max(most, ids.length); bad = Math.max(bad, ids.length - new Set(ids).size); } return [bad, most > 300]; }""")
    assert twice == [0, True]


def test_i4_the_milky_way_from_far_off(page):
    hold(page)
    page.evaluate("openMap(); look.to = look.dist = 1.6e5 * LY; look.pitch = 1; frames72(1)")
    x, y, _ = page.evaluate("G3D.sky(GALAXIES[0])")
    tap_sky(page, x + 30, y - 20)
    n = page.evaluate("map.picked")
    assert n.startswith("m0.") and "Linnunrata" in page.locator("#tahti").inner_text()
    page.locator("#lenna").tap()
    page.evaluate("frames72(12)")
    assert page.evaluate("place") == n


def test_i4_none_is_made_up_where_all_are_known(page):
    """Not within 100 light years of the Sun, nor one that the eye would see from the Earth."""
    bad = page.evaluate("""() => { const out = [0, 0]; for (const s of [starAt(0), ...charted().filter((s, n) => n % 90 === 1)]) for (const o of starsRound(s)) { out[0]++; const d = long(o); if (d < 99.9 || o.abs + 5 * Math.log10(d / 32.616) < 6.59) out[1]++; } return out; }""")
    assert bad[0] > 5000 and bad[1] == 0


def test_i5_thick_in_the_middle_and_none_outside(page):
    near, sun, far, out = page.evaluate("""() => { const g = GALAXIES[3], at = r => { const v = fromGalaxy(g, { x: r * g.wide / 105000, y: 0, z: 0 }); return starsRound({ galaxy: g, x: g.x + v.x, y: g.y + v.y, z: g.z + v.z }).length; }; return [at(1500), at(26000), at(47000), at(60000)]; }""")
    assert near > sun > far > 200 and out == 0
    into(page, "Andromedan galaksi")
    page.evaluate("openMap(); frames72(.5)")
    lit = page.evaluate("G3D.madeStars().filter(s => magnitude(s.id) < 6.5).length")
    assert 500 < lit < 20000   # about 9000 from the Earth


def test_i6_planets_as_they_have_been_found(page):
    n, small, giants, hot, water, heavy = page.evaluate("""() => { const all = []; for (let x = 0; x < 260; x++) for (const o of starsIn(3, 1, 900 + x, -500, 0)) all.push(starAt(o.id)); const q = f => all.reduce((s, o) => s + o.planets.filter(f).length, 0) / all.length;
      return [all.length, q(p => p[1] !== 'kaasu' || p[3] < 1), q(p => p[1] === 'kaasu' && p[3] >= 1 && p[2] > 40), q(p => p[1] === 'kaasu' && p[3] >= 1 && p[2] < 5), q(p => p[1] === 'vesi'), Math.max(...all.flatMap(o => o.planets.filter(p => p[1] !== 'kaasu').map(p => p[3])))]; }""")
    assert n > 400
    assert 1 < small < 3 and 0.05 < giants < 0.17 and hot < 0.03 and 0.01 < water < 0.3 and heavy <= 12


def test_i6_the_systems_hold(page):
    lost = rules(page, """
      const out = []; let tried = 0; for (let x = 0; tried < 40; x++) for (const o of starsIn(3, x % 2, 900 + x, -500, 0)) {
        const s = starAt(o.id); if (s.planets.length < 2 || tried >= 40) continue; tried++; const w = startStar(o.id), r0 = w.bodies.map(b => gap(b, w.bodies[0])); go(w, YEAR / 2);
        w.bodies.forEach((b, i) => { if (i && Math.abs(gap(b, w.bodies[0]) / r0[i] - 1) > .15) out.push(s.name); }); if (w.bodies.length !== r0.length) out.push(s.name + ' lost');
      } return out;""")
    assert lost == []


def test_i7_a_changed_star_is_kept_and_its_old_light_seen_near_by(site, context, page):
    n = into(page, "Andromedan galaksi")
    page.evaluate("setSpeed(0); pick(world.bodies[0].id); document.getElementById('poista').onclick(); frames72(.3); save()")
    saved = page.evaluate("Object.fromEntries(Object.entries(localStorage))")
    again = open_game(site, context)
    hold(again)
    assert again.evaluate("[place, kept.includes(place), world.bodies.some(b => b.kind === 'star'), lights[place].at(-1).k]") == [n, True, False, 0]
    assert KEY + "tahti:" + n in saved
    o = again.evaluate("n => starsRound(starAt(n)).find(o => apart(o, starAt(n)) > 6 && apart(o, starAt(n)) < 30).id", n)
    again.evaluate("o => { setSpeed(0); arrive(o, .1); setSpeed(0); frames72(.3); }", o)
    d = again.evaluate("([a, b]) => apart(starAt(a), starAt(b))", [n, o])
    assert again.evaluate("coming.s.n") == n and again.evaluate("coming.left") == pytest.approx(d, rel=0.05)
    bright = again.evaluate("n => magnitude(n)", n)
    again.evaluate(YEARS, d + 0.1)
    assert again.evaluate("coming") is None and again.evaluate("n => magnitude(n)", n) > bright + 8
    assert again.locator("#viesti").inner_text().endswith("sammui taivaalta")
    # From home no light is promised from another galaxy.
    again.evaluate("arrive(0, .1); frames72(1)")
    assert again.evaluate("[coming, lightHint()]") == [None, ""] and "Maa" not in again.evaluate("n => { openMap(); choosestar(n); return document.getElementById('tahdesta').textContent; }", n)
    assert again.errors == []


@pytest.mark.parametrize("bad", ['"m3.1.0.0.0.999"', '"m9999.1.0.0.0.0"', '"roska"', '{"a":1}'])
def test_i8_a_place_that_is_not_there(site, context, bad):
    p = open_game(site, context, paikka=bad, tahdet='["roska", 5, "m9999.1.2.3.4.5", null]', valot='{"roska":[{"age":1,"k":0,"like":5}],"m3.9.1.1.1.1":[]}')
    assert p.evaluate("[place, kept.length, Object.keys(lights).length, world.bodies[0].name]") == [0, 1, 0, "Aurinko"]
    assert p.errors == []


def test_i8_the_saves_of_version_8(site, context):
    p = open_game(site, context, paikka="5", tahdet="[7, 5]", valot='{"7":[{"age":1,"k":0,"like":2000,"nova":false}]}')
    assert p.evaluate("[place, kept, lights[7][0].k]") == [5, [7, 5], 0]
    assert p.errors == []


def test_i3_no_real_star_is_named_or_tapped_from_another_galaxy(page):
    into(page, "Andromedan galaksi")
    got = page.evaluate("""() => { openMap(); frames72(.5); const f = facing(...['x', 'y', 'z'].map(k => GALAXIES[0][k] - G3D.eye[k])); look.yaw = f.yaw + .2; look.pitch = f.pitch + .1; map.to = null; const words = new Set(), said = CanvasRenderingContext2D.prototype.fillText;
      CanvasRenderingContext2D.prototype.fillText = function (t) { words.add(t); return said.apply(this, arguments); }; frames72(.5); CanvasRenderingContext2D.prototype.fillText = said;
      const p = G3D.sky(GALAXIES[0]), picks = []; for (let x = -60; x <= 60; x += 10) for (let y = -60; y <= 60; y += 10) { mapTap(p[0] + x, p[1] + y); if (typeof map.picked === 'number' && map.picked) picks.push(map.picked); }
      return [p[0] > 0 && p[0] < W && p[1] > 0 && p[1] < H, [...words].filter(t => CHART.some(s => s.n && s.name === t)), picks]; }""")
    assert got == [True, [], []]


@pytest.mark.parametrize("way", ["out", "back", "galaxy"])
def test_i3_the_sky_does_not_jump_as_a_flight_starts_or_ends(page, way):
    hold(page)
    top = page.evaluate("""way => {
      const deneb = CHART_().findIndex(s => s.name === 'Deneb'), near = starsRound(starAt(deneb)).map(o => [o.id, apart(o, starAt(deneb))]).filter(o => o[1] > 10).sort((a, b) => a[1] - b[1])[0][0]; let to = near;
      if (way === 'galaxy') { openMap(); fly(GALAXIES[3]); frames72(9); const p = G3D.sky(map.at); to = starUnder(map.at, p[0] - 4, p[1] + 10); }
      else { const [from, goal] = way === 'out' ? [deneb, near] : [near, deneb]; arrive(from, .1); frames72(3); to = goal; openMap(); frames72(1); }
      let was = exposure(outside()), top = 0; const look2 = () => { const x = exposure(outside()); top = Math.max(top, Math.abs(x - was)); was = x; };
      fly(to); look2(); for (let i = 0; i < 600 && (map || i < 5); i++) { tickFrame(1 / 30); look2(); } for (let i = 0; i < 10; i++) { tickFrame(1 / 30); look2(); } return [top, place === to]; }""".replace("CHART_()", "charted()"), way)
    assert top[1] and top[0] < 0.35


def test_i7_nothing_is_said_at_home_of_a_star_too_dim_to_see(page):
    hold(page)
    n = "m0.1.-1500.20.0.0"
    page.evaluate("""n => { arrive(n, .1); setSpeed(0); pick(world.bodies[0].id); document.getElementById('poista').onclick(); frames72(.3); arrive(0, .1); setSpeed(0); frames72(3); }""", n)
    d = page.evaluate("n => long(starAt(n))", n)
    assert 500 < d < 1000 and page.evaluate("n => [coming, lightHint(), lights[n].length]", n) == [None, "", 1]
    # Nor does it hide the line of a star that one does see.
    b = change_star(page, "Betelgeuse", REMOVE)
    assert page.evaluate("coming.s.n") == b
    page.evaluate("$('viesti').textContent = ''")
    page.evaluate("y => { lights[" + str(b) + "] = []; world.t += y * YEAR; lightFrame(0); }", d + 1)
    assert page.locator("#viesti").inner_text() == ""


def test_j1_thousands_of_real_galaxies_in_their_places(page):
    page.evaluate("charted()")
    assert page.evaluate("GALAXIES.length") == 5040
    # Known ones, by themselves: right ascension, declination, at least and at most so many millions of light years.
    for name, ra, dec, least, most in [("M84", 186.27, 12.89, 45, 65), ("NGC 4565", 189.09, 25.99, 38, 42), ("M60", 190.92, 11.55, 45, 65), ("NGC 1316", 50.67, -37.21, 55, 90), ("NGC 7331", 339.27, 34.42, 35, 60)]:
        off, d = page.evaluate("([n, ra, dec]) => { const g = GALAXIES.find(g => g.name === n), t = toward(ra, dec), l = long(g); return [Math.acos((g.x * t.x + g.y * t.y + g.z * t.z) / l) * 360 / TAU, l / 1e6]; }", [name, ra, dec])
        assert off < 0.1 and least < d < most, name
    assert page.evaluate("""[new Set(GALAXIES.map(g => g.name)).size, GALAXIES.every(g => 'sei'.includes(g.kind) && g.wide > 2000 && g.wide < 7e5 && Math.abs(long(g.axis) - 1) < 1e-6 && isFinite(g.x + g.y + g.z + g.tone))]""") == [5040, True]


def test_j1_one_flies_into_a_galaxy_of_the_list(page):
    n = into(page, "NGC 4565")
    assert n.startswith("m") and page.evaluate("starAt(place).galaxy.name") == "NGC 4565" and page.errors == []


def test_j2_the_numbers_in_saves_mean_the_same_galaxies(page):
    names = page.evaluate("GALAXIES.map(g => g.name)")
    assert names[:5] == ["Linnunrata", "Suuri Magellanin pilvi", "Pieni Magellanin pilvi", "Andromedan galaksi", "Kolmion galaksi"]
    assert [names[i] for i in (10, 20, 32, 39, 40, 41, 2000, 5039)] == ["NGC 300", "NGC 891", "M87", "3C 273", "M65", "M98", "UGC 4719", "UGC 10650"]


def test_j2_andromeda_leans_as_in_the_sky(page):
    # It is seen 77 degrees from above, its long side from north-east to south-west.
    lean, long_side = page.evaluate("""() => { const g = GALAXIES[3], r = toward(10.68, 41.27), n = toward(10.68, 131.27), e = toward(100.68, 0), dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
      return [Math.acos(Math.abs(dot(g.axis, r))) * 360 / TAU, Math.atan2(-dot(g.axis, n), dot(g.axis, e)) * 360 / TAU]; }""")
    assert 70 < lean < 80 and abs(long_side - 35) < 2


@pytest.mark.parametrize("size", [(360, 740), (740, 360)])
def test_j4_the_hole_is_found_from_home_with_a_button(site, context, size):
    page = open_game(site, context)
    page.set_viewport_size({"width": size[0], "height": size[1]})
    page.wait_for_timeout(300)
    hold(page)
    page.tap("#kartta")
    page.evaluate("look.to = look.dist = 1.2e5 * LY; frames72(1)")
    page.tap("#aukkoon")
    page.evaluate("frames72(.1)")
    assert page.locator("#tahti").inner_text() == "Sagittarius A* · Linnunrata"
    assert "4,3 miljoonaa Aurinkoa" in page.locator("#tahdesta").inner_text() and page.locator("#aukkoon").is_disabled()
    page.tap("#lenna")
    page.evaluate("frames72(14)")
    assert page.evaluate("[place, map, world.bodies[0].name]") == ["m0.c", None, "Sagittarius A*"]
    # It is seen at once, large and whole.
    wide = page.evaluate("G3D.project(0, 0, 0)[2] * world.bodies[0].r")
    assert 20 < wide < min(size) / 2 and page.errors == []


@pytest.mark.parametrize("name,hole", [("Andromedan galaksi", "Musta aukko"), ("M87", "M87*"), ("NGC 4565", "Musta aukko")])
def test_j4_every_galaxy_shows_the_way_to_its_hole(page, name, hole):
    x, y, _ = to_galaxy(page, name)
    page.evaluate("frames72(.3)")
    page.tap("#aukkoon")
    assert page.locator("#tahti").inner_text() == f"{hole} · {name}"
    page.evaluate("choosegalaxy(map.at); frames72(1)")
    x, y, _ = page.evaluate("G3D.sky(map.at)")
    tap_sky(page, x + 3, y - 4)
    assert page.evaluate("map.picked.endsWith('.c')")
    page.tap("#lenna")
    page.evaluate("frames72(14)")
    assert page.evaluate("[place.endsWith('.c'), map, world.bodies[0].giant]") == [True, None, True]
    page.tap("#kartta")
    page.tap("#kotiin")
    page.evaluate("frames72(14)")
    assert page.evaluate("[place, map]") == [0, None] and page.errors == []


@pytest.mark.parametrize("name", ["Sagittarius A*", "M87*"])
def test_j4_the_hole_is_in_the_list_of_special_places(page, name):
    hold(page)
    page.tap("#kartta")
    page.tap("#erikoiset")
    page.locator("#lista button", has_text=name).tap()
    page.evaluate("frames72(14)")
    assert page.evaluate("[world.bodies[0].name, map, seen]") == [name, None, [name]] and page.errors == []


def test_j4_the_hole_has_its_name_in_the_sky(page):
    page.evaluate("openMap()")
    hold(page)
    x, y = page.evaluate("(() => { const s = centreOf(GALAXIES[0]), f = facing(s.x, s.y, s.z); look.yaw = f.yaw + .1; look.pitch = f.pitch; frames72(.3); return G3D.sky(s).slice(0, 2); })()")
    tap_sky(page, x, y)
    assert page.evaluate("map.picked") == "m0.c"


def test_j5_true_masses_and_sizes(page):
    # In Suns, and how many times the Earth's distance from the Sun its edge is wide.
    got = page.evaluate("['Linnunrata', 'Andromedan galaksi', 'M87'].map(n => { const g = GALAXIES.find(g => g.name === n), b = startStar(centreOf(g).n).bodies[0]; return [b.m / 2000, b.r / AU]; })")
    for (suns, wide), (true_suns, true_wide) in zip(got, [(4.3e6, 0.17), (1.4e8, 5.5), (6.5e9, 257)]):
        assert suns == pytest.approx(true_suns) and wide == pytest.approx(true_wide, rel=0.02)
    assert page.evaluate("['Kolmion galaksi', 'Suuri Magellanin pilvi', 'NGC 4449'].map(n => centreOf(GALAXIES.find(g => g.name === n)))") == [None] * 3
    assert page.evaluate("[2, 3, 4, 32, 40].map(i => centreOf(GALAXIES[i])?.about.includes('arviolta') ?? null)")[1:4] == [False, None, False]
    assert page.evaluate("centreOf(GALAXIES.find(g => g.name === 'NGC 7331')).about.includes('arviolta')")
    page.evaluate("openMap(); choosegalaxy(GALAXIES[4])")
    assert "ei ole löydetty" in page.locator("#tahdesta").inner_text()
    # Nobody has told the game of this one: it does not say that none is there (one is, a small one).
    page.evaluate("choosegalaxy(GALAXIES.find(g => g.name === 'NGC 4395'))")
    assert "Peli ei tiedä" in page.locator("#tahdesta").inner_text() and "löydetty" not in page.locator("#tahdesta").inner_text()


@pytest.mark.parametrize("name,says", [("Kolmion galaksi", "ei ole löydetty"), ("NGC 4395", "Peli ei tiedä")])
def test_j5_the_card_tells_of_no_hole_on_arrival_too(page, name, says):
    page.set_viewport_size({"width": 360, "height": 640})
    to_galaxy(page, name)
    page.evaluate("frames72(.3)")
    card = page.locator("#tahtikortti").bounding_box()
    assert says in page.locator("#tahdesta").inner_text() and not page.locator("#aukkoon").is_visible()
    assert card["y"] > 320 and card["y"] + card["height"] <= 640     # the galaxy keeps the upper half


@pytest.mark.parametrize("far", [1.2e5, 4e6])
def test_j4_the_button_stays_with_the_hole_it_picked(page, far):
    hold(page)
    page.evaluate("far => { openMap(); look.to = look.dist = far * LY; frames72(1); choosegalaxy(GALAXIES[3]); frames72(.3); }", far)
    page.tap("#aukkoon")
    page.evaluate("frames72(.3)")
    assert page.evaluate("map.picked") == "m3.c" and page.locator("#aukkoon").is_visible() and page.locator("#aukkoon").is_disabled()


def test_j6_real_stars_on_their_measured_paths(page):
    near = page.evaluate("""() => { const w = startStar('m0.c'), s = w.bodies.find(b => b.name === 'S2'), out = []; let a = 1e9, b = 1e9; for (let i = 0; i < 4000; i++) { step(w, YEAR / 125, .02); const d = gap(s, w.bodies[0]) / AU; if (b > a && a < d) out.push([2027 + w.t / YEAR, a]); b = a; a = d; } return out; }""")
    # It was nearest in May 2018, 120 times as far as the Earth is from the Sun, and is again every 16 years.
    assert len(near) == 2 and near[0][0] == pytest.approx(2034.4, abs=0.2) and near[1][0] - near[0][0] == pytest.approx(16.05, abs=0.16) and all(d == pytest.approx(120, abs=3) for _, d in near)


def test_j6_every_hole_has_its_stars_and_keeps_them(page):
    bad = page.evaluate("""() => { const bad = []; for (let i = 0; i < GALAXIES.length; i += i < 40 ? 1 : 97) { const c = centreOf(GALAXIES[i]); if (!c) continue; const w = startStar(c.n), n = w.bodies.length; for (let k = 0; k < 120; k++) step(w, .1); if (n < 5 || w.bodies.length !== n || w.bodies.some(b => !isFinite(b.x + b.vx))) bad.push(i); } return bad; }""")
    assert bad == []


@pytest.mark.parametrize("n", ["m0.c", "m3.c", "m32.c"])
def test_j7_a_planet_beside_the_hole_stays(page, n):
    hold(page)
    page.evaluate("n => { arrive(n, .1); frames72(2); setSpeed(1); }", n)
    near, left = page.evaluate("""() => { const h = world.bodies[0], all = [9, 18, 60].map(k => add(world, 'kivi', 1, h.x + k * h.r, h.y, h.z)); for (let i = 0; i < 500; i++) step(world, .02);
      return [all.map(b => world.bodies.includes(b) && gap(b, world.bodies[0]) / world.bodies[0].r), world.bodies.length]; }""")
    assert left == 9 if n == "m0.c" else left == 8
    assert near == [pytest.approx(k, rel=0.05) for k in (9, 18, 60)]


def test_j7_a_changed_centre_is_saved(site, context, page):
    hold(page)
    page.evaluate("arrive('m3.c', .1); frames72(2); setSpeed(0); window.b72 = add(world, 'kivi', 1, 3000, 0, 0).id; save()")
    at = page.evaluate("[world.edge, world.bodies.length, world.bodies[0].r]")
    other = open_game(site, context)
    assert other.evaluate("[place, world.edge, world.bodies.length, world.bodies[0].giant]") == ["m3.c", pytest.approx(at[0]), at[1], True]
    assert other.evaluate("world.bodies[0].r") == pytest.approx(at[2], rel=1e-6)
    other.evaluate("pick(world.bodies[0].id)")
    assert other.locator("#kokoa").is_disabled() and "140 miljoonaa Aurinkoa" in other.locator("#tila").inner_text() and other.errors == []


def test_j8_few_galaxies_are_named_at_a_time(page):
    hold(page)
    page.evaluate("openMap(); look.to = look.dist = 4e9 * LY; frames72(1)")
    assert page.evaluate("[foremost(outside()).length <= 150, foremost(outside()).every(g => !g.listed)]") == [True, True]


PICTURE = """(at) => { frames72(.05); const g = document.getElementById('c3') || [...document.querySelectorAll('canvas')].find(c => c.id !== 'c'), x = Object.assign(document.createElement('canvas'), { width: g.width, height: g.height }).getContext('2d', { willReadFrequently: true });
  tickFrame(1e-4); x.drawImage(g, 0, 0); const b = world.bodies[0], p = G3D.project(b.x, b.y, b.z), k = g.width / W; return at.map(([a, c]) => Math.max(...x.getImageData(Math.round((p[0] + a * p[2] * b.r) * k), Math.round((p[1] - c * p[2] * b.r) * k), 1, 1).data.slice(0, 3))); }"""


@pytest.mark.parametrize("place", ["m0.c", "m32.c", "Cygnus"])
def test_j5_nothing_is_seen_through_the_hole(page, place):
    hold(page)
    page.evaluate("""n => { arrive(n === 'Cygnus' ? charted().findIndex(s => s.name.startsWith('Cygnus')) : n, .1); setSpeed(0); world.bodies = world.bodies.slice(0, 1); frames72(.5); }""", place)
    inside = [[x / 12, y / 12] for x in range(-9, 10) for y in range(-9, 10) if math.hypot(x, y) < 9.1]
    lit = 0
    for yaw in range(6):
        page.evaluate("yaw => { Object.assign(look, { yaw, pitch: 1.25, turn: null, tilt: null, dist: world.bodies[0].r * 14, to: world.bodies[0].r * 14 }); }", yaw)
        lit = max([lit, *page.evaluate(PICTURE, inside)])
    assert lit < 70


def test_j5_a_planet_hides_the_stars_behind_it(page):
    hold(page)
    page.evaluate("arrive('m0.c', .1); setSpeed(0); begin(newWorld('tyhja')); add(world, 'kivi', 1, 0, 0, 0, null); pick(0); setSpeed(0); frames72(.3)")
    lit = 0
    inside = [[x / 12, y / 12] for x in range(-9, 10) for y in range(-9, 10) if math.hypot(x, y) < 9.1]
    for yaw in range(6):
        page.evaluate("yaw => { Object.assign(look, { yaw, pitch: .3, turn: null, tilt: null, dist: world.bodies[0].r * 6, to: world.bodies[0].r * 6 }); }", yaw)
        lit = max([lit, *page.evaluate(PICTURE, inside)])
    assert lit < 200                                                 # the land itself is at most 145, the stars that showed through 244


def test_j5_the_ring_stays_smooth_for_hours(page):
    hold(page)
    page.evaluate("arrive('m0.c', .1); setSpeed(0); frames72(.5)")
    # Across the ring above the hole, dot by dot: how much the light goes up and down.
    line = [[a / 10, 1.9 + i / 60] for a in range(-3, 4) for i in range(50)]
    rough = []
    for clock in (3, 110, 7200):
        page.evaluate("t => { clock = t; Object.assign(look, { yaw: 1.35, pitch: .05, low: .02, turn: null, tilt: null, dist: world.bodies[0].r * 9, to: world.bodies[0].r * 9 }); }", clock)
        v = page.evaluate(PICTURE, line)
        rough.append(sum(abs(2 * v[i] - v[i - 1] - v[i + 1]) for i in range(1, len(v) - 1) if i % 50 not in (0, 49)) / len(v))
    assert max(rough) < rough[0] * 1.6 + 1, rough


# ---- Version 11: landing gets better (K) ----
DOWN = "n => { if (land) leaveGround(); setSpeed(0); landOn(world.bodies.find(b => b.name === n)); frames72(3.5); }"
SOLAR = ["Merkurius", "Venus", "Maa", "Mars", "Kuu", "Io", "Europa", "Ganymedes", "Kallisto", "Titan"]
PIXEL = """(at) => { const g = document.getElementById('g'), x = Object.assign(document.createElement('canvas'), { width: g.width, height: g.height }).getContext('2d', { willReadFrequently: true }); awake = 2; tickFrame(1e-4); x.drawImage(g, 0, 0);
  return at.map(([u, v]) => { const d = x.getImageData(Math.round(u * g.width) - 8, Math.round(v * g.height) - 8, 16, 16).data, s = [0, 0, 0]; for (let i = 0; i < d.length; i++) if (i % 4 < 3) s[i % 4] += d[i] / 256; return s; }); }"""


def test_k1_the_worlds_look_like_themselves(page):
    hold(page)
    got = {}
    for name in ["Mars", "Titan", "Io", "Europa", "Maa"]:
        page.evaluate(DOWN, name)
        page.evaluate("land.yaw += 1.2; land.pitch = .05")
        got[name] = page.evaluate(PIXEL, [[0.5, 0.2], [0.5, 0.8]])
    (sky, soil), (fog, mud), (night, sulphur), (_, ice), (blue, grass) = (got[n] for n in ["Mars", "Titan", "Io", "Europa", "Maa"])
    assert sky[0] > sky[2] * 1.3 and sky[1] > 60 and soil[0] > soil[2] * 2                   # a dusty yellowish sky, red ground
    assert fog[0] > fog[1] * 1.2 and fog[1] > fog[2] * 2 and max(fog) > 90                  # orange fog
    assert max(night) < 40 and sulphur[0] > sulphur[2] * 1.5 and sulphur[1] > sulphur[2] * 1.3    # no air, yellow ground
    assert max(ice) < min(ice) * 1.6                                                       # white to grey ice
    assert blue[2] > blue[0] and grass[1] > grass[2]
    assert page.evaluate("world.bodies.filter(b => scapeOf(b).fire).map(b => b.name).includes('Io')")


def test_k2_every_spot_has_hills_of_its_own_and_keeps_them(page):
    hold(page)
    hills = """([n, x, y]) => { const b = world.bodies.find(b => b.name === n); if (land) leaveGround(); pick(b.id); mark = { id: b.id, dir: { x, y, z: Math.sqrt(1 - x * x - y * y) } }; landOn(b); return [20, 60, 120, 200].flatMap(r => [0, 1, 2, 3].map(a => G3D.soil.floor(Math.cos(a) * r, Math.sin(a) * r))); }"""
    seen = [page.evaluate(hills, at) for at in [["Mars", 0, 0], ["Mars", 0.5, 0], ["Mars", 0, 0.5], ["Kuu", 0, 0], ["Maa", 0, 0], ["Mars", 0, 0]]]
    assert seen[0] == seen[5]
    for i in range(5):
        for j in range(i):
            assert max(abs(a - b) for a, b in zip(seen[i], seen[j])) > 0.5, (i, j)


def test_k2_made_up_worlds_differ(page):
    hold(page)
    got = page.evaluate("""() => { const out = []; for (let i = 0; i < 40; i++) { const b = makeBody(world, 'kivi', { m: i % 2 ? 2 : .02, seed: i * .618 % 1, hue: i * .381 % 1 }); b.T = -60; const s = scapeOf(b); out.push([i % 2, s.air, s.craters, !!s.fire, s.low.join()]); } return out; }""")
    small, large = [g for g in got if not g[0]], [g for g in got if g[0]]
    assert all(g[1] == 0 and g[2] > 0 for g in small) and all(0.3 < g[1] < 0.9 for g in large)
    assert 3 < sum(g[3] for g in got) < 20 and len({g[4] for g in large}) > 3


@pytest.mark.parametrize("moon,host", [("Kuu", "Maa"), ("Io", "Jupiter"), ("Europa", "Jupiter"), ("Ganymedes", "Jupiter"), ("Kallisto", "Jupiter")])
def test_k3_the_planet_of_a_moon_is_in_its_sky(page, moon, host):
    hold(page)
    page.evaluate(DOWN, moon)
    x, y, r = page.evaluate("n => { const b = world.bodies.find(b => b.name === n), p = G3D.project(b.x, b.y, b.z); return [p[0] / W, p[1] / H, p[2] * b.r]; }", host)
    assert 0.05 < x < 0.95 and 0.1 < y < 0.6 and r > 6
    # It is drawn: nothing so near was before version 11.
    w = page.evaluate("[W, H]")
    spots = [[x + dx * r * 0.5 / w[0], y + dy * r * 0.5 / w[1]] for dx, dy in [(0, 0), (1, 0), (-1, 0), (0, 1), (0, -1)]]
    lit = page.evaluate(PIXEL.replace("- 8", "- 2").replace("16, 16", "4, 4").replace("/ 256", "/ 16"), spots)
    assert max(max(c) for c in lit) > 25


def test_k3_titan_has_no_saturn_in_its_fog(page):
    hold(page)
    page.evaluate(DOWN, "Titan")
    assert page.evaluate("[hostOf(world, byId(world, land.id)), G3D.risen(world.bodies[0])]") == [None, True]


def held(page, button, down):
    page.evaluate("([b, d]) => document.getElementById(b).dispatchEvent(new PointerEvent(d ? 'pointerdown' : 'pointerup', { pointerId: 5, bubbles: true }))", [button, down])


def test_k4_one_walks_where_one_looks(page):
    hold(page)
    page.evaluate(DOWN, "Mars")
    held(page, "kavele", True)
    page.evaluate("frames72(2)")
    x, z, yaw = page.evaluate("[land.x, land.z, land.yaw]")
    assert math.hypot(x, z) == pytest.approx(9, abs=1.2) and math.atan2(-x, -z) == pytest.approx(yaw, abs=0.3)
    page.evaluate("([x, y]) => { const at = (t, x) => document.getElementById('c').dispatchEvent(new PointerEvent(t, { pointerId: 1, clientX: x, clientY: y, bubbles: true })); at('pointerdown', x); for (let i = 1; i < 9; i++) at('pointermove', x + i * 10); at('pointerup', x + 80); }", [150, 250])
    assert page.evaluate("land.yaw") < yaw - 0.1 and page.evaluate("going") is True        # the other thumb looks round meanwhile
    held(page, "kavele", False)
    was = page.evaluate("frames72(.1), [land.x, land.z]")
    assert page.evaluate("frames72(1), [land.x, land.z]") == was


@pytest.mark.parametrize("name", ["Maa", "Mars", "Kuu", "Io"])
def test_k4_the_edge_stones_and_the_sea_stop_one(page, name):
    hold(page)
    page.evaluate(DOWN, name)
    got = page.evaluate("""() => { const out = { far: 0, inStone: 0, deep: 0, under: 0 }; going = true;
      for (let turn = 0; turn < 8; turn++) { land.x = land.z = 0; land.alt = null; G3D.draw(world, look, 0, clock, land); land.yaw = turn * TAU / 8;
        for (let i = 0; i < 1800; i++) { walk(1 / 30); out.far = Math.max(out.far, Math.hypot(land.x, land.z)); out.inStone += !!G3D.soil.blocks(land.x, land.z, land.alt); const s = G3D.soil.sea() - G3D.soil.floor(land.x, land.z); out.deep = Math.max(out.deep, s); out.under = Math.max(out.under, G3D.soil.floor(land.x, land.z) - land.alt); } }
      going = false; return out; }""")
    assert 150 < got["far"] <= 216 and got["inStone"] == 0 and got["under"] < 0.01
    assert got["deep"] < 0.5


def test_k4_one_goes_round_a_stone(page):
    hold(page)
    page.evaluate(DOWN, "Mars")
    got = page.evaluate("""() => { const out = []; going = true; for (let i = 0; i < 72; i++) { const a = i / 72 * TAU; let o = null; for (let r = 4; r < 60 && !o; r += .2) o = G3D.soil.blocks(Math.cos(a) * r, Math.sin(a) * r, -99); if (!o) continue;
      const d = Math.hypot(o.x, o.y); land.x = o.x - o.x / d * (o.r + 2); land.z = o.y - o.y / d * (o.r + 2); land.alt = G3D.soil.floor(land.x, land.z); land.yaw = Math.atan2(-o.x, -o.y); const from = [land.x, land.z]; for (let t = 0; t < 180; t++) walk(1 / 30); out.push((land.x - from[0]) * o.x / d + (land.z - from[1]) * o.y / d > 2 * o.r + 3); } going = false; return out; }""")
    assert len(got) > 8 and sum(got) >= len(got) * 0.9, got


def test_k4_ice_carries(page):
    hold(page)
    page.evaluate(DOWN, "Maa")
    got = page.evaluate("""() => { const b = byId(world, land.id), out = []; for (const T of [15, -60]) { b.T = T; land.x = land.z = 0; G3D.draw(world, look, 0, clock, land); going = true; land.yaw = -Math.PI / 2; for (let i = 0; i < 1500; i++) walk(1 / 30); out.push([land.x, land.alt - G3D.soil.sea()]); } going = false; return out; }""")
    assert got[0][0] < got[1][0] - 20 and got[1][1] >= 0


@pytest.mark.parametrize("name,high", [("Maa", 0.5), ("Kuu", 3.02), ("Mars", 1.32), ("Io", 2.73), ("Titan", 3.63)])
def test_k5_a_jump_is_as_high_as_the_world_lets(page, name, high):
    hold(page)
    page.evaluate(DOWN, name)
    got = page.evaluate("""() => [1 / 60, 1 / 20].map(dt => { leap(); let top = 0, n = 0; const a = land.alt; do { leap(); walk(dt); top = Math.max(top, land.alt - a); } while (land.air && ++n < 2000); return top; })""")
    assert got == pytest.approx([high, high], rel=0.03)


def test_k5_a_heavier_world_pulls_harder(page):
    hold(page)
    a, b = page.evaluate("() => { const b = world.bodies.find(b => b.name === 'Mars'), g = gravityOf(b); resize(world, b, b.m * 8); return [g, gravityOf(b)]; }")
    assert a == pytest.approx(3.72, abs=0.05) and b > a * 1.3


def test_k5_the_button_jumps_once(page):
    hold(page)
    page.evaluate(DOWN, "Kuu")
    held(page, "hyppaa", True)
    assert page.evaluate("frames72(1), [land.air, land.alt > G3D.soil.floor(0, 0) + 2]") == [True, True]
    assert page.evaluate("frames72(4), land.air") is False


def test_k7_a_tap_on_the_globe_chooses_the_spot(page):
    hold(page)
    page.evaluate("setSpeed(0); pick(4); closeUp(byId(world, 4)); frames72(3)")
    x, y, r = page.evaluate("(() => { const b = byId(world, 4), p = G3D.project(b.x, b.y, b.z); return [p[0], p[1], p[2] * b.r]; })()")
    assert page.inner_text("#laskeudu") == "Laskeudu"
    tap(page, x - r * 0.5, y - r * 0.4)
    assert page.inner_text("#laskeudu") == "Laskeudu tähän"
    back = page.evaluate("(() => { const b = byId(world, 4), d = outward(b, mark.dir); return G3D.project(b.x + d[0] * b.r, b.y + d[1] * b.r, b.z + d[2] * b.r); })()")
    assert back[:2] == pytest.approx([x - r * 0.5, y - r * 0.4], abs=1.5)
    was = page.evaluate("mark.dir")
    page.evaluate("byId(world, 4).way += 1; frames72(.1)")                                # the planet turns: the spot stays on its ground
    page.click("#laskeudu")
    assert page.evaluate("frames72(3.5), land.dir") == pytest.approx(was, abs=1e-6)
    page.click("#nouse")
    page.evaluate("frames72(5)")
    assert page.inner_text("#laskeudu") == "Laskeudu"
    tap(page, x - r * 0.5, y - r * 0.4)
    assert page.inner_text("#laskeudu") == "Laskeudu tähän"
    tap(page, x + r + 60, y - r)                                                         # beside it
    assert page.evaluate("mark") is None
    for off in [8, 15, 24]:                                                              # just beside it too, where a tap still finds the planet
        page.evaluate("pick(4)")
        tap(page, x - r * 0.5, y - r * 0.4)
        assert page.evaluate("!!mark")
        tap(page, x - r - off, y)
        assert page.evaluate("[mark, picked]") == [None, 4], off
    page.evaluate("pick(4)")
    assert page.inner_text("#laskeudu") == "Laskeudu"


def test_k7_a_sunny_spot_is_still_sunny_when_one_is_down(page):
    hold(page)
    page.evaluate("setSpeed(1); pick(4); closeUp(byId(world, 4)); frames72(3)")
    up = "(d => { const b = byId(world, 4), s = world.bodies[0], g = gap(s, b), n = outward(b, d); return ((s.x - b.x) * n[0] + (s.y - b.y) * n[1] + (s.z - b.z) * n[2]) / g; })"
    page.evaluate("() => { const b = byId(world, 4), s = world.bodies[0], g = gap(s, b), was = G3D.touch; G3D.touch = () => [(s.x - b.x) / g, (s.y - b.y) / g, (s.z - b.z) / g]; const p = G3D.project(b.x, b.y, b.z); markSpot(b, p[0], p[1]); G3D.touch = was; }")
    page.evaluate("frames72(4)")                                                          # one looks for the button a while
    page.click("#laskeudu")
    page.evaluate("frames72(3.5)")
    assert page.evaluate(up + "(land.dir)") > 0.5 and page.evaluate("speed > REALTIME")     # and the day goes on
    page.click("#nouse")
    assert page.evaluate("frames72(5), [speed, mark]") == [1, None]                       # and the old speed comes back


def test_k7_the_speed_comes_back_when_the_spot_is_left(page):
    hold(page)
    page.evaluate("setSpeed(16); pick(4); closeUp(byId(world, 4)); frames72(3)")
    page.evaluate("(() => { const b = byId(world, 4), p = G3D.project(b.x, b.y, b.z); markSpot(b, p[0], p[1]); })()")
    assert page.evaluate("speed") < 1
    page.evaluate("pick(0)")
    assert page.evaluate("[speed, mark]") == [16, None]


def test_k7_the_speed_comes_back_when_the_marked_planet_is_gone(page):
    hold(page)
    page.evaluate("setSpeed(16); pick(4); closeUp(byId(world, 4)); frames72(3)")
    page.evaluate("(() => { const b = byId(world, 4), p = G3D.project(b.x, b.y, b.z); markSpot(b, p[0], p[1]); })()")
    assert page.evaluate("speed") < 1
    page.evaluate("world.bodies = world.bodies.filter(b => b.id !== 4); frames72(.2)")
    assert page.evaluate("[speed, mark, picked]") == [16, None, 0]


def test_k9_the_phone_is_turned_while_walking(page):
    hold(page)
    page.evaluate(DOWN, "Mars")
    held(page, "kavele", True)
    page.evaluate("frames72(1)")
    page.set_viewport_size({"width": 740, "height": 360})
    page.wait_for_function("W === 740")
    far = page.evaluate("Math.hypot(land.x, land.z)")
    assert page.evaluate("frames72(1), [!!land, going, Math.hypot(land.x, land.z) > %f + 2]" % far) == [True, True, True]
    for button in ["#kavele", "#hyppaa", "#nouse"]:
        b = page.locator(button).bounding_box()
        assert b["x"] >= 0 and b["y"] >= 0 and b["x"] + b["width"] <= 740 and b["y"] + b["height"] <= 360


@pytest.mark.parametrize("dir", [[0, 1, 0], [0, -1, 0], [1, 0, 0], [-1, 0, 0]])
def test_k7_one_can_land_anywhere(page, dir):
    hold(page)
    page.evaluate("""d => { const b = byId(world, 4); setSpeed(0); pick(4); closeUp(b); frames72(2); const was = G3D.touch; G3D.touch = () => outward(b, { x: d[0], y: d[1], z: d[2] }); markSpot(b, 100, 100); G3D.touch = was; document.getElementById('laskeudu').click(); frames72(3.5); going = true; frames72(1); going = false; }""", dir)
    got = page.evaluate("[land.k, land.yaw, land.x, land.z, land.alt].map(Number.isFinite)")
    assert got == [True] * 5 and page.evaluate("Math.hypot(land.x, land.z)") > 2


def test_k8_cold_by_the_pole_and_a_crash_leaves_a_crater(page):
    hold(page)
    assert page.evaluate("[0, 1].map(y => Math.round(warmAt(byId(world, 4), { x: 1 - y, y, z: 0 })))") == [27, -31]
    drop = page.evaluate("""() => { const b = world.bodies.find(b => b.name === 'Kuu'); pick(b.id); const at = a => { mark = { id: b.id, dir: { x: Math.cos(a), y: 0, z: Math.sin(a) } }; landOn(b); let low = 1e9; for (let i = 0; i < 24; i++) low = Math.min(low, G3D.soil.floor(Math.cos(i) * 220, Math.sin(i) * 220)); const h = G3D.soil.floor(0, 0); leaveGround(); return h - low; };
      const before = at(.36); b.pits = [{ x: 1, y: 0, z: 0, s: .4, h: 0 }]; return [before, at(.36)]; }""")
    assert drop[1] > drop[0] + 15


IN_PIT = """(pits, water) => { setSpeed(0); const b = byId(world, 4); b.pits = pits.map(a => ({ x: Math.cos(a), y: 0, z: Math.sin(a), s: .4, h: 0 })); b.water = water;
  pick(4); mark = { id: 4, dir: { x: 1, y: 0, z: 0 } }; landOn(b); frames72(3.5); }"""


@pytest.mark.parametrize("pits", [[0], [0.1, -0.1, 0.05, 0, 0.02, -0.05], [0.4]])
def test_k8_a_crater_on_a_world_with_a_sea_is_dry(page, pits):
    hold(page)
    page.evaluate("([p, w]) => (" + IN_PIT + ")(p, w)", [pits, 0.65])
    assert page.evaluate("G3D.soil.sea()") > -3
    assert page.evaluate("land.alt - G3D.soil.sea()") > 1
    if pits == [0.4]:                                                                    # on the crater's edge: the ring of hills is still there
        assert page.evaluate("land.alt") > 15
    held(page, "kavele", True)
    page.evaluate("frames72(8)")
    assert page.evaluate("land.alt - G3D.soil.sea()") > -0.4


def test_k8_the_sea_comes_back_while_one_is_in_a_crater(page):
    hold(page)
    page.evaluate("([p, w]) => (" + IN_PIT + ")(p, w)", [[0], 0])
    assert page.evaluate("land.alt") < -50                                               # a dry world: a deep hole
    page.evaluate("byId(world, 4).water = .65; frames72(.3)")
    assert page.evaluate("land.alt - G3D.soil.sea()") > 1


def test_k8_a_real_crash_on_the_earth_leaves_dry_ground(page):
    hold(page)
    page.evaluate("""() => { const b = byId(world, 4); world.bodies = world.bodies.filter(o => o.name !== 'Kuu'); pick(0);
      world.bodies.push(makeBody(world, 'kivi', { m: .01, x: b.x + .1, y: b.y, z: b.z, vx: b.vx - 10, vy: b.vy, vz: b.vz })); }""")
    page.evaluate("for (let i = 0; i < 4000 && !byId(world, 4).pits.length; i++) step(world, .002, STEP)")
    dir = page.evaluate("(() => { const p = byId(world, 4).pits[0]; return p && { x: p.x, y: p.y, z: p.z }; })()")
    assert dir
    page.evaluate("byId(world, 4).water = .65; byId(world, 4).T = 14")                    # it has cooled, as it does in a while
    page.evaluate("d => { const b = byId(world, 4); setSpeed(0); pick(4); mark = { id: 4, dir: d }; landOn(b); frames72(3.5); }", dir)
    assert page.evaluate("land.alt > G3D.soil.sea()")


def test_k9_the_planet_is_destroyed_under_a_walker(page):
    hold(page)
    page.evaluate(DOWN, "Maa")
    held(page, "kavele", True)
    page.evaluate("setSpeed(1); leap(); frames72(.2); world.bodies = world.bodies.filter(b => b.id !== 4); frames72(.5)")
    assert page.evaluate("[land, going, document.body.className]") == [None, False, ""]


def test_k9_bodies_are_thrown_as_before_after_a_landing(page):
    hold(page)
    page.evaluate(DOWN, "Maa")
    page.evaluate("leaveGround()")
    assert page.evaluate("typeof G3D.ground(W / 2, H * .6, 0)?.x") == "number"


def test_k9_by_day_no_galaxy_shines_through(page):
    hold(page)
    # The spot is chosen from where the sun is, not by its longitude: how far Mars has turned hangs on how long the page took to load.
    x, y = page.evaluate("""(() => { setSpeed(0); const b = world.bodies.find(b => b.name === 'Mars'), s = world.bodies.find(b => b.name === 'Aurinko'), noon = Math.atan2(s.z - b.z, s.x - b.x), g = GALAXIES.find(g => g.name.startsWith('Pieni Mag'));
      pick(b.id); mark = { id: b.id, dir: toLocal(world, b, Math.cos(noon) * .8, -.6, Math.sin(noon) * .8) }; landOn(b); frames72(3.5); land.pitch = -.05;
      for (let i = 0; i < 24; i++) { land.yaw = i * Math.PI / 12; awake = 2; tickFrame(1e-4); const p = G3D.sky(g); if (p && p[0] > W * .2 && p[0] < W * .8) return [p[0] / W, p[1] / H]; } return [0, 0]; })()""")
    assert 0.1 < x < 0.9 and 0.1 < y < 0.35                                                   # well above the hills
    cloud, beside = page.evaluate(PIXEL, [[x, y], [x, y - 0.06]])
    assert cloud == pytest.approx(beside, abs=12)


def test_k10_a_slow_file_breaks_no_picture(site, context):
    """Over a slow connection the first pictures came before the last script file."""
    def late(route):
        time.sleep(1.5)
        route.continue_()
    context.route("**/light.js*", late)
    assert open_game(site, context).errors == []


# ---- Version 12: torn stars, weather, gas planets (L) ----
# A star thrown past a hole, near enough to be torn. R1: how near it would come, as a share of the distance where it is torn.
TEAR = """const w = newWorld('tyhja'), a = put(w, 'aukko', { m: 3000 }), b = put(w, '%s', { m: %s, x: 3, z: %s, vx: %s }), was = sum(w);
  let near = 9; for (let i = 0; i < 20000 && w.bodies.length > 1 && w.t < .2; i++) { near = Math.min(near, gap(a, b) / tearAt(w, a, b)); step(w, %s, %s); }"""


@pytest.mark.parametrize("kind,m,z,v", [("tahti", 1000, .9, -130), ("kivi", 2, .3, -60), ("kaasu", 6, .3, -60)])
def test_l1_what_comes_near_a_hole_is_torn(page, kind, m, z, v):
    got = rules(page, TEAR % (kind, m, z, v, 1e-4, .01) + """const q = w.torn[0], now = sum(w);
      return { n: w.bodies.length, m: a.m, share: q?.share, was, now, near, fx: w.fx.filter(f => f.what === 'swallow').map(f => f.torn) };""")
    assert got["n"] == 1 and got["fx"] == [True] and got["near"] < 1.2
    assert 0 < got["share"] < 1 if kind == "tahti" else got["share"] == 1   # a slow planet does not get away
    assert got["now"][0] == pytest.approx(got["was"][0] - (1 - got["share"]) * (got["was"][0] - 3000), rel=.01)   # only what falls in adds to it


def test_l1_the_pace_makes_no_difference(page):
    shares = [rules(page, TEAR % ("tahti", 1000, .9, -130, h, .04) + "return w.torn[0].share;") for h in (1e-5, 1e-4, 2e-3)]
    assert max(shares) - min(shares) < .12


def test_l1_each_bit_is_on_its_own_true_path(page):
    got = rules(page, TEAR % ("tahti", 1000, .9, -130, 1e-4, .01) + """const q = w.torn[0], mu = G * q.M, bits = bitsOf(q, a.r), at = (b, t) => { const to = [0, 0, 0]; bitAt(q, b, t, to); return to; }; let worst = 0, n = 0;
      for (const b of bits) for (const t of [.001, .01, .1]) { if (t >= b.end * .9) continue; const E = t * .002, p = at(b, t - E), o = at(b, t + E), c = at(b, t), v = o.map((x, i) => (x - p[i]) / 2 / E), e = v.reduce((s, x) => s + x * x, 0) / 2 - mu / Math.hypot(...c), e0 = -b.k * mu / 2;
        if (Math.hypot(...c) < a.r * 3) continue; worst = Math.max(worst, Math.abs(e - e0) / (mu / Math.hypot(...c))); n++; }
      return [worst, n, bits.filter(b => b.k > 0).length / bits.length];""")
    assert got[0] < .02 and got[1] > 300                             # each keeps its energy
    assert .2 < got[2] < .8                                          # some are bound to the hole, some fly off


@pytest.mark.parametrize("name", ["Cygnus X‑1", "Sagittarius A*"])
def test_l2_the_stars_that_go_round_known_holes_stay(page, name):
    hold(page)
    got = page.evaluate("""name => { charted(); const n = name.startsWith('Sag') ? centreOf(GALAXIES.find(g => g.name === 'Linnunrata')).n : CHART.findIndex(s => s.name === name), w = startStar(n), was = w.bodies.length;
      for (let i = 0; i < 3000; i++) step(w, .02, .04); return [was, w.bodies.length, w.torn.length]; }""", name)
    assert got[0] > 1 and got[1] == got[0] and got[2] == 0


def test_l3_a_hole_shines_only_when_it_is_fed(page):
    alone, near, far = rules(page, """const w = newWorld('tyhja'), a = put(w, 'aukko', { m: 3000 }), alone = shineOf(w, a), b = put(w, 'tahti', { m: 1000 }), d = tearAt(w, a, b); b.x = d * 1.1; const near = shineOf(w, a); b.x = d * 4; return [alone, near, shineOf(w, a)];""")
    assert alone == 0 and near == 1 and far == 0
    fed = rules(page, TEAR % ("tahti", 1000, .9, -130, 1e-4, .01) + "const at = y => { w.t = w.torn[0].t + y * YEAR; return shineOf(w, a); }; return [at(.02), at(.3), at(1), at(10)];")
    assert fed[0] > .15 and fed[0] > fed[2] > 0 == fed[3]
    page.evaluate("() => { const w = newWorld('tyhja'); begin(w); setSpeed(0); }")
    middles = page.evaluate("() => ['M87', 'Linnunrata'].map(n => { const w = startStar(centreOf(GALAXIES.find(g => g.name === n)).n); return shineOf(w, w.bodies.find(b => b.giant)); })")
    assert middles[0] == 1 and 0 < middles[1] < .6


def test_l3_a_lone_hole_is_dark_in_the_picture(page):
    a_hole(page, dist=14, pitch=.05)
    lit = seen(page, [0, 2])[0]
    page.evaluate("shineOf = () => 0")
    assert lit > 90 and seen(page, [0, 2])[0] < 40


def test_l4_a_torn_star_is_saved_and_old_saves_open(page):
    got = rules(page, TEAR % ("tahti", 1000, .9, -130, 1e-4, .01) + """const back = unpack(pack(w)), [p, q] = [w, back].map(o => bitsOf(o.torn[0], a.r)), same = p.every((b, i) => Math.abs(b.k - q[i].k) < 1e-3 * (1 + Math.abs(b.k))), s = JSON.parse(pack(w)); delete s.torn; const old = unpack(JSON.stringify(s)), c = unpack(pack(w)); c.bodies = []; cool(c); w.t += EMBERS * 1.1; cool(w); return [same, back.torn.length, old.torn.length, c.torn.length, w.torn.length];""")
    assert got == [True, 1, 0, 0, 0]


SPOT = """([n, tall, hour]) => { if (land) leaveGround(); setSpeed(0); const b = world.bodies.find(b => b.name === n), s = brightest(world, b), d = gap(s, b), l = toLocal(world, b, (s.x - b.x) / d, (s.y - b.y) / d, (s.z - b.z) / d), a = Math.atan2(l.z, l.x) + hour;
  pick(b.id); mark = { id: b.id, dir: { x: Math.cos(a) * Math.cos(tall), y: Math.sin(tall), z: Math.sin(a) * Math.cos(tall) } }; landOn(b); frames72(3.5); setSpeed(REALTIME); }"""


@pytest.mark.parametrize("name,tall,falls", [("Maa", .3, "sade"), ("Maa", 1.3, "lumi"), ("Titan", .3, "metaani"), ("Mars", .3, "poly"), ("Venus", .3, ""), ("Kuu", .3, ""), ("Io", .3, ""), ("Merkurius", .3, "")])
def test_l5_each_world_has_its_own_weather(page, name, tall, falls):
    hold(page)
    page.evaluate(SPOT, [name, tall, .6])
    clear = page.evaluate(PIXEL, [[.5, .2]])[0]
    storms = page.evaluate("() => { const o = []; for (let i = 0; i < 90; i++) { frames72(1); o.push(land.storm); } return [land.falls, ...o]; }")
    assert storms[0] == falls
    if falls:
        assert max(storms[1:31]) > .5 and min(storms[1:]) == 0       # within half a minute, and it stops again
        page.evaluate("land.there = 30; frames72(.1)")
        storm = page.evaluate(PIXEL, [[.5, .2]])[0]
        assert sum(abs(a - b) for a, b in zip(clear, storm)) > 12    # one sees it
    else:
        assert max(storms[1:]) == 0


def test_l5_the_weather_stands_when_the_time_stands(page):
    hold(page)
    page.evaluate(SPOT, ["Maa", .3, .6])
    assert page.evaluate("(() => { land.there = 30; frames72(1); setSpeed(0); const t = land.there; frames72(2); return land.there === t; })()")


def test_l6_northern_lights_by_night_near_the_poles(page):
    hold(page)
    green = []
    for tall, hour in [(1.15, math.pi), (.2, math.pi), (1.15, .3)]:
        page.evaluate(SPOT, ["Maa", tall, hour])
        page.evaluate("land.storm = 0; land.star = null")
        most = 0
        for yaw in range(4):
            page.evaluate("y => { land.yaw = y; land.pitch = .5; }", yaw * math.pi / 2)
            most = max([most] + [p[1] - max(p[0], p[2]) for p in page.evaluate(PIXEL, [[x / 6, y / 12] for x in range(1, 6) for y in range(1, 9)])])
        green.append(most)
    assert green[0] > 25 and green[1] < 10 and green[2] < 10


def test_l6_shooting_stars_come_and_go(page):
    hold(page)
    page.evaluate(SPOT, ["Maa", .2, math.pi])
    seen_, none = page.evaluate("() => { let a = 0, b = 0; for (let i = 0; i < 1800; i++) { weatherTick(1 / 30); land.star ? a++ : b++; } return [a, b]; }")
    assert seen_ > 20 and none > seen_


HIT = """a => { const e = byId(world, land.id), u = outward(e, land.dir), v = crossed([0, 1, 0], u), l = Math.hypot(...v), d = u.map((x, i) => x * Math.cos(a) + v[i] / l * Math.sin(a)); frames72(.1);
  world.bodies = world.bodies.filter(o => o.name !== 'Kuu'); world.bodies.push(makeBody(world, 'kuu', { m: .02, x: e.x + d[0] * e.r * 1.6, y: e.y + d[1] * e.r * 1.6, z: e.z + d[2] * e.r * 1.6, vx: e.vx - d[0] * 4, vy: e.vy - d[1] * 4, vz: e.vz - d[2] * 4 }));
  for (let i = 0; i < 3000 && !e.pits.length; i++) advance(.01); return { pits: e.pits.length, boom: land?.boom, shake: land?.shake, dug: land?.dug }; }"""


@pytest.mark.parametrize("name", ["Maa", "Mars"])
def test_l7_a_hit_is_seen_and_felt_on_the_ground(page, name):
    hold(page)
    page.evaluate(SPOT, [name, .2, .6])
    page.evaluate("setSpeed(1 / 16)")
    near = page.evaluate(HIT, .1)
    assert near["pits"] == 1 and near["boom"] > .3 and near["shake"] > .3 and near["dug"]
    page.evaluate("setSpeed(0); frames72(3)")                         # both die out, and one stands on the new ground
    assert page.evaluate("[land.boom, land.shake, land.dug, Math.abs(land.alt - Math.max(G3D.soil.floor(land.x, land.z), land.alt)) < .01]") == [0, 0, False, True]


def test_l7_a_hit_far_off_shakes_less_and_digs_nothing(page):
    hold(page)
    page.evaluate(SPOT, ["Mars", .2, .6])
    page.evaluate("setSpeed(1 / 16)")
    near = page.evaluate(HIT, 2.4)
    assert near["pits"] == 1 and not near["dug"] and 0 < near["shake"] < .8


def test_l7_an_exploding_star_lights_the_sky(page):
    hold(page)
    page.evaluate(SPOT, ["Mars", .2, .6])
    page.evaluate("land.yaw += Math.PI; land.pitch = .6")
    was = page.evaluate(PIXEL, [[.5, .2]])[0]
    page.evaluate("const s = byId(world, 1); setSpeed(REALTIME); boom(s.x, s.y, s.z, 1); frames72(.1)")
    assert sum(page.evaluate(PIXEL, [[.5, .2]])[0]) > sum(was) + 40
    assert page.evaluate("(boom(...['x', 'y', 'z'].map(k => 2 * byId(world, land.id)[k] - byId(world, 1)[k]), 1), land.at[1] > 0)")   # one below the horizon is not seen


@pytest.mark.parametrize("name", ["Jupiter", "Saturnus", "Uranus", "Neptunus"])
def test_l8_one_floats_over_the_clouds_of_a_gas_planet(page, name):
    hold(page)
    page.evaluate(DOWN, name)
    assert page.evaluate("[land.k, document.getElementById('kavele').textContent, getComputedStyle(document.getElementById('hyppaa')).display, G3D.soil.blocks(0, 0, 0)]") == [1, "Lennä", "none", False]
    page.evaluate("land.pitch = -.3")
    top, low = page.evaluate(PIXEL, [[.5, .1], [.5, .6]])
    assert sum(low) > 120 and sum(top) > 120                          # daylight, and clouds below
    if name in ("Uranus", "Neptunus"):
        assert low[2] > low[0]
    else:
        assert low[0] > low[2]
    way = page.evaluate("""() => { setSpeed(REALTIME); leap(); const up = land.air; going = true; frames72(8); const far = Math.hypot(land.x, land.z), x = -Math.sin(land.yaw) * land.x - Math.cos(land.yaw) * land.z; going = false; frames72(4); const a = [land.x, land.z]; frames72(1);
      return [!!up, far, x / far, Math.hypot(land.x - a[0], land.z - a[1])]; }""")
    assert way[0] is False and way[1] > 300 and way[2] == pytest.approx(1) and way[3] < 1
    page.evaluate("takeOff(); frames72(4)")
    assert page.evaluate("[land, document.body.className]") == [None, ""]


def test_l8_lightning_and_the_chosen_spot(page):
    hold(page)
    page.evaluate(SPOT, ["Jupiter", .6, .6])
    assert page.evaluate("land.dir.y") == pytest.approx(math.sin(.6))
    assert page.evaluate("(() => { let n = 0; for (let i = 0; i < 1200; i++) { weatherTick(1 / 30); n += land.bolt[2] === 1; } return n; })()") > 4


def test_l8_the_ring_is_an_arch_over_saturn(page):
    hold(page)
    page.evaluate(DOWN, "Saturnus")
    looks = """ring => { const b = byId(world, land.id); b.ring = ring; awake = 2; tickFrame(1e-4); return 1; }"""
    at = [[x / 8, y / 20] for x in range(1, 8) for y in range(3, 11)]
    page.evaluate(looks, 1)
    ring = page.evaluate(PIXEL, at)
    page.evaluate(looks, 0)
    bare = page.evaluate(PIXEL, at)
    assert sum(abs(sum(a) - sum(b)) > 30 for a, b in zip(ring, bare)) >= 8


def test_l8_a_gas_planet_that_lights_up_sends_one_back(page):
    hold(page)
    page.evaluate(DOWN, "Jupiter")
    page.evaluate("setSpeed(1 / 16); byId(world, land.id).kind = 'star'; frames72(.2)")
    assert page.evaluate("[land, document.body.className]") == [None, ""]
    page.evaluate(DOWN, "Maa")
    assert page.evaluate("[document.getElementById('kavele').textContent, document.body.className]") == ["Kävele", "maassa"]


def test_l1_time_slows_and_the_eye_goes_to_a_star_that_is_torn(page):
    hold(page)
    page.evaluate("begin(startScene('repeama')); setSpeed(1)")
    took = page.evaluate("(() => { for (let i = 0; i < 20; i++) { frames72(1); if (world.torn.length) return i + 1; } })()")
    assert took and took <= 15                                       # one does not wait long
    assert .25 < page.evaluate("world.torn[0].share") < .75          # about half falls in, half streams away
    page.evaluate("frames72(3)")
    assert page.evaluate("[speed, look.to < 12, Math.abs(look.dist / look.to - 1) < .05]") == [1 / 64, True, True]
    wide = page.evaluate("(() => { const a = world.bodies.find(b => b.kind === 'hole'), q = world.torn[0], p = bitsOf(q, a.r).filter(b => world.t - q.t < b.end).map(b => { const to = [0, 0, 0]; bitAt(q, b, world.t - q.t, to); return G3D.project(a.x + to[0], a.y + to[1], a.z + to[2]); }).filter(Boolean); return Math.max(...p.map(v => v[0])) - Math.min(...p.map(v => v[0])); })()")
    assert wide > 70                                                 # large enough to see on a phone 360 wide
    page.evaluate("frames72(19)")
    assert page.evaluate("[speed, look.to, watched]") == [1, 70, None]


@pytest.mark.parametrize("does,left", [("setSpeed(4)", 4), ("begin(startScene('aurinko'))", 1)])
def test_l1_the_player_can_go_on_at_once(page, does, left):
    hold(page)
    page.evaluate("begin(startScene('repeama')); setSpeed(1); for (let i = 0; i < 20 && !world.torn.length; i++) frames72(1)")
    assert page.evaluate("speed") == 1 / 64
    page.evaluate(does + "; frames72(.2)")
    assert page.evaluate("[speed, watched]") == [left, None]
    page.evaluate("frames72(2)")
    assert page.evaluate("speed") == left


TORN = "begin(startScene('repeama')); setSpeed(1); for (let i = 0; i < 20 && !watched; i++) frames72(1);"


@pytest.mark.parametrize("marked", [False, True])
def test_l1_landing_while_a_star_is_torn_gives_the_speed_back(page, marked):
    hold(page)
    page.evaluate(TORN)
    if marked:
        page.evaluate("const b = world.bodies.find(b => b.kind === 'rock'); pick(b.id); closeUp(b); look.dist = look.to; frames72(1.5)")
        assert page.evaluate("markSpot(byId(world, picked), ...G3D.project(...(b => [b.x, b.y, b.z])(byId(world, picked))).slice(0, 2))")
    page.evaluate("landOn(world.bodies.find(b => b.kind === 'rock')); frames72(4); takeOff(); frames72(4)")
    assert page.evaluate("[land, speed, pace, watched]") == [None, 1, 1, None]


def test_l1_a_pause_and_undo_while_a_star_is_torn_gives_the_speed_back(page):
    hold(page)
    page.evaluate("begin(startScene('aurinko'));" + TORN + "setSpeed(0); document.getElementById('kumoa').click(); frames72(.2)")
    assert page.evaluate("[world.scene, speed, pace, watched]") == ["aurinko", 0, 1, None]


@pytest.mark.parametrize("marked", [False, True])
def test_l1_the_eye_goes_back_to_what_was_looked_at(page, marked):
    hold(page)
    page.evaluate("begin(startScene('repeama')); setSpeed(1); const b = world.bodies.find(b => b.kind === 'rock'); window.me72 = b.id; pick(b.id); closeUp(b); look.dist = look.to; window.to72 = look.to; frames72(1.5)")
    if marked:
        assert page.evaluate("markSpot(byId(world, picked), ...G3D.project(...(b => [b.x, b.y, b.z])(byId(world, picked))).slice(0, 2))")
    page.evaluate("for (let i = 0; i < 9000 && !world.torn.length; i++) step(world, .0006, STEP); events(); frames72(3)")
    assert page.evaluate("[picked, speed]") == [0, 1 / 64]
    page.evaluate("frames72(19)")
    assert page.evaluate("[picked === me72, Math.abs(look.to / to72 - 1) < .01, speed]") == [True, True, 1]
    assert page.locator("#kortti").is_visible()


# ---- M: nothing goes out of sight because its world has sailed off (Eero's screenshot, version 13) ----
AFAR = "for (const b of world.bodies) { b.x += 3e5; b.z -= 2e5; }"
LIT = "n => { const b = world.bodies.find(b => b.name === n), p = G3D.project(b.x, b.y, b.z); return [p[0] / W, p[1] / H]; }"


def brightness(page, name):
    return max(page.evaluate(PIXEL, [page.evaluate(LIT, name)])[0])


def test_m1_an_old_save_far_from_the_middle_is_seen_again(site, context):
    page = open_game(site, context)
    saved = page.evaluate("() => { " + AFAR + " world.touched = true; return pack(world); }")
    page.close()
    page = open_game(site, context, maailma=saved)
    hold(page)
    assert page.evaluate("[world.touched, Math.hypot(heaviest(world).x, heaviest(world).z) < 100]") == [True, True]
    assert brightness(page, "Aurinko") > 60
    assert page.errors == []


def test_m2_moving_the_world_back_changes_nothing_one_sees(page):
    hold(page)
    got = page.evaluate("""() => {
      begin(startScene('aurinko')); setSpeed(1); pick(world.bodies.find(b => b.name === 'Maa').id); frames72(3); explode(world, world.bodies[0]); frames72(.1); puff(world, 90, 0, 0, 0, 0, 0, Infinity, 0);
      for (const b of world.bodies) b.x += 4400; for (const q of world.blasts) q.x += 4400; for (let i = 0; i < world.dust.n; i++) world.dust.at[i * 3] += 4400;
      const where = () => { const a = world.bodies[0]; return [...world.bodies.map(b => [b.x - a.x, b.y - a.y, b.z - a.z]), [world.blasts[0].x - a.x, 0, 0], [world.dust.at[(world.dust.n - 1) * 3] - a.x, 0, 0], ...world.bodies.slice(0, 5).map(b => G3D.project(b.x, b.y, b.z).slice(0, 2))]; };
      const show = () => { moveCamera(0); G3D.draw(world, look, 0, clock, null); }; show(); const before = where(); for (const o of [...world.bodies, ...world.blasts]) o.x += 200; for (let i = 0; i < world.dust.n; i++) world.dust.at[i * 3] += 200;
      recentre(world); show(); const after = where(); return [Math.abs(world.bodies[0].x) < 50, Math.max(...before.flatMap((p, i) => p.map((v, k) => Math.abs(v - after[i][k])))), world.dust.n > 0];
    }""")
    assert got[0] and got[2]
    assert got[1] < 1e-3


def test_m3_the_far_pair_of_capella_is_seen_from_near_by(page):
    hold(page)
    page.evaluate("enter(CHART.findIndex(s => s.name === 'Capella')); followed = -1; pick(world.bodies.find(b => b.name === 'Capella H').id); frames72(3)")
    assert page.evaluate("Math.hypot(byId(world, picked).x, byId(world, picked).z)") > 3e5
    assert brightness(page, "Capella H") > 60


def test_m4_what_is_left_of_a_pair_of_stars_never_leaves(page):
    hold(page)
    page.evaluate("begin(startScene('kaksoset')); setSpeed(1); pick(heaviest(world).id); document.getElementById('poista').click(); frames72(1)")
    far = page.evaluate("() => { let far = 0, moved = 0; for (let i = 0; i < 9000; i++) { const a = heaviest(world), x = a.x; step(world, .5, .1); moved += Math.hypot(a.vx, a.vy, a.vz) * .5; far = Math.max(far, Math.hypot(a.x, a.y, a.z)); } return [far, moved]; }")
    assert far[1] > 5e4                 # so far it would have gone: version 12 showed it dimmer and dimmer from there on
    assert far[0] < 4600
    page.evaluate("frames72(2)")
    assert brightness(page, page.evaluate("heaviest(world).name")) > 60
