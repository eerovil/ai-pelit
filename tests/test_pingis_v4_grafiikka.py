"""Pingis v4 (#594): the 3D games' nicer graphics (lib/grafiikka-1) — tone mapping, the shared sky
with clouds over low walls, glowing lamps, soft shadows — and a slow phone gives up the glow first."""
import pytest

from test_pingis_v4 import go, open_game


def ready(site, context, **kw):
    page = open_game(site, context, **kw)
    if page.evaluate("!V3 || !V3.gfx"):
        pytest.skip("this Chromium has no WebGL")
    return page


def test_the_shared_graphics_are_on(site, context):
    page = ready(site, context)
    assert page.evaluate("V3.renderer.toneMapping") == 7   # THREE.NeutralToneMapping
    assert page.evaluate("V3.gfx.bloom()") is True
    page.evaluate("V3.renderer.render(V3.scene, V3.camera)")
    # The library draws the sky because the background is a colour equal to the fog's.
    assert page.evaluate("V3.gfx.sky.parent === V3.scene")
    assert page.evaluate("V3.scene.background.equals(V3.scene.fog.color)")
    # Soft shadows: the sun casts them, the table and the players cast them onto the floor.
    assert page.evaluate("V3.renderer.shadowMap.enabled")
    assert page.evaluate("V3.scene.children.some(o => o.isDirectionalLight && o.castShadow && o.shadow.radius >= 3)")
    # Something brighter than white glows (the lamps).
    assert page.evaluate("V3.scene.children.some(o => o.material && o.material.isMeshBasicMaterial && o.material.color.r > 1)")
    go(page)
    page.wait_for_timeout(600)
    assert page.evaluate("(() => { let n = 0; V3.figs[1].g.traverse(o => { if (o.isMesh && o.castShadow) n++; }); return n; })()") > 0
    assert page.errors == []


def test_the_sky_shows_over_the_far_wall(site, context):
    """Portrait play: the top of the picture is sky, not wall."""
    page = ready(site, context)
    go(page)
    page.wait_for_timeout(600)
    top = page.evaluate("project3d(0, FLOOR + WALL_H, -8).y")
    assert top > 120, top   # the wall's top edge is well below the score box


def test_a_slow_phone_turns_the_glow_off_before_the_pixel_ratio(site, context):
    page = ready(site, context)
    got = page.evaluate("""(() => { V3.tuned = false; V3.frames = V3.ms = 0;
        V3.renderer.setPixelRatio(2); const out = [];
        for (let k = 0; k < 4; k++) { for (let i = 0; i < 90; i++) tune(50);
          out.push([V3.gfx.bloom(), V3.renderer.getPixelRatio(), V3.renderer.shadowMap.enabled]); }
        return out; })()""")
    # 20 a second: glow off, then 1.5 and 1, then at last the shadows.
    assert got == [[False, 2, True], [False, 1.5, True], [False, 1, True], [False, 1, False]], got
    assert page.evaluate("V3.tuned")
    assert page.errors == []


def test_a_fast_phone_keeps_everything(site, context):
    page = ready(site, context)
    got = page.evaluate("""(() => { V3.tuned = false; V3.frames = V3.ms = 0; V3.renderer.setPixelRatio(2);
        for (let i = 0; i < 90; i++) tune(16);
        return [V3.tuned, V3.gfx.bloom(), V3.renderer.getPixelRatio(), V3.renderer.shadowMap.enabled]; })()""")
    assert got == [True, True, 2, True], got
    assert page.errors == []
