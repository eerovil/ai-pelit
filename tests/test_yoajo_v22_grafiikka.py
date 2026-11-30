"""Yöajo v20 (#583): the 3D games' nicer graphics — tone mapping, the night sky, glow on the lights.
v21 (#630): lib/grafiikka-2, which steps itself down on a slow phone; the game's own tuning leaves the
glow to the library and only draws fewer pixels."""
import pytest

from test_yoajo_v22 import open_game


def ready(site, context):
    page = open_game(site, context)
    page.wait_for_function("typeof V3 === 'object' && V3 && V3.scene")
    if page.evaluate("!V3.gfx"):
        pytest.skip("this Chromium has no WebGL")
    return page


def test_the_shared_graphics_are_grafiikka_2(site, context):
    page = ready(site, context)
    assert page.evaluate("AiPelitGrafiikka.version") == 2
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
