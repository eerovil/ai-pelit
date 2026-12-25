"""Myrskysaari v6 (eerovil/eeron-omat-taskit#534): blasters to pick up, a higher jump, hills and
ledges. The owner asked for all three; the numbers are ours."""
import pytest

from test_myrskysaari_v11 import FACE, SIX, open_game, go
from test_myrskysaari_v11_rooms import QUIET, face, his, phones, rec, room  # noqa: F401

# A fresh world in play, everyone but the first two out of the way.
WORLD = """const w = newWorld(""" + SIX + """, 3); w.ph = 'play'; w.ps.forEach(k => { k.chute = false; }); w.rt = 1; const [a, b] = w.ps;
  w.ps.slice(2).forEach(k => knockOut(w, k, 0, 6)); w.items.forEach(o => { o.taken = true; });
  const put = (k, x, z) => { k.x = k.dx = x; k.z = k.dz = z; k.y = k.dy = topAt(x, z); k.vx = k.vy = k.vz = 0; k.ground = true; k.chute = false; };
"""


def test_running_into_a_blaster_swaps_it_at_once_and_shows_its_name(site, context):
    page = open_game(site, context)
    go(page)
    page.evaluate(FACE)
    page.evaluate("() => { me.yaw = 2; me.mag = 3; world.items.forEach(o => { o.taken = true; }); Object.assign(world.items[0], { x: 0, z: 22, y: 0, g: 2, at: 0, taken: false }); }")
    page.wait_for_timeout(200)
    assert page.evaluate("[me.wpn, world.items[0].taken]") == [0, False], "not from two metres away"
    # Run there: the way is -z.
    page.evaluate("() => { me.yaw = 0; me.pitch = 0.6; stick = { id: 9, x0: 0, y0: 100, x: 0, y: 50 }; }")
    page.wait_for_function("me.wpn === 2 && world.items[0].taken && gotT > 0")
    assert page.evaluate("me.gn") == 1
    assert page.errors == []


def test_each_kind_fires_its_own_magazine_and_then_the_ordinary_one_is_back(site, context):
    page = open_game(site, context)
    r = page.evaluate("() => [1, 2, 3].map(g => { " + WORLD + """
      put(a, 0, 24); put(b, 0, 16); b.hp = 1e6; equip(a, g);
      let hits = 0, shots = 0, t = 0, gap = 0, last = 0;
      while (a.wpn && t < 20) { const s = a.shots; blaster(w, a, b, 0, STEP, () => 0.5); t += STEP; if (a.shots > s) { shots++; gap = t - last; last = t; }
        stepBalls(w, STEP, (q, o) => { hits += 1; hurt(w, o, WPN[q.g].dmg, a); }); }
      const empty = [a.wpn, a.mag, a.reload > 0];
      for (let i = 0; i < 120; i++) { blaster(w, a, null, 0, STEP); stepBalls(w, STEP, () => hits++); }
      return { shots, hits, gap, empty, after: [a.wpn, a.mag, a.reload], lost: 1e6 - b.hp }; })""")
    fast, fan, big = r
    assert [x["shots"] for x in r] == [40, 18, 9]
    assert all(x["empty"] == [0, 0, True] and x["after"] == [0, 14, 0] for x in r)
    assert fast["gap"] < 0.17 / 1.8 and big["gap"] > 0.5
    assert fan["hits"] > 2 * fan["shots"], "the fan hits with more than one ball"
    assert big["lost"] / big["shots"] > 3 * fast["lost"] / fast["shots"]


def test_every_picked_up_blaster_beats_the_ordinary_one_at_fighting_distances(site, context):
    page = open_game(site, context)
    r = page.evaluate("() => [4, 9, 15].map(d => [0, 1, 2, 3].map(g => { " + WORLD + """
      put(a, 0, 24); put(b, 0, 24 - d); b.hp = 1e6; if (g) equip(a, g); const m = a.mag;
      let t = 0; while (a.shots < m) { blaster(w, a, b, 0, STEP, () => 0.5); stepBalls(w, STEP, (q, o) => hurt(w, o, WPN[q.g].dmg, a)); t += STEP; }
      for (let i = 0; i < 60; i++) stepBalls(w, STEP, (q, o) => hurt(w, o, WPN[q.g].dmg, a));
      return (1e6 - b.hp) / t; }))""")
    assert all(x > 1.2 * at[0] for at in r for x in at[1:]), r


def test_the_ball_in_the_air_keeps_its_kind_and_a_new_blaster_replaces_the_old(site, context):
    page = open_game(site, context)
    assert page.evaluate("() => { " + WORLD + """
      put(a, 0, 24); put(b, 0, 14.5); equip(a, 3); blaster(w, a, b, 0, STEP, () => 0.5); equip(a, 1);
      for (let i = 0; i < 60; i++) stepBalls(w, STEP, (q, o) => hurt(w, o, WPN[q.g].dmg, a));
      // Half used and nobody in sight: a picked-up one never fills itself.
      a.mag = 5; for (let i = 0; i < 300; i++) blaster(w, a, null, 0, STEP);
      return [100 - b.hp, a.wpn, a.mag, a.reload]; }""") == [34, 1, 5, 0]


def test_two_at_one_blaster_and_only_one_gets_it(site, context):
    page = open_game(site, context)
    assert page.evaluate("() => { " + WORLD + """
      put(a, 0, 24); put(b, 0.4, 24); Object.assign(w.items[1], { x: 0.2, z: 24, y: 0, g: 3, at: 0, taken: false });
      let n = 0; takeItems(w, () => n++); takeItems(w, () => n++);
      // One that has not come yet, and one up on a ledge above: nobody gets them.
      Object.assign(w.items[2], { x: 0, z: 24, y: 0, at: 40, taken: false }); Object.assign(w.items[3], { x: 0, z: 24, y: 2, at: 0, taken: false });
      takeItems(w, () => n++);
      return [n, a.wpn, b.wpn, a.gn, b.gn]; }""") == [1, 3, 0, 1, 0]


def test_the_computer_fetches_a_blaster_and_uses_it(site, context):
    page = open_game(site, context)
    page.evaluate("() => { requestAnimationFrame = () => 0; }")
    r = page.evaluate("() => { let took = 0, rounds = 12, fired = 0; for (let seed = 1; seed <= rounds; seed++) { const w = newWorld(" + SIX + """, seed * 41);
      const br = w.ps.map((k, i) => cpuBrain(1, seed * 7 + i));
      while (w.ph !== 'over' && w.rt < 200) { w.ps.forEach((k, i) => { if (!k.out) driveCpuIn(w, k, br[i]); }); stepWorld(w, STEP, w.ps);
        if (w.ph !== 'play') continue; takeItems(w, () => took++); stepBalls(w, STEP, (b, o) => { if (b.g) fired++; hurt(w, o, WPN[b.g].dmg, byId(w, b.by)); }); stormHurt(w, STEP); w.fx.length = 0; } }
      return [took / rounds, fired]; }""")
    assert r[0] > 1 and r[1] > 0, r


def test_the_jump_reaches_a_ledge_and_a_container_from_the_ground(site, context):
    page = open_game(site, context)
    r = page.evaluate("() => { " + WORLD + """
      const leap = (x, z, ix, iz) => { put(a, x, z); let top = 0; a.ix = ix; a.iz = iz; a.jump = true; const y0 = a.y;
        for (let i = 0; i < 90; i++) { move(a, STEP); a.jump = false; top = Math.max(top, a.y - y0); if (a.ground && a.y > y0 + 1) a.ix = a.iz = a.vx = a.vz = 0; } return [top, a.y]; };
      return { flat: leap(0, 24, 0, 0), ledge: leap(-12, -0.2, 0, -1), upper: (put(a, -13, -3.5), leap(-13, -3.5, -1, 0)), box: leap(-2.6, 4.6, 0, -1), walk: (put(a, -12, 0), a.ix = 0, a.iz = -1, Array.from({ length: 60 }, () => move(a, STEP)), a.y) }; }""")
    assert 2.2 < r["flat"][0] < 2.6 and r["flat"][1] == 0
    assert r["ledge"][1] == 2 and r["upper"][1] == pytest.approx(3.9) and r["box"][1] == 2.4
    assert r["walk"] == 0, "a ledge is not walked up"


def test_every_hill_is_run_up_and_down_on_the_ground(site, context):
    page = open_game(site, context)
    r = page.evaluate("() => { " + WORLD + """
      return HILLS.map(h => Array.from({ length: 24 }, (_, q) => { const t = q / 24 * TAU, X = Math.sin(t), Z = Math.cos(t);
        // Only the ways with no box or pad on them: off a box one falls, a pad throws.
        for (let d = h.top; d < h.top + 9; d += 0.2) if (!roomAt(h.x + X * d, h.z + Z * d, 0.5) || PADS.some(p => Math.hypot(h.x + X * d - p[0], h.z + Z * d - p[1]) < PAD_R + 0.3)) return null;
        put(a, h.x + X * h.top, h.z + Z * h.top); let off = 0, high = a.y;
        const run = s => { a.ix = X * s; a.iz = Z * s; for (let i = 0; i < 90; i++) { move(a, STEP); if (!a.ground) off++; } };
        const g = () => a.y - groundAt(a.x, a.z);
        run(1); const low = a.y; if (g() < -1e-9) off = 1e9; run(-1); return [off, a.y - low, g()]; }).filter(x => x)); }""")
    assert all(x[0] == 0 and x[2] > -1e-9 for hill in r for x in hill), "never in the air on a slope, never under it"
    assert all(sum(x[1] > 1.5 for x in hill) >= 3 for hill in r), r


def test_a_hill_hides_and_from_its_top_the_sight_is_open(site, context):
    page = open_game(site, context)
    r = page.evaluate("() => { " + WORLD + """
      const see = (ax, az, bx, bz) => { put(a, ax, az); put(b, bx, bz);
        a.mag = 14; a.fireT = a.reload = 0; const shot = !!blaster(w, a, b, 0, STEP, () => 0.5); w.balls.length = 0; return [!!openSpot([a.x, a.y + 1.5, a.z], b), shot]; };
      const ball = (x, z, dx) => { put(b, 16, 25); w.balls.push({ by: a.id, col: 0, g: 0, x, y: 1.2, z, d: [dx, 0, 1], t: 0, real: true }); let n = 0; w.fx.length = 0; for (let i = 0; i < 60; i++) stepBalls(w, STEP, () => n++); return [n, w.fx.length]; };
      // Across the big hill, 5 m high; then both on its top; the camera never under the ground.
      let under = 0;
      for (const h of HILLS) for (let i = 0; i < 48; i++) for (const p of [-0.8, 0, 0.7]) { const t = i / 48 * TAU; for (const q of [0.3, 0.6, 0.9]) { put(a, h.x + Math.sin(t) * h.foot * q, h.z + Math.cos(t) * h.foot * q); const v = camOf(a, i * 1.7, p); if (v.eye[1] < groundAt(v.eye[0], v.eye[2])) under++; } }
      return [see(16, 5, 16, 25), see(14.5, 14, 14.5, 16.4), ball(16, 5, 0), under]; }""")
    assert r == [[False, False], [True, True], [0, 1], 0]


def test_a_runner_going_up_or_down_a_hill_is_hit(site, context):
    page = open_game(site, context)
    r = page.evaluate("() => [1, -1].map(way => [0, 3].map(g => { " + WORLD + """
      let hits = 0, n = 0;
      for (const h of HILLS) for (let q = 0; q < 24; q++) for (const D of [8, 12, 15]) {
        const t = q / 24 * TAU, X = Math.sin(t), Z = Math.cos(t), mid = (h.top + h.foot) / 2, ax = h.x + X * (mid + D), az = h.z + Z * (mid + D);
        if (Math.hypot(ax, az) > ISLE_R - 1 || !roomAt(ax, az, 0.5)) continue;
        let free = true; for (let d = h.top; d < h.foot; d += 0.2) if (!roomAt(h.x + X * d, h.z + Z * d, 0.5)) free = false;
        if (!free) continue;
        put(a, ax, az); put(b, h.x + X * mid, h.z + Z * mid); b.ix = X * way; b.iz = Z * way; b.vx = b.ix * RUN; b.vz = b.iz * RUN;
        a.wpn = 0; a.mag = 14; a.fireT = a.reload = 0; if (g) equip(a, g);
        if (!blaster(w, a, b, 0, STEP, () => 0.5)) continue;
        n++; let hit = 0; for (let i = 0; i < 60; i++) { move(b, STEP); stepBalls(w, STEP, () => { hit = 1; }); } hits += hit; w.balls.length = 0; }
      return [hits / n, n]; }))""")
    assert all(rate > 0.8 and n >= 10 for way in r for rate, n in way), r


def test_starts_solids_and_blasters_stand_on_something_and_are_the_same_for_a_seed(site, context):
    page = open_game(site, context)
    r = page.evaluate("""() => { let bad = 0, high = 0;
      for (const s of MAP) for (const i of [-1, 1]) for (const j of [-1, 1]) if (groundAt(s.x + i * s.w / 2, s.z + j * s.d / 2) < s.y - 1e-9) bad++;
      for (let seed = 1; seed < 150; seed++) { const w = newWorld(""" + SIX + """, seed), v = newWorld(""" + SIX + """, seed);
        if (JSON.stringify(w.items) !== JSON.stringify(v.items) || w.items.length !== 13 || w.items.filter(o => !o.at).length !== 11) bad++;
        for (const k of w.ps) if (k.y !== SKY || !k.chute || k.ground) bad++;
        for (const o of w.items) if (o.y === groundAt(o.x, o.z) && !roomAt(o.x, o.z, BODY_R)) bad++;
        w.items.forEach((o, i) => { if (Math.abs(o.y - topAt(o.x, o.z)) > 1e-9 || Math.hypot(o.x, o.z) > ISLE_R - 1) bad++; if (o.y > 1.5) high++;
          if (o.at) { const c = w.circles[LATE[i - 11][1]]; if (Math.hypot(o.x - c.x, o.z - c.z) > c.r || !roomAt(o.x, o.z, 0.5)) bad++; }
        }); }
      return [bad, high / 149]; }""")
    assert r[0] == 0 and r[1] > 3, r


def give(host, guest, g):
    host.evaluate("([g]) => { const k = " + his(guest) + "; world.items.forEach(o => { o.taken = true; }); Object.assign(world.items[0], { x: k.x, z: k.z, y: k.y, g, at: 0, taken: false }); }", [g])


def test_a_guest_gets_a_blaster_once_and_everyone_sees_it_gone(phones):  # noqa: F811
    host, guest, other = room(phones, 3)
    host.evaluate(QUIET)
    face(host, guest)
    host.evaluate("() => { world.ps.forEach(k => { k.hp = 1e5; }); }")
    # An old spot of the guest's, said again after the pick-up, changes nothing.
    host.evaluate("() => { const h = hostSpot; window.old = null; hostSpot = (m, f) => { if (!old && f === " + his(guest) + ".id) old = [m, f]; h(m, f); }; }")
    host.wait_for_function("old !== null")
    give(host, guest, 3)
    guest.wait_for_function("me.wpn === 3 && me.mag === 9 && me.gn === 1")
    for p in (guest, other):
        p.wait_for_function("world.items.every(o => o.taken)")
    other.wait_for_function(f"{his(guest)}.wpn === 3")
    host.evaluate("() => hostSpot(old[0], old[1])")
    assert host.evaluate(f"[{his(guest)}.wpn, {his(guest)}.gn]") == [3, 1]
    # Its balls take a big one's health, to the last one, and then the ordinary blaster is back.
    host.evaluate("() => { me.hp = 1e5; }")
    guest.evaluate("() => { me.yaw = 0; me.mag = 2; }")
    guest.wait_for_function("me.wpn === 0")
    guest.evaluate("() => { me.yaw = 2; }")
    guest.wait_for_function("net.hits.length === 0 && !world.balls.some(b => b.real)")
    host.wait_for_function(f"{his(guest)}.wpn === 0")
    n = guest.evaluate("net.hitN")
    assert n >= 1 and host.evaluate("1e5 - me.hp") >= 34 * min(n, 2)
    for p in (host, guest, other):
        assert p.errors == []


def test_the_last_ball_of_a_blaster_looks_right_to_the_others(phones):  # noqa: F811
    host, guest = room(phones)
    host.evaluate(QUIET)
    r = guest.evaluate("""([id]) => { const k = byId(world, id), say = o => { const a = { id, n: k.name, c: k.col, w: 0, o: '', p: [k.x, k.y, k.z, 0, 0, 0, 0, 0], ko: 0, hp: 100, by: '', own: k.own, s: 0, ep: 0, ack: ['', 0], m: 1, rl: 0, j: 0, d: [0, 0, 1], out: null, ...o };
        world.balls.length = 0; world.ph = 'play'; guestState({ round: net.round, seq: net.lastSeq + 1, seed: world.seed, rt: world.rt, ph: 'play', it: 0, ps: [a] }); return world.balls.map(b => b.g); };
      const n = k.gn, s = k.shots; k.wpn = 3;
      return [say({ g: 0, gn: n, sh: s + 1 }), say({ g: 2, gn: n + 1, sh: s + 2 }), k.wpn]; }""", [host.evaluate("AiPelitRooms.me")])
    assert r == [[3], [2, 2, 2], 2]


def test_a_reload_keeps_the_picked_up_blaster_and_its_balls(phones):  # noqa: F811
    host, guest = room(phones)
    face(host, guest)
    give(host, guest, 1)
    guest.wait_for_function("me.wpn === 1")
    guest.evaluate("() => { me.mag = 17; }")
    host.wait_for_function(f"{his(guest)}.mag === 17")
    guest.reload()
    guest.wait_for_function("mode === 'netplay' && me && net.h >= 0", timeout=20000)
    assert guest.evaluate("[me.wpn, me.mag, me.gn]") == [1, 17, 1]
    assert host.errors == []


def test_hits_from_a_blaster_nobody_picked_up_or_past_its_balls_do_nothing(phones):  # noqa: F811
    host, guest = room(phones)
    face(host, guest)
    r = host.evaluate("""([g]) => { const k = byId(world, g), rec = net.recs.get(g); me.hp = 1e5; let n = 1e6;
      const p = [k.x, k.y, k.z, 0, 0, 0, 0, 0], say = (hits, o) => hostSpot(Object.assign({ t: 'p', h: k.own, pid: rec.pid, s: 1e9 + n, p, sh: 0, d: [0, 0, 1], hits: hits.map(q => [++n, me.id, q]) }, o), g);
      say([1, 2, 3, 99, 'x', -1]); const none = 1e5 - me.hp;
      say([], { g: 3, gn: 0, m: 9 }); const claimed = k.wpn;
      rec.pow[3] = 9; say(Array(50).fill(3)); return [none, claimed, 1e5 - me.hp]; }""", [guest.evaluate("AiPelitRooms.me")])
    assert r == [0, 0, 9 * 34]
    assert host.errors == []


@pytest.mark.parametrize("size", [(360, 640), (740, 360)])
def test_the_blasters_name_and_balls_fit_beside_the_jump_button(site, context, size):
    page = open_game(site, context, *size)
    go(page)
    page.evaluate(FACE)
    page.evaluate("() => { me.yaw = 2; equip(me, 1); gotT = 2; }")
    page.wait_for_timeout(200)
    b = page.evaluate("jumpBtn()")
    assert size[0] / 2 + (90 if size[0] > size[1] else 75) <= b["x"] - b["r"] + 12
    assert page.evaluate("me.wpn") == 1 and page.errors == []
