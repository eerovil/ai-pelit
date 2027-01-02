"""Ralli v3 (#1172): the car breaks where it is hit, and the spectators run out of its way. C1-C12 are the
acceptance cases on the issue; C13, the frame rate, is measured on a phone."""

import json

import pytest

from test_ralli_v3 import FINISH, SIZES, STAGES, drive, freeze, game, saved  # noqa: F401

pytestmark = pytest.mark.alone

# `hit` breaks the car as a tree at (x, z) would; `draw` moves only the picture.
TOOLS = """() => {
  window.NONE = { steer: 0, gas: 0, brake: 0, hand: false };
  window.fresh = (n, behind) => { setView(behind); prepare(n); mode = 'x'; show('ajo'); S.going = true; S.hold = 0; putOnRoad(S.stage, S.car, 300); V.eyeY = null; draw(1); };
  window.draw = (n, dt = 1 / 60) => { for (let i = 0; i < n; i++) drawView(S.car, dt, NONE, {}); };
  window.hit = (where, v) => { const [x, z, nx, nz] = { nose: [0, -2.23, 0, 1], corner: [0.8, -2.1, -0.3, 0.95], side: [0.88, 0, -1, 0], tail: [0, 2.23, 0, -1] }[where]; breakCar(S.car, v, x, z, nx, nz); };
  // How far the metal has moved round each place of the car.
  window.pushed = () => { const out = { nose: 0, right: 0, left: 0, tail: 0 }; for (const s of V.auto.shells) { const p = s.mesh.geometry.attributes.position.array; for (let i = 0; i < p.length; i += 3) { const x = s.pos[i] + s.off[0], z = s.pos[i + 2] + s.off[2], d = Math.hypot(p[i] - s.pos[i], p[i + 1] - s.pos[i + 1], p[i + 2] - s.pos[i + 2]), k = z < -1.6 ? 'nose' : z > 1.6 ? 'tail' : Math.abs(z) > 0.5 ? '' : x > 0.7 ? 'right' : x < -0.7 ? 'left' : ''; if (k) out[k] = Math.max(out[k], d); } } return out; };
  window.gone = () => Object.keys(V.auto.parts).filter(id => V.auto.parts[id].parent === V.scene).sort();
}"""


@pytest.fixture
def car(game):  # noqa: F811
    def start(**more):
        page = game(**more)
        freeze(page)
        page.evaluate(TOOLS)
        return page
    return start


@pytest.mark.parametrize("where, place, parts", [
    ("nose", "nose", ["etupuskuri", "konepelti"]), ("side", "right", ["ovi1", "peili1"]), ("tail", "tail", ["siipi", "takapuskuri"])])
def test_c1_the_car_breaks_where_it_is_hit(car, where, place, parts):
    page = car()
    soft, hard = page.evaluate("""w => { const at = v => { fresh(0, true); hit(w, v); draw(2); return { pushed: pushed(), gone: gone(), hangs: PARTS.filter(p => partState(S.car, p) === 1).map(p => p.id) }; }; return [at(10), at(26)]; }""", where)
    assert soft["hangs"] and set(soft["hangs"]) <= set(parts) | set(soft["gone"]), soft
    assert hard["gone"] == parts, hard
    assert 0.1 < soft["pushed"][place] < hard["pushed"][place] <= 0.81, (soft, hard)
    assert all(d < 0.02 for k, d in hard["pushed"].items() if k != place), hard


@pytest.mark.parametrize("side", [-1, 1])
def test_c1_a_front_corner_breaks_at_that_corner_only(car, side):
    page = car()
    r = page.evaluate("""side => { fresh(0, true); breakCar(S.car, 14, side * 0.8, -2.1, -side * 0.3, 0.95); draw(2); const out = { left: 0, right: 0, tail: 0 };
      for (const s of V.auto.shells) { const p = s.mesh.geometry.attributes.position.array; for (let i = 0; i < p.length; i += 3) { const x = s.pos[i] + s.off[0], z = s.pos[i + 2] + s.off[2], d = Math.hypot(p[i] - s.pos[i], p[i + 1] - s.pos[i + 1], p[i + 2] - s.pos[i + 2]), k = z > 1.6 ? 'tail' : z > -1.9 ? '' : x > 0.7 ? 'right' : x < -0.7 ? 'left' : ''; if (k) out[k] = Math.max(out[k], d); } }
      return { ...out, gone: gone(), hangs: PARTS.filter(p => partState(S.car, p) === 1).map(p => p.id) }; }""", side)
    hit, other = ("right", "left") if side > 0 else ("left", "right")
    assert r[hit] > 0.3 and r[other] < 0.02 and r["tail"] == 0, r
    assert r["gone"] == ["etupuskuri"] and r["hangs"] == ["konepelti"], r


def test_c1_a_real_tree_dents_the_nose_and_a_graze_nothing(car):
    page = car()
    r = page.evaluate("""() => [18, 1.5].map(v => { fresh(0, true); const c = S.car, st = S.stage, t = st.solids.find(q => q.r < 0.3 && q.i > 60); c.x = t.x - Math.sin(c.h) * 3; c.z = t.z + Math.cos(c.h) * 3; c.vx = v; c.at = st.onRoad(c.x, c.z, t.i); for (let i = 0; i < 200; i++) stepCar(st, c, NONE); draw(1); return { pushed: pushed(), dents: c.dents.length, damage: c.damage }; })""")
    assert r[0]["pushed"]["nose"] > 0.2 and r[0]["damage"] > 15 and r[0]["pushed"]["tail"] == 0, r
    assert r[1]["dents"] == 0 and r[1]["damage"] == 0 and r[1]["pushed"]["nose"] == 0, r


@pytest.mark.parametrize("behind", [True, False])
def test_c2_a_lost_part_lands_and_stays_even_when_the_car_goes_back(car, behind):
    page = car()
    r = page.evaluate("""b => { fresh(0, b); S.car.vx = 15; hit('nose', 26); draw(1); const part = V.auto.parts.etupuskuri, high = []; for (let i = 0; i < 400; i++) { draw(1); high.push(part.position.y); }
      const p = part.position.clone(), floor = S.stage.ground(p.x, p.z).y; back(); draw(60); return { up: Math.max(...high) - high[high.length - 1], over: p.y - floor, still: V.auto.loose.every(l => l.still), moved: part.position.distanceTo(p), gone: gone(), shown: part.visible && part.parent === V.scene }; }""", behind)
    assert r["up"] > 0.3 and 0 < r["over"] < 0.4 and r["still"], r
    assert r["moved"] == 0 and r["gone"] == ["etupuskuri", "konepelti"] and r["shown"], r


def test_c3_a_smashed_nose_takes_power_and_smokes_and_a_side_does_not(car):
    page = car()
    r = page.evaluate("""() => ['nose', 'side'].map(w => { fresh(0, true); hit(w, 20); hit(w, 20); const c = makeCar(S.stage); c.engine = S.car.engine; for (let i = 0; i < 400; i++) stepCar(S.stage, c, { ...NONE, gas: 1 }); draw(20); return [S.car.engine, c.vx, V.auto.dust.filter(d => d.smoke && d.life > 0).length]; })""")
    assert r[0][0] > 80 and r[1][0] == 0 and r[0][1] < r[1][1] * 0.85, r
    assert r[0][2] > 2 and r[1][2] == 0, r


def test_c4_a_bent_wheel_pulls_to_its_own_side(car):
    page = car()
    r = page.evaluate("""() => [[0, 0, 0, 0], [0.9, 0, 0, 0], [0, 0.9, 0, 0]].map(w => { const st = stageAt(0), c = makeCar(st); c.wheels = w; c.vx = 20; for (let i = 0; i < 240; i++) stepCar(st, c, { ...NONE, gas: 0.5 }); return c.at.lat; })""")
    assert abs(r[0]) < 0.3 and r[1] < -1.5 and r[2] > 1.5, r


def test_c5_a_wheel_comes_off_leans_the_car_and_says_so(car):
    page = car()
    r = page.evaluate("""() => { fresh(0, true); hit('corner', 26); hit('corner', 26); stepRun(); draw(200); const c = S.car, A = V.auto, others = c.wheels.filter((w, i) => i !== c.lost);
      return { lost: c.lost, off: A.wheels[1].roll.parent === V.scene, rest: A.wheels.filter(w => w.roll.parent === w.post).length, lean: A.body.rotation.z, nose: A.body.rotation.x, others: Math.max(...others), text: $('viesti').textContent }; }""")
    assert r["lost"] == 1 and r["off"] and r["rest"] == 3 and r["others"] < 1, r
    assert r["lean"] < -0.05 and r["nose"] < -0.02 and "Pyörä irtosi" in r["text"], r


# Bent wheels on both sides pull against each other: a car broken on one side only pulls the hardest.
@pytest.mark.parametrize("wheels, lost", [([1, 0.9, 0.9, 0.9], 0), ([0.9, 0.9, 0.9, 1], 3), ([1, 0, 0.9, 0], 0), ([0, 1, 0, 0.9], 1)])
@pytest.mark.parametrize("n", range(STAGES))
def test_c6_the_worst_car_still_reaches_the_finish(car, n, wheels, lost):
    page = car()
    pull, driver, *thumbs = page.evaluate("""([n, wheels, lost]) => { const real = makeCar; try { makeCar = st => { const c = real(st); c.engine = c.damage = 100; c.wheels = [...wheels]; c.lost = lost; return c; }; const st = stageAt(n); return [pullOf(makeCar(st)), ajaPatka(st, 0.45, null, 400), ...[5, 6, 7].map(seed => ajaPeukalolla(st, seed, {}, 400))]; } finally { makeCar = real; } }""", [n, wheels, lost])
    assert 0 in wheels and abs(pull) > 0.2 or 0 not in wheels and abs(pull) < 0.08, pull
    assert driver["done"] and driver["t"] < 260 and driver["top"] < 75, driver
    assert all(t["done"] and t["backs"] <= 1 for t in thumbs), thumbs


def test_c7_the_driver_sees_it_and_still_sees_the_road(car):
    page = car()
    r = page.evaluate("""() => { const C = V.cab, look = () => ({ lid: C.lid.visible, bay: C.bay.visible, up: C.lid.rotation.x, mirror: [C.mirrors[-1].visible, C.mirrors[1].visible], door: [C.doors[-1].visible, C.doors[1].visible], top: C.skin.pos.reduce((m, v, i) => i % 3 === 1 ? Math.max(m, C.skin.mesh.geometry.attributes.position.array[i] + 0.965) : m, -9), bent: C.skin.pos.some((v, i) => Math.abs(v - C.skin.mesh.geometry.attributes.position.array[i]) > 0.02) });
      fresh(0, false); const whole = look(); hit('nose', 12); draw(2); const bent = look(); hit('nose', 26); hit('side', 26); draw(2); const broken = look(); fresh(0, false); return [whole, bent, broken, look()]; }""")
    whole, bent, broken, again = r
    assert whole == again and whole["lid"] and not whole["bay"] and not whole["bent"] and whole["up"] == 0, r
    assert bent["lid"] and bent["bent"] and bent["up"] > 0.03 and bent["top"] < 1.13, bent      # the eyes are at 1.18
    assert not broken["lid"] and broken["bay"] and broken["mirror"] == broken["door"] == [True, False], broken


def test_c8_the_next_stage_starts_whole_but_for_the_engine(car):
    page = car(store={"kesken": json.dumps({"seed": 7, "times": [130.5], "damage": 32})})
    assert page.evaluate("readRally()") == {"seed": 7, "times": [130.5], "damage": 32}
    r = page.evaluate("""() => { R = { seed: 5, times: [], damage: 0 }; fresh(0, true); for (const w of ['nose', 'corner', 'corner', 'side', 'tail']) hit(w, 26); draw(5); const was = [gone().length, S.car.lost, V.auto.loose.length];
      S.car.damage = 90; R.damage = 30; prepare(1); V.eyeY = null; draw(2); const c = S.car, A = V.auto; return { was, gone: gone(), pushed: pushed(), lost: c.lost, wheels: c.wheels, engine: c.engine, home: A.wheels.every(w => w.roll.parent === w.post && w.roll.position.length() === 0), lean: A.body.rotation.z, hangs: Object.values(A.parts).some(o => o.rotation.x || o.rotation.y || o.rotation.z) }; }""")
    assert r["was"][0] >= 6 and r["was"][1] == 1, r
    assert r["gone"] == [] and max(r["pushed"].values()) == 0 and r["lost"] == -1 and r["wheels"] == [0, 0, 0, 0], r
    assert r["engine"] == 30 and r["home"] and not r["hangs"], r


@pytest.mark.parametrize("n, old", [(0, 126.83), (1, 129.33), (2, 148.48)])
def test_c9_an_unhurt_car_drives_exactly_as_in_v2(car, n, old):
    r = car().evaluate("n => ajaPatka(stageAt(n), 0.55)", n)
    assert (r["t"], r["hits"], r["damage"]) == (old, 0, 0)


@pytest.mark.parametrize("n", range(STAGES))
def test_c10_the_crowd_stands_where_something_happens_and_off_the_road(car, n):
    r = car().evaluate("""n => { const st = stageAt(n), all = crowdOf(st), near = s => all.filter(q => Math.abs(q.s - s) < 30).length, road = q => Math.min(...st.pts.map(p => Math.hypot(p.x - q.x, p.z - q.z))) - st.def.half;
      return { same: JSON.stringify(all) === JSON.stringify(crowdOf(st)), many: all.length, start: near(st.start + 30), finish: near(st.finish), jumps: st.def.crests.map(([at, , h]) => near(at + h * 1.5)), bends: st.corners.filter(c => c.from > 60).sort((a, b) => a.radius - b.radius).slice(0, 9).map(c => all.filter(q => Math.abs(q.s - (c.from + c.to) / 2) < 15).length), road: Math.min(...all.map(road)), tree: Math.min(...all.map(q => Math.min(...st.solids.map(t => Math.hypot(t.x - q.x, t.z - q.z) - t.r)))) }; }""", n)
    assert r["same"] and r["many"] > 80 and r["start"] > 8 and r["finish"] > 8 and min(r["jumps"]) >= 3, r
    assert len(r["bends"]) == 9 and min(r["bends"]) >= 1, r
    assert r["road"] > 2 and r["tree"] > 0.9, r


@pytest.mark.parametrize("n", range(STAGES))
def test_c11_nobody_is_ever_inside_the_car(car, n):
    """Aimed at a hundred people from all sides, from a crawl to full speed, at 60 and at 10 frames a second."""
    r = car().evaluate("""n => { fresh(n, true); V.renderer.render = () => {}; const st = S.stage, c = S.car, all = V.crowd.people, out = { tries: 0, hit: 0, ran: 0, far: 0 };
      for (let k = 0; k < 100; k++) {
        const q = all[k * 7 % all.length], v = [3, 10, 20, 32, 45][k % 5], dt = k % 2 ? 1 / 10 : 1 / 60, a = k * 2.4, off = v * 0.9; all.forEach(p => { p.x = p.homeX; p.z = p.homeZ; p.run = 0; });
        const i = st.nearest(q.x, q.z, 3); putOnRoad(st, c, i * STEP); c.x = q.x - Math.sin(a) * off; c.z = q.z + Math.cos(a) * off; c.h = a; c.vx = v; out.tries++;
        for (let t = 0; t < 2; t += dt) { c.x += Math.sin(a) * v * dt; c.z -= Math.cos(a) * v * dt; c.at = st.onRoad(c.x, c.z, c.at.i); c.y = st.height(c.x, c.z, c.at); drawView(c, dt, NONE, {});
          for (const p of all) { const dx = p.x - c.x, dz = p.z - c.z; if (Math.abs(dx * Math.sin(a) - dz * Math.cos(a)) < 2.3 && Math.abs(dx * Math.cos(a) + dz * Math.sin(a)) < 1.1) out.hit++; } }
        if (Math.hypot(q.x - q.homeX, q.z - q.homeZ) > 0.5) out.ran++;
      }
      putOnRoad(st, c, 60); const some = all.find(p => Math.abs(p.s - 60) > 40 && Math.abs(p.s - 60) < 150) || all[0]; some.x += 3; for (let i = 0; i < 400; i++) drawView(c, 1 / 60, NONE, {}); out.far = Math.hypot(some.x - some.homeX, some.z - some.homeZ); return out; }""", n)
    assert r["tries"] == 100 and r["hit"] == 0 and r["ran"] > 50, r
    assert r["far"] < 0.1, r


@pytest.mark.parametrize("n", range(STAGES))
def test_c12_driving_past_frightens_nobody(car, n):
    r = car().evaluate("""n => { fresh(n, true); V.renderer.render = () => {}; const st = S.stage, c = S.car; putOnRoad(st, c, st.start); let ran = new Set(), shown = 0, waves = 0;
      for (let i = 0; i < 120 * 240 && c.at.s < st.finish; i++) { stepCar(st, c, kuski(st, c, 0.55)); if (i % 4) continue; drawView(c, 1 / 30, NONE, {}); shown = Math.max(shown, V.crowd.body.count); if (V.crowd.arm.count > V.crowd.body.count) waves++; V.crowd.people.forEach((p, k) => p.run && ran.add(k)); }
      return { done: c.at.s >= st.finish, ran: ran.size, shown, waves }; }""", n)
    assert r["done"] and r["ran"] <= 3 and 15 < r["shown"] < 70 and r["waves"] > 100, r


@pytest.mark.parametrize("size", SIZES)
def test_the_crowd_and_the_wreck_are_drawn_in_a_real_run(game, size):  # noqa: F811
    page = game(size)
    drive(page, 0)
    page.evaluate("() => { for (const [x, z] of [[0.8, -2.1], [0.88, 0]]) breakCar(S.car, 30, x, z, x > 0.85 ? -1 : 0, x > 0.85 ? 0 : 1); setView(true); }")
    page.wait_for_function("V.auto.loose.length >= 4 && V.auto.loose.every(l => l.still) && V.crowd.body.count > 5", timeout=15000)
    assert page.evaluate("mode") == "ajo"


def test_a_lost_wheel_lies_still_while_the_car_drives_on(car):
    r = car().evaluate("""() => { fresh(0, true); hit('corner', 26); hit('corner', 26); draw(400); const o = V.auto.wheels[1].roll, was = o.quaternion.clone(); for (let i = 0; i < 60; i++) { S.car.wheel += 0.7; draw(1); } return [V.auto.loose.every(l => l.still), was.angleTo(o.quaternion)]; }""")
    assert r[0] and r[1] < 0.001, r


def test_a_spectator_left_behind_is_back_at_the_right_height(car):
    r = car().evaluate("""() => { fresh(0, true); const q = V.crowd.people[0], y = q.y; q.x += 9; q.y += 3; putOnRoad(S.stage, S.car, 1500); draw(1); return [q.x - q.homeX, q.y - y]; }""")
    assert r == [0, 0]


def test_the_service_mends_the_body_and_most_of_the_engine(car):
    """Dents in the sides never come back as a weak engine on the next stage."""
    r = car().evaluate("""() => [0, 90].map(engine => { R = { seed: 5, times: [], damage: 0 }; fresh(0, true); S.car.damage = 100; S.car.engine = engine; finish(); return R.damage; })""")
    assert r == [0, 30]


def test_the_damage_shows_from_behind_and_from_the_seat(car):
    """The owner's wish on the draft: the damage shows more. Most hits are on the nose, hidden from behind by the
    car itself: the bonnet stands up over the roof, the nose smokes, and paint and glass are spoilt at the back too."""
    r = car().evaluate("""() => {
      const spoilt = () => { let n = 0, all = 0; for (const s of V.auto.shells) { if (s.tone === null || s === V.cab.skin) continue; const q = s.mesh.geometry.attributes.color, t = new THREE.Color(s.tone); for (let i = 0; i < q.count; i++) if (s.pos[i * 3 + 2] + s.off[2] > 0.5) { all++; if (Math.abs(q.getX(i) - t.r) > 0.05) n++; } } return n / all; };
      const look = hits => { fresh(0, true); for (const v of hits) hit('nose', v); draw(60); const lid = new THREE.Box3().setFromObject(V.auto.parts.konepelti);
        const r = { back: spoilt(), lid: lid.max.y - S.car.y, smoke: V.auto.dust.filter(d => d.smoke && d.life > 0).length }; setView(false); draw(5); r.crack = V.cab.glass.crack; return r; };
      const seen = [[], [9], [14, 14]].map(look); hit('side', 20); S.car.damage = 40; R = { seed: 5, times: [], damage: 30 }; prepare(1); draw(5); return [...seen, { crack: V.cab.glass.crack, back: spoilt() }]; }""")
    whole, one, two, mended = r
    assert whole["back"] == whole["smoke"] == whole["crack"] == 0 and whole["lid"] < 1.1, r
    assert one["lid"] > 1.5 and one["smoke"] > 2 and one["crack"] == 1, r      # the roof is at 1.45
    assert two["back"] > 0.15 and two["smoke"] > 8 and two["crack"] == 2, r
    assert mended == {"crack": 0, "back": 0}, r
