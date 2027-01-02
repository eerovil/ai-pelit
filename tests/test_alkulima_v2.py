"""Alkulima v2: a game like Spore's cell stage. Cases A1-B9 are those of "Acceptance v1" on #1161, C1-C7 those of #1168.

Chosen by Eero in the question box: eaten means hatching again nearby at the same size (A1), and the player
places the parts on the body (A2). His words for the game: "Tehään semmonen niinkun spore cell stage" (A3)."""

import json

import pytest

from conftest import ROOT, turn

URL = "games/alkulima/v2/"
KEY = "ai-pelit:alkulima:olio2"
OLD_KEY = "ai-pelit:alkulima:olio"  # version 1 saved here
SAVE = {"koot": 2, "ruoka": 17, "paikat": [{"k": "leuka", "a": 0}, {"k": "siima", "a": 3.14}], "loydetyt": ["leuka", "siima", "piikki"],
        "hue": 222, "tilasto": {"leva": 3, "liha": 90, "kuoriutui": 1, "aika": 200}, "kaynyt": False}
# Empty water round the player, who is not protected: each test puts in what it needs. tayta() would fill it again.
EMPTY = """() => { oliot = [P]; ruoat = []; pilvet = []; aukot = []; vedenAskel = () => {}; kerroKohta = 0; kotelo = null; koteloAika = 1e9; P.suoja = 0; tayta = () => {}; P.vx = P.vy = 0; }"""
STEPS = "(n) => { for (let i = 0; i < n && tila === 'peli'; i++) askel(1 / 60); }"


def open_game(site, context, save=None, size=None, key=KEY):
    site.build(ROOT / "games")
    page = context.new_page()
    page.errors = []
    page.on("pageerror", lambda e: page.errors.append(str(e)))
    if size:
        page.set_viewport_size(size)
    page.goto(site.url + URL)
    if save is not None:
        page.evaluate("([k, v]) => localStorage.setItem(k, v)", [key, save if isinstance(save, str) else json.dumps(save)])
        page.evaluate("tila = 'alku'")  # leaving the page saves only a round that runs
        page.reload()
    page.evaluate("requestAnimationFrame = () => 0")
    page.wait_for_timeout(50)
    return page


def start(page, diet="levansyoja"):
    page.click("#" + diet)
    page.evaluate(EMPTY)


def saved(page):
    return json.loads(page.evaluate("k => localStorage.getItem(k)", KEY))


def test_a1_eaten_hatches_nearby_with_everything(site, context):
    page = open_game(site, context)
    start(page)
    before = page.evaluate("() => { P.koot = 2; P.ruoka = 33; P.loydetyt.push('piikki'); P.paikat.push({ k: 'piikki', a: 1 }); paivitaPelaaja(); P.hp = 0; return [P.koot, P.ruoka, P.paikat, P.loydetyt]; }")
    page.evaluate(STEPS, 1)
    assert page.evaluate("P.kuollut") > 0
    at = page.evaluate("[P.x, P.y]")
    page.evaluate(STEPS, 120)
    after = page.evaluate("() => ({ same: [P.koot, P.ruoka, P.paikat, P.loydetyt], x: P.x, y: P.y, dead: !!P.kuollut, whole: P.hp === P.max, safe: P.suoja, unit: koko(P.koot) })")
    assert after["same"] == before and not after["dead"] and after["whole"] and after["safe"] > 0
    assert ((after["x"] - at[0]) ** 2 + (after["y"] - at[1]) ** 2) ** 0.5 <= 21 * after["unit"]
    assert page.errors == []


def test_a2_a_part_is_dragged_on_moved_and_off(site, context):
    page = open_game(site, context)
    start(page)
    page.evaluate("() => { P.loydetyt.push('piikki'); }")
    page.click("#muokkaa")
    spot = page.evaluate("() => { const A = asettelu(), l = A.laatat.find(l => l.k === 'piikki'); return { tile: [l.x + l.w / 2, l.y + l.h / 2], side: [A.cx + A.R, A.cy], back: [A.cx + A.R * 0.6, A.cy + A.R], out: [A.cx, 20] }; }")

    def drag(a, b):
        page.mouse.move(*a); page.mouse.down(); page.mouse.move(*b, steps=4); page.mouse.up()
        return page.evaluate("P.paikat.filter(p => p.k === 'piikki').map(p => Math.abs(p.a))")

    first = drag(spot["tile"], spot["side"])
    assert first == [pytest.approx(1.57, abs=0.05)]
    moved = drag(spot["side"], spot["back"])
    assert len(moved) == 1 and moved[0] > 2
    grip = page.evaluate("() => { const A = asettelu(), q = P.paikat.find(p => p.k === 'piikki'), o = ruudulla(A, Math.abs(q.a), 1.27); return [2 * A.cx - o.x, o.y]; }")
    assert drag(grip, spot["out"]) == []
    page.click("#valmis")
    assert page.evaluate("tila") == "peli" and page.errors == []


def test_a2_full_body_takes_no_more(site, context):
    page = open_game(site, context)
    start(page)
    page.evaluate("() => { P.loydetyt.push('piikki'); P.paikat.push({ k: 'siima', a: 2.5 }); avaaMuokkaus(); }")
    at = page.evaluate("() => { const A = asettelu(), l = A.laatat.find(l => l.k === 'piikki'); return [l.x + 20, l.y + 20, A.cx + A.R, A.cy]; }")
    page.mouse.move(at[0], at[1]); page.mouse.down(); page.mouse.move(at[2], at[3], steps=3); page.mouse.up()
    assert page.evaluate("maaraNyt()") == page.evaluate("PAIKKOJA[0]") == 3


@pytest.mark.parametrize("angle,hurt", [(0, True), (3.14159, False)])
def test_a2_a_spike_hurts_only_where_it_sits(site, context, angle, hurt):
    page = open_game(site, context)
    start(page)
    lost = page.evaluate("""a => { P.paikat.push({ k: 'piikki', a }); paivitaPelaaja(); P.h = 0; const o = uusiOlio(P.r * 2, 0, 0);
      Object.assign(o, { osat: [], hp: 99, max: 99, r: 10 }); oliot.push(o); tormaykset(); return 99 - o.hp; }""", angle)
    assert (lost > 0) is hurt


def test_a2_a_tail_pushes_best_at_the_back(site, context):
    page = open_game(site, context)
    v = page.evaluate("[0, 1.6, Math.PI].map(a => ominaisuudet([{ k: 'siima', a, s: 1 }]).vauhti)")
    assert v[0] < v[2] and v[1] < v[2]


def test_a3_eating_grows_and_the_shadows_become_real(site, context):
    page = open_game(site, context)
    start(page)
    r = page.evaluate("""() => { const o = uusiOlio(5, 0, 2); o.t = 2; oliot.push(o); tormaykset(); const shadow = [P.x, P.y, P.hp === P.max];
      syo(NALKA[0] - 1, 0, 0, 1); const small = P.koot; syo(1, 0, 0, 1); P.suoja = 0; o.x = P.x + 5; tormaykset(); return { shadow, small, koot: P.koot, pushed: P.x !== 0 }; }""")
    assert r == {"shadow": [0, 0, True], "small": 0, "koot": 1, "pushed": True}
    page.evaluate("oliot = [P]")  # a hunter there would eat the player before the editor opens
    page.evaluate(STEPS, 120)
    assert page.evaluate("tila") == "muokkaus"  # growing opens the editor


def test_a3_a_shadows_poison_touches_nobody(site, context):
    page = open_game(site, context)
    start(page)
    cloud = "t => { const o = uusiOlio(500, 0, t); o.t = t; pilvet = [{ x: P.x, y: P.y, r: 20, kasvu: 0, ika: 0, kuka: o, teho: 1 }]; tormaykset(); return P.max - P.hp; }"
    assert page.evaluate(cloud, 2) == 0 and page.evaluate(cloud, 1) == 1


def test_a3_one_bite_of_food_counts_once(site, context):
    page = open_game(site, context)
    start(page)
    assert page.evaluate("() => { P.paikat = [{ k: 'siivila', a: 0.3 }]; paivitaPelaaja(); const k = karki(P, { k: 'siivila', a: 0 }); uusiRuoka(k.x, k.y, 0, false); syominen(1 / 60); return P.ruoka; }") == 1


def test_a1_eating_in_the_step_of_being_eaten_does_not_save(site, context):
    page = open_game(site, context)
    start(page)
    assert page.evaluate("() => { P.hp = 0; const k = karki(P, P.osat[0]); uusiRuoka(k.x, k.y, 0, false); askel(1 / 60); return [P.kuollut > 0, P.ruoka]; }") == [True, 0]


def test_b1_land_then_on_swimming_or_a_new_one(site, context):
    page = open_game(site, context)
    start(page, "lihansyoja")
    page.evaluate("() => { P.koot = VIIMEINEN; P.paikat.push({ k: 'suihku', a: 3 }); paivitaPelaaja(); ruoat = []; P.ruoka = NALKA[VIIMEINEN] - 1; askel(1 / 60); syo(2, 0, 0, 1, true); }")
    page.evaluate("kehys(0)")
    assert page.evaluate("tila") == "ranta" and not page.is_visible("#suihku")
    page.evaluate("for (let i = 0; i < 60 * 8; i++) piirraRanta(1 / 60)")
    assert "Lihansyöjä" in page.inner_text("#laji") and page.is_visible("#loppu")
    page.click("#jatka")
    page.evaluate("syo(5, 0, 0, 1)")
    assert page.evaluate("[tila, P.koot]") == ["peli", 4] and not page.is_visible("#loppu")
    page.evaluate("naytaLoppu()")
    page.click("#uusiOlio")
    page.click("#levansyoja")
    assert page.evaluate("[tila, P.koot, P.ruoka, kaynyt]") == ["peli", 0, 0, False] and page.errors == []


@pytest.mark.parametrize("mouth,meat,eats", [("siivila", False, True), ("siivila", True, False), ("leuka", True, True), ("leuka", False, False), ("karsa", True, False)])
def test_b2_each_mouth_has_its_food(site, context, mouth, meat, eats):
    page = open_game(site, context)
    start(page)
    got = page.evaluate("""([k, liha]) => { P.paikat = [{ k, a: 0 }]; paivitaPelaaja(); const t = karki(P, P.osat[0]); uusiRuoka(t.x, t.y, 0, liha); syominen(1 / 60); return P.ruoka > 0; }""", [mouth, meat])
    assert got is eats


def test_b2_the_proboscis_drinks_from_the_living(site, context):
    page = open_game(site, context)
    start(page)
    assert page.evaluate("""() => { P.paikat = [{ k: 'karsa', a: 0 }]; paivitaPelaaja(); P.h = 0; const o = uusiOlio(P.r * 2, 0, 0); oliot.push(o); tormaykset(); return P.ruoka > 0 && o.hp < o.max; }""")


def test_b2_no_way_out_of_the_editor_without_a_mouth(site, context):
    page = open_game(site, context)
    start(page)
    page.evaluate("() => { avaaMuokkaus(); P.paikat = [{ k: 'siima', a: 3 }]; }")
    page.click("#valmis")
    assert page.evaluate("tila") == "muokkaus"


def test_b3_every_part_can_be_found_and_none_too_early(site, context):
    page = open_game(site, context)
    start(page)
    found = page.evaluate("""() => { const out = []; for (let s = 0; s < 5; s++) { P.koot = s; for (let i = 0; i < 60; i++) { const t = arvoTarjous(), k = t.find(k => OSAT[k]); if (!t.length) break;
      if (k && (OSAT[k].alku || 0) > s) out.push('early ' + k); k ? P.loydetyt.push(k) : P.muutokset.push(t[0]); } out.push(P.loydetyt.length); } return [out, P.muutokset.length, Object.keys(MUUTOKSET).length]; }""")
    assert found[0] == [6, 10, 13, 13, 13] and found[1] == found[2]


def test_b3_the_arrow_is_explained_once(site, context):
    page = open_game(site, context)
    start(page)
    page.evaluate("() => { koteloAika = 0; kotelonAskel(0.1); }")
    assert "keltaista nuolta" in page.inner_text("#viesti")


def test_b4_the_jet_has_a_button_and_a_rest(site, context):
    page = open_game(site, context)
    start(page)
    assert not page.is_visible("#suihku")
    assert page.evaluate("syoksy(P)") is False
    page.evaluate("() => { P.paikat.push({ k: 'suihku', a: 3.14 }); paivitaPelaaja(); kehys(0); }")
    assert page.is_visible("#suihku")
    page.dispatch_event("#suihku", "pointerdown")
    assert page.evaluate("Math.hypot(P.vx, P.vy)") > 100
    assert page.evaluate("syoksy(P)") is False
    page.evaluate(STEPS, 160)
    assert page.evaluate("syoksy(P)") is True


def test_b4_electricity_recharges(site, context):
    page = open_game(site, context)
    start(page)
    hits = page.evaluate("""() => { P.paikat = [{ k: 'siivila', a: 0 }, { k: 'sahko', a: 3 }]; paivitaPelaaja(); const o = uusiOlio(P.r * 1.9, 0, 0); Object.assign(o, { osat: [], hp: 999, max: 999 }); oliot.push(o);
      const out = []; for (let i = 0; i < 60 * 9; i++) { const e = o.hp; aika += 1 / 60; P.sahkoLepo -= 1 / 60; o.x = P.r * 1.9; o.y = 0; P.x = P.y = 0; tormaykset(); if (o.hp < e) out.push(i); } return out; }""")
    assert len(hits) == 3 and all(b - a >= 239 for a, b in zip(hits, hits[1:]))


def test_b5_the_save_comes_back_after_closing(site, context):
    page = open_game(site, context, SAVE)
    assert page.is_visible("#jatkaPeli") and not page.is_visible("#levansyoja")
    page.click("#jatkaPeli")
    assert page.evaluate("({ koot: P.koot, ruoka: P.ruoka, paikat: P.paikat, loydetyt: P.loydetyt, hue: P.hue })") == {k: [{**p, "s": 1} for p in SAVE[k]] if k == "paikat" else SAVE[k] for k in ("koot", "ruoka", "paikat", "loydetyt", "hue")}
    page.evaluate("() => { P.ruoka = 41; }")
    page.reload()  # closing mid-round saves
    assert saved(page)["ruoka"] == 41


def test_b5_asking_for_a_new_one_does_not_lose_the_old_yet(site, context):
    page = open_game(site, context, SAVE)
    page.click("#uusi")
    assert page.is_visible("#levansyoja") and saved(page) == SAVE


def test_b5_closing_without_a_mouth_keeps_the_progress(site, context):
    page = open_game(site, context)
    start(page)
    page.evaluate("() => { P.ruoka = 21; avaaMuokkaus(); P.paikat = []; }")
    page.reload()
    assert saved(page)["ruoka"] == 21 and page.is_visible("#jatkaPeli")


def test_b5_closing_on_the_beach_does_not_miss_the_landing(site, context):
    page = open_game(site, context)
    start(page)
    page.evaluate("() => { P.koot = VIIMEINEN; P.ruoka = NALKA[VIIMEINEN]; syo(1, 0, 0, 1); }")
    page.reload()
    page.click("#jatkaPeli")
    page.evaluate("syo(1, 0, 0, 1)")
    assert page.evaluate("tila") == "ranta"


@pytest.mark.parametrize("bad", ["{", "null", "[]", json.dumps({**SAVE, "koot": 9}), json.dumps({**SAVE, "paikat": [{"k": "toString", "a": 0}]}),
                                 json.dumps({**SAVE, "paikat": []}), json.dumps({**SAVE, "tilasto": {}}), json.dumps({**SAVE, "ruoka": None})])
def test_b5_a_broken_save_opens_the_start_menu(site, context, bad):
    page = open_game(site, context, bad)
    assert page.is_visible("#levansyoja") and page.errors == []


@pytest.mark.parametrize("size", [{"width": 360, "height": 740}, {"width": 360, "height": 640}, {"width": 740, "height": 360}])
@pytest.mark.parametrize("parts", [2, 10, 13])
def test_b6_everything_fits(site, context, size, parts):
    page = open_game(site, context, size=size)
    start(page)
    page.evaluate("n => { P.loydetyt = Object.keys(OSAT).slice(0, n); }", parts)
    w, h = size["width"], size["height"]
    page.evaluate("avaaMuokkaus()")
    r = page.evaluate("""() => { const A = asettelu(), b = document.getElementById('valmis').getBoundingClientRect(); return { tiles: A.laatat.map(l => [l.x, l.y, l.x + l.w, l.y + l.h]), colours: A.varit.map(v => [v.x, v.y]),
      body: [A.cx - A.R * 1.5, A.cy - A.R * 1.75, A.cx + A.R * 1.4, A.cy + A.R * 2.2], button: [b.left, b.top, b.right, b.bottom] }; }""")
    boxes = [r["body"], r["button"], *r["tiles"]]
    for i, a in enumerate(boxes):
        assert a[0] >= 0 and a[1] >= 0 and a[2] <= w and a[3] <= h, a
        for b in boxes[i + 1:]:
            assert a[2] <= b[0] or b[2] <= a[0] or a[3] <= b[1] or b[3] <= a[1], (a, b)
    for x, y in r["colours"]:
        assert x + 13 <= w and not any(t[0] < x + 13 and x - 13 < t[2] and t[1] < y + 13 and y - 13 < t[3] for t in r["tiles"])


def test_b6_turning_keeps_the_round(site, context):
    page = open_game(site, context)
    start(page)
    page.evaluate("P.ruoka = 12")
    turn(page, {"width": 740, "height": 360})
    page.wait_for_function("W > H", polling=50)
    assert page.evaluate("[tila, P.ruoka]") == ["peli", 12]


def test_b7_the_water_stands_still_in_the_editor(site, context):
    page = open_game(site, context)
    page.click("#levansyoja")
    still = page.evaluate("() => { avaaMuokkaus(); const a = JSON.stringify(oliot.map(o => [o.x, o.y])); for (let i = 1; i < 60; i++) kehys(i * 16); return a === JSON.stringify(oliot.map(o => [o.x, o.y])); }")
    assert still


def test_b8_a_thumb_held_through_being_eaten_steers_again(site, context):
    page = open_game(site, context)
    start(page)
    page.mouse.move(100, 400); page.mouse.down(); page.mouse.move(150, 400)
    page.evaluate("() => { P.hp = 0; askel(1 / 60); kuoriudu(); }")
    assert page.evaluate("tatti") is None
    page.mouse.move(155, 400); page.mouse.move(200, 400)
    page.evaluate(STEPS, 1)
    assert page.evaluate("P.wx") > 0.9
    page.mouse.up(); page.mouse.move(100, 300)
    assert page.evaluate("tatti") is None


HIDDEN = ["document.dispatchEvent(new Event('visibilitychange', { bubbles: true }))", "dispatchEvent(new Event('blur'))"]


@pytest.mark.parametrize("lose", ["dispatchEvent(new PointerEvent('pointercancel', { pointerId: 5 }))", *HIDDEN])
def test_b8_a_lost_finger_puts_the_part_back(site, context, lose):
    page = open_game(site, context)
    start(page)
    page.evaluate("""() => { avaaMuokkaus(); const A = asettelu(), p = ruudulla(A, 0, 1.1); document.getElementById('c').dispatchEvent(new PointerEvent('pointerdown', { pointerId: 5, clientX: p.x, clientY: p.y, bubbles: true }));
      dispatchEvent(new PointerEvent('pointermove', { pointerId: 5, clientX: 2, clientY: 2 })); }""")
    assert page.evaluate("P.paikat.length") == 1
    page.evaluate(lose)
    assert page.evaluate("[veto, P.paikat.map(p => p.k).sort()]") == [None, ["siima", "siivila"]]


@pytest.mark.parametrize("lose", ["dispatchEvent(new PointerEvent('pointercancel', { pointerId: 5 }))", *HIDDEN])
def test_b8_a_lost_finger_lets_go(site, context, lose):
    page = open_game(site, context)
    start(page)
    page.evaluate("""() => { const c = document.getElementById('c'); c.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 5, clientX: 100, clientY: 400, bubbles: true }));
      dispatchEvent(new PointerEvent('pointermove', { pointerId: 5, clientX: 150, clientY: 400 })); askel(1 / 60); }""")
    assert page.evaluate("P.wx") > 0.9
    page.evaluate(lose)
    page.evaluate(STEPS, 1)
    assert page.evaluate("P.wx") == 0


OPEN_SHELL = "() => { kotelo = { x: P.x, y: P.y }; kotelonAskel(0.1); }"


def test_c1_a_shell_offers_three_and_gives_one(site, context):
    page = open_game(site, context)
    start(page)
    page.evaluate(OPEN_SHELL)
    cards = page.locator("#kortit .valinta")
    assert cards.count() == 3 and page.evaluate("tila") == "valinta"
    assert page.evaluate("new Set(tarjolla).size") == 3
    assert page.evaluate("getComputedStyle(document.querySelector('#kortit .valinta')).pointerEvents") == "none"  # the steering thumb's next tap chooses nothing
    assert page.evaluate("() => { const a = P.x, n = aika; tatti = { dx: 50, dy: 0 }; kehys(1000); tatti = null; return P.x === a; }")  # the water waits
    page.evaluate("() => { tarjolla = ['piikki', 'kuori', 'imu']; naytaValinta(); }")
    page.click("[data-k=kuori]")
    assert page.evaluate("[P.muutokset, P.loydetyt.length, tila]") == [["kuori"], 2, "peli"] and not page.is_visible("#tarjous")
    page.evaluate("() => { tarjolla = ['piikki', 'imu', 'haamu']; naytaValinta(); }")
    page.click("[data-k=piikki]")  # a part opens the editor at once
    assert page.evaluate("[P.muutokset, P.loydetyt, tila]") == [["kuori"], ["siivila", "siima", "piikki"], "muokkaus"] and page.errors == []


def test_c1_nothing_is_offered_twice_or_without_its_part(site, context):
    page = open_game(site, context)
    start(page)
    bad = page.evaluate("""() => { const out = []; P.koot = 4; P.muutokset = ['imu']; for (let i = 0; i < 300; i++) for (const k of arvoTarjous()) if (on(k) || P.loydetyt.includes(k) || (MUUTOKSET[k] && MUUTOKSET[k].vaatii)) out.push(k); return out; }""")
    assert bad == []
    assert page.evaluate("() => { P.loydetyt.push('sahko'); for (let i = 0; i < 300; i++) if (arvoTarjous().includes('ketju')) return true; return false; }")


def test_c1_a_round_gives_eight_choices_at_most(site, context):
    page = open_game(site, context)
    start(page)
    made = page.evaluate("""() => [0, 1, 2, 3, 4].map(k => { P.koot = k; for (let i = 0; i < 20; i++) { koteloAika = 0; kotelonAskel(0.1); if (!kotelo) break; kotelo = { x: P.x, y: P.y }; kotelonAskel(0.1); valitse(tarjolla[0]); tila = 'peli'; }
      return P.valintoja; })""")
    assert made == [2, 4, 5, 7, 8]


# What each change does, as [without it, with it].
CHANGES = {
    "kuori": ("P.max", lambda a, b: b == pytest.approx(a * 1.4)),
    "imu": ("(() => { uusiRuoka(P.x + P.r * 3.8, P.y, 0, false); syominen(1 / 60); return -ruoat[0].vx; })()", lambda a, b: a == 0 and b > 0),
    "haamu": ("(() => { const o = uusiOlio(P.x + P.r * 5, P.y, 0); Object.assign(o, { peto: true, nako: 1, rynnii: 1, lepo: 0, hyokkays: 1, r: P.r }); P.reitti = ['lahde', 'lahde', 'lahde']; oliot = [P, o]; ajattele(o, 0.01); return o.jahti; })()", lambda a, b: a > 0 and b == 0),
    "nahka": ("(() => { const o = uusiOlio(50, 0, 0); oliot = [P, o]; vahingoita(P, o, 1, 'x'); return o.max - o.hp; })()", lambda a, b: a == 0 and b > 0),
    "vimma": ("(() => { P.hp = P.max * 0.2; P.vx = P.vy = 0; P.h = 0; P.wx = 1; P.wy = 0; liikuta(P, 0.1); return P.vx; })()", lambda a, b: b > a * 1.3),
    "tahma": ("(() => { const o = uusiOlio(200, 0, 0); oliot = [P, o]; pilvet = [{ x: 200, y: 0, r: 20, kasvu: 0, ika: 0, kuka: P, teho: 0.1 }]; o.osat = []; tormaykset(); return o.hidas; })()", lambda a, b: a == 0 and b > 0),
    "ketju": ("(() => { P.paikat.push({ k: 'sahko', a: 3, s: 1 }); paivitaPelaaja(); const l = [[1.9, 0], [3.5, 2], [3.5, -2], [5, 0]].map(([x, y]) => Object.assign(uusiOlio(P.r * x, P.r * y, 0), { osat: [], hp: 99, max: 99, r: 10 })); oliot = [P, ...l]; tormaykset(); return l.filter(o => o.hp < 99).length; })()", lambda a, b: [a, b] == [1, 3]),
    "potku": ("(() => { P.paikat.push({ k: 'suihku', a: 3.1, s: 1 }); paivitaPelaaja(); const o = Object.assign(uusiOlio(P.x + P.r * 1.2, P.y, 0), { osat: [], hp: 99, max: 99, r: 10 }); oliot = [P, o]; syoksy(P); tormaykset(); return 99 - o.hp; })()", lambda a, b: a == 0 and b > 0),
    "ahmatti": ("(() => { P.paikat.push({ k: 'piikki', a: 0, s: 1 }); paivitaPelaaja(); P.h = 0; const o = Object.assign(uusiOlio(P.r * 2, 0, 0), { osat: [], hp: 99, max: 99, r: 10 }); oliot = [P, o]; tormaykset(); return P.ruoka; })()", lambda a, b: [a, b] == [0, 1]),
    "jano": ("(() => { const o = uusiOlio(P.x + 50, P.y, 0); oliot = [P, o]; vahingoita(o, P, 999, 'x'); kuole(o); return vimmassa(P); })()", lambda a, b: [a, b] == [False, True]),
    "henki": ("(() => { const out = []; for (const k of [0, 0, 1]) { P.koot = k; P.kuollut = 0; P.hp = 0; kuole(P); out.push(!!P.kuollut); } return out; })()", lambda a, b: [a, b] == [[True] * 3, [False, True, False]]),
    "kaikki": ("(() => { const k = karki(P, P.osat[0]); uusiRuoka(k.x, k.y, 0, true); syominen(1 / 60); return P.ruoka; })()", lambda a, b: a == 0 and b > 0),
    "kylma": ("(() => { const o = Object.assign(uusiOlio(P.x + P.r, P.y, 0), { osat: [] }); oliot = [P, o]; tormaykset(); return o.hidas; })()", lambda a, b: a == 0 and b > 0),
    "hanta": ("(() => { const o = Object.assign(uusiOlio(P.x - P.r * 2.4, P.y, 0), { osat: [], hp: 99, max: 99, r: P.r }); oliot = [P, o]; tormaykset(); return 99 - o.hp; })()", lambda a, b: a == 0 and b > 0),
    "pako": ("(() => { vahingoita(P, { x: 0, y: 0 }, 0.1, 'x'); P.vx = P.vy = 0; P.h = 0; P.wx = 1; P.wy = 0; liikuta(P, 0.1); return P.vx; })()", lambda a, b: b > a * 1.4),
    "koti": ("(() => { purkaudu({ x: P.x, y: P.y, r: 40, ika: 5 }, 0.01, 0); kohmeta({ x: P.x + 10, y: P.y, r: 20 }); return [P.hp < P.max, P.hidas > 0]; })()", lambda a, b: [a, b] == [[True, True], [False, False]]),
    "aarre": ("arvoTarjous().length", lambda a, b: [a, b] == [3, 4]),
    "tilaa": ("paikkoja()", lambda a, b: [a, b] == [3, 5]),
    "tupla": ("(() => { P.paikat.push({ k: 'suihku', a: 3.1, s: 1 }); paivitaPelaaja(); syoksy(P); return P.suihkuLepo; })()", lambda a, b: b == a / 2),
    "mato": ("(() => { P.paikat.push({ k: 'piikki', a: 0, s: 1 }); paivitaPelaaja(); const o = Object.assign(uusiOlio(P.x + P.r * 2, P.y, 0), { osat: [], hp: 99, max: 99, r: 10 }); oliot = [P, o]; tormaykset(); const h = o.hp; omatAskel(1); return h - o.hp; })()", lambda a, b: a == 0 and b > 0),
    "parvi": ("(() => { uusiRuoka(P.x - P.r * 4, P.y, 0, false); for (let i = 0; i < 120; i++) parvenAskel(1 / 60); return P.ruoka; })()", lambda a, b: [a, b] == [0, 0.5]),
}


@pytest.mark.parametrize("change", CHANGES)
def test_c2_every_change_does_what_it_says(site, context, change):
    page = open_game(site, context)
    assert set(page.evaluate("Object.keys(MUUTOKSET)")) == set(CHANGES)
    code, right = CHANGES[change]
    got = []
    for changes in ([], [change]):
        page.evaluate("aloita('siivila')")
        page.evaluate(EMPTY)
        page.evaluate("m => { P.muutokset = m; paivitaPelaaja(); P.h = 0; }", changes)
        got.append(page.evaluate(code))
    assert right(*got), got
    assert page.errors == []


PULL = """([a, k]) => { const A = asettelu(), q = ruudulla(A, a, 0.9); return [q.x, q.y, A.cx + (q.x - A.cx) * k, A.cy + (q.y - A.cy) * k]; }"""


def pull(page, angle, k):
    a = page.evaluate(PULL, [angle, k])
    page.mouse.move(a[0], a[1]); page.mouse.down(); page.mouse.move(a[2], a[3], steps=4); page.mouse.up()


def test_c3_the_body_is_pulled_into_shape(site, context):
    page = open_game(site, context)
    start(page)
    page.evaluate("avaaMuokkaus()")
    pull(page, 1.5708, 1.3)  # both sides move, and what is beside them comes along less
    nose, front, side, rear, tail = page.evaluate("P.keho")
    assert side > 1.2 and 1 < front < side and 1 < rear < side and nose == tail == 1
    pull(page, 0, 3)  # the nose, though the mouth sits there; never past the limit
    assert page.evaluate("P.keho[0]") == 1.5
    pull(page, 3.14159, 0.05)
    assert page.evaluate("P.keho[4]") == 0.6
    assert page.evaluate("P.paikat.map(p => p.a)") == [0, pytest.approx(3.1416, abs=0.001)]  # no part moved
    page.click("#valmis")
    assert page.evaluate("[tila, P.paikat.length]") == ["peli", 2] and page.errors == []


def test_c3_a_lost_finger_puts_the_shape_back(site, context):
    page = open_game(site, context)
    start(page)
    page.evaluate("avaaMuokkaus()")
    a = page.evaluate(PULL, [1.5708, 1.3])
    page.mouse.move(a[0], a[1]); page.mouse.down(); page.mouse.move(a[2], a[3])
    assert page.evaluate("P.keho[2]") > 1.2
    page.evaluate("dispatchEvent(new Event('blur'))")
    assert page.evaluate("P.keho") == [1] * 5


def test_c4_a_tap_in_the_tray_puts_a_part_on_and_a_button_takes_it_off(site, context):
    page = open_game(site, context)
    start(page)
    page.evaluate("() => { P.koot = 1; P.loydetyt.push('piikki'); avaaMuokkaus(); }")
    tile = page.evaluate("() => { const l = asettelu().laatat.find(l => l.k === 'piikki'); return [l.x + l.w / 2, l.y + l.h / 2]; }")
    page.mouse.click(*tile); page.mouse.click(*tile)
    spots = page.evaluate("P.paikat.filter(p => p.k === 'piikki').map(p => p.a)")
    assert len(spots) == 2 and abs(spots[0] - spots[1]) > 0.35  # each in a place of its own
    page.evaluate("piirraMuokkaus()")
    page.click("#poista")
    assert page.evaluate("P.paikat.map(p => p.k)") == ["siivila", "siima", "piikki"] and page.errors == []


def test_c3_long_is_fast_and_wide_is_tough_but_slow_to_turn(site, context):
    page = open_game(site, context)
    egg, long, wide = page.evaluate("[[1,1,1,1,1],[1.4,.8,.8,.8,1.4],[1,1.4,1.4,1.4,1]].map(k => ominaisuudet(levita(P.paikat), k))")
    assert long["vauhti"] > egg["vauhti"] > wide["vauhti"]
    assert wide["kesto"] > egg["kesto"] > long["kesto"] and wide["kaanto"] < egg["kaanto"]
    assert page.evaluate("() => { P.h = 0; P.keho = [1,1,1.4,1,1]; return sade(P, { x: P.x, y: P.y + 50 }) > P.r; }")  # and wide is easier to hit


def test_c4_a_bigger_part_is_stronger_and_takes_more_places(site, context):
    page = open_game(site, context)
    start(page)
    page.evaluate("() => { P.koot = 1; P.paikat.push({ k: 'piikki', a: 1, s: 1 }); avaaMuokkaus(); }")  # 3 of 5 places
    at = page.evaluate("() => { const q = ruudulla(asettelu(), 1, 1.27); return [q.x, q.y]; }")
    assert not page.is_visible("#osanKoko")
    page.mouse.click(*at)
    page.evaluate("piirraMuokkaus()")
    assert page.evaluate("P.paikat.map(p => [p.k, +p.a.toFixed(3)]).pop()") == ["piikki", 1]  # a tap does not move it
    for size in (2, 3):
        page.click("#isommaksi")
        assert page.evaluate("[P.paikat[valittuPaikka].s, maaraNyt()]") == [size, 2 + size]
        page.evaluate("piirraMuokkaus()")
    assert page.is_disabled("#isommaksi")
    page.click("#pienemmaksi")
    page.evaluate("P.paikat.push({ k: 'siima', a: 2, s: 1 }); piirraMuokkaus()")
    page.click("#isommaksi")  # the body is full
    assert page.evaluate("[P.paikat[valittuPaikka].s, maaraNyt()]") == [2, 5]
    hit = page.evaluate("""() => [1, 3].map(s => { P.paikat = [{ k: 'piikki', a: 0, s }]; paivitaPelaaja(); P.h = 0; const o = Object.assign(uusiOlio(P.r * 2, 0, 0), { osat: [], hp: 99, max: 99, r: P.r }); oliot = [P, o]; tormaykset(); return 99 - o.hp; })""")
    assert hit[1] == pytest.approx(3 * hit[0])


OWN = {"lahde": {"kuplari", "hehkupeto"}, "syvyys": {"lyhty", "krotti"}, "virta": {"ajelehtija", "nuoli"}, "jaa": {"kilpikko", "huurrepeto"}, "metsa": {"lehtio", "vaanija"}}


def test_c5_each_round_draws_three_of_five_waters_with_their_own_creatures(site, context):
    page = open_game(site, context)
    got = page.evaluate("""() => { const reitit = []; for (let i = 0; i < 200; i++) reitit.push(arvoReitti()); const lajit = {};
      for (const v of Object.keys(VEDET)) { P.reitti = [v, v, v]; lajit[v] = new Set(); for (let i = 0; i < 600; i++) lajit[v].add(uusiOlio(0, 0, 0).laji); lajit[v] = [...lajit[v]]; }
      P.reitti = ['lahde', 'syvyys', 'jaa']; const koot = [0, 1, 2, 3, 4].map(k => { P.koot = k; return vesiNyt(); }); return { reitit, lajit, koot }; }""")
    assert all(len(set(r)) == 3 for r in got["reitit"]) and len({tuple(r) for r in got["reitit"]}) > 30
    assert got["koot"] == ["lahde", "lahde", "syvyys", "syvyys", "jaa"]
    everyone = set().union(*OWN.values())
    for water, own in OWN.items():
        assert set(got["lajit"][water]) & everyone == own


def test_c5_a_whirlpool_pulls_hurts_in_its_eye_and_lets_a_swimmer_out(site, context):
    page = open_game(site, context)
    start(page)
    got = page.evaluate("""() => { const a = { x: 0, y: 0, r: P.r * 6 }, aja = (x, ui) => { P.x = x; P.y = 0; P.vx = P.vy = 0; P.hp = P.max; for (let i = 0; i < 600; i++) { aika += 1 / 60; P.wx = ui * P.x / (Math.hypot(P.x, P.y) || 1); P.wy = ui * P.y / (Math.hypot(P.x, P.y) || 1); liikuta(P, 1 / 60); ime(a, 1 / 60); } return [Math.hypot(P.x, P.y), P.hp < P.max]; };
      return [aja(a.r * 0.8, 0), aja(a.r * 0.5, 1), a.r]; }""")
    (still, hurt), (swam, _), r = got
    assert still < r * 0.3 and hurt and swam > r


def test_c5_ice_is_solid_and_the_water_slippery(site, context):
    page = open_game(site, context)
    start(page)
    got = page.evaluate("""() => { const liuku = v => { P.reitti = [v, v, v]; P.h = 0; P.vx = 100; P.vy = P.wx = P.wy = 0; liikuta(P, 0.1); return P.vx; }, l = [liuku('lahde'), liuku('jaa')];
      P.x = 15; P.y = 0; kohmeta({ x: 0, y: 0, r: 30 }); return [...l, P.x, P.hidas]; }""")
    assert got[1] > got[0] * 1.2 and got[2] > 30 and got[3] > 0


def test_c5_a_thicket_hides_the_player(site, context):
    page = open_game(site, context)
    start(page)
    chased = page.evaluate("""() => [[], [{ x: 0, y: 0, r: 60, vesi: 'metsa' }]].map(l => { aukot = l; P.reitti = ['metsa', 'metsa', 'metsa']; P.x = P.y = 0; const o = uusiOlio(P.r * 5, 0, 0);
      Object.assign(o, { peto: true, vaanii: false, nako: 1, rynnii: 1, lepo: 0, hyokkays: 1, r: P.r }); oliot = [P, o]; ajattele(o, 0.01); return o.jahti > 0; })""")
    assert chased == [True, False]


def test_c5_the_deep_is_dark_and_hunters_see_less_far(site, context):
    page = open_game(site, context, size={"width": 360, "height": 740})
    start(page)
    light, deep = page.evaluate("""() => ['lahde', 'syvyys'].map(v => { P.reitti = [v, v, v]; P.x = P.y = 0; oliot = [P]; piirra(); const corner = Math.max(...g.getImageData(5, 5, 1, 1).data.slice(0, 3));
      const o = uusiOlio(P.r * 6, 0, 0); Object.assign(o, { peto: true, vaanii: false, nako: 1, rynnii: 1, lepo: 0, hyokkays: 1, r: P.r }); oliot = [P, o]; ajattele(o, 0.01); return [corner, o.jahti > 0]; })""")
    assert light[0] > 60 and deep[0] < 40 and [light[1], deep[1]] == [True, False] and page.errors == []


def test_c2_a_shield_stops_what_comes_from_its_side(site, context):
    page = open_game(site, context)
    start(page)
    lost = page.evaluate("""() => { P.paikat.push({ k: 'kilpi', a: 1.57, s: 1 }); paivitaPelaaja(); P.h = 0; return [[0, 50], [50, 0]].map(([x, y], i) => { const h = P.hp; vahingoita(P, { x: P.x + x, y: P.y + y }, 1, 'k' + i); return h - P.hp; }); }""")
    assert lost[0] < 0.5 and lost[1] == pytest.approx(1)


def test_c2_a_scope_a_lantern_and_a_tentacle(site, context):
    page = open_game(site, context)
    start(page)
    got = page.evaluate("""() => { const a = nako(), osa = (k, a) => { P.paikat = [{ k: 'leuka', a: 0, s: 1 }, { k, a, s: 1 }]; paivitaPelaaja(); P.h = 0; P.x = P.y = 0; }, out = [];
      osa('silma', 1); out.push(nako() > a * 1.1);
      const o = Object.assign(uusiOlio(P.r * 4, 0, 0), { peto: false }); oliot = [P, o]; ajattele(o, 0.01); const pois = o.wx; osa('valo', 1); ajattele(o, 0.01); out.push(pois, o.wx);
      osa('lonkero', 0); Object.assign(o, { x: P.r * 3, y: 0, vx: 0, vy: 0, r: 5 }); omatAskel(0.1); out.push(o.vx); return out; }""")
    assert got[0] is True and got[2] < 0 and got[3] < 0


def test_c5_a_vent_warns_then_burns_hunters_too(site, context):
    page = open_game(site, context)
    page.click("#levansyoja")
    got = page.evaluate("""() => { P.reitti = ['lahde', 'syvyys', 'jaa']; P.suoja = 0; const o = Object.assign(uusiOlio(10, 0, 0), { hp: 9, max: 9, kuuma: false }); oliot = [P, o]; kam.x = kam.y = P.x = P.y = 0;
      const a = { x: 0, y: 0, t: 0, r: 40, ika: 0, vesi: 'lahde' }; aukot = [a]; const at = [0, 0]; for (let i = 0; i < 300 && !at[1]; i++) { vedenAskel(1 / 60); if (!at[0] && aukonVaihe(a) === 1) at[0] = i; if (P.hp < P.max) at[1] = i; } return [at[1] - at[0], o.hp < 9]; }""")
    assert got[0] >= 85 and got[1]


def test_c6_a_save_from_the_first_version_goes_on(site, context):
    page = open_game(site, context, SAVE, key=OLD_KEY)
    page.click("#jatkaPeli")
    got = page.evaluate("({ keho: P.keho, s: P.paikat.map(p => p.s), m: P.muutokset, r: P.reitti.length, k: P.koot })")
    assert got == {"keho": [1] * 5, "s": [1, 1], "m": [], "r": 3, "k": 2} and page.errors == []
    page.evaluate("P.ruoka = 20")
    page.reload()
    assert saved(page)["ruoka"] == 20 and json.loads(page.evaluate("k => localStorage.getItem(k)", OLD_KEY)) == SAVE  # the old one is left as it was
    page.click("#jatkaPeli")
    assert page.evaluate("P.ruoka") == 20


def test_c1_parts_found_in_the_first_version_use_up_no_choices(site, context):
    parts = ["leuka", "siima", "siivila", "karvat", "piikki", "myrkky", "suihku", "sahko", "karsa"]
    page = open_game(site, context, {**SAVE, "loydetyt": parts}, key=OLD_KEY)
    page.click("#jatkaPeli")
    page.evaluate(EMPTY)
    assert page.evaluate("() => { koteloAika = 0; kotelonAskel(0.1); return !!kotelo; }")
    page.evaluate("() => { tarjolla = ['kuori']; naytaValinta(); valitse('kuori'); }")
    page.reload()
    page.click("#jatkaPeli")
    assert page.evaluate("[P.valintoja, P.loydetyt.length]") == [1, 9]


def test_c2_the_second_life_is_spent_after_closing_too(site, context):
    page = open_game(site, context, {**SAVE, "muutokset": ["henki"]})
    page.click("#jatkaPeli")
    page.evaluate(EMPTY)
    assert page.evaluate("() => { P.hp = 0; kuole(P); const a = !!P.kuollut; tallenna(); return a; }") is False
    page.reload()
    page.click("#jatkaPeli")
    page.evaluate(EMPTY)
    assert page.evaluate("() => { P.hp = 0; kuole(P); return !!P.kuollut; }")


@pytest.mark.parametrize("hit", ["tormaykset()", "P.muutokset.push('nahka'); pilvet = []; vahingoita(P, o, 0.1, 'x')"])
def test_c2_a_kill_by_the_players_poison_or_skin_counts(site, context, hit):
    page = open_game(site, context)
    start(page)
    assert page.evaluate("""() => { P.muutokset = ['jano']; const o = Object.assign(uusiOlio(300, 0, 0), { osat: [], hp: 0.01 }); oliot = [P, o];
      pilvet = [{ x: 300, y: 0, r: 20, kasvu: 0, ika: 0, kuka: P, teho: 1 }]; %s; kuole(o); return P.huuma; }""" % hit) == 4


def test_c5_ice_pushes_a_shell_out_to_where_it_can_be_reached(site, context):
    page = open_game(site, context)
    start(page)
    assert page.evaluate("() => { kotelo = { x: 5, y: 0 }; kohmeta({ x: 0, y: 0, r: 40 }); return kotelo.x; }") > 40


def test_c6_shape_sizes_changes_and_waters_come_back(site, context):
    save = {**SAVE, "keho": [1.2, 1, 0.8, 1, 1], "muutokset": ["parvi"], "reitti": ["syvyys", "lahde", "jaa"], "paikat": [{"k": "leuka", "a": 0, "s": 2}]}
    page = open_game(site, context, save)
    page.click("#jatkaPeli")
    page.reload()
    assert {k: saved(page)[k] for k in ("keho", "muutokset", "reitti", "paikat")} == {k: save[k] for k in ("keho", "muutokset", "reitti", "paikat")}


def test_c6_broken_values_fall_back_to_the_plain_ones(site, context):
    page = open_game(site, context, {**SAVE, "keho": [9, 1, 1, 1, 1], "muutokset": ["toString"], "reitti": ["x"], "valintoja": -1, "paikat": [{"k": "leuka", "a": 0, "s": 7}]})
    page.click("#jatkaPeli")
    got = page.evaluate("({ keho: P.keho, m: P.muutokset, r: P.reitti.map(k => Object.hasOwn(VEDET, k)), v: P.valintoja, s: P.paikat.map(p => p.s), k: P.koot })")
    assert got == {"keho": [1] * 5, "m": [], "r": [True] * 3, "v": 0, "s": [1], "k": 2} and page.errors == []


@pytest.mark.parametrize("cards", [["kuori", "potku", "parvi"], ["kuori", "potku", "koti", "parvi"]])
@pytest.mark.parametrize("size", [{"width": 360, "height": 640}, {"width": 740, "height": 360}])
def test_c7_the_choice_and_the_editor_buttons_fit(site, context, size, cards):
    page = open_game(site, context, size=size)
    start(page)
    page.evaluate("k => { tarjolla = k; naytaValinta(); }", cards)
    boxes = [page.locator("#kortit .valinta").nth(i).bounding_box() for i in range(len(cards))]
    page.click("[data-k=parvi]")
    page.evaluate("() => { avaaMuokkaus(); valittuPaikka = 0; piirraMuokkaus(); }")
    buttons = [page.locator(s).bounding_box() for s in ("#isommaksi", "#pienemmaksi", "#poista")]
    for b in boxes + buttons:
        assert b["x"] >= 0 and b["y"] >= 0 and b["x"] + b["width"] <= size["width"] and b["y"] + b["height"] <= size["height"]
    a = page.evaluate("(() => { const A = asettelu(); return { tray: A.laatat[0].y, bars: A.sivu ? A.mitat + 17 : 0, low: A.sivu ? A.laatat[0].y : A.mitat - 7 }; })()")
    assert all(b["y"] >= a["bars"] and b["y"] + b["height"] <= a["low"] <= a["tray"] for b in buttons)


@pytest.mark.parametrize("diet", ["levansyoja", "lihansyoja"])
def test_b9_a_simple_player_reaches_land(site, context, diet):
    page = open_game(site, context)
    page.click("#" + diet)
    end = page.evaluate("""() => { const angle = { piikki: 0.7, siima: 3.14, karvat: 1.6, myrkky: 2.4, leuka: 0.4, siivila: 0.4, suihku: 3.14, sahko: 1.9, karsa: 0.9, kilpi: 1.2, valo: 0.6, silma: 1.3, lonkero: 0.5 };
      for (let i = 0; i < 60 * 1200 && tila !== 'ranta'; i++) {
        if (tila === 'valinta') valitse(tarjolla[0]);
        if (tila === 'muokkaus') { tila = 'peli'; }
        if (i % 12 === 0 && !P.kuollut) {
          for (const k of P.loydetyt) if (!P.paikat.some(q => q.k === k) && maaraNyt() < paikkoja()) { P.paikat.push({ k, a: angle[k], s: 1 }); paivitaPelaaja(); }
          const near = l => l.sort((a, b) => et(a, P) - et(b, P))[0], has = k => P.osat.some(o => o.k === k);
          const foe = near(oliot.filter(o => o.peto && samaMaailma(o) && o.r > P.r * 0.8 && et(o, P) < o.r + P.r * 3.5)), to = foe || kotelo || near(ruoat.filter(r => has(r.liha ? 'leuka' : 'siivila')));
          if (to) { const d = (et(to, P) || 1) * (foe ? -1 : 1); tatti = { id: 1, x: 0, y: 0, dx: (to.x - P.x) / d * 50, dy: (to.y - P.y) / d * 50 }; }
        }
        askel(1 / 60);
      } return [tila, P.koot]; }""")
    assert end == ["ranta", 4] and page.errors == []
