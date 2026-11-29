"""Hiihto v15 (#583): the 3D games' nicer graphics (lib/grafiikka-1) — tone mapping, the shared
sky with clouds, glow, the snow's texture — a grey day greys the sky and thins the clouds, and the
glow is the first thing a slow phone gives up. Since v16 (#620) the library is lib/grafiikka-2, which
steps its own extras down on a slow phone; the game's own tuning then lowers only the pixels."""
import pytest

from test_hiihto_v16 import open_game


def ready(site, context):
    page = open_game(site, context)
    page.wait_for_function("typeof V3 === 'object' && V3 && V3.scene")
    if page.evaluate("!V3.gfx"):
        pytest.skip("this Chromium has no WebGL")
    return page


def test_the_shared_graphics_are_on_and_the_old_dome_keeps_only_its_sun(site, context):
    page = ready(site, context)
    assert page.evaluate("V3.renderer.toneMapping") == 7
    assert page.evaluate("V3.gfx.bloom()") is True
    page.evaluate("V3.renderer.render(V3.scene, V3.camera)")
    assert page.evaluate("V3.gfx.sky.parent === V3.scene")
    # The library's sky starts at the fog colour, so the background matches it.
    assert page.evaluate("V3.scene.background.equals(V3.scene.fog.color)")
    assert page.evaluate("V3.sky.material.visible === false && V3.sky.userData.sun.visible")
    assert page.errors == []


def test_a_grey_day_greys_the_sky_and_thins_the_clouds(site, context):
    page = ready(site, context)
    u = "V3.gfx.sky.material.uniforms"
    page.evaluate("paintSky(false); V3.renderer.render(V3.scene, V3.camera)")
    clear = page.evaluate(f"[{u}.uZen.value.getHexString(THREE.SRGBColorSpace), {u}.uClouds.value]")
    page.evaluate("paintSky(true); V3.renderer.render(V3.scene, V3.camera)")
    grey = page.evaluate(f"[{u}.uZen.value.getHexString(THREE.SRGBColorSpace), {u}.uClouds.value]")
    assert clear == ["5e9ad8", 1] and grey == ["8f9cab", 0.5], (clear, grey)
    assert page.errors == []


def test_a_slow_phone_turns_the_glow_off_before_the_pixel_ratio(site, context):
    page = ready(site, context)
    got = page.evaluate("""(() => { const m = mode; mode = 'race'; V3.tuned = false; V3.warm = true; V3.tt = V3.tn = 0;
        V3.renderer.setPixelRatio(2); const out = [];
        for (let k = 0; k < 2; k++) { for (let i = 0; i < 30; i++) tune(100);
          out.push([V3.gfx.bloom(), V3.renderer.getPixelRatio()]); }
        mode = m; return out; })()""")
    assert got == [[False, 2], [False, 1.5]], got
    assert page.errors == []


def test_the_skys_glow_sits_round_the_sun_disc(site, context):
    page = ready(site, context)
    page.evaluate("V3.renderer.render(V3.scene, V3.camera)")
    got = page.evaluate("V3.gfx.sky.material.uniforms.uSun.value.dot(V3.sky.userData.sun.position.clone().normalize())")
    assert got > 0.999, got
    assert page.errors == []


def test_v16_uses_grafiikka_2_which_steps_down_on_a_slow_phone(site, context):
    """v15 on grafiikka-1 slowed a Redmi Note 5 (#617); v16 takes grafiikka-2, which drops to nothing added
    when the phone draws under 27 frames a second, and the game keeps running."""
    page = ready(site, context)
    assert page.evaluate("AiPelitGrafiikka.version") == 2
    assert page.evaluate("V3.gfx.tier()") == 0
    # Every frame 60 ms apart: a phone at 17 frames a second.
    page.evaluate("(() => { let t = 0; V3.gfx.now = () => (t += 60); })()")
    page.wait_for_function("V3.gfx.tier() === 3", timeout=20000)
    assert page.evaluate("[V3.gfx.bloom(), !!V3.gfx.sky.parent]") == [False, False]
    page.wait_for_timeout(500)
    assert page.errors == []


def test_after_the_library_stepped_down_the_games_tuning_lowers_only_the_pixels(site, context):
    """The game's own tuning and the library's steps do not fight: with the library already at its lowest
    step, the game's glow step is skipped (the glow is off), it lowers the pixel ratio, and the library's
    step stays where it was (neither steps back up)."""
    page = ready(site, context)
    got = page.evaluate("""(() => { const m = mode; mode = 'race'; V3.gfx.tier(3);
        V3.tuned = false; V3.warm = true; V3.tt = V3.tn = 0; V3.renderer.setPixelRatio(2); const out = [];
        for (let k = 0; k < 2; k++) { for (let i = 0; i < 30; i++) tune(100);
          out.push([V3.gfx.tier(), V3.gfx.bloom(), V3.renderer.getPixelRatio()]); }
        mode = m; return out; })()""")
    assert got == [[3, False, 1.5], [3, False, 1]], got
    assert page.errors == []
