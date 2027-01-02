"""Lumikola v7 (#1056, #1177): clear yards of snow, earn money, buy better tools.

The rules (world.js is plain functions) are tested in the page on rounds of their own, the rest by
playing with fingers. Case names (O1, A1...) are the acceptance cases on the issue."""
import json
import os
import shutil

import pytest

from conftest import ROOT, turn

pytestmark = pytest.mark.alone
URL = "games/lumikola/v7/"
KEY = "ai-pelit:lumikola:"
SHOTS = os.environ.get("SHOTS")
ALL = ["lapio", "kola", "levea", "linko", "traktori", "kuormaaja", "linkokone", "aura"]
ROADS = ["Kylätie", "Mummolan tie", "Maantie", "Tunturitie", "Kirkonkylä"]
BOT = r"""
// The playing bot. It walks a distance field to the nearest snow, then to the nearest edge.
function field(g, goal, r) {
  const n = g.h.length, d = new Float32Array(n).fill(1e9), q = [];
  if (g.fr !== r || g.fs !== g.solid.length) { g.fr = r; g.fs = g.solid.length; g.free = new Uint8Array(n); for (let i = 0; i < n; i++) { const x = (i % g.nx + .5) * CELL, z = (Math.floor(i / g.nx) + .5) * CELL; g.free[i] = g.kind[i] !== SOLID && !g.solid.some(b => x > b[0] - r && x < b[2] + r && z > b[1] - r && z < b[3] + r) && x > r && z > r && x < g.nx * CELL - r && z < g.nz * CELL - r ? 1 : 0; } }
  for (let i = 0; i < n; i++) if (goal(i)) { d[i] = 0; q.push(i); }
  for (let p = 0; p < q.length; p++) { const i = q[p], k = i % g.nx; for (const [e, ok] of [[1, k < g.nx - 1], [-1, k > 0], [g.nx, 1], [-g.nx, 1]]) { const j = i + e; if (!ok || j < 0 || j >= n || d[j] < 1e9 || g.kind[j] === SOLID) continue; if (!g.free[j] && d[i] > 4) continue; d[j] = d[i] + 1; q.push(j); } }
  return d;
}
function play(g, max = 400, stop = CLEAN) {
  const T = TOOLS[g.tool], log = g.log = []; let ix = 0, iz = 0, stuck = 0, px = g.x, pz = g.z, wild = 0, mode = 0, rnd = 7, high = 0;
  const R = () => (rnd = (rnd * 16807) % 2147483647) / 2147483647;
  for (let n = 0; !g.over && g.t < max; n++) {
    if (n % 5400 === 0) { if (n && g.best < (g.was || 0) + 0.05) break; g.was = g.best; }
    if (n % 240 === 0) { if (n && g.best < (g.was2 || 0) + 0.02) { const a = R() * TAU; wild = 60; g.wx = Math.sin(a); g.wz = Math.cos(a); } g.was2 = g.best; }
    if (n % 9 === 0) {
      if (share(g) >= stop) finish(g);
      const all = g.left - g.load < 0.02 * g.tot;
      if (T.cap) { if (g.load > T.cap * 0.9 || (g.load > 0 && (all || !nearest(g)))) mode = 1; else if (g.load < 1e-6) mode = 0; }
      let deep = 0; g.df = g.df || field(g, i => g.kind[i] === 0, 0.35);
      if (T.toss && !T.drive) for (let i = 0; i < g.h.length; i++) if (g.kind[i] === PAVED && g.h[i] > SEEN && g.df[i] < 1e8) deep = Math.max(deep, g.df[i] * 0.75);
      const f = field(g, mode ? (i => g.kind[i] === 0 && g.h[i] < 1.3) : (i => g.kind[i] === PAVED && g.h[i] > SEEN && g.df[i] >= deep), 0.35);
      const here = cellAt(g, g.x, g.z); let best = 1e9, to = null;
      const R0 = T.reach + 0.8;
      for (let a = 0; a < 32; a++) for (const r of [0.6, R0]) { const x = g.x + Math.sin(a * TAU / 32) * r, z = g.z + Math.cos(a * TAU / 32) * r, i = cellAt(g, x, z); if (i < 0 || g.kind[i] === SOLID) continue; const v = f[i] + r * 0.2 + Math.abs(wrap(a * TAU / 32 - g.a)) * (r < 1 ? 1 : 0.8); if (v < best) { best = v; to = a * TAU / 32; } }
      if (to !== null) { ix = Math.sin(to); iz = Math.cos(to); if (T.drive) { const o = Math.abs(wrap(to - g.a)); if (o > 1.2) g.rev = 5; if (g.rev > 0 && o > 0.35) { g.rev--; ix = -ix; iz = -iz; if (o > 1.3) { const b = g.a + Math.PI + 0.9 * Math.sign(wrap(to - g.a)); ix = Math.sin(b); iz = Math.cos(b); } } else g.rev = 0; } }
      if (n % 45 === 0) { stuck = Math.hypot(g.x - px, g.z - pz) < 0.25 ? stuck + 1 : 0; px = g.x; pz = g.z; if (stuck > 1) { const a = R() * TAU; wild = 50; ix = Math.sin(a); iz = Math.cos(a); g.wx = ix; g.wz = iz; stuck = 0; } }
      if (wild > 0) { wild -= 9; ix = g.wx; iz = g.wz; }
      if (T.toss) { const f2 = g.df = g.df || field(g, i => g.kind[i] === 0, 0.35), c = Math.cos(g.a), s = Math.sin(g.a), at = q => { for (let d = T.toss; d > 0.5; d -= 0.5) { const i = cellAt(g, g.x + s * T.reach + c * d * q, g.z + c * T.reach - s * d * q); if (i >= 0 && g.kind[i] !== SOLID) return f2[i]; } return 99; }; const af = (() => { for (let d = T.toss; d > 0.5; d -= 0.5) { const i = cellAt(g, g.x + s * (T.reach + d), g.z + c * (T.reach + d)); if (i >= 0 && g.kind[i] !== SOLID) return f2[i]; } return 99; })(), L = at(1), Q = at(-1); g.side = T.drive && af < Math.min(L, Q) ? 0 : L <= Q ? 1 : -1; }
    }
    step(g, ix, iz); if (n % 30 === 0) log.push([g.x.toFixed(2), g.z.toFixed(2), g.a.toFixed(2), g.v.toFixed(2), ix.toFixed(2), iz.toFixed(2), g.side, share(g).toFixed(2)].join(' '));
  }
  for (const v of g.h) high = Math.max(high, v);
  return { yard: YARDS[g.y].name, tool: T.id, t: Math.round(g.t), share: +share(g).toFixed(3), over: g.over, tot: +g.tot.toFixed(1), high: +high.toFixed(2) };
}
// A player with a plan: lanes from the middle of the lot outward, always throwing outward.
function lanes(g, x0, z0, x1, z1) {
  const T = TOOLS[g.tool], mid = (x0 + x1) / 2, w = T.w - 0.15; let up = true, lx = 0, lz = 0;
  const go = (x, z, dir) => { for (let i = 0; i < 1500 && Math.hypot(x - g.x, z - g.z) > 0.3 && !g.over; i++) { if (i % 60 === 59) { if (Math.hypot(g.x - lx, g.z - lz) < 0.2) break; lx = g.x; lz = g.z; } const c = Math.cos(g.a); if (dir) g.side = c * dir > 0 ? 1 : -1; step(g, x - g.x, z - g.z); } };
  for (const dir of [-1, 1]) for (let x = mid + dir * w / 2; Math.abs(x - mid) < (x1 - x0) / 2; x += dir * w) { const a = z1 - 0.3, b = z0 + T.reach + 0.3; go(x, up ? a : b, dir); go(x, up ? b : a, dir); up = !up; }
  return { t: Math.round(g.t), share: +share(g).toFixed(3) };
}
"""


@pytest.fixture
def open_game(site, context):
    if not (site.games / "lumikola").exists():
        shutil.copytree(ROOT / "games" / "lumikola", site.games / "lumikola")
        site.build()

    def start(size=(360, 740), **saves):
        page = context.new_page()
        page.set_viewport_size({"width": size[0], "height": size[1]})
        page.add_init_script("Element.prototype.requestFullscreen = () => Promise.resolve()")
        page.errors = []
        page.on("pageerror", lambda e: page.errors.append(str(e)))
        page.goto(site.url)
        page.evaluate("s => { for (const k in s) localStorage.setItem(k, s[k]); }", {KEY + k: json.dumps(v) for k, v in saves.items()})
        page.goto(site.url + URL)
        page.wait_for_function("window.G3D && G3D.ready")
        return page
    return start


def rules(page, body):
    out = page.evaluate("() => { window.HOLD = 1; " + BOT.replace("function play(", "function bot(") + body + "}")
    assert page.errors == []
    return out


def finger(page, kind, x, y):
    page.evaluate("""([t, x, y]) => document.getElementById('c').dispatchEvent(new PointerEvent(t,
      { pointerId: 5, clientX: x, clientY: y, bubbles: true, pointerType: 'touch' }))""", [kind, x, y])


def saved(page, key):
    return json.loads(page.evaluate("k => localStorage.getItem(k)", KEY + key) or "null")


def test_pushing_snow_off_the_path_earns_money_by_touch(open_game):
    """O1, O4."""
    page = open_game()
    page.click("#aloita")
    assert page.evaluate("G3D.info().triangles") > 5000, "nothing is drawn in 3D"
    assert page.evaluate("[money, share(game)]") == [0, 0]
    # Up the path and out over its left edge, again and again.
    for _ in range(3):
        for dx, dy, until in ((0, -60, "game.load > 0.12"), (-60, 0, "game.load === 0 && game.x < 6.4"), (60, 0, "game.x > 6.9")):
            finger(page, "pointerdown", 180, 560)
            finger(page, "pointermove", 180 + dx, 560 + dy)
            page.wait_for_function(until, timeout=15000)
            finger(page, "pointerup", 180 + dx, 560 + dy)
    page.wait_for_function("money > 1")
    assert page.inner_text("#raha") == f"{page.evaluate('money')} €"
    assert page.evaluate("taught") and page.errors == []


def test_the_shop_takes_the_price_and_the_tool_stays(open_game):
    """O2."""
    page = open_game(raha=50, valineet=["lapio"])
    page.click("#kauppaan")
    row = page.locator("#hylly button")
    assert row.nth(2).is_disabled(), "240 € with 50 € in the purse"
    row.nth(1).click()
    assert page.evaluate("[money, TOOLS[tool].id]") == [5, "kola"]
    assert page.evaluate("buy(2)") is False and page.evaluate("money") == 5
    page.reload()
    page.wait_for_function("G3D.ready")
    assert page.evaluate("[money, TOOLS[tool].id, owned]") == [5, "kola", ["lapio", "kola"]]
    page.click("#aloita")
    assert page.evaluate("game.tool") == 1, "the new round starts with the tool in use"
    assert page.errors == []


def test_each_better_tool_is_faster(open_game):
    """O3: the walked tools on the terrace yard, the wide ones and the blower on the big shop lot.
    The blower beats the wide scoop on the big yards, where one can first afford it, but not on the
    small Naapurin piha and Rivitalo: there the scoop is faster."""
    page = open_game()
    # Five rounds each: where the banks happen to slide moves a single round's time by a third.
    t = rules(page, "return [0, 1, 2, 4].map(t => [1, 2, 3, 4, 5].reduce((n, s) => { const r = bot(newRound(2, t, s), 600); return n + (r.over ? r.t : 9999); }, 0));")
    assert t[0] > t[1] * 1.1 and t[1] > max(t[2], t[3]) * 1.1, t   # on tight paths the tractor is no better than the wide scoop
    lot = rules(page, "return [1, 2, 4].map(t => [1, 2, 4].reduce((n, s) => n + bot(newRound(3, t, s), 500).t, 0));")
    assert lot[0] > lot[1] * 1.2 and lot[1] > lot[2] * 1.2, lot   # both show their worth on a big lot
    wide, blower = rules(page, """const b = newRound(3, 3, 3), r = lanes(b, 4, 4, 20, 14), a = newRound(3, 2, 3);
      bot(a, b.t); return [share(a), r.share];""")
    assert blower > wide * 1.2, (wide, blower)
    both = rules(page, "return [3, 4].map(t => [1, 2, 4, 5].reduce((n, s) => n + bot(newRound(3, t, s), 500).t, 0));")
    assert both[0] > both[1] * 1.2, both   # the tractor beats the blower over four rounds


def test_the_menu_and_the_bar_show_the_same_percent(open_game):
    page = open_game()
    page.evaluate("document.querySelector('#aloita').click()")
    out = page.evaluate("""() => { const all = [];
      for (const s of [0.1, 0.33, 0.788, 0.9, 0.984]) { game.left = game.tot * (1 - s); mode = 'play'; hud(); showMenu();
        all.push([document.querySelector('#osuus').textContent, document.querySelector('#jatka').textContent]); }
      return all; }""")
    assert len({bar for bar, _ in out}) == 5 and all(menu.endswith(" " + bar) for bar, menu in out), out


def test_the_two_big_machines_beat_the_tractor(open_game):
    """O7: three of the new yards together, each played to the end."""
    page = open_game()
    out = rules(page, "return [6, 8, 9].map(y => [4, 5, 6].map(t => { const r = bot(newRound(y, t, 3), 700); return r.over ? r.t : 9999; }));")
    tractor, loader, blower = (sum(row[t] for row in out) for t in range(3))
    assert loader < tractor * 0.95 and blower < tractor * 0.95, out


def test_snow_is_never_made_or_lost(open_game):
    """A1, and A5: at every step nothing is inside a house, a car or a post."""
    page = open_game()
    out = rules(page, """return TOOLS.map((T, t) => {
      const g = newRound(T.road ? 14 : 3, t, 5), before = allSnow(g); let inside = 0, a = 1, steps = 0, moved = 0;
      for (let n = 0; n < 5000; n++) {
        if (n % 70 === 0) a = Math.sin(n * 12.9 + t) * 43758.5 % 7;
        if (n % 200 === 0) g.side = (g.side + 2) % 3 - 1;
        if (g.plough < 0 && share(g) > 0.55) break;
        const x = g.x, z = g.z; step(g, Math.sin(a), Math.cos(a)); steps++; moved += Math.hypot(g.x - x, g.z - z);
        if (push(g, g.tool, g.x, g.z, g.a)) inside++;
      }
      return { id: TOOLS[t].id, off: Math.abs(allSnow(g) - before) / before, inside, moved, best: g.best, steps };
    });""")
    assert [o["id"] for o in out] == ALL
    for o in out:
        assert o["off"] < 0.001 and o["inside"] == 0, o
        assert o["moved"] > 20 and o["best"] > 0.3, o   # it did walk and clear


def test_the_same_snow_pays_once(open_game):
    """A2: snow put back on the path and cleared again brings nothing; standing still earns nothing."""
    page = open_game()
    out = rules(page, """const g = newRound(0, 1, 3); for (let i = 0; i < 1200; i++) step(g, 0, 0);
      const idle = g.paid; bot(g, 20); const first = g.paid, tot = g.tot, left = g.left;
      // The same snow moved by hand from the bank back to the path.
      let back = 0; for (let i = 0; i < g.h.length; i++) if (g.kind[i] === 0 && back < 1) { back += g.h[i] * AREA; g.h[i] = 0; }
      const on = cellAt(g, 7, 12); for (const d of [0, 1, -1, g.nx, -g.nx]) g.h[on + d] += back / 5 / AREA;
      measure(g); const worse = g.left > left; bot(g, 400);
      return { idle, first, worse, paid: g.paid, most: Math.floor(tot * PAY.snow), over: !!g.over };""")
    assert out["idle"] == 0 and out["first"] > 5 and out["worse"] and out["over"], out
    assert out["paid"] <= out["most"], out


def test_every_yard_can_be_cleaned_with_the_first_tool(open_game):
    """A3: every bit of every yard is within the shovel's reach from a spot one can walk to; the bot
    also plays the first three to the end (the big ones take it 15 minutes or more)."""
    page = open_game()
    out = rules(page, """return YARDS.slice(0, PIHAT).map((Y, y) => {
      const g = newRound(y, 0, 3); g.cars.forEach(q => { q.ph = 4; }); solids(g); const T = TOOLS[0], n = g.h.length, seen = new Uint8Array(n), hit = new Uint8Array(n), at = i => [(i % g.nx + 0.5) * CELL, (Math.floor(i / g.nx) + 0.5) * CELL];
      const fits = i => { const [x, z] = at(i), out = []; if (g.kind[i] === SOLID) return out; for (let a = 0; a < 16; a++) if (!push(g, 0, x, z, a * TAU / 16)) out.push(a * TAU / 16); return out; };
      const q = [cellAt(g, g.x, g.z)]; seen[q[0]] = 1;
      for (let p = 0; p < q.length; p++) {
        const as = fits(q[p]); if (!as.length) continue;
        const [x, z] = at(q[p]);
        for (const a of as) cells(g, x + Math.sin(a) * T.reach, z + Math.cos(a) * T.reach, a, -0.22, 0.2, -T.w / 2 - 0.06, T.w / 2 + 0.06, i => { hit[i] = 1; });
        for (const e of [1, -1, g.nx, -g.nx]) { const j = q[p] + e; if (j >= 0 && j < n && !seen[j] && Math.abs(j % g.nx - q[p] % g.nx) < 2) { seen[j] = 1; q.push(j); } }
      }
      let all = 0, ok = 0; for (let i = 0; i < n; i++) if (g.kind[i] === PAVED) { all++; ok += hit[i]; }
      return [Y.name, ok / all];
    });""")
    assert len(out) == 12 and all(r == 1 for _, r in out), out
    done = rules(page, "return [0, 1, 2].map(y => bot(newRound(y, 0, 3), 600)).map(r => [r.share, !!r.over]);")
    assert all(o for _, o in done), done


def test_the_blower_throws_forward_too(open_game):
    """O5, A13: the snow lands straight ahead, the path gets clear and pays; against a house none is lost."""
    page = open_game()
    out = rules(page, """return [1, 0, -1].map(side => {
      const g = newRound(3, 3, 3), before = allSnow(g); g.side = side; g.x = 12; g.z = 10; g.a = -Math.PI / 2; let ahead = 0, across = 0, n = 0;
      for (let i = 0; i < 400; i++) {
        const x = g.x + Math.sin(g.a) * TOOLS[3].reach, z = g.z + Math.cos(g.a) * TOOLS[3].reach; g.land = null; step(g, -1, 0);
        if (g.land && i < 60) { n++; ahead += x - g.land[0]; across += z - g.land[1]; }
      }
      return { ahead: ahead / n, across: across / n, off: Math.abs(allSnow(g) - before) / before, best: g.best, paid: g.paid };
    });""")
    left, front, right = out
    assert front["ahead"] > 6 and abs(front["across"]) < 0.5, out
    assert right["across"] > 5 and left["across"] < -5 and abs(right["ahead"]) < 0.5, out
    assert front["paid"] > 0 and all(o["off"] < 0.001 for o in out), out
    wall = rules(page, """return YARDS.slice(0, PIHAT).map((Y, y) => { const g = newRound(y, 3, 3), before = allSnow(g); g.side = 0;
      g.plough = TRUCK; g.roof = 3; g.fallen = 1e9; g.gusts = 9; g.cars.forEach(q => { q.ph = 4; }); solids(g);
      for (let i = 0; i < 1500; i++) step(g, 0, -1); return Math.abs(allSnow(g) - before) / before; });""")
    assert max(wall) < 0.001, wall


def thumb(page, kind, dx, dy):
    """Another finger, on the pipe's stick, dx and dy from its middle."""
    page.evaluate("""([t, dx, dy]) => { const s = document.getElementById('suutin'), r = s.getBoundingClientRect();
      s.dispatchEvent(new PointerEvent(t, { pointerId: 6, clientX: r.left + r.width / 2 + dx, clientY: r.top + r.height / 2 + dy, bubbles: true, pointerType: 'touch' })); }""", [kind, dx, dy])


@pytest.mark.parametrize("size", [(360, 740), (740, 360)])
@pytest.mark.parametrize("tool", ["linko", "linkokone"])
def test_the_pipe_turns_by_a_stick_while_driving(open_game, size, tool):
    """O15, O16, A38, A39: one finger drives, another aims, in any direction but backward."""
    page = open_game(size, pihat=6, valineet=["kola", tool], valine=tool, osattu=True)
    page.evaluate("yard = 5")
    page.evaluate("play(true)")
    page.evaluate("Object.assign(game, { x: 7, z: 11, a: Math.PI / 2 })")
    x, y = size[0] * 0.3, size[1] * 0.7
    finger(page, "pointerdown", x, y)
    finger(page, "pointermove", x + 60, y)
    page.wait_for_function("game.v > 1")
    thumb(page, "pointerdown", 0, -40)
    sides = set()
    for dx, dy in ((0, -40), (15, -37), (28, -28), (37, -15), (40, 0), (28, 28), (0, 40)):
        thumb(page, "pointermove", dx, dy)
        page.evaluate("() => new Promise(done => setTimeout(done, 120))")
        now = page.evaluate("() => ({ to: toward(game), side: game.side, v: game.v, a: game.a, stick: !!stick })")
        long = (dx * dx + dy * dy) ** 0.5
        assert abs(now["to"][0] - dx / long) < 0.05 and abs(now["to"][1] - dy / long) < 0.05, (dx, dy, now)
        assert now["stick"] and now["v"] > 0.5, now
        sides.add(round(now["side"], 2))
    assert len(sides) == 7, sides
    # Backward: it stops at the nearer side, and straight behind it stays there.
    for dx, dy, side in ((-20, 35, -1), (-40, 1, -1), (-40, -1, -1), (-20, -35, 1), (-40, 1, 1)):
        thumb(page, "pointermove", dx, dy)
        page.wait_for_function("s => game.side === s", arg=side, timeout=3000)
    # The knob shows where it throws, and the pipe stays when the thumb leaves.
    thumb(page, "pointermove", 28, -28)
    page.wait_for_function("Math.abs(game.side - 0.5) < 0.06")
    thumb(page, "pointerup", 28, -28)
    knob = page.evaluate("() => { hud(); const r = nozzle.getBoundingClientRect(), b = nozzle.firstChild.getBoundingClientRect(), [x, z] = toward(game); return [(b.left + b.width / 2 - r.left - r.width / 2) / 30 - x, (b.top + b.height / 2 - r.top - r.height / 2) / 30 - z]; }")
    assert max(map(abs, knob)) < 0.06, knob
    if SHOTS:
        page.screenshot(path=f"{SHOTS}/pipe-{tool}-{size[0]}.png")
    was = page.evaluate("game.side")
    finger(page, "pointermove", x, y + 60)
    page.wait_for_function("Math.abs(wrap(game.a)) < 0.3")
    assert page.evaluate("[game.side, aim]") == [was, None]
    finger(page, "pointerup", x, y + 60)
    page.evaluate("keep()")
    page.reload()
    page.wait_for_function("G3D.ready")
    assert page.evaluate("game.side") == was and page.errors == []


def test_no_snow_is_lost_at_any_angle_of_the_pipe(open_game):
    """A13, A40: the snow lands where the pipe points, a third or two of the way to the side too."""
    page = open_game()
    out = rules(page, """return [0.33, -0.33, 0.7, -0.7].map(side => { const g = newRound(3, 3, 3), before = allSnow(g); g.side = side; g.x = 12; g.z = 11; g.a = -Math.PI / 2; let off = 0, n = 0;
      for (let i = 0; i < 300; i++) { const [tx, tz] = toward(g), x = g.x + Math.sin(g.a) * TOOLS[3].reach, z = g.z + Math.cos(g.a) * TOOLS[3].reach; g.land = null; step(g, -1, 0);
        if (g.land && i < 60) { n++; const dx = g.land[0] - x, dz = g.land[1] - z; off = Math.max(off, Math.abs(dx * tz - dz * tx)); } }
      return { n, off, lost: Math.abs(allSnow(g) - before) / before, paid: g.paid }; });""")
    assert all(o["n"] > 5 and o["off"] < 0.3 and o["lost"] < 0.001 and o["paid"] > 0 for o in out), out


def test_a_full_tool_spills_and_empties_beside_the_path(open_game):
    """A4."""
    page = open_game()
    out = rules(page, """const g = newRound(3, 1, 3); g.x = 12; g.z = 13; g.a = Math.PI; let spilled = 0, most = 0;
      for (let i = 0; i < 100; i++) { g.spill = 0; step(g, 0, -1); spilled += g.spill; most = Math.max(most, g.load); }
      const full = g.load, cap = TOOLS[1].cap; g.h.fill(0); g.x = 5.5; g.z = 6;
      for (let i = 0; i < 240; i++) step(g, -1, 0);
      return { spilled, most, full, cap, load: g.load, bank: g.h[cellAt(g, 3.2, 6)] > 0 || g.h[cellAt(g, 2.6, 6)] > 0 };""")
    assert out["spilled"] > 0 and abs(out["full"] - out["cap"]) < 0.01 and out["most"] <= out["cap"] + 0.01, out
    assert out["load"] == 0 and out["bank"], out


def test_the_plough_truck_and_the_roof_bring_snow_once(open_game):
    """A6."""
    page = open_game()
    out = rules(page, """const g = newRound(2, 2, 3), before = g.tot, seen = []; bot(g, 300, 2);
      return { over: g.over, tot: g.tot, before, seen: g.fx.map(f => f[0]).filter(f => !['raha', 'kasa', 'loyto', 'valuu'].includes(f)), paid: g.paid };""")
    assert out["seen"] == ["katto", "kattolumi", "aura", "valli", "valmis"], out
    assert out["tot"] > out["before"] * 1.1 and out["paid"] > out["before"] * 9 * 1.1, "the new snow pays too"


def test_when_a_yard_is_done(open_game):
    """A7: the button from 90 %, never under a truck on its way; the stars; the end by itself."""
    page = open_game(osattu=True)
    out = rules(page, """const at = (y, left, t, truck) => { const g = newRound(y, 0, 3); if (truck !== undefined) g.plough = truck; for (let i = 0; i < g.h.length; i++) if (g.kind[i] === PAVED) g.h[i] *= left; g.x = 1; g.z = 10; g.a = 0; g.t = t; measure(g); g.best = g.tot - g.left; g.paid = Math.floor(g.best * PAY.snow); return g; };
      const end = g => { finish(g); return g.over ? g.over.stars : 0; }, own = g => { step(g, 0, 0); return !!g.over; };
      return [end(at(0, 0.12, 10)), end(at(0, 0.09, 10)), end(at(0, 0.01, 10)), end(at(0, 0.01, 999)), end(at(1, 0.01, 10)), end(at(1, 0.01, 10, 2)), end(at(1, 0.01, 10, 5)), own(at(0, 0.03, 10)), own(at(0, 0.01, 10))];""")
    assert out == [0, 1, 3, 2, 0, 0, 3, False, True]
    page.evaluate("window.HOLD = 0")
    page.click("#aloita")
    assert page.is_hidden("#valmis")
    page.evaluate("for (let i = 0; i < game.h.length; i++) if (game.kind[i] === PAVED) game.h[i] *= 0.07")
    page.click("#valmis")
    page.wait_for_selector("#end:not([hidden])")
    money = page.evaluate("money")
    assert money > 30 and saved(page, "raha") == money and saved(page, "kesken") is None
    assert saved(page, "pihat") == 2 and saved(page, "tahdet") == {"1": 1}
    page.click("#seuraava")
    assert page.evaluate("[mode, game.y, game.over, share(game)]") == ["play", 1, None, 0], "a second round after the first"
    assert page.errors == []


def test_a_reload_goes_on_with_the_same_snow_and_money(open_game):
    """A8: also a broken save, which costs the round but not the money."""
    page = open_game(raha=7, osattu=True, pihat=2, valineet=["kola"], valine="kola")
    page.click("#aloita")
    rules(page, "bot(game, 40); events_(); keep();")
    before = page.evaluate("[game.y, game.x, game.paid, money, share(game)]")
    assert before[3] == 7 + before[2] + page.evaluate("game.extra") and before[2] > 5
    page.reload()
    page.wait_for_function("G3D.ready")
    page.evaluate("window.HOLD = 1")   # before the round goes on: its first steps may earn the next euro
    page.click("#jatka")
    after = page.evaluate("[game.y, game.x, game.paid, money, share(game)]")
    assert after[:4] == pytest.approx(before[:4], abs=0.3) and after[4] == pytest.approx(before[4], abs=0.01)
    for bad in ('{"y":1}', "[]", '"x"', '{"y":0,"tool":0,"seed":1,"h":"!!"}', "{"):
        game = page.url
        page.goto(game.split("games/")[0])   # the game saves as it closes, so break the save from the shelf
        page.evaluate("([k, v]) => localStorage.setItem(k, v)", [KEY + "kesken", bad])
        page.goto(game)
        page.wait_for_function("G3D.ready")
        assert page.is_hidden("#jatka") and page.evaluate("[game, money]") == [None, before[3]], bad
    page.click("#aloita")
    assert page.evaluate("mode") == "play" and page.errors == []


def test_packed_snow_takes_two_passes_by_hand_and_one_by_a_big_machine(open_game):
    """O8: the strip under the tool after each pass over the ski centre's packed snow."""
    page = open_game()
    out = rules(page, """return [0, 2, 3, 4, 5, 6].map(t => {
      const g = newRound(8, t, 3), left = [];
      for (let pass = 0; pass < 2; pass++) {
        g.x = 15; g.z = 19.5; g.a = Math.PI; g.v = 0; g.load = 0;
        for (let i = 0; i < 900 && g.z > 13; i++) step(g, 0, -1);
        let s = 0, n = 0; cellsIn(g, [14.8, 14.6, 15.2, 17], i => { n++; if (g.hard[i] > 0) s++; }); left.push(s / n);
      }
      return left; });""")
    assert all(first > 0.9 and second == 0 for first, second in out[:4]), out
    assert all(first == 0 for first, _ in out[4:]), out


def test_the_wind_blows_snow_back_and_it_pays(open_game):
    """O8, A17."""
    page = open_game()
    out = rules(page, """const g = newRound(7, 0, 3), before = [g.left, g.tot], seen = [];
      for (let i = 0; i < 60 * 23; i++) step(g, 0, i < 30 ? 1 : 0);
      const blowing = g.blow > 0; g.plough = TRUCK; const mid = calm(g);
      for (let i = 0; i < 60 * 4; i++) step(g, 0, 0);
      return { blowing, mid, after: calm(g), more: g.left - before[0], tot: g.tot - before[1], gusts: g.gusts };""")
    assert out["blowing"] and not out["mid"] and out["after"] and out["gusts"] == 1, out
    assert out["more"] > 2 and abs(out["more"] - out["tot"]) < 0.01, out


def test_cars_leave_come_and_never_hit_the_worker(open_game):
    """O8, A16, A17: the parked car waits for a worker in front of it, then goes and drops its snow."""
    page = open_game()
    out = rules(page, """const g = newRound(6, 0, 3), out = {}, run = s => { for (let i = 0; i < s * 60; i++) { step(g, 0, 0); if (push(g, g.tool, g.x, g.z, g.a)) out.hit = 1; } };
      const clear = p => { for (let i = 0; i < g.h.length && share(g) < p; i++) if (g.kind[i] === PAVED) { g.h[i] = 0; if (i % 50 === 0) measure(g); } measure(g); };
      g.x = 7.5; g.z = 13; g.a = Math.PI / 2; g.t = 1; run(1); out.parked = g.cars[0].ph === 2 && !calm(g);
      clear(0.4); run(5); out.waits = g.cars[0].ph === 3 && g.cars[0].s < 0.5; out.hoots = g.fx.filter(f => f[0] === 'tuut').length;
      out.snow = g.h[cellAt(g, 7.5, 9)] > 0.2;
      g.x = 14; g.z = 13; run(6); out.gone = g.cars[0].ph === 4 && g.solid.length === 4;
      clear(0.6); run(1); out.comes = g.cars[1].ph === 1; run(5); out.stands = g.cars[1].ph === 2 && !calm(g);
      out.wall = !!push(g, 0, 20.5, 10, 0); run(16); out.left = g.cars[1].ph === 4 && calm(g);
      // One driving round at random among the cars is never inside one.
      const q = newRound(6, 5, 3); let a = 0; for (let i = 0; i < 9000 && !q.over; i++) { if (i % 80 === 0) a = i * 2.7; step(q, Math.sin(a), Math.cos(a)); if (push(q, 5, q.x, q.z, q.a) && !(out.deep = Math.max(out.deep || 0, Math.hypot(...push(q, 5, q.x, q.z, q.a))))) break; }
      return out;""")
    assert "hit" not in out and out["hoots"] == 1 and out.get("deep", 0) < 0.12, out
    assert all(out[k] for k in ("parked", "waits", "snow", "gone", "comes", "stands", "wall", "left")), out


def test_finds_pay_once_and_fill_the_collection(open_game):
    """O9, A18."""
    page = open_game(raha=0, pihat=1, osattu=True)
    page.click("#aloita")
    show = """() => { const [x, z] = game.finds[0]; game.plough = TRUCK; game.x = x; game.z = z + 1; cellsIn(game, [x - 1, z - 1, x + 1, z + 1], i => { if (game.kind[i] === PAVED) game.h[i] = 0; }); }"""
    page.evaluate(show)
    page.wait_for_function("things.length === 1")
    assert page.evaluate("game.extra") >= 15 and saved(page, "loydot") == [0]
    assert "Mummon lapanen" in page.inner_text("#viesti")
    money = page.evaluate("mode = 'x', money")
    page.evaluate("keep()")
    page.reload()
    page.wait_for_function("G3D.ready")
    assert page.evaluate("[money, game.found & 1, game.extra > 0]") == [money, 1, True]
    page.click("#aarteille")
    assert page.locator("#loydot .on").count() == 1 and page.locator("#loydot div").count() == 17
    page.click("#aarteista")
    # Every yard hides three things on its paving, for any seed; again found, the own thing pays like a coin.
    assert rules(page, """return YARDS.every((Y, y) => [1, 7, 500, 999].every(s => { const g = newRound(y, 0, s); return g.finds.length === (Y.path ? 10 : 3) && g.finds.every(f => kindAt(g, ...f) === PAVED); }))
      && FINDS.length === YARDS.length && worth(0, false) < worth(0, true);""")
    # None lies under a parked car, where there is no snow to clear.
    assert rules(page, """const bare = []; for (const y of [6, 10]) { const g = newRound(y, 0, 1); for (let s = 1; s < 1000; s++) { g.seed = s; hide(g); if (g.finds.length !== 3 || g.finds.some(f => g.h[cellAt(g, ...f)] < SEEN)) bare.push([y, s]); } }
      return bare;""") == []


def test_an_older_players_save_goes_on(open_game):
    """A15: Joulutori done in v2 opens the next yard; a v2 round without the new fields goes on."""
    page = open_game(raha=77, pihat=6, valineet=["kola"], valine="kola", osattu=True, tahdet={str(i): 2 for i in range(1, 7)})
    assert page.evaluate("[open_, money, TOOLS[tool].id, YARDS[yard].name]") == [7, 77, "kola", "Huoltoasema"]
    old = page.evaluate("""() => { const g = newRound(3, 1, 5); for (let i = 0; i < 300; i++) step(g, 0, -1); const o = pack(g); for (const k of [...LATER, 'cars', 'hard']) delete o[k]; return [o, g.left]; }""")
    page = open_game(raha=5, pihat=5, valineet=["kola"], valine="kola", osattu=True, kesken=old[0])
    assert page.evaluate("[game.y, game.tool]") == [3, 1] and abs(page.evaluate("game.left") - old[1]) < 0.1


def test_a_reload_keeps_the_hard_snow_the_cars_and_the_wind(open_game):
    """A18; and a broken part of it is refused."""
    page = open_game()
    out = rules(page, """return [9, 11].map(y => { const fresh = newRound(y, 5, 3).hard, g = newRound(y, 5, 3); for (let i = 0; i < 60 * 26; i++) step(g, Math.sin(i / 200), -1); g.found = 5; g.extra = 30;
      const q = unpack(JSON.parse(JSON.stringify(pack(g)))), bad = [o => { o.hard = 'x'; }, o => { delete o.cars; }, o => { o.cars = [[1, 2]]; }].map(f => { const o = pack(g); f(o); return unpack(o) === null; });
      return { same: q.gusts === g.gusts && q.blow === g.blow && q.found === 5 && q.extra === 30 && JSON.stringify(q.cars) === JSON.stringify(g.cars) && g.hard.every((v, i) => v > 0 === q.hard[i] > 0),
        broke: g.hard.some((v, i) => v <= 0 && fresh[i] > 0), gusts: g.gusts, bad }; });""")
    assert all(o["same"] and o["broke"] and o["bad"][0] for o in out) and all(out[1]["bad"]) and out[1]["gusts"] == 1, out


def test_the_yards_are_on_two_pages_and_the_roads_on_a_third(open_game):
    """O6."""
    page = open_game(pihat=8, osattu=True)
    names = "() => [...document.querySelectorAll('#pihat button')].map(b => b.firstChild.data)"
    assert page.evaluate(names) == ["Huoltoasema", "Satama", "Hiihtokeskus", "Maatila", "Rautatieasema", "Lentokenttä"]
    page.locator("#sivut button").nth(2).click()
    assert page.evaluate(names) == ROADS
    page.locator("#sivut button").nth(0).click()
    assert page.evaluate(names)[0] == "Mummon polku"
    page.locator("#pihat button").nth(2).click()
    page.click("#aloita")
    assert page.evaluate("game.y") == 2 and page.errors == []


@pytest.mark.parametrize("size", [(360, 640), (360, 740), (740, 360)])
def test_every_screen_fits(open_game, size):
    """A9."""
    page = open_game(size, raha=300, pihat=6, valineet=["kola", "linko"], valine="linko", osattu=True)
    fits = """() => [...document.querySelectorAll('button, h1, .kukkaro, #lasku')].filter(e => e.offsetParent !== null || getComputedStyle(e).position === 'fixed')
      .map(e => [e.id || e.textContent, e.getBoundingClientRect()]).filter(([, r]) => r.width && (r.left < -0.5 || r.top < -0.5 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5)).map(([n]) => n)"""
    seen = "() => [...document.querySelectorAll('button')].filter(e => e.getBoundingClientRect().width).length"
    page.click("#aloita")
    assert page.is_visible("#vaihda") and page.is_visible("#suutin") and page.evaluate(fits) == []
    page.click("#tauko")
    assert page.is_visible("#jatka") and page.evaluate(seen) >= 10 and page.evaluate(fits) == []
    page.click("#kauppaan")
    in_view = "i => { const b = document.querySelectorAll('#hylly button')[i].getBoundingClientRect(), s = document.querySelector('#hylly').getBoundingClientRect(); return b.top >= s.top - 1 && b.bottom <= s.bottom + 1; }"
    assert page.evaluate(seen) >= 8 and page.evaluate("getComputedStyle(document.querySelector('#hylly')).touchAction") == "pan-y"
    assert page.evaluate(in_view, 2), "the next tool to buy is in view"
    page.evaluate("document.querySelector('#hylly').scrollTop = 9999")
    assert page.evaluate(in_view, 6) and page.evaluate("document.querySelector('#kaupasta').getBoundingClientRect().bottom <= innerHeight")
    page.click("#kaupasta")
    page.click("#aarteille")
    assert page.evaluate(fits) == [] and page.evaluate("document.querySelector('#loydot').getBoundingClientRect().top >= 0")
    page.click("#aarteista")
    page.click("#jatka")
    page.evaluate("game.plough = TRUCK; game.roof = 3; game.h.fill(0); game.load = 0")
    page.wait_for_selector("#end:not([hidden])")
    assert page.evaluate(seen) >= 3 and page.evaluate(fits) == []
    assert page.errors == []


@pytest.mark.parametrize("size", [(360, 640), (740, 360)])
def test_a_tap_in_the_shop_does_not_move_the_list(open_game, size):
    """A20: the shop opens at the next tool to buy, but stays put when a tool is taken into use."""
    page = open_game(size, raha=300, pihat=6, valineet=ALL[1:6], valine="linko", osattu=True)
    page.click("#kauppaan")
    assert page.evaluate("document.querySelector('#hylly').scrollTop") > 50
    page.evaluate("document.querySelector('#hylly').scrollTop = 0")
    page.locator("#hylly button").nth(0).click()
    assert page.evaluate("[document.querySelector('#hylly').scrollTop, TOOLS[tool].id]") == [0, "lapio"]


def test_turning_the_phone_and_changing_tools_keep_the_round(open_game):
    page = open_game(raha=0, pihat=3, valineet=["kola", "levea", "linko", "traktori"], osattu=True)
    page.click("#aloita")
    rules(page, "bot(game, 12); events_();")
    before = page.evaluate("[game.y, game.paid, allSnow(game)]")
    turn(page, {"width": 740, "height": 360})
    ids = []
    for _ in range(5):
        page.click("#vaihda")
        ids.append(page.evaluate("TOOLS[game.tool].id"))
    assert sorted(ids) == sorted(ALL[:5]), ids
    after = page.evaluate("[game.y, game.paid, allSnow(game)]")
    assert after == pytest.approx(before, abs=0.01) and page.evaluate("mode") == "play" and page.errors == []


def test_a_phone_without_3d_says_so(open_game):
    """A10."""
    page = open_game()
    page.add_init_script("HTMLCanvasElement.prototype.getContext = (f => function (k, ...a) { return /webgl/.test(k) ? null : f.call(this, k, ...a); })(HTMLCanvasElement.prototype.getContext)")
    page.reload()
    page.wait_for_selector("#vika:not([hidden])")
    assert "3D" in page.inner_text("#vika")


TRIPS = """const trips = (t, past, n) => {   // fresh snow over one stretch of the shop's left edge, pushed out n times
        const g = newRound(3, t, 3), T = TOOLS[t], out = { slid: 0 }; g.plough = TRUCK;
        for (let trip = 0; trip < n; trip++) {
          cellsIn(g, [4, 12.5, 9, 13.5], i => { g.h[i] = Math.max(g.h[i], 0.15); });
          g.x = 9; g.z = 13; g.a = -Math.PI / 2; g.v = g.load = 0;
          for (let i = 0; i < 900 && g.x - T.reach > 4 - past && !(i > 60 && Math.abs(g.v) < 0.02); i++) step(g, -1, (13 - g.z) * 2);
          g.x = 9; g.v = 0; for (let i = 0; i < 150; i++) step(g, 0, 0);
          out.slid += g.fx.splice(0).filter(f => f[0] === 'valuu').length;
        }
        return out.slid; };"""


def test_a_big_bank_slides_back_unless_it_is_pushed_farther(open_game):
    """O10, O11: the same loads left at the edge slide back; pushed two metres on they stay."""
    page = open_game()
    out = rules(page, TRIPS + "return [[1, 22], [2, 14], [4, 14]].map(([t, n]) => [0.1, 2].map(past => trips(t, past, n)));")
    assert all(at_edge > 0 and farther == 0 for at_edge, farther in out), out


BANK = """const bank = (t, high) => { const g = newRound(3, t, 3); g.plough = TRUCK; g.t = 1;
        for (let i = 0; i < g.h.length; i++) if (g.kind[i] === PAVED) g.h[i] = 0;
        cellsIn(g, [16, 6, 20, 10], i => { g.h[i] = 0.2; });   // some snow far away, so the round goes on
        cellsIn(g, [1.5, 12.5, 4, 13.5], i => { g.h[i] = high; }); g.x = 12; g.z = 12; measure(g); g.best = g.tot - g.left; g.paid = Math.floor(g.best * PAY.snow); return g; };"""


def test_a_slide_costs_work_not_money_and_the_round_waits_for_it(open_game):
    """A21, A22, A23: it gives a moment's warning; no snow is made or lost; it pays nothing new;
    the round never ends under it, and does end when it has stopped."""
    page = open_game()
    out = rules(page, BANK + """const g = bank(0, 1.6), all = allSnow(g), paid = g.paid, out = {}, far = g.left;
      for (let i = 0; i < 60 * WARN / 2; i++) step(g, 0, 0);
      out.warned = g.slip.size > 0 && g.left === far; out.waits = !calm(g);
      let n = 0; for (; n < 1200 && g.slip.size; n++) step(g, 0, 0);
      out.stops = n; out.on = g.left - far; out.over = !!g.over; out.off = Math.abs(allSnow(g) - all) / all; out.paid = g.paid - paid;
      cellsIn(g, [4, 4, 20, 18], i => { if (g.kind[i] === PAVED) g.h[i] = 0; }); for (let i = 0; i < 300 && !g.over; i++) step(g, 0, 0);
      out.end = !!g.over; out.more = g.paid - Math.floor(g.tot * PAY.snow);
      const low = bank(0, 0.9); was = low.left; for (let i = 0; i < 300; i++) step(low, 0, 0); out.low = low.left - was;
      return out;""")
    assert out["warned"] and out["waits"] and out["stops"] < 600, out
    assert out["on"] > 0.1 and not out["over"] and out["off"] < 0.001 and out["paid"] == 0, out
    assert out["end"] and out["more"] <= 0 and out["low"] == 0, out


def test_a_bank_is_shoved_only_away_from_the_paving(open_game):
    """A24, A25: also with the blower, which throws a bank only when it lands farther out."""
    page = open_game()
    out = rules(page, BANK + """const near = g => { let s = 0; cellsIn(g, [3, 12.5, 4, 13.5], i => { s += g.h[i]; }); return s * AREA; };
      const go = (t, x, dir, side) => { const g = bank(t, 0.8), all = allSnow(g), was = near(g), far = g.left; g.side = side; g.x = x; g.z = 13; g.a = dir * Math.PI / 2; for (let i = 0; i < 90; i++) step(g, dir, 0); return { gone: 1 - near(g) / was, on: g.left - far, off: Math.abs(allSnow(g) - all) / all }; };
      return { out: go(1, 4.5, -1), home: go(1, 1.5, 1), ahead: go(3, 4.5, -1, 0), toward: go(3, 1.5, 1, 0) };""")
    assert out["out"]["gone"] > 0.4 and out["ahead"]["gone"] > 0.4, out
    assert abs(out["home"]["gone"]) < 0.25 and out["home"]["on"] == 0 and out["toward"]["on"] == 0, out
    assert all(o["off"] < 0.001 for o in out.values()), out


def test_every_yard_still_gets_done_in_time(open_game):
    """A26: with one of the big machines, the third star's time included."""
    page = open_game()
    out = rules(page, "return YARDS.slice(0, PIHAT).map((Y, y) => { for (const t of [5, 6, 4]) for (const s of [3, 4]) { const r = bot(newRound(y, t, s), Y.par); if (r.over && r.t <= Y.par) return 1; } return Y.name; });")
    assert out == [1] * 12


def test_a_slide_is_told_once_a_round_and_a_finger_shoves_the_bank(open_game):
    """O10, O11, A27."""
    page = open_game(pihat=4, osattu=True, valineet=["kola"], valine="kola")
    page.evaluate("yard = 3")
    page.evaluate("play(true)")
    pile = "() => { game.plough = TRUCK; cellsIn(game, [4, 11, 8, 15], i => { game.h[i] = 0; }); cellsIn(game, [2.5, 12, 4, 14], i => { game.h[i] = 1.6; }); game.x = 6; game.z = 13; game.a = -Math.PI / 2; soil(game, 0, 0, 24, 18); }"
    page.evaluate(pile)
    page.wait_for_function("document.querySelector('#viesti').textContent.includes('Lumikasa valuu takaisin!')")
    page.wait_for_function("game.slip.size === 0 && note <= 0", timeout=20000)
    page.evaluate(pile)
    page.wait_for_function("game.slip.size > 0 && [...game.slip.values()].some(a => a > WARN + 0.2)")
    assert page.is_hidden("#viesti")
    page.wait_for_function("game.slip.size === 0", timeout=20000)
    far = page.evaluate("() => { let s = 0; cellsIn(game, [0, 12, 2, 14], i => { s += game.h[i]; }); return s; }")
    finger(page, "pointerdown", 180, 400)
    finger(page, "pointermove", 110, 400)
    page.wait_for_function("game.x < 2.2", timeout=15000)
    finger(page, "pointerup", 110, 400)
    assert page.evaluate("() => { let s = 0; cellsIn(game, [0, 12, 2, 14], i => { s += game.h[i]; }); return s; }") > far + 3
    assert page.evaluate("game.h[cellAt(game, 3.8, 13)]") < 0.8 and page.errors == []


def test_no_heap_grows_into_a_tower(open_game):
    """A24: whole Satama rounds with the ploughs and the big blower. A shove never lifts a cell over TOP;
    emptying a full tool may, a little, as nobody is left stuck with a load."""
    page = open_game()
    out = rules(page, """return [[4, 3], [4, 5], [5, 3], [5, 4], [6, 3]].map(([t, s]) => {
      const g = newRound(7, t, s), out = { top: 0, over: 0, steps: 0, shoved: 0 }, real = fill;
      const see = (...a) => { const was = g.h.slice(), rest = real(...a); for (let i = 0; i < was.length; i++) if (g.h[i] > was[i] + 1e-6) out.shoved = Math.max(out.shoved, g.h[i]); return rest; };
      fill = see; step_ = step; const one = step; step = (...a) => { one(...a); let m = 0; for (const v of g.h) if (v > m) m = v; out.top = Math.max(out.top, m); out.steps++; if (m > TOP + 0.4) out.over++; };
      try { bot(g, 200); } finally { fill = real; step = one; }
      return { ...out, over: out.over / out.steps }; });""".replace("step_ = step; ", ""))
    assert all(o["shoved"] < 1.81 for o in out), out
    assert all(o["steps"] > 5000 and o["top"] < 4 and o["over"] < 0.2 for o in out), out


def test_no_bank_lies_where_it_cannot_be_shoved(open_game):
    """O11: beside the paving no gap between two buildings is narrower than 3 m."""
    page = open_game()
    assert rules(page, """const bad = []; YARDS.forEach((Y, y) => { const g = newRound(y, 0, 1);
      for (let j = 0; j < g.nz - 1; j++) for (let k = 0; k < g.nx; k++) { const at = k => k < 0 || k >= g.nx ? SOLID : g.kind[j * g.nx + k];
        if (at(k) || g.kind[(j + 1) * g.nx + k] !== PAVED || at(k - 1) !== SOLID) continue;
        let n = 0; while (at(k + n) === 0) n++; if (at(k + n) === SOLID && n * CELL < 3) bad.push([Y.name, k * CELL, j * CELL, n * CELL]); } }); return bad;""") == []


CARS = [[1, 0], [3, 0], [6, 0], [6, 1], [10, 0], [10, 1], [11, 0]]   # yard and car
CAR = """const beside_ = (y, n, tool) => { const g = newRound(y, tool || 0, 3), b = autos(YARDS[y])[n], q = moving(g, n); g.t = 1; if (q) { q.ph = 2; q.s = 0; q.t = q.t < 0 && YARDS[y].cars[n].visit ? STAY : q.t; solids(g); }
        for (const [x, z, a] of [[b[0] - 0.6, b[1] + 2, 0], [b[2] + 0.6, b[1] + 2, 0], [(b[0] + b[2]) / 2, b[3] + 0.6, 0]]) if (!push(g, g.tool, x, z, a)) { g.x = x; g.z = z; g.a = a; break; } return g; };
      const scrub = (g, part) => { const b = autos(YARDS[g.y])[g.brush]; for (let k = 0; k < 40 * (part || 1) && g.brush >= 0; k++) { const x = b[0] + 0.1 + k % 8 * 0.26; wipe(g, x, b[1], x, b[3]); } };"""


def test_every_car_can_be_brushed_and_pays_once_on_the_bill(open_game):
    """O12, A30, A31, A32: no snow is lost, what lands on the paving pays when it is cleared."""
    page = open_game()
    assert rules(page, "return YARDS.flatMap((Y, y) => autos(Y).map((b, n) => [y, n]));") == CARS
    out = rules(page, CAR + """return %s.map(([y, n]) => { const g = beside_(y, n), near = carNear(g), all = allSnow(g), tot = g.tot, best = g.best, left = g.left;
      g.brush = n; const still = wipe(g, 5, 5, 5, 5); scrub(g); measure(g); const pay = g.washed, again = carNear(g); g.brush = n; scrub(g);
      return { near, n, still, clean: snowOn(g.roofs[n]), again, pay, want: 15 + 6 * y, twice: g.washed - pay, fell: allSnow(g) - all, known: Math.abs((g.tot - tot) - (g.left - left)), out: g.brush }; });""" % CARS)
    for o in out:
        assert o["near"] == o["n"] and o["again"] != o["n"] and o["still"] == 0 and o["clean"] == 0, o
        assert o["pay"] == o["want"] and o["twice"] == 0 and o["fell"] == pytest.approx(0.4, abs=0.001) and o["known"] < 1e-4, o


def test_brushing_is_optional_and_brings_more_money(open_game):
    """O13, A31: the same yard without and with a clean car; both get done, with the same stars."""
    page = open_game()
    bare, washed = rules(page, CAR + """return [0, 1].map(on => { const g = beside_(3, 0, 4); if (on) { g.brush = 0; scrub(g); } g.x = 12; g.z = 16; g.a = Math.PI; const r = bot(g, 500); return { over: g.over, paid: g.paid, t: g.t }; });""")
    assert bare["over"]["cars"] == 0 and washed["over"]["cars"] == 33, (bare, washed)
    assert bare["over"]["stars"] >= 2 and washed["over"]["stars"] >= 2 and washed["paid"] >= bare["paid"], (bare, washed)


def test_a_car_waits_for_the_brush_and_a_clean_roof_drops_nothing(open_game):
    """A33, A34."""
    page = open_game()
    out = rules(page, CAR + """const leave = part => { const g = beside_(6, 0), b = autos(YARDS[6])[0], under = () => { let s = 0; cellsIn(g, b, i => { s += g.h[i]; }); return s * AREA; };
        for (let i = 0; i < g.h.length; i++) if (g.kind[i] === PAVED && i % 2) g.h[i] = 0; measure(g); g.brush = 0; const t = g.t;
        for (let i = 0; i < 900; i++) step(g, 0, 0); const waited = g.cars[0].ph === 2, clock = g.t - t;
        if (part) scrub(g, part); g.brush = -1; const was = under(); for (let i = 0; i < 240 && g.cars[0].ph === 2; i++) step(g, 0, 0); step(g, 0, 0);
        return { waited, clock, gone: g.cars[0].ph === 3, dropped: under() - was, tells: g.fx.filter(f => f[0] === 'autolumi').length }; };
      const visit = beside_(6, 1); visit.brush = 1; for (let i = 0; i < 1200; i++) step(visit, 0, 0); const stays = visit.cars[1].ph; visit.brush = -1; for (let i = 0; i < 600; i++) step(visit, 0, 0);
      return { snowy: leave(0), clean: leave(1), stays, then: visit.cars[1].ph };""")
    for o in (out["snowy"], out["clean"]):
        assert o["waited"] and o["gone"] and o["clock"] == pytest.approx(15, abs=0.1), out
    assert out["snowy"]["dropped"] > 1.5 and out["snowy"]["tells"] == 1, out
    assert out["clean"]["dropped"] < 0.05 and out["clean"]["tells"] == 0, out
    assert out["stays"] == 2 and out["then"] == 3, out


def test_a_half_brushed_car_is_saved_and_an_old_round_has_snowy_cars(open_game):
    """A35."""
    page = open_game()
    out = rules(page, CAR + """const g = beside_(3, 0); g.brush = 0; const b = autos(YARDS[3])[0]; wipe(g, 4.4, 8, 4.4, 12); wipe(g, 4.4, 12, 4.4, 8);
      const o = JSON.parse(JSON.stringify(pack(g))), back = unpack(o), old = { ...o }; delete old.roofs; delete old.washed;
      const bad = ['x', [], ['12'], ['z'.repeat(105)]].map(v => snowOn(unpack({ ...o, roofs: v }).roofs[0]));
      const paid = unpack(o); paid.brush = 0; scrub(paid); const again = unpack(JSON.parse(JSON.stringify(pack(paid))));
      return { part: snowOn(g.roofs[0]), back: snowOn(back.roofs[0]), brush: back.brush, zeros: back.roofs[0].filter(v => !v).length === g.roofs[0].filter(v => !v).length,
        old: snowOn(unpack(old).roofs[0]), money: unpack(old).washed, bad, washed: again.washed, near: carNear(again) };""")
    assert 0.3 < out["part"] < 0.95 and out["back"] == pytest.approx(out["part"], abs=0.06) and out["zeros"], out
    assert out["brush"] == -1 and out["old"] == 1 and out["money"] == 0 and out["bad"] == [1, 1, 1, 1], out
    assert out["washed"] == 33 and out["near"] == -1, out


def strokes(page, spots):
    """Drags the brush along the car from end to end, at the given shares of its width."""
    for q in spots:
        ends = page.evaluate("""q => { const b = autos(YARDS[game.y])[game.brush], x = b[0] + (b[2] - b[0]) * q; return [b[1], b[3]].map(z => { const [u, v] = G3D.at(x, 1.1, z); return [u * W, v * H]; }); }""", q)
        (x0, y0), (x1, y1) = ends
        finger(page, "pointerdown", x0, y0)
        for k in range(1, 13):
            finger(page, "pointermove", x0 + (x1 - x0) * k / 12, y0 + (y1 - y0) * k / 12)
        finger(page, "pointerup", x1, y1)


@pytest.mark.parametrize("size", [(360, 640), (360, 740), (740, 360)])
def test_a_finger_brushes_the_car(open_game, size):
    """O12, A29, A35: the button comes beside the car, the finger wipes, one can leave half way."""
    page = open_game(size, pihat=4, osattu=True, valineet=["kola", "linko"], valine="linko")
    page.evaluate("yard = 3")
    page.evaluate("play(true)")
    page.wait_for_function("document.querySelector('#raha').textContent")
    assert page.is_hidden("#harjaa"), "far from the car"
    page.evaluate("game.x = 6.7; game.z = 10.5; game.a = Math.PI")
    page.wait_for_selector("#harjaa:not([hidden])")
    boxes = page.evaluate("['harjaa', 'suutin', 'vaihda', 'tauko'].map(i => document.getElementById(i).getBoundingClientRect()).map(r => [r.top, r.bottom, r.left, r.right])")
    assert all(b[0] >= 0 and b[1] <= size[1] and b[3] <= size[0] for b in boxes), boxes
    assert all(boxes[0][1] <= b[0] or b[1] <= boxes[0][0] or boxes[0][2] >= b[3] or b[2] >= boxes[0][3] for b in boxes[1:]), boxes
    page.click("#harjaa")
    page.wait_for_timeout(900)
    corners = page.evaluate("() => { const b = autos(YARDS[3])[0]; return [[0, 1], [2, 1], [0, 3], [2, 3]].map(([i, j]) => G3D.at(b[i], 1, b[j])); }")
    assert all(0.02 < u < 0.98 and 0.02 < v < 0.98 for u, v in corners), corners
    under = page.evaluate("""() => { const b = autos(YARDS[3])[0], r = document.querySelector('#harjaa').getBoundingClientRect(), [u, v] = G3D.at(b[2], 1, b[3]); return u * W > r.left && v * H > r.top; }""")
    assert not under, "the button covers the car"
    at = page.evaluate("[game.x, game.z]")
    strokes(page, [0.2, 0.5])
    half = page.evaluate("snowOn(game.roofs[0])")
    assert 0.1 < half < 0.9 and page.inner_text("#harjaa small") == "Lopeta" and page.is_hidden("#vaihda")
    page.click("#harjaa")
    page.click("#tauko")
    page.click("#jatka")
    assert page.evaluate("[game.brush, snowOn(game.roofs[0])]") == [-1, half]
    page.wait_for_selector("#harjaa:not([hidden])")
    page.click("#harjaa")
    page.wait_for_timeout(900)
    for _ in range(4):
        if page.evaluate("game.brush") >= 0:
            strokes(page, [0.1, 0.35, 0.6, 0.9])
    page.wait_for_function("document.querySelector('#viesti').textContent.includes('+33 € pihan laskuun')")
    assert page.evaluate("[game.brush, game.washed]") == [-1, 33] and page.is_hidden("#harjaa")
    assert page.evaluate("[game.x, game.z]") == pytest.approx(at, abs=0.05) and saved(page, "harjattu") is True
    page.evaluate("game.plough = TRUCK; game.h.fill(0); game.load = 0")
    page.wait_for_selector("#end:not([hidden])")
    assert "Harjatut autot+33 €" in page.evaluate("document.querySelector('#lasku').textContent")
    assert saved(page, "raha") == page.evaluate("money") >= 33 and page.errors == []


def test_the_reminder_of_a_snowy_car_does_not_hide_the_plough_trucks_warning(open_game):
    """Both are due at 60 %: the truck's warning comes first, the reminder when the truck has passed."""
    page = open_game()
    out = rules(page, """return [1, 3].map(y => { const g = newRound(y, 0, 3), at = {}; g.t = 1;
      for (let i = 0; i < g.h.length; i++) if (g.kind[i] === PAVED && i % 12) g.h[i] = 0;
      for (let n = 0; n < 60 * (TRUCK + 2); n++) { step(g, 0, 0); for (const [f] of g.fx.splice(0)) if (!(f in at)) at[f] = n / 60; }
      return [at.aura, at.autolumessa, TRUCK]; });""")
    assert all(aura is not None and told is not None and told - aura >= truck - 0.1 for aura, told, truck in out), out


def test_turning_the_phone_while_brushing_keeps_the_car_under_the_brush(open_game):
    """A35."""
    page = open_game(pihat=4, osattu=True)
    page.evaluate("yard = 3")
    page.evaluate("play(true)")
    page.evaluate("game.x = 6.7; game.z = 10.5; game.a = Math.PI")
    page.click("#harjaa")
    page.wait_for_timeout(900)
    strokes(page, [0.2])
    half = page.evaluate("snowOn(game.roofs[0])")
    turn(page, {"width": 740, "height": 360})
    page.wait_for_timeout(300)
    assert half < 1 and page.evaluate("[game.brush, snowOn(game.roofs[0])]") == [0, half]
    for _ in range(4):
        if page.evaluate("game.brush") >= 0:
            strokes(page, [0.1, 0.35, 0.6, 0.9])
    assert page.evaluate("[game.brush, game.washed]") == [-1, 33] and page.errors == []


@pytest.mark.parametrize("size", [(360, 740), (740, 360)])
@pytest.mark.parametrize("y, x, z", [(3, 8.5, 6.5), (5, 12, 12)])
def test_no_stone_shows_through_thin_snow(open_game, y, x, z, size):
    """O14: Eero's recording from Tori. Snow is drawn wherever there is any, however thin, and nowhere else."""
    page = open_game(size, pihat=12, osattu=True)
    page.evaluate("([y, x, z]) => { yard = y; play(true); window.HOLD = 1; last = null; Object.assign(game, { x, z, a: Math.PI }); }", [y, x, z])

    def dark(depth):
        """The share of the paving in front of the camera, clear of things and the worker, drawn as dark as stone."""
        return page.evaluate("""async h => { for (let i = 0; i < game.h.length; i++) if (game.kind[i] === PAVED) game.h[i] = h;
          soil(game, 0, 0, game.nx * CELL, game.nz * CELL);
          for (let n = 0; n < 40; n++) await new Promise(requestAnimationFrame);
          const gl = document.getElementById('g'), c = document.createElement('canvas'), w = c.width = gl.width, H = c.height = gl.height, q = c.getContext('2d'); q.drawImage(gl, 0, 0);
          const d = q.getImageData(w * 0.35 | 0, H * 0.66 | 0, w * 0.3 | 0, H * 0.14 | 0).data;
          let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] < 420) n++; return n / (d.length / 4); }""", depth)

    shares = {depth: round(dark(depth), 3) for depth in (0, 0.007, 0.02, 0.05, 0.3)}
    if SHOTS:
        for depth in (0.02, 0):
            dark(depth)
            page.screenshot(path=f"{SHOTS}/thin-{y}-{size[0]}-{depth}.png")
    assert shares[0] > 0.9 and max(shares[d] for d in shares if d) < 0.02, shares
    assert page.errors == []


DRIVER = r"""
// A driver with a plan: up one lane, out and back along both arms of every crossing road, and down the other lane, turning
// the blade at driveways on purpose; then the rest where it lies.
function driver(g, o = {}) {
  const Y = YARDS[g.y], v = o.v || 1, legs = []; let n = 0, stuck = 0, sx = 0, sz = 0;
  const blade = () => { let side = -1; if (Y.gates && o.careful !== false) { const over = d => { const t = [Math.sin(g.a - d * Math.PI / 2), Math.cos(g.a - d * Math.PI / 2)], f = TOOLS[AURA].toss + Math.abs(g.v) * FLING, x = g.x + Math.sin(g.a) * 3.1, z = g.z + Math.cos(g.a) * 3.1; return [f - 1, f, f + 1].some(f => Y.gates.some(b => x + t[0] * f > b[0] - 1 && x + t[0] * f < b[2] + 1 && z + t[1] * f > b[1] - 1.2 && z + t[1] * f < b[3] + 1.2)); }; if (over(1) && !over(-1)) side = 1; } return side; };
  const go = (x, z, m, throwTo) => { let dx = x - g.x, dz = z - g.z, l = Math.hypot(dx, dz) || 1; const off = Math.abs(wrap(Math.atan2(dx, dz) - g.a));
    if (off > 2) { const b = g.a + 1.5 * (wrap(Math.atan2(dx, dz) - g.a) > 0 ? 1 : -1); dx = Math.sin(b); dz = Math.cos(b); l = 1; }   // never the reverse gear by chance
    if (++n % 90 === 0) { stuck = Math.hypot(g.x - sx, g.z - sz) < 0.5 ? 70 : 0; sx = g.x; sz = g.z; }
    if (stuck > 0) { stuck--; dx = -Math.sin(g.a + 0.3); dz = -Math.cos(g.a + 0.3); l = 1; }
    g.side = throwTo === undefined ? blade() : throwTo; step(g, dx / l * m, dz / l * m); };
  const way = [], close = (pts, x, z) => pts.reduce((b, p, i) => Math.hypot(p[0] - x, p[1] - z) < Math.hypot(pts[b][0] - x, pts[b][1] - z) ? i : b, 0);
  const along = ({ pts, half }, i, to) => { const d = Math.sign(to - i), off = half > 3 ? half / 2 : 0; for (; i !== to; i += d) { const a = pts[i], b = pts[i + d], l = Math.hypot(b[0] - a[0], b[1] - a[1]); way.push([a[0] - (b[1] - a[1]) / l * off, a[1] + (b[0] - a[0]) / l * off]); } };
  const turn = (c, far = 6) => { const p = way[way.length - 1] || [c[0], c[1] - 1], t0 = Math.atan2(p[0] - c[0], p[1] - c[1]); for (let t = 0.3; t < far; t += 0.3) way.push([c[0] + Math.sin(t0 + t) * 4.3, c[1] + Math.cos(t0 + t) * 4.3, 0.7]); };
  const [main, ...over] = Y.roads, end = (road, n) => close(road.pts, ...Y.ends[n]); let at = end(main, 1), top = end(main, 0);
  for (let k = over.length - 1; k >= 0; k--) { const c = Y.crossings[k], i = close(main.pts, c[0], c[1]), q = over[k], j = close(q.pts, c[0], c[1]), a = end(q, k * 2 + 2), b = end(q, k * 2 + 3); along(main, at, i); along(q, j, b - 4); turn(Y.ends[k * 2 + 3]); along(q, b - 5, a + 4); turn(Y.ends[k * 2 + 2]); along(q, a + 5, j); at = i; }
  along(main, at, top + 4); turn(Y.ends[0]); along(main, top + 5, end(main, 1) - 4); turn(Y.ends[1]); along(main, end(main, 1) - 5, top);
  for (let k = 0, age = 0; k < way.length && !g.over; age++) { const [x, z, m = 1] = way[k]; if (Math.hypot(x - g.x, z - g.z) < (m < 1 ? 2.2 : 4) || age > 240) { k++; age = 0; if (k % 200 === 0) legs.push([Math.round(g.t), +share(g).toFixed(3)]); continue; } go(x, z, v * m); }
  legs.push([Math.round(g.t), +share(g).toFixed(3)]);
  // The rest: the nearest snow, with what lies ahead first.
  let goal = null, age = 0;
  while (!g.over && g.t < (o.max || 400)) { if (!goal || g.h[cellAt(g, ...goal)] <= SEEN || ++age > 240) { age = 0; goal = null; let best = 1e9; for (let i = 0; i < g.h.length; i += 3) if (g.kind[i] === PAVED && g.h[i] > SEEN) { const x = (i % g.nx + 0.5) * CELL, z = (Math.floor(i / g.nx) + 0.5) * CELL, d = Math.hypot(x - g.x, z - g.z), c = d + Math.abs(wrap(Math.atan2(x - g.x, z - g.z) - g.a)) * 5 + (d < 3 ? 6 : 0) + ((i * 7919) % 97) / 50; if (c < best) { best = c; goal = [x, z]; } } if (!goal) break; }
    // Throws where the road ends sooner.
    const out = s => { const a = g.a + s * Math.PI / 2, f = TOOLS[AURA].toss + Math.abs(g.v) * FLING; return verge(Y, g.x + Math.sin(g.a) * 3 + Math.sin(a) * f, g.z + Math.cos(g.a) * 3 + Math.cos(a) * f); }; const b = blade(); go(...goal, v, b === 1 ? 1 : out(1) > out(-1) ? 1 : -1); }
  return { t: Math.round(g.t), share: +share(g).toFixed(3), over: g.over, legs, open: g.gates.filter((q, n) => open(g, n)).length, paid: g.paid, slid: g.fx.filter(f => f[0] === 'valuu').length, toot: g.fx.filter(f => f[0] === 'tuut').length, high: +g.h.reduce((a, b) => Math.max(a, b), 0).toFixed(2) };
}
"""


def road_rules(page, body):
    return rules(page, DRIVER + body)


def test_every_road_is_ten_times_as_long_as_at_first(open_game):
    """O3: Eero's words on the first try: "ainakin 10x jokainen". The first roads were this many metres between their turning places."""
    page = open_game()
    out = rules(page, """return YARDS.slice(PIHAT).map(Y => { let l = 0; Y.path.forEach(([x, z], i) => { const q = Y.path[i - 1]; if (q && q[1] >= Y.ends[0][1] - 0.1 && z <= Y.ends[1][1] + 0.1) l += Math.hypot(x - q[0], z - q[1]); }); return [Y.name, l]; });""")
    assert [n for n, _ in out] == ROADS
    assert all(l >= 10 * was for (_, l), was in zip(out, [61, 67, 83, 99, 76])), out


@pytest.mark.parametrize("y", range(12, 17))
def test_every_road_is_done_in_time_and_speed_pays(open_game, y):
    """O1, A1, A5, A7: a careful driver gets three stars, half the speed takes over half as long again, and the
    round stays small enough to move to another phone (200 kB, siirto.js) and comes back as it was."""
    page = open_game()
    out = road_rules(page, """const y = %d, g = newRound(y, AURA, 3); let big = 0, off = 0, lost = 0; const at = step; let n = 0;
      step = (g, ...q) => { at(g, ...q); if (++n %% 3000 === 0 && !g.over) { const t = JSON.stringify(pack(g)), o = unpack(JSON.parse(t)); big = Math.max(big, new TextEncoder().encode(t).length); if (!o) { lost++; return; }
        off = Math.max(off, Math.abs(share(o) - share(g))); for (let i = 0; i < g.h.length; i++) if (g.kind[i] === PAVED && Math.abs(o.h[i] - g.h[i]) > 0.002) lost++; if (o.shut.some((v, i) => v !== !open(g, i))) lost++; } };
      const a = driver(g, { max: 600 }); step = at; const slow = y === 12 ? driver(newRound(y, AURA, 3), { v: 0.5, max: 600 }).t / a.t : 2;
      return { n, big, off, lost, stars: a.over && a.over.stars, t: a.t, par: YARDS[y].par, base: a.over && a.over.base, slow };""" % y)
    assert out["stars"] == 3 and out["par"] * 0.5 < out["t"] <= out["par"] * 0.8 and out["base"] > 600 and out["slow"] > 1.5, out
    assert 0 < out["big"] < 190_000 and out["off"] < 0.002 and out["lost"] == 0, out


def test_the_blade_throws_to_its_side_and_farther_with_speed(open_game):
    """A1, A2."""
    page = open_game()
    out = road_rules(page, """return [[1, 1], [-1, 1], [-1, 0.4]].map(([side, m]) => { const g = newRound(12, AURA, 3), before = allSnow(g); g.side = side; let far = 0, n = 0, load = 0;
      for (let i = 0; i < 120; i++) { g.land = null; step(g, 0, -m); load = Math.max(load, g.load); if (g.land && i > 60) { n++; far += g.land[0] - g.x; } }
      return { far: far / n, load, off: Math.abs(allSnow(g) - before) / before, paid: g.paid }; });""")
    left, right, slow = out
    assert left["far"] < -4.5 and right["far"] > 4.5 and 2.5 < slow["far"] < right["far"] - 1, out
    assert all(o["off"] < 0.001 and o["load"] == 0 for o in out) and right["paid"] >= 5, out


def test_an_open_driveway_pays_and_a_blocked_one_does_not(open_game):
    """A3: also opened again, and none at all when nobody minds them."""
    page = open_game()
    out = road_rules(page, """const g = newRound(13, AURA, 3), full = gatePay(13) * g.gates.length, at = () => open(g, 0); g.t = 1; step(g, 0, 0); const was = at();
      const cells_ = g.gates[0]; cells_.forEach(i => { g.h[i] += 0.1; }); step(g, 0, 0); const shut = !at() && g.shut[0], told = g.fx.filter(f => f[0] === 'tukko').length;
      const end = g => { for (let i = 0; i < g.h.length; i++) if (g.kind[i] === PAVED) g.h[i] = 0; measure(g); finish(g); return g.over.gates; };
      const o = unpack(JSON.parse(JSON.stringify(pack(g)))), less = end(o);
      const b = YARDS[13].gates[0], mid = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2], by = YARDS[13].path.reduce((p, q) => Math.hypot(q[0] - mid[0], q[1] - mid[1]) < Math.hypot(p[0] - mid[0], p[1] - mid[1]) ? q : p), way = mid[0] > by[0] ? 1 : -1; g.riders = []; g.next = 1e9; g.x = by[0] - way * 3; g.z = mid[1]; g.a = way * Math.PI / 2; for (let i = 0; i < 200 && !at(); i++) step(g, way, 0); const again = at(); 
      const mind = driver(newRound(13, AURA, 3)), not = driver(newRound(13, AURA, 3), { careful: false });
      return { was, shut, told, less, full, n: g.gates.length, again, all: end(newRound(13, AURA, 3)), mind: mind.over.gates, not: not.over.gates, falls: (() => { const q = newRound(16, AURA, 3); q.fallen = YARDS[16].falls; fall(q, [0, 0, YARDS[16].w, YARDS[16].d], q.fallen); return q.gates.every((c, n) => open(q, n)); })() };""")
    assert out["was"] and out["shut"] and out["told"] == 1 and out["again"] and out["falls"], out
    assert out["full"] == out["all"] and out["less"] == out["all"] * (1 - 1 / out["n"]) and out["n"] >= 25, out
    assert out["mind"] == out["full"] and out["not"] < out["mind"] / 2, out


def test_a_car_stops_for_the_truck_and_gives_way(open_game):
    """A2, A4: head on in its lane it stops, hoots once, backs away; otherwise it drives through."""
    page = open_game()
    out = road_rules(page, """const out = {}, Y = YARDS[14], run = (g, f, s) => { for (let i = 0; i < s * 60 && !f(g); i++) { step(g, 0, 0); const p = push(g, AURA, g.x, g.z, g.a); if (p && Math.hypot(...p) > 0.01) out.hit = 1; } };
      const at = dir => lane(Y, { road: 0, s: 400, dir }), toots = g => g.fx.filter(f => f[0] === 'tuut').length, one = (x, z) => { const g = newRound(14, AURA, 3); Object.assign(g, { t: 1, next: 1e9, x, z, a: 0 }); g.riders = [{ look: 0, road: 0, s: 450, dir: -1, go: 1, wait: 0 }]; return g; };
      const g = one(...at(-1)), q = g.riders[0]; run(g, toots, 20); const s = q.s; out.near = Math.hypot(...lane(Y, q).slice(0, 2).map((v, i) => v - [g.x, g.z][i]));
      run(g, () => 0, 2); out.waits = q.s === s; run(g, g => !g.riders.length, 20); out.gone = !g.riders.length; out.hoots = toots(g);
      const b = one(...at(1)); let past = 0; run(b, g => { if (g.riders[0] && g.riders[0].s < 395) past = 1; return !g.riders.length; }, 40); out.through = past && !toots(b);
      const d = newRound(14, AURA, 5); let deep = 0, met = 0; for (let i = 0; i < 60 * 60 && !d.over; i++) { met = Math.max(met, d.riders.length); step(d, Math.sin(i / 300), Math.sin(i / 211)); const p = push(d, AURA, d.x, d.z, d.a); if (p) deep = Math.max(deep, Math.hypot(...p)); }
      return { ...out, deep, met };""")
    assert "hit" not in out and out["waits"] and out["gone"] and out["hoots"] == 1 and out["through"], out
    assert out["near"] > 2 and out["met"] > 1 and out["deep"] < 0.2, out


@pytest.mark.parametrize("y", range(12, 17))
def test_a_crossing_car_struck_in_its_side_gets_away(open_game, y):
    """A4: the truck is held straight on into a crossing car, wherever it meets it; neither is left standing."""
    page = open_game()
    out = road_rules(page, """const Y = YARDS[%d], c = Y.crossings[0], P = Y.roads[1].pts, far = p => Math.hypot(p[0] - c[0], p[1] - c[1]), mid = P.reduce((b, p, i) => far(p) < far(P[b]) ? i : b, 0), out = [];
      for (let d = -9; d <= 9; d++) for (const dir of [1, -1]) { const g = newRound(%d, AURA, 3); Object.assign(g, { t: 1, next: 1e9, x: c[0], z: c[1] + 14, a: Math.PI }); g.riders = [{ look: 0, road: 1, s: mid - dir * 8 + d, dir, go: 1, wait: 0 }];
        let t = 0; while (t < 15 && g.riders.length && g.z > c[1] - 15) { step(g, 0, -1); t += STEP; } out.push([d, dir, t]); }
      return out;""" % (y, y))
    assert len(out) == 38 and all(t < 10 for _, _, t in out), [q for q in out if q[2] >= 10]


def test_the_village_road_has_one_lane_and_crossing_roads_are_ploughed_too(open_game):
    """O4, O6, Eero on the second try: "Kylätie voisi olla yksi kaistainen", "risteäviä teitä mitä aurataan myös".
    O9, on the fifth: "Max 2"."""
    page = open_game()
    out = road_rules(page, """return YARDS.slice(PIHAT).map((Y, n) => { const g = newRound(PIHAT + n, AURA, 3), main = (x, z) => Math.min(...Y.path.map(p => Math.hypot(p[0] - x, p[1] - z)));
      // Across the road, away from the crossings; then all of it clean but the crossing roads.
      const z = Y.crossings[0][1] + 30, lanes = Array.from({ length: g.nx }, (_, k) => kindAt(g, (k + 0.5) * CELL, z) === PAVED).filter(Boolean).length * CELL / TOOLS[AURA].w;
      for (let i = 0; i < g.h.length; i++) if (g.kind[i] === PAVED && main((i % g.nx + 0.5) * CELL, (Math.floor(i / g.nx) + 0.5) * CELL) < 7) g.h[i] = 0; measure(g);
      return { name: Y.name, lanes, over: Y.roads.length - 1, left: share(g) < enough(g.y) }; });""")
    assert out[0]["name"] == "Kylätie" and 0.9 < out[0]["lanes"] < 1.2 and all(o["lanes"] > 1.6 for o in out[1:]), out
    assert all(1 <= o["over"] <= 2 and o["left"] for o in out), out


def test_roads_end_without_turning_circles_and_the_truck_still_gets_back(open_game):
    """O7, Eero on the third try: "Poistetaan nuo kääntymisympyrät". It turns round or backs out at the end of any road."""
    page = open_game()
    out = road_rules(page, """return YARDS.slice(PIHAT).flatMap((Y, n) => Y.ends.map(([x, z], k) => { const { pts, half } = Y.roads[k >> 1], far = Y.ends[k ^ 1], l = Math.hypot(far[0] - x, far[1] - z), d = [(far[0] - x) / l, (far[1] - z) / l];
      const g0 = newRound(PIHAT + n, AURA, 3); let wide = 0; for (let q = -12; q <= 12; q += CELL) if (kindAt(g0, x + d[0] * 2 - d[1] * q, z + d[1] * 2 + d[0] * q) >= PAVED) wide += CELL;
      const back = aim => { const g = newRound(PIHAT + n, AURA, 3); Object.assign(g, { x, z, a: Math.atan2(-d[0], -d[1]), next: 1e9 }); for (let i = 0; i < 60 * 15; i++) { const [a, b] = aim(g); step(g, a, b); if ((g.x - x) * d[0] + (g.z - z) * d[1] > 15) return g.t; } return 99; };
      return { name: Y.name, k, wide: wide / half / 2, out: back(() => d), turned: back(g => { const q = (g.x - x) * d[0] + (g.z - z) * d[1] + 8, a = x + d[0] * q - g.x, b = z + d[1] * q - g.z, r = Math.hypot(a, b); return g.t < 1.2 ? [d[1], -d[0]] : [a / r, b / r]; }) }; }));""")
    assert len(out) == 30 and all(o["wide"] < 1.3 and o["out"] < 8 and o["turned"] < 10 for o in out), out


def test_side_roads_are_long(open_game):
    """O8, Eero on the fourth try: the side roads "vähän pidempiä"; they were 46 m from end to end, now twice that."""
    page = open_game()
    out = rules(page, """return YARDS.slice(PIHAT).flatMap(Y => Y.crossings.map((c, k) => { const [a, b] = Y.ends.slice(k * 2 + 2, k * 2 + 4); return Math.hypot(a[0] - b[0], a[1] - b[1]); }));""")
    assert len(out) == 10 and min(out) > 92, out


@pytest.mark.parametrize("y", range(12, 17))
def test_there_is_traffic_on_every_road(open_game, y):
    """O5, Eero: "Missä liikenne?" Cars come close enough to see, and no two are ever in the same place."""
    page = open_game()
    out = road_rules(page, """const g = newRound(%d, AURA, 3), Y = YARDS[g.y], S = step, seen = new Set(); let most = 0, clash = 0;
      step = (g, ...q) => { S(g, ...q); most = Math.max(most, g.riders.length); const at = g.riders.map(q => lane(Y, q)); at.forEach(([x, z], n) => { if (Math.abs(x - g.x) < 12 && z - g.z > -30 && z - g.z < 8) seen.add(g.riders[n]); at.forEach((p, m) => { if (m < n && Math.hypot(p[0] - x, p[1] - z) < 1.8) clash++; }); }); };
      driver(g, { max: 1 }); step = S; return { cars: seen.size, most, clash, t: g.t };""" % y)
    assert out["cars"] >= 5 and 1 <= out["most"] <= 3 and out["clash"] == 0, out


def test_roads_need_the_truck_and_the_yards_do_not_take_it(open_game):
    """O2, A6: the shop, the locked roads, and the tool of the yards that stays in hand."""
    page = open_game(raha=1300, pihat=2, valineet=["kola"], valine="kola", osattu=True)
    page.locator("#sivut button").nth(2).click()
    assert page.locator("#pihat button:disabled").count() == 5 and "aura-auto" in page.inner_text("#uutta")
    page.click("#kauppaan")
    page.locator("#hylly button").last.click()
    assert page.evaluate("[money, tool, owned]") == [100, 1, ["lapio", "kola", "aura"]] and saved(page, "valine") == "kola"
    page.locator("#hylly button").last.click()
    assert page.is_visible("#menu") and page.locator("#pihat button:disabled").count() == 4
    page.locator("#pihat button").nth(0).click()
    assert page.inner_text("#aloita") == "Auraamaan!"
    page.click("#aloita")
    assert page.evaluate("[game.y, TOOLS[game.tool].id, swap(game, 0), isRoad(game.y)]") == [12, "aura", False, True]
    assert page.is_hidden("#vaihda") and page.is_visible("#suutin")
    page.evaluate("game.h.fill(0); measure(game)")
    page.wait_for_selector("#end:not([hidden])")
    assert page.inner_text("#end h1") == "Tie on valmis!" and page.inner_text("#seuraava") == "Seuraava: Mummolan tie"
    assert page.evaluate("[open_, tool, isOpen(13), isOpen(14)]") == [2, 1, True, False] and saved(page, "tahdet") == {"13": 3}
    page.click("#valikko")
    page.locator("#sivut button").nth(0).click()
    page.locator("#pihat button").nth(0).click()
    page.click("#aloita")
    assert page.evaluate("[game.y, game.tool, swap(game, AURA)]") == [0, 1, False]
    page.click("#vaihda")
    assert page.evaluate("game.tool") == 0 and page.errors == []


def test_the_last_yard_and_the_last_road_lead_to_themselves(open_game):
    page = open_game(pihat=12, valineet=["kola", "aura"], osattu=True, tahdet={str(i): 1 for i in range(1, 17)})
    for y, name in ((11, "Lentokenttä"), (16, "Kirkonkylä")):
        page.evaluate("y => { yard = y; play(true); game.h.fill(0); measure(game); game.plough = TRUCK; game.cars.forEach(q => { q.ph = 4; }); }", y)
        page.wait_for_selector("#end:not([hidden])")
        assert page.inner_text("#seuraava") == "Uusi lumi: " + name
        page.click("#valikko")
    assert page.errors == []


def test_a_reload_on_a_road_goes_on_and_without_the_truck_it_is_dropped(open_game):
    """A7, A9."""
    page = open_game(raha=50, valineet=["kola", "aura"], valine="kola", osattu=True, tahdet={"13": 1})
    page.evaluate("yard = 13; play(true); window.HOLD = 1")
    page.evaluate("() => { for (let i = 0; i < 200; i++) step(game, 0, -1); game.gates[1].forEach(i => { game.h[i] = 0.3; }); game.text = []; game.side = 1; events_(); keep(); }")
    was = page.evaluate("[game.y, game.paid, money, share(game), game.side, open(game, 0), open(game, 1)]")
    page.reload()
    page.wait_for_function("G3D.ready")
    page.evaluate("window.HOLD = 1")
    assert was[1] > 0 and page.evaluate("[game.y, game.paid, money, share(game), game.side, open(game, 0), open(game, 1)]") == pytest.approx(was, abs=0.01)
    assert page.evaluate("() => { step(game, 0, 0); return game.fx.filter(f => f[0] === 'tukko').length; }") == 0, "the blocked driveway was told before the reload"
    assert page.evaluate("unpack({ ...pack(game), tool: 1 })") is None and page.evaluate("yard") == 13
    round_, money = saved(page, "kesken"), saved(page, "raha")
    page = open_game(raha=money, valineet=["kola"], valine="kola", osattu=True, kesken=round_)
    assert page.evaluate("[game, money, yard]") == [None, money, 0] and page.errors == []


@pytest.mark.parametrize("size", [(360, 640), (360, 740), (740, 360)])
def test_a_finger_drives_the_truck_and_another_turns_the_blade(open_game, size):
    """O1, A1, A8."""
    page = open_game(size, raha=0, valineet=["aura"], osattu=True, tahdet={"13": 1})
    page.evaluate("yard = 13; play(true)")
    finger(page, "pointerdown", size[0] * 0.3, size[1] * 0.8)
    finger(page, "pointermove", size[0] * 0.3, size[1] * 0.8 - 60)
    page.wait_for_function("game.v > 5 && game.land && game.land[0] > game.x + 3")
    thumb(page, "pointerdown", 0, 0)
    thumb(page, "pointerup", 0, 0)
    page.wait_for_function("game.side === 1 && game.v > 5 && game.land && game.land[0] < game.x - 3 && stick")
    page.wait_for_function("money > 0")
    for side in (-1, 1):
        page.keyboard.press("KeyQ")
        page.wait_for_function("s => game.side === s", arg=side)
    boxes = page.evaluate("['suutin', 'tauko', 'tila'].map(i => document.getElementById(i).getBoundingClientRect()).map(r => [r.left, r.top, r.right, r.bottom])")
    assert all(b[0] >= 0 and b[1] >= 0 and b[2] <= size[0] and b[3] + (18 if i == 0 else 0) <= size[1] for i, b in enumerate(boxes)), boxes
    if SHOTS:
        page.screenshot(path=f"{SHOTS}/road-{size[0]}x{size[1]}.png")
    page.evaluate("letGo(); game.h.fill(0); measure(game)")
    page.wait_for_selector("#end:not([hidden])")
    fits = "() => [...document.querySelectorAll('button, h1, #lasku')].map(e => e.getBoundingClientRect()).filter(r => r.width && (r.top < 0 || r.bottom > innerHeight || r.left < 0 || r.right > innerWidth)).length"
    assert "Avoimet liittymät" in page.inner_text("#lasku") and page.evaluate(fits) == 0
    page.click("#valikko")
    page.locator("#sivut button").nth(2).click()
    assert page.evaluate(fits) == 0
    page.click("#aarteille")
    assert page.evaluate(fits) == 0 and page.errors == []
