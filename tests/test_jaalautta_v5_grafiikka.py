"""Jäälautta v4 (#587): the 3D games' nicer graphics (lib/grafiikka-1) — tone mapping, glow only
on what has its own light (not the sunlit ice), the ice's and sea's surface — and the glow is the first thing a slow
phone gives up."""
import pytest

from test_jaalautta_v5 import go, ice_brightness, open_game


def ready(site, context, width=360, height=740):
    page = open_game(site, context, width, height)
    page.wait_for_function("J3D.ready || J3D.failed", timeout=15000)
    if page.evaluate("J3D.failed || !J3D.gfx"):
        pytest.skip("this Chromium has no WebGL")
    return page


def test_the_shared_graphics_are_on(site, context):
    page = ready(site, context)
    go(page)
    page.wait_for_timeout(300)
    # Neutral tone mapping and the glow on; the library's sky off, as the camera never sees the
    # horizon; the lights dimmed by as much as the exposure is raised.
    assert page.evaluate("J3D.renderer.toneMapping") == 7
    assert page.evaluate("J3D.gfx.bloom()") is True
    assert page.evaluate("J3D.gfx.sky.parent") is None
    assert page.evaluate("Math.abs(J3D.renderer.toneMappingExposure * 0.6 - 1) < 1e-9")
    assert page.errors == []


@pytest.mark.parametrize("size", [(360, 740), (740, 360)])
def test_the_ice_stays_white_and_the_lantern_glows(site, context, size):
    page = ready(site, context, *size)
    go(page)
    # The gull's ring lit on the floe's middle: its lantern is brighter than white, so it glows.
    page.evaluate("""() => { const p = world.parts[0];
      world.ring = { x: p.x + 2, y: p.y, come: 0, life: 4 }; }""")
    page.wait_for_timeout(300)
    mx, my = page.evaluate("() => { const p = world.parts[0]; return J3D.project(p.x - 2, 0.14, p.y); }")
    assert ice_brightness(page, mx, my) > 170
    # The glow stays off the white ice, so a hole's dark water and a seal in it keep their
    # contrast: test_an_open_hole_and_a_seal_in_it_show_on_the_3d_ice pins that.
    lit = page.evaluate("() => { let n = 0; J3D.scene.traverse(o => { if (o.isMesh && o.material.emissiveIntensity > 1) n++; }); return n; }")
    assert lit >= 2
    assert page.errors == []


def test_a_slow_phone_turns_the_glow_off_before_the_pixel_ratio(site, context):
    page = ready(site, context)
    go(page)
    got = page.evaluate("""(() => {
        let now = 0; const real = performance.now; performance.now = () => now;
        const t = J3D.tuning; Object.assign(t, { t: 0, n: 0, warm: true, done: false, at: 0 });
        J3D.renderer.setPixelRatio(1.5); const out = [];
        try {
          // Ten frames a second: every 2.5 s of them is a step down.
          for (let k = 0; k < 3; k++) { for (let i = 0; i < 26; i++) { now += 100; J3D.tune(); }
            out.push([J3D.gfx.bloom(), J3D.renderer.getPixelRatio()]); }
        } finally { performance.now = real; }
        return out; })()""")
    assert got == [[False, 1.5], [False, 1.25], [False, 1]], got
    # The HUD marks stay where the seals are on the frame the pixel ratio steps down.
    assert page.evaluate("J3D.project(world.parts[0].x, 0, world.parts[0].y)[0]") > 100
    assert page.errors == []
