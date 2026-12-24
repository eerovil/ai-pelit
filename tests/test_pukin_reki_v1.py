import shutil

import pytest

from conftest import ROOT, turn

URL = "games/pukin-reki/v1/"
SIZES = [(360, 640), (360, 740), (390, 844), (740, 360)]
ROUND, SAVE = "ai-pelit:pukin-reki:kierros", "ai-pelit:pukin-reki:tallenne"


@pytest.fixture
def game(site, browser):
    """Open the game on a touch phone of a given size."""
    shutil.copytree(ROOT / "games" / "pukin-reki", site.games / "pukin-reki")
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
        page.cdp = ctx.new_cdp_session(page)
        pages.append(page)
        return page

    yield start
    errors = [e for p in pages for e in p.errors]
    for ctx in contexts:
        ctx.close()
    assert errors == []


def drag(page, a, b):
    def send(kind, *at):
        page.cdp.send("Input.dispatchTouchEvent", {"type": kind, "touchPoints": [{"x": p[0], "y": p[1]} for p in at]})
    send("touchStart", a)
    send("touchMove", ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2))
    send("touchMove", b)
    send("touchEnd")


def finger(page, i):
    """The middle of the present's first square, where the finger takes hold."""
    return page.evaluate("""i => { const b = kuva.getBoundingClientRect(), at = Peli.spot(i), S = Peli.state,
      q = Peli.puzzle.pieces[i].ways[S.ways[i]][0]; return [b.left + at.x + (q[0] + .5) * at.c, b.top + at.y + (q[1] + .5) * at.c]; }""", i)


def place(page, i, to, off=(0, 0)):
    """Turn present i with taps and drag it to its place, `off` squares beside it."""
    for _ in range(4):
        if page.evaluate("i => Peli.state.ways[i]", i) == to["r"]:
            break
        page.touchscreen.tap(*finger(page, i))
    end = page.evaluate("""([i, to, off]) => { const b = kuva.getBoundingClientRect(), G = Peli.layout, q = Peli.puzzle.pieces[i].ways[to.r][0];
      return [b.left + G.x + (to.x + off[0] + q[0] + .5) * G.c, b.top + G.y + (to.y + off[1] + q[1] + .5 + 1.1) * G.c]; }""", [i, to, off])
    drag(page, finger(page, i), end)


def play(page, answer, skip=()):
    for i, to in enumerate(answer):
        if i not in skip:
            place(page, i, to)


def answer(page):
    return page.evaluate("Peli.puzzle.answer")


@pytest.mark.parametrize("size", SIZES)
@pytest.mark.parametrize("part", range(5))
def test_every_level_is_played_through_by_touch_on_every_screen(game, size, part):
    page = game(size)
    for level in range(part * 6, part * 6 + 6):
        page.tap(f"[data-taso='{level}']")
        play(page, answer(page))
        assert page.evaluate("Peli.state.over") is True, level
        page.tap("#valikkoon")
    assert page.evaluate("Object.values(Peli.save.done)") == [2] * 6
    assert page.locator(".tasot .puhdas").count() == 6


def test_levels_are_solvable_and_every_chapter_is_harder_than_the_one_before(game):
    page = game()
    got = page.evaluate("""TASOT.map(p => p.levels.map(v => { const L = Logiikka.level(v.rows, v.kinds), r = Logiikka.solve(L, null, 1e9, 1e9);
      return { ok: Logiikka.done(L, L.answer), answers: r.answers, work: Math.round(r.steps / r.answers), told: v.work }; }))""")
    assert [len(p) for p in got] == [6] * 5
    for part in got:
        assert all(v["ok"] and 1 <= v["answers"] <= 6 and abs(v["work"] - v["told"]) <= 1 for v in part)
        assert [v["work"] for v in part] == sorted(v["work"] for v in part)
    middle = [(p[2]["work"] + p[3]["work"]) / 2 for p in got]
    assert all(b > a * 1.5 for a, b in zip(middle, middle[1:]))


@pytest.mark.parametrize("size", SIZES)
@pytest.mark.parametrize("wide", [False, True])
def test_every_screen_fits_without_scrolling(game, size, wide):
    page = game(size)
    if wide:  # a phone whose letters are wider than this machine's
        page.add_style_tag(content="body, button { letter-spacing: .09em; }")
    fits = """sel => [...document.querySelectorAll(sel)].every(e => { const b = e.getBoundingClientRect();
      return b.left >= 0 && b.top >= 0 && b.right <= innerWidth + .5 && b.bottom <= innerHeight + .5 && e.scrollWidth <= e.clientWidth + 1; })"""
    assert page.evaluate(fits, "#valikko button, h1, #selitys, #luvut h2")
    assert page.evaluate("Math.min(...[...document.querySelectorAll('.tasot button')].map(b => b.getBoundingClientRect().width))") >= 44
    for level in range(30):
        page.tap(f"[data-taso='{level}']")
        assert page.evaluate(fits, "#alas button, #viesti, #ylos")
        # The rules stay inside their two lines, and every present is on the screen, apart from the others.
        assert page.evaluate("viesti.firstChild.getBoundingClientRect().height <= viesti.getBoundingClientRect().height")
        boxes = page.evaluate("Peli.puzzle.pieces.map((_, i) => { const b = document.getElementById('p' + i).getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom]; })")
        assert all(b[0] >= 0 and b[1] >= 0 and b[2] <= size[0] and b[3] <= size[1] for b in boxes), level
        for k, a in enumerate(boxes):
            assert all(min(a[2], b[2]) - max(a[0], b[0]) < 3 or min(a[3], b[3]) - max(a[1], b[1]) < 3 for b in boxes[k + 1:]), level
        page.tap("#valikkoon")


def test_there_are_no_questions_in_the_game(game):
    page = game()
    seen = [page.inner_text("body")]
    page.tap("[data-taso='28']")
    seen.append(page.inner_text("body"))
    play(page, answer(page))
    page.wait_for_selector("#loppu:not([hidden])")
    seen.append(page.inner_text("#loppu"))
    assert "Aivan ilman vihjeitä!" in seen[-1]
    assert not any("?" in t or "Jutelkaa" in t for t in seen)
    page.tap("#seuraava")
    assert page.evaluate("Peli.state.level") == 29 and not page.is_visible("#loppu")


def test_another_right_answer_counts_too(game):
    page = game()
    page.tap("[data-taso='0']")
    other = page.evaluate("""() => { const L = Peli.puzzle, a = L.answer;
      for (let i = 0; i < a.length; i++) for (let r = 0; r < L.pieces[i].ways.length; r++) for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) {
        const at = a.map(() => null); at[i] = { r, x, y };
        if (r === a[i].r && x === a[i].x && y === a[i].y || !Logiikka.board(L, at)) continue;
        const f = Logiikka.solve(L, at, 1, 1e6).first; if (f) return f;
      } }""")
    assert other and other != answer(page)
    play(page, other)
    assert page.evaluate("Peli.state.over") is True


@pytest.mark.parametrize("rule, level, text", [("lasi", 6, "Lasin päällä"), ("raskas", 12, "Painavan paketin"), ("koira", 18, "Koira ei saa")])
def test_a_full_sleigh_that_breaks_a_rule_is_not_finished_and_says_why(game, rule, level, text):
    page = game()
    page.tap(f"[data-taso='{level}']")
    # A full sleigh that breaks this one rule only, found with the other rules kept.
    wrong = page.evaluate("""rule => { const v = Peli.LEVELS[Peli.state.level], L = Peli.puzzle, kinds = {};
      for (const k in v.kinds) if (v.kinds[k] !== rule) kinds[k] = v.kinds[k];
      const E = Logiikka.level(v.rows, kinds);
      for (let i = 0; i < L.pieces.length; i++) for (let r = 0; r < L.pieces[i].ways.length; r++) for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) {
        const at = L.pieces.map(() => null); at[i] = { r, x, y };
        if (!Logiikka.board(E, at)) continue;
        const f = Logiikka.solve(E, at, 1, 1e5).first;
        if (f && Logiikka.broken(L, f).length) return f;
      } }""", rule)
    assert wrong
    play(page, wrong)
    assert page.evaluate("Peli.state.at.every(Boolean)") and not page.evaluate("Peli.state.over")
    assert text in page.inner_text("#viesti") and "virhe" in page.get_attribute("#viesti", "class")


def test_a_drop_beside_the_place_lands_and_one_that_does_not_fit_goes_back(game):
    page = game()
    page.tap("[data-taso='0']")
    a = answer(page)
    place(page, 0, a[0], (0.45, -0.45))
    assert page.evaluate("Peli.state.at[0]") == a[0]
    # On top of the first one: back to the tray, the first one stays.
    place(page, 1, {**a[1], "x": a[0]["x"], "y": a[0]["y"]})
    assert page.evaluate("[Peli.state.at[0], Peli.state.at[1]]") == [a[0], None]
    assert "ei mahdu" in page.inner_text("#viesti")
    # Onto the snow takes it out, and so does a tap.
    drag(page, finger(page, 0), page.evaluate("[Peli.layout.tray.x + 60, kuva.getBoundingClientRect().top + Peli.layout.tray.y + 120]"))
    assert page.evaluate("Peli.state.at[0]") is None
    place(page, 0, a[0])
    page.touchscreen.tap(*finger(page, 0))
    assert page.evaluate("Peli.state.at[0]") is None
    # A finger that goes out and comes back is a drag, not a turn.
    way, at = page.evaluate("Peli.state.ways[0]"), finger(page, 0)
    for kind, x in (("touchStart", 0), ("touchMove", 60), ("touchMove", 0)):
        page.cdp.send("Input.dispatchTouchEvent", {"type": kind, "touchPoints": [{"x": at[0] + x, "y": at[1]}]})
    page.cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
    assert page.evaluate("Peli.state.ways[0]") == way


@pytest.mark.parametrize("level", [0, 11, 17, 23, 29])
def test_hints_alone_fill_the_sleigh_and_leave_a_plain_tick(game, level):
    page = game()
    page.tap(f"[data-taso='{level}']")
    n = page.evaluate("Peli.puzzle.pieces.length")
    for _ in range(n):
        page.tap("#vihje")
    page.wait_for_selector("#loppu:not([hidden])")
    assert page.inner_text("#tulos") == f"Vihjeitä: {n}"
    page.tap("#lopusta")
    assert "tehty" in page.get_attribute(f"[data-taso='{level}']", "class")


@pytest.mark.parametrize("level", [0, 17, 29])
def test_a_hint_on_a_dead_end_takes_back_the_latest_presents(game, level):
    page = game()
    page.tap(f"[data-taso='{level}']")
    # One right present, then one that fits but leaves the sleigh impossible to fill.
    first, i, wrong = page.evaluate("""() => { const L = Peli.puzzle, a = L.answer;
      for (let i = 1; i < a.length; i++) for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) {
        const at = a.map(() => null); at[0] = a[0]; at[i] = { r: a[i].r, x, y };
        if (Logiikka.board(L, at) && !Logiikka.solve(L, at, 1, 1e7).first) return [a[0], i, at[i]];
      } }""")
    place(page, 0, first)
    place(page, i, wrong)
    assert page.evaluate("i => Peli.state.at[i]", i) == wrong
    page.tap("#vihje")
    assert "ei täyty" in page.inner_text("#viesti")
    assert page.evaluate("Peli.state.order") == [0]
    page.tap("#vihje")
    assert page.evaluate("Peli.state.order.length") == 2
    assert page.evaluate("!!Logiikka.solve(Peli.puzzle, Peli.state.at, 1, 1e7).first")


def test_a_button_works_at_once_after_a_drag_and_only_once(game):
    page = game()
    for level in range(12):
        page.tap(f"[data-taso='{level}']")
        place(page, 0, answer(page)[0])
        page.tap("#valikkoon")
        # The menu is there, and the same tap did not start the level that came under the finger.
        page.wait_for_timeout(60)
        assert page.is_visible("#valikko") and page.evaluate("Peli.state") is None
    page.evaluate("document.querySelector(\"[data-taso='3']\").click()")
    page.wait_for_timeout(600)
    page.evaluate("document.querySelector('#valikkoon').click()")
    assert page.is_visible("#valikko")


def test_a_reload_and_a_turn_of_the_phone_keep_the_round(game):
    page = game()
    page.tap("[data-taso='24']")
    a = answer(page)
    play(page, a, skip=(7, 8))
    before = page.evaluate("JSON.stringify(Peli.state)")
    page.reload()
    page.wait_for_function("window.Peli && Peli.state")
    assert page.evaluate("JSON.stringify(Peli.state)") == before
    turn(page, {"width": 740, "height": 360})
    page.wait_for_function("Peli.layout.w > Peli.layout.h")
    assert page.evaluate("JSON.stringify(Peli.state)") == before
    place(page, 7, a[7])
    place(page, 8, a[8])
    assert page.evaluate("Peli.state.over") is True


@pytest.mark.parametrize("bad", ["{", "null", "7", '{"level":0}', '{"level":99,"ways":[],"at":[],"order":[],"hints":0}',
                                 '{"level":0,"ways":[0,0,0,0,0,0],"at":[{"r":0,"x":9,"y":9},null,null,null,null,null],"order":[0],"hints":0}'])
def test_a_broken_save_opens_the_menu_and_the_game_plays(game, bad):
    page = game(store={ROUND: bad, SAVE: bad})
    page.tap("[data-taso='0']")
    play(page, answer(page))
    assert page.evaluate("Peli.state.over") is True


def test_a_still_picture_changes_nothing_on_the_page(game):
    page = game()
    page.tap("[data-taso='29']")
    page.wait_for_timeout(300)
    page.evaluate("window.n = 0; new MutationObserver(m => n += m.length).observe(document.querySelector('#peli'), { subtree: true, childList: true, attributes: true })")
    page.wait_for_timeout(1000)
    assert page.evaluate("n") == 0
