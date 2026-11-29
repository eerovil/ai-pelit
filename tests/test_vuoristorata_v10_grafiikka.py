"""Vuoristorata v10 (#598): the 3D games' nicer graphics (lib/grafiikka-1) — tone mapping, the
shared sky with clouds in place of the game's own puffs, glow on the bolts, soft shadows on the
grass — and the glow is the first thing a slow phone gives up, before the pixel ratio and the
shadows."""
import pytest

from test_vuoristorata_v10 import build, open_page


@pytest.fixture
def page(site, browser):
    build(site)
    ctx, p = open_page(site, browser)
    if p.evaluate("!!window.noWebgl || !VR3D.gfx"):
        ctx.close()
        pytest.skip("this Chromium has no WebGL")
    yield p
    ctx.close()


def riding(page):
    page.click("#aja")
    page.wait_for_function("game.mode === 'ride'", timeout=8000)


def test_the_shared_graphics_replace_the_old_clouds(page):
    assert page.evaluate("renderer.toneMapping") == 7  # NeutralToneMapping
    assert page.evaluate("VR3D.gfx.bloom()") is True
    assert page.evaluate("VR3D.gfx.sky.parent === scene")
    # v9's own cloud puffs are hidden: the library's sky has the clouds.
    assert page.evaluate("VR3D.ownClouds.visible") is False
    # The library's sky starts at the fog colour (v9's sky blue), deeper blue overhead.
    assert page.evaluate("scene.background.equals(scene.fog.color)")
    assert page.evaluate("scene.fog.color.getHex()") == 0x9fd3f2
    assert page.evaluate("VR3D.gfx.sky.material.uniforms.uZen.value.getHexString('srgb')") == "4f8fd6"
    assert page.errors == []


def test_the_track_and_trees_cast_soft_shadows_on_the_grass_round_the_rider(page):
    riding(page)
    page.evaluate("auto = true")
    page.wait_for_function("game.car.s > 40", timeout=20000)
    got = page.evaluate("""(() => {
        const g = scene.getObjectByName('rata'); let cast = 0, basic = 0;
        g.traverse(o => { if (!o.isMesh) return; if (o.castShadow) cast++; if (o.castShadow && o.material.isMeshBasicMaterial) basic++; });
        const ground = scene.children.find(o => o.isMesh && o.geometry.type === 'PlaneGeometry');
        const t = VR3D.sun.target.position;
        return { on: renderer.shadowMap.enabled, sun: VR3D.sun.castShadow, cast, basic, ground: ground.receiveShadow,
                 radius: VR3D.sun.shadow.radius,
                 near: Math.hypot(t.x - camera.position.x, t.z - camera.position.z) };
    })()""")
    assert got["on"] and got["sun"] and got["ground"], got
    assert got["cast"] > 5 and got["basic"] == 0, got
    assert got["radius"] >= 3, got  # the library's soft shadows
    # The shadow box is centred on the ground just ahead of the rider.
    assert got["near"] < 20, got
    assert page.errors == []


def test_the_bolts_are_bright_enough_to_glow(page):
    riding(page)
    bright = page.evaluate("""(() => { let m = null; scene.getObjectByName('rata').traverse(o => {
        if (o.isMesh && o.geometry.type === 'OctahedronGeometry') m = o.material; });
        return m.emissive.r * m.emissiveIntensity; })()""")
    assert bright > 1
    assert page.errors == []


def test_a_slow_phone_turns_the_glow_off_before_the_pixel_ratio_and_shadows(page):
    riding(page)
    got = page.evaluate("""(() => { const T = VR3D.tuning; T.done = false; T.warm = false; T.t = T.n = 0; VR3D.setRatio(2);
        const out = [];
        // 10 frames a second; one step per three seconds of ride, the stretch after the glow
        // goes is a warm-up (the shaders are built again).
        for (let k = 0; k < 6; k++) { for (let i = 0; i < 31; i++) VR3D.tune(.1);
          out.push([VR3D.gfx.bloom(), renderer.getPixelRatio(), renderer.shadowMap.enabled]); }
        return [out, T.done]; })()""")
    assert got[0] == [[False, 2, True], [False, 2, True], [False, 1, True], [False, 0.75, True],
                      [False, 0.75, False], [False, 0.75, False]], got
    assert got[1] is True
    assert page.errors == []


def test_a_phone_between_22_and_27_fps_keeps_its_shadows(page):
    """Like Hiihto v15: the shadows go only under 22 frames a second."""
    riding(page)
    got = page.evaluate("""(() => { const T = VR3D.tuning; T.done = false; T.warm = false; T.t = T.n = 0; VR3D.setRatio(2);
        for (let k = 0; k < 6; k++) for (let i = 0; i < 75; i++) VR3D.tune(1 / 24);
        return [VR3D.gfx.bloom(), renderer.getPixelRatio(), renderer.shadowMap.enabled, T.done]; })()""")
    assert got == [False, 0.75, True, True], got
    assert page.errors == []


def test_shadows_are_half_dark_and_no_removed_filter_warns(page):
    riding(page)
    assert page.evaluate("VR3D.sun.shadow.intensity") == 0.5
    assert page.evaluate("renderer.shadowMap.type === 1")  # PCFShadowMap
    assert page.errors == []


@pytest.mark.parametrize("fps", [60, 30])
def test_a_fast_phone_keeps_the_glow(page, fps):
    """A phone held at 30 frames a second (battery saving) is not slow either."""
    riding(page)
    got = page.evaluate("""(fps) => { const T = VR3D.tuning; T.done = false; T.warm = false; T.t = T.n = 0; VR3D.setRatio(2);
        for (let i = 0; i < fps * 3 + 10; i++) VR3D.tune(1 / fps);
        return [VR3D.gfx.bloom(), renderer.getPixelRatio(), renderer.shadowMap.enabled, T.done]; }""", fps)
    assert got == [True, 2, True, True], got
    assert page.errors == []
