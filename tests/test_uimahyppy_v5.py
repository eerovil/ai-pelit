"""Uimahyppy v1 (#516): diving from a higher board or platform each dive (1 m, 3 m, 5 m, 7.5 m, 10 m).
On a springboard the diver bounces as on Trampoliini: a finger on the screen bends the knees and its
lift pushes, best at the board's lowest moment. "↻ Voltti" takes off; in the air it (or a finger)
held tucks into somersaults, "🌀 Kierre" held twists, letting go opens before the water. Five judges
score the entry and the meet (kisa.js) sums every dive's points."""

import math

from conftest import turn
from test_hiljaiset_aanet import cheer_is_quiet, opens_and_plays_with_the_quiet_library, real  # noqa: F401

URL = "games/uimahyppy/v5"


def test_it_opens_and_plays_with_the_quiet_library(real, context):
    opens_and_plays_with_the_quiet_library(real, context, URL)


def test_the_cheer_chime_is_quiet():
    cheer_is_quiet(URL)


def open_game(real, context):
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(f"{real.url}{URL}/")
    page.wait_for_function("typeof judge === 'function' && typeof K !== 'undefined'")
    return page, errors


def my_turn(page, height=None):
    """Starts a meet alone and runs it on to this phone's first dive, the diver ready on the board
    (or on HEIGHTS[height], as a later round would put it)."""
    page.click("#go")
    page.wait_for_function("th !== null")
    for _ in range(60):
        if page.evaluate("th && th.mine"):
            break
        page.evaluate("if (th && !th.mine && th.phase !== 'water') th.t = 99")
        page.wait_for_timeout(250)
    if height is not None:
        page.evaluate(f"(h => {{ th.hgt = h; BOARD_Y = h.m; BOARD = !!h.board; frameScene(); }})(HEIGHTS[{height}])")
    page.evaluate("th.t = 99")
    page.wait_for_function("th.phase === 'ready'")


def button(page, act):
    box = page.locator(f"#pad [data-act={act}]").bounding_box()
    return box["x"] + box["width"] / 2, box["y"] + box["height"] / 2


def bounce(page, pushes, size):
    """Starts the bounce with one lift of the finger, then holds the finger through each landing and
    lifts it in the middle of the press (0.15 s). Returns the speeds off the board."""
    w, h = size
    page.mouse.move(w / 2, h / 3)
    page.mouse.down()
    page.wait_for_timeout(60)
    page.mouse.up()
    speeds = []
    for _ in range(pushes):
        page.wait_for_function("th.b && !th.b.air", polling=5)
        page.mouse.down()
        page.wait_for_function("th.b.air || th.b.tc >= 0.15", polling=5)
        page.mouse.up()
        page.wait_for_function("th.b.air", polling=5)
        speeds.append(page.evaluate("th.b.v"))
    return speeds


def dive(page, size, somersaults=1.5):
    """Bounces high, takes off with Voltti held and lets go near the given somersaults."""
    if page.evaluate("BOARD"):
        bounce(page, 5, size)
        page.wait_for_function("th.b && !th.b.air && th.b.tc > 0.1", polling=5)
    page.mouse.move(*button(page, "voltti"))
    page.mouse.down()
    page.wait_for_function("th.phase === 'dive'", polling=5)
    page.wait_for_function(f"th.d.a > {somersaults * 2} * Math.PI - 1.2 || th.d.y < 2", polling=5)
    page.mouse.up()
    page.wait_for_function("th.phase === 'water'", timeout=5000)
    return page.evaluate("th.res")


def test_the_judges_like_a_straight_open_entry_from_high(real, context):
    page, errors = open_game(real, context)
    r = page.evaluate("""() => {
      const fixed = () => 0.25;   // gauss() of 0: every judge gives the same
      return {
        clean: judge(3 * Math.PI, 0, 0, HMAX, fixed),
        off: judge(3 * Math.PI + 30 * DEG, 0, 0, HMAX, fixed),
        tucked: judge(3 * Math.PI, 0, 1, HMAX, fixed),
        low: judge(3 * Math.PI, 0, 0, 0.3, fixed),
        flat: judge(2.5 * Math.PI, 0, 0, HMAX, fixed),
        back: judge(3.5 * Math.PI, 0, 0, HMAX, fixed),
        twist: judge(3 * Math.PI, 2 * Math.PI, 0, HMAX, fixed),
        feet: judge(0, 0, 0, HMAX, fixed),
        spun: judge(0, 4 * Math.PI, 0, HMAX, fixed),
        lots: judge(Math.PI, 3 * Math.PI, 0, HMAX, fixed),
        hard: judge(5 * Math.PI, 0, 0, HMAX, fixed),
      };
    }""")
    c = r["clean"]
    assert c["halves"] == 3 and c["dd"] == 2.0 and c["name"] == "1½ voltin hyppy" and not c["why"]
    assert c["judges"] == [10, 10, 10, 10, 10] and c["pts"] == 60
    assert r["off"]["pts"] < c["pts"] and r["tucked"]["pts"] < r["off"]["pts"]
    assert r["low"]["pts"] < c["pts"]
    # Flat on the water: on the belly face down, on the back face up, and hardly any points.
    assert r["flat"]["why"] == "Mahalasku!" and r["flat"]["pts"] < 15
    assert r["back"]["why"] == "Selkälasku!"
    # Twists and more somersaults make it harder, so a clean one scores more.
    assert r["twist"]["tw"] == 2 and r["twist"]["dd"] == 2.4 and r["twist"]["name"] == "1½ voltin hyppy, 1 kierre"
    assert r["twist"]["pts"] > c["pts"]
    assert r["feet"]["name"] == "Suora hyppy" and r["feet"]["dd"] == 1.0
    # #521 helper check: a twist counts only with a somersault to go with it (a half twist per half
    # somersault), so holding Kierre down a straight fall earns nothing.
    assert r["spun"]["tw"] == 4 and r["spun"]["dd"] == 1.0
    assert r["lots"]["tw"] == 3 and r["lots"]["dd"] == 1.6  # ½ somersault: only ½ twist counts
    assert r["hard"]["dd"] == 2.6 and r["hard"]["name"] == "2½ voltin hyppy"
    # The highest and lowest judge are left out.
    mid = page.evaluate("""() => { let i = 0; const seq = [0.9, 0.1, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5];
      const g = judge(3 * Math.PI, 0, 0, HMAX, () => seq[i++ % seq.length]); return g; }""")
    js = sorted(mid["judges"])
    assert abs(mid["pts"] - round(sum(js[1:4]) * mid["dd"], 2)) < 1e-9
    assert errors == []


def test_a_clean_two_and_a_half_needs_the_highest_bounce(real, context):
    # The flight from a low bounce is too short to turn 2½ somersaults and open: the bounce matters.
    page, _ = open_game(real, context)
    r = page.evaluate("""() => {
      const fly = (h, hold) => {
        const a = { phase: 'dive', t: 0, d: { x: FOOT_X, y: BOARD_Y + HIP, vx: VX, vy: Math.sqrt(2 * G * h), a: 0.1, w: 0, k: 0, h }, drops: [], mine: false };
        const saved = enter; let res = null;
        enter = (_, r) => { res = r; a.phase = 'water'; };
        for (let t = 0; a.phase === 'dive' && t < 5; t += 1 / 60) { flipHeld = t < hold; stepDive(a, 1 / 60); }
        enter = saved; flipHeld = false;
        return res;
      };
      const best = h => { let b = null; for (let hold = 0; hold < 1.6; hold += 0.01) { const r = fly(h, hold); if (r && r.halves === 5 && r.err < 20 && (!b || r.pts > b.pts)) b = r; } return b; };
      return { high: best(HMAX), low: best(0.3) };
    }""")
    assert r["high"] is not None and r["high"]["pts"] > 55
    assert r["low"] is None


def test_the_computer_never_dives_past_a_good_players_best(real, context):
    page, _ = open_game(real, context)
    # The player's best clean dive at each height, judges of no scatter (simulated every hold and
    # twist, #521 review), and the computer's caps under them.
    best = [66, 74.1, 78, 84, 84]
    caps = page.evaluate("CPU_CAP")
    assert all(c < b for c, b in zip(caps, best)) and len(caps) == 5
    for r in range(1, 6):
        marks = page.evaluate(f"Array.from({{ length: 20000 }}, () => cpuMark({{ skill: 62 }}, {{ round: {r} }}))")
        assert max(marks) <= caps[r - 1] and min(marks) >= 3
        assert max(marks) > caps[r - 1] - 1.5
    low = page.evaluate("Array.from({ length: 5000 }, () => cpuMark({ skill: 30 }, { round: 2 }))")
    assert 27 < sum(low) / len(low) < 31
    # Higher up it scores more, as the player can: the 10 m platform's dives a fifth more.
    high = page.evaluate("Array.from({ length: 5000 }, () => cpuMark({ skill: 30 }, { round: 5 }))")
    assert 34 < sum(high) / len(high) < 38


def test_each_dive_is_from_higher_up(real, context):
    # Eero's choice: the 1 m and the 3 m springboard, then the 5, 7.5 and 10 m platforms.
    page, errors = open_game(real, context)
    page.click("#go")
    page.wait_for_function("th !== null")
    seen = page.evaluate("""() => [1, 2, 3, 4, 5].map(r => { const h = heightOf(r); return [h.m, !!h.board, heightName(h)]; })""")
    assert seen == [[1, True, "1 m lauta"], [3, True, "3 m lauta"], [5, False, "5 m taso"],
                    [7.5, False, "7,5 m taso"], [10, False, "10 m taso"]]
    # The turn takes its height from the meet's round, on every phone the same.
    assert page.evaluate("[th.hgt.m, BOARD_Y, BOARD]") == [1, 1, True]
    page.evaluate("K.comp.round = 4; newTurn(K.mine(), false, K.comp.seq)")
    assert page.evaluate("[th.hgt.m, BOARD_Y, BOARD]") == [7.5, 7.5, False]
    # The whole 10 m dive fits upright: the top of the jump above the water, under the score bar.
    page.evaluate("K.comp.round = 5; newTurn(K.mine(), false, K.comp.seq)")
    assert page.evaluate("camAim() === 0 && sy(BOARD_Y + HIP + 1.9) > hudTop + 64 && sy(0) < ctrlTop - 10")
    assert errors == []


def test_a_platform_dive_has_no_bounce(real, context):
    page, errors = open_game(real, context)
    my_turn(page, height=4)
    # Voltti jumps straight off into the tuck.
    page.mouse.move(*button(page, "voltti"))
    page.mouse.down()
    page.wait_for_function("th.phase === 'dive'", polling=5)
    assert page.evaluate("th.b") is None
    page.wait_for_timeout(250)
    assert page.evaluate("th.d.k") > 0.9
    page.mouse.up()
    page.wait_for_function("th.phase === 'water'", timeout=5000)
    # From 10 m the judges do not mark it down for height, as they do a low bounce.
    assert page.evaluate("th.res.halves") >= 1
    assert errors == []


def test_the_meet_sums_every_dive(real, context):
    page, errors = open_game(real, context)
    r = page.evaluate("""() => {
      const F = K.F, c = { throwers: [
        { id: 'a', marks: [40, 41.5, 30] }, { id: 'b', marks: [60, 20, 20] }, { id: 'c', marks: [] }, { id: 'd', marks: [50, 0, 0] }] };
      return { order: F.standings(c).map(t => t.id), best: c.throwers.map(F.bestOf), missed: F.missed, rounds: F.ROUNDS, cut: F.CUT };
    }""")
    assert r["order"] == ["a", "b", "d", "c"]
    assert r["best"] == [111.5, 100, -2, 50]
    assert r["missed"] == 0 and r["rounds"] == 5 and r["cut"] == 3
    # The board's right column says the points are summed.
    texts = page.evaluate("""() => {
      K.solo(); const seen = [];
      const g = document.createElement('canvas').getContext('2d'), ft = g.fillText;
      g.fillText = function (s, ...r) { seen.push(s); return ft.call(this, s, ...r); };
      K.drawBoard(g, false, { w: 360, top: 100, bottom: 700 });
      return seen;
    }""")
    assert "YHT." in texts and "PARAS" not in texts
    assert errors == []


def test_pushes_in_time_bounce_higher_and_voltti_dives(real, context):
    page, errors = open_game(real, context)
    my_turn(page)
    # A finger on the screen bends the knees before the push.
    page.mouse.move(180, 250)
    page.mouse.down()
    page.wait_for_timeout(150)
    assert page.evaluate("bend") > 0.8 and page.evaluate("pose(th).knee") > 0.3
    page.mouse.up()
    page.wait_for_function("th.phase === 'bounce'")
    speeds = bounce(page, 4, (360, 740))
    assert speeds[-1] > speeds[0] + 1.2, speeds
    assert all(b >= a for a, b in zip(speeds, speeds[1:])), speeds
    page.wait_for_function("th.b && !th.b.air && th.b.tc > 0.1", polling=5)
    page.mouse.move(*button(page, "voltti"))
    page.mouse.down()
    page.wait_for_function("th.phase === 'dive'", polling=5)
    assert page.evaluate("th.d.h") > 1.2
    page.wait_for_timeout(250)
    assert page.evaluate("th.d.k") > 0.9   # tucked while Voltti stays down
    page.wait_for_function("th.d.a > 3 * Math.PI - 1.2 || th.d.y < 1.2", polling=5)
    page.mouse.up()
    page.wait_for_timeout(200)
    assert page.evaluate("th.phase === 'water' || th.d.k < 0.1")
    page.wait_for_function("th.phase === 'water'", timeout=5000)
    res = page.evaluate("th.res")
    assert res["halves"] >= 2 and res["pts"] > 20, res
    # Its points go to the meet once the splash has settled.
    page.wait_for_function("K.mine().marks.length === 1", timeout=8000)
    assert page.evaluate("K.mine().marks[0]") == res["pts"]
    assert errors == []


def test_pushes_off_the_beat_or_none_bounce_lower(real, context):
    page, errors = open_game(real, context)
    my_turn(page)
    top = bounce(page, 4, (360, 740))[-1]
    # No push on the next press: the bounce dies down.
    page.wait_for_function("th.b && !th.b.air", polling=5)
    page.wait_for_function("th.b.air", polling=5)
    none = page.evaluate("th.b.v")
    assert none < top * 0.85
    assert page.evaluate("th.phase") == "bounce"
    # A push at the very start of the press is too early, and says so: it adds less than one on the beat.
    # The early message requires a lift within 20 ms of contact. Run to contact
    # and dispatch the lift in the same frame so browser round trips cannot delay it.
    early, message, timing = page.evaluate("""() => {
      const b = th.b;
      const finger = type => {
        const e = new PointerEvent(type, {pointerId: 7, bubbles: true, clientX: 180, clientY: 240});
        lastT = e.timeStamp;
        c.dispatchEvent(e);
      };
      finger('pointerdown');
      for (let i = 0; i < 240 && b.air; i++) step(1 / 120);
      finger('pointerup');
      const timing = b.push;
      for (let i = 0; i < 60 && !b.air; i++) step(1 / 120);
      return [b.v, pop && pop.text, timing];
    }""")
    assert timing == 0
    assert early < none * 0.9 + 1.2 * 0.7
    assert message == "Liian aikaisin"
    r = page.evaluate("[pushQuality(0.15), pushQuality(0.11), pushQuality(0.0), pushQuality(0.3)]")
    assert r[0] == 1 and r[1] == 1 and r[2] < 0.6 and r[3] < 0.6
    assert errors == []


def test_a_push_just_before_the_landing_counts(real, context):
    # As on Trampoliini: up to 0.12 s before the feet are back on the board, a push counts from its moment.
    page, errors = open_game(real, context)
    my_turn(page)
    r = page.evaluate("""() => {
      startBounce(th);
      const b = th.b;
      b.vy = -3; b.fy = 0.2;   // 0.06 s from the board
      const early = push(th), at = b.early;
      b.vy = -3; b.fy = 2; b.early = null;   // far above it: no push
      const far = push(th);
      return { early, at, far };
    }""")
    assert r["early"] is True and -0.12 < r["at"] < 0 and r["far"] is False
    assert errors == []


def test_kierre_held_twists(real, context):
    page, errors = open_game(real, context)
    my_turn(page, height=2)
    page.mouse.move(*button(page, "voltti"))
    page.mouse.down()
    page.mouse.up()
    page.wait_for_function("th.phase === 'dive'", polling=5)
    page.evaluate("flipHeld = true")   # as a second thumb on Voltti would
    page.mouse.move(*button(page, "kierre"))
    # Each frame advances by at most 50 ms. Hold for 300 ms of the dive even on a busy host.
    page.evaluate("document.querySelector('[data-act=kierre]').addEventListener('pointerdown', () => { window.twistStart = clock; }, {once: true})")
    page.mouse.down()
    page.wait_for_function("clock - window.twistStart >= 0.3", timeout=5000)
    w, k = page.evaluate("[th.d.w, th.d.k]")
    assert w > 1
    # A twist needs a straight body: with Voltti held too, the diver is open while Kierre is.
    assert k < 0.05
    page.mouse.up()
    page.wait_for_function("th.phase === 'water'", timeout=5000)
    r = page.evaluate("[th.d.w, th.res.tw]")
    # Let go, the twist finished on a half turn.
    assert abs(r[0] - r[1] * math.pi) < 0.05 and r[1] >= 1
    assert errors == []


def test_on_its_side_it_fits_and_dives(real, context):
    page, errors = open_game(real, context)
    turn(page, {"width": 740, "height": 360})
    page.wait_for_timeout(300)
    assert page.evaluate("document.getElementById('menu').scrollHeight <= innerHeight")
    my_turn(page)
    # The 1 m dive fits between the score bar and the bottom: the top of the highest hop, the water.
    assert page.evaluate("sy(BOARD_Y + HIP + HMAX + 0.8) > hudTop + 36 && sy(0) < sceneB - 10")
    # The buttons sit in the lower corners, clear of the middle.
    vb, kb = (page.locator(f"#pad [data-act={a}]").bounding_box() for a in ("voltti", "kierre"))
    assert kb["x"] < 40 and vb["x"] + vb["width"] > 700 and vb["y"] > 250 and vb["width"] < 130
    res = dive(page, (740, 360))
    assert res["pts"] > 0
    # From the 10 m platform the camera follows the diver down, so it is not drawn tiny.
    page.wait_for_function("K.mine().marks.length === 1", timeout=8000)
    page.evaluate("K.comp.round = 5; newTurn(K.mine(), true, K.comp.seq); th.t = 99")
    page.wait_for_function("th.phase === 'ready'")
    page.wait_for_timeout(400)
    assert page.evaluate("S >= MIN_S && camY > 3")
    y0 = page.evaluate("sy(pose(th).y)")
    assert page.evaluate("hudTop + 40") < y0 < 300
    res = dive(page, (740, 360))
    page.wait_for_timeout(600)
    assert page.evaluate("camY") < 0.5
    turn(page, {"width": 360, "height": 740})
    page.wait_for_timeout(300)
    assert page.evaluate("!land && K.comp !== null")
    assert errors == []


def test_letting_go_between_frames_counts_at_its_own_moment(real, context):
    # #404: the lift is judged at its own moment, the game run on to it first. (A made-up event has
    # no target, which other scripts on the page trip over, so page errors are not checked here.)
    page, _ = open_game(real, context)
    my_turn(page)
    log = page.evaluate("""() => {
      requestAnimationFrame = () => 0;
      const log = [], realStep = step;
      step = d => { log.push(d); realStep(d); };
      ptr = 7;
      const ev = new PointerEvent('pointerup', { pointerId: 7, clientX: 100, clientY: 100 });
      lastT = ev.timeStamp - 8;
      window.dispatchEvent(ev);
      log.push(ptr);
      return log;
    }""")
    assert abs(log[0] - 0.008) < 1e-6
    assert log[1:] == [None]


def test_a_watching_phone_draws_the_same_dive(real, context):
    # In a room the diver's phone sends `p` while bouncing and diving and `entry` with the judges' points;
    # a phone watching draws the dive and shows the same points.
    page, errors = open_game(real, context)
    my_turn(page)
    r = page.evaluate("""() => {
      th.mine = false; th.track = AiPelitSulava.track({ keys: ['x', 'y', 'a', 'w', 'k', 'd'] });
      watchFrom({ seq: th.seq, t: 'p', id: th.id, s: 1, a: [0.3, 4.5, 1.2, 0, 1, 0, 'dive'] });
      watchFrom({ seq: th.seq, t: 'p', id: 'someone-else', s: 1, a: [0, 0, 0, 0, 0, 0, 'bounce'] });   // another phone's: ignored
      const seen = { phase: th.phase, pose: pose(th) };
      const res = judge(3 * Math.PI, 0, 0, HMAX, () => 0.25);
      watchFrom({ seq: th.seq, t: 'entry', id: th.id, r: res, a: [1.5, 0.15, 3 * Math.PI, 0, 0] });
      watchFrom({ seq: th.seq, t: 'p', id: th.id, s: 2, a: [0, 4, 0, 0, 0, 0, 'dive'] });   // late: does not pull it back
      return { seen, phase: th.phase, pts: th.res.pts, want: res.pts };
    }""")
    assert r["seen"]["phase"] == "dive"
    assert abs(r["seen"]["pose"]["a"] - 1.2) < 1e-6 and abs(r["seen"]["pose"]["y"] - 4.5) < 1e-6
    assert r["phase"] == "water" and r["pts"] == r["want"]
    assert errors == []


def test_a_second_finger_does_not_push(real, context):
    page, errors = open_game(real, context)
    my_turn(page)
    r = page.evaluate("""() => {
      press({ pointerId: 7, clientX: 100, clientY: 300 });
      press({ pointerId: 8, clientX: 200, clientY: 300 });
      const kept = ptr;
      release({ pointerId: 8, timeStamp: performance.now() });
      const still = th.phase;
      release({ pointerId: 7, timeStamp: performance.now() });
      return { kept, ptr, still, phase: th.phase };
    }""")
    assert r == {"kept": 7, "ptr": None, "still": "ready", "phase": "bounce"}
    assert errors == []


def test_a_reload_mid_meet_offers_to_go_on(real, context):
    page, errors = open_game(real, context)
    my_turn(page)
    dive(page, (360, 740))
    page.wait_for_function("K.mine().marks.length === 1", timeout=10000)
    mark = page.evaluate("K.mine().marks[0]")
    page.reload()
    page.wait_for_function("typeof K !== 'undefined'")
    page.wait_for_selector("#cont:not(.hidden)")
    page.click("#cont")
    page.wait_for_function("K.comp !== null && th !== null")
    assert page.evaluate("K.mine().marks[0]") == mark
    assert errors == []


def test_the_open_menu_does_not_redraw_every_frame(real, context):
    # A still game must not draw every frame (docs/making-games.md).
    page, errors = open_game(real, context)
    page.wait_for_timeout(300)
    n = page.evaluate("draws")
    page.wait_for_timeout(600)
    assert page.evaluate("draws") == n
    turn(page, {"width": 740, "height": 360})
    page.wait_for_timeout(300)
    assert 0 < page.evaluate("draws") - n < 4
    page.click("#go")
    n = page.evaluate("draws")
    page.wait_for_timeout(500)
    assert page.evaluate("draws") - n > 10
    assert errors == []
