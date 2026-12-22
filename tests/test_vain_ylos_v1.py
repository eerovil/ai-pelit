"""Vain ylös v1 (#701): climb floating Finnish odds and ends from a cottage yard to space.

The rules (world.js is plain functions) are tested in the page on climbs of their own, the rest by
playing. Case numbers (C1...) are the acceptance cases on the issue."""
import json
import shutil

import pytest

from conftest import ROOT, turn

pytestmark = pytest.mark.alone
URL = "games/vain-ylos/v1/"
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


def open_game(site, context, width=360, height=740, saved=None):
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
    page.click("#alusta")
    page.wait_for_function("game.t > 0.4")
    assert page.evaluate("[mode, game.y, game.ground]") == ["play", 0, True]
    page.click("#tauko")
    t = page.evaluate("game.t")
    page.wait_for_timeout(300)
    assert page.evaluate("[mode, game.t]") == ["menu", t]


def test_c2_the_left_thumb_runs_by_the_view_the_right_one_looks_and_hyppy_jumps(page):
    page.click("#alusta")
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
    got = rules(page, """const o = WORLD.route.filter(q => q.kind === 'halot')[1], s = o.sol[0], top = o.y + s.top;   // a wood pile high up, from its near end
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
  
  let cur = -9, k = 1, go = false, sticks = [], jumps = [], f = 0, waits = 0, turned = 0;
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
    // Like a person: a jump only once the view shows where to, standing still until then.
    if (go && on && !(c && c.bounce)) { const e = Math.abs(wrap(Math.atan2(g.x - T[0], g.z - T[2]) - g.yaw)); if (e > 0.6 && Math.hypot(T[0] - g.x, T[2] - g.z) > 1.2) { to = null; jump = false; waits++; } else if (jump && g.vx * (T[0] - g.x) + g.vz * (T[2] - g.z) < 0) jump = false; }
    let ix = 0, iz = 0; if (to) { ix = to[0] - g.x; iz = to[2] - g.z; const l = Math.hypot(ix, iz) || 1, m = Math.min(1, l / 0.6) / l; ix *= m; iz *= m; }
    const cy = Math.cos(g.yaw), sn = Math.sin(g.yaw), sx = cy * ix - sn * iz, sy = sn * ix + cy * iz;
    if (Math.hypot(sx, sy) > 0.5) sticks.push(Math.abs(Math.atan2(sx, -sy)));
    if (jump && jumpPtr === null && go && on) { const a = aimOf(n), p = Math.abs(wrap(Math.atan2(g.x - a[0], g.z - a[2]) - g.yaw)); jumps.push([p, g.step, c ? c.kind : 'yard', Math.hypot(a[0] - g.x, a[2] - g.z)]); }
    stick = { id: 1, x0: 80, y0: 500, x: 80 + sx * 50, y: 500 + sy * 50 }; jumpPtr = jump ? 3 : null;
    const yaw0 = g.yaw; tick(); turned += Math.abs(wrap(game.yaw - yaw0));
  }
  const s = sticks.sort((a, b) => a - b), deg = q => +(s[Math.floor(s.length * q)] * 57.3).toFixed(0);
  return { turned, mode, step: game.step, t: +game.t.toFixed(0), falls: game.falls, stick: [deg(0.5), deg(0.75), deg(0.9), deg(0.99)], jumps: jumps.length, waits: waits / 60, off: jumps.filter(j => j[0] > 0.3).map(j => [j[1], j[2], +(j[0] * 57.3).toFixed(0), +j[3].toFixed(1)].join(' ')) };
"""


def test_c11_the_whole_climb_goes_one_way_and_the_view_never_turns(page):
    page.click("#alusta")
    got = rules(page, WHOLE)
    assert got["mode"] == "end" and got["falls"] == 0 and got["turned"] == 0, got
    # The next thing is ahead at nearly every jump (radians: 0.3).
    assert got["jumps"] > 100 and len(got["off"]) < got["jumps"] * 0.1 and got["waits"] < 5, got
    # Every thing is further the same way than the one before it, near the middle line.
    assert page.evaluate("WORLD.route.every((o, i, R) => (!i || aimOf(o)[2] < aimOf(R[i - 1])[2] - 1) && Math.abs(o.bx) < 4)")


def test_c11_after_a_fall_past_the_next_thing_the_view_turns_to_it_and_then_back(page):
    page.click("#alusta")
    got = rules(page, """window.HOLD = true; const land = WORLD.route.find(o => o.rest === 1), first = WORLD.route[land.step + 1], out = [];
      Object.assign(game, { x: 6, y: land.y + 9, z: first.z - 40, from: land.y + 9, ground: false, air: 1, vx: 0, vz: 0 });
      const go = (n, tx, tz) => { for (let i = 0; i < n; i++) { let ix = 0, iz = 0; if (tz !== undefined) { ix = tx - game.x; iz = tz - game.z; const l = Math.hypot(ix, iz); if (l < 0.5) break; ix /= l; iz /= l; }
        const cy = Math.cos(game.yaw), sn = Math.sin(game.yaw); stick = tz === undefined ? null : { id: 1, x0: 0, y0: 0, x: (cy * ix - sn * iz) * 50, y: (sn * ix + cy * iz) * 50 }; tick(); } };
      go(300); out.push(game.on === land.id, game.falls, Math.abs(wrap(Math.atan2(game.x - first.x, game.z - first.z) - game.yaw)));
      go(900, 6, first.z + 7); go(120, 0, first.z + 3.5); out.push(Math.abs(game.yaw)); return out;""")
    assert got[:2] == [True, 1] and got[2] < 0.1 and got[3] < 0.3, got


def test_c11_only_a_looking_thumb_stops_the_view_a_thumb_on_hyppy_does_not(page):
    page.click("#alusta")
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
    page.evaluate(FINGER, ["pointermove", 1, 80, 440])
    page.wait_for_function("Math.abs(game.yaw) < 0.1")
    # A thumb that slides from Hyppy looks.
    page.evaluate(FINGER, ["pointermove", 3, b["x"] - 60, b["y"]])
    assert page.evaluate("looking()")


def test_c11_running_somewhere_else_for_a_while_turns_the_view_after_the_runner(page):
    page.click("#alusta")
    off = page.evaluate("""() => { window.HOLD = true; const a = game.yaw + Math.PI * 0.8, dx = -Math.sin(a), dz = -Math.cos(a), out = [];
      for (let i = 0; i < 150; i++) { const cy = Math.cos(game.yaw), sn = Math.sin(game.yaw); stick = { id: 1, x0: 0, y0: 0, x: (cy * dx - sn * dz) * 50, y: (sn * dx + cy * dz) * 50 }; tick(); out.push(Math.abs(wrap(a - game.yaw))); }
      return [out[25], out[149]]; }""")
    assert off[0] > 2 and off[1] < 0.2


def test_c12_a_pull_up_takes_its_time_and_a_held_thumb_does_not_run_off_the_far_edge(page):
    got = rules(page, """const o = WORLD.route.filter(q => q.kind === 'halot')[1], s = o.sol[0], top = o.y + s.top, [x, z] = spin(o.a, -s.w - 0.45, 0);   // over its narrow side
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
        out.push([n, y0 - g.y, g.ground, g.y >= st.y - 1, Math.abs(g.x) < WORLD_R && g.z > -WORLD_R || g.on >= 0]);
      } }); return out;""")
    assert all(ground and inside for _, _, ground, _, inside in falls)
    for n in range(6):
        mine = [f for f in falls if f[0] == n]
        assert sum(f[3] for f in mine) / len(mine) > 0.8, n
    assert sum(f[3] for f in falls) / len(falls) > 0.85
    assert max(f[1] for f in falls) > 60   # and some falls are real ones


def test_c6_a_long_fall_costs_only_the_height_and_says_how_much(page):
    page.click("#alusta")
    put(page, 13)
    best = page.evaluate("game.best")
    page.evaluate("Object.assign(game, { x: 60, z: 60, y: 40, from: 40, ground: false })")
    page.wait_for_function("game.falls === 1 && note")
    assert page.evaluate("[game.y, mode, note.big]") == [0, "play", "−40 m"]
    assert page.evaluate("game.best") == best > 5
    page.wait_for_function("game.stun === 0")   # and one gets up by oneself


def test_c6_a_fall_to_the_ground_far_away_wakes_up_in_the_yard(page):
    page.click("#alusta")
    page.evaluate("Object.assign(game, { x: 30, z: -500, y: 40, from: 40, ground: false })")
    page.wait_for_function("game.falls === 1 && note")
    assert page.evaluate("[game.y, game.x === newGame().x, game.z === newGame().z, game.step, note.small]") == [0, True, True, -1, "Heräät mökkipihalta"]


def test_c7_leaving_keeps_the_spot_and_a_fall_goes_on(page):
    page.click("#alusta")
    put(page, 40)
    was = page.evaluate("[game.x, game.y, game.z]")
    page.reload()
    page.wait_for_function("typeof mode !== 'undefined' && G3D.ready")
    assert page.inner_text("#jatka") == f"Jatka ({round(was[1])} m)"
    page.click("#jatka")
    page.wait_for_function("game.ground")
    assert page.evaluate("[game.x, game.y, game.z]") == pytest.approx(was, abs=0.05)
    page.evaluate("Object.assign(game, { x: 70, z: -60, y: 90, from: 90, ground: false, vy: 0 })")
    page.wait_for_function("game.y < 84")
    page.reload()
    page.wait_for_function("typeof mode !== 'undefined' && G3D.ready")
    y, vy, start = page.evaluate("[game.y, game.vy, game.from]")
    assert 0 < y < 84 and vy < -5 and start == 90
    page.click("#jatka")
    page.wait_for_function("game.falls === 1")
    assert page.evaluate("[game.y, Math.round(game.lost)]") == [0, 90]


def test_c8_the_top_shows_the_time_and_keeps_the_best(page):
    page.click("#alusta")
    page.evaluate("game.t = 700; game.falls = 3; game.worst = 41.2")
    put(page, page.evaluate("WORLD.route.length - 1"))
    page.wait_for_selector("#end:not([hidden])")
    assert "11:40" in page.inner_text("#endNote") and "uusi ennätys" in page.inner_text("#endNote")
    assert page.inner_text("#endFalls") == "Putosit 3 kertaa, pisimmillään 41 m."
    assert stored(page, "paras-aika") == pytest.approx(700, abs=2)
    page.click("#jaa")   # one may stay up there; the end comes only once
    page.wait_for_timeout(200)
    assert page.evaluate("mode") == "play"
    page.reload()
    page.wait_for_function("typeof mode !== 'undefined' && G3D.ready")
    page.click("#jatka")
    page.wait_for_function("game.ground")
    assert page.evaluate("mode") == "play"
    page.click("#tauko")
    assert "Paras aika 11:4" in page.inner_text("#best")
    page.click("#alusta")
    page.click("#alusta")
    assert page.evaluate("[mode, game.y, game.won, game.falls]") == ["play", 0, 0, 0]
    # A slower climb leaves the record alone.
    page.evaluate("game.t = 900")
    put(page, page.evaluate("WORLD.route.length - 1"))
    page.wait_for_selector("#end:not([hidden])")
    assert stored(page, "paras-aika") < 703 and "paras 11:4" in page.inner_text("#endNote")


def test_c9_a_new_start_asks_once_more_and_the_records_stay(page):
    page.click("#alusta")
    put(page, 20)
    page.click("#tauko")
    y = page.evaluate("game.y")
    best = stored(page, "paras-korkeus")
    page.click("#alusta")
    assert page.evaluate("[mode, game.y]") == ["menu", y] and "Varmasti?" in page.inner_text("#alusta")
    page.click("#alusta")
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
    page.click("#alusta")
    put(page, 5)
    for w, h in ((360, 640), (740, 360), (360, 740)):
        turn(page, {"width": w, "height": h})
        page.wait_for_function("([w, h]) => W === w && H === h", arg=[w, h])
        assert page.evaluate("[mode, game.on]") == ["play", 5]
        assert page.evaluate("(() => { const b = jumpBtn(); return b.x + b.r <= W && b.y + b.r <= H; })()")
        page.click("#tauko")
        assert page.evaluate(fits, "#menu"), (w, h)
        page.click("#jatka")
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
    p.click("#alusta")
    p.wait_for_function("game.t > 0.1")
    assert p.evaluate("game.y") == 0 and p.errors == []
