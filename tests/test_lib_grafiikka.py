"""The 3D games' nicer graphics (#583): public/lib/grafiikka-1/grafiikka.js, on a test-only game
(tests/fixtures/grafiikka-demo.html), the smallest whole use of it. Eero kept tone mapping, the
gradient sky, rim light, the colour grade, clouds, the ground texture, glow and soft shadows; he
dropped the vignette."""

import io
from pathlib import Path

import pytest
from PIL import Image

from conftest import make_game

# Draws with three.js, so it runs alone (#116), as the 3D games' tests do.
pytestmark = pytest.mark.alone

DEMO = (Path(__file__).parent / "fixtures" / "grafiikka-demo.html").read_text()


def open_demo(site, context, query=""):
    make_game(site.games, "gfxdemo", [DEMO])
    site.build()
    page = context.new_page()
    page.set_viewport_size({"width": 360, "height": 740})
    page.errors = []
    page.on("pageerror", lambda e: page.errors.append(str(e)))
    page.goto(f"{site.url}games/gfxdemo/v1/{query}")
    page.wait_for_function("window.drawn === true || window.noWebgl === true", timeout=15000)
    if page.evaluate("window.noWebgl === true"):
        pytest.skip("this Chromium has no WebGL")
    return page


def shot(page):
    return Image.open(io.BytesIO(page.screenshot())).convert("RGB")


def frames(page, n=3):
    page.evaluate("n => new Promise(r => { let k = 0; const f = () => ++k >= n ? r() : requestAnimationFrame(f); requestAnimationFrame(f); })", n)


def test_tone_mapping_soft_shadows_and_the_sky_are_on(site, context):
    page = open_demo(site, context)
    assert page.evaluate("renderer.toneMapping") == page.evaluate("THREE.NeutralToneMapping")
    assert page.evaluate("renderer.toneMappingExposure") == 1
    assert page.evaluate("sun.shadow.radius") >= 3
    # The sky dome follows the camera, is never picked by a tap and draws behind everything.
    assert page.evaluate("gfx.sky.parent === scene && gfx.sky.renderOrder < -1000")
    assert page.evaluate("new THREE.Raycaster(camera.position, new THREE.Vector3(0, 1, 0)).intersectObject(gfx.sky).length") == 0
    assert page.errors == []


def test_the_sky_is_bluer_overhead_than_at_the_horizon(site, context):
    page = open_demo(site, context, "?bloom=0")
    page.evaluate("gfx.set({ clouds: 0 }); camera.lookAt(0, 6, -10)")
    frames(page)
    img = shot(page)
    top = img.getpixel((img.width // 2, 4))
    # The horizon is the fog colour, so the sky meets the far ground without a seam.
    hor = page.evaluate("'#' + scene.fog.color.getHexString()")
    assert top[2] > top[0] + 40, top
    assert sum(top) < sum(int(hor[i:i + 2], 16) for i in (1, 3, 5)), (top, hor)
    assert page.errors == []


def test_the_zenith_can_be_set_and_cleared(site, context):
    page = open_demo(site, context)
    page.evaluate("gfx.set({ zenith: '#ff0000', clouds: 0.5 })")
    frames(page)
    assert page.evaluate("[gfx.sky.material.uniforms.uZen.value.r, gfx.sky.material.uniforms.uZen.value.g]") == [1, 0]
    assert page.evaluate("gfx.sky.material.uniforms.uClouds.value") == 0.5
    page.evaluate("gfx.set({ zenith: null })")
    frames(page)
    # Back to a deep blue made from the fog colour.
    r, g, b = page.evaluate("gfx.sky.material.uniforms.uZen.value.toArray()")
    assert b > r and b > g, (r, g, b)
    assert page.errors == []


def test_the_glow_brightens_round_the_bright_ball_and_turns_off(site, context):
    page = open_demo(site, context)
    assert page.evaluate("gfx.bloom()") is True
    # Just beside the ball, where only its glow reaches.
    x, y = page.evaluate("""(() => { const p = ball.position.clone(); p.x += 0.5; p.project(camera);
        return [Math.round((p.x + 1) / 2 * innerWidth), Math.round((1 - p.y) / 2 * innerHeight)]; })()""")
    on = shot(page).getpixel((x, y))
    page.evaluate("gfx.bloom(false)")
    frames(page)
    off = shot(page).getpixel((x, y))
    assert page.evaluate("gfx.bloom()") is False
    assert sum(on) > sum(off) + 15, (on, off)
    assert page.errors == []


def test_the_ground_texture_varies_the_ground_and_can_be_off(site, context):
    # Looking straight down at open ground, far from the box and the ball and their shadows.
    def spread(page):
        page.evaluate("gfx.set({ clouds: 0 }); gfx.bloom(false); camera.position.set(30, 3, 30); camera.lookAt(30, 0, 29.99)")
        frames(page)
        img = shot(page)
        vals = [sum(img.getpixel((x, y))) for x in range(20, img.width - 20, 17) for y in range(80, img.height - 20, 17)]  # below the back chip
        return max(vals) - min(vals)
    textured = spread(open_demo(site, context))
    flat = spread(open_demo(site, context, "?ground=0"))
    assert flat < 6 and textured > flat + 12, (flat, textured)


def test_a_cloud_dome_for_a_game_with_its_own_sky(site, context):
    page = open_demo(site, context)
    assert page.evaluate("""(() => { const d = gfx.cloudDome(100); scene.add(d);
        return d.material.transparent && !d.material.depthWrite && d.geometry.parameters.radius === 100; })()""")
    frames(page)
    assert page.errors == []


def test_turning_the_phone_sideways_keeps_the_sky_and_the_glow(site, context):
    page = open_demo(site, context)
    page.set_viewport_size({"width": 740, "height": 360})
    frames(page, 5)
    assert page.evaluate("gfx.bloom()") is True
    img = shot(page)
    assert img.size == (740, 360)
    top = img.getpixel((img.width // 2 + 100, 4))
    assert top[2] > top[0] + 20, top
    # The glow's buffers follow the new drawing size: the ball's surroundings still glow.
    x, y = page.evaluate("""(() => { const p = ball.position.clone(); p.x += 0.5; p.project(camera);
        return [Math.round((p.x + 1) / 2 * innerWidth), Math.round((1 - p.y) / 2 * innerHeight)]; })()""")
    on = img.getpixel((x, y))
    page.evaluate("gfx.bloom(false)")
    frames(page)
    assert sum(on) > sum(shot(page).getpixel((x, y))) + 15
    assert page.errors == []


def test_the_sun_option_points_the_skys_glow(site, context):
    page = open_demo(site, context)
    page.evaluate("gfx.set({ sun: new THREE.Vector3(0, 0, -2) })")
    frames(page)
    assert page.evaluate("gfx.sky.material.uniforms.uSun.value.toArray()") == [0, 0, -1]
    page.evaluate("gfx.set({ sun: null })")
    frames(page)
    # Back toward the directional light.
    x, y, z = page.evaluate("gfx.sky.material.uniforms.uSun.value.toArray()")
    assert y > 0.5 and z < 0, (x, y, z)


def test_far_ground_is_as_bright_with_the_texture_as_without(site, context):
    # The fine texture up close fades out with distance without leaving a darker ground behind.
    def mean(query):
        page = open_demo(site, context, query)
        page.evaluate("gfx.set({ clouds: 0 }); camera.position.set(40, 60, 40); camera.lookAt(40, 0, 39.99)")
        frames(page)
        img = shot(page)
        vals = [sum(img.getpixel((x, y))) for x in range(20, img.width - 20, 9) for y in range(80, img.height - 20, 9)]
        return sum(vals) / len(vals)
    textured, flat = mean("?bloom=0"), mean("?bloom=0&ground=0")
    # Measured: 0.7 apart with the fix, 6.2 with the old offset that stayed on far away.
    assert abs(textured - flat) < 3, (textured, flat)


def test_a_cloud_dome_follows_set_clouds_even_without_fog(site, context):
    page = open_demo(site, context)
    assert page.evaluate("""(() => { const d = gfx.cloudDome(100); scene.add(d); scene.fog = null; scene.background = null;
        gfx.set({ clouds: 0.25 }); renderer.render(scene, camera); return d.material.uniforms.uClouds.value; })()""") == 0.25
