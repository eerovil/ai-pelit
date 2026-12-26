"""Myrskysaari v12 (#1046): capture the flag on a rectangular field. The owner asked for the way to
play and for the rectangle; F1-F11 are the cases of the acceptance comment on the issue."""
import json

import pytest

from conftest import turn
from test_myrskysaari_v12 import go, open_game
from test_myrskysaari_v12_rooms import his, phones, rec, room  # noqa: F401

# A fresh round of eight, c0, c2... blue (their end is at +z) and c1, c3... red; nobody moves by itself.
# `step` runs a moment of the rules, `out` takes one out.
WORLD = """const fresh = seed => { const ps = Array.from({ length: 8 }, (_, i) => ({ id: 'c' + i, name: 'c' + i, kind: i ? 'cpu' : 'me', col: i }));
    teamUp(ps, false); const w = newWorld(ps, seed || 3, 4); w.ph = 'play'; w.rt = 10; w.items.forEach(o => { o.taken = true; o.gone = 1e9; });
    w.ps.forEach((k, i) => put(k, k.tm ? 18 : -18, (i % 4) * 1.6)); return w; };
  const put = (k, x, z) => { k.x = k.dx = x; k.z = k.dz = z; k.y = k.dy = topAt(x, z); k.vx = k.vy = k.vz = 0; k.ground = true; k.chute = false; };
  const step = (w, s) => { for (let t = 0; t < s && w.ph === 'play'; t += STEP) { w.rt += STEP; modeStep(w, STEP); } };
  const side = (w, t) => w.ps.filter(k => k.tm === t), out = (w, k, by) => hurt(w, k, 1e6, by || null);
  const score = (w, t) => { const k = side(w, t)[0], b = BASES[t], f = BASES[1 - t]; put(k, f.x, f.z); step(w, 0.05); put(k, b.x, b.z); step(w, 0.05); };
"""


def run(page, body):
    return page.evaluate("() => { " + WORLD + body + " }")


def test_the_way_to_play_is_in_the_menu_and_remembered_and_the_field_is_a_rectangle(site, context):   # F1, F2
    page = open_game(site, context, 360, 640)
    page.click("#modes [data-m='4']")
    assert page.locator("#modes [data-m='4']").inner_text() == "Lipunryöstö"
    assert "lippu" in page.locator("#how").inner_text()
    go(page)
    assert page.evaluate("[world.m, world.ps.filter(k => k.tm === me.tm).length, world.ps.length, me.chute]") == [4, 4, 8, False]
    # Longer than wide, corners and all, and nobody gets past an edge.
    r = page.evaluate("""() => { brains = brains.map(() => null); world.ps.forEach(k => { k.hp = 1e6; k.ix = k.iz = 0; });
      return [[19.5, 31], [-19.5, 31], [19.5, -31], [-19.5, -31]].map(([x, z]) => { Object.assign(me, { x: x * 4, z: z * 4, y: 0 }); keepIn(me);
        return [Math.abs(me.x) <= FX && Math.abs(me.x) > FX - 1.5, Math.abs(me.z) <= FZ && Math.abs(me.z) > FZ - 1.5]; }); }""")
    assert r == [[True, True]] * 4
    assert page.evaluate("FZ > FX * 1.3")
    page.reload()
    page.wait_for_function("typeof mode !== 'undefined' && mode === 'menu'")
    assert page.evaluate("document.querySelector(\"#modes [data-m='4']\").classList.contains('on') || document.querySelector(\"#modes [data-m='4']\").getAttribute('aria-pressed') === 'true'")
    # The other ways are still played on the island.
    page.click("#modes [data-m='0']")
    page.click("#go")
    assert page.evaluate("[world.m, FIELD, !world.flags, MAP === ISLE_MAP]") == [0, 0, True, True]
    assert page.errors == []


def test_running_along_the_edge_never_leaves_the_field(site, context):   # F2
    page = open_game(site, context)
    r = run(page, """const w = fresh(), k = w.ps[0]; let far = 0; put(k, 17, 0);
      for (const [ix, iz] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) for (let i = 0; i < 1200; i++) { k.ix = ix; k.iz = iz; k.jump = i % 40 === 0; stepWorld(w, STEP, w.ps); k.hp = 100;
        far = Math.max(far, Math.abs(k.x) - FX, Math.abs(k.z) - FZ); }
      return far;""")
    assert r <= 0


def test_a_touch_takes_the_opponents_flag_and_not_ones_own(site, context):   # F3
    page = open_game(site, context)
    r = run(page, """const w = fresh(), a = w.ps[0]; put(a, BASES[0].x, BASES[0].z); step(w, 0.1); const own = [w.flags[0].home, carries(w, a)];
      put(a, BASES[1].x, BASES[1].z); step(w, 0.1); return [own, carries(w, a), w.flags[1].home, w.caps];""")
    assert r == [[True, False], True, False, [0, 0]]


def test_a_flag_scores_at_home_only_while_ones_own_is_there(site, context):   # F4
    page = open_game(site, context)
    r = run(page, """const w = fresh(), a = w.ps[0], b = side(w, 1)[0]; put(a, 0, -27); put(b, 0, 27); step(w, 0.05);
      const both = w.flags.map(f => f.by); put(a, 0, 27); put(b, 10, 5); step(w, 1); const wait = [...w.caps];
      out(w, b, a); step(w, 0.05); const lies = [w.flags[0].home, w.flags[0].by, ...w.caps];
      put(side(w, 0)[1], w.flags[0].x, w.flags[0].z); step(w, 0.05); return [both, wait, lies, w.caps, a.ct, w.flags.every(f => f.home)];""")
    assert r == [["c1", "c0"], [0, 0], [False, "", 0, 0], [1, 0], 1, True]


def test_a_knocked_out_carrier_drops_it_and_it_goes_home(site, context):   # F5
    page = open_game(site, context)
    r = run(page, """const w = fresh(), a = w.ps[0]; const drop = () => { a.out = false; a.hp = 100; put(a, 0, -27); step(w, 0.05); put(a, 10, 5); a.up = -9; out(w, a, null); return w.flags[1]; };
      let f = drop(); const at = [f.by, f.home, f.x, f.z]; put(a, 18, -8); step(w, 14); const lies = f.home; step(w, 1.2); const alone = f.home;
      f = drop(); const m = side(w, 0)[1]; put(m, f.x, f.z); step(w, 0.05); const mate = f.by; out(w, m, null); step(w, 0.05);
      put(m, -18, 8); put(side(w, 1)[2], f.x, f.z); step(w, 0.05); return [at, lies, alone, mate, f.home, w.caps];""")
    assert r == [["", False, 10, 5], False, True, "c2", True, [0, 0]]


def test_three_flags_win_and_time_gives_it_to_the_leader(site, context):   # F6
    page = open_game(site, context)
    r = run(page, """const w = fresh(); score(w, 0); score(w, 1); score(w, 0); const two = w.ph; score(w, 0);
      const lead = fresh(); score(lead, 1); lead.rt = 239.9; step(lead, 1);
      const even = fresh(); even.rt = 239.9; step(even, 5); const on = even.ph; score(even, 1);
      const none = fresh(); none.rt = 299.9; step(none, 1);
      return [two, w.ph, w.wt, w.caps, lead.ph, lead.wt, on, even.ph, even.wt, none.ph, none.wt >= 0];""")
    assert r == ["play", "over", 0, [3, 1], "over", 1, "play", "over", 1, "over", True]


def test_one_comes_back_on_foot_at_the_base_and_is_safe_for_a_moment_and_there_is_no_storm(site, context):   # F7
    page = open_game(site, context)
    r = run(page, """const w = fresh(), a = w.ps[0]; out(w, a, null); const gone = a.out; let t = 0;
      while (a.out && t < 20) { t += STEP; stepWorld(w, STEP, w.ps); modeStep(w, STEP); }
      const back = [a.out, a.chute, Math.hypot(a.x - BASES[0].x, a.z - BASES[0].z) < 8, a.hp];
      hurt(w, a, 50, w.ps[5]); const held = a.hp; w.rt += 2.1; hurt(w, a, 50, w.ps[5]); const hit = a.hp;
      const b = w.ps[1]; put(b, 19, 31); b.hp = 100; for (const s of [60, 150, 290]) { w.rt = s; stormHurt(w, 1); }
      return [gone, back, held, hit, b.hp];""")
    assert r == [True, [False, False, True, 100], 100, 50, 100]


def test_starts_things_and_blasters_are_clear_and_the_same_for_both_ends(site, context):   # F2, F9
    page = open_game(site, context)
    r = run(page, """const w = newWorld(fresh().ps.map(k => ({ id: k.id, name: k.name, kind: 'cpu', col: k.col, tm: k.tm })), 5, 4);
      const has = (x, z) => MAP.some(b => Math.abs(b.x - x) < 1e-6 && Math.abs(b.z - z) < 1e-6);
      return [w.ps.every(k => roomAt(k.x, k.z, 0.4)), MAP.every(b => has(-b.x, -b.z)), MAP.every(b => Math.abs(b.x) + b.w / 2 <= FX && Math.abs(b.z) + b.d / 2 <= FZ), BASES.every(b => roomAt(b.x, b.z, 2)), w.items.length];""")
    assert r[:4] == [True] * 4 and r[4] >= 5


@pytest.mark.parametrize("level", [0, 1, 2])
def test_the_computer_takes_scores_and_ends_every_round(site, context, level):   # F9
    page = open_game(site, context)
    r = page.evaluate("lv => { " + WORLD + """return Array.from({ length: 12 }, (_, s) => { const w = fresh(s + 1); w.ps.forEach((k, i) => atBase(k, i % 4, false)); w.rt = 0; w.items.forEach(o => { o.taken = false; });
      const br = w.ps.map((k, i) => cpuBrain(lv, (s + 1) * 7 + i));
      while (w.ph !== 'over' && w.rt < 310) {
        w.ps.forEach((k, i) => { if (!k.out) driveCpuIn(w, k, br[i]); });
        stepWorld(w, STEP, w.ps); if (w.ph !== 'play') continue;
        takeItems(w); stepBalls(w, STEP, (b, o) => hurt(w, o, WPN[b.g].dmg, byId(w, b.by))); modeStep(w, STEP); w.fx.length = 0;
      }
      return [w.ph, w.rt <= 300.1, w.caps[0] + w.caps[1], w.wt]; }); }""", level)
    assert all(x[0] == "over" and x[1] for x in r), r
    assert sum(x[2] > 0 for x in r) >= 11, r
    assert {x[3] for x in r} == {0, 1}, r


@pytest.mark.parametrize("size", [(360, 640), (740, 360)])
def test_the_flag_shows_on_the_screen_and_turning_the_phone_keeps_it(site, context, size):   # F11
    page = open_game(site, context, *size)
    page.click("#modes [data-m='4']")
    for sel in ("#how", "#modes", "#go", "#friends"):
        box = page.locator(sel).bounding_box()
        assert box["x"] >= 0 and box["x"] + box["width"] <= size[0] and box["y"] >= 0 and box["y"] + box["height"] <= size[1], sel
    go(page)
    page.evaluate("""() => { brains = brains.map(() => null); world.ps.forEach(k => { k.ix = k.iz = k.vx = k.vz = 0; if (k !== me) Object.assign(k, { x: k.tm ? 18 : -18, y: 0 }); });
      Object.assign(me, { x: BASES[1 - me.tm].x, z: BASES[1 - me.tm].z, y: 0 }); }""")
    page.wait_for_function("carries(world, me)")
    turn(page, {"width": size[1], "height": size[0]})
    assert page.evaluate("[mode, carries(world, me), G3D.failed || false]") == ["play", True, False]
    # With the flag one runs, but does not sprint.
    assert page.evaluate("() => { driveMe(STEP); return !me.sprint; }")
    page.evaluate("() => { Object.assign(me, { x: BASES[me.tm].x, z: BASES[me.tm].z, y: 0 }); }")
    page.wait_for_function("points(world, me.tm) === 1 && me.ct === 1")
    assert page.errors == []


# ---- In a room ----
STILL = """() => { brains = brains.map(() => null); world.ps.forEach(k => { k.hp = 1e5; if (k.kind === 'cpu') Object.assign(k, { x: k.tm ? 18 : -18, y: 0, ix: 0, iz: 0, vx: 0, vz: 0 }); });
  Object.assign(me, { x: -15, z: 0, y: 0, vx: 0, vz: 0 }); }"""


def stand(page, team):
    """The page's own player onto a team's base."""
    page.evaluate(f"() => Object.assign(me, {{ x: BASES[{team}].x, z: BASES[{team}].z, y: 0, vx: 0, vy: 0, vz: 0 }})")


def test_a_guest_takes_and_brings_a_flag_and_every_phone_has_the_same_score(phones):   # F8
    host, guest = pages = room(phones, 2, rules=4, land=False)
    host.evaluate(STILL)
    t = guest.evaluate("me.tm")
    stand(guest, 1 - t)
    for p in pages:
        p.wait_for_function(f"world.flags[{1 - t}].by === {json.dumps(guest.evaluate('me.id'))}")
    stand(guest, t)
    for p in pages:
        p.wait_for_function(f"points(world, {t}) === 1 && world.flags.every(f => f.home)")
    guest.wait_for_function("me.ct === 1")
    # It is kept through a reload, and the third one ends the round on both.
    guest.reload()
    guest.wait_for_function(f"mode === 'netplay' && me && net.h >= 0 && FIELD === 1 && points(world, {t}) === 1", timeout=20000)
    host.evaluate(f"() => {{ world.caps[{t}] = 2; }}")
    stand(guest, 1 - t)
    guest.wait_for_function("carries(world, me)")
    stand(guest, t)
    for p in pages:
        p.wait_for_function("mode === 'end'", timeout=10000)
        assert p.locator("#endTitle").inner_text() == "Joukkueesi voitti!"
        assert p.errors == []


def test_the_flag_stays_in_play_when_its_carriers_phone_goes_away(phones):   # F10
    host, guest = room(phones, 2, rules=4, land=False, split=True)
    host.evaluate(STILL)
    t, k, r = guest.evaluate("me.tm"), his(guest), rec(guest)
    stand(guest, 1 - t)
    host.wait_for_function(f"carries(world, {k})")
    phones.relay.drop(guest)
    host.wait_for_function("AiPelitRooms.paused", timeout=10000)
    host.click("#aipr-goOn")
    host.wait_for_function(f"{r}.drive && !AiPelitRooms.paused")
    # The computer has it now; out it drops, and the flag can be brought back.
    host.evaluate(f"() => {{ {k}.up = -9; {k}.hp = 5; hurt(world, {k}, 500, me); }}")
    assert host.evaluate(f"world.flags[{1 - t}].by") == ""
    host.evaluate(f"() => {{ const f = world.flags[{1 - t}]; if (!f.home) Object.assign(me, {{ x: f.x, z: f.z, y: f.y }}); }}")
    host.wait_for_function(f"world.flags[{1 - t}].home")
    phones.relay.back(guest)
    guest.wait_for_function(f"net.h >= 0 && mode === 'netplay' && !net.cpuMine && world.flags[{1 - t}].home", timeout=20000)
    assert host.errors == guest.errors == []


def test_the_flags_and_the_score_go_on_when_the_host_leaves(phones):   # F8
    phones.relay.lead = True
    host, g1, g2 = room(phones, 3, rules=4, land=False)
    host.evaluate(STILL)
    t = g1.evaluate("me.tm")
    host.evaluate(f"() => {{ world.caps = [1, 2]; world.ps[4].ct = 2; }}")
    stand(g1, 1 - t)
    g2.wait_for_function(f"world.flags[{1 - t}].by === {json.dumps(g1.evaluate('me.id'))} && points(world, 1) === 2")
    phones.relay.drop(host)
    phones.relay.crown(g1)
    g1.wait_for_function("AiPelitRooms.isHost && !AiPelitRooms.paused")
    g1.evaluate(STILL)
    assert g1.evaluate("[world.caps, carries(world, me), world.ps[4].ct, FIELD]") == [[1, 2], True, 2, 1]
    stand(g1, t)
    want = [1 + (t == 0), 2 + (t == 1)]
    for p in (g1, g2):
        p.wait_for_function(f"points(world, 0) === {want[0]} && points(world, 1) === {want[1]}")
        assert p.errors == []
