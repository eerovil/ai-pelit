"""Skuutti v2: recorded sounds from the shared library public/lib/aanet-2/ (#228). v2 plays as
v1 did (pumping, airs, tricks, falls, the clock and unlocks), and those tests run here too."""

import pytest

from conftest import ROOT, turn

URL = "games/skuutti/v7/"
SOUNDS = ['suhahdus', 'lasku', 'onnistui', 'rima', 'voitto', 'tappio', 'rullaus']

# Every AiPelitAanet.play() call, with whether it played, in window.heard.
SPY = """() => {
  // Exercise the original library when the generated cue is unavailable.
  window.AiPelitTausta = undefined;
  window.heard = [];
  const real = AiPelitAanet.play;
  AiPelitAanet.play = (name, o) => { const ok = real(name, o); heard.push([name, ok]); return ok; };
}"""

# Rides as a good player would: a finger down while rolling down, let go in the curve on the way
# up; returns when the n-th air starts (or null). The page's own loop is stopped first, so every
# step is the test's.
RIDE = """([nAir, pumpIt]) => {
  const dt = 1 / 60; let airs = 0;
  for (let i = 0; i < 60 * 40; i++) {
    if (phase === 'ride') {
      const p = at(P.s), up = Math.sign(P.v) === Math.sign(P.s) && P.v !== 0;
      if (!up && !crouch) { crouch = true; crouchT = 0; }
      if (pumpIt && up && crouch && p.th > 0.5) pump();
    }
    const was = phase; step(dt);
    if (was === 'ride' && phase === 'air' && ++airs === nAir) return { vy: P.vy, airMax: P.airMax, t: i * dt };
    if (phase === 'air' && airs < nAir) { while (phase === 'air') step(dt); }
  }
  return null;
}"""
# Asks the tricks at the given share of the air, then flies until the landing.
AIR = """([tricks, at]) => {
  const dt = 1 / 60;
  while (phase === 'air' && P.airT < P.airMax * at) step(dt);
  const took = tricks.map(t => trick(t));
  while (phase === 'air') step(dt);
  return { took, phase, lastLand, points };
}"""


def open_game(site, context, best=None):
    site.build(ROOT / "games")
    page = context.new_page()
    if best is not None:
        page.goto(site.url + URL)
        page.evaluate(f"localStorage.setItem('ai-pelit:skuutti:ennatys', '{best}')")
    page.goto(site.url + URL)
    page.evaluate("requestAnimationFrame = () => 0")
    page.wait_for_timeout(50)
    page.errors = []
    page.on("pageerror", lambda e: page.errors.append(str(e)))
    return page


def start(page):
    page.click("#go")
    assert page.evaluate("[phase, timeLeft, points]") == ["ride", 60, 0]


def begin(site, context, best=None):
    page = open_game(site, context, best)
    start(page)   # the tap on "Aja!" turns sound on
    page.evaluate(SPY)
    # polling: wait_for_function checks again on animation frames by default, and open_game
    # stubbed those away, so a first check that came too early would never be repeated.
    page.wait_for_function(f"{SOUNDS}.every(AiPelitAanet.ready)", timeout=10000, polling=50)
    page.wait_for_function("AiPelitAanet.play('lasku', { vol: 0 })", timeout=5000, polling=50)
    page.evaluate("heard.splice(0)")
    return page


def played(page):
    return [n for n, ok in page.evaluate("heard.splice(0)") if ok]


def test_pumps_and_the_take_off_whoosh_and_a_clean_trick_lands_with_a_clack_and_a_chime(site, context):
    page = begin(site, context)
    page.evaluate(RIDE, [3, True])
    # The pumps and the take-offs whoosh, and the airs without a trick land with a clack only.
    assert set(played(page)) == {"suhahdus", "lasku"}
    r = page.evaluate(AIR, [["up"], 0.2])
    assert r["lastLand"]["clean"]
    assert played(page) == ["suhahdus", "lasku", "onnistui"]
    assert page.errors == []


def test_a_wobble_is_only_its_landing_and_a_fall_a_clatter(site, context):  # #337: no ooh
    page = begin(site, context)
    page.evaluate(RIDE, [3, True])
    played(page)
    # A barspin a little short at the wheels' touch: a wobble.
    page.evaluate("P.asked = ['bar']; P.barTo = 1; P.bar = 0.85; P.h = 0; P.vy = -1; land()")
    assert played(page) == ["lasku"]
    page.evaluate(RIDE, [1, True])
    played(page)
    r = page.evaluate(AIR, [["down"], 0.9])
    assert r["phase"] == "down"
    assert played(page) == ["suhahdus", "rima"]


def test_a_record_ends_with_the_win_tune_and_a_run_below_it_with_the_loss_tune(site, context):
    page = begin(site, context)
    page.evaluate("points = 700; timeLeft = 0.01; step(1 / 60)")
    assert played(page) == ["voitto"]
    page.evaluate("startRun(); points = 100; timeLeft = 0.01; step(1 / 60)")
    assert played(page) == ["tappio"]


def test_the_wheels_roll_louder_with_speed_and_go_quiet_in_the_air(site, context):
    page = begin(site, context)
    page.evaluate("P.s = 0; P.v = 3; wheelSound()")
    slow = page.evaluate("[wheels.vol, wheels.rate]")
    page.wait_for_function("wheels.playing()", timeout=5000, polling=50)
    page.evaluate("P.v = 9; wheelSound()")
    fast = page.evaluate("[wheels.vol, wheels.rate]")
    assert fast[0] > slow[0] > 0 and fast[1] > slow[1]
    page.evaluate("phase = 'air'; wheelSound()")
    assert page.evaluate("wheels.vol") == 0
    page.evaluate("phase = 'menu'; wheelSound()")
    assert page.evaluate("wheels.vol") == 0


def test_without_the_library_it_still_plays_with_its_own_beeps(site, context):
    page = open_game(site, context)
    page.evaluate("AiPelitAanet.play = () => false")
    start(page)
    page.evaluate(RIDE, [3, True])
    r = page.evaluate(AIR, [["up", "down"], 0.2])
    assert r["lastLand"]["clean"] and r["points"] > 300
    assert page.errors == []


def test_after_a_run_ends_the_next_run_rolls_again_and_the_end_tune_plays_once(site, context):
    page = begin(site, context)
    page.evaluate("P.s = 0; P.v = 5; wheelSound()")
    page.wait_for_function("wheels.playing()", timeout=5000, polling=50)
    # The run ends while rolling: the wheels go quiet, one tune, nothing more on later steps.
    page.evaluate("points = 0; timeLeft = 0.01; step(1 / 60); for (let i = 0; i < 30; i++) step(1 / 60); wheelSound()")
    assert played(page) == ["tappio"]
    assert page.evaluate("wheels.vol") == 0
    # Again: the same loop rolls once more, it is not started twice.
    page.evaluate("const w = wheels; startRun(); P.s = 0; P.v = 5; wheelSound(); window.same = w === wheels")
    assert page.evaluate("[same, wheels.vol > 0]") == [True, True]


# v1's play, unchanged in v2.
def test_the_menu_lists_the_open_and_locked_tricks_and_starts_a_run(site, context):
    page = open_game(site, context)
    assert page.inner_text("#tricks").split("\n") == [
        "↑ Barspin: pyyhkäise ylös", "↓ Tailwhip: pyyhkäise alas",
        "🔒 360: ennätys 600 p", "🔒 Takavoltti: ennätys 1500 p",
    ]
    assert page.locator("#colors button:not([disabled])").count() == 2
    start(page)


def test_pumping_takes_you_over_the_coping_and_rolling_alone_does_not(site, context):
    page = open_game(site, context)
    start(page)
    assert page.evaluate(RIDE, [1, False]) is None
    page.evaluate("startRun()")
    first = page.evaluate(RIDE, [1, True])
    assert first and first["t"] < 4
    # A few good pumps more and the air is as big as it gets, about a second and a half.
    later = page.evaluate(RIDE, [3, True])
    assert 1.3 < later["airMax"] < 1.6


def test_a_trick_finished_before_the_landing_scores_and_one_left_late_is_a_fall(site, context):
    page = open_game(site, context)
    start(page)
    page.evaluate(RIDE, [3, True])
    r = page.evaluate(AIR, [["up", "down"], 0.2])
    assert r["took"] == [True, True] and r["phase"] == "ride"
    assert r["lastLand"]["name"] == "Barspin + Tailwhip" and r["lastLand"]["clean"]
    assert r["points"] > 300
    # A tailwhip asked just before the wheels touch is still turning: a fall, then back in.
    page.evaluate(RIDE, [1, True])
    r = page.evaluate(AIR, [["down"], 0.9])
    assert r["phase"] == "down" and r["lastLand"] == {"crash": "kesken"}
    assert page.evaluate("for (let i = 0; i < 120; i++) step(1 / 60); [phase, Math.abs(P.s) > 4]") == ["ride", True]


def test_a_rider_stopped_on_the_flat_kicks_off_again(site, context):
    page = open_game(site, context)
    start(page)
    assert page.evaluate("P.s = 0.3; P.v = 0; crouch = true; crouchT = 0.3; pump(); Math.abs(P.v)") > 2


def test_the_same_air_twice_in_a_row_pays_half(site, context):
    page = open_game(site, context)
    start(page)
    page.evaluate(RIDE, [3, True])
    one = page.evaluate(AIR, [["up"], 0.2])["lastLand"]["points"]
    page.evaluate(RIDE, [1, True])
    two = page.evaluate(AIR, [["up"], 0.2])["lastLand"]["points"]
    assert two < one * 0.7


def test_the_360_and_the_back_flip_open_with_the_record_and_go_the_way_of_the_swipe(site, context):
    page = open_game(site, context)
    start(page)
    page.evaluate(RIDE, [3, True])
    assert page.evaluate(AIR, [["left", "right"], 0.2])["took"] == [False, False]
    page = open_game(site, context, best=2000)
    start(page)
    # On both walls: towards the middle of the ramp is a back flip, away from it a 360.
    sides = set()
    for air in range(2):
        page.evaluate(RIDE, [3 if air == 0 else 1, True])
        side = page.evaluate("P.side")
        sides.add(side)
        inward, outward = ("left", "right") if side > 0 else ("right", "left")
        r = page.evaluate(AIR, [[inward] if air == 0 else [outward], 0.1])
        assert r["lastLand"]["name"] == ("Takavoltti" if air == 0 else "360") and r["lastLand"]["clean"], side
    assert sides == {-1, 1}


def test_a_360_and_a_back_flip_in_one_air_both_have_to_turn_all_the_way(site, context):
    page = open_game(site, context, best=2000)
    start(page)
    page.evaluate(RIDE, [3, True])
    # Asked together early, both finish: one air with two tricks.
    r = page.evaluate(AIR, [["left", "right"], 0.05])
    assert r["lastLand"]["name"] == "360 + Takavoltti" and r["lastLand"]["clean"]
    # Asked together late, neither undoes the other: the back flip is not done, so a fall.
    page.evaluate(RIDE, [1, True])
    r = page.evaluate(AIR, [["left", "right"], 0.7])
    assert r["phase"] == "down" and r["lastLand"] == {"crash": "kesken"}


def test_a_real_swipe_on_the_screen_is_a_trick(site, context):
    page = open_game(site, context)
    start(page)
    page.evaluate(RIDE, [3, True])
    page.evaluate("for (let i = 0; i < 6; i++) step(1 / 60)")
    page.mouse.move(180, 400)
    page.mouse.down()
    page.mouse.move(180, 330, steps=4)
    page.mouse.up()
    assert page.evaluate("[P.barTo, P.asked]") == [1, ["bar"]]


def test_two_fingers_crouch_until_both_lift_and_a_second_finger_can_swipe(site, context):
    page = open_game(site, context)
    start(page)
    page.evaluate(RIDE, [3, True])
    page.evaluate("for (let i = 0; i < 6; i++) step(1 / 60)")
    ev = "([type, id, x, y]) => c.dispatchEvent(new PointerEvent(type, { pointerId: id, clientX: x, clientY: y, bubbles: true }))"
    page.evaluate(ev, ["pointerdown", 1, 100, 500])
    page.evaluate(ev, ["pointerdown", 2, 250, 500])
    page.evaluate(ev, ["pointermove", 2, 250, 560])
    page.evaluate(ev, ["pointerup", 1, 100, 500])
    assert page.evaluate("[crouch, P.whipTo]") == [True, 1]
    page.evaluate(ev, ["pointerup", 2, 250, 560])
    assert page.evaluate("crouch") is False


def test_turning_the_phone_mid_run_keeps_the_run(site, context):
    page = open_game(site, context)
    start(page)
    page.evaluate(RIDE, [2, True])
    before = page.evaluate("[phase, P.s, P.h, points, timeLeft]")
    turn(page, {"width": 740, "height": 360})
    assert page.evaluate("[phase, P.s, P.h, points, timeLeft]") == before
    # Checked on a timer: after the turn this headless page drew no frame to check on (seen on main, #337).
    page.wait_for_function("wide && W === 740", polling=100)
    page.evaluate("draw()")


def test_time_up_ends_the_run_saves_the_record_and_opens_what_it_reached(site, context):
    page = open_game(site, context)
    start(page)
    page.evaluate("points = 700; timeLeft = 0.01; step(1 / 60)")
    assert page.evaluate("phase") == "menu"
    assert page.inner_text("#result") == "Uusi ennätys! 700 p"
    assert page.inner_text("#unlocked") == "🔓 Avattu: 360, Vihreä skuutti"
    assert page.evaluate("localStorage.getItem('ai-pelit:skuutti:ennatys')") == "700"
    assert "↔ 360: pyyhkäise sivulle rampista ulospäin" in page.inner_text("#tricks")
    assert page.inner_text("#go") == "Uudestaan"


def test_an_air_under_way_when_time_runs_out_still_lands_and_counts(site, context):
    page = open_game(site, context)
    start(page)
    page.evaluate(RIDE, [3, True])
    page.evaluate("timeLeft = 0.01")
    r = page.evaluate(AIR, [["up"], 0.2])
    assert r["phase"] == "menu"
    assert page.evaluate("lastResult.points") > 0


def test_a_picked_colour_is_kept(site, context):
    page = open_game(site, context, best=400)
    page.locator("#colors button").nth(2).click()
    assert page.evaluate("localStorage.getItem('ai-pelit:skuutti:vari')") == "2"
    page.reload()
    assert page.evaluate("colorIx") == 2


def test_the_menu_fits_upright_and_sideways(site, context, browser):
    site.build(ROOT / "games")
    for w, h in [(360, 640), (390, 844), (740, 360)]:
        ctx = browser.new_context(viewport={"width": w, "height": h})
        page = ctx.new_page()
        page.goto(site.url + URL)
        page.evaluate("localStorage.setItem('ai-pelit:skuutti:ennatys', '700')")
        page.goto(site.url + URL)
        page.evaluate("lastResult = { points: 700, record: true, opened: ['360', 'Vihreä skuutti'] }; showMenu()")
        box = page.locator("#go").bounding_box()
        assert box["y"] >= 0 and box["y"] + box["height"] <= h, (w, h)
        assert page.evaluate("document.getElementById('menu').scrollHeight <= innerHeight + 1"), (w, h)
        ctx.close()


# #414: the loop draws only during a run, and the still scene only once for each size.
# Counts the draws of the page's real loop, which open_game() stops.
LIVE = """() => { window.draws = 0; const d = draw; window.draw = () => { draws++; d(); }; }"""


def live_game(site, context):
    site.build(ROOT / "games")
    page = context.new_page()
    page.goto(site.url + URL)
    page.evaluate(LIVE)
    page.wait_for_function("!asked")
    page.errors = []
    page.on("pageerror", lambda e: page.errors.append(str(e)))
    return page


def draws_in(page, ms=300):
    page.evaluate("draws = 0")
    page.wait_for_timeout(ms)
    return page.evaluate("draws")


def keeps_drawing(page):
    """The loop is alive, however slowly a busy host gives it frames: a run draws only 30 a second,
    and a window just resized may give none for a moment, so a count over a fixed time says little."""
    page.evaluate("draws = 0")
    page.wait_for_function("draws > 3", timeout=5000, polling=50)


def test_the_menu_draws_nothing_until_something_changes(site, context):
    page = live_game(site, context)
    assert draws_in(page) == 0
    # A picked colour shows on the rider behind the menu: one picture, then still again.
    page.evaluate("draws = 0")
    page.locator("#colors button").nth(1).click()
    page.wait_for_function("draws > 0 && !asked")
    assert draws_in(page) == 0
    assert page.errors == []


def test_a_run_keeps_drawing_and_its_end_stops_the_loop_with_the_wheels_quiet(site, context):
    page = live_game(site, context)
    page.click("#go")
    keeps_drawing(page)
    page.evaluate("P.s = 0; P.v = 5; wheelSound()")
    page.evaluate("timeLeft = 0.001")
    page.wait_for_function("phase === 'menu' && !asked")
    assert draws_in(page) == 0
    assert page.evaluate("!wheels || wheels.vol === 0")
    # The next run moves from where it starts, with no jump for the time spent in the menu.
    page.wait_for_timeout(300)
    page.click("#go")
    assert page.evaluate("timeLeft") > 59.8
    keeps_drawing(page)


def test_a_run_leaves_the_still_scene_alone_and_a_new_size_draws_it_again(site, context):
    page = live_game(site, context)
    page.evaluate("""() => {
      window.scenes = 0; const d = drawScene; window.drawScene = v => { scenes++; d(v); };
    }""")
    page.click("#go")
    keeps_drawing(page)
    assert page.evaluate("scenes") == 0
    turn(page, {"width": 740, "height": 360})
    page.wait_for_function("scenes === 1 && W === 740", polling=100)
    assert page.evaluate("[scene.width, scene.height]") == page.evaluate("[c.width, c.height]")


def test_coming_back_to_the_page_draws_the_menu_again(site, context):
    page = live_game(site, context)
    page.evaluate("draws = 0; document.dispatchEvent(new Event('visibilitychange'))")
    page.wait_for_function("draws === 1 && !asked && sceneDrawn")
    assert draws_in(page) == 0


def test_a_run_coming_back_and_turning_at_once_keeps_one_loop_going(site, context):
    page = live_game(site, context)
    page.evaluate("""() => {
      window.waiting = 0; window.most = 0;
      const raf = requestAnimationFrame;
      window.requestAnimationFrame = f => {
        most = Math.max(most, ++waiting);
        return raf(t => { waiting--; f(t); });
      };
    }""")
    page.click("#go")
    keeps_drawing(page)
    page.evaluate("""() => {
      most = 0;
      document.dispatchEvent(new Event('visibilitychange'));
      window.dispatchEvent(new Event('pageshow'));
      window.dispatchEvent(new Event('resize'));
      document.dispatchEvent(new Event('visibilitychange'));
    }""")
    turn(page, {"width": 740, "height": 360})
    keeps_drawing(page)
    assert page.evaluate("[most, phase]") == [1, "ride"]
    # A long gap in the frames, as after a hidden page, costs the run at most 0.1 s.
    left = page.evaluate("timeLeft")
    page.evaluate("lastT -= 30000")
    page.wait_for_timeout(100)
    assert page.evaluate("timeLeft") > left - 1
    assert page.errors == []


@pytest.mark.parametrize("hz", [60, 90, 120, 144])
def test_a_run_draws_30_pictures_a_second_and_steps_60_on_any_screen(site, context, hz):
    page = open_game(site, context)
    start(page)
    got = page.evaluate("""hz => {
      let draws = 0, steps = 0;
      const d = draw, s = step;
      window.draw = () => { draws++; d(); };
      window.step = dt => { steps++; s(dt); };
      let t = lastT; acc = 0; owed = false;
      for (let i = 0; i < hz; i++) { t += 1000 / hz; frame(t); }   // one second
      const drawn = [draws, steps];
      // A picture owed for another reason, such as a new size, is drawn at once.
      draws = 0; acc = 0; ask(); frame(lastT);
      return [...drawn, draws];
    }""", hz)
    assert 28 <= got[0] <= 31, got
    assert 59 <= got[1] <= 61, got
    assert got[2] == 1
    assert page.errors == []


def test_the_strip_is_written_again_only_when_its_text_changes(site, context):
    page = open_game(site, context)
    start(page)
    page.evaluate("""() => {
      window.strips = 0; const d = drawStrip; window.drawStrip = y => { strips++; d(y); };
      draw();
    }""")
    page.evaluate("strips = 0; draw(); draw(); draw()")
    assert page.evaluate("strips") == 0
    page.evaluate("points = 120; draw(); draw()")
    assert page.evaluate("strips") == 1
    page.evaluate("timeLeft -= 1; draw()")
    assert page.evaluate("strips") == 2


def test_the_game_canvas_shows_the_scene_through_it_and_the_rider_and_strip_on_it(site, context):
    page = open_game(site, context)
    start(page)
    page.evaluate("draw()")
    px = """([cv, u, v]) => Array.from(document.getElementById(cv).getContext('2d')
      .getImageData(u * DPR, v * DPR, 1, 1).data)"""
    assert page.evaluate(px, ["c", 180, 10])[3] == 0                 # clear over the sky
    assert page.evaluate(px, ["scene", 180, 10])[2] > 200            # the sky, blue
    y = page.evaluate("(wide ? SAFE_T + 6 : SAFE_T + 46) + 2")
    assert page.evaluate(px, ["c", 180, y])[3] > 100                 # the strip
    assert page.errors == []


# #337: no crowd noise; #355: on aanet-5, the sounds Eero found too loud softer.
from test_hiljaiset_aanet import opens_and_plays_with_the_quiet_library, real  # noqa: F401


def test_it_opens_and_plays_with_the_quiet_library(real, context):
    opens_and_plays_with_the_quiet_library(real, context, "games/skuutti/v7")
