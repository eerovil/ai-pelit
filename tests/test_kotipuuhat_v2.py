"""Kotipuuhat v2 (#1081, #1083): tidy homes at your own pace, earn money, buy better tools.

The rules (world.js is plain functions) are tested in the page on rounds of their own, the rest by
playing with fingers. Case names (O1, A1...) are the acceptance cases on #1081; those of the mop and the crumbs say #1083."""
import json
import os
import re
import shutil

import pytest

from conftest import ROOT, turn

pytestmark = pytest.mark.alone
URL = "games/kotipuuhat/v2/"
KEY = "ai-pelit:kotipuuhat:"
SHOTS = os.environ.get("SHOTS")
BOT = (ROOT / "tests" / "kotipuuhat_bot.js").read_text(encoding="utf-8")
SIZES = [(360, 740), (360, 640), (740, 360)]
# A home with one chore left: everything else is done.
ONLY = """window.only = (y, keep) => { const g = newRound(y, [], 1); for (const k of ['dust', 'dirt']) if (keep !== k) g[k].fill(0);
  if (keep !== 'things') g.things.forEach(q => { q.s = 3; }); covers(g); if (keep !== 'rug') g.rugs.forEach(d => d.fill(0)); g.tops.forEach(t => { if (keep !== t.k) t.d.fill(0); });
  if (keep !== 'dishes') g.dishes.forEach(q => { q.s = 1; }); if (keep !== 'wash') g.wash.forEach(q => { q.f = folds(q); }); if (g.child) g.child.left = 0; return g; };"""


@pytest.fixture
def open_game(site, context):
    if not (site.games / "kotipuuhat").exists():
        shutil.copytree(ROOT / "games" / "kotipuuhat", site.games / "kotipuuhat")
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
        page.evaluate("() => { " + ONLY + " }")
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

    def drag(self, a, b, steps=8):
        self.send("touchStart", *a)
        for k in range(1, steps + 1):
            self.send("touchMove", a[0] + (b[0] - a[0]) * k / steps, a[1] + (b[1] - a[1]) * k / steps)
        self.send("touchEnd")


def beside(page, y, keep, stand):
    """Plays home y with one chore left, beside it, and opens the chore with its own button."""
    page.click("#aloita")
    page.evaluate(f"game = only({y}, {keep!r}); [game.x, game.z] = {stand}; hud()")
    page.click("#toimi")
    page.wait_for_function("game.at && G3D.ready")
    page.wait_for_timeout(300)


def spot_of(page, x, y, z):
    return page.evaluate("p => { const [u, v] = G3D.at(...p); return [u * W, v * H]; }", [x, y, z])


def test_vacuuming_by_touch_earns_money(open_game):
    """O1."""
    page = open_game()
    page.click("#aloita")
    assert page.evaluate("G3D.info().triangles") > 5000, "nothing is drawn in 3D"
    assert page.evaluate("[money, game.mop]") == [0, False] and page.evaluate("share(game)") < 0.01
    before, f = page.evaluate("sums(game).dust"), Finger(page)
    f.send("touchStart", 120, 560)
    for dx, dy, until in ((0, -60, "game.z < 5.2"), (60, 0, "game.x > 6.4"), (0, 60, "game.z > 6.2"), (-60, 0, "game.x < 2"), (0, -60, "game.z < 5.4")):
        x0, y0 = page.evaluate("[stick.x0, stick.y0]")
        f.send("touchMove", x0 + dx, y0 + dy)
        page.wait_for_function(until, timeout=20000)
    f.send("touchEnd")
    assert page.evaluate("sums(game).dust") < before * 0.9
    page.wait_for_function("money > 0")
    assert page.inner_text("#raha") == f"{page.evaluate('money')} €" and page.errors == []


def test_things_go_to_their_own_places_only(open_game):
    """O2."""
    page = open_game()
    out = rules(page, """const got = {};
      for (const k of ['muki', 'kirja', 'vaate', 'tyyny', 'lelu']) {
        const g = only(2, 'none'), t = g.things.find(q => q.k === k), wrong = [];
        t.s = 1;
        for (const o in THINGS) if (o !== k) { [g.x, g.z] = spot(g, placeOf(g, o)); for (let i = 0; i < 40; i++) step(g, 0, 0); if (t.s !== 1) wrong.push(o); }
        [g.x, g.z] = spot(g, placeOf(g, k)); for (let i = 0; i < 40; i++) step(g, 0, 0);
        got[k] = [wrong.join(), t.s];
      }
      const g = only(0, 'none'); g.over = null; g.things.forEach((t, i) => { t.s = 0; t.x = 4; t.z = 5; }); g.x = 4; g.z = 5; for (let i = 0; i < 60; i++) step(g, 0, 0);
      return [got, held(g).length];""")
    assert out[0] == {k: ["", 3] for k in ("muki", "kirja", "vaate", "tyyny", "lelu")}
    assert out[1] == 3, "bare arms hold three"


def test_mopping_takes_the_stains_off(open_game):
    """O3."""
    was, left = rules(open_game(), "const g = only(0, 'dirt'); g.mop = true; const was = sums(g).dirt; botWalk(g, i => g.dirt[i] > 0, 300); return [was, sums(g).dirt];")
    assert was > 5 and left == 0


@pytest.mark.parametrize("mop", ["moppi", "levea", "hoyry"])
@pytest.mark.parametrize("y", range(6))
def test_no_mop_ever_takes_a_crumb(open_game, y, mop):
    """#1083 O1, A1: the whole floor twice, every other chore done, and the home is still not finished."""
    crumbs, stains, over = rules(open_game(), f"""const g = newRound({y}, [{mop!r}], 1), dust = [...g.dust], dirt = sums(g).dirt; mopAll(g, 2);
      const same = dust.reduce((n, v, i) => n + (v > 0 && g.dust[i] === v), 0), all = dust.filter(v => v > 0).length, left = sums(g).dirt / dirt;
      g.dirt.fill(0); g.rugs.forEach(d => d.fill(0)); g.tops.forEach(t => t.d.fill(0)); g.dishes.forEach(q => {{ q.s = 1; }}); g.wash.forEach(q => {{ q.f = folds(q); }}); step(g, 0, 0); finish(g);
      return [[same, all], left, g.over];""")
    assert crumbs[0] == crumbs[1] > 300 and over is None
    assert stains == 0 if mop == "hoyry" else stains == 1, "only the steam mop washes under the crumbs"


def test_a_home_from_a_v1_save_goes_on_and_keeps_its_crumbs(open_game):
    """#1083 O2: a real save of v1, made with the mop on crumbs."""
    raw = (ROOT / "tests" / "kotipuuhat_v1_save.json").read_text(encoding="utf-8")
    old, page = json.loads(raw), open_game(raw={"kesken": raw}, raha=33, valineet=["levea"], tahdet={"1": 2})
    assert "Leenan yksiö" in page.inner_text("#jatka")
    now = page.evaluate("[game.seed, game.x, game.z, game.t, game.best, game.mop, money, stars[1], best(game, 'moppi').id, digits(game.dust), digits(game.dirt)]")
    assert now == [old["seed"], pytest.approx(old["x"]), pytest.approx(old["z"]), old["t"], old["best"], True, 33, 2, "levea", old["dust"], old["dirt"]]
    before, after, done = rules(page, "const was = sums(game).dust; mopAll(game, 2); const now = sums(game).dust; const g = unpack(pack(game), owned); g.mop = false; botWalk(g, i => g.dust[i] > 0, 600); return [was, now, sums(g).dust];")
    assert before == after > 100 and done == 0
    assert page.evaluate("Number.isFinite(pack(game).smear)"), "v1 on a joined phone can read it"


def walk_strip(page, f, until):
    """Up through the first home's crumbs and back, with a thumb."""
    f.send("touchStart", 120, 560)
    for dy, there in ((-60, "game.z < 4.8"), (60, "game.z > 6")):
        x0, y0 = page.evaluate("[stick.x0, stick.y0]")
        f.send("touchMove", x0, y0 + dy)
        page.wait_for_function(there, timeout=20000)
    f.send("touchEnd")
    page.wait_for_function(until, timeout=5000)


def test_by_touch_the_crumbs_wait_for_the_vacuum(open_game):
    """#1083 O3, A2: the mop leaves them and says so, the button to the vacuum pulses, and the vacuum takes them."""
    page = open_game()
    page.click("#aloita")
    page.evaluate("game.things.forEach(q => { q.s = 3; }); covers(game)")
    page.click("#vaihda")
    was, f = page.evaluate("sums(game).dust"), Finger(page)
    walk_strip(page, f, "document.querySelector('#viesti').textContent.includes('Imuroi murut ensin')")
    assert page.evaluate("game.crumbT") > 0 and page.evaluate("sums(game).dust") == was
    page.evaluate("game.crumbT = game.t; hud()")
    assert page.evaluate("document.querySelector('#vaihda').getAnimations().length") == 1
    if SHOTS:
        page.screenshot(path=f"{SHOTS}/crumbs.png")
    page.click("#vaihda")
    page.wait_for_function("!game.mop && !document.querySelector('#vaihda').getAnimations().length")
    walk_strip(page, f, f"sums(game).dust < {was} - 5")
    assert page.errors == []


def test_the_hint_comes_again_but_not_all_the_time(open_game):
    """#1083 A2: at once, then every 20 seconds as long as the mop is pushed over crumbs."""
    out = rules(open_game(), """return [[], ['hoyry']].map(own => { const g = newRound(0, own, 1); g.mop = true; const at = [];
      for (let i = 0; i < 60 * 50; i++) { step(g, 0, Math.floor(i / 60) % 2 ? 1 : -1); for (const f of g.fx.splice(0)) if (f[0] === 'murut') at.push([Math.round(g.t), f[1]]); } return at; });""")
    for hints, steam in zip(out, (False, True)):
        assert len(hints) == 3 and hints[0][0] <= 1 and all(20 <= b[0] - a[0] <= 23 for a, b in zip(hints, hints[1:])), hints
        assert all(h[1] is steam for h in hints)


def test_no_chore_can_be_left_out_of_a_finished_home(open_game):
    """#1083 A4: everything but one chore is never three stars, and without the vacuum never even one."""
    out = rules(open_game(), """const all = []; HOMES.forEach((Y, y) => { for (const k of Object.keys(parts(newRound(y, [], 1)))) { const g = only(y, k === 'rugs' ? 'rug' : k); step(g, 0, 0); finish(g); all.push([y, k, g.over && g.over.stars]); } }); return all;""")
    assert len(out) > 35
    for y, chore, stars in out:
        assert stars is None if chore in ("dust", "dirt", "things") else stars in (None, 1), (y, chore, stars)


def test_stars_follow_how_much_is_done(open_game):
    """#1083 A3: one from 90 %, two from 95 %, three and the whole bonus for everything."""
    out = rules(open_game(), """return [0.12, 0.25, 0.45, 0].map(left => { const g = only(0, 'dust'); g.dust.forEach((v, i) => { g.dust[i] = v * left; }); if (!left) step(g, 0, 0); const s = share(g); finish(g); return [s, g.over && g.over.stars, g.over && g.over.clean]; });""")
    assert 0.95 <= out[0][0] < 1 and out[0][1:] == [2, 0]
    assert 0.9 <= out[1][0] < 0.95 and out[1][1:] == [1, 0]
    assert out[2][0] < 0.9 and out[2][1:] == [None, None]
    assert out[3] == [1, 3, 14]


def test_the_switch_changes_the_tool(open_game):
    """O3 by touch."""
    page = open_game()
    page.click("#aloita")
    assert page.inner_text("#vaihda") == "Luuttua"
    page.click("#vaihda")
    page.wait_for_function("document.querySelector('#vaihda small').textContent === 'Imuroi'")
    assert page.evaluate("game.mop") is True and page.errors == []


def test_beating_a_rug_by_tapping(open_game):
    """O4."""
    page = open_game()
    beside(page, 0, "rug", "[3.3, 3.4]")
    f = Finger(page)
    a, b = spot_of(page, 60 - 0.9, 1.95, 0), spot_of(page, 60 + 0.9, 0.8, 0)
    for n in range(80):
        if page.evaluate("!game || !!game.over || !game.at"):
            break
        f.tap(a[0] + (b[0] - a[0]) * (n % 5) / 4, a[1] + (b[1] - a[1]) * (n // 5 % 3) / 2)
    page.wait_for_function("mode === 'end'", timeout=5000)
    assert 5 < n < 79 and page.evaluate("game.over.stars") == 3 and page.errors == []


@pytest.mark.parametrize("size", SIZES)
def test_emptying_the_dishwasher_by_dragging(open_game, size):
    """O5: a dish in another kind's place comes back to the rack."""
    page = open_game(size)
    beside(page, 1, "dishes", "[2.75, 1.1]")
    f, n = Finger(page), page.evaluate("game.dishes.length")
    where = "i => { const p = rackAt(i), s = SHELF[game.dishes[i].k], o = SHELF[Object.keys(SHELF).find(k => k !== game.dishes[i].k)]; return [p, s, o].map(q => { const [u, v] = G3D.at(STAGE + q[0], q[1], q[2] ?? 0); return [u * W, v * H]; }); }"
    rack, right, wrong = page.evaluate(where, 0)
    f.drag(rack, wrong)
    assert page.evaluate("game.dishes.filter(q => q.s).length") == 0
    page.wait_for_timeout(500)
    for i in range(n):
        for _ in range(8):      # two dishes side by side: the nearest goes first
            if page.evaluate("i => !!game.dishes[i].s", i):
                break
            f.drag(*page.evaluate("""i => { const p = rackAt(i), at = (x, y, z) => { const [u, v] = G3D.at(STAGE + x, y, z); return [u * W, v * H]; }, s = SHELF[game.dishes[i].k]; return [at(...p), at(s[0], s[1], 0)]; }""", i))
    page.wait_for_function("mode === 'end'", timeout=5000)
    assert page.errors == []


@pytest.mark.parametrize("size", SIZES)
def test_folding_the_laundry_by_swiping(open_game, size):
    """O6: a swipe the wrong way folds nothing."""
    page = open_game(size)
    beside(page, 2, "wash", "[8.2, 1.1]")
    f, mid = Finger(page), (size[0] / 2, size[1] / 2)
    f.drag(mid, (mid[0], mid[1] + 100))
    f.drag(mid, (mid[0], mid[1] - 100))     # the bottom comes up last
    assert page.evaluate("game.wash.map(q => q.f).join('')") == ""
    for _ in range(20):
        side = page.evaluate("(() => { const q = nextWash(game); return q ? [...folds(q)].find(k => mayFold(q, k)) : ''; })()")
        if not side:
            break
        # The whole piece is on the screen, the open flaps too.
        at = page.evaluate("(() => { const q = nextWash(game), w = WASH[q.k]; return [-w.w - (q.f.includes('L') ? 0 : w.l), w.w + (q.f.includes('R') ? 0 : w.r)].map(x => G3D.at(STAGE + middle(q) + x, 0.84, 0.2)[0]); })()")
        assert -0.01 <= at[0] < at[1] <= 1.01, at
        dx, dy = {"L": (110, 0), "R": (-110, 0), "B": (0, -110)}[side]
        f.drag(mid, (mid[0] + dx, mid[1] + dy))
    page.wait_for_function("mode === 'end'", timeout=5000)
    assert page.errors == []


@pytest.mark.parametrize("home,kind,stand", [(0, "tops", "[4.3, 0.8]"), (1, "table", "[3, 6]")])
def test_wiping_furniture_by_finger(open_game, home, kind, stand):
    """O9 dust on furniture, O10 the table."""
    page = open_game()
    beside(page, home, kind, stand)
    f, first = Finger(page), page.evaluate("game.at.n")
    x0, z0, x1, z1 = page.evaluate("game.tops[game.at.n].b")
    y = page.evaluate("game.tops[game.at.n].y")
    for _ in range(4):
        z = z0 + 0.05
        while z < z1 and page.evaluate("!!game.at && topLeft(game.tops[game.at.n]) > 0"):
            f.drag(spot_of(page, x0, y, z), spot_of(page, x1, y, z), 10)
            z += 0.13
    assert page.evaluate("n => topLeft(game.tops[n])", first) == 0 and page.errors == []


def test_every_home_has_tops_to_dust_and_tables_to_wipe(open_game):
    """O9, O10."""
    out = rules(open_game(), "return HOMES.map((Y, y) => newRound(y, [], 1).tops.map(t => t.k));")
    assert all("tops" in h for h in out) and all("table" in h for h in out[1:])


def test_no_hurry_and_no_cat(open_game):
    """O7, O8: ten idle minutes change nothing but the child's few messes, and no clock is shown."""
    page = open_game()
    idle, child = rules(page, """const run = y => { const g = newRound(y, [], 1); for (let i = 0; i < 60 * 600; i++) step(g, 0, 0); return g; };
      const a = run(0), b = run(2); return [[!!a.over, a.paid, a.crumbT, a.things.length === 7], [!!b.over, b.paid, b.crumbT, b.child.left]];""")
    assert idle == [False, 0, -99, True] and child == [False, 0, -99, 0]
    page.evaluate("window.HOLD = 0")
    page.click("#aloita")
    page.wait_for_timeout(300)
    seen = page.inner_text("body")
    assert not re.search(r"\d+:\d\d|sekunt|aikaa", seen)
    source = " ".join((ROOT / "games/kotipuuhat/v2" / n).read_text(encoding="utf-8").lower() for n in ("homes.js", "world.js", "draw3d.js", "ui.js", "index.html"))
    assert not re.search(r"kissa|\bcat\b", source)


def test_the_same_work_never_pays_twice(open_game):
    """A2."""
    paid, again, full = rules(open_game(), """const g = only(0, 'dust'); botWalk(g, i => g.dust[i] > 0 && i % g.nx < 20, 60); const was = g.paid;
      for (let i = 0; i < g.dust.length; i++) if (g.kind[i] === FLOOR && g.dust[i] === 0 && i % g.nx < 10) g.dust[i] = 0.5;
      const fell = share(g) < g.best; botWalk(g, i => g.dust[i] > 0 && i % g.nx < 10, 60);
      const r = botHome(2, [], 2); return [was, [fell, g.fx.filter(f => f[0] === 'raha').reduce((n, f) => n + f[1], 0) === Math.floor(HOMES[0].pay * g.best + 1e-6)], [r.paid, HOMES[2].pay]];""")
    assert paid > 0 and again == [True, True] and full[0] == full[1]


def test_the_child_messes_a_little_and_helps_when_asked(open_game):
    """A3."""
    page = open_game()
    messes, helped = rules(page, """const g = newRound(2, [], 1); let n = 0; for (let i = 0; i < 60 * 900; i++) { step(g, 0, 0); n += g.fx.splice(0).filter(f => f[0] === 'sotku').length; }
      const h = newRound(2, [], 1); h.child.left = 0; const lie = h.things.filter(q => q.s === 0).length; askHelp(h); for (let i = 0; i < 60 * 50; i++) step(h, 0, 0);
      return [[n, HOMES[2].child], [lie, h.things.filter(q => q.s === 0).length, h.things.filter(q => q.s === 3).length]];""")
    assert messes[0] == messes[1] <= 5
    assert helped[1] <= helped[0] - 2 and helped[2] >= 2
    page.evaluate("window.HOLD = 0; open_ = 6; home_ = 2; play(true); game.x = 5.6; game.z = 5; game.child.x = 5.6; game.child.z = 5.6; game.child.rest = 9; hud()")
    assert "Auta, Onni!" in page.inner_text("#toimi")
    page.click("#toimi")
    assert page.evaluate("game.child.help") > 0


@pytest.mark.parametrize("y", range(6))
def test_every_home_can_be_finished_and_better_tools_are_faster(open_game, y):
    """A4, A5: with the first tools all of it comes clean for three stars; dearer tools take less time."""
    out = rules(open_game(), f"return [[], ['imuri', 'levea', 'kori'], ['teho', 'hoyry', 'kori', 'iso']].map(o => botHome({y}, o, 1));")
    assert [r["over"] and r["over"]["stars"] for r in out] == [3, 3, 3], out
    assert out[0]["t"] > out[1]["t"] * 1.15 and out[1]["t"] > out[2]["t"] * 1.1, out


def test_the_arrow_finds_work_left_for_the_other_tool(open_game):
    crumbs, stains = rules(open_game(), "return [['dust', true], ['dirt', false]].map(([k, mop]) => { const g = only(0, k); g.mop = mop; const p = nearest(g); return p && g[k][cellAt(g, ...p)] > 0; });")
    assert crumbs and stains


def test_the_childs_late_crumbs_stay_until_vacuumed(open_game):
    """A3: on a clean floor they are few, and still there after a step."""
    left, fx, swept = rules(open_game(), """const g = only(3, 'things'); g.things.forEach(q => { q.s = 3; }); g.rugs[0][0] = 1; covers(g); g.child.left = HOMES[3].child; [g.x, g.z] = [2, 1.5]; g.child.x = 10.5; g.child.z = 7;
      mess(g, g.child); g.child.left = 0; for (let i = 0; i < 30; i++) step(g, 0, 0); const left = sums(g).dust, fx = g.fx.map(f => f[0]);
      botWalk(g, i => g.dust[i] > 0, 60); return [left, fx, sums(g).dust];""")
    assert left > 1 and "sotku" in fx and "lattia" not in fx and swept == 0


def test_chores_and_places_are_not_reached_through_a_wall(open_game):
    """O2, O6, O9: the farm's washing table stands against the wall of the next room."""
    behind, front, flew, put_ = rules(open_game(), """const g = only(4, 'wash'); const n = [0, 0];
      g.free.forEach((f, i) => { if (!f) return; g.x = cx_(g, i); g.z = cz_(g, i); const s = station(g); if (s && s.k === 'wash') n[g.z > 4.6 && g.x > 8 ? 1 : 0]++; });
      const drop = (x, z) => { const h = only(3, 'none'), t = h.things.find(q => q.k === 'vaate'); h.over = null; t.s = 1; h.x = x; h.z = z; carry(h); return t.s; };
      return [n[0], n[1], drop(4.65, 3.7), drop(5.95, 3.7)];""")
    assert behind == 0 and front > 40
    assert flew == 1 and put_ == 3


def test_mopping_first_loses_nothing(open_game):
    """#1083 A2: a minute of mopping over the crumbs, then the work as usual: every star, the whole pay."""
    out = rules(open_game(), "return botHome(0, [], 1, 60);")
    assert out["over"] == {"stars": 3, "base": 40, "clean": 14}


def test_the_robot_vacuums_by_itself(open_game):
    """A5."""
    a, b = rules(open_game(), "return [[], ['robotti']].map(o => { const g = only(0, 'dust'); g.own = START.concat(o); robotIn(g); const w = sums(g).dust; for (let i = 0; i < 60 * 90; i++) step(g, 0, 0); return sums(g).dust / w; });")
    assert a > 0.97 and b < 0.7


def test_the_shop_takes_the_price_and_the_tool_stays(open_game):
    """A5."""
    page = open_game(raha=65)
    page.click("#kauppaan")
    assert page.locator("#hylly button[data-id=teho]").is_disabled()
    page.click("#hylly button[data-id=imuri]")
    assert page.evaluate("[money, buy(SHOP[1]), money]") == [5, False, 5]
    page.reload()
    page.wait_for_function("G3D.ready")
    page.click("#aloita")
    assert page.evaluate("[money, best(game, 'imuri').id]") == [5, "imuri"] and page.errors == []


@pytest.mark.parametrize("at", [None, "rug", "top", "dishes", "wash"])
def test_a_reload_goes_on_from_the_same_spot(open_game, at):
    """A6."""
    page = open_game(kodit=3, raha=12)
    page.evaluate("""k => { home_ = 2; play(true); window.HOLD = 1; for (let i = 0; i < 200; i++) step(game, 1, -0.2);
      if (k === 'rug') { enter(game, { k, n: 0 }); whack(game, 0.5, 0.5); } if (k === 'top') { enter(game, { k, n: 0 }); wipe(game, 4.6, 0.1, 6, 0.1); }
      if (k === 'dishes') { enter(game, { k, n: 0 }); shelve(game, 0, game.dishes[0].k); } if (k === 'wash') { enter(game, { k, n: 0 }); const q = nextWash(game); fold(game, [...folds(q)].find(f => mayFold(q, f))); }
      events_(); keep(); window.want = 1; }""", at)
    ask = "({ s: Math.round(share(game) * 1000), x: Math.round(game.x * 100), z: Math.round(game.z * 100), at: game.at && game.at.k, paid: game.paid, money, things: game.things.map(q => q.s), dishes: game.dishes.map(q => q.s), wash: game.wash.map(q => q.f) })"
    was = page.evaluate(ask)
    page.reload()
    page.wait_for_function("G3D.ready")
    assert "Onnin koti" in page.inner_text("#jatka")
    now = page.evaluate(ask)
    assert abs(now.pop("s") - was.pop("s")) <= 4 and now == was and now["at"] == at
    page.click("#jatka")
    page.wait_for_timeout(300)
    assert page.evaluate("money") == was["money"] and page.errors == []


@pytest.mark.parametrize("bad", ['{"y":1}', '{"y":99,"seed":1}', "[]", "roskaa", '"x"'])
def test_a_broken_save_starts_fresh_and_keeps_the_money(open_game, bad):
    """A6."""
    page = open_game(raha=77, kodit=2, raw={"kesken": bad, "tahdet": bad})
    assert page.locator("#jatka").is_hidden() and "77 €" in page.inner_text("#menu .kukkaro")
    page.click("#aloita")
    page.wait_for_function("mode === 'play'")
    assert page.errors == []


BOXES = """() => [...document.querySelectorAll('button, #tila, #viesti, h1')].filter(e => e.checkVisibility() && !e.closest('#hylly') && !e.closest('#puuhat')).map(e => { const r = e.getBoundingClientRect(); return [e.id || e.textContent, r.left, r.top, r.right, r.bottom]; })"""


def fits(page, size, name):
    if SHOTS:
        page.wait_for_timeout(500)
        page.screenshot(path=f"{SHOTS}/{name}-{size[0]}x{size[1]}.png")
    boxes = page.evaluate(BOXES)
    for n, (a, x0, y0, x1, y1) in enumerate(boxes):
        assert x0 >= -1 and y0 >= -1 and x1 <= size[0] + 1 and y1 <= size[1] + 1, (name, a, x0, y0, x1, y1)
        for b, u0, v0, u1, v1 in boxes[n + 1:]:
            assert x1 <= u0 + 1 or u1 <= x0 + 1 or y1 <= v0 + 1 or v1 <= y0 + 1, (name, a, b)


@pytest.mark.parametrize("size", SIZES)
def test_every_screen_fits(open_game, size):
    """A7."""
    page = open_game(size, kodit=6, raha=100)
    fits(page, size, "menu")
    page.click("#kauppaan")
    fits(page, size, "shop")
    page.click("#kaupasta")
    page.evaluate("home_ = 2; showMenu()")
    page.click("#aloita")
    page.wait_for_timeout(200)
    fits(page, size, "play")
    page.evaluate("game.x = 5.3; game.z = 0.8; hud()")
    fits(page, size, "beside")
    for k, n in (("rug", 0), ("top", 0), ("dishes", 0), ("wash", 0)):
        page.evaluate("([k, n]) => { enter(game, { k, n }); tell('Ei ihan tähän', 'Samanlaiset samaan paikkaan', 2); hud(); }", [k, n])
        fits(page, size, k)
        page.evaluate("leave(game); hud()")
    page.click("#tauko")
    fits(page, size, "pause")
    page.click("#jatka")
    page.evaluate("game = only(2, 'none'); step(game, 0, 0); events_()")
    page.wait_for_function("mode === 'end'")
    fits(page, size, "end")
    assert page.errors == []


@pytest.mark.parametrize("at", [None, "wash"])
def test_turning_the_phone_keeps_the_round(open_game, at):
    """A7."""
    page = open_game(kodit=6)
    page.evaluate("k => { home_ = 2; play(true); for (let i = 0; i < 90; i++) step(game, 1, 0); if (k) enter(game, { k, n: 0 }); }", at)
    was = page.evaluate("[game.seed, share(game), game.at && game.at.k]")
    for w, h in ((740, 360), (360, 740)):
        turn(page, {"width": w, "height": h})
        page.wait_for_function(f"W === {w} && H === {h}")
        now = page.evaluate("[game.seed, share(game), game.at && game.at.k, mode]")
        assert now[0] == was[0] and now[1] >= was[1] - 1e-6 and now[2:] == [at, "play"]
    assert page.errors == []


def test_finishing_opens_the_next_home(open_game):
    page = open_game()
    page.click("#aloita")
    page.evaluate("game = only(0, 'none'); step(game, 0, 0); events_()")
    page.wait_for_function("mode === 'end'")
    assert saved(page, "kodit") == 2 and saved(page, "tahdet") == {"1": 3} and saved(page, "raha") == 54
    page.click("#seuraava")
    assert page.evaluate("[mode, game.y]") == ["play", 1] and page.errors == []


def test_a_phone_without_3d_is_told_so(site, context, open_game):
    """A8."""
    open_game().close()
    page = context.new_page()
    page.add_init_script("const old = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (k, ...a) { return /webgl/.test(k) ? null : old.call(this, k, ...a); };")
    page.goto(site.url + URL)
    page.wait_for_selector("#vika:visible")
    assert "3D" in page.inner_text("#vika")
