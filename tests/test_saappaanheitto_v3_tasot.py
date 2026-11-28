"""Saappaanheitto v3 (#581): three boots, picked before each throw (Eero's choices).

- Three levels: the beginner's, the ordinary one (v2's, unchanged) and the much harder super boot; no new
  mechanics, only the existing numbers per level.
- The level is picked, or changed, before each throw, and kept for the next ones.
- The beginner's boot throws a fairly good throw easily, its best shorter; the super boot let go really well
  throws clearly further than the ordinary one's best, and a miss throws shorter than an ordinary beginner's throw.
- Each level's boot looks its own: the beginner's chunky soft green, the ordinary one v2's, the super one gold.
- The high-score list is unchanged (nothing here sends a level to it).
"""

from test_hiljaiset_aanet import real  # noqa: F401
from yleisurheilu_glide import pair

URL = "games/saappaanheitto/v3"


def opened(real, context):
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(f"{real.url}{URL}/")
    page.wait_for_function("typeof flight === 'function' && typeof K !== 'undefined'")
    page.errors = errors
    return page


def my_turn(page):
    """A solo meet, with the player's own boot hanging ready (the computer's turns skipped)."""
    page.click("#go")
    page.wait_for_function("K.comp && K.mine()")
    page.evaluate("() => { requestAnimationFrame = () => 0; newTurn(K.mine(), true, 999); th.phase = 'ready'; th.t = 0; }")


# The distance thrown over the top (dir -1) at the level's top speed, the arm `off` degrees from the best moment.
FLY = "([lv, off, v]) => flight((BEST + 90 + off) * DEG, v === null ? LEVELS[lv].vmax : v, -1, LEVELS[lv]).x"


def test_the_three_levels_and_how_far_they_throw(real, context):
    page = opened(real, context)
    assert page.evaluate("LEVEL_KEYS") == ["aloittelija", "tavallinen", "super"]
    fly = lambda lv, off, v=None: page.evaluate(FLY, [lv, off, v])  # noqa: E731
    # The ordinary boot is v2's: its numbers, and the same throw as flight() without a level.
    assert page.evaluate("""() => { const L = LEVELS.tavallinen;
      return [L.kw, L.vmax, L.build, L.help, L.good, L.okay, L.k, L.off, KW, VMAX, BUILD, HELP, GOOD, OKAY]; }""") == [
        2, 28, 2.5, 0.5, 24, 50, 1, 1, 2, 28, 2.5, 0.5, 24, 50]
    normal = [fly("tavallinen", o) for o in range(-24, 25, 2)]
    normal_best = max(normal)
    assert 57 < normal_best < 61, normal_best
    assert page.evaluate("flight((BEST + 90 + 10) * DEG, VMAX, -1).x") == fly("tavallinen", 10)
    # The beginner's: anywhere across its wide green arc throws a fairly good throw, its best shorter.
    beginner = [fly("aloittelija", o) for o in range(-40, 41, 4)]
    assert min(beginner) > 40, beginner
    assert max(beginner) < normal_best - 8, beginner
    # Even its yellow edge is not much worse.
    assert fly("aloittelija", 70) > 34
    # The super boot let go in its narrow green throws clearly beyond the ordinary one's best...
    hit = [fly("super", o) for o in range(-11, 12)]
    assert min(hit) > normal_best + 10, (hit, normal_best)
    # ...and a miss throws shorter than an ordinary beginner's throw (its worst in green, at its top speed).
    for o in (-50, -30, -20, -13, 13, 20, 30, 50):
        assert fly("super", o) < min(beginner), o
    # A beginner swing reaches the top speed with a slower thumb, and builds up sooner.
    assert page.evaluate("LEVELS.aloittelija.kw > KW && LEVELS.aloittelija.build < BUILD")
    assert page.errors == []


def test_the_level_is_picked_on_the_chips_before_the_throw_and_kept(real, context):
    page = opened(real, context)
    my_turn(page)
    assert page.evaluate("th.lv") == "tavallinen"
    boxes = page.evaluate("chipBoxes().map(b => [b.m, b.x + SX + b.w / 2, b.y + b.h / 2])")
    assert [b[0] for b in boxes] == ["aloittelija", "tavallinen", "super"]
    # The chips are on the scene, clear of the pad.
    assert page.evaluate("chipBoxes().every(b => !onPad(b.x + SX, b.y) && !onPad(b.x + b.w + SX, b.y + b.h))")
    _, sx, sy = boxes[2]
    page.mouse.click(sx, sy)
    assert page.evaluate("th.lv") == "super"
    assert page.evaluate("th.phase") == "ready"            # a chip does not start the swing
    assert page.evaluate("spinPtr") is None
    assert page.evaluate("localStorage.getItem('ai-pelit:saappaanheitto:heittotaso')") == "super"
    _, sx, sy = boxes[0]
    page.mouse.click(sx, sy)
    assert page.evaluate("[th.lv, th.phase]") == ["aloittelija", "ready"]
    # Once the thumb is on the pad, the chips do nothing: the level stays for this throw.
    page.evaluate("spinStart({ pointerId: 5, clientX: ring.cx, clientY: ring.cy + ring.r })")
    assert page.evaluate("th.phase") == "spin"
    assert page.evaluate(f"tapChip({boxes[2][1]} - SX, {boxes[2][2]})") is False
    assert page.evaluate("th.lv") == "aloittelija"
    # The next throw, and a new meet on the phone, start with the boot picked last.
    page.evaluate("spinPtr = null; newTurn(K.mine(), true, 1000)")
    assert page.evaluate("th.lv") == "aloittelija"
    page.reload()
    page.wait_for_function("typeof flight === 'function' && typeof K !== 'undefined'")
    assert page.evaluate("pick") == "aloittelija"
    assert page.errors == []


def test_on_its_side_the_chips_fit_the_scene(real, context):
    page = opened(real, context)
    page.set_viewport_size({"width": 740, "height": 360})
    page.wait_for_timeout(300)
    my_turn(page)
    got = page.evaluate("""() => chipBoxes().map(b => [b.x, b.y, b.x + b.w, b.y + b.h])""")
    sw, ground = page.evaluate("[SW, groundY]")
    for x0, y0, x1, y1 in got:
        assert 0 <= x0 and x1 <= sw and y1 < ground, got
        assert x0 > 0.42 * sw + 60   # right of the thrower
    page.mouse.click(page.evaluate("SX") + (got[2][0] + got[2][2]) / 2, (got[2][1] + got[2][3]) / 2)
    assert page.evaluate("[th.lv, th.phase]") == ["super", "ready"]
    assert page.errors == []


def test_each_level_draws_its_own_boot(real, context):
    page = opened(real, context)
    looks = page.evaluate("""() => LEVEL_KEYS.map(lv => {
      const calls = [], ctx = { save() {}, restore() {}, translate() {}, rotate() {}, beginPath() {}, moveTo() {},
        lineTo() {}, quadraticCurveTo() {}, closePath() {}, stroke() {},
        scale(a, b) { calls.push('scale ' + b); }, fill() { calls.push(this.fillStyle + ' ' + (this.shadowBlur || 0)); },
        fillRect() { calls.push(this.fillStyle); } };
      drawBoot(100, 100, 0, 40, ctx, lv);
      return calls.join(',');
    })""")
    assert len(set(looks)) == 3, looks
    assert looks[1].startswith("#2f6b3a 0")                # v2's dark green boot
    assert "scale" in looks[0]                             # the beginner's chunky
    assert looks[2].startswith("#ffd700") and not looks[2].startswith("#ffd700 0")   # gold, glowing
    assert page.errors == []


def test_a_friends_phone_measures_the_throw_at_the_thrower_level(site, browser):
    athlete, watcher = pair(site, browser, "saappaanheitto/v3")
    athlete.wait_for_function("th && th.mine && th.phase === 'ready'", timeout=15000)
    athlete.evaluate("""() => { th.lv = pick = 'super';
      th.phase = 'spin'; th.t = 0; th.turn = 10; setA(wrapA((BEST + 90 + 3) * DEG)); th.v = 30; letGo(); }""")
    watcher.wait_for_function("th && th.phase === 'land' && th.mark !== null", timeout=15000)
    mine = athlete.evaluate("th.mark")
    got = watcher.evaluate("[th.lv, th.mark, th.seq]")
    assert got[0] == "super"
    assert got[1] == mine and mine > 62
    # The same release at the ordinary level would have been shorter: the watcher used the thrower's level.
    assert watcher.evaluate("flight(wrapA((BEST + 90 + 3) * DEG), 30, -1).mark") < mine
    # A late or repeated release of another throw (another sequence number) is not this one's.
    watcher.evaluate("""s => { th.phase = 'spin'; th.mark = null;
      watchFrom({ t: 'rel', id: th.id, a: [1, 4, -1, 5, 1, 'aloittelija', s - 1] }); }""", got[2])
    assert watcher.evaluate("[th.lv, th.phase, th.mark]") == ["super", "spin", None]
    assert not athlete.errors and not watcher.errors, athlete.errors + watcher.errors
