"""Jäälautta v4 (#587): the 3D games' nicer graphics (lib/grafiikka-1, since v5 #621 lib/grafiikka-2) — tone mapping, glow only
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


def test_v5_uses_grafiikka_2_and_keeps_the_picture_bright_on_every_step(site, context):
    """v5 (#621): lib/grafiikka-2 steps itself down on a slow phone, and each step sets the exposure back to
    its own. The lights were dimmed for the glow (and the exposure raised to match), so once the glow is off
    the lights get their own strength back and the ice stays as bright as before."""
    page = ready(site, context)
    go(page)
    page.wait_for_function("J3D.gfx.bloom()", timeout=20000)
    assert page.evaluate("AiPelitGrafiikka.version") == 2
    assert page.evaluate("J3D.gfx.tier()") == 0
    sun = "(() => { let s = 0; J3D.scene.traverse(o => { if (o.isDirectionalLight) s = o.intensity; }); return s; })()"
    dim = page.evaluate(sun)
    mx, my = page.evaluate("() => { const p = world.parts[0]; return J3D.project(p.x - 2, 0.14, p.y); }")
    before = ice_brightness(page, mx, my)
    # Every frame 60 ms apart: a phone at 17 frames a second; the library drops to nothing added.
    page.evaluate("(() => { let t = 0; J3D.gfx.now = () => (t += 60); })()")
    page.wait_for_function("J3D.gfx.tier() === 3", timeout=20000)
    page.wait_for_timeout(300)
    assert page.evaluate("J3D.gfx.bloom()") is False
    assert page.evaluate("J3D.renderer.toneMappingExposure") == 1
    assert abs(page.evaluate(sun) * 0.6 - dim) < 1e-9
    after = ice_brightness(page, mx, my)
    assert after > 170 and abs(after - before) < 40, (before, after)
    assert page.errors == []


@pytest.mark.parametrize("tier", [1, 2])
def test_a_middle_step_keeps_the_lights_and_exposure_in_step(site, context, tier):
    page = ready(site, context)
    go(page)
    page.evaluate(f"J3D.gfx.tier({tier})")
    page.wait_for_timeout(300)
    assert page.evaluate("J3D.gfx.bloom()") is False
    assert page.evaluate("J3D.renderer.toneMappingExposure") == 1
    assert page.evaluate("J3D.renderer.toneMapping") == 7
    assert page.errors == []


def test_the_games_own_steps_wait_for_the_librarys(site, context):
    """The game's pixel ratio and shadow steps start their count again whenever the library takes a step, so
    the two never both step down for the same slow stretch."""
    page = ready(site, context)
    go(page)
    got = page.evaluate("""(() => {
        let now = 0; const real = performance.now; performance.now = () => now;
        const t = J3D.tuning; Object.assign(t, { t: 0, n: 0, warm: true, done: false, at: 0, tier: J3D.gfx.tier() });
        J3D.renderer.setPixelRatio(1.5); const out = [];
        try {
          for (let i = 0; i < 20; i++) { now += 100; J3D.tune(); }
          J3D.gfx.tier(3);   // the library steps down 2 s into the slow stretch
          for (let i = 0; i < 20; i++) { now += 100; J3D.tune(); }
          out.push(J3D.renderer.getPixelRatio());
          for (let i = 0; i < 10; i++) { now += 100; J3D.tune(); }
          out.push(J3D.renderer.getPixelRatio());
        } finally { performance.now = real; }
        return out; })()""")
    # 2 s after the library's step the game has not stepped; still slow at 2.5 s, it does.
    assert got == [1.5, 1.25], got
    assert page.errors == []
