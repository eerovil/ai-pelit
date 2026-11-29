"""Pomppulento v1 (#585): a hamster ball shot from a cannon bounces forward; things along the
way send it further or slow it, and coins buy upgrades between launches.

What Eero chose (question box on #585): a 2D side view, a launch with two timed taps (the angle,
then the power), coins and upgrades between launches, mostly helpers along the way and a few
slowers. The approved spec added a few kicks in the air per launch."""

import math

from conftest import ROOT, turn

URL = "games/pomppulento/v1/"
KEY = "ai-pelit:pomppulento:"

# Empties the world: no things in any stretch, so a test places only its own.
EMPTY = "() => { chunks = {}; for (let k = 0; k < 400; k++) chunks[k] = []; }"
# Runs the game until the launch ends (or the time runs out), in the game's own steps.
RUN = """(limit) => { let t = 0; while ((phase === 'fly' || phase === 'done') && t < limit) { step(1 / 60); t += 1 / 60; } return t; }"""


def open_game(site, context, saves=None, size=None):
    site.build(ROOT / "games")
    page = context.new_page()
    if size:
        page.set_viewport_size(size)
    if saves:
        page.goto(site.url + URL)
        for k, v in saves.items():
            page.evaluate("([k, v]) => localStorage.setItem(k, v)", [KEY + k, v])
    page.goto(site.url + URL)
    page.evaluate("requestAnimationFrame = () => 0")
    # The high-score list's own window (scores.js) would cover the menu; one test spies on it.
    page.evaluate("window.sent = []; AiPelitScores.submit = s => { sent.push(s); }; 0")
    page.wait_for_timeout(50)
    page.errors = []
    page.on("pageerror", lambda e: page.errors.append(str(e)))
    return page


def tap_screen(page):
    """A real tap on the play area, in the middle of the screen."""
    box = page.locator("#c").bounding_box()
    page.mouse.click(box["x"] + box["width"] / 2, box["y"] + box["height"] * 0.45)


def launch(page, angle_t, power_t):
    """Starts a launch from the menu and stops the angle and the power after the given seconds."""
    page.click("#go")
    assert page.evaluate("phase") == "aim"
    page.evaluate(f"step({angle_t})")
    tap_screen(page)
    assert page.evaluate("phase") == "power"
    page.evaluate(f"step({power_t})")
    tap_screen(page)
    assert page.evaluate("phase") == "fly"


def test_two_taps_stop_the_angle_and_the_power_and_fire(site, context):
    page = open_game(site, context)
    page.click("#go")
    # The barrel swings between 15 and 75 degrees; the first tap stops it where it is.
    seen = page.evaluate("() => { const a = []; for (let i = 0; i < 120; i++) { step(1 / 60); a.push(angle); } return a; }")
    assert 14.9 < min(seen) < 16 and 74 < max(seen) < 75.1
    tap_screen(page)
    stopped = page.evaluate("angle")
    page.evaluate("step(0.5)")
    assert page.evaluate("angle") == stopped
    # The power runs up and down; the second tap fires at that power and angle.
    powers = page.evaluate("() => { const a = []; for (let i = 0; i < 90; i++) { step(1 / 60); a.push(power); } return a; }")
    assert min(powers) < 0.05 and max(powers) > 0.95
    page.evaluate("powT = 0.65; step(0)")
    tap_screen(page)
    st = page.evaluate("({ phase, vx: B.vx, vy: B.vy, power, vmax: vmax() })")
    assert st["phase"] == "fly"
    v = math.hypot(st["vx"], st["vy"])
    assert abs(v - st["vmax"] * (0.42 + 0.58 * st["power"])) < 1e-6
    assert abs(math.degrees(math.atan2(st["vy"], st["vx"])) - stopped) < 1e-6
    assert page.errors == []


def test_a_full_power_shot_goes_much_further_than_a_weak_one(site, context):
    page = open_game(site, context)
    page.evaluate(EMPTY)
    far = []
    for power_t in (0.65, 0.05):   # full power, then nearly none
        launch(page, 0.55, power_t)
        page.evaluate(EMPTY)
        page.evaluate(RUN, 120)
        far.append(page.evaluate("dist()"))
        page.evaluate("step(1)")   # the end screen
    assert far[0] > 2 * far[1] > 0
    assert page.errors == []


def test_it_bounces_forward_and_each_bounce_is_lower_until_it_rolls_to_a_stop(site, context):
    page = open_game(site, context)
    launch(page, 0.55, 0.65)
    page.evaluate(EMPTY)
    hits = page.evaluate("""() => {
      const tops = []; let top = 0, falling = false;
      for (let i = 0; i < 60 * 120 && phase === 'fly'; i++) {
        const vy = B.vy; step(1 / 60);
        if (B.y > top) top = B.y;
        if (vy < 0 && B.vy > 0) { tops.push(top); top = 0; }
      }
      return { tops, phase, x: B.x };
    }""")
    tops = hits["tops"]
    assert len(tops) >= 3, tops
    assert all(b < a for a, b in zip(tops, tops[1:])), tops
    assert hits["phase"] == "done"
    page.evaluate("step(1)")
    assert page.evaluate("phase") == "menu"
    assert page.locator("#result").inner_text() == f"{page.evaluate('endInfo.d')} m"


def test_a_launch_ends_with_coins_a_record_and_a_score_sent(site, context):
    page = open_game(site, context)
    launch(page, 0.55, 0.65)
    page.evaluate(EMPTY)
    # A coin right on the ball's path, a fifth of a second ahead.
    cx, cy = page.evaluate("[B.x + B.vx * 0.2, B.y + B.vy * 0.2 - G / 2 * 0.04]")
    put(page, "kolikko", cx, cy)
    page.evaluate(RUN, 120)
    d = page.evaluate("dist()")
    assert page.evaluate("picked") == 1
    page.evaluate("step(1)")
    assert page.evaluate("phase") == "menu"
    assert page.evaluate("[coins, best, total, launches]") == [d // 2 + 5, d, d, 1]
    assert page.evaluate(f"[localStorage.getItem('{KEY}kolikot'), localStorage.getItem('{KEY}ennatys')]") == [str(d // 2 + 5), str(d)]
    assert page.evaluate("sent") == [d]
    assert page.locator("#record").inner_text() == "Uusi ennätys!"
    assert page.locator("#go").inner_text() == "Uudestaan!"
    # A second, shorter launch is no record and keeps the best.
    launch(page, 0.55, 0.0)
    page.evaluate(EMPTY)
    page.evaluate(RUN, 120)
    page.evaluate("step(1)")
    assert page.evaluate("best") == d
    assert page.locator("#record").is_hidden()
    assert page.errors == []


def flying(page, x=60, y=4, vx=12, vy=-6):
    """A ball in the air at a place the test chose, with nothing around it."""
    page.click("#go")
    page.evaluate("tap(); tap()")
    page.evaluate(EMPTY)
    page.evaluate(f"B.x = {x}; B.y = {y}; B.vx = {vx}; B.vy = {vy}; B.rolling = false; holding = null")


def put(page, kind, x, y=0, w=None):
    w = w if w is not None else page.evaluate(f"SIZE['{kind}']")
    page.evaluate(f"chunks[Math.max(0, Math.floor(({x} - FIRST) / CHUNK))].push({{ id: 77000 + Math.floor({x} * 10), kind: '{kind}', x: {x}, y: {y}, w: {w} }})")


def test_a_tap_in_the_air_kicks_up_and_forward_three_times_and_no_more(site, context):
    page = open_game(site, context)
    flying(page, vy=-3)
    assert page.locator("#kicks span").count() == 3
    before = page.evaluate("[B.vx, B.vy]")
    tap_screen(page)
    after = page.evaluate("[B.vx, B.vy, kicks]")
    assert after[1] >= 11 - 1e-6 and after[0] > before[0] and after[2] == 2
    tap_screen(page)
    tap_screen(page)
    assert page.evaluate("kicks") == 0
    vy = page.evaluate("B.vy")
    tap_screen(page)
    assert page.evaluate("B.vy") == vy
    page.evaluate("step(0)")
    page.evaluate("drawHud()")
    assert page.locator("#kicks span.used").count() == 3
    # Rolling, a kick lifts the ball back into the air.
    page.evaluate("kicks = 1; B.y = R; B.vy = 0; B.vx = 3; B.rolling = true")
    tap_screen(page)
    assert page.evaluate("[B.rolling, B.vy > 10]") == [False, True]


def test_the_kicks_upgrade_gives_one_more_kick(site, context):
    page = open_game(site, context, saves={"taso": '{"potkut": 2}'})
    page.click("#go")
    assert page.evaluate("kicks") == 5


def test_a_trampoline_bounces_high_and_a_spring_board_pushes_forward(site, context):
    page = open_game(site, context)
    flying(page, x=60, y=1, vx=6, vy=-4)
    put(page, "tramp", 59.5)
    page.evaluate("step(0.2)")
    assert page.evaluate("B.vy") > 12   # a plain bounce from 4 m/s would be about 2
    page.evaluate("B.x = 120; B.y = 1; B.vx = 6; B.vy = -4")
    put(page, "jousi", 119.5)
    page.evaluate("step(0.2)")
    assert page.evaluate("B.vx") > 15


def test_a_balloon_lifts_then_pops_and_a_rocket_speeds_it_forward(site, context):
    page = open_game(site, context)
    flying(page, x=60, y=5, vx=10, vy=-2)
    put(page, "pallo", 60.5, 5)
    page.evaluate("step(1 / 60)")
    assert page.evaluate("holding && holding.kind") == "pallo"
    page.evaluate("step(1)")
    assert page.evaluate("B.vy") > 3
    page.evaluate("step(1)")
    assert page.evaluate("holding") is None
    page.evaluate("B.x = 200; B.y = 5; B.vx = 10; B.vy = 0")
    put(page, "raketti", 200.3, 5)
    page.evaluate("step(1 / 60)")
    assert page.evaluate("holding && holding.kind") == "raketti"
    page.evaluate("step(1.2)")
    assert page.evaluate("B.vx") > 35


def test_a_held_helper_is_never_wasted(site, context):
    """Found by the helper checks on #603: a second balloon is not used up while one is held,
    a balloon caught just above the ground still lifts, and a spring never slows a fast ball."""
    page = open_game(site, context)
    flying(page, x=60, y=5, vx=10, vy=0)
    put(page, "pallo", 60.2, 5)
    put(page, "raketti", 60.4, 5)
    page.evaluate("step(1 / 60)")
    assert page.evaluate("holding && holding.kind") == "pallo"
    assert page.evaluate("thingsNear(60.4).some(t => t.kind === 'raketti' && !used[t.id])")
    # Caught while falling fast just above the ground: it touches down, then still rises.
    page.evaluate("holding = null; B.x = 120; B.y = 1.9; B.vx = 8; B.vy = -10")
    put(page, "pallo", 120.1, 1.9)
    page.evaluate("step(1 / 60)")
    assert page.evaluate("holding && holding.kind") == "pallo"
    page.evaluate("step(1)")
    assert page.evaluate("B.rolling") is False
    assert page.evaluate("B.y") > 2
    # Already above the top speed: a spring board keeps the speed.
    page.evaluate("holding = null; B.x = 300; B.y = 0.6; B.vx = 80; B.vy = -3")
    put(page, "jousi", 300.1, 0, 3)
    page.evaluate("step(1 / 30)")
    assert page.evaluate("phase") == "fly" and page.evaluate("B.vy") > 5
    assert page.evaluate("B.vx") >= 78


def test_mud_and_a_hay_bale_slow_it_but_never_end_the_launch_at_once(site, context):
    page = open_game(site, context)
    flying(page, x=60, y=1, vx=20, vy=-6)
    put(page, "muta", 59, w=4)
    page.evaluate("step(0.1)")
    st = page.evaluate("({ vx: B.vx, vy: B.vy, phase })")
    assert st["vx"] < 9 and st["phase"] == "fly"
    # A kick gets out of the mud.
    tap_screen(page)
    assert page.evaluate("B.vy") > 10
    page.evaluate(EMPTY)
    page.evaluate("B.x = 120; B.y = 0.6; B.vx = 20; B.vy = 0; B.rolling = false")
    put(page, "heina", 120.8)
    page.evaluate("step(1 / 60)")
    assert page.evaluate("[B.vx < 10, phase]") == [True, "fly"]


def test_a_fast_ball_never_jumps_over_a_thing_in_one_step(site, context):
    # Rule 8: one 1/60 s frame at the top speed crosses 1.25 m; the small steps inside still hit.
    page = open_game(site, context)
    flying(page, x=60, y=0.8, vx=75, vy=0)
    put(page, "heina", 60.9)
    page.evaluate("step(1 / 60)")
    assert page.evaluate("B.vx") < 40
    page.evaluate("B.x = 100; B.y = 3; B.vx = 75; B.vy = 0")
    put(page, "kolikko", 100.7, 3)
    page.evaluate("step(1 / 60)")
    assert page.evaluate("picked") == 1


def test_every_stretch_has_a_helper_and_the_same_seed_gives_the_same_things(site, context):
    page = open_game(site, context)
    res = page.evaluate("""() => {
      const helpers = ['tramp', 'jousi', 'pallo', 'raketti'];
      let bad = 0, same = true;
      for (let s = 1; s <= 50; s++) for (const luck of [0, 5]) {
        runLuck = luck;
        for (let k = 0; k < 80; k++) {
          const a = makeChunk(s, k), b = makeChunk(s, k);
          if (JSON.stringify(a) !== JSON.stringify(b)) same = false;
          if (!a.some(t => helpers.includes(t.kind))) bad++;
          for (let i = 1; i < a.length; i++) if (a[i].kind !== 'kolikko' && a[i].x < a[i - 1].x + (a[i - 1].kind === 'kolikko' ? 0 : a[i - 1].w)) bad++;
        }
      }
      return { bad, same };
    }""")
    assert res == {"bad": 0, "same": True}


# Plays many launches the given way at the given upgrade level; returns the sorted distances and
# the longest flight in seconds.
SIM = """([level, smart, n]) => {
  for (const u of UPG) lv[u.id] = level;
  const res = []; let longest = 0;
  for (let i = 0; i < n; i++) {
    startLaunch();
    if (smart) { aimT = Math.acos(1 - 2 * (40 - ANG_MIN) / (ANG_MAX - ANG_MIN)) / (2 * Math.PI) * ANG_PERIOD; step(0); tap(); powT = POW_PERIOD / 2 - 0.03; step(0); tap(); }
    else { step(Math.random() * 3); tap(); step(Math.random() * 3); tap(); }
    let t = 0;
    while (phase === 'fly' && t < 900) {
      if (smart && kicks > 0 && !holding) {
        const slow = Math.hypot(B.vx, B.vy) < 9 && B.y < 2;
        const mud = B.vy < 0 && B.y < 3 && groundAt(B.x + B.vx * 0.12, 'muta');
        if (slow || mud) kick();
      }
      step(1 / 60); t += 1 / 60;
    }
    longest = Math.max(longest, t);
    res.push(phase === 'fly' ? -1 : dist());
    phase = 'menu';
  }
  res.sort((a, b) => a - b);
  return { res, longest };
}"""


def test_every_launch_ends_and_skill_and_upgrades_both_take_it_further(site, context):
    # Measured over 300 launches each (#585): no upgrades, lazy (random taps, no kicks) median about
    # 44 m, good about 216 m; full upgrades, lazy about 550 m, good about 1700 m, longest about 4800 m.
    page = open_game(site, context)
    med = {}
    for level in (0, 5):
        for smart in (False, True):
            out = page.evaluate(SIM, [level, smart, 60])
            assert out["res"][0] >= 0, "a launch never ended"
            assert out["longest"] < 600
            med[level, smart] = out["res"][len(out["res"]) // 2]
    assert med[0, True] > 2.5 * med[0, False]
    assert med[5, True] > 3 * med[0, True]
    assert 80 < med[0, True] < 500
    assert med[5, True] < 4000


def test_the_shop_sells_upgrades_dearer_each_level_and_keeps_them(site, context):
    page = open_game(site, context, saves={"kolikot": "150"})
    page.click("#toShop")
    assert page.locator("#shop").is_visible()
    assert page.locator(".up").count() == 5
    btn = page.locator("button[data-up=ruuti]")
    assert btn.inner_text() == "40 🪙"
    v0 = page.evaluate("vmax()")
    btn.click()
    assert page.locator("#wallet").inner_text() == "🪙 110"
    assert page.locator("button[data-up=ruuti]").inner_text() == "100 🪙"
    page.locator("button[data-up=ruuti]").click()
    assert page.evaluate("[coins, lv.ruuti]") == [10, 2]
    assert page.evaluate("vmax()") > v0
    assert page.locator("button[data-up=kumi]").is_disabled()   # 40 > 10
    assert page.evaluate(f"JSON.parse(localStorage.getItem('{KEY}taso')).ruuti") == 2
    page.reload()
    page.evaluate("requestAnimationFrame = () => 0")
    assert page.evaluate("[coins, lv.ruuti]") == [10, 2]
    # A full upgrade sells no more.
    page.evaluate("lv.kumi = 5; coins = 9999; setPhase('shop')")
    assert page.locator("button[data-up=kumi]").inner_text() == "Täynnä"
    assert page.locator("button[data-up=kumi]").is_disabled()
    page.click("#shopGo")
    assert page.evaluate("phase") == "aim"
    assert page.errors == []


def test_a_reload_mid_flight_goes_on_where_it_was(site, context):
    page = open_game(site, context)
    launch(page, 0.55, 0.65)
    page.evaluate("step(2)")
    was = page.evaluate("({ x: B.x, y: B.y, vx: B.vx, kicks, seed, things: JSON.stringify(thingsIn(0, 300).map(t => [t.id, t.kind, t.x, t.y, t.w])) })")
    page.evaluate("saveFlight()")
    # Stub the frame loop before the page's own scripts run, or a slow machine plays a frame
    # between the reload and the stub and the ball has moved on.
    page.add_init_script("window.requestAnimationFrame = () => 0")
    page.reload()
    now = page.evaluate("({ phase, x: B.x, y: B.y, vx: B.vx, kicks, seed, things: JSON.stringify(thingsIn(0, 300).map(t => [t.id, t.kind, t.x, t.y, t.w])) })")
    assert now.pop("phase") == "fly"
    assert now == was
    page.evaluate(RUN, 200)
    page.evaluate("step(1)")
    assert page.evaluate(f"localStorage.getItem('{KEY}lento1')") is None
    assert page.errors == []


def fits(page):
    return page.evaluate("""() => [...document.querySelectorAll('.panel:not(.hidden) button, .panel:not(.hidden) h1, .panel:not(.hidden) h2')]
      .every(e => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth; })""")


def test_menus_fit_on_a_small_phone_and_sideways(site, context):
    for size in ({"width": 360, "height": 640}, {"width": 390, "height": 844}, {"width": 740, "height": 360}):
        page = open_game(site, context, saves={"kolikot": "500", "ennatys": "321"}, size=size)
        assert fits(page), size
        page.click("#toShop")
        assert fits(page), size
        page.close()


def test_turning_the_phone_mid_flight_keeps_the_flight(site, context):
    page = open_game(site, context)
    launch(page, 0.55, 0.65)
    page.evaluate("step(1.5)")
    was = page.evaluate("[B.x, B.y, B.vx, kicks]")
    turn(page, {"width": 740, "height": 360})
    page.evaluate("resize(); draw()")
    assert page.evaluate("[B.x, B.y, B.vx, kicks]") == was
    assert page.evaluate("[phase, W > H]") == ["fly", True]
    # The ball is drawn on the screen.
    page.evaluate("updateCamera(1)")
    px, py = page.evaluate("[sx(B.x), sy(B.y)]")
    assert 0 < px < 740 and 0 < py < 360
    assert page.errors == []
