"""Moukarinheitto v16 (#581): three hammers, picked before each throw (Eero's choices).

- Three levels: the beginner's, the ordinary one (v15's game) and the much harder super hammer; no new
  mechanics, except one Eero asked for: on the super level the green timing window is not in the same spot
  every lap.
- The level is picked, or changed, before each throw, and kept for the next ones.
- The beginner's hammer throws a fairly good throw easily (its best shorter); the super hammer hit really
  well throws clearly further than the ordinary one's best, and a miss throws shorter than an ordinary
  beginner's throw.
- Each level's hammer looks its own.
- The high-score list is unchanged (nothing here sends a level to it).
"""

from test_hiljaiset_aanet import real  # noqa: F401
from yleisurheilu_glide import pair

URL = "games/moukari/v16"

# One whole throw on this phone, run with the game's own step(), press() and release(). plan has a Vauhtia tap
# for each lap's low point 1..LAPS-1: a number is seconds from the lap's window centre (the low point moved by
# its shift), 'base' is the unshifted low point n*TAU, null no tap. It lets go where the throw goes straight
# down the sector, in the last turn. sh presets the laps' shifts (else they are drawn as in play).
SIM = """([lv, plan, sh]) => {
  requestAnimationFrame = () => 0;
  newTurn(K.mine(), true, 5000 + Math.floor(Math.random() * 1e6)); th.lv = lv; th.phase = 'ready';
  press(1);
  if (sh) th.sh = Object.assign({}, sh);
  const relA = TAU * LAPS - PHI_LOW, dt = 1 / 2000, said = [];
  let n = 1;
  for (let i = 0; i < 200000 && th.phase === 'spin'; i++) {
    while (n < LAPS && plan[n - 1] === null) n++;
    if (n < LAPS) {
      const p = plan[n - 1], w = omega(th.a, th.v);
      const at = p === 'base' ? th.a - n * TAU : (th.a - n * TAU - shiftOf(n)) / w - p;
      if (at >= 0) { press(1); if (pop) said.push(pop.text); n++; }
    }
    if (th.a >= relA) { release(); break; }
    step(dt);
  }
  return { v: th.v, mark: th.mark, why: th.why, sh: th.sh, said };
}"""
LAPS = 6


def opened(real, context):
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(f"{real.url}{URL}/")
    page.wait_for_function("typeof flight === 'function' && typeof K !== 'undefined'")
    page.click("#go")
    page.wait_for_function("K.comp && K.mine()")
    page.errors = errors
    return page


def throw(page, lv, plan, sh=None):
    return page.evaluate(SIM, [lv, plan, sh])


def test_the_three_levels_and_how_far_they_throw(real, context):
    page = opened(real, context)
    assert page.evaluate("LEVEL_KEYS") == ["aloittelija", "tavallinen", "super"]
    # The ordinary hammer is v15's, number for number.
    assert page.evaluate("[WIN, GAIN, VMAX, LOSS, MISS, RED, HELP]") == [0.1, 10.8, 33, 1.6, 0.8, 26, 0.5]
    assert page.evaluate("Object.values(LEVELS.tavallinen).slice(2)") == [0.1, 10.8, 33, 1.6, 0.8, 26, 0.5, 0]
    perfect = [0] * (LAPS - 1)
    normal_best = throw(page, "tavallinen", perfect)["mark"]
    assert 84 < normal_best < 88, normal_best                    # v15's best, about 86 m
    # The beginner's: taps well off the low point still throw a fairly good throw, even with one missed...
    sloppy = [0.09, -0.1, 0.11, -0.09, 0.1]
    beginner = throw(page, "aloittelija", sloppy)["mark"]
    assert beginner > 55, beginner
    assert throw(page, "aloittelija", [0.09, None, 0.11, -0.09, 0.1])["mark"] > 50
    # ...the same taps on the ordinary hammer are out of its window...
    assert throw(page, "tavallinen", sloppy)["mark"] < beginner - 10
    # ...and its best is shorter than the ordinary one's.
    assert throw(page, "aloittelija", perfect)["mark"] < normal_best - 10
    # The super hammer hit really well (within 10 ms of each moved window) throws clearly further...
    good = throw(page, "super", [0.005, -0.01, 0.005, 0.01, -0.005])["mark"]
    assert good > normal_best + 3, (good, normal_best)
    best = throw(page, "super", perfect)["mark"]
    assert normal_best + 8 < best < 100, best                     # still inside the drawn sector
    # ...taps 20 ms off throw clearly shorter than the ordinary hammer's best, and 30 ms off shorter than
    # the beginner's sloppy throw (Eero, twice: the super hammer was too easy)...
    assert throw(page, "super", [0.02, -0.02, 0.02, -0.02, 0.02])["mark"] < normal_best - 10
    assert throw(page, "super", [0.03, -0.03, 0.03, -0.03, 0.03])["mark"] < beginner
    assert throw(page, "super", [0, 0, None, 0, 0])["mark"] < beginner
    # ...and missed windows throw shorter than an ordinary beginner's throw.
    for plan in ([0, None, 0, None, 0], [None, 0, None, 0, 0], ["base"] * 5, [None] * 5):
        assert throw(page, "super", plan, {str(n): 0.3 for n in range(1, LAPS)})["mark"] < beginner, plan
    assert page.errors == []


def test_on_super_the_green_window_moves_each_lap(real, context):
    page = opened(real, context)
    # A fresh shift each lap, 0.1..0.5 rad either way, kept for the lap; none on the other levels.
    got = page.evaluate("""() => { const out = [];
      for (let k = 0; k < 40; k++) { newTurn(K.mine(), true, 7000 + k); th.lv = 'super'; th.phase = 'ready'; press(1);
        const sh = [1, 2, 3, 4, 5].map(shiftOf); out.push(sh, [1, 2, 3, 4, 5].map(shiftOf)); }
      return out; }""")
    for sh, again in zip(got[::2], got[1::2]):
        assert sh == again
        assert all(0.1 <= abs(s) <= 0.5 for s in sh), sh
    assert len({round(s, 6) for sh in got for s in sh}) > 100
    for lv in ("aloittelija", "tavallinen"):
        assert page.evaluate(f"(() => {{ newTurn(K.mine(), true, 8000); th.lv = '{lv}'; press(1); return [1, 2, 3, 4, 5].map(shiftOf); }})()") == [0] * 5
    # A tap at the moved spot is good; one at the unshifted low point is out of rhythm and the lap's
    # window then counts as missed.
    sh = {str(n): 0.3 * (-1) ** n for n in range(1, LAPS)}
    hit = throw(page, "super", [0] * 5, sh)
    assert hit["said"] == ["Täydellinen!"] * 5, hit
    base = throw(page, "super", ["base"] * 5, sh)
    assert base["said"] == ["Ohi rytmistä!"] * 5, base
    # The missed-tap rule uses the moved window: just inside its late edge a tap still counts, with no
    # "Ei napautusta" before it; on the ordinary level the same lap with no shift works as before.
    late = page.evaluate("""() => {
      newTurn(K.mine(), true, 9001); th.lv = 'super'; th.phase = 'ready'; press(1);
      th.sh = { 1: 0.3 }; th.v = 15; th.a = TAU + 0.3 + 0.035 * omega(TAU + 0.3, 15);
      step(0.001); const missed = pop && pop.text; press(1);
      return [missed, pop && pop.text, th.tapped[1] === true, th.chk]; }""")
    assert late[0] is None and late[1] == "Hyvä!" and late[2], late
    gone = page.evaluate("""() => {
      newTurn(K.mine(), true, 9002); th.lv = 'super'; th.phase = 'ready'; press(1);
      th.sh = { 1: 0.3 }; th.v = 15; th.a = TAU + 0.3 + 0.05 * omega(TAU + 0.3, 15);
      const v = th.v; step(0.001); return [pop && pop.text, v - th.v > 4, th.chk]; }""")
    assert gone[0] == "Ei napautusta" and gone[1] and gone[2] == 1, gone
    # Past where the unshifted window would have closed, the moved one is still open: no miss yet.
    early = page.evaluate("""() => {
      newTurn(K.mine(), true, 9003); th.lv = 'super'; th.phase = 'ready'; press(1);
      th.sh = { 1: 0.3 }; th.v = 15; th.a = TAU + 0.08 * omega(TAU, 15); step(0.001); return th.chk; }""")
    assert early == 0
    # The arc moves on to the next lap's spot at once (Eero: "välittömästi eikä sekunnin päästä"): right
    # after a tap, and right after a window closes untapped, not half a lap later.
    moved = page.evaluate("""() => {
      newTurn(K.mine(), true, 9004); th.lv = 'super'; th.phase = 'ready'; press(1);
      th.sh = { 1: 0.3 }; th.v = 15; th.a = TAU + 0.3; press(1);
      const tapped = [shownLap(th), 2 in th.sh, th.a < TAU + Math.PI / 2];
      newTurn(K.mine(), true, 9005); th.lv = 'super'; th.phase = 'ready'; press(1);
      th.sh = { 1: 0.3 }; th.v = 15; th.a = TAU + 0.3 + 0.05 * omega(TAU + 0.3, 15); step(0.001);
      return [tapped, [shownLap(th), th.a < TAU + Math.PI / 2]]; }""")
    assert moved == [[2, False, True], [2, True]], moved
    assert page.evaluate("() => { draw(); return 2 in th.sh; }") is True   # drawing the arc picks lap 2's spot then and there
    assert page.errors == []


def test_the_level_is_picked_on_the_chips_before_the_throw_and_kept(real, context):
    page = opened(real, context)
    page.evaluate("() => { requestAnimationFrame = () => 0; newTurn(K.mine(), true, 999); th.phase = 'ready'; th.t = 0; }")
    assert page.evaluate("th.lv") == "tavallinen"
    boxes = page.evaluate("chipBoxes().map(b => [b.m, b.x + SX + 10, b.y + 10])")
    assert [b[0] for b in boxes] == ["aloittelija", "tavallinen", "super"]
    _, sx, sy = boxes[2]
    page.mouse.click(sx, sy)
    assert page.evaluate("th.lv") == "super"
    assert page.evaluate("th.phase") == "ready"            # a chip does not start the spin
    assert page.evaluate("localStorage.getItem('ai-pelit:moukari:heittotaso')") == "super"
    # Once spinning, the chips are gone: the level stays for this throw.
    page.evaluate("press(1)")
    assert page.evaluate("th.phase") == "spin"
    assert page.evaluate(f"tapChip({boxes[0][1]} - SX, {boxes[0][2]})") is False
    assert page.evaluate("th.lv") == "super"
    # The next throw, and a new meet on the phone, start with the hammer picked last.
    page.evaluate("newTurn(K.mine(), true, 1000)")
    assert page.evaluate("th.lv") == "super"
    page.reload()
    page.wait_for_function("typeof flight === 'function' && typeof K !== 'undefined'")
    assert page.evaluate("pick") == "super"
    assert page.errors == []


def test_each_level_draws_its_own_hammer(real, context):
    page = opened(real, context)
    looks = page.evaluate("""() => LEVEL_KEYS.map(lv => {
      const calls = [], g = { save() {}, restore() {}, beginPath() {}, stroke() { calls.push(this.strokeStyle); },
        arc(x, y, r) { calls.push(r); }, fill() { calls.push(this.fillStyle, this.shadowBlur || 0); } };
      ballAt(100, 100, 10 * LOOKS[lv].size, lv, g);
      return calls.join(',');
    })""")
    assert len(set(looks)) == 3


def test_a_friends_phone_measures_the_throw_at_the_thrower_level(site, browser):
    athlete, watcher = pair(site, browser, "moukari/v16")
    athlete.wait_for_function("th && th.mine && th.phase === 'ready'", timeout=15000)
    # The thrower spins at a steady speed and lets go straight down the sector, on the super level.
    athlete.evaluate("""() => { th.lv = pick = 'super'; const st = window.step; window.__run = true;
      window.step = dt => {
        if (th && th.mine && window.__run) {
          if (th.phase === 'ready') { th.phase = 'spin'; th.t = 0; th.a = START_A; th.chk = 0; th.tapped = { 1: 1, 2: 1, 3: 1, 4: 1, 5: 1 }; th.idle = 0; }
          if (th.phase === 'spin') { th.v = 24; if (th.a >= TAU * LAPS - PHI_LOW) { window.__run = false; release(); } }
        }
        return st(dt);
      }; }""")
    watcher.wait_for_function("th && th.phase === 'land' && th.mark !== null", timeout=20000)
    mine = athlete.evaluate("th.mark")
    got = watcher.evaluate("[th.lv, th.mark, th.seq]")
    assert got[0] == "super"
    assert got[1] == mine and mine > 0
    # A late or repeated release of another throw (another sequence number) is not this one's.
    watcher.evaluate("""s => watchFrom({ t: 'rel', id: th.id, a: [20, 4, 'aloittelija', s - 1] })""", got[2])
    assert watcher.evaluate("[th.lv, th.mark]") == ["super", mine]
    assert not athlete.errors and not watcher.errors, athlete.errors + watcher.errors

