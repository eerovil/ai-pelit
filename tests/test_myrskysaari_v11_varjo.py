"""Myrskysaari v6 (eerovil/eeron-omat-taskit#534): the start by parachute, the bounce pads and the
bigger island."""
import pytest

from test_myrskysaari_v11 import SIM, SIX, TOUCH, go, open_game
from test_myrskysaari_v11_aseet import WORLD
from test_myrskysaari_v11_rooms import QUIET, his, phones, rec, room  # noqa: F401

EIGHT = SIX.replace("5]", "5, 6, 7]")


def test_everyone_hangs_still_until_the_round_starts_and_one_steers_and_dives(site, context):
    page = open_game(site, context)
    page.tap("#go")
    at = page.evaluate("[world.ph, world.ps.map(k => [k.x, k.y, k.z])]")
    page.wait_for_function("world.rt > -0.7")
    now = page.evaluate("[world.ph, world.ps.map(k => [k.x, k.y, k.z])]")
    assert at == now and at[0] == "count" and all(p[1] == 36 for p in at[1])
    page.wait_for_function("world.ph === 'play'")
    page.evaluate("() => { brains = brains.map(() => null); me.yaw = 0; }")
    z = page.evaluate("me.z")
    page.evaluate(TOUCH, ["pointerdown", 1, 80, 500])
    page.evaluate(TOUCH, ["pointermove", 1, 80, 440])
    page.wait_for_function(f"me.z < {z} - 4 && me.chute && me.vy > -6")
    x, y = page.evaluate("[jumpBtn().x, jumpBtn().y]")
    page.evaluate(TOUCH, ["pointerdown", 2, x, y])
    page.wait_for_function("me.vy < -12")
    page.evaluate(TOUCH, ["pointerup", 2, x, y])
    page.wait_for_function("!me.chute && me.ground", timeout=9000)
    # Down: the same stick now runs, at once.
    page.wait_for_function("Math.hypot(me.vx, me.vz) > 4 && Math.hypot(me.vx, me.vz) < 9")
    assert page.errors == []


def test_a_glide_goes_right_across_the_island_and_ends_on_ground_hill_or_box(site, context):
    page = open_game(site, context)
    r = page.evaluate("() => { " + WORLD + """
      const drop = (x, z, ix, iz, jump) => { Object.assign(a, { x, z, y: SKY, vx: 0, vy: 0, vz: 0, chute: true, ground: false, ix, iz, jump });
        let n = 0; while (a.chute && n < 2000) { move(a, STEP); n++; } a.ix = a.iz = 0; a.jump = false; return n * STEP; };
      const t = drop(0, 24, 0, 0, false), dive = drop(0, 24, 0, 0, true);
      let far = 1e9; for (let q = 0; q < 16; q++) { const c = Math.cos(q / 16 * TAU), s = Math.sin(q / 16 * TAU); drop(-c * RING, -s * RING, c, s, false); far = Math.min(far, a.x * c + a.z * s); }
      const on = [...HILLS.map(h => [h.x, h.z]), ...MAP.filter(s => s.top > 2 && s.w > 2 && s.d > 2).map(s => [s.x, s.z])]
        .map(([x, z]) => { drop(x, z, 0, 0, false); const y = a.y; move(a, STEP); return a.ground && !a.chute && y >= topAt(x, z) - 1e-6 && y < topAt(x, z) + 2 && Math.abs(a.y - y) < 1e-6; });
      return [t, dive, far, on.length, on.every(Boolean)]; }""")
    assert 6 < r[0] < 7 and r[1] < 3
    assert r[2] > 30, "right across the island and far past the middle, even when a hill ends the glide"
    assert r[3] > 8 and r[4]


def test_nobody_in_a_parachute_shoots_or_is_shot(site, context):
    page = open_game(site, context)
    r = page.evaluate("() => { " + WORLD + """
      put(a, 0, 24); put(b, 0.6, 16); a.yaw = a.dyaw = 0;
      const see = () => { const v = camOf(a, 0, -0.06); return !!inSight(w, a, v.eye, v.f); };
      const ball = () => { let n = 0; w.balls = [{ by: a.id, col: 0, x: 0.6, y: 1, z: 18, d: [0, 0, -1], t: 0, real: true, g: 0 }]; for (let i = 0; i < 30; i++) stepBalls(w, STEP, () => n++); return n; };
      const fire = () => { a.fireT = 0; const s = a.shots; blaster(w, a, b, 0, STEP, () => 0.5); return a.shots - s; };
      const open = [see(), ball(), fire()];
      b.chute = true; const his = [see(), ball(), hurt(w, b, DMG, a), b.hp];
      b.chute = false; a.chute = true; const mine = [fire(), hurt(w, b, DMG, a), b.hp];
      return [open, his, mine]; }""")
    assert r == [[True, 1, 1], [False, 0, False, 100], [0, False, 100]]


def test_the_computers_players_spread_out_and_land(site, context):
    page = open_game(site, context)
    r = page.evaluate("""() => Array.from({ length: 20 }, (_, s) => {
      const w = newWorld(""" + EIGHT + """, s + 1), br = w.ps.map((k, i) => cpuBrain(1, s * 9 + i)), at = [];
      while (w.rt < 12 && at.filter(Boolean).length < 8) { w.ps.forEach((k, i) => driveCpuIn(w, k, br[i])); stepWorld(w, STEP, w.ps); w.ps.forEach((k, i) => { if (!k.chute && !at[i]) at[i] = [w.rt, k.x, k.z]; }); }
      const near = at.map((p, i) => Math.min(...at.filter((_, j) => j !== i).map(q => Math.hypot(p[1] - q[1], p[2] - q[2]))));
      return [at.filter(Boolean).length, Math.max(...at.map(p => p[0])), near.reduce((n, d) => n + d, 0) / 8, Math.max(...at.map(p => Math.hypot(p[1], p[2])))]; })""")
    assert all(x[0] == 8 and x[1] < 9 for x in r), r
    assert sum(x[2] for x in r) / 20 > 8, "not all in one heap"
    assert max(x[3] for x in r) > 30, "out on the new shores too"


@pytest.mark.parametrize("level", [0, 2])
def test_a_round_of_eight_ends_with_the_storm_at_the_latest(site, context, level):
    page = open_game(site, context)
    for seed in (3, 11, 29):
        for idle in (True, False):
            r = page.evaluate(SIM.replace(SIX, EIGHT), [level, seed, idle])
            assert r["win"] and r["places"] == [1, 2, 3, 4, 5, 6, 7, 8] and 15 < r["rt"] < 125, r


def test_the_computer_lets_one_look_round_after_landing(site, context):
    page = open_game(site, context)
    r = page.evaluate("""() => { const out = [];
      for (let s = 1; s <= 24; s++) {
        const w = newWorld(""" + EIGHT + """, s), br = w.ps.map((k, i) => i ? cpuBrain(0, s * 7 + i) : null); let early = false;
        while (!w.ps[0].out && w.ph !== 'over') {
          w.ps.forEach((k, i) => { if (br[i] && !k.out) driveCpuIn(w, k, br[i]); }); stepWorld(w, STEP, w.ps);
          if (w.ph !== 'play') continue;
          if (w.rt < CALM && w.ps.some(k => k.shots)) early = true;
          stepBalls(w, STEP, (b, o) => hurt(w, o, DMG, byId(w, b.by))); stormHurt(w, STEP); w.fx.length = 0;
        }
        out.push([w.rt, early]); }
      return out; }""")
    assert not any(e for _, e in r)
    # One who does nothing at all, before the first win: usually well past the first storm.
    t = sorted(x for x, _ in r)
    assert t[0] > 15 and t[len(t) // 2] > 30, t
    # Hit first, it answers at once.
    assert page.evaluate("() => { " + WORLD + """
      put(a, 0, 24); put(b, 0.6, 16); const br = cpuBrain(2, 5); w.rt = 8; a.hp = b.hp = 1e5; hurt(w, b, DMG, a);
      for (let i = 0; i < 240; i++) { w.rt = 8; blaster(w, b, cpuThink(w, b, br, STEP), 0, STEP, br.r); move(b, STEP); } return b.shots > 0; }""")


def test_a_pad_throws_up_and_the_highest_hill_is_near_from_one(site, context):
    page = open_game(site, context)
    r = page.evaluate("() => { " + WORLD + """
      const up = PADS.map(([x, z]) => { put(a, x, z); a.ix = a.iz = 0; let top = 0; for (let i = 0; i < 60; i++) { move(a, STEP); top = Math.max(top, a.y); } return top - topAt(x, z); });
      // It throws once for each landing, and the stick steers in the air.
      put(a, 5, 8); a.thrown = 0; a.ix = 1; for (let i = 0; i < 60; i++) move(a, STEP); const side = a.x - 5, thrown = a.thrown;
      const h = HILLS.reduce((m, o) => o.h > m.h ? o : m), p = PADS.reduce((m, o) => Math.hypot(o[0] - h.x, o[1] - h.z) < Math.hypot(m[0] - h.x, m[1] - h.z) ? o : m);
      put(a, p[0], p[1]); let t = 0; while (a.y < h.h - 0.01 || !a.ground) { const d = Math.hypot(h.x - a.x, h.z - a.z) || 1; a.ix = (h.x - a.x) / d; a.iz = (h.z - a.z) / d; move(a, STEP); if ((t += STEP) > 10) break; }
      return [Math.min(...up), Math.max(...up), side, thrown, t]; }""")
    assert 5.5 < r[0] <= r[1] < 8.5, r
    assert r[2] > 2 and r[3] == 1 and r[4] < 4, r


def test_pads_and_blasters_are_on_flat_open_ground_all_over_the_bigger_island(site, context):
    page = open_game(site, context)
    r = page.evaluate("""() => [ISLE_R, PADS.map(([x, z]) => {
        const ring = Array.from({ length: 12 }, (_, i) => groundAt(x + Math.cos(i / 12 * TAU) * PAD_R, z + Math.sin(i / 12 * TAU) * PAD_R));
        return Math.max(...ring) - Math.min(...ring) < 0.05 && roomAt(x, z, PAD_R) && Math.hypot(x, z) < ISLE_R - 3; }).every(Boolean),
      new Set(PADS.map(([x, z]) => (x > 0) + '' + (z > 0))).size,
      SPOTS.length, MAP.length > 80]""")
    assert r[0] == 46 and r[1] is True and r[2] == 4 and r[3] >= 13 and r[4]


def test_friends_see_each_other_glide_and_a_claimed_hit_in_the_air_is_nothing(phones):  # noqa: F811
    host, guest = room(phones, land=False)
    g, h = his(guest), his(host)
    host.wait_for_function("world.rt > 0.5")
    # Held up in the air, so the claim surely comes while they glide.
    host.evaluate("() => { const m = move; move = (k, dt) => { m(k, dt); if (window.HOLD && k === me && k.chute) { k.y = 30; k.dy = 30; } }; window.HOLD = 1; }")
    assert guest.evaluate(f"{h}.chute") and host.evaluate(f"{g}.chute")
    n = guest.evaluate("() => { net.hits.push([++net.hitN, AiPelitRooms.hostId, 0]); return net.hitN; }")
    host.wait_for_function(f"net.recs.get({guest.evaluate('AiPelitRooms.me')!r}).done >= {n}")
    assert host.evaluate("[me.hp, me.chute]") == [100, True]
    host.wait_for_function(f"!{g}.chute", timeout=12000)
    guest.wait_for_function("!me.chute && me.ground")
    # Down, but the shooting friend's claim on a glider is still nothing.
    n = guest.evaluate("() => { net.hits.push([++net.hitN, AiPelitRooms.hostId, 0]); return net.hitN; }")
    host.wait_for_function(f"net.recs.get({guest.evaluate('AiPelitRooms.me')!r}).done >= {n}")
    assert host.evaluate("[me.hp, me.chute]") == [100, True]
    host.evaluate("() => { HOLD = 0; }")
    guest.wait_for_function(f"!{h}.chute", timeout=12000)
    assert host.errors == guest.errors == []


def test_the_host_closes_a_parachute_that_stays_open_too_long(phones):  # noqa: F811
    host, guest = room(phones, land=False)
    host.evaluate(QUIET)
    g = his(guest)
    # A phone that says it glides for ever.
    guest.evaluate("() => { const m = move; move = (k, dt) => { m(k, dt); if (k === me) { k.y = 30; k.chute = true; } }; }")
    host.wait_for_function("world.rt > 10")
    assert host.evaluate(f"{g}.chute")
    host.wait_for_function(f"world.rt > CHUTE_T + 0.5 && !{g}.chute")
    assert host.evaluate(f"hurt(world, {g}, 30, me) !== false || {g}.hp < 100")
    # Shut stays shut, whatever the phone says next.
    host.wait_for_timeout(300)
    assert host.evaluate(f"{g}.chute") is False


def test_a_phone_silent_in_the_air_comes_down_and_its_player_goes_on_after_a_reload(phones):  # noqa: F811
    host, guest = room(phones, land=False)
    host.evaluate(QUIET)
    g = his(guest)
    host.wait_for_function("world.rt > 0.5")
    guest.reload()
    guest.wait_for_function("mode === 'netplay' && me && net.h >= 0", timeout=20000)
    a = guest.evaluate("[me.y, me.chute, me.ground]")
    assert a[1] is (a[0] > 8) or a[2]
    guest.wait_for_function("!me.chute && me.ground", timeout=12000)
    host.wait_for_function(f"!{g}.chute && {g}.y < 8")
    assert host.errors == guest.errors == []


def test_a_phone_quiet_in_the_air_and_back_without_a_reload_drops_and_plays_on(phones):  # noqa: F811
    host, guest = room(phones, land=False)
    host.evaluate(QUIET)
    g = his(guest)
    host.wait_for_function("world.rt > 0.5")
    # A hidden page: its round stands still, the connection stays.
    y = guest.evaluate("() => { window.TICK = netTick; netTick = () => {}; return me.y; }")
    host.wait_for_function(f"!{g}.chute && {g}.ground", timeout=15000)
    assert y > 20
    guest.evaluate("() => { netTick = TICK; }")
    # Still high up, but with no parachute on either phone; then down much faster than a glide.
    guest.wait_for_function("!me.chute", timeout=1000)
    guest.wait_for_function("me.ground", timeout=4000)
    host.wait_for_function(f"{g}.y < 8 && !{g}.chute")
    n = guest.evaluate("me.shots")
    host.evaluate("() => Object.assign(me, { x: 0.6, z: 16, y: 0, vx: 0, vy: 0, vz: 0, chute: false })")
    guest.evaluate("() => Object.assign(me, { x: 0, z: 24, y: 0, yaw: 0, pitch: -0.06, vx: 0, vy: 0, vz: 0 })")
    guest.wait_for_function(f"me.shots > {n}", timeout=5000)
    assert host.errors == guest.errors == []


def test_the_computer_takes_over_in_the_air_lands_the_player_and_gives_it_back(phones):  # noqa: F811
    host, guest = room(phones, land=False)
    g, r = his(guest), rec(guest)
    host.evaluate("() => { world.ps.forEach(k => { k.hp = 1e5; }); }")
    host.wait_for_function("world.rt > 0.3")
    phones.relay.drop(guest)
    host.wait_for_function("AiPelitRooms.paused && AiPelitRooms.waiting.length === 1", timeout=10000)
    # The silent player fell a little before the room stopped; put it back up, still gliding.
    host.evaluate(f"() => Object.assign({g}, {{ y: 30, dy: 30, chute: true, ground: false }})")
    host.click("#aipr-goOn")
    host.wait_for_function(f"{r}.drive && !AiPelitRooms.paused")
    assert host.evaluate(f"[{g}.chute, {g}.y > 20]") == [True, True]
    host.wait_for_function(f"{r}.drive && !{g}.chute && {g}.ground", timeout=12000)
    phones.relay.back(guest)
    host.wait_for_function(f"!{r}.drive && !{r}.hand", timeout=20000)
    guest.wait_for_function("net.h >= 0 && !net.cpuMine && !me.chute && me.y < 12")
    assert host.errors == guest.errors == []
