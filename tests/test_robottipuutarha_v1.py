"""Robottipuutarha v1 (#829). R1-R11 are the cases of the issue's "Acceptance v1" comment."""

import json
import shutil

import pytest

from conftest import ROOT, Site, turn

URL = "games/robottipuutarha/v1/"
SAVE = "ai-pelit:robottipuutarha:tallenne"
SIZES = [(360, 640), (360, 740), (390, 844), (740, 360)]


@pytest.fixture(scope="module")
def built(tmp_path_factory):
    """The site with this one game, built once: no test here changes a file."""
    site = Site(tmp_path_factory.mktemp("site"))
    shutil.copytree(ROOT / "games" / "robottipuutarha", site.games / "robottipuutarha")
    site.build()
    yield site
    site.close()


@pytest.fixture
def game(built, browser):
    contexts, pages = [], []

    def start(size=(360, 740), store=None):
        ctx = browser.new_context(viewport={"width": size[0], "height": size[1]}, has_touch=True, is_mobile=True)
        contexts.append(ctx)
        page = ctx.new_page()
        page.set_default_timeout(10000)
        page.errors = []
        page.on("pageerror", lambda e: page.errors.append(str(e)))
        page.goto(built.url + URL)
        if store:
            page.evaluate("s => Object.entries(s).forEach(([k, v]) => localStorage.setItem(k, v))", store)
        load(page)
        pages.append(page)
        return page

    yield start
    errors = [e for p in pages for e in p.errors]
    for ctx in contexts:
        ctx.close()
    assert errors == []


def load(page):
    page.reload()
    page.wait_for_function("typeof Peli !== 'undefined'")
    page.evaluate("Peli.auto = false")


def save(grade=9, stars=None, programs=None, seen=True):
    return {SAVE: json.dumps({"luokka": grade, "tahdet": stars or {}, "ohj": programs or {}, "esim": {str(a): 1 for a in range(7)} if seen else {}})}


def saved(page):
    return json.loads(page.evaluate("k => localStorage.getItem(k)", SAVE))


def program(page):
    return page.evaluate("Kieli.kirjoita(Muokkain.ohjelma)")


def add(page, blocks):
    for b in blocks:
        page.tap(f"[data-lisaa='{b}']")


def run(page):
    """Presses Aja and lets the whole run go by."""
    page.tap("#aja")
    finish(page)


def finish(page):
    page.evaluate("for (let i = 0; Peli.ajo && i < 20000; i++) Peli.step(.05)")
    assert page.evaluate("Peli.ajo") is None


def open_puzzle(page, area, n):
    page.evaluate("([a, n]) => Peli.avaa(a - 1, n - 1)", [area, n])


# --- R1: the grade ---

@pytest.mark.parametrize("grade,area", [(1, 1), (2, 1), (3, 3), (4, 3), (5, 5), (6, 5), (7, 6), (8, 6), (9, 6)])
def test_the_grade_opens_its_area_and_every_easier_one(game, grade, area):
    page = game()
    assert page.locator("[data-luokka]").count() == 9
    page.tap(f"[data-luokka='{grade}']")
    assert page.locator("[data-alue].nyt").get_attribute("data-alue") == str(area - 1)
    assert page.evaluate("Tasot.ALUEET.map((_, a) => Peli.alueAuki(a))") == [a < area for a in range(7)]
    assert saved(page)["luokka"] == grade


def test_changing_the_grade_keeps_the_stars(game):
    page = game(store=save(9, {"1.1": 3, "6.1": 2}))
    page.tap("#vaihda")
    page.tap("[data-luokka='1']")
    assert saved(page)["tahdet"] == {"1.1": 3, "6.1": 2}
    assert page.evaluate("Peli.alueAuki(5)")


# --- R2-R5: the puzzles themselves, run by the game's own runner ---

def test_every_puzzle_can_be_solved_and_teaches_its_idea(game):
    page = game()
    bad = page.evaluate("""() => { const bad = [];
      Tasot.ALUEET.forEach((A, a) => {
        if (!Kieli.aja(Kieli.lue(A.esim.r), A.esim.g).ok) bad.push(a + 1 + ' example');
        A.tasot.forEach((t, i) => { const id = a + 1 + '.' + (i + 1), p = Kieli.lue(t.r);
          const all = (q) => t.g.every((g) => Kieli.aja(q, g).ok);
          if (Kieli.kirjoita(p) !== t.r) bad.push(id + ' text form');
          if (t.l === 'e') { t.g.forEach((g) => { if (Kieli.aja(p, g).virhe) bad.push(id + ' stops early'); }); return; }
          if (!all(p)) bad.push(id + ' answer');
          if (t.l === 'v' && all(Kieli.lue(t.a))) bad.push(id + ' is not broken');
          const blocks = new Set(A.palat + (t.omat > 1 ? 'B' : ''));
          (function look(l) { l.forEach((b) => { if (!blocks.has(b.c)) bad.push(id + ' block ' + b.c); if (b.q && !(t.q || A.q).includes(b.q)) bad.push(id + ' condition ' + b.q); look(b.b || []); look(b.e || []); }); })([...p.m, ...p.A, ...p.B]);
          if (t.g.length > 1) { // the plain steps of the first garden must not do for all of them
            const steps = Kieli.aja(p, t.g[0]).jalki.filter((s) => 'e<>pw'.includes(s.t)).map((s) => s.t).join('');
            if (all(Kieli.lue(steps))) bad.push(id + ' plain list');
          }
        }); });
      return bad; }""")
    assert bad == []
    assert page.evaluate("Tasot.ALUEET.map((A) => A.tasot.length)") == [8, 8, 7, 7, 7, 7, 7]


def predict_ids():
    return [(1, 5), (2, 4), (3, 3)]


def tap_square(page, r, k):
    page.touchscreen.tap(*page.evaluate("([r, k]) => Piirto.kohta(r, k)", [r, k]))


@pytest.mark.parametrize("area,n", predict_ids())
def test_a_wrong_prediction_shows_the_run_and_the_right_one_wins(game, area, n):
    page = game(store=save())
    open_puzzle(page, area, n)
    end = page.evaluate("(() => { const d = Peli.taso.def, e = Kieli.aja(Kieli.lue(d.r), d.g[0]); return [e.r, e.k]; })()")
    wrong = page.evaluate("e => { const g = Peli.nakyma.g, i = g.s.findIndex((c, j) => !c.este && j !== e[0] * g.w + e[1]); return [Math.floor(i / g.w), i % g.w]; }", end)
    tap_square(page, *wrong)
    assert page.evaluate("!!Peli.ajo")
    finish(page)
    assert "muualle" in page.inner_text("#kaista")
    assert saved(page)["tahdet"] == {}
    tap_square(page, *end)
    finish(page)
    assert page.locator("#kortti").is_visible()
    assert saved(page)["tahdet"] == {f"{area}.{n}": 2}


def test_every_predict_puzzle_is_covered(game):
    page = game()
    found = page.evaluate("Tasot.ALUEET.flatMap((A, a) => A.tasot.flatMap((t, i) => t.l === 'e' ? [[a + 1, i + 1]] : []))")
    assert set(predict_ids()) <= {tuple(f) for f in found}
    # The rest are driven here in one page: the right square wins with three stars.
    page.evaluate("Peli.tallenne.luokka = 9")
    for a, i in found:
        open_puzzle(page, a, i)
        tap_square(page, *page.evaluate("(() => { const d = Peli.taso.def, e = Kieli.aja(Kieli.lue(d.r), d.g[0]); return [e.r, e.k]; })()"))
        finish(page)
        assert saved(page)["tahdet"][f"{a}.{i}"] == 3


def test_a_bug_hunt_is_repaired_by_touch(game):
    page = game(store=save(1))
    open_puzzle(page, 1, 6)
    run(page)
    assert "este" in page.inner_text("#kaista")
    page.tap("[data-pala='m.2']")
    page.tap("[data-teko='poista']")
    add(page, "<")
    assert program(page) == "ee<ee"
    run(page)
    assert "toimii" in page.inner_text("#kortti")
    assert saved(page)["tahdet"] == {"1.6": 3}


# --- R6: what goes wrong ---

@pytest.mark.parametrize("area,n,text,says,where", [
    (1, 1, "eeee", "este", "m.3"),
    (1, 1, "p", "poimittavaa", "m.0"),
    (1, 1, "w", "kuivaa kasvia", "m.0"),
    (1, 1, "ee", "ei ole lipulla", None),
    (1, 2, "ee", "yksi porkkana", None),
    (5, 1, "@M(<)", "ei lopu koskaan", "m.0"),
    (5, 1, "@M()", "ei lopu koskaan", "m.0"),
])
def test_a_failing_program_says_why_and_stays(game, area, n, text, says, where):
    page = game(store=save(programs={f"{area}.{n}": text}))
    open_puzzle(page, area, n)
    run(page)
    assert says in page.inner_text("#kaista")
    assert program(page) == text and saved(page)["ohj"][f"{area}.{n}"] == text
    assert saved(page)["tahdet"] == {}
    marked = page.evaluate("[...document.querySelectorAll('.virhe')].map((n) => n.dataset.pala)")
    if where and "lopu" not in says:
        assert marked == [where]
    add(page, "e")  # still open for editing
    assert program(page) != text


def test_an_empty_program_does_not_run(game):
    page = game(store=save())
    open_puzzle(page, 1, 1)
    page.tap("#aja")
    assert page.evaluate("Peli.ajo") is None
    assert "tyhjä" in page.inner_text("#kaista")


# --- R7: editing ---

def test_blocks_go_inside_repeats_and_conditions_by_touch(game):
    page = game(store=save())
    open_puzzle(page, 5, 7)
    add(page, "@e?p")
    assert program(page).endswith("(e?P(p)())")
    page.tap("[data-lista='m.0.b.1.e']")
    add(page, "<")
    assert program(page).endswith("(e?P(p)(<))")
    page.tap("[data-lista='m'] > .loppu")  # the cursor is inside: this takes it after the repeat
    add(page, "w")
    assert program(page).endswith("(e?P(p)(<))w")
    page.tap("#kumoa")
    page.tap("[data-pala='m.0']")
    page.tap("[data-teko='ehto']")
    page.tap("[data-ehto='M']")
    assert program(page) == "@M(e?P(p)(<))"
    add(page, "w")
    assert program(page) == "@M(e?P(p)(<))w"
    page.tap("#kumoa")
    page.tap("#kumoa")
    page.tap("#alkuun")
    assert program(page) == ""
    page.tap("#kumoa")
    assert "e?P(p)(<)" in program(page)


def test_a_block_moves_into_a_repeat_and_out_of_it(game):
    page = game(store=save(programs={"4.1": "e3(p)?P()(w)e"}))
    open_puzzle(page, 4, 1)
    page.tap("[data-pala='m.0']")
    seen = []
    for _ in range(7):
        page.tap("[data-teko='oikea']")
        seen.append(program(page))
    assert seen == ["3(ep)?P()(w)e", "3(pe)?P()(w)e", "3(p)e?P()(w)e", "3(p)?P(e)(w)e", "3(p)?P()(ew)e", "3(p)?P()(we)e", "3(p)?P()(w)ee"]
    page.tap("[data-teko='oikea']")
    page.tap("[data-teko='oikea']")  # already last: nothing happens
    assert program(page) == seen[-1]
    page.tap("[data-pala='m.2']")
    back = []
    for _ in range(7):
        page.tap("[data-teko='vasen']")
        back.append(program(page))
    assert back == seen[-2::-1] + ["e3(p)?P()(w)e"]


def test_numbers_change_and_an_own_command_cannot_call_itself(game):
    page = game(store=save())
    open_puzzle(page, 3, 6)
    add(page, "n")
    page.tap("[data-teko='enemman']")
    page.tap("[data-teko='vahemman']")
    page.tap("[data-teko='vahemman']")
    page.tap("[data-teko='vahemman']")  # 2 is the least
    assert program(page) == "2()"
    page.tap("[data-lista='A']")
    add(page, "eAB")
    assert program(page) == "2()|A=e"
    assert "itseään" in page.inner_text("#kaista")
    page.tap("[data-lista='B']")
    add(page, "AB")
    assert program(page) == "2()|A=e|B=A"


def test_the_program_has_a_longest_length(game):
    page = game(store=save(programs={"1.1": "<" * 60}))
    open_puzzle(page, 1, 1)
    add(page, "e")
    assert program(page) == "<" * 60
    assert "täynnä" in page.inner_text("#kaista")


# --- R8: saves ---

def test_a_reload_keeps_the_program(game):
    page = game(store=save(3, {"1.1": 2}))
    page.tap("[data-alue='0']")
    page.tap("[data-taso='1']")
    add(page, "ee")
    load(page)
    page.tap("[data-alue='0']")
    page.tap("[data-taso='1']")
    assert program(page) == "ee"
    add(page, "p")
    run(page)
    assert saved(page)["tahdet"] == {"1.1": 2, "1.2": 3}


@pytest.mark.parametrize("text", ["{", "null", "[]", "7", '{"luokka":99,"tahdet":[1],"ohj":"x"}',
                                  '{"luokka":1,"tahdet":{"1.1":"x","1.2":9},"ohj":{"1.1":"((","1.2":5}}'])
def test_a_broken_save_starts_clean_and_leaves_other_keys(game, text):
    page = game(store={SAVE: text, "ai-pelit:muu:x": "oma"})
    if page.locator("#luokat").is_visible():
        page.tap("[data-luokka='1']")
    open_puzzle(page, 1, 1)
    assert program(page) == ""
    add(page, "eee")
    run(page)
    assert saved(page)["tahdet"] == {"1.1": 3}
    assert page.evaluate("localStorage.getItem('ai-pelit:muu:x')") == "oma"


# --- R9: stars and the way on ---

@pytest.mark.parametrize("text,stars", [("6(e)", 3), ("3(ee)", 2), ("3(e)3(e)", 2), ("3(e)eee", 1), ("eeeeee", 1)])
def test_the_shorter_the_program_the_more_stars(game, text, stars):
    page = game(store=save(3, programs={"2.1": text}))
    open_puzzle(page, 2, 1)
    run(page)
    assert saved(page)["tahdet"]["2.1"] == stars
    assert page.evaluate("Peli.auki(1, 1)") and not page.evaluate("Peli.auki(1, 2)")


def test_a_longer_answer_later_takes_no_star_away(game):
    page = game(store=save(3, {"2.1": 3}, {"2.1": "eeeeee"}))
    open_puzzle(page, 2, 1)
    run(page)
    assert saved(page)["tahdet"]["2.1"] == 3


def test_five_solved_puzzles_open_the_next_area(game):
    page = game(store=save(1, {f"1.{i}": 1 for i in range(1, 5)}, {"1.5": ""}))
    assert not page.evaluate("Peli.alueAuki(1)")
    page.tap("[data-alue='1']")
    assert "5" in page.inner_text("#alue") and page.locator("#esimerkki").count() == 0
    page.evaluate("Peli.tallenne.tahdet['1.5'] = 1; Peli.kartta(1)")
    assert page.locator("#esimerkki").count() == 1


def test_the_first_visit_to_an_area_shows_the_example_and_then_the_puzzle(game):
    page = game()
    page.tap("[data-luokka='1']")
    page.tap("[data-taso='0']")
    assert page.inner_text("#otsikko") == "Esimerkki"
    run(page)
    page.tap("[data-kortti='kokeile']")
    assert page.inner_text("#otsikko") == "1.1"
    add(page, "eee")
    run(page)
    page.tap("[data-kortti='seuraava']")
    assert page.inner_text("#otsikko") == "1.2"
    load(page)
    page.tap("[data-taso='0']")
    assert page.inner_text("#otsikko") == "1.1"


def test_several_gardens_are_run_one_after_another(game):
    page = game(store=save(programs={"4.1": "5(e?P(p)())"}))
    open_puzzle(page, 4, 1)
    run(page)
    assert "joka puutarhassa" in page.inner_text("#kortti")
    page.evaluate("Peli.tallenne.ohj['4.1'] = 'epepeepe'; Peli.avaa(3, 0)")
    run(page)  # the plain list does the first garden only
    assert "Puutarha 2" in page.inner_text("#kaista")


# --- R10: the Python view is the program that runs ---

def in_python(code, garden):
    """Runs the shown code in real Python against a garden and gives the steps the robot took."""
    steps, cells = [], [dict(c) for c in garden["s"]]
    at = {"r": garden["r"], "k": garden["k"], "d": garden["d"]}
    step = [(-1, 0), (0, 1), (1, 0), (0, -1)]
    cell = lambda: cells[at["r"] * garden["w"] + at["k"]]

    def ahead():
        r, k = at["r"] + step[at["d"]][0], at["k"] + step[at["d"]][1]
        return None if not (0 <= r < garden["h"] and 0 <= k < garden["w"]) or cells[r * garden["w"] + k].get("este") else (r, k)

    def eteen():
        at["r"], at["k"] = ahead()
        steps.append("e")

    def turned(d, name):
        def go():
            at["d"] = (at["d"] + d) % 4
            steps.append(name)
        return go

    def poimi():
        assert cell()["p"] > 0
        cell()["p"] -= 1
        steps.append("p")

    def kastele():
        assert cell()["kuiva"]
        cell()["kuiva"] = 0
        steps.append("w")

    exec(code, {"eteen": eteen, "vasemmalle": turned(-1, "<"), "oikealle": turned(1, ">"), "poimi": poimi, "kastele": kastele,
                "porkkana_tassa": lambda: bool(cell().get("p")), "kuiva_kasvi_tassa": lambda: bool(cell().get("kuiva")),
                "este_edessa": lambda: ahead() is None, "lipulla": lambda: bool(cell().get("lippu"))})
    return "".join(steps)


def test_the_python_view_does_the_same_as_the_robot(game):
    page = game()
    rows = page.evaluate("""() => Tasot.ALUEET.flatMap((A, a) => A.tasot.flatMap((t, i) => t.g.map((g) => { const p = Kieli.lue(t.r);
      return { id: a + 1 + '.' + (i + 1), code: Kieli.python(p), g: Kieli.puutarha(g), steps: Kieli.aja(p, g).jalki.filter((s) => 'e<>pw'.includes(s.t)).map((s) => s.t).join('') }; })))""")
    assert len(rows) > 51
    for row in rows:
        assert in_python(row["code"], row["g"]) == row["steps"], row["id"]


@pytest.mark.parametrize("text,uses", [("2(A>A<)|A=3(ep)", False), ("A|A=4(e)", False), ("A|A==3", True), ("A|A=+1", True), ("x(e)", True), ("=2", True)])
def test_x_is_shown_only_when_the_program_uses_it(game, text, uses):
    page = game(store=save(programs={"3.7": text}))
    open_puzzle(page, 3, 7)
    assert page.evaluate("Peli.nakyma.x") == (0 if uses else None)
    assert ("x = 0" in page.evaluate("Kieli.python(Muokkain.ohjelma)").split("\n")) == uses


def test_the_python_card_shows_the_open_program(game):
    page = game(store=save(programs={"2.1": "6(e)"}))
    open_puzzle(page, 2, 1)
    page.tap("#python")
    assert page.inner_text("#kortinsisus pre").strip() == "for kerta in range(6):\n    eteen()"
    page.tap("[data-kortti='kiinni']")
    assert program(page) == "6(e)"


# --- R11: the phone ---

def off_screen(page):
    """The visible buttons that are cut by the screen or lie on each other or under the back chip."""
    return page.evaluate("""() => { const W = innerWidth, H = innerHeight, bad = [];
      const chip = [...document.body.children].map((n) => [n, n.shadowRoot && n.shadowRoot.querySelector('a, button')]);
      const own = [...document.querySelectorAll('.ruutu button, #kortti button, canvas')].filter((b) => b.offsetWidth && !b.closest('#ohjelma'));
      own.forEach((b) => { const r = b.getBoundingClientRect(), name = b.id || b.textContent;
        if (r.left < -.5 || r.top < -.5 || r.right > W + .5 || r.bottom > H + .5) bad.push('off ' + name);
        if (b.tagName === 'BUTTON' && document.getElementById('kortti').hidden && !b.disabled) {
          const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
          if (!b.contains(top)) bad.push('covered ' + name); } });
      if (document.documentElement.scrollWidth > W) bad.push('wide page');
      return bad; }""")


@pytest.mark.parametrize("size", SIZES)
def test_every_screen_fits(game, size):
    page = game(size)
    assert off_screen(page) == []
    page.tap("[data-luokka='9']")
    assert off_screen(page) == []
    for area, n in [(1, 1), (2, 7), (3, 6), (4, 1), (5, 7), (6, 7), (7, 7)]:
        open_puzzle(page, area, n)
        assert off_screen(page) == [], (area, n)
        box = page.evaluate("(() => { const a = document.getElementById('ohjelma').getBoundingClientRect(), b = document.getElementById('puutarha').getBoundingClientRect(); return [a.height, b.height]; })()")
        assert box[0] >= 150 and box[1] >= 120, (area, n, box)
        add(page, "n" if area > 1 else "e")
        assert off_screen(page) == [], (area, n)


def test_turning_the_phone_keeps_the_program_and_the_run(game):
    page = game(store=save())
    open_puzzle(page, 2, 1)
    add(page, "ne")
    turn(page, {"width": 740, "height": 360})
    assert program(page) == "3(e)"
    assert off_screen(page) == []
    page.tap("#aja")
    page.evaluate("for (let i = 0; i < 20; i++) Peli.step(.05)")
    turn(page, {"width": 360, "height": 740})
    assert page.evaluate("!!Peli.ajo")
    finish(page)
    assert "lipulla" in page.inner_text("#kaista")


def test_nothing_is_drawn_while_the_game_waits(game):
    page = game(store=save())
    page.evaluate("Peli.auto = true")
    open_puzzle(page, 2, 1)
    add(page, "ne")
    page.wait_for_timeout(200)
    page.evaluate("""() => { window.n = 0; const c = Piirto.canvas.getContext('2d'), f = c.clearRect;
      c.clearRect = function (...a) { window.n++; return f.apply(this, a); }; }""")
    page.wait_for_timeout(400)
    assert page.evaluate("n") == 0
    page.tap("#aja")  # and the real clock runs the program to its end
    page.wait_for_function("!Peli.ajo && Peli.viesti", timeout=15000)
    assert page.evaluate("n") > 10
    page.evaluate("n = 0")
    page.wait_for_timeout(300)
    assert page.evaluate("n") == 0
