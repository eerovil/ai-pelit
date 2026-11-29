"""Pingis v4 (#594): the 3D games' nicer graphics — tone mapping, the shared sky with clouds over
low walls, glowing lamps, soft shadows — and a slow phone gives up the glow first.
v5 (#627): the graphics come from lib/grafiikka-2, which steps itself down on a slow phone; the
game's own tune() and the library's steps only lower costs and never undo each other."""
import pytest

from test_pingis_v5 import go, open_game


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


def tune_run(page, frame_ms, windows):
    return page.evaluate("""([ms, n]) => { V3.tuned = false; V3.warm = false; V3.frames = V3.ms = 0;
        V3.renderer.setPixelRatio(2); V3.renderer.shadowMap.enabled = true; V3.gfx.bloom(true); const out = [];
        const per = Math.ceil(2500 / ms);   // frames in one 2.5 s stretch
        for (let k = 0; k < n; k++) { for (let i = 0; i < per; i++) tune(ms);
          out.push([V3.gfx.bloom(), V3.renderer.getPixelRatio(), V3.renderer.shadowMap.enabled]); }
        return [out, V3.tuned]; }""", [frame_ms, windows])


def test_a_slow_phone_turns_the_glow_off_before_the_pixel_ratio(site, context):
    page = ready(site, context)
    # 20 a second: the first stretch only warms up; then glow off, 1.5, 1, and at last the shadows.
    got, tuned = tune_run(page, 50, 5)
    assert got == [[True, 2, True], [False, 2, True], [False, 1.5, True], [False, 1, True], [False, 1, False]], got
    assert tuned
    # 25 a second: below 27, so the glow and the pixels go, but it keeps the shadows.
    got, tuned = tune_run(page, 40, 5)
    assert got[-1] == [False, 1, True] and tuned, got
    assert page.errors == []


def test_a_phone_held_at_30_keeps_everything(site, context):
    """A fast phone, or one whose screen battery saving holds at 30 a second."""
    page = ready(site, context)
    for ms in (16, 33.4):
        got, tuned = tune_run(page, ms, 3)
        assert got[-1] == [True, 2, True] and tuned, (ms, got)
    assert page.errors == []


def test_a_slow_phone_loses_the_glow_after_five_seconds(site, context):
    """At 10 a second the glow goes after 2.5 s of warm-up and 2.5 s of measuring, not 18 s."""
    page = ready(site, context)
    got = page.evaluate("""(() => { V3.tuned = false; V3.warm = false; V3.frames = V3.ms = 0; V3.gfx.bloom(true);
        const out = [];
        for (let i = 1; i <= 50; i++) { tune(100); if (i === 49 || i === 50) out.push([i * 100, V3.gfx.bloom()]); }
        return out; })()""")
    assert got == [[4900, True], [5000, False]], got
    assert page.errors == []


def test_the_library_and_tune_do_not_undo_each_other(site, context):
    """Once the library has stepped (the glow off), tune() goes straight to the pixel ratio and
    never turns the glow back on; the library's step stays where it went."""
    page = ready(site, context)
    got = page.evaluate("""(() => { V3.renderer.setPixelRatio(2); V3.gfx.tier(1);
        V3.tuned = false; V3.warm = false; V3.frames = V3.ms = 0; const out = [];
        for (let k = 0; k < 3; k++) { for (let i = 0; i < 50; i++) tune(50);
          out.push([V3.gfx.tier(), V3.gfx.bloom(), V3.renderer.getPixelRatio()]); }
        return out; })()""")
    assert got == [[1, False, 2], [1, False, 1.5], [1, False, 1]], got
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
