"""Molekyylit v1 (#836): everyday events seen as molecules, for a ten-year-old.

Case numbers (M1...) are the acceptance cases on the issue. The scenes move by chance, so a test
seeds it, sets the knob as a finger would and runs the page's own step()."""
import shutil

import pytest

from conftest import ROOT, turn

URL = "games/molekyylit/v1/"
TOPICS = ["jaa", "haihtuu", "kiehuu", "tiivistyy", "palaa", "suola"]
SIZES = [(360, 640), (360, 740), (390, 844), (740, 360)]
SEEDED = """(() => { let s = 7; Math.random = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; })();
Element.prototype.requestFullscreen = () => Promise.resolve();"""


@pytest.fixture
def game(site, context):
    if not (site.games / "molekyylit").exists():
        shutil.copytree(ROOT / "games" / "molekyylit", site.games / "molekyylit")
        site.build()
    page = context.new_page()
    page.set_viewport_size({"width": 360, "height": 740})
    page.add_init_script(SEEDED)
    page.errors = []
    page.on("pageerror", lambda e: page.errors.append(str(e)))
    page.goto(site.url + URL)
    yield page
    assert page.errors == []


def pick(page, topic):
    page.locator(f"#kortit [data-id={topic}]").tap()
    assert page.locator("#nakyma").is_visible()


def knob(page, value):
    page.locator("#saadin").fill(str(value))


def run(page, seconds):
    page.evaluate("s => { for (let i = 0; i < s * 60; i++) step(1 / 60); show(); }", seconds)


def states(page, s):
    return page.evaluate("s => count(S, s)", s)


def text(page):
    return page.locator("#teksti").inner_text()


def test_menu_offers_what_was_asked(game):  # M1
    names = game.locator("#kortit b").all_inner_texts()
    assert len(names) == 6
    assert {"Jäätyminen", "Haihtuminen", "Palaminen"} <= set(names)
    for topic in TOPICS:
        pick(game, topic)
        assert text(game)
        game.locator("#listaan").tap()
        assert game.locator("#valikko").is_visible()


def test_water_freezes_into_a_taller_open_pattern_and_melts(game):  # M2
    pick(game, "jaa")
    run(game, 1)
    water = game.evaluate("surface(S)")
    knob(game, -15)
    run(game, 14)
    assert states(game, "i") == 80 and "Jäätä" in text(game)
    assert game.evaluate("surface(S)") < water - 10          # y grows down: the ice stands higher
    # Each sits at its own place, with at most three neighbours: an open pattern.
    assert game.evaluate("S.sites.every(s => s.m && s.near.length <= 3 && Math.hypot(s.m.x - s.x, s.m.y - s.y) < 12)")
    knob(game, 0)
    run(game, 5)
    assert states(game, "i") == 80
    knob(game, 20)
    run(game, 12)
    assert states(game, "l") == 80 and states(game, "i") == 0


def test_colder_moves_slower(game):  # M2
    pick(game, "jaa")
    speeds = []
    for t in (20, -20):
        knob(game, t)
        run(game, 15)
        speeds.append(game.evaluate("""() => { let v = 0; for (let i = 0; i < 60; i++) { step(1 / 60);
          v += S.mols.reduce((s, m) => s + Math.hypot(m.vx, m.vy), 0) / S.mols.length; } return v / 60; }"""))
    assert speeds[1] < speeds[0] / 2


def test_warm_water_evaporates_faster_and_from_the_surface(game):  # M3
    gone = []
    for t in (10, 85):
        if t == 85:
            game.locator("#listaan").tap()
        pick(game, "haihtuu")
        knob(game, t)
        assert game.evaluate("""() => { const real = freed; let ok = true;
          freed = (m, d) => { ok = ok && onSurface(S, m); return real(m, d); };
          for (let i = 0; i < 600; i++) step(1 / 60); freed = real; return ok; }""")
        gone.append(80 - states(game, "l"))
    assert gone[1] > gone[0] * 3
    level = game.evaluate("surface(S)")
    run(game, 15)
    assert game.evaluate("surface(S)") > level + 15
    run(game, 40)
    assert states(game, "l") == 0 and "tyhjä" in text(game)
    game.locator("#toiminto").tap()
    assert states(game, "l") > 75


def test_boiling_stops_at_a_hundred_with_steam_in_the_bubbles(game):  # M4
    pick(game, "kiehuu")
    knob(game, 100)
    seen = game.evaluate("""() => { let hot = 0, ok = true, n = 0, low = 0, early = false;
      for (let i = 0; i < 1500; i++) { const had = new Set(S.bubbles); step(1 / 60); hot = Math.max(hot, S.T);
        if (S.bubbles.length && S.T < 99) early = true;
        for (const b of S.bubbles) { const own = S.mols.filter(m => m.b === b);
          ok = ok && own.length === 4 && own.every(m => m.k === 'w' && Math.hypot(m.x - b.x, m.y - b.y) < b.r + 4);
          if (!had.has(b)) { n++; low += b.y > W - 60; } } }
      return { hot, ok, n, low, early, popped: S.popped }; }""")
    assert seen["hot"] == 100 and seen["ok"] and not seen["early"]
    assert seen["n"] >= 5 and seen["low"] == seen["n"] and seen["popped"] >= 4
    game.locator("#toiminto").tap()
    knob(game, 20)
    run(game, 40)
    assert game.evaluate("S.T") < 100 and not game.evaluate("S.popped")


def test_only_a_cold_glass_gets_wet(game):  # M5
    pick(game, "tiivistyy")
    run(game, 10)
    assert states(game, "l") == 0
    knob(game, 3)
    run(game, 25)
    assert states(game, "l") > 12 and game.evaluate("S.wet") > 0 and "pisaroiksi" in text(game)
    assert game.evaluate("S.mols.filter(m => m.s === 'l').every(m => m.x > W - 170)")
    knob(game, 28)
    run(game, 15)
    assert states(game, "l") == 0 and game.evaluate("S.mols.length") == 34


def test_burning_needs_a_spark_and_air_and_keeps_every_atom(game):  # M6
    pick(game, "palaa")
    run(game, 15)
    assert game.evaluate("S.burned") == 0
    game.evaluate("""() => { window.kept = true; const real = react; const tally = l => l.map(a => a.el).sort().join('');
      react = (s, c, a, b) => { const before = tally([c, a, b].flatMap(atomsOf)); real(s, c, a, b); const r = s.react.at(-1);
        kept = kept && before === tally(r.atoms) && before === tally(r.out.flatMap(atomsOf))
          && r.out.map(m => m.k).join() === 'co2,w,w' && before === 'CHHHHOOOO'; }; }""")
    game.locator("#toiminto").tap()
    run(game, 60)
    assert game.evaluate("S.burned") > 25 and game.evaluate("S.heat > LIT && kept")
    assert "Yhtään atomia ei katoa" in text(game)
    knob(game, 0)
    run(game, 30)
    burned = game.evaluate("S.burned")
    assert game.evaluate("S.heat") < 0.2 and "sammui" in text(game)
    knob(game, 100)
    run(game, 15)
    assert game.evaluate("S.burned") == burned and "kipinän" in text(game)
    game.locator("#toiminto").tap()
    run(game, 10)
    assert game.evaluate("S.burned") > burned


def test_salt_dissolves_faster_when_warm_and_nothing_is_lost(game):  # M7
    left = []
    for t in (5, 80):
        if t == 80:
            game.locator("#listaan").tap()
        pick(game, "suola")
        knob(game, t)
        run(game, 8)
        left.append(states(game, "c"))
    assert left[1] < left[0] - 4
    run(game, 20)
    assert states(game, "c") == 0 and "ei hävinnyt" in text(game)
    assert game.evaluate("['na', 'cl'].map(k => S.mols.filter(m => m.k === k).length)") == [10, 10]


@pytest.mark.parametrize("topic,value", [("jaa", 20), ("jaa", -20), ("haihtuu", 90), ("kiehuu", 100), ("tiivistyy", 0), ("suola", 90)])
def test_nothing_flies_apart_even_in_long_steps(game, topic, value):  # M8
    pick(game, topic)
    knob(game, value)
    assert game.evaluate("""() => { for (let i = 0; i < 500; i++) { step(0.05);
      for (const m of S.mols) if (!isFinite(m.x + m.y + m.a) || m.x < 0 || m.x > W || m.y > W + 20 || m.y < -40) return [m.s, m.x, m.y]; }
      return true; }""") is True


def test_turning_keeps_the_scene_and_a_new_visit_starts_clean(game):  # M8
    pick(game, "jaa")
    knob(game, -15)
    run(game, 14)
    turn(game, {"width": 740, "height": 360})
    assert states(game, "i") == 80 and game.locator("#nakyma").is_visible()
    game.locator("#listaan").tap()
    pick(game, "palaa")
    game.locator("#toiminto").tap()
    run(game, 1)
    game.locator("#listaan").tap()
    pick(game, "palaa")
    assert game.evaluate("[S.burned, S.react.length, S.heat]") == [0, 0, 0]


def test_a_tapped_molecule_is_followed_and_slow_is_slower(game):  # M8
    pick(game, "jaa")
    x, y = game.evaluate("""() => { const m = S.mols[20], r = $('sim').getBoundingClientRect(); frame = () => {};
      return [r.x + m.x * r.width / W, r.y + m.y * r.width / W]; }""")
    game.touchscreen.tap(x, y)
    run(game, 1)
    assert game.evaluate("!!trail.m && trail.path.length > 30")
    game.locator("#hidas").tap()
    assert game.locator("#hidas").get_attribute("aria-pressed") == "true"


@pytest.mark.parametrize("w,h", SIZES)
def test_everything_fits(game, w, h):  # M9
    game.set_viewport_size({"width": w, "height": h})
    chip = """() => { const f = document.querySelectorAll('body > *'); const c = [...f].filter(e => e.shadowRoot || /back|pelit/i.test(e.id + e.className)).map(e => e.getBoundingClientRect());
      return c.map(r => [r.x, r.y, r.right, r.bottom]); }"""
    fits = """sel => [...document.querySelectorAll(sel)].filter(e => e.offsetParent !== null || e.id === 'nakyma').every(e => {
      const r = e.getBoundingClientRect();
      return r.x >= 0 && r.y >= 0 && r.right <= innerWidth + 0.5 && r.bottom <= innerHeight + 0.5 && e.scrollWidth <= e.clientWidth + 1; })"""
    assert game.evaluate(fits, "#kortit button, #esittely p, h1")
    for topic in TOPICS:
        pick(game, topic)
        game.wait_for_function("$('sim').clientWidth > 100")
        # Every sentence the scene can say, at the longest: it must never push the knob off.
        worst = game.evaluate("""topic.teksti.toString().match(/'[^']{40,}'/g).map(t => t.slice(1, -1)).sort((a, b) => b.length - a.length)[0]""")
        game.evaluate("t => { show = () => {}; $('teksti').textContent = t; }", worst)
        game.wait_for_timeout(80)
        assert game.evaluate(fits, "header *, #tosi, #sim, #teksti, #selite, #ohjaus, #ohjaus *"), topic
        boxes = game.evaluate("""['header', '#tosi', '#sim', '#selitys', '#ohjaus'].map(s => document.querySelector(s).getBoundingClientRect()).map(r => [r.x, r.y, r.right, r.bottom])""")
        for i, a in enumerate(boxes):
            for b in boxes[i + 1:]:
                assert a[2] <= b[0] + 1 or b[2] <= a[0] + 1 or a[3] <= b[1] + 1 or b[3] <= a[1] + 1, topic
        for c in game.evaluate(chip):
            title = game.evaluate("""(() => { const r = document.createRange(); r.selectNodeContents($('otsikko')); const b = r.getBoundingClientRect(); return [b.x, b.y]; })()""")
            assert c[2] <= title[0] or c[3] <= title[1], topic
        game.locator("#listaan").tap()


def test_first_bubble_starts_as_boiling_begins(game):
    pick(game, "kiehuu")
    knob(game, 100)
    assert game.evaluate("""() => {
      for (let i = 0; i < 600 && S.T < 100; i++) step(1 / 60);
      return S.bubbles.length === 1 && count(S, 'b') === 4;
    }""")


def test_products_stay_together_before_flying_off(game):
    pick(game, "palaa")
    assert game.evaluate("""() => {
      spark(S);
      for (let i = 0; i < 180 && !S.react.length; i++) step(1 / 60);
      const r = S.react[0];
      return r.atoms.every(a => {
        const [x, y] = atomAt(a, REACT - 0.35);
        return Math.hypot(x - a.x1, y - a.y1) < 0.01;
      });
    }""")
