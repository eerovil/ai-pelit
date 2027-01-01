"""Kaupungit kartalle v2 (#1137, #1144): practise placing the school sheet's 15 cities on the map of Finland."""
import json
import shutil

import pytest

from conftest import ROOT, turn

URL = "games/kaupungit/v2/"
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


def saved(page, name):
    return page.evaluate("k => JSON.parse(localStorage.getItem(k))", KEY + name)


def spot(page, city):
    return page.evaluate("c => { const r = $('kartta').getBoundingClientRect(), p = ruudulla(c); return [r.x + p[0], r.y + p[1]]; }", city)


def tap_dot(page, city):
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
    for c in CITIES:
        name(page, c).tap()
        tap_dot(page, swap[1 - swap.index(c)] if c in swap else c)


def test_the_cities_of_the_sheet(site, context):
    page = open_game(site, context)
    assert set(page.evaluate("KAIKKI")) == CITIES
    assert page.evaluate("TASOT.flat().length") == 15
    page.locator(".rivi").last.tap()
    assert page.evaluate("""KAIKKI.every(c => { const { x, y } = KAUPUNGIT[c];   // on land, give or take the simplified shore
      return [[0, 0], [5, 0], [-5, 0], [0, 5], [0, -5]].some(([a, b]) => document.querySelector('.suomi').isPointInFill(new DOMPoint(x + a, y + b))); })""")


def test_first_practice_shows_each_city_and_asks_it_twice(site, context):
    page = open_game(site, context)
    page.get_by_text("Harjoitus 1").tap()
    seen = finish_practice(page)
    first = {"Helsinki", "Turku", "Tampere", "Oulu", "Rovaniemi"}
    for c in first:
        assert [new for city, new in seen if city == c] == [True, False, False]
    assert {c for c, _ in seen} == first
    assert "★★★" in page.locator("#ohje").inner_text()
    assert saved(page, "tahdet") == {"0": 3} and saved(page, "kesken") is None
    page.get_by_text("Seuraavat kaupungit").tap()
    assert page.evaluate("pisteet().length") == 10
    assert not page.errors


def test_a_miss_teaches_the_place_and_comes_back(site, context):
    page = open_game(site, context, tahdet={"3": 3})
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
    page.locator(".rivi").last.tap()
    fill_test(page, swap=("Kemi", "Oulu"))
    assert page.locator(".vaarin, .oikein").count() == 0
    page.get_by_role("button", name="Tarkista", exact=True).tap()
    assert page.locator("#ohje").inner_text().startswith("13 / 15")
    assert sorted(page.locator(".vaarin").evaluate_all("gs => gs.map(g => g.dataset.c)")) == ["Kemi", "Oulu"]
    assert saved(page, "paras") == 13 and saved(page, "kesken") is None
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
    page.locator(".rivi").last.tap()
    name(page, "Kemi").tap()
    tap_dot(page, "Oulu")
    name(page, "Oulu").tap()
    tap_dot(page, "Oulu")   # takes the place, Kemi goes back
    assert saved(page, "kesken")["paikat"] == {"Oulu": "Oulu"}
    assert name(page, "Kemi").is_visible() and not name(page, "Oulu").is_visible()
    drag(page, spot(page, "Oulu"), spot(page, "Vaasa"))
    assert saved(page, "kesken")["paikat"] == {"Vaasa": "Oulu"}
    page.reload()
    turn(page, {"width": 740, "height": 360})
    page.wait_for_function("""() => { const { width, height } = $('kartta').getBoundingClientRect();   // measured after the turn
      return height === 360 && width < 500 && Math.abs(2 * mitat.oy + 1175 * mitat.s - height) < 1; }""")
    assert page.locator('[data-c="Vaasa"] text').text_content() == "Oulu"
    drag(page, spot(page, "Vaasa"), (720, 340))   # dropped off the map: back among the names
    assert saved(page, "kesken")["paikat"] == {}
    page.locator("#pois").tap()
    assert page.locator("#valikko").is_visible() and saved(page, "kesken") is None


@pytest.mark.parametrize("size", SIZES, ids=lambda s: f"{s['width']}x{s['height']}")
def test_everything_fits(site, context, size):
    page = open_game(site, context)
    page.set_viewport_size(size)
    fits = """sel => [...document.querySelectorAll(sel)].filter(e => { const r = e.getBoundingClientRect();
      return r.width && (r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight); }).map(e => e.textContent)"""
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


@pytest.mark.parametrize("row", [0, 4], ids=["practice", "koe"])
@pytest.mark.parametrize("size", SIZES, ids=lambda s: f"{s['width']}x{s['height']}")
def test_map_ends_at_the_panel_and_names_stay_off_the_bottom_edge(site, context, size, row):
    page = open_game(site, context)
    page.set_viewport_size(size)
    page.locator(".rivi").nth(row).tap()
    kartta, alue = (page.locator(s).bounding_box() for s in ("#kartta", "#alue"))
    if size["width"] < size["height"]:
        assert kartta["y"] == 56 and abs(kartta["y"] + kartta["height"] - alue["y"]) < 1
    else:
        assert kartta["height"] == size["height"] and abs(kartta["width"] - alue["x"]) < 1
    # Safari sizes an svg that is itself a grid item by the whole grid; Chromium does not, so the cure is pinned.
    assert page.locator("#kartta").evaluate("e => getComputedStyle(e.parentElement).display") == "block"
    # A drag up from a name must not start the phone's own swipe from the bottom edge.
    assert all(size["height"] - b["y"] - b["height"] >= (36 if row else 48) for b in (n.bounding_box() for n in page.locator(".nimi").all()))


@pytest.mark.parametrize("size", SIZES, ids=lambda s: f"{s['width']}x{s['height']}")
def test_a_tap_on_a_name_never_places_it_on_a_dot_nearby(site, context, size):
    page = open_game(site, context)
    page.set_viewport_size(size)
    page.get_by_text("Kaikki 15").tap()
    for c in CITIES:
        page.evaluate("c => { kierros.jono = [{ c }]; piirra(); }", c)
        name(page, c).tap()
        assert page.evaluate("[kierros.tehty, kierros.vaara]") == [0, None]
    page.locator("#pois").tap()
    page.locator(".rivi").last.tap()
    for c in CITIES:
        name(page, c).tap()
        assert page.evaluate("[valittu, kierros.paikat]") == [c, {}]
