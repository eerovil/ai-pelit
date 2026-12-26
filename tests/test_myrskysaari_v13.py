"""Myrskysaari v6 (#696): last one standing on a small island, a toy blaster that fires by itself, a
storm that closes in, and the computer's players.

The rules are tested on fresh worlds built in the page (world.js and ai.js are plain functions), the
rest by playing. The game loads lib/three, so these tests are `alone` and run on the host."""
import shutil

import pytest

from conftest import ROOT, turn

URL = "games/myrskysaari/v13/"
KEY = "ai-pelit:myrskysaari:"
TOUCH = """([t, id, x, y]) => document.getElementById('c').dispatchEvent(new PointerEvent(t,
  { pointerId: id, clientX: x, clientY: y, bubbles: true, pointerType: 'touch' }))"""
SIX = "[0, 1, 2, 3, 4, 5].map(i => ({ id: 'c' + i, name: 'c' + i, kind: 'cpu', col: i }))"
# A whole round of six; player 0 stands still when `idle`.
SIM = """([lv, seed, idle]) => {
  const w = newWorld(""" + SIX + """, seed), br = w.ps.map((k, i) => idle && !i ? null : cpuBrain(lv, seed * 7 + i));
  while (w.ph !== 'over' && w.rt < 200) {
    w.ps.forEach((k, i) => { if (br[i] && !k.out) driveCpuIn(w, k, br[i]); });
    stepWorld(w, STEP, w.ps);
    if (w.ph !== 'play') continue;
    takeItems(w);
    stepBalls(w, STEP, (b, o) => hurt(w, o, WPN[b.g].dmg, byId(w, b.by)));
    stormHurt(w, STEP); w.fx.length = 0;
  }
  return { rt: w.rt, win: w.winner, places: w.ps.map(k => k.place).sort(), kos: w.ps.reduce((n, k) => n + k.ko, 0) };
}"""
# The computer's players stop, and one of them stands 8 m in front of me in the open.
FACE = """() => { brains = brains.map(() => null); world.ps.forEach(k => { k.ix = k.iz = k.vx = k.vz = 0; k.chute = false; });
  Object.assign(me, { x: 0, z: 24, y: 0, yaw: 0, pitch: -0.06, mag: MAG, reload: 0 });
  world.ps.slice(2).forEach((k, i) => { k.x = 24; k.z = -14 + i; k.y = 0; });
  Object.assign(world.ps[1], { x: 0.6, z: 16, y: 0, hp: 100 }); }"""


def open_game(site, context, width=360, height=740):
    if not (site.games / "myrskysaari").exists():
        shutil.copytree(ROOT / "games" / "myrskysaari", site.games / "myrskysaari")
        site.build()
    page = context.new_page()
    page.set_viewport_size({"width": width, "height": height})
    page.errors = []
    page.on("pageerror", lambda e: page.errors.append(str(e)))
    page.goto(site.url + URL)
    page.wait_for_function("typeof mode !== 'undefined' && mode === 'menu'")
    page.evaluate("() => { window.driveCpuIn = (w, k, b) => blaster(w, k, cpuThink(w, k, b, STEP), b.spread, STEP, b.r); }")
    return page


def go(page):
    page.tap("#go")  # A mouse click locks the pointer and holds the camera stick.
    # The countdown runs in game time, which a busy machine slows down: 8 s was too little for its 3.
    page.wait_for_function("mode === 'play' && world.ph === 'play'")


def test_a_round_alone_is_me_and_seven_computer_players_and_nothing_to_build(site, context):
    page = open_game(site, context)
    page.click("#go")
    assert page.evaluate("[world.ps.length, world.ps.filter(k => k.kind === 'cpu').length, me.hp]") == [8, 7, 100]
    # Nobody moves or shoots during the countdown.
    at = page.evaluate("world.ps.map(k => [k.x, k.z, k.shots])")
    page.wait_for_function("world.rt > -1")
    assert page.evaluate("world.ph === 'count' ? world.ps.map(k => [k.x, k.z, k.shots]) : null") in (at, None)
    page.wait_for_function("G3D.eye && !G3D.failed")
    assert "akenna" not in page.locator("body").inner_text().lower()
    assert page.errors == []


def test_left_thumb_runs_right_thumb_looks_and_both_work_at_once(site, context):
    page = open_game(site, context)
    go(page)
    page.evaluate(FACE)
    page.evaluate("() => { me.yaw = Math.PI / 2; }")   # looking along -x
    page.evaluate(TOUCH, ["pointerdown", 1, 80, 500])
    page.evaluate(TOUCH, ["pointermove", 1, 80, 440])
    page.evaluate(TOUCH, ["pointerdown", 2, 300, 400])
    page.wait_for_function("me.x < -0.8")
    page.evaluate(TOUCH, ["pointermove", 2, 340, 400])
    yaw = page.evaluate("me.yaw")
    assert yaw < 1.5, "a drag to the right turns the view right"
    assert page.evaluate("stick !== null && look !== null")
    page.evaluate(TOUCH, ["pointerup", 1, 80, 440])
    page.evaluate(TOUCH, ["pointerup", 2, 340, 400])
    page.wait_for_function("Math.hypot(me.vx, me.vz) < 0.05")
    b = page.evaluate("jumpBtn()")
    page.evaluate(TOUCH, ["pointerdown", 3, b["x"], b["y"]])
    page.wait_for_function("me.y > 0.5")
    page.evaluate(TOUCH, ["pointerup", 3, b["x"], b["y"]])
    page.wait_for_function("me.ground && me.y === 0")
    assert page.errors == []


@pytest.mark.parametrize("spot", ["left", "jump"])
def test_while_one_thumb_runs_the_other_looks_from_anywhere(site, context, spot):
    page = open_game(site, context)
    go(page)
    page.evaluate(FACE)
    b = page.evaluate("jumpBtn()")
    x, y = (40, 250) if spot == "left" else (b["x"], b["y"])
    page.evaluate(TOUCH, ["pointerdown", 1, 80, 500])
    page.evaluate(TOUCH, ["pointermove", 1, 80, 440])
    page.evaluate(TOUCH, ["pointerdown", 2, x, y])
    before = page.evaluate("[me.yaw, stick.id, stick.x, stick.y]")
    page.evaluate(TOUCH, ["pointermove", 2, x - 40, y])
    after = page.evaluate("[me.yaw, stick.id, stick.x, stick.y]")
    assert after[0] > before[0] + 0.1, "a drag to the left turns the view left"
    assert after[1:] == before[1:], "the running thumb is left alone"
    # With the running thumb up, the left half runs again.
    page.evaluate(TOUCH, ["pointerup", 2, x - 40, y])
    page.evaluate(TOUCH, ["pointerup", 1, 80, 440])
    page.evaluate(TOUCH, ["pointerdown", 3, 40, 250])
    assert page.evaluate("stick && stick.id === 3 && look === null")
    assert page.errors == []


def test_the_blaster_fires_by_itself_only_with_the_sight_on_an_open_opponent_in_range(site, context):
    page = open_game(site, context)
    r = page.evaluate("""() => {
      const w = newWorld(""" + SIX + """, 3); w.ph = 'play'; w.ps.forEach(k => { k.chute = false; }); w.rt = 1;
      const [a, b] = w.ps; w.ps.slice(2).forEach(k => knockOut(w, k, 0, 6));
      const put = (k, x, z) => { k.x = k.dx = x; k.z = k.dz = z; k.y = k.dy = 0; };
      const on = (yaw, x, z) => { put(b, x, z); const v = camOf(a, yaw, -0.06); a.dyaw = yaw; const o = inSight(w, a, v.eye, v.f); return !!o; };
      put(a, 0, 24);
      const out = { on: on(0, 0.6, 16), off: on(0.5, 0.6, 16), behind: on(Math.PI, 0.6, 16) };
      put(a, 0, 30); out.far = on(0, 0.6, 30 - RANGE - 1);
      put(a, 14, -4); out.wall = on(0, 12, -16);   // the hut's walls are between
      return out;
    }""")
    assert r == {"on": True, "off": False, "behind": False, "far": False, "wall": False}
    go(page)
    page.evaluate(FACE)
    page.wait_for_function("sight && world.ps[1].hp < 100", timeout=4000)
    # An empty magazine reloads by itself, and nothing is fired meanwhile.
    page.evaluate("() => { world.ps[1].hp = 1e6; }")
    page.wait_for_function("me.reload > 0", timeout=6000)
    shots = page.evaluate("me.shots")
    assert page.evaluate("me.mag") == 0
    page.wait_for_function("me.reload > 0 && me.reload < 0.5")
    assert page.evaluate("me.shots") == shots
    page.wait_for_function(f"me.shots > {shots}", timeout=3000)
    # Looking away stops it.
    page.evaluate("() => { me.yaw = 2; }")
    page.wait_for_function("!sight")
    shots = page.evaluate("me.shots")
    page.wait_for_timeout(500)
    assert page.evaluate("me.shots") == shots
    assert page.errors == []


def test_a_ball_stops_at_a_wall_and_a_low_wall_leaves_a_head_open(site, context):
    page = open_game(site, context)
    r = page.evaluate("""() => {
      const hits = (ax, az, dir, y) => { const w = newWorld(""" + SIX + """, 3); w.ph = 'play'; w.ps.forEach(k => { k.chute = false; }); const [a, b] = w.ps;
        w.ps.slice(2).forEach(k => knockOut(w, k, 0, 6)); b.dx = 0; b.dz = 14.5; b.dy = 0;
        w.balls.push({ by: a.id, col: '', x: ax, y, z: az, d: dir, t: 0, real: true }); let n = 0;
        for (let i = 0; i < 60; i++) stepBalls(w, STEP, () => n++); return n; };
      return [hits(0, 8, [0, 0, 1], 0.9), hits(0, 8, [0, 0, 1], 1.5), hits(0, 20, [0, 0, -1], 0.9)];
    }""")
    assert r == [0, 1, 1]


def test_everyone_starts_in_the_air_over_the_island_and_apart(site, context):
    page = open_game(site, context)
    r = page.evaluate("""() => { let near = 99, blocked = 0;
      for (let seed = 1; seed < 40; seed++) for (const n of [6, 8]) {
        const w = newWorld(Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: '', kind: 'cpu', col: i })), seed);
        w.ps.forEach((a, i) => { if (!a.chute || a.y < Math.max(HILL_TOP, ...MAP.map(b => b.top)) + 20 || Math.hypot(a.x, a.z) > ISLE_R) blocked++;
          w.ps.slice(i + 1).forEach(b => { near = Math.min(near, Math.hypot(a.x - b.x, a.z - b.z)); }); });
      } return [near, blocked]; }""")
    assert r[0] > 15 and r[1] == 0


def test_the_storm_is_the_same_everywhere_nested_and_ends_the_round_within_two_minutes(site, context):
    page = open_game(site, context)
    r = page.evaluate("""() => { let bad = 0;
      for (let seed = 1; seed < 200; seed++) {
        const a = stormCircles(seed), b = stormCircles(seed);
        if (JSON.stringify(a) !== JSON.stringify(b)) bad++;
        for (let i = 1; i < a.length; i++) if (Math.hypot(a[i].x - a[i - 1].x, a[i].z - a[i - 1].z) + a[i].r > a[i - 1].r + 1e-6) bad++;
      }
      // Everyone in the very middle of the last circle, unhurt, and nobody shoots.
      const w = newWorld(""" + SIX + """, 9), e = w.circles[STORM.length];
      while (w.ph !== 'over' && w.rt < 300) { w.ps.forEach(k => { k.x = e.x; k.z = e.z; k.vx = k.vz = 0; }); w.rt += STEP; if (w.rt >= 0) w.ph = w.ph === 'count' ? 'play' : w.ph; if (w.ph === 'play') stormHurt(w, STEP); }
      return { bad, rt: w.rt, alive: alive(w).length, places: w.ps.map(k => k.place).sort() };
    }""")
    assert r["bad"] == 0
    assert r["rt"] < 120
    assert r["alive"] == 1 and r["places"] == [1, 2, 3, 4, 5, 6]


def test_two_at_the_last_blow_still_leave_one_winner(site, context):
    page = open_game(site, context)
    r = page.evaluate("""() => { const w = newWorld(""" + SIX + """, 3); w.ph = 'play'; w.ps.forEach(k => { k.chute = false; }); w.rt = 100;
      const [a, b] = w.ps; w.ps.slice(2).forEach((k, i) => knockOut(w, k, 5, 6 - i));
      a.hp = 1; b.hp = 2;
      hurt(w, b, DMG, a); stormHurt(w, 1); hurt(w, a, DMG, b);
      return [w.ph, w.winner, a.place, b.place, a.ko, b.ko]; }""")
    assert r == ["over", "c0", 1, 2, 1, 0]


def test_a_ball_in_the_air_takes_nothing_once_its_shooter_is_out(site, context):
    page = open_game(site, context)
    r = page.evaluate("""() => [false, true].map(shot => { const w = newWorld(""" + SIX + """, 5); w.ph = 'play'; w.ps.forEach(k => { k.chute = false; });
      w.ps.forEach((k, i) => Object.assign(k, { x: 24, dx: 24, z: -14 + i, dz: -14 + i }));
      const put = (k, x, z) => Object.assign(k, { x, dx: x, z, dz: z, y: 0, dy: 0 });
      put(w.ps[0], 0, 24); put(w.ps[2], 0.6, 16); w.ps[0].hp = 1;
      const ball = (by, x, z) => ({ by, col: 0, x, y: 1, z, d: [0, 0, -1], t: 0, real: true });
      // The first ball puts player 0 out; its own ball is on its way to player 2.
      w.balls = shot ? [ball('c1', 0, 24.5), ball('c0', 0.6, 18)] : [ball('c0', 0.6, 18)];
      for (let i = 0; i < 60; i++) stepBalls(w, STEP, (b, o) => hurt(w, o, DMG, byId(w, b.by)));
      return [w.ps[0].out, w.ps[2].hp === 100 - DMG, w.ps[2].hp === 100]; })""")
    assert r == [[False, True, False], [True, False, True]]


def test_a_name_is_placed_only_for_someone_in_front_of_the_camera(site, context):
    page = open_game(site, context)
    go(page)
    page.evaluate(FACE)
    page.wait_for_function("G3D.eye && !G3D.failed")
    page.wait_for_timeout(500)
    for size in [(360, 740), (740, 360)]:
        turn(page, {"width": size[0], "height": size[1]})
        page.wait_for_timeout(300)
        r = page.evaluate("""() => { const v = camOf(me, me.dyaw, me.dpitch), f = fwd(me.dyaw, me.dpitch);
          const at = n => G3D.project(v.eye[0] + f[0] * n, v.eye[1] + f[1] * n, v.eye[2] + f[2] * n);
          return [[5, 15, 30].map(n => { const p = at(n); return !!p && p[0] > 0 && p[0] < innerWidth && p[1] > 0 && p[1] < innerHeight; }),
            [-1, -5, -15, -30].map(at)]; }""")
        assert r == [[True] * 3, [None] * 4]


@pytest.mark.parametrize("level,most", [(0, 4), (1, 5), (2, 8)])
def test_whole_rounds_end_with_one_winner_and_standing_still_rarely_wins(site, context, level, most):
    page = open_game(site, context)
    page.evaluate("() => { requestAnimationFrame = () => 0; }")
    rounds = page.evaluate("(lv) => { const f = " + SIM + "; return Array.from({ length: 40 }, (_, i) => f([lv, i * 41 + 3, true])); }", level)
    assert all(r["places"] == [1, 2, 3, 4, 5, 6] for r in rounds)
    assert max(r["rt"] for r in rounds) < 120
    assert sum(r["win"] == "c0" for r in rounds) <= most
    times = sorted(r["rt"] for r in rounds)
    assert times[20] > 25, "a round is over before it began"


def test_out_is_a_beam_to_the_sky_then_the_place_and_a_new_round(site, context):
    page = open_game(site, context)
    go(page)
    page.evaluate(FACE)
    page.evaluate("() => { me.yaw = 2; hurt(world, me, 500, world.ps[1]); }")
    assert page.evaluate("[me.out, me.place, world.ps[1].ko]") == [True, 8, 1]
    page.wait_for_function("mode === 'end'", timeout=6000)
    assert page.locator("#endTitle").inner_text() == "Sijoitus 8."
    assert page.locator("#endList li").count() == 8
    assert page.evaluate(f"localStorage.getItem('{KEY}voitot')") is None
    page.click("#again")
    page.wait_for_function("mode === 'play' && !me.out && world.rt < 0")
    assert page.errors == []


def test_a_win_is_saved_once_and_makes_the_computer_better(site, context):
    page = open_game(site, context)
    assert page.evaluate("[0, 1, 3, 4, 99].map(levelOf)") == [0, 1, 1, 2, 2]
    go(page)
    page.evaluate(FACE)
    page.evaluate("() => { world.ps.slice(1).forEach(k => hurt(world, k, 500, me)); }")
    page.wait_for_function("mode === 'end'", timeout=6000)
    assert page.locator("#endTitle").inner_text() == "Voitit!"
    assert page.evaluate(f"[localStorage.getItem('{KEY}voitot'), localStorage.getItem('{KEY}paras-pudotukset')]") == ["1", "7"]
    page.click("#toMenu")
    assert "Voittoja 1" in page.locator("#best").inner_text()
    page.reload()
    page.wait_for_function("typeof wins !== 'undefined' && wins === 1 && bestKo === 7")


@pytest.mark.parametrize("size", [(360, 640), (360, 740), (740, 360)])
def test_everything_fits_and_turning_the_phone_keeps_the_round(site, context, size):
    page = open_game(site, context, *size)
    for sel in ("#go", "#friends", "#asu"):
        b = page.locator(sel).bounding_box()
        assert b["x"] >= 0 and b["y"] >= 0 and b["x"] + b["width"] <= size[0] and b["y"] + b["height"] <= size[1]
    go(page)
    page.evaluate(FACE)
    seed = page.evaluate("world.seed")
    page.evaluate(TOUCH, ["pointerdown", 1, 60, 200])
    turn(page, {"width": size[1], "height": size[0]})
    page.wait_for_function(f"W === {size[1]} && stick === null")
    b = page.evaluate("jumpBtn()")
    assert b["x"] + b["r"] <= size[1] and b["y"] + b["r"] <= size[0]
    assert page.evaluate("[world.seed, mode]") == [seed, "play"]
    page.evaluate("() => { me.yaw = 2; hurt(world, me, 500, null); }")
    page.wait_for_function("mode === 'end'", timeout=6000)
    for sel in ("#again", "#toMenu"):
        b = page.locator(sel).bounding_box()
        assert b["y"] >= 0 and b["y"] + b["height"] <= size[0]
    assert page.errors == []
