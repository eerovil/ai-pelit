"""Lumisota v1 (#1183): a small classic RTS in the snow: gather, build, train and take the neighbours' fort.

Eero's choices: gather, build, train, destroy the enemy base; a snow war; the computer first, three levels; drawn flat;
a larger map, houses placed freely, the collected snow in sight, fog of war.
R1..., C1..., S1, F1 and M1... are the cases of the acceptance comments on the issue."""

import json

import pytest

from conftest import ROOT, turn

URL = "games/lumisota/v1/"
KEY = "ai-pelit:lumisota:"
CALM = "mind.next = 1e9; taught = 9; 0"   # the computer does nothing, and no lesson covers a message
RUN = "s => { for (let i = 0; i < Math.round(s * 60) && phase === 'play'; i++) pass(1 / 60); buttons(); draw(0, 0); }"
HOUSE = "([side, kind, x, y]) => addHouse(S, side, kind, x, y, true).id"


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
    p = page.evaluate("([x, y, z]) => to(x, y, z)", [x, y, z])
    return p["x"], p["y"]


def tap(page, x, y, z=0):
    page.touchscreen.tap(*at(page, x, y, z))


def circle(page, x0, y0, x1, y1):
    """A box drawn round a part of the field with one finger, held still for a moment first."""
    points = [at(page, x, y) for x, y in [(x0, y0), (x1, y0), (x1, y1), (x0, y1), (x0, y0)]]
    page.mouse.move(*points[0])
    page.mouse.down()
    page.wait_for_timeout(400)
    for p in points[1:]:
        page.mouse.move(*p, steps=4)
    page.mouse.up()


def troops(page, kinds="['heittaja', 'kilpi', 'pulkkailija']", y=38):
    return page.evaluate(f"{kinds}.map((k, i) => addKid(S, 0, k, 13 + i * 2, {y}).id)")


def test_collectors_work_by_themselves_and_move_on_from_an_empty_pile(site, context):   # R1
    page = open_game(site, context)
    page.evaluate("for (const p of S.piles.slice(0, 3)) p.left = 16; 0")
    page.evaluate(RUN, 60)
    assert page.evaluate("S.sides[0].gathered") >= 100 + 32
    assert page.evaluate("S.piles.slice(3).some(p => p.left < p.full - 15)")   # they went on to the next ones


def test_a_first_war_by_touch_alone(site, context):   # R2, C1: build, train, circle, send, attack
    page = open_game(site, context)
    page.click("#napit button:has-text('Rakenna')")
    page.click("#talot button:has-text('Pallopaja')")
    tap(page, 15, 39.5)
    assert page.evaluate("[S.houses.at(-1).kind, Math.floor(S.sides[0].snow)]") == ["paja", 50]
    page.evaluate(RUN, 11)
    page.click("#napit button:has-text('Heittäjä')")
    page.evaluate(RUN, 12)
    circle(page, 9, 34, 22, 42)
    picked = page.evaluate("S.kids.filter(u => chosen.has(u.id)).map(u => u.kind)")
    assert picked == ["heittaja"]   # no collectors, though some walk there
    tap(page, 15, 33)
    page.evaluate(RUN, 5)
    assert page.evaluate("S.kids.find(u => chosen.has(u.id)).y") < 34
    page.evaluate("addKid(S, 1, 'kilpi', 16, 31); lookAround(S)")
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
    page.click("#napit button:has-text('Rakenna')")
    page.click("#talot button:has-text('Lumiukko')")
    assert "liian vähän" in text()
    assert page.evaluate("[S.houses.length, S.sides[0].snow]") == [2, 10]
    page.click("#napit button:has-text('Sulje')")
    page.evaluate(HOUSE, [0, 'paja', 15, 39])
    page.evaluate("S.sides[0].snow = 999; 0")
    page.evaluate("for (let i = 0; i < 10; i++) addKid(S, 0, 'kilpi', 5 + i, 24); 0")
    page.click("#napit button:has-text('Heittäjä')")
    assert "kaakaokoju" in text()
    assert page.evaluate("[S.sides[0].snow, train(S, 0, 'keraaja')]") == [999, ""]   # collectors have a limit of their own


def test_each_troop_beats_its_prey_at_equal_cost(site, context):   # R4
    page = open_game(site, context)
    won = page.evaluate("""() => TROOPS.flatMap(a => [0, 1].map(side => {
      const W = newWar(5 + side); W.kids = []; const b = KIDS[a].beats;
      for (const [s, k] of [[side, a], [1 - side, b]]) for (let i = 0; i < Math.round(360 / KIDS[k].cost); i++) addKid(W, s, k, 6 + i % 8, s ? 20 : 30);
      for (const s of [0, 1]) send(W, s, W.kids.map(u => u.id), 10, s ? 29 : 21);
      const left = k => W.kids.filter(u => u.kind === k).length;
      while (left(a) && left(b) && W.t < 120) step(W, 1 / 30);
      return left(a) > 0 && left(b) === 0;
    }))""")
    assert won == [True] * 6


def test_backwards_runs_and_forwards_fights(site, context):   # R5
    page = open_game(site, context)
    ys = page.evaluate("""() => [46, 28].map(y => { const W = newWar(3); W.kids = [];
      const u = addKid(W, 0, 'kilpi', 6, 35), f = addKid(W, 1, 'kilpi', 6, 33.5); send(W, 0, [u.id], 6, y);
      for (let i = 0; i < 90; i++) step(W, 1 / 30); return [u.y, f.hp < f.max]; })""")
    assert ys[0][0] > 39 and ys[0][1] is False
    assert ys[1][0] > 33 and ys[1][1] is True


@pytest.mark.parametrize("hp, t, winner, why", [
    ([0, 50], 100, 1, "linna"), ([50, 0], 100, 0, "linna"), ([0, 0], 100, -1, "linna"),
    ([900, 800], 540, 0, "ruoka"), ([800, 900], 540, 1, "ruoka"), ([900, 900], 540, -1, "ruoka"), ([0, 900], 540, 1, "linna")])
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


def touches(page):
    cdp = page.context.new_cdp_session(page)
    return lambda kind, *points: cdp.send("Input.dispatchTouchEvent", {"type": kind, "touchPoints": [{"x": x, "y": y, "id": i} for i, (x, y) in points]})


def test_a_second_finger_moves_the_map_and_orders_nothing(site, context):   # C2, M1
    page = open_game(site, context)
    troops(page)
    touch = touches(page)
    a, b, c = at(page, 11, 35), at(page, 19, 35), at(page, 15, 41)
    touch("touchStart", (1, a)), touch("touchMove", (1, b)), touch("touchStart", (1, b), (2, c))
    before = page.evaluate("[view.y, view.s]")
    touch("touchMove", (1, (b[0], b[1] + 60)), (2, (c[0], c[1] + 60)))
    page.wait_for_function("y => view.y < y - 2", arg=before[0], polling=30)
    assert page.evaluate("view.s") == pytest.approx(before[1])   # both fingers down the screen: the map follows them
    touch("touchMove", (1, (b[0], b[1] + 20)), (2, (c[0], c[1] + 100)))
    page.wait_for_function("s => view.s > s * 1.2", arg=before[1], polling=30)   # fingers apart: nearer
    touch("touchEnd")
    assert page.evaluate("[chosen.size, finger, fingers.size]") == [0, None, 0]
    touch("touchStart", (1, a)), touch("touchMove", (1, b)), touch("touchCancel")
    assert page.evaluate("[chosen.size, finger, S.kids.some(u => u.order)]") == [0, None, False]


def test_one_finger_moves_the_map(site, context):   # M1, Eero: "1 sormi pitää liikuttaa ruutua"
    page = open_game(site, context)
    troops(page)
    page.evaluate("for (const u of mine()) chosen.add(u.id); 0")
    touch = touches(page)
    a = at(page, 15, 36)
    under = lambda x, y: page.evaluate("([x, y]) => { const p = from(x, y); return [p.x, p.y]; }", [x, y])
    touch("touchStart", (1, a)), touch("touchMove", (1, (a[0] - 30, a[1] + 60))), touch("touchMove", (1, (a[0] - 40, a[1] + 150))), touch("touchEnd")
    page.wait_for_function("finger === null", polling=30)
    assert under(a[0] - 40, a[1] + 150) == pytest.approx([15, 36], abs=0.1)   # the same spot of snow is still under the finger
    assert page.evaluate("[chosen.size, S.kids.some(u => u.order)]") == [3, False]
    page.evaluate("S.sides[0].snow = 200; chosen.clear(); placing = 'paja'; lookAt(...FORT)")   # with a house in hand too, and nothing is built
    touch("touchStart", (1, a)), touch("touchMove", (1, (a[0], a[1] + 90))), touch("touchEnd")
    page.wait_for_function("finger === null", polling=30)
    assert page.evaluate("[S.houses.filter(h => !h.side).length, placing]") == [1, "paja"]


@pytest.mark.parametrize("size", [(360, 640), (740, 360)])
def test_the_game_says_what_every_house_does(site, context, size):   # M5, Eero: "kerro jossain mitä eri rakennukset tekee"
    page = open_game(site, context, size)
    page.click("#napit button:has-text('Rakenna')")
    for kind in ("paja", "maki", "kaakao", "ukko"):
        b = page.locator("#talot button").filter(has_text=page.evaluate("k => HOUSE_NAMES[k]", kind))
        assert page.evaluate("k => HOUSE_DOES[k]", kind) in b.inner_text()
        r = b.bounding_box()
        assert r["x"] >= 0 and r["y"] >= 44 and r["x"] + r["width"] <= size[0] and r["y"] + r["height"] <= size[1]
        assert b.evaluate("b => b.scrollWidth <= b.clientWidth && b.scrollHeight <= b.clientHeight")
    page.click("#napit button:has-text('Sulje')")
    tap(page, 15, 44.5)   # a tap on a standing one says it too
    assert "Jos se sortuu, häviät" in page.locator("#viesti span").text_content()


def test_a_second_workshop_makes_troops_twice_as_fast(site, context):   # M5: the build list promises it
    page = open_game(site, context)
    made = page.evaluate("""() => [1, 2].map(n => { const W = newWar(1); for (let i = 0; i < n; i++) addHouse(W, 0, 'paja', 10 + i * 8, 38, true);
      W.sides[0].snow = 999; for (let i = 0; i < 4; i++) train(W, 0, 'heittaja'); for (let i = 0; i < 30 * 14.5; i++) step(W, 1 / 30);
      return W.kids.filter(u => !u.side && u.kind === 'heittaja').length; })""")
    assert made == [2, 4]


def test_turning_the_phone_keeps_the_war(site, context):   # C2
    page = open_game(site, context)
    troops(page)
    page.evaluate("for (const u of mine()) chosen.add(u.id); 0")
    before = page.evaluate("[S.t, S.kids.length, chosen.size]")
    turn(page, {"width": 740, "height": 360})
    page.evaluate("layout()")
    assert page.evaluate("[S.t, S.kids.length, chosen.size]") == before
    tap(page, 12, 36)   # a tap still lands where the finger is
    goal = page.evaluate("S.kids.find(u => chosen.has(u.id)).order")
    assert abs(goal["x"] - 12) < 1.5 and abs(goal["y"] - 36) < 1.5


@pytest.mark.parametrize("size", [(360, 740), (740, 360)])
def test_the_small_map_jumps_to_any_corner(site, context, size):   # M1
    page = open_game(site, context, size)
    box = page.locator("#kartta").bounding_box()
    for u, v in [(0.9, 0.05), (0.1, 0.95), (0.5, 0.5)]:
        page.touchscreen.tap(box["x"] + box["width"] * u, box["y"] + box["height"] * v)
        x, y = (u * 30, v * 50) if size[0] < size[1] else (v * 30, 50 - u * 50)
        px, py = at(page, x, y)
        a = page.evaluate("view.area")
        assert a["x"] <= px <= a["x"] + a["w"] and a["y"] <= py <= a["y"] + a["h"]


def test_houses_go_anywhere_near_ones_own_and_the_yard_grows(site, context):   # M2
    page = open_game(site, context)
    why = lambda x, y, side=0: page.evaluate("([s, x, y]) => whyNotHere(S, s, 'kaakao', x, y)", [side, x, y])
    assert [why(15, 38), why(20, 41), why(15, 34), why(15, 43), why(15, 49.5), why(5.5, 40.5)] == ["", "", "kaukana", "tiella", "reuna", "kaukana"]
    page.evaluate("S.sides[0].snow = 500; build(S, 0, 'kaakao', 15, 38)")
    assert why(17.5, 33) == "kaukana"   # not before it is ready
    page.evaluate(RUN, 11)
    assert why(17.5, 33) == ""
    page.evaluate("for (let y = 32; y > 8; y -= 5) addHouse(S, 0, 'ukko', 22, y, true); 0")
    assert why(18, 9) == "naapuri"
    page.click("#napit button:has-text('Rakenna')")   # a refused place keeps the house in hand and costs nothing
    page.click("#talot button:has-text('Kaakao')")
    snow = page.evaluate("S.sides[0].snow")
    tap(page, 15, 44.5)
    assert page.evaluate("[S.sides[0].snow, placing]") == [snow, "kaakao"]
    tap(page, 19.5, 40)
    assert page.evaluate("[S.sides[0].snow, placing]") == [snow - 45, None]


def test_troops_find_their_way_round_a_crowded_yard(site, context):   # M2
    page = open_game(site, context)
    lost = page.evaluate("""() => { let lost = 0; for (let s = 1; s <= 6; s++) {
      const W = newWar(s); W.kids = [];
      for (let i = 0; i < 400 && W.houses.length < 14; i++) { W.sides[0].snow = 999; build(W, 0, ['paja', 'maki', 'kaakao', 'ukko'][i % 4], random(W) * 30, 28 + random(W) * 22); for (const h of W.houses) h.left = 0; }
      W.houses = W.houses.filter(h => !h.side); const fort = addHouse(W, 1, 'linna', -90, -90, true);
      const all = [...Array(8)].map(() => { const u = addKid(W, 0, 'heittaja', 13 + random(W) * 4, 41), goal = [3 + random(W) * 24, 20]; send(W, 0, [u.id], ...goal); return [u, goal]; });
      for (let i = 0; i < 1500; i++) step(W, 1 / 30);
      lost += all.filter(([u, g]) => Math.hypot(u.x - g[0], u.y - g[1]) > 3.2).length;
    } return lost; }""")
    assert lost == 0


def test_the_collected_snow_shows(site, context):   # M3
    page = open_game(site, context)
    page.evaluate("S.sides[0].snow = 237.6; buttons()")
    assert page.locator("#lumi").inner_text().split() == ["❄237"] or page.locator("#lumi b").inner_text() == "237"
    shown = page.evaluate("""() => { const seen = [], old = stamp; stamp = (c, o, name, ...r) => { seen.push(name); old(c, o, name, ...r); };
      const out = []; for (const n of [0, 40, 237]) { S.sides[0].snow = n; seen.length = 0; draw(0, 0); out.push(seen.filter(e => e.startsWith('store'))); } return out; }""")
    assert shown == [[], ["store3"], ["store15"]]


def test_the_fog_hides_the_neighbours_from_both_sides(site, context):   # M4
    page = open_game(site, context)
    page.evaluate("window.foe = addKid(S, 1, 'kilpi', 15, 20); window.far1 = addHouse(S, 1, 'paja', 15, 14, true); lookAround(S); lookAt(15, 20)")
    assert page.evaluate("[sees(S, 0, foe), knows(S, 0, foe), S.sides[0].houses.length]") == [False, False, 0]
    page.evaluate("for (const u of mine()) chosen.add(u.id); chosen.add(addKid(S, 0, 'heittaja', 15, 38).id); 0")
    tap(page, 15, 20, 0.6)
    assert page.evaluate("S.kids.find(u => chosen.has(u.id)).order.target") == 0   # a tap on it in the fog is only a place
    page.evaluate("window.scout = addKid(S, 0, 'pulkkailija', 15, 19); lookAround(S)")
    assert page.evaluate("[sees(S, 0, foe), S.sides[0].houses.map(h => h.kind)]") == [True, ["paja"]]
    page.evaluate("S.kids = S.kids.filter(u => u !== scout); lookAround(S); far1.hp = 0; settle(S); lookAround(S)")
    assert page.evaluate("[sees(S, 0, foe), knows(S, 0, foe), S.sides[0].houses.map(h => h.kind)]") == [False, True, ["paja"]]   # as last seen
    page.evaluate("addKid(S, 0, 'heittaja', 15, 16); lookAround(S)")
    assert page.evaluate("S.sides[0].houses.length") == 0
    # The computer goes for the fort, not for a house it has never seen.
    assert page.evaluate("""() => { const W = newWar(4); addHouse(W, 0, 'ukko', 27, 30, true); const u = addKid(W, 1, 'kilpi', 15, 10);
      attack(W, newMind('vaikea'), 1, [u]); return [u.order.x, u.order.y]; }""") == [15, 42]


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
    troops(page)
    page.evaluate("buttons()")
    inside("#ryhmat button"), inside("#kartta")
    assert page.evaluate("([x, y]) => document.elementFromPoint(x, y).id", at(page, 15, 42)) == "c"   # the fort is in the open
    page.click("#napit button >> nth=0")
    inside("#talot button")
    page.evaluate("S.over = { winner: 0, why: 'ruoka', t: 540 }; finish()")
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
    assert page.evaluate("[S.t, S.kids.length, S.houses.length, chosen.size, phase, S.sides[0].houses.length]") == [0, 8, 2, 0, "play", 0]
