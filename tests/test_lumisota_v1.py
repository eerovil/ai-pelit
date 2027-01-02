"""Lumisota v1 (#1183): a small classic RTS in the snow: gather, build, train and take the neighbours' fort.

Eero's choices: gather, build, train, destroy the enemy base; a snow war; the computer first, three levels.
R1..., C1..., S1 and F1 are the cases of "Plan and acceptance v1" on the issue."""

import json

import pytest

from conftest import ROOT, turn

URL = "games/lumisota/v1/"
KEY = "ai-pelit:lumisota:"
CALM = "mind.next = 1e9; taught = 9; 0"   # the computer does nothing, and no lesson covers a message
RUN = "s => { for (let i = 0; i < Math.round(s * 60) && phase === 'play'; i++) pass(1 / 60); buttons(); draw(0, 0); }"
READY = """(side, kinds) => { for (const [i, k] of kinds.entries()) { S.sides[side].snow += HOUSES[k].cost; build(S, side, i, k); }
  for (const h of S.houses) if (h.left) { h.left = 0; h.hp = h.max; } }"""


def open_game(site, context, size=None, saves=None, begin=True):
    site.build(ROOT / "games")
    page = context.new_page()
    page.errors = []
    page.on("pageerror", lambda e: page.errors.append(str(e)))
    if size:
        page.set_viewport_size({"width": size[0], "height": size[1]})
    page.goto(site.url + URL)
    for k, v in (saves or {}).items():
        page.evaluate("([k, v]) => localStorage.setItem(k, v)", [KEY + k, v])
    if saves:
        page.reload()
    page.evaluate("document.documentElement.requestFullscreen = null; requestAnimationFrame = () => 0; 0")
    page.wait_for_timeout(50)   # only the test moves the clock from here
    if begin:
        page.click("#aloita")
        page.evaluate(CALM)
    return page


def at(page, x, y, z=0):
    p = page.evaluate("([x, y, z]) => look.to(x, y, z)", [x, y, z])
    return p["x"], p["y"]


def tap(page, x, y, z=0):
    page.touchscreen.tap(*at(page, x, y, z))


def circle(page, x0, y0, x1, y1):
    """A box drawn round a part of the field with one finger."""
    points = [at(page, x, y) for x, y in [(x0, y0), (x1, y0), (x1, y1), (x0, y1), (x0, y0)]]
    page.mouse.move(*points[0])
    page.mouse.down()
    for p in points[1:]:
        page.mouse.move(*p, steps=4)
    page.mouse.up()


def troops(page, kinds="['heittaja', 'kilpi', 'pulkkailija']", y=20):
    return page.evaluate(f"{kinds}.map((k, i) => addKid(S, 0, k, 8 + i * 2, {y}).id)")


def test_collectors_work_by_themselves_and_move_on_from_an_empty_pile(site, context):   # R1
    page = open_game(site, context)
    page.evaluate("for (const p of S.piles.slice(0, 2)) p.left = 16; 0")
    page.evaluate(RUN, 40)
    assert page.evaluate("S.sides[0].gathered") >= 100 + 32
    assert page.evaluate("S.kids.filter(u => !u.side).every(u => u.pile && S.piles.indexOf(u.pile) >= 4)")   # the middle ones


def test_a_first_war_by_touch_alone(site, context):   # R2, C1: build, train, circle, send, attack
    page = open_game(site, context)
    tap(page, 3.6, 28.4)
    page.click("#talot button:has-text('Pallopaja')")
    assert page.evaluate("[S.houses.at(-1).kind, Math.floor(S.sides[0].snow)]") == ["paja", 50]
    page.evaluate(RUN, 11)
    page.click("#napit button:has-text('Heittäjä')")
    page.evaluate(RUN, 12)
    circle(page, 5, 18, 15, 26)
    picked = page.evaluate("S.kids.filter(u => chosen.has(u.id)).map(u => u.kind)")
    assert picked == ["heittaja"]   # no collectors, though some walk there
    tap(page, 10, 12)
    page.evaluate(RUN, 7)
    assert page.evaluate("S.kids.find(u => chosen.has(u.id)).y") < 14
    page.evaluate("addKid(S, 1, 'keraaja', 12, 9).pile = null; S.kids.at(-1).id")
    foe = page.evaluate("S.kids.at(-1).id")
    tap(page, *page.evaluate("[S.kids.at(-1).x, S.kids.at(-1).y]"), 0.6)
    assert page.evaluate("S.kids.find(u => chosen.has(u.id)).order.target") == foe
    assert page.errors == []


def test_a_refusal_costs_nothing_and_says_why(site, context):   # R2, R3
    page = open_game(site, context)
    text = lambda: page.locator("#viesti span").inner_text() if page.locator("#viesti").is_visible() else page.evaluate("$('viesti').textContent")
    page.click("#napit button:has-text('Kilpi')")
    assert "pallopaja" in text()
    page.click("#napit button:has-text('Pulkka')")
    assert "pulkkamäki" in text()
    assert page.evaluate("S.sides[0].snow") == 100
    page.evaluate("S.sides[0].snow = 10; 0")
    tap(page, 3.6, 28.4)
    page.click("#talot button:has-text('Lumiukko')")
    assert "liian vähän" in text()
    assert page.evaluate("[S.houses.length, S.sides[0].snow]") == [2, 10]
    page.click("#talot button:has-text('Sulje')")
    page.evaluate(f"({READY})(0, ['paja']); S.sides[0].snow = 999; 0")
    page.evaluate("for (let i = 0; i < 10; i++) addKid(S, 0, 'kilpi', 5 + i, 24); 0")
    page.click("#napit button:has-text('Heittäjä')")
    assert "kaakaokoju" in text()
    assert page.evaluate("[S.sides[0].snow, train(S, 0, 'keraaja')]") == [999, ""]   # collectors have a limit of their own


def test_each_troop_beats_its_prey_at_equal_cost(site, context):   # R4
    page = open_game(site, context)
    won = page.evaluate("""() => TROOPS.flatMap(a => [0, 1].map(side => {
      const W = newWar(5 + side); W.kids = []; const b = KIDS[a].beats;
      for (const [s, k] of [[side, a], [1 - side, b]]) for (let i = 0; i < Math.round(360 / KIDS[k].cost); i++) addKid(W, s, k, 6 + i % 8, s ? 11 : 21);
      for (const s of [0, 1]) send(W, s, W.kids.map(u => u.id), 10, s ? 20 : 12);
      const left = k => W.kids.filter(u => u.kind === k).length;
      while (left(a) && left(b) && W.t < 120) step(W, 1 / 30);
      return left(a) > 0 && left(b) === 0;
    }))""")
    assert won == [True] * 6


def test_backwards_runs_and_forwards_fights(site, context):   # R5
    page = open_game(site, context)
    ys = page.evaluate("""() => [26, 8].map(y => { const W = newWar(3); W.kids = [];
      const u = addKid(W, 0, 'kilpi', 6, 15), f = addKid(W, 1, 'kilpi', 6, 13.5); send(W, 0, [u.id], 6, y);
      for (let i = 0; i < 90; i++) step(W, 1 / 30); return [u.y, f.hp < f.max]; })""")
    assert ys[0][0] > 19 and ys[0][1] is False
    assert ys[1][0] > 13 and ys[1][1] is True


@pytest.mark.parametrize("hp, t, winner, why", [
    ([0, 50], 100, 1, "linna"), ([50, 0], 100, 0, "linna"), ([0, 0], 100, -1, "linna"),
    ([900, 800], 480, 0, "ruoka"), ([800, 900], 480, 1, "ruoka"), ([900, 900], 480, -1, "ruoka"), ([0, 900], 480, 1, "linna")])
def test_how_a_war_ends(site, context, hp, t, winner, why):   # R6: both forts in one step, and dinner at the very same step
    page = open_game(site, context)
    page.evaluate("([hp, t]) => { S.t = t - STEP; for (const h of S.houses) { const left = hp[h.side]; h.hp = left || 1; h.hurt = left ? 0 : 5; } pass(STEP); }", [hp, t])
    assert page.evaluate("[S.over.winner, S.over.why, phase]") == [winner, why, "end"]
    assert page.locator("#uudestaan").is_visible()


@pytest.mark.parametrize("level", ["helppo", "normaali", "vaikea"])
def test_doing_nothing_loses(site, context, level):   # R7
    page = open_game(site, context)
    ends = page.evaluate("""level => [1, 2, 3].map(seed => { const W = newWar(seed * 991), M = newMind(level);
      while (!W.over) { think(W, M, 1); step(W, 1 / 20); W.events.length = 0; } return W.over.winner; })""", level)
    assert ends == [1, 1, 1]


def test_a_second_finger_a_cancel_and_a_turn_order_nothing(site, context):   # C2
    page = open_game(site, context)
    troops(page)
    cdp = context.new_cdp_session(page)
    def touch(kind, *points):
        cdp.send("Input.dispatchTouchEvent", {"type": kind, "touchPoints": [{"x": x, "y": y, "id": i} for i, (x, y) in points]})
    a, b, c = at(page, 6, 17), at(page, 14, 17), at(page, 10, 24)
    touch("touchStart", (1, a)); touch("touchMove", (1, b)); touch("touchStart", (1, b), (2, c)); touch("touchEnd")
    assert page.evaluate("[chosen.size, finger]") == [0, None]
    touch("touchStart", (1, a)); touch("touchMove", (1, b)); touch("touchCancel")
    assert page.evaluate("[chosen.size, finger]") == [0, None]
    page.evaluate("for (const u of mine()) chosen.add(u.id); 0")
    before = page.evaluate("[S.t, S.kids.length, chosen.size]")
    turn(page, {"width": 740, "height": 360})
    page.evaluate("layout()")
    assert page.evaluate("[S.t, S.kids.length, chosen.size]") == before
    assert page.evaluate("view.turn && S.kids.every(u => !u.order)")
    tap(page, 12, 14)   # a tap still lands where the finger is
    to = page.evaluate("S.kids.find(u => chosen.has(u.id)).order")
    assert abs(to["x"] - 12) < 1.5 and abs(to["y"] - 14) < 1.5


@pytest.mark.parametrize("size", [(360, 640), (360, 740), (390, 844), (740, 360), (640, 360), (1280, 720)])
def test_everything_fits_every_screen(site, context, size):   # C3
    page = open_game(site, context, size, begin=False)
    w, h = size
    def inside(selector):
        for el in page.locator(selector).all():
            b = el.bounding_box()
            assert b["x"] >= 0 and b["y"] >= 0 and b["x"] + b["width"] <= w + 0.5 and b["y"] + b["height"] <= h + 0.5, (selector, b)
            assert el.evaluate("e => e.scrollWidth <= e.clientWidth + 1"), selector
    inside("#menu button"), inside("#menu .kortti")
    page.click("#aloita")
    page.evaluate(CALM)
    page.evaluate("S.sides[0].snow = 1234; buttons()")
    inside("#napit button"), inside("#tiedot span")
    buttons = page.locator("#palkki button:visible").first.bounding_box()
    for side in (0, 1):   # nothing one has to tap is under the buttons
        for x, y in page.evaluate("s => S.sides[s].plots.map(p => [p.x, p.y])", side):
            px, py = at(page, x, y)
            assert 0 < px < w and 0 < py < h
            assert page.evaluate("([x, y]) => document.elementFromPoint(x, y).id", [px, py]) == "c", (x, y)
    tap(page, 3.6, 28.4)
    inside("#talot button")
    page.evaluate("S.over = { winner: 0, why: 'ruoka', t: 480 }; finish()")
    inside("#loppu .kortti")
    assert buttons and page.errors == []


def test_wins_are_saved_at_once_and_a_broken_save_is_no_harm(site, context):   # S1
    page = open_game(site, context)
    end = "t => { S.over = { winner: 0, why: 'linna', t }; finish(); }"
    page.evaluate(end, 300.4)
    assert json.loads(page.evaluate("k => localStorage.getItem(k)", KEY + "ajat")) == {"helppo": 300}
    page.click("#uudestaan")
    page.evaluate(end, 350)
    page.reload()
    assert "5:00" in page.locator("#tasot button").first.inner_text()
    page = open_game(site, context, saves={"ajat": "{oops", "taso": '"constructor"', "opastus": "null"})
    assert page.evaluate("[level, phase]") == ["helppo", "play"] and page.errors == []


def test_the_second_war_starts_clean(site, context):
    page = open_game(site, context)
    troops(page)
    page.evaluate("for (const u of mine()) chosen.add(u.id); S.over = { winner: 1, why: 'linna', t: 9 }; finish()")
    page.click("#uudestaan")
    assert page.evaluate("[S.t, S.kids.length, S.houses.length, chosen.size, phase]") == [0, 8, 2, 0, "play"]
