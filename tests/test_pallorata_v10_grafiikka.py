"""Pallorata v6 (#593): the 3D games' nicer graphics — tone mapping, the shared sky with clouds, glow
and soft shadows, no vignette. v7 (#626): from lib/grafiikka-2, which steps itself down on a slow
phone (glow first); the game's own steps (sharpness, then shadows) wait until the library holds a
step, so the two do not both cut at once.
v8 (#667, #655): lib/grafiikka-3, against z-fighting: the 2 cm strip where two rows of different
colours overlap flickered far away."""
import pytest

from test_pallorata_v10 import open_game

# Whether this GPU can draw into a float target; without one the library keeps the glow off.
FLOAT = "['EXT_color_buffer_half_float', 'EXT_color_buffer_float'].some(e => renderer.extensions.has(e))"

# A phone whose GPU has no float render targets.
NO_FLOAT = """
for (const C of [window.WebGL2RenderingContext, window.WebGLRenderingContext]) {
  if (!C) continue;
  const get = C.prototype.getExtension;
  C.prototype.getExtension = function (name) { return /^EXT_color_buffer_(half_)?float$/.test(name) ? null : get.call(this, name); };
}
"""

# A steady 60 frames a second for the library's own judge (#655): on a loaded test host its first
# seconds can come out slow and step it down. Each test sets the step itself; a test of the
# library's steps sets its own clock after this.
FREEZE = "(() => { let t = 0; gfx.now = () => (t += 16); gfx.tier(0); })()"

# Starts a round and keeps the ball on the track.
RUN = """(() => { start(); window.keep = setInterval(() => { ball.aimX = row(Math.floor(-ball.z / 2)).cx; }, 16); })()"""

# Measured stretches of a phone at 10 fps, one per given step (the library set to it before the stretch): what is
# left after each stretch.
SLOW = """(steps => { Object.assign(perf, { tuned: false, warm: true, tt: 0, tn: 0, tier: gfx.tier() });
    renderer.setPixelRatio(2); const out = [];
    for (const n of steps) { gfx.tier(n); for (let i = 0; i < 30; i++) tune(100);
      out.push([gfx.tier(), renderer.getPixelRatio(), renderer.shadowMap.enabled, perf.tuned]); }
    return out; })"""


@pytest.fixture
def game(site, browser):
    ctx, page = open_game(site, browser)
    if page.evaluate("!gfx"):
        ctx.close()
        pytest.skip("the graphics library did not load")
    page.evaluate(FREEZE)
    yield page
    ctx.close()


def test_the_shared_graphics_are_on(game):
    page = game
    # v7 (#626): grafiikka-2, not grafiikka-1, which took a Redmi Note 5 to 14 frames a second.
    # v8 (#667): grafiikka-3, the same plus sharp depth.
    assert page.evaluate("AiPelitGrafiikka.version") == 3
    assert page.evaluate("[...document.scripts].some(s => /\\/lib\\/grafiikka-[12]\\//.test(s.src))") is False
    assert page.evaluate("gfx.tier()") == 0
    assert page.evaluate("renderer.toneMapping") == 7  # NeutralToneMapping
    assert page.evaluate("gfx.bloom()") is page.evaluate(FLOAT)
    assert page.evaluate("gfx.sky.parent === scene")
    assert page.evaluate("renderer.shadowMap.enabled")
    # No vignette: the library has none, and the game adds none.
    assert page.evaluate("document.documentElement.outerHTML.toLowerCase().includes('vignet')") is False
    assert page.errors == []


def test_the_sky_follows_day_sunset_and_night_and_its_clouds_make_way_for_the_stars(game):
    page = game
    page.evaluate(RUN)
    got = page.evaluate("""(async () => { const out = [];
        for (const m of [0, 400, 900]) {
          ball.z = -m; ball.aimX = ball.x = row(Math.floor(m / 2)).cx;
          await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
          const u = gfx.sky.material.uniforms;
          out.push([scene.background.equals(scene.fog.color), u.uHor.value.equals(scene.fog.color),
            '#' + scene.fog.color.getHexString(), +u.uClouds.value.toFixed(2)]);
        }
        return out; })()""")
    assert got == [[True, True, "#8cc8f0", 1], [True, True, "#f2a07b", 1], [True, True, "#1d2552", 0.15]], got
    assert page.errors == []


def test_the_game_waits_while_the_library_steps_down_then_lowers_sharpness_then_shadows(game):
    page = game
    page.evaluate(RUN)
    # The library goes 0 -> 1 -> 3 over the first stretches, then holds step 3.
    got = page.evaluate(SLOW + "([1, 3, 3, 3, 3])")
    assert got == [[1, 2, True, False],    # the library stepped: the game waits
                   [3, 2, True, False],    # stepped again: waits
                   [3, 1.5, True, False],  # held 3 and still slow: the game's own steps
                   [3, 1, True, False],
                   [3, 1, False, True]], got
    assert page.errors == []


def test_the_game_leaves_the_glow_to_the_library(game):
    page = game
    if not page.evaluate(FLOAT):
        pytest.skip("no glow on this GPU")
    page.evaluate(RUN)
    # Even slow with the library held at step 0 (frozen here), the game never turns the glow off itself.
    got = page.evaluate(SLOW + "([0, 0, 0, 0])")
    assert [g[1] for g in got] == [1.5, 1, 1, 1], got
    assert page.evaluate("[gfx.bloom(), gfx.tier()]") == [True, 0]
    assert page.errors == []


def test_on_a_slow_phone_the_library_drops_to_nothing_added_and_the_round_goes_on(game):
    page = game
    page.evaluate(RUN)
    page.wait_for_function("-ball.z > 10", timeout=10000)
    # Every frame 60 ms apart: a phone at 17 frames a second.
    page.evaluate("(() => { let t = 1e6; gfx.now = () => (t += 60); })()")
    page.wait_for_function("gfx.tier() === 3", timeout=20000)
    assert page.evaluate("[gfx.bloom(), !!gfx.sky.parent, renderer.toneMapping]") == [False, False, 0]
    z = page.evaluate("ball.z")
    page.wait_for_function(f"ball.z < {z} - 3", timeout=10000)
    assert page.evaluate("round.phase") == "run"
    assert page.errors == []


def test_a_fast_phone_keeps_everything(game):
    page = game
    page.evaluate(RUN)
    got = page.evaluate("""(() => { Object.assign(perf, { tuned: false, warm: false, tt: 0, tn: 0 });
        renderer.setPixelRatio(2);
        for (let i = 0; i < 400; i++) tune(16);
        return [gfx.bloom(), renderer.getPixelRatio(), renderer.shadowMap.enabled, perf.tuned]; })()""")
    assert got == [page.evaluate(FLOAT), 2, True, True], got
    assert page.errors == []


def test_the_menu_does_not_count_as_play(game):
    page = game
    got = page.evaluate("""(() => { Object.assign(perf, { tuned: false, warm: true, tt: 0, tn: 0 });
        for (let i = 0; i < 60; i++) tune(100);
        return [round.phase, gfx.bloom()]; })()""")
    assert got == ["menu", page.evaluate(FLOAT)], got
    assert page.errors == []


def test_a_phone_that_stalls_counts_as_slow_but_a_hidden_page_does_not(game):
    page = game
    page.evaluate(RUN)
    got = page.evaluate("""(() => { Object.assign(perf, { tuned: false, warm: true, tt: 0, tn: 0, tier: gfx.tier() });
        renderer.setPixelRatio(2);
        for (let i = 0; i < 6; i++) tune(900);
        const stalled = renderer.getPixelRatio();
        renderer.setPixelRatio(2); Object.assign(perf, { tuned: false, warm: true, tt: 0, tn: 0, tier: gfx.tier() });
        for (let i = 0; i < 200; i++) tune(i % 50 ? 16 : 5000);
        return [stalled, renderer.getPixelRatio(), perf.tuned]; })()""")
    assert got == [1.5, 2, True], got
    assert page.errors == []


def test_a_phone_without_float_targets_plays_without_glow_and_tunes_the_rest(site, browser):
    ctx, page = open_game(site, browser, init_script=NO_FLOAT)
    try:
        assert page.evaluate(FLOAT) is False
        page.evaluate(FREEZE)
        assert page.evaluate("[gfx.bloom(), gfx.bloom(true)]") == [False, False]
        page.evaluate(RUN)
        page.wait_for_function("-ball.z > 20", timeout=10000)
        assert page.evaluate("round.phase") == "run"
        got = page.evaluate(SLOW + "([0])")
        assert got == [[0, 1.5, True, False]], got
        assert page.errors == []
    finally:
        ctx.close()


def test_reversed_depth_into_a_float_depth_buffer_and_a_near_distance_of_30_cm(game):
    page = game
    page.evaluate("renderer.render(scene, camera)")
    assert page.evaluate("gfx.depthInfo()") == {"reversed": True, "float": True, "near": 0.3, "far": 200}
    assert page.errors == []


# Over a long run of track: each row top's material rank, draw order and offset by what it is, and
# any material in the scene with an offset of its own (the library marks each of its layers).
LAYERS = """(() => { start(); round.phase = 'menu'; row(700); const own = [], seen = {};
  for (let z = 0; z < 1200; z += 40) {
    placeRows(z / 2 - 6, z / 2 + 45);
    scene.traverse(o => { if (!o.isMesh || !o.visible) return; const m = o.material;
      if (m.polygonOffset && m.userData.gfxLayer === undefined) own.push(o.type);
      if (o.geometry.type !== 'BoxGeometry' || o.scale.y !== 0.3) return;
      const k = m === rampMat ? 'ramp' : m === boostMat || m === boostMat2 ? 'boost' : m.color.getHex() === 0xf4efe6 ? 'light' : 'dark';
      (seen[k] = seen[k] || new Set()).add([m.userData.gfxLayer, o.renderOrder, m.polygonOffsetFactor, m.polygonOffsetUnits].join(':')); }); }
  for (const k in seen) seen[k] = [...seen[k]];
  return { seen, own }; })()"""


def test_rows_overlapping_their_neighbours_are_layers_of_the_library_in_order(game):
    """Each row is 2 cm longer than its step, so neighbours overlap on one level: the dark rows lie
    over the light ones, the ramp over the row it starts on, and the turbo strips (two in a row,
    whose arrows do not line up) one over the other above all, as layers of lib/grafiikka-3; no
    material sets an offset of its own."""
    page = game
    got = page.evaluate(LAYERS)
    assert got["own"] == [], got["own"]
    assert got["seen"]["light"] == [":0:0:0"], got
    assert got["seen"]["dark"] == ["1:1:-1:-4"], got
    assert sorted(got["seen"]["boost"]) == ["3:3:-3:-12", "4:4:-4:-16"], got
    assert got["seen"]["ramp"] == ["2:2:-2:-8"], got
    assert page.errors == []


def test_without_the_library_the_same_offsets_by_hand(site, browser):
    """A phone where the shared graphics did not load: the game gives each layer (dark rows, the ramp,
    both turbo rows of a pair) the library's offset and draw order itself."""
    ctx, page = open_game(site, browser, init_script="Object.defineProperty(window, 'AiPelitGrafiikka', { get: () => undefined, set() {} })")
    try:
        assert page.evaluate("gfx") is None
        got = page.evaluate("""(() => { start(); round.phase = 'menu'; row(1500); const r = {};
          for (let z = 0; z < 3000; z += 40) { placeRows(z / 2 - 6, z / 2 + 45);
            scene.traverse(o => { if (o.isMesh && o.visible && o.material.polygonOffset)
              r[o.renderOrder] = [o.material.polygonOffsetFactor, o.material.polygonOffsetUnits]; }); }
          return r; })()""")
        assert got == {"1": [-1, -4], "2": [-2, -8], "3": [-3, -12], "4": [-4, -16]}, got
        assert page.errors == []
    finally:
        ctx.close()


def test_two_turbo_rows_in_a_row_are_one_layer_over_the_other(game):
    """The second row of a pair lies over the first, whether the pair starts on an even or an odd row."""
    page = game
    got = page.evaluate("""(() => { start(); round.phase = 'menu'; row(3000); const out = {};
      for (let i = 1; i < 3000; i++) if (row(i).kind === 'boost' && row(i - 1).kind === 'boost') {
        placeRows(i - 6, i + 45);
        const ranks = {}; scene.traverse(o => { if (o.isMesh && o.visible && (o.material === boostMat || o.material === boostMat2))
          ranks[Math.round(-o.position.z / 2 - 0.5)] = o.renderOrder; });
        const k = (i - 1) % 2 ? 'odd' : 'even';
        out[k] = out[k] || new Set(); out[k].add(ranks[i - 1] + '<' + ranks[i]); }
      for (const k in out) out[k] = [...out[k]];
      return out; })()""")
    assert got == {"even": ["3<4"], "odd": ["3<4"]}, got
    assert page.errors == []
