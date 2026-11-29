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


def test_at_the_lowest_step_the_games_own_sky_dome_comes_back(site, context):
    """At step 3 grafiikka-2 draws no sky; the game's own gradient dome (and its sun) shows instead of a flat
    haze colour (#620 helper check)."""
    page = ready(site, context)
    page.wait_for_timeout(300)
    assert page.evaluate("V3.sky.material.visible") is False
    page.evaluate("V3.gfx.tier(3)")
    page.wait_for_function("V3.sky.material.visible === true", timeout=5000)
    assert page.evaluate("!!V3.gfx.sky.parent") is False
    assert page.errors == []


def test_the_sun_disc_is_drawn_after_the_librarys_sky(site, context):
    """grafiikka-2 draws its sky last (renderOrder 1e9); the dome's sun disc comes after it so it is not covered."""
    page = ready(site, context)
    assert page.evaluate("V3.sky.userData.sun.renderOrder > V3.gfx.sky.renderOrder")
    # Its pixels: look straight at the disc, draw once and read the middle of the screen at once.
    rgb = page.evaluate("""(() => { paintSky(false); const R = V3.renderer, c = V3.camera, d = V3.sky.userData.sun;
        c.position.y += 150; V3.scene.updateMatrixWorld(true); c.lookAt(d.getWorldPosition(new THREE.Vector3())); c.updateMatrixWorld(true);
        R.render(V3.scene, c); const gl = R.getContext(), px = new Uint8Array(4);
        gl.readPixels(gl.drawingBufferWidth >> 1, gl.drawingBufferHeight >> 1, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
        return [px[0], px[1], px[2]]; })()""")
    # The disc is 0xfff3c8 (pale yellow, blue well under red); the sky round it is blue-white.
    assert rgb[0] > 230 and rgb[2] < rgb[0] - 20, rgb
    assert page.errors == []


def test_a_library_step_starts_the_games_count_again(site, context):
    """The frames that stalled while the library's cheaper step compiled do not count against it: a step in the
    middle of the game's 2.5 s stretch starts it again, so the pixels stay (#635 helper check)."""
    page = ready(site, context)
    got = page.evaluate("""(() => { const m = mode; mode = 'race'; V3.gfx.tier(0);
        V3.tuned = false; V3.warm = true; V3.renderer.setPixelRatio(2); tune(16); V3.tt = V3.tn = 0;
        for (let i = 0; i < 20; i++) tune(100);
        V3.gfx.tier(1); for (let i = 0; i < 10; i++) tune(100);
        const kept = V3.renderer.getPixelRatio();
        for (let i = 0; i < 20; i++) tune(100);
        mode = m; return [kept, V3.renderer.getPixelRatio()]; })()""")
    # Still slow on the cheaper step: only then (after a whole stretch on it) do the pixels go.
    assert got == [2, 1.5], got
    assert page.errors == []
