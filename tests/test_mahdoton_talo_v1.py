"""Mahdoton talo v1 (#1165): a house whose rooms break the rules of space.

The rules (world.js is plain functions) are played with the thumb's pushes and the eye's turns, as
ui.js gives them. Case numbers (M1...) are the acceptance cases on the issue."""
import json
import shutil

import pytest

from conftest import ROOT, turn

pytestmark = pytest.mark.alone
URL = "games/mahdoton-talo/v1/"
KEY = "ai-pelit:mahdoton-talo:talo"
# go: walk straight to a spot, looking where told ('ahead', 'back', or a yaw), until a room changes.
BOT = r"""
window.HOLD = true;
function go(g, x, z, o) {
  o = o || {}; const from = g.room; let t = 0;
  while (t++ < 60 * (o.secs || 12)) {
    const dx = x - g.x, dz = z - g.z, d = Math.hypot(dx, dz);
    if (d < 0.08 || g.room !== from) break;
    const way = Math.atan2(-dx, -dz);
    if (d > 0.3) g.yaw = o.look === 'back' ? wrap(way + Math.PI) : typeof o.look === 'number' ? o.look : way;
    g.pitch = o.pitch || 0;
    const k = Math.min(1, d * 3) * (o.pace || 1);
    step(g, dx / d * k, dz / d * k);
  }
  return g.room;
}
const wait = (g, s) => { for (let i = 0; i < s * 60; i++) step(g, 0, 0); return g.room; };
const at = id => goTo(newGame(), id);
const DOWN = -1.15;
function lap(g, way) { for (const [x, z] of [[-3.2, -1.2], [-3.2, -7.7], [3.2, -7.7], [3.2, -1.2]].map(([x, z]) => [x * way, z])) { go(g, x, z); if (x * way > 0 && z < -7) go(g, x, z); } go(g, 0, -1.2); return g.room; }
const ROUND = [[0, -2.5], [-3.5, -2.5], [-3.5, -5.5], [-3.5, -8.5], [0, -8.5], [3.5, -8.5], [3.5, -5.5], [3.5, -2.5]], WAY = { red: 0, blue: 2, green: 4, yellow: 6 };
function round(g, to) { let i = ROUND.map(([x, z]) => Math.hypot(x - g.x, z - g.z)).reduce((b, d, j, all) => d < all[b] ? j : b, 0); go(g, ...ROUND[i]); while (i !== to) { i = (i + 1) % 8; go(g, ...ROUND[i]); } }
function face(g, c) { round(g, WAY[c]); go(g, 0, -5.5); go(g, 0, -8); return g.room; }
const wings = {
  blue(g) {
    go(g, -4, -5.5); go(g, -6, -5.5); go(g, 0, -6.9, { look: 'back' }); wait(g, 0.6); go(g, 0, -9, { look: 'back' });
    go(g, 0, -14, { pitch: DOWN }); go(g, 1.45, -2); go(g, 1.45, -4.5); go(g, 1.45, -11); go(g, 0, -12); go(g, 0, -14); return take(g);
  },
  yellow(g) {
    go(g, -2.5, -3); go(g, -2.5, -9); go(g, 0, -10); go(g, 0, -12);
    for (let i = 0; i < 3; i++) lap(g, 1);
    go(g, 0, 1); for (const c of ORDER) face(g, c);
    round(g, 6); go(g, 6, -5.5); go(g, -1.8, -3); go(g, -1.8, -6); go(g, 0, -4.2); go(g, 0, 1); go(g, 2, -2.5); go(g, 4, -2.5); return take(g);
  },
  red(g) {
    go(g, 4, -5.5); go(g, 6, -5.5); small(g); go(g, 2, -7.5); go(g, 2, -8.5);
    go(g, 0, -12, { pace: 0.45, secs: 30 }); go(g, 0, -14.5); go(g, 0, -4); wait(g, 8); go(g, 0, -10); return take(g);
  },
};
const small = g => { go(g, -3, -4); go(g, -5, -4); go(g, 0, -8); go(g, 2, -4); return g.size; };
const take = g => { go(g, 0, -2.1); go(g, 1.2, -2.5); go(g, 1.2, -4); go(g, 0, -5); go(g, 0, -7); return g.room; };
"""


def open_game(site, context, width=360, height=740, saved=None):
    if not (site.games / "mahdoton-talo").exists():
        shutil.copytree(ROOT / "games" / "mahdoton-talo", site.games / "mahdoton-talo")
        site.build()
    page = context.new_page()
    page.set_viewport_size({"width": width, "height": height})
    page.errors = []
    page.on("pageerror", lambda e: page.errors.append(str(e)))
    page.add_init_script("Element.prototype.requestFullscreen = () => Promise.resolve()")
    if saved:
        page.add_init_script(f"if (!sessionStorage.x) {{ sessionStorage.x = 1; localStorage.setItem({KEY!r}, {json.dumps(json.dumps(saved))}); }}")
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


def stored(page):
    return page.evaluate("k => JSON.parse(localStorage.getItem(k))", KEY)


def test_every_way_leads_to_an_opening_of_the_same_size_and_back_to_a_real_spot(page):
    assert rules(page, """
      const bad = []; let n = 0;
      for (const R of Object.values(ROOMS)) for (const p of Object.values(R.ports)) for (const t of [null, 's', 'n']) {
        const g = newGame(); g.turn = t; const q = target(g, p); n++;
        if (!q || Math.abs(p.w * p.k - q.w) > 1e-6 || Math.abs(p.h * p.k - q.h) > 1e-6) bad.push(R.id + '.' + p.key);
      }
      return [n > 300, bad];""") == [True, []]


def test_m1_the_front_door_leads_back_into_the_hall(page):
    got = rules(page, "const g = at('eteinen'); go(g, 0, 0.3, { look: SOUTH }); for (let i = 0; i < 40; i++) step(g, 0, 1); return [g.room, g.fx.includes('port'), g.z, Math.abs(wrap(g.yaw)) < 0.01];")
    assert got[:2] == ["eteinen", True] and got[2] < 0 and got[3]


def test_m2_the_shy_door(page):
    got = rules(page, """
      const g = at('ujo'), out = [go(g, 0, -9, { secs: 5 })];
      out.push(go(g, 0, -3)); out.push(go(g, 0, -9, { look: 'back' })); return out;""")
    assert got == ["ujo", "ujo", "silta"]


@pytest.mark.parametrize("saved,far", [("silta", "ujo"), ("piha", "loppu"), ("valo-red", "odotus")])
def test_m2_m14_back_in_through_a_shut_door_after_a_reload(page, saved, far):
    """From 40 spots 3 mm apart: one could land inside the shut door and be thrown between the rooms for ever."""
    got = rules(page, f"""
      const bad = [];
      for (let i = 0; i < 40; i++) {{
        const g = newGame({{ room: '{saved}' }}), p = target(g, ROOMS['{far}'].ports.n), d = 0.5 + i * 0.003; let n = 0;
        Object.assign(g, {{ x: p.x + Math.sin(p.a) * d, z: p.z + Math.cos(p.a) * d, yaw: p.a }});
        for (let t = 0; t < 120; t++) {{ step(g, -Math.sin(g.yaw), -Math.cos(g.yaw)); n += g.fx.splice(0).filter(f => f === 'port').length; }}
        if (n !== 1 || g.room !== '{far}') bad.push([i, n, g.room]);
      }}
      return bad;""")
    assert got == []


@pytest.mark.parametrize("size", [(360, 740), (740, 360)])
def test_m3_the_bridge_holds_only_for_one_who_looks_at_it(site, context, size):
    page = open_game(site, context, *size)
    assert rules(page, "return [go(at('silta'), 0, -14), go(at('silta'), 0, -14, { pitch: DOWN })];") == ["kellari", "kehys0"]


def test_m3_a_plank_rises_into_place_when_looked_at(page):
    got = rules(page, """
      const g = at('silta'); go(g, 0, -2.7); wait(g, 1); const s = () => ROOMS.silta.items[0].s, out = [s()];
      g.fx.length = 0; g.pitch = DOWN; step(g, 0, 0); out.push(s() > 0.5 && s() < 1, g.fx.includes('plank')); wait(g, 0.5); out.push(s());
      g.pitch = 0; step(g, 0, 0); out.push(s()); return out;""")
    assert got == [1, True, True, 0, 1]


def test_m15_one_who_has_looked_around_is_not_told_how(site, context):
    page = open_game(site, context)
    page.click("#jatka")
    assert page.evaluate("looked = 200; nextHint(); [hint, $('neuvo').classList.contains('on')]") == [2, False]


def test_m4_the_frames(page):
    assert rules(page, """
      const over = (x0, x) => { const g = at('kehys0'); go(g, x0, -2); go(g, x, -4.6); const r = g.room; go(g, x, -11.5); return [r, g.room]; };
      const back = at('kehys0'); go(back, -1.45, -2); go(back, -1.45, -4.5); go(back, -1.45, -2);
      return [over(0, 0), over(-1.45, -1.45), over(1.45, 1.45), back.room];""") == [["kehys0", "kellari"], ["kehys1", "kellari"], ["kehys2", "kehys2"], "kehys0"]


def test_m5_three_times_round_either_way_and_a_lap_undone(page):
    got = rules(page, """
      const a = at('rengas0'), b = at('rengas0'), c = at('rengas0');
      const one = [lap(a, 1), lap(a, 1), lap(a, 1), go(a, 0, 1)], two = [lap(b, -1), lap(b, -1), lap(b, -1), go(b, 0, 1)];
      return [one, two, [lap(c, 1), lap(c, -1)]];""")
    assert got == [["rengas1", "rengas2", "rengas3", "laatikko0"], ["rengas-1", "rengas-2", "rengas-3", "laatikko0"], ["rengas1", "rengas0"]]


def test_m6_the_box_follows_the_floors_colour(page):
    assert rules(page, """
      const g = at('laatikko0'), out = ORDER.map(c => face(g, c)); round(g, 6); out.push(go(g, 6, -5.5));
      const h = at('laatikko0'); face(h, 'blue'); return [out, face(h, 'red')];""") == [["laatikko1", "laatikko2", "laatikko3", "portaat0"], "laatikko0"]


def test_m7_the_stairs(page):
    got = rules(page, """
      const up = at('portaat0'); go(up, -1.8, -3); go(up, -1.8, -6); go(up, 0, -9);
      const down = at('portaat0'); go(down, 1.8, -3); go(down, 1.8, -6); const high = down.y; go(down, 0, 1);
      const turn = at('portaat0'); go(turn, -1.8, -3); go(turn, -1.8, -6); go(turn, 0, -4.2); go(turn, 0, 1);
      const other = at('portaat0'); go(other, 1.8, -3); go(other, 1.8, -6); go(other, 0, -3.4); go(other, 0, -9);
      const early = at('portaat0'); go(early, -1.8, -3); go(early, -1.8, -6); go(early, 0, -3); go(early, 0, 1);
      return [up.room, +up.y.toFixed(1), +high.toFixed(1), down.room, turn.room, other.room, early.room];""")
    assert got == ["portaat0", 0, 2.8, "portaat0", "portaat1", "portaat1", "portaat0"]


def test_m8_the_passage_shrinks_and_grows_back(page):
    got = rules(page, """
      const big = at('koko'); go(big, 2, -7); go(big, 2, -9, { secs: 3 });
      const g = at('koko'), size = small(g), room = g.room; go(g, 3.5, -4); go(g, 5, -4); go(g, 0, 1);
      const back = [g.room, g.size], h = at('koko'); small(h); go(h, 2, -7.5); return [big.room, size, room, back, go(h, 2, -9), h.size];""")
    assert got[0] == "koko" and got[1] == pytest.approx(0.2, abs=0.01) and got[2] == "koko"
    assert got[3][0] == "koko" and got[3][1] == pytest.approx(1, abs=0.02)
    assert got[4] == "hauras" and got[5] == pytest.approx(1, abs=0.02)


def test_m9_the_fragile_floor(page):
    assert rules(page, "return [go(at('hauras'), 0, -14.5), go(at('hauras'), 0, -14.5, { pace: 0.45, secs: 30 })];") == ["kellari", "odotus"]


def test_m10_the_wall_that_wants_patience(page):
    got = rules(page, """
      const it = ROOMS.odotus.items[0], g = at('odotus'); wait(g, 4); const half = it.s; go(g, 0, -3); const back = it.s;
      wait(g, 2); const some = it.s; for (let i = 0; i < 60; i++) { g.yaw += 0.02; step(g, 0, 0); } const looked = it.s;
      wait(g, 8); return [half, back, some > looked, go(g, 0, -10)];""")
    assert 0.4 < got[0] < 0.6 and got[1] < 0.2 and got[2:] == [True, "valo-red"]


def test_m11_the_little_house(page):
    got = rules(page, """
      const inTo = (lamps, tiny) => { const g = at('koko'); Object.assign(g.lamps, lamps); if (tiny) small(g); go(g, 0, 1); const r = [g.room, +g.size.toFixed(1)]; go(g, 0, -2, { secs: 30 }); go(g, 0, -5, { secs: 15 }); return [...r, g.room, +g.size.toFixed(1)]; };
      const all = { blue: 1, yellow: 1, red: 1 }; return [inTo(all, true), inTo(all, false), inTo({ blue: 1, red: 1 }, true)];""")
    assert got == [["eteinen", 0.2, "loppu", 1], ["eteinen", 1, "eteinen", 1], ["eteinen", 0.2, "eteinen", 0.2]]


def test_m12_the_last_room(page):
    assert rules(page, """
      const g = at('loppu'), h = at('loppu'), down = go(h, 0, -13, { pitch: DOWN, secs: 8 });
      return [go(at('loppu'), 0, -13), down, go(g, 0, -13, { look: 'back', pitch: DOWN })];""") == ["kellari", "loppu", "piha"]


@pytest.mark.parametrize("room", ["silta", "kehys0", "hauras", "loppu"])
def test_m13_a_fall_ends_in_the_cellar_whose_door_leads_back(page, room):
    got = rules(page, f"const g = at('{room}'); go(g, 0, -12); const r = g.room; wait(g, 3); return [r, g.y, g.falls, go(g, 0, -6)];")
    assert got == ["kellari", 0, 1, room]


def test_the_whole_house_from_the_hall_to_the_yard(page):
    got = rules(page, """
      const g = newGame(), out = [];
      for (const k of ['blue', 'yellow', 'red']) { out.push(wings[k](g), !!g.lamps[k]); go(g, 0, -2.5); }
      go(g, 4, -3); go(g, 4, -5.5); go(g, 6, -5.5); small(g); go(g, 0, 1); go(g, 3, -5.5, { secs: 20 }); go(g, 3, -2, { secs: 30 }); go(g, 0, -2, { secs: 30 }); go(g, 0, -5, { secs: 30 });
      go(g, 0, -13, { look: 'back', pitch: DOWN }); go(g, 0, -33); return [out, g.room, g.won, g.falls, Object.keys(g.found).length];""")
    assert got == [["eteinen", True] * 3, "piha", True, 0, 15]


def test_the_player_is_never_outside_a_room(page):
    """Random walks with every kind of push: nobody leaves a room but through a port, and nothing breaks."""
    got = rules(page, """
      let seed = 5; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647, bad = [];
      for (const id of Object.keys(ROOMS)) { const g = at(id), me = []; let a = 0;
        for (let i = 0; i < 2400; i++) { if (i % 40 === 0) { a = rnd() * TAU; g.pitch = rnd() * 1.6 - 1.2; } g.yaw = wrap(g.yaw + 0.02); step(g, Math.cos(a), Math.sin(a));
          const R = ROOMS[g.room]; if (!(Math.abs(g.x) <= R.w / 2 + 0.01 && g.z <= 0.01 && g.z >= -R.d - 0.01 && isFinite(g.y) && g.size > 0.02)) { bad.push([id, g.room, g.x, g.y, g.z, g.size]); break; } } }
      return bad;""")
    assert got == []


# ---- The screens, the save and real touches ----
def touch(cdp, kind, points):
    cdp.send("Input.dispatchTouchEvent", {"type": kind, "touchPoints": [{"id": i, "x": x, "y": y} for i, x, y in points]})


def test_m15_two_thumbs_walk_and_look_at_once_and_a_turn_keeps_the_round(site, browser):
    ctx = browser.new_context(has_touch=True, is_mobile=True)
    page = open_game(site, ctx)
    page.tap("#jatka")
    page.wait_for_function("mode === 'play'")
    assert page.is_visible("#neuvo")
    page.evaluate("onResize()")
    cdp = ctx.new_cdp_session(page)
    z = page.evaluate("game.z")
    touch(cdp, "touchStart", [(0, 90, 560)])
    touch(cdp, "touchMove", [(0, 90, 500)])
    page.wait_for_function("z => game.z < z - 0.8", arg=z)
    touch(cdp, "touchStart", [(0, 90, 500), (1, 270, 500)])
    touch(cdp, "touchMove", [(0, 90, 500), (1, 200, 440)])
    page.wait_for_function("game.yaw > 0.3 && game.pitch > 0.2 && game.pace > 2")
    touch(cdp, "touchEnd", [])
    page.wait_for_function("!stick && !look && game.pace < 0.1")
    was = page.evaluate("[game.room, game.x, game.z]")
    turn(page, {"width": 740, "height": 360})
    page.wait_for_function("view.hx > view.hy")
    assert page.evaluate("[game.room, game.x, game.z]") == pytest.approx(was, abs=0.02)
    assert page.evaluate("mode") == "play" and page.errors == []
    ctx.close()


def test_m14_the_save_the_map_and_a_new_start(site, context):
    page = open_game(site, context, saved={"room": "hauras", "lamps": {"blue": 1}, "found": {"eteinen": 1, "koko": 1, "hauras": 1}, "falls": 2, "won": False})
    assert page.inner_text("#jatka") == "Jatka"
    page.click("#jatka")
    assert page.evaluate("[game.room, lit(game), game.falls]") == ["hauras", 1, 2]
    page.click("#tauko")
    assert page.locator("#ruudut button:enabled").count() == 3
    page.click("#ruudut button[data-id=koko]")
    assert page.evaluate("[mode, game.room]") == ["play", "koko"]
    page.reload()
    page.wait_for_function("G3D.ready")
    assert page.evaluate("[game.room, lit(game)]") == ["koko", 1]
    page.click("#alusta")
    assert page.evaluate("lit(game)") == 1      # asks first
    page.click("#alusta")
    assert page.evaluate("[mode, game.room, lit(game)]") == ["play", "eteinen", 0]
    assert page.errors == []


@pytest.mark.parametrize("bad", ["{", "7", '{"room":"x","lamps":5,"found":[1],"falls":"a"}'])
def test_a_broken_save_starts_a_new_house(site, context, bad):
    page = open_game(site, context)
    page.evaluate("([k, v]) => localStorage.setItem(k, v)", [KEY, bad])
    page.reload()
    page.wait_for_function("G3D.ready")
    assert page.evaluate("[game.room, lit(game), game.falls]") == ["eteinen", 0, 0]
    assert page.errors == []


def test_m14_a_reload_in_the_cellar_goes_on_in_the_room_one_fell_from(page):
    assert rules(page, "const g = at('hauras'); go(g, 0, -12); return [g.room, newGame(packGame(g)).room];") == ["kellari", "hauras"]


def test_m16_the_house_waits_while_the_phone_has_taken_the_picture_away(site, context):
    page = open_game(site, context)
    page.click("#jatka")
    page.evaluate("window.gl = c.getContext('webgl2').getExtension('WEBGL_lose_context'); gl.loseContext()")
    page.wait_for_function("G3D.lost()")
    still = "new Promise(r => { stick = { id: 77, x0: 0, y0: 0, x: 0, y: -50 }; const z = game.z; setTimeout(() => r(Math.abs(game.z - z)), 500); })"
    assert page.evaluate(still) == 0
    page.evaluate("gl.restoreContext()")
    page.wait_for_function("z => !G3D.lost() && game.z < z - 0.5", arg=page.evaluate("game.z"))


def test_m16_a_lost_library_says_so_too(site, context):
    context.route("**/three.module.js", lambda r: r.abort())
    page = open_game(site, context)
    page.wait_for_selector("#vika:not([hidden])")


def test_m12_the_end_screen_comes_once(page):
    page.click("#jatka")
    page.evaluate("goTo(game, 'piha'); game.z = -30.5; stick = { id: 77, x0: 90, y0: 500, x: 90, y: 440 }")
    page.wait_for_selector("#end:not([hidden])")
    assert "Et pudonnut" in page.inner_text("#loppuNote")
    assert stored(page)["won"] is True
    page.click("#pihalle")
    page.wait_for_timeout(300)
    assert page.evaluate("mode") == "play"


@pytest.mark.parametrize("size", [(360, 640), (360, 740), (740, 360)])
def test_m15_every_screen_fits(site, context, size):
    found = {k: 1 for k in ["eteinen", "loppu", "piha", "ujo", "silta", "kehys0", "valo-blue", "rengas0", "laatikko0", "portaat0", "valo-yellow", "koko", "hauras", "odotus", "valo-red"]}
    page = open_game(site, context, *size, saved={"room": "eteinen", "lamps": {"blue": 1}, "found": found, "falls": 0})
    fits = """id => { const all = [...document.querySelectorAll('#' + id + ' button, #' + id + ' h1, #' + id + ' h2, #' + id + ' p')].filter(e => e.offsetWidth).map(e => e.getBoundingClientRect());
      return all.length > 2 && all.every((r, i) => r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight && all.every((q, j) => j <= i || q.left >= r.right - 1 || q.right <= r.left + 1 || q.top >= r.bottom - 1 || q.bottom <= r.top + 1)); }"""
    assert page.evaluate(fits, "menu")
    page.click("#jatka")
    page.click("#tauko")
    assert page.evaluate(fits, "kartta")
    page.evaluate("show('end')")
    assert page.evaluate(fits, "end")
    assert page.errors == []


def test_m16_a_phone_that_cannot_draw_says_so(site, context):
    context.add_init_script("HTMLCanvasElement.prototype.getContext = (f => function (k, ...a) { return /webgl/.test(k) ? null : f.call(this, k, ...a); })(HTMLCanvasElement.prototype.getContext)")
    page = open_game(site, context)
    page.wait_for_selector("#vika:not([hidden])")
    assert page.errors == []


def test_no_picture_jumps_when_one_walks_through_an_opening(page):
    """A hair before and a hair after the line, the eye sees the same, whichever way it looks."""
    page.evaluate("document.getElementById('menu').hidden = true; mode = 'test'; window.requestAnimationFrame = () => 0")
    bad = page.evaluate("""() => {
      const gl = c.getContext('webgl2'), W = c.width, H = c.height, bad = []; let n = 0;
      const shot = (g, v) => { G3D.draw(g, v, 0); const p = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, p); return p; };
      for (const R of Object.values(ROOMS)) for (const p of Object.values(R.ports)) for (const turn of [0, 0.9]) {
        const g = newGame({ lamps: { blue: 1, yellow: 1, red: 1 } }); g.room = R.id; const size = p.h > 1 ? 1 : TINY, s = Math.sin(p.a), k = Math.cos(p.a);
        const at = d => ({ x: p.x - s * d, y: p.y + EYE * size, z: p.z - k * d, yaw: p.a + turn, pitch: -0.1, size });
        const a = shot(g, at(-0.0004 * size)), q = target(g, p), v = Object.assign(through(p, q, at(0.0004 * size)), { pitch: -0.1 });
        g.room = q.room; const b = shot(g, v); let d = 0; n++;
        for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 90) d++;
        if (d > W * H * 0.01) bad.push([R.id, p.key, turn, +(d / W / H).toFixed(3)]);
      }
      return n > 100 ? bad : 'too few';
    }""")
    assert bad == []


def test_the_picture_shows_the_room_behind_a_door(page):
    """The box's blue way in shows blue walls, and the way round the pillar goes on past the line where the rings meet."""
    page.click("#jatka")
    shot = """([id, x, z, yaw]) => { goTo(game, id); Object.assign(game, { x, z, yaw }); last = null;
      G3D.draw(game, { x, y: EYE, z, yaw, pitch: 0, size: 1 }, 0); const gl = c.getContext('webgl2'), p = new Uint8Array(4); gl.readPixels(c.width / 2, c.height / 2, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, p); return [...p]; }"""
    page.evaluate("window.HOLD = true")
    r, g, b, _ = page.evaluate(shot, ["laatikko0", -4, -5.5, -1.4])
    assert b > 200 and r < 90
    ring = page.evaluate(shot, ["rengas0", -3.2, -7.5, -1.3])
    wall = page.evaluate(shot, ["rengas0", 3.2, -7.5, -1.3])
    assert max(abs(a - b) for a, b in zip(ring, wall)) < 25 and ring[0] < 245
