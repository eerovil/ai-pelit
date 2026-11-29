"""Hiihto v15 (#583): the 3D games' nicer graphics (lib/grafiikka-1) — tone mapping, the shared
sky with clouds, glow, the snow's texture — a grey day greys the sky and thins the clouds, and the
glow is the first thing a slow phone gives up."""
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
