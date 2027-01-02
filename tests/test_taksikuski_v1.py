"""Taksikuski v1 (#1166): the two thumbs, every traffic rule, the licence, the six shifts, the saves and the
screens. A1-A12 are the acceptance cases on the issue."""

import json
import shutil

import pytest

from conftest import ROOT, turn

pytestmark = pytest.mark.alone

URL = "games/taksikuski/v1/"
KEY = "ai-pelit:taksikuski:"
SIZES = [(360, 640), (360, 740), (740, 360)]
SHIFTS = 6
NO_WEBGL = "const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (k, ...a) { return /webgl/.test(k) ? null : g.call(this, k, ...a); };"


@pytest.fixture
def game(site, browser):
    shutil.copytree(ROOT / "games" / "taksikuski", site.games / "taksikuski")
    site.build()
    contexts, pages = [], []

    def start(size=(360, 740), store=None, block=None, script=None):
        ctx = browser.new_context(viewport={"width": size[0], "height": size[1]}, has_touch=True, is_mobile=True)
        contexts.append(ctx)
        if store:
            ctx.add_init_script("if (!sessionStorage.seeded) { sessionStorage.seeded = 1; const s = %s; for (const k in s) localStorage.setItem('%s' + k, s[k]); }" % (json.dumps(store), KEY))
        if script:
            ctx.add_init_script(script)
        if block:
            ctx.route(block, lambda r: r.abort())
        page = ctx.new_page()
        page.errors = []
        page.on("pageerror", lambda e: page.errors.append(str(e)))
        page.goto(site.url + URL)
        page.add_script_tag(path=str(ROOT / "tests" / "taksi_kuski.js"))
        page.wait_for_selector("#vuorot button", state="attached")
        page.cdp = ctx.new_cdp_session(page)
        pages.append(page)
        return page

    yield start
    for page in pages:
        assert page.errors == []
    for ctx in contexts:
        ctx.close()


def go(page, shift=1):
    page.tap(f"#vuorot button:nth-child({shift})")
    page.tap("#aloita")
    page.wait_for_function("mode === 'ajo'")


def touch(page, kind, *points):
    page.cdp.send("Input.dispatchTouchEvent", {"type": kind, "touchPoints": [{"x": x, "y": y, "id": i} for i, x, y in points]})


def saved(page, key):
    return page.evaluate("k => JSON.parse(localStorage.getItem(k))", KEY + key)


# ---- A1: behind the car; the left thumb drives, the right one turns the camera (Eero's choices) ----
def test_the_left_thumb_drives_while_the_right_one_turns_the_camera_which_comes_back(game):
    page = game()
    go(page)
    page.evaluate("G.T.cars = []")
    touch(page, "touchStart", (0, 96, 600))
    touch(page, "touchMove", (0, 96, 560))
    page.wait_for_function("G.taxi.v > 2")
    touch(page, "touchStart", (0, 96, 560), (1, 250, 500))
    touch(page, "touchMove", (0, 96, 560), (1, 330, 500))
    page.wait_for_function("view > 0.6")
    assert page.evaluate("stickNow().y > 0.5 && Math.abs(stickNow().x) < 0.1"), "looking around does not steer"
    touch(page, "touchEnd", (1, 330, 500))   # an end that names a point lifts that finger
    page.wait_for_function("Math.abs(view) < 0.05")
    assert page.evaluate("!!hold")
    touch(page, "touchEnd")
    page.wait_for_function("G.taxi.v < 0.05", timeout=12000)


def test_the_camera_is_behind_the_car(game):
    page = game()
    go(page)
    page.wait_for_timeout(500)
    behind = page.evaluate("(() => { const p = V.camera.position, c = G.taxi; return (p.x - c.x) * Math.sin(c.h) - (p.z - c.z) * Math.cos(c.h); })()")
    assert behind < -4


# ---- A2: every breach is noticed, named and fined, and the passenger likes the ride less ----
LIGHTS = "empty(1); const leg = find((n, d) => n.kind === 'valot' && allowed(n, d)); while (lightOf(leg.n, leg.d, G.T.t) !== '%s') G.T.t += 0.1;"
MAIN = "empty(4); const leg = find((n, d) => n.kind === 'karki' && %s && allowed(n, d) && allowed(n, (d + 1) %% 4) && n.arms[(d + 3) %% 4]), { n, d } = leg, right = (d + 3) %% 4;"
GIVE = "empty(4); const leg = find((n, d) => n.kind === 'karki' && !n.stop && d % 2 !== n.main && allowed(n, d) && n.arms[(d + 3) % 4]), { n, d } = leg;"
PLAIN = "empty(3); const leg = find((n, d) => n.kind === 'tasa' && [0, 1, 2, 3].every(k => n.arms[k])), { n, d } = leg, right = (d + 3) % 4, left = (d + 1) % 4, facing = (d + 2) % 4;"
STREET = "empty(1); const leg = find((n, d, r) => r.limit === 40);"
ZEBRA = "empty(2); const leg = find((n, d, r) => r.zebra); G.T.people = [{ road: leg.a.arms[leg.d], state: '%s', t: %s, side: %s, u: %s, along: 0, way: 1, look: 0 }];"

RULES = {
    "red light": (LIGHTS % "puna" + "return cross(leg, leg.d)", ["puna"]),
    "red and yellow": (LIGHTS % "punakelta" + "return cross(leg, leg.d)", ["puna"]),
    "green light": (LIGHTS % "vihrea" + "return cross(leg, leg.d)", []),
    "yellow light": (LIGHTS % "kelta" + "return cross(leg, leg.d)", []),
    "44 in a 40 zone": (STREET + "return straight(leg, 10, 44 / 3.6, 3)", []),
    "48 in a 40 zone": (STREET + "return straight(leg, 10, 48 / 3.6, 3)", ["nopeus"]),
    "48 for a moment": (STREET + "return straight(leg, 10, 48 / 3.6, 1.3)", []),
    "70 in a 40 zone": (STREET + "return straight(leg, 10, 70 / 3.6, 2)", ["hurja"]),
    "the wrong side": (STREET + "return straight(leg, 10, 6, 3, -2)", ["puoli"]),
    "the pavement": (STREET + "return straight(leg, 10, 6, 2, 5)", ["kavely"]),
    "a one-way street the wrong way": ("empty(5); const leg = find((n, d, r) => r.way && !allowed(r.a === n ? r.b : r.a, d)); return straight(leg, 10, 6, 3)", ["yksi"]),
    "a one-way street the right way": ("empty(5); const leg = find((n, d, r) => r.way && allowed(r.a === n ? r.b : r.a, d)); return straight(leg, 10, 6, 3, 0)", []),
    "right of way from the right": (PLAIN + "other(n, right, right, 10); return cross(leg, d)", ["oikea"]),
    "a car from the left gives way": (PLAIN + "other(n, left, left, 10); return cross(leg, d)", []),
    "a car from the right far away": (PLAIN + "other(n, right, right, 40); return cross(leg, d)", []),
    "a left turn in front of an oncoming car": (PLAIN + "other(n, facing, facing, 10); return cross(leg, right)", ["vastaan"]),
    "straight on past an oncoming car": (PLAIN + "other(n, facing, facing, 10); return cross(leg, d)", []),
    "a give-way sign": (GIVE + "other(n, (d + 1) % 4, d, 10); return cross(leg, d)", ["etuajo"]),
    "a give-way sign on an empty road": (GIVE + "return cross(leg, d)", []),
    "the main road": (MAIN % "d % 2 === n.main" + "other(n, right, right, 10); return cross(leg, d)", []),
    "a STOP sign rolled past": (MAIN % "n.stop && d % 2 !== n.main" + "return cross(leg, d, 3)", ["stop"]),
    "a STOP sign stopped at": (MAIN % "n.stop && d % 2 !== n.main" + "return cross(leg, d, 3, 0.5)", []),
    "someone waiting at a crossing": (ZEBRA % ("odottaa", -3, 1, -4.7) + "return straight(leg, 20, 6, 3)", ["suojatie"]),
    "someone who only just came": (ZEBRA % ("odottaa", -1, 1, -4.7) + "return straight(leg, 20, 6, 3)", []),
    "an empty crossing": (ZEBRA % ("poissa", 9, 1, -4.7) + "return straight(leg, 20, 6, 3)", []),
}


def test_every_rule_is_judged(game):
    page = game(store={"taso": "6"})
    got = {name: page.evaluate("s => new Function(s)()", code) for name, (code, _) in RULES.items()}
    assert got == {name: want for name, (_, want) in RULES.items()}


# Giving way after the line: who stops a little over it and lets the other car go has done right.
TO_LET_GO = {
    "oikea": (PLAIN, "other(n, right, right, %s)", "d"),
    "etuajo": (GIVE, "other(n, (d + 1) % 4, d, %s)", "d"),
    "vastaan": (LIGHTS.replace("allowed(n, d)", "allowed(n, d) && allowed(n, (d + 3) %% 4) && n.arms[d]") % "vihrea" + "const { n, d } = leg;", "other(n, (d + 2) % 4, (d + 2) % 4, %s)", "(d + 3) % 4"),
}


@pytest.mark.parametrize("rule", TO_LET_GO)
def test_stopping_over_the_line_and_letting_the_car_go_is_giving_way(game, rule):
    page = game(store={"taso": "6"})
    town, car, to = TO_LET_GO[rule]
    run = lambda over, sec, far=18: page.evaluate("s => new Function(s)()", f"{town} return giveWay(leg, {to}, {car.replace("%s", str(far))}, {over}, {sec})")
    for over in (0.3, 1, 3, *([6] if rule == "vastaan" else [])):   # a left turn is often waited for in the middle
        assert run(over, 0) == [[], True, True], over
    assert run(1, 0.2, 26)[:2] == [[rule], True], "a dab at the brake is not giving way"


def test_standing_in_a_cars_way_is_not_giving_way(game):
    page = game(store={"taso": "6"})
    assert page.evaluate("() => { %s return giveWay(leg, d, other(n, right, right, 16), 9, 4, 9); }" % PLAIN) == [["oikea"], True, False]


def test_hitting_someone_and_another_car(game):
    page = game(store={"taso": "6"})
    hit = page.evaluate("() => { %s const lane = leg.d === 1 || leg.d === 2 ? -2 : 2; G.T.people[0].u = lane; const f = straight(leg, 20, 6, 3); return [f, G.T.people[0].hurt > 0]; }" % (ZEBRA % ("ylittaa", 0, 1, 0)))
    assert "ihminen" in hit[0] and hit[1], "the walker leaps to the kerb"
    assert page.evaluate("""() => { empty(1); const leg = find((n, d, r) => r.limit === 40); const c = other(leg.n, leg.d, leg.d, 40, 0);
        return straight(leg, c.s - 12, 6, 1.5); }""") == ["kolari"]


def test_a_breach_is_named_fined_and_felt_by_the_passenger(game):
    page = game()
    go(page)
    page.evaluate("G.ride.state = 'kyyti'; G.ride.mood = 5; G.money = 30; breach('nopeus')")
    assert page.inner_text("#viesti") == "Ylinopeus\nSakko 10 €"
    assert page.evaluate("[G.money, G.ride.mood, G.serious]") == [20, 4, 0]
    page.evaluate("breach('puna')")
    assert "Ajoit päin punaista" in page.inner_text("#viesti") and "1/3" in page.inner_text("#viesti")
    assert page.evaluate("[G.money, G.ride.mood, G.serious]") == [-20, 2, 1]


# ---- A3: three serious breaches take the licence ----
def test_the_third_serious_breach_ends_the_shift_with_nothing_won(game):
    page = game()
    assert page.evaluate("Object.keys(RULES).filter(k => RULES[k][2]).sort()") == ["hurja", "ihminen", "puna"]
    page.tap("#vuorot button")
    page.tap("#aloita")
    page.evaluate("""() => { G.money = 500; window.sent = []; judge = () => { const id = ['puna', 'nopeus', 'hurja', 'ihminen', 'puna'][sent.length]; sent.push(id); return [id]; };
        while (mode === 'ajo') stepShift({ x: 0, y: 0 }); }""")
    assert page.evaluate("sent") == ["puna", "nopeus", "hurja", "ihminen"]
    assert page.inner_text("#loppunimi") == "Ajokortti lähti!"
    assert saved(page, "taso") is None and saved(page, "parhaat") is None
    page.reload()
    page.add_script_tag(path=str(ROOT / "tests" / "taksi_kuski.js"))
    page.wait_for_selector("#vuorot button")
    assert page.evaluate("driveShift(1, 1, { over: 30, blind: true })")["serious"] == 3, "a reckless driver loses it on the street"


# ---- A4: six shifts, each with its new rule, one opens the next ----
def test_a_good_shift_opens_the_next_and_a_poor_one_does_not(game):
    page = game()
    assert page.locator("#vuorot button").count() == SHIFTS
    assert page.locator("#vuorot button:not([disabled])").count() == 1
    go(page)
    page.evaluate("G.money = SHIFTS[0].goal - 0.5; end('aika')")
    assert saved(page, "taso") is None and page.locator("#seuraava").is_hidden()
    page.evaluate("newShift(1); G.money = SHIFTS[0].goal; G.fines = ['nopeus']; end('aika')")
    assert saved(page, "taso") == 2 and saved(page, "tahdet") == {"1": 1} and page.locator("#seuraava").is_visible()
    page.evaluate("document.querySelector('#seuraava').click()")
    assert page.inner_text("#korttinimi").startswith("2. vuoro")
    page.reload()
    page.wait_for_selector("#vuorot button")
    assert page.locator("#vuorot button:not([disabled])").count() == 2


def test_each_shift_brings_its_rule(game):
    page = game(store={"taso": "6"})
    has = page.evaluate("""SHIFTS.map(s => { const t = makeTown(s.plan); return { lights: t.nodes.some(n => n.kind === 'valot'), zebra: t.roads.some(r => r.zebra), right: t.nodes.some(n => n.kind === 'tasa'),
        giveWay: t.nodes.some(n => n.kind === 'karki' && !n.stop), stop: t.nodes.some(n => n.kind === 'karki' && n.stop), oneway: t.roads.some(r => r.way), slow: t.roads.some(r => r.limit === 30) }; })""")
    order = [{"lights"}, {"lights", "zebra"}, {"zebra", "right"}, {"lights", "zebra", "right", "giveWay", "stop"}]
    for i, want in enumerate(order):
        assert {k for k, v in has[i].items() if v} == want, i + 1
    assert all(has[4].values()) and all(has[5].values())


# ---- A5, A6: fair: who follows the rules is never fined, and every place can be reached ----
@pytest.mark.parametrize("shift", range(1, SHIFTS + 1))
def test_a_careful_driver_passes_without_a_fine(game, shift):
    page = game(store={"taso": "6"})
    got = page.evaluate("n => driveShift(n, 2)", shift)
    assert got["log"] == [] and got["stars"] >= 2 and got["jam"] < 40, got


def test_every_street_can_be_reached_from_every_other_by_the_rules(game):
    page = game()
    assert page.evaluate("""SHIFTS.map(s => { const t = makeTown(s.plan), legs = []; for (const n of t.nodes) for (let d = 0; d < 4; d++) if (allowed(n, d)) legs.push({ n, d, s: 30 });
        let lost = 0; for (const a of legs) for (const b of legs) if (!findRoute(t, a, { ...b, s: 50 })) lost++; return lost; })""") == [0] * SHIFTS


# ---- A7: the screens ----
@pytest.mark.parametrize("size", SIZES)
def test_every_screen_fits(game, size):
    page = game(size, store={"taso": "6", "parhaat": '{"1": 57.5, "6": 120}', "tahdet": '{"1": 3}'})

    def fits(*ids):
        for id in ids:
            b = page.locator(id).bounding_box()
            assert b and b["x"] >= 0 and b["y"] >= 0 and b["x"] + b["width"] <= size[0] and b["y"] + b["height"] <= size[1], (id, b)

    fits("#vuorot button:first-child", "#vuorot button:last-child")
    for n in range(1, SHIFTS + 1):
        page.tap(f"#vuorot button:nth-child({n})")
        fits("#korttinimi", "#aloita", "#takaisin")
        page.tap("#takaisin")
    go(page, 6)
    page.wait_for_function("document.querySelector('#nopeus').textContent")
    fits("#kartta", "#nopeus", "#rahat", "#kello", "#tauko", "#opas")
    page.tap("#tauko")
    fits("#jatka", "#lopeta")
    page.evaluate("document.querySelector('#jatka').click(); G.money = -5; G.fines = Object.keys(RULES).slice(0, 8); end('aika')")
    fits("#loppunimi", "#uudestaan", "#valikkoon")


def test_turning_the_phone_keeps_the_shift_and_hiding_the_page_pauses_it(game):
    page = game()
    go(page)
    page.evaluate("G.money = 12.5; G.marked = true")
    turn(page, {'width': 740, 'height': 360})
    page.wait_for_timeout(300)
    assert page.evaluate("G.marked && mode === 'ajo' && G.money") == 12.5
    page.evaluate("Object.defineProperty(document, 'hidden', { get: () => true, configurable: true }); document.dispatchEvent(new Event('visibilitychange'))")
    left = page.evaluate("[mode, G.time]")
    page.wait_for_timeout(300)
    assert left[0] == "tauko" and page.evaluate("G.time") == left[1]


def test_the_pause_button_works_while_the_other_thumb_drives(game):
    page = game()
    go(page)
    b = page.locator("#tauko").bounding_box()
    touch(page, "touchStart", (0, 96, 600))
    touch(page, "touchMove", (0, 96, 560))
    page.wait_for_function("G.taxi.v > 1")
    at = (1, b["x"] + b["width"] / 2, b["y"] + b["height"] / 2)
    touch(page, "touchStart", (0, 96, 560), at)
    touch(page, "touchEnd", at)
    assert page.evaluate("[mode, !!hold]") == ["tauko", False]
    touch(page, "touchEnd")
    page.tap("#jatka")
    assert page.evaluate("mode") == "ajo"


# ---- A8, A10: what is missing or damaged does not stop the game ----
def test_no_3d_says_so(game):
    page = game(script=NO_WEBGL)
    page.wait_for_selector("#vika:not([hidden])")
    assert "3D" in page.inner_text("#vika") and page.locator("#vuorot button:not([disabled])").count() == 0


def test_it_plays_without_the_shared_sounds_and_scores(game):
    page = game(block="**/{aanet,soitin,scores}.js")
    go(page)
    page.evaluate("G.money = 40; end('aika')")
    assert saved(page, "taso") == 2


@pytest.mark.parametrize("bad", ["{", "null", '"x"', "-4", "99", "[]"])
def test_damaged_saves_still_open_the_menu(game, bad):
    page = game(store={"taso": bad, "parhaat": bad, "tahdet": bad})
    assert page.locator("#vuorot button:not([disabled])").count() == (6 if bad == "99" else 1)
    go(page)


# ---- A9: a list for each shift ----
def test_the_money_goes_to_the_shifts_own_list(game):
    page = game(store={"taso": "3"})
    page.evaluate("() => { window.sent = []; AiPelitScores.board = b => sent.push(b); AiPelitScores.submit = s => sent.push(s); }")
    page.evaluate("newShift(2); G.money = 46; end('aika'); newShift(2); G.money = -5; end('aika'); newShift(2); G.money = 46; end('kortti')")
    assert page.evaluate("sent") == ["vuoro-2", 46]
    assert saved(page, "parhaat") == {"2": 46}


# ---- A12: the engine is heard on the road only ----
def test_the_engine_runs_while_driving_and_stops_for_a_pause(game):
    page = game()
    assert page.evaluate("Object.keys(loops)") == []
    go(page)
    page.wait_for_function("loops.moottori && loops.tuuli")
    page.tap("#tauko")
    assert page.evaluate("Object.keys(loops)") == []


# ---- a whole ride: picked up, carried, paid ----
def test_a_passenger_is_picked_up_carried_and_pays(game):
    page = game()
    got = page.evaluate("""() => { newShift(1, 2); mode = 'ajo'; navigate(); const seen = []; for (let i = 0; i < 60 * 170 && G.done < 1; i++) { stepShift(botStick()); if (seen[seen.length - 1] !== G.ride.state) seen.push(G.ride.state); } return [seen, G.money > 4]; }""")
    assert got == [["odottaa", "sisaan", "kyyti", "ulos"], True]


def test_driving_off_while_the_passenger_gets_in_leaves_them_at_the_kerb(game):
    page = game()
    got = page.evaluate("""() => { newShift(1, 2); mode = 'ajo'; navigate(); for (let i = 0; i < 60 * 170 && G.ride.state !== 'sisaan'; i++) stepShift(botStick());
        const from = G.ride.from; for (let i = 0; i < 90; i++) stepShift({ x: 0, y: 1 }); return [G.ride.state, G.goal === from]; }""")
    assert got == ["odottaa", True]


def test_a_walker_hit_by_the_far_kerb_leaps_to_that_kerb(game):
    page = game(store={"taso": "6"})
    u = page.evaluate("() => { %s const p = G.T.people[0]; p.hurt = 1; for (let i = 0; i < 40; i++) stepWalker(G.T, p, G.taxi, DT); return p.u; }" % (ZEBRA % ("menee", 0, 1, 4)))
    assert u == pytest.approx(4.7)


# ---- What Astra saw in the films ----
@pytest.mark.parametrize("size", SIZES)
def test_a_message_leaves_the_road_ahead_in_sight(game, size):
    page = game(size, store={"taso": "6"})
    go(page, 6)
    page.wait_for_function("document.querySelector('#nopeus').textContent")
    for html in page.evaluate("[...Object.values(HINTS), `Et väistänyt etuajo-oikeutettua<small>Sakko 20 €</small>`]"):
        b = page.evaluate("html => { say(html, '', 9); const b = $('viesti').getBoundingClientRect(), m = $('kartta').getBoundingClientRect(), o = $('opas').getBoundingClientRect(); return { right: b.right, bottom: b.bottom, top: b.top, map: m.left, nav: o.bottom }; }", html)
        assert b["top"] >= b["nav"] and b["right"] <= b["map"] and b["bottom"] <= size[1] * 0.45, (html, b)


def test_the_other_cars_signal_their_turns(game):
    page = game(store={"taso": "6"})
    assert page.evaluate("""() => { %s buildTown(G.town); const seen = e => { G.T.cars = []; const c = other(n, d, e, 15); let most = 0; for (let t = 0; t < 1; t += 0.05) { drawCars(G.T, G.taxi, 0, t); most = Math.max(most, V.winks.count); } return most; };
        return [seen((d + 1) %% 4), seen((d + 3) %% 4), seen(d)]; }""" % PLAIN) == [1, 1, 0]
