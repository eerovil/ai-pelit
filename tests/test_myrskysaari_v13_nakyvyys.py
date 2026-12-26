"""Myrskysaari v13 (#1051): my own figure stays in sight, a hit tells its side, the storm its way out,
the crown's beam thins out up close, the hints come once. A1-F1 are the cases of the acceptance comment.

"In sight" is asked from the drawn picture itself: rays from the game's camera to the figure, against
the meshes as they are drawn that frame."""
import json
import math

import pytest

from test_myrskysaari_v13 import FACE, go, open_game
from test_myrskysaari_v13_rooms import QUIET, face, his, phones, room  # noqa: F401

SIZES = [(360, 740), (740, 360)]
# The scene and the camera are private to draw3d.js; three.js hands them over as they are drawn.
SPY = """async () => { const T = await THREE_LIB; window.T3 = T;
  const on = (P, name) => { const was = P.updateMatrixWorld; P.updateMatrixWorld = function (...a) { if (name === 'LENS' ? this.fov !== 90 : !window.SCENE || this.children.length > SCENE.children.length) window[name] = this; return was.apply(this, a); }; };
  on(T.Scene.prototype, 'SCENE'); on(T.PerspectiveCamera.prototype, 'LENS'); }"""
TOOLS = """
  const stand = (x, z, yaw, pitch) => { me.hp = 100; Object.assign(me, { x, z, y: groundAt(x, z), yaw, pitch, vx: 0, vy: 0, vz: 0, ix: 0, iz: 0, chute: false, out: false }); };
  const drawn = m => { let v = true; m.traverseAncestors(p => { v = v && p.visible; }); return v && m.visible; };
  const veils = () => { const l = []; SCENE.traverse(o => { if (o.isMesh && Array.isArray(o.material) && drawn(o)) l.push(o); }); return l; };
  // What stands solid between the camera and a spot.
  const behind = p => { const a = LENS.position, d = new T3.Vector3(...p).sub(a), len = d.length(), R = new T3.Raycaster(a.clone(), d.normalize(), 0.01, len);
    return R.intersectObjects(veils(), false).filter(h => { const m = h.object.material[h.face.materialIndex]; return m.colorWrite && m.opacity > 0.25; }).length; };
  const back3 = () => { const v = camOf(me, me.dyaw, me.dpitch); return Math.hypot(...v.piv.map((p, i) => p - LENS.position.getComponent(i))); };
  const frames = n => new Promise(done => { const f = () => n-- ? requestAnimationFrame(f) : done(); f(); });
"""


def js(page, body, arg=None):
    return page.evaluate("async arg => { " + TOOLS + body + " }", arg)


def play(site, context, size=(360, 740), rules=3, known=True):
    page = open_game(site, context, *size)
    page.evaluate(SPY)
    page.evaluate("([rules_, known]) => { rules = rules_; if (known) learned(); soloRound(); }", [rules, known])
    page.wait_for_function("world.ph === 'play' && G3D.eye && window.LENS && window.SCENE")
    page.evaluate("""() => { brains = brains.map(() => null); let n = 0;
      for (const k of world.ps) { k.ix = k.iz = k.vx = k.vz = 0; k.chute = false; if (k !== me) { k.x = 24; k.z = -14 + n++ * 1.5; k.y = groundAt(k.x, k.z); } }
      if (world.crown) Object.assign(world.crown, { by: '', x: -28, z: -10, t: 0 }); }""")
    return page


# My back 0.45 m from the middle of the side of a solid; the camera is on its far side or in it.
BESIDE = """const spots = kind => MAP.filter(b => b.kind === kind).flatMap(b => [[0, -1], [1, 0], [0, 1], [-1, 0]].map(([x, z]) =>
    ({ b, x: b.x + x * (b.w / 2 + 0.45), z: b.z + z * (b.d / 2 + 0.45), yaw: Math.atan2(-x, -z) })))
    .filter(s => inField(s.x, s.z, 1) && !MAP.some(o => o !== s.b && Math.abs(s.x - o.x) < o.w / 2 + 0.5 && Math.abs(s.z - o.z) < o.d / 2 + 0.5));
"""


# ---- A: my own figure ----
@pytest.mark.parametrize("size", SIZES)
@pytest.mark.parametrize("rules,kinds", [(3, ["tree", "wall", "container", "ledge", "rock"]), (4, ["tree", "wall", "container"])])
def test_my_figure_shows_with_a_tree_or_a_wall_at_my_back(site, context, size, rules, kinds):   # A1, A2
    page = play(site, context, size, rules)
    r = js(page, BESIDE + """const out = [];
      for (const kind of arg) { const l = spots(kind); if (!l.length) continue;
        for (const i of new Set([0, Math.floor(l.length / 2), l.length - 1])) for (const pitch of kind === 'tree' ? [-0.65, -0.06] : [-0.06]) { const s = l[i];
          stand(s.x, s.z, s.yaw, pitch); const t = clock; while (clock < t + 0.7) { me.x = s.x; me.z = s.z; await frames(1); }
          const at = h => [me.dx, me.dy + h, me.dz], c = camBack(camOf(me, me.dyaw, me.dpitch));
          out.push({ kind, i, pitch, solid: [1.6, 0.9].map(h => behind(at(h))), seen: [1.6, 0.9].map(h => G3D.project(...at(h))), d: back3(), ground: c.ground }); } }
      return out;""", kinds)
    w, h = size
    assert {x["kind"] for x in r} == set(kinds)
    for x in r:
        assert x["solid"] == [0, 0], x
        assert x["d"] >= min(2.79, x["ground"] - 0.01), x
        if x["ground"] >= 2.8:
            assert all(p and 0 < p[0] < w and 0 < p[1] < h for p in x["seen"]), x
    assert sum(x["ground"] < 2.8 for x in r) <= len(r) // 4, "the ground may pull the camera in only seldom"
    assert page.errors == []


def test_the_camera_does_not_come_in_for_a_crown_of_leaves(site, context):   # A1
    page = play(site, context)
    r = js(page, """const b = MAP.find(b => b.kind === 'tree' && Math.hypot(b.x, b.z) < 30), t = clock;
      // Beside the trunk, not in front of it: only leaves are between.
      while (clock < t + 0.8) { stand(b.x + 0.3, b.z - 1.5, 0, -0.65); await frames(1); }
      const v = camOf(me, me.dyaw, me.dpitch), c = camBack(v);
      return [back3(), Math.min(c.ground, CAM), veils().some(o => o.geometry.groups.length > 1), behind([me.dx, me.dy + 1.6, me.dz])];""")
    assert r[0] == pytest.approx(r[1], abs=0.05)
    assert r[2:] == [True, 0]


def test_a_tree_is_solid_again_once_i_walk_away(site, context):   # A3
    page = play(site, context)
    r = js(page, BESIDE + """const s = spots('tree')[0], sizes = () => veils().map(o => o.geometry.groups.length), all = () => veils().every(o => o.geometry.groups.length === 1 && o.geometry.groups[0].count === o.geometry.attributes.position.count && o.geometry.groups[0].materialIndex === 0);
      let t = clock; while (clock < t + 0.7) { stand(s.x, s.z, s.yaw, -0.4); await frames(1); }
      const near = Math.max(...sizes()); t = clock; while (clock < t + 1) { stand(0, 24, 0, -0.06); await frames(1); }
      return [near, all(), veils().length];""")
    assert r[0] > 1 and r[1] is True and r[2] >= 6


def test_the_sight_judges_from_where_it_did_before(site, context):   # A2
    page = play(site, context)
    # v12's camOf, word for word: head, shoulder, 4.6 m back, each stopped 0.35 m before a solid.
    r = js(page, BESIDE + """const old = (k, yaw, pitch) => { const f = fwd(yaw, pitch), go = (a, d, len) => { const b = a.map((p, i) => p + d[i] * len), t = rayHit(...a, ...b), l = t <= 1 ? Math.max(0, len * t - 0.35) : len; return a.map((p, i) => p + d[i] * l); };
        return go(go([k.dx, k.dy + 1.6, k.dz], [Math.cos(yaw), 0, -Math.sin(yaw)], 0.6), f.map(v => -v), 4.6); };
      let worst = 0; for (const s of [...spots('wall'), ...spots('tree'), ...spots('container')]) { stand(s.x, s.z, s.yaw, -0.2); Object.assign(me, { dx: me.x, dy: me.y, dz: me.z });
        const a = camOf(me, s.yaw, -0.2).eye, b = old(me, s.yaw, -0.2); worst = Math.max(worst, ...a.map((p, i) => Math.abs(p - b[i]))); }
      stand(0, 24, 0, -0.06); return worst;""")
    assert r < 1e-9


# ---- B: hits and the way out ----
# The arcs drawn round the sight in the next frame, as angles on the screen (right 0, down 90, up -90).
ARCS = """const arcs = async () => { const l = [], was = cx.arc; cx.arc = function (x, y, r, a, b) { if (r === 52) l.push(Math.round((a + b) / 2 * 180 / Math.PI)); return was.apply(cx, arguments); };
    await frames(2); delete cx.arc; return [...new Set(l.map(a => ((a + 540) % 360) - 180))].sort((a, b) => a - b); };
"""


def near(got, want):
    return len(got) == len(want) and all(abs((g - w + 180) % 360 - 180) <= 3 for g, w in zip(got, want))


def test_a_hit_shows_the_side_it_came_from_and_turns_with_me(site, context):   # B1, B2
    page = play(site, context)
    r = js(page, ARCS + """const foe = world.ps.find(k => k !== me), out = {}; world.rt = 5;
      const from = async (x, z) => { stand(0, 24, 0, -0.06); shots = []; Object.assign(foe, { x: x, z: 24 + z, y: 0, dx: x, dz: 24 + z }); await frames(3); hurt(world, me, 8, foe); await frames(1); return arcs(); };
      out.ahead = await from(0, -9); out.behind = await from(0, 9); out.left = await from(-9, 0); out.right = await from(9, 0);
      me.yaw = Math.PI / 2; await frames(3); out.turned = await arcs();   // I turned left: what was on the right is behind
      const t = clock; while (clock < t + 1.3) await frames(1); out.gone = await arcs();
      seen = null; me.hp = 60; await frames(2); for (let i = 0; i < 20; i++) { hurt(world, me, 0.3, null); await frames(1); } out.storm = await arcs(); return out;""")
    assert near(r["ahead"], [-90]) and near(r["behind"], [90]), r
    assert near(r["left"], [-180]) and near(r["right"], [0]) and near(r["turned"], [90]), r
    assert r["gone"] == [] and r["storm"] == []
    assert page.errors == []


def test_a_ball_and_the_storm_at_once_still_show_the_shooter(site, context):   # B3
    page = play(site, context)
    r = js(page, ARCS + """const foe = world.ps.find(k => k !== me); world.rt = 5; stand(0, 24, 0, -0.06); Object.assign(foe, { x: 9, z: 24, y: 0, dx: 9, dz: 24 }); await frames(3);
      hurt(world, me, 8, foe); hurt(world, me, 0.2, null); await frames(1); return [me.by, await arcs()];""")
    assert r[0] == "" and near(r[1], [0])


def test_a_guest_sees_the_side_too_with_the_storm_on(phones):   # B3
    host, guest = room(phones, 2)
    face(host, guest)
    guest.evaluate("() => { window.ARCS_ = []; const was = cx.arc; cx.arc = function (x, y, r, a, b) { if (r === 52) ARCS_.push((a + b) / 2 * 180 / Math.PI); return was.apply(cx, arguments); }; me.yaw = 0; }")
    k = his(guest)
    host.evaluate(f"() => {{ hurt(world, {k}, 0.2, null); }}")
    guest.wait_for_function("me.hp < 100")
    assert guest.evaluate("ARCS_.length") == 0
    host.evaluate(f"() => {{ hurt(world, {k}, 9, me); hurt(world, {k}, 0.2, null); }}")
    guest.wait_for_function("ARCS_.length > 0")
    assert abs(guest.evaluate("ARCS_[0]") + 90) < 12, "the host stands ahead"
    # The storm's damage of a long gap in one snapshot is no hit from whoever shot me last.
    guest.wait_for_function("shots.length === 0")
    hp = guest.evaluate("() => { ARCS_.length = 0; hurtT = 0; return me.hp; }")
    host.evaluate(f"() => {{ hurt(world, {k}, 5, null); }}")
    guest.wait_for_function("hp => me.hp < hp - 3 && hurtT > 0", arg=hp)
    guest.evaluate("() => new Promise(done => { let n = 5; const f = () => n-- ? requestAnimationFrame(f) : done(); f(); })")
    assert guest.evaluate("[ARCS_.length, shots.length, me.shotBy !== '']") == [0, 0, True]
    assert host.errors == guest.errors == []


def test_an_arrow_points_out_of_the_storm(site, context):   # B4
    page = play(site, context, rules=0)
    r = js(page, """const out = {}, look = async () => { const l = [], rot = cx.rotate, was = window.text; let far = null;
        cx.rotate = function (a) { l.push(Math.round(a * 180 / Math.PI)); return rot.call(cx, a); }; window.text = (t, ...a) => { if (/^\\d+ m$/.test(t)) far = parseInt(t); return was(t, ...a); };
        await frames(1); await frames(1); delete cx.rotate; window.text = was; return { far, l }; };
      const T0 = STORM[0].hold + STORM[0].shrink + 1, c = world.circles[2] || world.circles[1];
      const at = async yaw => { world.rt = T0; const st = stormAt(world, T0), n = st.next, L = Math.hypot(st.x, st.z) || 1;
        const x = n.x - 0, z = n.z + st.r + n.r + 4; stand(x, z, yaw, -0.06); me.hp = 100; await frames(3); world.rt = T0; const g = await look();
        return { ...g, want: Math.hypot(me.dx - n.x, me.dz - n.z) - n.r, inside: Math.hypot(me.dx - st.x, me.dz - st.z) <= st.r }; };
      out.ahead = await at(0); out.right = await at(Math.PI / 2); out.behind = await at(Math.PI);
      { const st = stormAt(world, T0); world.rt = T0; stand(st.next.x, st.next.z, 0, -0.06); await frames(3); out.safe = await look(); }
      { const end = STORM.reduce((s, p) => s + p.hold + p.shrink, 0) + 1; world.rt = end; me.hp = 100; stand(10, 20, 0, -0.06); await frames(1); out.none = (await look()).far; out.r = stormAt(world, end).r; }
      return out;""")
    for side, want in [("ahead", -90), ("right", 0), ("behind", 90)]:
        x = r[side]
        assert not x["inside"] and abs(x["far"] - x["want"]) <= 1.2, x
        assert any(abs((a - want + 180) % 360 - 180) <= 3 for a in x["l"]), (side, x)
    assert r["safe"]["far"] is None and r["none"] is None and r["r"] < 0


# ---- C: the crown's beam ----
def test_the_crowns_beam_is_gone_up_close_and_as_before_from_afar(site, context):   # C1
    page = play(site, context)
    r = js(page, """const beam = () => { let b = null; SCENE.traverse(o => { if (o.isMesh && o.geometry.type === 'CylinderGeometry' && o.geometry.parameters.height === 40 && o.geometry.parameters.radialSegments === 14) b = o; }); return [drawn(b), +b.material.opacity.toFixed(2)]; };
      const out = [], foe = world.ps.find(k => k !== me);
      for (const by of ['', foe.id]) for (const d of [3, 30]) { stand(0, 24, 0, -0.06); await frames(40);
        const p = LENS.position, x = p.x, z = p.z - d; Object.assign(foe, { x, z, y: groundAt(x, z), hp: 100 }); if (!by) foe.x = 20;
        Object.assign(world.crown, { by, x, z, y: groundAt(x, z), t: 0 }); await frames(12); out.push([...beam(), d, by, world.crown.by, Math.round(Math.hypot(LENS.position.x - x, LENS.position.z - z))]); }
      return out;""")
    assert [r[0][0], r[2][0]] == [False, False], r
    assert r[1][:2] == r[3][:2] == [True, 0.35], r


# ---- D: hints and the count ----
def hints(page):
    return js(page, """const l = [], was = window.text; window.text = (t, ...a) => { l.push(t); return was(t, ...a); }; await frames(2); window.text = was; return l.filter(t => /vedä täältä|Ase ampuu itse/.test(t)).length;""")


def test_the_hints_come_for_the_first_landing_only(site, context):   # D1
    page = play(site, context, known=False)
    assert page.evaluate("tutorial") is True
    page.wait_for_function("landed !== 0")
    assert hints(page) > 0
    page.evaluate("() => { const foe = world.ps.find(k => k !== me); hurt(world, me, 500, foe); }")
    page.wait_for_function("me.out")
    page.wait_for_function("!me.out", timeout=20000)
    page.wait_for_function("me.chute")
    assert hints(page) == 0
    page.evaluate("() => { me.chute = false; me.y = groundAt(me.x, me.z); }")
    page.wait_for_function("me.ground")
    assert hints(page) == 0
    assert page.evaluate("[tutorial, localStorage.getItem('ai-pelit:myrskysaari:osattu')]") == [False, "true"]


def test_the_hints_come_once_in_a_room_too(phones):   # D1
    host, guest = room(phones, 2, rules=3)
    guest.wait_for_function("landed !== 0")
    host.evaluate(QUIET)
    k = his(guest)
    host.evaluate(f"() => hurt(world, {k}, 500, me)")
    guest.wait_for_function("me.out")
    guest.wait_for_function("!me.out", timeout=20000)
    assert guest.evaluate("tutorial") is False and hints(guest) == 0


@pytest.mark.parametrize("size", [(360, 640), (740, 360)])
def test_the_crowns_count_tells_the_goal_and_fits(site, context, size):   # D2
    page = play(site, context, size)
    r = js(page, """me.ct = 22.4; world.ps.find(k => k !== me).ct = 13.9; const pills = [], t = window.text, said = [], rings = [];
      cx.roundRect = function (x, y, w, h, ...a) { if (h === 28) pills.push([x, x + w]); return CanvasRenderingContext2D.prototype.roundRect.call(this, x, y, w, h, ...a); };
      cx.arc = function (x, y, r, ...a) { if (r === (LAND ? 34 : 37)) rings.push(x - r); return CanvasRenderingContext2D.prototype.arc.call(this, x, y, r, ...a); };
      window.text = (s, ...a) => { said.push(s); return t(s, ...a); };
      await frames(2); delete cx.roundRect; delete cx.arc; window.text = t;
      const chip = document.getElementById('ai-pelit-kulma').getBoundingClientRect();
      return { said: said.filter(s => /\\/40$/.test(s)), pills, map: Math.min(...rings), chip: [chip.width, chip.right] };""")
    assert r["said"][:2] == ["22/40", "13/40"]
    assert len(r["pills"]) >= 2 and r["chip"][0] > 0 and r["map"], r
    assert min(x0 for x0, _ in r["pills"]) > r["chip"][1], r
    assert max(x1 for _, x1 in r["pills"]) < r["map"], r


# ---- E, F: the crown's sounds ----
HEAR = "() => { window.HEARD = []; const was = S.play; S.play = function (n, ...a) { if (n === 'onnistui' || n === 'putoaminen') HEARD.push(n); return was.call(this, n, ...a); }; }"


def test_the_crown_sounds_once_when_i_get_it_and_once_when_i_lose_it(site, context):   # E1, F1
    page = play(site, context)
    page.evaluate(HEAR)
    r = js(page, """const [a, b] = world.ps.filter(k => k !== me), out = [], by = async id => { world.crown.by = id; await frames(4); out.push(HEARD.splice(0).join()); };
      stand(0, 24, 0, -0.06); world.ps.forEach(k => { k.hp = 1e5; }); world.crown.t = 1e9;
      await by(a.id); await by(b.id); await by(me.id); await frames(10); await by(a.id); await by(me.id);
      document.dispatchEvent(new Event('visibilitychange')); await by(me.id);
      hurt(world, me, 1e6, a); await frames(4); out.push(HEARD.splice(0).join(), world.crown.by === me.id); return out;""")
    assert r == ["", "", "onnistui", "putoaminen", "onnistui", "", "putoaminen", False]


def test_in_a_room_only_the_phone_whose_crown_it_is_sounds(phones):   # E1, F1
    host, guest = room(phones, 2, rules=3)
    face(host, guest)
    for p in (host, guest):
        p.evaluate(HEAR)
    gid = json.dumps(guest.evaluate("AiPelitRooms.me"))
    host.evaluate("() => { world.ps.forEach(o => { o.hp = 1e5; }); Object.assign(world.crown, { x: 0, z: 24, y: 0, t: 0 }); }")
    guest.wait_for_function("world.crown.by === me.id && HEARD.length")
    assert guest.evaluate("HEARD") == ["onnistui"] and host.evaluate("HEARD") == []
    cpu = json.dumps(host.evaluate("world.ps.find(k => k.kind === 'cpu').id"))
    host.evaluate(f"() => {{ world.crown.by = {cpu}; }}")
    guest.wait_for_function("HEARD.length > 1")
    assert guest.evaluate("HEARD") == ["onnistui", "putoaminen"] and host.evaluate("HEARD") == []
    assert gid != cpu and host.errors == guest.errors == []
