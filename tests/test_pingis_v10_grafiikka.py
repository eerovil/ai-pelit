"""Pingis v4 (#594): the 3D games' nicer graphics — tone mapping, the shared sky with clouds over
low walls, glowing lamps, soft shadows — and a slow phone gives up the glow first.
v5 (#627): the graphics come from lib/grafiikka-2, which steps itself down on a slow phone; the
game's own tune() waits until the library has nothing left to drop, so the two never cut the
picture twice for one slowness.
v6 (#655): lib/grafiikka-3, against z-fighting: Eero saw "paljon z-fighting flickeriä" in the 3D
games. Reversed depth into a float depth buffer, a near distance of 30 cm, and everything lying on
another surface a layer of the library."""
import pytest

from test_pingis_v10 import go, open_game


def ready(site, context, **kw):
    page = open_game(site, context, **kw)
    if page.evaluate("!V3 || !V3.gfx"):
        pytest.skip("this Chromium has no WebGL")
    # The library judges its own frames; headless Chromium is slow and a test host may be loaded, so
    # hold its clock at 60 a second (#655: Hiihto v17 saw a loaded host step it down).
    page.evaluate("(() => { let t = 0; V3.gfx.now = () => (t += 16); V3.gfx.tier(0); })()")
    return page


def test_the_graphics_come_from_grafiikka_3(site, context):
    page = ready(site, context)
    assert page.evaluate("[...document.scripts].some(s => s.src.endsWith('/lib/grafiikka-3/grafiikka.js'))")
    assert not page.evaluate("[...document.scripts].some(s => /grafiikka-[12]/.test(s.src))")
    assert page.evaluate("AiPelitGrafiikka.version") == 3
    assert page.evaluate("V3.gfx.tier()") == 0


def test_reversed_depth_into_a_float_depth_buffer_and_a_near_distance_of_30_cm(site, context):
    page = ready(site, context)
    go(page)
    page.wait_for_timeout(300)
    assert page.evaluate("V3.gfx.depthInfo()") == {"reversed": True, "float": True, "near": 0.3, "far": 80}
    assert page.errors == []


def test_nothing_drawn_comes_nearer_than_the_near_distance(site, context):
    """The near bat at its nearest to the camera (furthest back, at its lowest and highest, at the
    sides) and the camera of each shape: the bat's middle stays more than 0.5 m in front of the camera,
    so with its 10 cm blade and handle it is never cut by the 30 cm near plane."""
    page = ready(site, context)
    got = page.evaluate("""() => { let least = 9; const p = new THREE.Vector3();
      for (const [w, h] of [[360, 740], [740, 360], [360, 640]]) { placeCamera(0, w / h); V3.camera.updateMatrixWorld(true);
        for (const x of [-1.15, 0, 1.15]) for (const y of [0.04, 0.15, 0.6]) {
          p.set(x, y, HL + 1.05).applyMatrix4(V3.camera.matrixWorldInverse); least = Math.min(least, -p.z); } }
      return least; }""")
    assert got > 0.5, got
    assert page.errors == []


# Which rank each flat thing got (library rank : draw order : offset factor : offset units), and any
# material in the scene with an offset of its own (the library marks each of its layers).
LAYERS = """() => { const out = { own: [], kinds: {} };
  V3.scene.traverse(o => { if (!o.isMesh) return; const m = o.material;
    if (m.polygonOffset && m.userData.gfxLayer === undefined) out.own.push(o.geometry.type);
    const k = o.userData.flat; if (!k) return;
    const v = [m.userData.gfxLayer, o.renderOrder, m.polygonOffsetFactor, m.polygonOffsetUnits].join(':');
    (out.kinds[k] = out.kinds[k] || new Set()).add(v); });
  for (const k in out.kinds) out.kinds[k] = [...out.kinds[k]].sort();
  return out; }"""


def test_everything_lying_on_another_surface_is_a_layer_of_the_library(site, context):
    """The floor's boards, the walls' stripes, the table's white lines and the ball's shadow are layers
    of lib/grafiikka-3, the shadow above the lines and boards it may lie on, and nothing in the scene
    sets an offset of its own."""
    page = ready(site, context)
    go(page)
    page.wait_for_timeout(300)
    got = page.evaluate(LAYERS)
    assert got["own"] == [], got["own"]
    want = {"board": 1, "stripe": 1, "line": 1, "shadow": 2}
    assert sorted(got["kinds"]) == sorted(want), got["kinds"]
    for k, rank in want.items():
        assert got["kinds"][k] == [f"{rank}:{rank}:{-rank}:{-4 * rank}"], (k, got["kinds"][k])
    # Counted: 47 boards, 4 stripes, 5 table lines, 1 shadow.
    n = page.evaluate("(() => { const n = {}; V3.scene.traverse(o => { const k = o.userData.flat; if (k) n[k] = (n[k] || 0) + 1; }); return n; })()")
    assert n == {"board": 47, "stripe": 4, "line": 5, "shadow": 1}, n
    # The net's tape is not a layer: the lines have a white of their own.
    assert page.evaluate("(() => { let ok = true; V3.scene.traverse(o => { if (o.isMesh && o.geometry.parameters && o.geometry.parameters.height === 0.015 && o.material.polygonOffset) ok = false; }); return ok; })()")
    assert page.errors == []


def test_without_the_library_the_same_offsets_by_hand(site, context):
    """A phone where the shared graphics did not load: the game gives each layer the library's offset
    and draw order itself."""
    page = open_game(site, context)
    if page.evaluate("!V3"):
        pytest.skip("this Chromium has no WebGL")
    got = page.evaluate("""() => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial());
      V3.gfx = null; layer(m, 2); return [m.renderOrder, m.material.polygonOffset, m.material.polygonOffsetFactor, m.material.polygonOffsetUnits]; }""")
    assert got == [2, True, -2, -8], got
    assert page.errors == []


def test_a_point_behind_the_camera_is_behind(site, context):
    """With reversed depth a point behind the camera projects below 0, not above 1 (Yöajo v22's helper
    find): project3d judges it in the camera's own space."""
    page = ready(site, context)
    go(page)
    page.wait_for_timeout(300)
    got = page.evaluate("""() => { V3.camera.updateMatrixWorld(true); const s = V3.view === 0 ? 1 : -1, z = V3.camera.position.z;
      return [project3d(0, 0, 0).behind, project3d(0, 1, z + s * 2).behind, project3d(0, 1, z - s * 0.5).behind]; }""")
    assert got == [False, True, False], got
    assert page.errors == []


def test_the_shared_graphics_are_on(site, context):
    page = ready(site, context)
    assert page.evaluate("V3.renderer.toneMapping") == 7   # THREE.NeutralToneMapping
    assert page.evaluate("V3.gfx.bloom()") is True
    page.evaluate("V3.renderer.render(V3.scene, V3.camera)")
    # The library draws the sky because the background is a colour equal to the fog's.
    assert page.evaluate("V3.gfx.sky.parent === V3.scene")
    assert page.evaluate("V3.scene.background.equals(V3.scene.fog.color)")
    # Soft shadows: the sun casts them, the table and the players cast them onto the floor.
    assert page.evaluate("V3.renderer.shadowMap.enabled")
    assert page.evaluate("V3.scene.children.some(o => o.isDirectionalLight && o.castShadow && o.shadow.radius >= 3)")
    # Something brighter than white glows (the lamps).
    assert page.evaluate("V3.scene.children.some(o => o.material && o.material.isMeshBasicMaterial && o.material.color.r > 1)")
    go(page)
    page.wait_for_timeout(600)
    assert page.evaluate("(() => { let n = 0; V3.figs[1].g.traverse(o => { if (o.isMesh && o.castShadow) n++; }); return n; })()") > 0
    assert page.errors == []


def test_the_sky_shows_over_the_far_wall(site, context):
    """Portrait play: the top of the picture is sky, not wall."""
    page = ready(site, context)
    go(page)
    page.wait_for_timeout(600)
    top = page.evaluate("project3d(0, FLOOR + WALL_H, -8).y")
    assert top > 120, top   # the wall's top edge is well below the score box


def tune_run(page, frame_ms, windows, tier=3):
    """tune() fed 2.5 s stretches of frame_ms frames with the library at the given step."""
    return page.evaluate("""([ms, n, tier]) => { V3.tuned = false; V3.warm = false; V3.frames = V3.ms = 0;
        V3.renderer.setPixelRatio(2); V3.renderer.shadowMap.enabled = true; V3.gfx.tier(0); V3.gfx.tier(tier); const out = [];
        const per = Math.ceil(2500 / ms);   // frames in one 2.5 s stretch
        for (let k = 0; k < n; k++) { for (let i = 0; i < per; i++) tune(ms);
          out.push([V3.gfx.tier(), V3.renderer.getPixelRatio(), V3.renderer.shadowMap.enabled]); }
        return [out, V3.tuned]; }""", [frame_ms, windows, tier])


def test_tune_waits_until_the_library_has_nothing_left_to_drop(site, context):
    """v5 (#627): while the library still has a step to go, tune() cuts nothing and measures
    nothing, so one slowness is not cut twice (the library's own steps come first)."""
    page = ready(site, context)
    for tier in (0, 1, 2):
        got, tuned = tune_run(page, 50, 5, tier)
        assert got[-1] == [tier, 2, True] and not tuned, (tier, got)
        assert page.evaluate("V3.frames === 0 && V3.ms === 0 && V3.warm === false")
    assert page.errors == []


def test_at_the_last_step_a_slow_phone_loses_pixels_then_shadows(site, context):
    page = ready(site, context)
    # 20 a second: the first stretch only warms up; then 1.5, 1, and at last the shadows.
    got, tuned = tune_run(page, 50, 4)
    assert got == [[3, 2, True], [3, 1.5, True], [3, 1, True], [3, 1, False]], got
    assert tuned
    # 25 a second: below 27, so the pixels go, but it keeps the shadows.
    got, tuned = tune_run(page, 40, 4)
    assert got[-1] == [3, 1, True] and tuned, got
    assert page.errors == []


def test_a_phone_at_27_or_more_keeps_its_pixels_and_shadows(site, context):
    """A fast phone, or one whose screen battery saving holds at 30 a second."""
    page = ready(site, context)
    for ms in (16, 33.4):
        got, tuned = tune_run(page, ms, 3)
        assert got[-1] == [3, 2, True] and tuned, (ms, got)
    assert page.errors == []


def test_the_glow_stays_off_once_the_library_stepped(site, context):
    """tune() never turns the glow back on, and the library's step stays where it went."""
    page = ready(site, context)
    got = page.evaluate("""(() => { V3.gfx.tier(1); V3.tuned = false; V3.warm = false; V3.frames = V3.ms = 0;
        for (let i = 0; i < 200; i++) tune(50); return [V3.gfx.tier(), V3.gfx.bloom()]; })()""")
    assert got == [1, False], got
    assert page.errors == []


def test_a_slow_phone_steps_the_library_down_mid_play(site, context):
    """At about 16 frames a second the library drops to drawing nothing extra, and play goes on."""
    page = ready(site, context)
    go(page)
    page.evaluate("(() => { let t = 0; V3.gfx.now = () => (t += 60); })()")
    page.wait_for_function("V3.gfx.tier() === 3", timeout=20000)
    assert page.evaluate("V3.gfx.bloom()") is False
    page.wait_for_timeout(500)
    assert page.evaluate("V3.gfx.tier()") == 3
    assert page.errors == []
