"""The shelf once there are many games (#523): one short row per game, athletics events too, a
search box, buttons (Kaikki, Uudet, Päivitetyt, then the categories) and the phone's recently
played games on top. Kaikki and the categories mix the week's most played with the latest
updated (#1058); the old sort menu is gone."""

import json
from datetime import date, timedelta

import pytest

from conftest import game_page, make_game, wait_for_worker


def rows(page):
    return page.eval_on_selector_all(".shelf-rows > .shelf-row", "cs => cs.map(c => c.dataset.slug)")


def shelf(site, context, totals, week=None):
    # Orava came first but has the newest version: Uudet and Päivitetyt part there.
    make_game(site.games, "orava", [game_page("v1"), game_page("v2")], dates=["2026-01-01", "2026-06-01"],
              title="Orava", category="seikkailu")
    make_game(site.games, "aita", [game_page("v1")], dates=["2026-02-01"], group="yleisurheilu", title="Aita")
    make_game(site.games, "keihastesti", [game_page("v1")], dates=["2026-03-01"], group="yleisurheilu", title="Keihäs")
    make_game(site.games, "ankka", [game_page("v1")], dates=["2026-04-01"], title="Ankka", category="pallo")
    make_game(site.games, "zorro", [game_page("v1")], dates=["2026-05-01"], title="Zorro", category="vauhti")
    site.build()

    def api(route):
        counts = {"games": totals} if week is None else {"games": totals, "recent": week}
        body = counts if route.request.url.split("?")[0].endswith("/api/plays") else {}
        route.fulfill(status=200, content_type="application/json", body=json.dumps(body))
    context.route("**/api/**", api)
    page = context.new_page()
    page.goto(site.url)
    page.wait_for_selector(".shelf-row")
    return page


def press(page, cat):
    page.click(f'.shelf-button[data-cat="{cat}"]')
    assert page.locator(f'.shelf-button[data-cat="{cat}"]').get_attribute("aria-pressed") == "true"


def test_each_button_lists_its_games_in_its_own_order(site, context):
    page = shelf(site, context, {"orava": 20, "aita": 30, "keihastesti": 5, "ankka": 1})
    page.wait_for_selector('.shelf-row[data-slug="orava"] .plays:text("pelattu 20 kertaa")')
    # No sort menu any more: the buttons are the orders.
    assert page.locator(".top select").count() == 0
    assert page.eval_on_selector_all(".shelf-button", "bs => bs.map(b => b.textContent)") == [
        "Kaikki", "Uudet", "Päivitetyt", "Yleisurheilu", "Pallo ja maali", "Vauhti", "Seikkailu"]
    # Kaikki: every game its own row, by its place in plays and its place in updates together.
    assert page.locator('.shelf-button[data-cat=""]').get_attribute("aria-pressed") == "true"
    assert rows(page) == ["orava", "aita", "zorro", "ankka", "keihastesti"]
    press(page, "uudet")
    assert rows(page) == ["zorro", "ankka", "keihastesti", "aita", "orava"]
    press(page, "paivitetyt")
    assert rows(page) == ["orava", "zorro", "ankka", "keihastesti", "aita"]
    press(page, "yleisurheilu")
    assert rows(page) == ["aita", "keihastesti"]
    press(page, "")
    assert len(rows(page)) == 5
    # A row is short: the name, version, plays and ▶, no description.
    assert [t for t in page.locator('.shelf-row[data-slug="orava"]').inner_text().split("\n") if t.strip()] == [
        "Orava", "v2 · pelattu 20 kertaa", "▶"]
    assert page.get_attribute('.shelf-row[data-slug="orava"] a.play', "href") == "games/orava/v2/"


def test_new_counts_reorder_kaikki_but_not_paivitetyt(site, context):
    totals = {}
    page = shelf(site, context, totals)
    assert rows(page) == ["orava", "zorro", "ankka", "keihastesti", "aita"]
    totals["aita"] = 9
    page.reload()
    page.wait_for_function("[...document.querySelectorAll('.shelf-rows > .shelf-row')].findIndex(r => r.dataset.slug === 'aita') < 4")
    assert rows(page) == ["orava", "zorro", "aita", "ankka", "keihastesti"]
    press(page, "paivitetyt")
    totals["zorro"] = 50
    page.reload()
    page.wait_for_selector('.shelf-row[data-slug="zorro"] .plays:text("pelattu 50 kertaa")')
    assert rows(page) == ["orava", "zorro", "ankka", "keihastesti", "aita"]


def test_the_default_order_lifts_the_weeks_most_played_and_the_latest_updated(site, context):
    # Aita was the all-time favourite, but nobody played it this week and its update is the oldest.
    totals, week = {"aita": 900, "keihastesti": 40, "ankka": 10}, {"keihastesti": 30, "ankka": 5}
    page = shelf(site, context, totals, week)
    page.wait_for_selector('.shelf-row[data-slug="aita"] .plays:text("pelattu 900 kertaa")')
    # Keihäs leads the week, Orava the updates; Aita is last. The row still shows all plays.
    order = ["orava", "keihastesti", "ankka", "zorro", "aita"]
    assert rows(page) == order
    # A category and a search keep the same order.
    press(page, "yleisurheilu")
    assert rows(page) == ["keihastesti", "aita"]
    press(page, "")
    page.fill(".shelf-search", "a")
    assert rows(page) == [s for s in order if s in rows(page)] and len(rows(page)) > 2
    page.fill(".shelf-search", "")
    # Offline the last known order stays.
    wait_for_worker(page)
    context.set_offline(True)
    try:
        context.unroute("**/api/**")
        page.reload()
        page.wait_for_selector(".shelf-row")
        assert rows(page) == order
    finally:
        context.set_offline(False)


def test_a_ribbon_tells_a_fresh_update_and_a_new_game(site, context):
    ago = lambda n: str(date.today() - timedelta(days=n))
    make_game(site.games, "tuore", [game_page("v1"), game_page("v2")], dates=["2026-01-01", ago(0)])
    make_game(site.games, "eilinen", [game_page("v1"), game_page("v2")], dates=["2026-01-01", ago(1)])
    make_game(site.games, "vanhempi", [game_page("v1"), game_page("v2")], dates=["2026-01-01", ago(2)])
    make_game(site.games, "uutuus", [game_page("v1")], dates=[ago(0)], title="Uutuus jolla on oikein pitkä nimi hyllyssä")
    page = shelf(site, context, {})
    page.set_viewport_size({"width": 360, "height": 740})
    seen = page.eval_on_selector_all(".shelf-row", "rs => Object.fromEntries(rs.map(r => [r.dataset.slug, r.querySelector('.ribbon')?.textContent]).filter(r => r[1]))")
    assert seen == {"tuore": "Uusi päivitys", "eilinen": "Uusi päivitys", "uutuus": "Uusi peli"}
    # A long name gives way: the ribbon stays whole, left of the play button.
    tag = page.locator('.shelf-row[data-slug="uutuus"] .ribbon').bounding_box()
    assert tag["x"] + tag["width"] <= page.locator('.shelf-row[data-slug="uutuus"] a.play').bounding_box()["x"]
    # Under Viimeksi pelatut too.
    page.evaluate("localStorage.setItem('ai-pelit:_hylly:viimeksi', JSON.stringify(['tuore', 'vanhempi']))")
    page.reload()
    page.wait_for_selector(".recent-games")
    assert page.locator('.recent[data-slug="tuore"] .ribbon').inner_text() == "Uusi päivitys"
    assert page.locator('.recent[data-slug="vanhempi"] .ribbon').count() == 0


def test_the_ribbon_goes_once_seen_and_comes_back_with_the_next_update(site, context):
    today = str(date.today())
    make_game(site.games, "eka", [game_page("v1"), game_page("v2")], dates=["2026-01-01", today])
    make_game(site.games, "toka", [game_page("v1"), game_page("v2")], dates=["2026-01-01", today])
    make_game(site.games, "kolmas", [game_page("v1"), game_page("v2")], dates=["2026-01-01", today])
    page = shelf(site, context, {})
    ribbons = lambda: sorted(page.eval_on_selector_all(".shelf-row .ribbon", "rs => rs.map(r => r.closest('.shelf-row').dataset.slug)"))
    assert ribbons() == ["eka", "kolmas", "toka"]
    # Seeing the game's page is enough.
    page.click('.shelf-row[data-slug="eka"] .shelf-row-main')
    page.wait_for_selector(".version")
    page.click("a.back")
    page.wait_for_selector(".shelf-row")
    assert ribbons() == ["kolmas", "toka"]
    # So is opening the game itself, also from a link. Its ribbon goes under Viimeksi pelatut too.
    page.goto(f"{site.url}games/toka/v2/")
    page.wait_for_selector("#ai-pelit-back")
    page.goto(site.url)
    page.wait_for_selector(".recent-games")
    assert ribbons() == ["kolmas"]
    assert page.locator('.recent[data-slug="toka"] .ribbon').count() == 0
    # The next version has it again; a broken list hides nothing.
    page.evaluate("localStorage.setItem('ai-pelit:_hylly:nahdyt', JSON.stringify({ eka: 1, toka: 2, kolmas: 2 }))")
    page.reload()
    page.wait_for_selector(".shelf-row")
    assert ribbons() == ["eka"]
    page.evaluate("localStorage.setItem('ai-pelit:_hylly:nahdyt', 'rikki')")
    page.reload()
    page.wait_for_selector(".shelf-row")
    assert ribbons() == ["eka", "kolmas", "toka"]


def test_search_finds_names_and_descriptions_and_lasts_until_the_app_closes(site, context):
    page = shelf(site, context, {})
    page.fill(".shelf-search", "ORA")
    assert rows(page) == ["orava"]
    # The description too ("Peli keihastesti"), ignoring case.
    page.fill(".shelf-search", "peli KEI")
    assert rows(page) == ["keihastesti"]
    page.fill(".shelf-search", "xyz")
    assert rows(page) == []
    assert page.locator(".no-hits").inner_text() == "Ei osumia."
    page.fill(".shelf-search", "")
    assert len(rows(page)) == 5
    # A search inside a button.
    press(page, "yleisurheilu")
    page.fill(".shelf-search", "kei")
    assert rows(page) == ["keihastesti"]
    # To a game's page and back: the same list.
    page.click('.shelf-row[data-slug="keihastesti"] .shelf-row-main')
    page.wait_for_selector(".version")
    page.click("a.back")
    page.wait_for_selector(".shelf-search")
    assert page.input_value(".shelf-search") == "kei"
    assert page.locator('.shelf-button[data-cat="yleisurheilu"]').get_attribute("aria-pressed") == "true"
    assert rows(page) == ["keihastesti"]
    # A new start shows everything.
    fresh = context.new_page()
    fresh.goto(site.url)
    fresh.wait_for_selector(".shelf-row")
    assert fresh.input_value(".shelf-search") == ""
    assert len(rows(fresh)) == 5


def test_recently_played_shows_the_games_this_phone_opened(site, context):
    page = shelf(site, context, {})
    # A fresh phone has none: no row at all.
    assert page.locator(".recent-games").count() == 0
    for slug, n in (("aita", 1), ("orava", 2), ("aita", 1)):
        page.goto(f"{site.url}games/{slug}/v{n}/")
        page.wait_for_selector("#ai-pelit-back")
    page.goto(site.url)
    page.wait_for_selector(".recent-games")
    assert page.eval_on_selector_all(".recent", "ts => ts.map(t => t.dataset.slug)") == ["aita", "orava"]
    assert page.locator(".recent-games h2").inner_text() == "Viimeksi pelatut"
    # A tap plays the game, and the chip goes back to the game's page, then the shelf.
    page.click('.recent[data-slug="orava"]')
    page.wait_for_url("**/games/orava/v2/")
    page.click("#ai-pelit-back")
    page.click("#ai-pelit-takaisin")
    page.wait_for_url(f"{site.url}#/orava")
    page.click("a.back")
    page.wait_for_selector(".recent-games")
    assert page.eval_on_selector_all(".recent", "ts => ts.map(t => t.dataset.slug)") == ["orava", "aita"]


def test_recently_played_keeps_eight_and_skips_a_game_no_longer_listed(site, context):
    page = shelf(site, context, {})
    many = ["poistettu"] + [f"peli{i}" for i in range(10)] + ["zorro"]
    page.evaluate("s => localStorage.setItem('ai-pelit:_hylly:viimeksi', JSON.stringify(s))", many)
    page.reload()
    page.wait_for_selector(".recent-games")
    assert page.eval_on_selector_all(".recent", "ts => ts.map(t => t.dataset.slug)") == ["zorro"]
    for slug in ("orava", "aita", "keihastesti", "ankka", "zorro"):
        page.goto(f"{site.url}games/{slug}/v{2 if slug == 'orava' else 1}/")
        page.wait_for_selector("#ai-pelit-back")
    saved = page.evaluate("JSON.parse(localStorage.getItem('ai-pelit:_hylly:viimeksi'))")
    assert saved[:5] == ["zorro", "ankka", "keihastesti", "aita", "orava"] and len(saved) == 8


def test_the_shelf_searches_offline(site, context):
    page = shelf(site, context, {})
    wait_for_worker(page)
    page.goto(f"{site.url}games/zorro/v1/")
    page.wait_for_selector("#ai-pelit-back")
    context.set_offline(True)
    try:
        page.goto(site.url)
        page.wait_for_selector(".recent-games")
        page.fill(".shelf-search", "zor")
        assert rows(page) == ["zorro"]
        press(page, "uudet")
        assert rows(page) == ["zorro"]
    finally:
        context.set_offline(False)


@pytest.mark.parametrize("width,height", [(360, 640), (360, 740), (740, 360)])
def test_the_search_and_buttons_fit_a_phone(site, context, width, height):
    page = shelf(site, context, {})
    page.goto(f"{site.url}games/zorro/v1/")
    page.wait_for_selector("#ai-pelit-back")
    page.set_viewport_size({"width": width, "height": height})
    page.goto(site.url)
    page.wait_for_selector(".recent-games")
    assert page.evaluate("document.documentElement.scrollWidth") <= width
    for sel in (".shelf-search", ".shelf-buttons", ".shelf-row"):
        box = page.locator(sel).first.bounding_box()
        assert box["x"] >= 0 and box["x"] + box["width"] <= width, sel
    # The buttons scroll sideways in their own row; the last one is reachable.
    press(page, "seikkailu")
    assert rows(page) == ["orava"]
