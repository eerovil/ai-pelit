"""Huojuva torni v1 (#1088): a crane swings floors over a swaying tower, a tap drops them.

Chosen in the question box on #1088 (by Eero's stand-in): the crane and the swaying tower, where a
crooked floor adds sway and a perfect one steadies it; played alone, with the shared score list.
The case numbers (T1...) are those of "Acceptance v1" on the issue."""

import json

import pytest

from conftest import ROOT, turn

URL = "games/torni/v1/"
KEY = "ai-pelit:torni:"
# Places a tower of `n` straight floors with a calm meter, and a fresh crane over it.
TOWER = """(n) => { floors = []; for (let i = 0; i < n; i++) floors.push({ x: 0, y: i * 48, h: 48, w: 92, kind: 'koti', seed: i });
  tumbling = []; wob = wobShown = 0; streak = 0; newCrane(); crane.wind = 0; crane.w = 92; }"""
# Drops the hanging floor so that it lands `dx` from the tower's top, through the game's own step.
DROP = """(dx) => { while (T < crane.born + 0.3) step(1 / 60); wobShown = 0; const c = crane;
  const top = topFloor().x, s = Math.sin; let best = null;
  for (let r = 0; r < 4; r += 1 / 2000) { const e = Math.abs(hookX(c, r) - top - sway(r + FALL) - dx); if (!best || e < best[0]) best = [e, r]; }
  let r = best[1]; while (r >= 1 / 60) { step(1 / 60); wobShown = 0; r -= 1 / 60; }
  letGo(r); const n = floors.length, t = tumbling.length; let k = 0;
  while (crane === c && phase === 'play' && k++ < 120) { wobShown = 0; step(1 / 60); }
  return { error: best[0], grew: floors.length - n, fell: tumbling.length - t }; }"""


def open_game(site, context, saves=None, size=None):
    site.build(ROOT / "games")
    page = context.new_page()
    page.errors = []
    page.on("pageerror", lambda e: page.errors.append(str(e)))
    if size:
        page.set_viewport_size(size)
    if saves:
        page.goto(site.url + URL)
        for k, v in saves.items():
            page.evaluate("([k, v]) => localStorage.setItem(k, v)", [KEY + k, v])
    page.goto(site.url + URL)
    page.evaluate("requestAnimationFrame = () => 0")
    page.evaluate("window.sent = []; AiPelitScores.submit = s => { sent.push(s); }; 0")
    page.wait_for_timeout(50)
    return page


def tap(page):
    box = page.locator("#c").bounding_box()
    page.mouse.click(box["x"] + box["width"] / 2, box["y"] + box["height"] * 0.5)


def test_a_tap_drops_the_floor_from_where_it_hangs(site, context):   # T1, T13
    page = open_game(site, context)
    page.click("#aloita")
    assert page.evaluate("[phase, crane.state]") == ["play", "hang"]
    page.evaluate("for (let i = 0; i < 40; i++) step(1 / 60)")
    page.evaluate("lastT = performance.now() + 1e6")   # the game's clock stands still: the tap alone acts
    want = page.evaluate("hookX(crane, acc)")
    tap(page)
    assert page.evaluate("crane.state") == "fall"
    assert page.evaluate("crane.x") == pytest.approx(want)
    tap(page)   # a second tap in the air does nothing
    assert page.evaluate("crane.x") == pytest.approx(want)
    page.evaluate("for (let i = 0; i < 40; i++) step(1 / 60)")
    assert page.evaluate("floors.length") == 1
    assert page.evaluate("floors[0].x") == pytest.approx(want)
    assert page.evaluate("metres()") == 3
    assert page.errors == []


def test_a_tap_counts_at_its_own_moment_not_the_next_frames(site, context):
    page = open_game(site, context)
    page.click("#aloita")
    got = page.evaluate("""() => { for (let i = 0; i < 40; i++) step(1 / 60); acc = 0; lastT = 1000;
      const c = crane, want = hookX(c, 0.095);
      const e = new PointerEvent('pointerdown', { isPrimary: true, bubbles: true }); Object.defineProperty(e, 'timeStamp', { value: 1095 });
      document.getElementById('c').dispatchEvent(e); return [c.x, want, c.state]; }""")
    assert got[2] == "fall" and got[0] == pytest.approx(got[1], abs=1e-6)


def test_perfect_steadies_crooked_sways_and_past_the_edge_falls_off(site, context):   # T2, T3, T4
    page = open_game(site, context)
    page.click("#aloita")
    res = {}
    for dx in (0, 20, -40, 60, -60):
        page.evaluate(TOWER, 10)
        page.evaluate("wob = 0.4")
        r = page.evaluate(DROP, dx)
        assert r["error"] < 0.5, "the test never got the floor where it wanted"
        res[dx] = {**r, **page.evaluate("({ wob, x: topFloor().x, m: metres() })")}
    assert res[0]["grew"] == 1 and res[0]["x"] == 0 and res[0]["wob"] < 0.4
    for dx in (20, -40):
        assert res[dx]["grew"] == 1 and res[dx]["x"] == pytest.approx(dx, abs=1) and res[dx]["wob"] > 0.4
    assert res[-40]["wob"] > res[20]["wob"]
    for dx in (60, -60):
        assert res[dx]["grew"] == 0 and res[dx]["fell"] == 1 and res[dx]["m"] == 30 and res[dx]["wob"] > res[-40]["wob"]
    assert page.errors == []


def test_two_perfect_floors_in_a_row_make_the_next_ones_taller(site, context):   # T7
    page = open_game(site, context)
    page.click("#aloita")
    page.evaluate(TOWER, 5)
    heights = []
    for _ in range(8):
        assert page.evaluate(DROP, 0)["grew"] == 1
        heights.append(page.evaluate("crane.h / M"))
    assert heights == [3, 4, 4, 5, 5, 6, 6, 6]
    page.evaluate(DROP, 30)
    assert page.evaluate("[streak, crane.h / M]") == [0, 3]


def test_a_full_meter_topples_the_tower_and_the_height_is_sent_once(site, context):   # T5, T6
    page = open_game(site, context, {"ennatys": "20"})
    page.click("#aloita")
    page.evaluate(TOWER, 10)
    page.evaluate("wob = 0.95")
    page.evaluate(DROP, 60)
    assert page.evaluate("phase") == "fall"
    page.evaluate("for (let i = 0; i < 400; i++) { step(1 / 60); moveCamera(1 / 60); draw(0); }")
    assert page.evaluate("[phase, sent]") == ["end", [30]]
    assert page.inner_text("#tulos") == "30 m" and page.inner_text("#uusiEnnatys") == "Uusi ennätys!"
    assert "ohi" in page.inner_text("#syy")
    assert page.evaluate("localStorage.getItem('ai-pelit:torni:kesken1')") is None
    # A finger still tapping as the card comes up does not start a new round; a moment later it does.
    page.evaluate("endedAt = performance.now(); document.getElementById('uudestaan').click()")
    assert page.evaluate("phase") == "end"
    page.wait_for_function("performance.now() - endedAt > 400", polling=50)
    page.click("#uudestaan")
    assert page.evaluate("[phase, floors.length, wob, sent.length]") == ["play", 0, 0, 1]
    assert page.errors == []


def test_the_record_is_saved_the_moment_it_is_reached(site, context):   # T6
    page = open_game(site, context)
    page.click("#aloita")
    page.evaluate(TOWER, 9)
    page.evaluate(DROP, 0)
    assert page.evaluate("localStorage.getItem('ai-pelit:torni:ennatys')") == "30"


def test_the_crane_lets_go_by_itself_and_doing_nothing_goes_nowhere(site, context):   # T8
    page = open_game(site, context)
    page.click("#aloita")
    page.evaluate("for (let i = 0; i < 60 * 60; i++) step(1 / 60)")
    assert page.evaluate("[phase, metres()]") == ["play", 0], "the first floors wait for the player"
    ends = page.evaluate("""(tower) => { const out = []; for (let k = 0; k < 40; k++) { start(); eval(tower)(3);
      let i = 0; while (phase === 'play' && i++ < 60 * 600) step(1 / 60); out.push([phase, metres()]); } return out; }""", TOWER)
    assert all(p == "fall" for p, _ in ends)
    assert sorted(m for _, m in ends)[20] < 40
    assert page.errors == []


def test_tapping_at_once_every_time_loses_to_aiming(site, context):
    page = open_game(site, context)
    play = """([aim, rounds]) => { const out = []; const noise = () => { let u = -6; for (let i = 0; i < 12; i++) u += Math.random(); return u; };
      for (let k = 0; k < rounds; k++) { start(); let at = null, i = 0;
        while (phase === 'play' && i++ < 60 * 900) {
          if (crane && crane.state === 'hang' && T > crane.born + 0.35) {
            if (at === null) { if (!aim || !topFloor()) at = T; else { const miss = r => hookX(crane, r) + crane.wind - topFloor().x - sway(r + FALL);
              for (let r = 0; r < 0.4; r += 1 / 240) if (miss(r) * miss(r + 1 / 240) <= 0) { at = T + r + noise() * aim; break; } } }
            if (at !== null && at <= T + 1 / 60) { letGo(Math.max(0, at - T)); at = null; }
          }
          step(1 / 60); }
        out.push(metres()); }
      return out.sort((a, b) => a - b)[rounds >> 1]; }"""
    lazy, clumsy, good = (page.evaluate(play, [a, 41]) for a in (0, 0.15, 0.06))
    assert lazy < 20, lazy
    assert clumsy > 1.4 * lazy and good > 2.5 * clumsy, (lazy, clumsy, good)
    assert 90 < good < 260, good   # a round that a person can finish, and beat


def test_wind_and_narrow_floors_come_later_and_show_before_the_tap(site, context):   # T10
    page = open_game(site, context)
    page.click("#aloita")
    seen = page.evaluate("""(tower) => { const out = {}; for (const n of [5, 19, 23, 33, 36]) { eval(tower)(n); const a = [];
      for (let i = 0; i < 30; i++) { newCrane(); a.push([Math.abs(crane.wind), crane.w]); } out[n] = a; } return out; }""", TOWER)
    assert all(w == 0 and size == 92 for n in ("5", "19") for w, size in seen[n])
    assert all(10 <= w <= 34 for w, _ in seen["23"])
    assert all(size == 92 for _, size in seen["33"]) and all(size == 70 for _, size in seen["36"])
    # The windsock is drawn while the floor still hangs.
    drawn = page.evaluate("""() => { newCrane(); crane.wind = 20; const old = windsock, a = []; windsock = (x, y, w) => { a.push(w); old(x, y, w); };
      for (let i = 0; i < 30; i++) step(1 / 60); draw(0); windsock = old; return [crane.state, a]; }""")
    assert drawn == ["hang", [20]]


def test_a_reload_goes_on_from_the_same_tower(site, context):   # T11
    page = open_game(site, context)
    page.click("#aloita")
    page.evaluate(TOWER, 12)
    page.evaluate(DROP, 25)
    before = page.evaluate("[floors.length, metres(), wob, topFloor().x]")
    page.goto(site.url + URL)
    assert "39 m" in page.inner_text("#jatka")
    page.click("#jatka")
    after = page.evaluate("[floors.length, metres(), wob, topFloor().x]")
    assert after == pytest.approx(before, abs=0.06)
    assert page.evaluate("phase") == "play" and page.errors == []


def test_turning_the_phone_keeps_the_round(site, context):   # T11
    page = open_game(site, context)
    page.click("#aloita")
    page.evaluate(TOWER, 6)
    turn(page, {"width": 740, "height": 360})
    page.evaluate("resize(); draw(0)")
    assert page.evaluate("[phase, floors.length, W, H]") == ["play", 6, 740, 360]


@pytest.mark.parametrize("bad", ["{", "7", '{"f":[]}', '{"f":[[0,-5,92,"koti",1]],"wob":0}', '{"f":[[0,48,92,"outo",1]],"wob":2}',
                                 json.dumps({"f": [[0, 48, 92, "outo", 1]], "wob": 0})])
def test_a_broken_save_does_not_stop_the_game(site, context, bad):   # T13
    page = open_game(site, context, {"kesken1": bad, "ennatys": "x"})
    page.click("#aloita")
    page.evaluate("step(1 / 60); draw(0)")
    assert page.evaluate("phase") == "play" and page.errors == []


@pytest.mark.parametrize("size", [(360, 640), (360, 740), (740, 360)])
def test_everything_fits_and_the_falling_floor_is_in_sight(site, context, size):   # T9, T12
    page = open_game(site, context, {"ennatys": "188"}, {"width": size[0], "height": size[1]})
    inside = """(ids) => ids.every(i => { const r = document.querySelector(i).getBoundingClientRect(); return r.width > 0 && r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight; })"""
    assert page.evaluate(inside, ["#menu .kortti", "#aloita"])
    page.click("#aloita")
    page.evaluate(TOWER, 30)
    page.evaluate("streak = 6; newCrane(); for (let i = 0; i < 30; i++) step(1 / 60); snapCamera(); hud(); draw(0)")
    # The tallest floor's roof, at either end of the swing, is on the screen and clear of the score box.
    spot = page.evaluate("""() => { const u = U * zoom, y = anchorY() + (camY - topY() - TUNE.gap - crane.h) * u;
      const x = anchorX() + (crane.cx + TUNE.swing + crane.w / 2 - camX) * u; const b = document.getElementById('hud').getBoundingClientRect();
      return [x, y, b.left, b.bottom]; }""")
    assert spot[0] <= size[0] and spot[1] >= 0
    assert spot[0] < spot[2] or spot[1] > spot[3], spot
    # The city has sunk out of the way by now, and the sky has changed.
    assert page.evaluate("camY / M") > 80
    page.evaluate("wob = 1; reason = 'Viimeinen kerros jäi liian vinoon.'; topple(); for (let i = 0; i < 300; i++) step(1 / 60)")
    assert page.evaluate("phase") == "end" and page.evaluate(inside, ["#loppu .kortti", "#uudestaan"])
    assert page.errors == []
