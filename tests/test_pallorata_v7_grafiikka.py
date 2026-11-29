"""Pallorata v6 (#593): the 3D games' nicer graphics (lib/grafiikka-1) — tone mapping, the shared sky
with clouds, glow and soft shadows, no vignette — and the glow is the first thing a slow phone gives
up, before the pixel ratio and the shadows."""
import pytest

from test_pallorata_v7 import open_game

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

# Starts a round and keeps the ball on the track.
RUN = """(() => { start(); window.keep = setInterval(() => { ball.aimX = row(Math.floor(-ball.z / 2)).cx; }, 16); })()"""

# Five measured stretches of a phone at 10 fps: what it has left after each.
SLOW = """(() => { Object.assign(perf, { tuned: false, warm: true, tt: 0, tn: 0 });
    renderer.setPixelRatio(2); const out = [];
    for (let k = 0; k < 5; k++) { for (let i = 0; i < 30; i++) tune(100);
      out.push([gfx.bloom(), renderer.getPixelRatio(), renderer.shadowMap.enabled, perf.tuned]); }
    return out; })()"""


@pytest.fixture
def game(site, browser):
    ctx, page = open_game(site, browser)
    if page.evaluate("!gfx"):
        ctx.close()
        pytest.skip("the graphics library did not load")
    yield page
    ctx.close()


def test_the_shared_graphics_are_on(game):
    page = game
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


def test_a_slow_phone_turns_the_glow_off_first_then_sharpness_then_shadows(game):
    page = game
    if not page.evaluate(FLOAT):
        pytest.skip("no glow on this GPU; the no-float test covers that phone")
    page.evaluate(RUN)
    got = page.evaluate(SLOW)
    # The stretch after the glow goes off rebuilds the shaders, so it only warms up.
    assert got == [[False, 2, True, False], [False, 2, True, False], [False, 1.5, True, False],
                   [False, 1, True, False], [False, 1, False, True]], got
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
    if not page.evaluate(FLOAT):
        pytest.skip("no glow on this GPU")
    page.evaluate(RUN)
    got = page.evaluate("""(() => { Object.assign(perf, { tuned: false, warm: true, tt: 0, tn: 0 });
        for (let i = 0; i < 6; i++) tune(900);
        const stalled = gfx.bloom();
        gfx.bloom(true); Object.assign(perf, { tuned: false, warm: true, tt: 0, tn: 0 });
        for (let i = 0; i < 200; i++) tune(i % 50 ? 16 : 5000);
        return [stalled, gfx.bloom(), perf.tuned]; })()""")
    assert got == [False, True, True], got
    assert page.errors == []


def test_a_phone_without_float_targets_plays_without_glow_and_tunes_the_rest(site, browser):
    ctx, page = open_game(site, browser, init_script=NO_FLOAT)
    try:
        assert page.evaluate(FLOAT) is False
        assert page.evaluate("[gfx.bloom(), gfx.bloom(true)]") == [False, False]
        page.evaluate(RUN)
        page.wait_for_function("-ball.z > 20", timeout=10000)
        assert page.evaluate("round.phase") == "run"
        # A slow phone with no glow to give up goes straight to the pixel ratio.
        got = page.evaluate("""(() => { Object.assign(perf, { tuned: false, warm: true, tt: 0, tn: 0 });
            renderer.setPixelRatio(2); for (let i = 0; i < 30; i++) tune(100);
            return [gfx.bloom(), renderer.getPixelRatio()]; })()""")
        assert got == [False, 1.5], got
        assert page.errors == []
    finally:
        ctx.close()
