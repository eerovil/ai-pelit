"""Labyrintti v2 (#709): walk through a sunny hedge maze, find the keys, get out.

The rules (world.js is plain functions) are tested in the page on rounds of their own, the rest by
playing with fingers. Case numbers (A1...) are the acceptance cases on the issue."""
import json
import shutil

import pytest

from conftest import ROOT, turn

pytestmark = pytest.mark.alone
URL = "games/labyrintti/v4/"
KEY = "ai-pelit:labyrintti:"
FINGER = """([t, id, x, y]) => document.getElementById('c').dispatchEvent(new PointerEvent(t,
  { pointerId: id, clientX: x, clientY: y, bubbles: true, pointerType: 'touch' }))"""
# at(g, c): the middle of a cell. stand(g, c): the player there. run(g, n, ...): n steps.
# way(d): from door d's near cell to its far one. bot(): a whole round, by the rules.
TOOLS = r"""
const at = (m, c) => [midOf(c % m.n), midOf(Math.floor(c / m.n))];
const stand = (g, c) => { [g.x, g.z] = at(g.m, c); g.vx = g.vz = 0; };
const run = (g, n, mx = 0, mz = 0) => { for (let i = 0; i < n; i++) step(g, mx, mz); return g; };
const way = (m, d) => { const [ax, az] = at(m, d.a), [bx, bz] = at(m, d.b), l = Math.hypot(bx - ax, bz - az); return [(bx - ax) / l, (bz - az) / l]; };
const find = (kind, level = 5) => { for (let s = 1; ; s++) { const g = newGame(level, s), i = g.m.doors.findIndex(d => d.kind === kind); if (i >= 0) { g.geese = []; return [g, g.m.doors[i], g.doors[i], i]; } } };
const kinds = g => g.fx.map(f => f[0]);
function bot(level, seed, geese) {
  const g = newGame(level, seed), m = g.m, n = m.n; if (!geese) g.geese = [];
  let aim = -1;
  const isDoor = e => m.doorAt.has(e) && m.doors[m.doorAt.get(e)].kind !== 'riser';
  const go = to => {
    for (let f = 0; f < 400 * 60; f++) {
      if (aim >= 0 && m.doors[aim].kind === 'key' && !g.doors[aim].on && !g.keys[m.keys.findIndex(q => q.colour === m.doors[aim].colour)]) return false; // robbed: back for the key
      if (g.won || Math.hypot(g.x - at(m, to)[0], g.z - at(m, to)[1]) < 0.3) return true;
      const c = cellOf(m, g.x, g.z), s = spread(m, c, e => !isDoor(e) || g.doors[m.doorAt.get(e)].open >= LOW || m.doorAt.get(e) === aim);
      if (s.d[to] < 0) return false;
      const p = wayTo(s, to), q = p.length > 1 ? p[1] : to; let [tx, tz] = at(m, q);
      if (q !== c && Math.abs(tx - g.x) > 0.25 && Math.abs(tz - g.z) > 0.25) [tx, tz] = at(m, c);
      const dx = tx - g.x, dz = tz - g.z, d = Math.hypot(dx, dz) || 1, k = Math.min(1, d * 3);
      step(g, dx / d * k, dz / d * k);
    }
    return false;
  };
  let tries = 0;
  for (const [i, d] of m.doors.entries()) if (d.kind !== 'riser') while (cellOf(m, g.x, g.z) !== d.b) {
    if (tries++ > 40 || (d.kind === 'lever' && tries > 20 && !geese)) return [level, seed, 'stuck at a ' + d.kind];
    aim = -1;
    if (d.kind === 'key') { const k = m.keys.findIndex(q => q.colour === d.colour); if (!g.keys[k]) { go(m.keys[k].c); run(g, 1); } aim = g.keys[k] ? i : -1; }
    else { go(d.lever.c); run(g, 40, d.lever.dx * 0.5, d.lever.dz * 0.5); aim = i; }
    if (aim === i) { const n0 = g.t; go(d.b); if (!geese && cellOf(m, g.x, g.z) !== d.b) return [level, seed, 'too late', g.t - n0]; }
  }
  aim = -1; go(m.exit);
  return g.won ? null : [level, seed, 'no exit'];
}
"""


def rules(page, body):
    return page.evaluate("() => {" + TOOLS + body + "}")


def build(site):
    if not (site.games / "labyrintti").exists():
        shutil.copytree(ROOT / "games" / "labyrintti", site.games / "labyrintti")
        site.build()


# Use taps for phone menus. A trusted mouse click starts desktop pointer lock (#752).
def open_game(site, context, **saves):
    build(site)
    page = context.new_page()
    # back.js's full screen comes some time after the tap and its resize lifts the fingers.
    page.add_init_script("Element.prototype.requestFullscreen = () => Promise.resolve()")
    page.errors = []
    page.on("pageerror", lambda e: page.errors.append(str(e)))
    page.goto(site.url)
    page.evaluate("s => { for (const k in s) localStorage.setItem(k, s[k]); }", {KEY + k: json.dumps(v) for k, v in saves.items()})
    page.goto(site.url + URL)
    page.wait_for_function("window.G3D && G3D.ready")
    return page


@pytest.fixture
def page(site, context):
    p = open_game(site, context)
    yield p
    assert p.errors == []


@pytest.mark.parametrize("levels", [range(1, 7), range(7, 10), range(10, 12), range(12, 15)], ids=["1-6", "7-9", "10-11", "12-14"])
def test_a1_every_maze_can_be_walked_out_of_with_and_without_the_goose(page, levels):
    bad = rules(page, f"""const bad = []; for (const l of {list(levels)}) for (let s = 1; s <= 10; s++) for (const geese of [false, true]) {{ const b = bot(l, s * 991 + l, geese); if (b) bad.push(b); }} return bad;""")
    assert bad == []


def test_a1_no_gate_can_be_walked_around(page):
    bad = rules(page, """const bad = []; for (let l = 1; l <= 14; l++) for (let s = 1; s <= 25; s++) { const m = newGame(l, s).m;
      for (const d of m.doors) if (d.kind !== 'riser' && spread(m, m.start, e => e !== d.e).d[m.exit] >= 0) bad.push([l, s, d.kind]); } return bad;""")
    assert bad == []


def test_a2_a_new_maze_every_round_and_bigger_on_each_level(page):
    page.tap("#aloita")
    first = page.evaluate("game.m.wall.join('')")
    page.tap("#tauko")
    page.tap("#aloita")
    assert page.evaluate("game.m.wall.join('')") != first
    sizes = page.evaluate("[...Array(20).keys()].map(i => levelOf(i + 1).size)")
    assert sizes == sorted(sizes) and sizes[0] == 5 and sizes[8] == 13


def test_a3_the_left_thumb_walks_and_the_right_one_looks_at_the_same_time(page):
    page.tap("#aloita")
    a = page.evaluate("({ x: game.x, z: game.z, yaw: game.yaw })")
    page.evaluate(FINGER, ["pointerdown", 1, 80, 500])
    page.evaluate(FINGER, ["pointermove", 1, 80, 440])
    page.wait_for_function("a => Math.hypot(game.x - a.x, game.z - a.z) > 1", arg=a)
    b = page.evaluate("({ x: game.x, z: game.z, yaw: game.yaw })")
    # Straight up is straight ahead: no turning, and the way of the view.
    assert b["yaw"] == a["yaw"]
    assert page.evaluate("([a, b]) => -Math.sin(a.yaw) * (b.x - a.x) - Math.cos(a.yaw) * (b.z - a.z) > 0.95", [a, b])
    page.evaluate(FINGER, ["pointerdown", 2, 280, 400])
    page.evaluate(FINGER, ["pointermove", 2, 200, 380])
    got = page.evaluate("[wrap(game.yaw), game.pitch, !!stick, stickInput()[1]]")
    assert abs(page.evaluate("([p, q]) => wrap(p - q)", [got[0], a["yaw"]]) - 80 * 0.012) < 0.01   # v2: a quarter turn in one short swipe, about 130 px
    assert got[1] > 0.05 and got[2] and got[3] == -1
    page.evaluate(FINGER, ["pointerup", 1, 80, 440])
    page.evaluate(FINGER, ["pointerup", 2, 200, 380])
    assert page.evaluate("[stick, eye]") == [None, None]


def test_walking_and_a_shove_never_move_the_view_by_themselves(page):
    """The owner felt sick when the camera moved along with the walking: only the right thumb turns it."""
    page.tap("#aloita")
    page.evaluate("""() => { window.HOLD = true; game.pitch = 0.3; window.seen = []; const d = G3D.draw;
      G3D.draw = (g, v, t, menu) => { d(g, v, t, menu); const c = G3D.cam; seen.push([c.position.y, c.rotation.x, c.rotation.y, c.rotation.z].map(n => n.toFixed(5)).join()); }; }""")
    for x, y in [(80, 440), (140, 500), (20, 500), (120, 540)]:  # ahead, right, left, back
        page.evaluate(FINGER, ["pointerdown", 1, 80, 500])
        page.evaluate(FINGER, ["pointermove", 1, x, y])
        page.evaluate("async () => { for (let i = 0; i < 12; i++) { game.stun = 0.7; for (let k = 0; k < 3; k++) tick(); await new Promise(requestAnimationFrame); } }")
        page.evaluate(FINGER, ["pointerup", 1, x, y])
    seen = page.evaluate("seen")
    assert len(seen) > 30 and len(set(seen)) == 1


def test_a3_the_walking_thumb_steps_sideways(page):
    page.tap("#aloita")
    page.evaluate(FINGER, ["pointerdown", 1, 80, 500])
    page.evaluate(FINGER, ["pointermove", 1, 140, 500])
    got = page.evaluate("(() => { const [x, z] = stickInput(); return [x, z]; })()")
    assert got[0] == 1 and abs(got[1]) < 0.01


def test_a4_hedges_and_locked_gates_stop_the_player(page):
    got = rules(page, """const bad = [];
      for (let s = 1; s <= 12; s++) { const g = newGame(6, s); g.geese = [];
        for (let c = 0; c < g.m.n * g.m.n; c++) for (let k = 0; k < 8; k++) { stand(g, c); const a = k * Math.PI / 4 + 0.2; for (let i = 0; i < 40; i++) { step(g, Math.sin(a), Math.cos(a)); g.keys.fill(0); g.won = false;
          for (const [dx, dz] of [[.4, 0], [-.4, 0], [0, .4], [0, -.4]]) if (solidAt(g, g.x + dx, g.z + dz)) bad.push([s, c, k]); } } }
      const [g, d] = find('key'); stand(g, d.a); run(g, 200, ...way(g.m, d));
      return [bad.length, cellOf(g.m, g.x, g.z) === d.a, kinds(g).filter(f => f === 'locked').length];""")
    assert got == [0, True, 1]


def test_a5_a_key_opens_its_own_gate_for_good(page):
    got = rules(page, """let g, d, s, k; // a round whose key is not right by its gate
      for (let q = 1; ; q++) { g = newGame(2, q); g.geese = []; const i = g.m.doors.findIndex(e => e.kind === 'key'); d = g.m.doors[i]; s = g.doors[i]; k = g.m.keys.findIndex(e => e.colour === d.colour); if (g.m.keys[k].c !== d.a) break; }
      const other = g.m.keys.findIndex(q => q.colour !== d.colour);
      g.keys[other] = 1; g.held = [other]; stand(g, d.a); run(g, 60, ...way(g.m, d)); const wrong = s.on;
      stand(g, g.m.keys[k].c); step(g, 0, 0); const picked = g.keys[k]; stand(g, d.a); run(g, 150, ...way(g.m, d)); const through = cellOf(g.m, g.x, g.z) !== d.a;
      stand(g, g.m.start); run(g, 1200); return [wrong, picked, through, g.keys[k], s.open];""")
    assert got == [False, 1, True, 2, 1]


def test_a6_a_lever_opens_its_gate_for_a_while_and_works_again(page):
    got = rules(page, """const [g, d, s] = find('lever'), pull = () => { stand(g, d.lever.c); run(g, 40, d.lever.dx, d.lever.dz); }, out = [];
      stand(g, d.a); run(g, 120, ...way(g.m, d)); out.push(cellOf(g.m, g.x, g.z) === d.a);
      pull(); out.push(s.open > 0.5); stand(g, d.a); run(g, Math.ceil(d.time * 60) + 120); out.push(s.open, kinds(g).includes('shut'));
      pull(); run(g, 40); stand(g, d.a); run(g, 90, ...way(g.m, d)); out.push(cellOf(g.m, g.x, g.z) === d.b);
      stand(g, d.b); run(g, 60 * 60); out.push(s.open); return out;""")
    assert got == [True, True, 0, True, True, 1]


def test_a6_a_gate_walked_through_as_its_time_ends_stays_open(page):
    got = rules(page, """const out = []; for (let left = 0; left < 1; left += 0.02) { const [g, d, s] = find('lever'); stand(g, d.a); Object.assign(s, { on: true, open: 1, left });
      run(g, 90, ...way(g.m, d)); const through = cellOf(g.m, g.x, g.z) === d.b; stand(g, d.b); run(g, 240); out.push([through, s.open, s.on]); } return out;""")
    assert got == [[True, 1, True]] * len(got) and len(got) >= 50


def test_a6_the_gate_waits_for_someone_in_the_doorway_and_the_lever_works_if_they_turn_back(page):
    got = rules(page, """const [g, d, s] = find('lever'), [dx, dz] = way(g.m, d), out = []; stand(g, d.a); Object.assign(s, { on: true, open: 1, left: 1 });
      while (!inDoor(d, g, BODY)) step(g, dx, dz); s.left = 0.1; run(g, 60); out.push(cellOf(g.m, g.x, g.z) === d.a, s.open, kinds(g).includes('shut'));
      stand(g, d.a); run(g, 120); out.push(s.open, kinds(g).includes('shut')); stand(g, d.lever.c); run(g, 60, d.lever.dx, d.lever.dz); out.push(s.on); return out;""")
    assert got == [True, 1, False, 0, True, True]


def test_a6_there_is_time_for_someone_slow_to_reach_the_gate(page):
    spare = rules(page, """const out = []; for (let l = 4; l <= 14; l++) for (let s = 1; s <= 30; s++) { const m = newGame(l, s).m;
      for (const d of m.doors) if (d.lever) { const w = spread(m, d.lever.c, e => !m.doorAt.has(e) || m.doorAt.get(e) === m.doors.indexOf(d)); out.push(d.time / (w.d[d.b] * PITCH / RUN)); } } return [out.length > 100, Math.min(...out)];""")
    assert spare[0] and spare[1] > 1.5


def test_a7_a_hedge_never_rises_through_the_player(page):
    got = rules(page, """const [g, d, s] = find('riser', 8), seen = []; let stuck = 0;
      for (const [ox, oz] of [[0, 0], [0.8, 0], [0, 0.8], [-0.8, -0.8]]) { s.open = 1; g.x = d.x + ox; g.z = d.z + oz; pushOut(g, g, BODY); const x = g.x, z = g.z; for (let i = 0; i < 900; i++) { step(g, 0, 0); if (inDoor(d, g, BODY - 0.01) && s.open < LOW) stuck++; } seen.push(Math.hypot(g.x - x, g.z - z) < 0.2); }
      stand(g, g.m.start); let low = 1, high = 0; for (let i = 0; i < 900; i++) { step(g, 0, 0); low = Math.min(low, s.open); high = Math.max(high, s.open); }
      return [stuck, seen.every(Boolean), low, high];""")
    assert got == [0, True, 0, 1]


GOOSE = """let g; for (let s = 1; ; s++) { g = newGame(5, s); const o = g.geese[0]; const c = cellOf(g.m, o.x, o.z), n = g.m.n;
        const far = DIRS.map(([dx, dz]) => [dx, dz]).find(([dx, dz]) => clear(g, o.x, o.z, o.x + dx * 2 * PITCH, o.z + dz * 2 * PITCH)); if (far) { g.x = o.x + far[0] * 2 * PITCH; g.z = o.z + far[1] * 2 * PITCH; o.a = Math.atan2(-far[0], -far[1]); break; } }
      const o = g.geese[0];"""


def test_a8_the_goose_warns_first_then_takes_back_the_latest_key_and_calms_down(page):
    got = rules(page, GOOSE + """g.keys = [1, 1]; g.held = [1, 0]; const x = o.x, z = o.z, log = [];
      step(g, 0, 0); log.push(kinds(g).join(), o.mode); run(g, 45); log.push(o.x === x && o.z === z);
      let n = 0; while (!g.nabs && n++ < 600) step(g, 0, 0);
      log.push(g.nabs, g.keys.join(), g.held.join(), o.mode, g.won); run(g, 60 * 12); log.push(g.nabs); return log;""")
    assert got == ["honk", "alert", True, 1, "0,1", "1", "calm", False, 1]


def test_a8_the_same_key_goes_back_at_most_twice(page):
    got = rules(page, GOOSE + """const log = []; for (let i = 0; i < 2; i++) { g.keys = [1, 0]; g.held = [0]; Object.assign(o, { mode: 'chase', t: 3 }); g.x = o.x; g.z = o.z; step(g, 0, 0); log.push(g.keys[0]); }
      g = unpackGame(JSON.parse(JSON.stringify(packGame(g))));
      const p = g.geese[0]; for (let i = 0; i < 2; i++) { g.keys = [1, 0]; g.held = [0]; Object.assign(p, { mode: 'chase', t: 3 }); g.x = p.x; g.z = p.z; step(g, 0, 0); log.push(g.keys[0], g.held.join(), g.nabs, p.mode); } return log;""")
    assert got == [0, 0, 1, "0", 3, "calm", 1, "0", 4, "calm"]


def test_a8_the_player_outruns_the_goose_and_the_first_levels_have_none(page):
    got = page.evaluate("[...Array(30).keys()].map(i => levelOf(i + 1)).map(l => [l.geese, l.chase / RUN])")
    assert [g for g, _ in got[:3]] == [0, 0, 1]
    assert max(k for _, k in got) < 0.9


def test_a8_the_goose_never_walks_through_a_hedge(page):
    bad = rules(page, """let bad = 0; for (let s = 1; s <= 12; s++) { const g = newGame(10, s); for (let i = 0; i < 4000; i++) { if (i % 400 === 0) stand(g, Math.floor(i * 7 + s * 13) % (g.m.n * g.m.n)); step(g, 0, 0); g.won = false;
      for (const o of g.geese) if (solidAt(g, o.x, o.z)) bad++; } } return bad;""")
    assert bad == 0


def test_a9_the_exit_opens_the_next_level_and_saves_it_at_once(page):
    page.tap("#aloita")
    page.evaluate("game.apples = [true, false, true]; game.x = midOf(game.m.exit % game.m.n); game.z = midOf(Math.floor(game.m.exit / game.m.n))")
    page.wait_for_selector("#end:not([hidden])")
    assert page.evaluate(f"[localStorage['{KEY}taso'], localStorage['{KEY}omenat'], localStorage['{KEY}kierros']]") == ["2", '{"1":2}', "null"]
    assert "Omenat 2 / 3" in page.inner_text("#endApples")
    page.tap("#seuraava")
    assert page.evaluate("[mode, game.level, game.won]") == ["play", 2, False]


def test_a10_a_reload_and_a_turn_of_the_phone_keep_the_round(site, context):
    page = open_game(site, context, taso=6)
    page.tap("#aloita")
    before = page.evaluate("""() => { window.HOLD = true; const g = game, d = g.m.keys[1].c; g.x = midOf(d % g.m.n); g.z = midOf(Math.floor(d / g.m.n)); g.geese.forEach(o => { o.mode = 'calm'; o.t = 9; });
      for (let i = 0; i < 5; i++) tick(); keep(); return [g.level, g.m.wall.join(''), g.keys.join(), g.held.join(), g.x, g.z]; }""")
    assert before[2].split(",")[1] in "12"  # 2: its gate was right there, and opened
    now = "(() => { const g = game; return [g.level, g.m.wall.join(''), g.keys.join(), g.held.join(), g.x, g.z]; })()"
    page.reload()
    page.wait_for_function("window.G3D && G3D.ready")
    assert page.inner_text("#jatka") == "Jatka (taso 6)"
    after = page.evaluate(now)
    assert after[:4] == before[:4] and after[4:] == pytest.approx(before[4:], abs=0.02)  # saved to the centimetre
    page.tap("#jatka")
    page.evaluate("window.HOLD = true")
    turn(page, {"width": 740, "height": 360})
    page.wait_for_function("LAND")
    assert page.evaluate("mode") == "play" and page.evaluate(now)[:4] == before[:4]
    assert page.errors == []


@pytest.mark.parametrize("save", ["{", '{"level":3}', '{"level":2,"seed":1,"at":[1,1,0,0,0],"keys":[],"doors":[],"geese":[]}', "[]", "7"])
def test_a10_a_broken_save_starts_afresh(site, context, save):
    page = open_game(site, context)
    page.evaluate("s => { window.removeEventListener('pagehide', keep); game = null; localStorage.setItem('ai-pelit:labyrintti:kierros', s); }", save)
    page.reload()
    page.wait_for_function("window.G3D && G3D.ready")
    assert not page.is_visible("#jatka")
    page.tap("#aloita")
    assert page.evaluate("mode") == "play" and page.errors == []


@pytest.mark.parametrize("size", [(360, 640), (360, 740), (740, 360)])
def test_a11_menu_play_and_end_fit_the_screen_with_no_clock(site, browser, size):
    ctx = browser.new_context(viewport={"width": size[0], "height": size[1]}, is_mobile=True, has_touch=True)
    page = open_game(site, ctx, taso=5)

    def fits(sel):
        return page.evaluate("""s => { const all = [...document.querySelectorAll(s + ' button, ' + s + ' h1, ' + s + ' p')].filter(e => e.offsetParent !== null || e.getClientRects().length).map(e => e.getBoundingClientRect()).filter(r => r.width);
          const apart = all.every((a, i) => all.every((b, j) => i === j || a.right <= b.left + 1 || b.right <= a.left + 1 || a.bottom <= b.top + 1 || b.bottom <= a.top + 1));
          return apart && all.every(r => r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight && r.right <= innerWidth); }""", sel)

    page.tap("#aloita")
    page.evaluate("""() => { window.HOLD = true; window.texts = []; const f = cx.fillText.bind(cx); cx.fillText = (t, ...a) => { texts.push(t); f(t, ...a); }; }""")
    page.wait_for_function("texts.length > 0")
    assert not [t for t in page.evaluate("texts") if ":" in t and "Portti" not in t]
    page.tap("#tauko")
    assert page.is_visible("#jatka") and fits("#menu")
    page.evaluate("game.nabs = 3; game.won = true; win()")
    assert fits("#end")
    ctx.close()


def test_no_map_on_the_screen_only_balloons_and_the_flag_over_the_hedges(page):
    """The owner: the map makes it too easy. What shows the way is high over the hedges instead."""
    page.tap("#aloita")
    page.evaluate("""() => { window.HOLD = true; window.boxes = []; const f = cx.roundRect.bind(cx); cx.roundRect = (x, y, w, h, r) => { boxes.push([w, h]); f(x, y, w, h, r); }; }""")
    page.wait_for_function("boxes.length > 0")
    assert page.evaluate("boxes.every(([w, h]) => w === 100 && h === 46)")  # only the level's sign
    page.evaluate(FINGER, ["pointerdown", 1, 300, 110])
    page.evaluate(FINGER, ["pointerup", 1, 300, 110])
    page.wait_for_timeout(200)
    assert page.evaluate("boxes.every(([w, h]) => w === 100 && h === 46)")


def test_a12_a_phone_without_3d_gets_a_finnish_note(site, context):
    build(site)
    page = context.new_page()
    page.add_init_script("const f = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (k, ...a) { return /webgl/.test(k) ? null : f.call(this, k, ...a); };")
    page.goto(site.url + URL)
    page.wait_for_selector("#vika:not([hidden])")
    assert "3D" in page.inner_text("#vika")


def test_the_whole_way_from_the_shelf_and_back(site, context):
    build(site)
    page = context.new_page()
    page.goto(site.url + "#/labyrintti")
    page.wait_for_selector("text=Labyrintti")
    page.goto(site.url + URL)
    page.wait_for_function("window.G3D && G3D.ready")
    page.tap("#aloita")
    page.wait_for_function("mode === 'play' && G3D.info().triangles > 1000")
