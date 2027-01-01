"""Kartalle! v3 (#1137, #1144): practise placing the school sheet's 15 cities, and every country with its flag, on the map."""
import json
import shutil

import pytest

from conftest import ROOT, turn

URL = "games/kaupungit/v3/"
KEY = "ai-pelit:kaupungit:"
CITIES = {"Rovaniemi", "Kemijärvi", "Kemi", "Oulu", "Kajaani", "Kokkola", "Vaasa", "Lieksa", "Kuopio", "Jyväskylä",
          "Joensuu", "Tampere", "Turku", "Helsinki", "Maarianhamina"}   # the owner's sheet
SIZES = [{"width": w, "height": h} for w, h in [(360, 640), (360, 740), (390, 844), (740, 360)]]


def open_game(site, context, **saves):
    if not (site.games / "kaupungit").exists():
        shutil.copytree(ROOT / "games" / "kaupungit", site.games / "kaupungit")
        site.build()
    page = context.new_page()
    page.add_init_script("Element.prototype.requestFullscreen = () => Promise.resolve();")
    page.errors = []
    page.on("pageerror", lambda e: page.errors.append(str(e)))
    page.goto(site.url)
    page.evaluate("s => { for (const k in s) localStorage.setItem(k, s[k]); }", {KEY + k: json.dumps(v) for k, v in saves.items()})
    page.goto(site.url + URL)
    return page


def menu(page, name="Suomen kaupungit"):
    page.locator(".rivi b").get_by_text(name, exact=True).tap()


def still(page):
    page.wait_for_function("!liike")


def saved(page, name):
    return page.evaluate("k => JSON.parse(localStorage.getItem(k))", KEY + name)


def spot(page, city):
    return page.evaluate("c => { const r = $('kartta').getBoundingClientRect(), p = ruudulla(c); return [r.x + p[0], r.y + p[1]]; }", city)


def tap_dot(page, city):
    still(page)
    page.touchscreen.tap(*spot(page, city))


def name(page, city):
    return page.locator(f'.nimi[data-nimi="{city}"]')


def drag(page, start, end):
    page.mouse.move(*start)
    page.mouse.down()
    page.mouse.move(*end, steps=4)
    page.mouse.up()


def asked(page):
    page.wait_for_function("!oikein")
    return page.evaluate("tulos ? null : kysytty()")


def finish_practice(page, wrong=()):
    """Answers until the practice ends, missing each city in `wrong` once. Returns what was asked."""
    wrong, seen = set(wrong), []
    while t := asked(page):
        seen.append((t["c"], bool(t.get("uusi"))))
        if t["c"] in wrong and not t.get("uusi"):
            wrong.discard(t["c"])
            tap_dot(page, next(c for c in page.evaluate("pisteet()") if c != t["c"]))
        tap_dot(page, t["c"])
    return seen


def fill_test(page, swap=()):
    for c in page.evaluate("pisteet()"):
        name(page, c).tap()
        tap_dot(page, swap[1 - swap.index(c)] if c in swap else c)


def test_the_cities_of_the_sheet(site, context):
    page = open_game(site, context)
    assert set(page.evaluate("KAIKKI")) == CITIES
    assert page.evaluate("KARTAT.suomi.tasot.flatMap(t => t.kohteet).length") == 15
    menu(page)
    page.locator(".rivi").last.tap()
    assert page.evaluate("""KAIKKI.every(c => { const { x, y } = KAUPUNGIT[c];   // on land, give or take the simplified shore
      return [[0, 0], [5, 0], [-5, 0], [0, 5], [0, -5]].some(([a, b]) => document.querySelector('.suomi').isPointInFill(new DOMPoint(x + a, y + b))); })""")


def test_first_practice_shows_each_city_and_asks_it_twice(site, context):
    page = open_game(site, context)
    menu(page)
    page.get_by_text("Harjoitus 1").tap()
    seen = finish_practice(page)
    first = {"Helsinki", "Turku", "Tampere", "Oulu", "Rovaniemi"}
    for c in first:
        assert [new for city, new in seen if city == c] == [True, False, False]
    assert {c for c, _ in seen} == first
    assert "★★★" in page.locator("#ohje").inner_text()
    assert saved(page, "tahdet") == {"0": 3} and saved(page, "kesken2") is None
    page.get_by_text("Seuraavat kaupungit").tap()
    assert page.evaluate("pisteet().length") == 10
    assert not page.errors


def test_a_miss_teaches_the_place_and_comes_back(site, context):
    page = open_game(site, context, tahdet={"3": 3})
    menu(page)
    page.get_by_text("Kaikki 15").tap()
    c = asked(page)["c"]
    assert page.locator("#ohje").inner_text() == f"Missä on {c}?"
    assert page.locator("#merkit g text").count() == 0   # the map does not tell
    other = "Oulu" if c != "Oulu" else "Turku"
    tap_dot(page, other)
    assert f"Se oli {other}." in page.locator("#ohje").inner_text()
    assert page.locator(".tassa").get_attribute("data-c") == c
    page.reload()   # the miss is not forgotten
    tap_dot(page, c)
    assert page.evaluate("kierros.jono[2].c") == c
    asked(page)
    finish_practice(page)
    assert c in page.locator("#ohje").inner_text()
    assert saved(page, "tahdet") == {"3": 3}   # fewer stars never replace more


def test_drag_marks_the_nearest_dot_and_empty_places_do_nothing(site, context):
    page = open_game(site, context)
    menu(page)
    page.get_by_text("Harjoitus 1").tap()
    c = asked(page)["c"]
    box = name(page, c).bounding_box()
    start, (x, y) = (box["x"] + 20, box["y"] + 15), spot(page, c)
    drag(page, start, (x, box["y"] - 1) if c not in ("Helsinki", "Turku") else (350, 70))
    assert page.evaluate("kierros.tehty") == 0 and not page.evaluate("kierros.vaara")
    page.mouse.move(*start)
    page.mouse.down()
    page.mouse.move(x + 9, y - 8, steps=4)
    assert page.locator(".kohde").get_attribute("data-c") == c
    assert page.locator("#haamu").is_visible()
    page.mouse.up()
    assert page.evaluate("kierros.tehty") == 1


@pytest.mark.parametrize("size", SIZES, ids=lambda s: f"{s['width']}x{s['height']}")
def test_koe_tells_nothing_before_the_check(site, context, size):
    page = open_game(site, context)
    page.set_viewport_size(size)
    menu(page)
    page.locator(".rivi").last.tap()
    fill_test(page, swap=("Kemi", "Oulu"))
    assert page.locator(".vaarin, .oikein").count() == 0
    page.get_by_role("button", name="Tarkista", exact=True).tap()
    assert page.locator("#ohje").inner_text().startswith("13 / 15")
    assert sorted(page.locator(".vaarin").evaluate_all("gs => gs.map(g => g.dataset.c)")) == ["Kemi", "Oulu"]
    assert saved(page, "paras") == 13 and saved(page, "kesken2") is None
    page.get_by_text("Harjoittele väärät").tap()
    again = finish_practice(page)
    assert sorted(again) == [("Kemi", False), ("Kemi", True), ("Oulu", False), ("Oulu", True)]
    assert saved(page, "tahdet") is None
    page.get_by_text("Kokeeseen").tap()
    fill_test(page)
    page.get_by_role("button", name="Tarkista", exact=True).tap()
    assert "15 / 15" in page.locator("#ohje").inner_text()
    assert saved(page, "paras") == 15
    assert not page.errors


def test_koe_names_can_be_moved_and_survive_a_reload_and_a_turn(site, context):
    page = open_game(site, context)
    menu(page)
    page.locator(".rivi").last.tap()
    name(page, "Kemi").tap()
    tap_dot(page, "Oulu")
    name(page, "Oulu").tap()
    tap_dot(page, "Oulu")   # takes the place, Kemi goes back
    assert saved(page, "kesken2")["paikat"] == {"Oulu": "Oulu"}
    assert name(page, "Kemi").is_visible() and not name(page, "Oulu").is_visible()
    drag(page, spot(page, "Oulu"), spot(page, "Vaasa"))
    assert saved(page, "kesken2")["paikat"] == {"Vaasa": "Oulu"}
    page.reload()
    turn(page, {"width": 740, "height": 360})
    page.wait_for_function("""() => { const { width, height } = $('kartta').getBoundingClientRect();   // measured after the turn
      return height === 360 && width < 500 && Math.abs(2 * mitat.oy + 1175 * mitat.s - height) < 1; }""")
    assert page.locator('[data-c="Vaasa"] text').text_content() == "Oulu"
    drag(page, spot(page, "Vaasa"), (720, 340))   # dropped off the map: back among the names
    assert saved(page, "kesken2")["paikat"] == {}
    page.locator("#pois").tap()
    assert page.locator("#valikko").is_visible() and saved(page, "kesken2") is None


@pytest.mark.parametrize("size", SIZES, ids=lambda s: f"{s['width']}x{s['height']}")
def test_everything_fits(site, context, size):
    page = open_game(site, context)
    page.set_viewport_size(size)
    fits = """sel => [...document.querySelectorAll(sel)].filter(e => { const r = e.getBoundingClientRect();
      return r.width && (r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight); }).map(e => e.textContent)"""
    assert page.evaluate(fits, "h1, .rivi") == []
    menu(page)
    chip = {"x": 0, "y": 0, "width": 100, "height": 40}
    assert page.evaluate(fits, "h1, .rivi") == []
    top = page.locator("h1").bounding_box()
    assert top["y"] >= chip["height"] or top["x"] >= chip["width"]
    page.locator(".rivi").last.tap()
    assert page.evaluate(fits, ".nimi, circle, #pois") == []
    fill_test(page)
    page.get_by_role("button", name="Tarkista", exact=True).tap()
    assert page.evaluate(fits, "#merkit text, #alue button, circle") == []
    assert page.evaluate("""() => { const k = $('kartta').getBoundingClientRect(); return [...document.querySelectorAll('#merkit g text')]
      .filter(e => e.getBoundingClientRect().bottom > k.bottom + 4).map(e => e.textContent); }""") == []
    # No name lies over another or over a dot that is not its own.
    assert page.evaluate("""() => { const hit = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 3 && b.top < a.bottom - 3;
      const gs = [...document.querySelectorAll('#merkit g')], box = e => e.getBoundingClientRect();
      return gs.flatMap(g => gs.filter(h => h !== g && (hit(box(g.querySelector('text')), box(h.querySelector('circle')))
        || hit(box(g.querySelector('text')), box(h.querySelector('text'))))).map(h => g.dataset.c + '/' + h.dataset.c)); }""") == []


AREAS = "Object.keys(KARTAT).filter(a => a !== 'suomi').flatMap(a => KARTAT[a].alueet.map((_, i) => [a, i]))"


def test_every_country_is_on_one_map_with_its_name_and_flag(site, context):
    page = open_game(site, context)
    countries = page.evaluate("Object.values(MAANOSAT).flatMap(m => m.tasot.flatMap(t => t.kohteet))")
    assert len(countries) == len(set(countries)) == 196   # the UN's 193, the Vatican, Palestine and Kosovo
    assert set(countries) == set(page.evaluate("MAAT"))
    assert page.evaluate("Object.values(MAANOSAT).every(m => m.tasot.every(t => t.kohteet.every(c => m.paikat[c] && (m.muodot[c] || m.paikat[c][2]))))")
    # The flag picture is in the same order as the names: a few flags known by their colours.
    colours = page.evaluate("""async () => { const i = new Image(); i.src = 'liput.webp'; await i.decode();
      const k = document.createElement('canvas'); k.width = i.width; k.height = i.height; const x = k.getContext('2d'); x.drawImage(i, 0, 0);
      const at = (c, a, b) => { const [u, v] = lipunPaikka(c), p = x.getImageData(u * 96 + a * 96, v * 72 + b * 72, 1, 1).data;
        return p[0] > 200 && p[1] > 200 && p[2] > 200 ? 'white' : p[0] > p[2] + 60 && p[1] < 110 ? 'red' : p[1] > p[0] + 40 && p[1] > p[2] + 40 ? 'green' : p[2] > p[0] + 60 ? 'blue' : 'other'; };
      return [at('FI', .05, .1), at('FI', .05, .5), at('JP', .5, .5), at('JP', .05, .1), at('IT', .1, .5), at('IT', .9, .5), at('SO', .1, .1), at('TO', .9, .8)]; }""")
    assert colours == ["white", "blue", "red", "white", "green", "red", "blue", "red"]


@pytest.mark.parametrize("size", SIZES, ids=lambda s: f"{s['width']}x{s['height']}")
def test_every_country_can_be_hit_and_every_name_fits(site, context, size):
    page = open_game(site, context)
    page.set_viewport_size(size)
    for name_of_map, n in page.evaluate(AREAS):
        page.evaluate("([a, i]) => { aloita({ kartta: a, koe: true, alue: i, paikat: {}, vaarat: [] }); mittaa(false); }", [name_of_map, n])
        where = f"{name_of_map} {n}"
        missed = page.evaluate("""() => { const r = $('kartta').getBoundingClientRect();
          return pisteet().filter(c => { const [x, y] = ruudulla(c); return x < 0 || y < 0 || x > r.width || y > r.height || lahin(r.left + x, r.top + y) !== c; }); }""")
        assert missed == [], where
        assert page.evaluate("""() => [...document.querySelectorAll('.nimi:not(#haamu), #alue')].filter(e => { const b = e.getBoundingClientRect();
          return b.left < 0 || b.right > innerWidth || b.bottom > innerHeight; }).map(e => e.textContent)""") == [], where
        page.evaluate("() => { for (const c of pisteet()) { valittu = c; sijoita(c); } tarkista(); mittaa(false); }")
        assert page.evaluate("""() => { const k = $('kartta').getBoundingClientRect(), box = e => e.getBoundingClientRect();
          const hit = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
          const laput = [...document.querySelectorAll('.lappu rect')].map(box), pisteet = [...document.querySelectorAll('#merkit circle')].map(box);
          const chip = { left: 0, top: 0, right: 70, bottom: 34 };
          return [laput.length, laput.filter((a, i) => hit(a, chip) || a.left < k.left || a.top < k.top || a.right > k.right || a.bottom > k.bottom
            || laput.some((b, j) => j > i && hit(a, b)) || pisteet.some(b => hit(a, b))).length]; }""") == [page.evaluate("pisteet().length"), 0], where
    assert not page.errors


def test_a_country_never_goes_without_its_flag(site, context):
    page = open_game(site, context)
    menu(page, "Eurooppa")
    page.get_by_text("Länsi-Balkan").tap()
    c = asked(page)["c"]
    still(page)
    assert page.locator("#ohje").inner_text().startswith("Tässä on ")
    assert name(page, c).locator(".lippu").count() == 1 and page.locator(f'.lappu[data-lappu="{c}"] image').count() == 1
    box = name(page, c).bounding_box()
    page.mouse.move(box["x"] + 20, box["y"] + 20)
    page.mouse.down()
    page.mouse.move(*spot(page, c), steps=4)
    assert page.locator("#haamu .lippu").is_visible()
    assert "kohde" in page.locator(f'#pohja [data-c="{c}"]').get_attribute("class")
    page.mouse.up()
    assert page.evaluate("kierros.tehty") == 1
    finish_practice(page)
    assert page.locator(".lappu image").count() == 8
    assert saved(page, "tahdet-eurooppa") == {"4": 3} and saved(page, "tahdet") is None


def test_a_missed_country_is_shown_and_the_map_moves_to_each_question(site, context):
    page = open_game(site, context)
    page.evaluate("harjoittele('aasia', 7, [{ c: 'PH' }, { c: 'TR' }, { c: 'IQ' }])")
    assert page.locator("#ohje").inner_text() == "Missä ovat Filippiinit?"
    assert page.locator(".lappu").count() == 0
    tap_dot(page, "ID")
    assert page.locator("#ohje").inner_text() == "Se oli Indonesia. Filippiinit ovat tässä."
    tap_dot(page, "PH")
    page.wait_for_function("!oikein")
    still(page)
    assert page.evaluate("alue().nimi") == "Lähi-itä" and page.evaluate("kierros.jono[2].c") == "PH"
    assert [c for c, _ in finish_practice(page)] == ["TR", "IQ", "PH"]
    assert "Filippiinit" in page.locator("#ohje").inner_text()


def test_the_map_glides_also_when_the_tray_changes_its_height(site, context):
    page = open_game(site, context)
    page.evaluate("harjoittele('afrikka', 8, [{ c: 'DZ' }, { c: 'CD' }, { c: 'DZ' }])")
    still(page)
    steps = page.evaluate("""async () => { const korkeus = () => $('kartta').getBoundingClientRect().height, ennen = korkeus(), nahty = new Set();
      sijoita('DZ'); while (oikein) await new Promise(requestAnimationFrame);
      while (liike) { nahty.add(mitat.s); await new Promise(requestAnimationFrame); }
      return [korkeus() !== ennen, nahty.size, Math.abs(mitat.s - sovitus().s) < 1e-9]; }""")
    assert steps[0] and steps[1] > 3 and steps[2], steps


def test_a_tap_on_a_name_never_places_it_while_the_map_glides(site, context):
    page = open_game(site, context)
    page.evaluate("harjoittele('suomi', 0)")
    assert page.evaluate("""() => { koe('suomi'); const r = $('kartta').getBoundingClientRect();
      mitat = { ...mitat, oy: mitat.oy + 60 };   // as in the middle of a glide: Helsinki is under the names
      const [x, y] = ruudulla('Helsinki'); return [r.top + y > r.bottom, lahin(r.left + x, r.top + y)]; }""") == [True, None]


def test_the_test_of_a_continent_goes_area_by_area(site, context):
    page = open_game(site, context, kesken={"koe": True, "paikat": {"Oulu": "Oulu"}}, tahdet={"0": 3, "1": 2})
    assert "★ 5 / 12" in page.locator(".rivi").first.inner_text()   # v1's stars are still there
    menu(page, "Etelä-Amerikka")
    page.locator(".rivi").last.tap()
    fill_test(page, swap=("CO", "VE"))
    assert page.locator(".vaarin, .oikein").count() == 0
    page.get_by_role("button", name="Tarkista", exact=True).tap()
    assert page.locator("#ohje").inner_text() == "Pohjoisosa: 4 / 6 oikein. Punaiset väärin."
    page.reload()   # goes on from the next area, the misses kept
    fill_test(page)
    page.get_by_role("button", name="Tarkista", exact=True).tap()
    assert page.locator("#ohje").inner_text() == "Yhteensä 10 / 12 oikein."
    assert saved(page, "paras-etela-amerikka") == 10 and saved(page, "paras") is None
    page.get_by_text("Harjoittele väärät").tap()
    assert sorted({c for c, _ in finish_practice(page)}) == ["CO", "VE"]
    page.locator("#pois").tap()
    assert page.locator("h1").inner_text() == "Etelä-Amerikka"
    page.get_by_text("Kaikki kartat").tap()
    assert page.locator("h1").inner_text() == "Kartalle!"
    assert saved(page, "kesken") == {"koe": True, "paikat": {"Oulu": "Oulu"}}   # v1's own round is left alone
    assert not page.errors


ROUNDS = ["harjoittele('suomi', 3)", "koe('suomi')", "harjoittele('eurooppa', 0)", "koe('eurooppa')"]


@pytest.mark.parametrize("size", SIZES, ids=lambda s: f"{s['width']}x{s['height']}")
def test_map_ends_at_the_panel_and_names_stay_off_the_bottom_edge(site, context, size):
    page = open_game(site, context)
    page.set_viewport_size(size)
    for start in ROUNDS:
        page.evaluate(start)
        kartta, alue = (page.locator(s).bounding_box() for s in ("#kartta", "#alue"))
        if size["width"] < size["height"]:
            assert kartta["y"] == 56 and abs(kartta["y"] + kartta["height"] - alue["y"]) < 1, start
        else:
            assert kartta["height"] == size["height"] and abs(kartta["width"] - alue["x"]) < 1, start
        # A drag up from a name must not start the phone's own swipe from the bottom edge.
        low = max(b["y"] + b["height"] for b in (n.bounding_box() for n in page.locator("#nimet .nimi").all()))
        assert size["height"] - low >= (28 if start.startswith("koe") else 48), start
    # Safari sizes an svg that is itself a grid item by the whole grid; Chromium does not, so the cure is pinned.
    assert page.locator("#kartta").evaluate("e => getComputedStyle(e.parentElement).display") == "block"


@pytest.mark.parametrize("size", SIZES, ids=lambda s: f"{s['width']}x{s['height']}")
def test_a_tap_on_a_name_never_places_it_on_a_dot_nearby(site, context, size):
    page = open_game(site, context)
    page.set_viewport_size(size)
    page.evaluate("harjoittele('suomi', 3)")
    for c in CITIES:
        page.evaluate("c => { kierros.jono = [{ c }]; piirra(); }", c)
        name(page, c).tap()
        assert page.evaluate("[kierros.tehty, kierros.vaara]") == [0, None]
    page.evaluate("koe('suomi')")
    for c in CITIES:
        name(page, c).tap()
        assert page.evaluate("[valittu, kierros.paikat]") == [c, {}]
