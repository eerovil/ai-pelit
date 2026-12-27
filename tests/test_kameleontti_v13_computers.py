"""Kameleontti v13 (#1047): rounds of the computer's players: where they hide, how many the seeker finds and how it
searches. A file of its own, so these long tests run beside the others."""
import pytest

from test_kameleontti_v13 import OUTDOORS, PLACES, FIVE, open_game

# A whole round of five computer players: how long, who won, how many were never found.
# The points a hider gets are not counted here: nothing below reads them, and counting them takes half the time.
SIM = """([mode, seeds, white, map]) => (window.givePoints = () => {}, seeds).map(seed => {
  const w = newWorld(seed, mode, """ + FIVE + """, seed, null, map); let n = 0;
  while (w.phase !== 'over' && n++ < 60 * 260) {
    for (const k of w.ks) { const a = aiStep(w, k, STEP); movePlayer(w, k, a, STEP); if (a.fire) shoot(w, k, eyeOf(k), aimOf(k.look, k.pitch)); }
    if (white && w.phase === 'hide') for (const k of hiders(w)) clearPaint(k);
    tickClock(w, STEP);
  }
  return { phase: w.phase, won: w.won, kept: hiders(w).length, found: w.ks.filter(k => k.foundAt !== null).map(k => k.foundAt - w.huntAt) };
})"""


@pytest.mark.parametrize("place", PLACES)
@pytest.mark.parametrize("kind", ["maalaus", "esine"])
def test_every_computer_hider_can_be_reached_and_hit(site, context, kind, place):
    page = open_game(site, context)
    bad = page.evaluate("""([kind, map]) => { const bad = []; let high = 0;
      for (let seed = 1; seed <= 12; seed++) {
        const w = newWorld(seed * 71, kind, """ + FIVE + """, 0, null, map); let n = 0;
        while (w.phase === 'hide' && n++ < 60 * 70) { for (const k of w.ks) movePlayer(w, k, aiStep(w, k, STEP), STEP); tickClock(w, STEP); }
        for (const h of hiders(w)) { let ok = false; high += h.y >= 0.9;
          for (let i = 0; i < GW * GH && !ok; i++) { const [x, z] = cellAt(i), d = Math.hypot(x - h.x, z - h.z); if (!w.ai.grid[i] || w.ai.reach[i] < 0 || d > 3.5) continue;
            const e = [x, groundY(w.map.soil, x, z) + EYE, z], y = h.y + sizeOf(h).h / 2, v = [h.x - x, y - e[1], h.z - z], l = Math.hypot(...v), dir = v.map(c => c / l), wall = rayHouse(w.solids, e, dir, 40), hit = rayPlayer(h, e, dir, 40);
            ok = !!hit && (!wall || hit.t < wall.t); }
          if (!ok) bad.push([seed, h.id, h.pose, h.prop]); } }
      return [bad, high]; }""", [kind, place])
    assert bad[0] == []
    if place in OUTDOORS:      # of 48 hiders, some up on the high ground and some below
        assert 8 <= bad[1] <= 44


@pytest.mark.parametrize("place", OUTDOORS)
@pytest.mark.parametrize("kind", ["maalaus", "esine"])
def test_a_computer_hider_beside_high_ground_ends_in_its_own_place(site, context, kind, place):
    """Beside a rock or a wall the nearest ground to stand on can be up on it: a hider climbed there and hid in the open (#971)."""
    page = open_game(site, context)
    hidden, lost = page.evaluate("""([kind, map]) => { const lost = []; let hidden = 0;
      for (let seed = 1; seed <= 20; seed++) {
        const w = newWorld(seed, kind, """ + FIVE + """, seed, null, map); let n = 0;
        while (w.phase === 'hide' && n++ < 60 * 70) { for (const k of w.ks) movePlayer(w, k, aiStep(w, k, STEP), STEP); tickClock(w, STEP); }
        for (const h of hiders(w)) { const s = w.ai.m[h.id].spot; hidden++;
          if (!s || Math.hypot(s.x - h.x, s.z - h.z) > 0.02 || Math.abs(s.y - h.y) > 0.3) lost.push([seed, h.id, s && [s.x, s.y, s.z], [h.x, h.y, h.z]]); } }
      return [hidden, lost]; }""", [kind, place])
    assert hidden == 80 and lost == []


@pytest.mark.parametrize("place", PLACES)
def test_paint_decides_how_soon_the_computer_finds(site, context, place):
    page = open_game(site, context)
    # 24 painted rounds: 8 swung too much from run to run once the computer found three of four (v13).
    paint = page.evaluate(SIM, ["maalaus", list(range(1, 25)), False, place])
    white = page.evaluate(SIM, ["maalaus", list(range(1, 9)), True, place])
    assert all(r["phase"] == "over" for r in paint + white)
    kept, bare = sum(r["kept"] for r in paint) / 24, sum(r["kept"] for r in white) / 8
    assert bare <= 0.4 and kept >= bare + 0.4      # of 4 hiders
    # v12 found two of four and nobody at all in every tenth round: "Ai etsijä on aika huono" (the owner).
    assert kept <= 1.75
    assert sum(not r["found"] for r in paint) <= 4
    # Nor is it too good at once: it warms up, and a round is not over before it began.
    assert sum(len(r["found"]) == 4 and max(r["found"]) < 20 for r in paint) <= 1


# A seeker looks at me from across the open floor; I stand still and match the place only so well.
LOOKED_AT = """([sus, still]) => { const w = newWorld(3, 'maalaus', """ + FIVE + """, 0, ['c0'], 'koti'), s = w.ks[0], h = w.ks[1];
  w.ks = [s, h]; while (w.phase !== 'hunt') { h.ready = true; tickClock(w, STEP); }
  w.huntAt = w.time - 60;   // a minute into the hunt: warmed up
  aiRound(w); let spot, far = 0;
  for (let i = 1; i < 60 && far < 4; i++) {   // a wall with open floor before it
    spot = wallSpot(w, rng(i), c => w.ai.grid[c] && w.ai.reach[c] >= 0, []); far = 0;
    for (let t = 0.8; t < 6; t += 0.2) { if (!fits(w, spot.x + spot.out[0] * t, 0, spot.z + spot.out[1] * t, STAND)) break; far = t; }
  }
  Object.assign(h, { x: spot.x, y: spot.y, z: spot.z, yaw: spot.yaw, pose: spot.pose });
  Object.assign(s, { x: h.x + spot.out[0] * far, z: h.z + spot.out[1] * far, look: Math.atan2(spot.out[0], spot.out[1]) });
  // The match is held as given, so only what the seeker does with its suspicion is judged.
  const m = w.ai.m.c0, real = blendFrom; m.wrong = 1e9; m.sus.c1 = sus;
  window.blendFrom = (...a) => ({ ...real(...a), blend: still });
  let near = far, shot = null, left = null;
  for (let n = 0; n < 60 * 25; n++) { const a = aiStep(w, s, STEP); movePlayer(w, s, a, STEP); const d = Math.hypot(s.x - h.x, s.z - h.z); near = Math.min(near, d); if (a.fire && shot === null) { shot = d; break; } if (near < 2.2 && d > 3 && left === null) left = n / 60; }
  window.blendFrom = real; return { far, near, shot, left }; }"""


def test_the_computer_comes_closer_to_what_looks_odd_and_leaves_what_looks_right(site, context):
    page = open_game(site, context)
    # A little odd: it walks up before it is sure.
    odd = page.evaluate(LOOKED_AT, [0.35, 0.78])
    assert odd["far"] >= 3 and odd["near"] < 2.2 and odd["shot"] is not None and odd["shot"] < odd["far"] - 0.5, odd
    # Suspected, but the colours match: it comes, looks, does not shoot and goes on.
    right = page.evaluate(LOOKED_AT, [0.35, 1])
    assert right["near"] < 2.2 and right["shot"] is None and right["left"] is not None, right


@pytest.mark.parametrize("place", PLACES)
def test_the_computer_searches_every_room_before_it_comes_back_to_one(site, context, place):
    page = open_game(site, context)
    rooms, order = page.evaluate("""map => { const w = newWorld(4, 'maalaus', """ + FIVE + """, 0, ['c0'], map), s = w.ks[0], order = [];
      w.ks = [s]; w.phase = 'hunt'; w.t = 1e9; aiRound(w); const m = w.ai.m.c0; m.wrong = 1e9; let to = null;
      for (let n = 0; n < 60 * 200 && order.length < w.map.rooms.length; n++) { const a = aiStep(w, s, STEP); movePlayer(w, s, a, STEP); if (m.to && m.to !== to) { to = m.to; order.push(m.room); } }
      return [w.map.rooms.length, order]; }""", place)
    assert sorted(order) == list(range(rooms)), order


@pytest.mark.parametrize("place", PLACES)
def test_prop_hunt_can_be_won_by_both_sides(site, context, place):
    page = open_game(site, context)
    # 40 rounds, not 10: Chrome's optimiser changes the last digits of Math results, so the same
    # seeds give other rounds from run to run and 10 rounds of v6 swung from 6 to 13 kept (#971).
    rows = page.evaluate(SIM, ["esine", list(range(1, 41)), False, place])
    assert all(r["phase"] == "over" for r in rows)
    kept = sum(r["kept"] for r in rows)
    assert 8 <= kept <= 80      # of 160 hiders; about 40 in v13
