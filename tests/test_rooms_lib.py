"""public/rooms.js, the shared room client (#34), on a test-only game (tests/fixtures/rooms-demo.html).

Each phone is its own Chromium context. The room (rooms/worker.js on Cloudflare) is played by
`Relay`, which answers the pages' WebSockets the same way: the host's messages to everyone (or to
`to`), the others' to the host with `from`, and `peers` (with the host's game and version) whenever
someone comes or goes. It keeps the list of public rooms (#50) too, read with GET /api/rooms?game=,
and passes a voice call's setup (`_rtc`, #322) from anyone to the one phone in `to`. With `lead` on
it can move the crown (#875): by itself when the host leaves, else when the test calls `crown()`
(when the room does that is tested in tests/server/rooms.test.mjs).
"""

import asyncio
import hashlib
import json
import re
import shutil
from pathlib import Path
from urllib.parse import parse_qs, urlparse

import pytest

from conftest import ROOT, make_game

DEMO = (Path(__file__).parent / "fixtures" / "rooms-demo.html").read_text()


def demo_page(game="huonetesti", most=5):
    return DEMO.replace("__GAME__", game).replace("__MAX__", str(most))


def close(ws, code, reason=""):
    # Inside a route handler the sync API's close() waits on the loop that runs the handler.
    try:
        asyncio.get_running_loop().create_task(ws._impl_obj.close(code=code, reason=reason))
    except RuntimeError:
        ws.close(code=code, reason=reason)


MSG_MAX = int(re.search(r"const MSG_MAX = (\d+);", (ROOT / "rooms/worker.js").read_text()).group(1))


class Relay:
    def __init__(self):
        self.rooms = {}
        self.blocked = set()  # ids whose phone has no connection
        self.slow = {}  # id -> its held hellos, for a phone whose hello is late
        self.old = False  # the room from before voice (#322): `_rtc` is routed like any message
        self.old_client = False  # joins come from pages that cannot watch a round (#869)
        self.lead = False  # the room can move the crown (#875)
        self.lose_hi = 0  # this many voice greetings (`_rtc` hi) are lost on the way
        self.lose_rtc = {}  # voice call setup kind (offer, answer) -> how many are lost on the way

    def attach(self, page):
        page.route_web_socket(re.compile(r".*/api/rooms/.*"), self.connect)
        page.route(re.compile(r".*/api/rooms\?.*"), self.listing)
        # Voice (#322): no STUN or TURN server; the test's phones reach each other directly.
        page.route(re.compile(r".*/api/voice/ice$"), lambda route: route.fulfill(
            status=200, content_type="application/json", body='{"iceServers": []}'))

    def listing(self, route):
        game = parse_qs(urlparse(route.request.url).query).get("game", [""])[0]
        rooms = [{"code": code, "v": r["v"], "n": len(r["members"]), "max": r["max"]}
                 for code, r in reversed(self.rooms.items())
                 if r.get("listed") and r["game"] == game and r["host"] in r["socks"] and len(r["members"]) < r["max"]]
        route.fulfill(status=200, content_type="application/json", body=json.dumps({"rooms": rooms}))

    def connect(self, ws):
        url = urlparse(ws.url)
        code = url.path.rsplit("/", 1)[1].upper()
        q = {k: v[0] for k, v in parse_qs(url.query).items()}
        if self.old_client:
            q.pop("watch", None)
        me, name, host = hashlib.sha256(q["key"].encode()).hexdigest()[:32], q["name"], q.get("host") == "1"
        if me in self.blocked:
            close(ws, 1001, "")
            return
        room = self.rooms.get(code)
        if host and self.lead and room and me in room["members"] and me != room["host"]:
            host = False  # the crown moved while it was away
        if host and (room is None or (room["host"] != me and not room["socks"])):
            room = self.rooms[code] = {"host": me, "solo": q.get("solo"), "instance": q.get("solo"), "members": {}, "socks": {}, "game": q.get("game"),
                                       "v": int(q.get("v", 0)) or None, "max": min(8, int(q.get("max", 5)))}
        elif host and room["host"] != me:
            close(ws, 4009, "Koodi on jo käytössä")
            return
        elif host and room["host"] == me:
            capacity = min(8, int(q.get("max", room["max"])))
            if not q.get("watch") and capacity < len(room["members"]):
                close(ws, 4001, "Huone on täynnä")
                return
            room.update(game=q.get("game", room["game"]), v=int(q.get("v", room["v"] or 1)), max=capacity)
        elif room is None:
            close(ws, 4004, "Huonetta ei löydy")
            return
        if host:
            room["watch"] = q.get("watch") == "1"
        seats = 8 if room["watch"] and q.get("watch") == "1" else room["max"]
        if me not in room["members"] and len(room["members"]) >= seats:
            close(ws, 4001, "Huone on täynnä")
            return
        if room["game"] in ("last-signal", "palikkamaa") and me != room["host"]:
            room["revision"] = room.get("revision", 0) + 1
        room["members"][me] = name
        old = room["socks"].get(me)
        room["socks"][me] = ws
        if old:
            close(old, 4000, "Avattu toisaalla")
        ws.on_message(lambda m: self.message(room, me, m))
        ws.on_close(lambda code, reason: self.closed(room, me, ws))
        ws.send(json.dumps({"t": "you", "id": me}))
        self.peers(room)

    def message(self, room, me, text):
        if len(text) > MSG_MAX:
            return  # same silent oversize drop as rooms/worker.js
        if text == "_ping":  # Cloudflare answers it by itself
            if me in room["socks"]:
                room["socks"][me].send("_pong")
            return
        msg = json.loads(text)
        if msg.get("t") == "_replay" and me == room["host"] and room.get("solo") == msg["solo"]:
            room["solo"] = msg["next"]
            self.peers(room)
            return
        if msg.get("t") == "_share" and me == room["host"] and room.get("solo"):
            room["first"] = dict(solo=room.pop("solo"), round=msg["round"],
                                 players=[dict(id=i, name=room["members"][i]) for i in msg["ids"]])
            if "revision" in msg:
                room["first"].update(roster=msg["roster"], revision=msg["revision"])
            self.peers(room)
            return
        if msg.get("t") == "hello" and me in self.slow:
            self.slow[me].append((room, text))
            return
        if self.old_client:
            msg.pop("w", None)
        if msg.get("t") == "_list":
            if me == room["host"]:
                room["listed"] = msg.get("on") is True
                room["pub"] = msg.get("pub") is True
            return
        if msg.get("t") in ("_fit", "_quiet"):
            if msg["t"] == "_fit":
                room.setdefault("fits", {})[me] = msg
                if "r" not in msg:
                    room.get("was", set()).discard(me)
            return
        if msg.get("t") == "_rtc" and msg.get("k") == "hi" and self.lose_hi > 0:
            self.lose_hi -= 1
            return
        if msg.get("t") == "_rtc" and self.lose_rtc.get(msg.get("k"), 0) > 0:
            self.lose_rtc[msg["k"]] -= 1
            return
        if msg.get("t") == "_rtc" and not self.old:
            msg["from"] = me
            ws = room["socks"].get(msg.get("to"))
            if ws and msg.get("to") != me:
                ws.send(json.dumps(msg))
            return
        if msg.get("t") == "bye":
            room["members"].pop(me, None)
            room["socks"].pop(me, None)
            if room["members"]:
                if self.lead and me == room["host"] and room["socks"]:
                    # The first who joined, of those with a seat; the real room takes the cheapest.
                    fits = room.get("fits", {})
                    room["host"] = min(room["socks"], key=lambda i: fits.get(i, {}).get("w", 0))
                    room["listed"] = False
                self.peers(room)
            else:
                for code, current in list(self.rooms.items()):
                    if current is room:
                        del self.rooms[code]
            return
        if me in room.get("was", ()):
            return  # a former host that has not heard yet
        if me == room["host"]:
            for other, ws in list(room["socks"].items()):
                if other != me and (not msg.get("to") or msg["to"] == other):
                    ws.send(text)
            if msg.get("t") == "_start" and "revision" in room.get("first", {}):
                room["receipt"] = room.pop("first")
                self.peers(room)
        else:
            msg["from"] = me
            host = room["socks"].get(room["host"])
            if host:
                host.send(json.dumps(msg))

    def closed(self, room, me, ws):
        if room["socks"].get(me) is ws:
            del room["socks"][me]
            self.peers(room)

    def peers(self, room):
        msg = {"t": "peers", "host": room["host"], "members": [
            {"id": i, "name": n, "on": i in room["socks"]} for i, n in room["members"].items()]}
        for field in ("solo", "first", "instance", "revision", "receipt"):
            if room.get(field):
                msg[field] = room[field]
        if room["game"]:
            msg.update(game=room["game"], v=room["v"])
        if self.lead:
            msg["lead"] = 1
            if room.get("pub"):
                msg["pub"] = 1
        for ws in list(room["socks"].values()):
            ws.send(json.dumps(msg))

    def crown(self, page):
        """The room makes this phone the host."""
        me = page.evaluate("AiPelitRooms.me")
        room = next(r for r in self.rooms.values() if me in r["members"])
        room.setdefault("was", set()).add(room["host"])
        room["was"].discard(me)
        room.update(host=me, listed=False)
        self.peers(room)

    def fit(self, page):
        """What this phone last told the room of itself."""
        me = page.evaluate("AiPelitRooms.me")
        return next(r.get("fits", {}).get(me) for r in self.rooms.values() if me in r["members"])

    def drop(self, page):
        """The phone loses its connection until `back()`."""
        me = page.evaluate("AiPelitRooms.me")
        self.blocked.add(me)
        for room in self.rooms.values():
            ws = room["socks"].get(me)
            if ws:
                close(ws, 1001, "")

    def hold_hello(self, page):
        """The phone's hellos wait until `let_hello()`: it is connected, but has not said hello."""
        self.slow[page.evaluate("AiPelitRooms.me")] = []

    def let_hello(self, page):
        for room, text in self.slow.pop(page.evaluate("AiPelitRooms.me"), []):
            self.message(room, page.evaluate("AiPelitRooms.me"), text)

    def back(self, page):
        self.blocked.discard(page.evaluate("AiPelitRooms.me"))


@pytest.fixture
def phones(site, browser):
    make_game(site.games, "huonetesti", [demo_page(), demo_page()])
    make_game(site.games, "pieni", [demo_page("pieni", 3)])
    make_game(site.games, "iso", [demo_page("iso", 8)])
    site.build()
    # Only the newest version is on the site (#346); v1 stands for a phone that kept its old copy.
    shutil.copytree(site.out / "games" / "huonetesti" / "v2", site.out / "games" / "huonetesti" / "v1")
    relay = Relay()
    contexts = []

    def phone(name, path="huonetesti/v2/", height=740, nickname=None, width=360):
        ctx = browser.new_context(viewport={"width": width, "height": height}, is_mobile=True, has_touch=True)
        contexts.append(ctx)
        if name:
            ctx.add_init_script(f"localStorage.setItem('ai-pelit:_pelaaja:nimi', {json.dumps(json.dumps(name))})")
        page = ctx.new_page()
        page.errors = []
        page.on("pageerror", lambda e: page.errors.append(str(e)))
        relay.attach(page)
        page.goto(f"{site.url}games/{path}")
        return page

    phone.relay = relay
    phone.site = site
    yield phone
    for ctx in contexts:
        ctx.close()


def text(page, id_):
    return page.locator(f"#aipr-{id_}").inner_text()


def make_room(phone, path="huonetesti/v2/"):
    host = phone("Eero", path)
    host.click("#multi")
    host.click("#aipr-create")
    host.wait_for_function("AiPelitRooms.isHost && AiPelitRooms.members.length === 1")
    return host, host.evaluate("AiPelitRooms.code")


def join(phone, name, code, path="huonetesti/v2/"):
    page = phone(name, path)
    page.click("#multi")
    page.fill("#aipr-codeIn", code.lower())
    page.click("#aipr-joinBtn")
    page.wait_for_function("AiPelitRooms.inRoom && AiPelitRooms.members.length > 1")
    return page


def start(host, guests):
    host.wait_for_function(f"AiPelitRooms.members.filter(m => m.on).length === {1 + len(guests)}")
    host.click("#aipr-start")
    for p in [host, *guests]:
        p.wait_for_function("demo.phase === 'play'")
    host.wait_for_function("demo.clock > 1")


def test_a_page_that_never_opens_the_room_has_no_errors(phones):
    page = phones("Eero")
    page.wait_for_timeout(700)  # the pause notice is checked every 250 ms
    assert page.errors == []
    assert page.locator("#aipr").count() == 0


def test_phones_meet_by_code_and_by_link(phones):
    host, code = make_room(phones)
    assert re.fullmatch(r"[A-Z]{4}", code)
    assert text(host, "code") == code
    assert host.locator("#aipr-start").is_disabled()
    guest = join(phones, "Aino", code)
    host.wait_for_function("AiPelitRooms.members.length === 2")
    # Each other phone has its voice's mute button (🔊, #322) once their call is set up.
    host.wait_for_function("document.querySelectorAll('#aipr-members button.mute').length === 1")
    guest.wait_for_function("document.querySelectorAll('#aipr-members button.mute').length === 1")
    assert host.locator("#aipr-members li").all_inner_texts() == ["👑 Eero (sinä)", "Aino\n🔊"]
    assert guest.locator("#aipr-members li").all_inner_texts() == ["👑 Eero\n🔊", "Aino (sinä)"]
    assert "Eero valitsee seuraavan pelin" in text(guest, "info")
    assert host.locator("#aipr-start").is_enabled()
    # A link joins at once, and a reload goes back to the same room.
    linked = phones("Onni", f"huonetesti/v2/?huone={code}")
    linked.wait_for_function("AiPelitRooms.members.length === 3")
    assert linked.evaluate("location.search") == ""
    linked.reload()
    linked.wait_for_function("AiPelitRooms.inRoom && AiPelitRooms.members.length === 3")
    assert linked.evaluate("[AiPelitRooms.code, AiPelitRooms.isHost]") == [code, False]
    # A wrong code says so, on the first page of the room screen.
    lost = phones("Iida")
    lost.click("#multi")
    lost.fill("#aipr-codeIn", "ZZZZ" if code != "ZZZZ" else "YYYY")
    lost.click("#aipr-joinBtn")
    lost.wait_for_function("document.getElementById('aipr-err').textContent === 'Huonetta ei löydy'")
    assert not lost.evaluate("AiPelitRooms.inRoom")
    assert lost.evaluate("demo.log") == [["leave", "Huonetta ei löydy"]]
    assert host.errors == guest.errors == linked.errors == []


@pytest.mark.parametrize("width,height", [(360, 740), (390, 844)])
def test_the_room_screen_has_no_qr_code(phones, width, height):
    # Nobody scanned it (#354, Eero's choice): friends join by the code, a link or an invite.
    host = phones("Eero", width=width, height=height)
    host.click("#multi")
    host.wait_for_function("!!window.AiPelitKaverit")
    assert host.locator("#aipr-playing").count() == 0
    host.click("#aipr-create")
    host.wait_for_function("AiPelitRooms.isHost && AiPelitRooms.members.length === 1")
    code = host.evaluate("AiPelitRooms.code")
    # A reload keeps the room and still draws no QR code.
    host.reload()
    host.wait_for_function("AiPelitRooms.isHost && AiPelitRooms.code === %r" % code)
    host.evaluate("AiPelitRooms.open()")
    assert host.locator("#aipr canvas").count() == 0
    assert host.evaluate("document.documentElement.scrollWidth") <= width
    assert host.evaluate("document.getElementById('aipr').scrollHeight") <= height
    assert text(host, "code") == code
    assert "Kaverit liittyvät tällä koodilla." in text(host, "room")


def test_a_round_goes_both_ways(phones):
    host, code = make_room(phones)
    a, b = join(phones, "Aino", code), join(phones, "Iida", code)
    start(host, [a, b])
    assert a.evaluate("demo.players.map(p => p.name)") == ["Eero", "Aino", "Iida"]
    assert a.locator("#aipr").is_hidden()
    a.evaluate("move(7, 8)")
    aino = a.evaluate("AiPelitRooms.me")
    host.wait_for_function(f"demo.dots[{json.dumps(aino)}][0] === 7")
    b.wait_for_function(f"demo.dots[{json.dumps(aino)}][0] === 7")
    host.evaluate("end()")
    for p in [host, a, b]:
        p.wait_for_function("demo.results.length === 1")
        assert p.locator("#aipr").is_visible()
        assert text(p, "result") == "Kierros 1 valmis"
    assert host.locator("#aipr-start").inner_text() == "Uusi kierros"
    # A second round.
    start(host, [a, b])
    host.evaluate("end()")
    a.wait_for_function("demo.results.length === 2")
    assert host.errors == a.errors == b.errors == []


def test_a_phone_reloaded_mid_round_gets_the_round_back(phones):
    host, code = make_room(phones)
    guest = join(phones, "Aino", code)
    start(host, [guest])
    round_ = host.evaluate("demo.round")
    guest.reload()
    guest.wait_for_function(f"demo.phase === 'play' && demo.round === {json.dumps(round_)} && demo.clock > 0")
    assert guest.locator("#aipr").is_hidden()
    # A second tab of the same phone takes over; the old one is told so.
    tab = guest.context.new_page()
    tab.errors = []
    phones.relay.attach(tab)
    tab.goto(f"{guest.url}?huone={code}")
    guest.wait_for_function("!AiPelitRooms.inRoom && document.getElementById('aipr-err').textContent === 'Avattu toisaalla'")
    tab.wait_for_function(f"demo.phase === 'play' && demo.round === {json.dumps(round_)}")
    assert host.errors == guest.errors == tab.errors == []


def test_a_host_reload_sends_everyone_back_to_the_room(phones):
    host, code = make_room(phones)
    guest = join(phones, "Aino", code)
    start(host, [guest])
    host.reload()
    host.wait_for_function("AiPelitRooms.isHost && AiPelitRooms.members.length === 2")
    guest.wait_for_function("demo.log.some(l => l[0] === 'lobby') && demo.phase === 'room'")
    assert guest.locator("#aipr-room").is_visible()
    assert not guest.evaluate("AiPelitRooms.paused")
    start(host, [guest])
    assert host.errors == guest.errors == []


def test_a_phone_away_while_the_host_reloads_comes_back_to_the_room(phones):
    host, code = make_room(phones)
    guest = join(phones, "Aino", code)
    start(host, [guest])
    phones.relay.drop(guest)
    host.reload()
    host.wait_for_function("AiPelitRooms.isHost && AiPelitRooms.members.length === 2")
    phones.relay.back(guest)
    guest.wait_for_function("demo.log.some(l => l[0] === 'lobby') && AiPelitRooms.connected", timeout=8000)
    assert guest.locator("#aipr-room").is_visible()


def test_the_round_waits_for_a_phone_that_drops_off(phones):
    host, code = make_room(phones)
    guest = join(phones, "Aino", code)
    other = join(phones, "Iida", code)
    start(host, [guest, other])
    phones.relay.drop(guest)
    host.wait_for_function("document.getElementById('aipr-pauseText').textContent === '⏸ Odotetaan: Aino'")
    other.wait_for_function("document.getElementById('aipr-pauseText').textContent === '⏸ Odotetaan: Aino'")
    guest.wait_for_function("document.getElementById('aipr-pauseText').textContent === 'Yhteys katkesi – yhdistetään…'")
    assert host.locator("#aipr-goOn").is_visible()
    assert other.locator("#aipr-goOn").is_hidden()
    held = host.evaluate("demo.clock")
    host.wait_for_timeout(500)
    assert host.evaluate("[demo.clock, AiPelitRooms.paused]") == [held, True]
    # Back again: the round goes on.
    phones.relay.back(guest)
    host.wait_for_function(f"!AiPelitRooms.paused && demo.clock > {held}", timeout=8000)
    other.wait_for_function("document.getElementById('aipr-pause').hidden")
    # Dropped again, and the host goes on without them; the game hears who the computer takes.
    phones.relay.drop(guest)
    host.wait_for_function("AiPelitRooms.waiting.length === 1")
    aino = guest.evaluate("AiPelitRooms.me")
    host.click("#aipr-goOn")
    host.wait_for_function(f"!AiPelitRooms.paused && demo.bots.includes({json.dumps(aino)})")
    other.wait_for_function("!AiPelitRooms.paused")
    # When the phone comes back, it takes its player back.
    phones.relay.back(guest)
    host.wait_for_function("demo.bots.length === 0", timeout=8000)
    guest.wait_for_function("demo.phase === 'play' && AiPelitRooms.connected && !AiPelitRooms.paused")
    assert host.errors == guest.errors == other.errors == []


def test_a_phone_away_when_the_round_ends_gets_its_result_once(phones):
    host, code = make_room(phones)
    guest = join(phones, "Aino", code)
    third = join(phones, "Iida", code)
    start(host, [guest, third])
    phones.relay.drop(guest)
    host.wait_for_function("AiPelitRooms.waiting.length === 1")
    host.click("#aipr-goOn")
    host.evaluate("end()")
    third.wait_for_function("demo.results.length === 1")
    first = host.evaluate("demo.round")
    # Another round without Aino, then she is back: she still gets the round she was in, once.
    start(host, [third])
    host.evaluate("end()")
    third.wait_for_function("demo.results.length === 2")
    phones.relay.back(guest)
    guest.wait_for_function("demo.results.length === 1 && demo.phase === 'room'", timeout=8000)
    assert guest.evaluate("demo.results") == [first]
    assert text(guest, "result") == "Kierros 1 valmis"
    assert guest.locator("#aipr-room").is_visible()
    assert host.errors == guest.errors == third.errors == []


def test_a_phone_reloaded_while_away_hears_the_round_before_its_end(phones):
    host, code = make_room(phones)
    guest = join(phones, "Aino", code)
    third = join(phones, "Iida", code)
    start(host, [guest, third])
    first = host.evaluate("demo.round")
    phones.relay.drop(guest)
    host.wait_for_function("AiPelitRooms.waiting.length === 1")
    host.click("#aipr-goOn")
    host.evaluate("end()")
    start(host, [third])
    # Aino's page reloads as her phone comes back: a fresh page, which knows no round yet.
    phones.relay.back(guest)
    guest.reload()
    guest.wait_for_function("demo.results.length === 1 && demo.phase === 'room'", timeout=8000)
    assert guest.evaluate("demo.results") == [first]
    starts = guest.evaluate("demo.log.filter(l => l[0] === 'start')")
    assert starts == [["start", first, True]]
    assert text(guest, "result") == "Kierros 1 valmis"
    # The round Iida is playing now is not Aino's: she waits for the next one.
    assert text(guest, "info") == "Kierros on käynnissä – pääset mukaan seuraavaan."
    assert host.errors == guest.errors == third.errors == []


def test_a_page_reloading_as_the_round_ends_still_gets_its_result(phones):
    # The host sees the phone connected again before its hello: the end it sends then reaches a
    # page that does not know the round yet. Unconfirmed, it is sent again after the hello.
    host, code = make_room(phones)
    guest = join(phones, "Aino", code)
    start(host, [guest])
    first = host.evaluate("demo.round")
    phones.relay.hold_hello(guest)
    guest.reload()
    guest.wait_for_function("AiPelitRooms.connected")
    host.wait_for_function("AiPelitRooms.members.every(m => m.on)")
    host.evaluate("end()")
    guest.wait_for_timeout(300)
    assert guest.evaluate("demo.results") == []
    phones.relay.let_hello(guest)
    guest.wait_for_function("demo.results.length === 1 && demo.phase === 'room'")
    assert guest.evaluate("demo.results") == [first]
    # Confirmed now: another hello (a second reload) does not send it again.
    guest.reload()
    guest.wait_for_function("AiPelitRooms.inRoom && AiPelitRooms.connected")
    guest.wait_for_timeout(400)
    assert guest.evaluate("demo.heard") == []
    assert host.errors == guest.errors == []


def test_a_result_heard_twice_counts_once(phones):
    host, code = make_room(phones)
    guest = join(phones, "Aino", code)
    start(host, [guest])
    host.evaluate("end()")
    guest.wait_for_function("demo.results.length === 1")
    r = guest.evaluate("demo.round")
    assert guest.evaluate(f"AiPelitRooms.once({json.dumps(r)})") is False
    guest.reload()
    guest.wait_for_function("AiPelitRooms.inRoom && AiPelitRooms.connected")
    assert guest.evaluate(f"AiPelitRooms.once({json.dumps(r)})") is False


def test_a_typed_code_from_another_version_opens_the_rooms_version(phones):
    host, code = make_room(phones, "huonetesti/v2/")
    guest = phones("Aino", "huonetesti/v1/")
    guest.click("#multi")
    guest.fill("#aipr-codeIn", code)
    guest.click("#aipr-joinBtn")
    guest.wait_for_url(re.compile(r".*/games/huonetesti/v2/$"))
    guest.wait_for_function("AiPelitRooms.inRoom && AiPelitRooms.members.length === 2")
    host.wait_for_function("AiPelitRooms.members.length === 2")
    # Another game altogether works the same way.
    small, small_code = make_room(phones, "pieni/v1/")
    away = phones("Onni", "huonetesti/v2/")
    away.click("#multi")
    away.fill("#aipr-codeIn", small_code)
    away.click("#aipr-joinBtn")
    away.wait_for_url(re.compile(r".*/games/pieni/v1/$"))
    away.wait_for_function("AiPelitRooms.inRoom && AiPelitRooms.members.length === 2")
    assert guest.errors == away.errors == []


def test_a_room_in_an_older_version_is_refused_with_a_reason(phones):
    # Only the newest version is kept (#346): the old room's address would only bring the guest
    # back to the newest, so it says why instead of going round.
    host, code = make_room(phones, "huonetesti/v1/")
    guest = phones("Aino", "huonetesti/v2/")
    guest.click("#multi")
    guest.fill("#aipr-codeIn", code)
    guest.click("#aipr-joinBtn")
    guest.wait_for_function("document.getElementById('aipr-err').textContent.indexOf('vanhemmassa versiossa') >= 0")
    assert not guest.evaluate("AiPelitRooms.inRoom")
    assert guest.evaluate("location.pathname").endswith("/games/huonetesti/v2/")
    assert guest.errors == []


def test_back_from_a_room_in_another_game_goes_to_that_games_page_then_the_shelf(phones):
    # Back always goes up (#68), even after a typed code moved the phone to another game.
    site = phones.site
    small, small_code = make_room(phones, "pieni/v1/")
    for name, code, url, page in [("Iida", small_code, r".*/games/pieni/v1/$", "pieni")]:
        away = phones(name, "huonetesti/v2/")
        away.goto(site.url)
        away.click('.shelf-row[data-slug="huonetesti"] .shelf-row-main')
        away.click('.version[data-n="2"] a')
        away.wait_for_url(re.compile(r".*/games/huonetesti/v2/$"))
        away.click("#multi")
        away.fill("#aipr-codeIn", code)
        away.click("#aipr-joinBtn")
        away.wait_for_url(re.compile(url))
        away.wait_for_function("AiPelitRooms.inRoom && AiPelitRooms.members.length === 2")
        # The phone's own back goes to the room's game's page, and from there to the shelf.
        away.go_back()
        away.wait_for_url(f"{site.url}#/{page}")
        away.wait_for_selector(".version")
        away.go_back()
        away.wait_for_selector('.shelf-row[data-slug="huonetesti"]')
        assert away.url == site.url
        assert away.errors == []


def test_a_room_that_does_not_say_its_game_is_refused(phones):
    # Kirkkis v2 makes its rooms without saying its game; a game on rooms.js must not join one.
    old = phones("Eero")
    old.evaluate("""() => { const u = new URL('../../../api/rooms/VANH', location.href); u.protocol = 'ws:';
      u.search = new URLSearchParams({ key: 'f'.repeat(32), name: 'Eero', host: '1' }); window.oldWs = new WebSocket(u); }""")
    old.wait_for_function("window.oldWs.readyState === 1")
    guest = phones("Aino")
    guest.click("#multi")
    guest.fill("#aipr-codeIn", "VANH")
    guest.click("#aipr-joinBtn")
    guest.wait_for_function("document.getElementById('aipr-err').textContent === 'Huone on toisessa pelissä.'")
    assert not guest.evaluate("AiPelitRooms.inRoom")
    assert guest.evaluate("location.pathname").endswith("/games/huonetesti/v2/")
    # It left the room again: only the old game's phone is in it.
    assert list(phones.relay.rooms["VANH"]["members"].values()) == ["Eero"]
    assert guest.errors == []


def test_a_room_takes_as_many_phones_as_the_game_says(phones):
    host, code = make_room(phones, "pieni/v1/")
    guests = [join(phones, n, code, "pieni/v1/") for n in ["Aino", "Eetu"]]
    host.wait_for_function("AiPelitRooms.members.length === 3")
    assert text(host, "info") == "3 pelaajaa. Seuraavat pääsevät katsomaan."
    # An older page cannot watch (#869), and is refused as before.
    full = phones("Kuudes", "pieni/v1/")
    phones.relay.old_client = True
    full.click("#multi")
    full.fill("#aipr-codeIn", code)
    full.click("#aipr-joinBtn")
    full.wait_for_function("document.getElementById('aipr-err').textContent === 'Huone on täynnä'")
    # The host leaving closes the room for everyone.
    host.click("#aipr-back")
    host.wait_for_function("demo.phase === 'menu' && document.getElementById('aipr').hidden")
    for g in guests:
        g.wait_for_function("!AiPelitRooms.inRoom && document.getElementById('aipr-err').textContent === 'Huone suljettiin.'")


def test_the_name_is_the_phones_one_nickname(phones):
    # No nickname: an animal name, kept through a reload, but not made the high-score nickname.
    page = phones(None)
    page.click("#multi")
    picked = page.input_value("#aipr-name")
    assert picked
    page.reload()
    page.click("#multi")
    assert page.input_value("#aipr-name") == picked
    assert page.evaluate("localStorage.getItem('ai-pelit:_pelaaja:nimi')") is None
    # A typed name is the phone's nickname, for the high-score lists too.
    page.fill("#aipr-name", "  Pikku   Myy ")
    page.click("#aipr-create")
    page.wait_for_function("AiPelitRooms.members.length === 1")
    assert page.locator("#aipr-members li").all_inner_texts() == ["👑 Pikku Myy (sinä)"]
    assert page.evaluate("JSON.parse(localStorage.getItem('ai-pelit:_pelaaja:nimi'))") == "Pikku Myy"


def test_the_room_screen_fits_a_small_phone(phones):
    host = phones("Eero", height=640)
    host.click("#multi")
    host.click("#aipr-create")
    host.wait_for_function("AiPelitRooms.members.length === 1")
    code = host.evaluate("AiPelitRooms.code")
    for n in ["Aino", "Eetu", "Iida", "Onni"]:
        join(phones, n, code)
    host.wait_for_function("AiPelitRooms.members.length === 5")
    # Everything is on the screen without scrolling, the way out included.
    for part in ["#aipr-code", "#aipr-pub", "#aipr-start", "#aipr-back"]:
        box = host.locator(part).bounding_box()
        assert box["y"] >= 0 and box["y"] + box["height"] <= 640, part


# A host control like Kaahari's track choice, put under the player list with AiPelitRooms.extra().
EXTRA = """() => {
  const row = document.createElement('div');
  row.id = 'tracks';
  row.style.cssText = 'display:flex;gap:8px';
  window.picked = null;
  for (const t of ['Hiekkaranta', 'Viidakko', 'Laavaluola']) {
    const b = document.createElement('button');
    b.textContent = t;
    b.onclick = () => { window.picked = t; };
    row.appendChild(b);
  }
  AiPelitRooms.extra(row);
}"""


@pytest.mark.parametrize("width,height", [(740, 360), (640, 360), (844, 390)])
def test_the_room_screen_fits_a_phone_on_its_side(phones, width, height):
    # Sideways (#95) the room is two columns: the code left, the players and buttons right.
    # A full room of eight, with the game's own host controls, still fits without scrolling.
    host = phones("Eero", "iso/v1/", width=width, height=height)
    host.click("#multi")
    host.click("#aipr-create")
    host.wait_for_function("AiPelitRooms.members.length === 1")
    host.evaluate(EXTRA)
    code = host.evaluate("AiPelitRooms.code")
    for n in ["Aino", "Eetu", "Iida", "Onni", "Lumi", "Väinö"]:
        join(phones, n, code, "iso/v1/")
    guest = phones("Kaisa", "iso/v1/", width=width, height=height)
    guest.click("#multi")
    guest.fill("#aipr-codeIn", code.lower())
    guest.click("#aipr-joinBtn")
    host.wait_for_function("AiPelitRooms.members.filter(m => m.on).length === 8")
    guest.wait_for_function("AiPelitRooms.inRoom && AiPelitRooms.members.length === 8")
    assert text(host, "info") == "8 pelaajaa – huone on täynnä."
    for page, parts in [(host, ["#aipr-code", "#tracks", "#aipr-pub", "#aipr-start", "#aipr-back"]),
                        (guest, ["#aipr-code", "#aipr-info", "#aipr-back"])]:
        assert page.evaluate("document.getElementById('aipr').scrollHeight") <= height
        assert page.locator("#aipr-members li").count() == 8
        for part in parts + ["#aipr-members li >> nth=7"]:
            box = page.locator(part).bounding_box()
            assert box["y"] >= 0 and box["y"] + box["height"] <= height, part
            assert box["x"] >= 0 and box["x"] + box["width"] <= width, part
    code_, start_ = host.locator("#aipr-code").bounding_box(), host.locator("#aipr-start").bounding_box()
    assert code_["x"] + code_["width"] < start_["x"]
    # The game's own control and the start button both take a tap where they show.
    host.locator("#tracks button >> nth=1").click()
    assert host.evaluate("window.picked") == "Viidakko"
    host.click("#aipr-start")
    host.wait_for_function("demo.phase === 'play'")
    guest.wait_for_function("demo.phase === 'play'")


def test_a_public_room_is_listed_for_the_game_and_joined_with_a_tap(phones):
    host, code = make_room(phones)
    stranger = phones("Aino", "huonetesti/v1/")
    stranger.click("#multi")
    stranger.wait_for_function("!document.getElementById('aipr-none').hidden")
    assert text(stranger, "none") == "Ei avoimia huoneita juuri nyt."
    # The host makes the room public; a phone on another version of the game sees it.
    host.check("#aipr-pub")
    stranger.wait_for_selector("#aipr-rooms button", timeout=8000)
    assert stranger.locator("#aipr-rooms button").all_inner_texts() == [f"{code} · 1/5 pelaajaa"]
    # A phone on another game does not.
    other = phones("Iida", "pieni/v1/")
    other.click("#multi")
    other.wait_for_function("!document.getElementById('aipr-none').hidden")
    # One tap joins, in the room's own version; a guest has no switch.
    stranger.click("#aipr-rooms button")
    stranger.wait_for_url(re.compile(r".*/huonetesti/v2/$"))
    stranger.wait_for_function("AiPelitRooms.inRoom && AiPelitRooms.members.length === 2")
    assert stranger.locator("#aipr-pubRow").is_hidden()
    # While a round runs the room is off the list, and back on once it ends.
    watcher = phones("Onni")
    watcher.click("#multi")
    watcher.wait_for_selector("#aipr-rooms button", timeout=8000)
    start(host, [stranger])
    watcher.wait_for_function("!document.querySelector('#aipr-rooms button')", timeout=8000)
    # A round over while the game's own end screen is up: still off until the room shows again.
    host.evaluate("AiPelitRooms.endRound()")
    host.wait_for_timeout(300)
    assert phones.relay.rooms[code]["listed"] is False
    host.evaluate("end()")
    watcher.wait_for_selector("#aipr-rooms button", timeout=8000)
    # A host reload keeps the room public; switched off, it leaves the list.
    host.reload()
    host.wait_for_function("AiPelitRooms.isHost && AiPelitRooms.members.length === 2")
    assert host.locator("#aipr-pub").is_checked()
    host.uncheck("#aipr-pub")
    watcher.wait_for_function("!document.querySelector('#aipr-rooms button')", timeout=8000)
    assert host.errors == stranger.errors == watcher.errors == other.errors == []


def test_a_game_in_turns_waits_only_for_the_phone_on_turn(phones):
    """turns() (#297): the round waits only for an away phone the game needs now, the host's button
    skips its turn, a phone that leaves keeps its player, and it can come back to the round."""
    TURNS = "window.turn = ''; AiPelitRooms.turns(id => id === turn); AiPelitRooms.on('skip', ids => demo.log.push(['skip', ids]))"
    host, code = make_room(phones)
    guest = join(phones, "Aino", code)
    other = join(phones, "Iida", code)
    for p in (host, guest, other):
        p.evaluate(TURNS)
    start(host, [guest, other])
    aino = guest.evaluate("AiPelitRooms.me")
    # Aino leaves the room mid-round: no one waits and the computer does not take her player.
    guest.evaluate("AiPelitRooms.leave()")
    host.wait_for_function(f"!AiPelitRooms.members.find(m => m.id === {json.dumps(aino)}).on")
    held = host.evaluate("demo.clock")
    host.wait_for_function(f"demo.clock > {held} + 2")
    assert host.evaluate("[AiPelitRooms.paused, demo.bots, AiPelitRooms.isReleased(%s)]" % json.dumps(aino)) == [False, [], False]
    # Her turn: every phone waits, and the host can skip it.
    host.evaluate(f"turn = {json.dumps(aino)}")
    host.wait_for_function("document.getElementById('aipr-pauseText').textContent === '⏸ Odotetaan: Aino'")
    other.wait_for_function("document.getElementById('aipr-pauseText').textContent === '⏸ Odotetaan: Aino'")
    assert host.inner_text("#aipr-goOn") == "Ohita vuoro"
    host.click("#aipr-goOn")
    host.wait_for_function(f"demo.log.some(l => l[0] === 'skip' && l[1][0] === {json.dumps(aino)})")
    host.evaluate("turn = ''")
    host.wait_for_function("!AiPelitRooms.paused")
    other.wait_for_function("document.getElementById('aipr-pause').hidden")
    # Her room screen offers the round back, and one tap takes her into it.
    guest.click("#multi")
    assert guest.inner_text("#aipr-again") == f"↩ Palaa kierrokseen {code}"
    guest.click("#aipr-again")
    guest.wait_for_function("demo.phase === 'play' && AiPelitRooms.inRoom && AiPelitRooms.players.length === 3")
    # The round ends: nothing is left to come back to.
    host.evaluate("end()")
    guest.wait_for_function("demo.phase === 'room'")
    guest.click("#aipr-back")
    guest.click("#multi")
    assert guest.locator("#aipr-again").is_hidden()
    assert host.errors == guest.errors == other.errors == []


def test_a_game_not_in_turns_never_offers_the_round_back(phones):
    host, code = make_room(phones)
    guest = join(phones, "Aino", code)
    start(host, [guest])
    guest.evaluate("AiPelitRooms.leave()")
    host.wait_for_function("demo.bots.length === 1")
    guest.click("#multi")
    assert guest.locator("#aipr-again").is_hidden()
    assert guest.evaluate("localStorage.getItem('ai-pelit:_huone:kesken')") is None


def test_a_round_left_in_turns_is_forgotten_when_the_host_restarts(phones):
    """#297: the host reloads while a phone that left is away; that round is gone, so coming back
    lands in the room and the button is not offered again."""
    host, code = make_room(phones)
    guest = join(phones, "Aino", code)
    other = join(phones, "Iida", code)
    for p in (host, guest, other):
        p.evaluate("AiPelitRooms.turns(id => false)")
    start(host, [guest, other])
    guest.evaluate("AiPelitRooms.leave()")
    host.reload()
    host.wait_for_function("AiPelitRooms.isHost && AiPelitRooms.connected")
    host.evaluate("AiPelitRooms.turns(id => false)")
    guest.click("#multi")
    guest.click("#aipr-again")
    guest.wait_for_function("AiPelitRooms.inRoom && localStorage.getItem('ai-pelit:_huone:kesken') === null", timeout=8000)
    assert guest.locator("#aipr-room").is_visible()
    assert guest.evaluate("AiPelitRooms.players") == []
    assert host.errors == guest.errors == other.errors == []


def test_a_phone_that_leaves_a_full_room_in_turns_keeps_its_seat(phones):
    """#297: in a full room, a phone that leaves a round played in turns keeps its seat, so a
    newcomer only watches (#869) and "Palaa kierrokseen" still gets back in."""
    path = "pieni/v1/"
    host, code = make_room(phones, path)
    guest = join(phones, "Aino", code, path)
    other = join(phones, "Iida", code, path)
    for p in (host, guest, other):
        p.evaluate("AiPelitRooms.turns(id => false)")
    start(host, [guest, other])
    aino = guest.evaluate("AiPelitRooms.me")
    guest.evaluate("AiPelitRooms.leave()")
    host.wait_for_function(f"!AiPelitRooms.members.find(m => m.id === {json.dumps(aino)}).on")
    late = join(phones, "Ville", code, path)
    late.wait_for_function("AiPelitRooms.watching && demo.phase === 'play'")
    assert host.evaluate("AiPelitRooms.members.length") == 4
    # Aino comes back into the round.
    guest.click("#multi")
    guest.click("#aipr-again")
    guest.wait_for_function("demo.phase === 'play' && AiPelitRooms.inRoom && AiPelitRooms.players.length === 3", timeout=8000)
    assert host.errors == guest.errors == other.errors == []


def test_host_switches_game_and_guests_follow_same_room(phones):
    host, code = make_room(phones)
    guest = join(phones, "Aino", code)
    host.wait_for_function("!document.getElementById('aipr-switchGame').hidden")
    assert guest.locator("#aipr-switchGame").is_hidden()
    host.click("#aipr-switchGame")
    assert host.locator("#aipr-gameList button[data-game='pieni']").count() == 1
    host.click("#aipr-gameList button[data-game='iso']")
    host.wait_for_url(re.compile(r"/games/iso/v1/"))
    guest.wait_for_url(re.compile(r"/games/iso/v1/"))
    host.wait_for_function("AiPelitRooms.isHost && AiPelitRooms.members.length === 2")
    guest.wait_for_function("!AiPelitRooms.isHost && AiPelitRooms.members.length === 2")
    assert host.evaluate("AiPelitRooms.code") == guest.evaluate("AiPelitRooms.code") == code
    start(host, [guest])
    assert host.locator("#aipr-switchGame").is_hidden()
    host.evaluate("end()")
    guest.wait_for_function("demo.results.length === 1")
    assert host.errors == guest.errors == []


def test_the_host_may_pick_a_game_with_fewer_seats_than_phones(phones):
    """#869: everyone follows, and those without a seat watch."""
    host, code = make_room(phones)
    guests = [join(phones, n, code) for n in ("Aino", "Iida", "Onni")]
    host.wait_for_function("AiPelitRooms.members.length === 4")
    host.click("#aipr-switchGame")
    host.click("#aipr-gameList button[data-game='pieni']")
    for p in [host, *guests]:
        p.wait_for_url(re.compile(r"/games/pieni/v1/"))
    host.wait_for_function("AiPelitRooms.isHost && AiPelitRooms.members.filter(m => m.on).length === 4")
    assert text(host, "info") == "4 paikalla – 3 pelaa kerrallaan, muut katsovat."
    host.click("#aipr-start")
    for p in [host, *guests]:
        p.wait_for_function("demo.phase === 'play'", timeout=8000)
    assert [p.evaluate("AiPelitRooms.watching") for p in [host, *guests]] == [False, False, False, True]
    assert all(not p.errors for p in [host, *guests])


def test_last_member_explicitly_leaving_frees_code_but_dropping_does_not(phones):
    host, code = make_room(phones)
    host.click("#aipr-back")
    host.wait_for_function("!AiPelitRooms.inRoom")
    host.wait_for_timeout(200)
    assert code not in phones.relay.rooms
    lost = phones("Aino", f"huonetesti/v2/?huone={code}")
    lost.wait_for_function("!AiPelitRooms.inRoom && document.getElementById('aipr-err').textContent === 'Huonetta ei löydy'")


def test_back_chip_leaves_if_alone(phones):
    host, code = make_room(phones)
    host.click("#ai-pelit-back")
    host.click("#ai-pelit-takaisin")
    host.wait_for_url(re.compile(r"/#/?$|/#/huonetesti$"))
    host.wait_for_timeout(200)
    assert code not in phones.relay.rooms



def test_two_guests_follow_a_switch_and_one_that_dropped_off_follows_on_return(phones):
    host, code = make_room(phones)
    here = join(phones, "Aino", code)
    away = join(phones, "Iida", code)
    host.wait_for_function("AiPelitRooms.members.filter(m => m.on).length === 3")
    phones.relay.drop(away)
    host.wait_for_function("AiPelitRooms.members.filter(m => m.on).length === 2")
    host.click("#aipr-switchGame")
    host.click("#aipr-gameList button[data-game='iso']")
    host.wait_for_url(re.compile(r"/games/iso/v1/"))
    here.wait_for_url(re.compile(r"/games/iso/v1/"))
    # Back from a lost connection, the phone that missed the switch lands in the new game too.
    phones.relay.back(away)
    away.wait_for_url(re.compile(r"/games/iso/v1/"), timeout=15_000)
    away.wait_for_function("AiPelitRooms.inRoom && !AiPelitRooms.isHost")
    host.wait_for_function("AiPelitRooms.members.filter(m => m.on).length === 3")
    assert {p.evaluate("AiPelitRooms.code") for p in (host, here, away)} == {code}
    # A reload in the new game keeps the room and the host's role.
    host.reload()
    host.wait_for_function("AiPelitRooms.isHost && AiPelitRooms.members.length === 3")
    assert host.errors == here.errors == away.errors == []


def test_back_chip_with_others_in_the_room_keeps_it(phones):
    host, code = make_room(phones)
    guest = join(phones, "Aino", code)
    host.wait_for_function("AiPelitRooms.members.length === 2")
    host.click("#ai-pelit-back")
    host.click("#ai-pelit-takaisin")
    host.wait_for_url(re.compile(r"/#/?$|/#/huonetesti$"))
    host.wait_for_timeout(200)
    assert code in phones.relay.rooms
    assert guest.evaluate("AiPelitRooms.inRoom")


def test_the_host_stops_a_round_from_the_chip_and_everyone_is_back_in_the_room(phones):
    # #392: the host's "‹ Pelit" menu ends a round still going; a first tap only asks.
    host, code = make_room(phones)
    here, away = join(phones, "Aino", code), join(phones, "Iida", code)
    # Nobody has the button outside a round, and a guest never has it.
    host.click("#ai-pelit-back")
    assert host.locator("#ai-pelit-lopeta").is_hidden()
    host.click("#ai-pelit-back")
    start(host, [here, away])
    here.click("#ai-pelit-back")
    assert here.locator("#ai-pelit-lopeta").is_hidden()
    here.click("#ai-pelit-back")
    # Something delivered to a phone that is away is not sent again once the round is stopped.
    phones.relay.drop(away)
    host.wait_for_function("AiPelitRooms.members.filter(m => m.on).length === 2")
    host.evaluate("AiPelitRooms.deliver({ t: 'kesken' })")
    here.wait_for_function("demo.heard.includes('kesken')")
    host.click("#ai-pelit-back")
    stop = host.locator("#ai-pelit-lopeta")
    assert stop.inner_text() == "⏹ Lopeta kierros kaikilta"
    stop.click()
    assert stop.inner_text() == "✓ Kyllä, lopeta kaikilta"
    assert host.evaluate("demo.phase") == "play"
    stop.click()
    assert host.locator("#ai-pelit-valikko").is_hidden()
    for p in (host, here):
        p.wait_for_function("demo.log.some(l => l[0] === 'lobby') && demo.phase === 'room'")
        assert p.locator("#aipr-room").is_visible()
    assert text(host, "result") == "Lopetit kierroksen."
    assert text(here, "result") == "Eero lopetti kierroksen."
    assert host.evaluate("[AiPelitRooms.round, AiPelitRooms.canStop, AiPelitRooms.paused]") == ["", False, False]
    phones.relay.back(away)
    away.wait_for_function("demo.log.some(l => l[0] === 'lobby') && AiPelitRooms.connected", timeout=8000)
    away.wait_for_timeout(300)
    assert away.locator("#aipr-room").is_visible()
    # A new round starts as usual, and the menu offers the stop again. The stopped round's
    # undelivered message never reaches the phone that was away (it would come before the new
    # round, as an old round's end).
    start(host, [here, away])
    phones.relay.drop(away)
    host.wait_for_function("AiPelitRooms.members.filter(m => m.on).length === 2")
    phones.relay.back(away)
    host.wait_for_function("AiPelitRooms.members.filter(m => m.on).length === 3", timeout=8000)
    away.wait_for_timeout(500)
    assert "kesken" not in away.evaluate("demo.heard")
    assert [l for l in away.evaluate("demo.log") if l[0] == "start" and l[2]] == []
    host.click("#ai-pelit-back")
    assert host.locator("#ai-pelit-lopeta").is_visible()
    assert host.errors == here.errors == away.errors == []
