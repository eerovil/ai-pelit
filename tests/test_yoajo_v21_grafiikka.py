"""Yöajo v20 (#583): the 3D games' nicer graphics (lib/grafiikka-1) — tone mapping, the night sky,
glow on the lights — and the glow is the first thing a slow phone gives up."""
from test_yoajo_v21 import open_game


def test_the_shared_graphics_are_on(site, context):
    page = open_game(site, context)
    page.wait_for_function("typeof V3 === 'object' && V3 && V3.scene")
    if page.evaluate("!V3.gfx"):
        import pytest
        pytest.skip("this Chromium has no WebGL")
    assert page.evaluate("V3.renderer.toneMapping") == 7
    assert page.evaluate("V3.gfx.bloom()") is True
    page.evaluate("V3.renderer.render(V3.scene, V3.camera)")
    assert page.evaluate("V3.gfx.sky.parent === V3.scene")
    assert page.errors == []


def test_a_slow_phone_turns_the_glow_off_before_the_pixel_ratio(site, context):
    page = open_game(site, context)
    page.wait_for_function("typeof V3 === 'object' && V3 && V3.scene")
    if page.evaluate("!V3.gfx"):
        import pytest
        pytest.skip("this Chromium has no WebGL")
    got = page.evaluate("""(() => { mode = 'drive'; V3.tuned = false; V3.warm = true; V3.tt = V3.tn = 0;
        V3.renderer.setPixelRatio(2); const out = [];
        for (let k = 0; k < 2; k++) { for (let i = 0; i < 30; i++) tune(100);
          out.push([V3.gfx.bloom(), V3.renderer.getPixelRatio()]); }
        mode = 'menu'; return out; })()""")
    # 10 fps: first the glow goes, the picture stays sharp; only then the pixel ratio drops.
    assert got == [[False, 2], [False, 1.5]], got
    assert page.errors == []
