"""Mölkky v6 (#592): the 3D games' nicer graphics — tone mapping, the shared sky with clouds, glow,
soft shadows and the lawn's texture. v7 (#625): from lib/grafiikka-2, whose own quality steps a slow
phone goes through first; only then does the game lower the pixel ratio and turn the shadows off.
v8 (#666): lib/grafiikka-3, against z-fighting (#655: Eero saw "paljon z-fighting flickeriä" in the 3D
games): reversed depth into a float depth buffer, the near plane at 0.3 m, and what lies on the lawn
as the library's layers."""
import pytest

from test_molkky_v11 import open_game


def ready(site, context):
    page = open_game(site, context)
    page.wait_for_function("typeof V3 === 'object' && V3 && V3.scene")
    if page.evaluate("!V3.gfx"):
        pytest.skip("this Chromium has no WebGL")
    # This host's software GPU is slow enough for the library to step itself down; a clock that
    # always says 60 frames a second keeps it at its top step, so each test sets the steps itself
    # (Hiihto v17 saw a loaded host step it down in the first seconds, #655).
    page.evaluate("(() => { let t = 0; V3.gfx.now = () => (t += 16); V3.gfx.tier(0); })()")
    return page


# Whether this GPU can draw into a float target; without one the library keeps the glow off.
FLOAT = "['EXT_color_buffer_half_float', 'EXT_color_buffer_float'].some(e => V3.renderer.extensions.has(e))"

# A phone whose GPU has no float render targets.
NO_FLOAT = """
for (const C of [window.WebGL2RenderingContext, window.WebGLRenderingContext]) {
  if (!C) continue;
  const get = C.prototype.getExtension;
  C.prototype.getExtension = function (name) { return /^EXT_color_buffer_(half_)?float$/.test(name) ? null : get.call(this, name); };
}
"""


def test_the_shared_graphics_are_on(site, context):
    page = ready(site, context)
    assert page.evaluate("[...document.scripts].some(s => s.src.endsWith('/lib/grafiikka-3/grafiikka.js'))")
    assert page.evaluate("[...document.scripts].some(s => /grafiikka-[12]\\//.test(s.src))") is False
    assert page.evaluate("AiPelitGrafiikka.version") == 3
    assert page.evaluate("V3.renderer.toneMapping") == 7  # NeutralToneMapping
    assert page.evaluate("V3.gfx.bloom()") is page.evaluate(FLOAT)
    page.evaluate("V3.renderer.render(V3.scene, V3.camera)")
    assert page.evaluate("V3.gfx.sky.parent === V3.scene")
    # The library's sky starts at the fog colour, so the background matches it.
    assert page.evaluate("V3.scene.background.equals(V3.scene.fog.color)")
    assert page.evaluate("V3.renderer.shadowMap.enabled")
    # No vignette: the library has none, and the game adds none.
    assert page.evaluate("document.documentElement.outerHTML.toLowerCase().includes('vignet')") is False
    assert page.errors == []


# Stretches of 2.5 s at 10 frames a second; after each, the library's step, glow, pixel ratio,
# shadows and whether the game is done tuning.
SLOW = """(steps) => { V3.tuned = false; V3.warm = true; V3.tt = V3.tn = 0; V3.tier = V3.gfx.tier();
    V3.renderer.setPixelRatio(2); const out = [];
    for (const k of steps) { if (k !== null) V3.gfx.tier(k); for (let i = 0; i < 25; i++) tune(100);
      out.push([V3.gfx.tier(), V3.gfx.bloom(), V3.renderer.getPixelRatio(), V3.renderer.shadowMap.enabled, !!V3.tuned]); }
    return out; }"""


def test_a_slow_phone_waits_for_the_library_then_gives_up_sharpness_then_shadows(site, context):
    page = ready(site, context)
    page.click("#go")
    # The library steps 0 -> 1 -> 3 (as it does on a slow phone); the game does nothing of its own
    # while the library is still stepping, and each stretch with a new step only warms up.
    got = page.evaluate(SLOW, [0, 1, None, 3, None, None, None])
    assert got == [
        [0, page.evaluate(FLOAT), 2, True, False],
        [1, False, 2, True, False],
        [1, False, 2, True, False],
        [3, False, 2, True, False],
        [3, False, 1.5, True, False],
        [3, False, 1, True, False],
        [3, False, 1, False, True],
    ], got
    assert page.errors == []


def test_a_library_that_keeps_its_step_gets_one_stretch_then_the_game_steps(site, context):
    page = ready(site, context)
    page.click("#go")
    # The library judges medians, so a phone with regular hitches can be slow on average while the
    # library keeps its top step. The game waits one slow stretch for it, then lowers sharpness and
    # the shadows itself; it never turns the glow off itself.
    f = page.evaluate(FLOAT)
    got = page.evaluate(SLOW, [0, None, None, None])
    assert got == [[0, f, 2, True, False], [0, f, 1.5, True, False], [0, f, 1, True, False], [0, f, 1, False, True]], got
    assert page.errors == []


def test_a_phone_that_slows_down_later_still_gets_the_games_steps(site, context):
    page = ready(site, context)
    page.click("#go")
    got = page.evaluate("""(() => { V3.tuned = false; V3.warm = true; V3.tt = V3.tn = 0; V3.tier = 0;
        V3.renderer.setPixelRatio(2);
        for (let i = 0; i < 400; i++) tune(16);
        const fast = [V3.renderer.getPixelRatio(), !!V3.tuned];
        // Two slow stretches: the library's turn, then the game's step.
        V3.tt = V3.tn = 0; for (let i = 0; i < 50; i++) tune(100);
        return [fast, V3.renderer.getPixelRatio()]; })()""")
    assert got == [[2, False], 1.5], got
    assert page.errors == []


def test_a_fast_phone_keeps_everything(site, context):
    page = ready(site, context)
    page.click("#go")
    got = page.evaluate("""(() => { V3.tuned = false; V3.warm = false; V3.tt = V3.tn = 0;
        V3.renderer.setPixelRatio(2);
        for (let i = 0; i < 400; i++) tune(16);
        const top = [V3.gfx.bloom(), V3.renderer.getPixelRatio(), V3.renderer.shadowMap.enabled, !!V3.tuned];
        // Fast at the library's last step too: everything stays, and the game keeps measuring.
        V3.gfx.tier(3); for (let i = 0; i < 400; i++) tune(16);
        return [top, V3.renderer.getPixelRatio(), V3.renderer.shadowMap.enabled, !!V3.tuned]; })()""")
    assert got == [[page.evaluate(FLOAT), 2, True, False], 2, True, False], got
    assert page.errors == []


def test_a_phone_fast_at_the_librarys_last_step_that_slows_down_later_still_steps(site, context):
    page = ready(site, context)
    page.click("#go")
    # Review of #633: at step 3 a fast phone that slows down later (heat) must still lower sharpness,
    # and a fast stretch ends the library's turn, so a later slow spell at step 0 gives it one again.
    got = page.evaluate("""(() => { V3.tuned = false; V3.warm = true; V3.tt = V3.tn = 0;
        V3.gfx.tier(3); V3.tier = 3; V3.renderer.setPixelRatio(2);
        for (let i = 0; i < 500; i++) tune(16);
        V3.tt = V3.tn = 0; for (let i = 0; i < 25; i++) tune(100);
        const hot = V3.renderer.getPixelRatio();
        V3.gfx.tier(0); V3.tier = 0; V3.waited = true; V3.renderer.setPixelRatio(2);
        V3.tt = V3.tn = 0; for (let i = 0; i < 500; i++) tune(16);
        V3.tt = V3.tn = 0; for (let i = 0; i < 25; i++) tune(100);
        return [hot, V3.renderer.getPixelRatio(), !!V3.waited]; })()""")
    assert got == [1.5, 2, True], got
    assert page.errors == []


def test_a_phone_between_22_and_27_fps_keeps_its_shadows_but_keeps_measuring(site, context):
    page = ready(site, context)
    page.click("#go")
    got = page.evaluate("""(() => { V3.tuned = false; V3.warm = true; V3.tt = V3.tn = 0;
        V3.gfx.tier(3); V3.tier = 3; V3.renderer.setPixelRatio(1);
        for (let i = 0; i < 100; i++) tune(40);
        const mid = [V3.renderer.shadowMap.enabled, !!V3.tuned];
        V3.tt = V3.tn = 0; for (let i = 0; i < 25; i++) tune(100);
        return [mid, V3.renderer.shadowMap.enabled, !!V3.tuned]; })()""")
    assert got == [[True, False], False, True], got
    assert page.errors == []


def test_the_menu_does_not_count_as_play(site, context):
    page = ready(site, context)
    got = page.evaluate("""(() => { V3.tuned = false; V3.warm = true; V3.tt = V3.tn = 0;
        for (let i = 0; i < 60; i++) tune(100);
        return [phase, V3.gfx.bloom()]; })()""")
    assert got == ["menu", page.evaluate(FLOAT)], got
    assert page.errors == []


def test_a_phone_that_stalls_counts_as_slow_but_a_hidden_page_does_not(site, context):
    page = ready(site, context)
    page.click("#go")
    got = page.evaluate("""(() => { V3.tuned = false; V3.warm = true; V3.tt = V3.tn = 0;
        V3.tier = 3; V3.gfx.tier(3); V3.renderer.setPixelRatio(2);
        for (let i = 0; i < 6; i++) tune(900);
        const stalled = V3.renderer.getPixelRatio() < 2;
        V3.renderer.setPixelRatio(2); V3.tuned = false; V3.warm = true; V3.tt = V3.tn = 0;
        for (let i = 0; i < 200; i++) tune(i % 50 ? 16 : 5000);
        return [stalled, V3.renderer.getPixelRatio()]; })()""")
    assert got == [True, 2], got
    assert page.errors == []


def test_a_phone_without_float_targets_plays_without_glow_and_tunes_the_rest(site, context):
    context.add_init_script(NO_FLOAT)
    page = ready(site, context)
    assert page.evaluate(FLOAT) is False
    assert page.evaluate("[V3.gfx.bloom(), V3.gfx.bloom(true)]") == [False, False]
    page.click("#go")
    # A whole throw, drawn frame by frame.
    got = page.evaluate("""(() => { turn = 0; toAim(); doThrow({ x: 0, d: 3.4, st: 0 }, true);
        for (let i = 0; i < 2400 && phase === 'fly'; i++) { update(DT); if (i % 24 === 0) draw(); }
        draw(); return [phase !== 'fly', V3.renderer.info.render.frame > 0]; })()""")
    assert got == [True, True], got
    # Once the library has given up everything, the game lowers the pixel ratio.
    got = page.evaluate("""(() => { V3.tuned = false; V3.warm = true; V3.tt = V3.tn = 0; V3.gfx.tier(3); V3.tier = 3;
        V3.renderer.setPixelRatio(2); for (let i = 0; i < 30; i++) tune(100);
        return [V3.gfx.bloom(), V3.renderer.getPixelRatio()]; })()""")
    assert got == [False, 1.5], got
    assert page.errors == []


def test_reversed_depth_into_a_float_depth_buffer_and_a_near_distance_of_30_cm(site, context):
    page = ready(site, context)
    page.evaluate("V3.renderer.render(V3.scene, V3.camera)")
    assert page.evaluate("V3.gfx.depthInfo()") == {"reversed": True, "float": True, "near": 0.3, "far": 200}
    assert page.evaluate("V3.camera.reversedDepth") is True
    assert page.errors == []


# Every drawn thing in the scene with a polygon offset or a layer rank: its name, the library's rank,
# its draw order and its offsets.
LAYERS = """() => { const name = new Map([[V3.rope, 'rope'], [V3.lake, 'lake'], [V3.ring, 'ring'], [V3.aimLine, 'aim']]);
  const out = [];
  V3.scene.traverse(o => { if (!o.material) return;
    for (const m of [].concat(o.material)) if (m.polygonOffset || m.userData.gfxLayer !== undefined || (o.renderOrder && o !== (V3.gfx && V3.gfx.sky)))
      out.push([name.get(o) || o.type, m.userData.gfxLayer === undefined ? null : m.userData.gfxLayer, o.renderOrder,
        m.polygonOffset, m.polygonOffsetFactor, m.polygonOffsetUnits]); });
  return out.sort(); }"""


def test_everything_lying_on_the_lawn_is_a_layer_of_the_library(site, context):
    """The throwing rope, the lake, the landing ring and the aim line lie on the lawn: each is a layer of
    lib/grafiikka-3 one rank above it, and nothing else in the scene sets an offset of its own."""
    page = ready(site, context)
    page.click("#go")
    got = page.evaluate(LAYERS)
    assert got == sorted([[k, 1, 1, True, -1, -4] for k in ("rope", "lake", "ring", "aim")]), got
    # Each layer has a material of its own, never the lawn's.
    assert page.evaluate("[V3.rope, V3.lake, V3.ring, V3.aimLine].every(m => !V3.scene.children.some(o => o !== m && o.material === m.material))")
    assert page.errors == []


def test_without_the_library_the_same_offsets_by_hand(site, context):
    """A phone where the shared graphics did not load: the game gives each layer the library's offset
    and draw order itself."""
    context.route("**/lib/grafiikka-3/grafiikka.js", lambda route: route.abort())
    page = open_game(site, context)
    page.wait_for_function("typeof V3 === 'object' && V3 && V3.scene")
    assert page.evaluate("V3.gfx") is None
    got = page.evaluate(LAYERS)
    assert got == sorted([[k, None, 1, True, -1, -4] for k in ("rope", "lake", "ring", "aim")]), got
    page.click("#go")
    page.evaluate("V3.renderer.render(V3.scene, V3.camera)")
    assert page.errors == []


def test_a_point_behind_the_camera_has_no_screen_point(site, context):
    """With reversed depth a point behind the camera projects to a depth below 0; v7's `z > 1` test let
    it through, mirrored onto the middle of the screen. A pin's number there is not drawn, and a pin
    behind the camera is not in sight."""
    page = ready(site, context)
    page.click("#go")
    got = page.evaluate("""() => { camSnap(); draw3d(); V3.renderer.render(V3.scene, V3.camera);
      const p = world.pins[0], ahead = toScreen(p.x, p.y, PH / 2);
      // Straight behind the camera, as far as the look point is ahead of it.
      const bx = 2 * cam.x - cam.lx, by = 2 * cam.y - cam.ly, bz = 2 * cam.z - cam.lz, back = toScreen(bx, by, bz);
      // The raw projection v7 judged: below 0 with reversed depth, so its `z > 1` let the point through.
      const raw = new THREE.Vector3(bx, bz, -by).project(V3.camera).z;
      const g = Object.assign({}, cam), sees = seesAll(g);
      const y = p.y; p.y = cam.y - 1; const seesBehind = seesAll(g); p.y = y;
      return [ahead[2] > 0 && ahead[2] < 1, raw < 0, back[2] > 1, sees, seesBehind]; }""")
    assert got == [True, True, True, True, False], got
    assert page.errors == []
