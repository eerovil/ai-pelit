"""Nöyhtä v8 (#754): forty-two slapstick scenes. A1-A11 (version 1), B1-B7 (version 2), C1-C6 (version 4), D1-D6 (version 5), E1-E6 (version 6), F1-F6 (version 7) and G1-G6 (version 8) are the accepted cases on the issue."""
import json
import shutil

import pytest

from conftest import ROOT, turn

URL = "games/noyhta/v8/"
KEY = "ai-pelit:noyhta:tallenne"
SIZES = [(360, 640), (360, 740), (390, 844), (740, 360)]
ORDER = {0: ["hamahakki", "sukka", "pulla"], 1: ["kissa", "sulka", "pistoke"], 3: ["hyytelo", "muna", "chili"], 5: ["torvi", "muurahainen", "juusto"],
         6: ["hana", "pallo", "lauta"], 8: ["roskis", "varjo", "merkki"], 10: ["jauho", "hiiva", "uuni"], 11: ["viiri", "piippu", "pala"],
         12: ["lapio", "pumppu", "ankka"], 14: ["kello", "miekkakala", "arkku"], 16: ["tynnyri", "kitapurje", "pippuri"], 17: ["palmu", "kookos", "mustekala"],
         18: ["pingviini", "jaapuikko", "kuutio"], 20: ["kellopeli", "lanka", "varpaat"], 22: ["halko", "kauha", "vihta"], 23: ["reppu", "puikot", "jeti"],
         24: ["kartio", "limppari", "mintut"], 26: ["kulkija", "lippu", "luukku"], 28: ["vipu", "kortti", "putki"], 29: ["soitin", "kaukosaadin", "pullat"],
         30: ["sammakko", "luu", "ketju"], 32: ["magneetti", "miekka", "kilpi"], 34: ["luuta", "sauva", "kurpitsa"], 35: ["hanta", "jauho", "pulla"],
         36: ["nuija", "kolikko", "lippu"], 38: ["pitka", "pikku", "avain"], 40: ["hylje", "kuula", "tykki"], 41: ["soitin", "banaani", "pulla"]}
# What else to tap, before which step of the order. The trap and the ice take turns with two jokes.
JOKES = {0: {0: ["kasi", "nappi"], 1: ["hattu"]}, 1: {0: ["nyrkki"], 1: ["suutin", "kissa"], 2: ["nyrkki"]},
         3: {0: ["kieli", "ylos"], 1: ["kiinni", "lusikka", "hyytelo"], 2: ["muna"]}, 5: {0: ["ylos", "ruukku"], 1: ["torvi", "paa"], 2: ["muurahainen"]},
         6: {0: ["ylos", "painaa", "tonttu"], 1: ["painaa", "hana"], 2: ["etana", "tonttu"]}, 8: {0: ["ylos", "latakko"], 1: ["mummo", "roskis"], 2: ["latakko"]},
         10: {0: ["kuuma", "hiiva", "kaulin"], 1: ["jauho", "patonki"], 2: ["hiiva"]}, 11: {0: ["nokka", "antenni"], 1: ["poikaset", "viiri"], 2: ["antenni"]},
         12: {0: ["lerppu", "linna"], 1: ["lapio", "rapu", "lerppu"], 2: ["linna", "lapio"]}, 14: {0: ["lukko", "simpukka"], 1: ["kello", "merihevonen", "lukko"], 2: ["kello", "simpukka"]},
         16: {0: ["ylos", "kylkiluut"], 1: ["vaari"], 2: ["kitapurje", "kylkiluut"]}, 17: {0: ["ylos", "pullo"], 1: ["palmu", "eva", "ylos"], 2: ["pullo"]},
         18: {0: ["ylos", "jaassa", "avanto"], 1: ["lumiukko", "pingviini"], 2: ["avanto", "lumiukko"]}, 20: {0: ["kiinni", "lepakko"], 1: ["keitto", "kellopeli"], 2: ["lepakko", "keitto"]},
         22: {0: ["kylma", "luukku", "ylos"], 1: ["pyyhe", "luukku"], 2: ["kauha", "pyyhe"]}, 23: {0: ["karjuu", "revontulet"], 1: ["poro", "karjuu"], 2: ["poro", "revontulet"]},
         24: {0: ["raketti", "nappi"], 1: ["kaukoputki", "raketti"], 2: ["nappi", "kaukoputki"]}, 26: {0: ["raskas", "kraateri"], 1: ["juusto", "raskas"], 2: ["kraateri", "juusto"]},
         28: {0: ["lasi", "sade"], 1: ["pesuri", "vipu", "lasi"], 2: ["sade", "pesuri"]}, 29: {0: ["kupla", "ikkuna"], 1: ["vivut", "kupla"], 2: ["ikkuna", "vivut"]},
         30: {0: ["ylos", "vesi", "pollo"], 1: ["kivipaa", "ylos"], 2: ["pollo", "vesi", "kivipaa"]}, 32: {0: ["ylos", "ovi", "haarniska"], 1: ["matto", "ylos"], 2: ["ovi", "haarniska", "matto"]},
         34: {0: ["ylos", "pata"], 1: ["kirja", "pata"], 2: ["pata", "kirja"]}, 35: {0: ["ylos", "leijuu", "kruunu"], 1: ["kuningas", "leijuu"], 2: ["kruunu", "kuningas"]},
         36: {0: ["portti", "kolikoton", "pallot"], 1: ["hattara", "kolikoton"], 2: ["pallot", "hattara"]}, 38: {0: ["lukossa", "ylos", "toinen"], 1: ["pyorea", "lukossa"], 2: ["toinen", "pyorea"]},
         40: {0: ["ylos", "nokinen", "leijona"], 1: ["rengas", "nokinen"], 2: ["leijona", "rengas", "ylos"]}, 41: {0: ["ylos", "ilotulite"], 1: ["kopsahdus", "tikkari"], 2: ["ilotulite", "tikkari"]}}
NOPE = {"ylos", "kiinni", "painaa", "kuuma", "nokka", "lerppu", "lukko", "jaassa", "kylma", "karjuu", "raketti", "raskas", "lasi", "kupla", "vesi", "ovi", "leijuu", "portti", "kolikoton", "lukossa", "nokinen", "kopsahdus"}  # not possible yet: shown, but not counted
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


def show_chapter(page, c):
    while (now := page.evaluate("chapter")) != c:
        page.locator("#seuraava" if now < c else "#edellinen").tap()


def open_scene(page, i):
    show_chapter(page, i // 6)
    page.locator("#kohtaukset button").nth(i % 6).tap()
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
    show_chapter(page, 2)
    assert page.locator("#kohtaukset button:disabled").count() == 6
    page.locator("#pelaa").tap()
    assert page.evaluate("settle()") and page.evaluate("[G.mode, G.i]") == ["peli", 0]
    assert page.locator("#valikko").is_hidden()


@pytest.mark.parametrize("size", SIZES)
@pytest.mark.parametrize("i", ORDER)
def test_a_scene_opens_only_in_the_right_order(game, i, size):  # A2, A3, A9, A11, B1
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
        assert not offered() & set(ORDER[i][step + 1:]) - {"muna", "muurahainen", "hiiva"}
        play(name, last=name == ORDER[i][-1])
    assert sorted(set(done)) == sorted(page.evaluate("Object.keys(SCENES[%d].gag)" % i))
    page.evaluate("settle()")
    if i == 5:
        tug(page)
        page.evaluate("settle()")
    if i == 41:
        assert page.evaluate("G.mode") == "loppu"
        assert page.locator("#tulos").inner_text().startswith("Hassutuksia löytyi 5/")
    else:
        assert page.evaluate("G.i") == i + 1
        assert (saved(page)["nyt"], saved(page)["auki"]) == (i + 1, i + 1)


@pytest.mark.parametrize("i,early,then", [(3, "muna", "hyytelo"), (5, "muurahainen", "torvi"), (10, "hiiva", "jauho")])
def test_a_later_thing_tapped_too_early_does_not_help(game, i, early, then):
    page = game(save={"nyt": i, "auki": i, "gagit": {}})
    open_scene(page, i)
    pick(page, early)
    assert page.evaluate("settle()") and page.evaluate("G.sc.next(G.P)") == then
    for name in ORDER[i]:  # and it still works when its turn comes
        pick(page, name)
        page.evaluate("settle()")
    assert page.evaluate("i => G.i === i + 1 || !!G.P.tug", i)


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


def test_the_old_ending_goes_on_to_the_yard(game):  # B3
    page = game(save={"nyt": 5, "auki": 5, "gagit": {}})
    open_scene(page, 5)
    for name in ORDER[5]:
        pick(page, name)
        page.evaluate("settle()")
    tug(page)
    assert page.evaluate("G.P.share")
    page.evaluate("settle()")
    assert page.evaluate("[G.mode, G.i, G.sc.id]") == ["peli", 6, "piha"]
    assert (saved(page)["nyt"], saved(page)["auki"]) == (6, 6)


def test_the_end_counts_the_gags_and_starts_again(game):  # A6, C3, D3, E3, F3
    page = game()
    everything = page.evaluate("Object.fromEntries(SCENES.flatMap(s => Object.keys(s.gag).map(g => [gagKey(s, g), 1])))")
    del everything["maailmanpyora:pulla"]
    page = game(save={"nyt": 41, "auki": 41, "gagit": everything})
    open_scene(page, 41)
    for name in ORDER[41]:
        pick(page, name)
        page.evaluate("settle()")
    assert page.evaluate("[G.P.party, G.N.mood, G.P.ape.mood, !!G.P.ape.hold]") == [True, "ilo", "ilo", True]  # everybody has a bun or a banana
    assert page.locator("#tulos").inner_text() == f"Löysit kaikki {len(everything) + 1} hassutusta!"
    page.locator("#uudestaan").tap()
    assert page.evaluate("settle()") and page.evaluate("[G.mode, G.i, save.auki]") == ["peli", 0, 41]


OLD = {"sohva:kasi": 1, "kolo:torvi": 1}


@pytest.mark.parametrize("save,nyt,auki", [
    ({"nyt": 0, "auki": 5, "gagit": {**OLD, "kolo:juusto": 1}}, 6, 6),  # saw the old ending: on to the yard
    ({"nyt": 2, "auki": 5, "gagit": {**OLD, "kolo:juusto": 1}}, 2, 6),  # was playing an old scene again
    ({"nyt": 5, "auki": 5, "gagit": OLD}, 5, 5),  # had not finished: nothing is given away
    ({"nyt": 3, "auki": 3, "gagit": OLD}, 3, 3),
    ({"nyt": 0, "auki": 11, "gagit": {**OLD, "kolo:juusto": 1, "katto:pala": 1}}, 12, 12),  # saw the ending on the roof: on to the sea (C4)
    ({"nyt": 7, "auki": 11, "gagit": {**OLD, "kolo:juusto": 1, "katto:pala": 1}}, 7, 12),
    ({"nyt": 11, "auki": 11, "gagit": {**OLD, "kolo:juusto": 1}}, 11, 11),
    ({"nyt": 0, "auki": 17, "gagit": {**OLD, "saari:mustekala": 1}}, 18, 18),  # saw the ending on the island: on to the winter (D4)
    ({"nyt": 8, "auki": 17, "gagit": {**OLD, "saari:mustekala": 1}}, 8, 18),
    ({"nyt": 17, "auki": 17, "gagit": OLD}, 17, 17),
    ({"nyt": 0, "auki": 23, "gagit": {**OLD, "tunturi:jeti": 1}}, 24, 24),  # saw the ending on the fell: on to space (E4)
    ({"nyt": 20, "auki": 23, "gagit": {**OLD, "tunturi:jeti": 1}}, 20, 24),
    ({"nyt": 23, "auki": 23, "gagit": OLD}, 23, 23),
    ({"nyt": 0, "auki": 29, "gagit": {**OLD, "silta:pullat": 1}}, 30, 30),  # saw the ending on the bridge: on to the castle (F4)
    ({"nyt": 26, "auki": 29, "gagit": {**OLD, "silta:pullat": 1}}, 26, 30),
    ({"nyt": 29, "auki": 29, "gagit": OLD}, 29, 29),
    ({"nyt": 0, "auki": 35, "gagit": {**OLD, "valtaistuin:pulla": 1}}, 36, 36),  # saw the ending in the throne room: on to the funfair (G4)
    ({"nyt": 31, "auki": 35, "gagit": {**OLD, "valtaistuin:pulla": 1}}, 31, 36),
    ({"nyt": 35, "auki": 35, "gagit": OLD}, 35, 35),
])
def test_an_old_save_goes_on(game, save, nyt, auki):  # B4, C4
    page = game(save=save)
    assert page.evaluate("[save.nyt, save.auki, save.gagit]") == [nyt, auki, save["gagit"]]
    assert page.evaluate("chapter") == nyt // 6  # the menu opens on the chapter being played
    show_chapter(page, auki // 6)
    assert page.locator("#kohtaukset button:disabled").count() == 5 - auki % 6
    page.locator("#pelaa").tap()
    assert page.evaluate("settle()") and page.evaluate("G.i") == nyt
    assert saved(page)["auki"] == auki and saved(page)["gagit"] == save["gagit"]


class Finger:
    """One real finger that is put down, moved and lifted at points of the stage."""

    def __init__(self, page):
        self.page, self.cdp = page, page.context.new_cdp_session(page)

    def send(self, kind, *at):
        points = [dict(zip("xy", self.page.evaluate("([x, y]) => [view.ox + x * view.s, view.oy + y * view.s]", at)))] if at else []
        self.cdp.send("Input.dispatchTouchEvent", {"type": kind, "touchPoints": points})

    def pull(self, dx, dy):
        self.send("touchStart", 92, 270)
        self.send("touchMove", 92 + dx / 2, 270 + dy / 2)
        self.send("touchMove", 92 + dx, 270 + dy)
        self.page.evaluate("adv(.1)")


# The pull that hits the gull where it now is; the test aims as a player does, by the gull.
AIM = """() => { const b = G.P.gull, x0 = b.x, t0 = G.P.t; let best = null;
  for (let px = -68; px <= -20; px += 4) for (let py = -16; py <= 60; py += 4) { if (Math.hypot(px, py) > 69) continue;
    const vx = -px * SHOT.v, vy = -py * SHOT.v;
    for (let t = 0.05; t < 0.6; t += 1 / 60) { const x = SHOT.x + px + vx * t, y = FLOOR + py + vy * t + SHOT.g * t * t / 2; if (x > SHOT.line || y > FLOOR && t > .2) break;
      const T = t0 + t + 0.1, d = Math.hypot(252 + Math.sin(T * 1.1) * 52 + 4 - x, 176 + Math.sin(T * 1.9) * 34 - 24 - y + 46); if (!best || d < best[0]) best = [d, px, py]; } }
  return best.slice(1) }"""


@pytest.mark.parametrize("size", SIZES)
def test_the_slingshot_waits_and_can_be_won_by_pulling(game, size):  # B2
    page = game(size, {"nyt": 7, "auki": 7, "gagit": {}})
    open_scene(page, 7)
    page.evaluate("adv(10)")
    assert page.evaluate("[G.P.go, G.P.hits, G.P.fly, G.act]") == [False, 0, None, None]
    f = Finger(page)
    f.pull(-4, 4)  # hardly a pull: nothing flies
    f.send("touchEnd")
    assert page.evaluate("[G.P.fly, G.P.hits, G.act]") == [None, 0, None]
    f.pull(-66, -14)  # down into the mud: a miss costs nothing
    f.send("touchEnd")
    assert page.evaluate("() => { for (let k = 0; k < 120 && !G.act; k++) step(1 / 60); return !!G.act }")
    assert saved(page)["gagit"] == {"linko:muta": 1}
    f.pull(-50, 30)  # pulling in the middle of a gag does nothing
    f.send("touchEnd")
    assert page.evaluate("[!!G.act, G.P.fly, G.P.from]") == [True, None, None]
    assert page.evaluate("settle()") and page.evaluate("[G.P.hits, G.N.y]") == [0, 300]
    for shot in range(12):
        f.pull(*page.evaluate(AIM))
        f.send("touchEnd")
        assert page.evaluate("!!G.P.fly")
        page.evaluate("adv(1)")
        page.evaluate("settle()")
        if page.evaluate("G.i") != 7:
            break
    assert page.evaluate("G.i") == 8 and saved(page)["auki"] == 8
    assert shot < 6  # aimed shots do hit


@pytest.mark.parametrize("wait", [0.3, 1.4, 4.3])
def test_the_gull_does_not_jump_at_the_first_touch(game, wait):  # B2
    page = game(save={"nyt": 7, "auki": 7, "gagit": {}})
    open_scene(page, 7)
    page.evaluate("s => { adv(s); window.was = [G.P.gull.x, G.P.gull.y] }", wait)
    tap(page, 92, 270)
    assert page.evaluate("adv(1 / 60), G.P.go && Math.hypot(G.P.gull.x - was[0], G.P.gull.y - was[1])") < 8


def test_a_shot_past_the_gull_ends_in_the_washing(game):  # B2
    page = game(save={"nyt": 7, "auki": 7, "gagit": {}})
    open_scene(page, 7)
    page.evaluate("Object.assign(SHOT, { reach: -1000 }); 0")
    f = Finger(page)
    f.pull(-58, 38)
    f.send("touchEnd")
    page.evaluate("adv(1)")
    assert "linko:pyykki" in saved(page)["gagit"]
    assert page.evaluate("settle()") and page.evaluate("[G.i, G.P.hits, G.N.x, G.N.y, G.P.wide]") == [7, 0, 92, 300, 8]


def test_turning_the_phone_with_the_slingshot_pulled(game):  # B6
    page = game(save={"nyt": 7, "auki": 7, "gagit": {}})
    open_scene(page, 7)
    f = Finger(page)
    f.pull(-50, 30)
    assert page.evaluate("!!G.P.from")
    turn(page, {"width": 740, "height": 360})
    page.wait_for_function("view.w === 740 && view.h === 360")
    page.evaluate("adv(.5)")
    f.send("touchEnd")
    page.evaluate("adv(2)")
    assert page.evaluate("settle()") and page.evaluate("[G.i, G.P.from, G.P.fly, G.N.x, G.N.y]") == [7, None, None, 92, 300]
    f.pull(-50, 30)  # and the next pull works as before
    f.send("touchEnd")
    assert page.evaluate("!!G.P.fly")


@pytest.mark.parametrize("size", SIZES)
def test_the_bus_waits_and_can_be_won_by_tapping(game, size):  # B2
    page = game(size, {"nyt": 9, "auki": 9, "gagit": {}})
    open_scene(page, 9)
    page.evaluate("adv(20)")
    assert page.evaluate("[G.P.go, G.P.hits, G.P.road, G.P.up.kind, G.act]") == [False, 0, 0, "lokki", None]
    for _ in range(400):
        spot = page.evaluate("() => { for (let k = 0; k < 600; k++) { const u = G.P.up; if (G.i !== 9) return null; if (!G.act && !G.P.jump && u && !u.hit && u.kind === 'lokki' && u.t > .15) return SPOTS[u.i]; step(1 / 60); } }")
        if not spot:
            break
        hits = page.evaluate("G.P.hits")
        tap(page, *spot)
        page.evaluate("adv(.2)")
        assert page.evaluate("G.P.hits") == hits + 1
    assert page.evaluate("G.i") == 10 and saved(page)["auki"] == 10


@pytest.mark.parametrize("who", ["mummo", "koira"])
def test_the_wrong_passenger_plays_its_gag_and_the_ride_goes_on(game, who):  # B2
    page = game(save={"nyt": 9, "auki": 9, "gagit": {}})
    open_scene(page, 9)
    tap(page, 180, 196)
    page.evaluate("adv(.6)")
    page.evaluate("w => { G.P.up = { i: 2, kind: w, t: .2, life: 9, hit: 0 }; }", who)
    tap(page, 298, 196)
    page.evaluate("adv(.3)")
    assert "bussi:" + who in saved(page)["gagit"] and page.evaluate("!!G.act")
    tap(page, 180, 196)  # a tap in the middle of it does nothing
    assert page.evaluate("[!!G.act, G.P.jump]") == [True, None]
    assert page.evaluate("settle()") and page.evaluate("[G.i, G.P.hits, G.P.done]") == [9, 1, False]
    page.evaluate("adv(3)")
    assert page.evaluate("G.N.x") == 120


def test_a_reload_goes_on_from_the_same_scene(game):  # A7
    page = game(save={"nyt": 1, "auki": 1, "gagit": {"sohva:kasi": 1}})
    open_scene(page, 1)
    pick(page, "kissa")
    page.reload()
    assert page.locator("#pelaa").inner_text() == "Jatka"
    assert page.locator("#kohtaukset button").all_inner_texts()[:2] == ["1\n1/6", "2\n1/5"]
    page.locator("#pelaa").tap()
    assert page.evaluate("settle()") and page.evaluate("G.i") == 1


@pytest.mark.parametrize("i,name", [(0, "hamahakki"), (3, "hyytelo"), (5, "torvi"), (6, "hana"), (8, "roskis"), (10, "jauho"), (11, "viiri"), (12, "lapio"), (14, "kello"), (16, "tynnyri"), (17, "palmu"), (18, "pingviini"), (20, "kellopeli"), (22, "halko"), (23, "reppu"), (24, "kartio"), (26, "kulkija"), (28, "vipu"), (29, "soitin"), (30, "sammakko"), (32, "magneetti"), (34, "luuta"), (35, "hanta"), (36, "nuija"), (38, "pitka"), (40, "hylje"), (41, "soitin")])
def test_turning_the_phone_in_the_middle_of_a_gag(game, i, name):  # A8, B6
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
def test_a_broken_save_still_opens(game, raw):  # A10, B7
    page = game(raw=raw)
    page.locator("#pelaa").tap()
    page.evaluate("settle()")
    pick(page, "kasi")
    assert page.evaluate("settle()")


@pytest.mark.parametrize("i", [0, 6, 12, 14, 16, 18, 20, 22, 24, 26, 28, 30, 32, 34, 36, 38, 40])
def test_plays_without_sounds_and_storage(game, i):  # A10, B7
    page = game(save={"nyt": i, "auki": i, "gagit": {}}, no_sounds=True)
    page.evaluate("Storage.prototype.setItem = () => { throw new Error('full') }; 1")
    open_scene(page, i)
    for name in ORDER[i]:
        pick(page, name)
        page.evaluate("settle()")
    assert page.evaluate("G.i") == i + 1


def test_the_real_clock_runs_the_game(game):
    page = game(clock=True)
    page.locator("#pelaa").tap()
    page.wait_for_function("G.mode === 'peli' && !G.act", timeout=20000)
    pick(page, "kasi")
    page.wait_for_function("Object.keys(save.gagit).length === 1 && !G.act", timeout=20000)
    assert page.evaluate("heard.length") > 2


@pytest.mark.parametrize("c", [0, 1, 2, 3, 4, 5, 6])
def test_menu_fits_every_size(game, c):  # A9, B5, C5
    for size in SIZES:
        page = game(size, {"nyt": 6, "auki": 41, "gagit": {}})
        show_chapter(page, c)
        assert page.locator("#kohtaukset button:enabled").count() == 6
        assert page.locator("#kohtaukset button").first.inner_text().startswith(str(c * 6 + 1))
        assert page.locator("#lukunimi").inner_text() == ["1. Koti", "2. Ulkona", "3. Meri", "4. Talvi", "5. Avaruus", "6. Linna", "7. Tivoli"][c]
        assert [page.locator("#edellinen").is_disabled(), page.locator("#seuraava").is_disabled()] == [c == 0, c == 6]
        chip = page.locator("#pelaa, #luku > *, #kohtaukset button, .ylos p").evaluate_all("els => els.map(e => e.getBoundingClientRect()).map(r => [r.left, r.top, r.right, r.bottom])")
        for a in range(len(chip)):  # nothing covers anything else
            for b in chip[a + 1:]:
                assert chip[a][2] <= b[0] or b[2] <= chip[a][0] or chip[a][3] <= b[1] or b[3] <= chip[a][1]
        for b in page.locator("#pelaa, #luku button, #kohtaukset button").all():
            q = b.bounding_box()
            assert q["x"] >= 0 and q["y"] >= 0 and q["x"] + q["width"] <= size[0] and q["y"] + q["height"] <= size[1]
            assert q["width"] >= 44 and q["height"] >= 44


@pytest.mark.parametrize("size", SIZES)
def test_fishing_waits_and_can_be_won_by_tapping(game, size):  # C2, C3
    page = game(size, {"nyt": 13, "auki": 13, "gagit": {}})
    open_scene(page, 13)
    page.evaluate("adv(20)")
    assert page.evaluate("[G.P.go, G.P.hits, G.P.out, G.act]") == [False, 0, 0, None]
    # A player's eye: drop when the hook points at where the octopus will be, with nothing in the way.
    clear = """() => { for (let k = 0; k < 1800; k++) { const P = G.P; if (G.i !== 13) return null;
      if (!G.act && !P.out) { let ok = false; for (let l = FISH.rest, t = 0; l < 300; l += FISH.down / 60, t += 1 / 60) { const T = P.t + t, x = FISH.tip[0] + Math.sin(P.a) * l, y = FISH.tip[1] + Math.cos(P.a) * l;
          if (Math.hypot(x - 180 + Math.cos(T * .62) * 120, y - 258) < 40 || Math.abs(x - 180 - Math.cos(T * .5) * 150) < 54 && Math.abs(y - 292) < 30) break;
          if (Math.hypot(x - 170 - Math.sin(T * .9) * 120, y - 324) < 36) { ok = true; break; } } if (ok) return true; }
      step(1 / 60); } return false }"""
    tap(page, 180, 200)
    page.evaluate("adv(3)")
    assert page.evaluate("settle()") and page.evaluate("G.P.go")
    drops = 0
    while page.evaluate(clear):
        tap(page, 180, 200)
        drops += 1
        assert drops < 8
        page.evaluate("adv(1.5)")
        page.evaluate("settle()")
    assert page.evaluate("G.i") == 14 and saved(page)["auki"] == 14


@pytest.mark.parametrize("name", ["pallokala", "ankerias"])
def test_a_wrong_catch_plays_its_gag_and_the_fishing_goes_on(game, name):  # C2
    page = game(save={"nyt": 13, "auki": 13, "gagit": {}})
    open_scene(page, 13)
    # Wait with the hook up until the wanted fish is under it.
    page.evaluate("Object.assign(G.P, { go: true, t: %s }); G.P.sw = 0; adv(1 / 60); 0" % ("3.05" if name == "pallokala" else "2.4"))
    tap(page, 180, 200)
    assert page.evaluate("() => { for (let k = 0; k < 120 && !G.act; k++) step(1 / 60); return !!G.act }")
    assert saved(page)["gagit"] == {"onki:" + name: 1}
    tap(page, 180, 200)  # a tap in the middle of it drops nothing
    assert page.evaluate("settle()") and page.evaluate("[G.i, G.P.hits, G.P.out, G.P.l, G.N.y]") == [13, 0, 0, 34, 176]


@pytest.mark.parametrize("t", [1, 5, 9.5])
@pytest.mark.parametrize("name, hits", [("osuma", 0), ("osuma", 1), ("pallokala", 0), ("ankerias", 0)])
def test_nothing_jumps_when_a_fishing_gag_ends(game, name, hits, t):  # C2
    page = game(save={"nyt": 13, "auki": 13, "gagit": {}})
    open_scene(page, 13)
    # Steer the falling hook to the wanted one, through the others.
    page.evaluate("""([name, hits, t]) => { const P = G.P; Object.assign(P, { go: true, t, sw: 0.9, hits }); step(1 / 60); P.out = 1;
      const c = { osuma: P.octo, pallokala: P.puffer, ankerias: P.eel }[name], up = name === 'osuma' ? 48 : 0;
      for (const o of [P.octo, P.puffer, P.eel]) if (o !== c) Object.defineProperty(o, 'y', { configurable: true, get: () => 900, set() {} });
      for (let k = 0; k < 120 && !G.act; k++) { P.a = Math.atan2(c.x - FISH.tip[0], c.y - up - FISH.tip[1]); step(1 / 60); }
      for (const o of [P.octo, P.puffer, P.eel]) if (o !== c) { delete o.y; o.y = 0; } }""", [name, hits, t])
    assert saved(page)["gagit"] == {"onki:" + name: 1} and page.evaluate("!!G.act")
    jumps = page.evaluate("""() => { const at = () => { const P = G.P; return { octo: P.octo.x, puffer: P.puffer.x, eel: P.eel.x, mouse: G.M.x, hero: G.N.x, hook: P.a * 100 }; };
      let was; for (let k = 0; k < 3600 && G.act; k++) { was = at(); step(1 / 60); } step(1 / 60); const now = at(); return Object.fromEntries(Object.keys(was).map(k => [k, Math.abs(now[k] - was[k])])); }""")
    assert max(jumps.values()) < 8, jumps


def test_the_stuck_swordfish_is_tapped_where_it_is_drawn(game):  # C1
    page = game(save={"nyt": 14, "auki": 14, "gagit": {}})
    open_scene(page, 14)
    pick(page, "kello")
    assert page.evaluate("settle()")
    tap(page, 220, 152)  # the empty hull on the other side of the mast
    assert "hylky:miekkakala" not in saved(page)["gagit"]
    assert page.evaluate("settle()")
    tap(page, 88, 152)  # the drawn body; fixed numbers, because hot() is what was wrong
    assert saved(page)["gagit"].get("hylky:miekkakala") == 1


def test_a_missed_drop_comes_back_and_makes_the_next_easier(game):  # C2
    page = game(save={"nyt": 13, "auki": 13, "gagit": {}})
    open_scene(page, 13)
    page.evaluate("Object.assign(FISH, { reach: -1000 }); Object.assign(G.P, { go: true, sw: -1.4 }); adv(1 / 60); 0")
    tap(page, 180, 200)
    page.evaluate("G.sc.gag.pallokala = G.sc.gag.ankerias = function* () {}; adv(2.5)")
    assert page.evaluate("[G.P.out, G.P.hits, G.P.wide]") == [0, 0, 6]


@pytest.mark.parametrize("size", SIZES)
def test_the_dive_waits_and_can_be_won_by_holding(game, size):  # C2, C3
    page = game(size, {"nyt": 15, "auki": 15, "gagit": {}})
    open_scene(page, 15)
    page.evaluate("adv(20)")
    assert page.evaluate("[G.P.go, G.P.got, G.P.things.length, G.N.y, G.act]") == [False, 0, 0, 270, None]
    f, down = Finger(page), False
    # Rise while the nearest bubble ahead is higher than the hero, sink when it is lower.
    want = "() => { const t = G.P.things.filter(t => t.kind === 'kupla' && t.x > G.N.x - 20)[0]; return (t ? t.y : 220) < G.N.y - 46 + G.P.vy * .2 }"
    for _ in range(700):
        if page.evaluate("G.P.done || G.i !== 15"):
            break
        up = page.evaluate(want)
        if up != down:
            f.send("touchStart", 250, 250) if up else f.send("touchEnd")
            down = up
        page.evaluate("adv(.1)")
    assert page.evaluate("[G.P.done, G.P.got]") == [True, 8]
    if down:
        f.send("touchEnd")
    page.evaluate("settle()")
    assert page.evaluate("G.i") == 16 and saved(page)["auki"] == 16


@pytest.mark.parametrize("name", ["meduusa", "siili"])
def test_a_bump_in_the_dive_plays_its_gag_and_the_dive_goes_on(game, name):  # C2
    page = game(save={"nyt": 15, "auki": 15, "gagit": {}})
    open_scene(page, 15)
    tap(page, 250, 250)
    assert page.evaluate("[G.P.go, G.P.hold]") == [True, False]
    page.evaluate("k => { G.P.got = 3; G.P.things.push({ kind: k, x: G.N.x + 70, y: G.N.y - 30, y0: G.N.y - 30 }); adv(.4) }", name)
    assert saved(page)["gagit"] == {"sukellus:" + name: 1} and page.evaluate("!!G.act")
    assert page.evaluate("settle()") and page.evaluate("[G.i, G.P.got, G.P.done, G.P.bare, G.P.wig, G.N.y]") == [15, 3, False, False, None, 270]


@pytest.mark.parametrize("i", [13, 15, 19, 21, 25, 27, 31, 33, 37, 39])
def test_turning_the_phone_in_the_later_action_scenes(game, i):  # C6, D6, E6
    page = game(save={"nyt": i, "auki": i, "gagit": {}})
    open_scene(page, i)
    tap(page, 180, 200)
    page.evaluate("adv(.2)")
    turn(page, {"width": 740, "height": 360})
    page.wait_for_function("view.w === 740 && view.h === 360")
    page.evaluate("adv(5)")
    assert page.evaluate("settle()") and page.evaluate("[G.i, G.P.go]") == [i, True]
    tap(page, 180, 200)


@pytest.mark.parametrize("i,name", [(12, "rapu"), (14, "merihevonen"), (17, "eva"), (18, "avanto"), (20, "keitto"), (22, "pyyhe"), (23, "revontulet"), (24, "kaukoputki"), (26, "kraateri"), (28, "sade"), (29, "ikkuna"), (30, "pollo"), (32, "matto"), (34, "pata"), (35, "kuningas"), (36, "hattara"), (38, "toinen"), (40, "rengas"), (41, "ilotulite")])
def test_leaving_a_later_scene_in_the_middle_of_a_gag(game, i, name):  # C6, D6, E6
    page = game(save={"nyt": i, "auki": i, "gagit": {}})
    open_scene(page, i)
    pick(page, name)
    page.evaluate("adv(2)")
    page.locator("#valikkoon").tap()
    assert page.evaluate("[G.mode, G.act]") == ["valikko", None]
    open_scene(page, i)
    assert page.evaluate("[G.N.y, G.N.rot]") == [300, 0]
    pick(page, name)
    assert page.evaluate("settle()")


@pytest.mark.parametrize("size", SIZES)
def test_the_sledge_waits_and_can_be_won_by_dragging(game, size):  # D2, D3
    page = game(size, {"nyt": 19, "auki": 19, "gagit": {}})
    open_scene(page, 19)
    page.evaluate("adv(20)")
    assert page.evaluate("[G.P.go, G.P.got, G.P.things.length, G.P.road, G.act]") == [False, 0, 0, 0, None]
    f = Finger(page)
    f.send("touchStart", 180, 260)
    for _ in range(600):
        if page.evaluate("G.P.done || G.i !== 19"):
            break
        # A player's eye: steer at the next gate that is still ahead.
        f.send("touchMove", page.evaluate("() => { const t = G.P.things.find(t => t.kind === 'portti' && t.y > SLED.y + 8); return t ? t.x : G.N.x }"), 260)
        page.evaluate("adv(.1)")
    assert page.evaluate("[G.P.done, G.P.got]") == [True, 7]
    f.send("touchEnd")
    page.evaluate("settle()")
    assert page.evaluate("G.i") == 20 and saved(page)["auki"] == 20


def test_a_missed_gate_makes_the_next_ones_wider(game):  # D2
    page = game(save={"nyt": 19, "auki": 19, "gagit": {}})
    open_scene(page, 19)
    tap(page, 180, 260)
    page.evaluate("G.P.things.push({ kind: 'portti', x: 60, y: SLED.y + 30, w: 42 }); G.P.wait = 1; adv(.5)")
    assert page.evaluate("[G.P.got, G.P.missed, G.act]") == [0, 1, None]
    page.evaluate("adv(.6)")
    assert page.evaluate("G.P.things.at(-1).w") == 51


JUMP = """() => { const at = () => ({ hero: G.N.x, heroY: G.N.y, mouse: G.M.x, mouseY: G.M.y, rot: G.N.rot * 50, ...Object.fromEntries((G.P.things || []).map((t, i) => [t.kind + i, t.y])) });
  let was; for (let k = 0; k < 3600 && G.act; k++) { was = at(); step(1 / 60); } step(1 / 60); const now = at(); return Object.keys(now).filter(k => k in was).map(k => Math.abs(now[k] - was[k])); }"""


@pytest.mark.parametrize("x", [60, 180, 310])
@pytest.mark.parametrize("name", ["kuusi", "lumiukko"])
def test_a_crash_on_the_slope_plays_its_gag_and_nothing_jumps(game, name, x):  # D2
    page = game(save={"nyt": 19, "auki": 19, "gagit": {}})
    open_scene(page, 19)
    tap(page, 180, 260)
    page.evaluate("([k, x]) => { G.P.got = 3; G.N.x = x; G.P.things.push({ kind: 'portti', x: 180, y: view.B + 30, w: 42 }, { kind: k, x: x + 10, y: SLED.y + 60 }); adv(.5) }", [name, x])
    assert saved(page)["gagit"] == {"kelkka:" + name: 1} and page.evaluate("!!G.act")
    assert max(page.evaluate(JUMP)) < 8
    assert page.evaluate("[G.i, G.P.got, G.P.done, G.P.heap, G.P.cap, G.N.show]") == [19, 3, False, None, None, True]
    page.evaluate("adv(.3)")
    assert page.evaluate("G.act") is None  # the same tree is not hit twice


@pytest.mark.parametrize("size", SIZES)
def test_the_snowball_fight_waits_and_can_be_won_by_tapping(game, size):  # D2, D3
    page = game(size, {"nyt": 21, "auki": 21, "gagit": {}})
    open_scene(page, 21)
    page.evaluate("adv(20)")
    assert page.evaluate("[G.P.go, G.P.hits, G.P.up.i, G.P.up.kind, G.P.ball, G.act]") == [False, 0, 1, "jeti", None, None]
    tap(page, 180, 192)  # the drawn face; fixed numbers, so that the spot stays on the picture
    page.evaluate("adv(.5)")
    assert page.evaluate("G.P.hits") == 1
    for _ in range(100):
        spot = page.evaluate("() => { for (let k = 0; k < 900; k++) { const u = G.P.up; if (G.i !== 21) return null; if (!G.act && !G.P.ball && u && !u.hit && u.kind === 'jeti' && u.t > .3) return faceAt(u.i); step(1 / 60); } }")
        if not spot:
            break
        hits = page.evaluate("G.P.hits")
        tap(page, *spot)
        page.evaluate("adv(.4)")
        assert page.evaluate("G.P.hits") == hits + 1
    assert page.evaluate("G.i") == 22 and saved(page)["auki"] == 22


@pytest.mark.parametrize("i", [0, 2, 3, 4])
@pytest.mark.parametrize("who", ["pingviini", "lumiukko"])
def test_the_wrong_target_plays_its_gag_and_the_fight_goes_on(game, who, i):  # D2
    page = game(save={"nyt": 21, "auki": 21, "gagit": {}})
    open_scene(page, 21)
    tap(page, 180, 192)
    page.evaluate("adv(.5)")
    page.evaluate("([kind, i]) => { G.P.up = { i, kind, t: .3, life: 9, hit: 0 }; }", [who, i])
    tap(page, *([58, 192], None, [302, 192], [116, 142], [244, 142])[i])
    page.evaluate("adv(.5)")
    assert saved(page)["gagit"] == {"lumisota:" + who: 1} and page.evaluate("!!G.act")
    tap(page, 180, 192)  # a tap in the middle of it throws nothing
    assert page.evaluate("G.P.ball") is None
    assert max(page.evaluate(JUMP)) < 8
    assert page.evaluate("[G.i, G.P.hits, G.P.done, G.P.back]") == [21, 1, False, None]


def test_a_yeti_that_gets_away_throws_first_and_only_every_third_time(game):  # D2
    page = game(save={"nyt": 21, "auki": 21, "gagit": {}})
    open_scene(page, 21)
    seen = page.evaluate("""() => { const out = []; G.P.go = true;
      for (let n = 0; n < 4; n++) { G.P.up = { i: n, kind: 'jeti', t: 1, life: 1.1, hit: 0 }; for (let k = 0; k < 12; k++) step(1 / 60); out.push(!!G.act); settle(); } return out }""")
    assert seen == [True, False, False, True]
    assert saved(page)["gagit"] == {"lumisota:pallo": 1} and page.evaluate("[G.i, G.P.hits]") == [21, 0]


def test_the_last_hat_can_be_tapped_too(game):  # D1
    page = game(save={"nyt": 23, "auki": 23, "gagit": {}})
    open_scene(page, 23)
    for name in ORDER[23][:2]:
        pick(page, name)
        assert page.evaluate("settle()")
    tap(page, *page.evaluate("[G.P.cap.x, G.P.cap.y - 20]"))
    assert saved(page)["gagit"].get("tunturi:jeti") == 1


# One frame that moves a lot while the frames on both sides of it hardly do: a thing put somewhere in full view.
SNAP = """name => { playGag(name); const at = () => [G.N.x, G.N.y, G.M.x, G.M.y], shown = () => [G.N.show, G.N.show, G.M.show, G.M.show], was = [at()], seen = [shown()];
  for (let k = 0, i = G.i; k < 3600 && G.act && G.i === i && G.next === undefined; k++) { step(1 / 60); was.push(at()); seen.push(shown()); }
  const v = (k, q) => Math.abs((was[k + 1] || was[k])[q] - was[k][q]), out = [];
  for (let k = 1; k < was.length - 2; k++) for (let q = 0; q < 4; q++) if (seen[k][q] && seen[k + 1][q] && v(k, q) > 8 && v(k - 1, q) < v(k, q) / 2 && v(k + 1, q) < v(k, q) / 2) out.push([name, 'xyXY'[q], k, was[k][q], was[k + 1][q]]);
  return out; }"""


@pytest.mark.parametrize("size", [(360, 740), (740, 360)])
@pytest.mark.parametrize("i", [18, 20, 22, 23, 24, 26, 28, 29, 30, 32, 34, 35, 36, 38, 40, 41])
def test_nobody_snaps_to_a_place_in_a_later_gag(game, i, size):  # D1, E1, F1
    page = game(size, {"nyt": i, "auki": i, "gagit": {}})
    open_scene(page, i)
    snaps = []
    for step, name in enumerate(ORDER[i]):
        for gag in [g for g in JOKES[i].get(step, []) if g not in NOPE] + [name]:
            snaps += page.evaluate(SNAP, gag)
    assert snaps == []


@pytest.mark.parametrize("size", SIZES)
def test_the_flight_waits_and_can_be_won_by_dragging(game, size):  # E2, E3
    page = game(size, {"nyt": 25, "auki": 25, "gagit": {}})
    open_scene(page, 25)
    page.evaluate("adv(20)")
    assert page.evaluate("[G.P.go, G.P.got, G.P.things.length, G.act]") == [False, 0, 0, None]
    f = Finger(page)
    f.send("touchStart", 180, 312)
    # A player's eye: under the lowest crumb still ahead, at a height where the finger stays on the screen.
    aim = "() => { const t = G.P.things.find(t => t.kind === 'muru' && !t.ok); return [t ? t.x : G.P.r.x, 312] }"
    for _ in range(600):
        if page.evaluate("G.P.done || G.i !== 25"):
            break
        f.send("touchMove", *page.evaluate(aim))
        page.evaluate("adv(.1)")
    assert page.evaluate("[G.P.done, G.P.got]") == [True, 8]
    f.send("touchEnd")
    page.evaluate("settle()")
    assert page.evaluate("G.i") == 26 and saved(page)["auki"] == 26


# How far the rocket and its rider move in the frame where a gag ends.
ROCKET = """() => { const at = () => { const { r, h } = G.P; return [r.x, r.y, r.rot * 50, h.rot * 20]; };
  let was; for (let k = 0; k < 3600 && G.act; k++) { was = at(); step(1 / 60); } step(1 / 60); return Math.max(...at().map((v, i) => Math.abs(v - was[i]))); }"""


@pytest.mark.parametrize("x", [60, 180, 310])
@pytest.mark.parametrize("name", ["kivi", "satelliitti"])
def test_a_crash_in_space_plays_its_gag_and_nothing_jumps(game, name, x):  # E2
    page = game(save={"nyt": 25, "auki": 25, "gagit": {}})
    open_scene(page, 25)
    tap(page, 180, 312)
    page.evaluate("([k, x]) => { G.P.got = 3; G.P.r.x = x; G.P.things.push({ kind: k, x: x + 10, y: G.P.r.y - 60, r: 30, spin: 0, tilt: 0 }); adv(.5) }", [name, x])
    assert saved(page)["gagit"] == {"lento:" + name: 1} and page.evaluate("!!G.act")
    assert page.evaluate(ROCKET) < 8
    assert page.evaluate("[G.i, G.P.got, G.P.done, G.P.crash, G.P.dish, G.P.things.some(t => t.kind !== 'muru' && t.past)]") == [25, 3, False, None, None, False]


def test_a_missed_crumb_makes_the_next_easier(game):  # E2
    page = game(save={"nyt": 25, "auki": 25, "gagit": {}})
    open_scene(page, 25)
    tap(page, 180, 312)
    page.evaluate("G.P.wait = 9; G.P.things.push({ kind: 'muru', x: 40, y: view.B + 25 }); adv(.2)")
    assert page.evaluate("[G.P.missed, G.P.got, G.act]") == [1, 0, None]
    # 45 away: out of reach before the miss, within it now.
    page.evaluate("G.P.things.push({ kind: 'muru', x: G.P.r.x + 45, y: G.P.r.y - 20 }); adv(.3)")
    assert page.evaluate("G.P.got") == 1


def sing_turn(page):
    """Let the aliens sing; True when it is the player's turn, False when the scene is over."""
    return page.evaluate("() => { for (let k = 0; k < 1800; k++) { if (G.i !== 27 || G.P.done) return false; if (!G.act && G.P.turn && !G.P.pass) return true; step(1 / 60); } }")


@pytest.mark.parametrize("size", SIZES)
def test_the_choir_waits_and_can_be_won_by_tapping(game, size):  # E2, E3
    page = game(size, {"nyt": 27, "auki": 27, "gagit": {}})
    open_scene(page, 27)
    page.evaluate("adv(20)")
    assert page.evaluate("[G.P.go, G.P.tune, G.P.round, G.act]") == [False, [], 0, None]
    tap(page, 180, 300)
    # What the player sees: who lights up and rises while the aliens sing.
    seen = page.evaluate("""() => { const out = []; let was = -1; for (let k = 0; k < 900 && !G.P.turn; k++) { step(1 / 60); const i = G.P.all.findIndex(a => a.lit > .8 && a.y < CHOIR.y - 10 && a.mouth > .8); if (i >= 0 && i !== was) out.push(i); was = i; } return out }""")
    assert seen == page.evaluate("G.P.tune.slice(0, 2)")
    lengths = []
    while sing_turn(page):
        lengths.append(page.evaluate("G.P.round + 2"))
        for i in page.evaluate("G.P.tune.slice(0, G.P.round + 2)"):
            tap(page, [48, 136, 224, 312][i], 222)  # the drawn faces; fixed numbers, so that the spots stay on the pictures
            page.evaluate("adv(.2)")
    assert lengths == [2, 3, 4, 5]
    page.evaluate("settle()")
    assert page.evaluate("G.i") == 28 and saved(page)["auki"] == 28


def test_a_wrong_note_plays_a_gag_and_the_same_tune_again_slower(game):  # E2
    page = game(save={"nyt": 27, "auki": 27, "gagit": {}})
    open_scene(page, 27)
    tap(page, 180, 300)
    for name in ("puhallus", "nuotti"):
        assert sing_turn(page)
        tune, slow = page.evaluate("[G.P.tune, G.P.slow]")
        tap(page, [48, 136, 224, 312][(tune[0] + 1) % 4], 222)
        assert "kuoro:" + name in saved(page)["gagit"] and page.evaluate("!!G.act")
        tap(page, [48, 136, 224, 312][tune[0]], 222)  # a tap in the middle of it sings nothing
        assert page.evaluate("G.P.k") == 0
        assert max(page.evaluate(JUMP)) < 8
        assert page.evaluate("[G.i, G.P.tune, G.P.round, G.P.slow, G.P.drop, G.P.done]") == [27, tune, 0, slow + 1, None, False]


def test_the_choir_sings_again_when_nobody_answers(game):  # E2
    page = game(save={"nyt": 27, "auki": 27, "gagit": {}})
    open_scene(page, 27)
    tap(page, 180, 300)
    assert sing_turn(page)
    page.evaluate("adv(6.1)")
    assert page.evaluate("[G.P.turn, G.act]") == [False, None]
    assert sing_turn(page) and page.evaluate("[G.P.round, G.P.slow]") == [0, 0]


def test_the_music_box_is_played_only_once(game):  # E1
    page = game(save={"nyt": 29, "auki": 29, "gagit": {}})
    open_scene(page, 29)
    pick(page, "soitin")
    assert page.evaluate("settle()")
    assert "soitin" not in {h.get("id") for h in things(page)} and page.evaluate("G.sc.next(G.P)") == "kaukosaadin"


def test_the_thrown_remote_flies_smoothly(game):  # E1
    page = game(save={"nyt": 29, "auki": 29, "gagit": {}})
    open_scene(page, 29)
    path = page.evaluate("""() => { playGag('soitin'); const out = [];
      for (let k = 0; k < 3600 && G.act; k++) { step(1 / 60); const r = G.P.remote; if (r) out.push([r.x, r.y]); } return out; }""")
    assert path[-1][0] == 180 and path[-1][1] > path[0][1]
    assert max(abs(b[q] - a[q]) for a, b in zip(path, path[1:]) for q in (0, 1)) < 20


def test_the_bridge_goes_on_to_the_castle_and_the_ghost_has_the_bun(game):  # F4
    page = game(save={"nyt": 29, "auki": 29, "gagit": {}})
    open_scene(page, 29)
    for name in ORDER[29]:
        pick(page, name)
        page.evaluate("settle()")
    assert page.evaluate("[G.mode, G.i, G.sc.id, !!G.P.huge]") == ["peli", 30, "portti", False]
    assert (saved(page)["nyt"], saved(page)["auki"]) == (30, 30)


def test_the_castles_ending_goes_on_to_the_funfair(game):  # G3
    page = game(save={"nyt": 35, "auki": 35, "gagit": {}})
    open_scene(page, 35)
    for name in ORDER[35]:
        pick(page, name)
        page.evaluate("settle()")
    assert page.evaluate("[G.mode, G.i, G.sc.id]") == ["peli", 36, "tivoli"]
    assert (saved(page)["nyt"], saved(page)["auki"]) == (36, 36)


# Step until a crate let go now lands on the pile.
OVER = """k => { for (let q = 0; q < 1200; q++) { if (G.i !== 31 || G.P.done) return false; const P = G.P, c = P.pile.at(-1);
  if (!G.act && P.full && !P.fall && P.wait <= 0 && (k ? Math.abs(P.x - (c ? c.tx : STACK.x)) < 12 : Math.abs(P.x - (c ? c.tx : STACK.x)) > 75)) return true; step(1 / 60); } }"""
LANDS = "() => { const n = G.P.pile.length, m = G.P.missed; for (let k = 0; k < 180 && G.P.pile.length === n && G.P.missed === m; k++) step(1 / 60); return [G.P.pile.length, G.P.missed] }"


@pytest.mark.parametrize("size", SIZES)
def test_the_tower_waits_and_can_be_won_by_tapping(game, size):  # F2, F3
    page = game(size, {"nyt": 31, "auki": 31, "gagit": {}})
    open_scene(page, 31)
    page.evaluate("adv(20)")
    assert page.evaluate("[G.P.go, G.P.pile.length, G.P.x, G.act]") == [False, 0, 200, None]
    tap(page, 200, 220)
    assert page.evaluate("[G.P.go, G.P.fall]") == [True, None]  # the first touch only starts it
    for n in range(6):
        assert page.evaluate(OVER, True)
        assert page.evaluate("STACK.hook + 40 > view.T && STACK.floor < view.B")
        tap(page, 200, 220)
        assert page.evaluate(LANDS) == [n + 1, 0]
    page.evaluate("settle()")
    assert page.evaluate("G.i") == 32 and saved(page)["auki"] == 32


def test_a_crate_beside_the_tower_plays_a_gag_and_makes_the_next_easier(game):  # F2
    page = game(save={"nyt": 31, "auki": 31, "gagit": {}})
    open_scene(page, 31)
    tap(page, 200, 220)
    assert page.evaluate(OVER, True)
    tap(page, 200, 220)
    assert page.evaluate(LANDS) == [1, 0]
    for n, name in enumerate(("laatikko", "kummitus")):
        assert page.evaluate(OVER, False)
        tap(page, 200, 220)
        assert page.evaluate(LANDS) == [1, n + 1]
        assert "torni:" + name in saved(page)["gagit"] and page.evaluate("!!G.act")
        tap(page, 200, 220)  # a tap in the middle of it drops nothing
        assert max(page.evaluate(JUMP)) < 8
        assert page.evaluate("[G.i, G.P.pile.length, G.P.fall, G.P.done, G.N.y, G.N.bald]") == [31, 1, None, False, 382, 0]
    # 45 aside: beside the tower at first, on it after two misses.
    page.evaluate("adv(1); G.P.full = false; G.P.fall = { x: G.P.pile[0].tx + 45, y: 300, v: 60, rot: 0, k: 1 }; 1")
    assert page.evaluate(LANDS) == [2, 2]


@pytest.mark.parametrize("size", SIZES)
def test_the_dark_hall_waits_and_can_be_won_by_dragging(game, size):  # F2, F3
    page = game(size, {"nyt": 33, "auki": 33, "gagit": {}})
    open_scene(page, 33)
    page.evaluate("adv(20)")
    assert page.evaluate("[G.P.go, G.P.got, G.P.missed, G.act, G.P.who.filter(w => w === 'haamu').length]") == [False, 0, 0, None, 1]
    f = Finger(page)
    f.send("touchStart", 180, 358)
    for _ in range(400):
        # The light goes where the white eyes are, below the others' windows; the finger stays under it.
        at = page.evaluate("() => { if (G.i !== 33 || G.P.done) return null; const i = G.P.who.indexOf('haamu'); return i < 0 ? [180, 358] : [NOOKS[i][0], NOOKS[i][1] + 58] }")
        if not at:
            break
        if page.evaluate("G.act"):
            page.evaluate("settle()")
            f.send("touchEnd")
            f.send("touchStart", 180, 358)
            continue
        f.send("touchMove", *at)
        page.evaluate("adv(.1)")
    assert page.evaluate("G.P.done && G.P.got === 5 || G.i === 34")
    f.send("touchEnd")
    page.evaluate("settle()")
    assert page.evaluate("G.i") == 34 and saved(page)["auki"] == 34


@pytest.mark.parametrize("nook", [0, 1, 5])
@pytest.mark.parametrize("who", ["silmat", "luuranko"])
def test_the_wrong_eyes_play_their_gag_and_the_search_goes_on(game, who, nook):  # F2
    page = game(save={"nyt": 33, "auki": 33, "gagit": {}})
    open_scene(page, 33)
    f = Finger(page)
    f.send("touchStart", 180, 358)
    x, y = page.evaluate("([w, i]) => { G.P.got = 2; G.P.who = [null, null, null, null, null, null]; G.P.who[i] = w; return NOOKS[i] }", [who, nook])
    f.send("touchMove", x, y + 58)
    page.evaluate("adv(1.2)")
    assert saved(page)["gagit"] == {"pimea:" + who: 1} and page.evaluate("!!G.act")
    assert max(page.evaluate(JUMP)) < 8
    assert page.evaluate("[G.i, G.P.got, G.P.missed, G.P.done, G.P.big, G.P.bones, G.N.y]") == [33, 2, 1, False, None, None, 382]
    assert page.evaluate("G.P.who.filter(Boolean).length") == 3  # one pair of wrong eyes less than at first


@pytest.mark.parametrize("moves", [False, True])
@pytest.mark.parametrize("who", ["silmat", "luuranko"])
def test_a_finger_kept_down_through_a_joke_still_finds_the_ghost(game, who, moves):  # F2
    page = game(save={"nyt": 33, "auki": 33, "gagit": {}})
    open_scene(page, 33)
    f = Finger(page)
    f.send("touchStart", 180, 358)
    page.evaluate("w => { G.P.who = [w, null, null, null, null, null]; return 1 }", who)
    f.send("touchMove", 60, 174)
    page.evaluate("adv(1.2)")
    assert page.evaluate("[!!G.act, G.P.missed]") == [True, 1]
    if moves:  # the finger may also wander during the joke
        f.send("touchMove", 66, 180)
        page.wait_for_function("Math.abs(G.P.tx - 66) < 1")  # a move arrives with the browser's next frame
    page.evaluate("settle()")
    assert page.evaluate("[G.act, G.P.missed]") == [None, 1]
    # Not in the window the finger is already on: a move to the same place is no move.
    x, y = page.evaluate("() => { G.P.who = [null, null, null, null, null, 'haamu']; return NOOKS[5] }")
    f.send("touchMove", x, y + 58)
    page.wait_for_function("([x, y]) => Math.hypot(G.P.tx - x, G.P.ty - y) < 1", arg=[x, y])
    page.evaluate("adv(.8)")
    assert page.evaluate("G.P.got") == 1


def test_a_light_that_only_passes_by_or_is_let_go_finds_nobody(game):  # F2
    page = game(save={"nyt": 33, "auki": 33, "gagit": {}})
    open_scene(page, 33)
    f = Finger(page)
    f.send("touchStart", 180, 358)
    page.evaluate("G.P.who = ['luuranko', null, 'silmat', null, null, 'haamu']; 1")
    f.send("touchMove", 60, 174)
    page.evaluate("adv(.35)")
    f.send("touchEnd")
    page.evaluate("adv(3)")
    assert page.evaluate("[G.act, G.P.got, G.P.missed]") == [None, 0, 0]


def test_the_ghosts_eyes_look_different_in_the_dark(game):  # F2
    page = game(save={"nyt": 33, "auki": 33, "gagit": {}})
    open_scene(page, 33)
    page.evaluate("G.P.who = ['haamu', null, 'silmat', null, null, 'luuranko']; G.t = 1; draw(); 1")
    colours = """([x, y]) => { const c = document.getElementById('kuva'), k = c.width / view.w, d = c.getContext('2d').getImageData((view.ox + (x - 24) * view.s) * k, (view.oy + (y - 12) * view.s) * k, 48 * view.s * k, 24 * view.s * k).data;
      let white = 0, yellow = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 230 && d[i + 1] > 180) d[i + 2] > 200 ? white++ : yellow++; return [white > 60, yellow > 40]; }"""
    assert [page.evaluate(colours, at) for at in ([60, 116], [300, 116], [300, 226])] == [[True, False], [False, True], [False, True]]


# Step until the cups stand still and wait for a pick; false when the scene is over.
PICKS = "() => { for (let k = 0; k < 1800; k++) { if (G.i !== 37 || G.P.done) return false; if (!G.act && G.P.phase === 'valitse') return true; step(1 / 60); } }"
CUP = "right => { const c = G.P.cups.find(c => (c.i === G.P.in) === right); return [c.x, 200] }"


@pytest.mark.parametrize("size", SIZES)
def test_the_cups_wait_and_can_be_won_by_tapping(game, size):  # G2, G3
    page = game(size, {"nyt": 37, "auki": 37, "gagit": {}})
    open_scene(page, 37)
    page.evaluate("adv(20)")
    assert page.evaluate("[G.P.go, G.P.phase, G.P.got, G.act, G.P.cups[1].y < -60]") == [False, "nayta", 0, None, True]  # the bun is on show
    tap(page, 180, 200)  # the first touch only starts the game
    assert page.evaluate("[G.P.go, G.P.pick, G.P.phase]") == [True, None, "nayta"]
    page.evaluate("adv(1.5)")
    assert page.evaluate("G.P.phase") == "sekoita"
    tap(page, 180, 200)  # a tap while the cups move picks nothing
    assert page.evaluate("[G.P.pick, G.P.phase]") == [None, "sekoita"]
    for got in range(3):
        assert page.evaluate(PICKS)
        assert page.evaluate("G.P.cups.map(c => c.x).sort((a, b) => a - b)") == [76, 180, 284]
        assert page.evaluate("G.P.cups.every(c => c.y === 0)")  # nothing shows where it is
        tap(page, *page.evaluate(CUP, True))
        page.evaluate("adv(1.05)")
        assert page.evaluate("[G.P.got, G.P.missed]") == [got + 1, 0]
    page.evaluate("settle()")
    page.evaluate("adv(1); settle()")
    assert page.evaluate("G.i") == 38 and saved(page)["auki"] == 38


@pytest.mark.parametrize("size", [(360, 740), (740, 360)])
def test_a_cup_never_jumps_up_or_down(game, size):  # G2
    page = game(size, {"nyt": 37, "auki": 37, "gagit": {}})
    open_scene(page, 37)
    tap(page, 180, 200)
    # Picks right three times, one frame at a time; the lift itself moves about 6 a frame.
    got, worst = page.evaluate("""() => { let worst = 0; for (let k = 0; k < 3600 && !G.P.done; k++) { if (!G.act && G.P.phase === 'valitse') { const c = G.P.cups.find(c => c.i === G.P.in); cups.press(G.P, G.N, c.x, 200); }
      const was = G.P.cups.map(c => c.y); step(1 / 60); G.P.cups.forEach((c, i) => { worst = Math.max(worst, Math.abs(c.y - was[i])); }); } return [G.P.got, worst]; }""")
    assert got == 3 and worst < 10


@pytest.mark.parametrize("size", [(360, 740), (740, 360)])
@pytest.mark.parametrize("i, gag", [(37, "kuppi"), (39, "perilla")])
def test_nobody_snaps_to_a_place_when_a_minigame_is_won(game, i, gag, size):  # G1, G2
    page = game(size, {"nyt": i, "auki": i, "gagit": {}})
    open_scene(page, i)
    if gag == "kuppi":
        page.evaluate("G.P.pick = G.P.cups[1]; G.P.go = true; 0")
    assert page.evaluate(SNAP, gag) == []


def test_a_wrong_cup_plays_a_gag_and_makes_the_next_easier(game):  # G2
    page = game(save={"nyt": 37, "auki": 37, "gagit": {}})
    open_scene(page, 37)
    page.evaluate("window.swaps = () => { for (let k = 0; k < 300 && G.P.phase !== 'sekoita'; k++) step(1 / 60); return [G.P.left, cupDur(G.P)] }; 0")
    tap(page, 180, 200)
    was = page.evaluate("swaps()")
    for n, name in enumerate(("kakku", "sukka")):
        assert page.evaluate(PICKS)
        tap(page, *page.evaluate(CUP, False))
        page.evaluate("adv(.5)")
        assert "kupit:" + name in saved(page)["gagit"] and page.evaluate("!!G.act")
        tap(page, 76, 200)  # a tap in the middle of it picks nothing
        assert max(page.evaluate(JUMP)) < 8
        assert page.evaluate("[G.i, G.P.got, G.P.missed, G.P.done, G.P.pick, G.P.pie, G.P.sock, G.N.y, G.N.x]") == [37, 0, n + 1, False, None, None, None, 388, 60]
        now = page.evaluate("swaps()")
        assert now[0] < was[0] and now[1] > was[1]  # fewer and slower
        was = now


# Step until he leans enough to be seen; the side to push, or null when he is over.
LEANS = "() => { for (let k = 0; k < 1800; k++) { if (G.i !== 39 || G.P.done) return null; if (!G.act && Math.abs(G.P.a) > .12) return G.P.a > 0 ? 80 : 280; step(1 / 60); } }"


@pytest.mark.parametrize("size", SIZES)
def test_the_tightrope_waits_and_can_be_won_by_tapping(game, size):  # G2, G3
    page = game(size, {"nyt": 39, "auki": 39, "gagit": {}})
    open_scene(page, 39)
    page.evaluate("adv(20)")
    assert page.evaluate("[G.P.go, G.P.a, G.P.d, G.P.missed, G.act]") == [False, 0, 0, 0, None]
    tap(page, 280, 250)
    for _ in range(120):
        x = page.evaluate(LEANS)
        if not x:
            break
        tap(page, x, 250)
        page.evaluate("adv(.35)")  # as fast as a calm finger taps
    assert page.evaluate("G.P.done ? G.P.missed : 0") <= 2
    page.evaluate("settle()")
    assert page.evaluate("G.i") == 40 and saved(page)["auki"] == 40


def test_a_fall_from_the_rope_plays_a_gag_and_makes_it_easier(game):  # G2
    page = game(save={"nyt": 39, "auki": 39, "gagit": {}})
    open_scene(page, 39)
    tap(page, 280, 250)
    for n, name in enumerate(("verkko", "norsu")):
        page.evaluate("s => { G.P.d = 6; G.P.a = s * .84; G.P.v = s; adv(.1) }", 1 - 2 * n)
        assert "nuora:" + name in saved(page)["gagit"] and page.evaluate("!!G.act")
        tap(page, 80, 250)  # a tap in the middle of it pushes nobody
        assert max(page.evaluate(JUMP)) < 8
        got = page.evaluate("[G.i, Math.floor(G.P.d), G.P.missed, G.P.done, G.P.ele, G.N.x, G.N.y, G.P.side]")
        assert got == [39, 6, n + 1, False, None, 180, 212, 0]  # the way already walked is kept
    fall = """missed => { Object.assign(G.P, { a: .3, v: 0, t: 0, missed }); let k = 0; for (; k < 600 && !G.act; k++) step(1 / 60); const was = k; G.act = null; G.P.ele = null; return was }"""
    assert page.evaluate(fall, 4) > page.evaluate(fall, 0)


def test_a_rope_nobody_steers_still_comes_to_its_end(game):  # G2
    page = game(save={"nyt": 39, "auki": 39, "gagit": {}})
    open_scene(page, 39)
    tap(page, 280, 250)
    page.evaluate("() => { for (let k = 0; k < 60 * 180 && G.i === 39; k++) step(1 / 60); settle() }")
    assert page.evaluate("G.i") == 40


@pytest.mark.parametrize("x, other", [(80, 280), (280, 80)])
def test_a_finger_kept_down_through_a_fall_still_steers(game, x, other):  # G2
    page = game(save={"nyt": 39, "auki": 39, "gagit": {}})
    open_scene(page, 39)
    f = Finger(page)
    f.send("touchStart", x, 250)
    side = -1 if x < 180 else 1
    page.evaluate("() => { for (let k = 0; k < 600 && !G.act; k++) step(1 / 60); }")
    assert page.evaluate("G.P.missed") == 1
    page.evaluate("settle()")
    assert page.evaluate("[G.P.down, G.P.side]") == [True, 0]  # it does not push him straight off again
    f.send("touchMove", other, 250)
    page.wait_for_function("G.P.side !== 0")
    assert page.evaluate("G.P.side") == -side
    f.send("touchEnd")
    page.wait_for_function("G.P.side === 0")
    f.send("touchStart", x, 250)
    page.wait_for_function("G.P.side !== 0")
    assert page.evaluate("G.P.side") == side
    f.send("touchEnd")
