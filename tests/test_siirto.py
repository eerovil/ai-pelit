"""Game progress on every device of one player (#758): public/siirto.js, on the shelf and in games.

Each phone is its own Chromium context with its own id. `Saves` answers /api/saves as server/api.js
does (tested on its own by tests/server/saves.test.mjs), for the phones in `joined`.
"""

import json
import re

import pytest
from playwright.sync_api import expect

from conftest import make_game

A, B, C = "a" * 32, "b" * 32, "c" * 32
GAME = "ai-pelit:palat:"
PAGE = """<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><body>
<p id="n"></p><script>document.getElementById('n').textContent = localStorage.getItem('ai-pelit:palat:taso') || 'alku';</script>
<script src="../../../back.js"></script>"""


class Saves:
    def __init__(self):
        self.group = "g1"
        self.joined = {A, B}
        self.rows = {}  # game -> {rev, version, played, log, data}
        self.calls = []  # (path, body)
        self.online = True
        self.lose = 0  # how many of the next sends are kept but never answered
        self.hold = None  # a list: reads wait in it until let go
        self.broken = None  # answered to every read as it is

    def attach(self, context):
        context.route(re.compile(r".*/api/.*"), lambda r: r.fulfill(status=404, body="{}"))
        context.route(re.compile(r".*/api/saves(/read)?$"), self.answer)

    def sends(self):
        return [b for p, b in self.calls if p == "saves"]

    def answer(self, route):
        path = route.request.url.split("/api/")[1]
        body = json.loads(route.request.post_data)
        self.calls.append((path, body))
        if not self.online:
            return route.abort()
        if path == "saves/read" and self.hold is not None:
            return self.hold.append((route, body))
        status, out = self.read(body) if path == "saves/read" else self.write(body)
        if path == "saves" and self.lose:
            self.lose -= 1
            return route.abort()
        return route.fulfill(status=status, content_type="application/json", body=json.dumps(out))

    def read(self, body):
        if self.broken is not None:
            return 200, self.broken
        if body["player"] not in self.joined:
            return 200, {"group": None}
        if "game" in body:
            return 200, {"group": self.group, "save": self.rows.get(body["game"])}
        heads = {g: {k: r[k] for k in ("rev", "version", "played")} for g, r in self.rows.items()}
        return 200, {"group": self.group, "saves": heads}

    def write(self, body):
        if body["player"] not in self.joined:
            return 403, {"error": "not joined"}
        old = self.rows.get(body["game"])
        if old and (old["version"] > body["version"] or old["rev"] not in [*body["bases"], body["rev"]]):
            return 409, {"error": "another save"}
        self.rows[body["game"]] = {"rev": body["rev"], "version": body["version"], "played": body.get("played"),
                                   "data": body["data"], "log": [*(old["log"] if old else []), body["rev"]]}
        return 200, {"rev": body["rev"]}

    def level(self):
        row = self.rows.get("palat")
        return row and dict(row["data"]).get("taso")


class Phone:
    """A phone on the shelf. play(level) is a round in the game that ends in that level."""

    def __init__(self, browser, site, saves, player, name="Aino"):
        self.site, self.saves = site, saves
        self.ctx = browser.new_context(viewport={"width": 360, "height": 740}, has_touch=True, service_workers="block")
        saves.attach(self.ctx)
        self.page = self.ctx.new_page()
        self.errors = []
        self.page.on("pageerror", lambda e: self.errors.append(str(e)))
        self.page.goto(site.url + "manifest.webmanifest")
        self.page.evaluate("([id, name]) => { localStorage['ai-pelit:_pelaaja:id'] = JSON.stringify(id);"
                           " if (name) localStorage['ai-pelit:_pelaaja:nimi'] = JSON.stringify(name); }", [player, name])

    def get(self, key="taso", head=GAME):
        return self.page.evaluate("k => localStorage.getItem(k)", head + key)

    def set(self, value, key="taso", head=GAME):
        self.page.evaluate("([k, v]) => v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v)", [head + key, value])

    def note(self):
        return json.loads(self.get("palat", "ai-pelit:_siirto:") or "{}")

    def shelf(self, settle=True):
        self.page.goto(self.site.url + "manifest.webmanifest")  # a hash-only goto would not load the page
        self.page.goto(self.site.url)
        self.page.locator(".shelf-row").first.wait_for()
        if settle:
            self.page.wait_for_load_state("networkidle")
        return self

    def open(self):
        self.page.locator('a[href="games/palat/v1/"]').first.click()
        return self

    def in_game(self, level):
        self.page.wait_for_url("**/games/palat/v1/")
        expect(self.page.locator("#n")).to_have_text(level)
        self.page.wait_for_function("!!window.AiPelitSiirto")
        return self

    def play(self, level, before):
        self.open().in_game(before)
        self.set(level)
        return self.shelf()

    def hide(self):
        """The game goes off the screen, its page still there. A test that needs the game page's own
        send uses this: Playwright now and then never hands on a request of a page being left
        (2 of 24 tries; with no interception 0 of 80 were lost)."""
        self.page.evaluate("""() => { Object.defineProperty(document, 'visibilityState', {value: 'hidden', configurable: true});
            document.dispatchEvent(new Event('visibilitychange')); }""")

    def dialog(self):
        return self.page.get_by_role("dialog", name="Kumpi tallennus jatkaa?")


@pytest.fixture
def saves(site):
    make_game(site.games, "palat", [PAGE], title="Palat")
    make_game(site.games, "toinen", [PAGE.replace("palat", "toinen")])
    site.build()
    return Saves()


@pytest.fixture
def phones(browser, site, saves):
    made = []

    def phone(player, **kw):
        made.append(Phone(browser, site, saves, player, **kw))
        return made[-1]

    yield phone
    for p in made:
        assert p.errors == []
        p.ctx.close()


def both_at(phones, level="1"):
    a, b = phones(A), phones(B)
    a.set(level)
    a.shelf()
    b.shelf()
    assert b.get() == level
    return a, b


def test_a_round_goes_on_from_the_other_device(phones, saves):
    a, b = both_at(phones, "3")  # an old save goes up from the shelf, a new phone gets it (S1, S2)
    b.play("4", before="3")
    assert saves.level() == "4"
    a.open().in_game("4")  # A's shelf was open all the time: the save comes as the game opens


def test_a_game_page_sends_when_it_is_hidden(phones, saves):
    a, _ = both_at(phones)
    a.open().in_game("1")
    a.set("2")
    with a.page.expect_response("**/api/saves"):
        a.hide()
    assert saves.level() == "2"
    assert saves.rows["palat"]["played"] > 1.7e12


def test_both_played_the_player_picks(phones, saves):
    for pick, level in (("Tämä laite", "20"), ("Toinen laite", "30")):
        saves.rows.clear()
        a, b = both_at(phones)
        saves.online = False
        a.play("20", before="1")
        saves.online = True
        b.play("30", before="1")
        a.shelf()
        assert (a.get(), saves.level()) == ("20", "30")  # nothing replaced without asking
        a.open()
        expect(a.dialog()).to_contain_text("lopullisesti")
        expect(a.dialog().get_by_role("button", name=re.compile(r"^Tämä laite\s*pelattu \d"))).to_be_visible()
        a.dialog().get_by_role("button", name="Peru").click()
        expect(a.dialog()).to_have_count(0)
        assert "/games/" not in a.page.url
        assert (a.get(), saves.level()) == ("20", "30")
        a.open().dialog().get_by_role("button", name=pick).click()
        a.in_game(level)
        assert saves.level() == level
        b.shelf()
        assert b.get() == level
        b.open().in_game(level)  # and the other phone is not asked


def test_a_choice_that_fails_can_be_tried_again(phones, saves):
    a, b = both_at(phones)
    saves.online = False
    a.play("20", before="1")
    saves.online = True
    b.play("30", before="1")
    a.shelf().open()
    a.dialog().wait_for()
    saves.online = False
    a.dialog().get_by_role("button", name="Tämä laite").click()
    expect(a.dialog().get_by_role("alert")).to_contain_text("Valinta ei onnistunut")
    assert (a.get(), saves.level()) == ("20", "30")
    saves.online = True
    # The other device played on while the question was open: it is asked about the newer save.
    b.play("31", before="30")
    a.dialog().get_by_role("button", name="Tämä laite").click()
    expect(a.dialog().get_by_role("button", name="Tämä laite")).to_be_enabled()
    assert (a.get(), saves.level()) == ("20", "31")
    a.dialog().get_by_role("button", name="Toinen laite").click()
    a.in_game("31")


def test_first_join_with_two_saves_asks(phones, saves):
    a, b = phones(A), phones(B)
    a.set("5")
    b.set("9")
    a.shelf()
    b.shelf()
    assert (a.get(), b.get(), saves.level()) == ("5", "9", "5")
    b.open()
    expect(b.dialog()).to_contain_text("aika ei tiedossa")
    b.dialog().get_by_role("button", name="Toinen laite").click()
    b.in_game("5")


@pytest.mark.parametrize("name", ["Cecilia", None])
def test_a_phone_that_is_not_joined_sends_no_save(phones, saves, name):
    c = phones(C, name=name)
    c.set("7")
    c.shelf().play("8", before="7")
    c.open().in_game("8")
    assert saves.sends() == []
    if name is None:
        assert saves.calls == []
    assert c.get() == "8"
    assert c.get("ryhma", "ai-pelit:_siirto:") is None


def test_offline_and_slow_open_with_the_phones_own_save(phones, saves):
    a, b = both_at(phones)
    saves.online = False
    a.play("2", before="1")
    a.open().in_game("2")
    saves.online = True
    a.shelf()
    assert saves.level() == "2"
    b.page.wait_for_timeout(100)
    saves.hold = []
    b.open()
    expect(b.page.locator("#status")).to_have_text("Haetaan tallennus…")
    b.in_game("1")  # 1.5 s at the most


@pytest.mark.parametrize("answer", [
    {}, {"group": "g1"}, {"group": "g1", "save": {"rev": "x"}, "saves": {"palat": {"rev": "x" * 16}}},
    {"group": "g1", "saves": {"palat": {"rev": "x" * 16, "version": 1}},
     "save": {"rev": "x" * 16, "version": 1, "log": [], "data": []}},
])
def test_a_strange_answer_changes_nothing(phones, saves, answer):
    a, _ = both_at(phones)
    a.set("2")
    saves.broken = answer
    a.shelf().open().in_game("2")
    saves.broken = None
    assert a.shelf().get() == "2"


def test_a_lost_answer_is_still_our_own_save(phones, saves):
    a, b = both_at(phones)
    # A's save is kept but A never hears of it, and B plays on from it.
    a.open().in_game("1")
    a.set("2")
    saves.lose = 1
    with a.page.expect_event("requestfailed", lambda r: r.url.endswith("/api/saves")):
        a.hide()
    a.page.goto(a.site.url + "manifest.webmanifest")
    assert (saves.lose, saves.level()) == (0, "2")
    assert saves.level() == "2"
    b.shelf().play("3", before="2")
    a.shelf()
    assert a.get() == "3"
    a.open().in_game("3")


def test_settings_removed_keys_and_room_keys(phones, saves):
    a, b = both_at(phones)
    a.set("pois", "aani")
    a.set("x", "valkea:ABCD")
    a.shelf()
    b.shelf()
    assert (b.get("aani"), b.get("valkea:ABCD")) == ("pois", None)
    b.set("y", "aloittaja:WXYZ")
    a.set(None, "aani")
    a.shelf()
    b.shelf()
    assert (b.get("aani"), b.get(), b.get("aloittaja:WXYZ")) == (None, "1", "y")


def test_a_save_the_game_cleared_stays_cleared_and_empty_is_never_sent(phones, saves):
    a, b = both_at(phones)
    n = len(saves.sends())
    a.set(None)
    a.shelf()
    assert (a.get(), saves.level(), len(saves.sends())) == (None, "1", n)
    b.play("2", before="1")
    a.shelf()
    assert a.get() == "2"


def test_a_newer_versions_save_waits_for_this_phones_update(phones, saves):
    a, _ = both_at(phones)
    saves.rows["palat"].update(version=2, rev="n" * 16, data=[["taso", "50"]])
    a.set("2")
    a.shelf()
    assert (a.get(), saves.level()) == ("2", "50")
    a.open().in_game("2")


def test_a_game_open_in_another_tab_keeps_its_save(phones, saves):
    a, b = both_at(phones)
    tab = a.ctx.new_page()
    tab.goto(a.site.url + "games/palat/v1/")
    tab.wait_for_function("navigator.locks.query().then(q => q.held.length === 1)")
    b.play("2", before="1")
    a.shelf()
    a.page.wait_for_timeout(1000)
    assert a.get() == "1"
    tab.close()
    a.shelf()
    assert a.get() == "2"


def test_a_save_changed_while_the_other_one_waits_is_kept(phones, saves):
    a, b = both_at(phones)
    b.play("2", before="1")
    # Another tab leaves the game 300 ms after the shelf has started to wait for it, having saved.
    a.page.evaluate("""() => new Promise((held) => navigator.locks.request('ai-pelit:peli:palat', { mode: 'shared' }, async () => {
        held();
        while (!(await navigator.locks.query()).pending.length) await new Promise((r) => setTimeout(r, 20));
        localStorage.setItem('ai-pelit:palat:taso', '9');
    }))""")
    a.open().in_game("9")
    assert (a.get(), saves.level()) == ("9", "2")
    a.shelf().open()
    expect(a.dialog()).to_be_visible()


def test_a_full_phone_keeps_its_own_save(phones, saves):
    a, b = both_at(phones)
    a.set("oma", "muu")
    a.shelf()
    b.shelf()
    b.set("z" * 150_000, "iso")
    b.shelf()
    a.page.goto(a.site.url + "manifest.webmanifest")
    a.page.evaluate("""() => { let s = 'x'.repeat(1 << 20), i = 0;
        while (s.length > 1000) { try { localStorage.setItem('tayte' + i, s); i++; } catch (e) { s = s.slice(s.length / 2); } } }""")
    a.shelf()
    assert (a.get(), a.get("muu"), a.get("iso")) == ("1", "oma", None)


def test_a_save_too_big_stays_and_says_so(phones, saves):
    a, _ = both_at(phones)
    n = len(saves.sends())
    a.set("ä" * 110_000, "iso")
    a.shelf()
    assert len(saves.sends()) == n
    a.page.goto(a.site.url + "#/palat")
    expect(a.page.locator(".save-big")).to_contain_text("liian iso")


def test_a_big_save_goes_up_from_the_shelf(phones, saves):
    a, b = both_at(phones)
    a.set("w" * 90_000, "kisa")
    a.shelf()
    b.shelf()
    assert len(b.get("kisa")) == 90_000


def test_joined_to_another_group_asks_before_replacing(phones, saves):
    a, _ = both_at(phones, "5")
    saves.group = "g2"
    saves.rows["palat"] = {"rev": "z" * 16, "version": 1, "played": None, "log": ["z" * 16], "data": [["taso", "8"]]}
    a.shelf()
    assert a.get() == "5"
    a.open()
    expect(a.dialog()).to_be_visible()


def test_room_links_and_a_newer_tap(phones, saves):
    a, _ = both_at(phones)
    saves.hold = []
    a.open()
    a.page.locator('a[href="#/kaverit"]').click()
    a.page.wait_for_timeout(1800)
    assert a.page.url.endswith("#/kaverit")  # the tap on the game was cancelled
    n = len(saves.calls)
    a.page.evaluate("""() => { const l = document.createElement('a'); l.href = 'games/palat/v1/?huone=ABCD'; l.id = 'h';
        l.textContent = 'huone'; document.body.append(l); l.click(); }""")
    a.page.wait_for_url("**/games/palat/v1/?huone=ABCD")
    assert len(saves.calls) == n
