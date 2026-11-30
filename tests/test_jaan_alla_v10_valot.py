"""Jään alla v9 (#622): the lamps' light comes from a few slot lights that follow the lamps in view,
so a phone works out two or three lights per pixel instead of every lamp in the scene, and the
picture stays the same."""

from test_jaan_alla_v10 import open_game

# Walks the diver over every open cell of every cave, facing eight ways, with every socket and the
# Heart lit (the most lamps a cave has), and returns per cave the most lamps that light anything in
# view and how bright the brightest lamp left out of the slots would have been.
CAVES = """() => {
  G.s.flags.heart = true;
  for (const id in SITES) for (const k of '123') G.s.lit[id + ':' + k] = true;
  const out = {};
  for (const id in SITES) {
    enterSite(id);
    const site = SITES[id];
    let most = 0, dropped = 0, lamps = 0;
    inside.traverse(o => { if (o.userData.lamp) lamps++; });
    site.map.forEach((row, r) => [...row].forEach((k, c) => {
      if (k === '#') return;
      for (let a = 0; a < 8; a++) {
        diver.pos.set(c * 4 + 2, 1.8, r * 4 + 2); diver.yaw = a * Math.PI / 4;
        drawDiver(1); camera.updateMatrixWorld();
        caveLamps.update(camera);
        const f = caveLamps.found;
        most = Math.max(most, f.length);
        for (const x of f.slice(CAVE_SLOTS)) dropped = Math.max(dropped, x.w);
      }
    }));
    out[id] = [lamps, most, dropped];
  }
  return out;
}"""

# The same for the sea: SISU anywhere on a 20 m grid at three depths, facing eight ways.
SEA = """() => {
  G.mode = 'sub';
  let most = 0, dropped = 0;
  for (let x = -260; x <= 260; x += 20) for (let z = -440; z <= 260; z += 20) for (const y of [-8, -30, -55]) {
    for (let a = 0; a < 8; a++) {
      sub.pos.set(x, Math.max(y, floorY(x, z) + 3), z); sub.yaw = a * Math.PI / 4;
      drawSub(1); camera.updateMatrixWorld();
      seaLamps.update(camera);
      const f = seaLamps.found;
      most = Math.max(most, f.length);
      for (const q of f.slice(seaLamps.slots.length)) dropped = Math.max(dropped, q.w);
    }
  }
  return [most, dropped];
}"""


def lights_seen(page, scene):
    """The lights three.js works out for each pixel of the scene (what the shader loops over)."""
    return page.evaluate(f"""(() => {{ let n = 0; {scene}.traverseVisible(o => {{
        if (o.isLight && !o.isAmbientLight && !o.isHemisphereLight && o.layers.test(camera.layers)) n++; }});
        return n; }})()""")


def test_the_camera_sees_only_the_slot_lights_never_the_lamps(site, browser):
    page = open_game(site, browser)
    page.evaluate("window.drawn = false")
    page.wait_for_function("window.drawn === true", timeout=20000)
    lamps = page.evaluate("(() => { let n = 0; world.traverse(o => { if (o.userData.lamp) n++; }); return n; })()")
    assert lamps == 5, lamps
    # The camera's own light, SISU's searchlight, the light from above and the two slots.
    assert lights_seen(page, "world") == 5
    page.evaluate("G.s.flags.heart = true; enterSite('rauniot'); G.hold = true")
    page.evaluate("window.drawn = false")
    page.wait_for_function("window.drawn === true", timeout=20000)
    # The room's own light, the diver's torch and the slots, however many lamps the ruins have.
    assert lights_seen(page, "inside") == 2 + page.evaluate("CAVE_SLOTS")
    assert page.evaluate("(() => { let n = 0; inside.traverse(o => { if (o.userData.lamp) n++; }); return n; })()") > 6
    assert page.errors == []


def test_a_lamp_near_the_camera_lights_as_brightly_as_before(site, browser):
    page = open_game(site, browser)
    got = page.evaluate("""(() => {
      sub.pos.set(150, -28, -200); sub.yaw = 0; G.mode = 'sub';   // right before the iceberg cave
      drawSub(1); camera.updateMatrixWorld(); seaLamps.update(camera);
      const s = seaLamps.slots[0], f = seaLamps.found[0];
      return [f.o.color.getHexString(), s.color.getHexString(), f.o.intensity, s.intensity, f.o.distance, s.distance,
              s.position.distanceTo(f.o.getWorldPosition(new THREE.Vector3())), seaLamps.slots[1].intensity];
    })()""")
    assert got[0] == got[1] == "5fd0ff" and got[2] == got[3] == 60 and got[4] == got[5] == 30, got
    assert got[6] < 1e-6 and got[7] == 0, got   # the only lamp in reach; the other slot is dark
    assert page.errors == []


def test_a_lamp_turned_off_or_taken_away_goes_dark(site, browser):
    page = open_game(site, browser)
    got = page.evaluate("""(() => {
      G.s.flags.heart = false; enterSite('rauniot'); G.hold = true;
      const heart = items.find(i => i.k === 'H'), hl = heart.mesh.userData.light;
      const look = it => { diver.pos.set(it.x, 1.8, it.z + 5); diver.yaw = 0; drawDiver(1); camera.updateMatrixWorld();
        caveLamps.update(camera); return caveLamps.found.map(f => f.o); };
      const dark = look(heart).includes(hl);
      hl.intensity = 50;                    // as the Heart wakes
      const lit = look(heart).includes(hl);
      const sock = items.find(i => i.k === '1'), sl = socketMeshes['1'][1];
      sl.visible = false;                   // a socket with no crystal yet
      const off = look(sock).includes(sl);
      sl.visible = true;
      const on = look(sock).includes(sl);
      const c = items.find(i => i.k === 'C'), cl = c.mesh.userData.light;
      const before = look(c).includes(cl);
      room.remove(c.mesh); room.remove(cl);   // picked up
      const after = look(c).includes(cl);
      return [dark, lit, off, on, before, after];
    })()""")
    assert got == [False, True, False, True, True, False], got
    assert page.errors == []


def test_far_lamps_fade_out_in_the_fog_and_only_lamps_in_view_count(site, browser):
    page = open_game(site, browser)
    got = page.evaluate("""(() => {
      G.mode = 'sub'; const at = (x, y, z, yaw) => { sub.pos.set(x, y, z); sub.yaw = yaw; drawSub(1); camera.updateMatrixWorld();
        seaLamps.update(camera); return seaLamps.found.map(f => [f.o.color.getHexString(), Math.round(f.w * 100) / 100]); };
      return { facing: at(150, -28, -160, 0), away: at(150, -28, -160, Math.PI), far: at(150, -28, 20, 0) };
    })()""")
    # Facing the iceberg cave from 50 m its lamp is full; turned away it lights nothing in view.
    assert got["facing"] == [["5fd0ff", 1]], got
    assert ["5fd0ff", 1] not in got["away"], got
    # From over 200 m away its light falls deep in the fog: none of it reaches the picture.
    assert all(c != "5fd0ff" for c, _ in got["far"]), got
    assert page.errors == []


def test_the_slots_are_enough_in_every_cave_and_in_the_sea(site, browser):
    page = open_game(site, browser)
    caves = page.evaluate(CAVES)
    sea = page.evaluate(SEA)
    print("caves [lamps, most in view, brightest left out]:", caves, "sea:", sea)
    # A lamp left out of the slots would light only what lies in thick fog: under a tenth of its
    # light, of which under 15 % gets through the fog.
    assert all(d < 0.1 for _, _, d in caves.values()), caves
    assert sea[1] == 0, sea
    assert page.errors == []
