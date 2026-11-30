"""Pallorata v6 (#593): the 3D games' nicer graphics — tone mapping, the shared sky with clouds, glow
and soft shadows, no vignette. v7 (#626): from lib/grafiikka-2, which steps itself down on a slow
phone (glow first); the game's own steps (sharpness, then shadows) wait until the library holds a
step, so the two do not both cut at once."""
import pytest

from test_pallorata_v8 import open_game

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

# The library's clock stands still, so it judges nothing: each test sets the step itself.
FREEZE = "(() => { gfx.now = () => 0; gfx.tier(0); })()"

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
    assert page.evaluate("AiPelitGrafiikka.version") == 2
    assert page.evaluate("[...document.scripts].some(s => s.src.includes('/lib/grafiikka-1/'))") is False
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
