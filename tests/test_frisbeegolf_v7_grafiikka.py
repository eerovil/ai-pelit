"""Frisbeegolf v6 (#586): the 3D games' nicer graphics (lib/grafiikka-1) — tone mapping, the shared
sky with clouds in place of the game's own dome, glow — and the glow is the first thing a slow phone
gives up, before the pixel ratio and the shadows."""
import pytest

from test_frisbeegolf_v7 import open_game, swipe


def ready(site, browser):
    ctx, p = open_game(site, browser)
    if p.evaluate("!scene3d.gfx"):
        pytest.skip("this Chromium has no WebGL")
    return ctx, p


def test_the_shared_graphics_replace_the_old_sky(site, browser):
    ctx, p = ready(site, browser)
    p.click('#play')
    p.evaluate("drawScene(0)")
    assert p.evaluate("scene3d.renderer.toneMapping") == 7  # NeutralToneMapping
    assert p.evaluate("scene3d.gfx.bloom()") is True
    assert p.evaluate("scene3d.gfx.sky.parent === scene3d.scene")
    # The game's own dome (and its cloud puffs) is hidden: the library's sky has the clouds.
    assert p.evaluate("scene3d.sky.visible") is False
    # The library's sky starts at the fog colour, so the background matches it; overhead it keeps
    # v5's blue, and its glow sits toward the sun light.
    assert p.evaluate("scene3d.scene.background.equals(scene3d.scene.fog.color)")
    u = "scene3d.gfx.sky.material.uniforms"
    assert p.evaluate(f"{u}.uZen.value.getHexString(scene3d.T.SRGBColorSpace)") == "5e9fd0"
    sun = p.evaluate(f"""(() => {{ const v = scene3d, d = v.sun.position.clone().sub(v.sun.target.position).normalize();
        return {u}.uSun.value.dot(d); }})()""")
    assert sun > 0.999, sun
    assert p.errors == []
    ctx.close()


def test_the_graphics_stay_on_through_a_throw(site, browser):
    ctx, p = ready(site, browser)
    p.click('#play')
    swipe(p, .6)
    p.evaluate("for (let i = 0; i < 20; i++) step(.05); drawScene(.05)")
    assert p.evaluate("round.phase") == 'fly'
    assert p.evaluate("scene3d.gfx.bloom() && scene3d.gfx.sky.parent === scene3d.scene")
    p.evaluate("finishFlight(); drawScene(0)")
    assert p.errors == []
    ctx.close()


def test_a_slow_phone_turns_the_glow_off_before_the_pixel_ratio_and_shadows(site, browser):
    ctx, p = ready(site, browser)
    p.click('#play')
    got = p.evaluate("""(() => { const v = scene3d, ph = round.phase; round.phase = 'fly';
        v.tuned = 0; v.samples = v.elapsed = 0; v.renderer.setPixelRatio(2); const out = [];
        // 10 frames a second, one step per two seconds of flight.
        for (let k = 0; k < 4; k++) { for (let i = 0; i < 21; i++) tune(.1);
          out.push([v.gfx.bloom(), v.renderer.getPixelRatio(), v.renderer.shadowMap.enabled]); }
        round.phase = ph; return out; })()""")
    assert got == [[False, 2, True], [False, 1, True], [False, 1, False], [False, 1, False]], got
    assert p.errors == []
    ctx.close()


@pytest.mark.parametrize('fps', [60, 30])
def test_a_fast_phone_keeps_the_glow(site, browser, fps):
    """A phone held at 30 frames a second (battery saving) is not slow either."""
    ctx, p = ready(site, browser)
    p.click('#play')
    got = p.evaluate("""(fps) => { const v = scene3d, ph = round.phase; round.phase = 'fly';
        v.tuned = 0; v.samples = v.elapsed = 0;
        for (let i = 0; i < fps * 2 + 10; i++) tune(1 / fps);
        round.phase = ph; return [v.gfx.bloom(), v.tuned]; }""", fps)
    assert got == [True, 2], got
    assert p.errors == []
    ctx.close()
