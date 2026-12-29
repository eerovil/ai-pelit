"""Halkosavotta v1 (#1087): fell trees, haul them home, saw, split and stack them, at your own pace.

The rules (world.js is plain functions) are tested in the page on rounds of their own, the rest by
playing with fingers. Case names (O1, A1...) are the acceptance cases on #1087."""
import io
import json
import math
import os
import re
import shutil

import pytest
from PIL import Image

from conftest import ROOT, turn

pytestmark = pytest.mark.alone
URL = "games/halkosavotta/v1/"
KEY = "ai-pelit:halkosavotta:"
SHOTS = os.environ.get("SHOTS")
BOT = (ROOT / "tests" / "halkosavotta_bot.js").read_text(encoding="utf-8")
SIZES = [(360, 740), (360, 640), (740, 360)]
ALL = ["justeeri", "moottorisaha", "ammattisaha", "halkaisukirves", "klapikone", "tukkikarry", "kuormain"]
# A round that has come as far as one of its yard jobs: every trunk of the order is felled and brought home.
UPTO = """window.upTo = (k, own = [], y = 0) => { const g = newRound(y, [], 3); g.tr.x = 28; g.tr.kx = 28; g.trees.slice(0, JOBS[y].need).forEach(t => { t.s = 3; });
  if (k !== 'saw') { g.x = front(HORSE)[0]; g.z = front(HORSE)[1]; act(g); while (g.at) { slide(g, T_ - g.horse.pos); g.horse.cut = 0.9999; bite(g, g.horse, 1); } }
  if (k === 'stack') { takeLog(g); for (let n = 0; g.block; n++) { if (n > 999) throw Error('no splitting'); const a = n % 2 * Math.PI / 2, c = 1.3 * Math.cos(a), s = 1.3 * Math.sin(a); chop(g, -c, -s, c, s, 1.2); takeLog(g); } }
  g.own = START.concat(own); g.fx = []; const s = YARDJOBS[k][0]; [g.x, g.z] = front(s); return g; };"""


@pytest.fixture
def open_game(site, context):
    if not (site.games / "halkosavotta").exists():
        shutil.copytree(ROOT / "games" / "halkosavotta", site.games / "halkosavotta")
        site.build()

    def start(size=(360, 740), raw=None, **saves):
        page = context.new_page()
        page.set_viewport_size({"width": size[0], "height": size[1]})
        page.add_init_script("Element.prototype.requestFullscreen = () => Promise.resolve()")
        page.errors = []
        page.on("pageerror", lambda e: page.errors.append(str(e)))
        page.goto(site.url)
        page.evaluate("s => { for (const k in s) localStorage.setItem(k, s[k]); }", {KEY + k: json.dumps(v) for k, v in saves.items()} | {KEY + k: v for k, v in (raw or {}).items()})
        page.goto(site.url + URL)
        page.wait_for_function("window.G3D && G3D.ready")
        page.evaluate("() => { " + UPTO + " }")
        return page
    return start


def rules(page, body):
    out = page.evaluate("() => { window.HOLD = 1; " + BOT + body + "}")
    assert page.errors == []
    return out


def saved(page, key):
    return json.loads(page.evaluate("k => localStorage.getItem(k)", KEY + key) or "null")


class Finger:
    """A real touch, through the browser: it lands on whatever is under it."""
    def __init__(self, page):
        self.cdp = page.context.new_cdp_session(page)

    def send(self, kind, *at):
        self.cdp.send("Input.dispatchTouchEvent", {"type": kind, "touchPoints": [{"x": at[0], "y": at[1]}] if at else []})

    def tap(self, x, y):
        self.send("touchStart", x, y)
        self.send("touchEnd")

    def move(self, a, b, steps=8):
        for k in range(1, steps + 1):
            self.send("touchMove", a[0] + (b[0] - a[0]) * k / steps, a[1] + (b[1] - a[1]) * k / steps)

    def drag(self, a, b, steps=8):
        self.send("touchStart", *a)
        self.move(a, b, steps)
        self.send("touchEnd")

    def strokes(self, page, a, b, until, most=80):
        """Back and forth between two points without lifting, until something is true."""
        self.send("touchStart", *a)
        for _ in range(most):
            self.move(a, b)
            a, b = b, a
            if page.evaluate(until):
                break
        self.send("touchEnd")
        assert page.evaluate(until), until


def spot_of(page, x, y, z):
    return page.evaluate("p => { const [u, v] = G3D.at(...p); return [u * W, v * H]; }", [x, y, z])


def begin(page, k, own="[]", y=0):
    """In the yard, beside a job, and at it with the game's own button."""
    page.click("#aloita")
    page.evaluate(f"game = upTo({k!r}, {own}, {y}); hud()")
    page.click("#toimi")
    page.wait_for_function(f"game.at && game.at.k === {k!r}")
    page.wait_for_timeout(900)     # the camera arrives


def at_tree(page, n="game.trees.findIndex(t => [0, 1, 2, 3].every(i => inWay(game, t, i * Math.PI / 2) !== 'puu'))"):
    page.evaluate(f"() => {{ window.N = {n}; const t = game.trees[N]; game.x = t.x; game.z = t.z + 0.9; hud(); }}")
    page.click("#toimi")
    page.wait_for_function("game.at && game.at.ph === 'aim'")
    page.wait_for_timeout(900)


# ---- Felling ----
@pytest.mark.parametrize("size", [(360, 740), (740, 360)])
def test_felling_by_touch_goes_where_the_arrow_points(open_game, size):
    """O1."""
    page = open_game(size)
    page.click("#aloita")
    at_tree(page)
    f = Finger(page)
    x, z = page.evaluate("[game.trees[N].x, game.trees[N].z]")
    ways = []
    for dx, dz in ((1.6, -0.6), (-1.6, -0.6)):
        a = spot_of(page, x + dx, 0, z + dz)
        f.drag((size[0] / 2, size[1] * 0.6), a)
        ways.append(page.evaluate("game.trees[N].dir"))
        assert ways[-1] == pytest.approx(math.atan2(dx, dz), abs=0.15)
        if not page.evaluate("inWay(game, game.trees[N], game.trees[N].dir)"):
            break
    page.click("#toimi")
    page.wait_for_function("game.at.ph === 'saw'")
    page.wait_for_timeout(600)
    y = size[1] * 0.6
    f.strokes(page, (size[0] / 2 - 70, y), (size[0] / 2 + 70, y), "!game.at || game.at.ph !== 'saw'")
    page.wait_for_function("!game.at && game.trees[N].s === 1", timeout=8000)
    x, z, tx, tz, n = page.evaluate("(t => [t.x, t.z, t.tx, t.tz, t.n])(game.trees[N])")
    assert math.atan2(tx - x, tz - z) == pytest.approx(ways[-1], abs=0.02) and math.hypot(tx - x, tz - z) > n * 0.4
    assert page.errors == []


def test_no_leaves_hide_the_sawing(open_game):
    """O1: whichever tree it is and whichever way it falls, the feller's red shirt is seen beside the trunk."""
    page = open_game()
    page.click("#aloita")
    page.evaluate("window.HOLD = 1")
    kinds = set()
    for y, n, way in ((0, 0, 1.6), (1, 5, 0), (1, 5, 3.1), (2, 9, -1.6), (3, 14, 0), (5, 14, 3.1)):
        kinds.add(page.evaluate("""([y, n, way]) => { game = newRound(y, [], 1); const t = game.trees.filter(t => !t.s)[n]; t.dir = way; game.at = { k: 'fell', n: game.trees.indexOf(t), ph: 'aim', t: 0, push: 0, jam: 0 }; hud(); return t.k; }""", [y, n, way]))
        page.wait_for_timeout(1000)
        page.evaluate("game.trees[game.at.n].dir = %s; if (!startCut(game)) throw Error('in the way')" % way)     # the camera comes down from above
        page.wait_for_timeout(700)
        pic = Image.open(io.BytesIO(page.screenshot())).convert("RGB")
        around = [pic.getpixel((u, v)) for u in range(90, 206, 5) for v in range(270, 380, 5)]     # the camera always puts the feller here
        red = sum(r > 60 and r > 2.5 * g and r > 1.8 * b for r, g, b in around)
        assert red > 100, (y, n, way, red)
    assert kinds == {"koivu", "kuusi", "manty"}


def test_a_scribble_hardly_saws(open_game):
    """O1: long strokes bite."""
    long, short = rules(open_game(), """const one = run => { const g = newRound(0, [], 1); g.at = { k: 'fell', n: 0, ph: 'saw', t: 0 }; for (let i = 0; i < 20; i++) stroke(g, 10, run); return g.trees[0].cut; };
      return [one(100), one(10)];""")
    assert long > short * 3 > 0


def test_a_tree_falling_on_another_leans_and_is_pushed_down(open_game):
    """A1, by touch."""
    page = open_game()
    page.click("#aloita")
    page.evaluate("""() => { for (let i = 0; i < game.trees.length; i++) { const t = game.trees[i], o = game.trees.find(o => o !== t && Math.hypot(o.x - t.x, o.z - t.z) < 3.8);
      if (!o) continue; const a = Math.atan2(o.x - t.x, o.z - t.z); if (inWay(game, t, a) !== 'puu') continue; window.N = i; t.dir = a; game.at = { k: 'fell', n: i, ph: 'saw', t: 0, push: 0, jam: 0 }; t.cut = 0.98; stand(game); return; } throw Error('no two trees close'); }""")
    f = Finger(page)
    f.strokes(page, (110, 440), (250, 440), "game.at.ph !== 'saw'")
    page.wait_for_function("game.at.ph === 'hung'")
    page.wait_for_timeout(1000)
    assert page.evaluate("game.trees[N].s") == 0, "it leans, however long you wait"
    for _ in range(5):
        page.wait_for_timeout(200)
        f.tap(180, 440)
    page.wait_for_function("!game.at && game.trees[N].s === 1")
    assert page.errors == []


# ---- Hauling ----
def lorry(page, away):
    """On the tractor, going up the road, with a trunk this far to the side of the trailer."""
    page.click("#aloita")
    page.evaluate("""d => { const t = game.trees[0], Y = JOBS[0]; lay(t, 0); game.on = true; const z = 16, x = roadX(Y, z); game.tr = { ...game.tr, x, z, a: Math.PI, v: 0, kx: x, kz: z + HITCH + POLE };
      [game.x, game.z] = [x, z]; const [bx, bz] = bed(game.tr); t.tx = bx + d; t.tz = bz; hud(); }""", away)


def test_a_trunk_is_loaded_driven_home_and_unloaded(open_game):
    """O2: the buttons and the thumb."""
    page = open_game()
    lorry(page, 3)
    assert "Lastaa" in page.inner_text("#toimi")
    page.click("#toimi")
    assert page.evaluate("game.trees[0].s") == 2
    assert page.is_hidden("#toimi"), "no unloading in the forest"
    f = Finger(page)
    z = page.evaluate("game.tr.z")
    f.send("touchStart", 180, 520)
    f.send("touchMove", 180, 460)
    page.wait_for_function(f"game.tr.z < {z} - 2")
    f.send("touchEnd")
    page.wait_for_function("still(game)")
    page.evaluate("Object.assign(game.tr, { x: 9, z: 32, a: Math.PI / 2, v: 0, kx: 5.5, kz: 32 }); hud()")
    assert "Pura" in page.inner_text("#toimi")
    page.click("#toimi")
    assert page.evaluate("[game.trees[0].s, load(game).length]") == [3, 0]
    page.click("#nouse")
    assert page.evaluate("game.on") is False and page.errors == []


def test_a_trunk_too_far_away_is_not_loaded(open_game):
    """O2, the failure case."""
    page = open_game()
    lorry(page, 6)
    assert page.is_hidden("#toimi") and page.evaluate("[act(game), game.trees[0].s]") == [None, 1]


def test_only_speed_over_a_bump_drops_a_trunk(open_game):
    """O3."""
    slow, fast, again = rules(open_game(), """const run = m => { const g = newRound(1, [], 1), Y = JOBS[1], [bx, bz] = bumps(Y)[1], z = bz + 4, x = roadX(Y, z); Object.assign(g.tr, { x, z, a: Math.PI, kx: x, kz: z + HITCH + POLE }); g.on = true; g.trees[0].s = 2;
        const heard = []; for (let i = 0; i < 1500 && g.tr.z > bz - 6; i++) { const a = Math.atan2(roadX(Y, g.tr.z - 1.5) - g.tr.x, -1.5); step(g, Math.sin(a) * m, Math.cos(a) * m); heard.push(...g.fx.splice(0).map(e => e[0])); } return [g, heard]; };
      const [a, ha] = run(0.45), [b, hb] = run(1), t = b.trees[0]; const was = [a.trees[0].s, ha.includes('kuoppa'), t.s, hb.includes('putosi')];
      b.tr.v = 0; const x = t.tx + 1, z = t.tz; Object.assign(b.tr, { x, z: z - 3, a: Math.PI, kx: x, kz: z - 3 + HITCH + POLE }); act(b); return [was.slice(0, 2), was.slice(2), t.s];""")
    assert slow == [2, True] and fast == [1, True] and again == 2


def test_from_the_tractor_the_arrow_leads_to_every_yard_job(open_game):
    """Straight along the arrow from wherever one gets off, on the far side of the places: each job's button comes up."""
    lost = rules(open_game(), """const lost = []; let n = 0; for (const k of ['saw', 'split', 'stack']) for (const x0 of [3, 5, 7, 8.4, 9, 9.6, 11, 14, 18, 23]) for (const z0 of [30.2, 33.3, 35.7]) { const g = upTo(k); n++; [g.x, g.z] = push(g, x0, z0, 0.3); let ok = false;
        for (let i = 0; i < 1200 && !ok; i++) { const d = deed(g); ok = !!d && d.k === k; const [x, z] = todo(g), a = Math.atan2(x - g.x, z - g.z); step(g, Math.sin(a), Math.cos(a)); } if (!ok) lost.push([k, x0, z0, g.x, g.z]); } return [n, lost];""")
    assert lost == [90, []]


# ---- Sawing ----
@pytest.mark.parametrize("size", [(360, 740), (740, 360)])
def test_sawing_a_log_by_touch(open_game, size):
    """O4: sideways chooses the place, up and down cuts."""
    page = open_game(size)
    begin(page, "saw")
    f, x, y = Finger(page), size[0] / 2, size[1] * 0.55
    was = page.evaluate("game.horse.pos")
    f.drag((x - 40, y), (x + 20, y))
    now = page.evaluate("[game.horse.pos, game.horse.cut]")
    assert now[0] > was + 0.05 and now[1] == 0
    f.strokes(page, (x, y - 60), (x, y + 60), "game.logs.length > 0")
    assert page.evaluate("game.logs[0].len") == pytest.approx(now[0], abs=0.03), "the saw stays where it was set"
    assert page.evaluate("game.horse.cut") == 0, "a stroke that runs over does not start the next cut"
    assert page.errors == []


def test_an_even_log_scores_better(open_game):
    """O4."""
    even, off = rules(open_game(), "const one = p => { const g = upTo('saw'); act(g); slide(g, p * T_ - g.horse.pos); g.horse.cut = 0.9999; bite(g, g.horse, 1); return g.logs[0].q; }; return [one(1), one(0.7)];")
    assert even == 1 and off < 0.4


# ---- Splitting ----
@pytest.mark.parametrize("size", [(360, 740), (740, 360)])
def test_a_swipe_over_the_log_splits_it_and_one_past_it_does_not(open_game, size):
    """O5."""
    page = open_game(size)
    begin(page, "split")
    f = Finger(page)
    bx, bz, top, r = page.evaluate("[...BLOCK, TOP, LOGR]")
    far = lambda x, z: spot_of(page, bx + x * r, top, bz + z * r)
    f.drag(far(-1.4, 1.5), far(1.4, 1.5))
    assert page.evaluate("[game.block.P.length, game.block.P[0].w]") == [1, 0], "past the log"
    a = page.evaluate("game.block.crack")
    for turn_ in (0, math.pi / 2):
        want = 1 if not turn_ else 2
        for _ in range(8):
            if page.evaluate(f"!game.block || game.block.P.length > {want}"):
                break
            c, s = math.cos(a + turn_) * 1.3, math.sin(a + turn_) * 1.3
            f.drag(far(-c, -s), far(c, s), 4)
            page.wait_for_timeout(250)
    page.wait_for_function("game.pool.length >= 4")
    assert page.evaluate("mean(game.qHalko)") > 0.8 and page.errors == []


def test_what_is_told_after_a_yard_job_fits_the_work_left(open_game):
    """Review of #1092: a job left midway leaves wood in the yard, and no message sends the player past it."""
    page = open_game()
    page.click("#aloita")
    got = page.evaluate("""() => { window.HOLD = 1; const heard = [], real = tell; tell = (...a) => { heard.push(a[0] + '|' + a[1]); };
      const stacked = f => { game = upTo('stack'); act(game); game.pool = []; game.offer = [null, null, null]; f(game); events_(); return heard.pop(); };
      const chopped_ = f => { game = upTo('split'); act(game); game.logs = []; f(game); const c = { ...game.block }; for (let i = 0; i < 200 && game.block; i++) { const a = c.crack + i % 2 * Math.PI / 2, C = 1.3 * Math.cos(a), S = 1.3 * Math.sin(a); chop(game, -C, -S, C, S, 1.2); } events_(); return heard.pop(); };
      const log = { k: 'koivu', r: 0.15, len: 0.9, q: 1 }, out = [stacked(g => { g.trees[0].s = 0; }), stacked(g => { g.logs.push(log); }), stacked(g => { g.trees[0].s = 2; }), stacked(g => { g.trees[0].s = 3; }), stacked(g => { g.trees[0].s = 4; }), chopped_(() => {}), chopped_(g => { g.trees[0].s = 4; })];
      tell = real; return out; }""")
    assert got == ["Halot on pinottu|Lisää puita metsästä"] + ["Halot on pinottu|"] * 4 + ["Pölkyt on pilkottu!|Enää pinoaminen", "Pölkyt on pilkottu!|"]
    assert page.errors == []


@pytest.mark.parametrize("size", [(360, 740), (360, 640), (740, 360)])
def test_the_firewood_comes_to_rest_in_the_picture(open_game, size):
    """O10: 12 logs each way, an ordinary one and the last one, by the real burst."""
    page = open_game(size)
    begin(page, "split")
    page.evaluate("window.HOLD = 1")
    for last in (False, True):
        if last:
            page.evaluate("game.logs = []; game.block = null")
            page.wait_for_timeout(900)
        n, out = 0, []
        for _ in range(4):
            page.evaluate("""last => { while (G3D.loose.length) { G3D.loose[0].t = 9; G3D.loose.shift().m.visible = false; }
              const full = Array.from({ length: 20 }, (_, i) => [Math.cos(i * TAU / 20), Math.sin(i * TAU / 20)]);
              for (let k = 0; k < 3; k++) { const a = Math.random() * 3, P = cleave(full, 0, 0, Math.cos(a), Math.sin(a)).flatMap(p => cleave(p, 0, 0, -Math.sin(a), Math.cos(a))); G3D.burst({ k: 'koivu', P: P.map(p => ({ p })) }, last); } }""", last)
            page.wait_for_function("G3D.loose.length === 12 && G3D.loose.every(o => o.down === 9 && Math.hypot(o.vx, o.vz) < 0.02)", timeout=6000)
            page.wait_for_timeout(200)
            spots = page.evaluate("G3D.loose.map(o => G3D.at(o.x, o.y, o.z))")
            n += len(spots)
            out += [s for s in spots if not (0 <= s[0] <= 1 and 0 <= s[1] <= 1)]
        assert n == 48 and out == [], (last, out)


@pytest.mark.parametrize("last", [False, True])
def test_the_firewood_flies_on_the_final_blow(open_game, last):
    """Owner's wish on the draft: by touch, every piece flies up, stays in the picture, comes down and lies still; the last log's flight is watched to its end."""
    page = open_game()
    begin(page, "split")
    page.evaluate("""last => { if (last) game.logs.length = 0; const c = game.block.crack; for (let i = 0; i < 20 && game.block.P.length < 2; i++) chop(game, -1.3 * Math.cos(c), -1.3 * Math.sin(c), 1.3 * Math.cos(c), 1.3 * Math.sin(c), 1.2); game.block.P.forEach(q => { q.w = 0.95; });
      events_(); window.high = 0; window.out = 0; window.held = 0; const t0 = performance.now(), look = () => { if (game.at && !game.block) held = performance.now() - t0; for (const o of G3D.loose) { high = Math.max(high, o.y); const [u, v] = G3D.at(o.x, o.y, o.z); if (o.t < 0.35 && (u < 0 || u > 1 || v < 0 || v > 1)) out++; } requestAnimationFrame(look); }; look(); }""", last)
    page.wait_for_timeout(300)
    a, bx, bz, top, r = page.evaluate("[game.block.crack + Math.PI / 2, ...BLOCK, TOP, LOGR]")
    c, s = math.cos(a) * 1.3 * r, math.sin(a) * 1.3 * r
    Finger(page).drag(spot_of(page, bx - c, top, bz - s), spot_of(page, bx + c, top, bz + s), 4)
    page.wait_for_function("G3D.loose.length === 4", timeout=3000)
    assert page.evaluate("game.pool.length") == 4, "the flight is only a picture: the wood is counted at once"
    page.wait_for_function("G3D.loose.length === 4 && G3D.loose.every(o => o.y < 0.3 && Math.hypot(o.vx, o.vz) < 0.05)", timeout=5000)
    high, out = page.evaluate("[high, out]")
    assert high > (1.5 if last else 1.1) and out == 0
    if last:
        page.wait_for_function("!game.at")
    page.wait_for_function("G3D.loose.length === 0", timeout=9000)
    assert page.errors == []


def test_a_second_blow_into_the_same_crack_shaves_nothing_off(open_game):
    n = rules(open_game(), "const g = upTo('split'); act(g); for (let i = 0; i < 9; i++) chop(g, -1.3, 0.01 * (i % 2), 1.3, 0.01 * (i % 2), 1.2); return g.block.P.length;")
    assert n == 2


def test_off_centre_makes_kindling(open_game):
    """O5, O8."""
    clean, sloppy = rules(open_game(), """const one = off => { const g = upTo('split'); act(g); for (let i = 0; i < 40 && !g.qHalko[1]; i++) for (const a of [0, Math.PI / 2]) { const x = -Math.sin(a) * off, z = Math.cos(a) * off; chop(g, x - 1.3 * Math.cos(a), z - 1.3 * Math.sin(a), x + 1.3 * Math.cos(a), z + 1.3 * Math.sin(a), 1.2); } return mean(g.qHalko); };
      return [one(0), one(0.6)];""")
    assert clean > 0.95 and sloppy < clean - 0.15


# ---- Stacking ----
@pytest.mark.parametrize("size", SIZES)
def test_an_armful_is_dragged_onto_the_pile(open_game, size):
    """O6."""
    page = open_game(size)
    begin(page, "stack")
    f = Finger(page)
    slot = page.evaluate("(s => [s.x + s.w / 2, s.y + 40])(slots())")
    n = page.evaluate("[game.pool.length, sum(game.offer[0])]")
    f.drag(slot, (slot[0], slot[1] + 10))
    assert page.evaluate("game.pile.length") == 0, "let go at the bottom, it stays in hand"
    to = page.evaluate("(() => { const [u, v] = G3D.at(SHED[0], PILE0 + 0.2, SHED[1]); return [u * W, Math.min(v * H + 64, slots().y - 10)]; })()")
    f.drag(slot, to, 12)
    assert page.evaluate("[game.pile.length, game.pool.length]") == [n[1], n[0] - n[1]]
    assert page.evaluate("game.pile.every(p => p[0] >= 3 && p[0] <= 9)"), "about where the finger was"
    assert page.errors == []


def test_too_steep_a_pile_rolls_down_and_can_be_stacked_again(open_game):
    """O6, the failure case."""
    total, wood, rolled, done, tidy, messy = rules(open_game(), """const g = upTo('stack'); act(g); const n = g.pool.length; g.offer[0] = [3]; drop(g, 0, 5); g.offer[0] = [2]; drop(g, 0, 5); const mid = [g.pile.length + g.pool.length, g.rolled];
      for (let i = 0; i < 400 && !g.over; i++) { const k = g.offer.findIndex(s => s), s = g.offer[k]; let c = 0; for (let j = 0; j + s.length <= COLS; j++) if (Math.max(...g.h.slice(j, j + s.length)) < Math.max(...g.h.slice(c, c + s.length))) c = j; drop(g, k, c); }
      const flat = { h: Array(COLS).fill(2), rolled: 0 }, tower = { h: [6, 5, 4, 3, 2, 1, 0, 0, 0, 0, 0, 0], rolled: 0 }; return [n, ...mid, !!g.over, straight(flat), straight(tower)];""")
    assert total == wood and rolled > 0 and done and tidy == 1 and messy < 0.3


# ---- The whole order ----
def test_ten_idle_minutes_end_nothing(open_game):
    """O7."""
    page = open_game()
    same = rules(page, """return [null, 'saw', 'split', 'stack'].map(k => { const g = k ? upTo(k) : newRound(0, [], 1); if (k) act(g); step(g, 0, 0); const ask = () => JSON.stringify({ ...g, t: 0 }), was = ask(); for (let i = 0; i < 36000; i++) step(g, 0, 0); return ask() === was && !g.over; });""")
    assert same == [True] * 4
    page.click("#aloita")
    assert not re.search(r"\d+:\d\d", page.inner_text("body"))


def test_every_order_can_be_finished_and_good_work_pays_more(open_game):
    """A2, O8: by the rules alone, with the first tools and with the best."""
    rows = rules(open_game(), f"""const out = []; for (let y = 0; y < JOBS.length; y++) for (const own of [[], {json.dumps(ALL)}]) out.push([1, 0.4].map(skill => {{ const g = newRound(y, own, 5), T = botOrder(g, skill); return [T, g.over.stars, g.over.base + g.over.good]; }})); return out;""")
    assert len(rows) == 12
    for good, poor in rows:
        assert good[1] == 3 and poor[1] < 3 and good[2] > poor[2], (good, poor)
    assert all(rows[i + 1][0][0] < rows[i][0][0] for i in range(0, 12, 2)), "better tools are faster"


def test_a_round_played_to_the_end_pays_and_opens_the_next(open_game):
    """The last armful by touch, then the money, the stars and the next order."""
    page = open_game()
    begin(page, "stack")
    page.evaluate("while (game.pool.length > sum(game.offer.find(s => s))) { const k = game.offer.findIndex(s => s), s = game.offer[k]; let c = 0, m = 99; for (let j = 0; j + s.length <= COLS; j++) { const h = Math.max(...game.h.slice(j, j + s.length)); if (h < m) { m = h; c = j; } } drop(game, k, c); if (game.over) throw Error('too far'); }")
    f = Finger(page)
    for _ in range(8):     # onto the lowest place each time; a piece that rolls down comes back as one more armful
        if page.evaluate("!!game.over"):
            break
        a, b = page.evaluate("""() => { const k = game.offer.findIndex(s => s), s = game.offer[k], L = slots(); let c = 0, m = 99; for (let j = 0; j + s.length <= COLS; j++) { const h = Math.max(...game.h.slice(j, j + s.length)); if (h < m) { m = h; c = j; } }
          return [[L.x + L.w * (k + 0.5), L.y + 40], [G3D.at(SHED[0] + (c + s.length / 2 - COLS / 2) * CELLW, 0.6, SHED[1])[0] * W, 450]]; }""")
        f.drag(a, b, 12)
        page.wait_for_timeout(100)
    page.wait_for_function("mode === 'end'", timeout=6000)
    over = page.evaluate("game.over")
    assert saved(page, "raha") == over["base"] + over["good"] > 54 and saved(page, "tilaukset") == 2 and saved(page, "tahdet") == {"1": over["stars"]} and saved(page, "kesken") is None
    page.click("#seuraava")
    assert page.evaluate("[mode, game.y]") == ["play", 1] and page.errors == []


# ---- The shop and the machines ----
def test_the_shop_takes_the_price_and_the_tool_stays(open_game):
    """O9."""
    page = open_game(raha=160)
    assert page.evaluate("[best(newRound(0, owned, 1), 'saha').id, best(newRound(0, owned, 1), 'kirves').id]") == ["pokasaha", "kirves"]
    page.click("#kauppaan")
    assert page.locator("#hylly button[data-id=klapikone]").is_disabled()
    page.click("#hylly button[data-id=moottorisaha]")
    assert saved(page, "raha") == 10 and saved(page, "valineet") == ["moottorisaha"]
    page.reload()
    page.wait_for_function("G3D.ready")
    page.click("#aloita")
    assert page.evaluate("best(game, 'saha').id") == "moottorisaha" and page.errors == []


def test_the_chainsaw_is_held_down_and_jams_when_forced(open_game):
    """O9, by touch."""
    page = open_game(valineet=["moottorisaha"])
    begin(page, "saw", "['moottorisaha']")
    f = Finger(page)
    f.send("touchStart", 200, 350)
    f.move((200, 350), (200, 500), 10)
    page.wait_for_function("game.at.jam > 0")
    f.send("touchEnd")
    page.evaluate("game.at.jam = 0")
    cut = page.evaluate("game.horse.cut")
    f.send("touchStart", 200, 350)
    f.move((200, 350), (200, 425), 10)
    page.wait_for_function(f"game.logs.length > 0 || game.horse.cut > {cut} + 0.3")
    f.send("touchEnd")
    assert page.errors == []


def test_the_splitting_machine_makes_four_at_once(open_game):
    """O9, by touch: the log is moved under the cross and let go."""
    page = open_game(valineet=["klapikone"])
    begin(page, "split", "['klapikone']")
    f, r = Finger(page), page.evaluate("[game.block.ox, game.block.oy, LOGR, ...BLOCK, TOP]")
    a, b = spot_of(page, r[3], r[5], r[4]), spot_of(page, r[3] - r[0] * r[2], r[5], r[4] - r[1] * r[2])
    f.drag(a, b)
    page.wait_for_function("game.qHalko[1] > 0", timeout=4000)
    assert page.evaluate("game.qHalko[1]") == 4 and page.evaluate("mean(game.qHalko)") > 0.85 and page.errors == []


# ---- Saves ----
@pytest.mark.parametrize("at", ["walk", "fell", "hung", "drive", "saw", "split", "stack"])
def test_a_reload_goes_on_from_the_same_spot(open_game, at):
    """A3."""
    page = open_game(raha=12)
    page.click("#aloita")
    page.evaluate("""k => { window.HOLD = 1; if (['saw', 'split', 'stack'].includes(k)) game = upTo(k); const g = game;
      if (k === 'walk') for (let i = 0; i < 90; i++) step(g, 0.4, -1);
      if (k === 'fell' || k === 'hung') { const t = g.trees[0]; g.x = t.x; g.z = t.z + 0.9; act(g); startCut(g); t.cut = 0.4; if (k === 'hung') { t.cut = 1; t.hung = true; g.at.ph = 'hung'; g.at.push = 2; } }
      if (k === 'drive') { g.on = true; g.trees[0].s = 2; for (let i = 0; i < 90; i++) step(g, 0, -1); }
      if (k === 'saw') { act(g); slide(g, 0.1); stroke(g, 60, 90); } if (k === 'split') { act(g); chop(g, -1.3, 0, 1.3, 0, 0.3); } if (k === 'stack') { act(g); drop(g, 0, 3); }
      events_(); keep(); }""", at)
    ask = "JSON.stringify([{ ...pack(game), t: 0, at: game.at && { ...game.at, t: 0 }, trees: game.trees }, money, share(game)])"
    was = json.loads(page.evaluate(ask))
    page.reload()
    page.wait_for_function("G3D.ready")
    assert "Mummon sauna" in page.inner_text("#jatka")
    assert json.loads(page.evaluate(ask)) == was
    page.click("#jatka")
    page.wait_for_timeout(300)
    assert page.evaluate("mode") == "play" and page.errors == []


@pytest.mark.parametrize("bad", ['{"y":1}', '{"y":99,"seed":1}', "[]", "roskaa", '"x"'])
def test_a_broken_save_starts_fresh_and_keeps_the_money(open_game, bad):
    """A3, the failure case."""
    page = open_game(raha=77, tilaukset=2, raw={"kesken": bad, "tahdet": bad, "valineet": bad})
    assert page.locator("#jatka").is_hidden() and "77 €" in page.inner_text("#menu .kukkaro")
    page.click("#aloita")
    page.wait_for_function("mode === 'play'")
    assert page.errors == []


# ---- Screens ----
BOXES = """() => [...document.querySelectorAll('button, #tila, #vaiheet, #viesti, h1')].filter(e => e.checkVisibility() && !e.closest('#hylly') && !e.closest('#tilaukset')).map(e => { const r = e.getBoundingClientRect(); return [e.id || e.textContent, r.left, r.top, r.right, r.bottom]; })"""


def fits(page, size, name):
    if SHOTS:
        page.wait_for_timeout(1100)
        page.screenshot(path=f"{SHOTS}/{name}-{size[0]}x{size[1]}.png")
    boxes = page.evaluate(BOXES)
    for n, (a, x0, y0, x1, y1) in enumerate(boxes):
        assert x0 >= -1 and y0 >= -1 and x1 <= size[0] + 1 and y1 <= size[1] + 1, (name, a, x0, y0, x1, y1)
        for b, u0, v0, u1, v1 in boxes[n + 1:]:
            assert x1 <= u0 + 1 or u1 <= x0 + 1 or y1 <= v0 + 1 or v1 <= y0 + 1, (name, a, b)


@pytest.mark.parametrize("size", SIZES)
def test_every_screen_fits(open_game, size):
    """A4."""
    page = open_game(size, tilaukset=6, raha=200)
    fits(page, size, "menu")
    page.click("#kauppaan")
    fits(page, size, "shop")
    page.click("#kaupasta")
    page.click("#aloita")
    page.wait_for_timeout(200)
    fits(page, size, "play")
    page.evaluate("game.x = game.trees[0].x; game.z = game.trees[0].z + 0.9; hud()")
    fits(page, size, "beside")
    page.click("#toimi")
    fits(page, size, "aim")
    page.evaluate("startCut(game); hud()")
    fits(page, size, "fell")
    page.evaluate("Object.assign(game.at, { ph: 'hung', t: 0, push: 1 }); game.trees[0].hung = true; tell('Puu jäi konkeloon', 'Napauta ja tönäise se alas', 3); hud()")
    fits(page, size, "hung")
    page.evaluate("game = upTo('saw'); game.on = true; const t_ = game.trees[0]; t_.s = 2; Object.assign(game.tr, { x: 9, z: 32, a: Math.PI / 2, kx: 5.5, kz: 32 }); hud()")
    fits(page, size, "unload")
    for own in ("[]", json.dumps(ALL)):
        for k in ("saw", "split", "stack"):
            page.evaluate(f"game = upTo({k!r}, {own}); act(game); tell('Runko putosi!', 'Aja kuoppien yli hiljaa. Voit lastata sen uudelleen.', 2); hud()")
            fits(page, size, k + ("" if own == "[]" else "-machine"))
    page.click("#tauko")
    fits(page, size, "pause")
    page.click("#jatka")
    page.evaluate("() => { game = newRound(1, [], 5); " + BOT + " botOrder(game, 0.7); game.fx = [['valmis']]; events_(); }")
    page.wait_for_function("mode === 'end'")
    fits(page, size, "end")
    assert page.errors == []


@pytest.mark.parametrize("at", [None, "saw", "stack"])
def test_turning_the_phone_keeps_the_round(open_game, at):
    """A4."""
    page = open_game()
    page.click("#aloita")
    page.evaluate("k => { if (k) { game = upTo(k); act(game); } }", at)
    was = page.evaluate("[game.seed, share(game), game.at && game.at.k, mode]")
    for w, h in ((740, 360), (360, 740)):
        turn(page, {"width": w, "height": h})
        page.wait_for_function(f"W === {w} && H === {h}")
        assert page.evaluate("[game.seed, share(game), game.at && game.at.k, mode]") == was
    assert page.errors == []


def test_a_phone_without_3d_is_told_so(site, context, open_game):
    """A5."""
    open_game().close()
    page = context.new_page()
    page.add_init_script("const old = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (k, ...a) { return /webgl/.test(k) ? null : old.call(this, k, ...a); };")
    page.goto(site.url + URL)
    page.wait_for_selector("#vika:visible")
    assert "3D" in page.inner_text("#vika")
