"""Koulupako v1 (#708): out of the school through a hatch, the pipes, a lava cave and a key room.

The rules (world.js is plain functions) are tested in the page on games of their own, the rest by
playing. Case numbers (K1...) are the acceptance cases on the issue."""
import json
import shutil

import pytest

from conftest import ROOT, turn

pytestmark = pytest.mark.alone
URL = "games/koulupako/v4/"
KEY = "ai-pelit:koulupako:"
FINGER = """([t, id, x, y]) => document.getElementById('c').dispatchEvent(new PointerEvent(t,
  { pointerId: id, clientX: x, clientY: y, bubbles: true, pointerType: 'touch' }))"""
# Plays with the game's own controls, one tick at a time: the left thumb, Hyppy and the action button.
BOT = r"""
const at = (n, o, seed) => Object.assign(enter(newGame(seed || 7), n), o);
const run = (g, n, ix, iz, jump, act) => { for (let i = 0; i < n; i++) step(g, ix || 0, iz || 0, !!jump, !!act, STEP); return g; };
const flat = (g, x, z) => Math.hypot(x - g.x, z - g.z);
const inside = (s, x, z) => nearest(s, x, z).d < 0.02;
function press(to, jump, act) {
  const g = game; let ix = 0, iz = 0;
  if (to) { ix = to[0] - g.x; iz = to[1] - g.z; const l = Math.hypot(ix, iz) || 1, m = Math.min(1, l / 0.5) / l; ix *= m; iz *= m; }
  const cy = Math.cos(g.yaw + drift), sn = Math.sin(g.yaw + drift), sx = cy * ix - sn * iz, sy = sn * ix + cy * iz;
  stick = to ? { id: 1, x0: 80, y0: 500, x: 80 + sx * STICK, y: 500 + sy * STICK } : null; jumpPtr = jump ? 3 : null; useTap = !!act; tick();
}
let leg = 0, legs = null, tries = -1, path = [], think = 0, pause = 0;
const brains = [
  g => {
    const z = -11.6 - P.hatch * 2.4;
    if (!legs) legs = [[0, -14], [4.5, -14], [8.2, z - 0.4], 'koppi' + P.hatch, [10.1, z - 0.5], 'luukku'];
    return walkLegs(g);
  },
  g => { const f = P.forks.find(q => g.z < q.z0 && g.z > q.z0 - 21) || P.forks[0], x = f.x[f.right]; press(Math.abs(g.x - x) > 0.4 && g.z > f.zw ? [x, f.zw + 1.2] : [x, g.z - 3]); },
  g => {
    const r = P.route; let i = r.indexOf(g.on); if (i >= 0) leg = i; const c = r[leg], n = r[leg + 1];
    if (!n) return press([0, g.z - 3], g.ground && g.z < -71.5 && g.y < 2.3);
    // To the edge of this one nearest to the next one, then a jump at its middle.
    const reach = s => s.r ? [s.x, s.z] : [clamp(g.x, s.x - s.w + 0.4, s.x + s.w - 0.4), s.z + s.d - 0.6], T = reach(n);
    if (!g.ground) return press(T, true);
    const l = flat(g, ...T), ux = (T[0] - g.x) / l, uz = (T[1] - g.z) / l, edge = !inside(c, g.x + ux * 0.25, g.z + uz * 0.25);
    if (!edge) return press(T, false);
    const jet = P.jets.some(j => j.z < g.z && j.z > n.z - 0.5 && [0, 0.3, 0.6, 0.9].some(d => jetPhase(j, g.lt + d) === 2));
    if (jet || (n.m && Math.abs(n.x) > 1.2)) return press(null);
    press(T, true);
  },
  g => {
    if (!legs) { const order = [1, 2, 3]; legs = order.slice(0, order.indexOf(P.key) + 1).map(i => 'kaappi' + i).concat(['ovi', [0, -26]]); }
    if (g.lt < pause) return press(null);   // another moment of the guard's round for each new try
    const s = legs[leg];
    if (typeof s !== 'string') return press(s);
    const u = P.uses.find(q => q.id === s);
    if (g.near === u && g.climbT === 0) { press(null, false, true); if (g.opened[s]) leg++; return; }
    // The high cabinet: over the low crate beside it.
    if (u.y > 1) { if (g.y > 2.5) return press([u.x - 0.6, u.z]); if (g.y > 1.2 || (Math.abs(g.z + 21.6) < 0.3 && g.x > 4.2)) return press([g.y > 1.2 ? 9 : 6.8, -21.6], g.y > 1.2 ? g.ground ? g.x > 6.7 && !g.held : true : g.ground ? g.x > 5 && !g.held : true); }
    const goal = u.y > 1 ? [4.4, -21.6] : [u.x, u.z];
    if ((think -= STEP) <= 0 || !path.length) { think = 0.5; path = findWay(g.x, g.z, ...goal); if (path.length > 1) path.shift(); }
    while (path.length > 1 && flat(g, ...path[0]) < 0.35) path.shift();
    press(flat(g, ...goal) < 1.2 || !path.length ? goal : path[0], false);
  },
  g => {
    const wall = [[-1, -26.5], [1, -33], [-1, -64], [1, -70]].find(([, z]) => g.z > z - 1 && g.z < z + 5), x = wall ? -wall[0] * 1.5 : 0;
    const jump = P.bars.some(b => g.z - b > 0 && g.z - b < 1.5) || P.pits.some(([a]) => g.z - a > -0.1 && g.z - a < 0.6) || !g.ground;
    press([x, g.z - 1.2], jump);
  },
];
function walkLegs(g) {
  const s = legs[leg];
  if (typeof s === 'string') { press(null, false, true); if (game.place !== 0 || g.opened[s]) leg++; return; }
  press(s); if (flat(g, ...s) < 0.3) leg++;
}
// Plays on from where the game is, until a place (or the end) is reached. Gives the tries per place.
function playTo(stop, secs) {
  window.HOLD = true; const log = {}; let place = -1, was = -1;
  for (let f = 0; f < 60 * (secs || 200) && mode === 'play' && game.place < stop; f++) {
    const g = game;
    if (g.place !== place || g.caught !== was) { if (g.place === place) (log[place] = log[place] || []).push([why, +g.x.toFixed(1), +g.y.toFixed(1), +g.z.toFixed(1), +g.lt.toFixed(1)]); place = g.place; was = g.caught; leg = 0; legs = null; path = []; think = 0; pause = (log[place] || []).length * 2.7; }
    if (g.dead) { why = g.dead.why; press(null); continue; }
    brains[g.place](g);
  }
  stick = null; jumpPtr = null;
  return { mode, place: game.place, t: +game.t.toFixed(1), caught: game.caught, log, at: [game.x, game.y, game.z].map(v => +v.toFixed(1)), leg, near: game.near && game.near.id, won: game.won };
}
let why = '';
"""


# Use taps for phone menus. A trusted mouse click starts desktop pointer lock (#752).
def open_game(site, context, width=360, height=740, saved=None):
    if not (site.games / "koulupako").exists():
        shutil.copytree(ROOT / "games" / "koulupako", site.games / "koulupako")
        site.build()
    page = context.new_page()
    page.set_viewport_size({"width": width, "height": height})
    page.errors = []
    page.on("pageerror", lambda e: page.errors.append(str(e)))
    # back.js's full screen comes some time after the tap and its resize lifts the fingers.
    page.add_init_script("Element.prototype.requestFullscreen = () => Promise.resolve()")
    if saved:
        page.add_init_script("if (!sessionStorage.x) { sessionStorage.x = 1; for (const [k, v] of Object.entries(%s)) localStorage.setItem('%s' + k, v); }" % (json.dumps(saved), KEY))
    page.goto(site.url + URL)
    page.wait_for_function("typeof mode !== 'undefined' && (G3D.ready || G3D.failed)")
    return page


@pytest.fixture
def page(site, context):
    p = open_game(site, context)
    yield p
    assert p.errors == []


def rules(page, body):
    return page.evaluate("() => {" + BOT + body + "}")


def stored(page, k):
    return page.evaluate("k => JSON.parse(localStorage.getItem(k))", KEY + k)


@pytest.mark.parametrize("seed", [1, 2, 3, 4, 5, 6])
def test_k4_k8_the_whole_escape_is_played_through_with_the_games_own_controls(page, seed):
    got = rules(page, "play(newGame(%d)); return playTo(9);" % seed)
    assert got["mode"] == "end", got
    assert page.is_visible("#end")
    assert stored(page, "paras-aika") == pytest.approx(got["won"], abs=0.01)


def test_k1_one_hatch_among_three_stalls_leads_to_the_pipes(page):
    got = rules(page, """const seen = new Set(); let one = true;
      for (let s = 1; s < 40; s++) { const p = buildPlace(0, s); seen.add(p.hatch); one = one && p.taken !== p.hatch && p.uses.filter(u => u.id === 'luukku').length === 1; }
      const g = at(0, {}); const u = P.uses.find(q => q.id === 'luukku'); Object.assign(g, { x: 8.3, z: u.z, y: 0 }); run(g, 5); const closed = nearUse(g).id;
      const other = P.uses.find(q => q.id === 'koppi' + P.taken); g.x = 8.3; g.z = other.z; run(g, 2); run(g, 2, 0, 0, false, true); const taken = !g.opened[other.id];
      return [[...seen].sort(), one, closed, 'koppi' + P.hatch, taken];""")
    assert got[:2] == [[0, 1, 2], True] and got[2] == got[3] and got[4]
    page.tap("#alusta")
    assert rules(page, "return playTo(1, 20).place") == 1


def test_k2_every_fork_has_one_right_pipe_and_a_clue(page):
    got = rules(page, """const all = new Set(); for (let s = 1; s < 40; s++) for (const f of buildPlace(1, s).forks) all.add(f.right);
      const g = at(1, {}), f = P.forks; run(g, 2); return [[...all].sort(), f.length, new Set(f.map(q => q.clue.t)).size, g.fx.some(q => q.clue === f[0].clue.t)];""")
    assert got == [[0, 1, 2], 4, 4, True]


def test_k3_a_wrong_pipe_is_caught_and_the_same_pipes_start_again(page):
    got = rules(page, """play(enter(newGame(5), 1)); window.HOLD = true; const f = P.forks[0], rights = P.forks.map(q => q.right), out = [];
      for (const k of [0, 1, 2].filter(q => q !== f.right)) {
        const x = f.x[k], n = game.caught; for (let i = 0; i < 900 && game.caught === n; i++) press(Math.abs(game.x - x) > 0.4 && game.z > f.zw ? [x, f.zw + 1.2] : [x, game.z + (game.gate ? 3 : -3)]);
        out.push(game.dead && game.dead.why, note.big); for (let i = 0; i < 130; i++) press(null);
        out.push(game.place, game.z > -3.1, !game.gate && !game.guard, P.forks.map(q => q.right).join() === rights.join());
      } return out;""")
    assert got == ["vartija", "Vartija nappasi!", 1, True, True, True] * 2


def test_k5_lava_and_a_sinking_stone_send_back_to_the_start_of_the_cave(page):
    got = rules(page, """const g = at(2, { x: 5, z: -10, y: 2, ground: false }); run(g, 90); const burnt = g.dead && g.dead.why; run(g, 130);
      const back = [g.place, g.y, g.z]; const s = P.route.find(q => q.sink), h = at(2, {}); const t = P.route.find(q => q.sink); Object.assign(h, { x: t.x, z: t.z, y: t.y1 });
      run(h, 20); const stood = !h.dead; run(h, 240); return [burnt, back, stood, h.caught];""")
    assert got == ["laava", [2, 2, 0], True, 1]


def test_k6_the_red_door_needs_the_key_from_one_cabinet(page):
    got = rules(page, """const keys = new Set(); for (let s = 1; s < 40; s++) keys.add(buildPlace(3, s).key);
      const g = at(3, {}); g.guard = null; const go = id => { const u = P.uses.find(q => q.id === id), c = u.id === 'ovi' ? [0, -23.2] : [u.x + (u.x < 0 ? 0.6 : -0.6), u.z]; Object.assign(g, { x: c[0], y: u.y, z: c[1] }); run(g, 2); run(g, 2, 0, 0, false, true); run(g, 1); };
      go('ovi'); const locked = !g.opened.ovi, found = []; for (let i = 0; i < 4; i++) { const had = g.key; go('kaappi' + i); if (g.key && !had) found.push(i); }
      go('ovi'); return [[...keys].sort(), locked, found.join() === String(P.key), !!g.opened.ovi];""")
    assert got == [[1, 2, 3], True, True, True]


def test_k7_the_guard_sees_ahead_but_not_behind_him_or_through_a_crate(page):
    got = rules(page, """const sees = (gx, gz, a, x, z) => { const g = at(3, { x, z }); Object.assign(g.guard, { x: gx, z: gz, a }); gather(x, z); return guardSees(g); };
      const g = at(3, { x: 0, z: -7.5 }); let f = 0; Object.assign(g.guard, { x: -6, z: -8, a: Math.PI / 2, at: 1 }); for (; f < 600 && !g.dead; f++) step(g, 0, 0, false, false, STEP);
      return [sees(-6, -8, Math.PI / 2, 0, -8), sees(-6, -8, -Math.PI / 2, 0, -8), sees(0, -16, 0, 0, -9.5), g.dead && g.dead.why];""")
    assert got == [True, False, False, "vartija"]


def test_k8_standing_still_in_the_last_run_is_caught(page):
    assert rules(page, "const g = at(4, {}); run(g, 60 * 5); return g.dead && g.dead.why || g.caught") in ("vartija", 1)


def test_k9_a_reload_goes_on_in_the_same_place_with_the_same_time_and_pipes(site, context):
    page = open_game(site, context)
    page.tap("#alusta")
    before = rules(page, "playTo(1, 30); keep(); return [game.t, P.forks.map(f => f.right)]")
    page.reload()
    page.wait_for_function("G3D.ready")
    assert page.inner_text("#jatka") == "Jatka: Putket"
    page.tap("#jatka")
    after = page.evaluate("[game.t, P.forks.map(f => f.right), game.place]")
    assert after[0] == pytest.approx(before[0], abs=0.5) and after[1:] == [before[1], 1]
    # Practice of a reached place never touches the game under way.
    page.tap("#tauko")
    page.tap("#paikat button:nth-child(1)")
    page.wait_for_function("game.t > 0.2")
    assert page.evaluate("game.place") == 0 and stored(page, "pako")["place"] == 1
    page.tap("#tauko")
    assert page.inner_text("#jatka") == "Jatka: Putket"
    page.tap("#alusta")
    assert page.is_visible("#menu")   # asks before the old game is dropped
    page.tap("#alusta")
    assert page.evaluate("[mode, game.place]") == ["play", 0]
    assert page.errors == []


@pytest.mark.parametrize("saved", ["null", "{}", "[1]", '{"seed":"x","t":-1}', "{broken", '{"seed":3,"t":5,"caught":0,"max":99,"place":99}'])
def test_k9_a_broken_save_does_not_stop_the_game(site, context, saved):
    page = open_game(site, context, saved={"pako": saved, "paras-aika": saved, "pisimmalla": saved})
    page.tap("#alusta")
    if page.is_visible("#menu"):
        page.tap("#alusta")
    page.wait_for_function("game.t > 0.1")
    assert page.errors == []


@pytest.mark.parametrize("size", [(360, 740), (360, 640), (740, 360)])
def test_k10_the_thumbs_run_look_jump_and_open_on_each_screen(site, context, size):
    page = open_game(site, context, *size)
    w, h = size
    page.tap("#alusta")
    page.evaluate(FINGER, ["pointerdown", 1, 80, h - 140])
    page.evaluate(FINGER, ["pointermove", 1, 80, h - 200])
    page.wait_for_function("Math.hypot(game.vx, game.vz) > 5")
    page.evaluate(FINGER, ["pointerdown", 2, w - 80, 150])
    page.evaluate(FINGER, ["pointermove", 2, w - 180, 150])
    assert page.evaluate("game.yaw") > 0.4
    page.evaluate(FINGER, ["pointerup", 2, w - 180, 150])
    b = page.evaluate("jumpBtn()")
    page.evaluate(FINGER, ["pointerdown", 3, b["x"], b["y"]])
    page.wait_for_function("game.y > 0.8")
    page.evaluate(FINGER, ["pointerup", 3, b["x"], b["y"]])
    page.evaluate(FINGER, ["pointerup", 1, 80, h - 200])
    # The action button shows beside a stall, apart from Hyppy, and opens it.
    page.wait_for_function("game.ground")
    page.evaluate("() => { const u = P.uses.find(q => q.id === 'koppi' + P.hatch); Object.assign(game, { x: 8.3, y: 0, z: u.z, vx: 0, vz: 0 }); }")
    page.wait_for_function("game.near && game.near.id === 'koppi' + P.hatch")
    b, u = page.evaluate("[jumpBtn(), useBtn()]")
    assert ((b["x"] - u["x"]) ** 2 + (b["y"] - u["y"]) ** 2) ** 0.5 > b["r"] + u["r"]
    page.evaluate(FINGER, ["pointerdown", 4, u["x"], u["y"]])
    page.evaluate(FINGER, ["pointerup", 4, u["x"], u["y"]])
    page.wait_for_function("game.opened['koppi' + P.hatch] !== undefined")
    t = page.evaluate("game.t")
    turn(page, {"width": h, "height": w})   # the round goes on
    page.wait_for_function("t => mode === 'play' && game.t > t + 0.2", arg=t)
    assert page.evaluate("game.opened['koppi' + P.hatch] !== undefined")
    assert page.errors == []


def test_messages_on_screen_are_words(page):
    """An event's name is a string, and strings have a method called big."""
    assert rules(page, "play(enter(newGame(3), 2)); window.HOLD = true; note = null; press(null, true); return [game.vy > 0, note]") == [True, None]


def test_k8_no_jump_or_slow_walk_falls_between_the_stairs_and_the_grass(page):
    got = rules(page, """const fell = []; const go = (name, z, y, iz, jump) => { const g = at(4, { z, y, vz: jump ? -RUN : 0 }); g.guard = null;
        for (let i = 0; i < 1500 && !g.dead && !g.won; i++) step(g, 0, iz, jump, false, STEP); if (!g.won) fell.push(name); };
      go('jump', -80.44, 2, -1, true); go('slow walk', -76, 0.4, -0.2, false);
      for (let i = 0; i <= 400; i++) { const z = -76.1 - i * 0.02; go('jump ' + z.toFixed(2), z, 0.4 * (1 + clamp(Math.floor((-76.025 - z) / 0.9), 0, 8)), -1, true); }
      return fell;""")
    assert got == []


def test_the_first_pipe_room_says_what_to_do_beside_the_clue(page):
    got = rules(page, """play(enter(newGame(3), 1)); window.HOLD = true; const f = P.forks, out = [];
      for (let i = 0; i < 5; i++) press(null); out.push(note.big.includes(f[0].clue.t), note.small === P.goal);
      Object.assign(game, { x: 0, z: f[1].z0 - 1 }); for (let i = 0; i < 5; i++) press(null); out.push(note.big.includes(f[1].clue.t), note.small);
      return out;""")
    assert got == [True, True, True, "Lukee seinässä"]


def test_visibility_pipe_clue_and_clock(site, context):
    page = open_game(site, context, 740, 360)
    assert page.evaluate("""() => {
      enter(game,1); game.fork=0; note=null;
      const labels={}; cx.fillText=(t,x,y)=>labels[t]=[x,y]; drawHUD(game);
      const [x,y]=labels['”Seuraa tuulta”'];
      const clock=labels[clockOf(game.t)][0];
      tell(P.forks[1].clue.t, 'Lukee seinässä'); drawHUD(game);
      return [Math.abs(clock-W/2)>140, y>55 && x===W/2,
              labels[note.big][1]>55 && labels[note.small][1]>labels[note.big][1]+20];
    }""") == [True, True, True]
