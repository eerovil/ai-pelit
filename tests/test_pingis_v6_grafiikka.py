"""Pingis v4 (#594): the 3D games' nicer graphics — tone mapping, the shared sky with clouds over
low walls, glowing lamps, soft shadows — and a slow phone gives up the glow first.
v5 (#627): the graphics come from lib/grafiikka-2, which steps itself down on a slow phone; the
game's own tune() waits until the library has nothing left to drop, so the two never cut the
picture twice for one slowness."""
import pytest

from test_pingis_v6 import go, open_game


def ready(site, context, **kw):
    page = open_game(site, context, **kw)
    if page.evaluate("!V3 || !V3.gfx"):
        pytest.skip("this Chromium has no WebGL")
    # The library judges its own frames; headless Chromium is slow, so hold its clock at 60 a second.
    page.evaluate("(() => { let t = 0; V3.gfx.now = () => (t += 16); V3.gfx.tier(0); })()")
    return page


def test_the_graphics_come_from_grafiikka_2(site, context):
    page = ready(site, context)
    assert page.evaluate("[...document.scripts].some(s => s.src.endsWith('/lib/grafiikka-2/grafiikka.js'))")
    assert not page.evaluate("[...document.scripts].some(s => s.src.includes('grafiikka-1'))")
    assert page.evaluate("V3.gfx.tier()") == 0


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


def tune_run(page, frame_ms, windows, tier=3):
    """tune() fed 2.5 s stretches of frame_ms frames with the library at the given step."""
    return page.evaluate("""([ms, n, tier]) => { V3.tuned = false; V3.warm = false; V3.frames = V3.ms = 0;
        V3.renderer.setPixelRatio(2); V3.renderer.shadowMap.enabled = true; V3.gfx.tier(0); V3.gfx.tier(tier); const out = [];
        const per = Math.ceil(2500 / ms);   // frames in one 2.5 s stretch
        for (let k = 0; k < n; k++) { for (let i = 0; i < per; i++) tune(ms);
          out.push([V3.gfx.tier(), V3.renderer.getPixelRatio(), V3.renderer.shadowMap.enabled]); }
        return [out, V3.tuned]; }""", [frame_ms, windows, tier])


def test_tune_waits_until_the_library_has_nothing_left_to_drop(site, context):
    """v5 (#627): while the library still has a step to go, tune() cuts nothing and measures
    nothing, so one slowness is not cut twice (the library's own steps come first)."""
    page = ready(site, context)
    for tier in (0, 1, 2):
        got, tuned = tune_run(page, 50, 5, tier)
        assert got[-1] == [tier, 2, True] and not tuned, (tier, got)
        assert page.evaluate("V3.frames === 0 && V3.ms === 0 && V3.warm === false")
    assert page.errors == []


def test_at_the_last_step_a_slow_phone_loses_pixels_then_shadows(site, context):
    page = ready(site, context)
    # 20 a second: the first stretch only warms up; then 1.5, 1, and at last the shadows.
    got, tuned = tune_run(page, 50, 4)
    assert got == [[3, 2, True], [3, 1.5, True], [3, 1, True], [3, 1, False]], got
    assert tuned
    # 25 a second: below 27, so the pixels go, but it keeps the shadows.
    got, tuned = tune_run(page, 40, 4)
    assert got[-1] == [3, 1, True] and tuned, got
    assert page.errors == []


def test_a_phone_at_27_or_more_keeps_its_pixels_and_shadows(site, context):
    """A fast phone, or one whose screen battery saving holds at 30 a second."""
    page = ready(site, context)
    for ms in (16, 33.4):
        got, tuned = tune_run(page, ms, 3)
        assert got[-1] == [3, 2, True] and tuned, (ms, got)
    assert page.errors == []


def test_the_glow_stays_off_once_the_library_stepped(site, context):
    """tune() never turns the glow back on, and the library's step stays where it went."""
    page = ready(site, context)
    got = page.evaluate("""(() => { V3.gfx.tier(1); V3.tuned = false; V3.warm = false; V3.frames = V3.ms = 0;
        for (let i = 0; i < 200; i++) tune(50); return [V3.gfx.tier(), V3.gfx.bloom()]; })()""")
    assert got == [1, False], got
    assert page.errors == []


def test_a_slow_phone_steps_the_library_down_mid_play(site, context):
    """At about 16 frames a second the library drops to drawing nothing extra, and play goes on."""
    page = ready(site, context)
    go(page)
    page.evaluate("(() => { let t = 0; V3.gfx.now = () => (t += 60); })()")
    page.wait_for_function("V3.gfx.tier() === 3", timeout=20000)
    assert page.evaluate("V3.gfx.bloom()") is False
    page.wait_for_timeout(500)
    assert page.evaluate("V3.gfx.tier()") == 3
    assert page.errors == []
