"""Alkulima v1 (#1161): a game like Spore's cell stage. The case numbers are those of "Acceptance v1" on the issue.

Chosen by Eero in the question box: eaten means hatching again nearby at the same size (A1), and the player
places the parts on the body (A2). His words for the game: "Tehään semmonen niinkun spore cell stage" (A3)."""

import json

import pytest

from conftest import ROOT, turn

URL = "games/alkulima/v2/"
KEY = "ai-pelit:alkulima:olio"
SAVE = {"koot": 2, "ruoka": 17, "paikat": [{"k": "leuka", "a": 0}, {"k": "siima", "a": 3.14}], "loydetyt": ["leuka", "siima", "piikki"],
        "hue": 222, "tilasto": {"leva": 3, "liha": 90, "kuoriutui": 1, "aika": 200}, "kaynyt": False}
# Empty water round the player, who is not protected: each test puts in what it needs. tayta() would fill it again.
EMPTY = """() => { oliot = [P]; ruoat = []; pilvet = []; kotelo = null; koteloAika = 1e9; P.suoja = 0; tayta = () => {}; P.vx = P.vy = 0; }"""
STEPS = "(n) => { for (let i = 0; i < n && tila === 'peli'; i++) askel(1 / 60); }"


def open_game(site, context, save=None, size=None):
    site.build(ROOT / "games")
    page = context.new_page()
    page.errors = []
    page.on("pageerror", lambda e: page.errors.append(str(e)))
    if size:
        page.set_viewport_size(size)
    page.goto(site.url + URL)
    if save is not None:
        page.evaluate("([k, v]) => localStorage.setItem(k, v)", [KEY, save if isinstance(save, str) else json.dumps(save)])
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
    assert page.evaluate("P.paikat.length") == page.evaluate("PAIKKOJA[0]") == 3


@pytest.mark.parametrize("angle,hurt", [(0, True), (3.14159, False)])
def test_a2_a_spike_hurts_only_where_it_sits(site, context, angle, hurt):
    page = open_game(site, context)
    start(page)
    lost = page.evaluate("""a => { P.paikat.push({ k: 'piikki', a }); paivitaPelaaja(); P.h = 0; const o = uusiOlio(P.r * 2, 0, 0);
      Object.assign(o, { osat: [], hp: 99, max: 99, r: 10 }); oliot.push(o); tormaykset(); return 99 - o.hp; }""", angle)
    assert (lost > 0) is hurt


def test_a2_a_tail_pushes_best_at_the_back(site, context):
    page = open_game(site, context)
    v = page.evaluate("[0, 1.6, Math.PI].map(a => ominaisuudet([{ k: 'siima', a }]).vauhti)")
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


def test_b3_every_part_is_found_at_its_size(site, context):
    page = open_game(site, context)
    start(page)
    found = page.evaluate("""() => { const out = []; for (let s = 0; s < 5; s++) { P.koot = s; for (let i = 0; i < 10; i++) { koteloAika = 0; kotelonAskel(0.1); if (!kotelo) break;
      if ((OSAT[kotelo.k].alku || 0) > s) out.push('early ' + kotelo.k); kotelo.x = P.x; kotelo.y = P.y; kotelonAskel(0.1); } out.push(P.loydetyt.length); } return out; }""")
    assert found == [5, 7, 9, 9, 9]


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
    assert page.evaluate("({ koot: P.koot, ruoka: P.ruoka, paikat: P.paikat, loydetyt: P.loydetyt, hue: P.hue })") == {k: SAVE[k] for k in ("koot", "ruoka", "paikat", "loydetyt", "hue")}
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
def test_b6_everything_fits(site, context, size):
    page = open_game(site, context, size=size)
    start(page)
    w, h = size["width"], size["height"]
    page.evaluate("avaaMuokkaus()")
    r = page.evaluate("""() => { const A = asettelu(), b = document.getElementById('valmis').getBoundingClientRect(); return { tiles: A.laatat.map(l => [l.x, l.y, l.x + l.w, l.y + l.h]), colours: A.varit.map(v => [v.x, v.y]),
      body: [A.cx - A.R * 1.5, A.cy - A.R * 1.75, A.cx + A.R * 1.5, A.cy + A.R * 2.2], button: [b.left, b.top, b.right, b.bottom] }; }""")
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


@pytest.mark.parametrize("diet", ["levansyoja", "lihansyoja"])
def test_b9_a_simple_player_reaches_land(site, context, diet):
    page = open_game(site, context)
    page.click("#" + diet)
    end = page.evaluate("""() => { const angle = { piikki: 0.7, siima: 3.14, karvat: 1.6, myrkky: 2.4, leuka: 0.4, siivila: 0.4, suihku: 3.14, sahko: 1.9, karsa: 0.9 };
      for (let i = 0; i < 60 * 1200 && tila !== 'ranta'; i++) {
        if (tila === 'muokkaus') { tila = 'peli'; }
        if (i % 12 === 0 && !P.kuollut) {
          for (const k of P.loydetyt) if (!P.paikat.some(q => q.k === k) && P.paikat.length < PAIKKOJA[P.koot]) { P.paikat.push({ k, a: angle[k] }); paivitaPelaaja(); }
          const near = l => l.sort((a, b) => et(a, P) - et(b, P))[0], has = k => P.osat.some(o => o.k === k);
          const foe = near(oliot.filter(o => o.peto && samaMaailma(o) && o.r > P.r * 0.8 && et(o, P) < o.r + P.r * 3.5)), to = foe || kotelo || near(ruoat.filter(r => has(r.liha ? 'leuka' : 'siivila')));
          if (to) { const d = (et(to, P) || 1) * (foe ? -1 : 1); tatti = { id: 1, x: 0, y: 0, dx: (to.x - P.x) / d * 50, dy: (to.y - P.y) / d * 50 }; }
        }
        askel(1 / 60);
      } return [tila, P.koot]; }""")
    assert end == ["ranta", 4] and page.errors == []
