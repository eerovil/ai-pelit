"""Nöyhtä v1 (#754): six slapstick scenes. A1-A11 are the accepted cases on the issue."""
import json
import shutil

import pytest

from conftest import ROOT, turn

URL = "games/noyhta/v1/"
KEY = "ai-pelit:noyhta:tallenne"
SIZES = [(360, 640), (360, 740), (390, 844), (740, 360)]
ORDER = {0: ["hamahakki", "sukka", "pulla"], 1: ["kissa", "sulka", "pistoke"], 3: ["hyytelo", "muna", "chili"], 5: ["torvi", "muurahainen", "juusto"]}
# What else to tap, before which step of the order. The trap and the ice take turns with two jokes.
JOKES = {0: {0: ["kasi", "nappi"], 1: ["hattu"]}, 1: {0: ["nyrkki"], 1: ["suutin", "kissa"], 2: ["nyrkki"]},
         3: {0: ["kieli", "ylos"], 1: ["kiinni", "lusikka", "hyytelo"], 2: ["muna"]}, 5: {0: ["ylos", "ruukku"], 1: ["torvi", "paa"], 2: ["muurahainen"]}}
NOPE = {"ylos", "kiinni"}  # not possible yet: shown, but not counted
# The test moves the time itself; full screen would resize the page between two touches.
SETUP = """Element.prototype.requestFullscreen = () => Promise.resolve(); window.__stop = %s;
window.adv = s => { for (let t = 0; t < s - 1e-6; t += 1 / 60) step(1 / 60); draw(); };
window.settle = () => { for (let k = 0; k < 3600 && G.act && !G.P.tug; k++) step(1 / 60); draw(); return !G.act; };"""


@pytest.fixture
def game(site, browser):
    """Open the game on a touch phone of a given size, with its clock in the test's hands."""
    shutil.copytree(ROOT / "games" / "noyhta", site.games / "noyhta")
    site.build()
    contexts, pages = [], []

    def start(size=(360, 740), save=None, clock=False, raw=None, no_sounds=False):
        ctx = browser.new_context(viewport={"width": size[0], "height": size[1]}, has_touch=True, is_mobile=True, service_workers="block")
        contexts.append(ctx)
        ctx.add_init_script(SETUP % ("false" if clock else "true"))
        if no_sounds:
            ctx.route("**/lib/aanet-5/**", lambda r: r.abort())
        page = ctx.new_page()
        page.errors = []
        page.on("pageerror", lambda e: page.errors.append(str(e)))
        page.goto(site.url + URL)
        if save or raw:
            page.evaluate("([k, v]) => localStorage.setItem(k, v)", [KEY, raw or json.dumps(save)])
            page.reload()
        pages.append(page)
        return page

    yield start
    errors = [e for p in pages for e in p.errors]
    for ctx in contexts:
        ctx.close()
    assert errors == []


def tap(page, x, y):
    """A real touch at a point of the stage; the point must be on the screen and on the canvas."""
    at = page.evaluate("([x, y]) => [view.ox + x * view.s, view.oy + y * view.s]", [x, y])
    assert page.evaluate("([x, y]) => document.elementFromPoint(x, y)?.id", at) == "kuva", (x, y, at)
    page.touchscreen.tap(*at)


def open_scene(page, i):
    page.locator("#kohtaukset button").nth(i).tap()
    assert page.evaluate("settle()")
    assert page.evaluate("G.i") == i


def saved(page):
    return json.loads(page.evaluate("k => localStorage.getItem(k)", KEY))


def pick(page, name):
    """Tap a thing where it is drawn; a thing that is not in the room yet cannot be tapped."""
    h = next(h for h in things(page) if name in (h.get("id"), h.get("nope")))
    tap(page, h["x"], h["y"])


def tug(page):
    for _ in range(80):
        if not page.evaluate("!!G.P.tug"):
            return
        tap(page, 160, 280)
        page.evaluate("adv(.12)")
    raise AssertionError("the tug of war never ended")


def things(page):
    return page.evaluate("G.sc.hot(G.P)")


def test_a_new_player_starts_from_scene_one(game):  # A1
    page = game()
    assert page.locator("#pelaa").inner_text() == "Pelaa"
    assert page.locator("#kohtaukset button:disabled").count() == 5
    page.locator("#pelaa").tap()
    assert page.evaluate("settle()") and page.evaluate("[G.mode, G.i]") == ["peli", 0]
    assert page.locator("#valikko").is_hidden()


@pytest.mark.parametrize("size", SIZES)
@pytest.mark.parametrize("i", ORDER)
def test_a_scene_opens_only_in_the_right_order(game, i, size):  # A2, A3, A9, A11
    page = game(size, {"nyt": i, "auki": i, "gagit": {}})
    open_scene(page, i)
    done = []

    def play(name, last=False):
        pick(page, name)
        assert page.evaluate("!!G.act")
        if name not in NOPE:
            done.append(name)
        assert sorted(saved(page)["gagit"]) == sorted(page.evaluate("d => [...new Set(d)].map(x => gagKey(G.sc, x))", done))
        if last:
            return
        page.evaluate("adv(.1), window.a = G.act, 1")
        tap(page, 180, 260)  # a tap in the middle of a gag does nothing
        assert page.evaluate("G.act === a") and page.evaluate("settle()")
        assert page.evaluate("[G.i, G.N.y, G.N.rot, G.N.sx > .9, save.auki]") == [i, 300, 0, True, i]

    def offered():
        return {h.get("id") or h["nope"] for h in things(page)}

    for step, name in enumerate(ORDER[i]):
        for joke in JOKES[i].get(step, []):  # a wrong pick is a joke, and changes nothing in the order
            play(joke)
        assert page.evaluate("G.sc.next(G.P)") == name
        assert not offered() & set(ORDER[i][step + 1:]) - {"muna", "muurahainen"}
        play(name, last=name == ORDER[i][-1])
    assert sorted(set(done)) == sorted(page.evaluate("Object.keys(SCENES[%d].gag)" % i))
    page.evaluate("settle()")
    if i == 5:
        tug(page)
        page.evaluate("settle()")
        assert page.evaluate("G.mode") == "loppu"
        assert page.locator("#tulos").inner_text().startswith("Hassutuksia löytyi 5/")
    else:
        assert page.evaluate("G.i") == i + 1
        assert (saved(page)["nyt"], saved(page)["auki"]) == (i + 1, i + 1)


@pytest.mark.parametrize("i,early,then", [(3, "muna", "hyytelo"), (5, "muurahainen", "torvi")])
def test_a_later_thing_tapped_too_early_does_not_help(game, i, early, then):
    page = game(save={"nyt": i, "auki": i, "gagit": {}})
    open_scene(page, i)
    pick(page, early)
    assert page.evaluate("settle()") and page.evaluate("G.sc.next(G.P)") == then
    for name in ORDER[i]:  # and it still works when its turn comes
        pick(page, name)
        page.evaluate("settle()")
    assert page.evaluate("G.i === 4 || !!G.P.tug")


def test_a_quiet_while_shows_the_next_thing(game):
    page = game(save={"nyt": 1, "auki": 1, "gagit": {"sohva:kasi": 1}})
    open_scene(page, 1)
    page.evaluate("window.rings = 0; const d = drawHint; drawHint = P => { rings++; d(P); }; G.idle = 0; adv(8)")
    assert page.evaluate("rings") == 0
    page.evaluate("adv(1.5)")
    assert page.evaluate("rings") > 0


@pytest.mark.parametrize("size", SIZES)
def test_the_table_chase_waits_and_can_be_won_by_tapping(game, size):  # A4, A5
    page = game(size, {"nyt": 2, "auki": 2, "gagit": {}})
    open_scene(page, 2)
    page.evaluate("adv(10)")
    assert page.evaluate("[G.P.go, G.P.clears, G.P.scroll, G.act]") == [False, 0, 0, None]
    tap(page, 180, 300)
    near = "G.P.things.some(t => !t.past && t.x > G.N.x && t.x - G.N.x < 78) && G.N.y >= FLOOR"
    # The first thing is not jumped over: it hits, and costs nothing.
    assert page.evaluate("() => { for (let k = 0; k < 600 && !G.act; k++) step(1 / 60); return !!G.act && G.P.clears === 0 }")
    assert page.evaluate("settle()") and page.evaluate("G.P.clears") == 0
    for n in range(8):
        assert page.evaluate("() => { for (let k = 0; k < 600; k++) { if (%s) return true; step(1 / 60); } return false }" % near)
        tap(page, 180, 300)
        assert page.evaluate("n => { for (let k = 0; k < 90 && G.P.clears === n; k++) step(1 / 60); return G.P.clears }", n) == n + 1
    page.evaluate("adv(1)")
    page.evaluate("settle()")
    assert page.evaluate("G.i") == 3 and saved(page)["auki"] == 3


def test_a_tap_during_a_gag_on_the_table_starts_no_jump(game):  # A11
    page = game(save={"nyt": 2, "auki": 2, "gagit": {}})
    open_scene(page, 2)
    tap(page, 180, 300)
    page.evaluate("adv(1)")  # the first tap jumps too; now it is back on the table
    page.evaluate("G.P.things.push({ x: G.N.x + 40, kind: 'muki' }); adv(.5)")
    assert "poyta:muki" in saved(page)["gagit"] and page.evaluate("!!G.act")
    tap(page, 180, 300)
    page.evaluate("adv(.1)")
    tap(page, 180, 300)
    assert page.evaluate("[!!G.act, G.P.vy, G.P.early]") == [True, 0, 0]
    assert page.evaluate("settle()")
    page.evaluate("adv(.2)")
    assert page.evaluate("[G.act, G.P.vy, G.N.y === FLOOR]") == [None, 0, True]


def test_the_vacuum_goes_quiet_when_its_gag_is_left_for_the_menu(game):
    page = game(save={"nyt": 1, "auki": 1, "gagit": {}})
    page.evaluate("window.on = 0; S.loop = () => { let live = 1; on++; return { stop() { on -= live; live = 0; } }; }; 0")
    open_scene(page, 1)
    pick(page, "nyrkki")
    assert page.evaluate("() => { for (let k = 0; k < 300 && !on; k++) step(1 / 60); return on }") == 1
    page.locator("#valikkoon").tap()
    assert page.evaluate("on") == 0
    # Left to play out, the gag stops it by itself.
    open_scene(page, 1)
    pick(page, "nyrkki")
    assert page.evaluate("settle()") and page.evaluate("on") == 0


def test_the_bare_hero_straightens_up_and_covers_itself(game):  # A2
    page = game(save={"nyt": 1, "auki": 1, "gagit": {}})
    open_scene(page, 1)
    pick(page, "kissa")
    assert page.evaluate("settle()")
    pick(page, "sulka")
    seen = page.evaluate("""() => { const seen = { up: 0, down: 0, covered: 0 };
      for (let k = 0; k < 1800 && G.act; k++) { step(1 / 60); const n = G.N;
        if (n.bald && !G.P.pic) { if (n.rot === 0) seen.up++; if (n.look[1] === 0.9) seen.down++; if (n.armL === -0.4 && n.armR === -0.4) seen.covered++; } }
      return seen }""")
    assert min(seen.values()) > 20, seen


@pytest.mark.parametrize("size", SIZES)
def test_the_pantry_waits_and_can_be_won_by_dragging(game, size):  # A4, A5
    page = game(size, {"nyt": 4, "auki": 4, "gagit": {}})
    open_scene(page, 4)
    page.evaluate("adv(10)")
    assert page.evaluate("[G.P.go, G.P.items.length, G.act]") == [False, 0, None]
    cdp = page.context.new_cdp_session(page)

    def touch(kind, x=None):
        at = [] if x is None else [dict(zip("xy", page.evaluate("x => [view.ox + x * view.s, view.oy + 320 * view.s]", x)))]
        cdp.send("Input.dispatchTouchEvent", {"type": kind, "touchPoints": at})

    touch("touchStart", 180)
    # Go under the lowest cookie, unless something nasty is lower and close to it.
    aim = """() => { const low = k => G.P.items.filter(t => (t.kind === 'keksi') === k).sort((a, b) => b.y - a.y);
      const bad = low(false)[0], c = low(true).find(t => !bad || Math.abs(t.x - bad.x) > 60);
      return c ? c.x : bad ? (bad.x > 180 ? 60 : 300) : G.N.x }"""
    for _ in range(900):
        if page.evaluate("G.P.done"):
            break
        touch("touchMove", page.evaluate(aim))
        page.evaluate("adv(.1)")
    assert page.evaluate("[G.P.done, G.P.eaten]") == [True, 10]
    touch("touchEnd")
    page.evaluate("settle()")
    assert page.evaluate("G.i") == 5 and saved(page)["auki"] == 5


@pytest.mark.parametrize("name", ["kaktus", "saapas"])
def test_a_nasty_thing_in_the_pantry_plays_its_gag_and_the_rain_goes_on(game, name):
    page = game(save={"nyt": 4, "auki": 4, "gagit": {}})
    open_scene(page, 4)
    tap(page, 180, 320)
    page.evaluate("k => { G.P.items.push({ kind: k, x: G.N.x, y: 150, v: 100 }); adv(1.2) }", name)
    assert "komero:" + name in saved(page)["gagit"]
    assert page.evaluate("settle()") and page.evaluate("G.i === 4 && !G.P.done && G.N.y === FLOOR")


def test_the_end_counts_the_gags_and_starts_again(game):  # A6
    page = game()
    everything = page.evaluate("Object.fromEntries(SCENES.flatMap(s => Object.keys(s.gag).map(g => [gagKey(s, g), 1])))")
    del everything["kolo:juusto"]
    page = game(save={"nyt": 5, "auki": 5, "gagit": everything})
    open_scene(page, 5)
    for name in ORDER[5]:
        pick(page, name)
        page.evaluate("settle()")
    tug(page)
    assert page.evaluate("G.P.share")
    page.evaluate("settle()")
    assert page.locator("#tulos").inner_text() == f"Löysit kaikki {len(everything) + 1} hassutusta!"
    page.locator("#uudestaan").tap()
    assert page.evaluate("settle()") and page.evaluate("[G.mode, G.i, save.auki]") == ["peli", 0, 5]


def test_a_reload_goes_on_from_the_same_scene(game):  # A7
    page = game(save={"nyt": 1, "auki": 1, "gagit": {"sohva:kasi": 1}})
    open_scene(page, 1)
    pick(page, "kissa")
    page.reload()
    assert page.locator("#pelaa").inner_text() == "Jatka"
    assert page.locator("#kohtaukset button").all_inner_texts()[:2] == ["1\n1/6", "2\n1/5"]
    page.locator("#pelaa").tap()
    assert page.evaluate("settle()") and page.evaluate("G.i") == 1


@pytest.mark.parametrize("i,name", [(0, "hamahakki"), (3, "hyytelo"), (5, "torvi")])
def test_turning_the_phone_in_the_middle_of_a_gag(game, i, name):  # A8
    page = game(save={"nyt": i, "auki": i, "gagit": {}})
    open_scene(page, i)
    pick(page, name)
    page.evaluate("adv(.5); window.a = G.act")
    turn(page, {"width": 740, "height": 360})
    page.wait_for_function("view.w === 740 && view.h === 360")
    assert page.evaluate("G.act === a")
    assert page.evaluate("settle()") and page.evaluate("G.i") == i
    pick(page, ORDER[i][1])  # and touches hit where things are drawn now
    assert page.evaluate("!!G.act")


@pytest.mark.parametrize("raw", ["{", "null", "[]", '"x"', '{"nyt":99,"auki":-4,"gagit":7}', '{"nyt":"a","gagit":null}'])
def test_a_broken_save_still_opens(game, raw):  # A10
    page = game(raw=raw)
    page.locator("#pelaa").tap()
    page.evaluate("settle()")
    pick(page, "kasi")
    assert page.evaluate("settle()")


def test_plays_without_sounds_and_storage(game):  # A10
    page = game(no_sounds=True)
    page.evaluate("Storage.prototype.setItem = () => { throw new Error('full') }; 1")
    open_scene(page, 0)
    for name in ORDER[0]:
        pick(page, name)
        page.evaluate("settle()")
    assert page.evaluate("G.i") == 1


def test_the_real_clock_runs_the_game(game):
    page = game(clock=True)
    page.locator("#pelaa").tap()
    page.wait_for_function("G.mode === 'peli' && !G.act", timeout=20000)
    pick(page, "kasi")
    page.wait_for_function("Object.keys(save.gagit).length === 1 && !G.act", timeout=20000)
    assert page.evaluate("heard.length") > 2


def test_menu_fits_every_size(game):  # A9
    for size in SIZES:
        page = game(size, {"nyt": 0, "auki": 5, "gagit": {}})
        for b in page.locator("#pelaa, #kohtaukset button").all():
            q = b.bounding_box()
            assert q["x"] >= 0 and q["y"] >= 0 and q["x"] + q["width"] <= size[0] and q["y"] + q["height"] <= size[1]
            assert q["width"] >= 44 and q["height"] >= 44
