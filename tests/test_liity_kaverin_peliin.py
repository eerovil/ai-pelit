"""One way into a friend's game (#1024): "Liity kaverin peliin" in a game's menu and on the shelf.
Hosting is just starting the game; the started game's menu shows its code and makes it public."""

import shutil

import pytest

from conftest import ROOT
from test_kaverit import A, B, now_iso, phones  # noqa: F401  (the fixture)

TIKKA = "games/tikka/v11/"
pytestmark = pytest.mark.games("tikka", "last-signal")


@pytest.fixture
def world(phones):  # noqa: F811
    """`phones` with real games on the shelf; Aino and Bertta are friends."""
    site = phones.site
    for game in ("tikka", "last-signal"):
        shutil.copytree(ROOT / "games" / game, site.games / game)
    site.build()
    phones.api.names.update({A: "Aino", B: "Bertta"})
    phones.api.friends.add(frozenset((A, B)))

    def phone(name, player, path=TIKKA, **size):
        page = phones(name, None, player=player, **size)
        page.evaluate("localStorage.setItem('ai-pelit:_kaverit:on', 'true')")
        page.goto(site.url + path)
        page.reload()  # a "#/…" path alone would not load the page again
        return page
    phone.api, phone.relay = phones.api, phones.relay
    return phone


def started(world, **size):
    """Aino starts darts alone: that is all it takes to have a game friends can join."""
    host = world("Aino", A, **size)
    host.click("#go")
    host.wait_for_function("AiPelitRooms.soloSession")
    assert host.locator("#aipr:visible").count() == 0
    return host


def host_panel(host):
    host.click("#ai-pelit-back")
    host.click("#ai-pelit-kaverit")
    host.wait_for_function("/^[A-Z]{4}$/.test(document.getElementById('aipr-bigCode').textContent) && AiPelitRooms.joined")
    return host.locator("#aipr-bigCode").inner_text()


def wait(page, true, what):
    for _ in range(100):
        if true():
            return
        page.wait_for_timeout(50)
    raise AssertionError(what)


def test_the_menu_has_one_button_for_friends_grey_while_nobody_plays(world):
    page = world("Aino", A)
    page.wait_for_function("AiPelitKaverit.playing === 0")
    door = page.locator("button", has_text="Liity kaverin peliin")
    assert door.count() == 1
    grey = float(door.evaluate("b => getComputedStyle(b).opacity"))
    assert grey < 1
    # It still opens, for a code; there is no way to make a room here, and none to invite.
    door.click()
    page.wait_for_selector("#aipr-nobody")
    assert page.locator("#aipr-codeIn").is_visible()
    seen = page.locator("#aipr").inner_text()
    assert "Tee huone" not in seen and "Kutsu" not in seen and "Julkinen" not in seen
    assert page.errors == []


def test_the_menus_code_field_tells_a_short_and_an_unknown_code(world):
    page = world("Bertta", B)
    page.locator("button", has_text="Liity kaverin peliin").click()
    page.fill("#aipr-codeIn", "ab")
    page.click("#aipr-joinBtn")
    assert page.locator("#aipr-err").inner_text() == "Koodissa on neljä kirjainta."
    page.fill("#aipr-codeIn", "ZZZZ")
    page.click("#aipr-joinBtn")
    page.wait_for_function("/löydy/.test(document.getElementById('aipr-err').textContent)")
    assert page.locator("#aipr-codeIn").input_value().upper() == "ZZZZ"


@pytest.mark.parametrize("size", [{"width": 360, "height": 740}, {"width": 740, "height": 360}])
def test_a_started_game_is_made_public_from_its_menu_and_stays_public(world, size):
    host = started(world, **size)
    room = world.relay.rooms[host_panel(host)]
    assert not room.get("listed")
    pub = host.locator("#aipr-hostPub")
    assert pub.get_attribute("aria-checked") == "false"
    # Nothing covers the panel's buttons: the microphone chip waits (it sat on "Sulje").
    assert host.locator("#aipr-back").evaluate(
        "b => { const r = b.getBoundingClientRect(); return b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)) }")
    pub.click()
    wait(host, lambda: room.get("listed"), "not listed")
    assert pub.get_attribute("aria-checked") == "true"
    # Closing the panel goes back to the round, and the game stays public.
    host.click("#aipr-back")
    host.wait_for_selector("#aipr", state="hidden")
    host.wait_for_timeout(300)
    assert room["listed"] is True
    host_panel(host)
    pub.click()
    wait(host, lambda: not room.get("listed"), "still listed")
    assert host.evaluate("document.documentElement.scrollWidth") <= size["width"]
    assert host.errors == []


def test_a_game_started_afresh_from_the_menu_is_private_again(world):
    host = started(world)
    code = host_panel(host)
    host.click("#aipr-hostPub")
    wait(host, lambda: world.relay.rooms[code].get("listed"), "not listed")
    host.reload()
    host.click("#go")
    host.wait_for_function("AiPelitRooms.soloSession")
    code = host_panel(host)
    host.wait_for_timeout(300)
    assert not world.relay.rooms[code].get("listed")
    assert host.locator("#aipr-hostPub").get_attribute("aria-checked") == "false"


def test_a_saved_world_has_no_public_switch(world):
    """Last Signal's world is the host's own save, so strangers are not let into it."""
    page = world("Aino", A, "games/last-signal/v21/")
    page.click("#uusi")
    page.wait_for_function("AiPelitRooms.soloSession")
    host_panel(page)
    assert page.locator("#aipr-hostPub").is_hidden()
    assert page.errors == []


def test_the_shelf_joins_a_started_game_by_its_code(world):
    host = started(world)
    code = host_panel(host)
    host.click("#aipr-back")
    shelf = world("Ceci", "c" * 32, "#/kaverit")
    shelf.wait_for_selector(".friends-none")
    note, field = shelf.locator(".friends-code-note"), shelf.locator(".friends-code")
    field.fill("ab")
    field.press("Enter")
    assert note.inner_text() == "Koodissa on neljä kirjainta."
    field.fill("ZZZZ")
    field.press("Enter")
    shelf.wait_for_function("/löydy/.test(document.querySelector('.friends-code-note').textContent)")
    # The friends list redraws the page now and then: what was typed stays.
    shelf.evaluate("AiPelitKaverit.refresh()")
    shelf.wait_for_timeout(300)
    assert field.input_value() == "ZZZZ" and "#/kaverit" in shelf.url
    field.fill(code.lower())
    field.press("Enter")
    shelf.wait_for_url("**/tikka/**", timeout=20_000)
    host.wait_for_function("AiPelitRooms.members.length === 2")
    assert host.errors == shelf.errors == []


def test_the_shelf_link_is_grey_only_when_it_is_known_that_nobody_plays(world):
    page = world("Aino", A, "")
    page.wait_for_selector(".friends-link.none")
    assert "Liity kaverin peliin" in page.locator(".friends-link").inner_text()
    world.api.presence[B] = ("tikka", 11, now_iso(), "KISA")
    page.reload()
    page.wait_for_function("window.AiPelitKaverit && AiPelitKaverit.playing === 1")
    assert page.locator(".friends-link.none").count() == 0
    # No answer: not known, so not grey.
    page.context.route("**/api/friends*", lambda route: route.abort())
    page.reload()
    page.wait_for_selector(".shelf-row")
    page.wait_for_timeout(500)
    assert page.locator(".friends-link.none").count() == 0
    assert page.evaluate("document.documentElement.scrollWidth") <= 360


def test_a_games_own_status_on_the_friends_button_stays(world):
    """Kirkkis says on it who waits for the next round, and starts that round from it."""
    page = world("Aino", A)
    page.wait_for_function("AiPelitKaverit.playing === 0 && document.getElementById('multi').style.opacity")
    say = "words => { const b = document.getElementById('multi'); b.textContent = words; return [b.textContent, b.style.opacity]; }"
    assert page.evaluate(say, "▶ Pelaa yhdessä: Kaveri odottaa") == ["▶ Pelaa yhdessä: Kaveri odottaa", ""]
    page.evaluate("AiPelitKaverit.refresh()")
    page.wait_for_timeout(300)
    assert page.locator("#multi").inner_text() == "▶ Pelaa yhdessä: Kaveri odottaa"
    assert page.evaluate(say, "👥 Pelaa kavereiden kanssa") == ["👥 Liity kaverin peliin", "0.5"]
