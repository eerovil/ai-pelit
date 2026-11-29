"""Pomppukeppi v3 (#595): the 3D games' nicer graphics (lib/grafiikka-2) — tone mapping, the shared
sky over the fog colour, glow on my hare's ring, soft round shadows — and the glow is the first thing
a slow phone gives up, before the pixel ratio."""
import pytest

from conftest import turn
from test_pomppukeppi_v3 import go, open_game


def ready(site, context, **kw):
    page = open_game(site, context, **kw)
    if not page.evaluate("!!(V3 && V3.gfx)"):
        pytest.skip("this Chromium has no WebGL")
    return page


def test_the_shared_graphics_are_on(site, context):
    page = ready(site, context)
    go(page)
    page.evaluate("render3d(world, me, 0.016)")
    assert page.evaluate("V3.renderer.toneMapping") == 7  # NeutralToneMapping
    assert page.evaluate("V3.gfx.sky.parent === V3.scene")
    # The sky's horizon is the fog colour, so the background stays equal to it; overhead it is blue.
    assert page.evaluate("V3.scene.background.equals(V3.scene.fog.color)")
    u = "V3.gfx.sky.material.uniforms"
    assert page.evaluate(f"{u}.uZen.value.getHexString(THREE.SRGBColorSpace)") == "4f95d6"
    # My hare's ring is brighter than white, so it glows; the shadows have a soft edge.
    assert page.evaluate("V3.marker.material.color.r") > 1
    assert page.evaluate("V3.hares.every(r => !!r.shadow.material.alphaMap)")
    # three.js reads an alphaMap's green channel: the blob is solid in the middle, clear at the edge.
    g = page.evaluate("""(() => { const c = V3.hares[0].shadow.material.alphaMap.image.getContext('2d');
        return [c.getImageData(32, 32, 1, 1).data[1], c.getImageData(1, 32, 1, 1).data[1]]; })()""")
    assert g[0] > 200 and g[1] < 30, g
    assert page.evaluate("V3.balls.every(b => !!b.sh.material.alphaMap)")
    assert page.errors == []


def test_turning_the_phone_keeps_the_graphics_and_the_round(site, context):
    page = ready(site, context)
    go(page)
    page.evaluate("me.pts = 4")
    turn(page, {"width": 740, "height": 360})
    page.wait_for_timeout(300)
    page.evaluate("render3d(world, me, 0.016)")
    assert page.evaluate("V3.w") == 740
    assert page.evaluate("[mode, world.ph, me.pts]") == ["play", "play", 4]
    assert page.evaluate("V3.gfx.sky.parent === V3.scene")
    assert page.errors == []


def run_tune(page, fps, rounds):
    return page.evaluate("""([fps, rounds]) => {
        V3.tuned = false; V3.warm = false; V3.frames = V3.ms = 0; V3.gfx.bloom(true); V3.renderer.setPixelRatio(2);
        const out = [];
        for (let k = 0; k < rounds; k++) { for (let i = 0; i < 90; i++) tune(1000 / fps);
          out.push([V3.gfx.bloom(), V3.renderer.getPixelRatio(), V3.tuned]); }
        return out; }""", [fps, rounds])


def test_a_slow_phone_turns_the_glow_off_before_the_pixel_ratio(site, context):
    page = ready(site, context)
    if not page.evaluate("V3.gfx.bloom(true)"):
        pytest.skip("this Chromium has no float render target, so no glow")
    got = run_tune(page, 15, 6)
    # The first 90 frames are warm-up and change nothing.
    assert got == [[True, 2, False], [False, 2, False], [False, 1.5, False], [False, 1, False], [False, 1, True], [False, 1, True]], got
    assert page.errors == []


@pytest.mark.parametrize("fps", [60, 30])
def test_a_fast_phone_keeps_the_glow(site, context, fps):
    """A phone held at 30 frames a second (battery saving) is not slow either."""
    page = ready(site, context)
    if not page.evaluate("V3.gfx.bloom(true)"):
        pytest.skip("this Chromium has no float render target, so no glow")
    assert run_tune(page, fps, 3) == [[True, 2, False], [True, 2, True], [True, 2, True]]
    assert page.errors == []
