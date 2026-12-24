"""Pulkkamäki v8 (#596): the 3D games' nicer graphics (lib/grafiikka-2) — tone mapping, the shared
sky with clouds round the old dome's stars and moon, glowing lamps, a soft sled shadow, and the glow
is the first thing a slow phone gives up.
v9 (#670): lib/grafiikka-3, against z-fighting (#655: Eero saw "paljon z-fighting flickeriä" in the
3D games): reversed depth into a float depth buffer, a near distance of 0.3 m, and what lies on the
snow drawn as layers."""
import pytest

from conftest import turn
from test_pulkkamaki_v10 import go, open_game


HOT = """(() => { const lamps = [];
    V3.scene.traverse(o => { if (o.isPoints && o.material.vertexColors && !o.material.transparent) lamps.push(o.material.color.r); });
    const m = V3.sky.userData.moon.material.color, n = V3.santa.children.find(c => c.isMesh).material.color;
    return [lamps.length, Math.max(0, ...lamps), Math.max(m.r, m.g, m.b), Math.max(n.r, n.g, n.b)]; })()"""


def ready(site, context):
    page = open_game(site, context)
    if page.evaluate("!V3 || !V3.gfx"):
        pytest.skip("this Chromium has no WebGL")
    # The library steps itself down on slow frames; a busy test machine must not do that here: a
    # steady 60 frames a second for its judge (#655). A test of the steps sets its own clock after.
    page.evaluate("(() => { let t = 0; const g = V3.gfx; g.now = () => (t += 16); g.tier(0); })()")
    return page


def test_the_shared_graphics_are_on_and_the_old_dome_keeps_only_stars_and_moon(site, context):
    page = ready(site, context)
    go(page)
    page.wait_for_timeout(400)
    assert page.evaluate("V3.renderer.toneMapping") == 7   # NeutralToneMapping
    assert page.evaluate("V3.gfx.bloom()") is True
    page.evaluate("V3.renderer.render(V3.scene, V3.camera)")
    assert page.evaluate("V3.gfx.sky.parent === V3.scene")
    # The library's sky starts at the fog colour, so the background matches it.
    assert page.evaluate("V3.scene.background.equals(V3.scene.fog.color)")
    assert page.evaluate("V3.sky.material.visible === false && V3.sky.userData.moon.visible")
    u = "V3.gfx.sky.material.uniforms"
    assert page.evaluate(f"{u}.uZen.value.getHexString(THREE.SRGBColorSpace)") == "0d1534"
    assert 0 < page.evaluate(f"{u}.uClouds.value") < 1
    assert page.errors == []


def test_the_skys_glow_sits_round_the_moon_disc(site, context):
    page = ready(site, context)
    page.evaluate("V3.renderer.render(V3.scene, V3.camera)")
    got = page.evaluate("V3.gfx.sky.material.uniforms.uSun.value.dot(V3.sky.userData.moon.position.clone().normalize())")
    assert got > 0.999, got
    assert page.errors == []


def test_lamps_and_moon_are_brighter_than_white_so_they_glow(site, context):
    page = ready(site, context)
    go(page)
    got = page.evaluate(HOT)
    assert got[0] > 0 and got[1] > 1 and got[2] > 1 and got[3] > 1, got
    assert page.errors == []


def test_a_new_hill_takes_the_old_hills_lights_off_the_glow_list(site, context):
    page = ready(site, context)
    go(page)
    page.wait_for_timeout(300)
    count = """(() => { let lamps = 0;
        V3.scene.traverse(o => { if (o.isPoints && o.material.vertexColors && !o.material.transparent) lamps++; });
        return [GLOWS.length, lamps]; })()"""
    first = page.evaluate(count)
    assert first[1] > 0 and first[0] == first[1] + 2, first   # each lamp group, the moon and the nose
    for _ in range(3):
        page.evaluate("buildWorld(V3.hill)")
    assert page.evaluate(count) == first
    # The kept entries still switch: the moon goes back to v7's colour and glows again.
    # (In one call: the next frame sets the glow back for this step.)
    off_on = """(() => { const m = V3.sky.userData.moon.material.color; setGlow(false); const off = m.getHex();
        setGlow(true); return [off, Math.max(m.r, m.g, m.b)]; })()"""
    off, on = page.evaluate(off_on)
    assert off == 0xf6f1d8 and on > 1, (off, on)
    assert page.errors == []


def test_the_sled_shadow_fades_at_its_edge(site, context):
    page = ready(site, context)
    go(page)
    page.wait_for_timeout(300)
    assert page.evaluate("[...V3.rigs.values()].every(r => !!r.userData.shadow.material.alphaMap)")
    assert page.errors == []


def test_a_slow_phone_turns_the_glow_off_before_the_pixel_ratio(site, context):
    page = ready(site, context)
    got = page.evaluate("""(() => { V3.tuned = false; V3.warm = true; V3.tt = V3.tn = 0;
        V3.renderer.setPixelRatio(2); const out = [];
        for (let k = 0; k < 2; k++) { for (let i = 0; i < 30; i++) tune(100);
          out.push([V3.gfx.bloom(), V3.renderer.getPixelRatio()]); }
        return out; })()""")
    assert got == [[False, 2], [False, 1.5]], got
    assert page.errors == []


@pytest.mark.parametrize("fps", [60, 30])
def test_a_fast_phone_keeps_the_glow(site, context, fps):
    page = ready(site, context)
    got = page.evaluate(f"""(() => {{ V3.tuned = false; V3.warm = true; V3.tt = V3.tn = 0;
        for (let i = 0; i < 200; i++) tune(1000 / {fps});
        return [V3.gfx.bloom(), V3.tuned]; }})()""")
    assert got == [True, True], got
    assert page.errors == []


def test_without_the_library_the_game_plays_as_before_and_no_light_is_brighter_than_white(site, context):
    context.route("**/lib/grafiikka-3/*", lambda route: route.fulfill(status=404, body=""))
    page = open_game(site, context)
    if page.evaluate("!V3"):
        pytest.skip("this Chromium has no WebGL")
    go(page)
    page.wait_for_timeout(300)
    got = page.evaluate("""(() => { let hot = 0;
        V3.scene.traverse(o => { if (o.isPoints && o.material.vertexColors
          && Math.max(...o.geometry.attributes.color.array) > 1) hot++; });
        const m = V3.sky.userData.moon.material.color;
        return [!!V3.gfx, V3.sky.material.visible, hot, Math.max(m.r, m.g, m.b) <= 1, V3.renderer.toneMapping]; })()""")
    assert got == [False, True, 0, True, 0], got
    got = page.evaluate(HOT)
    assert got[0] > 0 and max(got[1:]) <= 1, got
    assert page.errors == []


def test_turning_the_phone_sideways_keeps_the_graphics_and_the_run(site, context):
    page = ready(site, context)
    go(page)
    page.wait_for_timeout(500)
    s0 = page.evaluate("me.s")
    turn(page, {"width": 740, "height": 360})
    page.wait_for_timeout(600)
    assert page.evaluate("mode") == "run" and page.evaluate("me.s") > s0
    assert page.evaluate("V3.gfx.bloom() && V3.gfx.sky.parent === V3.scene")
    assert page.errors == []


def test_on_the_librarys_last_step_the_old_dome_sky_and_v7s_light_colours_come_back(site, context):
    page = ready(site, context)
    go(page)
    page.wait_for_timeout(300)
    assert page.evaluate("V3.sky.material.visible") is False
    # A slow phone: 60 ms frames take the library to its last step, which draws no sky of its own.
    page.evaluate("(() => { let t = 0; V3.gfx.now = () => (t += 60); })()")
    page.wait_for_function("V3.gfx.tier() === 3", timeout=20000)
    page.wait_for_timeout(200)
    assert page.evaluate("V3.sky.material.visible && V3.sky.userData.moon.visible")
    assert page.evaluate("V3.gfx.sky.parent") is None
    # The game's own tone mapping is back, so no light is brighter than white: v7's colours.
    got = page.evaluate(HOT)
    assert got[0] > 0 and max(got[1:]) <= 1, got
    assert page.evaluate("V3.sky.userData.moon.material.color.getHex()") == 0xf6f1d8
    assert page.errors == []


def test_the_shared_graphics_are_grafiikka_3_with_reversed_float_depth_and_a_near_of_30_cm(site, context):
    page = ready(site, context)
    go(page)
    page.wait_for_timeout(300)
    assert page.evaluate("AiPelitGrafiikka.version") == 3
    page.evaluate("V3.renderer.render(V3.scene, V3.camera)")
    assert page.evaluate("V3.gfx.depthInfo()") == {"reversed": True, "float": True, "near": 0.3, "far": 900}
    assert page.errors == []


# Every hill's world and the sleds on it: which ranks each flat thing on the snow got, and any
# material with an offset of its own (the library marks each of its layers).
LAYERS = """() => { const out = { own: [], kinds: {}, snow: [] };
  const add = (k, o) => { const ms = [].concat(o.material);
    for (const m of ms) (out.kinds[k] = out.kinds[k] || new Set()).add([m.userData.gfxLayer, o.renderOrder, m.polygonOffsetFactor, m.polygonOffsetUnits].join(':')); };
  const look = () => V3.scene.traverse(o => { if (!o.isMesh) return;
      for (const m of [].concat(o.material)) if (m.polygonOffset && m.userData.gfxLayer === undefined) out.own.push(o.type);
      if (o.userData.kickers) add('kick', o);
      if (o.material.color && o.material.color.getHex() === 0x7a8ec0) add('track', o);
      if (Array.isArray(o.material) && o.material.some(m => m.map === V3.snowTex[0])) out.snow.push(o.material.map(m => m.userData.gfxLayer === undefined && !m.polygonOffset));
    });
  for (let n = 1; n <= HILLS.length; n++) { buildWorld(buildHill(n)); for (const sl of sleds) layTrail(V3.hill, sl); look(); }
  for (const r of V3.rigs.values()) add('shadow', r.userData.shadow);
  for (const k in out.kinds) out.kinds[k] = [...out.kinds[k]].sort();
  return out; }"""


def test_everything_lying_on_the_snow_is_a_layer_of_the_library_in_order(site, context):
    """Over every hill: the jumps' ramps (their foot is the snow), the old and new runner tracks (they
    climb the ramps too) and the sled's shadow are layers of lib/grafiikka-3, each rank above what it
    lies on; the snow is none, and no material sets an offset of its own (v8's tracks did)."""
    page = ready(site, context)
    go(page)
    page.wait_for_timeout(400)
    got = page.evaluate(LAYERS)
    assert got["own"] == [], got["own"]
    assert len(got["snow"]) == 7 and all(all(x) for x in got["snow"]), got["snow"]
    want = {"kick": 1, "track": 2, "shadow": 3}
    assert sorted(got["kinds"]) == sorted(want), got["kinds"]
    for k, rank in want.items():
        assert got["kinds"][k] == [f"{rank}:{rank}:{-rank}:{-4 * rank}"], (k, got["kinds"][k])
    assert page.errors == []


def test_without_the_library_the_same_offsets_by_hand(site, context):
    """A phone where the shared graphics did not load: the game gives each layer the library's offset
    and draw order itself."""
    context.route("**/lib/grafiikka-3/*", lambda route: route.fulfill(status=404, body=""))
    page = open_game(site, context)
    if page.evaluate("!V3"):
        pytest.skip("this Chromium has no WebGL")
    go(page)
    page.wait_for_timeout(400)
    got = page.evaluate("""() => { const r = {}, put = (k, o) => { r[k] = [o.renderOrder, o.material.polygonOffset, o.material.polygonOffsetFactor, o.material.polygonOffsetUnits]; };
      buildWorld(buildHill(2));
      V3.scene.traverse(o => { if (!o.isMesh) return; if (o.userData.kickers) put('kick', o);
        if (o.material.color && o.material.color.getHex() === 0x7a8ec0) put('track', o); });
      put('shadow', [...V3.rigs.values()][0].userData.shadow);
      return r; }""")
    assert got == {"kick": [1, True, -1, -4], "track": [2, True, -2, -8], "shadow": [3, True, -3, -12]}, got
    assert page.errors == []


# Through the rider's eyes: the rider alone (in white, on black) drawn twice from the eye camera, with
# near at v8's 0.05 m and at v9's 0.3 m. Any part between the two would show in the first only.
EYES = """([grab, push, tilt, far]) => {
  const R = V3.renderer, cam = V3.camera, rig = rigFor(me), u = rig.userData, parent = rig.parent;
  me.air = grab; me.grab = grab; me.pushT = push; me.tilt = tilt; u.gk = grab ? 1 : 0;
  V3.view = 'fp'; poseRig(rig, hill, me); eyeCamera(hill, me, cam); cam.updateMatrixWorld(true);
  const w = 180, rt = new THREE.WebGLRenderTarget(w, Math.round(w / cam.aspect));
  const buf = new Uint8Array(rt.width * rt.height * 4), sc = new THREE.Scene(), c0 = R.getClearColor(new THREE.Color()), a0 = R.getClearAlpha();
  sc.overrideMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff }); sc.add(rig);
  const draw = near => { cam.near = near; cam.updateProjectionMatrix(); R.setRenderTarget(rt); R.setClearColor(0x000000, 1); R.clear();
    R.render(sc, cam); R.readRenderTargetPixels(rt, 0, 0, rt.width, rt.height, buf); R.setRenderTarget(null);
    return buf.slice(); };
  const a = draw(0.05), b = draw(far || 0.3);
  let seen = 0, lost = 0;
  for (let i = 0; i < a.length; i += 4) { if (a[i] > 128) seen++; if (a[i] > 128 && b[i] < 128) lost++; }
  parent.add(rig); R.setClearColor(c0, a0); rt.dispose(); cam.near = 0.3; cam.updateProjectionMatrix();
  return [seen, lost]; }"""


@pytest.mark.parametrize("size", [(360, 740), (740, 360)])
def test_through_the_riders_eyes_nothing_in_sight_is_nearer_than_30_cm(site, context, size):
    """v9 moved the near distance from 0.05 m to 0.3 m: the legs, boots and sled's nose seen through
    the eyes are all further, sitting, pushing, leaning and in a Teräsmies."""
    page = open_game(site, context, *size)
    if page.evaluate("!V3 || !V3.gfx"):
        pytest.skip("this Chromium has no WebGL")
    go(page)
    page.wait_for_timeout(300)
    for pose in ([False, 0, 0], [False, 0.17, 0], [False, 0, 0.5], [False, 0, -0.5], [True, 0, 0], [True, 0, 0.5]):
        seen, lost = page.evaluate(EYES, pose + [0])
        # In a Teräsmies the legs are drawn up behind the eyes: none of the rider is in sight.
        assert (seen == 0 if pose[0] else seen > 200) and lost == 0, (pose, seen, lost)
    # The check sees a part cut off: the nearest one in sight is 0.8-1 m away (measured), so at 1.3 m
    # all of them are.
    seen, lost = page.evaluate(EYES, [False, 0, 0, 1.3])
    assert lost == seen > 200, (seen, lost)
    assert page.errors == []


def test_a_name_behind_the_camera_has_no_screen_point(site, context):
    """A friend's name over their sled: a sled behind the camera is not drawn (#655: with reversed
    depth v8's depth test let a point behind through, mirrored)."""
    page = ready(site, context)
    go(page)
    page.wait_for_timeout(300)
    got = page.evaluate("""() => { V3.renderer.render(V3.scene, V3.camera); V3.camera.updateMatrixWorld(true);
      const c = V3.camera;
      return [c.reversedDepth === true || c._reversedDepth === true, !!screenOf(hill, me.s + 20, me.x, me.y + 1),
        screenOf(hill, me.s - 15, me.x, me.y + 1)]; }""")
    assert got == [True, True, None], got
    assert page.errors == []
