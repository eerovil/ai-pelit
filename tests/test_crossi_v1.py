"""Crossi v1 (#756): the bike, the twelve courses, the four pads, the saves and the time lists."""

import json
import shutil

import pytest

from conftest import ROOT

URL = "games/crossi/v1/"
KEY = "ai-pelit:crossi:"
SIZES = [(360, 640), (360, 740), (390, 844), (740, 360)]
COURSES = 12


@pytest.fixture
def game(site, browser):
    shutil.copytree(ROOT / "games" / "crossi", site.games / "crossi")
    site.build()
    contexts, pages = [], []

    def start(size=(360, 740), store=None, block=None):
        ctx = browser.new_context(viewport={"width": size[0], "height": size[1]}, has_touch=True, is_mobile=True)
        contexts.append(ctx)
        if store:
            ctx.add_init_script("if (!sessionStorage.seeded) { sessionStorage.seeded = 1; const s = %s; for (const k in s) localStorage.setItem('%s' + k, s[k]); }" % (json.dumps(store), KEY))
        if block:
            ctx.route(block, lambda r: r.abort())
        page = ctx.new_page()
        page.errors = []
        page.on("pageerror", lambda e: page.errors.append(str(e)))
        page.goto(site.url + URL)
        page.add_script_tag(path=str(ROOT / "tests" / "crossi_kuski.js"))
        page.wait_for_function("window.AiPelitScores && view.w > 0")
        page.cdp = ctx.new_cdp_session(page)
        pages.append(page)
        return page

    yield start
    errors = [e for p in pages for e in p.errors]
    for ctx in contexts:
        ctx.close()
    assert errors == []


def freeze(page):
    """Stop the frame loop, so only the test moves the run."""
    page.evaluate("() => { window.realFrame = requestAnimationFrame; window.requestAnimationFrame = () => 1; }")


def touch(page, kind, *spots):
    page.cdp.send("Input.dispatchTouchEvent", {"type": kind, "touchPoints": [{"x": x, "y": y, "id": i} for i, (x, y) in enumerate(spots)]})


def middle(page, pad):
    return page.evaluate("id => { const r = document.getElementById(id).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }", pad)


def held(page):
    return page.evaluate("PADS.filter(p => on[p])")


def holds(page, pads):
    """Chromium hands a finger's move to the page with the next frame, so give it a moment."""
    page.wait_for_function("want => PADS.filter(p => on[p]).join() === want", arg=",".join(pads), timeout=5000)


def saved(page, name):
    return page.evaluate("k => JSON.parse(localStorage.getItem(k))", KEY + name)


# Presses the pads' own state through the game's own step, along the way the search found.
PLAY = """n => {
  start(n);
  const c = S.course, from = Kuski.starts(c), goals = [...c.checks.map(q => q[0]), c.finish];
  for (let i = 0; i < goals.length; i++) {
    const r = Kuski.ride(c, from[i], goals[i]);
    if (!r.moves) return { stuck: i, far: r.far };
    // Every section starts from a standstill, as after a crash.
    place();
    for (const m of r.moves) for (let k = 0; k < Kuski.STEPS && S.check === i && mode === 'ajo'; k++) {
      const v = Kuski.MOVES[m]; on.kaasu = v.gas; on.jarru = v.brake; on.eteen = v.lean > 0; on.taakse = v.lean < 0;
      stepRun();
    }
  }
  return { mode, check: S.check, crashes: S.crashes, result: S.result };
}"""


@pytest.mark.parametrize("n", range(COURSES))
def test_every_course_can_be_ridden_from_every_checkpoint(game, n):
    page = game(store={"taso": "12"})
    freeze(page)
    r = page.evaluate(PLAY, n)
    assert r.get("mode") == "tulos", r
    assert r["crashes"] == 0
    assert saved(page, "ajat")[str(n)]["t"] == r["result"]["t"]


@pytest.mark.parametrize("n", range(COURSES))
def test_every_sausage_can_be_reached(game, n):
    page = game()
    missing = page.evaluate("""n => {
      const c = buildCourse(n), from = Kuski.starts(c);
      return c.items.map((it, i) => {
        const at = from.filter(f => f[0] < it[0] - 1).pop();
        return Kuski.ride(c, at, b => { const h = onBike(b, BIKE.head);
          return Math.min(Math.hypot(it[0] - b.x, it[1] - b.y), Math.hypot(it[0] - h[0], it[1] - h[1])) < 0.95; }, { past: it[0] + 4 }).moves ? null : i;
      }).filter(i => i !== null);
    }""", n)
    assert missing == []


def test_the_first_courses_are_easy_and_doing_nothing_is_not_enough(game):
    page = game()
    r = page.evaluate("""() => {
      const go = (n, opt) => { const c = buildCourse(n), f = Kuski.starts(c), g = [...c.checks.map(q => q[0]), c.finish]; return f.map((at, i) => Kuski.person(c, at, g[i], opt).ok); };
      const idle = COURSES.map((_, n) => { const c = buildCourse(n), b = makeBike(0, 0.75); for (let i = 0; i < 480 * 10; i++) stepBike(b, { lean: 0 }, c.ground); return Math.abs(b.x) < 0.5 && !b.crashed; });
      return { first: go(0), second: go(1), gas: COURSES.map((_, n) => go(n, { gasOnly: true }).every(Boolean)), idle };
    }""")
    assert all(r["first"]) and all(r["second"])
    assert all(r["idle"])
    # Gas alone is enough only while the game is being learned.
    assert not any(r["gas"][5:]), r["gas"]


def test_a_loop_is_ridden_round_with_gas_and_is_too_much_for_a_slow_bike(game):
    page = game()
    r = page.evaluate("""() => {
      const go = v => { const gr = makeGround([[[-20, 0], [90, 0]]], [{ x: 10, y: 0, r: 3 }]), b = makeBike(0, 0.72); let top = 0;
        for (const p of [b, b.rear, b.front]) p.vx = v;
        for (let i = 0; i < 480 * 5 && !b.crashed && b.x < 20; i++) { stepBike(b, { gas: v > 8, lean: 0 }, gr); top = Math.max(top, b.y); }
        return { top, turned: b.a, x: b.x, crashed: b.crashed }; };
      return { fast: go(12), slow: go(6) };
    }""")
    assert r["fast"]["x"] >= 20 and r["fast"]["top"] > 4.5 and abs(r["fast"]["turned"] - 6.28) < 0.4
    assert r["slow"]["x"] < 20


def test_head_on_the_ground_goes_back_to_the_checkpoint_and_the_clock_runs_on(game):
    page = game()
    freeze(page)
    r = page.evaluate("""() => {
      start(1); S.started = true; const c = S.course;
      for (const p of [S.bike, S.bike.rear, S.bike.front]) p.x += c.checks[0][0] + 0.1;
      S.got[0] = true; stepRun(); const check = S.check;
      S.got[1] = true;                                       // taken after the checkpoint: lost again
      S.bike.y += 3; S.bike.rear.y += 3; S.bike.front.y += 3; S.bike.a = Math.PI;
      for (const w of [S.bike.rear, S.bike.front]) w.y = S.bike.y + 0.42;
      let n = 0; while (!S.bike.crashed && n++ < 2000) stepRun();
      const at = { crashes: S.crashes, steps: S.steps, crashed: S.bike.crashed };
      n = 0; while (S.bike.crashed && n++ < 2000) stepRun();
      return { check, at, waited: n / 480, steps: S.steps, x: S.bike.x, want: c.checks[0][0], got: S.got.slice(0, 2), kept: JSON.parse(localStorage.getItem('ai-pelit:crossi:kesken')) };
    }""")
    assert r["check"] == 1 and r["at"]["crashed"] and r["at"]["crashes"] == 1
    assert 0.9 < r["waited"] < 1.3 and r["steps"] > r["at"]["steps"]
    assert abs(r["x"] - r["want"]) < 0.1 and r["got"] == [True, False]
    assert r["kept"]["crashes"] == 1 and r["kept"]["got"][:2] == [True, False]


def test_a_tap_goes_back_at_once_after_a_crash(game):
    page = game()
    page.evaluate("() => { start(0); S.started = true; S.bike.crashed = true; }")
    page.wait_for_function("S.down > 0.3")
    touch(page, "touchStart", (180, 250))
    touch(page, "touchEnd")
    # Sooner than the 1.1 s it takes by itself.
    assert page.evaluate("!S.bike.crashed && S.steps < 480")


def test_a_mouse_click_is_gas_and_goes_back_at_once_after_a_crash(game):
    page = game()
    page.evaluate("start(0)")
    page.mouse.move(180, 300)
    page.mouse.down()
    page.wait_for_function("on.kaasu")
    page.mouse.up()
    page.wait_for_function("!on.kaasu")
    page.evaluate("() => { S.started = true; S.bike.crashed = true; }")
    page.wait_for_function("S.down > 0.3")
    steps = page.evaluate("S.steps")
    page.mouse.click(180, 300)
    assert page.evaluate("s => !S.bike.crashed && S.steps - s < 240", steps)


def test_water_ends_the_attempt(game):
    page = game()
    r = page.evaluate("""() => { const c = buildCourse(2), w = c.water[0], b = makeBike((w.x0 + w.x1) / 2, w.y + 1);
      for (let i = 0; i < 960 && !b.crashed; i++) stepBike(b, { lean: 0 }, c.ground); return [b.crashed, b.wet]; }""")
    assert r == [True, True]


FINISH = """([n, missed, seconds]) => { start(n); S.started = true; S.steps = Math.round(seconds * 480); S.check = S.course.checks.length;
  S.got = S.got.map((_, i) => i >= missed);
  for (const p of [S.bike, S.bike.rear, S.bike.front]) p.x += S.course.finish + 0.1; S.bike.y += S.course.finishY; S.bike.rear.y += S.course.finishY; S.bike.front.y += S.course.finishY;
  stepRun(); return S.result; }"""


def test_a_missed_sausage_costs_time_not_the_finish_and_the_best_stays(game):
    page = game()
    freeze(page)
    page.evaluate("() => { window.sent = []; AiPelitScores.submit = t => sent.push(t); }")
    r = page.evaluate(FINISH, [0, 2, 20])
    assert r["t"] == 30 and r["stars"] == [True, False, False]
    assert saved(page, "taso") == 1
    better = page.evaluate(FINISH, [0, 0, 19])
    assert better["t"] == 19 and better["stars"] == [True, True, True] and better["record"]
    worse = page.evaluate(FINISH, [0, 1, 40])
    assert worse["t"] == 45 and not worse["record"]
    assert saved(page, "ajat")["0"] == {"t": 19, "stars": [True, True, True]}
    assert page.evaluate("sent") == [30, 19, 45]
    page.reload()
    assert "19,00 s" in page.locator("#radat button").first.inner_text()


def test_the_time_goes_to_the_course_s_own_list(game):
    page = game(block="**/api/**")
    freeze(page)
    page.evaluate(FINISH, [1, 0, 25])
    assert "rata-2" in page.evaluate("localStorage.getItem('ai-pelit:_tulokset:jono')")
    text = page.evaluate("[AiPelitScores.games.crossi.score(25), AiPelitScores.games.crossi.level()]")
    assert text[0].endswith(" s") and text[1] == 2


def test_a_resumed_run_s_time_goes_to_its_course_s_list(game):
    kept = {"n": 1, "check": 1, "steps": 4800, "crashes": 0, "got": [True] * 9}
    page = game(store={"kesken": json.dumps(kept)}, block="**/api/**")
    page.reload()
    page.wait_for_function("window.AiPelitScores && mode === 'tauko'")
    freeze(page)
    page.locator("#jatka").tap()
    assert page.evaluate(FINISH.replace("start(n); ", ""), [1, 0, 25])["t"] == 25
    queue = page.evaluate("Object.keys(JSON.parse(localStorage.getItem('ai-pelit:_tulokset:jono')))")
    assert queue == ["crossi|rata-2"]


@pytest.mark.parametrize("taso, board", [("0", "rata-1"), ("4", "rata-5"), ("12", "rata-12")])
def test_the_menu_s_list_is_the_next_course_s(game, taso, board):
    page = game(store={"taso": taso}, block="**/api/**")
    with page.expect_request(lambda r: "/api/scores?" in r.url) as asked:
        page.locator("#ai-pelit-tulokset-nappi").tap()
    assert f"board={board}&" in asked.value.url


def test_back_on_the_menu_the_list_is_the_next_course_s_again(game):
    page = game(store={"taso": "4"}, block="**/api/**")
    page.evaluate("() => { start(1); show('tauko'); }")
    page.locator("#lopeta").tap()
    with page.expect_request(lambda r: "/api/scores?" in r.url) as asked:
        page.locator("#ai-pelit-tulokset-nappi").tap()
    assert "board=rata-5&" in asked.value.url


def test_times_have_a_decimal_comma(game):
    page = game()
    assert page.evaluate("[9.5, 59.5, 60, 65.2, 754.03].map(clock)") == ["9,50 s", "59,50 s", "1.00,00 s", "1.05,20 s", "12.34,03 s"]


def test_courses_open_one_past_the_next(game):
    page = game()
    assert page.locator("#radat button:enabled").count() == 2
    page = game(store={"taso": "4"})
    assert page.locator("#radat button:enabled").count() == 6
    page = game(store={"taso": "12"})
    assert page.locator("#radat button:enabled").count() == COURSES


@pytest.mark.parametrize("size", SIZES)
def test_two_thumbs_slide_and_a_cancelled_touch_lets_go(game, size):
    page = game(size)
    page.evaluate("start(0)")
    gas, back, fwd, brake = (middle(page, p) for p in ("kaasu", "taakse", "eteen", "jarru"))
    touch(page, "touchStart", gas)
    holds(page, ["kaasu"])
    touch(page, "touchStart", gas, back)
    holds(page, ["taakse", "kaasu"])
    touch(page, "touchMove", gas, fwd)
    holds(page, ["eteen", "kaasu"])
    touch(page, "touchMove", brake, fwd)
    holds(page, ["eteen", "jarru"])
    touch(page, "touchCancel")
    holds(page, [])


@pytest.mark.parametrize("size", SIZES)
def test_the_screens_fit(game, size):
    page = game(size, store={"taso": "12", "ajat": json.dumps({str(n): {"t": 123.45, "stars": [1, 1, 1]} for n in range(12)})})
    fits = """sel => [...document.querySelectorAll(sel)].filter(e => e.offsetParent).map(e => e.getBoundingClientRect())
      .every(r => r.left >= 0 && r.top >= 0 && r.right <= innerWidth + .5 && r.bottom <= innerHeight + .5)"""
    clear = """sel => { const chips = ['#ai-pelit-back', '#ai-pelit-tulokset-nappi'].map(s => document.querySelector(s)).filter(e => e && getComputedStyle(e).display !== 'none').map(e => e.getBoundingClientRect());
      return [...document.querySelectorAll(sel)].filter(e => e.offsetParent).every(e => { const r = e.getBoundingClientRect();
        return chips.every(c => r.right <= c.left || r.left >= c.right || r.bottom <= c.top || r.top >= c.bottom); }); }"""
    for screen, parts in [("", "#valikko h1, #radat button"), ("start(11)", "#ohjaus div, #tauko, #makkarat"), ("show('tauko')", "#taukoruutu button"),
                          ("S.result = { t: 123.45, missed: 3, stars: [true, false, false], record: true }, show('tulos')", "#tulos button, #tulos li, #tulosnimi")]:
        if screen:
            page.evaluate(screen)
        assert page.evaluate(fits, parts), (size, screen)
        assert page.evaluate(clear, parts), (size, screen)


def test_turning_the_phone_and_hiding_the_page_keep_the_run(game):
    page = game()
    page.evaluate("start(0)")
    touch(page, "touchStart", middle(page, "kaasu"))
    page.wait_for_function("S.bike.x > 3")
    page.set_viewport_size({"width": 740, "height": 360})
    page.wait_for_function("view.w === 740")
    assert page.evaluate("mode === 'ajo' && S.bike.x > 3")
    page.evaluate("() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }")
    before = page.evaluate("[mode, S.steps, S.bike.x]")
    page.wait_for_timeout(300)
    assert before[0] == "tauko" and page.evaluate("[mode, S.steps, S.bike.x]") == before
    assert held(page) == []
    touch(page, "touchEnd")
    page.locator("#jatka").tap()
    page.wait_for_function("s => mode === 'ajo' && S.steps > s", arg=before[1])
    assert page.evaluate("S.bike.x") < before[2] + 8


def test_a_reload_goes_on_from_the_checkpoint(game):
    kept = {"n": 1, "check": 1, "steps": 4800, "crashes": 2, "got": [True, True, False, False, False, False, False, False, False]}
    page = game(store={"kesken": json.dumps(kept)})
    assert page.evaluate("[mode, S.check, S.crashes, S.steps, S.got.filter(Boolean).length]") == ["tauko", 1, 2, 4800, 2]
    page.locator("#jatka").tap()
    assert page.evaluate("mode") == "ajo"


@pytest.mark.parametrize("store", [
    {"taso": "\"x\"", "ajat": "[1", "kesken": "{\"n\":99}"},
    {"taso": "-4", "ajat": "{\"0\":{\"t\":\"a\"},\"77\":{\"t\":3}}", "kesken": "{\"n\":0,\"check\":9,\"steps\":1,\"crashes\":0,\"got\":[]}"},
    {"taso": "null", "ajat": "null", "kesken": "7"},
])
def test_broken_saves_open_as_a_fresh_start(game, store):
    page = game(store=store)
    assert page.evaluate("mode") == "valikko"
    assert page.locator("#radat button:enabled").count() == 2


def test_it_plays_without_the_sounds_or_the_network(game):
    page = game(block="**/lib/aanet-5/**")
    page.locator("#radat button").first.tap()
    touch(page, "touchStart", middle(page, "kaasu"))
    page.wait_for_function("S.bike.x > 5")
    touch(page, "touchEnd")


def test_the_stones_stay_put_in_the_ground(game):
    """The owner saw them slide under the ground (#756): the camera moves, a stone never does."""
    page = game()
    freeze(page)
    seen = page.evaluate("""() => {
      start(1);
      const real = g.ellipse, at = (dx, dy, zoom) => { const out = []; g.ellipse = (x, y, ...r) => { out.push([x, y, ...r].map(v => v.toFixed(3)).join()); };
        aim(S.bike, true); view.x += dx; view.y += dy; view.zoom *= zoom; draw(S); g.ellipse = real; return out; };
      return [at(0, 0, 1), at(0, 0.7, 1), at(0, -0.7, 1), at(0.6, 0, 1), at(0, 0, 1.05)];
    }""")
    first = set(seen[0])
    assert len(first) > 10
    for other in seen[1:]:
        # A few leave or enter at the edges of the picture; the rest are exactly where they were.
        assert len(first & set(other)) >= 0.7 * len(first)
