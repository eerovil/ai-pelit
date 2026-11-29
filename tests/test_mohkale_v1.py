"""Möhkäle v1 (#605): a side-view voxel rock heading for Earth, dug apart one day at a time.
The rock is made of small voxels, four to a unit each way (the owner's pick on the pull request).

The owner's words, pinned: a 2D game where a voxel-like rock is destroyed (#605); seen from the
side with gravity, 30 days of about a minute each (the owner's picks on the issue). The rest is
the approved spec: the left-thumb stick and the held ⛏ button, air, the lander and 🚀 Lähde, the
drone that saves a lost miner but not the cargo, loose pieces drifting off, the shop, the guns,
the win at 15 % and the loss after day 30, saves, turning the phone, and the high-score list."""
import shutil

import pytest

from conftest import ROOT, turn

URL = "games/mohkale/v1/"
# A finger on an element: [selector, type, pointer id, x, y].
TOUCH = """([sel, t, id, x, y]) => document.querySelector(sel).dispatchEvent(new PointerEvent(t,
  { pointerId: id, clientX: x, clientY: y, bubbles: true, pointerType: 'touch', isPrimary: id === 1 }))"""

# A test player that plans each day on the rules alone: it digs the paths to the best-paying ore
# that it can reach and still get home with its air, and flies off. It plans on whole units (R x R
# voxels each) and cuts a unit at a time. `skill` is the share of the
# air it uses well (1 = perfect; a real thumb loses some to steering). It never touches the
# controls, so it measures the economy, not the physics (the physics has its own tests below).
PLANNER = r"""
window.planDay = function (skill) {
  const d = G.dive, N = GW * GH, MOVE = 0.35;
  let air = d.air * skill - 3, px = Math.floor(d.lx), py = Math.floor(d.ly) - 1;
  const homeX = px, homeY = py, dist = new Float64Array(N), prev = new Int32Array(N), heap = [];
  const val = new Float64Array(N), hard = new Float64Array(N);
  const push = (c, i) => { heap.push([c, i]); let k = heap.length - 1; while (k > 0) { const p = (k - 1) >> 1; if (heap[p][0] <= heap[k][0]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let k = 0; for (;;) { const l = 2 * k + 1, r = l + 1; let m = k; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === k) break; [heap[m], heap[k]] = [heap[k], heap[m]]; k = m; } } return top; };
  const ret = (x, y) => Math.abs(x - homeX) * 0.22 + Math.max(0, y - homeY) * 0.17 + 2;
  // Each unit: the ore it holds (in money) and the time to cut it.
  const sizeUp = () => {
    val.fill(0); hard.fill(0);
    for (let vy = 0; vy < NY; vy++) for (let vx = 0; vx < NX; vx++) {
      const t = grid[vy * NX + vx]; if (!t) continue;
      const i = ((vy / RES) | 0) * GW + ((vx / RES) | 0);
      val[i] += BLOCKS[t].value / VOX; hard[i] += BLOCKS[t].hard / VOX;
    }
  };
  for (let guard = 0; guard < 200 && cargoCount(d) < bagCap(); guard++) {
    sizeUp();
    dist.fill(Infinity); prev.fill(-1); heap.length = 0;
    const s = py * GW + px; dist[s] = 0; push(0, s);
    let best = -1, bestScore = 0;
    while (heap.length) {
      const [c, i] = pop();
      if (c > dist[i] || c > air) continue;
      const x = i % GW, y = (i - x) / GW;
      if (val[i] > 0.5 && c + ret(x, y) <= air) { const sc = val[i] / (c + 0.5); if (sc > bestScore) { bestScore = sc; best = i; } }
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= GW || ny >= GH) continue;
        const j = ny * GW + nx, nc = c + MOVE + hard[j] / toolPower() / (G.up.tool >= 4 ? 2 : 1);
        if (nc < dist[j]) { dist[j] = nc; prev[j] = i; push(nc, j); }
      }
    }
    if (best < 0) break;
    air -= dist[best];
    const path = [];
    for (let i = best; i !== s && i >= 0; i = prev[i]) path.push(i);
    for (const i of path.reverse()) {
      const ux = i % GW, uy = (i - ux) / GW, wide = G.up.tool >= 4 ? [[0, 0], [0, -1]] : [[0, 0]];
      for (const [ox, oy] of wide) for (let vy = (uy + oy) * RES; vy < (uy + oy + 1) * RES; vy++) for (let vx = (ux + ox) * RES; vx < (ux + ox + 1) * RES; vx++) {
        const t = removeCell(vx, vy, 'dig');
        if (t >= 2 && cargoCount(d) < bagCap()) d.cargo[t]++;
      }
    }
    px = best % GW; py = (best - px) / GW;
    detach();
  }
  events.length = 0;
  endDay('home');
};
window.shopAll = function () {
  const order = ['bag', 'tool', 'guns', 'air', 'ref', 'jet'];
  for (let bought = true; bought;) { bought = false; for (const id of order) if (buy(id)) { bought = true; break; } }
};
window.planRun = function (seed, skill, lazy) {
  stop(); newRun(seed);
  while (G.phase !== 'end') {
    startDay();
    if (lazy) endDay('home'); else planDay(skill);
    if (G.phase === 'shop') shopAll();
  }
  return G.result;
};
"""


def open_game(site, context, width=360, height=740):
    if not (site.games / "mohkale").exists():
        shutil.copytree(ROOT / "games" / "mohkale", site.games / "mohkale")
        site.build()
    page = context.new_page()
    page.set_viewport_size({"width": width, "height": height})
    page.errors = []
    page.on("pageerror", lambda e: page.errors.append(str(e)))
    page.goto(site.url + URL)
    page.wait_for_function("typeof G !== 'undefined' && !document.getElementById('menu').hidden")
    return page


def new_game(page, seed=7):
    """Starts a run on a known rock through the menu's own button."""
    page.evaluate(f"() => {{ const nr = newRun; window.newRun = s => nr(s === undefined ? {seed} : s); }}")
    page.click("#new")
    page.wait_for_function("G.phase === 'dive' && !document.getElementById('dig').hidden")


def leave(page):
    """Taps 🚀 Lähde. The button pulses, so Playwright never finds it still: tap it where it is."""
    page.wait_for_function("!document.getElementById('leave').hidden")
    box = page.locator("#leave").bounding_box()
    x, y = box["x"] + box["width"] / 2, box["y"] + box["height"] / 2
    page.touchscreen.tap(x, y)


# Puts the miner on plain stone a little right of the pad: rock below and to the right, air above.
OFF_PAD = """() => {
  const d = G.dive, x = G.pad.x + 9, vx = Math.floor(x * RES); let y = 0; while (!solid(vx, y)) y++;
  for (let yy = y - 5 * RES; yy < y + 5 * RES; yy++) for (let xx = vx - 4 * RES; xx < vx + 5 * RES; xx++)
    grid[yy * NX + xx] = yy >= y || xx >= vx + 3 ? 1 : 0;
  d.x = x; d.y = y / RES; d.vx = d.vy = 0; d.ground = true; G.mass = countMass();
}"""
# The same with flat ground only, no wall to the right.
FLAT = OFF_PAD.replace(" || xx >= vx + 3", "")


def frozen(page):
    """Stops the game's own frame loop, so a test can step the rules itself."""
    page.evaluate("() => { stop(); paused = true; }")


def test_a_new_game_lands_on_top_of_the_rock_on_day_one(site, context):
    page = open_game(site, context)
    assert page.locator("#resume").is_hidden()
    new_game(page)
    st = page.evaluate("""() => ({ day: G.day, air: G.dive.air, under: solid(Math.floor(G.dive.x * RES), Math.round(G.dive.y * RES)),
      above: solid(Math.floor(G.dive.x * RES), Math.round(G.dive.y * RES) - 1), home: inLander(G.dive), days: DAYS, share: shareLeft() })""")
    assert st["day"] == 1 and st["days"] == 30
    # The lander's pad is not the player's work: day 1 starts with all of the rock.
    assert st["share"] == 1
    assert st["under"] and not st["above"] and st["home"]
    assert page.locator("#hud").is_visible() and page.locator("#leave").is_visible()
    assert page.text_content("#day") == "Päivä 1/30"
    assert page.errors == []


def test_a_still_thumb_digs_the_way_the_miner_looks(site, context):
    """The owner: a thumb held still digs where the miner looks ("oletus katseen suuntaan"), and
    sliding the thumb on ⛏ turns the look (a look stick apart from the left one)."""
    page = open_game(site, context)
    new_game(page)
    frozen(page)
    page.evaluate(OFF_PAD)
    box = page.locator("#dig").bounding_box()
    cx, cy = box["x"] + box["width"] / 2, box["y"] + box["height"] / 2
    collect = """() => { const d = G.dive, x0 = d.x, y0 = d.y, cut = [], keep = removeCell;
      window.removeCell = (x, y, why) => { if (why === 'dig') cut.push([(x + 0.5) / RES - x0, (y + 0.5) / RES - y0]); return keep(x, y, why); };
      for (let i = 0; i < 2400 && cut.length < 6; i++) { d.air = 30; step(STEP); d.x = x0; d.y = y0; d.vx = d.vy = 0; }
      window.removeCell = keep;
      return { n: cut.length, right: cut.every(([dx, dy]) => dx > 0.2), down: cut.every(([dx, dy]) => dy > -0.1 && Math.abs(dx) < 1),
        look: Math.round(G.look * 180 / Math.PI), face: d.face }; }"""
    # A new run looks right; a still thumb on ⛏ digs right.
    page.evaluate(TOUCH, ["#dig", "pointerdown", 2, cx, cy])
    st = page.evaluate(collect)
    # The miner is held still, so only the strips within its reach go: a handful of voxels.
    assert st["n"] >= 6 and st["right"] and st["look"] == 0 and st["face"] == 1
    # Sliding the same thumb down turns the look down, and it digs down.
    page.evaluate(TOUCH, ["#dig", "pointermove", 2, cx, cy + 50])
    st = page.evaluate(collect)
    assert st["n"] >= 6 and st["down"] and st["look"] == 90
    page.evaluate(TOUCH, ["#dig", "pointerup", 2, cx, cy + 50])
    assert page.evaluate("ctl.dig") is False
    # Lifting the thumb keeps the look, and the left stick walks but never turns it.
    page.evaluate(TOUCH, ["#c", "pointerdown", 1, 80, 600])
    page.evaluate(TOUCH, ["#c", "pointermove", 1, 30, 600])
    page.evaluate("() => { for (let i = 0; i < 30; i++) step(STEP); }")
    page.evaluate(TOUCH, ["#c", "pointerup", 1, 30, 600])
    assert page.evaluate("Math.round(G.look * 180 / Math.PI)") == 90
    # The knob on ⛏ shows the look: below the middle now.
    knob, btn = page.locator("#look").bounding_box(), page.locator("#dig").bounding_box()
    page.evaluate("showLook()")
    knob = page.locator("#look").bounding_box()
    assert knob["y"] + knob["height"] / 2 > btn["y"] + btn["height"] / 2 + 15
    assert page.errors == []


def test_the_stick_walks_and_pushed_up_it_flies(site, context):
    page = open_game(site, context)
    new_game(page)
    x0 = page.evaluate("G.dive.x")
    page.evaluate(TOUCH, ["#c", "pointerdown", 1, 80, 600])
    page.evaluate(TOUCH, ["#c", "pointermove", 1, 140, 600])
    assert page.evaluate("ctl.sx") == pytest.approx(1)
    page.wait_for_function(f"G.dive.x > {x0} + 2", timeout=4000)
    # Up: the jetpack lifts the miner off the ground.
    y0 = page.evaluate("G.dive.y")
    page.evaluate(TOUCH, ["#c", "pointermove", 1, 80, 540])
    page.wait_for_function(f"G.dive.y < {y0} - 1.5", timeout=4000)
    page.evaluate(TOUCH, ["#c", "pointerup", 1, 80, 540])
    assert page.evaluate("[ctl.sx, ctl.sy]") == [0, 0]
    # A touch on the right side is not the stick: it is the dig button's side.
    page.evaluate(TOUCH, ["#c", "pointerdown", 3, 330, 400])
    assert page.evaluate("stick.on") is False
    assert page.errors == []


def test_the_pick_digs_any_way_the_look_points(site, context):
    """The owner asked to aim the pick in any direction: a slanted look digs a slanted strip."""
    page = open_game(site, context)
    new_game(page)
    frozen(page)
    page.evaluate(FLAT)
    res = page.evaluate("""() => {
      const d = G.dive, out = {};
      // Straight ways stay straight; a slant between them is kept, in 15 degree steps. A still
      // thumb keeps the last look, and the walking stick does not aim.
      const aim = (ax, ay) => { ctl.ax = ax; ctl.ay = ay; const r = digDir(); return Math.round(r.a * 180 / Math.PI); };
      out.angles = [aim(0, 0), aim(1, 0), aim(0, -1), aim(0, 0), aim(0.7, 0.7), aim(-0.7, 0.7), aim(0.98, 0.1)];
      ctl.sx = -1; ctl.sy = 1; out.angles.push(aim(0, 0)); ctl.sx = ctl.sy = 0;
      // Down and to the right at 45 degrees, walking into the hole as a player does: every voxel
      // cut lies on that side, below the feet.
      ctl.ax = 0.7; ctl.ay = 0.7; ctl.dig = true; ctl.sx = 0.5;
      const x0 = d.x, y0 = d.y, cut = [];
      const keep = removeCell;
      window.removeCell = (x, y, why) => { if (why === 'dig') cut.push([(x + 0.5) / RES - x0, (y + 0.5) / RES - y0]); return keep(x, y, why); };
      for (let i = 0; i < 2400 && cut.length < 40; i++) { d.air = 30; step(STEP); }
      window.removeCell = keep;
      out.n = cut.length; out.cut = cut;
      out.side = cut.every(([dx, dy]) => dx > -0.2 && dy > -0.2);
      out.slant = cut.filter(([dx, dy]) => dx > 0.4 && dy > 0.4).length;
      out.face = d.face;
      return out;
    }""")
    assert res["angles"] == [0, 0, -90, -90, 45, 135, 0, 0]
    assert res["n"] >= 12 and res["side"] and res["slant"] >= 5 and res["face"] == 1, res
    assert page.errors == []


def test_a_wobbling_thumb_keeps_the_dig_going(site, context):
    page = open_game(site, context)
    new_game(page)
    frozen(page)
    page.evaluate(OFF_PAD)
    res = page.evaluate("""() => {
      // A slow tool and a miner held in place, so one strip takes many steps.
      const d = G.dive, x = d.x, y = d.y; window.toolPower = () => 0.05;
      const hold = () => { d.x = x; d.y = y; d.vx = d.vy = 0; d.air = 30; };
      ctl.dig = true; ctl.ax = 0.7; ctl.ay = 0.7;
      for (let i = 0; i < 10; i++) { step(STEP); hold(); }
      const p0 = d.dig.p;
      // The thumb slips one step of aim: the strip still overlaps, so the progress is kept.
      ctl.ax = 0.55; ctl.ay = 0.83; step(STEP);
      return { p0, p1: d.dig.p, a: Math.round(d.dig.a * 180 / Math.PI) };
    }""")
    assert res["a"] == 60 and res["p1"] > res["p0"] > 0


def test_the_pad_cannot_be_dug_and_the_lander_lands_on_it_every_day(site, context):
    """The owner's pick for the landing: an indestructible pad ("tuhoutumaton alusta")."""
    page = open_game(site, context)
    new_game(page)
    frozen(page)
    res = page.evaluate("""() => {
      const pads = () => { let n = 0; for (let i = 0; i < grid.length; i++) if (grid[i] === PAD) n++; return n; };
      const d = G.dive, p = G.pad, n0 = pads(), y0 = Math.round(p.y * RES);
      const xa = Math.floor((p.x - LANDER_W / 2) * RES), xb = Math.ceil((p.x + LANDER_W / 2) * RES);
      const out = { n0, onPad: Math.abs(d.ly - p.y) < 0.01 && Math.abs(d.lx - p.x) < 0.01, lookStart: G.look };
      // A shaft straight down under the pad and a wide one beside it, ten units deep, and the
      // pad's rock dug out from under it so the pad is a loose sliver: none of it goes.
      for (let y = y0; y < y0 + 10 * RES; y++) for (let x = xa - 3 * RES; x < xb + 3 * RES; x++) removeCell(x, y, 'dig');
      out.pieces = detach();
      // A gun crater right on the pad, and the miner's pick pointing down from it.
      blast(p.x, p.y, 3, 'gun');
      G.look = Math.PI / 2; ctl.dig = true;
      for (let i = 0; i < 300; i++) { d.x = p.x; d.y = p.y; d.vx = d.vy = 0; d.air = 30; step(STEP); }
      ctl.dig = false;
      out.n1 = pads();
      out.mass = G.mass; out.massCount = countMass();
      endDay('home'); startDay();
      out.ly = G.dive.ly; out.y = G.dive.y; out.after = G.mass; out.py = p.y;
      return out;
    }""")
    assert res["n0"] > 0 and res["onPad"] and res["lookStart"] == 0
    assert res["n1"] == res["n0"], "the pad lost cells"
    # The pad is not rock: the weight counts only stone and ore, and landing cuts nothing.
    assert res["mass"] == res["massCount"]
    assert res["ly"] == res["py"] and abs(res["y"] - res["py"]) <= 0.5
    assert res["after"] == res["mass"]
    assert page.errors == []


def test_the_rock_is_made_of_small_voxels(site, context):
    page = open_game(site, context)
    new_game(page)
    st = page.evaluate("[RES, NX, NY, GW, G.massStart, grid.length]")
    # Four voxels to a unit each way: the miner is about three voxels wide.
    assert st[0] == 4 and st[1] == 4 * st[3] and st[5] == st[1] * st[2] and st[4] > 40000


def test_ore_goes_into_the_bag_until_it_is_full(site, context):
    page = open_game(site, context)
    new_game(page)
    frozen(page)
    page.evaluate(OFF_PAD)
    res = page.evaluate("""() => {
      const d = G.dive; G.look = Math.PI / 2;
      const fill = (y, t) => { const xa = Math.round((d.x - 0.5) * RES); for (let x = xa; x < xa + RES; x++) grid[y * NX + x] = t; };
      let y = Math.round(d.y * RES); fill(y, 4); ctl.dig = true; ctl.sx = 0; ctl.sy = 0;
      for (let i = 0; i < 600 && !d.cargo[4]; i++) step(STEP);
      const got = d.cargo[4];
      // A full bag: the ore is dug out but left behind.
      d.cargo[2] = bagCap() * VOX - got; events.length = 0;
      for (let i = 0; i < 120; i++) step(STEP);
      y = Math.round(d.y * RES); fill(y, 5); fill(y + 1, 5); events.length = 0;
      let full = false;
      for (let i = 0; i < 600 && !full; i++) { step(STEP); full = events.some(e => e.kind === 'full'); events.length = 0; }
      return { got, gold: d.cargo[5], full, n: cargoCount(d), cap: bagCap() };
    }""")
    # One strip of silver, a unit wide and a voxel deep, is a quarter unit of ore.
    assert res["got"] == 4
    assert res["gold"] == 0 and res["full"] and res["n"] == res["cap"] == 12


def test_flying_off_from_the_lander_sells_the_cargo(site, context):
    page = open_game(site, context)
    new_game(page)
    page.evaluate("() => { G.dive.cargo[3] = 5 * VOX; }")
    leave(page)
    page.wait_for_function("!document.getElementById('shop').hidden")
    st = page.evaluate("[G.report.sold, G.money, G.day, Math.round(BLOCKS[3].value * 5 * priceOf(1))]")
    assert st[0] == st[1] == st[3] > 0 and st[2] == 2
    assert "myit malmia" in page.text_content("#report")
    assert page.text_content("#shop-title") == "Päivä 2/30"


def test_running_out_of_air_loses_the_cargo_but_not_the_run(site, context):
    page = open_game(site, context)
    new_game(page)
    frozen(page)
    st = page.evaluate("""() => {
      const d = G.dive; d.cargo[6] = 4 * VOX; d.x += 6; d.air = 0.05; let why = null;
      for (let i = 0; i < 60 && !why; i++) why = step(STEP);
      dayOver(why);
      return { why, sold: G.report.sold, money: G.money, phase: G.phase };
    }""")
    assert st == {"why": "out", "sold": 0, "money": 0, "phase": "shop"}
    assert "Happi loppui" in page.text_content("#report")


def test_falling_into_space_loses_the_cargo(site, context):
    page = open_game(site, context)
    new_game(page)
    frozen(page)
    st = page.evaluate("""() => {
      const d = G.dive; d.cargo[5] = 3 * VOX; d.x = 2; d.y = GH + 2; d.ground = false; let why = null;
      for (let i = 0; i < 2400 && !why; i++) why = step(STEP);
      dayOver(why);
      return { why, sold: G.report.sold };
    }""")
    assert st == {"why": "space", "sold": 0}
    assert "avaruuteen" in page.text_content("#report")
    # Flying far off the rock's side is space too.
    page.click("#go")
    page.wait_for_function("G.phase === 'dive'")
    frozen(page)
    why = page.evaluate("""() => { const d = G.dive; d.x = GW + SIDE_OUT + 0.5; d.y = 10; d.ground = false; return step(STEP); }""")
    assert why == "space"


def test_the_air_runs_only_outside_the_lander(site, context):
    page = open_game(site, context)
    new_game(page)
    frozen(page)
    a = page.evaluate("""() => { const d = G.dive, a0 = d.air; for (let i = 0; i < 120; i++) step(STEP);
      const inside = a0 - d.air; d.x += 5; const a1 = d.air; for (let i = 0; i < 120; i++) step(STEP); return [inside, a1 - d.air]; }""")
    assert a[0] == 0 and a[1] == pytest.approx(1, abs=0.02)


def test_a_small_piece_cut_loose_drifts_off_and_a_big_one_stays(site, context):
    page = open_game(site, context)
    new_game(page)
    frozen(page)
    st = page.evaluate("""() => {
      // A block of 3 x 3 units (12 x 12 voxels) on the rock's surface, cut free on every side.
      const x0 = (ROCK_CX - 12) * RES, B = 3 * RES; let y0 = 0; while (!solid((ROCK_CX - 11) * RES, y0)) y0++;
      for (let y = y0 - 4 * RES; y <= y0 + B; y++) for (let x = x0 - 1; x <= x0 + B; x++) {
        const block = y >= y0 && y < y0 + B && x >= x0 && x < x0 + B;
        grid[y * NX + x] = block ? 1 : 0;
      }
      G.mass = countMass(); events.length = 0;
      const m0 = G.mass, n = detach(), piece = events.find(e => e.kind === 'piece');
      // A one-voxel shaft straight through the middle leaves two big halves; neither drifts off.
      for (let y = 0; y < NY; y++) grid[y * NX + (ROCK_CX + 8) * RES] = 0;
      G.mass = countMass(); const m1 = G.mass, n2 = detach();
      return { n, piece: piece && piece.n, lost: m0 - m1, gone: !solid(x0 + 5, y0 + 5), n2, kept: G.mass === m1 };
    }""")
    assert st["n"] == 144 and st["piece"] == 144 and st["gone"]
    assert st["n2"] == 0 and st["kept"]
    assert page.evaluate("debris.length") == 1


def test_the_rock_breaks_up_at_15_percent_and_wins(site, context):
    page = open_game(site, context)
    new_game(page)
    frozen(page)
    page.evaluate("""() => { AiPelitScores.submit = (s, later) => { window.sent = s; window.later = later; return true; };
      AiPelitScores.prompt = () => { window.asked = (window.asked || 0) + 1; };
      let keep = Math.floor(G.massStart * BREAK_AT);
      for (let i = 0; i < grid.length; i++) if (grid[i]) { if (keep > 0) keep--; else grid[i] = 0; }
      G.mass = countMass(); G.dive.cargo[2] = 2; const why = step(STEP); dayOver(why); }""")
    page.wait_for_function("!document.getElementById('end').hidden")
    res = page.evaluate("[G.result, window.sent, BREAK_AT]")
    assert res[2] == 0.15 and res[0]["won"] and res[0]["day"] == 1
    # The score: what was earned, plus a bonus for the days left before the crash.
    assert res[1] == res[0]["score"] == res[0]["score"] and res[0]["score"] == page.evaluate("G.earned") + 1000 + 29 * 400
    assert page.text_content("#end-title") == "Möhkäle hajosi! 🎉"
    # A phone's first score asks for a nickname only after the result has been on screen.
    assert page.evaluate("[window.later, window.asked || 0]") == [True, 0]
    page.wait_for_function("window.asked === 1", timeout=4000)
    assert page.evaluate("localStorage.getItem('ai-pelit:mohkale:peli')") is None
    assert page.evaluate("JSON.parse(localStorage.getItem('ai-pelit:mohkale:ennatys'))") == res[0]["score"]


def test_the_rock_hits_earth_after_day_30(site, context):
    page = open_game(site, context)
    new_game(page)
    page.evaluate("() => { AiPelitScores.submit = s => { window.sent = s; }; }")
    for day in range(1, 31):
        assert page.evaluate("G.day") == day
        leave(page)
        if day < 30:
            page.wait_for_function("!document.getElementById('shop').hidden")
            page.click("#go")
            page.wait_for_function("G.phase === 'dive' && !document.getElementById('leave').hidden")
    page.wait_for_function("!document.getElementById('end').hidden")
    res = page.evaluate("[G.result, window.sent]")
    assert not res[0]["won"] and res[0]["day"] == 30 and res[1] == res[0]["score"] == 0
    assert page.text_content("#end-title") == "Möhkäle osui Maahan"


def test_the_shop_sells_only_what_you_can_afford(site, context):
    page = open_game(site, context)
    new_game(page)
    page.evaluate("() => { G.dive.cargo[6] = 4 * VOX; }")
    leave(page)
    page.wait_for_function("!document.getElementById('shop').hidden")
    money = page.evaluate("G.money")
    btn = {u: page.locator(f'.up[data-id="{u}"]') for u in ["tool", "air", "bag", "jet", "ref", "guns"]}
    assert btn["bag"].is_enabled() and not btn["ref"].is_enabled()
    btn["bag"].click()
    st = page.evaluate("[G.money, G.up.bag, bagCap(), UP.bag.price[1]]")
    assert st[0] == money - st[3] and st[1] == 1 and st[2] == 20
    assert "Lastitila: taso 1" in page.text_content('.up[data-id="bag"]')


def test_the_guns_fire_every_night_once_bought(site, context):
    page = open_game(site, context)
    new_game(page)
    frozen(page)
    st = page.evaluate("""() => { endDay('home'); const none = G.report.night;
      G.money = 5000; buy('guns'); startDay(); endDay('home'); return [none, G.report.night, UP.guns.shots[1]]; }""")
    assert st[0] == 0 and st[1] > 10 and st[2] == 3


def test_a_reload_mid_dive_goes_on_from_the_same_spot(site, context):
    page = open_game(site, context)
    new_game(page)
    frozen(page)
    before = page.evaluate("""() => { const d = G.dive; removeCell(Math.floor(d.x * RES) + 12, Math.round(d.y * RES), 'dig'); d.cargo[3] = 2 * VOX; d.air = 30;
      G.look = Math.PI; saveRun(); return [G.day, d.x, d.y, d.air, cargoCount(d), encodeGrid(), G.look]; }""")
    page.reload()
    page.wait_for_function("!document.getElementById('menu').hidden")
    assert page.text_content("#resume") == "Jatka (päivä 1/30)"
    page.click("#resume")
    page.wait_for_function("G.phase === 'dive' && !document.getElementById('dig').hidden")
    frozen(page)
    after = page.evaluate("() => { const d = G.dive; return [G.day, d.x, d.y, d.air, cargoCount(d), encodeGrid(), G.look]; }")
    # The way the miner looks comes back too.
    assert after[0] == before[0] and after[4] == before[4] and after[5] == before[5] and after[6] == before[6]
    assert after[1] == pytest.approx(before[1], abs=0.3) and after[3] == pytest.approx(before[3], abs=2.5)


def test_a_reload_in_the_shop_keeps_the_money_and_the_rock(site, context):
    page = open_game(site, context)
    new_game(page)
    page.evaluate("() => { G.dive.cargo[5] = 6 * VOX; }")
    leave(page)
    page.wait_for_function("!document.getElementById('shop').hidden")
    before = page.evaluate("[G.day, G.money, G.mass]")
    page.reload()
    page.wait_for_function("!document.getElementById('menu').hidden")
    page.click("#resume")
    page.wait_for_function("!document.getElementById('shop').hidden")
    assert page.evaluate("[G.day, G.money, G.mass]") == before
    # A new game over a saved one asks first.
    page.evaluate("showMenu()")
    page.click("#new")
    assert page.locator("#confirm").is_visible()
    page.click("#confirm-no")
    assert page.evaluate("JSON.parse(localStorage.getItem('ai-pelit:mohkale:peli2')).day") == 2


def test_an_old_save_without_the_pad_is_not_offered(site, context):
    page = open_game(site, context)
    new_game(page)
    frozen(page)
    st = page.evaluate("""() => { const s = snapshot(); const noPad = Object.assign({}, s); delete noPad.pad;
      const noLook = Object.assign({}, s); delete noLook.look;
      localStorage.removeItem('ai-pelit:mohkale:peli2');
      localStorage.setItem('ai-pelit:mohkale:peli', JSON.stringify(noPad));
      return [restore(noPad), restore(noLook), restore(s)]; }""")
    assert st == [False, False, True]
    page.reload()
    page.wait_for_function("!document.getElementById('menu').hidden")
    assert page.locator("#resume").is_hidden()
    # The old save is left as it was: a new version never clears it.
    assert page.evaluate("localStorage.getItem('ai-pelit:mohkale:peli') !== null")


def test_a_stale_tab_never_writes_over_the_newer_run(site, context):
    """Two tabs on one phone: the tab that resumed last owns the run; the other stops."""
    a = open_game(site, context)
    new_game(a)
    a.click("#pause")
    b = context.new_page()
    b.errors = []
    b.on("pageerror", lambda e: b.errors.append(str(e)))
    b.goto(site.url + URL)
    b.wait_for_function("!document.getElementById('menu').hidden")
    b.click("#resume")
    b.wait_for_function("G.phase === 'dive' && !document.getElementById('dig').hidden")
    b.evaluate("() => { G.dive.cargo[5] = 6 * VOX; }")
    key = "JSON.parse(localStorage.getItem('ai-pelit:mohkale:peli2'))"
    # A's Jatka from its stale pause: it stops and shows the menu, and the save is still B's.
    a.click("#continue")
    a.wait_for_function("!document.getElementById('menu').hidden")
    assert a.locator("#dig").is_hidden()
    writer = b.evaluate("TAB")
    assert a.evaluate(key + ".writer") == writer
    # B comes home and sells; then A resumes in the shop and takes the run over.
    leave(b)
    b.wait_for_function("!document.getElementById('shop').hidden")
    money = b.evaluate("G.money")
    assert money > 0
    a.click("#resume")
    a.wait_for_function("!document.getElementById('shop').hidden")
    assert a.evaluate("G.money") == money
    # B's stale shop: a buy does nothing to the save and B goes to the menu.
    b.evaluate("() => { G.money = 99999; showShop(); }")
    b.locator("#ups button:not([disabled])").first.click()
    b.wait_for_function("!document.getElementById('menu').hidden")
    st = a.evaluate(key)
    assert st["money"] == money and all(v == 0 for v in st["up"].values()) and st["writer"] == a.evaluate("TAB")
    # And its Lähde does not start a day from the stale copy either.
    assert b.evaluate("G") is None
    assert a.errors == [] and b.errors == []


@pytest.mark.parametrize("size", [{"width": 360, "height": 640}, {"width": 390, "height": 844}, {"width": 740, "height": 360}])
def test_everything_fits_on_the_screen(site, context, size):
    page = open_game(site, context, size["width"], size["height"])
    inside = """(sel) => [...document.querySelectorAll(sel)].filter(e => !e.hidden && e.offsetParent !== null).every(e => {
      const r = e.getBoundingClientRect(); return r.left >= 0 && r.top >= 0 && r.right <= innerWidth + 0.5 && r.bottom <= innerHeight + 0.5; })"""
    assert page.evaluate(inside, "#menu button")
    new_game(page)
    assert page.evaluate(inside, "#hud, #dig, #leave")
    # The HUD row stays clear of the shared chips at the top.
    assert page.evaluate("document.getElementById('hud').getBoundingClientRect().top >= 40")
    page.evaluate("() => { G.dive.cargo[6] = 20 * VOX; }")
    leave(page)
    page.wait_for_function("!document.getElementById('shop').hidden")
    assert page.evaluate(inside, "#go, .up")
    assert page.errors == []


def test_turning_the_phone_mid_dive_keeps_the_dive(site, context):
    page = open_game(site, context)
    new_game(page)
    page.evaluate("() => { G.dive.cargo[2] = 3 * VOX; }")
    turn(page, {"width": 740, "height": 360})
    page.wait_for_function("innerWidth === 740 && VW === 740")
    assert page.evaluate("[G.phase, G.day, cargoCount(G.dive)]") == ["dive", 1, 3]
    assert page.locator("#dig").is_visible()
    turn(page, {"width": 360, "height": 740})
    page.wait_for_function("VW === 360")
    assert page.evaluate("G.phase") == "dive"
    assert page.errors == []


def test_pausing_stops_the_air_and_going_away_pauses(site, context):
    page = open_game(site, context)
    new_game(page)
    page.click("#pause")
    assert page.locator("#pause-panel").is_visible()
    a = page.evaluate("G.dive.air")
    page.wait_for_timeout(400)
    assert page.evaluate("G.dive.air") == a
    page.click("#continue")
    page.wait_for_function("!document.getElementById('dig').hidden")
    assert page.evaluate("JSON.parse(localStorage.getItem('ai-pelit:mohkale:peli2')).phase") == "dive"


def test_a_planned_run_can_win_but_lazy_play_cannot(site, context):
    """Rule 9: the win is reachable. A perfect planner wins in the second half of the month, a
    player who wastes 30 % of the air wins too, later; one who never digs always loses."""
    page = open_game(site, context)
    page.add_script_tag(content=PLANNER)
    for seed in (1, 2, 3):
        best = page.evaluate("s => planRun(s, 1)", seed)
        good = page.evaluate("s => planRun(s, 0.7)", seed)
        lazy = page.evaluate("s => planRun(s, 1, true)", seed)
        assert best["won"] and 11 <= best["day"] <= 20, (seed, best)
        assert good["won"] and best["day"] < good["day"] <= 28, (seed, good)
        assert not lazy["won"] and lazy["score"] == 0 and lazy["share"] > 0.9, (seed, lazy)
    # A perfect run's score is the best one can reach: about 20 000 to 23 000 points.
    assert 15000 < page.evaluate("planRun(1, 1).score") < 30000
    assert page.errors == []
