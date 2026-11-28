"""Kuulantyöntö v14 (#581): three shots, picked before each put (Eero's choices).

- Three levels: the beginner's, the ordinary one (v13's game unchanged) and the much harder super shot; no new
  mechanics, only the existing numbers.
- The level is picked, or changed, before each put, and kept for the next ones.
- The beginner's shot puts a fairly good put easily, but its best is shorter; the super shot must be hit
  really well and then goes clearly further than the ordinary one's best, and a miss goes shorter than an
  ordinary beginner's put.
- Each level's shot looks its own.
- The high-score list is unchanged (nothing here sends a level to it).
"""

from test_hiljaiset_aanet import real  # noqa: F401
from yleisurheilu_glide import pair

URL = "games/kuula/v14"


def opened(real, context):
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(f"{real.url}{URL}/")
    page.wait_for_function("typeof flight === 'function' && typeof K !== 'undefined'")
    page.errors = errors
    return page


def my_turn(page):
    """A solo meet, with the player's own put ready in the circle (the computer's turns skipped)."""
    page.click("#go")
    page.wait_for_function("K.comp && K.mine()")
    page.evaluate("() => { requestAnimationFrame = () => 0; newTurn(K.mine(), true, 999); th.phase = 'ready'; th.t = 0; }")


# The distance (m, from the rim) of a put with technique k (1 glide, 2 spin), pushed off seconds from the power
# position, at the angle ang, at level lv; and the same over a grid of pushes and angles: [shortest, longest].
FLY = "([lv, k, off, ang]) => flight(k, off, ang, LEVELS[lv]).d"
SPAN = """([lv, k, f0, f1, angs]) => { const L = LEVELS[lv], w = TECH[k].win * L.win, d = [];
  for (let i = 0; i <= 10; i++) for (const a of angs) d.push(flight(k, w * (f0 + (f1 - f0) * i / 10), a, L).d);
  return [Math.min(...d), Math.max(...d)]; }"""


def test_the_three_levels_and_how_far_they_put(real, context):
    page = opened(real, context)
    assert page.evaluate("LEVEL_KEYS") == ["aloittelija", "tavallinen", "super"]
    fly = lambda lv, k, off, ang: page.evaluate(FLY, [lv, k, off, ang])  # noqa: E731
    span = lambda lv, k, f0, f1, angs: page.evaluate(SPAN, [lv, k, f0, f1, angs])  # noqa: E731
    # The ordinary shot is v13's: its numbers, and the best glide and spin about 19.4 m and 22.3 m.
    assert page.evaluate("[LEVELS.tavallinen.green, LEVELS.tavallinen.rate, LEVELS.tavallinen.win, LEVELS.tavallinen.k]") == [[33, 42], 40, 1, 1]
    assert page.evaluate("[TECH[1].win, TECH[2].win, TECH[1].v, TECH[2].v]") == [0.14, 0.085, 13.4, 14.5]
    assert abs(fly("tavallinen", 1, 0, 37) - 19.4) < 0.05
    assert abs(fly("tavallinen", 2, 0, 37) - 22.33) < 0.05
    assert abs(fly("tavallinen", 2, -0.085 * 1.5, 37) - 16.4) < 0.05   # early, as in v13
    normal_best = max(fly("tavallinen", k, 0, a) for k in (1, 2) for a in range(30, 46))
    # The beginner's: anywhere in its wide window and wide green angles puts a fairly good put...
    assert page.evaluate("LEVELS.aloittelija.green") == [28, 46]
    green = list(range(28, 47, 2))
    glide, spin = span("aloittelija", 1, -1, 1, green), span("aloittelija", 2, -1, 1, green)
    assert glide[0] > 12.5 and spin[0] > 14.5, (glide, spin)
    # ...but its best is shorter than the ordinary one's.
    assert max(glide[1], spin[1]) < normal_best - 4
    beginner = fly("aloittelija", 1, 0, 37)   # an ordinary beginner's put: a good glide
    # The super shot hit really well goes clearly further than the ordinary one's best...
    hit = span("super", 2, -0.25, 0.25, [35, 37, 39])
    assert hit[0] > normal_best * 1.1, (hit, normal_best)
    assert span("super", 1, -0.25, 0.25, [35, 37, 39])[0] > normal_best   # even its glide
    # ...and a miss goes shorter than an ordinary beginner's put: off its green angles, or pushed at the edge
    # of its narrow window, or early.
    for k in (1, 2):
        for a in (33, 41, 45):
            assert fly("super", k, 0, a) < beginner, (k, a)
        w = page.evaluate(f"TECH[{k}].win * LEVELS.super.win")
        for f in (-1.5, -1, 1):
            assert fly("super", k, f * w, 37) < beginner, (k, f)
    assert page.errors == []


def test_every_level_still_puts_by_itself_at_the_top(real, context):
    # A turn held for ever would stall a room: held to the top angle, the shot goes on every level.
    page = opened(real, context)
    my_turn(page)
    got = page.evaluate("""() => LEVEL_KEYS.map((lv, i) => {
      newTurn(K.mine(), true, 1000 + i); th.lv = lv; th.phase = 'move'; th.k = 1; th.t = TECH[1].T;
      startPush('t');
      for (let n = 0; n < 60 * 4 && th.phase === 'push'; n++) step(1 / 60);
      return [th.phase, th.ang];
    })""")
    assert got == [["fly", 70]] * 3, got
    assert page.errors == []


def test_the_level_is_picked_on_the_chips_before_the_put_and_kept(real, context):
    page = opened(real, context)
    my_turn(page)
    assert page.evaluate("th.lv") == "tavallinen"
    boxes = page.evaluate("chipBoxes().map(b => [b.m, b.x + SX + 10, b.y + 10])")
    assert [b[0] for b in boxes] == ["aloittelija", "tavallinen", "super"]
    # The chips sit under the texts and above the pads.
    assert page.evaluate("chipBoxes().every(b => b.y > hudTop + 145 && b.y + b.h < ctrlTop)")
    _, sx, sy = boxes[2]
    page.mouse.click(sx, sy)
    assert page.evaluate("th.lv") == "super"
    assert page.evaluate("th.phase") == "ready"            # a chip does not start the put
    assert page.evaluate("localStorage.getItem('ai-pelit:kuula:heittotaso')") == "super"
    assert page.evaluate("[LEVELS.super.green, lv().green]") == [[35, 39], [35, 39]]
    # Once across the circle, the chips are gone: the level stays for this put.
    page.evaluate("press(2)")
    assert page.evaluate("th.phase") == "move"
    assert page.evaluate(f"tapChip({boxes[0][1]} - SX, {boxes[0][2]})") is False
    assert page.evaluate("th.lv") == "super"
    # The next put, and a new meet on the phone, start with the shot picked last.
    page.evaluate("newTurn(K.mine(), true, 1000)")
    assert page.evaluate("th.lv") == "super"
    page.reload()
    page.wait_for_function("typeof flight === 'function' && typeof K !== 'undefined'")
    assert page.evaluate("pick") == "super"
    assert page.errors == []


def test_each_level_draws_its_own_shot(real, context):
    page = opened(real, context)
    looks = page.evaluate("""() => LEVEL_KEYS.map(lv => {
      const calls = [], ctx = { save() {}, restore() {}, beginPath() {}, fill() { calls.push(this.fillStyle, this.shadowBlur); },
        arc(x, y, r) { calls.push(r); }, stroke() { calls.push(this.strokeStyle); } };
      ball(100, 100, 60, ctx, false, lv);
      return calls.join(',');
    })""")
    assert len(set(looks)) == 3, looks


def test_a_friends_phone_measures_the_put_at_the_putter_level(site, browser):
    athlete, watcher = pair(site, browser, "kuula/v14")
    athlete.wait_for_function("th && th.mine && th.phase === 'ready'", timeout=15000)
    athlete.evaluate("""() => { th.lv = pick = 'super'; const st = window.step; window.__run = true;
      window.step = dt => {
        if (th && th.mine && window.__run) {
          if (th.phase === 'ready') { th.phase = 'move'; th.k = 2; th.t = 0; th.idle = 0; }
          if (th.phase === 'move' && th.t >= TECH[2].T) { th.phase = 'push'; th.off = th.t - TECH[2].T; th.hold = 0; th.ang = AIM0; }
          if (th.phase === 'push' && th.ang >= 37) { window.__run = false; th.ang = 37; letGo(); }
        }
        return st(dt);
      }; }""")
    watcher.wait_for_function("th && th.phase === 'land' && th.mark !== null", timeout=20000)
    mine = athlete.evaluate("th.mark")
    got = watcher.evaluate("[th.lv, th.mark, th.seq]")
    assert got[0] == "super"
    assert got[1] == mine and mine > 0
    # The same put at the ordinary level would have been another mark: the level is what made it.
    assert watcher.evaluate("flight(th.k, th.off, th.ang).mark") != mine
    # A late or repeated release of another put (another sequence number) is not this one's.
    watcher.evaluate("""s => watchFrom({ t: 'rel', id: th.id, a: [1, 0.02, 20, 'aloittelija', s - 1] })""", got[2])
    assert watcher.evaluate("[th.lv, th.mark]") == ["super", mine]
    assert not athlete.errors and not watcher.errors, athlete.errors + watcher.errors
