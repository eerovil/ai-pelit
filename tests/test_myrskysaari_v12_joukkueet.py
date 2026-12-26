"""Myrskysaari v6 (eerovil/eeron-omat-taskit#534): teams, Team battle and Crown hunt. The owner
chose the ways to play; T, M, C and R are the cases of the acceptance comments on the issue."""
import json

import pytest

from test_myrskysaari_v12 import open_game
from test_myrskysaari_v12_rooms import face, his, phones, rec, room  # noqa: F401

# A fresh world of eight in play, one me and three with me against four in the team modes.
# `step` runs a moment of the rules; nobody moves by itself.
WORLD = """const fresh = (m, seed) => { const ps = Array.from({ length: 8 }, (_, i) => ({ id: 'c' + i, name: 'c' + i, kind: i ? 'cpu' : 'me', col: i }));
    if (MODES[m].teams) teamUp(ps, false);
    const w = newWorld(ps, seed || 3, m); w.ph = 'play'; w.rt = 1; w.items.forEach(o => { o.taken = true; o.gone = 1e9; });
    w.ps.forEach((k, i) => put(k, -6 + i * 1.6, 24)); return w; };
  const put = (k, x, z) => { k.x = k.dx = x; k.z = k.dz = z; k.y = k.dy = topAt(x, z); k.vx = k.vy = k.vz = 0; k.ground = true; k.chute = false; };
  const step = (w, s) => { for (let t = 0; t < s && w.ph === 'play'; t += STEP) { w.rt += STEP; modeStep(w, STEP); } };
  const side = (w, t) => w.ps.filter(k => k.tm === t);
"""


def run(page, body):
    return page.evaluate("() => { " + WORLD + body + " }")


# ---- Teams ----
def test_teams_from_the_menu_are_four_against_four_and_remembered(site, context):   # T1, T4
    page = open_game(site, context, 360, 640)
    page.click("#modes [data-m='1']")
    assert "Omiin ei satu" in page.locator("#how").inner_text()
    page.click("#go")
    r = page.evaluate("[world.m, world.ps.filter(k => k.tm === me.tm).length, new Set(world.ps.map(k => k.tm + ':' + k.col)).size]")
    assert r == [1, 4, 2], "four and four, each team in one colour"
    # Side by side: a team's four places in the ring follow each other.
    turns = page.evaluate("""world.ps.slice().sort((a, b) => Math.atan2(a.x, a.z) - Math.atan2(b.x, b.z)).map(k => k.tm)
      .filter((t, i, l) => t !== l[(i + 7) % 8]).length""")
    assert turns == 2
    page.reload()
    page.wait_for_function("typeof mode !== 'undefined' && mode === 'menu'")
    assert page.locator("#modes .on").inner_text() == "Joukkueet"
    assert page.errors == []


@pytest.mark.parametrize("friends,split,want", [(1, False, [1, 0]), (3, False, [3, 0]), (4, False, [4, 0]), (3, True, [2, 1]), (6, False, [3, 3]), (8, False, [4, 4]), (8, True, [4, 4])])
def test_friends_are_together_or_split_and_the_teams_are_even(site, context, friends, split, want):   # T7, T8
    page = open_game(site, context)
    r = page.evaluate("""([n, split]) => { const ps = teamUp(Array.from({ length: 8 }, (_, i) => ({ kind: i < n ? 'net' : 'cpu' })), split);
      return [0, 1].map(t => [ps.filter(p => p.tm === t && p.kind === 'net').length, ps.filter(p => p.tm === t).length]); }""", [friends, split])
    assert [x[0] for x in r] == want and [x[1] for x in r] == [4, 4]


def test_a_teammate_is_never_aimed_at_and_a_ball_flies_through(site, context):   # T2
    page = open_game(site, context)
    r = run(page, """const w = fresh(1), a = w.ps[0], pal = side(w, 0)[1], foe = side(w, 1)[0];
      w.ps.forEach((k, i) => put(k, 24, -14 + i)); put(a, 0, 24); put(pal, 0, 20); put(foe, 0, 16);
      const f = [0, 0, -1], sees = inSight(w, a, [0, 1.5, 26], f, 0.3);
      foe.x = foe.dx = 20; const alone = inSight(w, a, [0, 1.5, 26], f, 0.3); foe.x = foe.dx = 0;
      const m = muzzle(a), d = [foe.x - m[0], foe.y + 1 - m[1], foe.z - m[2]], L = Math.hypot(...d);
      a.dir = d.map(v => v / L); newBall(w, a, true); const hit = [];
      for (let i = 0; i < 90; i++) stepBalls(w, STEP, (b, o) => { hit.push(o.id); hurt(w, o, 10, a); });
      const said = hurt(w, pal, 50, a);
      return [sees === foe, alone === null, hit.join() === foe.id, foe.hp, pal.hp, said];""")
    assert r == [True, True, True, 90, 100, False]


def test_the_last_team_wins_with_those_already_out(site, context):   # T5
    page = open_game(site, context)
    r = run(page, """const w = fresh(1), [b0, b1] = [side(w, 0), side(w, 1)];
      hurt(w, b0[0], 500, b1[0]); hurt(w, b0[1], 500, null);
      b1.slice(0, 3).forEach(k => hurt(w, k, 500, b0[2])); const before = w.ph;
      hurt(w, b1[3], 500, b0[2]);
      return [before, w.ph, w.wt, b0.map(k => k.place), b1.map(k => k.place), b0[2].ko];""")
    assert r == ["play", "over", 0, [1, 1, 1, 1], [2, 2, 2, 2], 4]


def test_out_alone_my_team_plays_on_and_can_still_win(site, context):   # T6
    page = open_game(site, context)
    page.evaluate("() => { rules = 1; soloRound(); while (world.rt < 0.5) soloStep(STEP); brains = brains.map(() => null); hurt(world, me, 500, null); }")
    page.wait_for_function("viewed(world) !== me && mode === 'play'", timeout=5000)
    assert page.evaluate("viewed(world).tm === me.tm"), "I watch my own team"
    page.evaluate("() => world.ps.forEach(k => { if (k.tm !== me.tm) hurt(world, k, 500, null); })")
    page.wait_for_function("mode === 'end'", timeout=8000)
    assert page.locator("#endTitle").inner_text() == "Joukkueesi voitti!"
    # A win here is this way's own; the first way's wins and record stay.
    assert page.evaluate("['voitot', 'voitot-1', 'pudotukset'].map(k => localStorage.getItem('ai-pelit:myrskysaari:' + k))")[:2] == [None, "1"]
    assert page.errors == []


def test_the_first_way_ends_with_one_left_and_nobody_comes_back(site, context):   # T10
    page = open_game(site, context)
    r = run(page, """const w = fresh(0); hurt(w, w.ps[7], 500, w.ps[0]); step(w, 6); const out = w.ps[7].out;
      w.ps.slice(1, 7).forEach(k => hurt(w, k, 500, w.ps[0])); return [out, w.ph, w.winner, w.ps[7].place, w.ps[0].ko, w.crown];""")
    assert r == [True, "over", "c0", 8, 7, None]


# ---- Team battle ----
def test_back_after_three_seconds_whole_under_a_parachute_away_from_the_storm(site, context):   # M1
    page = open_game(site, context)
    r = run(page, """return [1, 40, 120].map(rt => { const w = fresh(2), a = w.ps[0]; w.rt = rt; equip(a, 2); const own = a.own;
      hurt(w, a, 500, side(w, 1)[0]); step(w, 2.9); const still = a.out; step(w, 0.2);
      const c = stormAt(w, w.rt).next; return [still, a.out, a.hp, a.wpn, a.chute, a.y > 20, Math.hypot(a.x - c.x, a.z - c.z) < c.r, a.own > own, a.falls]; });""")
    assert r == [[True, False, 100, 0, True, True, True, True, 1]] * 3


def test_twenty_knockouts_win_and_the_storm_gives_a_point_too(site, context):   # M2
    page = open_game(site, context)
    r = run(page, """const w = fresh(2), foe = side(w, 1); foe[0].falls = 18; const at = [points(w, 0), points(w, 1)];
      hurt(w, foe[1], 500, null); const storm = [points(w, 0), w.ph]; hurt(w, foe[2], 500, w.ps[0]);
      return [at, storm, w.ph, w.wt, points(w, 0)];""")
    assert r == [[18, 0], [19, "play"], "over", 0, 20]


def test_time_runs_out_the_leader_wins_and_level_waits_for_the_next_one(site, context):   # M2
    page = open_game(site, context)
    r = run(page, """const lead = fresh(2); side(lead, 0)[0].falls = 1; lead.rt = 179.9; step(lead, 1);
      const w = fresh(2); w.rt = 179.9; step(w, 5); const level = w.ph; hurt(w, side(w, 0)[1], 500, null); step(w, 0.1);
      const last = fresh(2); side(last, 0)[0].hp = 40; last.rt = 239.9; step(last, 1);
      return [lead.ph, lead.wt, level, w.ph, w.wt, last.ph, last.wt];""")
    assert r == ["over", 1, "play", "over", 1, "over", 1]


def test_the_storm_stops_part_way_and_blasters_come_back(site, context):   # M3
    page = open_game(site, context)
    r = run(page, """return [2, 3].map(m => { const w = fresh(m), o = w.items[0], s = [60, 120, 230].map(t => stormAt(w, t));
      o.taken = false; put(w.ps[0], o.x, o.z); w.ps[0].y = o.y; takeItems(w); const took = o.taken; put(w.ps[0], 0, 24);
      step(w, 19); const gone = o.taken; step(w, 1.2);
      return [new Set(s.map(c => c.r)).size, s[2].r > 15, s[2].still, took, gone, o.taken]; });""")
    assert r == [[1, True, True, True, True, False]] * 2


# ---- Crown hunt ----
def test_a_touch_takes_the_crown_and_only_the_holders_seconds_run(site, context):   # C1, C2
    page = open_game(site, context)
    r = run(page, """const w = fresh(3), a = w.ps[0], c = w.crown, s = stormAt(w, 1).next;
      const free = [c.by, Math.hypot(c.x - s.x, c.z - s.z) < s.r, roomAt(c.x, c.z, 0.5)];
      step(w, 2); const none = w.ps.reduce((n, k) => n + k.ct, 0); put(a, c.x, c.z); step(w, 5);
      return [free, none, c.by, Math.round(a.ct), w.ps.slice(1).every(k => k.ct === 0)];""")
    assert r == [["", True, True], 0, "c0", 5, True]


def test_the_holder_out_drops_the_crown_there_or_inside_the_storms_circle(site, context):   # C3
    page = open_game(site, context)
    r = run(page, """const w = fresh(3), a = w.ps[0], c = w.crown; c.by = a.id; put(a, 0, 20); hurt(w, a, 500, w.ps[1]);
      const there = [c.by, c.x, c.z];
      const v = fresh(3), b = v.ps[0]; v.rt = 100; const s = stormAt(v, 100); v.crown.by = b.id; put(b, s.x + s.r + 3, s.z); hurt(v, b, 500, null);
      return [there, v.crown.by, Math.hypot(v.crown.x - s.x, v.crown.z - s.z) < s.r];""")
    assert r == [["", 0, 20], "", True]


def test_forty_seconds_win_or_most_when_time_runs_out(site, context):   # C4
    page = open_game(site, context)
    r = run(page, """const w = fresh(3); w.crown.by = 'c2'; w.ps[1].ko = 9; step(w, 39); const before = w.ph; step(w, 1.5);
      const v = fresh(3); v.ps[4].ct = 12; v.ps[5].ct = 11; v.ps[5].ko = 7; v.rt = 179.9; step(v, 1);
      return [before, w.ph, w.winner, w.wt, v.ph, v.winner, v.ps[5].place];""")
    assert r == ["play", "over", "c2", -1, "over", "c4", 2]


@pytest.mark.parametrize("m", [1, 2, 3])
def test_the_computer_plays_every_way_to_its_end(site, context, m):   # R2
    page = open_game(site, context)
    r = page.evaluate("m => { " + WORLD + """return [11, 12].map(seed => { const w = fresh(m, seed); w.items.forEach(o => { o.taken = false; });
      const br = w.ps.map((k, i) => cpuBrain(1, seed * 7 + i)); let bad = 0, holders = new Set();
      while (w.ph !== 'over' && w.rt < 260) {
        w.ps.forEach((k, i) => { if (!k.out) driveCpuIn(w, k, br[i]); });
        stepWorld(w, STEP, w.ps); if (w.ph !== 'play') continue;
        takeItems(w); stepBalls(w, STEP, (b, o) => { if (mates(b, o)) bad++; hurt(w, o, WPN[b.g].dmg, byId(w, b.by)); });
        stormHurt(w, STEP); modeStep(w, STEP); w.fx.length = 0; if (w.crown && w.crown.by) holders.add(w.crown.by);
      }
      return [w.ph, w.rt <= 240.1, bad, m !== CROWN || holders.size > 1, w.ps.reduce((n, k) => n + k.ko, 0) > 3]; }); }""", m)
    assert r == [["over", True, 0, True, True]] * 2


@pytest.mark.parametrize("size", [(360, 640), (740, 360)])
def test_every_choice_fits_the_menu(site, context, size):
    page = open_game(site, context, *size)
    for m in range(5):
        page.click(f"#modes [data-m='{m}']")
        for sel in ("#how", "#modes", "#go", "#friends"):
            box = page.locator(sel).bounding_box()
            assert box["x"] >= 0 and box["x"] + box["width"] <= size[0], sel
            assert box["y"] >= 0 and box["y"] + box["height"] <= size[1], sel


# ---- In a room ----
@pytest.mark.parametrize("split", [False, True])
def test_the_host_chooses_and_every_phone_has_the_same_teams(phones, split):   # T7, T8
    pages = room(phones, 3, rules=1, split=split)
    teams = [p.evaluate("[world.m, world.ps.map(k => [k.id, k.tm, k.col])]") for p in pages]
    assert teams[0] == teams[1] == teams[2] and teams[0][0] == 1
    mine = [p.evaluate("me.tm") for p in pages]
    assert mine == ([0, 1, 0] if split else [0, 0, 0])
    assert all(p.errors == [] for p in pages)


def test_a_claimed_hit_on_a_teammate_is_nothing_and_the_team_wins(phones):   # T3, T5
    host, guest = pages = room(phones, 2, rules=1)
    face(host, guest)
    host.evaluate("() => { me.hp = 100; }")
    n = guest.evaluate("() => { net.hits.push([++net.hitN, AiPelitRooms.hostId]); return net.hitN; }")
    host.wait_for_function(f"{rec(guest)}.done >= {n}")
    assert host.evaluate("me.hp") == 100
    # The guest is out before the end and wins all the same.
    host.evaluate(f"() => {{ hurt(world, {his(guest)}, 500, null); world.ps.forEach(k => {{ if (k.tm !== me.tm) hurt(world, k, 500, me); }}); }}")
    for p in pages:
        p.wait_for_function("mode === 'end'", timeout=10000)
        assert p.locator("#endTitle").inner_text() == "Joukkueesi voitti!"
        assert p.errors == []


def test_a_reload_and_the_computers_turn_keep_the_team(phones):   # T9
    host, guest = room(phones, 2, rules=1, split=True)
    face(host, guest)
    host.evaluate("() => { world.ps.forEach(k => { k.hp = 1e5; }); }")
    k, r = his(guest), rec(guest)
    guest.reload()
    guest.wait_for_function("mode === 'netplay' && me && net.h >= 0", timeout=20000)
    assert guest.evaluate("[world.m, me.tm, me.col]") == [1, 1, 1]
    phones.relay.drop(guest)
    host.wait_for_function("AiPelitRooms.paused && AiPelitRooms.waiting.length === 1", timeout=10000)
    host.click("#aipr-goOn")
    host.wait_for_function(f"{r}.drive")
    assert host.evaluate(f"{k}.tm") == 1
    phones.relay.back(guest)
    guest.wait_for_function("net.h >= 0 && !net.cpuMine && mode === 'netplay'", timeout=20000)
    assert guest.evaluate("me.tm") == 1


def test_a_guest_comes_back_moves_and_hits_and_all_see_one_score(phones):   # R1, M1
    host, guest = room(phones, 2, rules=2, split=True)
    face(host, guest)
    k = his(guest)
    host.evaluate(f"() => hurt(world, {k}, 500, me)")
    guest.wait_for_function("me.out")
    guest.wait_for_function("!me.out && me.chute && me.hp === 100 && me.y > 5", timeout=8000)
    # Its own finger moves it again on the host's screen, and its hits count.
    guest.evaluate("() => Object.assign(me, { chute: false, x: 0, z: 22, y: 0, vx: 0, vy: 0, vz: 0 })")
    host.wait_for_function(f"!{k}.out && !{k}.chute && Math.hypot({k}.x, {k}.z - 22) < 0.5")
    host.evaluate("() => { me.hp = 100; }")
    guest.evaluate("() => { net.hits.push([++net.hitN, AiPelitRooms.hostId]); }")
    host.wait_for_function("me.hp < 100", timeout=5000)
    guest.wait_for_function("points(world, 0) === 1 && points(world, 1) === 0 && me.falls === 1")
    assert host.evaluate("[points(world, 0), points(world, 1)]") == [1, 0]
    assert host.errors == guest.errors == []


def test_a_reload_while_out_comes_back_too(phones):   # R1
    host, guest = room(phones, 2, rules=2, split=True)
    face(host, guest)
    k = his(guest)
    host.evaluate(f"() => hurt(world, {k}, 500, me)")
    guest.reload()
    guest.wait_for_function("mode === 'netplay' && me && !me.out && net.h >= 0", timeout=20000)
    guest.evaluate("() => Object.assign(me, { chute: false, x: 0, z: 22, y: 0, vx: 0, vy: 0, vz: 0 })")
    host.wait_for_function(f"!{k}.out && Math.hypot({k}.x, {k}.z - 22) < 0.5", timeout=8000)
    assert guest.evaluate("me.falls") == 1
    assert host.errors == []


def test_the_crown_is_the_same_on_every_phone_through_a_reload_and_a_silent_phone(phones):   # C2, C5, R1
    host, guest = room(phones, 2, rules=3)
    face(host, guest)
    host.evaluate("() => { world.ps.forEach(o => { o.hp = 1e5; }); Object.assign(world.crown, { x: 0, z: 24, y: 0, t: 0 }); }")
    k, r, me = his(guest), rec(guest), guest.evaluate("AiPelitRooms.me")
    host.wait_for_function(f"world.crown.by === {json.dumps(me)}")
    guest.wait_for_function("world.crown.by === me.id && me.ct > 0.3")
    guest.reload()
    guest.wait_for_function("mode === 'netplay' && me && net.h >= 0 && world.crown.by === me.id && me.ct > 0.3", timeout=20000)
    phones.relay.drop(guest)
    host.wait_for_function("AiPelitRooms.paused", timeout=10000)
    host.click("#aipr-goOn")
    host.wait_for_function(f"{r}.drive && !AiPelitRooms.paused")
    assert host.evaluate("world.crown.by") == me
    host.evaluate(f"() => {{ {k}.hp = 5; hurt(world, {k}, 500, me); }}")
    assert host.evaluate("world.crown.by") in ("", host.evaluate("AiPelitRooms.me"))
    # Back in time for the end: most seconds win on both phones.
    phones.relay.back(guest)
    host.evaluate(f"() => {{ {k}.ct = 39; world.rt = 180; }}")
    guest.wait_for_function("mode === 'end' && result.won", timeout=20000)
    host.wait_for_function("mode === 'end' && !result.won")
    assert host.locator("#endTitle").inner_text() == "Testi2 voitti"
    assert host.errors == guest.errors == []
