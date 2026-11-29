"""Jäälautta v4 (#587): the 3D games' nicer graphics (lib/grafiikka-1) — tone mapping, the shared
sky behind the sea, glow, the ice's and sea's surface — and the glow is the first thing a slow
phone gives up."""
import pytest

from test_jaalautta_v4 import go, ice_brightness, open_game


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
    # Neutral tone mapping, the glow on, the library's sky in the scene, its horizon the fog colour.
    assert page.evaluate("J3D.renderer.toneMapping") == 7
    assert page.evaluate("J3D.gfx.bloom()") is True
    assert page.evaluate("J3D.gfx.sky.parent === J3D.scene")
    assert page.evaluate("J3D.scene.background.equals(J3D.scene.fog.color)")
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
    assert page.errors == []
