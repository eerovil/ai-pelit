"""Koiran ulkoilutus v1 (#886), alone: get the dog home before dark, on its terms and on yours."""
import json
import shutil

import pytest

from conftest import ROOT, turn

URL = "games/koiralenkki/v1/"
KEY = "ai-pelit:koiralenkki:"
TOUCH = """([t, id, x, y]) => document.getElementById('c').dispatchEvent(new PointerEvent(t,
  { pointerId: id, clientX: x, clientY: y, bubbles: true, pointerType: 'touch' }))"""
# A walk of its own beside the game's, for the rules: an empty lawn, `dogs` dogs, nobody steering.
LAWN = """(dogs, seed = 5) => {
  const people = [{ id: 'k', name: 'K', role: 'walker' }];
  for (let i = 0; i < dogs; i++) people.push({ id: 'd' + i, name: 'D' + i, role: 'dog' });
  const w = newWalk(1, seed, people);
  w.ph = 'play'; w.posts = []; w.smells = []; w.squirrels = []; w.passers = [];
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
    page.evaluate("() => { world.dogs[0].pts = 13; world.poops = []; world.walker.falls = 0; world.walker.y = world.len - 0.1; world.dogs[0].y = world.len; world.dogs[0].wraps = []; }")
    page.wait_for_function("mode === 'end'", timeout=8000)
    assert page.locator("#endTitle").inner_text() == "Kotona!"
    assert page.locator("#endStars").inner_text() == "★★★"
    assert "Oravametsä aukesi" in page.locator("#endNote").inner_text()
    assert saved(page, "auki") == 2 and saved(page, "tahdet") == {"1": 3} and saved(page, "kesken1") is None
    assert page.evaluate("sent") == [saved(page, "ennatys")["1"]] and page.evaluate("sent[0]") > 120
    # On to the next walk; its button says so.
    assert page.locator("#again").inner_text() == "Seuraava lenkki"
    page.click("#again")
    assert page.evaluate("[mode, world.level]") == ["play", 2]
    assert page.errors == []


def test_a_reload_goes_on_with_the_walk(site, context):
    page = open_game(site, context)
    go(page)
    page.evaluate("() => { const d = world.dogs[0]; world.walker.y = 40; d.y = 41; d.pts = 7; world.walker.falls = 1; world.t = 33; world.smells[3].done = true; keepWalk(); }")
    seed = page.evaluate("world.seed")
    page.reload()
    page.wait_for_function("mode === 'play' && world && world.ph === 'play'", timeout=20000)
    got = page.evaluate("[world.seed, world.dogs[0].pts, world.walker.falls, world.smells[3].done, Math.abs(world.walker.y - 40) < 3, world.t >= 33 && world.t < 37]")
    assert got == [seed, 7, 1, True, True, True]
    assert page.errors == []


def test_a_broken_save_opens_the_menu(site, context):
    page = open_game(site, context, saves={"kesken1": '{"lv":1,"sd":4,"who":[["me","Sinä",0],["cpu0","Rekku",1]]}', "tahdet": '"x"', "auki": "99"})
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
      out.push(d.pts, w.poops.length); w.home = true; out.push(walkerPoints(w));
      Object.assign(k, { x: w.poops[0].x, y: w.poops[0].y }); step(w, 1 / 60);
      out.push(w.poops.length, k.bags, walkerPoints(w));
      w.smells.push({ x: d.x, y: d.y, done: false }); d.dash = 0.7; d.ix = 0; step(w, 1 / 60); out.push(d.sniff);
      return out; }""")
    # The one left on the lawn costs a point; picked up it gives one. A dash past a smell gives none.
    assert got == [3, 1, 4, 0, 1, 6, 0]


# ---- A5: the dark ----
def test_dark_gives_no_star_and_the_door_wins_a_tie(site, context):
    page = open_game(site, context)
    assert page.evaluate("""() => { const w = lawn(1); w.t = w.T - 0.001; w.walker.y = w.len - 0.001; w.walker.vy = 2.7; w.walker.iy = 1; step(w, 0.05); return [w.home, w.ph]; }""") == [True, "over"]
    go(page)
    page.evaluate("() => { world.dogs[0].pts = 40; world.t = world.T - 0.05; }")
    page.wait_for_function("mode === 'end'", timeout=8000)
    assert page.locator("#endTitle").inner_text() == "Pimeä yllätti!"
    assert page.locator("#endStars").inner_text() == "☆☆☆"
    assert saved(page, "auki") is None and saved(page, "tahdet") is None
    page.click("#toMenu")
    assert page.locator("#walks button").nth(1).is_disabled()
    assert page.errors == []


# ---- A8: every walk can be done, and not by standing still ----
@pytest.mark.parametrize("level", [1, 2, 3, 4])
def test_the_computer_walker_gets_home_and_standing_still_does_not(site, context, level):
    page = open_game(site, context)
    got = page.evaluate("""(level) => { let home = 0, best = 0, idle = 0;
      for (let seed = 1; seed <= 8; seed++) for (const plays of [true, false]) {
        const w = newWalk(level, seed * 97, soloPeople(level)), b = walkerBrain(seed), bs = newBrains(w);
        while (w.ph !== 'over') { if (plays) walkerThink(w, b, 1 / 30); w.dogs.forEach((d, i) => dogThink(w, d, bs[i], 1 / 30)); step(w, 1 / 30); }
        const r = soloResult(w);
        if (plays) { home += r.home; best = Math.max(best, r.stars); } else idle += r.stars + r.home;
      } return [home, best, idle]; }""", level)
    assert got[0] >= 5 and got[1] >= 2 and got[2] == 0


# Eero, on the first draft: "Onko tää vähän liian helppo". It gave three stars to nearly any play.
@pytest.mark.parametrize("level", [1, 2, 3, 4])
def test_the_walk_is_not_too_easy(site, context, level):
    page = open_game(site, context)
    held, three, bolts = page.evaluate("""(level) => { let held = 0, three = 0, bolts = 0;
      for (let seed = 1; seed <= 12; seed++) for (const hold of [true, false]) {
        const w = newWalk(level, seed * 97, soloPeople(level)), b = walkerBrain(seed), bs = newBrains(w);
        if (!hold) w.squirrels = w.squirrels.map(s => ({ ...s, by: 0 }));   // no squirrel left to run after
        let was = w.dogs.map(() => 0);
        while (w.ph !== 'over') {
          walkerThink(w, b, 1 / 30); if (hold) w.walker.hold = true;
          w.dogs.forEach((d, i) => dogThink(w, d, bs[i], 1 / 30)); step(w, 1 / 30);
          if (!hold) w.dogs.forEach((d, i) => { if (d.dash > 0 && !was[i]) bolts++; was[i] = d.dash > 0; });
        }
        if (hold) held += w.home; else three += soloResult(w).stars === 3;
      } return [held, three, bolts / 12]; }""", level)
    assert held == 0          # PIDÄ all the way is too slow
    assert three <= 8         # an ordinary walker does not get three stars every time
    assert bolts >= 3         # the dog bolts without a squirrel too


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
