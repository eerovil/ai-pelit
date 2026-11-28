"""Keihäänheitto v20 (#581): three javelins, picked before each throw (Eero's choices).

- Three levels: the beginner's, the ordinary one and the much harder super javelin; no new mechanics.
- The level is picked, or changed, before each throw, and kept for the next ones.
- The beginner's javelin throws a fairly good throw easily; the super javelin must be hit really well,
  and a miss throws shorter than an ordinary beginner's throw.
- Each level's javelin looks its own.
- The high-score list is unchanged (nothing here sends a level to it).
"""

import pytest

from test_hiljaiset_aanet import real  # noqa: F401
from yleisurheilu_glide import pair

URL = "games/keihas/v20"


def opened(real, context):
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(f"{real.url}{URL}/")
    page.wait_for_function("typeof flight === 'function' && typeof K !== 'undefined'")
    page.errors = errors
    return page


def my_turn(page):
    """A solo meet, with the player's own throw ready on the runway (the computer's turns skipped)."""
    page.click("#go")
    page.wait_for_function("K.comp && K.mine()")
    page.evaluate("() => { requestAnimationFrame = () => 0; newTurn(K.mine(), true, 999); th.phase = 'ready'; th.t = 0; }")


# Each level's run-up speed when the feet are tapped 8 times a second (their steady speed, from each level's
# step, top speed and fade), and the mark of a legal throw let go 10 cm before the last safe step.
FLY = "([lv, v, ang]) => flight(-stopDist(v) - 0.1, v, ang, LEVELS[lv]).mark"
V8 = {"aloittelija": 9.0, "tavallinen": 8.3, "super": 8.5}


def test_the_three_levels_and_how_far_they_throw(real, context):
    page = opened(real, context)
    assert page.evaluate("LEVEL_KEYS") == ["aloittelija", "tavallinen", "super"]
    def fly(lv, ang, v=None):
        mark = page.evaluate(FLY, [lv, v or V8[lv], ang])
        assert mark > 0, (lv, ang, mark)              # a legal throw, not a foul
        return mark
    # The beginner's: anywhere in its wide green angles throws a fairly good throw.
    beginner = [fly("aloittelija", a) for a in range(26, 51, 2)]
    assert min(beginner) > 50, beginner
    assert page.evaluate("LEVELS.aloittelija.green") == [26, 50]
    # The ordinary javelin is v19's: 8.3 m/s at 37 degrees throws about 72 m.
    assert 68 < fly("tavallinen", 37) < 78
    normal_best = max(fly("tavallinen", a) for a in range(32, 45))
    # The super javelin hit in its narrow green throws far beyond the ordinary one's best...
    hit = min(fly("super", a) for a in range(36, 40))
    assert hit > normal_best + 10, (hit, normal_best)
    # ...and a miss throws shorter than an ordinary beginner's throw.
    for a in (33, 35, 40, 44):
        assert fly("super", a) < fly("aloittelija", 37), a
    assert page.errors == []


def test_the_level_is_picked_on_the_chips_before_the_throw_and_kept(real, context):
    page = opened(real, context)
    my_turn(page)
    assert page.evaluate("th.lv") == "tavallinen"
    # Eero's words for the ready turn's line.
    src = page.evaluate("fetch(location.href).then(r => r.text())")
    assert "small('Valitse keihäs', '#fff')" in src
    boxes = page.evaluate("chipBoxes().map(b => [b.m, b.x + SX + 10, b.y + 10])")
    assert [b[0] for b in boxes] == ["aloittelija", "tavallinen", "super"]
    _, sx, sy = boxes[2]
    page.mouse.click(sx, sy)
    assert page.evaluate("th.lv") == "super"
    assert page.evaluate("th.phase") == "ready"            # a chip does not start the run
    assert page.evaluate("localStorage.getItem('ai-pelit:keihas:heittotaso')") == "super"
    # Once running, the chips are gone: the level stays for this throw.
    page.evaluate("press(1)")
    assert page.evaluate("th.phase") == "run"
    assert page.evaluate(f"tapChip({boxes[0][1]} - SX, {boxes[0][2]})") is False
    assert page.evaluate("th.lv") == "super"
    # The next throw, and a new meet on the phone, start with the javelin picked last.
    page.evaluate("newTurn(K.mine(), true, 1000)")
    assert page.evaluate("th.lv") == "super"
    page.reload()
    page.wait_for_function("typeof flight === 'function' && typeof K !== 'undefined'")
    assert page.evaluate("pick") == "super"
    assert page.errors == []


def test_the_super_javelin_does_not_go_by_itself_and_a_long_hold_is_a_foul(real, context):
    page = opened(real, context)
    my_turn(page)
    got = page.evaluate("""() => {
      th.lv = 'super'; th.phase = 'run'; th.v = 9; th.x = -12;
      startAim('t');
      for (let i = 0; i < 80 && th.phase === 'aim'; i++) step(1 / 60);   // past the last safe step
      const atLine = { phase: th.phase, x: th.x, safe: -stopDist(th.v) };
      // Slowed to a stop before the line, still holding:
      newTurn(K.mine(), true, 1001); th.lv = 'super'; th.phase = 'run'; th.v = 0.5; th.x = -20;
      startAim('t');
      for (let i = 0; i < 60 * 3 && th.phase === 'aim'; i++) step(1 / 60);
      return { atLine, phase: th.phase, why: th.why, held: th.aimT };
    }""")
    assert got["atLine"]["phase"] == "aim" and got["atLine"]["x"] > got["atLine"]["safe"], got
    assert got["phase"] == "land" and got["why"] == "Liian pitkä veto", got
    assert 2.4 < got["held"] < 2.6
    # The ordinary javelin still goes by itself at the last safe step.
    got = page.evaluate("""() => {
      newTurn(K.mine(), true, 1002); th.phase = 'run'; th.v = 9; th.x = -12;
      startAim('t');
      for (let i = 0; i < 80 && th.phase === 'aim'; i++) step(1 / 60);
      return th.phase;
    }""")
    assert got == "fly"
    assert page.errors == []


def test_each_level_draws_its_own_javelin(real, context):
    page = opened(real, context)
    looks = page.evaluate("""() => LEVEL_KEYS.map(lv => {
      const calls = [], ctx = { save() {}, restore() {}, beginPath() {}, moveTo() {}, arc() {}, fill() {},
        lineTo(x, y) { calls.push(x); }, stroke() { calls.push(this.strokeStyle); } };
      drawJavelin(100, 100, 0, 40, ctx, lv);
      return calls.join(',');
    })""")
    assert len(set(looks)) == 3


def test_a_friends_phone_measures_the_throw_at_the_thrower_level(site, browser):
    athlete, watcher = pair(site, browser, "keihas/v20")
    athlete.wait_for_function("th && th.mine && th.phase === 'ready'", timeout=15000)
    athlete.evaluate("""() => { th.lv = pick = 'super'; const st = window.step; window.__run = true;
      window.step = dt => {
        if (th && th.mine && window.__run) {
          if (th.phase === 'ready') { th.phase = 'run'; th.t = 0; }
          if (th.phase === 'run') { th.v = 9; th.idle = 0;
            if (th.x >= -8) { window.__run = false; th.phase = 'aim'; th.aimT = 1; th.ang = 37; letFly(); } }
        }
        return st(dt);
      }; }""")
    watcher.wait_for_function("th && th.phase === 'land' && th.mark !== null", timeout=15000)
    mine = athlete.evaluate("th.mark")
    got = watcher.evaluate("[th.lv, th.mark, th.seq]")
    assert got[0] == "super"
    assert got[1] == mine and mine > 0
    # A late or repeated release of another throw (another sequence number) is not this one's.
    watcher.evaluate("""s => watchFrom({ t: 'rel', id: th.id, a: [-3, 4, 20, 'aloittelija', s - 1] })""", got[2])
    assert watcher.evaluate("[th.lv, th.mark]") == ["super", mine]
    assert not athlete.errors and not watcher.errors, athlete.errors + watcher.errors


def test_friends_get_the_angle_it_flew_at_and_no_made_up_level(real, context):
    page = opened(real, context)
    my_turn(page)
    got = page.evaluate("""() => {
      const sent = [], send = K.send, net = K.isNet; K.send = m => { sent.push(m); }; K.isNet = () => true;
      th.lv = 'super'; th.phase = 'aim'; th.v = 8; th.x = -3; th.aimT = 1; th.ang = 35.6; letFly();
      K.send = send; K.isNet = net;
      return sent.filter(m => m.t === 'rel').map(m => m.a[2]); }""")
    assert got == [36]
    # A level name that is not one of the three (an inherited name from a made-up message) is ignored.
    page.evaluate("newTurn(K.mine(), true, 1003)")
    seq = page.evaluate("th.seq")
    page.evaluate("s => watchFrom({ t: 'rel', id: th.id, a: [-3, 8, 37, 'constructor', s] })", seq)
    assert page.evaluate("[th.lv, lv() === LEVELS[th.lv]]") == ["tavallinen", True]
