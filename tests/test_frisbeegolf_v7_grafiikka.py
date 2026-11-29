"""Frisbeegolf v6 (#586): the 3D games' nicer graphics — tone mapping, the shared sky with clouds in
place of the game's own dome, glow — and the glow is the first thing a slow phone gives up, before the
pixel ratio and the shadows. Since v7 (#619) lib/grafiikka-2, which also steps itself down on a slow
phone; the game's own steps and the library's do not fight."""
import pytest

from test_frisbeegolf_v7 import open_game, swipe


def ready(site, browser):
    ctx, p = open_game(site, browser)
    if p.evaluate("!scene3d.gfx"):
        pytest.skip("this Chromium has no WebGL")
    # The library judges its own frame times; this headless browser draws on demand, so its clock is
    # pinned to 60 frames a second and only the tests below that slow it see it step down.
    p.evaluate("(() => { let t = 0; scene3d.gfx.now = () => (t += 1000 / 60); })()")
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


def test_v7_uses_grafiikka_2_which_steps_down_on_a_slow_phone(site, browser):
    """At 17 frames a second the library drops to nothing added by itself; it leaves the game's own
    pixel ratio and shadows alone, so the game's steps still have something to do."""
    ctx, p = ready(site, browser)
    p.click('#play')
    assert p.evaluate("AiPelitGrafiikka.version") == 2
    assert p.evaluate("scene3d.gfx.tier()") == 0
    pr = p.evaluate("scene3d.renderer.getPixelRatio()")
    got = p.evaluate("""(() => { let t = 0; scene3d.gfx.now = () => (t += 60);
        for (let i = 0; i < 60; i++) drawScene(.06);
        drawScene(.06);
        const v = scene3d; return [v.gfx.tier(), v.gfx.bloom(), !!v.gfx.sky.parent, v.renderer.getPixelRatio(), v.renderer.shadowMap.enabled]; })()""")
    assert got == [3, False, False, pr, True], got
    # With the library's sky gone, the game's own dome (blue overhead, clouds) is drawn again.
    assert p.evaluate("scene3d.sky.visible") is True
    assert p.errors == []
    ctx.close()


def test_after_the_library_stepped_down_the_game_goes_straight_to_the_pixel_ratio(site, browser):
    """The library has already dropped the glow (its step 3), so the game's first slow stretch of flight
    lowers the pixel ratio, the next the shadows; nothing steps the library back up."""
    ctx, p = ready(site, browser)
    p.click('#play')
    got = p.evaluate("""(() => { const v = scene3d, ph = round.phase; round.phase = 'fly';
        v.gfx.tier(3); v.tuned = 0; v.samples = v.elapsed = 0; v.renderer.setPixelRatio(2); const out = [];
        for (let k = 0; k < 3; k++) { for (let i = 0; i < 21; i++) tune(.1);
          out.push([v.gfx.tier(), v.gfx.bloom(), v.renderer.getPixelRatio(), v.renderer.shadowMap.enabled]); }
        round.phase = ph; return out; })()""")
    assert got == [[3, False, 1, True], [3, False, 1, False], [3, False, 1, False]], got
    assert p.errors == []
    ctx.close()


def test_the_games_glow_step_leaves_the_librarys_step_alone(site, browser):
    """When the game finds the flight slow before the library has, it turns only the glow off; the
    library keeps its step and its own judging."""
    ctx, p = ready(site, browser)
    p.click('#play')
    got = p.evaluate("""(() => { const v = scene3d, ph = round.phase; round.phase = 'fly';
        v.tuned = 0; v.samples = v.elapsed = 0;
        for (let i = 0; i < 21; i++) tune(.1);
        round.phase = ph; return [v.gfx.tier(), v.gfx.bloom(), !!v.gfx.sky.parent]; })()""")
    assert got == [0, False, True], got
    assert p.errors == []
    ctx.close()


# The game's own clock for the library (#619): frames are driven through tick() with made-up times, and
# requestAnimationFrame is held so no real frame comes in between.
TICKS = """(gaps) => { const v = scene3d, raf = window.requestAnimationFrame;
    window.requestAnimationFrame = () => 1; v.gfx.now = () => gfxClock;
    let t = performance.now(); lastFrame = 0;
    for (const [g, animating] of gaps) { t += g; chained = animating; frame = 0; tick(t); }
    window.requestAnimationFrame = raf; frame = 0; chained = false; return v.gfx.tier(); }"""


def test_lone_redraws_after_idle_pauses_do_not_look_like_a_slow_phone(site, browser):
    """This game draws only when something moves. Taps (the map, a turn) half a second or more apart, or
    a few hundred milliseconds apart, are not slow frames, so a fast phone keeps the nicer graphics."""
    ctx, p = ready(site, browser)
    p.click('#play')
    p.evaluate("drawScene(0)")
    gaps = [[700, False]] * 8 + [[300, False]] * 20 + [[100, False]] * 20
    assert p.evaluate(TICKS, gaps) == 0
    assert p.errors == []
    ctx.close()


def test_a_running_animation_on_a_slow_phone_still_steps_the_library_down(site, browser):
    """Frames of one running animation (a flight, a drag, the camera moving) 60 ms apart are a phone at
    17 frames a second: the library drops to its step 3, as on the Redmi Note 5."""
    ctx, p = ready(site, browser)
    p.click('#play')
    p.evaluate("drawScene(0)")
    assert p.evaluate(TICKS, [[60, True]] * 80) == 3
    assert p.errors == []
    ctx.close()
