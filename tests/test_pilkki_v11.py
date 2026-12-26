"""Pilkkiminen v5 (#345): a nibble felt at the jig, so a fish is noticed without a sounder; and
everything of v2 (#289): walking on the ice, the sounder chosen in the menu, baits, and fish that
school, fear the pike, and one giant pike.

The world steps by hand (`run()`); each phone in a room is its own Chromium context, and the room
relay is `Relay` from test_rooms_lib.
"""

import json
import math

import pytest

from conftest import ROOT, turn
from test_rooms_lib import Relay

URL = "games/pilkki/v11/"

RUN = "() => { window.run = (cond, max = 30) => { for (let t = 0; t < max && cond(); t += DT) { update(DT); closing(DT); } }; }"

# Plays a fight as a careful player: reel while the line is easy, let go when it gets tight.
FIGHT = """() => {
  for (let t = 0; t < 180 && phase === 'fight'; t += DT) {
    holding = fight.T > 0.85 ? 0 : fight.T < 0.6 ? 1 : holding;
    update(DT);
  }
  holding = 0;
  return phase;
}"""

# Twitches the jig on the beat until the fish bites (or n twitches go by).
ON_BEAT = """(n) => {
  let k = 0;
  for (let i = 0; i < 60 / DT && phase === 'jig' && k < n; i++) {
    const before = Math.floor(beat);
    update(DT);
    if (Math.floor(beat) !== before) { twitch(); k++; }
  }
  return [phase, k];
}"""


def open_game(site, context):
    site.build(ROOT / "games")
    page = context.new_page()
    page.errors = []
    page.on("pageerror", lambda e: page.errors.append(str(e)))
    page.goto(site.url + URL)
    page.evaluate(RUN)
    return page


def start(site, context, radar="ei"):
    page = open_game(site, context)
    page.click(f'#gear button[data-t="{radar}"]')
    page.click("#go")
    return page


# The angler at a hole in the middle of the lake, the lake's only fish waiting at 2 m beside the jig.
def ready(page, sp="ahven", g=200, bait=None):
    page.evaluate(f"""() => {{
      rivals = []; schools = [];
      stand(LAKE_W / 2, LAKE_H / 2);
      const h = hole(me.x, me.y, 'me', true); holes.push(h); atHole(h); jigD = 2;
      const f = newFish(lake.spots[0], '{sp}'); f.g = {g}; f.d = 2; f.lx = f.wx = f.gx = me.x + 0.4; f.ly = f.wy = f.gy = me.y; f.linger = 999;
      pond = [f]; sight();
      {f"bait = '{bait}';" if bait else ""}
      run(() => !target, 3);
    }}""")


def tap(page, b):
    page.mouse.click(b["x"] + b["w"] / 2, b["y"] + b["h"] / 2)


def test_a_contest_starts_on_the_ice_by_the_shore(site, context):
    page = start(site, context)
    assert page.evaluate("[phase, holes.length, left > 299]") == ["ice", 0, True]
    assert 0.8 < page.evaluate("shoreOf(me.x, me.y)") < 0.9
    # The lake is far bigger than the screen.
    assert page.evaluate("LAKE_W * icePx > 4 * W && LAKE_H * icePx > 2 * H")
    assert page.errors == []


def test_a_tap_walks_there_and_the_button_drills_a_hole_where_the_angler_stands(site, context):
    page = start(site, context)
    page.evaluate("stand(LAKE_W / 2, LAKE_H / 2)")
    # A tap 10 m to the right of the angler: it walks there.
    page.mouse.click(180 + 10 * page.evaluate("icePx"), 370)
    page.evaluate("run(() => !standing(), 5)")
    assert abs(page.evaluate("me.x - LAKE_W / 2") - 10) < 0.6 and abs(page.evaluate("me.y - LAKE_H / 2")) < 2
    tap(page, page.evaluate("actBtn"))
    assert page.evaluate("phase") == "drill"
    page.evaluate("turnAuger(TURNS * Math.PI * 2)")
    assert page.evaluate("[phase, holes.length, spot.drilled, Math.abs(spot.x - me.x) < 0.01, spot.depth === depthAt(me.x, me.y)]") == ["jig", 1, True, True, True]
    # Up onto the ice, a walk away and back: the old hole needs no drilling.
    tap(page, page.evaluate("walkBtn"))
    assert page.evaluate("phase") == "ice"
    page.evaluate("me.tx = me.x + 8; run(() => !standing(), 5); me.tx = me.x - 8.3; run(() => !standing(), 5)")
    assert page.evaluate("holeHere() === holes[0]") is True
    tap(page, page.evaluate("actBtn"))
    assert page.evaluate("[phase, holes.length]") == ["jig", 1]
    assert page.errors == []


def test_pinching_the_ice_zooms_the_view_but_never_shows_the_whole_lake(site, context):
    page = start(site, context)
    page.evaluate("stand(LAKE_W / 2, LAKE_H / 2)")
    base = page.evaluate("icePx")
    pinch = """([d0, d1]) => {
      const ev = (type, id, px) => c.dispatchEvent(new PointerEvent(type, { pointerId: id, clientX: px, clientY: 370, bubbles: true }));
      ev('pointerdown', 1, 180 - d0 / 2); ev('pointerdown', 2, 180 + d0 / 2);
      for (let k = 1; k <= 5; k++) { const d = d0 + (d1 - d0) * k / 5; ev('pointermove', 1, 180 - d / 2); ev('pointermove', 2, 180 + d / 2); }
      ev('pointerup', 1, 180 - d1 / 2); ev('pointerup', 2, 180 + d1 / 2);
    }"""
    page.evaluate(pinch, [100, 200])
    assert abs(page.evaluate("icePx") - 2 * base) < 0.5
    # A pinch is not a walk.
    assert page.evaluate("standing()") is True
    page.evaluate(pinch, [300, 10])
    assert page.evaluate("zoom") == 0.35
    assert page.evaluate("LAKE_W * icePx > W && LAKE_H * icePx > H * 0.5") is True
    # And a tap still walks, at the new scale.
    page.mouse.click(180 + 10 * page.evaluate("icePx"), 370)
    page.evaluate("run(() => !standing(), 5)")
    assert abs(page.evaluate("me.x - LAKE_W / 2") - 10) < 0.6


def test_the_fish_show_through_the_ice_only_in_the_debug_address(site, context):
    page = start(site, context)
    assert page.evaluate("DEBUG") is False
    page.goto(site.url + URL + "?kalat")
    assert page.evaluate("DEBUG") is True


def test_the_angler_cannot_walk_off_the_lake(site, context):
    page = start(site, context)
    page.evaluate("stand(LAKE_W - 10, LAKE_H / 2)")
    page.mouse.click(359, 370)
    page.evaluate("run(() => !standing(), 10)")
    assert page.evaluate("shoreOf(me.x, me.y)") <= 0.951


def test_without_a_sounder_no_fish_show_and_the_depth_is_found_by_the_jig(site, context):
    page = start(site, context)
    ready(page)
    page.evaluate("spot.known = false")
    assert page.evaluate("shownFish()") == []
    # The jig let down to the bottom tells the depth.
    page.evaluate("jigGoal = 99; run(() => jigGoal !== null, 10)")
    assert page.evaluate("spot.known") is True
    # A new hole with a sounder: the depth is known at once.
    page.evaluate("radar = 'kaiku'; toIce(); me.x = me.tx = me.x + 5; iceAction()")
    assert page.evaluate("[phase, spot.known]") == ["drill", True]


def test_the_flasher_shows_only_what_is_under_the_hole_and_roughly_its_size(site, context):
    page = start(site, context, "kaiku")
    ready(page)
    page.evaluate("""() => {
      const near = newFish(lake.spots[0], 'lahna'); near.g = 2000; near.lx = near.wx = spot.x + 0.3; near.ly = near.wy = spot.y; near.d = 4; near.school = 0; near.linger = 999;
      const off = newFish(lake.spots[0], 'ahven'); off.lx = off.wx = spot.x + 3; off.ly = off.wy = spot.y; off.school = 0; off.linger = 999;
      pond.push(near, off); sight(); window.near = near;
    }""")
    shown = page.evaluate("shownFish()")
    ids = page.evaluate("[pond[0].id, near.id]")
    assert sorted(m["id"] for m in shown) == sorted(ids)
    big = next(m for m in shown if m["id"] == ids[1])
    assert abs(big["d"] - 4) < 0.3 and 0.8 < big["size"] < 1.7


def test_the_sonar_shows_the_fish_round_the_hole_but_not_exactly(site, context):
    page = start(site, context, "tutka")
    ready(page)
    page.evaluate("for (let i = 0; i < 8; i++) { const f = newFish(lake.spots[0], 'ahven'); f.lx = f.wx = spot.x + i - 4; f.ly = f.wy = spot.y; f.school = 0; f.linger = 999; pond.push(f); } sight()")
    page.evaluate("run(() => true, 2)")
    real = page.evaluate("Object.fromEntries(fish.map(f => [f.id, [f.x, f.d]]))")
    shown = page.evaluate("shownFish()")
    assert len(shown) == len(real)
    offs = [math.hypot(m["x"] - real[str(m["id"])][0], m["d"] - real[str(m["id"])][1]) for m in shown]
    assert max(offs) < 1.5 and sum(o > 0.05 for o in offs) >= len(offs) // 2


def test_a_fish_coming_to_the_jig_is_felt_as_a_nibble_without_a_sounder(site, context):
    page = start(site, context)
    page.evaluate("navigator.vibrate = ms => (window.buzz = (window.buzz || []).concat(ms), true)")
    # No fish near: no nibble.
    page.evaluate("""() => { rivals = []; schools = []; pond = []; stand(LAKE_W / 2, LAKE_H / 2);
      const h = hole(me.x, me.y, 'me', true); holes.push(h); atHole(h); jigD = 2; nibN = 0; run(() => true, 5); }""")
    assert page.evaluate("[nibN, shownFish().length]") == [0, 0]
    # A perch comes to look: the rod tip dips, the phone buzzes, and it keeps nibbling.
    page.evaluate("""() => { const f = newFish(lake.spots[0], 'ahven'); f.d = 2; f.lx = f.wx = f.gx = me.x + 0.4; f.ly = f.wy = f.gy = me.y; f.linger = 999;
      pond = [f]; sight(); update(DT); window.first = [nibN, nib, rodPull()]; }""")
    n, nib, pull = page.evaluate("first")
    assert n == 1 and nib > 0.3 and pull > 0.15
    assert page.evaluate("buzz.length") >= 1
    page.evaluate("run(() => true, 8)")
    assert page.evaluate("nibN") >= 3
    # Keener, stronger: halfway and nearly there give firmer nibbles.
    page.evaluate("nibN = 0")
    page.evaluate(ON_BEAT, 4)
    assert page.evaluate("nibN") >= 1 and max(v for v in page.evaluate("buzz") if v) >= 18


def test_twitching_on_the_beat_with_the_right_bait_makes_a_fish_bite(site, context):
    page = start(site, context)
    ready(page)
    phase, n = page.evaluate(ON_BEAT, 10)
    assert phase == "bite" and 4 <= n <= 6
    page.mouse.click(180, 500)
    assert page.evaluate("[phase, fight.fish.sp]") == ["fight", "ahven"]


def test_a_fish_bites_slowly_on_a_bait_it_cares_little_for_and_not_at_all_on_one_it_does_not_want(site, context):
    page = start(site, context)
    ready(page, bait="kalanpala")
    phase, n = page.evaluate(ON_BEAT, 20)
    assert phase == "bite" and n >= 10
    # A burbot does not come to a bright jig at all.
    ready(page, "made", 800, bait="kirkas")
    assert page.evaluate("target") is None
    page.evaluate("bait = 'kalanpala'; pond[0].d = jigD; run(() => !target, 3)")
    assert page.evaluate("target && target.sp") == "made"


def test_changing_the_bait_in_the_water_takes_a_moment_on_the_ice_none(site, context):
    page = start(site, context)
    ready(page)
    tap(page, page.evaluate("baitBtn"))
    assert page.evaluate("baitOpen") is True
    row = page.evaluate("baitRows().find(r => r.k === 'mormyska')")
    tap(page, row)
    assert page.evaluate("[phase, bait, baitOpen]") == ["bait", "mormyska", False]
    assert page.evaluate("localStorage.getItem('ai-pelit:pilkki:syotti')") == '"mormyska"'
    page.evaluate("run(() => phase === 'bait', 5)")
    page.evaluate("run(() => jigGoal !== null, 5)")
    assert page.evaluate("phase") == "jig" and abs(page.evaluate("jigD") - 2) < 0.05
    page.evaluate("toIce(); pickBait('kirkas')")
    assert page.evaluate("[phase, bait]") == ["ice", "kirkas"]


@pytest.mark.parametrize("sp,bait", [("ahven", "kirkas"), ("kuha", "tasapaino")])
def test_the_biggest_fish_can_be_landed_by_letting_go_in_time(site, context, sp, bait):
    page = start(site, context)
    big = page.evaluate(f"SPECIES['{sp}'].w[1]")
    ready(page, sp, big, bait)
    page.evaluate(ON_BEAT, 12)
    page.evaluate("strike()")
    assert page.evaluate(FIGHT) == "caught"
    assert page.evaluate("[myG, pond.length]") == [big, 0]


def test_a_pike_bites_the_line_off_if_it_is_held_tight_in_a_rush(site, context):
    page = start(site, context)
    ready(page, "hauki", 3000)
    page.evaluate(ON_BEAT, 12)
    page.evaluate("strike(); Math.random = () => 0.01; holding = 1; run(() => phase === 'fight', 30)")
    assert page.evaluate("[phase, snapWhy]") == ["snap", "Hauki katkaisi siiman hampaillaan!"]
    assert page.evaluate("pond.length") == 1


def test_the_giant_pike_can_be_landed_with_patience(site, context):
    page = start(site, context)
    ready(page, "hauki", 14000)
    page.evaluate("pond[0].giant = true")
    page.evaluate(ON_BEAT, 12)
    # Let go in every rush (the game says when): its teeth never get the line.
    page.evaluate("strike()")
    assert page.evaluate(FIGHT.replace("fight.T > 0.85 ?", "fight.burst > 0 || fight.T > 0.85 ?")) == "caught"
    assert page.evaluate("myG") == 14000
    page.evaluate("phaseT = 0.6")
    assert page.evaluate("landed.g >= GIANT[0]") is True


def test_the_lake_has_schools_lone_pike_and_burbot_and_one_giant(site, context):
    page = start(site, context)
    res = page.evaluate("""() => ({
      giants: pond.filter(f => f.giant).length,
      giantKind: pond.find(f => f.giant).sp,
      kinds: [...new Set(pond.map(f => f.sp))],
    })""")
    assert res["giants"] == 1 and res["giantKind"] == "hauki"
    # Each fish steers itself; the schooling ones still end up in schools after a while.
    page.evaluate("rivals = []; run(() => true, 40)")
    together = page.evaluate("""() => {
      buildGrid();
      const sch = pond.filter(f => schooling(f.sp));
      const ok = sch.filter(f => near(f, 5, []).filter(q => q.sp === f.sp).length >= 2).length;
      return ok / sch.length;
    }""")
    assert together > 0.7
    # And they keep moving: not one block standing still.
    moving = page.evaluate("pond.filter(f => schooling(f.sp) && Math.hypot(f.mx, f.my) > 0.05).length / pond.filter(f => schooling(f.sp)).length")
    assert moving > 0.5


def test_fish_keep_away_from_a_pike_and_a_hungry_pike_hunts(site, context):
    page = start(site, context)
    page.evaluate("rivals = []; run(() => true, 20)")
    # A pike swimming about in the open (it has eaten): the fish next to it move a few metres off.
    page.evaluate("""() => {
      const f = pond.find(q => q.sp === 'sarki' || q.sp === 'ahven');
      const p = newFish(lake.spots[0], 'hauki'); p.g = 3000; p.lx = p.wx = p.hx = f.lx + 1; p.ly = p.wy = p.hy = f.ly; p.linger = 999; p.go = true; p.wy = p.ly + 0.01; p.wx = p.lx; p.full = 999;
      pond.push(p); window.pk = p; buildGrid();
      window.close = pond.filter(q => q !== p && Math.hypot(q.lx - p.lx, q.ly - p.ly) < 2.5);
      window.before = close.reduce((a, q) => a + Math.hypot(q.lx - p.lx, q.ly - p.ly), 0) / close.length;
    }""")
    # (Held where it is, swimming on the spot, so only the fish move.)
    page.evaluate("for (let t = 0; t < 3; t += DT) { pk.go = true; pk.wx = pk.hx + 0.5; pk.wy = pk.hy; pk.lx = pk.hx; pk.ly = pk.hy; update(DT); }")
    after = page.evaluate("close.reduce((a, q) => a + Math.hypot(q.lx - pk.lx, q.ly - pk.ly), 0) / close.length")
    assert after > page.evaluate("before") + 0.5
    # Hungry, it creeps up on a fish, darts, and in time eats some.
    # (A small school of perch kept passing by it, so the test does not wait on chance. Each strike
    # lands only 36 % of the time: eight trials ate after 10 to 110 s, and CI once saw none in
    # 120 s (#355), so it gets up to 600 s.)
    page.evaluate("""() => {
      pk.full = 0;
      for (let t = 0; t < 600 && !pk.eaten; t += 10) {
        for (let i = 0; i < 12; i++) { const f = newFish(lake.spots[0], 'ahven'); f.g = 60; f.lx = f.gx = pk.lx + 6 + Math.random() * 3; f.ly = f.gy = pk.ly + Math.random() * 3; f.linger = 999; pond.push(f); }
        run(() => !pk.eaten, 10);
      }
    }""")
    assert page.evaluate("pk.eaten") >= 1 and page.evaluate("pk.full") > 0


def test_fish_up_to_the_search_distance_are_found(site, context):
    page = start(site, context)
    found = page.evaluate("""() => {
      pond = []; rivals = [];
      const p = newFish(lake.spots[0], 'hauki'); p.lx = 100.1; p.ly = 80.1; pond.push(p);
      const ids = [];
      for (const d of [12, 13, 13.9]) { const f = newFish(lake.spots[0], 'ahven'); f.lx = p.lx + d; f.ly = p.ly; pond.push(f); ids.push(f.id); }
      buildGrid();
      const got = near(p, 14, []).map(f => f.id);
      return ids.every(id => got.includes(id));
    }""")
    assert found is True


def test_a_pike_that_has_eaten_still_hunts_no_more_after_a_reload(site, context):
    page = start(site, context)
    page.evaluate("""() => {
      rivals = [];
      const p = pond.find(f => f.sp === 'hauki' && !f.giant); p.full = 600; p.eaten = 1; p.hx = p.lx + 3; p.hy = p.ly - 2;
      window.saved = [p.id, r1(p.hx), r1(p.hy)]; keepContest();
    }""")
    pid, hx, hy = page.evaluate("saved")
    page.reload()
    page.evaluate(RUN)
    page.click("#resume")
    pk = page.evaluate(f"(() => {{ const p = pond.find(f => f.sp === 'hauki' && f.eaten === 1); return p && [p.full > 500, p.eaten, p.hx, p.hy]; }})()")
    assert pk == [True, 1, hx, hy]


def test_a_caught_fish_is_gone_and_the_others_swim_between_spots(site, context):
    page = start(site, context)
    page.evaluate("rivals = []; pond.forEach(f => f.was = f.tgt)")
    eaten = "pond.reduce((a, f) => a + (f.eaten || 0), 0)"
    n = page.evaluate("pond.length + " + eaten)
    page.evaluate("run(() => true, 200)")
    # Only the pike took fish: every other fish is still there, many at another spot.
    assert page.evaluate("pond.length + " + eaten) == n
    assert page.evaluate("pond.filter(f => f.tgt !== f.was).length") > n * 0.3


def test_the_computer_anglers_walk_drill_and_their_holes_can_be_fished(site, context):
    page = start(site, context)
    page.evaluate("run(() => !rivals.some(r => r.holes.length), 60)")
    h = page.evaluate("const h = rivals.find(r => r.holes.length).holes[0]; [h.x, h.y]")
    page.evaluate(f"stand({h[0]}, {h[1]})")
    assert page.evaluate("holeHere() && holeHere().by !== 'me'") is True
    tap(page, page.evaluate("actBtn"))
    assert page.evaluate("[phase, holes.length]") == ["jig", 0]


def test_the_computer_anglers_get_better_level_by_level(site, context):
    page = open_game(site, context)
    means = page.evaluate("""() => [1, 6].map(l => {
      level = l; const best = [];
      for (let k = 0; k < 10; k++) {
        save(SAVE, null); newContest();
        run(() => true, CONTEST - 1);
        best.push(Math.max(...rivals.map(r => r.g)));
      }
      // The median: one big pike or bream must not decide it.
      best.sort((a, b) => a - b);
      return (best[4] + best[5]) / 2;
    })""")
    assert 50 < means[0] < 2500 and means[1] > means[0] * 1.3


def test_a_reload_keeps_the_contest_the_lake_and_the_older_versions_saves(site, context):
    page = start(site, context)
    page.evaluate("localStorage.setItem('ai-pelit:pilkki:kisa', '\"v1\"'); localStorage.setItem('ai-pelit:pilkki:kisa2', '\"v2\"')")
    # (The lake as saved, read in the same step: the game's own frames go on, and a pike may eat.)
    SNAP = "[r1(me.x), r1(me.y), holes.length, pond.length, pond.map(f => f.sp + f.g).sort().join()]"
    before = page.evaluate("() => { stand(LAKE_W / 2, LAKE_H / 2); iceAction(); turnAuger(99); toIce(); me.tx = me.x + 6; run(() => !standing(), 3); myG = 700; myN = 3; left = 200; keepContest(); return " + SNAP + "; }")
    page.reload()
    page.evaluate(RUN)
    assert "3:20" in page.locator("#resume").inner_text()
    assert page.evaluate("() => { document.getElementById('resume').click(); return " + SNAP + "; }") == before
    assert page.evaluate("[phase, myG, myN]") == ["ice", 700, 3]
    assert page.evaluate("[localStorage.getItem('ai-pelit:pilkki:kisa'), localStorage.getItem('ai-pelit:pilkki:kisa2')]") == ['"v1"', '"v2"']


def test_the_contest_ends_and_a_win_raises_the_level(site, context):
    page = start(site, context)
    page.evaluate("myG = 2500; myN = 9; rivals.forEach(r => r.g = 1000); left = 0.5; run(() => phase !== 'done', 2)")
    assert page.locator("#result").inner_text() == "Voitit kisan! 🏆 2,50 kg"
    assert page.evaluate("localStorage.getItem('ai-pelit:pilkki:taso')") == "2"


def test_the_sounder_choice_is_kept(site, context):
    page = open_game(site, context)
    page.click('#gear button[data-t="tutka"]')
    page.reload()
    page.evaluate(RUN)
    assert page.evaluate("radar") == "tutka"
    assert page.locator('#gear button[data-t="tutka"]').get_attribute("class") == "on"


# ---------- Playing with friends ----------

@pytest.fixture
def room(site, browser):
    site.build(ROOT / "games")
    relay = Relay()
    contexts = []

    def phone(name):
        ctx = browser.new_context(viewport={"width": 360, "height": 740}, is_mobile=True, has_touch=True)
        contexts.append(ctx)
        ctx.add_init_script(f"localStorage.setItem('ai-pelit:_pelaaja:nimi', {json.dumps(json.dumps(name))})")
        page = ctx.new_page()
        page.errors = []
        page.on("pageerror", lambda e: page.errors.append(str(e)))
        relay.attach(page)
        page.goto(site.url + URL)
        page.evaluate(RUN)
        return page

    def play(*names):
        host = phone(names[0])
        host.click("#multi")
        host.evaluate("AiPelitRooms.create()")
        host.wait_for_function("AiPelitRooms.isHost && AiPelitRooms.members.length === 1")
        code = host.evaluate("AiPelitRooms.code")
        guests = []
        for n in names[1:]:
            g = phone(n)
            g.click("#multi")
            g.fill("#aipr-codeIn", code)
            g.click("#aipr-joinBtn")
            g.wait_for_function("AiPelitRooms.inRoom")
            guests.append(g)
        host.wait_for_function(f"AiPelitRooms.members.filter(m => m.on).length === {len(names)}")
        host.click("#aipr-start")
        for p in [host, *guests]:
            p.wait_for_function("net.on && phase === 'ice'")
        return host, guests

    play.relay = relay
    yield play
    for ctx in contexts:
        ctx.close()


def test_friends_see_each_other_on_the_ice_and_fish_each_other_s_holes(room):
    host, [guest] = room("Eero", "Aino")
    # Each starts at its own point by the shore of the same lake.
    assert host.evaluate("JSON.stringify(lake.spots)") == guest.evaluate("JSON.stringify(lake.spots)")
    assert host.evaluate("[r1(me.x), r1(me.y)]") != guest.evaluate("[r1(me.x), r1(me.y)]")
    # Aino walks out and drills: the host sees her there, and her hole.
    guest.evaluate("stand(LAKE_W / 2, LAKE_H / 2); iceAction(); turnAuger(99); sendMe()")
    host.wait_for_function("others().some(o => o.name === 'Aino' && Math.abs(o.x - LAKE_W / 2) < 0.2) && allHoles().length === 1", timeout=4000)
    # The host walks to it and fishes it without drilling.
    host.evaluate("stand(LAKE_W / 2 + 0.5, LAKE_H / 2)")
    assert host.evaluate("holeHere() && holeHere().by !== 'me'") is True
    host.evaluate("iceAction()")
    assert host.evaluate("[phase, holes.length]") == ["jig", 0]
    # The fish are still shared: one Aino lands is gone on the host too.
    guest.wait_for_function("pond.length > 50", timeout=5000)
    caught = guest.evaluate("""() => {
      const f = pond[0]; claim(f);
      fight = { fish: f, L: 0, T: 0, over: 0, burst: 0, next: 9, t: 0, sway: 0 }; phase = 'fight';
      land(); return [f.id, f.g];
    }""")
    host.wait_for_function(f"!pond.some(f => f.id === {caught[0]})", timeout=4000)
    guest.wait_for_function(f"myG === {caught[1]}", timeout=4000)
    assert host.errors == guest.errors == []


# v7 (#536): a friend walking is drawn gliding, frame by frame, not jumping once a second.
WATCH = """(name) => {
  const seen = window.__seen = [], t0 = performance.now();
  window.__done = false;
  (function look() {
    const o = others().find(q => q.name === name);
    if (o) seen.push([o.x, o.y, performance.now() / 1000]);
    if (performance.now() - t0 < 3500) requestAnimationFrame(look); else window.__done = true;
  })();
}"""


def test_a_friend_walking_glides_on_every_phone(room):
    host, [aino, ville] = room("Eero", "Aino", "Ville")
    # Aino stands in the middle of the lake, the others see her there.
    aino.evaluate("stand(LAKE_W / 2, LAKE_H / 2)")
    for p in (host, ville):
        p.wait_for_function("others().some(o => o.name === 'Aino' && Math.abs(o.x - LAKE_W / 2) < 0.2)", timeout=4000)
    # Then she walks 12 m: the host hears her spots straight, Ville through the host.
    # She has stood a while and has just sent her spot, so her next rest send is a second away:
    # starting to walk sends at once all the same.
    aino.wait_for_function("net.stillT > 0.7")
    for p in (host, ville):
        p.evaluate(WATCH, "Aino")
    aino.evaluate("net.atT = 0.99; me.tx = LAKE_W / 2 + 12")
    for p in (host, ville):
        p.wait_for_function("window.__done", timeout=8000)
        seen = p.evaluate("window.__seen")
        steps = [(math.hypot(b[0] - a[0], b[1] - a[1]), b[2] - a[2]) for a, b in zip(seen, seen[1:])]
        moving = [d for d, _ in steps if d > 1e-4]
        # Many small steps, never much faster than her walk (6 m/s); a jump is far faster.
        # Measured per second, as a busy test machine may skip frames.
        assert len(moving) > 40, len(moving)
        fastest = max(d / max(dt, 1 / 60) for d, dt in steps)
        assert fastest < 15, fastest
        assert abs(seen[-1][0] - (aino.evaluate("LAKE_W / 2") + 12)) < 0.05
    # Standing, she sends her spot only once a second.
    sent = aino.evaluate("""() => new Promise(done => {
      let n = 0; const send = R.send;
      R.send = (m, to) => { if (m.t === 'at') n++; return send(m, to); };
      setTimeout(() => { R.send = send; done(n); }, 2500);
    })""")
    assert 1 <= sent <= 3, sent
    assert host.errors == aino.errors == ville.errors == []


# ---------- Screens ----------

@pytest.mark.parametrize("size", [(740, 360), (640, 360), (360, 640), (390, 844)])
def test_the_menu_the_ice_and_the_hole_fit_the_screen(site, browser, size):
    site.build(ROOT / "games")
    ctx = browser.new_context(viewport={"width": size[0], "height": size[1]}, is_mobile=True, has_touch=True)
    page = ctx.new_page()
    page.goto(site.url + URL)
    page.evaluate(RUN)
    for sel in ["#go", "#multi", "h1", "#gear"]:
        b = page.locator(sel).bounding_box()
        assert b["y"] >= 0 and b["y"] + b["height"] <= size[1] and b["x"] >= 0 and b["x"] + b["width"] <= size[0], sel
    page.click("#go")
    inside = "b => b.x >= 0 && b.y >= 0 && b.x + b.w <= W && b.y + b.h <= H"
    assert page.evaluate(f"[actBtn, baitBtn].every({inside})") is True
    page.evaluate("stand(LAKE_W / 2, LAKE_H / 2); iceAction(); turnAuger(99)")
    assert page.evaluate(f"[walkBtn, baitBtn].every({inside}) && walkBtn.x + walkBtn.w < holeX - 60") is True
    assert page.evaluate("baitRows().every(b => b.y >= 0 && b.y + b.h <= H)") is True
    ctx.close()


def test_turning_the_phone_on_the_ice_keeps_the_contest(site, browser):
    site.build(ROOT / "games")
    ctx = browser.new_context(viewport={"width": 360, "height": 740}, is_mobile=True, has_touch=True)
    page = ctx.new_page()
    page.goto(site.url + URL)
    page.evaluate(RUN)
    page.click("#go")
    page.evaluate("stand(LAKE_W / 2, LAKE_H / 2); myG = 400")
    turn(page, {"width": 740, "height": 360})
    page.wait_for_function("wide === true")
    assert page.evaluate("[phase, r1(me.x), myG]") == ["ice", page.evaluate("r1(LAKE_W / 2)"), 400]
    ctx.close()


# #337: no crowd noise; #355: on aanet-5, the sounds Eero found too loud softer.
from test_hiljaiset_aanet import opens_and_plays_with_the_quiet_library, real  # noqa: F401


def test_it_opens_and_plays_with_the_quiet_library(real, context):
    opens_and_plays_with_the_quiet_library(real, context, "games/pilkki/v11")


# #345: the Worker drops oversized room messages; a dense school still reaches guests.
def test_dense_school_is_chunked_below_relay_limit(room):
    host, [guest] = room("Host", "Guest")
    guest_id = guest.evaluate("AiPelitRooms.me")
    guest.evaluate("() => { stand(LAKE_W / 2, LAKE_H / 2); sendMe(); }")
    host.wait_for_function("(id) => !!net.board[id]", arg=guest_id)
    sizes = host.evaluate("""(id) => {
      const original = R.send, sizes = [];
      R.send = (m, to) => {
        if (m.t === 'p') sizes.push(JSON.stringify({ ...m, to }).length);
        original(m, to);
      };
      try {
        const s = lake.spots[0], x = LAKE_W / 2, y = LAKE_H / 2;
        pond = Array.from({ length: 700 }, (_, i) => {
          const f = newFish(s, 'ahven');
          f.lx = f.wx = x + (i % 15) * 0.3;
          f.ly = f.wy = y + Math.floor(i / 15) * 0.3;
          return f;
        });
        sendPond(id);
      } finally { R.send = original; }
      return sizes;
    }""", guest_id)
    assert len(sizes) > 1 and all(0 < n <= 12000 for n in sizes)
    guest.wait_for_function("pond.length === 700", timeout=8000)
    assert host.evaluate("pond.map(f => f.id).sort((a,b)=>a-b)") == guest.evaluate(
        "pond.map(f => f.id).sort((a,b)=>a-b)")
    assert host.errors == guest.errors == []


def test_incomplete_and_stale_fish_snapshots_are_ignored(site, context):
    page = start(site, context)
    result = page.evaluate("""() => {
      net.on = true; net.pReceived = 0; net.parts = null;
      const one = id => [id, 0, 100, 130, 95, 2, 130, 95, 0, 0, 0, 0];
      const prior = pond.length;
      receivePond({k:20,i:0,n:2,c:{},f:[one(10001)]});
      const partial = pond.length === prior && net.pReceived === 0;
      receivePond({k:21,i:0,n:1,c:{},f:[one(10002)]});
      receivePond({k:20,i:1,n:2,c:{},f:[one(10003)]});
      return [partial, pond.map(f => f.id), net.pReceived];
    }""")
    assert result == [True, [10002], 21]


def test_first_nibble_strike_success_miss_and_late_strike(site, context):
    page = start(site, context)
    ready(page)
    state = page.evaluate("""() => {
      const f = pond[0], random = Math.random;
      try {
        f.int = 0; nibble(0.35, f); Math.random = () => 0;
        const caught = strikeAtNibble() && phase === 'fight';
        toJig(); f.look = true; f.int = 0.6;
        nibble(0.35, f); Math.random = () => 0.99;
        const before = f.int, missed = strikeAtNibble() && phase === 'jig' && f.int < before;
        f.look = true; nibble(0.35, f); playT += 0.5;
        const late = strikeAtNibble();
        lost(f); nibble(0.35, f);
        return [caught, missed, late, !strikeAtNibble()];
      } finally { Math.random = random; }
    }""")
    assert state == [True, True, False, True]


# #345: with two guests each one gets the fish round itself, in its own sends.
def test_two_guests_each_get_their_own_nearby_fish(room):
    host, guests = room("Eero", "Aino", "Ville")
    spots = host.evaluate("lake.spots.slice().sort((a, b) => a.x - b.x).map(s => [s.x, s.y])")
    (ax, ay), (bx, by) = spots[0], spots[-1]
    guests[0].evaluate(f"() => {{ stand({ax}, {ay}); sendMe(); }}")
    guests[1].evaluate(f"() => {{ stand({bx}, {by}); sendMe(); }}")
    for g, (x, y) in zip(guests, [(ax, ay), (bx, by)]):
        # Only fish the host sent once it knew the guest's new spot: a guest's start by the shore
        # may be a few metres from it, and the fish sent for the start then pass the check below
        # though a few near the new spot are not among them (CI on #542: 47 of 51).
        gid = g.evaluate("AiPelitRooms.me")
        host.wait_for_function(f"net.board[{json.dumps(gid)}] && Math.abs(net.board[{json.dumps(gid)}].x - {x}) < 0.2")
        k0 = host.evaluate("net.pSeq")
        g.wait_for_function(f"net.pReceived > {k0}", timeout=10000)
        g.wait_for_function(f"pond.length > 0 && pond.every(f => net.claims[f.id] || (Math.abs(f.lx - {x}) < 60 && Math.abs(f.ly - {y}) < 60))", timeout=10000)
        want = host.evaluate(f"pond.filter(f => Math.abs(f.lx - {x}) < 40 && Math.abs(f.ly - {y}) < 40).length")
        assert g.evaluate("pond.length") >= want > 0
    assert host.errors == guests[0].errors == guests[1].errors == []


# #345: a host that reloads mid-round starts its sends again; they still count as newer.
def test_a_reloaded_host_s_sends_are_not_taken_as_old(site, context):
    page = start(site, context)
    k = page.evaluate("""() => {
      net = Object.assign(net, { on: true, round: 1, setup: { players: [{ id: 'g' }], starts: [[me.x, me.y]] }, board: {}, claims: {}, pSeq: 0 });
      const sent = [], original = R.send;
      R.send = m => sent.push(m);
      try { sendPond('g'); const t = Date.now(); while (Date.now() < t + 3); net.pSeq = 0; sendPond('g'); } finally { R.send = original; }
      return sent.map(m => m.k);
    }""")
    assert k[0] > 1e12 and k[-1] > k[0]


# #345: eight phones at one dense spot, many fish held by different phones: every part the host
# sends any guest, as the relay sees it (with `to`, the claims and the part numbers), fits under
# the relay's limit, and each guest's parts join into exactly its fish.
def test_eight_phones_at_a_dense_spot_with_claims_every_part_fits(site, context):
    from test_rooms_lib import MSG_MAX
    page = start(site, context)
    out = page.evaluate("""() => {
      const ids = ['host', 'g1', 'g2', 'g3', 'g4', 'g5', 'g6', 'g7'], x = LAKE_W / 2, y = LAKE_H / 2;
      const s = lake.spots[0];
      pond = Array.from({ length: 900 }, (_, i) => {
        const f = newFish(s, i % 3 ? 'ahven' : 'sarki');
        f.lx = f.wx = x + (i % 30) * 0.4; f.ly = f.wy = y + Math.floor(i / 30) * 0.4; f.g = 12345 + i;
        return f;
      });
      const claims = {};
      pond.slice(0, 70).forEach((f, i) => { claims[f.id] = 'g' + (1 + i % 7); });
      net = Object.assign(net, { on: true, round: 'abc123', claims, pSeq: 0,
        setup: { players: ids.map(id => ({ id })), starts: ids.map(() => [x, y]) },
        board: Object.fromEntries(ids.map((id, i) => [id, { x: x + i, y: y + i }])) });
      const sent = [], original = R.send;
      R.send = (m, to) => sent.push({ to, text: JSON.stringify(Object.assign({}, m, { to })) });
      try { for (const id of ids.slice(1)) sendPond(id); } finally { R.send = original; }
      const want = {};
      for (const id of ids.slice(1)) {
        const b = net.board[id];
        want[id] = pond.filter(f => claims[f.id] === id || (Math.abs(f.lx - b.x) < NEAR && Math.abs(f.ly - b.y) < NEAR)).map(f => f.id).sort((a, b) => a - b);
      }
      return { sent, want, claims };
    }""")
    by = {}
    for s in out["sent"]:
        assert len(s["text"]) <= MSG_MAX
        m = json.loads(s["text"])
        assert m["t"] == "p" and m["to"] == s["to"] and 0 <= m["i"] < m["n"]
        by.setdefault(s["to"], []).append(m)
    assert sorted(by) == sorted(out["want"])
    for to, parts in by.items():
        assert len({p["k"] for p in parts}) == 1 and sorted(p["i"] for p in parts) == list(range(parts[0]["n"]))
        assert parts[0]["n"] > 1  # the dense spot really needs several parts
        got = sorted(q[0] for p in sorted(parts, key=lambda p: p["i"]) for q in p["f"])
        assert got == out["want"][to]
        # Each guest hears who holds its fish, so it does not jig a fish another phone has.
        held = {k: v for k, v in out["claims"].items() if int(k) in set(got)}
        assert all(p["c"] == held for p in parts)
    # A guest's own page joins the parts, given last part first, into the same fish.
    to, parts = next(iter(by.items()))
    guest = start(site, context)
    ids = guest.evaluate("""(parts) => {
      net.on = true; net.round = 'abc123'; net.pReceived = 0; net.parts = null; pond = [];
      for (const m of parts.slice().reverse()) receivePond(m);
      return pond.map(f => f.id).sort((a, b) => a - b);
    }""", parts)
    assert ids == out["want"][to]


def test_winter_music_and_auger_are_independent(site, context):
    context.add_init_script("""{
      const start = AudioBufferSourceNode.prototype.start;
      window.sounds = [];
      AudioBufferSourceNode.prototype.start = function (...args) {
        sounds.push({seconds: this.buffer.duration, loop: this.loop});
        return start.apply(this, args);
      };
    }""")
    page = open_game(site, context)
    assert page.evaluate("sounds") == []
    page.tap("#go")
    page.wait_for_function("sounds.some(s => s.loop && s.seconds > 29)")
    page.wait_for_function("AiPelitTausta.effect()")
    page.tap("#ai-pelit-back")
    page.tap("#ai-pelit-musiikki")
    assert page.get_attribute("#ai-pelit-musiikki", "aria-pressed") == "false"
    page.tap("#ai-pelit-back")
    page.evaluate("""() => {
      const effect = AiPelitTausta.effect;
      window.turnsHeard = 0;
      AiPelitTausta.effect = (...args) => { turnsHeard++; return effect(...args); };
      stand(LAKE_W / 2, LAKE_H / 2); iceAction();
      for (let i = 0; i < 12; i++) turnAuger(Math.PI + 0.001);
    }""")
    assert page.evaluate("phase") == "jig"
    assert page.evaluate("turnsHeard") == 12
    # The shared player caps a synchronous burst at three voices including the probe.
    assert page.evaluate("sounds.filter(s => !s.loop && Math.abs(s.seconds - .386) < .002).length") in (3, 4)
    turn(page, {"width": 740, "height": 360})
    assert page.evaluate("sounds.filter(s => s.loop && s.seconds > 29).length") == 1
    page.reload()
    assert not page.evaluate("AiPelitTausta.enabled")
    page.tap("#ai-pelit-back")
    page.tap("#ai-pelit-musiikki")
    page.wait_for_function("sounds.some(s => s.loop && s.seconds > 29)")
    assert page.errors == []


def test_missing_winter_assets_keep_the_old_drill(site, context):
    context.route("**/talvi.mp3", lambda route: route.abort())
    context.route("**/kaira.mp3", lambda route: route.abort())
    page = start(site, context)
    page.wait_for_function("S.ready('narina')")
    assert page.evaluate("""() => {
      const play = S.play;
      let heard = false;
      S.play = (name, opts) => {
        const ok = play(name, opts);
        if (name === 'narina') heard = ok;
        return ok;
      };
      stand(LAKE_W / 2, LAKE_H / 2); iceAction(); turnAuger(99);
      return [heard, phase];
    }""") == [True, "jig"]
    assert page.errors == []


def test_visibility_miss_feedback(site, context):
    page = start(site, context)
    ready(page)
    assert page.evaluate("""() => {
      Math.random=()=>.99;
      const miss=()=>{nibFish=pond[0]; nibAt=playT; strikeAtNibble()};
      const off=fr=>{beat=fr; lastTwitch=-99; twitch()};
      const read=()=>texts.map(t=>t.s);
      texts=[]; miss(); const single=read(); off(.6); const early=read();
      texts=[]; off(.4); miss(); const late=read();
      tick(.8); miss(); tick(.31); miss(); const expired=read();
      off(.4); twitch(); const fast=read();
      toIce();
      return [single,early,late,expired,fast,read()];
    }""") == [["Ohi!"], ["Liian aikaisin"], ["Myöhässä"], ["Ohi!"], ["Liian nopeasti!"], []]
