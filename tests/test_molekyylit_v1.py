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
    page.evaluate("() => { frame = () => {}; }")         # the test runs the clock, so a seed repeats
    page.locator(f"#kortit [data-id={topic}]").tap()
    assert page.locator("#nakyma").is_visible()


def knob(page, value):
    page.locator("#saadin").fill(str(value))


def run(page, seconds):
    page.evaluate("s => { for (let i = 0; i < s * 60; i++) step(1 / 60); show(); }", seconds)


def states(page, s):
    return page.evaluate("s => count(S, s)", s)


# The top of the water: as far above its middle as the bottom is below. The highest ones are strays.
SURFACE = "S => { const y = S.mols.filter(m => m.s !== 'g').map(m => m.y).sort((a, b) => a - b); return 2 * y[y.length >> 1] - (W - EDGE); }"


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


def test_water_freezes_into_an_open_pattern_and_melts(game):  # M2
    pick(game, "jaa")
    knob(game, 10)
    run(game, 1)
    water = game.evaluate("iced(S)")
    # How many are round a molecule, counted to 1.5 bonds: ice is the more open of the two.
    crowd = "() => { let a = 0; for (let i = 0; i < 120; i++) { step(1 / 60); a += S.mols.reduce((s, m) => s + m.n, 0) / S.mols.length / 120; } return a; }"
    wet = game.evaluate(crowd)
    knob(game, -15)
    run(game, 22)
    assert water < 0.3 and game.evaluate("iced(S)") > 0.7 and "Jäätä" in text(game)
    assert game.evaluate(crowd) < wet - 0.3
    # The outermost lack a neighbour; inside, nearly all are held by three.
    assert game.evaluate("() => { const top = (" + SURFACE + """)(S), inner = S.mols.filter(m => m.x > 50 && m.x < W - 50 && m.y > top + 40 && m.y < W - 50);
      return inner.filter(m => m.s === 'i').length / inner.length; }""") > 0.6
    knob(game, 20)
    run(game, 16)                        # 48 unseeded runs melted in 2 to 10 s
    assert game.evaluate("iced(S)") < 0.3 and "nestettä" in text(game)


SAID = """([t, s]) => { knob = t; const said = new Set(); for (let i = 0; i < s * 60; i++) { step(1 / 60); if (i % 6 === 0) said.add(AIHEET[0].teksti(S, knob)); } return [...said].join('|'); }"""


def test_at_zero_ice_stays_ice_and_water_stays_water(game):  # M2
    for start, seconds, says in ((-15, 22, "Tasan nollassa"), (10, 3, "nestettä")):
        pick(game, "jaa")
        knob(game, start)
        run(game, seconds)
        before = game.evaluate("S.share")
        said = game.evaluate(SAID, [0, 40])
        assert abs(game.evaluate("S.share") - before) < 0.2 and says in said and "|" not in said, (start, before, said)
        game.locator("#listaan").tap()


def test_only_ice_is_said_to_melt(game):  # M2
    for t in (1, 2, 3):
        pick(game, "jaa")
        knob(game, 10)
        run(game, 2)
        assert "sulaa" not in game.evaluate(SAID, [t, 30]) and game.evaluate("iced(S)") == 0
        game.locator("#listaan").tap()
    pick(game, "jaa")
    knob(game, -15)
    run(game, 22)                        # 64 unseeded runs froze in 2.5 to 17 s
    said = game.evaluate(SAID, [5, 40])
    assert said.startswith("Jää sulaa") and "nestettä" in said


def test_nobody_stays_shut_in_the_ice(game):
    """Owner: in the flat model a molecule could not get out from inside the crystal. It now slips
    out in front of the others and joins the ice, or the water, where there is room."""
    left = 0
    pick(game, "haihtuu")                # in liquid water the neighbours give way by themselves
    knob(game, 10)
    assert game.evaluate("() => { let n = 0; for (let i = 0; i < 1200; i++) { step(1 / 60); n += S.mols.filter(m => m.z > 0).length / 1200; } return n; }") < 2
    game.locator("#listaan").tap()
    for _ in range(4):
        pick(game, "jaa")
        knob(game, -15)
        # Shut in: in the slice, hardly held, and with neighbours on every side.
        longest, end, back, lost = game.evaluate("""() => {
          const n = S.mols.length, out = new Set(), back = new Set(); let longest = 0, end = 0;
          for (let i = 0; i < 1800; i++) { step(1 / 60);
            for (const m of S.mols) { if (m.z === 1) out.add(m); if (m.z === 0 && out.has(m)) back.add(m); }
            if (i % 30) continue;
            end = 0;
            for (const m of S.mols) {
              const at = S.mols.filter(o => o !== m && Math.hypot(o.x - m.x, o.y - m.y) < 1.4 * L).map(o => Math.atan2(o.y - m.y, o.x - m.x)).sort((a, b) => a - b);
              const gap = Math.max(...at.map((a, j) => (j + 1 < at.length ? at[j + 1] : at[0] + 2 * Math.PI) - a));
              m.shut = m.held < 0.9 && m.z < 0.4 && at.length > 3 && gap < 2 ? (m.shut || 0) + 0.5 : 0;
              longest = Math.max(longest, m.shut); end += m.shut > 0; } }
          return [longest, end, back.size, n - S.mols.length - S.gone]; }""")
        # 96 unseeded runs: at most 10 s, half of them 5 s or less.
        assert longest < 15 and back > 3 and lost == 0, (longest, end, back, lost)
        left += end
        game.locator("#listaan").tap()
    assert left <= 4


def test_colder_moves_slower(game):  # M2
    speeds, trips = [0, 0], [0, 0]
    for i, t in enumerate((20, -20) * 3):
        pick(game, "jaa")
        knob(game, t)
        run(game, 15)
        # The speed of the trembling, and how far a molecule gets in five seconds: ice stays put.
        v, d = game.evaluate("""() => { let v = 0; const at = S.mols.filter(m => m.s !== 'g').map(m => [m, m.x, m.y]);
          for (let i = 0; i < 300; i++) { step(1 / 60); v += S.mols.reduce((s, m) => s + Math.hypot(m.vx, m.vy), 0) / S.mols.length / 300; }
          const far = at.map(([m, x, y]) => Math.hypot(m.x - x, m.y - y)).sort((a, b) => a - b); return [v, far[far.length >> 1]]; }""")
        speeds[i % 2] += v
        trips[i % 2] += d
        game.locator("#listaan").tap()
    assert speeds[1] < speeds[0] * 0.95 and trips[1] < trips[0] * 0.7, (speeds, trips)


def test_warm_water_evaporates_faster_and_from_the_surface(game):  # M3
    gone = [0, 0]
    for t in [10] * 5 + [85] * 5:
        if game.locator("#nakyma").is_visible():
            game.locator("#listaan").tap()
        pick(game, "haihtuu")
        knob(game, t)
        # Nearly everyone that flies off had open air above it.
        out, open_air = game.evaluate("""() => { let n = 0, up = 0;
          for (let i = 0; i < 1200; i++) { step(1 / 60);
            for (const m of S.mols) if (m.launch === S.t) { n++; up += !S.mols.some(o => o !== m && o.s !== 'g' && Math.abs(o.x - m.x) < 12 && o.y < m.y - 12); } }
          return [n, up]; }""")
        assert t == 10 or open_air > out * 0.7
        gone[t == 85] += game.evaluate("S.gone")
    assert gone[1] > gone[0] * 2.5
    game.locator("#listaan").tap()
    pick(game, "haihtuu")
    knob(game, 85)
    run(game, 50)                        # hot water foams, so its height is a poor measure
    assert states(game, "g") < 10 and game.evaluate("S.mols.filter(m => m.s !== 'g').length") < 50
    run(game, 110)
    assert states(game, "l") <= 2
    game.evaluate("() => { for (let i = 0; i < 1800 && count(S, 'l'); i++) step(1 / 60); show(); }")
    assert "tyhjä" in text(game)
    game.locator("#toiminto").tap()
    assert states(game, "l") + states(game, "i") > 70


HOLLOWS = """([ctl, s]) => { knob = ctl; let n = 0; for (let i = 0; i < s * 60; i++) { step(1 / 60);
  if (i % 6 === 0) for (let x = 60; x <= W - 60; x += 12) if (S.mols.every(m => Math.hypot(m.x - x, m.y - (W - 48)) > 27) && S.mols.some(m => m.s !== 'g' && Math.abs(m.x - x) < 14 && m.y < W - 48)) { n++; break; }
  } return n; }"""


def test_boiling_stops_at_a_hundred_and_hollows_open_at_the_bottom(game):  # M4
    """The owner's word on the first version: boiling was "wrong". A bubble is now a real gap that
    the hot bottom tears in the water, not a ring with some molecules in it."""
    pick(game, "kiehuu")
    knob(game, 100)
    hot, early = game.evaluate("""() => { let hot = 0, early = false; for (let i = 0; i < 1200; i++) { step(1 / 60);
      hot = Math.max(hot, S.T); if (S.T < 100 && (S.excess || S.popped)) early = true; } return [hot, early]; }""")
    run(game, 0)
    assert hot == 100 and not early and game.evaluate("S.popped") >= 4 and "kiehuu" in text(game)
    game.locator("#toiminto").tap()
    game.evaluate("S.T = 100")
    boiling = game.evaluate(HOLLOWS, [80, 10])
    game.locator("#toiminto").tap()
    calm = game.evaluate(HOLLOWS, [20, 10])
    assert boiling > 20 and boiling > calm * 3
    run(game, 30)
    assert game.evaluate("S.T") < 100 and not game.evaluate("S.popped")


def test_hot_water_in_the_pan_evaporates_like_in_the_glass(game):
    """Owner: why does boiling water not evaporate like in the evaporation scene? Now it does, and
    a boiling pan loses more than hot water that does not boil."""
    lost = {}
    for topic, t, ctl in (("haihtuu", 88, 88), ("kiehuu", 88, 16), ("kiehuu", 100, 100)):
        lost[topic, t] = 0
        for _ in range(3):
            pick(game, topic)
            game.evaluate("t => { S.T = t; }", t)
            knob(game, ctl)
            run(game, 15)
            assert abs(game.evaluate("S.T") - t) < 2
            lost[topic, t] += game.evaluate("S.gone")
            game.locator("#listaan").tap()
    glass, pan, boiling = lost.values()
    assert glass / 2 < pan < glass * 2 and boiling > pan


def test_the_page_runs_by_itself(game):
    game.locator("#kortit [data-id=jaa]").tap()
    game.wait_for_function("S.t > 0.3")


def test_one_engine_moves_every_scene(game):
    """Owner: a pity that every scenario had its own physics engine."""
    for topic in TOPICS:
        pick(game, topic)
        assert game.evaluate("""() => { const real = forces; let n = 0; forces = s => { n++; real(s); };
          const at = S.mols.map(m => [m, m.x, m.y]); step(1 / 60); const ran = n; forces = real;
          return ran > 0 && at.every(([m, x, y]) => Math.hypot(m.x - x, m.y - y) < 19); }"""), topic
        assert game.evaluate("""() => { const real = move, at = S.mols.map(m => [m, m.x, m.y]); move = () => {}; step(1 / 60); move = real;
          return at.every(([m, x, y]) => m.x === x && m.y === y); }"""), topic      # nothing else moves them
        game.locator("#listaan").tap()


def test_only_a_cold_glass_gets_wet(game):  # M5
    held = "() => { let a = 0; for (let i = 0; i < 180; i++) { step(1 / 60); a += onGlass(S) / 180; } show(); return a; }"
    pick(game, "tiivistyy")
    run(game, 8)
    assert game.evaluate(held) < 4
    knob(game, 3)
    run(game, 20)
    assert game.evaluate(held) > 7
    assert "Molekyylit kerääntyvät pisaroiksi" in text(game) or "Kylmä lasi" in text(game)
    knob(game, 28)
    run(game, 8)
    assert game.evaluate(held) < 4 and "kimpoavat" in text(game)


def test_burning_needs_a_spark_and_air_and_keeps_every_atom(game):  # M6
    pick(game, "palaa")
    run(game, 15)
    assert game.evaluate("S.burned") == 0
    game.evaluate("""() => { window.kept = true; const real = burn;
      burn = (s, c, a, b) => { const before = new Set([c, a, b].flatMap(g => g.parts)); real(s, c, a, b); const r = s.react.at(-1), after = r.made.flatMap(g => g.parts);
        kept = kept && before.size === 9 && after.length === 9 && after.every(m => before.has(m) && s.mols.includes(m))
          && r.made.map(g => g.k + g.parts.map(m => m.k).sort().join('')).join() === 'co2COO,wHHO,wHHO'; }; }""")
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
    knob(game, 34)                       # the text says from here down that there is too little air
    run(game, 60)
    assert game.evaluate("S.heat") < 0.2 and "sammui" in text(game)


def test_salt_dissolves_faster_when_warm_and_nothing_is_lost(game):  # M7
    left = []
    for t in (5, 80):
        left.append(0)
        for _ in range(5):
            pick(game, "suola")
            knob(game, t)
            assert states(game, "c") >= 11
            run(game, 20)
            left[-1] += states(game, "c")
            if t == 5:
                game.locator("#listaan").tap()
            else:
                run(game, 60)
                assert game.evaluate("S.dissolved") and "ei hävinnyt" in text(game)
                assert game.evaluate("['na', 'cl'].map(k => S.mols.filter(m => m.k === k).length)") == [8, 8]
                game.locator("#listaan").tap()
    assert left[1] < left[0] - 8


@pytest.mark.parametrize("topic,value", [("jaa", 20), ("jaa", -20), ("haihtuu", 90), ("kiehuu", 100), ("tiivistyy", 0), ("suola", 90)])
def test_nothing_flies_apart_even_in_long_steps(game, topic, value):  # M8
    pick(game, topic)
    knob(game, value)
    assert game.evaluate("""() => { for (let i = 0; i < 500; i++) { step(0.05);
      for (const m of S.mols) if (!isFinite(m.x + m.y + m.a) || m.x < -20 || m.x > W + 20 || m.y > W + 20 || m.y < -40) return [m.s, m.x, m.y]; }
      return true; }""") is True


def test_turning_keeps_the_scene_and_a_new_visit_starts_clean(game):  # M8
    pick(game, "jaa")
    knob(game, -15)
    run(game, 14)
    turn(game, {"width": 740, "height": 360})
    assert game.evaluate("iced(S)") > 0.6 and game.locator("#nakyma").is_visible()
    game.locator("#listaan").tap()
    pick(game, "palaa")
    game.locator("#toiminto").tap()
    run(game, 1)
    game.locator("#listaan").tap()
    pick(game, "palaa")
    assert game.evaluate("[S.burned, S.react.length, S.heat]") == [0, 0, 0]


def test_a_tapped_molecule_is_followed_and_slow_is_slower(game):  # M8
    pick(game, "jaa")
    x, y = game.evaluate("""() => { draw(0); const m = S.mols[20], r = $('sim').getBoundingClientRect();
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
        game.evaluate("draw(0)")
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
    game.evaluate("() => { for (let i = 0; i < 900 && S.T < 100; i++) step(1 / 60); }")
    assert game.evaluate(HOLLOWS, [100, 4]) > 0


def test_products_stay_together_before_flying_off(game):
    pick(game, "palaa")
    assert game.evaluate("""() => {
      spark(S);
      for (let i = 0; i < 600 && !S.react.length; i++) step(1 / 60);
      const r = S.react[0];
      for (let i = 0; i < 600 && r.t < REACT - 0.1; i++) step(1 / 60);
      return S.springs.filter(b => r.made.includes(b.g)).every(b => Math.abs(Math.hypot(b.p.x - b.q.x, b.p.y - b.q.y) / L - b.rest) < 0.15);
    }""")