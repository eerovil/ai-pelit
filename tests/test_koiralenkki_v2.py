"""Koiran ulkoilutus v1 (#886), alone: get the dog home safe, at your own pace."""
import json
import shutil

import pytest

from conftest import ROOT, turn

URL = "games/koiralenkki/v2/"
KEY = "ai-pelit:koiralenkki:"
TOUCH = """([t, id, x, y]) => document.getElementById('c').dispatchEvent(new PointerEvent(t,
  { pointerId: id, clientX: x, clientY: y, bubbles: true, pointerType: 'touch' }))"""
# A walk of its own beside the game's, for the rules: an empty lawn, `dogs` dogs, nobody steering.
LAWN = """(dogs, seed = 5) => {
  const people = [{ id: 'k', name: 'K', role: 'walker' }];
  for (let i = 0; i < dogs; i++) people.push({ id: 'd' + i, name: 'D' + i, role: 'dog' });
  const w = newWalk(1, seed, people);
  w.ph = 'play'; w.posts = []; w.smells = []; w.squirrels = []; w.passers = [];
  w.roads = []; w.bikes = []; w.hogs = []; w.choc = [];
  Object.assign(w.walker, { x: 0, y: 30 });
  w.dogs.forEach((d, i) => Object.assign(d, { x: i, y: 33 }));
  for (const id in w.twist) { const [a, b] = id.split('-').map(i => w.dogs[i]); w.twist[id].last = Math.atan2(b.y - a.y, b.x - a.x); }
  return w; }"""


def open_game(site, context, width=360, height=740, saves=None):
    if not (site.games / "koiralenkki").exists():
        shutil.copytree(ROOT / "games" / "koiralenkki", site.games / "koiralenkki")
        site.build()
    page = context.new_page()
    page.set_viewport_size({"width": width, "height": height})
    page.errors = []
    page.on("pageerror", lambda e: page.errors.append(str(e)))
    if saves:
        page.add_init_script("(() => { if (sessionStorage.seeded) return; sessionStorage.seeded = 1; const s = " + json.dumps(saves) + "; for (const k in s) localStorage.setItem('" + KEY + "' + k, s[k]); })()")
    page.goto(site.url + URL)
    page.wait_for_function("V3 || no3d", timeout=20000)
    page.evaluate("window.lawn = " + LAWN)
    return page


def go(page):
    page.click("#go")
    page.wait_for_function("mode === 'play' && world.ph === 'play'", timeout=8000)


def saved(page, k):
    v = page.evaluate(f"localStorage.getItem('{KEY}{k}')")
    return None if v is None else json.loads(v)


# ---- A1: a walk alone ----
def test_a_walk_home_gives_stars_and_opens_the_next(site, context):
    page = open_game(site, context)
    assert page.evaluate("!!V3")
    walks = page.locator("#walks button")
    assert [walks.nth(i).is_disabled() for i in range(4)] == [False, True, True, True]
    page.evaluate("() => { window.sent = []; AiPelitScores.submit = s => { sent.push(s); }; }")
    go(page)
    # A finger drawn up walks up the park.
    y = page.evaluate("world.walker.y")
    page.evaluate(TOUCH, ["pointerdown", 3, 120, 560])
    page.evaluate(TOUCH, ["pointermove", 3, 120, 480])
    page.wait_for_function(f"world.walker.y > {y} + 1.5", timeout=5000)
    page.evaluate("() => { world.dogs[0].pts = 14; world.poops = []; world.walker.falls = 0; world.walker.y = world.len - 0.1; world.dogs[0].y = world.len; world.dogs[0].wraps = []; }")
    page.wait_for_function("mode === 'end'", timeout=8000)
    assert page.locator("#endTitle").inner_text() == "Kotona!"
    assert page.locator("#endStars").inner_text() == "★★★"
    assert "Oravametsä aukesi" in page.locator("#endNote").inner_text()
    assert saved(page, "auki") == 2 and saved(page, "tahdet") == {"1": 3} and saved(page, "kesken2") is None
    assert page.evaluate("sent") == [saved(page, "ennatys")["1"]] and page.evaluate("sent[0]") == 3 * 50 + 14 * 10
    # On to the next walk; its button says so.
    assert page.locator("#again").inner_text() == "Seuraava lenkki"
    page.click("#again")
    assert page.evaluate("[mode, world.level]") == ["play", 2]
    assert page.errors == []


def test_a_reload_goes_on_with_the_walk(site, context):
    page = open_game(site, context)
    go(page)
    page.evaluate("() => { const d = world.dogs[0]; world.walker.y = 40; d.y = 41; d.pts = 7; world.walker.falls = 1; world.t = 33; world.hearts = 2; world.choc[1].done = 1; d.hurt = 0; d.bad = 1; world.smells[3].done = true; keepWalk(); }")
    seed = page.evaluate("world.seed")
    page.reload()
    page.wait_for_function("mode === 'play' && world && world.ph === 'play'", timeout=20000)
    got = page.evaluate("[world.seed, world.dogs[0].pts, world.walker.falls, world.smells[3].done, Math.abs(world.walker.y - 40) < 3, world.t >= 33 && world.t < 37, world.hearts, world.choc[1].done]")
    assert got == [seed, 7, 1, True, True, True, 2, 1]
    assert page.errors == []


def test_a_broken_save_opens_the_menu(site, context):
    page = open_game(site, context, saves={"kesken2": '{"lv":1,"sd":4,"who":[["me","Sinä",0],["cpu0","Rekku",1]]}', "tahdet": '"x"', "auki": "99"})
    assert page.evaluate("[mode, opened]") == ["menu", 4]
    assert page.errors == []


# ---- A2: the dash and the hold ----
def test_a_dash_fells_a_walker_who_does_not_hold(site, context):
    page = open_game(site, context)
    run = """(hold) => { const w = lawn(1), k = w.walker, d = w.dogs[0]; d.y = 34.5;
      k.hold = hold; for (let i = 0; i < 60; i++) step(w, 1 / 60);
      d.iy = 1; d.want = true; let warn = 0;
      for (let i = 0; i < 150; i++) { step(w, 1 / 60); if (d.dash > DASH_T) warn += 1 / 60; }
      const up = k.down; for (let i = 0; i < 120; i++) step(w, 1 / 60);
      return { falls: k.falls, warn, y: k.y, up: k.down }; }"""
    loose, held = page.evaluate(run, False), page.evaluate(run, True)
    assert loose["falls"] == 1 and loose["up"] == 0      # down once, and up again
    assert held["falls"] == 0
    assert 0.25 < loose["warn"] < 0.35                   # the mark shows first
    assert loose["y"] > 30.5 and abs(held["y"] - 30) < 0.05
    # A press while the dog still rests does nothing.
    assert page.evaluate("() => { const w = lawn(1), d = w.dogs[0]; d.rest = 1; d.want = true; step(w, 0.05); return [d.dash, d.want]; }") == [0, False]


# ---- A3: posts and tangles ----
def test_a_leash_catches_on_a_post_and_comes_free_both_ways(site, context):
    page = open_game(site, context)
    got = page.evaluate("""() => { const out = [];
      for (const how of ['back', 'hold']) {
        const w = lawn(1), k = w.walker, d = w.dogs[0]; w.posts = [{ x: 0, y: 32, r: 0.3 }];
        Object.assign(k, { x: 0.8, y: 31 }); Object.assign(d, { x: 0.8, y: 33 });
        const walk = (tx, ty) => { for (let i = 0; i < 90; i++) { d.ix = (tx - d.x) * 2; d.iy = (ty - d.y) * 2; step(w, 1 / 60); } d.ix = d.iy = 0; };
        walk(-1.2, 33); walk(-1.2, 31.6); const n = d.wraps.length;
        if (how === 'back') { walk(-1.2, 33); walk(0.8, 33); }
        else { k.hold = true; for (let i = 0; i < 70; i++) step(w, 1 / 60); }
        out.push([n, d.wraps.length, k.freed]);
      } return out; }""")
    assert got == [[1, 0, 0], [1, 0, 1]]


def test_two_dogs_twist_their_leashes_and_holding_frees_them(site, context):
    page = open_game(site, context)
    got = page.evaluate("""() => { const w = lawn(2), [a, b] = w.dogs;
      for (let i = 0; i <= 60; i++) { const t = i / 60 * TAU * 1.05; a.x = 0; a.y = 33; b.x = Math.cos(t); b.y = 33 + Math.sin(t); a.vx = a.vy = b.vx = b.vy = 0; step(w, 1 / 60); }
      const n = w.twist['0-1'].n; w.walker.hold = true;
      for (let i = 0; i < 240; i++) step(w, 1 / 60);
      return [n, w.twist['0-1'].n, w.walker.freed]; }""")
    assert got == [1, 0, 1]


def test_dogs_do_not_stand_inside_each_other(site, context):
    page = open_game(site, context)
    assert page.evaluate("""() => { const w = lawn(3); w.dogs.forEach(d => { d.x = 0; }); for (let i = 0; i < 90; i++) step(w, 1 / 60);
      return Math.min(...w.dogs.flatMap(a => w.dogs.filter(b => b.i > a.i).map(b => Math.hypot(a.x - b.x, a.y - b.y)))); }""") > 0.6


# ---- A4: sniffs and bags ----
def test_three_sniffs_make_a_poop_to_pick_up(site, context):
    page = open_game(site, context)
    got = page.evaluate("""() => { const w = lawn(1), d = w.dogs[0], k = w.walker, out = [];
      for (let n = 0; n < 3; n++) { w.smells.push({ x: d.x, y: d.y, done: false }); for (let i = 0; i < 90; i++) step(w, 1 / 60); }
      for (let i = 0; i < 120; i++) step(w, 1 / 60);
      out.push(d.pts, w.poops.length); w.hearts = 0; w.home = true; out.push(walkerPoints(w));
      Object.assign(k, { x: w.poops[0].x, y: w.poops[0].y }); step(w, 1 / 60);
      out.push(w.poops.length, k.bags, walkerPoints(w));
      w.smells.push({ x: d.x, y: d.y, done: false }); d.dash = 0.7; d.ix = 0; step(w, 1 / 60); out.push(d.sniff);
      return out; }""")
    # The one left on the lawn costs a point; picked up it gives one. A dash past a smell gives none.
    assert got == [3, 1, 4, 0, 1, 6, 0]


# ---- A5: no hurry (Eero: "ei olisi niinkään kiire") ----
# On the real walks, with the computer's dogs: from the gate and from places all along the walk.
@pytest.mark.parametrize("hold", [False, True])
@pytest.mark.parametrize("level", [1, 2, 3, 4])
def test_standing_still_never_ends_a_walk(site, context, level, hold):
    page = open_game(site, context)
    got = page.evaluate("""([level, hold]) => { const out = [];
      for (let n = 0; n < 12; n++) {
        const w = newWalk(level, (n + 1) * 97, soloPeople(level)), bs = newBrains(w), k = w.walker;
        if (n > 2) { k.y = 6 + (w.len - 14) * n / 12; k.x = pathX(w, k.y); w.dogs.forEach((d, i) => { d.x = k.x + i * 0.8; d.y = k.y + 1; }); }
        k.hold = hold;
        let late = w.hearts;
        while (w.ph !== 'over' && w.t < 600) { w.dogs.forEach((d, i) => dogThink(w, d, bs[i], 1 / 30)); step(w, 1 / 30); if (w.t < 60) late = w.hearts; }
        out.push([w.ph, w.home, w.t >= 600, n > 2 || w.hearts === w.max, late === w.hearts]);
      } return out; }""", [level, hold])
    # At the gate nothing is lost at all, elsewhere at most in the first moments, and nothing after a minute.
    assert got == [["play", False, True, True, True]] * 12


def test_a_rest_is_no_free_pass_beside_a_road(site, context):
    page = open_game(site, context)
    assert page.evaluate("""() => { const w = lawn(1), k = w.walker, d = w.dogs[0]; w.bikes = [{ ph: 0 }];
      for (let i = 0; i < 60 * 120; i++) { Object.assign(d, { x: bikeX(w, 31), y: 31 }); step(w, 1 / 60); }   // in the bicycle's way
      const bike = w.max - w.hearts;
      w.roads = [{ y: 33, cars: [{ dir: 1, gap: 4, ph: 0 }] }];
      for (let i = 0; i < 60 * 5 && w.hearts === w.max; i++) { Object.assign(d, { x: 0, y: 32 }); step(w, 1 / 60); }
      const car = w.max - w.hearts; k.iy = 1; for (let i = 0; i < 70; i++) step(w, 1 / 60);
      return [bike, car, resting(w)]; }""") == [0, 1, False]


# ---- A10: the dangers (Eero: "pitäisi se koira pois vaaroista") ----
DANGER = """([what, held]) => { const w = lawn(1), k = w.walker, d = w.dogs[0];
  // The dog 3 m up the path pulls at the danger 4 m up; reeled in first, it cannot reach it.
  Object.assign(d, { x: 0.3, y: 32.5 });
  if (held) { k.hold = true; for (let i = 0; i < 90; i++) step(w, 1 / 60); }
  const to = { x: 0.3, y: 34 };
  if (what === 'auto') w.roads = [{ y: 34 + ROAD / 2, cars: [{ dir: 1, gap: 4, ph: 0 }] }];
  if (what === 'pyora') w.bikes = [{ ph: 32 }];
  if (what === 'siili') w.hogs = [{ x: 0.3, y: 34.2, ph: 0, done: false }];
  if (what === 'suklaa') w.choc = [{ ...to, done: 0 }];
  const seen = []; let n = d.evN, least = 9;
  for (let i = 0; i < 60 * 12; i++) {
    if (what === 'pyora') { Object.assign(d, { x: held ? k.x + 1.2 : bikeX(w, d.y), vx: 0 }); k.x = pathX(w, k.y) + 1.2; }
    d.ix = clamp((to.x - d.x) * 2, -1, 1); d.iy = clamp((to.y - d.y) * 2, -1, 1);
    step(w, 1 / 60);
    if (d.evN > n) { n = d.evN; seen.push(d.ev); }
    if (what !== 'pyora' && seen.length) break;
  }
  return { seen, lost: w.max - w.hearts, bad: d.bad, safe: d.hurt > 0, pts: d.pts, points: dogPoints(d) }; }"""


@pytest.mark.parametrize("what", ["auto", "pyora", "siili", "suklaa"])
def test_a_danger_costs_one_heart_and_a_short_leash_prevents_it(site, context, what):
    page = open_game(site, context)
    loose, held = page.evaluate(DANGER, [what, False]), page.evaluate(DANGER, [what, True])
    if what != "pyora":
        assert loose["seen"] == [what] and loose["lost"] == 1 and loose["safe"]
        assert loose["points"] == loose["pts"] + 3 * loose["bad"]
        # Only what the dog chose to do is mischief; a car just hits.
        assert loose["bad"] == (0 if what == "auto" else 1)
    else:
        assert loose["lost"] >= 1 and set(loose["seen"]) == {what} and loose["lost"] == len(loose["seen"])
    assert held["seen"] == [] and held["lost"] == 0


def test_a_bicycle_goes_round_a_walker_who_holds(site, context):
    page = open_game(site, context)
    got = page.evaluate("""() => [true, false].map(hold => { const w = lawn(3), k = w.walker; w.bikes = [{ ph: 30 }];
      k.hold = hold; k.x = bikeX(w, 30);   // right in its way, and stays there
      for (let i = 0; i < 60 * 7; i++) { k.x = bikeX(w, 30); step(w, 1 / 60); }
      return [w.max - w.hearts, k.falls]; })""")
    assert got[0] == [0, 0] and sum(got[1]) >= 1        # else it knocks the walker over, or hits the dog


def test_every_road_leaves_time_for_a_slow_crossing(site, context):
    page = open_game(site, context)
    assert page.evaluate("""() => { let least = 9;
      for (let level = 1; level <= 4; level++) for (let seed = 1; seed <= 40; seed++) { const w = newWalk(level, seed * 97, soloPeople(level));
        for (const q of w.roads) { let best = 0; for (w.t = 0; w.t < 8; w.t += 0.1) best = Math.max(best, Math.min(...q.cars.map(c => carIn(w, c, pathX(w, q.y))))); least = Math.min(least, best); } }
      return least > (2 * ROAD + 2) / WALK_HOLD; }""")


def test_a_hurt_costs_no_second_heart_at_once_and_the_walker_can_pick_the_chocolate(site, context):
    page = open_game(site, context)
    assert page.evaluate("""() => { const w = lawn(3), h = w.hearts; hurt(w, w.dogs[0], 'siili');
      // The next dog, right after, meets a hedgehog: everyone is safe for a moment.
      w.hogs = [{ x: w.dogs[1].x, y: w.dogs[1].y, ph: 0, done: false }]; for (let i = 0; i < 30; i++) step(w, 1 / 60);
      const v = lawn(1); v.choc = [{ x: v.walker.x, y: v.walker.y, done: 0 }]; step(v, 1 / 60);
      return [h - w.hearts, v.choc[0].done, v.hearts === v.max]; }""") == [1, 2, True]


def test_the_last_heart_ends_the_walk_and_it_starts_over(site, context):
    page = open_game(site, context)
    go(page)
    page.evaluate("() => { world.dogs[0].pts = 40; world.hearts = 1; hurt(world, world.dogs[0], 'auto'); }")
    page.wait_for_function("mode === 'end'", timeout=8000)
    assert page.locator("#endTitle").inner_text() == "Sydämet loppuivat!"
    assert page.locator("#endStars").inner_text() == "☆☆☆"
    assert saved(page, "auki") is None and saved(page, "tahdet") is None and saved(page, "kesken2") is None
    assert page.locator("#again").inner_text() == "Uudestaan"
    page.click("#again")
    assert page.evaluate("[mode, world.level, world.hearts]") == ["play", 1, 3]
    assert page.errors == []


# ---- A8: every walk can be done with care, and is not too easy (Eero: "Onko tää vähän liian helppo") ----
@pytest.mark.parametrize("level", [1, 2, 3, 4])
def test_care_gets_home_and_carelessness_costs(site, context, level):
    page = open_game(site, context)
    got = page.evaluate("""(level) => { const out = { home: 0, best: 0, three: 0, held: 0, rushed: 0, late: 0, ran: 0, hurts: 0 };
      for (let seed = 1; seed <= 40; seed++) for (const how of seed > 12 ? ['rush'] : ['care', 'hold', 'rush']) {
        const w = newWalk(level, seed * 97, soloPeople(level)), b = walkerBrain(seed), bs = newBrains(w), k = w.walker;
        while (w.ph !== 'over' && w.t < 400) {
          if (how === 'care') walkerThink(w, b, 1 / 30);
          else { k.hold = how === 'hold'; toward(k, pathX(w, k.y + 2.5), k.y + 2.5, 1); around(w, k, pathX(w, k.y + 2.5), k.y + 2.5); }
          w.dogs.forEach((d, i) => dogThink(w, d, bs[i], 1 / 30)); step(w, 1 / 30);
        }
        const r = soloResult(w);
        if (how === 'rush') { out.ran += r.home; out.hurts += r.lost; }
        if (how === 'care') { out.home += r.home; out.best = Math.max(out.best, r.stars); out.three += r.stars === 3; out.late += w.t >= 400; }
        else out[how === 'hold' ? 'held' : 'rushed'] = Math.max(out[how === 'hold' ? 'held' : 'rushed'], r.stars);
      } return out; }""", level)
    # Measured over 100 walks each: 100, 93, 99 and 96 % get home with care, 92, 28, 7 and 0 % without.
    assert got["home"] >= (6 if level == 4 else 10) and got["best"] >= 2 and got["late"] == 0
    assert got["three"] <= 6                              # not every ordinary walk is a perfect one
    # PIDÄ all the way, or never, is no way to walk. The first walk is for practice, and kinder.
    assert got["held"] <= (2 if level == 1 else 1) and got["rushed"] <= 1
    # A11: who ignores the dangers seldom gets home; on the first walk it costs hearts, more than one a walk.
    assert got["ran"] <= {1: 40, 2: 14, 3: 6, 4: 2}[level] and got["hurts"] >= 40


def test_the_whole_walk_survives_packing(site, context):
    page = open_game(site, context)
    assert page.evaluate("""() => { const bad = [];
      for (let seed = 1; seed <= 6; seed++) {
        const w = newWalk(4, seed, soloPeople(4)), b = walkerBrain(seed), bs = newBrains(w);
        for (let i = 0; i < 60 * 45; i++) { walkerThink(w, b, 1 / 60); w.dogs.forEach((d, i) => dogThink(w, d, bs[i], 1 / 60)); step(w, 1 / 60); }
        const m = JSON.parse(JSON.stringify(packWalk(w))), v = newWalk(m.lv, m.sd, peopleOf(m)); unpackWalk(v, m);
        if (JSON.stringify(packWalk(v)) !== JSON.stringify(m)) bad.push(seed);
      } return bad; }""") == []


# ---- A9: the three screens ----
@pytest.mark.parametrize("size", [(360, 640), (360, 740), (740, 360)])
def test_the_menu_and_the_button_fit(site, context, size):
    page = open_game(site, context, *size, saves={"auki": "4"})
    for sel in ("#go", "#friends", "#asu", "#walks button:last-child"):
        b = page.locator(sel).bounding_box()
        assert b["x"] >= 0 and b["y"] >= 0 and b["x"] + b["width"] <= size[0] and b["y"] + b["height"] <= size[1], sel
    go(page)
    b = page.evaluate("button()")
    assert b["x"] + b["r"] <= size[0] and b["y"] + b["r"] <= size[1]
    # Both thumbs at once: the stick on the left, the hold on the right.
    page.evaluate(TOUCH, ["pointerdown", 1, 90, size[1] - 120])
    page.evaluate(TOUCH, ["pointermove", 1, 90, size[1] - 170])
    page.evaluate(TOUCH, ["pointerdown", 2, b["x"], b["y"]])
    page.wait_for_function("world.walker.hold && world.walker.iy > 0.9 && world.dogs[0].leash < 3", timeout=5000)
    page.evaluate(TOUCH, ["pointerup", 2, b["x"], b["y"]])
    page.wait_for_function("!world.walker.hold && world.walker.iy > 0.9", timeout=5000)
    # Turned mid-walk, it is the same walk.
    seed = page.evaluate("world.seed")
    turn(page, {"width": size[1], "height": size[0]})
    page.wait_for_function(f"W === {size[1]} && mode === 'play' && world.seed === {seed}")
    assert page.errors == []
