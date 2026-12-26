"""One way into a friend's game (#1024): "Liity kaverin peliin" in a game's menu and on the shelf.
Hosting is just starting the game; the started game's menu shows its code and makes it public."""

import json
import shutil

import pytest

from conftest import ROOT
from test_kaverit import A, B, now_iso, phones  # noqa: F401  (the fixture)

TIKKA = "games/tikka/v11/"
pytestmark = pytest.mark.games("tikka", "last-signal", "aitajuoksu")


@pytest.fixture
def world(phones):  # noqa: F811
    """`phones` with real games on the shelf; Aino and Bertta are friends."""
    site = phones.site
    for game in ("tikka", "last-signal", "aitajuoksu"):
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
    phone.api, phone.relay, phone.phones = phones.api, phones.relay, phones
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


# A friend joins in the middle of a round one started alone: the host starts a new one with both.

BAR = "#aipr-watch button"
CHIP = "#ai-pelit-uusikierros"
TOGETHER = "!!AiPelitRooms.round && AiPelitRooms.players.length === 2 && !AiPelitRooms.watching && !AiPelitRooms.watchingSolo"


def game_of(page, slug="tikka"):
    wait(page, lambda: any(f"/games/{slug}/" in f.url for f in page.frames), "no game page")
    return next(f for f in page.frames if f"/games/{slug}/" in f.url)


def joined_midway(world, host, path=TIKKA, name="Bertta", player=B, phones=2):
    """A friend comes by the code while Aino's own round runs, and watches it."""
    code = host_panel(host)
    host.click("#aipr-back")
    guest = world(name, player, path)
    guest.evaluate("AiPelitRooms.open()")
    guest.fill("#aipr-codeIn", code)
    guest.click("#aipr-joinBtn")
    host.wait_for_function(f"AiPelitRooms.members.length === {phones}")
    game = game_of(guest, path.split("/")[1])
    game.wait_for_function("window.AiPelitRooms && AiPelitRooms.watchingSolo")
    return guest, game


def tap_bar(host):
    host.wait_for_selector(BAR)
    host.wait_for_timeout(1100)  # a tap in its first second is taken as an accident
    host.click(BAR)


@pytest.mark.parametrize("way", ["bar", "menu"])
@pytest.mark.parametrize("size", [{"width": 360, "height": 740}, {"width": 740, "height": 360}])
def test_the_host_starts_a_new_round_with_a_friend_who_came_midway(world, way, size):
    host = started(world, **size)
    host.click("#ai-pelit-back")
    assert host.locator(CHIP).is_hidden() and host.locator(BAR).is_hidden()  # nobody to start it with
    host.click("#ai-pelit-back")
    guest, game = joined_midway(world, host)
    host.wait_for_selector(BAR)
    assert host.locator(BAR).inner_text() == "Aloita uusi kierros"
    if way == "bar":
        tap_bar(host)
    else:
        host.click("#ai-pelit-back")
        button = host.locator(CHIP)
        assert button.inner_text() == "🔄 Aloita uusi kierros"
        box = button.bounding_box()
        assert box["x"] >= 0 and box["y"] + box["height"] <= size["height"]
        button.click()  # once: the friend only watched, so no round of theirs is cut
    host.wait_for_function(TOGETHER)
    game_of(guest).wait_for_function(TOGETHER)
    assert host.evaluate("AiPelitRooms.soloSession") in ("", None, False)
    assert host.locator("#aipr").is_hidden()
    assert host.errors == guest.errors == []


def test_a_round_friends_are_playing_is_restarted_only_when_asked_twice(world):
    host = started(world)
    guest, game = joined_midway(world, host)
    tap_bar(host)
    host.wait_for_function(TOGETHER)
    game_of(guest).wait_for_function(TOGETHER)
    first = host.evaluate("AiPelitRooms.round")
    assert first
    host.click("#ai-pelit-back")
    host.click(CHIP)
    assert host.locator(CHIP).inner_text() == "✓ Kyllä, aloita uusi"
    # The question does not stay: closing the menu, or asking the other thing, takes it back.
    host.click("#ai-pelit-lopeta")
    assert host.locator(CHIP).inner_text() == "🔄 Aloita uusi kierros"
    host.click(CHIP)
    assert host.locator("#ai-pelit-lopeta").inner_text() == "⏹ Lopeta kierros kaikilta"
    assert host.evaluate("AiPelitRooms.round") == first
    host.click(CHIP)
    host.wait_for_function(f"{TOGETHER} && AiPelitRooms.round !== '{first}'")
    game_of(guest).wait_for_function(f"{TOGETHER} && AiPelitRooms.round !== '{first}'")
    assert host.errors == guest.errors == []


@pytest.mark.parametrize("refusals", [1, 9])
def test_a_refused_new_round_is_tried_once_more_and_else_the_own_round_goes_on(world, refusals):
    host = started(world)
    guest, game = joined_midway(world, host)
    mine = host.evaluate("AiPelitRooms.soloSession")
    host.evaluate("window.failed = 0; AiPelitRooms.on('shareFailed', () => failed++); void 0")
    original, asked = world.relay.message, []

    def message(room, me, text):
        msg = json.loads(text) if text != "_ping" else {}
        if msg.get("t") == "_share":
            asked.append(1)
            if len(asked) <= refusals:
                room["socks"][me].send(json.dumps(dict(t="_decision", round=msg["round"])))
                return
        original(room, me, text)
    world.relay.message = message
    tap_bar(host)
    if refusals == 1:
        host.wait_for_function(TOGETHER)
        game_of(guest).wait_for_function(TOGETHER)
    else:
        wait(host, lambda: len(asked) == 2, "not tried again")
        host.wait_for_function("AiPelitRooms.canRestart")
        host.wait_for_timeout(300)
        assert host.evaluate("AiPelitRooms.soloSession") == mine
        assert host.locator(BAR).is_visible()
    assert len(asked) == 2 and host.evaluate("failed") == 0
    assert host.errors == guest.errors == []


def test_a_saved_world_has_no_new_round_button(world):
    """A new round would leave the host's own saved world."""
    path = "games/last-signal/v21/"
    host = world("Aino", A, path)
    host.click("#uusi")
    host.wait_for_function("AiPelitRooms.soloSession")
    host_panel(host)
    code = host.locator("#aipr-bigCode").inner_text()
    host.click("#aipr-back")
    guest = world("Bertta", B, path)
    guest.evaluate("AiPelitRooms.open()")
    guest.fill("#aipr-codeIn", code)
    guest.click("#aipr-joinBtn")
    host.wait_for_function("AiPelitRooms.members.length === 2")
    host.wait_for_timeout(500)
    assert not host.evaluate("AiPelitRooms.canRestart")
    host.click("#ai-pelit-back")
    assert host.locator(CHIP).is_hidden() and host.locator(BAR).is_hidden()


@pytest.mark.parametrize("ms", [100, 1500])
def test_a_watching_phone_keeps_running_when_the_round_changes_mid_race(world, ms):
    """Its game played the watched race itself for a moment, and the error stopped its picture."""
    path = "games/aitajuoksu/v17/"
    host = world("Aino", A, path)
    host.click("#go")
    host.wait_for_function("AiPelitRooms.soloSession")
    guest, game = joined_midway(world, host, path)
    host.wait_for_timeout(ms)
    host.evaluate("AiPelitRooms.restart()")
    host.wait_for_function(TOGETHER)
    game_of(guest, "aitajuoksu").wait_for_function(TOGETHER)
    guest.wait_for_timeout(1500)
    assert host.errors == guest.errors == []


def test_the_hosts_bar_moves_off_the_games_own_button(world):
    """It covered Seittisankari's "Ohita": a tap meant for that started a new round."""
    host = started(world)
    guest, game = joined_midway(world, host)
    host.wait_for_selector(BAR)
    before = host.locator("#aipr-watch").bounding_box()
    host.evaluate("""y => { const b = document.createElement('button'); b.id = 'own'; b.textContent = 'Ohita';
      b.style.cssText = `position:fixed;z-index:9;left:150px;top:${y}px;width:120px;height:40px`; document.body.append(b); }""", before["y"])
    wait(host, lambda: host.locator("#aipr-watch").bounding_box()["y"] >= before["y"] + 40, "the bar covers the button")
    assert host.evaluate("(b => { const r = b.getBoundingClientRect(); return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === b })(document.getElementById('own'))")
    tap_bar(host)
    host.wait_for_function(TOGETHER)
    assert host.errors == guest.errors == []


def test_a_watching_phone_without_a_seat_watches_the_new_round(world):
    """One phone more than seats: between the two rounds it played the watched one itself and froze."""
    path = "games/aitajuoksu/v17/"
    page = world.phones.site.games / "aitajuoksu/v17/index.html"
    html = page.read_text()
    assert 'data-max="6"' in html
    page.write_text(html.replace('data-max="6"', 'data-max="2"'))
    world.phones.site.build()
    host = world("Aino", A, path)
    host.click("#go")
    host.wait_for_function("AiPelitRooms.soloSession")
    guests = [joined_midway(world, host, path)[0], joined_midway(world, host, path, "Ceci", "c" * 32, 3)[0]]
    host.wait_for_timeout(1500)
    host.evaluate("AiPelitRooms.restart()")
    host.wait_for_function(TOGETHER)
    seated = host.evaluate("AiPelitRooms.players.map(p => p.name)")
    left_out = guests[0 if "Ceci" in seated else 1]
    game = game_of(left_out, "aitajuoksu")
    game.wait_for_function("window.AiPelitRooms && AiPelitRooms.watching && !AiPelitRooms.watchingSolo")
    assert game.evaluate("AiPelitRooms.round") == host.evaluate("AiPelitRooms.round")
    left_out.wait_for_timeout(1000)
    assert host.errors == guests[0].errors == guests[1].errors == []
