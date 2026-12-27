"""Who plays, on the admin's page (#1065), in a phone-sized Chromium against the stand-in for /api/
from test_scores.py. The server's own rules are tested in tests/server/who_plays.test.mjs."""

import json
import re

import pytest

from conftest import game_page, make_game
from test_scores import ADMIN_KEY, FakeApi

AT = 1798380000000


class WhoApi(FakeApi):
    def __init__(self):
        super().__init__()
        self.who = {"now": [], "players": []}
        self.who_status = 200

    def handle(self, route):
        path = route.request.url.split("/api/", 1)[1].split("?")[0]
        if self.online and path == "admin/playing":
            if route.request.headers.get("x-admin-key") != ADMIN_KEY:
                return self.reply(route, {"error": "admin key needed"}, 403)
            return self.reply(route, self.who if self.who_status == 200 else {"error": "x"}, self.who_status)
        if self.online and path == "admin/feedback":
            return self.reply(route, {"feedback": []})
        return super().handle(route)


@pytest.fixture
def fake(context):
    f = WhoApi()
    context.route("**/api/**", f.handle)
    return f


def test_an_opened_game_sends_the_phones_own_id(site, context, fake):
    make_game(site.games, "kissa", [game_page("Kissa")], title="Kissa")
    site.build()
    page = context.new_page()
    for _ in range(2):
        with page.expect_response("**/api/playing"):
            page.goto(f"{site.url}games/kissa/v1/")
    sent = [b for p, b in fake.posts if p in ("plays", "playing") and not b.get("gone")]
    assert {p for p, _ in fake.posts} >= {"plays", "playing"}
    ids = {b["player"] for b in sent}
    assert len(ids) == 1 and re.fullmatch(r"[a-f0-9]{32}", ids.pop())
    # A phone that already has an id, from a nickname, keeps it.
    page.evaluate("localStorage.setItem('ai-pelit:_pelaaja:id', JSON.stringify('a'.repeat(32)))")
    fake.posts.clear()
    with page.expect_response("**/api/playing"):
        page.goto(f"{site.url}games/kissa/v1/")
    assert {b["player"] for p, b in fake.posts if p in ("plays", "playing") and not b.get("gone")} == {"a" * 32}
    assert page.evaluate("JSON.parse(localStorage.getItem('ai-pelit:_pelaaja:id'))") == "a" * 32


@pytest.mark.parametrize("size", [(360, 740), (740, 360)])
def test_the_admin_sees_who_plays_and_who_played(site, context, fake, size):
    make_game(site.games, "kissa", [game_page("Kissa")], title="Kissapeli")
    site.build()
    phone = {"kind": "Android · Chrome", "town": "Tampere"}
    fake.who = {
        "now": [
            {"name": "Aino", "status": "approved", "tag": None, "game": "kissa", **phone},
            {"name": None, "status": None, "tag": None, "game": "kissa", "kind": None, "town": None},
        ],
        "players": [
            {"name": "Aino", "status": "approved", "tag": None, "n": 5, "at": AT, "phones": [phone, {"kind": "iPhone · Safari", "town": None}],
             "games": [{"game": "kissa", "n": 4, "at": AT}, {"game": "poistettu", "n": 1, "at": AT - 864e5}]},
            {"name": None, "status": None, "tag": "a3f2", "n": 1, "at": AT, "phones": [phone], "games": [{"game": "kissa", "n": 1, "at": AT}]},
        ],
    }
    page = context.new_page()
    page.set_viewport_size({"width": size[0], "height": size[1]})
    # Nothing of it shows before the key is right.
    page.goto(f"{site.url}yllapito/")
    assert not page.locator("#playing").is_visible()
    page.evaluate("k => localStorage.setItem('ai-pelit:_yllapito:avain', k)", ADMIN_KEY)
    page.reload()
    now = page.locator("#playing-now .pelaaja")
    now.first.wait_for()
    assert now.all_inner_texts() == ["Aino · Kissapeli\nAndroid · Chrome · Tampere", "Tuntematon · Kissapeli"]
    past = page.locator("#playing-past .pelaaja")
    assert "Aino · 5 kertaa · viimeksi" in past.nth(0).inner_text()
    assert "iPhone · Safari · paikka ei tiedossa" in past.nth(0).inner_text()
    assert "Nimetön a3f2 · 1 kerran" in past.nth(1).inner_text()
    assert not past.nth(0).locator("li").first.is_visible()
    past.nth(0).locator("summary").click()
    assert "Kissapeli · 4 kertaa" in past.nth(0).locator("li").nth(0).inner_text()
    assert "poistettu · 1 kerran" in past.nth(0).locator("li").nth(1).inner_text()
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")

    # A long list shows its ten latest first, so the nicknames that wait stay near.
    fake.who["players"] = [{**fake.who["players"][1], "tag": f"{i:04x}"} for i in range(12)]
    page.click("#playing-again")
    page.click("button:text('Näytä kaikki (12)')")
    assert past.nth(11).is_visible() and page.locator("button:text('Näytä kaikki')").count() == 0
    page.click("#playing-again")
    page.wait_for_selector("button:text('Näytä kaikki (12)')")
    assert past.nth(9).is_visible() and not past.nth(10).is_visible()

    # Nobody plays: said so. A read that failed is never that.
    fake.who = {"now": [], "players": []}
    page.click("#playing-again")
    page.wait_for_selector("#playing-now:has-text('Kukaan ei pelaa juuri nyt.')")
    fake.who_status = 500
    page.click("#playing-again")
    page.wait_for_selector("#playing-now:has-text('Pelaajien haku ei onnistunut.')")
    assert "Kukaan" not in page.locator("#playing").inner_text()


def test_a_wrong_key_shows_no_players(site, context, fake):
    site.build()
    page = context.new_page()
    page.goto(f"{site.url}yllapito/#avain=vaara")
    page.wait_for_selector("#msg:text('Väärä avain.')")
    assert not page.locator("#playing").is_visible()
