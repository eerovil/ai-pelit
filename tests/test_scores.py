"""High-score lists in a phone-sized Chromium (#25): public/scores.js, the admin page and the
shelf, against a stand-in for /api/ (the real one, server/api.js, has its own tests in
tests/server/). The games still play when the network is gone."""

import json
import re
from urllib.parse import parse_qs, urlparse

import pytest

from conftest import ROOT

ADMIN_KEY = "avain"

# The newest version of each game played here: the high-score library working in the game as it is.
PUHELINKOPPI = "games/puhelinkoppi/v11/"
SORMISKEITTI = "games/sormiskeitti/v12/"
HIIHTO = "games/hiihto/v20/"
PIANO = "games/piano/v13/"
VUORISTORATA = "games/vuoristorata/v15/"

# Plays one Sormiskeitti round synchronously through the game's own step(), so the result does not
# hang on frame timing. `push` is frames between pushes; `trick` adds a late ollie and a let-go at the top.
PLAY = """([push, trick]) => {
  reset(); tap();
  for (let f = 1; f < 5000 && st !== 'end'; f++) {
    if (st === 'roll' && s < L && f % push === 0) tap();
    if (trick && st === 'roll' && s > L && !ollie && theta() > 1.43) tap();
    if (trick && st === 'air' && !letGo && Math.abs(avy) <= 0.6) tap();
    step();
  }
  return { won, level, best };
}"""


class FakeApi:
    """Just enough of server/api.js for the browser side; `online = False` drops every request."""

    def __init__(self):
        self.online = True
        self.players = {}  # id -> {name, status}
        self.scores = {}  # (game, board, player) -> {score, version}
        self.posts = []
        self.taken = set()  # player ids whose name another phone holds now
        self.refuse = {}  # name -> HTTP status that POST /api/players answers for it
        self.score_refusals = []  # HTTP statuses the next POST /api/scores answer, in turn
        self.hold = False  # True: POST /api/scores waits in self.held until the test lets it go
        self.held = []
        self.hold_lists = False  # True: GET /api/scores waits in self.held too

    def handle(self, route):
        if not self.online:
            return route.abort()
        req = route.request
        url = urlparse(req.url)
        path = url.path.split("/api/", 1)[1]
        body = json.loads(req.post_data) if req.post_data else {}
        if req.method == "POST":
            self.posts.append((path, body))
        if path == "players" and req.method == "POST" and body["name"] in self.refuse:
            return self.reply(route, {"error": "refused"}, self.refuse[body["name"]])
        if path == "players" and req.method == "POST":
            old = self.players.get(body["id"])
            if not old or old["name"] != body["name"]:
                self.players[body["id"]] = {"name": body["name"], "status": "pending"}
            return self.reply(route, self.players[body["id"]])
        if m := re.fullmatch(r"players/(\w+)", path):
            p = self.players.get(m[1])
            return self.reply(route, p, 200 if p else 404)
        if path == "scores" and req.method == "POST" and self.hold:
            self.held.append(route)
            return None
        if path == "scores" and req.method == "POST" and self.score_refusals:
            return self.reply(route, {"error": "refused"}, self.score_refusals.pop(0))
        if path == "scores" and req.method == "POST":
            if body["player"] not in self.players:
                return self.reply(route, {"error": "unknown player"}, 404)
            k = (body["game"], body["board"], body["player"])
            old = self.scores.get(k)
            old_level = (old or {}).get("level")
            # Like the server: the best score stays, using each game's configured direction.
            low = body["game"] in {"hiihto", "pasianssi", "aitajuoksu", "kaaosrata"} or (body["game"] == "vuoristorata" and body["board"].startswith("taso-"))
            beats = not old or (body["score"] < old["score"] if low else body["score"] > old["score"])
            self.scores[k] = {"score": body["score"], "version": body["version"]} if beats else {"score": old["score"], "version": old["version"]}
            if body.get("level") or old_level:
                self.scores[k]["level"] = max(body.get("level") or 0, old_level or 0)
            return self.reply(route, {"best": body["score"], "rank": 1})
        if path == "scores/top":
            games = {}
            for (game, board, player), sc in self.scores.items():
                first = {"hiihto": "taso-1", "tikka": "mokki2", "pasianssi": "veto1", "vuoristorata": "taso-1"}.get(game, "main")
                if board != first or self.players[player]["status"] != "approved":
                    continue
                low = game in {"hiihto", "pasianssi", "aitajuoksu", "kaaosrata", "vuoristorata"}
                cur = games.get(game)
                if not cur or (sc["score"] < cur["score"] if low else sc["score"] > cur["score"]):
                    games[game] = {"board": board, "name": self.players[player]["name"], "level": sc.get("level"), **sc}
            return self.reply(route, {"games": games})
        if path == "scores" and self.hold_lists:
            self.held.append(route)
            return None
        if path == "scores":
            q = {k: v[0] for k, v in parse_qs(url.query).items()}
            rows, mine = [], None
            for (game, board, player), s in self.scores.items():
                if game != q["game"] or board != q.get("board", "main"):
                    continue
                p = self.players[player]
                if p["status"] == "approved":
                    rows.append({"name": p["name"], **s, "me": player == q.get("player")})
                if player == q.get("player"):
                    mine = {**p, **s}
            low = q["game"] in {"hiihto", "pasianssi", "aitajuoksu", "kaaosrata"} or (q["game"] == "vuoristorata" and q.get("board", "").startswith("taso-"))
            rows.sort(key=lambda r: r["score"] if low else -r["score"])
            for i, r in enumerate(rows):
                r["rank"] = i + 1
            return self.reply(route, {"rows": rows, "mine": mine})
        if path == "admin/players":
            if req.headers.get("x-admin-key") != ADMIN_KEY:
                return self.reply(route, {"error": "admin key needed"}, 403)
            if req.method == "POST" and body.get("name") != self.players[body["id"]]["name"]:
                return self.reply(route, {"error": "name changed"}, 409)
            if req.method == "POST" and body["id"] in self.taken:
                return self.reply(route, {"error": "name taken by another player"}, 409)
            if req.method == "POST":
                self.players[body["id"]]["status"] = body["status"]
                return self.reply(route, self.players[body["id"]])
            return self.reply(route, {"players": [{"id": i, **p} for i, p in self.players.items()]})
        return self.reply(route, {"error": "no such route"}, 404)

    @staticmethod
    def reply(route, body, status=200):
        route.fulfill(status=status, content_type="application/json", body=json.dumps(body))


@pytest.fixture
def fake(context):
    f = FakeApi()
    context.route("**/api/**", f.handle)
    return f


def open_hiihto(site, page):
    page.goto(site.url + HIIHTO)
    page.wait_for_function("typeof course === 'object' && ui.wax.length === 4")


def win_puhelinkoppi(page):
    page.evaluate("noise = 0; newRound(); launch({ v0: 3 });"
                  "for (let t = 0; t < 3 && state !== 'result'; t += 1 / 60) step(1 / 60);")
    assert page.evaluate("result.kind") == "win"


@pytest.mark.games("puhelinkoppi")
def test_the_first_score_asks_for_a_name_and_the_list_shows_it_once_approved(site, context, fake):
    site.build(ROOT / "games")
    page = context.new_page()
    page.goto(site.url + PUHELINKOPPI)
    assert page.locator("#ai-pelit-tulokset-nappi").is_visible()
    win_puhelinkoppi(page)
    # Asked once, on this phone's first score.
    page.wait_for_selector("#ai-pelit-nimi")
    page.fill("#ai-pelit-nimi", " Eero ")
    page.click("#ai-pelit-tulokset button:has-text('Tallenna')")
    page.wait_for_selector("#ai-pelit-tulokset :text('odottaa hyväksyntää')")
    page.wait_for_function("Object.keys(JSON.parse(localStorage.getItem('ai-pelit:_tulokset:jono') || '{}')).length === 0")
    [(player, name)] = [(i, p["name"]) for i, p in fake.players.items()]
    assert name == "Eero"
    assert fake.scores == {("puhelinkoppi", "main", player): {"score": 2, "version": 11}}
    # Pending: only the player's own row, marked as theirs.
    assert page.locator("#ai-pelit-tulokset").inner_text().count("taso 2") == 1
    page.click("#ai-pelit-tulokset button:has-text('Sulje')")

    # Another win is sent without asking again; once approved the list shows the name with its rank.
    win_puhelinkoppi(page)
    page.wait_for_function("localStorage.getItem('ai-pelit:_tulokset:jono') === '{}'")
    assert fake.scores[("puhelinkoppi", "main", player)]["score"] == 3
    assert page.locator("#ai-pelit-tulokset").count() == 0
    fake.players[player]["status"] = "approved"
    page.click("#ai-pelit-tulokset-nappi")
    page.wait_for_selector("#ai-pelit-tulokset :text('taso 3')")
    text = page.locator("#ai-pelit-tulokset").inner_text()
    assert "odottaa" not in text and "Eero" in text and "taso 3" in text and "v11" in text


@pytest.mark.games("sormiskeitti")
def test_scores_wait_on_the_phone_while_offline(site, context, fake):
    site.build(ROOT / "games")
    page = context.new_page()
    page.goto(site.url + SORMISKEITTI)
    page.evaluate("localStorage.setItem('ai-pelit:_pelaaja:nimi', JSON.stringify('Aino'))")
    fake.online = False
    page.evaluate(PLAY, [6, True])
    page.evaluate(PLAY, [30, False])  # a lower score later does not replace the best one waiting
    queue = page.evaluate("JSON.parse(localStorage.getItem('ai-pelit:_tulokset:jono'))")
    best_cm = round(page.evaluate("best") / 10)
    assert queue == {"sormiskeitti|main": {"game": "sormiskeitti", "board": "main", "version": 12, "score": best_cm}}
    page.click("#ai-pelit-tulokset-nappi")
    page.wait_for_selector("#ai-pelit-tulokset :text('Ei verkkoyhteyttä')")
    assert fake.scores == {}

    fake.online = True
    page.reload()
    page.wait_for_function("localStorage.getItem('ai-pelit:_tulokset:jono') === '{}'")
    assert [s["score"] for s in fake.scores.values()] == [best_cm]


@pytest.mark.games("sormiskeitti")
def test_a_tap_on_the_list_never_reaches_the_game(site, context, fake):
    site.build(ROOT / "games")
    page = context.new_page()
    page.goto(site.url + SORMISKEITTI)
    st = page.evaluate("st")
    page.click("#ai-pelit-tulokset-nappi")
    page.wait_for_selector("#ai-pelit-nimi")
    page.fill("#ai-pelit-nimi", "Pekka ja Space")  # a space is the game's own key for a tap
    page.click("#ai-pelit-tulokset button:has-text('Sulje')")
    assert page.evaluate("st") == st


@pytest.mark.games("hiihto")
@pytest.mark.alone  # Hiihto is 3D: run on the host, never beside other tests
def test_hiihto_keeps_one_list_per_course(site, context, fake):
    site.build(ROOT / "games")
    page = context.new_page()
    open_hiihto(site, page)
    page.evaluate("localStorage.setItem('ai-pelit:_pelaaja:nimi', JSON.stringify('Aino'))")
    page.evaluate("maxLevel = 3; level = 2; newRace(); AiPelitScores.submit(71.5)")
    page.wait_for_function("localStorage.getItem('ai-pelit:_tulokset:jono') === '{}'")
    assert [k[:2] for k in fake.scores] == [("hiihto", "taso-2")]
    page.click("#ai-pelit-tulokset-nappi")
    page.wait_for_selector("#ai-pelit-tulokset :text('1.11,5')")
    assert "Taso 2" in page.locator("#ai-pelit-tulokset").inner_text()


def test_the_admin_approves_names_and_the_shelf_says_how_many_wait(site, context, fake):
    site.build(ROOT / "games")
    fake.players = {"a" * 32: {"name": "Aino", "status": "pending"}, "b" * 32: {"name": "Bertta", "status": "pending"}}
    page = context.new_page()
    page.goto(f"{site.url}yllapito/")
    page.fill("#key", "väärä")
    page.click("button:has-text('Avaa')")
    page.wait_for_selector("#msg:text('Väärä avain.')")
    page.goto(f"{site.url}yllapito/#avain={ADMIN_KEY}")
    page.wait_for_selector(".player")
    assert "avain" not in page.url
    assert page.locator("#login").is_hidden()
    page.click(".player:has-text('Aino') button:has-text('Hyväksy')")
    page.wait_for_selector(".player[data-status='approved']:has-text('Aino')")
    assert fake.players["a" * 32]["status"] == "approved"

    page.goto(site.url)
    page.wait_for_selector(".waiting-names")
    assert page.locator(".waiting-names").inner_text() == "1 nimimerkki odottaa hyväksyntää"
    page.click(".waiting-names")
    page.wait_for_selector(".player")


@pytest.mark.parametrize("size", [(360, 740), (740, 360)])
def test_the_header_links_to_the_admin_page_on_the_admins_phone_only(site, context, fake, size):
    site.build(ROOT / "games")
    page = context.new_page()
    page.set_viewport_size({"width": size[0], "height": size[1]})
    page.goto(site.url)
    page.wait_for_selector(".shelf-row")
    assert page.locator(".admin-link").count() == 0

    # The key saved on the admin's page: the link is there with no name waiting, and on a game's page.
    page.goto(f"{site.url}yllapito/#avain={ADMIN_KEY}")
    page.wait_for_function("localStorage.getItem('ai-pelit:_yllapito:avain')")
    page.goto(site.url)
    page.wait_for_selector(".admin-link")
    assert page.locator(".waiting-names").count() == 0
    assert page.locator(".admin-link").get_attribute("aria-label") == "Ylläpito"
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    link, friends = page.locator(".admin-link").bounding_box(), page.locator(".friends-link").bounding_box()
    assert link["x"] + link["width"] <= friends["x"] and friends["x"] + friends["width"] <= size[0]
    assert link["height"] >= 36
    # Offline the link gives its room to "Ei verkkoa".
    page.evaluate("{ const s = document.getElementById('status'); s.hidden = false; s.textContent = 'Ei verkkoa'; }")
    assert page.locator(".admin-link").is_hidden()
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    page.evaluate("document.getElementById('status').hidden = true")
    page.goto(f"{site.url}#/hiihto")
    page.wait_for_selector(".game-head")
    page.click(".admin-link")
    page.wait_for_url("**/yllapito/")

    # A key the server refuses is dropped, and Back shows the shelf without the link.
    page.evaluate("localStorage.setItem('ai-pelit:_yllapito:avain', 'vanha')")
    page.reload()
    page.wait_for_function("!localStorage.getItem('ai-pelit:_yllapito:avain')")
    page.go_back()
    page.wait_for_selector(".game-head")
    page.wait_for_function("!document.querySelector('.admin-link')")


def test_the_shelf_shows_no_admin_link_without_the_key(site, context, fake):
    site.build(ROOT / "games")
    fake.players = {"a" * 32: {"name": "Aino", "status": "pending"}}
    page = context.new_page()
    page.goto(site.url)
    page.wait_for_selector(".shelf-row")
    page.wait_for_timeout(300)
    assert page.locator(".waiting-names").count() == 0


def test_the_admin_is_told_when_a_name_is_already_someone_elses(site, context, fake):
    site.build(ROOT / "games")
    fake.players = {"a" * 32: {"name": "Aino", "status": "rejected"}}
    fake.taken = {"a" * 32}
    page = context.new_page()
    page.goto(f"{site.url}yllapito/#avain={ADMIN_KEY}")
    page.click(".player:has-text('Aino') button:has-text('Hyväksy')")
    page.wait_for_selector("#msg:has-text('Nimi on jo toisella pelaajalla')")
    assert fake.players["a" * 32]["status"] == "rejected"


@pytest.mark.games("puhelinkoppi")
@pytest.mark.parametrize("status, says", [(409, "nimi on jo käytössä"), (429, "ei voitu vielä tallentaa")])
def test_a_refused_name_says_why_instead_of_waiting(site, context, fake, status, says):
    site.build(ROOT / "games")
    fake.refuse = {"Aino": status}
    page = context.new_page()
    page.goto(site.url + PUHELINKOPPI)
    page.click("#ai-pelit-tulokset-nappi")
    page.fill("#ai-pelit-nimi", "Aino")
    page.click("#ai-pelit-tulokset button:has-text('Tallenna')")
    page.wait_for_selector(f"#ai-pelit-tulokset :text('{says}')")
    assert "odottaa hyväksyntää" not in page.locator("#ai-pelit-tulokset").inner_text()
    # The same on the next opening.
    page.click("#ai-pelit-tulokset button:has-text('Sulje')")
    page.click("#ai-pelit-tulokset-nappi")
    page.wait_for_selector(f"#ai-pelit-tulokset :text('{says}')")


def test_the_admin_never_approves_a_name_they_did_not_see(site, context, fake):
    site.build(ROOT / "games")
    fake.players = {"a" * 32: {"name": "Aino", "status": "pending"}}
    page = context.new_page()
    page.goto(f"{site.url}yllapito/#avain={ADMIN_KEY}")
    page.wait_for_selector(".player:has-text('Aino')")
    fake.players["a" * 32]["name"] = "Rumanimi"  # the phone changes name while the page is open
    page.click(".player:has-text('Aino') button:has-text('Hyväksy')")
    page.wait_for_selector("#msg:has-text('Pelaaja vaihtoi nimeään')")
    page.wait_for_selector(".player:has-text('Rumanimi')")
    assert fake.players["a" * 32]["status"] == "pending"


@pytest.mark.games("vuoristorata")
@pytest.mark.alone
def test_vuoristorata_keeps_low_times_and_high_v5_points_in_the_phone_queue(site, context, fake):
    site.build(ROOT / "games")
    page = context.new_page()
    page.goto(site.url + VUORISTORATA)
    page.evaluate("""() => {
      localStorage.setItem('ai-pelit:_pelaaja:nimi', JSON.stringify('Testi459'));
      localStorage.setItem('ai-pelit:_tulokset:jono', JSON.stringify({
        'vuoristorata|taso-1': {game: 'vuoristorata', board: 'taso-1', version: 4, score: 65}
      }));
    }""")
    page.reload()
    page.wait_for_function("Object.keys(JSON.parse(localStorage.getItem('ai-pelit:_tulokset:lahetetyt') || '{}')).length === 1")
    # A cached v5 page still uses the shared current scores.js: its points must remain high-is-better.
    page.evaluate("AiPelitScores.board('elamys-1'); AiPelitScores.submit(400); AiPelitScores.submit(520)")
    page.wait_for_function("Object.keys(JSON.parse(localStorage.getItem('ai-pelit:_tulokset:lahetetyt') || '{}')).length === 2")
    # The current v6 board returns to low-is-better times.
    page.evaluate("AiPelitScores.board('taso-1'); AiPelitScores.submit(70); AiPelitScores.submit(60)")
    page.wait_for_function("JSON.parse(localStorage.getItem('ai-pelit:_tulokset:lahetetyt'))['vuoristorata|taso-1'].score === 60")
    rows = {(game, board): row["score"] for (game, board, _), row in fake.scores.items()}
    assert rows == {("vuoristorata", "taso-1"): 60, ("vuoristorata", "elamys-1"): 520}


@pytest.mark.games("hiihto")
@pytest.mark.alone  # Hiihto is 3D: run on the host, never beside other tests
@pytest.mark.parametrize("refusal", [429, 403, 503])
def test_a_score_the_server_turns_away_for_now_is_sent_later(site, context, fake, refusal):
    site.build(ROOT / "games")
    page = context.new_page()
    open_hiihto(site, page)
    page.evaluate("localStorage.setItem('ai-pelit:_pelaaja:nimi', JSON.stringify('Aino'))")
    fake.score_refusals = [refusal]
    page.evaluate("AiPelitScores.submit(71.5)")
    page.wait_for_timeout(500)
    assert fake.scores == {}
    assert page.evaluate("JSON.parse(localStorage.getItem('ai-pelit:_tulokset:jono'))['hiihto|taso-1'].score") == 71.5
    page.reload()
    page.wait_for_function("localStorage.getItem('ai-pelit:_tulokset:jono') === '{}'")
    assert [s["score"] for s in fake.scores.values()] == [71.5]



@pytest.mark.games("sormiskeitti")
def test_the_level_comes_from_the_game_s_own_save_with_no_new_version(site, context, fake):
    site.build(ROOT / "games")
    page = context.new_page()
    page.goto(site.url + SORMISKEITTI)
    page.evaluate("localStorage.setItem('ai-pelit:_pelaaja:nimi', JSON.stringify('Aino'))")
    fake.online = False
    won = page.evaluate(PLAY, [6, True])
    lost = page.evaluate(PLAY, [30, False])  # a lower ollie on level 2
    assert won["won"] and not lost["won"]
    fake.online = True
    page.reload()
    page.wait_for_function("localStorage.getItem('ai-pelit:_tulokset:jono') === '{}'")
    [(key, row)] = fake.scores.items()
    assert row == {"score": round(won["best"] / 10), "version": 12, "level": 2}
    fake.players[key[2]]["status"] = "approved"
    page.click("#ai-pelit-tulokset-nappi")
    page.wait_for_selector("#ai-pelit-tulokset .tulos:has-text('taso 2')")

    # A round that beats neither the score nor the level is not sent at all.
    sent = len(fake.posts)
    page.click("#ai-pelit-tulokset button:has-text('Sulje')")
    page.evaluate(PLAY, [30, False])
    page.wait_for_timeout(500)
    assert len(fake.posts) == sent
    # A higher level is sent, even with a lower ollie.
    page.evaluate("localStorage.setItem('ai-pelit:sormiskeitti:level', '4'); level = 4")
    page.evaluate(PLAY, [30, False])
    page.wait_for_function("localStorage.getItem('ai-pelit:_tulokset:jono') === '{}'")
    assert len(fake.posts) == sent + 1
    assert fake.scores[key] == {"score": round(won["best"] / 10), "version": 12, "level": 4}


@pytest.mark.games("hiihto")
@pytest.mark.alone  # Hiihto is 3D: run on the host, never beside other tests
def test_hiihto_sends_courses_passed(site, context, fake):
    site.build(ROOT / "games")
    page = context.new_page()
    open_hiihto(site, page)
    page.evaluate("localStorage.setItem('ai-pelit:_pelaaja:nimi', JSON.stringify('Aino'))")
    # Passing the first course: the game sends before it saves the next level, and the level is read
    # only when sending, so it still counts. Its ideal time is three stars, well inside the limit.
    page.evaluate("level = maxLevel = 1; newRace(); P.t = course.ideal; finish()")
    shown = page.evaluate("fmtTime(Math.round(P.t * 10) / 10)")
    page.wait_for_function("localStorage.getItem('ai-pelit:_tulokset:jono') === '{}'")
    [(key, row)] = fake.scores.items()
    assert key[:2] == ("hiihto", "taso-1") and row["level"] == 1
    fake.players[key[2]]["status"] = "approved"
    page.click("#ai-pelit-tulokset-nappi")
    page.wait_for_selector("#ai-pelit-tulokset .tulos:has-text('1 rata läpi')")
    assert shown in page.locator("#ai-pelit-tulokset").inner_text()


def test_each_game_s_page_shows_its_lists(site, context, fake):
    site.build(ROOT / "games")
    a, b = "a" * 32, "b" * 32
    fake.players = {a: {"name": "Aino", "status": "approved"}, b: {"name": "Bertta", "status": "approved"}}
    fake.scores = {
        ("sormiskeitti", "main", a): {"score": 64, "version": 5, "level": 7},
        ("sormiskeitti", "main", b): {"score": 58, "version": 5},
        ("hiihto", "taso-1", a): {"score": 71.5, "version": 2, "level": 3},
        ("hiihto", "taso-2", b): {"score": 95, "version": 2, "level": 2},
        ("vuoristorata", "taso-1", a): {"score": 65, "version": 6, "level": 2},
        ("vuoristorata", "taso-1", b): {"score": 70, "version": 6, "level": 1},
        # Puhelinkoppi's shelf list is its level list again; the withdrawn v3/v4 streak list does not show.
        ("puhelinkoppi", "main", a): {"score": 40, "version": 2},
        ("puhelinkoppi", "putki", b): {"score": 70, "version": 3},
    }
    page = context.new_page()
    page.goto(site.url)
    page.wait_for_selector('.shelf-row[data-slug="sormiskeitti"]')
    # The shelf's rows are short (#523): the no. 1 shows on the game's page only.
    assert page.locator(".top-score").count() == 0
    assert page.locator("#ai-pelit-tulokset-nappi").count() == 0  # no chip on the shelf

    page.click('.shelf-row[data-slug="sormiskeitti"] .shelf-row-main')
    page.wait_for_selector(".score-list .tulos")
    rows = page.locator(".score-list .tulos").all_inner_texts()
    assert [" ".join(r.split()) for r in rows] == ["1. Aino 64 cm taso 7 v5", "2. Bertta 58 cm v5"]

    page.goto(site.url + "#/puhelinkoppi")
    page.wait_for_selector(".score-list .tulos")
    rows = page.locator(".score-list .tulos").all_inner_texts()
    assert [" ".join(r.split()) for r in rows] == ["1. Aino taso 40 v2"]

    page.goto(site.url + "#/hiihto")
    page.wait_for_selector(".score-list .tulos:has-text('Aino')")
    page.click(".score-list .board-next")
    page.wait_for_selector(".score-list .tulos:has-text('Bertta')")
    assert "2 rataa läpi" in page.locator(".score-list").inner_text()
    # A phone that has never played Hiihto can still look at any course.
    fake.scores[("hiihto", "taso-11", a)] = {"score": 300, "version": 2, "level": 11}
    page.fill(".score-list .board", "11")
    page.dispatch_event(".score-list .board", "change")
    page.wait_for_selector(".score-list .tulos:has-text('11 rataa läpi')")

    page.goto(site.url + "#/vuoristorata")
    page.wait_for_selector(".score-list .tulos:has-text('Aino')")
    assert "1.05,0" in page.locator(".score-list").inner_text()


@pytest.mark.games("sormiskeitti")
def test_a_won_level_is_sent_even_when_the_ollie_is_no_record(site, context, fake):
    """Sormiskeitti hands over its score before it saves the next level: the level is read when sending."""
    site.build(ROOT / "games")
    page = context.new_page()
    page.goto(site.url + SORMISKEITTI)
    page.evaluate("""localStorage.setItem('ai-pelit:_pelaaja:nimi', JSON.stringify('Aino'));
        localStorage.setItem('ai-pelit:_tulokset:lahetetyt', JSON.stringify({'sormiskeitti|main': {score: 999, level: 1}}))""")
    page.reload()
    won = page.evaluate(PLAY, [6, True])
    assert won["won"] and round(won["best"] / 10) < 999
    page.wait_for_function("localStorage.getItem('ai-pelit:_tulokset:jono') === '{}'")
    [row] = fake.scores.values()
    assert row["level"] == 2
    page.goto(site.url)  # the player leaves the game: nothing more to send
    assert page.evaluate("localStorage.getItem('ai-pelit:_tulokset:jono')") == "{}"


@pytest.mark.games("sormiskeitti")
def test_a_level_won_while_a_score_is_on_its_way_is_sent_too(site, context, fake):
    site.build(ROOT / "games")
    page = context.new_page()
    page.goto(site.url + SORMISKEITTI)
    page.evaluate("""localStorage.setItem('ai-pelit:_pelaaja:nimi', JSON.stringify('Aino'));
        localStorage.setItem('ai-pelit:_tulokset:lahetetyt', JSON.stringify({'sormiskeitti|main': {score: 999, level: 1}}))""")
    page.reload()
    win = "lv => { level = lv; maxH = 300; st = 'air'; finish(true); }"  # a won level, no record ollie
    fake.hold = True
    page.evaluate(win, 1)  # level 2 reached: its send is held on the way
    page.wait_for_timeout(300)
    assert len(fake.held) == 1 and json.loads(fake.held[0].request.post_data)["level"] == 2
    page.evaluate(win, 2)  # level 3 reached while level 2 is still on its way
    page.wait_for_timeout(300)
    fake.hold = False
    fake.handle(fake.held.pop())  # the server takes level 2 ...
    page.wait_for_function("localStorage.getItem('ai-pelit:_tulokset:jono') === '{}'")
    page.wait_for_timeout(300)
    [row] = fake.scores.values()
    assert row["level"] == 3  # ... and level 3 follows by itself
    assert page.evaluate("JSON.parse(localStorage.getItem('ai-pelit:_tulokset:lahetetyt'))['sormiskeitti|main'].level") == 3


def test_a_slow_answer_for_an_earlier_course_never_shows_under_a_later_one(site, context, fake):
    site.build(ROOT / "games")
    a, b = "a" * 32, "b" * 32
    fake.players = {a: {"name": "Aino", "status": "approved"}, b: {"name": "Bertta", "status": "approved"}}
    fake.scores = {("hiihto", "taso-1", a): {"score": 71.5, "version": 2}, ("hiihto", "taso-2", b): {"score": 95, "version": 2}}
    page = context.new_page()
    page.goto(site.url + "#/hiihto")
    page.wait_for_selector(".score-list .tulos:has-text('Aino')")
    fake.hold_lists = True
    page.click(".score-list .board-prev")  # course 1 again: its answer is held
    page.click(".score-list .board-next")  # course 2: also held
    page.wait_for_timeout(300)
    assert len(fake.held) == 2
    fake.hold_lists = False
    second = fake.held.pop()
    fake.handle(second)  # course 2 answers first ...
    page.wait_for_selector(".score-list .tulos:has-text('Bertta')")
    fake.handle(fake.held.pop())  # ... then the slow course 1 answer
    page.wait_for_timeout(300)
    assert page.locator(".score-list .board").input_value() == "2"
    assert "Bertta" in page.locator(".score-list").inner_text()
    assert "Aino" not in page.locator(".score-list").inner_text()


@pytest.mark.games("piano")
def test_piano_sends_its_level_even_from_a_first_game_on_level_1(site, context, fake):
    site.build(ROOT / "games")
    page = context.new_page()
    page.goto(site.url + PIANO)
    page.evaluate("localStorage.setItem('ai-pelit:_pelaaja:nimi', JSON.stringify('Aino'))")
    page.click("#go")
    page.evaluate("score = 300; lives = 1; miss(0, 'Ohi!')")
    page.wait_for_function("localStorage.getItem('ai-pelit:_tulokset:jono') === '{}'")
    [(key, row)] = fake.scores.items()
    assert key[:2] == ("piano", "main")
    assert row == {"score": 300, "version": 13, "level": 1}


@pytest.mark.games("piano")
def test_piano_after_the_cut_to_5_sends_a_higher_level_without_a_record(site, context, fake):
    """Piano v10 (#356) cuts a saved level above 5 to 5; scores.js must still send level 6 later."""
    site.build(ROOT / "games")
    page = context.new_page()
    page.add_init_script("""if (!sessionStorage.x) { sessionStorage.x = 1;
      localStorage.setItem('ai-pelit:piano:taso', '23');
      localStorage.setItem('ai-pelit:_tulokset:lahetetyt', JSON.stringify({'piano|main': {score: 900, level: 23}})); }""")
    page.goto(site.url + PIANO)
    assert page.evaluate("JSON.parse(localStorage.getItem('ai-pelit:_tulokset:lahetetyt'))['piano|main']") == {"score": 900, "level": 5}
    page.evaluate("localStorage.setItem('ai-pelit:_pelaaja:nimi', JSON.stringify('Aino'))")
    page.click("#go")
    page.evaluate("score = 300; songDone(); lives = 1; miss(0, 'Ohi!')")  # level 6 reached, no record
    page.wait_for_function("localStorage.getItem('ai-pelit:_tulokset:jono') === '{}'")
    [(key, row)] = fake.scores.items()
    assert row["level"] == 6 and row["score"] == 300


@pytest.mark.games("piano")
def test_piano_a_score_v9_left_offline_is_sent_as_v10_after_the_cut(site, context, fake):
    """A v9 score still queued at the upgrade carries v10's number, so the server keeps the level since."""
    site.build(ROOT / "games")
    fake.online = False
    page = context.new_page()
    page.add_init_script("""if (!sessionStorage.x) { sessionStorage.x = 1;
      localStorage.setItem('ai-pelit:piano:taso', '23');
      localStorage.setItem('ai-pelit:_pelaaja:nimi', JSON.stringify('Aino'));
      localStorage.setItem('ai-pelit:_tulokset:jono', JSON.stringify({'piano|main': {game: 'piano', board: 'main', version: 9, score: 900}})); }""")
    page.goto(site.url + PIANO)
    assert page.evaluate("JSON.parse(localStorage.getItem('ai-pelit:_tulokset:jono'))['piano|main']") == {
        "game": "piano", "board": "main", "version": 10, "score": 900}
    page.click("#go")
    page.evaluate("score = 300; songDone(); lives = 1; miss(0, 'Ohi!')")  # level 6, no record: 900 stays queued
    fake.online = True
    page.evaluate("dispatchEvent(new Event('online'))")
    page.wait_for_function("localStorage.getItem('ai-pelit:_tulokset:jono') === '{}'")
    [(key, row)] = fake.scores.items()
    assert row == {"score": 900, "version": 10, "level": 6}


@pytest.mark.games("tikka")
def test_tikanheitto_shows_mokkitikka_first_with_pistekisa_a_tap_away(site, context, fake):
    site.build(ROOT / "games")
    a, b = "a" * 32, "b" * 32
    fake.players = {a: {"name": "Aino", "status": "approved"}, b: {"name": "Bertta", "status": "approved"}}
    fake.scores = {("tikka", "mokki2", a): {"score": 254, "version": 7}, ("tikka", "kisa2", b): {"score": 412, "version": 7}}
    page = context.new_page()
    # The game's page: the Mökkitikka list first, Pistekisa a tap away, and back.
    page.goto(site.url + "#/tikka")
    page.wait_for_selector(".score-list .tulos:has-text('Aino')")
    assert page.locator(".score-list .board-list[aria-pressed='true']").inner_text() == "Mökkitikka"
    assert "Bertta" not in page.locator(".score-list").inner_text()
    page.click(".score-list .board-list[data-board='kisa2']")
    page.wait_for_selector(".score-list .tulos:has-text('Bertta')")
    assert "Aino" not in page.locator(".score-list").inner_text()
    assert page.locator(".score-list .board-list[aria-pressed='true']").inner_text() == "Pistekisa"
    page.click(".score-list .board-list[data-board='mokki2']")
    page.wait_for_selector(".score-list .tulos:has-text('Aino')")


@pytest.mark.games("pasianssi")
def test_pasianssi_chip_on_a_fresh_menu_opens_the_chosen_draw_modes_list(site, context, fake):
    site.build(ROOT / "games")
    a, b = "a" * 32, "b" * 32
    fake.players = {a: {"name": "Aino", "status": "approved"}, b: {"name": "Bertta", "status": "approved"}}
    fake.scores = {
        ("pasianssi", "veto1", a): {"score": 250, "version": 1},
        ("pasianssi", "veto3", b): {"score": 300, "version": 1},
    }
    page = context.new_page()
    page.goto(site.url + "games/pasianssi/v4/")
    page.click("#ai-pelit-tulokset-nappi")
    page.wait_for_selector("text=Aino")
    assert page.locator("text=Ei verkkoyhteyttä").count() == 0

    page.evaluate("localStorage.setItem('ai-pelit:pasianssi:veto', '3')")
    page.reload()
    page.click("#ai-pelit-tulokset-nappi")
    page.wait_for_selector("text=Bertta")
    assert page.locator("text=Ei verkkoyhteyttä").count() == 0


def test_pasianssi_shows_the_fastest_draw_one_time_first_and_draw_three_separately(site, context, fake):
    site.build(ROOT / "games")
    a, b, c = "a" * 32, "b" * 32, "c" * 32
    fake.players = {
        a: {"name": "Aino", "status": "approved"},
        b: {"name": "Bertta", "status": "approved"},
        c: {"name": "Cecilia", "status": "approved"},
    }
    fake.scores = {
        ("pasianssi", "veto1", a): {"score": 250, "version": 1},
        ("pasianssi", "veto1", b): {"score": 180, "version": 1},
        ("pasianssi", "veto3", c): {"score": 300, "version": 1},
    }
    page = context.new_page()
    page.goto(site.url + "#/pasianssi")
    page.wait_for_selector(".score-list .tulos:has-text('Bertta')")
    assert page.locator(".score-list .board-list[aria-pressed='true']").inner_text() == "1 kortti"
    assert [" ".join(row.split()) for row in page.locator(".score-list .tulos").all_inner_texts()] == [
        "1. Bertta 3:00 v1", "2. Aino 4:10 v1"]
    page.click(".score-list .board-list[data-board='veto3']")
    page.wait_for_selector(".score-list .tulos:has-text('Cecilia')")
    assert page.locator(".score-list .board-list[aria-pressed='true']").inner_text() == "3 korttia"
    assert "Aino" not in page.locator(".score-list").inner_text()


def test_pulkkamaki_s_level_is_one_hill_open_before_its_first_save(site, context):
    # Pulkkamäki saves 'auki' only once a second hill opens (#475), so a new player's first score
    # still goes with "1 mäki auki". Read on any game's page: the level lives in scores.js alone.
    site.build(ROOT / "games")
    page = context.new_page()
    page.goto(site.url + SORMISKEITTI)
    level = "AiPelitScores.games.pulkkamaki.level()"
    assert page.evaluate(level) == 1
    page.evaluate("localStorage.setItem('ai-pelit:pulkkamaki:auki', '3')")
    assert page.evaluate(level) == 3


def test_jaalautta_s_level_is_one_floe_open_before_its_first_save(site, context):
    # Jäälautta saves 'auki' only when a second floe opens (#478), like Pulkkamäki.
    site.build(ROOT / "games")
    page = context.new_page()
    page.goto(site.url + SORMISKEITTI)
    level = "AiPelitScores.games.jaalautta.level()"
    assert page.evaluate(level) == 1
    page.evaluate("localStorage.setItem('ai-pelit:jaalautta:auki', '4')")
    assert page.evaluate(level) == 4
    assert page.evaluate("AiPelitScores.games.jaalautta.levelText(1)") == "1 lautta auki"
    assert page.evaluate("AiPelitScores.games.jaalautta.score(2)") == "2 voittoa"


def test_the_shelf_asks_for_a_game_s_own_lists_and_stops_at_the_last(site, context, fake):
    """Crossi's courses are 'rata-1' to 'rata-12' (#756): 'taso-1' is refused, and so is a 13th."""
    site.build(ROOT / "games")
    a = "a" * 32
    fake.players = {a: {"name": "Aino", "status": "approved"}}
    fake.scores = {("crossi", "rata-1", a): {"score": 16.06, "version": 1}, ("crossi", "rata-12", a): {"score": 61.5, "version": 1}}
    page = context.new_page()
    page.goto(site.url + "#/crossi")
    page.wait_for_selector(".score-list .tulos:has-text('16,06 s')")
    page.fill(".score-list .board", "40")
    page.dispatch_event(".score-list .board", "change")
    page.wait_for_selector(".score-list .tulos:has-text('61,50 s')")
    page.click(".score-list .board-next")
    assert page.locator(".score-list .board").input_value() == "12"


def test_pomppukeppi_s_level_is_one_board_open_before_its_first_save(site, context):
    # Pomppukeppi saves 'auki' only when a second board opens (#482), like Jäälautta.
    site.build(ROOT / "games")
    page = context.new_page()
    page.goto(site.url + SORMISKEITTI)
    level = "AiPelitScores.games.pomppukeppi.level()"
    assert page.evaluate(level) == 1
    page.evaluate("localStorage.setItem('ai-pelit:pomppukeppi:auki', '2')")
    assert page.evaluate(level) == 2
    assert page.evaluate("AiPelitScores.games.pomppukeppi.levelText(1)") == "1 kenttä auki"
    assert page.evaluate("AiPelitScores.games.pomppukeppi.score(24)") == "24 p"


def test_lattia_on_laavaa_s_level_is_one_room_open_before_its_first_save(site, context):
    # Lattia on laavaa saves 'auki' only when a second room opens (#488); its score is tenths of
    # a second, shown in seconds.
    site.build(ROOT / "games")
    page = context.new_page()
    page.goto(site.url + SORMISKEITTI)
    game = "AiPelitScores.games['lattia-on-laavaa']"
    assert page.evaluate(game + ".level()") == 1
    page.evaluate("localStorage.setItem('ai-pelit:lattia-on-laavaa:auki', '3')")
    assert page.evaluate(game + ".level()") == 3
    assert page.evaluate(game + ".levelText(1)") == "1 huone auki"
    assert page.evaluate(game + ".score(437)") == "43,7 s"
