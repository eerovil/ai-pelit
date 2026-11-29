"""Lentokone v4 (#624; v3 #591): the 3D games' nicer graphics, now lib/grafiikka-2 — tone mapping,
the shared sky with clouds in place of the game's own dome by day, the dome's sunset with the shared
clouds at dusk, glowing runway lights. On a slow phone the library steps itself down first; the
game's own pixel-ratio step waits until the library has nothing left to drop."""
import pytest

from test_lentokone_v4 import go, open_game


def ready(site, context):
    page = open_game(site, context)
    if page.evaluate("!V3 || !V3.gfx"):
        pytest.skip("this Chromium has no WebGL")
    # The library judges its own frame rate; a slow test host must not step it down mid-test.
    # A clock that stays at 0 keeps it in its warm-up second.
    page.evaluate("V3.gfx.now = () => 0; V3.gfx.tier(0)")
    return page


def test_the_shared_graphics_are_on_and_replace_the_old_sky(site, context):
    page = ready(site, context)
    go(page)
    page.wait_for_timeout(300)
    assert page.evaluate("V3.renderer.toneMapping") == 7
    assert page.evaluate("V3.gfx.bloom()") is True
    assert page.evaluate("V3.gfx.sky.parent === V3.scene")
    assert page.evaluate("V3.sky.material.visible || V3.clouds.visible") is False
    # The library's sky starts at the fog colour, so the background matches it.
    assert page.evaluate("V3.scene.background.equals(V3.scene.fog.color)")
    assert page.errors == []


def test_dusk_keeps_the_sunset_with_thinner_clouds_and_lights_glow(site, context):
    page = ready(site, context)
    got = []
    for dusk in ("false", "true", "false"):
        got.append(page.evaluate(f"""(() => {{ V3.painted = false; setLook({dusk});
            V3.renderer.render(V3.scene, V3.camera);
            const l = V3.fields[0].userData.lights[0].material.color;
            return [V3.gfx.sky.parent === V3.scene, V3.sky.material.visible, V3.clouds.visible,
                    V3.clouds.material.uniforms.uClouds.value, Math.max(l.r, l.g, l.b) > 1]; }})()"""))
    day = [True, False, False, 1, False]
    assert got == [day, [False, True, True, 0.6, True], day], got
    assert page.errors == []


def test_the_glide_path_lights_glow(site, context):
    page = ready(site, context)
    go(page)
    page.wait_for_timeout(300)
    assert page.evaluate("Math.max(...V3.fields.map(g => g.userData.papi[0].material.color.r))") > 1
    assert page.errors == []


def test_the_pixel_ratio_waits_for_the_library_to_step_down(site, context):
    page = ready(site, context)
    got = page.evaluate("""(() => { V3.tuned = false; V3.warm = true; V3.tt = V3.tn = 0;
        V3.renderer.setPixelRatio(2); const out = [];
        for (const t of [0, 1, 2, 3, 3]) { if (V3.gfx.tier() !== t) V3.gfx.tier(t);
          for (let i = 0; i < 30; i++) tune(100);
          out.push([V3.gfx.tier(), V3.renderer.getPixelRatio(), V3.tuned]); }
        V3.gfx.tier(0); out.push(V3.gfx.bloom());
        return out; })()""")
    # 10 fps: while the library still has steps to take the picture stays sharp; at its last step
    # the pixel ratio drops half a step at a time, then the game stops judging. The game never switches the glow off for good.
    assert got == [[0, 2, False], [1, 2, False], [2, 2, False], [3, 1.5, False], [3, 1, True],
                   True], got
    assert page.errors == []


def test_a_slow_phone_steps_the_library_down_by_itself(site, context):
    page = ready(site, context)
    go(page)
    # 60 ms a frame on the library's clock: under 27 frames a second, so it goes to step 3.
    page.evaluate("(() => { let t = 0; V3.gfx.now = () => (t += 60); })()")
    page.wait_for_function("V3.gfx.tier() === 3", timeout=20000)
    assert page.evaluate("V3.gfx.bloom()") is False
    assert page.errors == []


def test_the_red_glide_path_light_stays_red_and_the_blob_shadow_is_soft(site, context):
    page = ready(site, context)
    got = page.evaluate("""(() => { const m = V3.fields[0].userData.papi[0].material;
        lightColor(m, '#ff2a2a', GLOW_RED); const red = m.color.toArray();
        return [red, !!V3.shadow.material.alphaMap]; })()""")
    (r, gr, b), soft = got
    # Linear red at most 1.4 and the others tiny: tone mapped it stays a strong red.
    assert 1 < r <= 1.4 and gr < 0.05 and b < 0.05, got
    assert soft is True
    assert page.errors == []
