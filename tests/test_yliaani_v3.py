"""Yliääni v1 (#699): an arcade jet that flies itself. One thumb steers, squeezing past obstacles gives
speed, past the sound barrier the shock wave breaks what is beside the jet, and breaking gives time.

The rules are tested on fresh games built in the page (world.js is plain functions), the rest by
playing. Case numbers (Y1...) are the acceptance cases on the issue."""
import shutil

import pytest

from conftest import ROOT, turn

URL = "games/yliaani/v3/"
KEY = "ai-pelit:yliaani:"
# An empty course: only what a test puts there.
EMPTY = "const empty = o => { const g = newGame(1); g.objs = []; g.made = 1e6; return Object.assign(g, o); };"
FINGER = """([t, id, x, y]) => document.getElementById('g').dispatchEvent(new PointerEvent(t,
  { pointerId: id, clientX: x, clientY: y, bubbles: true, pointerType: 'touch' }))"""


def open_game(site, context, width=360, height=740, before=None):
    if not (site.games / "yliaani").exists():
        shutil.copytree(ROOT / "games" / "yliaani", site.games / "yliaani")
        site.build()
    page = context.new_page()
    page.set_viewport_size({"width": width, "height": height})
    page.errors = []
    page.on("pageerror", lambda e: page.errors.append(str(e)))
    if before:
        page.add_init_script(before)
    page.goto(site.url + URL)
    page.wait_for_function("typeof mode !== 'undefined' && (G3D.ready || G3D.failed)")
    return page


def rules(page, body):
    return page.evaluate("() => {" + EMPTY + body + "}")


def start_still(page):
    """Starts with back.js's full screen off: it comes some time after the tap, and its resize between
    two moves of a test's finger makes the game measure the finger again (it failed that way)."""
    page.evaluate("Element.prototype.requestFullscreen = () => Promise.resolve()")
    start(page)
    page.evaluate("window.HOLD = true")   # the bends push the jet too; here only the thumb moves it


def start(page):
    page.click("#aloita")
    assert page.evaluate("mode") == "play"


@pytest.fixture
def page(site, context):
    p = open_game(site, context)
    yield p
    assert p.errors == []


def test_y1_the_clock_waits_for_the_start_and_an_idle_round_earns_next_to_nothing(page):
    page.wait_for_timeout(300)
    assert page.evaluate("[mode, game.left > 29.9]") == ["menu", True]
    start(page)
    page.wait_for_function("game.s > 60 && game.left < 29.8")
    got = rules(page, """return Array.from({ length: 60 }, (_, i) => i + 1).map(n => { const g = newGame(n); while (g.phase === 'fly' && g.t < 60) step(g, 1 / 60);
      return [g.phase, g.booms, g.t, g.score]; });""")
    # A bend may push an idle jet past something by luck, into one boom at most, and seldom (7 of 200 rounds measured).
    assert all(p == "over" and booms <= 1 and t < 60 for p, booms, t, score in got), got
    assert sum(score < 1000 for *_, score in got) >= 54, got


def test_y2_one_finger_steers_and_a_second_one_changes_nothing(page):
    start_still(page)
    page.evaluate(FINGER, ["pointerdown", 1, 180, 500])
    page.evaluate(FINGER, ["pointermove", 1, 230, 440])
    tx, ty = page.evaluate("[game.tx, game.ty]")
    assert tx > 5 and ty > 12
    page.evaluate(FINGER, ["pointerdown", 2, 100, 500])
    page.evaluate(FINGER, ["pointermove", 2, 10, 700])
    assert page.evaluate("[game.tx, game.ty]") == [tx, ty]
    page.evaluate("for (let i = 0; i < 20; i++) step(game, 1 / 60)")
    assert page.evaluate("game.x") > 4
    page.evaluate(FINGER, ["pointermove", 1, -900, 3000])
    assert page.evaluate("[game.tx, game.ty]") == page.evaluate("[-HALF, YMIN]")
    # Turning back answers at once: nothing is saved up past the edge.
    page.evaluate(FINGER, ["pointermove", 1, -880, 3000])
    assert page.evaluate("game.tx > -HALF + 1")


def test_y2_full_screen_after_the_first_tap_does_not_drop_the_thumb(page):
    start_still(page)
    page.evaluate(FINGER, ["pointerdown", 1, 180, 500])
    page.evaluate("dispatchEvent(new Event('resize'))")
    page.evaluate(FINGER, ["pointermove", 1, 190, 500])
    before = page.evaluate("game.tx")
    page.evaluate(FINGER, ["pointermove", 1, 240, 500])
    assert page.evaluate("game.tx") > before + 5


def test_y3_low_is_faster_but_not_enough_for_the_barrier(page):
    low, high, mach = rules(page, """return [3, 24].map(y => { const g = empty({ y, ty: y }); for (let i = 0; i < 600; i++) step(g, 1 / 60); return g.v; }).concat(MACH);""")
    assert high + 15 < low < mach


@pytest.mark.parametrize("x,near", [(5.0, 1), (12.0, 0)])
def test_y4_only_a_close_pass_gives_speed_and_points(page, x, near):
    got = rules(page, f"""const g = empty({{ y: 4, ty: 4, v: 110 }}); g.objs = [solid('masto', 60, {x}, 1.4, 0, 30, 1.4)];
      for (let i = 0; i < 60; i++) step(g, 1 / 60); return [g.nears, g.score, g.v, g.crashes];""")
    assert got[0] == near and got[3] == 0 and (got[1] > 0) == bool(near)
    assert (got[2] > 114) == bool(near), got


@pytest.mark.parametrize("v,broken", [(110, 0), (140, 6)])
def test_y5_the_shock_breaks_what_is_beside_the_jet_only_past_the_barrier(page, v, broken):
    got = rules(page, f"""const g = empty({{ y: 4, ty: 4, v: {v}, sonic: {str(v > 122).lower()} }});
      g.objs = [1, 2, 3].flatMap(i => [soft('paali', 60 + i * 20, 8), soft('paali', 60 + i * 20, -8)]);
      for (let i = 0; i < 70; i++) step(g, 1 / 60); return g.smashed;""")
    assert got == broken


def test_y5_breaking_the_barrier_is_one_blast_ahead(page):
    got = rules(page, """const g = empty({ y: 4, ty: 4, v: MACH + 1 }); g.objs = [soft('lato', 90, 25), soft('lato', 160, 0), soft('paali', 5, 50)];
      step(g, 1 / 60); const a = [g.booms, g.smashed, g.sonic]; for (let i = 0; i < 20; i++) step(g, 1 / 60); return [a, g.booms, g.objs.filter(o => o.gone).length];""")
    assert got == [[1, 1, True], 1, 1]


def test_y6_a_smash_gives_time_and_less_of_it_later(page):
    early, late = rules(page, """return [0, 20000].map(s => { const g = empty({ s, y: 1.6, ty: 1.6, left: 10 }); g.objs = [soft('paali', s + 0.5, 0)]; step(g, 1 / 60); return g.left - (10 - 1 / 60); });""")
    assert early > 0.3 and 0 < late < early / 3


def test_y7_a_crash_costs_speed_and_the_combo_once_and_the_round_goes_on(page):
    got = rules(page, """const g = empty({ y: 4, ty: 4, v: 180, sonic: true, combo: 30, comboT: 1 }); g.objs = [solid('talo', 40, 0, 6, 0, 30, 5)];
      let low = 999; for (let i = 0; i < 60; i++) { step(g, 1 / 60); low = Math.min(low, g.v); } return [g.crashes, low < 91, g.combo, g.sonic, g.phase, g.nears];""")
    assert got == [1, True, 0, False, "fly", 0]


# At 96 m/s a step of 1/60 s is 1.6 m; the clock has 1/120 s, so 0.8 m of flight, left.
@pytest.mark.parametrize("at,phase,smashed", [(0.4, "fly", 1), (0.8, "fly", 1), (1.2, "over", 0)])
def test_y8_a_smash_counts_up_to_the_very_end_of_the_clock(page, at, phase, smashed):
    got = rules(page, f"""const g = empty({{ y: 1.6, ty: 1.6, v: 96, left: 1 / 120 }}); g.objs = [soft('paali', {at}, 0)]; step(g, 1 / 60); return [g.phase, g.smashed];""")
    assert got == [phase, smashed]


def test_y9_there_is_always_a_way_through(page):
    worst = rules(page, """let worst = 99; for (let seed = 1; seed <= 30; seed++) { const g = newGame(seed); const all = [...g.objs];
        while (g.made < 400) all.push(...chunk(g, g.made++));
        const by = {}; for (const o of all) if (!o.soft) (by[Math.floor(o.s / CHUNK)] ||= []).push(o);
        for (const row of Object.values(by)) { let best = 0; for (const y of [4, 14]) for (let x = -HALF; x <= HALF; x += 0.25) best = Math.max(best, Math.min(...row.map(o => faceGap(o, x, y)))); worst = Math.min(worst, best); } }
      return worst;""")
    assert worst > 2.5   # the jet's radius is 1.2


def test_the_course_sometimes_makes_the_jet_climb_and_dive(page):
    # Eero, on the third draft: moving up and down must sometimes be required.
    got = rules(page, """const out = []; for (let seed = 1; seed <= 20; seed++) { const g = newGame(seed); const all = [...g.objs]; while (g.made < 200) all.push(...chunk(g, g.made++));
        const w = all.filter(o => o.k === 'muuri'), p = all.filter(o => o.k === 'portti'); out.push([w.length, p.length, w[0].s]); }
      const hit = (k, y) => { const g = empty({ y, ty: y, v: 110 }); const o = chunkOf(k); o.s = 60; g.objs = [o]; for (let i = 0; i < 60; i++) step(g, 1 / 60); return g.crashes; };
      function chunkOf(k) { const g = newGame(3); for (;;) { const o = chunk(g, g.made++).find(o => o.k === k); if (o) return o; } }
      return [out, [hit('muuri', 4), hit('muuri', 12), hit('portti', 12), hit('portti', 25), hit('portti', 4)]];""")
    assert all(25 <= w <= 29 and p >= 8 and first < 1000 for w, p, first in got[0]), got[0]   # 14 km
    assert got[1] == [1, 0, 1, 1, 0]


@pytest.mark.parametrize("v", [110, 160, 210])
def test_there_is_time_to_go_over_a_wall_and_under_the_next_gate(page, v):
    crashes = rules(page, f"""let n = 0; for (let seed = 1; seed <= 20; seed++) {{ const g = newGame(seed); let i = 0; while (g.s < 12000) {{ g.v = {v}; g.left = 30;
        g.objs = g.objs.filter(o => o.soft || o.k === 'muuri' || o.k === 'portti' || o.k === 'kansi'); if (i++ % 6 === 0) autopilot(g, 0.1, 0, 200); step(g, 1 / 60); g.fx.length = 0; }} n += g.crashes; }} return n;""")
    assert crashes == 0


def test_the_course_is_one_bend_after_another_and_the_way_through_cuts_them(page):
    # Eero, trying the first draft: more bends ("Enemmän mutkia").
    turns, inside = rules(page, """const way = s => Math.atan((centre(s + 1) - centre(s - 1)) / 2) * 180 / Math.PI; const ends = [];
      for (let s = 10; s < 14000; s += 5) if ((way(s) - way(s - 5)) * (way(s + 5) - way(s)) <= 0) ends.push(way(s));
      const big = ends.filter((w, i) => i && Math.abs(w - ends[i - 1]) > 30).length / 14;
      let inside = 0, n = 0; for (let seed = 1; seed <= 10; seed++) { const g = newGame(seed); while (g.made < 200) { const s = g.made * CHUNK + 40; chunk(g, g.made++); if (Math.abs(bend(s)) > 0.003) { n++; inside += g.lane * bend(s) > 0; } } }
      return [big, inside / n];""")
    assert turns >= 2.5, turns      # bends of more than 30 degrees in a kilometre
    assert inside > 0.75, inside


def test_flying_low_without_steering_does_not_beat_even_a_shaky_player(page):
    # The middle of 41 rounds: one round's score swings too much to compare.
    low, shaky = rules(page, """return [0, 1].map(steers => Array.from({ length: 41 }, (_, n) => n + 1).map(n => { const g = newGame(n); g.ty = 4; let i = 0;
      while (g.phase === 'fly' && g.t < 400) { if (steers && i++ % 6 === 0) autopilot(g, 0.1, 3, 90); step(g, 1 / 60); g.fx.length = 0; } return g.score; }).sort((a, b) => a - b)[20]);""")
    assert low * 3 < shaky, (low, shaky)


@pytest.mark.parametrize("side", [1, -1])
def test_a_bend_pushes_the_jet_out_and_the_thumb_can_hold_it(page, side):
    # Eero, on the second draft: the bends push the jet out.
    drift, fast, held = rules(page, f"""let s = 500; while (bend(s) * {side} < 0.004) s++;
      const fly = (v, hold) => {{ const g = empty({{ s, y: 4, ty: 4, v }}); for (let i = 0; i < 45; i++) {{ step(g, 1 / 60); if (hold) steer(g, -g.tx, 0); }} return g.x * {-side}; }};
      return [fly(100), fly(180), fly(100, true)];""")
    assert drift > 1.5 and fast > drift and abs(held) < 0.5, (drift, fast, held)


def test_a_thumb_swinging_sideways_does_not_lift_the_jet(page):
    # Eero, on the second draft: it was too easy to raise the jet by accident.
    start_still(page)
    page.evaluate("game.ty = 4")
    # The thumb turns round its joint, 230 px away at the lower right: up to 45 px up and down.
    got = page.evaluate("""() => { const at = a => [340 - 230 * Math.sin(a), 700 - 230 * Math.cos(a)], el = document.getElementById('g');
      const send = (t, x, y) => el.dispatchEvent(new PointerEvent(t, { pointerId: 1, clientX: x, clientY: y, bubbles: true, isPrimary: true }));
      let a = 0.7, top = 0; send('pointerdown', ...at(a));
      for (let i = 0; i <= 240; i++) { a = 0.35 + 0.35 * Math.cos(i / 240 * Math.PI * 8); send('pointermove', ...at(a)); top = Math.max(top, game.ty); }
      const low = game.ty, [x, y] = at(a); for (let i = 1; i <= 30; i++) send('pointermove', x, y - i * 4); return [top, low, game.ty]; }""")
    assert got[0] <= 4 and got[2] > got[1] + 8, got   # a real pull up still climbs


def test_a_careful_pilot_outlasts_a_shaky_one_and_every_round_ends(page):
    fly = "([err, eye]) => [1, 2, 3].map(n => { const g = newGame(n); let i = 0; while (g.phase === 'fly' && g.t < 400) { if (i++ % 6 === 0) autopilot(g, 0.1, err, eye); step(g, 1 / 60); g.fx.length = 0; } return [g.t, g.score]; })"
    good, shaky = page.evaluate(fly, [1, 130]), page.evaluate(fly, [4, 70])
    assert max(t for t, _ in good) < 300
    assert min(p for _, p in good) > 3 * max(p for _, p in shaky)


def test_y10_the_record_is_kept_and_the_next_round_starts_clean(page):
    start(page)
    page.evaluate("Object.assign(game, { score: 1234, left: 0.01 })")
    page.wait_for_function("mode === 'over'")
    # toLocaleString puts a no-break space between the thousands.
    assert page.inner_text("#tulos").replace("\u00a0", " ") == "1 234"
    assert page.inner_text("#ennatys") == "Uusi ennätys!"
    page.evaluate("document.querySelectorAll('body > div').forEach(d => { if (!d.id) d.remove(); })")  # the nickname box
    page.wait_for_timeout(450)
    page.evaluate("document.getElementById('uudestaan').click()")
    assert page.evaluate("[mode, game.score, game.left > 29, game.crashes]") == ["play", 0, True, 0]
    page.evaluate("Object.assign(game, { score: 50, left: 0.01 })")
    page.wait_for_function("mode === 'over'")
    assert page.evaluate(f"localStorage.getItem('{KEY}ennatys')") == "1234"
    page.reload()
    page.wait_for_function("G3D.ready")
    assert "1" in page.inner_text("#paras") and "234" in page.inner_text("#paras")


@pytest.mark.parametrize("w,h", [(360, 640), (360, 740), (740, 360)])
def test_y11_everything_fits_and_turning_keeps_the_round(site, context, w, h):
    page = open_game(site, context, w, h)
    fits = """ids => ids.every(id => { const r = document.getElementById(id).getBoundingClientRect(); return r.width > 0 && r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight; })"""
    assert page.evaluate(fits, ["aloita", "menu"])
    assert page.evaluate("[...document.querySelectorAll('#menu > div')].every(d => d.getBoundingClientRect().bottom <= innerHeight && d.getBoundingClientRect().top >= 0)")
    start(page)
    page.wait_for_function("game.s > 50")
    assert page.evaluate(fits, ["aika", "pisteet", "mittari"])
    turn(page, {"width": h, "height": w})
    # Count progress after the turn. Leaving fullscreen can take several frames.
    s = page.evaluate("game.s")
    page.wait_for_function(f"mode === 'play' && game.s > {s} + 20 && G3D.rd.domElement.width / G3D.rd.domElement.height > 0")
    ratio = page.evaluate("[G3D.rd.domElement.width / G3D.rd.domElement.height, innerWidth / innerHeight]")
    assert abs(ratio[0] - ratio[1]) < 0.02
    page.evaluate("game.left = 0.01")
    page.wait_for_function("mode === 'over'")
    assert page.evaluate(fits, ["uudestaan", "tulos", "tiedot"])
    assert page.errors == []


def test_y12_a_hidden_page_waits_for_a_tap(page):
    start(page)
    page.wait_for_function("game.s > 30")
    page.evaluate("Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange'));")
    s, left = page.evaluate("[game.s, game.left]")
    page.wait_for_timeout(300)
    assert page.evaluate("[game.s, game.left, mode]") == [s, left, "pause"]
    page.click("#tauko")
    page.wait_for_function(f"mode === 'play' && game.s > {s}")


def test_y13_a_phone_without_3d_says_so(site, context):
    page = open_game(site, context, before="HTMLCanvasElement.prototype.getContext = (get => function (t, ...a) { return /webgl/.test(t) ? null : get.call(this, t, ...a); })(HTMLCanvasElement.prototype.getContext);")
    page.wait_for_function("!document.getElementById('ei').hidden")
    assert "3D" in page.inner_text("#ei") and page.evaluate("document.getElementById('menu').hidden")
    assert page.errors == []


def test_every_landscape_draws_the_whole_way_round(page):
    start(page)
    assert page.evaluate("""() => { window.HOLD = true; const seen = new Set();
      for (let z = 0; z < 5; z++) { const g = game = newGame(3); g.s = z * ZONE + 400; g.made = Math.floor(g.s / CHUNK); g.objs = []; build(g); G3D.reset(g);
        for (let i = 0; i < 30; i++) { advance(g, 1 / 60); events(); G3D.draw(g, 1 / 60, i / 60); } seen.add(zoneAt(g.s)); }
      return seen.size; }""") == 4
