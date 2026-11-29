"""Möhkäle v1 (#605): a side-view voxel rock heading for Earth, dug apart one day at a time.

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
# that it can reach and still get home with its air, and flies off. `skill` is the share of the
# air it uses well (1 = perfect; a real thumb loses some to steering). It never touches the
# controls, so it measures the economy, not the physics (the physics has its own tests below).
PLANNER = r"""
window.planDay = function (skill) {
  const d = G.dive, N = GW * GH, MOVE = 0.35;
  let air = d.air * skill - 3, px = Math.floor(d.lx), py = Math.floor(d.ly) - 1;
  const homeX = px, homeY = py, dist = new Float64Array(N), prev = new Int32Array(N), heap = [];
  const push = (c, i) => { heap.push([c, i]); let k = heap.length - 1; while (k > 0) { const p = (k - 1) >> 1; if (heap[p][0] <= heap[k][0]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let k = 0; for (;;) { const l = 2 * k + 1, r = l + 1; let m = k; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === k) break; [heap[m], heap[k]] = [heap[k], heap[m]]; k = m; } } return top; };
  const ret = (x, y) => Math.abs(x - homeX) * 0.22 + Math.max(0, y - homeY) * 0.17 + 2;
  for (let guard = 0; guard < 200 && cargoCount(d) < bagCap(); guard++) {
    dist.fill(Infinity); prev.fill(-1); heap.length = 0;
    const s = py * GW + px; dist[s] = 0; push(0, s);
    let best = -1, bestScore = 0;
    while (heap.length) {
      const [c, i] = pop();
      if (c > dist[i] || c > air) continue;
      const x = i % GW, y = (i - x) / GW, t = grid[i];
      if (t >= 2 && c + ret(x, y) <= air) { const sc = BLOCKS[t].value / (c + 0.5); if (sc > bestScore) { bestScore = sc; best = i; } }
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= GW || ny >= GH) continue;
        const j = ny * GW + nx, tj = grid[j], nc = c + MOVE + (tj ? BLOCKS[tj].hard / toolPower() : 0);
        if (nc < dist[j]) { dist[j] = nc; prev[j] = i; push(nc, j); }
      }
    }
    if (best < 0) break;
    air -= dist[best];
    const path = [];
    for (let i = best; i !== s && i >= 0; i = prev[i]) path.push(i);
    for (const i of path.reverse()) {
      const x = i % GW, y = (i - x) / GW, t = grid[i];
      if (!t) continue;
      removeCell(x, y, 'dig');
      if (G.up.tool >= 4) for (const [ox, oy] of [[0, -1], [0, 1]]) removeCell(x + ox, y + oy, 'dig');
      if (t >= 2 && cargoCount(d) < bagCap()) d.cargo[t]++;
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


def frozen(page):
    """Stops the game's own frame loop, so a test can step the rules itself."""
    page.evaluate("() => { stop(); paused = true; }")


def test_a_new_game_lands_on_top_of_the_rock_on_day_one(site, context):
    page = open_game(site, context)
    assert page.locator("#resume").is_hidden()
    new_game(page)
    st = page.evaluate("""() => ({ day: G.day, air: G.dive.air, under: solid(Math.floor(G.dive.x), Math.round(G.dive.y)),
      above: solid(Math.floor(G.dive.x), Math.round(G.dive.y) - 1), home: inLander(G.dive), days: DAYS })""")
    assert st["day"] == 1 and st["days"] == 30
    assert st["under"] and not st["above"] and st["home"]
    assert page.locator("#hud").is_visible() and page.locator("#leave").is_visible()
    assert page.text_content("#day") == "Päivä 1/30"
    assert page.errors == []


def test_holding_dig_with_no_stick_digs_straight_down(site, context):
    page = open_game(site, context)
    new_game(page)
    x, y = page.evaluate("() => [Math.floor(G.dive.x), Math.round(G.dive.y)]")
    box = page.locator("#dig").bounding_box()
    cx, cy = box["x"] + box["width"] / 2, box["y"] + box["height"] / 2
    page.evaluate(TOUCH, ["#dig", "pointerdown", 2, cx, cy])
    page.wait_for_function(f"!solid({x}, {y})", timeout=5000)
    page.evaluate(TOUCH, ["#dig", "pointerup", 2, cx, cy])
    assert page.evaluate("ctl.dig") is False
    # The miner falls into the hole it dug.
    page.wait_for_function(f"G.dive.y > {y} + 0.5", timeout=3000)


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


def test_ore_goes_into_the_bag_until_it_is_full(site, context):
    page = open_game(site, context)
    new_game(page)
    frozen(page)
    res = page.evaluate("""() => {
      const d = G.dive, x = Math.floor(d.x), y = Math.round(d.y);
      grid[y * GW + x] = 4; ctl.dig = true; ctl.sx = 0; ctl.sy = 0;
      for (let i = 0; i < 600 && solid(x, y); i++) step(STEP);
      const got = d.cargo[4];
      // A full bag: the ore is dug out but left behind.
      d.cargo[2] = bagCap() - cargoCount(d); events.length = 0;
      const y2 = Math.floor(d.y + 0.01); grid[y2 * GW + x] = 5;
      for (let i = 0; i < 600 && solid(x, y2); i++) step(STEP);
      return { got, gold: d.cargo[5], full: events.some(e => e.kind === 'full'), n: cargoCount(d), cap: bagCap() };
    }""")
    assert res["got"] == 1
    assert res["gold"] == 0 and res["full"] and res["n"] == res["cap"] == 12


def test_flying_off_from_the_lander_sells_the_cargo(site, context):
    page = open_game(site, context)
    new_game(page)
    page.evaluate("() => { G.dive.cargo[3] = 5; }")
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
      const d = G.dive; d.cargo[6] = 4; d.x += 6; d.air = 0.05; let why = null;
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
      const d = G.dive; d.cargo[5] = 3; d.x = 2; d.y = GH + 2; d.ground = false; let why = null;
      for (let i = 0; i < 2400 && !why; i++) why = step(STEP);
      dayOver(why);
      return { why, sold: G.report.sold };
    }""")
    assert st == {"why": "space", "sold": 0}
    assert "avaruuteen" in page.text_content("#report")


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
      // A 3 x 3 block on the rock's surface, cut free on every side.
      let x0 = ROCK_CX - 1, y0 = 0; while (!solid(ROCK_CX, y0)) y0++;
      for (let y = y0 - 4; y <= y0 + 3; y++) for (let x = x0 - 1; x <= x0 + 3; x++) {
        const block = y >= y0 && y < y0 + 3 && x >= x0 && x < x0 + 3;
        grid[y * GW + x] = block ? 1 : 0;
      }
      G.mass = countMass(); events.length = 0;
      const m0 = G.mass, n = detach(), piece = events.find(e => e.kind === 'piece');
      // A shaft straight through the middle leaves two big halves; neither drifts off.
      for (let y = 0; y < GH; y++) grid[y * GW + ROCK_CX + 8] = 0;
      G.mass = countMass(); const m1 = G.mass, n2 = detach();
      return { n, lost: m0 - G.mass + (m1 - G.mass) * 0, piece: piece && piece.n, gone: !solid(x0 + 1, y0 + 1), n2, kept: G.mass === m1 };
    }""")
    assert st["n"] == 9 and st["piece"] == 9 and st["gone"]
    assert st["n2"] == 0 and st["kept"]


def test_the_rock_breaks_up_at_15_percent_and_wins(site, context):
    page = open_game(site, context)
    new_game(page)
    frozen(page)
    page.evaluate("""() => { AiPelitScores.submit = s => { window.sent = s; };
      let keep = Math.floor(G.massStart * BREAK_AT);
      for (let i = 0; i < grid.length; i++) if (grid[i]) { if (keep > 0) keep--; else grid[i] = 0; }
      G.mass = countMass(); G.dive.cargo[2] = 2; const why = step(STEP); dayOver(why); }""")
    page.wait_for_function("!document.getElementById('end').hidden")
    res = page.evaluate("[G.result, window.sent, BREAK_AT]")
    assert res[2] == 0.15 and res[0]["won"] and res[0]["day"] == 1
    # The score: what was earned, plus a bonus for the days left before the crash.
    assert res[1] == res[0]["score"] == res[0]["score"] and res[0]["score"] == page.evaluate("G.earned") + 1000 + 29 * 400
    assert page.text_content("#end-title") == "Möhkäle hajosi! 🎉"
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
    page.evaluate("() => { G.dive.cargo[6] = 4; }")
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
    before = page.evaluate("""() => { const d = G.dive; removeCell(Math.floor(d.x) + 3, Math.round(d.y), 'dig'); d.cargo[3] = 2; d.air = 30;
      saveRun(); return [G.day, d.x, d.y, d.air, cargoCount(d), encodeGrid()]; }""")
    page.reload()
    page.wait_for_function("!document.getElementById('menu').hidden")
    assert page.text_content("#resume") == "Jatka (päivä 1/30)"
    page.click("#resume")
    page.wait_for_function("G.phase === 'dive' && !document.getElementById('dig').hidden")
    frozen(page)
    after = page.evaluate("() => { const d = G.dive; return [G.day, d.x, d.y, d.air, cargoCount(d), encodeGrid()]; }")
    assert after[0] == before[0] and after[4] == before[4] and after[5] == before[5]
    assert after[1] == pytest.approx(before[1], abs=0.3) and after[3] == pytest.approx(before[3], abs=2.5)


def test_a_reload_in_the_shop_keeps_the_money_and_the_rock(site, context):
    page = open_game(site, context)
    new_game(page)
    page.evaluate("() => { G.dive.cargo[5] = 6; }")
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
    assert page.evaluate("JSON.parse(localStorage.getItem('ai-pelit:mohkale:peli')).day") == 2


@pytest.mark.parametrize("size", [{"width": 360, "height": 640}, {"width": 740, "height": 360}])
def test_everything_fits_on_the_screen(site, context, size):
    page = open_game(site, context, size["width"], size["height"])
    inside = """(sel) => [...document.querySelectorAll(sel)].filter(e => !e.hidden && e.offsetParent !== null).every(e => {
      const r = e.getBoundingClientRect(); return r.left >= 0 && r.top >= 0 && r.right <= innerWidth + 0.5 && r.bottom <= innerHeight + 0.5; })"""
    assert page.evaluate(inside, "#menu button")
    new_game(page)
    assert page.evaluate(inside, "#hud, #dig, #leave")
    # The HUD row stays clear of the shared chips at the top.
    assert page.evaluate("document.getElementById('hud').getBoundingClientRect().top >= 40")
    page.evaluate("() => { G.dive.cargo[6] = 20; }")
    leave(page)
    page.wait_for_function("!document.getElementById('shop').hidden")
    assert page.evaluate(inside, "#go, .up")
    assert page.errors == []


def test_turning_the_phone_mid_dive_keeps_the_dive(site, context):
    page = open_game(site, context)
    new_game(page)
    page.evaluate("() => { G.dive.cargo[2] = 3; }")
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
    assert page.evaluate("JSON.parse(localStorage.getItem('ai-pelit:mohkale:peli')).phase") == "dive"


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
