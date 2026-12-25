"""Möhkäle v5 (#605; the box's word is "Autokaivuu" in v5; v1 moved here, with ⛏ moved up and in in v2, ⛏ digging what blocks the walk in v3, and the Autokaivu box in v4): a side-view voxel rock heading for Earth, dug apart one day at a time.
The rock is made of small voxels, four to a unit each way (the owner's pick on the pull request).

The owner's words, pinned: a 2D game where a voxel-like rock is destroyed (#605); seen from the
side with gravity, 30 days of about a minute each (the owner's picks on the issue). The rest is
the approved spec: the left-thumb stick and the held ⛏ button, air, the lander and 🚀 Lähde, the
drone that saves a lost miner but not the cargo, loose pieces drifting off, the shop, the guns,
the win at 15 % and the loss after day 30, saves, turning the phone, and the high-score list."""
import math
import shutil

import pytest

from conftest import ROOT, turn

URL = "games/mohkale/v10/"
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
  const val = new Float64Array(N), hard = new Float64Array(N), need = new Uint8Array(N);
  const push = (c, i) => { heap.push([c, i]); let k = heap.length - 1; while (k > 0) { const p = (k - 1) >> 1; if (heap[p][0] <= heap[k][0]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let k = 0; for (;;) { const l = 2 * k + 1, r = l + 1; let m = k; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === k) break; [heap[m], heap[k]] = [heap[k], heap[m]]; k = m; } } return top; };
  const ret = (x, y) => Math.abs(x - homeX) * 0.22 + Math.max(0, y - homeY) * 0.17 + 2;
  // Each unit: the ore it holds (in money) and the time to cut it.
  // A unit holding rock too hard for the tool is a wall. Counted once a day; a unit dug or lost
  // as a piece is emptied as it goes.
  const empty = i => { val[i] = 0; hard[i] = 0; need[i] = 0; };
  for (let vy = 0; vy < NY; vy++) for (let vx = 0; vx < NX; vx++) {
    const t = grid[vy * NX + vx]; if (!t) continue;
    const i = ((vy / RES) | 0) * GW + ((vx / RES) | 0);
    val[i] += BLOCKS[t].value / VOX; hard[i] += BLOCKS[t].hard / VOX; need[i] = Math.max(need[i], BLOCKS[t].tool);
  }
  for (let guard = 0; guard < 200 && cargoCount(d) < bagCap(); guard++) {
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
        const j = ny * GW + nx;
        if (need[j] > G.up.tool) continue;
        const nc = c + MOVE + hard[j] / toolPower() / (G.up.tool >= 4 ? 2 : 1);
        if (nc < dist[j]) { dist[j] = nc; prev[j] = i; push(nc, j); }
      }
    }
    if (best < 0) break;
    air -= dist[best];
    const path = [];
    for (let i = best; i !== s && i >= 0; i = prev[i]) path.push(i);
    const e0 = events.length;
    for (const i of path.reverse()) {
      const ux = i % GW, uy = (i - ux) / GW, wide = G.up.tool >= 4 ? [[0, 0], [0, -1]] : [[0, 0]];
      for (const [ox, oy] of wide) {
        if (uy + oy < 0) continue;
        for (let vy = (uy + oy) * RES; vy < (uy + oy + 1) * RES; vy++) for (let vx = (ux + ox) * RES; vx < (ux + ox + 1) * RES; vx++) {
          const t = removeCell(vx, vy, 'dig');
          if (isOre(t) && cargoCount(d) < bagCap()) d.cargo[t]++;
        }
        empty((uy + oy) * GW + ux);
      }
    }
    px = best % GW; py = (best - px) / GW;
    detachNear(e0);
    for (let k = e0; k < events.length; k++) if (events[k].kind === 'piece') for (const c of events[k].cells) empty(((c.y / RES) | 0) * GW + ((c.x / RES) | 0));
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
    events.length = 0;
    if (G.phase === 'shop') shopAll();
  }
  return G.result;
};
"""


# The piece rule checked over the whole grid: slow, kept here only to check the game's own
# detachNear() (which looks round each cut) against it. Returns the pieces dropped.
WHOLE_DETACH = """() => {
window.detach = function () {
  const _lab = new Int32Array(NX * NY);
  _lab.fill(0);
  const comps = [];
  const stack = [];
  for (let i = 0; i < grid.length; i++) {
    if (!grid[i] || _lab[i]) continue;
    const id = comps.length + 1, cells = [];
    _lab[i] = id; stack.push(i);
    while (stack.length) {
      const j = stack.pop(); cells.push(j);
      if (grid[j] === PAD) cells.pad = true;
      const x = j % NX, y = (j - x) / NX;
      if (x > 0 && grid[j - 1] && !_lab[j - 1]) { _lab[j - 1] = id; stack.push(j - 1); }
      if (x < NX - 1 && grid[j + 1] && !_lab[j + 1]) { _lab[j + 1] = id; stack.push(j + 1); }
      if (y > 0 && grid[j - NX] && !_lab[j - NX]) { _lab[j - NX] = id; stack.push(j - NX); }
      if (y < NY - 1 && grid[j + NX] && !_lab[j + NX]) { _lab[j + NX] = id; stack.push(j + NX); }
    }
    comps.push(cells);
  }
  if (comps.length < 2) return 0;
  let big = 0;
  for (let k = 1; k < comps.length; k++) if (comps[k].length > comps[big].length) big = k;
  let n = 0;
  for (let k = 0; k < comps.length; k++) {
    if (k === big || comps[k].length > LOOSE_MAX || comps[k].pad) continue;
    n += dropPiece(comps[k]);
  }
  return n;
};
}"""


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
    page.evaluate(WHOLE_DETACH)
    return page


def new_game(page, seed=7, level=0):
    """Starts a run on a known rock through the menu's own button and the list of rocks (v7)."""
    page.evaluate(f"() => {{ const nr = newRun; window.newRun = (s, l) => nr(s === undefined ? {seed} : s, l); }}")
    page.click("#new")
    page.locator("#lv-list button").nth(level).click()
    skip(page)
    page.wait_for_function("G.phase === 'dive' && !document.getElementById('dig').hidden")


def skip(page):
    """Taps the screen during a flight, which skips it."""
    page.wait_for_function("!!flight")
    page.evaluate(TOUCH, ["#c", "pointerdown", 9, 180, 300])
    page.evaluate(TOUCH, ["#c", "pointerup", 9, 180, 300])


def leave(page, to_ship=True):
    """Taps 🚀 Lähde. The button pulses, so Playwright never finds it still: tap it where it is.
    Then skips the flight home and waits for the ship. (v7: Lähde shows once the miner has been
    out on the rock this day; the walk out and back has its own test.)"""
    page.evaluate("() => { G.dive.wasOut = true; }")
    page.wait_for_function("!document.getElementById('leave').hidden")
    box = page.locator("#leave").bounding_box()
    x, y = box["x"] + box["width"] / 2, box["y"] + box["height"] / 2
    page.touchscreen.tap(x, y)
    if to_ship:
        skip(page)
        page.wait_for_function("mode === 'ship' && !document.getElementById('ship').hidden")


def to_station(page, sid):
    """Puts the miner at a station on the deck (walking there has its own test)."""
    page.evaluate("id => { ship.x = STATIONS.find(s => s.id === id).x; ship.vx = 0; }", sid)
    # The card follows on the next frame: wait for the card drawn for this station.
    page.wait_for_function("id => !document.getElementById('card').hidden && shownAt && shownAt.id === id", arg=sid)


def go_down(page):
    """From the ship: the hatch's Laskeudu, the flight skipped, and the dive."""
    to_station(page, "hatch")
    page.click("#go")
    skip(page)
    page.wait_for_function("mode === 'dive' && G.phase === 'dive' && !document.getElementById('dig').hidden")


# Puts the miner on plain stone a little right of the pad: rock below and to the right, air above.
OFF_PAD = """() => {
  const d = G.dive, x = G.pad.x + 9, vx = Math.floor(x * RES); let y = 0; while (!solid(vx, y)) y++;
  for (let yy = y - 5 * RES; yy < y + 5 * RES; yy++) for (let xx = vx - 4 * RES; xx < vx + 5 * RES; xx++)
    grid[yy * NX + xx] = yy >= y || xx >= vx + 3 ? 1 : 0;
  d.x = x; d.y = y / RES; d.vx = d.vy = 0; d.ground = true; G.mass = countMass();
}"""
# The same with flat ground only, no wall to the right.
FLAT = OFF_PAD.replace(" || xx >= vx + 3", "")
# Flat ground with a low ceiling: rock from two units above the feet up.
# (v7: a wall at the far left ties the slab to the ground, else on a bigger world's rock it can float
# free and fly off as a loose piece at the first cut.)
CEILING = OFF_PAD.replace(" || xx >= vx + 3", " || yy < y - 2 * RES || xx < vx - 3 * RES")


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
    # v7: Lähde shows only once the miner has been out on the rock (the owner: no leaving at once).
    page.wait_for_timeout(300)
    assert page.locator("#hud").is_visible() and page.locator("#leave").is_hidden()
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


# The same ground with the wall on the left instead, as far from the miner.
LEFT_WALL = OFF_PAD.replace(" || xx >= vx + 3", " || xx < vx - 3")


def test_walking_into_a_wall_with_a_still_dig_thumb_digs_into_the_wall(site, context):
    """The owner (v2): walking into a wall and pressing ⛏ digs the way the wall stops the miner
    ("automaattisesti kaivaa siihen suuntaan, missä se seinä on"); and (v3) always the very rock
    that blocks the walk ("kaivaa aina sen kohdan seinästä joka estää etenemisen"), even with the
    thumb drifting on ⛏ (the owner's pick). Walking in the open keeps the thumb's look."""
    page = open_game(site, context)
    new_game(page)
    frozen(page)
    run = """([ground, sx, ax, ay, walk, steps]) => {
      eval(ground)();
      G.dive.up = -Math.PI / 2;  // each case starts upright, whatever the last one turned
      G.dive.wall = 0;  // and walks until its own wall (the last case's wall ended the walk at once)
      const d = G.dive, x0 = d.x, y0 = d.y, cut = [], keep = removeCell;
      G.look = Math.PI / 2;
      // Walk first (⛏ up), then press ⛏ and keep walking.
      Object.assign(ctl, { sx, sy: 0, dig: false, ax: 0, ay: 0 });
      for (let i = 0; i < walk && !(sx && walk > 20 && d.wall); i++) { d.air = 30; step(STEP); }
      Object.assign(ctl, { dig: true, ax, ay });
      window.removeCell = (x, y, why) => { if (why === 'dig') cut.push([(x + 0.5) / RES - d.x, (y + 0.5) / RES - d.y]); return keep(x, y, why); };
      for (let i = 0; i < steps && cut.length < 8; i++) { d.air = 30; step(STEP); }
      window.removeCell = keep;
      Object.assign(ctl, { sx: 0, dig: false, ax: 0, ay: 0 });
      return { look: Math.round(G.look * 180 / Math.PI), n: cut.length, wall: d.wall,
        right: cut.filter(([dx, dy]) => dx > 0.2).length, left: cut.filter(([dx, dy]) => dx < -0.2).length,
        down: cut.filter(([dx, dy]) => dy > -0.1 && Math.abs(dx) < 1).length, walked: d.x - x0 }; }"""
    # Walking right into the wall, a still thumb on ⛏: the look turns right and it digs the wall.
    st = page.evaluate(run, [OFF_PAD, 1, 0, 0, 40, 600])
    assert st["look"] == 0 and st["n"] >= 8 and st["right"] == st["n"], st
    # The same to the left.
    st = page.evaluate(run, [LEFT_WALL, -1, 0, 0, 40, 600])
    assert st["look"] == 180 and st["n"] >= 8 and st["left"] == st["n"], st
    # A plain wall where the frame leans against the voxel grid (round the rock), at many leans:
    # still dug straight ahead (a helper check found a higher lift tipping it up).
    lean = """([deg, h, gap]) => { const th = deg * Math.PI / 180, U = [Math.cos(th), Math.sin(th)], R = [-U[1], U[0]];
      const d = G.dive, fx = ROCK_CX + U[0] * ROCK_RX * 0.6, fy = ROCK_CY + U[1] * ROCK_RY * 0.6;
      const x0 = Math.floor((fx - 4) * RES), y0 = Math.floor((fy - 4) * RES);
      for (let y = y0; y < y0 + 8 * RES; y++) for (let x = x0; x < x0 + 8 * RES; x++) {
        const px = (x + 0.5) / RES - fx, py = (y + 0.5) / RES - fy, r = px * R[0] + py * R[1], u = px * U[0] + py * U[1];
        if (Math.abs(r) < 3.5 && Math.abs(u) < 3.5) grid[y * NX + x] = u < 0 || r >= 0.75 && u < h ? 1 : 0;
      }
      // Right against the wall: the grid's stair-step ground can stop a longer walk short of it.
      d.x = fx + R[0] * (0.75 - BR - gap); d.y = fy + R[1] * (0.75 - BR - gap); d.up = th; d.vx = d.vy = 0;
      while (hits(d.x, d.y, U)) { d.x += U[0] / 64; d.y += U[1] / 64; } // the grid's ground is a staircase
      d.ground = true; d.wall = 0; G.mass = countMass(); G.look = Math.PI / 2;
      Object.assign(ctl, { sx: 1, sy: 0, dig: false, ax: 0, ay: 0 });
      for (let i = 0; i < 120 && !d.wall; i++) { d.air = 30; step(STEP); }
      const wall = d.wall; ctl.dig = true; step(STEP); const look = Math.round(G.look * 180 / Math.PI);
      Object.assign(ctl, { sx: 0, dig: false }); return wall ? look : null; }"""
    looks = {deg: page.evaluate(lean, [deg, 9, 0.02]) for deg in range(0, 360, 10)}
    reached = {deg: a for deg, a in looks.items() if a is not None}
    assert len(reached) == len(looks) and set(reached.values()) == {0}, looks
    # A step a little too high to climb (a unit and a quarter): walking on into it with ⛏ held digs
    # its top edge and gets the miner past it, at every lean. (v1-v6 also pinned ⛏'s first aim from a
    # standstill, up at the edge; v7's walk climbs a voxel's step from a standstill too, a fix for a
    # miner that stood still at a low step neither walking nor digging, so that first aim is gone.)
    lean_past = lean.replace("""const wall = d.wall; ctl.dig = true; step(STEP); const look = Math.round(G.look * 180 / Math.PI);
      Object.assign(ctl, { sx: 0, dig: false }); return wall ? look : null; }""", """const r0 = d.x * R[0] + d.y * R[1]; ctl.dig = true;
      for (let i = 0; i < 360; i++) { d.air = 30; step(STEP); }
      Object.assign(ctl, { sx: 0, dig: false }); return d.x * R[0] + d.y * R[1] - r0; }""")
    assert lean_past != lean
    for deg in range(0, 360, 30):
        walked = page.evaluate(lean_past, [deg, 1.25, 0.1])
        assert walked > 1.5, (deg, walked)
    # Walking on open ground (a quarter second, inside the cleared patch): the look stays down.
    st = page.evaluate(run, [FLAT, 1, 0, 0, 15, 15])
    assert st["look"] == 90 and st["wall"] == 0 and st["walked"] > 0.5, st
    # The wall wins over a thumb slid or drifting on ⛏ (v3): down or up, it digs the wall.
    st = page.evaluate(run, [OFF_PAD, 1, 0, 1, 40, 600])
    assert st["look"] == 0 and st["n"] >= 8 and st["right"] == st["n"], st
    st = page.evaluate(run, [OFF_PAD, 1, 0.5, -0.5, 40, 600])
    assert st["look"] == 0 and st["n"] >= 8 and st["right"] == st["n"], st
    # Walking on into that step with ⛏ held gets the miner up and past it, as it does not
    # without ⛏.
    high = OFF_PAD.replace("yy >= y || xx >= vx + 3", "yy >= y || (xx >= vx + 3 && yy >= y - 5)")
    past = """([ground, dig]) => { eval(ground)(); const d = G.dive; d.up = -Math.PI / 2; G.look = Math.PI / 2;
      const x0 = d.x;
      Object.assign(ctl, { sx: 1, sy: 0, dig: false, ax: 0, ay: 0 });
      for (let i = 0; i < 360; i++) { d.air = 30; ctl.dig = dig && !!d.wall || ctl.dig; step(STEP); }
      Object.assign(ctl, { sx: 0, dig: false }); return { walked: d.x - x0 }; }"""
    st = page.evaluate(past, [high, False])
    assert st["walked"] < 0.5, st
    st = page.evaluate(past, [high, True])
    assert st["walked"] > 1.2, st
    # A low wall, half a unit: on the ground the walk steps up it, so it is no wall; in the air
    # beside it, below its top, the walk cannot step up, so it is one, and ⛏ digs into its top. Walking on open ground above stays no wall, voxel steps and all.
    low = OFF_PAD.replace("yy >= y || xx >= vx + 3", "yy >= y || (xx >= vx + 3 && yy >= y - 2)")
    beside = """([ground, air]) => { eval(ground)(); const d = G.dive; d.up = -Math.PI / 2;
      const vx = Math.floor(d.x * RES); d.x = (vx + 3) / RES - BR - 0.01; d.y -= air; d.ground = !air;
      Object.assign(ctl, { sx: 1, sy: 0, dig: false, ax: 0, ay: 0 }); step(STEP);
      const wall = d.wall; ctl.dig = true; step(STEP); const look = Math.round(G.look * 180 / Math.PI);
      Object.assign(ctl, { sx: 0, dig: false }); return { wall, look }; }"""
    page.evaluate("G.look = Math.PI / 2")
    assert page.evaluate(beside, [low, 0]) == {"wall": 0, "look": 90}
    st = page.evaluate(beside, [low, 0.1])
    assert st["wall"] == 1 and 0 <= st["look"] < 90, st  # ahead, level or down to its top
    # Standing at the wall, not walking: a still thumb keeps the look it had.
    st = page.evaluate(run, [OFF_PAD, 0, 0, 0, 0, 120])
    assert st["look"] == 90, st
    assert page.errors == []


def test_the_dig_stick_sits_up_and_in_so_a_thumb_can_aim_down(site, context):
    """The owner (v2): ⛏ was too low and too far right to slide the thumb down on it ("se on tosi
    hankala nyt saada osoittaa alaspäin"); it sits higher and nearer the middle, upright and sideways,
    with a whole stick's slide of room below it. In v4 it is low again ("kaivuunappia voi nyt siirtää
    alemmas"): the left stick aims down now. The leave button is never on ⛏: above it upright,
    in the corner beside it sideways, and always off the walk stick's side."""
    page = open_game(site, context)
    new_game(page)
    frozen(page)
    page.evaluate(OFF_PAD)
    for w, h in ((360, 740), (360, 640), (390, 844), (320, 568), (740, 360)):
        turn(page, {"width": w, "height": h})
        page.wait_for_function(f"innerWidth === {w} && innerHeight === {h}")
        page.evaluate("document.getElementById('leave').hidden = false")
        box, leave = page.locator("#dig").bounding_box(), page.locator("#leave").bounding_box()
        cx, cy = box["x"] + box["width"] / 2, box["y"] + box["height"] / 2
        room = page.evaluate("STICK_R")
        # Low on the screen (the owner, v4: the left stick aims down now), still with room below
        # for a full slide down, and off the screen's right edge.
        assert cy >= (0.8 if h > w else 0.7) * h and h - cy >= room, (w, h, cy)
        assert w - (box["x"] + box["width"]) >= 0.18 * w, (w, h, box)
        assert cx <= 0.75 * w, (w, h, cx)
        # The leave button is on the screen and never on ⛏: above it upright, in the corner
        # beside it sideways (above it there sits the rock map).
        assert leave["y"] >= 0 and leave["y"] + leave["height"] <= h, (w, h, leave)
        apart = (leave["y"] + leave["height"] <= box["y"] or leave["y"] >= box["y"] + box["height"]
                 or leave["x"] >= box["x"] + box["width"] or leave["x"] + leave["width"] <= box["x"])
        assert apart, (w, h, leave, box)
        if h > w:
            assert leave["y"] + leave["height"] <= box["y"], (w, h, leave, box)
        # A walk thumb starts on the left 62 % (ui.js); Lähde stays right of it, so a walk never ends the day.
        # Even at its biggest while it pulses (scale 1.06), with room to spare, and its label whole.
        assert leave["x"] - 0.03 * leave["width"] >= 0.62 * w + 4, (w, h, leave)
        # The label is whole, also in a font a fifth wider than this machine's (CI's and phones' differ).
        fits = """(k => { const b = document.getElementById('leave'); b.style.fontSize = (18 * k) + 'px';
          const ok = b.scrollWidth <= b.clientWidth && b.scrollHeight <= b.clientHeight; b.style.fontSize = ''; return ok; })"""
        assert page.evaluate(fits, 1) and page.evaluate(fits, 1.2), (w, h)
        # A thumb slid a whole stick's reach straight down from the middle of ⛏ digs down.
        page.evaluate(TOUCH, ["#dig", "pointerdown", 2, cx, cy])
        page.evaluate(TOUCH, ["#dig", "pointermove", 2, cx, cy + room])
        assert page.evaluate("[ctl.ax, ctl.ay]") == [0, 1]
        page.evaluate("() => { for (let i = 0; i < 30; i++) step(STEP); }")
        assert page.evaluate("Math.round(G.look * 180 / Math.PI)") == 90
        page.evaluate(TOUCH, ["#dig", "pointerup", 2, cx, cy + room])
    assert page.errors == []


def test_autokaivu_under_dig_lets_the_left_thumb_alone_dig(site, context):
    """The owner (v4): an auto-dig box right under ⛏ ("täppä siinä kaivamisnapin alla"), so the game
    plays with the left thumb alone ("voi pelata vain vasemmalla peukulla"). With it on, walking into
    a wall digs the rock that blocks the walk (as ⛏ held does), the stick pulled down digs down, and
    (the owner, on the pull request) flying up into a ceiling digs it; with it off, the left thumb
    never digs. ⛏ pressed with a still thumb digs the same way (the owner). The choice stays on the phone."""
    page = open_game(site, context)
    new_game(page)
    frozen(page)
    # Under ⛏ at every size, on the screen and off Lähde.
    for w, h in ((360, 740), (360, 640), (390, 844), (320, 568), (740, 360)):
        turn(page, {"width": w, "height": h})
        page.wait_for_function(f"innerWidth === {w} && innerHeight === {h}")
        page.evaluate("document.getElementById('leave').hidden = false")
        box, dig, leave = (page.locator(s).bounding_box() for s in ("#auto", "#dig", "#leave"))
        assert box["y"] >= dig["y"] + dig["height"] and box["y"] + box["height"] <= h, (w, h, box, dig)
        assert box["x"] <= dig["x"] + dig["width"] / 2 <= box["x"] + box["width"], (w, h, box, dig)
        assert box["x"] + box["width"] <= w and box["height"] >= 32, (w, h, box)
        # Right of the walk stick's side (the left 62 %), so a walk thumb never ticks it.
        assert box["x"] >= 0.62 * w + 4, (w, h, box)
        apart = (leave["y"] + leave["height"] <= box["y"] or leave["y"] >= box["y"] + box["height"]
                 or leave["x"] >= box["x"] + box["width"] or leave["x"] + leave["width"] <= box["x"])
        assert apart, (w, h, leave, box)
        page.evaluate("document.getElementById('leave').hidden = true")
    turn(page, {"width": 360, "height": 740})
    page.wait_for_function("innerWidth === 360")
    run = """([ground, sx, sy, steps]) => {
      eval(ground)();
      G.dive.up = -Math.PI / 2; G.look = 0;
      const d = G.dive, cut = [], keep = removeCell;
      window.removeCell = (x, y, why) => { if (why === 'dig') cut.push([(x + 0.5) / RES - d.x, (y + 0.5) / RES - d.y]); return keep(x, y, why); };
      Object.assign(ctl, { sx, sy, dig: false, ax: 0, ay: 0 });
      for (let i = 0; i < steps && cut.length < 8; i++) { d.air = 30; step(STEP); }
      window.removeCell = keep;
      Object.assign(ctl, { sx: 0, sy: 0 });
      return { n: cut.length, right: cut.filter(([dx, dy]) => dx > 0.2).length,
        down: cut.filter(([dx, dy]) => dy > -0.1 && Math.abs(dx) < 1).length,
        up: cut.filter(([dx, dy]) => dy < -0.6 && Math.abs(dx) < 1).length, look: Math.round(G.look * 180 / Math.PI) }; }"""
    # Off (a new phone's choice): walking into the wall or pulling down digs nothing.
    assert page.evaluate("ctl.auto") is False
    assert page.evaluate(run, [OFF_PAD, 1, 0, 300])["n"] == 0
    assert page.evaluate(run, [FLAT, 0, 1, 300])["n"] == 0
    # A tap on the box turns it on, and it is kept.
    b = page.locator("#auto").bounding_box()
    page.touchscreen.tap(b["x"] + b["width"] / 2, b["y"] + b["height"] / 2)
    assert page.evaluate("[ctl.auto, localStorage.getItem('ai-pelit:mohkale:autokaivu')]") == [True, "true"]
    # On: walking right into the wall digs the wall in front.
    st = page.evaluate(run, [OFF_PAD, 1, 0, 600])
    assert st["n"] >= 8 and st["right"] == st["n"] and st["look"] == 0, st
    # The stick pulled down digs straight down, also a little off straight down.
    for sx in (0, 0.3):
        st = page.evaluate(run, [FLAT, sx, 1, 600])
        assert st["n"] >= 8 and st["down"] == st["n"] and st["look"] == 90, (sx, st)
    # The stick aslant down at a step half a unit high: no climbing, it digs into the step; level,
    # the walk climbs it as before (the owner, v4).
    step_up = """([ground, sy]) => { eval(ground)(); const d = G.dive; d.up = -Math.PI / 2; const vx = Math.floor(d.x * RES) + 3,
      vy = Math.round(d.y * RES); for (let yy = vy - 2; yy < vy; yy++) for (let xx = vx; xx < vx + 4 * RES; xx++) grid[yy * NX + xx] = 1;
      G.mass = countMass(); const y0 = d.y, m0 = G.mass; Object.assign(ctl, { sx: 0.8, sy, dig: false, ax: 0, ay: 0 });
      for (let i = 0; i < 240; i++) { d.air = 30; step(STEP); } Object.assign(ctl, { sx: 0, sy: 0 });
      return { up: +(y0 - d.y).toFixed(2), dug: m0 - G.mass }; }"""
    st = page.evaluate(step_up, [FLAT, 0.5])
    assert st["up"] < 0.1 and st["dug"] > 0, st
    st = page.evaluate(step_up, [FLAT, 0])
    assert st["up"] >= 0.45, st
    # Nearly straight down with a little sideways (a helper check): no wall to dig, so it climbs.
    step_in = step_up.replace("sx: 0.8", "sx: 0.2")
    for sy in (0.4, 0.45):
        st = page.evaluate(step_in, [FLAT, sy])
        assert st["up"] >= 0.45, (sy, st)
    # Flying up under a ceiling digs it, straight above.
    st = page.evaluate(run, [CEILING, 0, -1, 600])
    assert st["n"] >= 8 and st["up"] == st["n"] and st["look"] == -90, st
    # A gentle climb (the jetpack on from -0.3) digs the ceiling too (a helper check).
    st = page.evaluate(run, [CEILING, 0, -0.4, 600])  # slower: the gentle jet presses less often
    assert st["n"] >= 4 and st["up"] == st["n"] and st["look"] == -90, st
    # Walking on open ground and flying in the open dig nothing.
    assert page.evaluate(run, [FLAT, 1, 0, 30])["n"] == 0
    assert page.evaluate(run, [FLAT, 0, -1, 30])["n"] == 0
    # The real thumb on the left half: pulled down, it digs.
    page.evaluate(FLAT)
    page.evaluate("() => { G.dive.up = -Math.PI / 2; }")
    page.evaluate(TOUCH, ["#c", "pointerdown", 1, 80, 500])
    page.evaluate(TOUCH, ["#c", "pointermove", 1, 80, 600])
    n0 = page.evaluate("G.mass")
    page.evaluate("() => { for (let i = 0; i < 120; i++) { G.dive.air = 30; step(STEP); } }")
    assert page.evaluate("G.mass") < n0
    page.evaluate(TOUCH, ["#c", "pointerup", 1, 80, 600])
    # ⛏ still digs the way its thumb looks, with the box on.
    page.evaluate("() => { G.look = 0; }")
    d = page.locator("#dig").bounding_box()
    cx, cy = d["x"] + d["width"] / 2, d["y"] + d["height"] / 2
    page.evaluate(TOUCH, ["#dig", "pointerdown", 2, cx, cy])
    page.evaluate(TOUCH, ["#dig", "pointermove", 2, cx - 60, cy])
    page.evaluate("() => { for (let i = 0; i < 10; i++) step(STEP); }")
    assert page.evaluate("Math.round(G.look * 180 / Math.PI)") == 180
    page.evaluate(TOUCH, ["#dig", "pointerup", 2, cx - 60, cy])
    # A wobbling stick keeps the work earned so far (a helper check): a frame off the dig way loses nothing.
    wob = """([ground]) => { eval(ground)(); G.dive.up = -Math.PI / 2; const d = G.dive;
      Object.assign(ctl, { sx: 0, sy: 1, dig: false, ax: 0, ay: 0 }); step(STEP); step(STEP);
      const b0 = d.dig && d.dig.bank; ctl.sy = 0.45; step(STEP); ctl.sy = 1; step(STEP);
      const b1 = d.dig && d.dig.bank; ctl.sy = 0; for (let i = 0; i < 40; i++) step(STEP);
      return [b0, b1, d.dig]; }"""
    b0, b1, gone = page.evaluate(wob, [FLAT])
    assert b0 > 0 and b1 > b0 and gone is None, (b0, b1, gone)
    # Flying up a shaft in the real rock, the stick straight up or leaning into a side, never sticks
    # (the owner, v4: "jää jumiin ... olin menossa ylöspäin ja ei mene"). At the rock's lean the cut
    # shaft's side voxels graze the round body, and the stick's sideways part used to cancel the climb.
    shaft = """sx => { const d = G.dive, vx = Math.floor((G.pad.x + 9) * RES); let y = 0; while (!solid(vx, y)) y++;
      y += 4 * RES;
      for (let yy = y - 4; yy < y; yy++) for (let xx = vx - 6; xx < vx + 6; xx++) grid[yy * NX + xx] = 0;
      G.mass = countMass(); d.x = (vx + 0.5) / RES; d.y = y / RES; d.vx = d.vy = 0; d.up = -Math.PI / 2; d.ground = true;
      for (let i = 0; i < 30; i++) step(STEP);
      const y0 = d.y; Object.assign(ctl, { sx, sy: -1, dig: false, ax: 0, ay: 0 });
      const at = []; for (let i = 0; i < Math.round(6 / STEP); i++) { d.air = 30; step(STEP); if (i % 60 === 59) at.push(y0 - d.y); }
      Object.assign(ctl, { sx: 0, sy: 0 }); return at; }"""
    for sx in (0, -0.3, 0.3, -0.6):
        at = page.evaluate(shaft, sx)
        assert at[-1] > 2.3 and all(b > a + 0.1 for a, b in zip(at[:4], at[1:5])), (sx, at)
    # ⛏ held with a still thumb digs as Autokaivu does, the box on or off (the owner, v4): the
    # stick pulled down digs down, pushed up under a ceiling digs the ceiling; a slid thumb aims.
    page.evaluate("() => { autoBox.click(); }")
    assert page.evaluate("ctl.auto") is False
    press = run.replace("dig: false, ax: 0, ay: 0 }", "dig: true, ax: 0, ay: 0 }")
    st = page.evaluate(press, [FLAT, 0, 1, 600])
    assert st["n"] >= 8 and st["down"] == st["n"] and st["look"] == 90, st
    st = page.evaluate(press, [CEILING, 0, -1, 600])
    assert st["n"] >= 8 and st["up"] == st["n"] and st["look"] == -90, st
    slid = run.replace("dig: false, ax: 0, ay: 0 }", "dig: true, ax: 1, ay: 0 }")
    assert page.evaluate(slid, [FLAT, 0, 1, 30])["look"] == 0
    page.evaluate("() => { ctl.dig = false; ctl.ax = 0; autoBox.click(); }")
    assert page.evaluate("ctl.auto") is True
    # Kept for the next visit, and the box shows it.
    page.evaluate("saveRun()")
    page.reload()
    page.wait_for_function("typeof G !== 'undefined' && !document.getElementById('menu').hidden")
    assert page.evaluate("[ctl.auto, document.getElementById('auto-on').checked]") == [True, True]
    assert page.errors == []


def test_the_day_one_controls_tip_follows_the_autokaivu_box(site, context):
    """A review: ticking or unticking Autokaivu while day one's controls tip shows switches the tip's
    words at once, both ways, and the tip still ends on time."""
    page = open_game(site, context)
    new_game(page)
    text = "document.getElementById('hint').textContent"
    page.wait_for_function(f"{text}.startsWith('Vasen peukalo')")
    b = page.locator("#auto").bounding_box()
    tap = lambda: page.touchscreen.tap(b["x"] + b["width"] / 2, b["y"] + b["height"] / 2)
    # The owner, v5: the box's word is "Autokaivuu".
    assert page.locator("#auto").inner_text().strip() == "Autokaivuu"
    # The word and the tick fit inside the box with room, also with the phone's text a size up
    # (a helper check: "Autokaivuu" ended flush with the box's edge).
    fit = """() => { const box = document.getElementById('auto').getBoundingClientRect(), r = document.createRange();
      r.selectNodeContents(document.getElementById('auto')); const t = r.getBoundingClientRect();
      return [t.left - box.left, box.right - t.right]; }"""
    for size in ("", "15px"):
        page.evaluate(f"document.getElementById('auto').style.fontSize = '{size}'")
        left, right = page.evaluate(fit)
        assert left >= 3 and right >= 3, (size, left, right)
    page.evaluate("document.getElementById('auto').style.fontSize = ''")
    tap()
    assert page.evaluate(text).startswith("Autokaivuu:"), page.evaluate(text)
    tap()
    assert page.evaluate(text).startswith("Vasen peukalo"), page.evaluate(text)
    page.wait_for_function(f"{text} === ''", timeout=12000)
    assert page.errors == []


def test_autokaivu_with_the_stick_aslant_down_never_stands_still(site, context):
    """The owner, v4: with the stick a little aslant down the miner sometimes had nothing to dig
    and did not move either, "se jää vaan siihen". Climbing no steps, each such stop is now dug,
    slid out of, or (the pad, too hard rock) climbed: all round the rock, never half a second
    still unless the pick is cutting or the rock is too hard."""
    page = open_game(site, context)
    res = page.evaluate("""() => {
      const bad = []; let runs = 0;
      for (let seed = 1; seed <= 6; seed++) {
        newRun(seed); startDay(); G.phase = 'dive'; stop(); ctl.auto = true;
        for (let r = 0; r < 25; r++) {
          const d = G.dive, rnd = mulberry(seed * 100 + r);
          const a = rnd() * 6.283; let x = ROCK_CX + Math.cos(a) * 60, y = ROCK_CY + Math.sin(a) * 60;
          for (let i = 0; i < 600 && !solid(Math.floor(x * RES), Math.floor(y * RES)); i++) { x -= Math.cos(a) * 0.1; y -= Math.sin(a) * 0.1; }
          d.x = x + Math.cos(a) * 0.3; d.y = y + Math.sin(a) * 0.3; d.vx = d.vy = 0; d.up = a; d.stun = 0;
          for (let i = 0; i < 60; i++) { d.air = 30; step(STEP); }
          const sx = (rnd() < 0.5 ? -1 : 1) * (0.5 + rnd() * 0.45), sy = 0.3 + rnd() * 0.45;
          Object.assign(ctl, { sx, sy, dig: false, ax: 0, ay: 0 });
          let px = d.x, py = d.y, pm = G.mass, still = 0, worst = 0;
          for (let i = 0; i < Math.round(5 / STEP); i++) {
            d.air = 30; step(STEP);
            if (Math.hypot(d.x - px, d.y - py) < 1e-4 && G.mass === pm && !(d.dig && (d.dig.p > 0 || d.dig.tough))) still += STEP; else still = 0;
            worst = Math.max(worst, still); px = d.x; py = d.y; pm = G.mass;
          }
          runs++;
          if (worst > 0.5) bad.push({ seed, r, sx, sy, worst });
          Object.assign(ctl, { sx: 0, sy: 0 });
        }
      }
      return { runs, bad };
    }""")
    assert res["runs"] == 150 and res["bad"] == [], res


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
      // Any angle is kept (v7, the owner: "Poista 15 asteen raja"; v1-v6 rounded it). A still
      // thumb keeps the last look. (No dive is passed, so the left stick's v4 aims, at a wall,
      // down or up, are left out here; the Autokaivu test plays those.)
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
    assert res["angles"] == [0, 0, -90, -90, 45, 135, 6, 6]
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
      const b0 = d.dig.bank;
      // The thumb slips one step of aim: the strip still overlaps, so the progress is kept.
      ctl.ax = 0.55; ctl.ay = 0.83; step(STEP);
      return { p0: b0, p1: d.dig.bank, a: Math.round(d.dig.a * 180 / Math.PI) };
    }""")
    # The work earned so far is kept, and grows on.
    assert res["a"] == 56 and res["p1"] > res["p0"] > 0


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


def test_the_rock_is_twice_as_wide_as_at_first(site, context):
    """The owner's words: a bigger asteroid ("asteroidista suurempi"); the owner picked twice as
    wide (and so about four times the rock) on the pull request."""
    page = open_game(site, context)
    new_game(page)
    st = page.evaluate("[GW, GH, ROCK_RX, ROCK_RY, G.massStart, LOST_R]")
    # v7: the world grew to fit the biggest of the new rocks; Möhkäle itself is the same size.
    assert st[:4] == [256, 232, 80, 60], st
    assert st[4] > 4 * 40000 and st[5] > st[2] * 1.4, st
    assert page.errors == []


def test_deeper_ground_needs_a_better_tool(site, context):
    """The owner's words: ground deeper down that needs another tool to dig ("maa ainesta
    syvemmällä mihin tarvitsee eri aseen"). Basalt needs the sledgehammer, granite the drill,
    obsidian the laser; a weaker tool clinks, says which tool it needs and cuts nothing."""
    page = open_game(site, context)
    new_game(page)
    layers = page.evaluate("""() => {
      // The layers lie by depth: none of them near the surface, obsidian only near the core.
      const out = { 1: [], 8: [], 9: [], 10: [] };
      for (let vy = 0; vy < NY; vy += 3) for (let vx = 0; vx < NX; vx += 3) {
        const t = grid[vy * NX + vx];
        if (out[t]) out[t].push(Math.hypot((vx / RES - ROCK_CX) / ROCK_RX, (vy / RES - ROCK_CY) / ROCK_RY));
      }
      const r = a => [Math.min(...a), Math.max(...a)].map(v => +v.toFixed(2));
      return { stone: r(out[1]), basalt: r(out[8]), granite: r(out[9]), obsidian: r(out[10]) };
    }""")
    assert layers["obsidian"][1] < layers["granite"][1] < layers["basalt"][1] < layers["stone"][1], layers
    assert layers["obsidian"][1] < 0.4 and layers["stone"][0] > 0.55, layers
    frozen(page)
    page.evaluate(FLAT)
    res = page.evaluate("""() => {
      const d = G.dive, x = d.x, y = d.y, out = [];
      const ground = t => { for (let vy = Math.round(y * RES); vy < Math.round(y * RES) + 3 * RES; vy++)
        for (let vx = Math.floor((x - 2) * RES); vx < Math.ceil((x + 2) * RES); vx++) grid[vy * NX + vx] = t; };
      for (const [t, need] of [[8, 1], [9, 2], [10, 3]]) for (const l of [need - 1, need]) {
        ground(t); G.mass = countMass(); G.up.tool = l; d.dig = null; G.look = Math.PI / 2; ctl.dig = true; events.length = 0;
        const m0 = G.mass;
        for (let i = 0; i < 240; i++) { d.x = x; d.y = y; d.vx = d.vy = 0; d.air = 30; step(STEP); }
        ctl.dig = false;
        const tough = events.filter(e => e.kind === 'tough');
        handleEvents();
        out.push({ t, l, cut: m0 - G.mass, tough: tough.length, need: tough.length ? tough[0].need : null,
          hint: document.getElementById('hint').textContent });
        d.dig = null; step(STEP); events.length = 0;
      }
      // The guns take any of it.
      ground(10); G.mass = countMass(); const m1 = G.mass; blast(x, y + 1, 1, 'gun');
      return { out, gun: m1 - G.mass };
    }""")
    names = page.evaluate("UP.tool.levels")
    for r in res["out"]:
        if r["l"] < BLOCK_TOOL[r["t"]]:
            assert r["cut"] == 0 and r["tough"] == 1 and r["need"] == r["l"] + 1, r
            assert names[r["need"]] in r["hint"], r
        else:
            assert r["cut"] > 0 and r["tough"] == 0, r
    assert res["gun"] > 0
    assert page.errors == []


BLOCK_TOOL = {8: 1, 9: 2, 10: 3}


def test_a_thin_hard_layer_hides_the_ore_behind_it(site, context):
    """A strip of rock too hard for the tool stops the cut: the soft ore behind it is not reached,
    by any tool shape, until the tool is good enough for the hard rock."""
    page = open_game(site, context)
    new_game(page)
    frozen(page)
    page.evaluate(FLAT)
    res = page.evaluate("""() => {
      const d = G.dive, x = d.x, y = d.y, vy0 = Math.round(y * RES), out = [];
      // One voxel of basalt right under the feet, iron below it.
      const ground = () => { for (let vy = vy0; vy < vy0 + 3 * RES; vy++)
        for (let vx = Math.floor((x - 2) * RES); vx < Math.ceil((x + 2) * RES); vx++) grid[vy * NX + vx] = vy === vy0 ? 8 : 2; };
      for (const l of [0, 1]) for (const tool of [TOOLS[0], TOOLS[1], TOOLS[3]]) {
        ground(); G.up.tool = l; d.x = x; d.y = y;
        const st = digTarget(d, (G.look = Math.PI / 2, digDir(d)), tool);
        const types = st && st.cells ? [...new Set(st.cells.filter((_, i) => i % 2 === 0).map((vx, i) => grid[st.cells[2 * i + 1] * NX + vx]))] : [];
        out.push({ l, tool: tool.id, tough: st ? st.tough || 0 : null, types });
      }
      // Played: with the pick the iron under the basalt stays.
      ground(); G.mass = countMass(); G.up.tool = 0; d.dig = null; ctl.dig = true; const iron = () => { let n = 0;
        for (let vy = vy0; vy < vy0 + 3 * RES; vy++) for (let vx = Math.floor((x - 2) * RES); vx < Math.ceil((x + 2) * RES); vx++) n += grid[vy * NX + vx] === 2; return n; };
      const i0 = iron();
      for (let i = 0; i < 240; i++) { d.x = x; d.y = y; d.vx = d.vy = 0; d.air = 30; step(STEP); }
      ctl.dig = false;
      return { out, ironCut: i0 - iron() };
    }""")
    for r in res["out"]:
        if r["l"] == 0:
            assert r["tough"] == 1 and r["types"] == [], r
        else:
            assert r["tough"] == 0 and 8 in r["types"], r
    assert res["ironCut"] == 0, res
    assert page.errors == []


def test_the_deep_ores_sell(site, context):
    """The owner's words: more ores ("lisä malmeja"): platinum and iridium, deep and worth most."""
    page = open_game(site, context)
    new_game(page)
    st = page.evaluate("""() => {
      const deep = t => { let n = 0, q = 0; for (let vy = 0; vy < NY; vy++) for (let vx = 0; vx < NX; vx++) if (grid[vy * NX + vx] === t) {
        n++; q = Math.max(q, Math.hypot((vx / RES - ROCK_CX) / ROCK_RX, (vy / RES - ROCK_CY) / ROCK_RY)); } return [n, +q.toFixed(2)]; };
      const d = G.dive; d.cargo[11] = 2 * VOX; d.cargo[12] = 1 * VOX;
      return { pt: deep(11), ir: deep(12), n: cargoCount(d), want: Math.round((2 * BLOCKS[11].value + BLOCKS[12].value) * priceOf(1)),
        v: [BLOCKS[11].value, BLOCKS[12].value, BLOCKS[6].value], tools: [BLOCKS[11].tool, BLOCKS[12].tool] };
    }""")
    assert st["pt"][0] > 500 and st["ir"][0] > 200 and st["pt"][1] < 0.6 and st["ir"][1] < 0.4, st
    assert st["n"] == 3 and st["v"][1] > st["v"][2] and st["tools"] == [2, 3], st
    page.evaluate("() => dayOver('home')")
    assert page.evaluate("G.report.sold") == st["want"]
    assert page.errors == []


def test_the_piece_check_near_a_cut_agrees_with_the_whole_rock(site, context):
    """The phone speed-up: after a cut only the rock round it is searched for loose pieces. It must
    find exactly what a search of the whole rock finds, for small rings (they drift off) and big
    ones (they stay), and for shells."""
    page = open_game(site, context)
    new_game(page)
    frozen(page)
    res = page.evaluate("""() => {
      const r = mulberry(5), out = { diff: 0, dropped: 0, kept: 0 };
      for (let k = 0; k < 40; k++) {
        const e0 = events.length, a = r() * 6.28, s = surfaceAt(a), cx = ROCK_CX + (s.x - ROCK_CX) * (0.5 + r() * 0.4), cy = ROCK_CY + (s.y - ROCK_CY) * (0.5 + r() * 0.4);
        if (k % 3 === 2) blast(s.x, s.y, 1 + r() * 4, 'gun');
        else {
          // A ring two voxels thick round (cx, cy): what is inside is cut free.
          const rad = 2 + r() * 10;
          for (let vy = Math.floor((cy - rad - 1) * RES); vy <= (cy + rad + 1) * RES; vy++) for (let vx = Math.floor((cx - rad - 1) * RES); vx <= (cx + rad + 1) * RES; vx++) {
            const dd = Math.hypot((vx + 0.5) / RES - cx, (vy + 0.5) / RES - cy);
            if (dd >= rad && dd < rad + 0.5) removeCell(vx, vy, 'dig');
          }
        }
        const before = grid.slice(), m = G.mass;
        const n = detachNear(e0); const near = grid.slice();
        grid.set(before); G.mass = m; detach();
        for (let i = 0; i < grid.length; i++) if (grid[i] !== near[i]) out.diff++;
        if (n) out.dropped++; else if (k % 3 !== 2) out.kept++;
        grid.set(near); G.mass = countMass(); events.length = 0;
      }
      return out;
    }""")
    assert res["diff"] == 0 and res["dropped"] >= 5 and res["kept"] >= 5, res
    assert page.errors == []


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
    st = page.evaluate("[G.report.sold, G.money, G.day, Math.round(BLOCKS[3].value * 5 * priceOf(1))]")
    assert st[0] == st[1] == st[3] > 0 and st[2] == 2
    assert "myit malmia" in page.text_content("#report-lines")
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
    skip(page)
    page.wait_for_function("mode === 'ship'")
    assert "Happi loppui" in page.text_content("#report-lines")


def test_drifting_into_space_loses_the_cargo(site, context):
    """Gravity pulls toward the centre, so a miner is lost only far out: LOST_R from it, any way."""
    page = open_game(site, context)
    new_game(page)
    frozen(page)
    st = page.evaluate("""() => {
      const d = G.dive, out = [];
      // Just inside LOST_R the miner is still on the day; just outside, on every side, it is lost.
      for (const a of [0, 1.6, 3.1, 4.7]) {
        const r = LOST_R - 1; d.x = ROCK_CX + Math.cos(a) * r; d.y = ROCK_CY + Math.sin(a) * r;
        d.vx = d.vy = 0; d.ground = false; out.push(step(STEP));
        d.x = ROCK_CX + Math.cos(a) * (LOST_R + 1); d.y = ROCK_CY + Math.sin(a) * (LOST_R + 1); out.push(step(STEP));
      }
      d.cargo[5] = 3 * VOX; dayOver('space');
      return { out, sold: G.report.sold };
    }""")
    assert st["out"] == [None, "space"] * 4 and st["sold"] == 0
    skip(page)
    page.wait_for_function("mode === 'ship'")
    assert "avaruuteen" in page.text_content("#report-lines")


def test_the_air_runs_inside_the_lander_too(site, context):
    """v7 (the owner): the air runs in the lander as outside, a second a second."""
    page = open_game(site, context)
    new_game(page)
    frozen(page)
    a = page.evaluate("""() => { const d = G.dive, a0 = d.air; for (let i = 0; i < 120; i++) step(STEP);
      const inside = a0 - d.air; d.x += 5; const a1 = d.air; for (let i = 0; i < 120; i++) step(STEP); return [inside, a1 - d.air]; }""")
    assert a[0] == pytest.approx(1, abs=0.02) and a[1] == pytest.approx(1, abs=0.02)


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
        leave(page, to_ship=day < 30)
        if day < 30:
            go_down(page)
    skip(page)
    page.wait_for_function("!document.getElementById('end').hidden")
    res = page.evaluate("[G.result, window.sent]")
    assert not res[0]["won"] and res[0]["day"] == 30 and res[1] == res[0]["score"] == 0
    assert page.text_content("#end-title") == "Möhkäle osui Maahan"


def test_each_upgrade_is_bought_at_its_own_station(site, context):
    """The owner's ask: the upgrades are bought at their own stations on the mothership."""
    page = open_game(site, context)
    new_game(page)
    page.evaluate("() => { G.dive.cargo[6] = 4 * VOX; }")
    leave(page)
    money = page.evaluate("G.money")
    # The miner starts beside the hatch, and every upgrade has a station of its own.
    assert page.evaluate("[stationAt() === null, STATIONS.map(s => s.id).sort().join()]") == [
        True, "air,bag,guns,hatch,jet,lander,ref,scan,tool"]
    # Walking left with the stick reaches the stations; the card shows the one stood at.
    seen = page.evaluate("""() => new Promise(done => { const seen = []; ctl.sx = -1;
      const t = setInterval(() => { const s = stationAt(); if (s && !seen.includes(s.id)) seen.push(s.id);
        if (ship.x < 1) { clearInterval(t); ctl.sx = 0; done(seen); } }, 16); })""")
    # The miner starts on the hangar's far side: the hatch, then every upgrade's station pass by
    # on the way, the nearest first.
    assert seen == page.evaluate("STATIONS.map(s => s.id).sort((a, b) => STATIONS.find(s => s.id === b).x - STATIONS.find(s => s.id === a).x)"), seen
    to_station(page, "ref")
    assert page.locator("#buy").is_visible() and page.locator("#buy").is_disabled()
    assert page.locator("#go").is_hidden()
    to_station(page, "bag")
    assert page.locator("#buy").is_enabled() and "Lastitila" in page.text_content("#card")
    page.click("#buy")
    st = page.evaluate("[G.money, G.up.bag, bagCap(), UP.bag.price[1]]")
    assert st[0] == money - st[3] and st[1] == 1 and st[2] == 20
    page.wait_for_function("document.querySelector('#card b').textContent.includes('taso 1')")
    # The buy is saved at once.
    assert page.evaluate("JSON.parse(localStorage.getItem('ai-pelit:mohkale:peli3')).up.bag") == 1
    # Away from every station there is no card.
    page.evaluate("() => { ship.x = (STATIONS[0].x + STATIONS[1].x) / 2; }")
    page.wait_for_function("document.getElementById('card').hidden")
    assert page.errors == []


def test_the_flights_start_the_day_once_and_a_tap_skips_them(site, context):
    """The owner's ask: an animation takes the miner from the ship to the rock and back."""
    page = open_game(site, context)
    new_game(page)
    leave(page)
    to_station(page, "hatch")
    page.evaluate("() => { const sd = startDay; window.starts = 0; window.startDay = () => { starts++; sd(); }; }")
    page.click("#go")
    page.wait_for_function("!!flight && flight.kind === 'down'")
    # The day began, and was saved, before the flight is drawn; more taps start nothing.
    assert page.evaluate("[starts, G.phase, JSON.parse(localStorage.getItem('ai-pelit:mohkale:peli3')).phase]") == [1, "dive", "dive"]
    page.evaluate("beginDive()")
    # Left alone, the flight lands by itself in about two seconds.
    page.wait_for_function("mode === 'dive' && !flight", timeout=4000)
    assert page.evaluate("[starts, G.day, inLander(G.dive)]") == [1, 2, True]
    # A tap mid-flight skips the rest, and the next dive is the same one.
    leave(page, to_ship=False)
    page.wait_for_function("!!flight && flight.kind === 'up'")
    skip(page)
    page.wait_for_function("mode === 'ship' && !flight")
    assert page.evaluate("[starts, G.day]") == [1, 3]
    assert page.errors == []


def test_the_ship_has_a_room_of_its_own_for_each_upgrade(site, context):
    """The owner's ask: a nicer and more varied ship inside ("hienompi ja monipuolisempi sisätila")."""
    page = open_game(site, context)
    new_game(page)
    leave(page)
    rooms = page.evaluate("ROOMS.map(r => [r.id, r.name, r.x0, r.w])")
    # The bridge in front, a room for each upgrade bar the lander's, and the hangar at the back.
    assert [r[0] for r in rooms] == ["bridge", "tool", "air", "bag", "scan", "jet", "ref", "guns", "hangar"]
    assert len({r[1] for r in rooms}) == len(rooms)
    # Every upgrade's station stands inside its own room; the lander's and the hatch in the hangar.
    inside = page.evaluate("""() => STATIONS.map(s => { const r = ROOMS.find(q => q.id === s.id) || ROOMS[ROOMS.length - 1];
      return s.x > r.x0 + 0.5 && s.x < r.x0 + r.w - 0.5; })""")
    assert all(inside), inside
    # No two stations are close enough to show the wrong card.
    xs = sorted(page.evaluate("STATIONS.map(s => s.x)"))
    assert min(b - a for a, b in zip(xs, xs[1:])) > 2 * page.evaluate("NEAR")
    # Each room is drawn without errors as the miner walks the whole deck.
    page.evaluate("""() => new Promise(done => { ctl.sx = -1;
      const t = setInterval(() => { if (ship.x < 1) { clearInterval(t); ctl.sx = 0; done(); } }, 16); })""")
    assert page.errors == []


def test_the_lander_upgrade_lands_on_other_sides(site, context):
    """The owner's ask: a lander upgrade to land on other sides of the rock; their pick: four pads
    (top, then right, left and bottom), laid with the rock, picked at the hatch."""
    page = open_game(site, context)
    new_game(page)
    pads = page.evaluate("""() => G.pads.map(p => { const vx = Math.floor((p.x - Math.cos(p.up) * 0.5) * RES),
      vy = Math.floor((p.y - Math.sin(p.up) * 0.5) * RES); return [p.up, grid[vy * NX + vx] === PAD]; })""")
    # A pad on each side from the start, each facing out from that side, the top one in use.
    import math
    assert [round(p[0], 3) for p in pads] == [round(-math.pi / 2, 3), 0, round(math.pi, 3), round(math.pi / 2, 3)]
    assert all(p[1] for p in pads), pads
    assert page.evaluate("[padsOpen(), G.padAt]") == [1, 0]
    page.evaluate("() => { G.dive.cargo[6] = 30 * VOX; }")
    leave(page)
    # With one pad the hatch has no picker.
    to_station(page, "hatch")
    assert page.locator("#where").is_hidden()
    page.evaluate("() => { G.money = 5000; }")
    to_station(page, "lander")
    for _ in range(3):
        page.click("#buy")
        page.wait_for_function("lvl => G.up.lander === lvl", arg=_ + 1)
    assert page.evaluate("padsOpen()") == 4
    to_station(page, "hatch")
    # The picker steps through the open pads, round and round, and the choice is saved.
    seen = []
    for _ in range(5):
        page.click("#where")
        page.wait_for_function("n => shownKey && shownKey.startsWith('hatch:' + n)", arg=(len(seen) + 1) % 4)
        seen.append(page.evaluate("G.padAt"))
    assert seen == [1, 2, 3, 0, 1]
    assert "Oikea kylki" in page.text_content("#card")
    assert page.evaluate("JSON.parse(localStorage.getItem('ai-pelit:mohkale:peli3')).padAt") == 1
    # Each pad: the day starts in the lander on it, turned to face out, and the miner stays put.
    for i in range(4):
        st = page.evaluate("""i => { G.padAt = i; G.pad = G.pads[i]; G.phase = 'shop'; startDay(); const d = G.dive, p = G.pad;
          const in0 = inLander(d); let out = null;
          for (let k = 0; k < 120 && !out; k++) out = step(STEP);
          return [in0, d.up === p.up, out, Math.hypot(d.x - p.x, d.y - p.y) < 0.5, inLander(d),
            removeCell(Math.floor((p.x - Math.cos(p.up) * 0.5) * RES), Math.floor((p.y - Math.sin(p.up) * 0.5) * RES), 'dig')]; }""", i)
        assert st == [True, True, None, True, True, 0], (i, st)
    assert page.errors == []


def test_the_guns_fire_every_night_once_bought(site, context):
    page = open_game(site, context)
    new_game(page)
    frozen(page)
    st = page.evaluate("""() => { endDay('home'); const none = G.report.night;
      G.money = 5000; buy('guns'); startDay(); endDay('home'); return [none, G.report.night, UP.guns.shots[1]]; }""")
    assert st[0] == 0 and st[1] > 10 and st[2] == 8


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
    page.wait_for_function("G?.phase === 'dive' && !document.getElementById('dig').hidden")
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
    before = page.evaluate("[G.day, G.money, G.mass]")
    page.reload()
    page.wait_for_function("!document.getElementById('menu').hidden")
    page.click("#resume")
    page.wait_for_function("mode === 'ship' && !document.getElementById('ship').hidden")
    assert page.evaluate("[G.day, G.money, G.mass]") == before
    # A new game over a saved one asks first.
    page.evaluate("showMenu()")
    page.click("#new")
    page.locator("#lv-list button").nth(0).click()
    page.wait_for_selector("#confirm")
    assert page.locator("#confirm").is_visible()
    page.click("#confirm-no")
    assert page.evaluate("JSON.parse(localStorage.getItem('ai-pelit:mohkale:peli3')).day") == 2


def test_an_old_save_without_the_pad_is_not_offered(site, context):
    page = open_game(site, context)
    new_game(page)
    frozen(page)
    st = page.evaluate("""() => { const s = snapshot(); const noPad = Object.assign({}, s); delete noPad.pad; delete noPad.pads;
      const noLook = Object.assign({}, s); delete noLook.look;
      localStorage.removeItem('ai-pelit:mohkale:peli3');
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
    b.wait_for_function("G?.phase === 'dive' && !document.getElementById('dig').hidden")
    b.evaluate("() => { G.dive.cargo[5] = 6 * VOX; }")
    key = "JSON.parse(localStorage.getItem('ai-pelit:mohkale:peli3'))"
    # A's Jatka from its stale pause: it stops and shows the menu, and the save is still B's.
    a.click("#continue")
    a.wait_for_function("!document.getElementById('menu').hidden")
    assert a.locator("#dig").is_hidden()
    writer = b.evaluate("TAB")
    assert a.evaluate(key + ".writer") == writer
    # B comes home and sells; then A resumes in the shop and takes the run over.
    leave(b)
    money = b.evaluate("G.money")
    assert money > 0
    a.click("#resume")
    a.wait_for_function("mode === 'ship'")
    assert a.evaluate("G.money") == money
    # B's stale shop: a buy does nothing to the save and B goes to the menu.
    b.evaluate("() => { G.money = 99999; shownAt = undefined; }")
    to_station(b, "bag")
    b.click("#buy")
    b.wait_for_function("!document.getElementById('menu').hidden")
    st = a.evaluate(key)
    assert st["money"] == money and all(v == 0 for v in st["up"].values()) and st["writer"] == a.evaluate("TAB")
    # And its hatch does not start a day from the stale copy either.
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
    assert page.evaluate(inside, "#sign, #report")
    for sid in ("tool", "hatch"):
        to_station(page, sid)
        assert page.evaluate(inside, "#sign, #card, #card button")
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
    assert page.evaluate("JSON.parse(localStorage.getItem('ai-pelit:mohkale:peli3')).phase") == "dive"


# A round rock of plain stone, radius 16 units, in place of the real one (and no pad).
DISK = """() => { for (let vy = 0; vy < NY; vy++) for (let vx = 0; vx < NX; vx++)
  grid[vy * NX + vx] = Math.hypot((vx + 0.5) / RES - ROCK_CX, (vy + 0.5) / RES - ROCK_CY) < 16 ? 1 : 0;
  G.mass = G.massStart = countMass(); paintRock(); }"""


def test_gravity_pulls_to_the_centre_and_the_miner_walks_all_the_way_round(site, context):
    """The owner's words: gravity toward the asteroid's centre ("painovoima keskellepäin")."""
    page = open_game(site, context)
    new_game(page)
    frozen(page)
    page.evaluate(DISK)
    res = page.evaluate("""() => {
      const d = G.dive, rad = () => Math.atan2(d.y - ROCK_CY, d.x - ROCK_CX), dist = () => Math.hypot(d.x - ROCK_CX, d.y - ROCK_CY);
      // On the underside the miner stands, head down on the screen: it does not fall off.
      d.x = ROCK_CX; d.y = ROCK_CY + 16.05; d.vx = d.vy = 0; d.up = Math.PI / 2; d.ground = false;
      ctl.sx = 0; ctl.sy = 0;
      for (let i = 0; i < 240; i++) { d.air = 30; step(STEP); }
      const under = { ground: d.ground, dist: dist(), up: d.up };
      // From the top, walking right goes on round the whole rock and back to the top.
      d.x = ROCK_CX; d.y = ROCK_CY - 16.05; d.vx = d.vy = 0; d.up = -Math.PI / 2;
      for (let i = 0; i < 60; i++) step(STEP);
      ctl.sx = 1;
      let turned = 0, last = rad(), lo = 99, hi = 0, why = null, t = 0;
      for (; t < 60 && turned < 2 * Math.PI && !why; t += STEP) {
        d.air = 30; why = step(STEP);
        let a = rad(); turned += wrapAngle(a - last); last = a;
        lo = Math.min(lo, dist()); hi = Math.max(hi, dist());
      }
      ctl.sx = 0;
      for (let i = 0; i < 60; i++) step(STEP);
      return { under, turned, lo, hi, why, t, up: d.up, rad: rad() };
    }""")
    u = res["under"]
    assert u["ground"] and 15.5 < u["dist"] < 16.6 and abs(u["up"] - 1.5708) < 0.15, u
    assert res["why"] is None and res["turned"] >= 6.28, res
    # It kept to the surface all the way, and about at walking speed (2πr / WALK is about 22 s).
    assert 15.5 < res["lo"] and res["hi"] < 17.5 and res["t"] < 40, res
    # Its up points away from the centre again, here as everywhere.
    assert abs(math.remainder(res["up"] - res["rad"], math.tau)) < 0.15, res
    assert page.errors == []


def test_the_view_does_not_spin_at_the_very_centre(site, context):
    page = open_game(site, context)
    new_game(page)
    frozen(page)
    page.evaluate(DISK)
    res = page.evaluate("""() => {
      // A cave at the centre: inside STILL_R the frame holds still, outside it turns.
      for (let vy = 0; vy < NY; vy++) for (let vx = 0; vx < NX; vx++)
        if (Math.hypot((vx + 0.5) / RES - ROCK_CX, (vy + 0.5) / RES - ROCK_CY) < 6) grid[vy * NX + vx] = 0;
      const d = G.dive, out = [];
      for (const off of [0.2, 4]) {
        d.up = 0.3;
        for (let i = 0; i < 120; i++) { d.x = ROCK_CX + off; d.y = ROCK_CY + BR * Math.sin(d.up) * 0; d.vx = d.vy = 0; d.air = 30; step(STEP); }
        out.push(d.up);
      }
      return out;
    }""")
    assert res[0] == pytest.approx(0.3, abs=1e-9)
    # 4 units right of the centre the up turns to point right (angle 0).
    assert abs(res[1]) < 0.1, res
    assert page.errors == []


def test_each_tool_digs_at_its_own_pace_and_feel(site, context):
    """The owner's words: the tools should feel different ("eri työkalut saisi tuntua erilaiselta").
    The pace is the work rule (power x width on stone, within 10 %), the feel is the profile."""
    page = open_game(site, context)
    new_game(page)
    frozen(page)
    page.evaluate(FLAT)
    res = page.evaluate("""() => {
      const d = G.dive, x = d.x, y = d.y, rc = removeCell, cut = [];
      // Every voxel dug is put back after the step, so the tool always faces the same stone.
      window.removeCell = (vx, vy, why) => { const t = rc(vx, vy, why); if (why === 'dig' && t) cut.push([vx, vy, t]); return t; };
      const out = [];
      for (let l = 0; l < TOOLS.length; l++) {
        G.up.tool = l; d.dig = null; G.look = Math.PI / 2; ctl.dig = true; events.length = 0;
        let n = 0, strikes = 0, booms = 0, steps = 0; const T = 7;
        for (let t = 0; t < T - 1e-9; t += STEP) {
          d.x = x; d.y = y; d.vx = d.vy = 0; d.air = 30; d.stun = 0; step(STEP); steps++;
          n += cut.length; for (const [vx, vy, c] of cut) grid[vy * NX + vx] = c; cut.length = 0;
          strikes += events.filter(e => e.kind === 'strike' && e.tool === TOOLS[l].id).length;
          booms += events.filter(e => e.kind === 'boom').length;
          const dugs = events.filter(e => e.kind === 'dug').length; events.length = 0;
          if (dugs) out.lastDugs = dugs;
        }
        ctl.dig = false;
        out.push({ id: TOOLS[l].id, rate: (n + (d.dig.bank || 0)) / T, want: UP.tool.power[l] * VOX * TOOLS[l].wide, strikes, booms });
        d.dig = null; rockets = []; step(STEP);
      }
      window.removeCell = rc;
      return out;
    }""")
    for r in res:
        # The rocket launcher (v7) waits at least ROCKET_GAP between rockets, so on a small burst
        # it is slower than the work rule, never faster.
        if r["id"] == "raketti":
            assert r["rate"] <= r["want"] * 1.1, r
            continue
        assert r["rate"] == pytest.approx(r["want"], rel=0.1), r
    # Each better tool digs faster than the one before it.
    assert all(a["rate"] < b["rate"] for a, b in zip(res, res[1:])), res
    # The pick and the hammer strike on a beat (the hammer slower); the others cut steadily, and
    # the rocket launcher (v7) bursts its rockets on the rock, paced as the 2-wide cutters.
    assert [r["strikes"] for r in res][2:] == [0, 0, 0, 0]
    assert [r["booms"] > 0 for r in res] == [False, False, False, False, True, False], res
    assert 20 <= res[0]["strikes"] <= 24 and 9 <= res[1]["strikes"] <= 10, res
    assert page.errors == []


def test_a_reload_during_a_flight_loses_nothing_and_repeats_nothing(site, context):
    page = open_game(site, context)
    new_game(page)
    # The flight down, made long, and the page reloaded in the middle of it: the day is on.
    page.evaluate("() => { G.dive.cargo[4] = 8 * VOX; }")
    leave(page)
    to_station(page, "hatch")
    page.click("#go")
    page.wait_for_function("!!flight")
    page.evaluate("() => { flight.T = 60; }")
    day, money = page.evaluate("[G.day, G.money]")
    page.reload()
    page.wait_for_function("!document.getElementById('menu').hidden")
    page.click("#resume")
    page.wait_for_function("mode === 'dive' && G.phase === 'dive'")
    assert page.evaluate("[G.day, G.money, inLander(G.dive)]") == [day, money, True]
    # The flight up: the money was paid once, before it, and a reload does not pay it again.
    page.evaluate("() => { G.dive.cargo[4] = 8 * VOX; }")
    leave(page, to_ship=False)
    page.wait_for_function("!!flight && flight.kind === 'up'")
    page.evaluate("() => { flight.T = 60; }")
    paid = page.evaluate("G.money")
    assert paid > money
    page.reload()
    page.wait_for_function("!document.getElementById('menu').hidden")
    page.click("#resume")
    page.wait_for_function("mode === 'ship'")
    assert page.evaluate("[G.day, G.money]") == [day + 1, paid]
    # The last day: the record and the score are in before the flight home is drawn.
    go_down(page)
    page.evaluate("""() => { G.day = DAYS; window.sent = []; AiPelitScores.submit = (s, later) => { sent.push(s); return true; }; }""")
    leave(page, to_ship=False)
    page.wait_for_function("!!flight && flight.kind === 'up'")
    st = page.evaluate("[sent, G.result.score, localStorage.getItem('ai-pelit:mohkale:peli3'), JSON.parse(localStorage.getItem('ai-pelit:mohkale:ennatys'))]")
    assert st[0] == [st[1]] and st[2] is None and st[3] == st[1] > 0, st
    page.reload()
    page.wait_for_function("!document.getElementById('menu').hidden")
    assert page.locator("#resume").is_hidden()
    assert page.errors == []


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
    # A perfect run's score is the best one can reach: about 38 000 to 44 000 points on the bigger rock.
    assert 30000 < page.evaluate("planRun(1, 1).score") < 55000
    assert page.errors == []


# ---- v7 (#688): the owner's asks, pinned ----

def test_v7_six_tools_in_the_owners_order(site, context):
    """The owner's lineup: three plain tools, then a laser, the rocket launcher and the best laser."""
    page = open_game(site, context)
    st = page.evaluate("[UP.tool.levels, TOOLS.map(t => t.id), UP.tool.price]")
    assert st[0] == ["Hakku", "Moukari", "Pora", "Laser", "Raketinheitin", "Plasmalaser"]
    assert st[1] == ["hakku", "moukari", "pora", "laser", "raketti", "plasma"]
    assert st[2] == sorted(st[2]) and len(st[2]) == 6


def test_v7_the_laser_cuts_a_round_spot_far_off(site, context):
    """The laser reaches 4 units, the plasma laser 8, and each cuts a round spot (the owner)."""
    page = open_game(site, context)
    new_game(page)
    frozen(page)
    page.evaluate(FLAT)
    res = page.evaluate("""() => {
      const d = G.dive, out = {};
      for (const [l, gap] of [[3, 3], [5, 7], [3, 6]]) {
        // Open space gap units deep under the feet, rock below it.
        const fx = Math.floor(d.x * RES), fy = Math.round(d.y * RES);
        for (let y = fy; y < fy + gap * RES; y++) for (let x = fx - 2 * RES; x < fx + 2 * RES; x++) grid[y * NX + x] = 0;
        G.up.tool = l; G.look = Math.PI / 2;
        const st = digTarget(d, digDir(d), TOOLS[l]);
        out[l + ':' + gap] = st && st.cells ? { n: st.cells.length / 2, far: (st.y0 - fy) / RES } : null;
      }
      return out;
    }""")
    assert res["3:3"] and res["3:3"]["far"] >= 2.5, res
    assert res["5:7"] and res["5:7"]["far"] >= 6.5 and res["5:7"]["n"] > res["3:3"]["n"], res
    # Past the laser's reach nothing is cut.
    assert res["3:6"] is None, res


def test_v7_the_rocket_launcher_fires_rockets_that_burst_on_rock(site, context):
    page = open_game(site, context)
    new_game(page)
    frozen(page)
    page.evaluate(FLAT)
    res = page.evaluate("""() => {
      const d = G.dive, m0 = G.mass;
      G.up.tool = 4; G.look = Math.PI / 2; ctl.dig = true; d.air = 99;
      let fired = 0, booms = 0;
      for (let i = 0; i < 60; i++) {
        d.vx = d.vy = 0; events.length = 0; step(STEP);
        fired += events.filter(e => e.kind === 'strike').length;
        booms += events.filter(e => e.kind === 'boom').length;
      }
      ctl.dig = false;
      return { fired, booms, dug: m0 - G.mass };
    }""")
    assert res["fired"] >= 2 and res["booms"] >= 1 and res["dug"] > 50, res
    assert page.errors == []


def test_v7_the_dig_thumb_aims_at_any_angle(site, context):
    """The owner: "Poista 15 asteen raja"."""
    page = open_game(site, context)
    new_game(page)
    frozen(page)
    a = page.evaluate("() => { ctl.ax = Math.cos(0.3); ctl.ay = Math.sin(0.3); digDir(G.dive); ctl.ax = ctl.ay = 0; return G.look; }")
    assert a == pytest.approx(0.3, abs=1e-6)


def test_v7_a_voxel_or_two_in_the_way_goes_at_once(site, context):
    """The owner: small cuts go "suhteessa nopeasti": a pick strike waits only its share of a strip."""
    page = open_game(site, context)
    new_game(page)
    frozen(page)
    page.evaluate(FLAT)
    t = page.evaluate("""() => {
      const d = G.dive, x = d.x, y = d.y;
      G.up.tool = 0; G.look = Math.PI / 2; d.dig = null;
      const st = digTarget(d, digDir(d), TOOLS[0]);
      // All of the strip under the feet but one voxel goes; the pick then strikes that one.
      for (let i = 2; i < st.cells.length; i += 2) grid[st.cells[i + 1] * NX + st.cells[i]] = 0;
      const j = st.cells[1] * NX + st.cells[0];
      ctl.dig = true;
      let n = 0;
      for (; n < 40 && grid[j]; n++) { d.x = x; d.y = y; d.vx = d.vy = 0; d.air = 99; step(STEP); }
      ctl.dig = false;
      return n * STEP;
    }""")
    assert t < 0.3 * 0.5, t


def test_v7_the_air_runs_in_the_lander_too_and_lahde_waits_for_a_walk(site, context):
    """The owner: "ilma kuluu vaikka olet landerin vieressä", and no leaving at once."""
    page = open_game(site, context)
    new_game(page)
    frozen(page)
    a = page.evaluate("""() => { const d = G.dive, a0 = d.air; for (let i = 0; i < 120; i++) step(STEP);
      return [a0 - d.air, inLander(d), d.wasOut]; }""")
    assert a[0] == pytest.approx(1, abs=0.02) and a[1] and not a[2]
    page.evaluate("updateHud()")
    assert page.locator("#leave").is_hidden()
    page.evaluate("() => { const d = G.dive, x = d.x; d.x += 5; step(STEP); d.x = x; step(STEP); updateHud(); }")
    assert page.evaluate("G.dive.wasOut") and page.locator("#leave").is_visible()


def test_v7_low_air_breathes_red_and_beats(site, context):
    """The owner: an effect from 30 s of air left."""
    page = open_game(site, context)
    new_game(page)
    frozen(page)
    op = page.evaluate("""() => { const v = document.getElementById('lowair'), d = G.dive, out = [];
      d.air = 40; airEffect(d, 1000); out.push(+v.style.opacity);
      d.air = 20; let hi = 0; for (let t = 0; t < 2000; t += 50) { airEffect(d, 2000 + t); hi = Math.max(hi, +v.style.opacity); } out.push(hi);
      d.air = 3; hi = 0; for (let t = 0; t < 2000; t += 50) { airEffect(d, 5000 + t); hi = Math.max(hi, +v.style.opacity); } out.push(hi);
      return out; }""")
    assert op[0] == 0 and 0.1 < op[1] < op[2] <= 0.85, op


def test_v7_each_rock_starts_from_scratch_with_its_own_size_and_days(site, context):
    page = open_game(site, context)
    page.click("#new")
    names = page.locator("#lv-list button").all_inner_texts()
    assert len(names) == 6 and "Möhkäle" in names[0] and "Pikkukivi" in names[1] and "Jättiläinen" in names[5]
    page.click("#lv-back")
    new_game(page, level=1)
    st = page.evaluate("[G.lvl, DAYS, G.up.tool, G.money, ROCK_RX]")
    assert st == [1, 12, 0, 0, 34]
    page.evaluate("saveRun()")
    assert page.evaluate("JSON.parse(localStorage.getItem('ai-pelit:mohkale:peli3')).lvl") == 1
    page.reload()
    page.wait_for_function("!document.getElementById('menu').hidden")
    assert "Pikkukivi" in page.locator("#resume").inner_text() and "/12" in page.locator("#resume").inner_text()
    page.click("#resume")
    page.wait_for_function("G && G.phase === 'dive' && mode === 'dive'")
    assert page.evaluate("[G.lvl, DAYS, ROCK_RX]") == [1, 12, 34]
    assert page.errors == []


def test_v7_each_rock_keeps_its_own_record_and_only_mohkale_sends_scores(site, context):
    page = open_game(site, context)
    new_game(page, level=2)
    frozen(page)
    res = page.evaluate("""() => { let sent = 0; window.AiPelitScores = { submit() { sent++; return false; }, prompt() {} };
      G.result = { score: 1234 }; commitEnd();
      return [sent, localStorage.getItem('ai-pelit:mohkale:ennatys'), localStorage.getItem('ai-pelit:mohkale:ennatys-2')]; }""")
    assert res == [0, None, "1234"]


def test_v7_the_rock_is_dark_until_the_lamp_lights_it(site, context):
    """The owner: fog of war; the lamp sees less without upgrades, the scanner finds ore further."""
    page = open_game(site, context)
    new_game(page)
    frozen(page)
    st = page.evaluate("""() => {
      const d = G.dive, U = upVec(d), at = (k) => { const x = Math.floor((d.x - U[0] * k) * RES), y = Math.floor((d.y - U[1] * k) * RES); return seen[y * NX + x]; };
      // The lamp shines from half a unit above the feet: 1.9 units down is inside its 2.5, 3.5 not.
      const before = [at(1.9), at(3.5), at(8)];
      step(STEP);
      const lit = [at(1.9), at(3.5), at(8)];
      // The best scanner's lamp (4.5 units) lights 3.5 units down too.
      G.up.scan = 3; step(STEP); const far = at(3.5); G.up.scan = 0;
      // The map does not give the dark away: a deep unit shows dark stone, not its ore.
      const c = [0, 0, 0, 0]; unitColor(Math.floor(ROCK_CX), Math.floor(ROCK_CY), c);
      return { before, lit, far, mini: c.slice(0, 3), light: LIGHTS };
    }""")
    assert st["before"][1:] == [0, 0] and st["lit"] == [1, 0, 0] and st["far"] == 1, st
    assert st["mini"] == [52, 46, 42], st
    assert st["light"][0] < st["light"][-1]
    # The scanner finds ore (only ore) round the miner, as its ring passes.
    n = page.evaluate("""() => { G.up.scan = 3; scanT = 0; for (let i = 0; i < 60; i++) step(STEP);
      let ore = 0, other = 0; for (let i = 0; i < seen.length; i++) if (seen[i] === 2) { if (isOre(grid[i])) ore++; else other++; }
      return [ore, other]; }""")
    assert n[0] > 0 and n[1] == 0, n
    # The dark is saved with the run.
    assert page.evaluate("decodeGrid(snapshot().seen, NX * NY, 3).every((v, i) => v === seen[i])")


def test_v7_picked_ore_says_its_name_and_full_bag_says_it_does_not_fit(site, context):
    page = open_game(site, context)
    new_game(page)
    frozen(page)
    res = page.evaluate("""() => {
      const d = G.dive, t = BLOCKS.findIndex((b, i) => i && isOre(i));
      orenames = []; orebits = [];
      oreBit(10, 10, t, false); oreBit(11, 10, t, false);
      const a = orenames.map(n => [n.ore, n.full]), bits = orebits.length;
      oreBit(12, 10, t, true);
      return { t, a, bits, b: orenames.map(n => [n.ore, n.full]) };
    }""")
    assert res["a"] == [[res["t"], False]] and res["bits"] == 2
    assert res["b"] == [[res["t"], False], [res["t"], True]]
    # The names fade in ORENAME_T (1.3 s), the bits drifting off in 1.6 s.
    page.evaluate("() => { for (let i = 0; i < Math.ceil(1.7 / STEP); i++) { G.dive.air = 30; step(STEP); } }")
    assert page.evaluate("[orenames.length, orebits.length]") == [0, 0]


def test_v7_only_a_big_piece_says_it_broke_off(site, context):
    page = open_game(site, context)
    new_game(page)
    frozen(page)
    page.evaluate("() => { hint('', ''); events.length = 0; events.push({ kind: 'piece', n: 5 * VOX, cells: [] }); handleEvents(); }")
    assert page.locator("#hint").inner_text() == ""
    page.evaluate("() => { events.push({ kind: 'piece', n: 20 * VOX, cells: [] }); handleEvents(); }")
    assert page.locator("#hint").inner_text() == "Lohkare irtosi!"


V6_SAVE = """() => {
  // A v6 run: v6's 192 x 168 world, the rock's centre at 96, 92 (v7's minus 32, 32).
  const s = snapshot(), g = decodeGrid(s.grid), ow = 192 * RES, k = 32 * RES, old = new Uint8Array(192 * RES * 168 * RES);
  for (let y = 0; y < 168 * RES; y++) old.set(g.subarray((y + k) * NX + k, (y + k) * NX + k + ow), y * ow);
  const o = JSON.parse(JSON.stringify(s));
  o.grid = encodeGrid(old); delete o.seen; delete o.lvl; o.up.tool = 4; delete o.up.scan;
  o.pads = s.pads.map(p => Object.assign({}, p, { x: p.x - 32, y: p.y - 32 }));
  if (o.dive) { o.dive.x -= 32; o.dive.y -= 32; o.dive.lx -= 32; o.dive.ly -= 32; delete o.dive.wasOut; }
  return { o, mass: G.mass, x: G.dive && G.dive.x };
}"""


def test_v7_a_v6_run_plays_from_memory_when_the_move_cannot_be_written(site, context):
    page = open_game(site, context)
    new_game(page)
    frozen(page)
    v6 = page.evaluate(V6_SAVE)
    page.evaluate("""o => { localStorage.clear(); localStorage.setItem('ai-pelit:mohkale:peli2', JSON.stringify(o)); }""", v6["o"])
    # Storage that reads but refuses every write (a full phone).
    page.add_init_script("Storage.prototype.setItem = function () { throw new Error('QuotaExceededError'); };")
    page.reload()
    page.wait_for_function("!document.getElementById('menu').hidden")
    assert page.locator("#resume").is_visible()
    assert page.evaluate("[localStorage.getItem('ai-pelit:mohkale:peli3'), localStorage.getItem('ai-pelit:mohkale:peli2-siirretty')]") == [None, None]
    page.click("#resume")
    page.wait_for_function("G && G.phase === 'dive' && mode === 'dive'")
    assert page.evaluate("[G.mass, G.up.tool]") == [v6["mass"], 5]
    assert page.errors == []


def test_v7_a_v6_run_goes_on_once_moved_to_the_bigger_world(site, context):
    page = open_game(site, context)
    new_game(page)
    frozen(page)
    v6 = page.evaluate(V6_SAVE)
    page.evaluate("""o => { localStorage.clear(); localStorage.setItem('ai-pelit:mohkale:peli2', JSON.stringify(o)); }""", v6["o"])
    page.reload()
    page.wait_for_function("!document.getElementById('menu').hidden")
    assert page.locator("#resume").is_visible()
    assert page.evaluate("localStorage.getItem('ai-pelit:mohkale:peli2-siirretty')") == "true"
    page.click("#resume")
    page.wait_for_function("G && G.phase === 'dive' && mode === 'dive'")
    st = page.evaluate("[G.mass, G.dive.x, G.up.tool, G.up.scan, G.lvl]")
    assert st == [v6["mass"], pytest.approx(v6["x"]), 5, 0, 0]
    # v6 kept no walk out, so the moved day in the lander waits for one before Lähde (the review).
    frozen(page)
    left = page.evaluate("""() => {
      const d = G.dive, at = [d.x, d.y], before = [inLander(d), d.wasOut];
      $('leave').click();
      const stayed = G.phase === 'dive' && !d.done;
      d.x = ROCK_CX; d.y = ROCK_CY; step(STEP);
      d.x = at[0]; d.y = at[1]; d.vx = d.vy = 0;
      return [before, stayed, d.wasOut, inLander(d)];
    }""")
    assert left == [[True, False], True, True, True]
    page.evaluate("() => $('leave').click()")
    page.wait_for_function("G.phase !== 'dive'")
    # The old save stays as v6 left it, and a run finished here does not come back from it.
    assert page.evaluate("JSON.parse(localStorage.getItem('ai-pelit:mohkale:peli2')).up.tool") == 4
    page.evaluate("() => { stop(); store(SAVE, null); }")
    page.reload()
    page.wait_for_function("!document.getElementById('menu').hidden")
    assert page.locator("#resume").is_hidden()
    assert page.errors == []


def test_blocked_storage_and_web_locks_allow_memory_only_play(site, context):
    context.add_init_script("""{
      function denied() { throw new DOMException('Site data blocked', 'SecurityError'); }
      Object.defineProperty(window, 'localStorage', { get: denied });
      Object.defineProperty(navigator, 'locks', { value: { request: async () => denied() } });
    }""")
    page = open_game(site, context)
    page.set_default_timeout(4000)
    new_game(page, level=2)
    assert page.evaluate("G.lvl === 2 && !wroteSave && !!R.soloSession")
    page.click("#pause")
    page.click("#continue")
    page.wait_for_function("G.dive.t > 0 && !paused")
    assert page.errors == []
