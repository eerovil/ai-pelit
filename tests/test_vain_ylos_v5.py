"""Vain ylös v2 (#701, #704): climb floating Finnish odds and ends from a cottage yard to space.

The rules (world.js is plain functions) are tested in the page on climbs of their own, the rest by
playing. Case numbers (C1...) are the acceptance cases on the issue."""
import json
import shutil

import pytest

from conftest import ROOT, turn

pytestmark = pytest.mark.alone
URL = "games/vain-ylos/v5/"
KEY = "ai-pelit:vain-ylos:"
FINGER = """([t, id, x, y]) => document.getElementById('c').dispatchEvent(new PointerEvent(t,
  { pointerId: id, clientX: x, clientY: y, bubbles: true, pointerType: 'touch' }))"""
# A climber on thing i (its middle), and one that plays a step from thing c to thing n: along c to
# its end, then a jump at the first half metre of n, holding the stick and the button like a finger.
BOT = r"""
const pts = o => (o.rest ? [[0, 0, -o.r], [0, 0, -o.r + 2]] : walkOf(o.kind)).map(p => { const [x, z] = spin(o.a, p[0], p[2]); return [o.x + x, o.y + p[1], o.z + z]; });
const at = (o, x, y, z) => Object.assign(newGame(), { x, y, z, from: y, ground: false, air: 1 });
const onThing = (i, t) => { const o = WORLD.route[i]; const g = newGame(); g.t = t || 0; placeThing(o, g.t); const s = o.sol[0], [x, z] = spin(o.a, s.x, s.z); Object.assign(g, { x: o.x + x, y: o.y + s.top + 0.05, z: o.z + z, ground: false, air: 1 }); g.from = g.y; return g; };
const run = (g, n, ix, iz, jump) => { for (let i = 0; i < n; i++) step(g, ix || 0, iz || 0, !!jump, STEP); return g; };
function hop(c, n, t0) {
  placeThing(c, t0); let w = pts(c), k = 1, go = !!c.rest;
  const s = c.rest ? [c.x, c.y, c.z] : w[0].map((v, i) => v * 0.85 + w[1][i] * 0.15), g = at(c, s[0], w[0][1] + 0.1, s[2]); g.t = t0;
  for (let f = 0; f < 900; f++) {
    placeThing(c, g.t); placeThing(n, g.t); w = pts(c); const nw = pts(n);
    if (g.on === n.id || (n.bounce && g.fx.includes('bounce') && nearest(n, n.sol[0], g.x, g.z).d < 0.5 && Math.abs(g.y - n.hi) < 1)) return true;
    g.fx.length = 0;
    const L = Math.hypot(nw[1][0] - nw[0][0], nw[1][2] - nw[0][2]), q = Math.min(0.5, L / 2) / L, T = [0, 1, 2].map(i => i === 1 ? nw[0][1] : nw[0][i] + (nw[1][i] - nw[0][i]) * q);
    const on = g.on === c.id && g.ground; let to = T, jump = false;
    if (!go) {
      while (k < w.length - 1 && Math.hypot(g.x - w[k][0], g.z - w[k][2]) < 0.45 && Math.abs(g.y - w[k][1]) < 0.4) k++;
      to = w[k]; const d = Math.hypot(g.x - to[0], g.z - to[2]);
      if (k === w.length - 1 && d < 0.4 && Math.abs(g.y - to[1]) < 0.5) { to = null; if (c.bounce || (T[1] - g.y < 2 && Math.hypot(T[0] - g.x, T[2] - g.z) < 4.2)) go = true; }
      else if (to[1] > g.y + STEP_UP && d < 1.6) jump = !on || !g.held;
    } else jump = on ? !g.held && Math.hypot(T[0] - g.x, T[2] - g.z) < (c.rest ? 2 : 9) : true;
    let ix = 0, iz = 0; if (to) { ix = to[0] - g.x; iz = to[2] - g.z; const l = Math.hypot(ix, iz) || 1, m = Math.min(1, l / 0.6) / l; ix *= m; iz *= m; }
    step(g, ix, iz, jump, STEP);
    if (g.y < c.lo - 4) return false;
  }
  return false;
}
"""


def open_game(site, context, width=360, height=740, saved=None, relay=None):
    if not (site.games / "vain-ylos").exists():
        shutil.copytree(ROOT / "games" / "vain-ylos", site.games / "vain-ylos")
        site.build()
    page = context.new_page()
    page.set_viewport_size({"width": width, "height": height})
    page.errors = []
    page.on("pageerror", lambda e: page.errors.append(str(e)))
    # back.js's full screen comes some time after the tap and its resize lifts the fingers.
    page.add_init_script("Element.prototype.requestFullscreen = () => Promise.resolve()")
    if saved:
        page.add_init_script("if (!sessionStorage.x) { sessionStorage.x = 1; for (const [k, v] of Object.entries(%s)) localStorage.setItem('%s' + k, v); }" % (json.dumps(saved), KEY))
    if relay:
        relay.attach(page)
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


def put(page, i):
    """Puts the player of the climb on screen on the route's thing i."""
    page.evaluate("i => {" + BOT + "const g = onThing(i, game.t); for (const k of ['x', 'y', 'z', 'from']) game[k] = g[k]; Object.assign(game, { ground: false, vx: 0, vy: 0, vz: 0, stun: 0 }); }", i)
    page.wait_for_function("i => game.on === i && game.ground", arg=i)


def stored(page, k="kiipeily"):
    return page.evaluate("k => JSON.parse(localStorage.getItem(k))", KEY + k)


def test_c1_the_climb_starts_in_the_yard_and_the_clock_runs_only_while_playing(page):
    assert page.is_visible("#menu") and not page.is_visible("#jatka")
    page.tap("#alusta")
    page.wait_for_function("game.t > 0.4")
    assert page.evaluate("[mode, game.y, game.ground]") == ["play", 0, True]
    page.tap("#tauko")
    t = page.evaluate("game.t")
    page.wait_for_timeout(300)
    assert page.evaluate("[mode, game.t]") == ["menu", t]


def test_c2_the_left_thumb_runs_by_the_view_the_right_one_looks_and_hyppy_jumps(page):
    page.tap("#alusta")
    yaw = page.evaluate("game.yaw")
    page.evaluate(FINGER, ["pointerdown", 1, 80, 500])
    page.evaluate(FINGER, ["pointermove", 1, 80, 440])
    page.wait_for_function("Math.hypot(game.vx, game.vz) > 5")
    ahead = page.evaluate("-game.vx * Math.sin(game.yaw) - game.vz * Math.cos(game.yaw)")
    assert ahead > 4.9
    page.evaluate(FINGER, ["pointerdown", 2, 260, 300])
    page.evaluate(FINGER, ["pointermove", 2, 160, 300])
    assert page.evaluate("game.yaw") > yaw + 0.4
    page.evaluate(FINGER, ["pointerup", 2, 160, 300])
    b = page.evaluate("jumpBtn()")
    page.evaluate(FINGER, ["pointerdown", 3, b["x"], b["y"]])
    page.wait_for_function("game.y > 0.8")
    assert page.evaluate("stick !== null")
    page.evaluate(FINGER, ["pointerup", 3, b["x"], b["y"]])
    page.evaluate(FINGER, ["pointerup", 1, 80, 440])
    page.wait_for_function("game.ground && Math.hypot(game.vx, game.vz) < 0.1")


def test_c3_an_edge_just_missed_pulls_one_up_only_when_steered_at(page):
    got = rules(page, """const o = WORLD.route[0], s = o.sol[0], top = o.y + s.top;   // the wood pile, from its near end
      const from = (under, ix) => { const [x, z] = spin(o.a, 0, -s.d - 0.45), g = at(o, o.x + x, top - under, o.z + z); return run(g, 30, o.sin * ix, o.cos * ix).on === o.id; };
      return [from(0.8, 1), from(0.8, 0), from(0.8, -1), from(CLIMB + 0.2, 1)];""")
    assert got == [True, False, False, False]


def test_c3_a_late_press_after_the_edge_and_an_early_one_before_landing_still_jump(page):
    got = rules(page, """const a = Object.assign(newGame(), { y: 5, from: 5, ground: true }); run(a, 4); const late = run(a, 1, 0, 0, true).vy > 7;
      const b = Object.assign(newGame(), { y: 5, from: 5, ground: true }); run(b, 15); const tooLate = run(b, 1, 0, 0, true).vy > 0;
      const d = Object.assign(newGame(), { y: 0.3, from: 0.3, ground: false, air: 1, vy: -4 }); run(d, 12, 0, 0, true); return [late, tooLate, d.y > 0.2 && d.vy > 0];""")
    assert got == [True, False, True]


# Plays the whole climb on screen's own controls, step by step: the left thumb and Hyppy only.
WHOLE = r"""
  window.HOLD = true;
  
  let cur = -9, k = 1, go = false, sticks = [], jumps = [], f = 0, wrong = 0;
  for (; f < 60 * 300 && mode === 'play'; f++) {
    const g = game, c = g.step >= 0 ? WORLD.route[g.step] : null, n = WORLD.route[g.step + 1]; if (!n) { tick(); continue; }
    if (cur !== g.step) { cur = g.step; k = 1; go = !c || !!c.rest; }
    if (n.m) placeThing(n, g.t);
    const nw = pts(n), L = Math.hypot(nw[1][0] - nw[0][0], nw[1][2] - nw[0][2]), q = Math.min(0.5, L / 2) / L, T = [0, 1, 2].map(i => i === 1 ? nw[0][1] : nw[0][i] + (nw[1][i] - nw[0][i]) * q), on = c ? g.on === c.id && g.ground : g.ground;
    let to = T, jump = false;
    if (!go) {
      const w = pts(c);
      while (k < w.length - 1 && Math.hypot(g.x - w[k][0], g.z - w[k][2]) < 0.45 && Math.abs(g.y - w[k][1]) < 0.4) k++;
      to = w[k]; const d = Math.hypot(g.x - to[0], g.z - to[2]);
      if (k === w.length - 1 && d < 0.4 && Math.abs(g.y - to[1]) < 0.5) { to = null; if (c.bounce || (T[1] - g.y < 2 && Math.hypot(T[0] - g.x, T[2] - g.z) < 4.2)) go = true; } else if (to[1] > g.y + STEP_UP && d < 1.6) jump = !on || !g.held;
    } else jump = on ? !g.held && Math.hypot(T[0] - g.x, T[2] - g.z) < (c && !c.rest ? 9 : c ? 2 : 3.2) : true;
    let ix = 0, iz = 0; if (to) { ix = to[0] - g.x; iz = to[2] - g.z; const l = Math.hypot(ix, iz) || 1, m = Math.min(1, l / 0.6) / l; ix *= m; iz *= m; }
    const cy = Math.cos(g.yaw + drift), sn = Math.sin(g.yaw + drift), sx = cy * ix - sn * iz, sy = sn * ix + cy * iz;
    if (Math.hypot(sx, sy) > 0.5) sticks.push(Math.abs(Math.atan2(sx, -sy)));
    if (jump && jumpPtr === null && go && on) { const a = aimOf(n), p = Math.abs(wrap(Math.atan2(g.x - a[0], g.z - a[2]) - g.yaw)); jumps.push([p, g.step, c ? c.kind : 'yard', Math.hypot(a[0] - g.x, a[2] - g.z)]); }
    stick = { id: 1, x0: 80, y0: 500, x: 80 + sx * 50, y: 500 + sy * 50 }; jumpPtr = jump ? 3 : null;
    const yaw0 = g.yaw; tick();   // the view turns only towards the way one runs
    const turned = wrap(game.yaw - yaw0), way = wrap(Math.atan2(-game.vx, -game.vz) - yaw0); if (turned && (turned * way < 0 || Math.hypot(game.vx, game.vz) < 2)) wrong++;
  }
  const s = sticks.sort((a, b) => a - b), deg = q => +(s[Math.floor(s.length * q)] * 57.3).toFixed(0);
  return { mode, step: game.step, t: +game.t.toFixed(0), falls: game.falls, stick: [deg(0.5), deg(0.75), deg(0.9), deg(0.99)], jumps: jumps.length, wrong, off: jumps.filter(j => j[0] > 0.3).map(j => [j[1], j[2], +(j[0] * 57.3).toFixed(0), +j[3].toFixed(1)].join(' ')) };
"""


def test_c11_the_whole_climb_needs_no_turning_of_the_view(page):
    page.tap("#alusta")
    got = rules(page, WHOLE)
    assert got["mode"] == "end" and got["falls"] <= 3, got
    assert got["wrong"] == 0 and got["jumps"] > 100, got


def test_c11_only_a_looking_thumb_stops_the_view_a_thumb_on_hyppy_does_not(page):
    page.tap("#alusta")
    page.evaluate("game.yaw = wrap(game.yaw + 1.5)")
    b = page.evaluate("jumpBtn()")
    page.evaluate(FINGER, ["pointerdown", 1, 80, 500])
    page.evaluate(FINGER, ["pointerdown", 2, 260, 300])
    page.evaluate(FINGER, ["pointermove", 2, 262, 300])
    held = page.evaluate("[game.yaw, game.t]")
    page.wait_for_function("t => game.t > t + 0.5", arg=held[1])
    assert page.evaluate("game.yaw") == held[0]
    page.evaluate(FINGER, ["pointerup", 2, 262, 300])
    page.evaluate(FINGER, ["pointerdown", 3, b["x"], b["y"]])   # Hyppy stays down
    page.evaluate(FINGER, ["pointermove", 1, 40, 470])
    page.wait_for_function("y => Math.abs(wrap(game.yaw - y)) > 0.5", arg=held[0])
    # A thumb that slides from Hyppy looks.
    page.evaluate(FINGER, ["pointermove", 3, b["x"] - 60, b["y"]])
    assert page.evaluate("looking()")


def test_c11_running_somewhere_else_for_a_while_turns_the_view_but_not_the_runner(page):
    page.tap("#alusta")
    off = page.evaluate("""() => { window.HOLD = true; const a = game.yaw + Math.PI * 0.8, out = [];
      stick = { id: 1, x0: 0, y0: 0, x: -Math.sin(a - game.yaw) * 50, y: -Math.cos(a - game.yaw) * 50 };   // held still all the time
      for (let i = 0; i < 150; i++) { tick(); out.push([Math.abs(wrap(a - game.yaw)), Math.abs(wrap(a - Math.atan2(-game.vx, -game.vz)))]); }
      return [out[25][0], out[149][0], Math.max(...out.slice(20).map(o => o[1]))]; }""")
    assert off[0] > 2 and off[1] < 0.2 and off[2] < 0.01


def test_c13_landing_on_a_thing_never_turns_the_view_to_the_next_one(page):
    page.tap("#alusta")
    bad = rules(page, """window.HOLD = true; const bad = [];
      for (const o of WORLD.route.slice(0, -1)) for (const side of [-1, 1]) {
        const s = o.sol[0], [x, z] = spin(o.a, s.x, s.z), n = aimOf(WORLD.route[o.step + 1]); stick = null; tick();
        const yaw = wrap(Math.atan2(o.x + x - n[0], o.z + z - n[2]) + side * 0.8);
        Object.assign(game, { x: o.x + x, y: o.y + s.top + 0.8, z: o.z + z, from: o.y + s.top + 0.8, vx: 0, vy: 0, vz: 0, ground: false, air: 1, stun: 0, calm: 0, climbT: 0, yaw }); rested = 9;
        for (let f = 0; f < 120; f++) { tick(); if (game.yaw !== yaw) { bad.push([o.step, o.kind]); break; } }
      } return bad;""")
    assert bad == []


def test_c13_a_thumb_held_still_keeps_the_runners_way_while_the_view_comes_round(page):
    page.tap("#alusta")
    got = rules(page, """window.HOLD = true; const out = [], hold = a => { stick = { id: 1, x0: 0, y0: 0, x: -Math.sin(a) * 50, y: -Math.cos(a) * 50 }; }, ticks = n => { for (let i = 0; i < n; i++) tick(); };
      const heading = () => Math.atan2(-game.vx, -game.vz);
      Object.assign(game, { x: 13, z: -8 }); const from = game.yaw, way = wrap(from - 0.9); rested = 9; hold(-0.9); ticks(12);
      out.push(Math.abs(wrap(heading() - way))); ticks(90);
      out.push(Math.abs(wrap(heading() - way)), Math.abs(wrap(game.yaw - way)));   // the same way, seen from behind
      hold(-0.84); ticks(3); out.push(Math.abs(wrap(heading() - way)));            // a trembling thumb
      for (let a = 0.8; a >= 0; a -= 0.1) { hold(-a); tick(); } ticks(6); out.push(Math.abs(wrap(heading() - way)), Math.abs(drift));   // up again: straight on
      // Held till the view has come round, then lifted and put back on the same spot: by the view as it is now.
      stick = null; tick(); Object.assign(game, { x: 13, z: -8 }); hold(-0.9); ticks(90); out.push(Math.abs(drift));
      stick = null; tick(); out.push(Math.abs(drift)); const now = wrap(game.yaw - 0.9); hold(-0.9); ticks(12); out.push(Math.abs(wrap(heading() - now))); return out;""")
    assert got[0] < 0.02 and got[1] < 0.02 and got[2] < 0.1 and got[3] < 0.1, got
    assert got[4] < 0.3 and got[5] < 0.2, got
    assert got[6] > 0.7 and got[7] == 0 and got[8] < 0.05, got


def test_c12_a_pull_up_takes_its_time_and_a_held_thumb_does_not_run_off_the_far_edge(page):
    got = rules(page, """const o = WORLD.route[0], s = o.sol[0], top = o.y + s.top, [x, z] = spin(o.a, -s.w - 0.45, 0);   // over its narrow side
      const [dx, dz] = spin(o.a, 1, 0), g = at(o, o.x + x, top - 0.8, o.z + z); let n = 0, spot = null, still = true;
      while (g.on !== o.id && n++ < 30) step(g, dx, dz, false, STEP);
      spot = [g.x, g.z]; let pull = 0; while (g.climbT > 0 && pull < 200) { step(g, dx, dz, false, STEP); pull++; still = still && g.x === spot[0] && g.z === spot[1]; }
      const early = run(g, 6, dx, dz), slow = Math.hypot(early.vx, early.vz); run(g, 50, dx, dz); const held = g.on === o.id;
      const j = Object.assign({}, g, { fx: [], held: false }); run(j, 3, dx, dz, true);   // a jump leaves at once
      return [pull * STEP, still, slow < RUN * 0.5, held, j.vy > 5];""")
    assert 0.6 < got[0] < 0.9
    assert got[1:] == [True, True, True, True]


def test_c3_running_down_a_stepped_roof_keeps_the_feet_on_it_so_a_jump_still_works(page):
    got = rules(page, """const o = WORLD.route.find(o => o.kind === 'huussi'), w = pts(o), top = w[2], g = at(o, top[0], top[1] + 0.05, top[2]);
      run(g, 5); let air = 0, n = 0;
      while (g.y > w[5][1] + 0.01 && n++ < 90) { step(g, o.sin, o.cos, false, STEP); air += !g.ground; }
      step(g, o.sin, o.cos, true, STEP); return [air, g.vy > 5];""")
    assert got == [0, True]


def test_c4_every_step_of_the_route_can_be_made_from_the_yard_to_the_top(page):
    bad = rules(page, """const R = WORLD.route, bad = []; const y = newGame(); let on = false;
      for (let f = 0; f < 300 && !on; f++) { const d = Math.hypot(R[0].x - y.x, R[0].z - y.z); step(y, R[0].sin, R[0].cos, d < 3.4, STEP); on = y.on === 0; }
      if (!on) bad.push('yard');
      for (let i = 0; i < R.length - 1; i++) for (const t of [0, 2.3, 4.6, 6.9]) if (!hop(R[i], R[i + 1], t)) bad.push([i, R[i].kind, R[i + 1].kind, t]);
      return bad;""")
    assert bad == []
    names = page.evaluate("WORLD.rests.map(r => r.name)")
    assert names == ["Mökkipiha", "Maatila", "Metsäjärvi", "Kaupunki", "Kahvipöytä", "Avaruus", "Taivassauna"]
    # What the owner picked is on the way.
    kinds = page.evaluate("WORLD.things.map(o => o.kind)")
    assert {"sauna", "vene", "traktori", "tukki", "bussi", "kuppi", "hirvi", "pilvi", "mokki"} <= set(kinds)


def test_c5_a_step_off_falls_onto_something_real_and_mostly_stays_on_the_stretch(page):
    falls = rules(page, """const out = [];
      STRETCHES.forEach((st, n) => { for (let j = 0; j < st.list.length; j++) for (let k = 0; k < 12; k++) {
        const g = run(onThing(st.from + j), 30), a = k / 12 * TAU, y0 = g.y; let f = 0;
        while (f++ < 1500 && (g.on === st.from + j || !g.ground)) step(g, Math.sin(a), Math.cos(a), false, STEP);
        out.push([n, y0 - g.y, g.ground, g.y >= st.y - 1, Math.hypot(g.x, g.z) < WORLD_R]);
      } }); return out;""")
    assert all(ground and inside for _, _, ground, _, inside in falls)
    for n in range(6):
        mine = [f for f in falls if f[0] == n]
        assert sum(f[3] for f in mine) / len(mine) > 0.6, n
    assert sum(f[3] for f in falls) / len(falls) > 0.75
    assert max(f[1] for f in falls) > 60   # and some falls are real ones


def test_c6_a_long_fall_costs_only_the_height_and_says_how_much(page):
    page.tap("#alusta")
    put(page, 13)
    best = page.evaluate("game.best")
    page.evaluate("Object.assign(game, { x: 60, z: 60, y: 40, from: 40, ground: false })")
    page.wait_for_function("game.falls === 1 && note")
    assert page.evaluate("[game.y, mode, note.big]") == [0, "play", "−40 m"]
    assert page.evaluate("game.best") == best > 5
    page.wait_for_function("game.stun === 0")   # and one gets up by oneself


def test_c7_leaving_keeps_the_spot_and_a_fall_goes_on(page):
    page.tap("#alusta")
    put(page, 40)
    was = page.evaluate("[game.x, game.y, game.z]")
    page.reload()
    page.wait_for_function("typeof mode !== 'undefined' && G3D.ready")
    assert page.inner_text("#jatka") == f"Jatka ({round(was[1])} m)"
    page.tap("#jatka")
    page.wait_for_function("game.ground")
    assert page.evaluate("[game.x, game.y, game.z]") == pytest.approx(was, abs=0.05)
    page.evaluate("Object.assign(game, { x: 70, z: -60, y: 90, from: 90, ground: false, vy: 0 })")
    page.wait_for_function("game.y < 84")
    page.reload()
    page.wait_for_function("typeof mode !== 'undefined' && G3D.ready")
    y, vy, start = page.evaluate("[game.y, game.vy, game.from]")
    assert 0 < y < 84 and vy < -5 and start == 90
    page.tap("#jatka")
    page.wait_for_function("game.falls === 1")
    assert page.evaluate("[game.y, Math.round(game.lost)]") == [0, 90]


def test_c8_the_top_shows_the_time_and_keeps_the_best(page):
    page.tap("#alusta")
    page.evaluate("game.t = 700; game.falls = 3; game.worst = 41.2")
    put(page, page.evaluate("WORLD.route.length - 1"))
    page.wait_for_selector("#end:not([hidden])")
    assert "11:40" in page.inner_text("#endNote") and "uusi ennätys" in page.inner_text("#endNote")
    assert page.inner_text("#endFalls") == "Putosit 3 kertaa, pisimmillään 41 m."
    assert stored(page, "paras-aika") == pytest.approx(700, abs=2)
    page.tap("#jaa")   # one may stay up there; the end comes only once
    page.wait_for_timeout(200)
    assert page.evaluate("mode") == "play"
    page.reload()
    page.wait_for_function("typeof mode !== 'undefined' && G3D.ready")
    page.tap("#jatka")
    page.wait_for_function("game.ground")
    assert page.evaluate("mode") == "play"
    page.tap("#tauko")
    assert "Paras aika 11:4" in page.inner_text("#best")
    page.tap("#alusta")
    page.tap("#alusta")
    assert page.evaluate("[mode, game.y, game.won, game.falls]") == ["play", 0, 0, 0]
    # A slower climb leaves the record alone.
    page.evaluate("game.t = 900")
    put(page, page.evaluate("WORLD.route.length - 1"))
    page.wait_for_selector("#end:not([hidden])")
    assert stored(page, "paras-aika") < 703 and "paras 11:4" in page.inner_text("#endNote")


def test_c9_a_new_start_asks_once_more_and_the_records_stay(page):
    page.tap("#alusta")
    put(page, 20)
    page.tap("#tauko")
    y = page.evaluate("game.y")
    best = stored(page, "paras-korkeus")
    page.tap("#alusta")
    assert page.evaluate("[mode, game.y]") == ["menu", y] and "Varmasti?" in page.inner_text("#alusta")
    page.tap("#alusta")
    assert page.evaluate("[mode, game.y]") == ["play", 0]
    assert stored(page, "paras-korkeus") == best > 10


def test_c10_moving_things_carry_and_bouncy_ones_throw(page):
    got = rules(page, """const out = [];
      for (const o of WORLD.route) if (o.m) { const g = run(onThing(o.step), 20), dx = g.x - o.x, dz = g.z - o.z, x0 = o.x, y0 = o.y, z0 = o.z; let far = 0;
        for (let i = 0; i < 400; i++) { step(g, 0, 0, false, STEP); far = Math.max(far, Math.hypot(o.x - x0, o.y - y0, o.z - z0)); }
        out.push(g.on === o.id && Math.hypot(g.x - o.x - dx, g.z - o.z - dz) < 0.05 && far > 0.8); }
      const up = WORLD.route.filter(o => o.bounce).map(o => { const g = onThing(o.step), y = g.y; g.y += 0.5; let top = 0; for (let i = 0; i < 90; i++) { step(g, 0, 0, false, STEP); top = Math.max(top, g.y - y); } return top; });
      return [out, up];""")
    assert len(got[0]) >= 10 and all(got[0])
    assert len(got[1]) >= 5 and all(3.3 < h < 4.5 for h in got[1]), got[1]


def test_c10_a_jump_off_a_bouncy_thing_one_climbed_onto_throws_too(page):
    got = rules(page, """return ['trampoliini', 'sieni'].map(kind => { const o = WORLD.things.find(o => o.kind === kind && o.step >= 0), s = o.sol[0], g = at(o, o.x, o.y + s.top + 0.01, o.z);
      run(g, 5); const stood = g.on === o.id && g.ground; run(g, 1, 0, 0, true); run(g, 1); return [stood, g.vy > JUMP_V + 2]; });""")
    assert got == [[True, True], [True, True]]


def test_p1_everything_fits_and_turning_the_phone_keeps_the_climb(page):
    fits = """s => [...document.querySelectorAll(s + ' button:not([hidden]), ' + s + ' h1, ' + s + ' p')].filter(e => e.offsetWidth).every(e => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight; })"""
    page.tap("#alusta")
    put(page, 5)
    for w, h in ((360, 640), (740, 360), (360, 740)):
        turn(page, {"width": w, "height": h})
        page.wait_for_function("([w, h]) => W === w && H === h", arg=[w, h])
        assert page.evaluate("[mode, game.on]") == ["play", 5]
        assert page.evaluate("(() => { const b = jumpBtn(); return b.x + b.r <= W && b.y + b.r <= H; })()")
        page.tap("#tauko")
        assert page.evaluate(fits, "#menu"), (w, h)
        page.tap("#jatka")
    put(page, page.evaluate("WORLD.route.length - 1"))
    page.wait_for_selector("#end:not([hidden])")
    for w, h in ((360, 640), (740, 360)):
        turn(page, {"width": w, "height": h})
        page.wait_for_function("([w, h]) => W === w && H === h", arg=[w, h])
        assert page.evaluate(fits, "#end"), (w, h)


@pytest.mark.parametrize("bad", ["{oops", "null", "7", '{"t":1}', '{"t":1,"x":null,"y":5}', '"x"'])
def test_f1_a_broken_save_starts_in_the_yard(site, context, bad):
    p = open_game(site, context, saved={"kiipeily": bad, "paras-korkeus": bad, "paras-aika": bad})
    assert not p.is_visible("#jatka")
    p.tap("#alusta")
    p.wait_for_function("game.t > 0.1")
    assert p.evaluate("game.y") == 0 and p.errors == []


def room(site, browser, count):
    from test_rooms_lib import Relay, make_room, join
    relay = Relay()
    def phone(name, path):
        ctx = browser.new_context(is_mobile=True, has_touch=True)
        ctx.add_init_script("localStorage.setItem('ai-pelit:_pelaaja:nimi', JSON.stringify('%s'))" % name)
        p = open_game(site, ctx, saved={"paras-korkeus": "88"}, relay=relay)
        assert p.locator("#multi").count()
        p.set_default_timeout(6000)
        p.evaluate("game = newGame(); game.t = 32; keep(); showMenu()")
        return p
    host, code = make_room(phone)
    pages = [host] + [join(phone, n, code) for n in ['Aino', 'Ilona', 'Heikki', 'Otto'][:count-1]]
    host.wait_for_function(f"AiPelitRooms.members.length === {count}")
    host.tap("#aipr-start")
    for p in pages:
        p.wait_for_function("mode === 'play' && game.t > 0")
        assert p.evaluate("game.y === 0 && game.t < 32 && $('tauko').hidden")
    return relay, pages


def summit(p):
    p.evaluate("() => {" + BOT + "game = onThing(WORLD.route.length - 1, game.t)}")


def close_room(pages):
    for p in pages:
        assert stored(p)["t"] == 32 and stored(p, "paras-korkeus") == 88
        assert stored(p, 'paras-aika') is None
        assert not p.errors
        p.context.close()


def test_room_summits_and_restart(site, browser):
    _, pages = room(site, browser, 2)
    h, g = pages
    g.evaluate("outfit = AiPelitOutfits.list().find(o => o.id !== outfit.id)")
    h.wait_for_function("climbRoom.friends()[0]?.fit === " + json.dumps(g.evaluate("outfit.id")))
    assert h.evaluate("climbRoom.friends()[0].fit !== outfit.id")
    assert h.evaluate("climbRoom.friends()[0].name") == "Aino"
    # Jump through a friend occupying the same point. Nobody is pushed or becomes a floor.
    x, z = h.evaluate("[game.x, game.z]")
    g.evaluate("([x,z]) => Object.assign(game,{x,z})", [x,z])
    button = g.evaluate("[jumpBtn().x, jumpBtn().y]")
    g.evaluate(FINGER, ["pointerdown", 7, *button])
    g.wait_for_function("game.y > 0")
    g.evaluate(FINGER, ["pointerup", 7, *button])
    g.wait_for_function("game.ground && game.y === 0")
    assert h.evaluate("[game.x, game.z]") == [x,z]
    moving = g.evaluate("WORLD.route.find(o => o.m).step")
    put(g, moving)
    g.evaluate("window.HOLD = true")
    t = h.evaluate("game.t")
    h.wait_for_function(f"game.t > {t} + 1")
    g.evaluate("window.HOLD = false")
    g.wait_for_function("Math.abs(game.t - climbRoom.clock()) < 0.15")
    assert g.evaluate("game.on") == moving
    h.evaluate("window.HOLD = true")
    g.evaluate("window.stallStart = AiPelitSulava.now()")
    g.wait_for_function("AiPelitSulava.now() - window.stallStart > 0.6")
    assert abs(g.evaluate("game.t") - h.evaluate("game.t")) < 0.25
    h.evaluate("window.HOLD = false")
    g.wait_for_function("Math.abs(game.t - climbRoom.clock()) < 0.15")
    assert g.evaluate("game.on") == moving
    h.wait_for_function("climbRoom.friends()[0]?.on === " + str(moving))
    g.reload()
    g.wait_for_function("mode === 'play' && game.on === " + str(moving))
    # Fly into the summit rim from just below it. Landing and grabbing happen in one step.
    assert g.evaluate("""() => {
      const o = WORLD.route.at(-1);
      Object.assign(game, { x: o.x, z: o.z - o.r - 0.45, y: TOP - 0.8,
          vx: 0, vy: 0, vz: 4, ground: false, on: -1, air: 1 });
      tick();
      // Rejoining can jump the platform clock forward without simulating any climb steps.
      const advance = tick;
      window.summitSteps = 0;
      tick = () => { advance(); window.summitSteps++; };
      return game.won > 0 && game.climbT === CLIMB_T;
    }""")
    h.wait_for_function("climbRoom.finished() === 1")
    g.wait_for_function("window.summitSteps * STEP > CLIMB_T + STEP")
    assert g.evaluate("mode === 'play' && game.climbT === 0 && game.y === TOP")
    h.wait_for_function("climbRoom.friends()[0]?.climbT === 0")
    assert h.evaluate("mode === 'play' && !game.won && climbRoom.celebrating()")
    g.reload()
    g.wait_for_function("mode === 'play' && game.won > 0")
    summit(h)
    for p in pages:
        p.wait_for_selector("#aipr-result:has-text('Kaikki perillä')")
    h.tap("#aipr-start")
    for p in pages:
        p.wait_for_function("mode === 'play' && game.t > 0 && !game.won && !game.y && !climbRoom.finished()")
    h.evaluate("AiPelitRooms.stopRound()")
    for p in pages:
        p.wait_for_selector("#aipr-result:has-text('lopet')")
    close_room(pages)


def test_room_away(site, browser):
    relay, pages = room(site, browser, 3)
    h, g, away = pages
    relay.drop(away)
    h.wait_for_function("AiPelitRooms.paused")
    t = h.evaluate("game.t")
    g.wait_for_function("AiPelitRooms.paused")
    assert h.evaluate("game.t") == t
    h.tap("#aipr-goOn")
    summit(h)
    summit(g)
    h.wait_for_selector("#aipr-result:has-text('Kaikki perillä')")
    relay.back(away)
    away.wait_for_selector("#aipr-result:has-text('Kaikki perillä')")
    close_room(pages)


def test_room_host_reload(site, browser):
    for count in (4, 5):
        _, pages = room(site, browser, count)
        pages[0].wait_for_function(f"climbRoom.friends().length === {count-1}")
        pages[0].reload()
        for p in pages:
            p.wait_for_selector("#aipr-start", state='attached')
            p.wait_for_function("mode === 'menu' && AiPelitRooms.inRoom")
        close_room(pages)


def test_room_guest_reconnects_before_host(site, browser):
    relay, pages = room(site, browser, 2)
    h, g = pages
    relay.drop(h)
    g.wait_for_function("AiPelitRooms.paused")
    relay.drop(g)
    g.wait_for_function("!AiPelitRooms.connected")
    relay.back(g)
    g.wait_for_function("AiPelitRooms.connected && AiPelitRooms.paused")
    relay.back(h)
    h.wait_for_function("!AiPelitRooms.paused")
    summit(h)
    g.wait_for_function("climbRoom.finished() === 1")
    summit(g)
    h.wait_for_selector("#aipr-result:has-text('Kaikki perillä')")
    close_room(pages)
