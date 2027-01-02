"""Dumplingjahti v1 (#1181): whine at Mum in the shop, open the packs at home, collect and squeeze the dumplings.

The request: "Peli jossa ollaan kaupassa ja hingutaan äidiltä dumplingseja. Sitten kotona avataan ja yritetään
kerätä harvinaisia dumplingseja (squishy)". A1... and B1... are the cases of "Acceptance v1" on the issue."""

import json

import pytest

from conftest import ROOT, turn

URL = "games/dumpling/v1/"
KEY = "ai-pelit:dumpling:tila"
RUN = "(s) => { for (let i = 0; i < Math.round(s * 60); i++) step(1 / 60); draw(); }"
CALM = "trip.mood = 'lukee'; trip.next = null; trip.moodT = 99; trip.nerve = 1; trip.stopT = 1.1; 0"


def open_game(site, context, save=None, size=None):
    site.build(ROOT / "games")
    page = context.new_page()
    page.errors = []
    page.on("pageerror", lambda e: page.errors.append(str(e)))
    if size:
        page.set_viewport_size(size)
    page.goto(site.url + URL)
    if save:
        page.evaluate("([k, v]) => localStorage.setItem(k, v)", [KEY, json.dumps(save)])
        page.goto(site.url + URL)
    page.evaluate("document.documentElement.requestFullscreen = null; requestAnimationFrame = () => 0; 0")
    page.wait_for_timeout(50)
    page.evaluate("lastT = 1e12")   # the game's clock stands still: only the test moves it
    return page


def saved(page):
    return json.loads(page.evaluate("k => localStorage.getItem(k)", KEY))


def hold(page, seconds):
    box = page.locator("#hinku").bounding_box()
    page.mouse.move(box["x"] + box["width"] / 2, box["y"] + 30)
    page.mouse.down()
    page.evaluate(RUN, seconds)
    page.mouse.up()


def drag(page, x0, y0, x1, y1):
    page.mouse.move(x0, y0)
    page.mouse.down()
    page.mouse.move((x0 + x1) / 2, (y0 + y1) / 2)
    page.mouse.move(x1, y1)


def open_pack(page):
    p = page.evaluate("spot()")
    drag(page, p["x"] - 100 * p["s"], p["y"], p["x"] + 100 * p["s"], p["y"])
    page.mouse.up()
    assert page.evaluate("home.step") == "lid"
    drag(page, p["x"], p["y"], p["x"], p["y"] - 90 * p["s"])
    page.mouse.up()


def test_a_whole_round_from_shop_to_shelf(site, context):   # A1, A2, A3
    page = open_game(site, context)
    page.click("#kauppaan")
    page.evaluate(CALM)
    hold(page, 2.6)
    assert page.evaluate("trip.packs") == 1
    page.evaluate("trip.packs = 2; endTrip(trip); shopEvents(); billT = -1e9; 0")
    assert saved(page)["packs"] == [0, 0]
    page.click("#laskuOk")
    assert page.evaluate("[home.step, home.n]") == ["film", None]   # what is inside is not known yet
    open_pack(page)
    first = page.evaluate("home.n.id")
    assert page.locator("#nimi b").inner_text() == page.evaluate("home.n.name")
    page.click("#hyllyyn")
    open_pack(page)
    page.click("#hyllyyn")
    assert page.locator("#ruudukko button:enabled").count() == len(saved(page)["have"])
    page.reload()
    assert saved(page)["have"][first] >= 1 and page.evaluate("found()") >= 1
    assert page.evaluate("new Set(NYYTIT.map(n => n.r)).size") == 4
    assert page.errors == []


def test_one_long_whine_beats_two_short_and_a_snap_loses_it(site, context):   # B1
    page = open_game(site, context)
    page.click("#kauppaan")
    page.evaluate(CALM)
    hold(page, 1)
    hold(page, 1)
    short = page.evaluate("trip.yes")
    page.evaluate("trip.yes = 0;" + CALM)
    hold(page, 2)
    assert page.evaluate("trip.yes") > short * 1.3 > 0
    page.evaluate("trip.yes = 0;" + CALM)
    hold(page, 3.2)   # past the end of Mum's nerves
    assert page.evaluate("[trip.yes, trip.packs, trip.no, trip.holding]") == [0, 0, 1, False]
    hold(page, 0.1)
    assert page.evaluate("trip.hold") == 0   # silenced for a moment


def test_three_noes_end_the_shopping_and_keep_the_packs(site, context):   # B1, B6
    page = open_game(site, context)
    page.click("#kauppaan")
    page.evaluate("trip.packs = 2; 0")
    for _ in range(3):
        page.evaluate("trip.stun = 0;" + CALM + "; trip.nerve = 0.1; 0")
        hold(page, 0.5)
    assert page.evaluate("phase") == "bill" and saved(page)["packs"] == [0, 0]


def test_a_whine_held_past_the_till_is_worth_as_much_as_one_let_go_in_time(site, context):   # B1
    page = open_game(site, context)
    early, held = page.evaluate("""() => [true, false].map(letGo => { const t = newTrip(0);
      t.stop = TUNE.stops; t.stopT = TUNE.tillTime - 1.5; t.mood = 'lukee'; t.next = null; t.moodT = 99; startWhine(t);
      for (let i = 0; i < 88; i++) stepTrip(t, 1 / 60);
      if (letGo) letGoWhine(t);
      while (!t.over) stepTrip(t, 1 / 60);
      return t.yes; })""")
    assert 0 < early <= held < early * 1.1


@pytest.mark.parametrize("waiting", [[], [0]])   # also with a box from an earlier trip still unopened
def test_no_packs_leads_to_a_new_try(site, context, waiting):   # B6
    page = open_game(site, context, {"have": {}, "packs": waiting, "trips": 1, "last": None})
    page.click("#kauppaan")
    page.evaluate("endTrip(trip); shopEvents(); billT = -1e9; 0")
    page.click("#laskuOk")
    assert page.evaluate("[phase, trip.packs, trip.stop]") == ["shop", 0, 0]
    assert saved(page)["packs"] == waiting


def test_a_finger_still_whining_does_not_press_the_bill(site, context):   # B6
    page = open_game(site, context, size={"width": 360, "height": 740})
    page.click("#kauppaan")
    page.evaluate(CALM)
    cdp = context.new_cdp_session(page)
    box = page.locator("#hinku").bounding_box()
    page.evaluate("trip.stop = TUNE.stops; trip.stopT = TUNE.tillTime - 0.3; 0")
    touch = lambda kind, points: cdp.send("Input.dispatchTouchEvent", {"type": kind, "touchPoints": points})
    touch("touchStart", [{"x": box["x"] + 150, "y": box["y"] + 40}])
    page.evaluate(RUN, 0.5)
    assert page.evaluate("phase") == "bill"
    page.wait_for_timeout(600)
    touch("touchEnd", [])
    page.wait_for_timeout(100)
    assert page.evaluate("phase") == "bill"
    page.wait_for_timeout(450)
    page.click("#laskuOk")
    assert page.evaluate("phase") != "bill"


def test_the_shelf_keeps_its_colours_after_the_glowing_one(site, context):
    page = open_game(site, context, {"have": {"hehku": 2}, "packs": [], "trips": 1, "last": "hehku"})
    color = "getComputedStyle(document.querySelector('#kokoelma h2')).color"
    page.click("#kokoelmaan")
    before = page.evaluate(color)
    page.click("#ruudukko button:enabled")
    page.evaluate("draw()")
    assert page.evaluate(color) != before
    page.click("#hyllyyn")
    assert page.evaluate(color) == before


def test_mums_mood_decides_and_crossness_is_announced(site, context):   # B2
    page = open_game(site, context)
    left = page.evaluate("""() => ['tuttu', 'puhelin', 'lukee', 'hermo'].map(m => { const t = newTrip(1); t.mood = m; t.moodT = 99;
      startWhine(t); for (let i = 0; i < 20; i++) stepTrip(t, 1 / 60); return t.nerve; })""")
    assert left == sorted(left, reverse=True) and left[1] > 0.95 and left[3] < 0.3
    # Over many trips nobody turns cross without the "!" a person has time to react to, late trips included.
    least = page.evaluate("""() => { let least = 9; for (const lvl of [0, 4, 20]) for (let k = 0; k < 40; k++) { const t = newTrip(lvl); let warned = -1;
      while (!t.over) { const was = t.mood; stepTrip(t, 1 / 60); if (t.events.includes('warn')) warned = t.time;
        if (t.mood === 'hermo' && was !== 'hermo') least = Math.min(least, warned < 0 ? -1 : t.time - warned), warned = -1; t.events.length = 0; } } return least; }""")
    assert least >= 0.33


def test_fetching_what_mum_needs_helps(site, context):   # B3
    page = open_game(site, context)
    page.click("#kauppaan")
    page.evaluate(CALM + "; trip.nerve = 0.5; 0")
    box = lambda want: page.evaluate("""want => { const i = trip.items.findIndex(n => (n === trip.want) === want), c = shelfCells(W, H)[i];
      return [c.x + c.w / 2, c.y + c.h / 2]; }""", want)
    page.mouse.click(*box(False))
    assert page.evaluate("trip.nerve") < 0.4 and page.evaluate("trip.helped") == 0
    page.mouse.click(*box(True))
    page.mouse.click(*box(True))   # the second tap finds nothing
    assert page.evaluate("trip.nerve") > 0.55 and page.evaluate("trip.helped") == 1
    assert page.evaluate("trip.bag[0] === trip.want")   # and the trolley shows that very thing
    assert page.evaluate("[5, 6].map(helped => tripPacks({ packs: 3, helped }))") == [[0, 0, 0], [0, 0, 1]]
    assert page.evaluate("Array.from({ length: 2000 }, () => roll(1).r).includes(0)") is False


def test_lazy_ways_to_play_lose_to_playing(site, context):   # B4
    page = open_game(site, context)
    got = page.evaluate("""() => { const bots = {
        nothing() {}, mash(t) { if (t.holding && t.hold > 0.12) letGoWhine(t); else startWhine(t); }, hold(t) { startWhine(t); },
        blind(t) { if (t.hold > 2) letGoWhine(t); else if (t.nerve > 0.9) startWhine(t); },
        child(t, m) { if (!t.got && t.want && t.stopT > 2.6) fetchItem(t, t.want);
          const cross = t.next === 'hermo' || t.mood === 'hermo'; m.seen = cross ? m.seen + 1 / 60 : 0;
          if (t.holding) { if (m.seen > 0.65 || t.nerve < 0.25) letGoWhine(t); } else if (!cross && t.nerve > 0.55) startWhine(t); } };
      return Object.fromEntries(Object.entries(bots).map(([k, bot]) => { let n = 0; for (let i = 0; i < 200; i++) { const t = newTrip(3), m = { seen: 0 };
        while (!t.over) { stepTrip(t, 1 / 60); bot(t, m); t.events.length = 0; } n += t.packs; } return [k, n / 200]; })); }""")
    assert got["nothing"] == 0 and got["hold"] < 0.3 and got["mash"] < 0.3
    assert got["child"] > got["blind"] + 1 and 3 < got["child"] < 5.5


def test_closing_the_game_mid_opening_loses_and_doubles_nothing(site, context):   # B6
    page = open_game(site, context, {"have": {}, "packs": [0, 1], "trips": 1, "last": None})
    page.click("#avaa")
    p = page.evaluate("spot()")
    drag(page, p["x"] - 100, p["y"], p["x"] + 100, p["y"])   # torn, lid still on
    page.reload()
    assert saved(page)["packs"] == [0, 1]
    page = open_game(site, context)
    page.click("#avaa")
    open_pack(page)
    page.reload()
    assert saved(page)["packs"] == [1] and sum(saved(page)["have"].values()) == 1


def test_doubles_buy_a_new_one_until_all_are_found(site, context):   # B5
    page = open_game(site, context, {"have": {"perus": 5, "minttu": 1}, "packs": [], "trips": 3, "last": "perus"})
    page.click("#kokoelmaan")
    page.click("#vaihda")
    assert saved(page)["have"] == {"perus": 1, "minttu": 1} and saved(page)["packs"] == [2]
    open_pack(page)
    assert page.evaluate("home.isNew") is True
    end = page.evaluate("""() => { let n = 0; while (found() < NYYTIT.length && n++ < 500) { if (!save.packs.length && !swapSpares()) save.packs.push(0); openPack(); }
      return [found(), swapSpares()]; }""")
    assert end == [24, False]


def test_the_dumpling_gives_under_fingers_and_comes_back(site, context):   # A4
    page = open_game(site, context, {"have": {"kissa": 1}, "packs": [], "trips": 1, "last": "kissa"})
    page.click("#kokoelmaan")
    page.click("#ruudukko button:enabled")
    shape = "(() => { S0 = soft; const p = OUTLINE.pulla.map(q => warp(...q)); S0 = calm; return p; })()"
    rest = page.evaluate(shape)
    p = page.evaluate("spot()")
    drag(page, p["x"] + 50 * p["s"], p["y"], p["x"] + 100 * p["s"], p["y"] - 40)
    page.evaluate(RUN, 0.5)
    far = max(abs(a[0] - b[0]) + abs(a[1] - b[1]) for a, b in zip(rest, page.evaluate(shape)))
    assert far > 20
    page.mouse.up()
    page.evaluate(RUN, 4)
    assert page.evaluate(shape) == rest and page.evaluate("softMoves()") is False   # and the phone may rest


@pytest.mark.parametrize("size", [(360, 640), (360, 740), (740, 360)])
def test_everything_fits_and_a_turn_keeps_the_round(site, context, size):   # B7
    page = open_game(site, context, {"have": {"perus": 9}, "packs": [], "trips": 1, "last": None}, {"width": size[0], "height": size[1]})
    fits = """ids => ids.every(id => { const e = document.getElementById(id), r = e.getBoundingClientRect();
      return r.width > 0 && r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight && e.scrollWidth <= e.clientWidth + 1; })"""
    assert page.evaluate(fits, ["kauppaan", "kokoelmaan"])
    page.click("#kokoelmaan")
    assert page.evaluate(fits, ["ruudukko", "vaihda", "takaisin"])
    page.click("#takaisin")
    page.click("#kauppaan")
    assert page.evaluate(fits, ["hinku", "hud"])
    assert page.evaluate("""() => { const b = $('hinku').getBoundingClientRect(), h = $('hud').getBoundingClientRect();
      return shelfCells(W, H).every(c => c.w >= 44 && c.h >= 44 && c.x + c.w <= W && (c.y + c.h < b.top || c.x + c.w < b.left) && (c.y > h.bottom || c.x + c.w < h.left)); }""")
    page.evaluate("trip.packs = 2; trip.stop = 4; 0")
    turn(page, {"width": size[1], "height": size[0]})
    page.wait_for_timeout(100)
    assert page.evaluate("[phase, trip.packs, trip.stop]") == ["shop", 2, 4]
    assert page.evaluate(fits, ["hinku", "hud"])
    assert page.errors == []
