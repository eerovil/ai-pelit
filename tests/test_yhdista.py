"""Two phones, one player (#757), in the browser: the admin page's join, and a joined phone taking
the shared nickname and friend id. The server's side is tests/server/join.test.mjs."""

import json

import pytest
from test_kaverit import phones, pid_of  # noqa: F401 (phones is a fixture)
from test_scores import ADMIN_KEY, PUHELINKOPPI, FakeApi

from conftest import ROOT

A, B, C = "a" * 32, "b" * 32, "c" * 32


class JoinApi(FakeApi):
    """FakeApi with POST /api/admin/players/join."""

    def handle(self, route):
        if not route.request.url.endswith("/api/admin/players/join"):
            return super().handle(route)
        body = json.loads(route.request.post_data)
        self.posts.append(("join", body))
        if self.players[body["into"]]["name"] != body["intoName"]:
            return self.reply(route, {"error": "name changed"}, 409)
        del self.players[body["id"]]
        self.players[body["into"]]["phones"] = 2
        return self.reply(route, {"ok": True})


def admin_page(site, context):
    site.build(ROOT / "games")
    api = JoinApi()
    context.route("**/api/**", api.handle)
    api.players = {A: {"name": "Aino", "status": "approved"}, B: {"name": "Bertta", "status": "pending"},
                   C: {"name": "Cecilia", "status": "rejected"}}
    page = context.new_page()
    page.goto(f"{site.url}yllapito/#avain={ADMIN_KEY}")
    page.wait_for_selector(".player")
    return api, page


def row(page, name):
    return page.locator(".player", has_text=name)


def test_the_admin_joins_two_players(site, context):
    api, page = admin_page(site, context)
    assert page.locator("button:visible", has_text="Tähän").count() == 0
    row(page, "Bertta").locator("button", has_text="Yhdistä").click()
    assert "Kenen kanssa Bertta yhdistetään?" in page.locator("#join").inner_text()
    # Only a player who can stay is offered: not the picked one, not a rejected one.
    assert page.locator("button:visible", has_text="Tähän").count() == 1
    assert page.locator(".player button:visible").count() == 1
    page.click("#join button:has-text('Peru')")
    assert page.locator("#join").is_hidden()
    assert row(page, "Bertta").locator("button", has_text="Hyväksy").is_visible()

    said = []
    page.once("dialog", lambda d: (said.append(d.message), d.dismiss()))
    row(page, "Bertta").locator("button", has_text="Yhdistä").click()
    row(page, "Aino").locator("button", has_text="Tähän").click()
    assert "Bertta" in said[0] and "Aino" in said[0] and "Tätä ei voi perua" in said[0]
    assert not [p for p in api.posts if p[0] == "join"]

    page.once("dialog", lambda d: d.accept())
    row(page, "Aino").locator("button", has_text="Tähän").click()
    page.wait_for_selector("#msg:has-text('Bertta on nyt Aino.')")
    assert [p for p in api.posts if p[0] == "join"] == [("join", {"id": B, "name": "Bertta", "into": A, "intoName": "Aino"})]
    assert "2 laitetta" in row(page, "Aino").inner_text()
    assert row(page, "Bertta").count() == 0


def test_a_name_changed_meanwhile_is_not_joined(site, context):
    api, page = admin_page(site, context)
    row(page, "Bertta").locator("button", has_text="Yhdistä").click()
    api.players[A]["name"] = "Uusi"
    page.once("dialog", lambda d: d.accept())
    row(page, "Aino").locator("button", has_text="Tähän").click()
    page.wait_for_selector("#msg:has-text('Pelaaja vaihtoi nimeään')")
    assert B in api.players
    assert row(page, "Uusi").count() == 1


NAME = "JSON.parse(localStorage.getItem('ai-pelit:_pelaaja:nimi'))"


def test_a_joined_phone_takes_the_name_and_friend_id_from_the_shelf(phones):  # noqa: F811
    page = phones("Bertta", path=None, player=B)
    page.evaluate("AiPelitKaverit.setName('Bertta')")
    page.wait_for_function("JSON.parse(localStorage.getItem('ai-pelit:_pelaaja:lahetetty')) === 'Bertta'")
    real = phones.api.state
    phones.api.names[A] = "Aino"
    phones.api.status[A] = "approved"
    phones.api.state = lambda me: real(A if me == B else me)  # the admin joined B to A
    page.reload()
    page.wait_for_function(f"{NAME} === 'Aino'")
    assert page.evaluate("JSON.parse(localStorage.getItem('ai-pelit:_pelaaja:lahetetty'))") == "Aino"
    assert page.evaluate("JSON.parse(localStorage.getItem('ai-pelit:_pelaaja:tila'))") == "approved"
    # Its own secret id stays; rooms hear the shared player's friend id.
    assert page.evaluate("JSON.parse(localStorage.getItem('ai-pelit:_pelaaja:id'))") == B
    page.goto(f"{phones.site.url}games/huonetesti/v1/")
    page.click("#multi")
    page.click("#aipr-create")
    page.wait_for_function("AiPelitRooms.members.length === 1 && AiPelitRooms.members[0].fid")
    assert page.evaluate("AiPelitRooms.members[0].fid") == pid_of(A)
    assert page.errors == []


@pytest.mark.real_games("puhelinkoppi")
def test_a_joined_phone_takes_the_name_from_a_score_list(site, context):
    site.build(ROOT / "games")
    api = FakeApi()
    context.route("**/api/**", api.handle)
    page = context.new_page()
    page.goto(site.url + PUHELINKOPPI)
    page.evaluate("""b => { const s = (k, v) => localStorage.setItem('ai-pelit:_pelaaja:' + k, JSON.stringify(v));
      s('id', b); s('nimi', 'Bertta'); s('lahetetty', 'Bertta'); s('tila', 'approved'); }""", B)
    api.players = {A: {"name": "Aino", "status": "approved"}}
    api.players[B] = api.players[A]  # what the server answers for a joined phone
    page.click("#ai-pelit-tulokset-nappi")
    page.wait_for_function(f"{NAME} === 'Aino'")
    page.wait_for_selector("#ai-pelit-tulokset :text('Aino')")
    assert not [p for p in api.posts if p[0] == "players"]  # the old name is not sent back
    # The other phone changes the nickname, and this one follows.
    api.players[A].update(name="Uusi", status="pending")
    assert page.evaluate("AiPelitScores.me()") == {"name": "Uusi", "status": "pending"}


def test_a_name_the_phone_is_changing_is_not_overwritten(phones):  # noqa: F811
    page = phones("Bertta", path=None, player=B)
    page.wait_for_function("window.AiPelitScores && window.AiPelitKaverit")
    page.evaluate("""() => {
      localStorage.setItem('ai-pelit:_pelaaja:lahetetty', JSON.stringify('Bertta'));
      localStorage.setItem('ai-pelit:_pelaaja:nimi', JSON.stringify('Uusi'));  // not sent yet
    }""")
    phones.api.names[B] = "Bertta"
    page.evaluate("AiPelitKaverit.refresh()")
    assert page.evaluate(NAME) == "Uusi"
