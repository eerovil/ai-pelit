"""Watching a round (#869): a phone can always join a room, and one that is not in the running round
sees the real game as one guest of the round does, until the next round. On test_rooms_lib's game."""

import functools
import re
from types import SimpleNamespace

import pytest

from test_rooms_lib import close, join, make_room, phones, start  # noqa: F401 (phones is a fixture)

# A watching page loads anew when its round ends, so a wait can land before its scripts have run.
LOADED = "window.AiPelitRooms && typeof demo !== 'undefined' && "
WATCHES = LOADED + "AiPelitRooms.watching && demo.phase === 'play'"


def label(page):
    return page.locator("#aipr-watch").inner_text()


def three(phones, path="huonetesti/v2/"):
    """Eero and Aino play; Onni came mid-round and watches."""
    host, code = make_room(phones, path)
    guest = join(phones, "Aino", code, path)
    start(host, [guest])
    late = join(phones, "Onni", code, path)
    late.wait_for_function(WATCHES)
    return host, guest, late, code


def me(page):
    return page.evaluate("AiPelitRooms.members.find(m => m.name === JSON.parse(localStorage['ai-pelit:_pelaaja:nimi'])).id")


def test_a_phone_that_joins_mid_round_watches_it_and_plays_the_next(phones):
    host, guest, late, code = three(phones)
    clock = host.evaluate("demo.clock")
    guest.evaluate("move(7, 8)")
    late.wait_for_function(f"demo.dots[AiPelitRooms.me][0] === 7 && demo.clock > {clock}")
    assert late.evaluate("AiPelitRooms.me") == guest.evaluate("AiPelitRooms.me")
    assert "Katsot: Aino" in label(late) and "seuraavaan kierrokseen" in label(late)
    assert late.locator("#aipr").is_hidden()
    # The round went on without a pause, for the two alone.
    assert not host.evaluate("AiPelitRooms.paused") and len(host.evaluate("demo.players")) == 2
    host.evaluate("end()")
    guest.wait_for_function("demo.results.length === 1")
    late.wait_for_function(LOADED + "!AiPelitRooms.watching && AiPelitRooms.inRoom", timeout=9000)
    assert late.evaluate("demo.results") == []
    start(host, [guest, late])
    assert late.evaluate("[AiPelitRooms.watching, AiPelitRooms.players.length]") == [False, 3]
    assert late.locator("#aipr-watch").is_hidden()
    assert host.errors == guest.errors == late.errors == []


def test_joining_by_link_mid_round_watches_too(phones):
    host, code = make_room(phones)
    guest = join(phones, "Aino", code)
    start(host, [guest])
    late = phones("Onni", f"huonetesti/v2/?huone={code}")
    late.wait_for_function(WATCHES)


def test_more_phones_than_seats_take_turns(phones):
    path = "pieni/v1/"
    host, code = make_room(phones, path)
    guests = [join(phones, n, code, path) for n in ("Aino", "Iida", "Onni")]
    everyone = [host, *guests]
    sat_out = []
    for _ in range(3):
        for p in everyone:
            p.wait_for_function(LOADED + "!AiPelitRooms.watching && AiPelitRooms.inRoom && AiPelitRooms.connected", timeout=9000)
        host.wait_for_function("AiPelitRooms.members.filter(m => m.on).length === 4")
        host.click("#aipr-start")
        for p in everyone:
            p.wait_for_function(LOADED + "demo.phase === 'play'", timeout=9000)
        assert not host.evaluate("AiPelitRooms.watching") and host.evaluate("demo.players.length") == 3
        sat_out.append([i for i, p in enumerate(guests) if p.evaluate("AiPelitRooms.watching")])
        host.evaluate("end()")
    # Onni has no seat first; then the longest-playing of the guests gives theirs.
    assert sat_out[0] == [2]
    assert all(len(s) == 1 for s in sat_out) and len({s[0] for s in sat_out}) == 3
    assert all(not p.errors for p in everyone)


def test_nobody_is_left_out_for_good(phones):
    """Many guests and few seats: the longest without one gets it first (#869)."""
    host, code = make_room(phones, "pieni/v1/")
    room = phones.relay.rooms[code]
    for i in "abcdef":  # six guests that only listen
        room["members"][i], room["socks"][i] = i, SimpleNamespace(send=lambda text: None)
    phones.relay.peers(room)
    host.wait_for_function("AiPelitRooms.members.filter(m => m.on).length === 7")
    played = []
    for _ in range(6):
        host.click("#aipr-start")
        host.wait_for_function("demo.phase === 'play'")
        played += host.evaluate("demo.players.map(p => p.name).filter(n => n !== 'Eero')")
        host.evaluate("end()")
    assert sorted(played[:6]) == sorted(played[6:]) == list("abcdef")


def test_nine_phones_are_too_many(phones):
    path = "iso/v1/"
    host, code = make_room(phones, path)
    for i in range(7):
        phones.relay.rooms[code]["members"][str(i)] = f"P{i}"
    ninth = phones("Liikaa", path)
    ninth.click("#multi")
    ninth.fill("#aipr-codeIn", code)
    ninth.click("#aipr-joinBtn")
    ninth.wait_for_function("document.getElementById('aipr-err').textContent === 'Huone on täynnä'")


def test_the_host_sees_who_watches_and_starts_a_new_round_with_them(phones):
    host, guest, late, code = three(phones)
    host.wait_for_selector("#aipr-watch button")
    assert "Onni katsoo" in label(host)
    first = host.evaluate("demo.round")
    host.click("#aipr-watch button")  # an accidental tap as it appears
    host.wait_for_timeout(300)
    assert host.evaluate("[demo.phase, demo.round]") == ["play", first]
    host.wait_for_timeout(900)
    host.click("#aipr-watch button")
    for p in (host, guest, late):
        p.wait_for_function(LOADED + f"demo.phase === 'play' && demo.round !== '{first}' && AiPelitRooms.players.length === 3", timeout=9000)
        assert not p.evaluate("AiPelitRooms.watching")
    assert host.errors == guest.errors == late.errors == []


def test_the_hosts_prompt_turns_small_and_opens_again(phones):
    host, guest, late, code = three(phones)
    host.wait_for_function("document.getElementById('aipr-watch').className === 'host small'", timeout=13000)
    assert host.locator("#aipr-watch button").is_hidden()
    host.click("#aipr-watch")
    assert host.locator("#aipr-watch button").is_visible()
    late.evaluate("AiPelitRooms.leave()")
    host.wait_for_function("document.getElementById('aipr-watch').hidden")


def test_nobody_to_follow_waits_and_watches_once_the_guest_is_back(phones):
    host, code = make_room(phones)
    guest = join(phones, "Aino", code)
    start(host, [guest])
    phones.relay.drop(guest)
    host.wait_for_function("AiPelitRooms.waiting.length === 1", timeout=9000)
    late = join(phones, "Onni", code)
    late.wait_for_function("document.getElementById('aipr-info').textContent === 'Kierros on käynnissä – pääset mukaan seuraavaan.'")
    phones.relay.back(guest)
    late.wait_for_function(WATCHES, timeout=12000)
    assert not host.evaluate("AiPelitRooms.paused")


def test_an_older_page_waits_as_before(phones):
    host, code = make_room(phones)
    guest = join(phones, "Aino", code)
    start(host, [guest])
    phones.relay.old_client = True
    late = join(phones, "Iida", code)
    late.wait_for_function("document.getElementById('aipr-info').textContent === 'Kierros on käynnissä – pääset mukaan seuraavaan.'")
    late.wait_for_timeout(400)
    assert late.evaluate("[AiPelitRooms.watching, demo.heard.length]") == [False, 0]


def test_watching_leaves_the_phones_saves_alone(phones):
    host, code = make_room(phones)
    guest = join(phones, "Aino", code)
    start(host, [guest])
    late = phones("Onni")
    late.evaluate("localStorage.setItem('ai-pelit:huonetesti:ennatys', '5')")
    late.click("#multi")
    late.fill("#aipr-codeIn", code)
    late.click("#aipr-joinBtn")
    late.wait_for_function(WATCHES)
    late.evaluate("""() => { localStorage.setItem('ai-pelit:huonetesti:ennatys', '99'); localStorage.removeItem('ai-pelit:huonetesti:ennatys');
      localStorage.clear(); sessionStorage.setItem('oma', '1'); localStorage.setItem('ai-pelit:_testi', '1'); }""")
    assert late.evaluate("[localStorage['ai-pelit:huonetesti:ennatys'], sessionStorage.oma, localStorage['ai-pelit:_testi'], AiPelitRooms.once('x')]") == ["5", "1", "1", False]
    plays = []
    late.on("request", lambda r: plays.append(r.url) if "/api/plays" in r.url else None)
    late.evaluate("window.before = 1")
    host.evaluate("end()")
    late.wait_for_function("!window.before && window.AiPelitRooms && !AiPelitRooms.watching && AiPelitRooms.inRoom", timeout=9000)
    assert late.evaluate("localStorage['ai-pelit:huonetesti:ennatys']") == "5"
    assert plays == []


def test_a_watcher_sends_no_score(phones):
    """The result on its screen is the followed player's; the same call in the room's own player goes out."""
    host, guest, late, code = three(phones)
    sent = {"late": [], "guest": []}
    for name, page in (("late", late), ("guest", guest)):
        page.on("request", lambda r, name=name: sent[name].append(r.url) if r.method == "POST" and "/api/scores" in r.url else None)
        page.evaluate("""() => new Promise(done => { const s = document.createElement('script');
          s.src = '../../../scores.js'; s.dataset.game = 'huonetesti'; s.onload = done; document.body.append(s); })""")
    queue = "localStorage['ai-pelit:_tulokset:jono'] ?? null"
    before = late.evaluate(queue)
    for page in (late, guest):  # the server knows the nickname already, so a score would go at once
        page.evaluate("localStorage['ai-pelit:_pelaaja:lahetetty'] = localStorage['ai-pelit:_pelaaja:nimi']")
        page.evaluate("AiPelitScores.submit(99); 0")
    guest.wait_for_timeout(500)
    assert sent["late"] == [] and late.evaluate(queue) == before
    assert len(sent["guest"]) == 1  # so the check above can fail


def test_the_followed_guest_leaves_and_another_is_followed(phones):
    host, code = make_room(phones)
    aino, iida = join(phones, "Aino", code), join(phones, "Iida", code)
    start(host, [aino, iida])
    late = join(phones, "Onni", code)
    late.wait_for_function(WATCHES)
    assert "Aino" in label(late)
    aino.evaluate("AiPelitRooms.leave()")
    late.wait_for_function(WATCHES + " && document.getElementById('aipr-watch').textContent.includes('Iida')", timeout=9000)
    assert late.evaluate("AiPelitRooms.me") == iida.evaluate("AiPelitRooms.me")
    # Nobody left to follow: the waiting text.
    iida.evaluate("AiPelitRooms.leave()")
    late.wait_for_function(LOADED + "!AiPelitRooms.watching && AiPelitRooms.inRoom", timeout=9000)
    assert late.errors == []


def test_a_watchers_touches_change_nothing_but_the_chip_works(phones):
    host, guest, late, code = three(phones)
    late.evaluate("""() => { window.got = []; for (const t of ['pointerdown', 'touchstart', 'click', 'mousedown'])
      { addEventListener(t, e => got.push(t), true); document.body.addEventListener(t, e => got.push(t)); }
      menu.classList.remove('hidden'); }""")
    late.touchscreen.tap(100, 150)
    late.click("#multi")
    late.evaluate("move(50, 50)")
    host.wait_for_timeout(400)
    assert late.evaluate("got") == [] and late.locator("#aipr").is_hidden()
    assert host.evaluate(f"demo.dots['{guest.evaluate('AiPelitRooms.me')}'][0]") != 50
    late.click("#ai-pelit-back")
    late.click("#ai-pelit-takaisin")
    late.wait_for_url(re.compile(r"/#/?$|/#/huonetesti$"))
    assert host.evaluate("demo.phase") == "play" and not host.evaluate("AiPelitRooms.paused")


def test_a_watcher_that_drops_or_reloads_watches_again(phones):
    host, guest, late, code = three(phones)
    late.reload()
    late.wait_for_function(WATCHES, timeout=9000)
    phones.relay.blocked.add(me(late))
    ws = phones.relay.rooms[code]["socks"][me(late)]
    late.evaluate("window.before = 1")
    close(ws, 1001)
    host.wait_for_function("AiPelitRooms.members.filter(m => m.on).length === 2")
    host.wait_for_timeout(1500)
    assert not host.evaluate("AiPelitRooms.paused")
    phones.relay.blocked.clear()
    clock = host.evaluate("demo.clock")
    late.wait_for_function(WATCHES + f" && demo.clock > {clock}", timeout=12000)
    assert late.errors == []


def test_the_room_closing_ends_the_watching(phones):
    host, guest, late, code = three(phones)
    host.evaluate("AiPelitRooms.leave()")
    late.wait_for_function(LOADED + "!AiPelitRooms.watching && !AiPelitRooms.inRoom && document.getElementById('aipr-err').textContent === 'Huone suljettiin.'", timeout=9000)
    assert late.errors == []


@pytest.mark.parametrize("width,height", [(360, 640), (740, 360)])
def test_the_label_and_the_prompt_fit_the_screen(phones, width, height):
    host, guest, late, code = three(functools.partial(phones, width=width, height=height))
    for p in (host, late):
        box = p.locator("#aipr-watch").bounding_box()
        assert box["x"] >= 0 and box["x"] + box["width"] <= width and box["y"] >= 0 and box["y"] + box["height"] <= height
