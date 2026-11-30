"""Yöajo v20 (#583): the 3D games' nicer graphics — tone mapping, the night sky, glow on the lights.
v21 (#630): lib/grafiikka-2, which steps itself down on a slow phone; the game's own tuning leaves the
glow to the library and only draws fewer pixels.
v22 (#655): lib/grafiikka-3, against z-fighting: Eero saw "paljon z-fighting flickeriä" in the 3D games."""
import pytest

from test_yoajo_v22 import open_game


def ready(site, context):
    page = open_game(site, context)
    page.wait_for_function("typeof V3 === 'object' && V3 && V3.scene")
    if page.evaluate("!V3.gfx"):
        pytest.skip("this Chromium has no WebGL")
    # A steady 60 frames a second for the library's own judge (#655): on a loaded test host its first
    # seconds can come out slow and step the library down (Hiihto v17 saw it). A test of the steps
    # sets its own clock after this.
    page.evaluate("(() => { let t = 0; V3.gfx.now = () => (t += 16); V3.gfx.tier(0); })()")
    return page


def test_the_shared_graphics_are_grafiikka_3(site, context):
    page = ready(site, context)
    assert page.evaluate("AiPelitGrafiikka.version") == 3
    page.evaluate("V3.gfx.tier(0)")
    assert page.evaluate("V3.renderer.toneMapping") == 7
    assert page.evaluate("V3.gfx.bloom()") is True
    page.evaluate("V3.renderer.render(V3.scene, V3.camera)")
    assert page.evaluate("V3.gfx.sky.parent === V3.scene")
    assert page.errors == []


def test_a_slow_phone_steps_the_library_down_to_nothing_added(site, context):
    """grafiikka-1 took a Redmi Note 5 to 13 frames a second in Yöajo (#630); at that rate grafiikka-2
    drops everything it adds and the drive goes on."""
    page = ready(site, context)
    page.evaluate("V3.gfx.tier(0)")
    page.evaluate("(() => { let t = 0; V3.gfx.now = () => (t += 75); })()")
    page.wait_for_function("V3.gfx.tier() === 3", timeout=20000)
    assert page.evaluate("[V3.gfx.bloom(), !!V3.gfx.sky.parent]") == [False, False]
    page.wait_for_timeout(300)
    assert page.errors == []


def test_the_games_own_tuning_leaves_the_glow_to_the_library(site, context):
    page = ready(site, context)
    got = page.evaluate("""(() => { V3.gfx.tier(0); mode = 'drive'; V3.tuned = false; V3.warm = true; V3.tt = V3.tn = 0;
        V3.renderer.setPixelRatio(2); const out = [];
        for (let k = 0; k < 2; k++) { for (let i = 0; i < 30; i++) tune(100);
          out.push(V3.renderer.getPixelRatio()); }
        mode = 'menu'; V3.gfx.tier(1); V3.gfx.tier(0);
        return [out, V3.gfx.bloom()]; })()""")
    # 10 fps: the pixel ratio drops at once, and the glow was never switched off for good, so the
    # library's own top step still has it.
    assert got == [[1.5, 1], True], got
    assert page.errors == []


def test_reversed_depth_into_a_float_depth_buffer_and_a_near_distance_of_30_cm(site, context):
    page = ready(site, context)
    page.evaluate("V3.renderer.render(V3.scene, V3.camera)")
    assert page.evaluate("V3.gfx.depthInfo()") == {"reversed": True, "float": True, "near": 0.3, "far": 900}
    assert page.errors == []


# Every leg's world: which ranks each flat thing on the road got, and any material with an offset of
# its own (the library marks each of its layers).
LAYERS = """() => { const out = { own: [], kinds: {} }; maxLeg = LEGS.length;
  const add = (k, o) => { const m = o.material, v = [m.userData.gfxLayer, o.renderOrder, m.polygonOffsetFactor, m.polygonOffsetUnits].join(':');
    (out.kinds[k] = out.kinds[k] || new Set()).add(v); };
  for (let n = 1; n <= LEGS.length; n++) { newLeg(n); mode = 'menu'; buildWorld();
    V3.world.traverse(o => { if (!o.isMesh) return;
      if (o.material.polygonOffset && o.material.userData.gfxLayer === undefined) out.own.push(n + ':' + o.type);
      if (o.userData.markings) add('paint', o);
      if (o.parent && o.parent.userData.arm) add('arm' + o.material.userData.gfxLayer, o);
      if (o.geometry.type === 'CircleGeometry' || o.geometry.type === 'RingGeometry' && o.material.side !== THREE.DoubleSide) add('hole', o);
      if (o.material.isMeshPhongMaterial && o.material.transparent) add('ice', o); });
    for (const r of V3.rails) r.traverse(o => { if (o.isMesh && o.scale.x === 9.4) add('plank', o); }); }
  for (const k in out.kinds) out.kinds[k] = [...out.kinds[k]].sort();
  return out; }"""


def test_everything_lying_on_the_road_is_a_layer_of_the_library_in_order(site, context):
    """Over every leg: the junction roads' gravel, asphalt and paint, the route's paint, the potholes,
    a level crossing's planks and the black ice are layers of lib/grafiikka-3, each rank above what
    it lies on, and no material in the world sets an offset of its own (v21's junction roads did)."""
    page = ready(site, context)
    got = page.evaluate(LAYERS)
    assert got["own"] == [], got["own"]
    want = {"arm1": 1, "arm2": 2, "arm3": 3, "paint": 3, "hole": 4, "plank": 4, "ice": 5}
    assert sorted(got["kinds"]) == sorted(want), got["kinds"]
    for k, rank in want.items():
        assert got["kinds"][k] == [f"{rank}:{rank}:{-rank}:{-4 * rank}"], (k, got["kinds"][k])
    assert page.errors == []


def test_without_the_library_the_same_offsets_by_hand(site, context):
    """A phone where the shared graphics did not load: the game gives each layer the library's offset
    and draw order itself."""
    page = ready(site, context)
    got = page.evaluate("""() => { V3.gfx = null; newLeg(5); leg.weather = 'kuiva'; mode = 'menu'; buildWorld(); const r = {};
      V3.world.traverse(o => { if (o.isMesh && o.parent && o.parent.userData.arm)
        r[o.renderOrder] = [o.material.polygonOffset, o.material.polygonOffsetFactor, o.material.polygonOffsetUnits]; });
      return r; }""")
    assert got == {"1": [True, -1, -4], "2": [True, -2, -8], "3": [True, -3, -12]}, got
    assert page.errors == []


def test_the_black_ice_lies_on_the_road_across_its_whole_width(site, context):
    """Every corner and triangle middle of every ice patch is 1–3 cm above the crowned road below it
    (helper check on #658: v21's flat sheet lay up to 8 mm under the road's middle)."""
    page = ready(site, context)
    got = page.evaluate("""() => { const out = { n: 0, bad: [] }; maxLeg = LEGS.length;
      for (let n = 1; n <= LEGS.length; n++) { newLeg(n); mode = 'menu'; buildWorld(); V3.world.updateMatrixWorld(true);
        let ground = null; const ice = [];
        V3.world.traverse(o => { if (o.userData.ground) ground = o; if (o.isMesh && o.material.userData.gfxLayer === 5) ice.push(o); });
        const ray = new THREE.Raycaster(), down = new THREE.Vector3(0, -1, 0);
        for (const m of ice) { const p = m.geometry.attributes.position, ix = m.geometry.index.array, pts = [];
          for (let i = 0; i < p.count; i++) pts.push(new THREE.Vector3().fromBufferAttribute(p, i));
          for (let t = 0; t < ix.length; t += 3) pts.push(pts[ix[t]].clone().add(pts[ix[t + 1]]).add(pts[ix[t + 2]]).divideScalar(3));
          for (const q of pts) { ray.set(new THREE.Vector3(q.x, q.y + 1, q.z), down); const h = ray.intersectObject(ground)[0];
            out.n++; const gap = h ? q.y - h.point.y : null; if (!(gap > 0.01 && gap < 0.03)) out.bad.push([n, gap]); } } }
      return out; }""")
    assert got["n"] > 100 and got["bad"] == [], got
    assert page.errors == []


def test_a_spot_behind_the_camera_has_no_screen_point(site, context):
    """The oncoming high beams' glare: a road spot behind the camera is not drawn (helper check on #658:
    with reversed depth v21's depth test let it through, mirrored)."""
    page = ready(site, context)
    got = page.evaluate("""() => { maxLeg = LEGS.length; newLeg(1); buildWorld(); mode = 'drive'; HOLD = true; things = [];
      P.s = 600; P.lat = LANE; draw3d(performance.now()); V3.renderer.render(V3.scene, V3.camera); V3.camera.updateMatrixWorld(true);
      return [V3.camera.reversedDepth === true || V3.camera._reversedDepth === true, !!screenOf(P.s + 40, -LANE, 0.6), screenOf(P.s - 20, -LANE, 0.6)]; }""")
    assert got == [True, True, None], got
    assert page.errors == []
