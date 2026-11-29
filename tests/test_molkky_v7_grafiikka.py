"""Mölkky v6 (#592): the 3D games' nicer graphics (lib/grafiikka-1) — tone mapping, the shared sky
with clouds, glow, soft shadows and the lawn's texture — and the glow is the first thing a slow
phone gives up, before the pixel ratio and the shadows."""
import pytest

from test_molkky_v7 import open_game


def ready(site, context):
    page = open_game(site, context)
    page.wait_for_function("typeof V3 === 'object' && V3 && V3.scene")
    if page.evaluate("!V3.gfx"):
        pytest.skip("this Chromium has no WebGL")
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


def test_a_slow_phone_turns_the_glow_off_first_then_sharpness_then_shadows(site, context):
    page = ready(site, context)
    if not page.evaluate(FLOAT):
        pytest.skip("no glow on this GPU; the next test covers that phone")
    page.click("#go")
    got = page.evaluate("""(() => { V3.tuned = false; V3.warm = true; V3.tt = V3.tn = 0;
        V3.renderer.setPixelRatio(2); const out = [];
        for (let k = 0; k < 5; k++) { for (let i = 0; i < 30; i++) tune(100);
          out.push([V3.gfx.bloom(), V3.renderer.getPixelRatio(), V3.renderer.shadowMap.enabled, !!V3.tuned]); }
        return out; })()""")
    # The stretch after the glow goes off rebuilds the shaders, so it only warms up.
    assert got == [[False, 2, True, False], [False, 2, True, False], [False, 1.5, True, False], [False, 1, True, False], [False, 1, False, True]], got
    assert page.errors == []


def test_a_fast_phone_keeps_everything(site, context):
    page = ready(site, context)
    page.click("#go")
    got = page.evaluate("""(() => { V3.tuned = false; V3.warm = false; V3.tt = V3.tn = 0;
        V3.renderer.setPixelRatio(2);
        for (let i = 0; i < 400; i++) tune(16);
        return [V3.gfx.bloom(), V3.renderer.getPixelRatio(), V3.renderer.shadowMap.enabled, !!V3.tuned]; })()""")
    assert got == [page.evaluate(FLOAT), 2, True, True], got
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
        for (let i = 0; i < 6; i++) tune(900);
        const stalled = V3.gfx.bloom();
        V3.gfx.bloom(true); V3.tuned = false; V3.warm = true; V3.tt = V3.tn = 0;
        for (let i = 0; i < 200; i++) tune(i % 50 ? 16 : 5000);
        return [stalled, V3.gfx.bloom(), !!V3.tuned]; })()""")
    assert got == [False, page.evaluate(FLOAT), True], got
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
    # A slow phone with no glow to give up goes straight to the pixel ratio.
    got = page.evaluate("""(() => { V3.tuned = false; V3.warm = true; V3.tt = V3.tn = 0;
        V3.renderer.setPixelRatio(2); for (let i = 0; i < 30; i++) tune(100);
        return [V3.gfx.bloom(), V3.renderer.getPixelRatio()]; })()""")
    assert got == [False, 1.5], got
    assert page.errors == []
