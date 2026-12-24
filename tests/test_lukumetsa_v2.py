import json
import shutil

import pytest

from conftest import ROOT, turn

URL = "games/lukumetsa/v2/"
SIZES = [(360, 640), (360, 740), (390, 844), (740, 360)]
SAVE, ROUND = "ai-pelit:lukumetsa:tallenne", "ai-pelit:lukumetsa:kierros"
# The place where each way to play is first met, as (grade, place).
FIRST = {"m": (1, 0), "k": (1, 1), "s": (1, 2), "v": (1, 4), "p": (1, 6), "a": (3, 1)}


@pytest.fixture
def game(site, browser):
    shutil.copytree(ROOT / "games" / "lukumetsa", site.games / "lukumetsa")
    site.build()
    contexts, pages = [], []

    def start(size=(360, 740), store=None):
        ctx = browser.new_context(viewport={"width": size[0], "height": size[1]}, has_touch=True, is_mobile=True)
        contexts.append(ctx)
        page = ctx.new_page()
        page.errors = []
        page.on("pageerror", lambda e: page.errors.append(str(e)))
        page.goto(site.url + URL)
        if store:
            page.evaluate("s => Object.entries(s).forEach(([k, v]) => localStorage.setItem(k, v))", store)
            page.reload()
        page.wait_for_function("window.Peli")
        page.evaluate("Peli.auto = false")
        pages.append(page)
        return page

    yield start
    errors = [e for p in pages for e in p.errors]
    for ctx in contexts:
        ctx.close()
    assert errors == []


def opened(grade, stars=1):
    """A save where every place is open."""
    return {SAVE: json.dumps({"grade": grade, "round": 5, "stars": {str(g): [stars] * 12 for g in range(1, 7)}, "review": {}})}


def run(page, seconds=2.0):
    page.evaluate("s => { for (let t = 0; t < s; t += .05) Peli.step(.05); }", seconds)


def begin(page, place):
    page.tap(f"[data-paikka='{place}']")
    page.tap("#aloita")


def task(page):
    return page.evaluate("Peli.round && Peli.round.t")


def slide(page, value):
    x, y = page.evaluate("""v => { const t = Peli.round.t, b = document.querySelector('.suora').getBoundingClientRect();
      return [b.left + (v - t.min) / (t.max - t.min) * b.width, b.top - 10]; }""", value)
    page.wait_for_function("document.body.style.pointerEvents === ''")
    page.touchscreen.tap(x, y)


def play(page, wrong=False):
    """Answer the task on the screen by touch, right or wrong, and go on to the next one."""
    t = task(page)
    kind = t["m"]
    if kind == "m":
        page.locator(".valinnat button").nth((t["r"] + wrong) % 4).tap()
    elif kind == "s":
        slide(page, (t["min"] if t["v"] != t["min"] else t["max"]) if wrong else t["v"])
        page.tap(".ohjaimet button")
    elif kind == "p":
        want = t["sol"]
        if wrong:
            times = t["op"] != "+"
            v = [q["v"] for q in t["tiles"]]
            want = next([i, j] for i in range(6) for j in range(i) if abs((v[i] * v[j] if times else v[i] + v[j]) - t["target"]) > 1e-6)
        for i in want:
            page.locator(".laatat button").nth(i).tap()
        page.tap(".ohjaimet > button")
    elif kind == "v":
        at = [abs(o["v"] - t["x"]) < 1e-9 for o in t["o"]]
        for i in [k for k, ok in enumerate(at) if ok != wrong][:2 if wrong else 1]:
            page.locator(".valinnat button").nth(i).tap()
    elif kind == "k":
        v = [q["v"] for q in t["tiles"]]
        fits = lambda a, b: abs(a - b if t["target"] is None else a + b - t["target"]) < 1e-9
        tiles = page.locator(".ruudukko button")
        if wrong:
            other = next(j for j in range(1, 8) if not fits(v[0], v[j]))
            tiles.nth(0).tap()
            tiles.nth(other).tap()
        left = list(range(8))
        while left:
            i = left.pop(0)
            j = next(j for j in left if fits(v[i], v[j]))
            left.remove(j)
            tiles.nth(i).tap()
            tiles.nth(j).tap()
    else:
        for n, s in enumerate(page.evaluate("Peli.scene.steps")):
            if wrong and n == 0:
                page.get_by_role("button", name=str((s["x"] + 1) % 10), exact=True).tap()
            page.get_by_role("button", name=str(s["x"]), exact=True).tap()
    run(page)
    if page.locator("#jatka").is_visible():
        page.tap("#jatka")


def finish(page, wrong=lambda n: False):
    for n in range(60):
        if page.evaluate("Peli.round === null"):
            return n
        play(page, wrong(n))
    raise AssertionError("the round never ended")


# ---- A1: the grade ----

def test_the_first_open_asks_the_grade_and_every_grade_keeps_its_own_progress(game):
    page = game()
    assert page.locator("#luokkanapit button").count() == 6
    page.tap("[data-luokka='1']")
    assert page.locator("#paikat button:enabled").count() == 1
    begin(page, 0)
    finish(page)
    page.tap("#karttaan")
    page.tap("#vaihda")
    page.tap("[data-luokka='4']")
    assert page.locator("#paikat .auki").count() == 0
    page.tap("#vaihda")
    page.tap("[data-luokka='1']")
    assert page.locator("#paikat .auki").count() == 1
    page.reload()
    assert "1. luokka" in page.inner_text("#vaihda")


# ---- A2: what each grade is taught ----

CHECK = """() => { const bad = [];
  const top = {1: 20, 2: 100, 3: 1000, 4: 10000, 5: 1000000, 6: 10000};
  for (let g = 1; g <= 6; g++) for (let i = 0; i < 12; i++) for (let k = 0; k < 1000; k++) {
    const t = Tehtavat.make(g, i, k), no = why => bad.push([g, i, why, JSON.stringify(t)]), T = Tehtavat, all = (t.o || t.tiles || []).map(o => o.v);
    if (/NaN|undefined|Infinity/.test(JSON.stringify(t))) no('broken');
    const answer = t.m === 'm' ? t.o[t.r].v : t.m === 's' ? t.v : t.m === 'v' ? t.x : t.m === 'p' ? t.target : 0;
    if (Math.abs(answer) > top[g]) no('range');
    if (g < 6 && all.concat(answer).some(v => v < 0)) no('negative');
    if (g < 3 && all.concat(answer).some(v => v % 1)) no('fraction');
    if (t.o && (t.o.length !== 4 || new Set(t.o.map(o => o.t)).size !== 4 || t.o.some((a, x) => t.o.some((b, y) => x < y && T.same(a.v, b.v))))) no('options');
    if (t.m === 'm') { const q = t.q.replace(/\\u00a0/g, '').replace(/,/g, '.').replace(/−/g, '-').replace(/·/g, '*').replace(/:/g, '/');
      if (/^[-\\d+*/(). ]+$/.test(q)) { const real = Function('return ' + q)(), r = t.o[t.r]; if (/jää/.test(r.t) ? Math.floor(real) !== Math.floor(r.v) : Math.abs(real - r.v) > 1e-6) no('wrong answer'); } }
    if (t.m === 'v' && t.o.filter(o => T.same(t.L[0] * o.v + t.L[1], t.R[0] * o.v + t.R[1])).length !== 1) no('scale');
    if (t.m === 'p' && !T.same(t.sol.map(j => t.tiles[j].v).reduce((a, b) => t.op === '+' ? a + b : a * b), t.target)) no('pot');
    if (t.m === 'k') { const left = all.slice(); while (left.length) { const a = left.pop(), j = left.findIndex(b => T.same(t.target === null ? a - b : a + b - t.target, 0)); if (j < 0) { no('pairs'); break; } left.splice(j, 1); } }
    if (t.m === 's') { const s = (t.v - t.min) / t.step; if (t.v < t.min || t.v > t.max || Math.abs(s - Math.round(s)) > 1e-6) no('line'); }
    if (t.m === 'a') { let d = T.steps(t).map(s => s.x); if (t.op !== ':') d.reverse();
      const w = {'+': t.a + t.b, '−': t.a - t.b, '·': t.a * t.b, ':': t.a / t.b}[t.op]; if (+d.join('') !== w || d.some(x => x < 0 || x > 9)) no('columns'); }
  }
  return bad.slice(0, 5); }"""


def test_every_task_of_every_grade_is_right_and_in_its_range(game):
    assert game().evaluate(CHECK) == []


def test_ten_pairs_and_columns_are_taught_where_school_teaches_them(game):
    """Eero: "Kymppiparit. Allekkain lasku"."""
    page = game()
    places = page.evaluate("Object.values(Tehtavat.GRADES).map(g => g.places.map(p => [p[0], p[1], p[2]]))")
    assert ["k", "Kymppiparit"] == places[0][1][:2]
    assert page.evaluate("Array.from({length: 200}, () => Tehtavat.make(1, 1).target).every(v => v === 10)")
    assert [sum(p[0] == "a" for p in grade) for grade in places] == [0, 0, 3, 3, 1, 2]
    assert set(page.evaluate("Array.from({length: 200}, () => [1, 4, 8].map(i => Tehtavat.make(3, i).op)).flat()")) == {"+", "−", "·"}
    for grade, place in ((3, 1), (3, 4), (4, 3), (4, 8)):  # most sums carry or borrow
        assert page.evaluate("([g, i]) => Array.from({length: 300}, () => Tehtavat.steps(Tehtavat.make(g, i)).some(s => s.carry || s.top)).filter(Boolean).length", [grade, place]) > 210
    assert all(len(grade) == 12 for grade in places)
    # every opening works an example through; the places that mix methods have none of their own
    assert [p[1] for grade in places for p in grade if p[0] != "x" and not any(c.isdigit() for c in p[2])] == ["Allekkain kaikin keinoin"]


# ---- A3, A4: every place can be played through by touch ----

@pytest.mark.parametrize("grade", range(1, 7))
def test_every_place_is_played_through_by_touch(game, grade):
    page = game(store=opened(grade))
    for place in range(12):
        begin(page, place)
        kinds = set()
        while page.evaluate("Peli.round !== null"):
            kinds.add(task(page)["m"])
            play(page)
        if place == 11:
            assert kinds == set(page.evaluate("g => Tehtavat.kinds(g)", grade))
        page.tap("#karttaan")
    assert page.evaluate("g => Harjoittelu.save.stars[g]", grade) == [3] * 12


@pytest.mark.parametrize("wrong", [False, True])
@pytest.mark.parametrize("grade", [4, 5, 6])
def test_the_last_place_mixes_every_way_even_with_old_sums_waiting(game, grade, wrong):
    page = game(store=opened(grade))
    missing = page.evaluate("""([g, wrong]) => { const T = Tehtavat, H = Harjoittelu, all = T.kinds(g).length, bad = [];
      for (let k = 0; k < 200; k++) {
        H.save.review[g] = Array.from({length: wrong ? 12 : 3}, () => ({t: T.make(g, Math.floor(Math.random() * 11), 0), round: 0}));
        const R = H.start(g, 11), seen = new Set();
        for (let over = false; !over;) { seen.add(R.t.m); if (wrong) H.miss(R); over = H.over(R); }
        if (seen.size !== all) bad.push([...seen]);
      } return bad; }""", [grade, wrong])
    assert missing == []


@pytest.mark.parametrize("size", SIZES)
def test_a_double_tap_presses_only_once(game, size):
    page = game(size, opened(1))
    begin(page, 0)

    def twice(where):
        page.locator(where).tap(trial=True)
        b = page.locator(where).bounding_box()
        for _ in range(2):
            page.touchscreen.tap(b["x"] + b["width"] / 2, b["y"] + b["height"] / 2)
        page.wait_for_timeout(450)

    for _ in range(3):
        page.locator(".valinnat button").nth((task(page)["r"] + 1) % 4).tap()
        run(page)
        missed = page.evaluate("Peli.round.miss")
        twice("#jatka")
        assert page.evaluate("[Peli.round.miss, Peli.scene.over]") == [missed, False]
    finish(page)
    twice("#seuraava")
    assert page.locator("#aloita").is_visible()  # the worked example is not skipped


def test_a_finished_place_brings_its_animal_and_opens_the_next(game):
    page = game(store={SAVE: json.dumps({"grade": 1})})
    assert page.locator("#paikat button:enabled").count() == 1
    begin(page, 0)
    finish(page)
    assert "Jänis löysi kotiin!" in page.inner_text("#kortti")
    page.tap("#seuraava")
    assert "Kymppiparit" in page.inner_text("#kortti")
    page.tap("#takaisin")
    assert page.locator("#paikat button:enabled").count() == 2
    assert "🐰" in page.inner_text("[data-paikka='0']")


# ---- A5: a missed task is explained and comes back ----

def test_a_missed_task_is_explained_and_returns_now_and_in_a_later_round(game):
    page = game(store=opened(1))
    begin(page, 0)
    key = page.evaluate("Tehtavat.key(Peli.round.t)")
    t = task(page)
    page.locator(".valinnat button").nth((t["r"] + 1) % 4).tap()
    run(page)
    assert t["o"][t["r"]]["t"] in page.inner_text(".oikein") and t["e"] in page.inner_text("#kortti")
    page.tap("#jatka")
    shown = []
    while page.evaluate("Peli.round !== null"):
        shown.append(page.evaluate("Tehtavat.key(Peli.round.t)"))
        play(page)
    assert key in shown and shown.index(key) >= 3
    assert page.evaluate("Harjoittelu.save.review[1].length") == 1  # the same round does not clear it
    page.tap("#karttaan")
    begin(page, 0)
    shown = []
    while page.evaluate("Peli.round !== null"):
        shown.append(page.evaluate("Tehtavat.key(Peli.round.t)"))
        play(page)
    assert key in shown
    assert page.evaluate("Harjoittelu.save.review[1]") == []


@pytest.mark.parametrize("kind", FIRST)
def test_answering_everything_wrong_still_ends_the_round(game, kind):
    """A7, and a mistake in every way to play is noted."""
    grade, place = FIRST[kind]
    page = game(store=opened(grade))
    begin(page, place)
    need = page.evaluate("Peli.round.need")
    assert finish(page, lambda n: True) <= need * 2 + 3
    assert page.locator("#kortinsisus .tahdet").inner_text() == "★☆☆"
    assert page.evaluate("g => Harjoittelu.save.review[g].length", grade) >= need // 2


# ---- A6: the monsters ----

def test_monsters_speed_up_only_after_right_answers_and_the_gate_is_a_miss(game):
    page = game(store=opened(1))
    begin(page, 0)
    assert page.evaluate("Peli.round.pace") == 1
    run(page, 20)
    assert page.evaluate("Peli.scene.over") is False  # twenty seconds to think
    play(page)
    fast = page.evaluate("Peli.round.pace")
    assert fast < 1
    run(page, 40)
    assert page.locator("#jatka").is_visible() and page.evaluate("[Peli.round.miss, Peli.round.done]") == [1, 1]
    page.tap("#jatka")
    assert page.evaluate("Peli.round.pace") > fast
    for _ in range(4):
        play(page)
    assert page.evaluate("Peli.round.pace") >= 0.45


def test_the_monster_waits_while_a_card_is_up(game):
    page = game(store=opened(1))
    begin(page, 0)
    play_at = page.evaluate("Peli.scene.at")
    page.evaluate("document.getElementById('kortti').hidden = false")
    run(page, 40)
    assert page.evaluate("Peli.scene.at") == play_at


# ---- in columns: the carrying and borrowing ----

COLUMNS = [
    (("+", 368, 275, 0), "643", ["1", "1"]), (("+", 950, 150, 0), "1100", ["1", "1"]), (("−", 502, 138, 0), "364", ["4", "9", "12"]),
    (("·", 189, 6, 0), "1134", ["1", "5", "5"]), ((":", 656, 4, 0), "164", []), ((":", 72, 8, 1), "09", []), (("−", 52, 48, 1), "04", ["4", "12"]),
]


@pytest.mark.parametrize("sum_, digits, small", COLUMNS)
def test_columns_show_the_digits_and_the_small_numbers(game, sum_, digits, small):
    page = game(store=opened(3))
    begin(page, 1)
    page.evaluate("""([op, a, b, d]) => { const v = JSON.parse(localStorage.getItem('%s')); v.t = {m: 'a', op, a, b, d}; localStorage.setItem('%s', JSON.stringify(v)); }""" % (ROUND, ROUND), list(sum_))
    page.reload()
    page.evaluate("Peli.auto = false")
    steps = page.evaluate("Peli.scene.steps")
    for s in steps:
        page.get_by_role("button", name=str(s["x"]), exact=True).tap()
    assert "".join(page.locator(".vastaus").all_inner_texts()) == digits
    assert [x for x in page.locator(".muisti").all_inner_texts() if x] == small


# Eero: "10-7 pitäisi kirjoittaa auki tuohon alle, samoihin sarakkeisiin". Each row as written, one
# character per column: the minus sign's column first, then the columns of the number itself.
DIVISIONS = [
    ((1008, 7, 1), ["− 7", "  30", " −28", "   28", "  −28", "    0"]),  # his own picture: 100,8 : 7
    ((656, 4, 0), ["−4", " 25", "−24", "  16", " −16", "   0"]),
    ((824, 4, 0), ["−8", " 024", " −24", "   0"]),  # a zero in the answer only brings the next digit down
    ((72, 8, 1), ["−72", "  0"]),
]


def written(page):
    cells = page.locator(".lasku").all_text_contents()
    width = len(page.evaluate("String(Peli.round.t.a)")) + 3
    return ["".join(c or " " for c in cells[i:i + width]).rstrip() for i in range(0, len(cells), width)]


@pytest.mark.parametrize("sum_, rows", DIVISIONS)
def test_a_long_division_writes_each_subtraction_under_the_number(game, sum_, rows):
    page = game(store=opened(4))
    begin(page, 5)
    page.evaluate("""([a, b, d]) => { const k = '%s', v = JSON.parse(localStorage.getItem(k)); v.t = {m: 'a', op: ':', a, b, d}; localStorage.setItem(k, JSON.stringify(v)); }""" % ROUND, list(sum_))
    page.reload()
    page.evaluate("Peli.auto = false")
    assert not any(written(page))  # nothing is given away before the first digit
    where = page.locator(".sarakkeet").bounding_box()
    wrong = page.get_by_role("button", name=str((page.evaluate("Peli.scene.steps[0].x") + 1) % 10), exact=True)
    wrong.tap()
    assert page.evaluate("Peli.scene.tries") == 1 and not any(written(page))  # nor after a wrong one
    for n, s in enumerate(page.evaluate("Peli.scene.steps")):
        if sum_[0] == 656 and n == 0:
            wrong.tap()  # a second wrong digit: the game writes the right one and its rows
            assert page.evaluate("Peli.scene.at") == 1 and written(page)[:2] == ["−4", " 25"]
            continue
        page.get_by_role("button", name=str(s["x"]), exact=True).tap()
        if sum_[0] == 1008 and n == 0:
            assert written(page)[:3] == ["− 7", "  30", ""]
    assert written(page) == rows
    assert page.locator(".sarakkeet").bounding_box() == where  # the sum never jumps


# ---- A8: reloads and broken saves ----

@pytest.mark.parametrize("kind", FIRST)
def test_a_reload_keeps_the_task_the_count_and_the_mistake(game, kind):
    grade, place = FIRST[kind]
    page = game(store=opened(grade))
    begin(page, place)
    play(page)
    if kind == "k":
        t = task(page)
        v = [q["v"] for q in t["tiles"]]
        page.locator(".ruudukko button").nth(0).tap()
        page.locator(".ruudukko button").nth(next(j for j in range(1, 8) if v[0] + v[j] != t["target"])).tap()
    look = "JSON.stringify([Peli.round.t, Peli.round.done, Peli.round.miss, Peli.round.missed])"
    before = page.evaluate(look)
    page.reload()
    page.evaluate("Peli.auto = false")
    assert page.evaluate(look) == before
    finish(page)


@pytest.mark.parametrize("save, round_", [("{", "{"), ("null", "7"), ('{"grade": 9, "stars": {"1": "x"}, "review": {"1": [{"t": {}}]}}', '{"g": 1, "i": 0}'), ('{"grade": 2}', '{"g": 2, "i": 5, "t": null}')])
def test_a_broken_save_starts_clean_and_leaves_other_keys_alone(game, save, round_):
    page = game(store={SAVE: save, ROUND: round_, "ai-pelit:pasianssi:x": "oma"})
    if page.evaluate("Peli.screen") == "luokat":
        page.tap("[data-luokka='2']")
    begin(page, 0)
    play(page)
    assert page.evaluate("Peli.round.done") == 1
    assert page.evaluate("localStorage.getItem('ai-pelit:pasianssi:x')") == "oma"


# ---- A9: the screens ----

# A decimal comma hangs over the edge of its digit's own box on purpose.
FITS = """sel => [...document.querySelectorAll(sel)].filter(e => e.offsetParent !== null || e.getClientRects().length).filter(e => { const b = e.getBoundingClientRect();
  return b.left < -.5 || b.top < -.5 || b.right > innerWidth + .5 || b.bottom > innerHeight + .5 || (!e.classList.contains('pilkku') && e.scrollWidth > e.clientWidth + 2); }).map(e => e.outerHTML.slice(0, 160))"""


PARTS = ".ohjaimet button, .kyltti, .sarakkeet, .sarakkeet span, .viesti, .laskelma, .kuppi div, .ruudukko button, .suora span"
# Forty generated tasks of a place, drawn one after another, then the round's own task again.
DRAWN = """([g, i]) => { const fits = %s, bad = [], T = Tehtavat, box = document.getElementById('alue'), was = [...box.childNodes], idle = {sound() {}, good() {}, miss() {}, after() {}, done() {}};
  for (let k = 0; k < 40 && !bad.length; k++) { const t = Tehtavat.make(g, i, k); box.replaceChildren(); Pelit[t.m](box, t, {n: k, pace: 1}, idle);
    if (t.m === 'a') T.steps(t).forEach(s => [...box.querySelectorAll('.numerot button')].find(b => b.textContent === String(s.x)).click());
    const out = fits('%s'); if (out.length) bad.push([i, t, out]); }
  box.replaceChildren(...was); return bad; }""" % (FITS, PARTS)


@pytest.mark.parametrize("size", SIZES)
@pytest.mark.parametrize("grade", range(1, 7))
def test_every_screen_fits(game, size, grade):
    page = game(size, opened(grade, 3))
    page.tap("#vaihda")
    assert page.evaluate(FITS, "#luokat button, #luokat h1, #luokat p") == []
    page.tap(f"[data-luokka='{grade}']")
    assert page.evaluate(FITS, "#paikat button, header button, #saalis") == []
    for place in range(12):
        page.tap(f"[data-paikka='{place}']")
        assert page.evaluate(FITS, "#kortinsisus, #kortinsisus button") == []
        page.tap("#aloita")
        assert page.evaluate(DRAWN, [grade, place]) == []
        play_wrong_and_look(page)
        page.tap("#kartalle")


def play_wrong_and_look(page):
    """A wrong answer, up to the card that explains it."""
    if task(page)["m"] != "m":
        return
    page.locator(".valinnat button").nth((task(page)["r"] + 1) % 4).tap()
    run(page)
    assert page.evaluate(FITS, "#kortinsisus, #kortinsisus button, #kortinsisus p") == []
    page.tap("#jatka")


@pytest.mark.parametrize("kind", FIRST)
def test_turning_the_phone_keeps_the_task(game, kind):
    grade, place = FIRST[kind]
    page = game(store=opened(grade))
    begin(page, place)
    before = page.evaluate("JSON.stringify(Peli.round)")
    turn(page, {"width": 740, "height": 360})
    page.wait_for_function("innerWidth === 740")
    assert page.evaluate("JSON.stringify(Peli.round)") == before
    play(page)
    assert page.evaluate("Peli.round.done") == 1
