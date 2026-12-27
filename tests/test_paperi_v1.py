"""Yhteinen paperi v1 (#1063): one endless sheet everybody draws on. The sheet itself
(rooms/paperi.js) is tested in tests/server/paperi.test.mjs; here phones draw with fingers on a
stand-in for it. P1-P11 are the acceptance cases on the issue."""
import json
import math
import re
import shutil

import pytest

from conftest import ROOT, turn

URL = "games/paperi/v1/"
FINGER = """async ([pts, id, end]) => {
  const c = document.getElementById('c'), f = (t, [x, y]) => c.dispatchEvent(new PointerEvent(t, {pointerId: id, clientX: x, clientY: y, bubbles: true, cancelable: true}));
  f('pointerdown', pts[0]);
  for (const q of pts.slice(1)) { await new Promise(requestAnimationFrame); f('pointermove', q); }
  if (end) f('pointerup', pts.at(-1));
}"""


def middle(s):
    """Geo.middle(): the cell in the middle of a stroke, 4 levels inside its home."""
    at = []
    for i in (0, 1):
        n, seen = 0, []
        for step in s["d"][i::2]:
            n += step
            seen.append(n)
        at.append(max(0, min(15, math.floor((min(seen) + max(seen)) / 2 / 8192 * 16))))
    return s["p"] + "".join(str((2 if at[1] & b else 0) + (1 if at[0] & b else 0)) for b in (8, 4, 2, 1))


class Sheet:
    """What the server does, as far as a phone sees it."""

    def __init__(self):
        self.strokes, self.phones, self.id, self.adds = {}, {}, 0, 0
        self.deaf = False  # answers to `add` and `del` are lost
        self.full = False

    def attach(self, page):
        page.route_web_socket(re.compile(r".*/api/paperi\?.*"), self.connect)

    def connect(self, ws):
        me = re.search(r"key=(\w+)", ws.url)[1][:16]
        self.phones[ws] = me
        ws.on_message(lambda text: self.hear(ws, me, text))
        ws.on_close(lambda *a: self.phones.pop(ws, None))
        self.say(ws, {"t": "hi", "me": me, "lv": sorted({len(s["p"]) for s in self.strokes.values()})})
        self.tell({"t": "n", "n": len(self.phones)})

    def say(self, ws, m):
        ws.send(json.dumps(m))

    def tell(self, m, but=None):
        for ws in list(self.phones):
            if ws is not but:
                self.say(ws, m)

    def drop(self):
        for ws in list(self.phones):
            self.phones.pop(ws)
            ws.close(code=1012, reason="")

    def hear(self, ws, me, text):
        if text == "_ping":
            return ws.send("_pong")
        m = json.loads(text)
        if m["t"] == "see":
            found = [s for s in self.strokes.values() if len(s["p"]) in m["l"] + m["up"]]
            self.say(ws, {"t": "seen", "q": m["q"], "s": found, "end": 1, "parts": []})
        elif m["t"] == "glints":
            v = len(m["at"])
            self.say(ws, {"t": "glints", "at": m["at"], "g": [[s["p"][:s["z"]], middle(s)] for s in self.strokes.values()
                                                              if min(s["z"], len(s["p"])) >= v + 4]})
        elif m["t"] == "live":
            self.tell(m, ws)
        elif m["t"] in ("add", "del") and self.full:
            self.say(ws, {"t": "full", "why": "day"})
        elif m["t"] == "add":
            self.adds += 1
            s = m["s"]
            if s["k"] not in self.strokes:
                self.id += 1
                self.strokes[s["k"]] = {**s, "i": self.id, "o": me}
            if not self.deaf:
                self.tell({"t": "add", "s": self.strokes[s["k"]]})
        elif m["t"] == "del" and not self.deaf:
            if m["k"] in self.strokes and self.strokes[m["k"]]["o"] != me:
                return self.say(ws, {"t": "no", "k": m["k"]})
            self.strokes.pop(m["k"], None)
            self.tell({"t": "gone", "k": m["k"]})


@pytest.fixture
def sheet():
    return Sheet()


@pytest.fixture
def phone(browser, site, sheet):
    shutil.copytree(ROOT / "games" / "paperi", site.games / "paperi")
    site.build()
    opened = []

    def make(w=360, h=740, before=None):
        context = browser.new_context(viewport={"width": w, "height": h}, has_touch=True)
        page = context.new_page()
        page.errors = []
        page.on("pageerror", lambda e: page.errors.append(str(e)))
        if before:
            page.add_init_script(before)
        sheet.attach(page)
        page.goto(site.url + URL)
        page.wait_for_function("online && !asking && shot")
        opened.append((context, page))
        return page

    yield make
    for context, page in opened:
        assert page.errors == []
        context.close()


def draw(page, pts, finger=1, end=True):
    page.evaluate(FINGER, [pts, finger, end])


def ring(x, y, r, n=24):
    return [[x + r * math.cos(a * math.tau / n), y + r * math.sin(a * math.tau / n)] for a in range(n + 1)]


def settled(page):
    page.wait_for_function("!fly && !queue.length && !asking && !lookTimer && !stale && !dirty")


def pixel(page, x, y):
    settled(page)
    return page.evaluate("([x, y]) => [...shotCx.getImageData(Math.round(x * dpr), Math.round(y * dpr), 1, 1).data].slice(0, 3)", [x, y])


def rgb(page, i):
    return page.evaluate("i => PALETTE[i].match(/\\w\\w/g).map((h) => parseInt(h, 16))", i)


def zoom(page, n, x=0, y=0):
    page.evaluate("([n, x, y]) => { for (let i = 0; i < Math.abs(n); i++) Geo.zoom(cam, n > 0 ? 2 : 0.5, x, y, least); moved(); }", [n, x, y])


WHITE = [255, 255, 255]


def test_p1_two_phones_see_one_sheet_live(phone):
    a, b = phone(), phone()
    a.wait_for_function("here === 2")
    a.evaluate("colour = 4")
    assert pixel(a, 180, 300) == WHITE
    draw(a, [[100 + 4 * i, 300] for i in range(40)], end=False)
    b.wait_for_function("others.size === 1 && [...others.values()][0].pts.length > 20")
    assert b.evaluate("strokes.size") == 0
    a.evaluate("canvas.dispatchEvent(new PointerEvent('pointerup', {pointerId: 1, clientX: 256, clientY: 300}))")
    b.wait_for_function("strokes.size === 1 && !others.size")
    assert pixel(b, 180, 300) == rgb(b, 4)
    assert b.inner_text("#vaki") == "👥 2"
    b.reload()
    b.wait_for_function("strokes.size === 1")
    assert pixel(b, 180, 300) == rgb(b, 4)


@pytest.mark.parametrize("deep", [10, 60, 300])
def test_p2_draws_at_any_depth(phone, deep):
    a = phone()
    zoom(a, deep, 50, 20)
    a.evaluate("colour = 9; width = 2")
    settled(a)
    draw(a, [[80, 200], [200, 350], [280, 400]])
    assert pixel(a, 200, 350) == rgb(a, 9)
    assert pixel(a, 200, 250) == WHITE
    a.reload()  # the view comes back too
    a.wait_for_function("strokes.size === 1")
    assert pixel(a, 200, 350) == rgb(a, 9)
    a.click("#koko")
    settled(a)
    assert a.evaluate("atHome()")
    a.evaluate("tool = 'kasi'")
    assert len(a.evaluate("shownGlints().map(g => g.x)")) == 1


def test_p2_the_edge_of_a_line_stays_put_when_it_grows_huge(phone):
    """Zooming in on a line's edge: the screen stays half line, half paper at every step."""
    a = phone()
    a.evaluate("colour = 0; width = 3")
    settled(a)
    draw(a, [[60, 370], [180, 370], [300, 370]])
    settled(a)
    edge = a.evaluate("""() => { const s = order[0], t = spot(s, cam); return t.y + (s.pts[s.pts.length / 2 | 1] + s.w / 2) * t.k; }""")
    for n in range(24):
        a.evaluate("([y]) => { Geo.zoom(cam, 2, 0, y, least); moved(); }", [edge])
        y = round(edge) + 370
        assert pixel(a, 180, y - 12) == [26, 26, 26], n
        assert pixel(a, 180, y + 12) == WHITE, n


def test_p3_p5_a_tiny_drawing_stays_on_top_and_glints(phone):
    a, b = phone(), phone()
    zoom(a, 5)
    a.evaluate("colour = 4; width = 2")
    settled(a)
    draw(a, ring(180, 370, 60))
    settled(a)
    b.wait_for_function("strokes.size === 1 && shownGlints().length === 1")
    b.evaluate("colour = 6; width = 3")
    for y in (350, 370, 390):
        draw(b, [[120, y], [180, y], [240, y]])
    settled(a)
    a.wait_for_function("strokes.size === 4")
    assert pixel(a, 240, 370) == rgb(a, 4)
    assert pixel(a, 180, 370) == rgb(a, 6)
    assert len(b.evaluate("shownGlints().map(g => g.x)")) == 1
    b.click("#kasi")
    x, y = b.evaluate("(() => { const g = shownGlints()[0]; return [g.x + W / 2, g.y + H / 2]; })()")
    draw(b, [[x, y]])
    settled(b)
    assert b.evaluate("cam.l") == a.evaluate("cam.l")
    t = b.evaluate("(() => { const s = order.at(-1), t = spot(s, cam); return [t.x + (s.x0 + s.x1) / 2 * t.k, t.y + (s.y0 + s.y1) / 2 * t.k]; })()")
    assert abs(t[0]) < 30 and abs(t[1]) < 30


def test_p4_a_drawing_of_about_the_same_size_can_be_covered(phone):
    a = phone()
    for n in (0, 2):  # drawn at the same zoom, and a little closer
        zoom(a, n)
        a.evaluate("colour = 4; width = 2")
        settled(a)
        draw(a, ring(180, 370, 60 * 2 ** min(n, 1)))
        zoom(a, -n)
        a.evaluate("colour = 6; width = 3")
        settled(a)
        for y in range(290, 460, 20):
            draw(a, [[100, y], [180, y], [260, y]])
        size = 60 if n == 0 else 30
        assert pixel(a, 180 + size, 370) == rgb(a, 6), n


def test_p6_undo_and_eraser_take_only_own_strokes(phone, sheet):
    a, b = phone(), phone()
    draw(a, [[100, 300], [250, 300]])
    draw(b, [[100, 400], [250, 400]])
    for p in (a, b):
        p.wait_for_function("strokes.size === 2")
    a.click("#kumi")
    draw(a, [[180, 280], [180, 420]])
    b.wait_for_function("strokes.size === 1")
    settled(a)
    assert [s["o"] for s in sheet.strokes.values()] == [b.evaluate("me")]
    assert a.evaluate("strokes.size") == 1
    b.click("#kumoa")
    a.wait_for_function("strokes.size === 0")
    assert sheet.strokes == {}
    assert b.is_disabled("#kumoa")


def test_p7_only_the_admins_phone_has_the_removal_tool(phone, sheet):
    a = phone()
    assert a.is_hidden("#poisto")
    draw(a, [[100, 300], [250, 300]])
    settled(a)
    b = phone(before="localStorage.setItem('ai-pelit:_yllapito:avain', 'avain')")
    asked = []
    b.route("**/api/admin/paperi", lambda r: (asked.append((r.request.headers["x-admin-key"], r.request.post_data_json)),
                                              r.fulfill(json={"ok": True, "n": 1, "more": False})))
    b.click("#poisto")
    draw(b, [[180, 300]])
    b.get_by_text("Poista kaikki tämän piirtäjän viivat").click()
    assert asked == []
    b.get_by_text("Varmasti kaikki?").click()
    b.get_by_text("Poistettu 1 viiva.").wait_for()
    assert asked == [("avain", {"op": "all", "o": a.evaluate("me")})]
    draw(b, [[180, 300]])
    b.get_by_text("Poista tämä viiva").click()
    b.wait_for_function("!document.getElementById('valikko').offsetParent")
    (k, s), = sheet.strokes.items()
    b.get_by_text("Poistettu 1 viiva.").wait_for()
    assert asked[1:] == [("avain", {"op": "one", "p": s["p"], "k": k})]


def test_p8_online_only_but_no_line_is_lost(phone, sheet):
    a = phone()
    sheet.deaf = True
    draw(a, [[100, 300], [250, 300]])
    a.wait_for_function("sent")
    sheet.drop()
    a.wait_for_function("!online")
    a.get_by_text("Ei yhteyttä").wait_for()
    a.evaluate("""() => { const f = (t, x) => canvas.dispatchEvent(new PointerEvent(t, {pointerId: 1, clientX: x, clientY: 420}));
        online = false; f('pointerdown', 100); f('pointermove', 200); f('pointerup', 200); }""")
    assert a.evaluate("[strokes.size, queue.length]") == [1, 1]
    sheet.deaf = False
    a.reload()
    a.wait_for_function("online && !queue.length && strokes.size === 1")
    assert sheet.adds == 2 and len(sheet.strokes) == 1
    assert a.is_hidden("#viesti")


def test_p9_a_full_day_is_told_and_the_line_kept(phone, sheet):
    a = phone()
    sheet.full = True
    draw(a, [[100, 300], [250, 300]])
    a.get_by_text("Tämän päivän viivat on piirretty").wait_for()
    draw(a, [[100, 400], [250, 400]])
    assert a.evaluate("[strokes.size, queue.length]") == [1, 1]
    sheet.full = False
    a.reload()
    a.wait_for_function("online && !queue.length && strokes.size === 1")
    assert len(sheet.strokes) == 1


def test_what_was_removed_while_away_goes(phone, sheet):
    a, b = phone(), phone()
    draw(a, [[100, 300], [250, 300]])
    b.wait_for_function("strokes.size === 1")
    sheet.drop()
    sheet.strokes.clear()
    b.wait_for_function("online && !strokes.size")


def test_p11_a_pinch_zooms_and_leaves_no_mark(phone, sheet):
    a = phone()
    a.evaluate("""() => { const f = (t, id, x, y) => canvas.dispatchEvent(new PointerEvent(t, {pointerId: id, clientX: x, clientY: y}));
        f('pointerdown', 1, 150, 370); f('pointermove', 1, 146, 370); f('pointerdown', 2, 210, 370);
        for (let i = 1; i <= 20; i++) { f('pointermove', 1, 146 - 5 * i, 370); f('pointermove', 2, 210 + 5 * i, 370); }
        f('pointerup', 1, 46, 370); f('pointermove', 2, 250, 300); f('pointerup', 2, 250, 300); }""")
    settled(a)
    assert a.evaluate("cam.s * 2 ** cam.l / least") > 3
    assert sheet.adds == 0 and a.evaluate("strokes.size") == 0
    draw(a, [[100, 300], [200, 300]])
    settled(a)
    assert sheet.adds == 1


@pytest.mark.parametrize("w,h", [(360, 640), (360, 740), (740, 360)])
def test_p11_everything_fits_and_turning_keeps_the_view(phone, w, h):
    a = phone(w, h)
    a.click("#vari")
    boxes = a.evaluate("""() => [...document.querySelectorAll('button')].filter((b) => b.offsetParent).map((b) => { const r = b.getBoundingClientRect(); return [b.id || b.ariaLabel, r.left, r.top, r.right, r.bottom]; })""")
    assert len(boxes) >= 21
    for name, x0, y0, x1, y1 in boxes:
        assert x0 >= 0 and y0 >= 0 and x1 <= w and y1 <= h, name
    a.click("#vari")
    zoom(a, 12, 30, 10)
    where = "JSON.stringify([cam.l, String(cam.x), String(cam.y), cam.fx, cam.fy, cam.s])"
    before = a.evaluate(where)
    turn(a, {"width": h, "height": w})
    a.wait_for_function("w => W === w", arg=h)
    assert a.evaluate(where) == before


def test_a_line_ends_at_the_papers_edge(phone, sheet):
    a = phone()
    left, top = a.evaluate("(() => { const e = Geo.edges(cam, 1e4); return [e[0] + W / 2, e[1] + H / 2]; })()")
    draw(a, [[100, top + 20], [100, top - 20], [200, top - 20], [200, top + 20], [220, top + 30]])
    settled(a)
    assert sheet.adds == 2
