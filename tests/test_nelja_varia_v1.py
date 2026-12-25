"""Neljä väriä v1 (#898): the speed tester of Speden Spelit. Lights come faster and faster and are
answered in the order they lit, also when the player has fallen behind."""
import json
import re
import shutil

import pytest

from conftest import ROOT, turn

URL = "games/nelja-varia/v1/"
BEST, ROUND = "ai-pelit:nelja-varia:paras", "ai-pelit:nelja-varia:kierros"
# The page's own clock stops: a test moves the round with advance().
STILL = "lastStamp = Infinity"
TAP = """i => document.querySelectorAll('.nappi')[i].dispatchEvent(
  new PointerEvent('pointerdown', { pointerId: 5 + i, bubbles: true, cancelable: true }))"""


@pytest.fixture
def page(site, context):
    shutil.copytree(ROOT / "games/nelja-varia", site.games / "nelja-varia")
    site.build()
    p = context.new_page()
    errors = []
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.set_viewport_size({"width": 360, "height": 740})
    p.goto(site.url + URL)
    p.wait_for_function("document.readyState === 'complete'")
    yield p
    assert errors == []


def start(p):
    p.locator("#aloita").click()
    p.evaluate(STILL)


def queue(p):
    return p.evaluate("game.queue.map(q => q.c)")


def to_lights(p, n):
    p.evaluate("n => { while (mode === 'peli' && game.queue.length < n) advance(10); }", n)


def test_each_light_answered_in_order_gives_a_point_and_shows_on_the_board(page):
    start(page)
    for n in range(1, 13):
        to_lights(page, 1)
        c, = queue(page)
        page.evaluate("draw()")
        assert page.evaluate("napit.map(n => n.classList.contains('palaa')).indexOf(true)") == c
        page.evaluate("advance(200)")
        page.evaluate(TAP, c)
        assert page.evaluate("[mode, game.score, game.queue.length]") == ["peli", n, 0]
    lit = page.evaluate("digitEls.map(d => d.map((s, i) => s.classList.contains('on') ? i : '').join(''))")
    assert lit == ["012345", "12", "01346"]     # 012


def test_a_player_who_fell_behind_answers_from_memory_oldest_first(page):
    start(page)
    to_lights(page, 7)
    waiting = queue(page)
    assert page.evaluate("dots.filter(d => d.classList.contains('on')).length || (draw(), dots.filter(d => d.classList.contains('on')).length)") == 7
    for c in waiting:
        page.evaluate(TAP, c)
    assert page.evaluate("[mode, game.score, game.queue.length]") == ["peli", 7, 0]


def test_newest_light_first_is_a_mistake(page):
    start(page)
    to_lights(page, 2)
    page.evaluate(TAP, queue(page)[1])      # neighbours always differ
    assert page.evaluate("[mode, game.score]") == ["virhe", 0]


def test_wrong_colour_ends_the_round_shows_the_right_one_and_a_new_round_starts_clean(page):
    start(page)
    to_lights(page, 1)
    page.evaluate(TAP, queue(page)[0])
    to_lights(page, 1)
    page.evaluate("advance(200)")
    right = queue(page)[0]
    wrong = (right + 1) % 4
    page.evaluate(TAP, wrong)
    assert page.evaluate("[mode, napit.findIndex(n => n.classList.contains('oikea')), napit.findIndex(n => n.classList.contains('vaara'))]") == ["virhe", right, wrong]
    page.evaluate(TAP, right)               # still tapping: nothing more counts
    assert page.evaluate("game.score") == 1
    page.locator("#uudestaan").wait_for()
    assert page.locator("#syy").inner_text() == "Väärä väri!"
    assert page.locator("#tulos").inner_text() == "1"
    assert "Uusi ennätys" in page.locator("#ennatysRivi").inner_text()
    page.locator("#ai-pelit-tulokset button", has_text="Sulje").click()    # the first score asks for a nickname
    page.locator("#uudestaan").click()
    page.evaluate(STILL)
    assert page.evaluate("[mode, game.score, game.shown, game.queue.length, document.querySelectorAll('.oikea,.vaara').length]") == ["peli", 0, 0, 0, 0]


def test_doing_nothing_ends_with_no_points_and_sends_no_score(page):
    page.evaluate("() => { window.sent = []; AiPelitScores.submit = s => sent.push(s); }")
    start(page)
    to_lights(page, 10)
    assert page.evaluate("mode") == "peli"
    page.evaluate("advance(1000)")
    assert page.evaluate("[mode, game.why, game.score, sent.length, game.queue.length]") == ["virhe", "hidas", 0, 0, 11]
    page.locator("#uudestaan").wait_for()
    assert page.locator("#syy").inner_text() == "Jäit jälkeen!"


def test_a_press_for_no_light_does_nothing_but_drumming_all_four_does_not_score(page):
    start(page)
    page.evaluate(TAP, 2)
    assert page.evaluate("[mode, game.score]") == ["peli", 0]
    to_lights(page, 1)
    right = queue(page)[0]
    page.evaluate(TAP, (right + 1) % 4)     # aimed before the light could be seen
    assert page.evaluate("[mode, game.score]") == ["peli", 0]
    page.evaluate(TAP, right)               # the same drum stroke
    assert page.evaluate("game.score") == 0
    page.evaluate("advance(200)")
    page.evaluate(TAP, right)
    assert page.evaluate("[mode, game.score]") == ["peli", 1]
    drummed = page.evaluate("""() => Array.from({ length: 40 }, () => {
      clearTimeout(endTimer); begin(); lastStamp = Infinity;
      while (mode === 'peli' && game.score < 200) { advance(100); [0, 1, 2, 3].forEach(press); }
      return game.score; })""")
    page.evaluate("clearTimeout(endTimer)")
    assert max(drummed) < 15, drummed


def test_two_thumbs_at_once_both_count(site, page):
    start(page)
    to_lights(page, 2)
    a, b = queue(page)
    boxes = [page.locator(".nappi").nth(i).bounding_box() for i in (a, b)]
    cdp = page.context.new_cdp_session(page)
    pts = [{"x": r["x"] + r["width"] / 2, "y": r["y"] + r["height"] - 8, "id": i} for i, r in enumerate(boxes)]
    cdp.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": pts[:1]})
    cdp.send("Input.dispatchTouchEvent", {"type": "touchMove", "touchPoints": pts})
    cdp.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": pts})
    page.wait_for_function("game.score === 2")
    assert page.evaluate("mode") == "peli"
    cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
    page.wait_for_function("down.size === 0")


def test_a_tap_is_judged_after_the_lights_up_to_its_own_moment(page):
    start(page)
    got = page.evaluate("""() => {
      game.next = 50; lastStamp = 1000;
      catchUp(1050);                        // a light exactly at the step's end has lit
      const lit = game.queue.length;
      press(game.queue[0].c);
      lastStamp = 2000; game.next = game.t + 100;
      catchUp(1990);                        // an older time never turns the round back
      const t = game.t;
      catchUp(2099); const before = game.queue.length;
      catchUp(2101); const after = game.queue.length;
      lastStamp = Infinity;
      return [lit, game.score, game.t - t, before, after]; }""")
    assert got == [1, 1, 101, 0, 1]


def test_lights_in_one_long_step_come_in_time_order_and_stop_at_the_end(page):
    start(page)
    times = page.evaluate("advance(4000), game.queue.map(q => q.t)")
    assert times[0] == 1300 and times == sorted(times) and len(times) == 4
    page.evaluate("advance(60000)")
    assert page.evaluate("[mode, game.queue.length]") == ["virhe", 11]


def test_the_pace_rises_all_the_way_and_no_colour_repeats(page):
    gaps = page.evaluate("Array.from({ length: 200 }, (_, n) => gap(n))")
    assert all(a > b for a, b in zip(gaps, gaps[1:])) and gaps[0] == 900 and 290 < gaps[100] < 330
    assert page.evaluate("Array.from({ length: 300 }, (_, n) => litTime(n) < gap(n)).every(Boolean)")
    row = page.evaluate("(() => { let c = -1; return Array.from({ length: 2000 }, () => c = pick(c)); })()")
    assert all(a != b for a, b in zip(row, row[1:])) and set(row) == {0, 1, 2, 3}
    assert all(400 < row.count(c) < 600 for c in range(4))


def test_a_faster_player_gets_further_and_everyone_loses_in_the_end(page):
    """A player who never errs, but presses at most every `ms` and reacts in 0.35 s."""
    scores = page.evaluate("""() => [450, 300, 200, 150].map(ms => {
      clearTimeout(endTimer); begin(); lastStamp = Infinity;
      let free = 0;
      while (mode === 'peli' && game.score < 2000) {
        advance(10);
        const q = game.queue[0];
        if (mode === 'peli' && q && game.t >= free && game.t - q.t >= 350) { press(q.c); free = game.t + ms; }
      }
      return game.score; })""")
    page.evaluate("clearTimeout(endTimer)")
    assert scores == sorted(scores) and 60 < scores[0] < 110 and 180 < scores[3] < 260, scores


def test_best_is_saved_as_it_is_earned_and_the_round_goes_to_the_list(page):
    page.evaluate("() => { window.sent = []; AiPelitScores.submit = s => sent.push(s); }")
    start(page)
    to_lights(page, 3)
    for c in queue(page):
        page.evaluate(TAP, c)
    assert page.evaluate(f"localStorage.getItem('{BEST}')") == "3"
    page.evaluate("advance(20000)")
    assert page.evaluate("[mode, sent.length]") == ["virhe", 0]   # nothing opens under tapping thumbs
    page.evaluate("dispatchEvent(new Event('pagehide'))")         # leaving now does not lose the score
    assert page.evaluate("[mode, sent]") == ["loppu", [3]]
    page.wait_for_timeout(1700)
    assert page.evaluate("sent") == [3]
    page.reload()
    assert page.locator("#alkuEnnatys").inner_text() == "Ennätys 3"


def test_turning_the_phone_keeps_the_round(page):
    start(page)
    to_lights(page, 2)
    before = page.evaluate("JSON.stringify(game)")
    turn(page, {"width": 740, "height": 360})
    assert page.evaluate("mode") == "peli" and page.evaluate("JSON.stringify(game)") == before
    page.locator(".nappi").nth(queue(page)[0]).click()
    assert page.evaluate("game.score") == 1


def test_a_reload_mid_round_goes_on_with_the_same_score_and_pace(page):
    start(page)
    to_lights(page, 5)
    for c in queue(page)[:4]:
        page.evaluate(TAP, c)
    page.reload()
    page.locator("#jatka").wait_for()
    assert "4" in page.locator("#taukoPisteet").inner_text()
    page.locator("#jatka").click()
    page.evaluate(STILL)
    assert page.evaluate("[mode, game.score, game.shown, game.queue.length]") == ["peli", 4, 5, 0]
    assert page.evaluate(f"localStorage.getItem('{ROUND}')") is None
    to_lights(page, 1)
    page.evaluate(TAP, queue(page)[0])
    assert page.evaluate("game.score") == 5


def test_leaving_the_app_pauses_and_a_broken_save_is_ignored(page):
    start(page)
    to_lights(page, 1)
    page.evaluate("""() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true });
      document.dispatchEvent(new Event('visibilitychange')); }""")
    assert page.evaluate("mode") == "tauko"
    page.evaluate(TAP, 0)
    assert page.evaluate("[mode, game.score]") == ["tauko", 0]
    page.evaluate("delete document.hidden")
    page.locator("#alusta").click()
    page.evaluate(STILL)
    assert page.evaluate("[mode, game.shown]") == ["peli", 0]
    page.evaluate("mode = 'loppu'")
    page.evaluate(f"localStorage.setItem('{ROUND}', '{{\"score\":9,\"shown\":\"x\"}}'); localStorage.setItem('{BEST}', '\"x\"')")
    page.reload()
    assert page.evaluate("[mode, best]") == ["alku", 0]


@pytest.mark.parametrize("w,h", [(360, 640), (360, 740), (390, 844), (740, 360)])
def test_everything_fits_and_the_chips_are_clear_of_the_machine(page, w, h):
    page.set_viewport_size({"width": w, "height": h})
    inside = """sel => { const r = document.querySelector(sel).getBoundingClientRect();
      return r.width > 0 && r.left >= 0 && r.top >= 0 && r.right <= innerWidth + .5 && r.bottom <= innerHeight + .5; }"""
    assert page.evaluate(inside, "#alku .kortti")
    start(page)
    to_lights(page, 1)
    for sel in ["#naytto", "#jono", "#kone"]:
        assert page.evaluate(inside, sel), sel
    got = page.evaluate("""() => {
      const box = e => e.getBoundingClientRect(), hit = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
      const own = [...document.querySelectorAll('#naytto, #jono, #kone')].map(box);
      const chips = [...document.body.children].filter(e => e.id !== 'peli' && e.tagName !== 'SCRIPT' && box(e).width && box(e).height < innerHeight / 2);
      return { chips: chips.length, overlap: chips.some(c => own.some(o => hit(box(c), o))),
        domes: napit.every(n => { const k = box(n.firstChild), o = box(n); return k.width >= 60 && k.left >= o.left && k.right <= o.right && k.bottom <= innerHeight; }) }; }""")
    assert got["chips"] >= 1 and not got["overlap"] and got["domes"], got
    page.evaluate("game.score = 123; best = 200; advance(60000)")
    page.locator("#uudestaan").wait_for()
    assert page.evaluate(inside, "#loppu .kortti")
    page.evaluate("mode = 'peli'; pause()")
    assert page.evaluate(inside, "#tauko .kortti")


def test_single_player_only():
    html = (ROOT / URL / "index.html").read_text(encoding="utf-8")
    assert "rooms.js" not in html and not re.search("kaver|huone", html, re.I)
    assert len(json.loads((ROOT / "games/nelja-varia/game.json").read_text())["versions"]) >= 1
