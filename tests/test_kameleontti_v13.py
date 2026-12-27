"""Kameleontti v2 (#713): hide by painting yourself like the wall behind you, or in Prop hunt by
turning into a thing of the house.

What the owner chose is pinned here: both modes, the brush and the fill, a found hider becomes a
seeker, a miss takes 5 seconds, the hiders are small (as in MECCHA CHAMELEON), a hider may move and repaint all through the hunt, and a hider wins
only by never being found. v2 has three more maps, the owner's pick: a school, a supermarket and a farm yard.
v7 (#971) has three outdoor ones with more elevation, the owner's wish: a gorge, a castle and a harbour.
A test that names no map plays at home. The rules run on fresh worlds built in the page (house.js, body.js,
world.js and ai.js are plain functions), the rest by playing. The game loads lib/three, so these
tests are `alone` and run on the host.
v10 (#1047): points while a seeker looks towards a hider, the right colour beside a round
thing, the pose back, no pose that floats, and a body that gets right up against walls and things.
v13 (#1047): the computer seeker searches room by room and goes closer to what looks odd."""
import io
import shutil

import pytest
from PIL import Image

from conftest import ROOT, turn

URL = "games/kameleontti/v13/"
KEY = "ai-pelit:kameleontti:"
TOUCH = """([t, id, x, y]) => document.getElementById('c').dispatchEvent(new PointerEvent(t,
  { pointerId: id, clientX: x, clientY: y, bubbles: true, pointerType: 'touch' }))"""
OUTDOORS = ["rotko", "linna", "satama"]      # they have high ground
PLACES = ["koti", "koulu", "kauppa", "maatila"] + OUTDOORS
# Everybody but me stands still from now on.
QUIET = "() => { window.aiStep = () => ({ mx: 0, mz: 0 }); }"
# I stand with my back to a wall in the open, the camera in front of me.
AT_WALL = """() => { const s = wallSpot(world, rng(5), i => world.ai.grid[i] && world.ai.reach[i] >= 0, []);
  Object.assign(me, { x: s.x, z: s.z, y: 0, yaw: s.yaw, pose: 0 }); view.yaw = Math.atan2(s.out[0], s.out[1]); view.pitch = -0.15; }"""
FIVE = "[0, 1, 2, 3, 4].map(i => ({ id: 'c' + i, name: 'c' + i, cpu: true, fit: '' }))"
# A whole round of five computer players: how long, who won, how many were never found.
SIM = """([mode, seeds, white, map]) => seeds.map(seed => {
  const w = newWorld(seed, mode, """ + FIVE + """, seed, null, map); let n = 0;
  while (w.phase !== 'over' && n++ < 60 * 260) {
    for (const k of w.ks) { const a = aiStep(w, k, STEP); movePlayer(w, k, a, STEP); if (a.fire) shoot(w, k, eyeOf(k), aimOf(k.look, k.pitch)); }
    if (white && w.phase === 'hide') for (const k of hiders(w)) clearPaint(k);
    tickClock(w, STEP);
  }
  return { phase: w.phase, won: w.won, kept: hiders(w).length, found: w.ks.filter(k => k.foundAt !== null).map(k => k.foundAt - w.huntAt) };
})"""


def open_game(site, context, width=360, height=740):
    if not (site.games / "kameleontti").exists():
        shutil.copytree(ROOT / "games" / "kameleontti", site.games / "kameleontti")
        site.build()
    page = context.new_page()
    page.set_viewport_size({"width": width, "height": height})
    page.errors = []
    page.on("pageerror", lambda e: page.errors.append(str(e)))
    # These are phones: page.click is a mouse, for which nappaimet.js would take the pointer to look around,
    # and a headless browser then reports one false jump of the whole click position.
    page.add_init_script("delete Element.prototype.requestPointerLock")
    page.goto(site.url + URL)
    page.wait_for_function("typeof mode !== 'undefined' && mode === 'menu' && !!G3D.ray(10, 10)")
    return page


def go(page, kind="maalaus", role="piilo", place="koti"):
    page.click("#k-" + place)
    page.click("#m-" + kind)
    page.click("#r-" + role)
    page.click("#go")
    page.wait_for_function("mode === 'play' && world.time > 0.1")
    page.evaluate(QUIET)


def tap(page, x, y, pid=1):
    page.evaluate(TOUCH, ["pointerdown", pid, x, y])
    page.evaluate(TOUCH, ["pointerup", pid, x, y])


def push(page, name, pid=1):
    """Taps a button drawn on the canvas."""
    x, y = page.evaluate("id => { const b = buttons().find(b => b.id === id); return b.r ? [b.cx, b.cy] : [b.x + b.w / 2, b.y + b.h / 2]; }", name)
    tap(page, x, y, pid)


def names(page):
    return page.evaluate("buttons().map(b => b.id)")


def frames(page, n=3):
    page.evaluate("n => new Promise(r => { const f = () => n-- ? requestAnimationFrame(f) : r(); f(); })", n)


def hunt(page):
    """Everyone says they are hidden: the seekers come."""
    page.evaluate("() => { for (const k of hiders(world)) k.ready = true; }")
    page.wait_for_function("world.phase === 'hunt'")
    frames(page)


def painted(page):
    return page.evaluate("Array.from(me.col).reduce((n, c, i) => { if (me.pal[c] !== '#ffffff') n[groupOf(i)]++; return n; }, [0, 0, 0, 0, 0, 0])")


def paint_view(page):
    page.evaluate(AT_WALL)
    push(page, "maalaa")
    page.wait_for_timeout(700)   # the camera glides out from the wall
    assert page.evaluate("painting")


def body_spot(page, group):
    """A place on the screen where that part of my body shows."""
    return page.evaluate("""g => { for (let y = 60; y < H - 60; y += 6) for (let x = 20; x < W - 20; x += 6) {
      if (buttons().some(b => over(b, x, y))) continue; const h = bodyAt(x, y); if (h && groupOf(h.i) === g && [[-5, 0], [5, 0], [0, 5]].every(([a, b]) => { const q = bodyAt(x + a, y + b); return q && groupOf(q.i) === g; })) return [x, y]; } return null; }""", group)


def wall_spot(page):
    return page.evaluate("""() => { for (let y = 110; y < H; y += 9) for (let x = 24; x < W; x += 9) if (!buttons().some(b => over(b, x, y)) && !bodyAt(x, y)) return [x, y]; }""")


# ---- Painting: the brush and the fill (the owner's choice) ----
def test_a_tap_on_the_wall_picks_its_colour_and_the_brush_paints_where_the_finger_goes(site, context):
    page = open_game(site, context)
    go(page)
    paint_view(page)
    assert painted(page) == [0] * 6
    x, y = wall_spot(page)
    want = page.evaluate("([x, y]) => { const r = G3D.ray(x, y); return seenColor(world.solids, r.o, r.d); }", [x, y])
    tap(page, x, y)
    assert page.evaluate("[ink, lately[0]]") == [want, want]
    assert painted(page) == [0] * 6
    x, y = body_spot(page, 1)
    push(page, "koko0")
    tap(page, x, y)
    small = painted(page)
    assert 0 < small[1] < 120 and sum(small) == small[1]
    push(page, "koko2")
    tap(page, x, y)
    big = painted(page)
    assert big[1] > small[1] * 3
    # A stroke goes on painting under the finger.
    page.evaluate(TOUCH, ["pointerdown", 4, x, y])
    for i in range(1, 9):
        page.evaluate(TOUCH, ["pointermove", 4, x, y + i * 12])
    page.evaluate(TOUCH, ["pointerup", 4, x, y + 96])
    assert painted(page)[1] > big[1] * 1.5
    push(page, "sulje")
    assert not page.evaluate("painting")
    assert page.errors == []


def test_a_striped_wall_gives_the_stripe_under_the_finger_and_the_brush_leaves_the_far_side_clean(site, context):
    page = open_game(site, context)
    go(page)
    # My back to the nursery's striped wallpaper.
    page.evaluate(AT_WALL.replace("world.ai.grid[i] &&", "cellAt(i)[0] < -3.5 && cellAt(i)[1] < -0.5 && world.ai.grid[i] &&"))
    push(page, "maalaa")
    page.wait_for_timeout(700)
    # The brush, at its biggest, on an arm: the far side of the arm is within its reach and stays white.
    page.evaluate("() => pickInk('#123456')")
    push(page, "koko2")
    x, y = body_spot(page, 2)
    i = page.evaluate("([x, y]) => bodyAt(x, y).i", [x, y])
    tap(page, x, y)
    near, far, wrong = page.evaluate("""i => { const { pos, nor } = POSES[me.pose], d = (a, j) => a[i * 3] * a[j * 3] + a[i * 3 + 1] * a[j * 3 + 1] + a[i * 3 + 2] * a[j * 3 + 2];
      let near = 0, far = 0, wrong = 0;
      for (let j = 0; j < POINTS; j++) {
        const ink = me.pal[me.col[j]] !== '#ffffff', back = d(nor, j) < 0, l = Math.hypot(...[0, 1, 2].map(c => pos[i * 3 + c] - pos[j * 3 + c]));
        if (ink && !back) near++; if (back && l < BRUSH[2]) far++; if (ink && back) wrong++;
      }
      return [near, far, wrong]; }""", i)
    assert near > 0 and far > 0 and wrong == 0
    # Along the wall each tap gives the colour that is drawn there: the blue stripe or the cream one.
    shot = Image.open(io.BytesIO(page.screenshot(scale="css"))).convert("RGB")
    spots = page.evaluate("""() => { const out = [], pat = MAPS.koti.rooms[0].wall; for (let y = 120; y < H; y += 24) for (let x = 16; x < W - 8; x += 8) {
      if (buttons().some(b => over(b, x, y)) || [-4, 0, 4].some(a => bodyAt(x + a, y))) continue;
      const seen = a => { const r = G3D.ray(x + a, y), h = rayHouse(world.solids, r.o, r.d, 40); return h && h.s.pat === pat && h.s.kind === 'wall' ? colorAt(h.s, h.ax, at(r.o, r.d, h.t)) : null; };
      if (seen(0) && seen(-4) === seen(0) && seen(4) === seen(0)) out.push([x, y, seen(0)]); } return ['#8ccbe8', '#f6f1dc'].map(c => out.filter(s => s[2] === c)).flatMap(l => l.filter((_, i) => i % Math.ceil(l.length / 6) === 0)); }""")
    got = set()
    for x, y, _ in spots:
        r, g, b = shot.getpixel((x, y))
        tap(page, x, y)
        assert page.evaluate("ink") == ("#8ccbe8" if b > r else "#f6f1dc"), (x, y, r, b)
        got.add(page.evaluate("ink"))
    assert got == {"#8ccbe8", "#f6f1dc"}
    assert page.errors == []


def test_the_fill_paints_one_whole_part_with_a_tap_and_the_body_turns_round(site, context):
    page = open_game(site, context)
    go(page)
    paint_view(page)
    whole = page.evaluate("() => { const n = [0, 0, 0, 0, 0, 0]; for (let i = 0; i < POINTS; i++) n[groupOf(i)]++; return n; }")
    tap(page, *wall_spot(page))
    push(page, "täyttö")
    done = [0] * 6
    for g in (1, 2, 5, 0):
        tap(page, *body_spot(page, g))
        done[g] = whole[g]
        assert painted(page) == done
    yaw = page.evaluate("me.yaw")
    push(page, "käänny")
    assert abs(page.evaluate("y => Math.abs(wrap(me.yaw - y))", yaw) - 3.1416) < 0.01
    # The back is painted by the brush after the turn.
    push(page, "sivellin")
    frames(page)
    tap(page, *body_spot(page, 3))
    assert painted(page)[3] > 0
    assert page.errors == []


def test_paint_like_the_wall_behind_hides_better_than_white(site, context):
    page = open_game(site, context)
    rows = page.evaluate("""() => { const out = [];
      for (let seed = 1; seed < 40 && out.length < 8; seed++) {
        const w = newWorld(seed, 'maalaus', """ + FIVE + """, 0); aiRound(w);
        const k = hiders(w)[0], s = wallSpot(w, rng(seed), i => w.ai.grid[i] && w.ai.reach[i] >= 0, []), eye = [s.x + s.out[0] * 2.5, EYE, s.z + s.out[1] * 2.5];
        Object.assign(k, { x: s.x, z: s.z, yaw: s.yaw, pose: s.pose });
        // The commonest colour behind the body, seen from in front of it.
        const n = {}; for (let i = 0; i < POINTS; i += 9) { const h = behind(w, k, eye, i); n[h] = (n[h] || 0) + 1; }
        const c = Object.keys(n).sort((a, b) => n[b] - n[a])[0];
        if (alike(c, '#ffffff') > 0.3) continue;   // on a pale wall white hides well too
        const white = camo(w, k); for (let g = 0; g < 6; g++) fillGroup(k, g, c); out.push([white, camo(w, k)]); }
      return out; }""")
    assert len(rows) == 8
    # One colour alone: a body in front of two different things gains less, none may lose.
    assert all(after > white for white, after in rows), rows
    assert sum(after - white for white, after in rows) / 8 > 0.3, rows


# ---- Prop hunt: no painting ----
def test_prop_hunt_has_no_paint_and_turns_me_into_the_thing_beside_me(site, context):
    page = open_game(site, context)
    go(page, "esine")
    page.evaluate("() => { world.house.props = world.house.props.filter(p => Math.hypot(p[1] - me.x, p[2] - me.z) > NEAR); }")
    assert sorted(names(page)) == ["hyppy", "muutu", "valmis"]
    push(page, "muutu")
    assert page.evaluate("me.prop") is None and page.evaluate("note") == "Mene esineen viereen"
    kind = page.evaluate("""() => { const p = world.house.props.find(p => p[0] === 'tuoli') || world.house.props.find(p => KINDS[p[0]].hide);
      for (let i = 0; i < GW * GH; i++) { const [x, z] = cellAt(i); if (world.ai.reach[i] >= 0 && world.ai.grid[i] && Math.hypot(x - p[1], z - p[2]) < 1.2) { me.x = x; me.z = z; break; } } return nearThing(world, me)[0]; }""")
    push(page, "muutu")
    assert page.evaluate("me.prop") == kind
    # As a thing I still walk, and change again.
    x, z = page.evaluate("[me.x, me.z]")
    page.evaluate("() => { me.prop = world.map.kinds.find(k => k !== me.prop && KINDS[k].w < 0.6); me.x = START[0]; me.z = START[1]; }")
    page.evaluate(TOUCH, ["pointerdown", 2, 90, 500])
    page.evaluate(TOUCH, ["pointermove", 2, 90, 440])
    page.wait_for_function("Math.hypot(me.x - START[0], me.z - START[1]) > 0.5")
    page.evaluate(TOUCH, ["pointerup", 2, 90, 440])
    assert page.errors == []


# ---- The hiders are small (the owner's choice) ----
def test_a_hider_is_half_a_seekers_size_in_every_pose_and_stands_up_full_size_when_found(site, context):
    page = open_game(site, context)
    go(page)
    r = page.evaluate("""() => { const s = world.ks.find(k => k.first), top = p => Math.max(...p.pos.filter((_, i) => i % 3 === 1)), out = { seeker: sizeOf(s).h, box: sizeOf(me).h, drawn: POSES.map(top) };
      // Squatting it has room under the kitchen table, in the middle between the legs.
      const t = MAPS.koti.furniture.find(p => p[0] === 'poyta'); out.table = fits(world, t[1], 0, t[2], sizeOf({ role: 'piilo', pose: 2, prop: null, yaw: 0 }));
      found(world, me); out.after = sizeOf(me).h; out.fits = fits(world, me.x, me.y, me.z, sizeOf(me)); return out; }""")
    assert r["seeker"] == r["after"] == 1.72 and r["fits"]
    assert r["box"] == pytest.approx(0.86) and r["table"]
    assert max(r["drawn"][:6]) <= 0.95      # only raised hands reach higher
    assert max(r["drawn"]) <= 1.2
    assert page.errors == []


# ---- The hunt ----
@pytest.mark.parametrize("kind", ["maalaus", "esine"])
def test_a_hider_may_move_and_change_all_through_the_hunt(site, context, kind):
    page = open_game(site, context)
    go(page, kind)
    page.evaluate("() => { world.ks.filter(k => k !== me).forEach((k, i) => { k.x = -HX + 1 + i * 0.6; k.z = -HZ + 1; }); }")
    hunt(page)
    x, z = page.evaluate("[me.x, me.z]")
    page.evaluate(TOUCH, ["pointerdown", 2, 90, 500])
    page.evaluate(TOUCH, ["pointermove", 2, 90, 440])
    page.wait_for_function(f"Math.hypot(me.x - {x}, me.z - {z}) > 0.4")
    page.evaluate(TOUCH, ["pointerup", 2, 90, 440])
    if kind == "maalaus":
        push(page, "asento")
        assert page.evaluate("me.pose") > 0
        page.evaluate("() => { me.pose = 0; }")
        paint_view(page)
        push(page, "täyttö")
        page.evaluate("() => pickInk('#336699')")
        tap(page, *body_spot(page, 1))
        assert painted(page)[1] > 0
    else:
        assert "maalaa" not in names(page)
        assert page.evaluate("become(world, me, 'tuoli') || become(world, me, world.map.kinds[0])")
    assert page.evaluate("[world.phase, me.role]") == ["hunt", "piilo"]
    assert page.errors == []


def test_a_found_hider_becomes_a_seeker_who_finds_others(site, context):
    page = open_game(site, context)
    go(page)
    hunt(page)
    page.evaluate("""() => { const s = world.ks.find(k => k.first), h = hiders(world).find(k => k !== me);
      Object.assign(me, { x: START[0], z: START[1], y: 0, yaw: 0, pose: 0 }); s.x = START[0]; s.z = START[1] + 1.6; s.cool = 0;
      shoot(world, s, eyeOf(s), [0, -0.6, -0.8]); }""")
    assert page.evaluate("[me.role, me.finds, me.freeze > 2]") == ["etsii", 0, True]
    frames(page)
    # Three seconds' start for the others, then the blaster works.
    push(page, "ammu")
    assert page.evaluate("me.finds + me.misses") == 0
    page.wait_for_function("me.freeze === 0", timeout=6000)
    # I walk as a seeker too.
    page.evaluate("() => { me.x = START[0]; me.z = START[1]; }")
    page.evaluate(TOUCH, ["pointerdown", 2, 90, 500])
    page.evaluate(TOUCH, ["pointermove", 2, 90, 440])
    page.wait_for_function("Math.hypot(me.x - START[0], me.z - START[1]) > 0.5")
    page.evaluate(TOUCH, ["pointerup", 2, 90, 440])
    page.evaluate("""() => { const h = hiders(world)[0]; me.x = START[0]; me.z = START[1]; h.x = me.x; h.z = me.z - 1.5; h.y = 0; h.pose = 0; h.yaw = 0; view.yaw = 0; view.pitch = -0.66; }""")
    push(page, "ammu")
    assert page.evaluate("[me.finds, hiders(world).length]") == [1, 2]
    page.evaluate("() => { for (const h of hiders(world)) found(world, h); }")
    page.wait_for_function("mode === 'end'", timeout=5000)
    # Found: I lost, and the list still says how many I then found.
    assert page.locator("#endTitle").inner_text() != "Voitit!"
    assert page.evaluate("(r => [r.w, r.f, r.at >= 0])(result.rows.find(r => r.id === 'me'))") == [0, 1, True]
    assert page.evaluate("localStorage.getItem('%svoitot-piilo')" % KEY) is None
    assert page.errors == []


def test_a_miss_takes_five_seconds_and_nobody_shoots_before_the_hunt(site, context):
    page = open_game(site, context)
    go(page, "maalaus", "etsii")
    assert names(page) == []
    assert page.evaluate("[fire(), world.shots.length, world.phase]")[1:] == [0, "hide"]
    page.evaluate("() => { hiders(world).forEach((k, i) => { k.x = -HX + 1 + i * 0.6; k.z = -HZ + 1; k.pose = 0; }); }")
    hunt(page)
    page.evaluate("() => { view.pitch = -1.0; }")
    x, y = page.evaluate("(b => [b.cx, b.cy])(buttons().find(b => b.id === 'ammu'))")
    # Two taps faster than the blaster loads: one shot.
    r = page.evaluate("""([x, y]) => { const c = document.getElementById('c'), t = world.t, tap = () => ['pointerdown', 'pointerup'].forEach(n => c.dispatchEvent(new PointerEvent(n, { pointerId: 3, clientX: x, clientY: y, bubbles: true })));
      tap(); tap(); return [t - world.t, me.misses, world.shots.length]; }""", [x, y])
    assert r == [pytest.approx(5), 1, 1]
    assert page.errors == []


@pytest.mark.parametrize("kind", ["maalaus", "esine"])
def test_a_whole_round_as_the_seeker_alone_is_won_by_finding_everyone(site, context, kind):
    page = open_game(site, context)
    page.click("#m-" + kind)
    page.click("#r-etsii")
    page.click("#k-koti")
    page.click("#go")
    page.wait_for_function("mode === 'play' && world.time > 0.1")
    # The computer players hide by themselves; the hunt starts by the clock or when all are hidden.
    assert page.evaluate("[me.role, me.first, hiders(world).length]") == ["etsii", True, 4]
    page.evaluate("() => { world.t = Math.min(world.t, 20); }")
    page.wait_for_function("world.phase === 'hunt'", timeout=30000)
    page.evaluate(QUIET)
    for n in range(1, 5):
        # I go where one hider can be hit from, look at it, and shoot with the button.
        assert page.evaluate("""() => { const h = hiders(world)[0], b = sizeOf(h);
          for (let i = 0; i < GW * GH; i++) { const [x, z] = cellAt(i); if (!world.ai.grid[i] || !(world.ai.reach[i] >= 0) || Math.hypot(x - h.x, z - h.z) > 2.5) continue;
            const o = [x, EYE, z];
            for (const y of [0.3, 0.5, 0.7]) { const v = [h.x - x, h.y + b.h * y - EYE, h.z - z], l = Math.hypot(...v), d = v.map(c => c / l), wall = rayHouse(world.solids, o, d, 40);
              if (!rayPlayer(h, o, d, wall ? wall.t : 40)) continue;
              me.x = x; me.z = z; me.y = 0; view.yaw = Math.atan2(-d[0], -d[2]); view.pitch = Math.asin(d[1]); return true; } }
          return false; }""")
        page.wait_for_function("me.cool === 0")
        push(page, "ammu")
        page.wait_for_function(f"me.finds === {n}", timeout=3000)
    page.wait_for_function("mode === 'end'", timeout=5000)
    assert page.locator("#endTitle").inner_text() == "Voitit!"
    assert page.evaluate("[me.misses, localStorage.getItem('%svoitot-etsija')]" % KEY) == [0, "1"]
    page.click("#toMenu")
    page.wait_for_function("mode === 'menu'")
    assert page.errors == []


def test_who_wins(site, context):
    page = open_game(site, context)
    r = page.evaluate("""() => {
      const start = () => { const w = newWorld(3, 'maalaus', """ + FIVE + """, 0, ['c0']); for (const k of hiders(w)) k.ready = true; tickClock(w, STEP);
        w.ks.forEach((k, i) => { k.x = START[0]; k.z = START[1] - i * 0.0; k.y = 0; }); return w; };
      const won = w => w.ks.map(k => wonOf(w, k) ? 1 : 0);
      const out = {};
      // Time runs out: those never found win, a found one does not, nor do the seekers.
      let w = start(); out.t0 = w.t; found(w, w.ks[1]); w.t = STEP / 2; tickClock(w, STEP); out.time = [w.won, won(w)];
      // Everyone found: the first seeker alone wins.
      w = start(); for (const k of hiders(w)) found(w, k); tickClock(w, STEP); out.all = [w.won, won(w)];
      // The last hider hit in the last step: still found.
      w = start(); for (const k of w.ks.slice(2)) found(w, k); w.ks[0].z = START[1] + 1.5; w.ks[1].z = START[1]; w.t = STEP / 2;
      out.hit = shoot(w, w.ks[0], eyeOf(w.ks[0]), [0, -0.6, -0.8]).hit; tickClock(w, STEP); out.last = w.won;
      // A miss that takes the last seconds ends the hunt, and no shot comes after it.
      w = start(); w.t = 3; const s = w.ks[0]; shoot(w, s, eyeOf(s), [0, 1, 0]); s.cool = 0; out.after = shoot(w, s, eyeOf(s), [0, -1, 0]); tickClock(w, STEP); out.miss = [w.won, w.t];
      return out; }""")
    assert r == {"t0": 90 + 15 * 4, "time": ["piilo", [0, 0, 1, 1, 1]], "all": ["etsii", [1, 0, 0, 0, 0]],
                 "hit": "c1", "last": "etsii", "after": None, "miss": ["piilo", 0]}


# ---- The computer's players ----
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


# A seeker looks at me from across the open floor; I stand still and match the place only so well.
LOOKED_AT = """([sus, still]) => { const w = newWorld(3, 'maalaus', """ + FIVE + """, 0, ['c0'], 'koti'), s = w.ks[0], h = w.ks[1];
  w.ks = [s, h]; while (w.phase !== 'hunt') { h.ready = true; tickClock(w, STEP); }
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
    assert 20 <= kept <= 88      # of 160 hiders; about 50 in v13


# ---- The maps (the owner's picks: a school, a supermarket and a farm yard beside the home, then outdoor places with elevation) ----
def test_there_are_seven_maps_with_their_own_things(site, context):
    page = open_game(site, context)
    assert page.evaluate("Object.values(MAPS).map(m => m.name)") == ["Koti", "Koulu", "Kauppa", "Maatila", "Rotko", "Linna", "Satama"]
    kinds = page.evaluate("Object.values(MAPS).map(m => m.kinds)")
    for i, mine in enumerate(kinds):
        others = {k for j, l in enumerate(kinds) if j != i for k in l}
        assert len(mine) >= 7 and len(set(mine) - others) >= 4, mine
    walls = page.evaluate("Object.values(MAPS).map(m => [...new Set(m.rooms.map(r => JSON.stringify(r.wall)))])")
    assert all(len(w) >= 3 for w in walls)
    assert page.evaluate("[mapOf('x').id, mapOf(undefined).id, mapOf('toString').id, mapOf(null).id]") == ["koti"] * 4


@pytest.mark.parametrize("place", PLACES)
def test_every_room_can_be_walked_to_by_two_ways_and_nothing_stands_in_the_way(site, context, place):
    page = open_game(site, context)
    bad = page.evaluate("""id => { const bad = [], m = MAPS[id], inside = (r, x, z) => x > r.at[0] && x < r.at[2] && z > r.at[1] && z < r.at[3];
      for (const p of m.furniture) { const K = KINDS[p[0]], w = p[3] & 1 ? K.d : K.w, d = p[3] & 1 ? K.w : K.d;
        const r = m.rooms.find(r => inside(r, p[1], p[2]));
        if (!r || p[1] - w / 2 < r.at[0] + 0.09 || p[1] + w / 2 > r.at[2] - 0.09 || p[2] - d / 2 < r.at[1] + 0.09 || p[2] + d / 2 > r.at[3] - 0.09) bad.push('wall ' + p);
        if (!K.flat && m.furniture.some(q => q !== p && !KINDS[q[0]].flat && overlaps([q], p[1], p[2], w, d, -0.005))) bad.push('overlap ' + p);
        if (evenGround(m, p[1], p[2], w, d) === null) bad.push('uneven ' + p); }
      for (let seed = 1; seed <= 20; seed++) {
        const w = newWorld(seed, 'esine', """ + FIVE + """, 0, null, id), free = newGrid(w.solids, 0.27), far = flood(free, ...START);
        // The extra things too stand on even ground, at its height.
        for (const p of w.house.props) { const K = KINDS[p[0]], y = evenGround(m, p[1], p[2], p[3] & 1 ? K.d : K.w, p[3] & 1 ? K.w : K.d); if (y === null || y !== (p[4] || 0)) bad.push(seed + ' in the air ' + p); }
        if (!free[cellOf(...START)]) bad.push(seed + ' start'); if (!allOpen(m, w.solids)) bad.push(seed + ' shut off');
        for (const r of m.rooms) if (far.filter((f, i) => f >= 0 && inside(r, ...cellAt(i))).length < 25) bad.push(seed + ' ' + r.name);
        // With any one doorway blocked every room can still be reached.
        for (const d of m.doors) { const shut = free.map((f, i) => { const c = cellAt(i), x = Math.abs(c[0] - d[0]), z = Math.abs(c[1] - d[1]); return f && ((d[2] === 'x' ? z : x) > 0.35 || (d[2] === 'x' ? x : z) > d[3] / 2) ? f : 0; }), f2 = flood(shut, ...START);
          for (const r of m.rooms) if (f2.filter((f, i) => f >= 0 && inside(r, ...cellAt(i))).length < 15) bad.push(seed + ' one way ' + r.name + ' ' + d); }
      } return bad; }""", place)
    assert bad == []


def test_nobody_starts_with_their_nose_against_a_wall(site, context):
    page = open_game(site, context)
    near = page.evaluate("""() => { const out = []; for (const id in MAPS) for (let seed = 1; seed <= 12; seed++) {
      const w = newWorld(seed, 'esine', """ + FIVE + """, seed, null, id);
      for (const k of w.ks) { const h = rayHouse(w.solids, [k.x, 0.6, k.z], aimOf(k.yaw, 0), 40); if (!h || h.t < 3 || k.look !== k.yaw) out.push([id, seed, k.id, h && h.t]); } } return out; }""")
    assert near == []


def test_nobody_gets_over_the_edge_of_a_map(site, context):
    page = open_game(site, context)
    assert page.evaluate("""() => { const out = []; for (const id in MAPS) for (const [mx, mz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (let s = 0; s < 6; s++) {
      const w = newWorld(s + 1, 'esine', """ + FIVE + """, 0, null, id), k = w.ks.find(k => k.role === 'piilo'); k.x = mx ? mx * (HX - 0.6) : s * 2.6 - 6.5; k.z = mz ? mz * (HZ - 0.6) : s * 2 - 5; k.y = 3.1; k.yaw = 0;
      for (let i = 0; i < 240; i++) movePlayer(w, k, { mx, mz, jump: true }, STEP);
      if (Math.abs(k.x) > HX || Math.abs(k.z) > HZ || k.y < -0.01) out.push([id, mx, mz, k.x, k.y, k.z]); } return out; }""") == []


# ---- High ground (#971) ----
def test_only_the_new_places_have_high_ground_and_they_are_outdoors(site, context):
    page = open_game(site, context)
    tops = page.evaluate("Object.fromEntries(Object.values(MAPS).map(m => [m.id, Math.max(0, ...m.soil.map(s => s.top))]))")
    assert all(tops[p] >= 2 for p in OUTDOORS) and all(tops[p] == 0 for p in PLACES if p not in OUTDOORS), tops


@pytest.mark.parametrize("place", OUTDOORS)
def test_every_height_is_walked_up_and_down_by_its_stairs(site, context, place):
    page = open_game(site, context)
    bad = page.evaluate("""id => { const bad = [];
      const w = newWorld(3, 'maalaus', """ + FIVE + """, 0, null, id); aiRound(w); w.phase = 'hunt';
      const walk = (k, x, z) => { const m = {}; let n = 0, worst = 0; for (; n < 60 * 40; n++) { const go = wayTo(w, m, k, x, z, 0.3); if (!go) break; const y = k.y; movePlayer(w, k, { mx: go[0], mz: go[1] }, STEP); worst = Math.max(worst, Math.abs(k.y - y)); } return [n < 60 * 40, worst]; };
      for (const k of [w.ks.find(k => k.role === 'etsii'), hiders(w)[0]]) for (const r of w.map.rooms) {
        const cx = (r.at[0] + r.at[2]) / 2, cz = (r.at[1] + r.at[3]) / 2, y = r.y || 0;
        const c = [...w.ai.grid.keys()].filter(i => w.ai.reach[i] >= 0 && w.ai.grid[i] === 1 + Math.round(y / LEVEL)).map(cellAt)
          .filter(([x, z]) => x > r.at[0] && x < r.at[2] && z > r.at[1] && z < r.at[3]).sort((a, b) => Math.hypot(a[0] - cx, a[1] - cz) - Math.hypot(b[0] - cx, b[1] - cz))[0];
        Object.assign(k, { x: START[0], y: 0, z: START[1], vy: 0 });
        const up = walk(k, ...c); if (!up[0] || Math.abs(k.y - y) > 0.01 || up[1] > STEP_UP) bad.push([k.role, r.name, 'up', k.y, ...up]);
        const down = walk(k, ...START); if (!down[0] || k.y !== 0) bad.push([k.role, r.name, 'down', k.y, ...down]);
      } return bad; }""", place)
    assert bad == []


@pytest.mark.parametrize("place", OUTDOORS)
def test_a_high_ledge_is_dropped_from_but_never_jumped_onto(site, context, place):
    page = open_game(site, context)
    n, bad = page.evaluate("""id => { const bad = []; let n = 0;
      const w = newWorld(3, 'maalaus', """ + FIVE + """, 0, null, id); aiRound(w); w.phase = 'hunt'; const g = w.ai.grid;
      w.solids = w.map.soil;      // the ground alone: a chest or a barrel may be climbed on, and the bridge leads on
      for (let c = 0; c < g.length; c++) if (w.ai.reach[c] >= 0) for (const [mx, mz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        // From a free cell of low ground straight at a free cell of ground 1.5 m or more above it, at most three cells on.
        const [x, z] = cellAt(c), low = groundY(w.map.soil, x, z); let to = null;
        for (let i = 1; i <= 4 && !to; i++) { const X = x + mx * i * CELL, Z = z + mz * i * CELL; if (Math.abs(X) < HX && Math.abs(Z) < HZ && g[cellOf(X, Z)] && groundY(w.map.soil, X, Z) >= low + 1.5) to = [X, Z]; }
        if (!to) continue; n++; const high = groundY(w.map.soil, ...to);
        for (const k of [w.ks.find(k => k.role === 'etsii'), hiders(w)[0]]) {
          Object.assign(k, { x, z, y: low, vy: 0 }); let top = low;
          for (let i = 0; i < 90; i++) { movePlayer(w, k, { mx, mz, jump: true }, STEP); top = Math.max(top, k.y); }
          if (top > low + 1.2) bad.push(['jumped', k.role, x, z, mx, mz, low, top]);
          Object.assign(k, { x: to[0], z: to[1], y: high, vy: 0 }); const role = k.role; let least = high;
          for (let i = 0; i < 120; i++) { movePlayer(w, k, { mx: -mx, mz: -mz }, STEP); least = Math.min(least, k.y); }
          if (least > high - 1 || k.role !== role || k.freeze > 0) bad.push(['stuck', k.role, ...to, high, least]);
        } } return [n, bad]; }""", place)
    assert n >= 20 and bad == []


def test_the_gorges_bridge_is_walked_over_and_under(site, context):
    page = open_game(site, context)
    assert page.evaluate("""() => { const w = newWorld(3, 'maalaus', """ + FIVE + """, 0, null, 'rotko'), k = w.ks.find(k => k.role === 'etsii'); w.phase = 'hunt';
      const walk = (x, y, z, mx, mz) => { Object.assign(k, { x, y, z, vy: 0 }); const ys = []; for (let i = 0; i < 60 * 4 && k.x < 4.5 && k.z < -1.8; i++) { movePlayer(w, k, { mx, mz }, STEP); ys.push(k.y); } return [k.x >= 4.5 || k.z >= -1.8, Math.min(...ys), Math.max(...ys)].map(v => typeof v === 'number' ? Math.round(v * 20) / 20 : v); };
      return [walk(-4.4, 2, -3.2, 1, 0), walk(1.2, 0, -4.8, 0, 1)]; }""") == [[True, 2, 2], [True, 0, 0]]


@pytest.mark.parametrize("place", OUTDOORS)
def test_someone_found_in_a_narrow_place_up_high_grows_up_on_real_ground(site, context, place):
    page = open_game(site, context)
    n, bad = page.evaluate("""id => { const bad = []; let n = 0;
      for (let seed = 1; seed <= 12; seed++) { const w = newWorld(seed, 'maalaus', """ + FIVE + """, 0, null, id); let i = 0;
        while (w.phase === 'hide' && i++ < 60 * 70) { for (const k of w.ks) movePlayer(w, k, aiStep(w, k, STEP), STEP); tickClock(w, STEP); }
        for (const k of hiders(w)) { found(w, k); if (k.y > 0.9) n++;
          for (let j = 0; j < 60 * 5; j++) movePlayer(w, k, {}, STEP);
          if (k.role !== 'etsii' || !fits(w, k.x, k.y, k.z, STAND) || k.y < groundY(w.map.soil, k.x, k.z) - 0.01) bad.push([seed, k.id, k.x, k.y, k.z]); } }
      return [n, bad]; }""", place)
    assert n >= 5 and bad == []


def test_i_climb_with_my_own_thumb_and_turn_into_a_thing_up_there(site, context):
    page = open_game(site, context)
    go(page, "esine", place="rotko")
    # In front of the short stairs to the camp, the camera behind me; the thumb pushes forward.
    page.evaluate("() => { Object.assign(me, { x: -2.6, y: 0, z: 4, vy: 0 }); view.yaw = Math.PI / 2; view.pitch = -0.1; }")
    page.evaluate(TOUCH, ["pointerdown", 1, 80, 540])
    page.evaluate(TOUCH, ["pointermove", 1, 80, 470])
    page.wait_for_function("me.x < -4.6", timeout=8000)
    page.evaluate(TOUCH, ["pointerup", 1, 80, 470])
    assert page.evaluate("me.y") == pytest.approx(1, abs=0.02)
    page.evaluate("() => { Object.assign(me, { x: -5.4, z: 3.9, vy: 0 }); }")
    frames(page, 5)
    assert page.evaluate("[(nearThing(world, me) || [])[0], become(world, me), me.prop]") == ["kanto", True, "kanto"]
    frames(page, 5)
    assert page.evaluate("me.y") == pytest.approx(1, abs=0.02)
    assert page.errors == []


def test_a_random_map_is_never_the_same_twice_in_a_row(site, context):
    page = open_game(site, context)
    assert page.evaluate("pickMap") == "satunnainen"      # a first-time player needs to pick nothing
    ids = page.evaluate("Array.from({ length: 200 }, nextMap)")
    assert set(ids) == set(PLACES) and all(a != b for a, b in zip(ids, ids[1:]))
    page.reload()
    page.wait_for_function("typeof mode !== 'undefined' && mode === 'menu'")
    assert page.evaluate("lastMap") == ids[-1]
    page.click("#go")
    page.wait_for_function("mode === 'play'")
    assert page.evaluate("world.map.id") in set(PLACES) - {ids[-1]}


def test_a_picked_map_is_played_shown_behind_the_menu_and_remembered(site, context):
    page = open_game(site, context)
    for place in PLACES[1:]:
        page.click("#k-" + place)
        assert page.evaluate("menuW.map.id") == place
    go(page, "esine", place="kauppa")
    assert page.evaluate("world.map.id") == "kauppa"
    # I turn only into this map's things.
    assert page.evaluate("[world.map.kinds.includes(me.prop) || me.prop === null || me.prop === '', world.house.props.some(p => p[0] === 'sohva')]") == [True, False]
    hunt(page)
    page.evaluate("() => { world.t = 0.05; }")
    page.wait_for_function("mode === 'end'", timeout=5000)
    page.click("#again")
    page.wait_for_function("mode === 'play' && world.map.id === 'kauppa'")
    page.reload()
    page.wait_for_function("typeof mode !== 'undefined' && mode === 'menu'")
    assert page.evaluate("[pickMap, menuW.map.id]") == ["kauppa", "kauppa"]
    assert page.locator("#k-kauppa.on").count() == 1
    assert page.errors == []


def test_the_first_versions_saves_still_hold(site, context):
    context.add_init_script("""if (!localStorage.getItem('%stila')) for (const [k, v] of [['tila', '"esine"'], ['voitot-piilo', '3'], ['voitot-etsija', '2']]) localStorage.setItem('%s' + k, v)""" % (KEY, KEY))
    page = open_game(site, context)
    assert page.evaluate("[pickMode, wins.piilo, wins.etsii, pickMap]") == ["esine", 3, 2, "satunnainen"]


# ---- The screen, the saves ----
def test_a_win_is_saved_and_the_menu_remembers_what_i_played(site, context):
    page = open_game(site, context)
    go(page, "esine")
    hunt(page)
    page.evaluate("() => { world.t = 0.05; }")
    page.wait_for_function("mode === 'end'", timeout=5000)
    assert page.locator("#endTitle").inner_text() == "Voitit!"
    assert page.evaluate("localStorage.getItem('%svoitot-piilo')" % KEY) == "1"
    page.click("#again")
    page.wait_for_function("mode === 'play' && world.mode === 'esine' && me.role === 'piilo'")
    page.reload()
    page.wait_for_function("typeof mode !== 'undefined' && mode === 'menu'")
    assert page.evaluate("[pickMode, pickRole, wins.piilo]") == ["esine", "piilo", 1]
    assert page.errors == []


@pytest.mark.parametrize("width,height", [(360, 640), (360, 740), (740, 360)])
def test_everything_fits_the_screen_and_a_turn_keeps_the_round(site, context, width, height):
    page = open_game(site, context, width, height)
    for sel in ("#go", "#friends", "#asu", "#m-esine", "#r-etsii", "#k-satunnainen", *("#k-" + p for p in PLACES)):
        b = page.locator(sel).bounding_box()
        assert b["x"] >= 0 and b["y"] >= 0 and b["x"] + b["width"] <= width and b["y"] + b["height"] <= height, sel
    go(page)
    fit = """() => { const chip = { x: 0, y: 0, w: 64, h: 34 }, bs = buttons().map(b => b.r ? { id: b.id, x: b.cx - b.r, y: b.cy - b.r, w: b.r * 2, h: b.r * 2, r: b.r, cx: b.cx, cy: b.cy } : b), bad = [];
      const meet = (a, b) => a.r && b.r ? Math.hypot(a.cx - b.cx, a.cy - b.cy) < a.r + b.r : a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
      bs.forEach((b, i) => { if (b.x < 0 || b.y < 0 || b.x + b.w > W || b.y + b.h > H) bad.push(b.id + ' off'); if (meet(b, chip)) bad.push(b.id + ' chip'); for (const o of bs.slice(i + 1)) if (meet(b, o)) bad.push(b.id + ' ' + o.id); });
      return bad; }"""
    assert page.evaluate(fit) == []
    paint_view(page)
    assert page.evaluate(fit) == []
    page.evaluate("() => { fillGroup(me, 1, '#336699'); }")
    seed = page.evaluate("world.seed")
    turn(page, {"width": height, "height": width})
    frames(page)
    assert page.evaluate("[world.seed, painting, W, H, me.pal.includes('#336699')]") == [seed, True, height, width, True]
    assert page.evaluate(fit) == []
    # The body still shows beside the tools, and can be painted.
    assert body_spot(page, 1) and body_spot(page, 0)
    assert page.errors == []


# ---- Closer in the paint view with two fingers (#1033) ----
def fingers(page, *moves):
    """moves: (type, pointer, x, y), one after the other."""
    for kind, pid, x, y in moves:
        page.evaluate(TOUCH, ["pointer" + kind, pid, x, y])
    frames(page, 2)


@pytest.mark.parametrize("width,height", [(360, 640), (740, 360)])
def test_two_fingers_zoom_the_paint_view_and_a_finger_still_paints_what_it_touches(site, context, width, height):
    page = open_game(site, context, width, height)
    go(page)
    paint_view(page)
    x, y = body_spot(page, 1)
    page.evaluate("pickInk('#112233')")
    before = page.evaluate("bodyAt(%f, %f).i" % (x, y))
    # The first finger lands on the body: its paint is taken back when the second one comes.
    fingers(page, ("down", 1, x - 30, y), ("down", 2, x + 30, y))
    assert page.evaluate("stroke === null && !!pinch")
    assert sum(painted(page)) == 0
    fingers(page, ("move", 1, x - 90, y), ("move", 2, x + 90, y))
    assert page.evaluate("zoom.s") == pytest.approx(3, abs=0.01)
    # What was between the fingers still is: the ray there meets the same place on the body.
    assert page.evaluate("([i, x, y]) => { const a = pointOf(me, i), b = pointOf(me, bodyAt(x, y).i); return Math.hypot(...a.map((v, j) => v - b[j])); }", [before, x, y]) < 0.03
    page.screenshot(path=f"/tmp/kam-zoom-{width}.png")
    # One finger up and down again goes on zooming; nothing is painted or picked meanwhile.
    fingers(page, ("up", 2, x + 90, y), ("move", 1, x - 60, y), ("down", 3, x + 60, y))
    assert page.evaluate("!!pinch && !stroke")
    fingers(page, ("up", 3, x + 60, y), ("up", 1, x - 60, y))
    assert sum(painted(page)) == 0 and page.evaluate("lately.length") == 1
    # Zoomed in, a tap paints there and only there.
    push(page, "koko0")
    tap(page, x, y)
    n = painted(page)
    assert 0 < n[1] < 120
    assert page.evaluate("([x, y]) => me.pal[me.col[bodyAt(x, y).i]]", [x, y]) == "#112233"
    # Together again, as far as it goes, and the next time the view opens as it was.
    fingers(page, ("down", 1, x - 150, y), ("down", 2, x + 150, y), ("move", 1, x - 5, y), ("move", 2, x + 5, y), ("up", 1, x, y), ("up", 2, x, y))
    assert page.evaluate("zoom.s") == pytest.approx(0.25)
    push(page, "sulje")
    push(page, "maalaa")
    assert page.evaluate("[zoom.s, zoom.x, zoom.y]") == [1, 0.5, 0.5]
    assert page.errors == []


TALL = """() => { let a = 1e9, b = -1; for (let y = 0; y < H; y += 3) for (let x = 0; x < W; x += 6) if (bodyAt(x, y)) { a = Math.min(a, y); b = Math.max(b, y); } return b - a; }"""


@pytest.mark.parametrize("width,height", [(360, 640), (740, 360)])
def test_the_paint_view_zooms_far_out_and_paints_also_with_the_back_against_a_wall(site, context, width, height):
    """Eero: one could not zoom out far enough while painting (#1047)."""
    page = open_game(site, context, width, height)
    go(page)
    paint_view(page)
    away = "Math.hypot(G3D.eye()[0] - me.x, G3D.eye()[2] - me.z)"
    # The wall is on one side of the body: from the room there is space to back off, from the wall there is none.
    for turned in (False, True):
        if turned:
            page.evaluate("() => { view.yaw = wrap(view.yaw + Math.PI); }")
        page.evaluate("setZoom(1, 0.5, 0.5)")
        page.wait_for_timeout(900)
        near, eye = page.evaluate(TALL), page.evaluate(away)
        fingers(page, ("down", 1, 20, 200), ("down", 2, 320, 200), ("move", 1, 165, 200), ("move", 2, 175, 200), ("up", 1, 165, 200), ("up", 2, 175, 200))
        page.wait_for_timeout(1300)
        assert page.evaluate("zoom.s") == pytest.approx(0.25)
        far, back = page.evaluate(TALL), page.evaluate(away)
        if eye > 0.6:
            assert far < near * 0.4 and back > eye * 2, (near, far, eye, back)
        else:
            assert back < 0.6, (near, far, eye, back)
        # What a finger touches out here still takes its paint.
        page.evaluate("() => { clearPaint(me); pickInk('#112233'); }")
        x, y = body_spot(page, 1)
        push(page, "sivellin")
        tap(page, x, y)
        assert sum(painted(page)) > 0, turned
    assert page.errors == []


# Of my body's points: how many are cut away or off the screen, and how many lie under a button.
UNSEEN = """() => { let lost = 0, under = 0; const all = buttons(); for (let i = 0; i < POINTS; i++) { const p = G3D.project(...pointOf(me, i));
  if (!p || p[1] < 0 || p[1] > H) lost++; else if (all.some(b => over(b, p[0], p[1]))) under++; } return [lost, under]; }"""


@pytest.mark.parametrize("width,height", [(360, 640), (360, 740), (740, 360)])
def test_the_whole_body_shows_in_every_pose_with_a_wall_right_behind_the_camera(site, context, width, height):
    """In v11 the head was cut off, and the eye was inside a body that lay or sat towards it (#1047)."""
    page = open_game(site, context, width, height)
    go(page)
    page.evaluate("world.t = 999")
    paint_view(page)
    bad = []
    for pose in range(page.evaluate("POSES.length")):
        for quarter in range(4):
            assert page.evaluate("""([p, q]) => { me.pose = 0; me.from = null; (""" + AT_WALL + """)(); me.yaw = wrap(snapYaw(me.yaw) + q * Math.PI / 2);
              view.yaw = wrap(view.yaw + Math.PI); setZoom(0.25, 0.5, 0.5); clearPaint(me); pickInk('#112233'); return takePose(world, me, p); }""", [pose, quarter])
            page.wait_for_timeout(450)       # the camera glides
            lost, under = page.evaluate(UNSEEN)
            spot = page.evaluate("""() => { for (let y = 4; y < H; y += 3) for (let x = 4; x < W; x += 3) if (!buttons().some(b => over(b, x, y)) && bodyAt(x, y)) return [x, y]; return null; }""")
            if spot:
                tap(page, *spot)
            if lost or under or not spot or not sum(painted(page)):
                bad.append((pose, quarter, lost, under, spot))
    assert bad == [] and page.errors == []


def test_a_long_brush_stroke_stays_when_a_second_finger_comes(site, context):
    page = open_game(site, context)
    go(page)
    paint_view(page)
    x, y = body_spot(page, 1)
    fingers(page, ("down", 1, x, y), ("move", 1, x + 8, y + 14))
    page.wait_for_timeout(400)
    n = painted(page)
    fingers(page, ("down", 2, x + 60, y))
    assert sum(n) > 0 and painted(page) == n and page.evaluate("!!pinch")


# ---- A hidden player flies around and watches (#1033) ----
BODY = "[me.x, me.y, me.z, me.yaw, me.pose, me.prop, me.pv, me.role]"


@pytest.mark.parametrize("kind", ["maalaus", "esine"])
def test_a_hidden_player_flies_around_while_the_body_stays_and_comes_back(site, context, kind):
    page = open_game(site, context)
    go(page, kind, place="rotko")
    assert "lennä" not in names(page)       # not hidden yet
    push(page, "valmis")                    # the others are not ready: the hiding goes on
    page.evaluate("() => { for (const k of hiders(world)) if (k !== me) k.ready = false; }")
    if page.evaluate("world.phase") == "hide":
        assert "lennä" in names(page)
    hunt(page)
    body, was = page.evaluate(BODY), page.evaluate("[view.yaw, view.pitch]")
    push(page, "lennä")
    assert names(page) == ["ylös", "alas", "takaisin"]
    start = page.evaluate("[fly.x, fly.y, fly.z]")
    # Ahead with the left thumb while the right one looks up: one flies where one looks.
    fingers(page, ("down", 1, 80, 500), ("move", 1, 80, 440), ("down", 2, 250, 300), ("move", 2, 300, 200))
    page.wait_for_timeout(700)
    fingers(page, ("up", 1, 80, 440), ("up", 2, 300, 200))
    now = page.evaluate("[fly.x, fly.y, fly.z]")
    assert sum((a - b) ** 2 for a, b in zip(now, start)) > 1
    x, y = page.evaluate("(b => [b.cx, b.cy])(buttons().find(b => b.id === 'ylös'))")
    fingers(page, ("down", 1, x, y))
    page.wait_for_function("y => fly.y > y + 1", arg=now[1])
    fingers(page, ("up", 1, x, y))
    page.evaluate("view.pitch = -0.7; view.yaw = Math.atan2(fly.x, fly.z)")
    frames(page)
    page.screenshot(path=f"/tmp/kam-fly-{kind}.png")
    # Never under the ground, whatever is below, and never far off the map.
    low = page.evaluate("""() => { held = 'alas'; const bad = []; for (const x of [-30, -8, -4, 0, 4, 8, 30]) for (const z of [-30, -5, 0, 5, 30]) {
      fly.x = x; fly.z = z; for (let i = 0; i < 400; i++) flyStep(1 / 60);
      if (fly.y < groundY(world.map.soil, fly.x, fly.z) + 0.29 || Math.abs(fly.x) > HX + 5 || Math.abs(fly.z) > HZ + 5) bad.push([x, z, fly.y]); } held = null; return bad; }""")
    assert low == []
    assert page.evaluate(BODY) == body
    push(page, "takaisin")
    assert page.evaluate("fly === null && !me.moving")
    assert page.evaluate("[view.yaw, view.pitch]") == was
    assert page.evaluate(BODY) == body
    assert page.errors == []


def test_a_flying_hider_is_found_where_the_body_is_and_becomes_a_seeker(site, context):
    page = open_game(site, context)
    go(page)
    hunt(page)
    push(page, "lennä")
    page.evaluate("() => { const s = world.ks.find(k => k.role === 'etsii'), b = [me.x, me.y + 0.4, me.z], o = [me.x, me.y + 0.4, me.z + 0.6]; s.cool = 0; fly.x = 5; world.solids = world.solids.filter(q => q.kind === 'maa'); shoot(world, s, o, [0, 0, -1]); }")
    page.wait_for_function("me.role === 'etsii' && !fly")
    frames(page)
    assert "takaisin" not in names(page) and "lennä" not in names(page)
    page.wait_for_function("me.freeze === 0", timeout=10000)
    assert "ammu" in names(page) and page.errors == []


def test_a_seeker_never_flies(site, context):
    page = open_game(site, context)
    go(page, role="etsii")
    assert "lennä" not in names(page)
    hunt(page)
    assert names(page) == ["ammu", "hyppy"]


@pytest.mark.parametrize("width,height", [(360, 640), (740, 360)])
def test_the_flying_buttons_fit(site, context, width, height):
    page = open_game(site, context, width, height)
    go(page)
    hunt(page)
    fit = """() => { const b = buttons(), bad = []; b.forEach((p, i) => { if (p.cx - p.r < 0 || p.cy - p.r < 0 || p.cx + p.r > W || p.cy + p.r > H) bad.push(p.id);
      for (const q of b.slice(i + 1)) if (Math.hypot(p.cx - q.cx, p.cy - q.cy) < p.r + q.r) bad.push(p.id + ' ' + q.id); }); return bad; }"""
    assert "lennä" in names(page) and page.evaluate(fit) == []
    page.screenshot(path=f"/tmp/kam-hunt-{width}.png")
    push(page, "lennä")
    assert page.evaluate(fit) == []


# ---- The two faults a film of the game showed (#1040) ----
# How much of me a seeker hides from my own camera: I am magenta, and the magenta is counted in the 3D picture with
# the seeker where it is and with it far away. The other hiders are far away in both. `spots`: where the seeker
# stands from me, or null for the places where the four possible seekers start the round. `prop`: the thing I am in
# Prop hunt, painted magenta too; the map must not have another one. The seeker is turned towards me when `facing`.
COVER = """([place, spots, turns, pitches, prop = null, facing = false]) => {
  if (prop) for (const b of KINDS[prop].parts) b[b.length - 1] = '#ff00ff';
  const c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true }), g = document.getElementById('g'), out = [];
  c.width = 90; c.height = 185;
  const pink = () => { x.drawImage(g, 0, 0, c.width, c.height); const d = x.getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > d[i + 1] * 2.5 + 20 && d[i + 2] > d[i + 1] * 2.5 + 20) n++; return n; };
  const w = newWorld(5, 'maalaus', [0, 1, 2, 3, 4].map(i => ({ id: 'c' + i, name: 'c' + i, cpu: true, fit: '' })), 0, ['c1'], place), k = w.ks[0], e = w.ks[1];
  for (let i = 0; i < 6; i++) fillGroup(k, i, '#ff00ff');
  k.prop = prop;
  for (const p of w.ks) { p.dx = p.x; p.dy = p.y; p.dz = p.z; p.dyaw = p.yaw; p.dpitch = 0; if (p !== k) p.dx += 500; }
  let clock = 1e6;
  for (const [ox, oz] of spots || w.ks.slice(1).map(p => [p.x - k.x, p.z - k.z])) for (let t = 0; t < turns; t++) for (const pitch of pitches) {
    const view = { k, yaw: wrap(k.yaw + t * TAU / turns), pitch, near: false, zoom: { s: 1, x: 0.5, y: 0.5 }, fly: null };
    e.dx = e.x + 500; for (let i = 0; i < 6; i++) G3D.draw(w, view, clock += 1);   // the camera glides out to its place
    const all = pink();
    e.dx = k.x + ox; e.dz = k.z + oz; if (facing) e.dyaw = Math.atan2(ox, oz); G3D.draw(w, view, clock += 1);
    out.push({ at: [ox, oz], turn: t * 360 / turns, pitch, all, gone: 1 - pink() / all });
  }
  return out; }"""


def uncovered(views):
    assert min(v["all"] for v in views) > 40     # I am in the picture every time
    bad = sorted((v for v in views if v["gone"] > 0.1), key=lambda v: -v["gone"])
    assert not bad, f"{len(bad)} of {len(views)}, worst {bad[:3]}"


@pytest.mark.parametrize("place", PLACES)
def test_the_seeker_does_not_cover_me_where_the_round_starts(site, context, place):
    uncovered(open_game(site, context).evaluate(COVER, [place, None, 24, [-0.8, -0.25, 0.1]]))


def test_the_seeker_does_not_cover_me_when_i_walk_past_or_through_it(site, context):
    spots = [[0, 0]] + [[r * a, r * b] for r in (0.2, 0.4, 0.6, 0.8) for a, b in ((1, 0), (0.7, 0.7), (0, 1), (-0.7, 0.7), (-1, 0), (-0.7, -0.7), (0, -1), (0.7, -0.7))]
    uncovered(open_game(site, context).evaluate(COVER, ["koti", spots, 8, [-0.8, -0.25, 0.1]]))


@pytest.mark.parametrize("prop,place", [("kottikarry", "koulu"), ("kanuuna", "koulu"), ("nojatuoli", "kauppa"), ("tynnyri", "koulu")])
def test_a_seeker_facing_me_does_not_cover_the_thing_i_am(site, context, prop, place):
    """Its arms and blaster reach well over half a metre towards me."""
    page = open_game(site, context)
    assert page.evaluate("([p, place]) => !newWorld(5, 'maalaus', [0, 1].map(i => ({ id: 'c' + i, name: 'c' + i, cpu: true, fit: '' })), 0, ['c1'], place).house.props.some(q => q[0] === p)", [prop, place])
    spots = [[r * a, r * b] for r in (0.5, 0.8, 1.2) for a, b in ((1, 0), (0.7, 0.7), (0, 1), (-0.7, 0.7), (-1, 0), (-0.7, -0.7), (0, -1), (0.7, -0.7))]
    uncovered(page.evaluate(COVER, [place, spots, 16, [-0.8, -0.25], prop, True]))


@pytest.mark.parametrize("place", PLACES)
def test_a_seeker_where_the_round_starts_never_vanishes(site, context, place):
    """Whatever the hunt would show of it is changed in the picture while everyone hides too, solid or see-through."""
    views = open_game(site, context).evaluate("""place => {
      const c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true }), g = document.getElementById('g'), out = []; c.width = 90; c.height = 185;
      const shot = () => { x.drawImage(g, 0, 0, 90, 185); return x.getImageData(0, 0, 90, 185).data; };
      const changed = (a, b, by) => { let n = 0; for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > by) n++; return n; };
      const w = newWorld(5, 'maalaus', [0, 1, 2, 3, 4].map(i => ({ id: 'c' + i, name: 'c' + i, cpu: true, fit: '' })), 0, ['c1'], place), k = w.ks[0], e = w.ks[1]; let clock = 1e6;
      for (const p of w.ks) { p.dx = p.x; p.dy = p.y; p.dz = p.z; p.dyaw = p.yaw; p.dpitch = 0; if (p !== k) p.dx += 500; }
      for (const s of w.ks.slice(1)) for (let t = 0; t < 16; t++) for (const pitch of [-0.8, -0.25, 0.1]) {
        const view = { k, yaw: wrap(k.yaw + t * TAU / 16), pitch, near: false, zoom: { s: 1, x: 0.5, y: 0.5 }, fly: null };
        const drawn = (phase, dx) => { w.phase = phase; e.dx = dx; e.dz = s.z; for (let i = 0; i < 6; i++) G3D.draw(w, view, clock += 1); return shot(); };
        const none = drawn('hide', s.x + 500);
        out.push({ turn: t, pitch, hunt: changed(none, drawn('hunt', s.x), 60), hide: changed(none, drawn('hide', s.x), 15) });
      }
      return out; }""", place)
    seen = [v for v in views if v["hunt"] > 100]
    assert len(seen) > 100
    bad = [v for v in seen if v["hide"] < v["hunt"] * 0.5]
    assert not bad, f"{len(bad)} of {len(seen)}, {bad[:4]}"


@pytest.mark.parametrize("width,height", [(360, 640), (360, 740), (740, 360)])
@pytest.mark.parametrize("role,mine,others,title,why,note", [
    ("piilo", 35, [None, None, None], "Hävisit", "Sinut löydettiin ajassa 0:35", "Aika loppui – 3 piiloutujaa jäi löytymättä"),
    ("piilo", 35, [50, 60, None], "Hävisit", "Sinut löydettiin ajassa 0:35", "Aika loppui – 1 piiloutuja jäi löytymättä"),
    ("piilo", 65, [70, 80, 90], "Hävisit", "Sinut löydettiin ajassa 1:05", "Etsijät löysivät kaikki"),
    ("piilo", None, [70, 80, 90], "Voitit!", "Sinua ei löydetty!", "Aika loppui – 1 piiloutuja jäi löytymättä"),
    ("etsii", None, [70, 80, 90, None], "Hävisit", "", "Aika loppui – 1 piiloutuja jäi löytymättä"),
    ("etsii", None, [70, 80, 90, 95], "Voitit!", "", "Etsijät löysivät kaikki"),
])
def test_the_end_says_why_i_won_or_lost(site, context, width, height, role, mine, others, title, why, note):
    page = open_game(site, context, width, height)
    go(page, role=role)
    page.evaluate(QUIET)
    page.evaluate("""([mine, others]) => { const rest = hiders(world).filter(k => k !== me); world.phase = 'hunt'; world.t = 0.05; world.huntAt = 0; world.time = 100;
      const set = (k, at) => { if (at !== null) { found(world, k); k.foundAt = at; } }; set(me, mine); rest.forEach((k, i) => set(k, others[i])); }""", [mine, others])
    page.wait_for_function("mode === 'end'", timeout=6000)
    assert [page.locator(s).inner_text() for s in ("#endTitle", "#endNote")] == [title, note]
    assert page.locator("#endWhy").is_visible() == bool(why) and (page.locator("#endWhy").text_content() == why)
    boxes = [page.locator(s).bounding_box() for s in ("#endTitle", "#endNote", "#endList", "#again", "#toMenu")]
    assert all(b["x"] >= 0 and b["y"] >= 0 and b["x"] + b["width"] <= width and b["y"] + b["height"] <= height for b in boxes)
    if height > width:
        assert all(a["y"] + a["height"] <= b["y"] for a, b in zip(boxes, boxes[1:]))
    assert page.errors == []


# ---- v10 (#1047) ----
# An open world of my own: me hidden at the start of the round's middle, one seeker, nobody else near.
def alone_with_a_seeker(page, kind="maalaus"):
    go(page, kind)
    if kind == "esine":
        assert page.evaluate("become(world, me, 'jakkara')")
    hunt(page)
    page.evaluate("""() => { Object.assign(me, { x: START[0], z: START[1], y: 0, pts: 0 });
      hiders(world).filter(k => k !== me).forEach((k, i) => { k.x = -HX + 1 + i * 0.6; k.z = -HZ + 1; });
      window.eyes = world.ks.find(k => k.first);
      // The seeker d metres from me, looking `off` radians away from me; the points I get in a second of steps.
      window.second = (d, off = 0, set = {}) => { Object.assign(eyes, { x: me.x + Math.sin(openAt) * d, z: me.z + Math.cos(openAt) * d, y: 0, freeze: 0, pitch: 0 }, set); eyes.look = wrap(openAt + off);
        const was = me.pts; world.watchT = 0; world.t = 60; for (let i = 0; i < 60; i++) tickClock(world, STEP); return me.pts - was; };
      window.openAt = wrap(openYaw(world.solids, me.x, me.z) + Math.PI);
      { const h = rayHouse(world.solids, [me.x, EYE, me.z], [Math.sin(openAt), 0, Math.cos(openAt)], 40); if (!h || h.t < 3) throw new Error('no room ' + (h && h.t)); } }""")


@pytest.mark.parametrize("kind", ["maalaus", "esine"])
def test_points_come_while_a_seeker_looks_towards_me_and_faster_the_closer_it_is(site, context, kind):
    page = open_game(site, context)
    alone_with_a_seeker(page, kind)
    near, far = page.evaluate("[second(1.5), second(2.8)]")
    assert near > far > 3
    # It looks the other way, or up at the sky, or stands still as somebody just found.
    assert page.evaluate("[second(2, Math.PI), second(2, 1), second(2, 0, { pitch: 0.9 }), second(2, 0, { freeze: 9 })]") == [0, 0, 0, 0]
    # While I fly around my body still gets them.
    push(page, "lennä")
    assert page.evaluate("[!!fly, second(1.5) > 3]") == [True, True]
    # Found: what I had stays, and no more comes.
    assert page.evaluate("(() => { const had = me.pts; found(world, me); return [had > 0, second(1.5), me.pts === had, resultOf(world).find(r => r.id === 'me').p === Math.round(had)]; })()") == [True, 0, True, True]
    assert page.errors == []


def test_no_points_through_a_wall_too_far_or_before_the_hunt(site, context):
    page = open_game(site, context)
    got = page.evaluate("""() => { const w = newWorld(3, 'maalaus', """ + FIVE + """, 0, ['c0'], 'koti'), s = w.ks[0], h = w.ks[1];
      const run = () => { const was = h.pts; w.watchT = 0; w.t = 60; for (let i = 0; i < 60; i++) tickClock(w, STEP); return h.pts - was; };
      const face = () => { s.look = Math.atan2(-(h.x - s.x), -(h.z - s.z)); s.pitch = 0; };
      w.solids = []; h.x = 0; h.z = 0; h.y = 0; s.x = 0; s.z = 3; s.y = 0; face();
      const out = { hide: run() }; w.phase = 'hunt'; out.open = run();
      addBox(w.solids, 0, 0, 1.5, 6, 2.7, 0.1, '#ffffff', 'wall'); out.wall = run();
      w.solids = []; h.z = -6; s.z = 6; face(); out.far = run(); s.z = 4; face(); out.closer = run();
      // Two seekers looking: both count.
      h.z = 0; s.z = 3; face(); const one = run(), t = w.ks[2]; t.role = 'etsii'; Object.assign(t, { x: 0, z: -3, y: 0, look: Math.PI, pitch: 0 }); out.two = run() / one;
      // The clock stops at the round's end, and so do the points.
      const was = h.pts; w.watchT = 0; w.t = 0.005; tickClock(w, STEP); out.end = [w.phase, h.pts - was <= 0.005 * 2 * PTS * 1.6]; return out; }""")
    assert got["hide"] == got["wall"] == got["far"] == 0
    assert got["open"] > got["closer"] > 0
    assert got["two"] == pytest.approx(2, abs=0.01)
    assert got["end"] == ["over", True]


def test_the_points_run_on_the_screen_with_a_quiet_sound_and_the_end_lists_every_hiders(site, context):
    page = open_game(site, context)
    alone_with_a_seeker(page)
    page.evaluate("""() => { window.heard = []; window.words = []; const s = sfx; window.play0 = s; AiPelitAanet.play = (n, o) => { heard.push([n, o.vol]); return true; };
      const f = cx.fillText.bind(cx); cx.fillText = (t, ...a) => { words.push(t); f(t, ...a); }; second(1.5); me.pts = 40; }""")
    page.wait_for_function("me.pts > 62")
    heard = page.evaluate("heard")
    ticks = [v for n, v in heard if n == "valinta"]
    assert len(ticks) >= 2 and max(ticks) <= 0.15
    words = page.evaluate("words")
    assert "Sinua katsotaan!" in words and len({w for w in words if w.startswith("👁 ")}) > 10
    page.evaluate("() => { eyes.look = wrap(eyes.look + Math.PI); hiders(world).filter(k => k !== me)[0].pts = 77.4; }")
    page.wait_for_function("me.watch === 0")
    page.evaluate("() => { words.length = 0; }")
    frames(page)
    assert "Sinua katsotaan!" not in page.evaluate("words")
    page.evaluate("() => { world.t = 0.01; }")
    page.wait_for_function("mode === 'end'", timeout=6000)
    rows = page.evaluate("result.rows")
    text = page.locator("#endList li").all_inner_texts()
    assert len(text) == 5
    for r, t in zip(rows, text):
        assert ("👁 %d p" % r["p"] in t) == (not r["s"]), t
    assert 77 in [r["p"] for r in rows]
    # The points only show: I won by never being found.
    assert page.evaluate("[result.won, result.rows.filter(r => r.w).length]") == [True, 4]
    assert page.errors == []


def test_the_computers_hiders_get_points_in_a_round_of_their_own(site, context):
    page = open_game(site, context)
    got = page.evaluate("""() => { let all = [];
      for (let seed = 1; seed < 9; seed++) { const w = newWorld(seed, 'maalaus', """ + FIVE + """, seed, null, 'koti'); let n = 0;
        while (w.phase !== 'over' && n++ < 60 * 260) { for (const k of w.ks) { const a = aiStep(w, k, STEP); movePlayer(w, k, a, STEP); if (a.fire) shoot(w, k, eyeOf(k), aimOf(k.look, k.pitch)); } tickClock(w, STEP); }
        all.push(...resultOf(w)); } return all; }""")
    assert all(r["p"] == 0 for r in got if r["s"])
    assert sum(r["p"] > 0 for r in got if not r["s"]) > 16


def test_beside_a_round_thing_a_tap_gives_the_colour_the_screen_shows(site, context):
    """The owner tapped brown floor four times beside a pumpkin and got orange. Every round shape, from the side and
    from above: the pixel under the finger decides."""
    page = open_game(site, context)
    go(page)
    page.evaluate("""() => { world.ks.forEach((k, i) => { if (k !== me) { k.x = -HX + 1 + i * 0.4; k.z = -HZ + 1; } });
      const keep = world.solids.filter(s => s.kind === 'floor'); for (const s of keep) s.pat = '#8a5a2b';
      keep.push({ shape: 'ball', x: 0, y: 0, z: 0, w: 0.8, h: 0.6, d: 0.8, top: 0.6, pat: '#ff8a1e', ox: 0, oy: 0, oz: 0, rot: 0, kind: 'k' },
        { shape: 'cyl', x: 1.2, y: 0, z: 0, w: 0.7, h: 0.5, d: 0.7, top: 0.5, pat: '#2255dd', ox: 0, oy: 0, oz: 0, rot: 0, kind: 'k' });
      world = Object.assign({}, world, { solids: keep, phase: 'hide' });
      Object.assign(me, { x: 0.6, z: 1.6, y: 0, yaw: 0 }); view.yaw = 0; view.pitch = -0.7; }""")
    page.wait_for_timeout(900)
    # Two rows of taps across each thing; what G3D drew is read from its own canvas.
    got = page.evaluate("""() => new Promise(done => requestAnimationFrame(() => { const g = document.getElementById('g'), q = document.createElement('canvas'); q.width = W; q.height = H;
      const w = world, draw = G3D.draw; draw(w, { k: me, yaw: view.yaw, pitch: view.pitch, near: false, zoom, fly }, clock);
      const x2 = q.getContext('2d'); x2.drawImage(g, 0, 0, W, H); const px = x2.getImageData(0, 0, W, H).data, kinds = { '#8a5a2b': 'floor', '#ff8a1e': 'ball', '#2255dd': 'cyl' }, out = { n: 0, bad: [], was: 0, floor: 0, ball: 0, cyl: 0 };
      const hue = (r, g, b) => { const m = Math.max(r, g, b); return b === m ? 'cyl' : r > 1.75 * g || r / (b + 1) > 5 ? (r > 200 ? 'ball' : 'floor') : 'floor'; };
      for (let y = 60; y < H - 60; y += 5) for (let x = 10; x < W - 10; x += 5) {
        const r = G3D.ray(x, y); if (bodyAt(x, y)) continue; const h = rayHouse(w.solids, r.o, r.d, 40); if (!h) continue;
        // An edge pixel is a mix of two colours: only where the neighbours agree.
        const same = [[-3, 0], [3, 0], [0, -3], [0, 3]].every(([a, b]) => { const s = G3D.ray(x + a, y + b); return seenColor(w.solids, s.o, s.d) === seenColor(w.solids, r.o, r.d); }); if (!same) continue;
        const i = (y * W + x) * 4, want = kinds[seenColor(w.solids, r.o, r.d)], drawn = [px[i], px[i + 1], px[i + 2]]; if (!want) continue;
        const boxed = rayHouse(w.solids.map(s => Object.assign({}, s, { shape: 'box' })), r.o, r.d, 40);
        out.n++; out[want]++; if (boxed && kinds[boxed.s.pat] !== want) out.was++;
        const like = Object.keys(kinds).map(c => { const a = rgbOf(c), la = Math.hypot(...a), lb = Math.hypot(...drawn) || 1; return [a.reduce((n, v, j) => n + v * drawn[j], 0) / la / lb, kinds[c]]; }).sort((a, b) => b[0] - a[0])[0][1];
        if (like !== want) out.bad.push([x, y, want, like, drawn]); }
      done(out); }))""")
    assert got["ball"] > 30 and got["cyl"] > 30 and got["floor"] > 300
    assert got["was"] > 20          # the places v9 got wrong are among them
    assert len(got["bad"]) <= got["n"] * 0.005, got["bad"][:8]
    assert page.errors == []


def test_the_pattern_and_the_edges_of_a_round_thing(site, context):
    page = open_game(site, context)
    got = page.evaluate("""() => { const ball = [{ shape: 'ball', x: 0, y: 1, z: 0, w: 2, h: 2, d: 2, top: 3, pat: '#111111' }], cyl = [{ shape: 'cyl', x: 0, y: 0, z: 0, w: 2, h: 1, d: 2, top: 1, pat: '#111111' }];
      const r = (l, o, d) => { const n = Math.hypot(...d), h = rayHouse(l, o, d.map(v => v / n), 40); return h && [+h.t.toFixed(3), h.ax]; };
      return { front: r(ball, [0, 2, 5], [0, 0, -1]), side: r(ball, [5, 2, 0], [-1, 0, 0]), top: r(ball, [0, 9, 0], [0, -1, 0]), corner: r(ball, [0.9, 9, 0.9], [0, -1, 0]), from: r(ball, [0, 2, 0], [0, 0, -1]), away: r(ball, [0, 2, 5], [0, 0, 1]),
        lid: r(cyl, [0.5, 5, 0], [0, -1, 0]), off: r(cyl, [0.9, 5, 0.9], [0, -1, 0]), round: r(cyl, [0, 0.5, 5], [0, 0, -1]), over: r(cyl, [0, 1.2, 5], [0, 0, -1]), past: r(cyl, [0.95, 0.5, 5], [0.01, 0, -1]) }; }""")
    assert got == {"front": [4, 2], "side": [4, 0], "top": [6, 1], "corner": None, "from": None, "away": None,
                   "lid": [4, 1], "off": None, "round": [4, 2], "over": None, "past": got["past"]}


def test_camouflage_is_judged_by_the_colour_that_shows_beside_a_round_thing(site, context):
    page = open_game(site, context)
    got = page.evaluate("""() => { const w = newWorld(3, 'maalaus', """ + FIVE + """, 0, ['c0'], 'koti'), h = w.ks[1]; w.solids = [];
      addBox(w.solids, 0, 0, -1, 8, 3, 0.1, '#3366aa', 'wall'); Object.assign(h, { x: 0, y: 0, z: 0, pose: 0 }); for (let g = 0; g < 6; g++) fillGroup(h, g, '#3366aa');
      const alone = blendFrom(w, h, [0, 1, 3]).blend;
      // A big ball behind me: the empty corner of its box is behind my body, its round side is not.
      w.solids.push({ shape: 'ball', x: 2, y: 0.4, z: -0.55, w: 4, h: 4, d: 0.6, top: 4.4, pat: '#ff8a1e', ox: 0, oy: 0, oz: 0, rot: 0 });
      const now = blendFrom(w, h, [0, 1, 3]).blend; for (const s of w.solids) s.shape = 'box'; return [now - alone, blendFrom(w, h, [0, 1, 3]).blend - alone]; }""")
    assert got[0] == 0 and got[1] < -0.05


@pytest.mark.parametrize("width,height", [(360, 640), (740, 360)])
def test_the_pose_goes_on_and_back(site, context, width, height):
    page = open_game(site, context, width, height)
    go(page)
    page.evaluate("() => { Object.assign(me, { x: START[0], z: START[1], pose: 0 }); }")
    last = page.evaluate("POSES.length - 1")
    for paint in (False, True):
        if paint:
            push(page, "maalaa")
        push(page, "asento"), push(page, "asento")
        assert page.evaluate("me.pose") == 2
        push(page, "asento-")
        assert page.evaluate("me.pose") == 1
        push(page, "asento-")
        assert page.evaluate("me.pose") == 0
        push(page, "asento-")
        assert page.evaluate("me.pose") == last
        push(page, "asento")
        assert page.evaluate("me.pose") == 0
    assert page.errors == []


# The owner played v9: "esim selällään ukko leijuu", and beside a wall or a thing "ei pääse ihan siihen kiinni".
# In metres: how far the lowest point of every body part is from the floor, in every pose.
LOWEST = """() => POSES.map(p => { const o = {}; for (const { bone, from, n } of PARTS) for (let i = from; i < from + n; i++) o[bone] = Math.min(bone in o ? o[bone] : 9, p.pos[i * 3 + 1]); return o; })"""
LEGS, ARMS = ["kneeL", "kneeR"], ["elbL", "elbR"]
ON_FLOOR = [LEGS, LEGS, LEGS, ARMS + ["legL", "legR"], ["hip", "legL", "legR"] + LEGS + ARMS,
            ["hip", "head", "armL", "armR", "legL", "legR"] + LEGS + ARMS, LEGS]


def test_no_pose_floats(site, context):
    page = open_game(site, context)
    poses = page.evaluate(LOWEST)
    assert len(poses) == len(ON_FLOOR)
    for n, (low, parts) in enumerate(zip(poses, ON_FLOOR)):
        assert max(low[p] for p in parts) <= 0.005, (n, low)
        assert min(low.values()) >= (-0.07 if n == 3 else -0.001), (n, low)     # curled up, the toes go into the floor
    assert page.errors == []


# A hider walks up to one thing alone on a floor and tries every pose there: how far its drawn body is from the
# thing, and how deep in it the deepest point is, both in metres.
AGAINST = """([shape, slant]) => { const w = newWorld(1, 'maalaus', [{ id: 'a' }, { id: 'b' }], 0, ['b'], 'koti'), k = byId(w, 'a'), out = [];
  const s = { shape, x: 0, y: 0, z: 0, w: shape === 'box' ? 3 : 1, h: 1.3, d: shape === 'box' ? 0.1 : 1, top: 1.3, pat: '#888888', ox: 0, oy: 0, oz: 0, rot: 0, kind: 'x' };
  w.solids = [s];
  const look = () => { const P = POSES[k.pose].pos, c = Math.cos(k.yaw), n = Math.sin(k.yaw); let gap = 9, deep = 0;
    for (let i = 0; i < P.length; i += 3) { const x = k.x + P[i] * c + P[i + 2] * n, z = k.z - P[i] * n + P[i + 2] * c;
      const far = shape === 'box' ? Math.max(z - s.d / 2, Math.abs(x) - s.w / 2) : Math.hypot(x, z) - s.w / 2; gap = Math.min(gap, far); deep = Math.max(deep, -far); }
    out.push([k.pose, Math.max(0, gap), deep, fits(w, k.x, k.y, k.z, sizeOf(k))]); };
  for (const x of shape === 'box' ? [0] : [0, 0.2, 0.35]) for (let first = 0; first < POSES.length; first++) {
    Object.assign(k, { x: x - slant * 0.7, y: 0, z: 0.9, vy: 0, yaw: 2, pose: 0, from: null });
    for (let i = 0; i < 90; i++) movePlayer(w, k, { mx: slant && i < 14 ? slant : 0, mz: -1 }, STEP);
    look(); takePose(w, k, first); look();
    for (let p = 0; p < POSES.length; p++) { nextPose(w, k); look(); }
  }
  return out; }"""


@pytest.mark.parametrize("slant", [0, 1])
@pytest.mark.parametrize("shape,most", [("box", 0.01), ("cyl", 0.025)])
def test_a_hider_gets_right_up_against_a_wall_and_a_round_thing_in_every_pose(site, context, shape, most, slant):
    page = open_game(site, context)
    seen = page.evaluate(AGAINST, [shape, slant])
    assert {p for p, *_ in seen} == set(range(7))
    for pose, gap, deep, free in seen:
        assert free and gap <= (0.01 if pose in (0, 5) else most), (pose, gap, deep)
        assert deep <= 0.07, (pose, gap, deep)       # a hand or a foot may sink in, and nothing comes out behind a 10 cm wall
    assert page.errors == []


# The whole body stays to be seen and hit: of the trunk and the head nearly everything is outside every solid.
@pytest.mark.parametrize("place", PLACES)
def test_nobody_hides_inside_a_wall_or_gets_stuck_by_one(site, context, place):
    page = open_game(site, context)
    r = page.evaluate("""place => { const w = newWorld(3, 'maalaus', [{ id: 'a' }, { id: 'b' }], 0, ['b'], place), k = byId(w, 'a'), R = rng(11), out = { n: 0, inside: 0, stuck: 0, hidden: 0 };
      const free = []; for (let i = 0; i < GW * GH; i++) { const [x, z] = cellAt(i), y = groundY(w.map.soil, x, z); if (Math.abs(x) < 8.7 && Math.abs(z) < 6.2 && fits(w, x, y, z, STAND)) free.push([x, y, z]); }
      const core = []; for (const { bone, from, n } of PARTS) if (bone === 'hip' || bone === 'head') for (let i = from; i < from + n; i++) core.push(i);
      while (out.n < 250) { const [x, y, z] = free[Math.floor(R() * free.length)], a = R() * TAU; Object.assign(k, { x, y, z, vy: 0, yaw: R() * TAU, pose: 0, from: null });
        for (let i = 0; i < 80; i++) movePlayer(w, k, { mx: Math.sin(a), mz: Math.cos(a) }, STEP);
        for (let p = 0; p < 1 + out.n % 7; p++) nextPose(w, k);
        out.n++; if (!fits(w, k.x, k.y, k.z, sizeOf(k))) out.inside++;
        const P = POSES[k.pose].pos, c = Math.cos(k.yaw), n = Math.sin(k.yaw);
        const sunk = core.filter(i => { const q = [k.x + P[i * 3] * c + P[i * 3 + 2] * n, k.y + P[i * 3 + 1], k.z - P[i * 3] * n + P[i * 3 + 2] * c]; return w.solids.some(s => s.shape === 'box' && q[1] > s.y + 0.01 && q[1] < s.top - 0.01 && Math.abs(q[0] - s.x) < s.w / 2 - 0.01 && Math.abs(q[2] - s.z) < s.d / 2 - 0.01); }).length / core.length;
        out.hidden = Math.max(out.hidden, sunk);
        // Out again: as it is, or after standing up.
        const at = [k.x, k.z]; let far = 0;
        for (let q = 0; q < 16 && far < 0.3; q++) { if (q === 8) takePose(w, k, 0); const was = { x: k.x, y: k.y, z: k.z, yaw: k.yaw }; for (let i = 0; i < 40; i++) movePlayer(w, k, { mx: Math.sin(q * TAU / 8), mz: Math.cos(q * TAU / 8) }, STEP); far = Math.max(far, Math.hypot(k.x - at[0], k.z - at[1])); Object.assign(k, was); }
        if (far < 0.3) out.stuck++; }
      return out; }""", place)
    assert r["inside"] == 0 and r["stuck"] == 0, r
    assert r["hidden"] <= 0.05, r
    assert page.errors == []


# Past a round thing at every offset, then in towards it from beside it, and on along it: whoever walks, no more than
# the edge of its box is ever inside the thing, and its middle never (#1047, the review of v10).
PAST = """([shape, size, who]) => { const w = newWorld(1, 'maalaus', [{ id: 'a' }, { id: 'b' }], 0, ['b'], 'koti'), k = byId(w, who < 0 ? 'b' : 'a'), out = { n: 0, met: 0, deep: 0, mid: 9 };
  w.phase = 'hunt';
  w.solids = [{ shape, x: 0, y: 0, z: 0, w: size, h: 0.6, d: size, top: 0.6, pat: '#888888', ox: 0, oy: 0, oz: 0, rot: 0, kind: 'x' }];
  const go = (mx, mz, n) => { for (let i = 0; i < n; i++) { movePlayer(w, k, { mx, mz, look: 0, pitch: 0 }, STEP); const b = sizeOf(k);
    const deep = size / 2 - Math.hypot(Math.max(0, Math.abs(k.x) - b.w / 2), Math.max(0, Math.abs(k.z) - b.d / 2));
    out.deep = Math.max(out.deep, deep); out.mid = Math.min(out.mid, Math.hypot(k.x, k.z)); if (deep > -0.02) out.met++; } };
  for (let off = -0.8; off <= 0.8; off += 0.02) for (const stop of [0, 0.1, 0.2, 0.3, 0.45]) for (const side of [0, 1]) for (const yaw of [0, Math.PI / 2]) {
    Object.assign(k, { x: side ? off : -1, y: 0, z: side ? -1 : off, vy: 0, yaw, pose: Math.max(0, who), freeze: 0, from: null });
    const v = who < 0 ? RUN : who ? SLOW : WALK, n = m => Math.ceil(m / v / STEP), into = -Math.sign(off);
    if (side) { go(0, 1, n(1 + stop)); go(into, 0, n(0.9)); go(0, -1, n(0.5)); } else { go(1, 0, n(1 + stop)); go(0, into, n(0.9)); go(-1, 0, n(0.5)); }
    out.n++; }
  return out; }"""


@pytest.mark.parametrize("shape,size", [("cyl", 0.46), ("cyl", 1), ("ball", 0.5)])
def test_nobody_walks_into_a_round_thing_from_any_side(site, context, shape, size):
    page = open_game(site, context)
    for who in range(-1, 7):       # the seeker, then a hider in every pose
        r = page.evaluate(PAST, [shape, size, who])
        assert r["n"] > 1500 and r["met"] > 5000, (who, r)
        assert r["deep"] <= 0.07 and r["mid"] >= size / 2, (who, r)
    assert page.errors == []


# The same on the real maps: walks that push at a random round thing and change their way every now and then.
@pytest.mark.parametrize("place", PLACES)
def test_nobody_ends_up_inside_a_round_thing_on_any_map(site, context, place):
    page = open_game(site, context)
    r = page.evaluate("""place => { const out = {}, R = rng(12), w = newWorld(12, 'maalaus', [{ id: 'a' }, { id: 'b' }], 0, ['b'], place); w.phase = 'hunt';
      const round = w.solids.filter(s => s.shape !== 'box' && s.y < groundY(w.map.soil, s.x, s.z) + 0.8);
      for (let who = -1; who < 7; who++) { const k = byId(w, who < 0 ? 'b' : 'a'), o = out[who] = { n: 0, deep: 0, mid: 0 };
        for (let t = 0; t < 200; t++) { const s = round[Math.floor(R() * round.length)], a = R() * TAU;
          Object.assign(k, { x: s.x + Math.cos(a) * 1.1, z: s.z + Math.sin(a) * 1.1, vy: 0, yaw: R() * TAU, pose: Math.max(0, who), freeze: 0, from: null }); if (k.pose) k.yaw = snapYaw(k.yaw);
          k.y = groundY(w.map.soil, k.x, k.z); if (!fits(w, k.x, k.y, k.z, sizeOf(k)) || Math.abs(k.x) > 8.7 || Math.abs(k.z) > 6.2) continue;
          o.n++; let tx = 0, tz = 0;
          for (let i = 0; i < 150; i++) {
            if (i % 25 === 0) { tx = s.x + (R() - 0.5) * s.w * 1.6 - k.x; tz = s.z + (R() - 0.5) * s.w * 1.6 - k.z; if (R() < 0.4) { if (Math.abs(tx) > Math.abs(tz)) tz = 0; else tx = 0; } const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l; }
            movePlayer(w, k, { mx: tx, mz: tz, look: 0, pitch: 0 }, STEP); const b = sizeOf(k);
            for (const q of round) { if (q.top <= k.y + STEP_UP || q.y >= k.y + b.h) continue;
              o.deep = Math.max(o.deep, q.w / 2 - Math.hypot(Math.max(0, Math.abs(k.x - q.x) - b.w / 2), Math.max(0, Math.abs(k.z - q.z) - b.d / 2))); if (Math.hypot(k.x - q.x, k.z - q.z) < q.w / 2) o.mid++; } } } }
      return out; }""", place)
    for who, o in r.items():
        assert o["n"] > 60 and o["deep"] <= 0.07 and o["mid"] == 0, (who, o)
    assert page.errors == []


# The owner played v10: "Seinän sisään pääsee nyt aika syvälle kun kävelee päin tuota estettä joka on seinän vieressä".
# A round thing stands 0-0.5 m from a wall; every walker pushes at it from every side with a thumb that wavers. The farm's bucket
# is 0.16 m from its hedge: there v10 let one right through.
WEDGE = """([shape, size, who]) => { const w = newWorld(1, 'maalaus', [{ id: 'a' }, { id: 'b' }], 0, ['b'], 'koti'), k = byId(w, who < 0 ? 'b' : 'a'), out = { n: 0, met: 0, deep: 0, through: 0 }, R = rng(5);
  w.phase = 'hunt';
  const solid = o => ({ y: 0, ox: 0, oy: 0, oz: 0, rot: 0, pat: '#888888', kind: 'x', ...o });
  for (const gap of [0, 0.08, 0.12, 0.16, 0.32, 0.5]) for (const flip of [0, 1]) {
    const wall = solid({ shape: 'box', x: 0, z: 0, w: flip ? 0.1 : 60, d: flip ? 60 : 0.1, h: 2.6, top: 2.6 }), at = 0.05 + gap + size / 2;
    w.solids = [wall, solid({ shape, x: flip ? at : 0, z: flip ? 0 : at, w: size, d: size, h: 1, top: 1 })];
    for (let t = 0; t < 60; t++) {
      const along = (R() - 0.5) * 3, off = 0.45 + R();
      Object.assign(k, { x: flip ? off : along, z: flip ? along : off, y: 0, vy: 0, yaw: snapYaw(R() * TAU), pose: Math.max(0, who), freeze: 0, from: null });
      if (!fits(w, k.x, k.y, k.z, sizeOf(k))) continue;
      out.n++; let a = 0, base = 0;
      for (let i = 0; i < 240; i++) {
        if (i % 80 === 0) base = Math.atan2(w.solids[1].z - k.z, w.solids[1].x - k.x) + (R() - 0.5) * 1.6;
        if (i % 12 === 0) a = base + (R() - 0.5) * 1.5;
        movePlayer(w, k, { mx: Math.cos(a), mz: Math.sin(a), look: 0, pitch: 0 }, STEP);
        const b = sizeOf(k), deep = 0.05 + (flip ? b.w : b.d) / 2 - (flip ? k.x : k.z);
        if (deep > -0.02) out.met++; if (deep > 0.1) out.through++; out.deep = Math.max(out.deep, deep); } } }
  return out; }"""


@pytest.mark.parametrize("shape,size", [("cyl", 0.38), ("cyl", 1), ("ball", 0.5)])
def test_a_round_thing_beside_a_wall_pushes_nobody_into_the_wall(site, context, shape, size):
    page = open_game(site, context)
    for who in range(-1, 7):       # the seeker, then a hider in every pose
        r = page.evaluate(WEDGE, [shape, size, who])
        assert r["n"] > 200 and r["met"] > 300, (who, r)
        assert r["deep"] <= 0.01 and r["through"] == 0, (who, r)
    assert page.errors == []
