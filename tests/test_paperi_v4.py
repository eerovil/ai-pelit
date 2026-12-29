"""Yhteinen paperi v4 (#1063): one endless sheet everybody draws on. The sheet itself
(rooms/paperi.js) is tested in tests/server/paperi.test.mjs; here phones draw with fingers on a
stand-in for it. P1-P11 are the acceptance cases on the issue."""
import json
import math
import re
import shutil

import pytest

from conftest import ROOT, turn

URL = "games/paperi/v4/"
FINGER = """async ([pts, id, end]) => {
  const c = document.getElementById('c'), f = (t, [x, y]) => c.dispatchEvent(new PointerEvent(t, {pointerId: id, clientX: x, clientY: y, bubbles: true, cancelable: true}));
  f('pointerdown', pts[0]);
  for (const q of pts.slice(1)) { await new Promise(requestAnimationFrame); f('pointermove', q); }
  if (end) f('pointerup', pts.at(-1));
}"""


class Sheet:
    """What the server does, as far as a phone sees it."""

    def __init__(self):
        self.strokes, self.phones, self.id, self.adds = {}, {}, 0, 0
        self.deaf = False  # answers to `add` and `del` are lost
        self.full = False
        self.page = 10 ** 6  # strokes in one answer
        self.refuse = 0  # questions still to refuse

    def attach(self, page):
        page.route_web_socket(re.compile(r".*/api/paperi\?.*"), self.connect)

    def connect(self, ws):
        me = re.search(r"key=(\w+)", ws.url)[1][:16]
        self.phones[ws] = me
        ws.on_message(lambda text: self.hear(ws, me, text))
        ws.on_close(lambda *a: self.left(ws))
        self.say(ws, {"t": "hi", "me": me, "lv": sorted({len(s["p"]) for s in self.strokes.values()})})
        self.tell({"t": "n", "n": len(self.phones)})

    def left(self, ws):
        if self.phones.pop(ws, None):
            self.tell({"t": "eye", "e": str(id(ws)), "off": 1})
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
            if self.refuse:
                self.refuse -= 1
                return self.say(ws, {"t": "no", "q": m["q"]})
            found = [s for s in self.strokes.values() if len(s["p"]) in m["l"] + m["up"]]
            a = m.get("from", 0)
            rest = {"next": a + self.page} if len(found) > a + self.page else {}
            self.say(ws, {"t": "seen", "q": m["q"], "s": found[a:a + self.page], "end": 1, **rest})
        elif m["t"] == "eye":
            self.tell({**m, "e": str(id(ws)), "o": me}, ws)
        elif m["t"] == "live":
            self.tell({**m, "o": me}, ws)
        elif m["t"] in ("add", "del") and self.full:
            self.say(ws, {"t": "full", "why": "day"})
        elif m["t"] == "add":
            self.adds += 1
            s = m["s"]
            key = (s["p"], s["k"], me)
            if key not in self.strokes:
                self.id += 1
                self.strokes[key] = {**s, "i": self.id, "o": me}
            if not self.deaf:
                self.tell({"t": "add", "s": self.strokes[key]})
        elif m["t"] == "del" and not self.deaf:
            self.strokes.pop((m["p"], m["k"], me), None)
            self.tell({"t": "gone", "p": m["p"], "k": m["k"], "o": me})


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


def test_p3_a_tiny_drawing_stays_on_top(phone):
    a, b = phone(), phone()
    zoom(a, 5)
    a.evaluate("colour = 4; width = 2")
    settled(a)
    draw(a, ring(180, 370, 60))
    settled(a)
    b.wait_for_function("strokes.size === 1")
    b.evaluate("colour = 6; width = 3")
    for y in (350, 370, 390):
        draw(b, [[120, y], [180, y], [240, y]])
    settled(a)
    a.wait_for_function("strokes.size === 4")
    assert pixel(a, 240, 370) == rgb(a, 4)
    assert pixel(a, 180, 370) == rgb(a, 6)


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


@pytest.mark.parametrize("wide", [0, 1])
def test_p4_a_fast_swipe_covers_what_it_crosses(phone, wide):
    """Two touches 100 px apart, with a slightly deeper line between them that neither is near."""
    a = phone()
    zoom(a, 2)
    a.evaluate("colour = 4; width = 2")
    settled(a)
    draw(a, [[180, 200], [180, 370], [180, 540]])
    zoom(a, -2)
    a.evaluate("([w]) => { colour = 9; width = w; }", [wide])
    settled(a)
    draw(a, [[130, 370], [230, 370]])
    assert pixel(a, 180, 370) == rgb(a, 9)
    draw(a, [[100, 390], [130, 390], [230, 390], [260, 390]])
    assert pixel(a, 180, 390) == rgb(a, 9)


def test_p6_a_copied_key_takes_nobodys_stroke_away(phone, sheet):
    """A changed page sends A's key as its own, before and after, and removes it again."""
    a, b = phone(), phone()
    draw(a, [[100, 300], [250, 300]])
    b.wait_for_function("strokes.size === 1")
    b.evaluate("""() => { const s = order[0], copy = {k: s.k, z: s.z, y: s.y, c: 4, w: s.w, d: [4000, 4000]};
        for (const p of [s.p, s.p + '0']) { post({t: 'live', k: s.k, p, c: 4, w: 9, a: [1, 2]}); post({t: 'add', s: {...copy, p}}); } }""")
    a.wait_for_function("strokes.size === 3")
    b.evaluate("() => { const s = order.find((o) => o.o !== me); for (const p of [s.p, s.p + '0']) post({t: 'del', p, k: s.k}); }")
    for p in (a, b):
        p.wait_for_function("strokes.size === 1")
        assert pixel(p, 180, 300) == rgb(p, 0)
        p.reload()
        p.wait_for_function("online && strokes.size === 1")
        assert p.evaluate("order[0].o") == a.evaluate("me")


def test_p2_a_long_answer_is_read_to_its_end(phone, sheet):
    a = phone()
    for y in range(200, 480, 40):
        draw(a, [[100, y], [250, y]])
    settled(a)
    sheet.page = 2
    a.reload()
    a.wait_for_function("strokes.size === 7 && !asking")


def test_p2_a_refused_question_is_asked_again(phone, sheet):
    a = phone(before="const wait = setTimeout; window.setTimeout = (f, ms) => wait(f, ms === 10000 ? 50 : ms)")
    draw(a, [[100, 300], [250, 300]])
    settled(a)
    sheet.refuse = 1
    a.reload()
    a.wait_for_function("strokes.size === 1 && !asking")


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
    s, = sheet.strokes.values()
    b.get_by_text("Poistettu 1 viiva.").wait_for()
    assert asked[1:] == [("avain", {"op": "one", "p": s["p"], "k": s["k"], "o": s["o"]})]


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
    assert len(boxes) >= 22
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


# ---- Where the others' screens are (S1-S5 of Acceptance v2)
SPOT = "(() => { const e = [...eyes.values()][0], s = eyeSpot(e); return [s.kind, s.x, s.y, s.hw, s.hh]; })()"
STILL = "eyes.size === 1 && [...eyes.values()].every((e) => e.to.every((n, i) => n === e.at[i]))"


def eye(page, kind):
    """The other's mark once it stands still as that kind."""
    settled(page)
    page.wait_for_function(f"!eyeTimer && {STILL} && {SPOT}[0] === '{kind}'")
    return page.evaluate(SPOT)


def screen_colour(page, x, y):
    return page.evaluate("([x, y]) => [...cx.getImageData(Math.round(x * dpr), Math.round(y * dpr), 1, 1).data].slice(0, 3)", [x, y])


def test_s1_a_frame_shows_and_follows_the_others_screen(phone, sheet):
    a, b = phone(), phone()
    zoom(b, 1, 40, -60)
    _, x, y, hw, hh = eye(a, "frame")
    assert abs(hw - 90) < 1 and abs(hh - 185) < 1
    # The same spot of the paper is in the middle of b's screen and of the frame.
    want = a.evaluate("([s]) => { const v = Geo.settle({...Geo.cell(s.p), fx: s.fx, fy: s.fy, s: s.s}), q = Geo.place(cam, v); return [q.x + v.fx * q.w, q.y + v.fy * q.w]; }",
                      [b.evaluate("({p: Geo.path(cam.l, cam.x, cam.y), fx: cam.fx, fy: cam.fy, s: cam.s})")])
    assert abs(x - want[0]) < 1 and abs(y - want[1]) < 1
    row = [screen_colour(a, 180 + x - hw + 0.5, 370 + y - 40 + i) for i in range(30)]
    assert any(max(c) - min(c) > 80 for c in row)  # its coloured dashes
    assert pixel(a, round(180 + x - hw), round(370 + y)) == WHITE  # not in the picture itself
    b.evaluate("Geo.pan(cam, -60, 0); moved()")
    a.wait_for_function(f"{SPOT}[1] > {x + 28}")
    assert abs(eye(a, "frame")[1] - x - 30) < 1
    turn(b, {"width": 740, "height": 360})
    a.wait_for_function(f"{SPOT}[3] > {SPOT}[4]")
    assert sheet.strokes == {}
    assert a.evaluate("eyes.size") == b.evaluate("eyes.size") == 1


@pytest.mark.parametrize("deep", [7, 60, 300, 1300])
def test_s2_s3_a_speck_is_a_ring_and_a_larger_screen_a_border(phone, deep):
    a, b = phone(), phone()
    zoom(b, deep, 40, -60)
    _, x, y, *_ = eye(a, "ring")
    assert abs(x - 40) < 3 and abs(y + 60) < 3
    _, _, _, hw, hh = eye(b, "frame")  # a's screen goes round b's
    assert hw > 180 and hh > 370
    row = [screen_colour(b, 3, 300 + i) for i in range(30)]
    assert any(max(c) - min(c) > 80 for c in row)
    zoom(a, 5, 40, -60)
    a.evaluate("Geo.pan(cam, -3000, 0); moved()")
    _, x, y, *_ = eye(a, "arrow")
    assert x < -180
    zoom(b, 0)
    if deep > 7:
        _, x, *_ = eye(b, "arrow")  # and the way back from the deep
        assert x > 0


def test_s4_who_comes_later_sees_and_who_leaves_goes(phone):
    a = phone()
    zoom(a, 1)
    b = phone()
    eye(b, "frame")
    eye(a, "frame")
    b.evaluate("Object.defineProperty(document, 'hidden', {value: true, configurable: true}); document.dispatchEvent(new Event('visibilitychange'))")
    a.wait_for_function("eyes.size === 0")
    b.evaluate("delete document.hidden; document.dispatchEvent(new Event('visibilitychange'))")
    eye(a, "frame")
    b.evaluate("() => { const s = socket; socket = null; s.close(1000, 'x'); }")  # gone, and not coming back
    a.wait_for_function("eyes.size === 0 && here === 1")


def test_s5_no_old_frames_after_a_lost_connection(phone, sheet):
    a, b = phone(), phone()
    eye(a, "frame")
    sheet.drop()
    a.wait_for_function("!online && !eyes.size")
    for p in (a, b):
        p.wait_for_function("online && here === 2", timeout=10000)
        eye(p, "frame")
        assert p.evaluate("eyes.size") == 1


# ---- The brush that draws at its tip (B1-B6 of Acceptance v3)
def tip(page):
    """Where the drawn brush's hairs end on the screen."""
    return page.evaluate("(() => { const r = document.querySelector('#sivellin .harjas').getBoundingClientRect(); return [r.left + r.width / 2, r.top]; })()")


@pytest.mark.parametrize("deep", [0, 60])
def test_b1_the_line_comes_at_the_brushs_tip(phone, deep):
    a, b = phone(), phone()
    a.wait_for_function("here === 2")
    for p in (a, b):
        zoom(p, deep, 50, 20)
    a.evaluate("colour = 4; width = 2")
    a.click("#pensseli")
    draw(a, [[100 + 4 * i, 400] for i in range(30)], end=False)
    x, y = tip(a)
    assert abs(x - 216) < 1.5 and abs(y - 336) < 1.5
    b.wait_for_function("others.size === 1")  # seen while it grows, at the tip
    assert b.evaluate("(() => { const o = [...others.values()][0], q = Geo.place(cam, o.cell); return Math.abs(q.y + o.pts[1] / UNIT * q.w + H / 2 - 336); })()") < 1
    a.evaluate("canvas.dispatchEvent(new PointerEvent('pointerup', {pointerId: 1, clientX: 216, clientY: 400}))")
    b.wait_for_function("strokes.size === 1")
    for p in (a, b):
        assert pixel(p, 160, 336) == rgb(p, 4)
        assert pixel(p, 160, 400) == WHITE
    a.wait_for_function("getComputedStyle(document.getElementById('sivellin')).opacity === '0'")


def test_b2_b3_the_pen_is_first_and_the_choice_is_kept(phone):
    a = phone()
    assert a.evaluate("tool") == "kyna"
    draw(a, [[100, 300], [250, 300]])
    assert pixel(a, 180, 300) == rgb(a, 0)
    a.click("#pensseli")
    assert a.evaluate("document.getElementById('sivellin').classList.contains('on')")
    a.click("#kumi")
    a.click("#vari")
    a.get_by_label("Punainen", exact=True).click()
    a.click("#paksuus")
    a.get_by_label("Paksuus 4").click()
    assert a.evaluate("[tool, colour, width]") == ["pensseli", 4, 3]
    assert a.evaluate("getComputedStyle(document.querySelector('#sivellin .harjas')).fill") == "rgb(229, 57, 53)"
    a.reload()
    a.wait_for_function("online && !asking && shot")
    draw(a, [[100, 500], [250, 500]])
    assert pixel(a, 180, 436) == rgb(a, 4)
    assert pixel(a, 180, 500) == WHITE
    a.click("#kyna")
    draw(a, [[100, 540], [250, 540]])
    assert pixel(a, 180, 540) == rgb(a, 4)
    assert not a.evaluate("document.getElementById('sivellin').classList.contains('on')")


def test_b4_b5_pinch_eraser_edge_and_no_connection(phone, sheet):
    a = phone()
    a.click("#pensseli")
    a.evaluate("""() => { const f = (t, id, x, y) => canvas.dispatchEvent(new PointerEvent(t, {pointerId: id, clientX: x, clientY: y}));
        f('pointerdown', 1, 150, 370); f('pointermove', 1, 146, 370); f('pointerdown', 2, 210, 370);
        f('pointermove', 1, 140, 400); f('pointermove', 2, 210, 400); f('pointerup', 1, 140, 400); f('pointerup', 2, 210, 400); }""")
    settled(a)
    assert sheet.adds == 0 and a.evaluate("strokes.size") == 0
    assert not a.evaluate("document.getElementById('sivellin').classList.contains('on')")
    a.evaluate("cam = Geo.view(least); moved()")
    top = a.evaluate("Geo.edges(cam, 1e4)[1] + H / 2")
    draw(a, [[100, top + 84], [100, top + 30], [200, top + 30], [200, top + 84], [220, top + 94]])
    settled(a)
    assert sheet.adds == 2  # the tip went off the paper though the finger did not
    a.click("#kumi")
    draw(a, [[80, top + 20], [230, top + 20]])
    settled(a)
    assert sheet.strokes == {}
    a.click("#pensseli")
    a.evaluate("online = false")
    draw(a, [[100, 400], [200, 400]])
    assert a.evaluate("strokes.size") == 0
    a.get_by_text("Ei yhteyttä").wait_for()


@pytest.mark.parametrize("w,h", [(360, 640), (740, 360)])
def test_b6_the_admins_bar_fits_too(phone, w, h):
    a = phone(w, h, before="localStorage.setItem('ai-pelit:_yllapito:avain', 'avain')")
    boxes = a.evaluate("[...document.querySelectorAll('#ala button')].map((b) => { const r = b.getBoundingClientRect(); return [r.left, r.right]; })")
    assert len(boxes) == 8
    assert all(x0 >= 0 and x1 <= w and x1 - x0 >= 41 for x0, x1 in boxes)
    assert all(p[1] <= q[0] for p, q in zip(boxes, boxes[1:]))
