"""Lattia on laavaa v5 (#590): the 3D games' nicer graphics — tone mapping, the gradient sky with
clouds over the roof stage, rim light, colour grade, ground texture, glow and soft shadows, no
vignette — and a slow phone gives the glow up first. v6 (#623) takes them from lib/grafiikka-2, which
steps itself down on a slow phone; the game's own steps and the library's only lower the cost.
Loads lib/three, so `alone` (scripts/host-tests.sh)."""
from io import BytesIO

import pytest

from test_lattia_on_laavaa_v6 import KEY, go, open_game


def ready(site, context, width=360, height=740):
    page = open_game(site, context, width, height)
    page.wait_for_function("window.L3D && (L3D.renderer || L3D.failed)", timeout=15000)
    if page.evaluate("L3D.failed || !L3D.gfx"):
        pytest.skip("this Chromium has no WebGL")
    # v6: lib/grafiikka-2 judges the frames it draws. The tests pin it to a phone that keeps 60,
    # whatever this host draws, from step 0; a test that wants a slow phone moves the clock itself.
    page.evaluate("L3D.gfx.tier(0)")
    fake_frames(page, [16])
    return page


def fake_frames(page, gaps):
    """Swap the library's clock for one that moves by the given gaps (ms, in turn) on each
    animation frame: a phone's own frame rate, whatever this host draws."""
    page.evaluate("""gaps => { let t = 0, i = 0; const me = {};
      L3D.fakeClock = me;
      (function f() { if (L3D.fakeClock !== me) return; t += gaps[i++ % gaps.length]; requestAnimationFrame(f); })();
      L3D.gfx.now = () => t; }""", gaps)


def test_the_shared_graphics_are_on(site, context):
    page = ready(site, context)
    go(page)
    page.wait_for_timeout(400)
    # Neutral tone mapping, the glow, the plain PCF shadows the library widens, and no vignette
    # (the library has none; nothing here darkens the corners).
    assert page.evaluate("L3D.renderer.toneMapping") == 7
    assert page.evaluate("L3D.gfx.bloom()") is True
    assert page.evaluate("L3D.renderer.shadowMap.type") == 1
    got = page.evaluate("""() => { let r = null; L3D.gfx.sky.parent.traverse(o => {
      if (o.isDirectionalLight && o.castShadow) r = o.shadow.radius; }); return r; }""")
    assert got >= 3
    assert page.errors == []


def lava_patch(page, x, y, size=40):
    """Mean (r, g, b) of a patch of the real screen."""
    from PIL import Image
    img = Image.open(BytesIO(page.screenshot(clip={"x": x, "y": y, "width": size, "height": size}))).convert("RGB")
    px = list(img.get_flattened_data())
    return [sum(p[i] for p in px) / len(px) for i in range(3)]


@pytest.mark.parametrize("size,glow", [((360, 740), True), ((740, 360), True), ((360, 740), False),
                                       ((360, 740), "tier1"), ((360, 740), "tier3")])
def test_the_lava_stays_red_and_glows_not_a_pink_haze(site, context, size, glow):
    page = ready(site, context, *size)
    go(page)
    page.evaluate("() => { world.rt = 25; L3D.gfx.tier(0); }")
    if glow is not True:
        # A slow phone's glow off (the game's own step, or the library's step 1, or its step 3 with
        # the game's own tone mapping and three.js's own shaders, v6): the lava is a little
        # brighter (0.8, not 0.6) and still red.
        page.evaluate({False: "L3D.gfx.bloom(false)", "tier1": "L3D.gfx.tier(1)", "tier3": "L3D.gfx.tier(3)"}[glow])
        assert page.evaluate("L3D.lavaK()") == 0.8
        page.wait_for_timeout(300)
    page.wait_for_timeout(800)
    # Patches of the floor that are on the screen; the red ones are open lava (a piece, a kid or a
    # button covers the others).
    pts = page.evaluate("""() => { const L = lavaAt(world.rt, world), out = [];
      for (let x = -6; x <= 6; x += 1.5) for (let z = -4; z <= 4.5; z += 1.5) { const p = L3D.project(x, L, z);
        if (p && p[0] > 30 && p[0] < innerWidth - 30 && p[1] > 30 && p[1] < innerHeight - 30) out.push(p); }
      return out; }""")
    lava = sorted(c[2] for c in (lava_patch(page, x - 15, y - 15, 30) for x, y in pts) if c[0] > 150 and c[0] > 2 * c[1])
    assert len(lava) >= 5, lava
    # Red and orange, with no blue: the old almost pure red light under the shared tone mapping
    # burnt out towards pink, where blue rose with green (a median blue of 45 to 75 on this host;
    # 0 to 15 now).
    assert lava[len(lava) // 2] < 30, lava
    assert page.errors == []


def test_the_sky_is_the_rooms_own_indoors_and_a_cloudy_dusk_over_the_roof(site, context):
    context.add_init_script(f"localStorage.setItem('{KEY}auki', '4');")
    page = ready(site, context)
    go(page)
    page.wait_for_timeout(300)
    u = "L3D.gfx.sky.material.uniforms"
    indoor = page.evaluate(f"""() => {{ const z = {u}.uZen.value, bg = L3D.gfx.sky.parent.background;
      return [{u}.uClouds.value, Math.abs(z.r - bg.r * 0.7) + Math.abs(z.g - bg.g * 0.7) + Math.abs(z.b - bg.b * 0.7)]; }}""")
    assert indoor[0] == 0 and indoor[1] < 1e-6, indoor
    # Koko talo with the lava up to the roof: the sea, the fog and the sky with clouds.
    page.reload()
    page.wait_for_function("typeof mode !== 'undefined' && mode === 'menu'")
    page.evaluate("() => { AiPelitScores.submit = () => {}; }")
    page.locator("#rooms button").nth(3).click()
    go(page)
    page.evaluate("""() => { world.rt = 128; world.kids.forEach(k => { if (k !== me) k.y = 6.4; });
      Object.assign(me, { x: 0, z: 0, y: 6.4, vy: 0, ground: true }); }""")
    page.wait_for_function(f"{u}.uClouds.value === 0.8", timeout=5000)
    assert page.evaluate(f"'#' + {u}.uZen.value.getHexString()") == "#6f78c4"
    assert page.evaluate(f"'#' + {u}.uHor.value.getHexString()") == "#f2a27a"
    assert page.errors == []


def state(page):
    return page.evaluate("[L3D.gfx.tier(), L3D.gfx.bloom(), L3D.renderer.getPixelRatio(), L3D.renderer.shadowMap.enabled]")


def test_the_game_steps_down_only_after_the_librarys_last_step(site, context):
    # v6 (#623): lib/grafiikka-2 drops its own looks first. While it still has a step left, the
    # game's tune() measures nothing and drops nothing (v5 turned the glow off itself, and then cut
    # the pixels for slow frames the library's step had already fixed). After the library's step 3
    # the game waits one window (the shaders build again), then lowers the pixels, then the shadows.
    page = ready(site, context)
    go(page)
    got = page.evaluate("""(() => {
        const out = [], st = () => out.push([L3D.gfx.tier(), L3D.gfx.bloom(), L3D.renderer.getPixelRatio(), L3D.renderer.shadowMap.enabled]);
        L3D.tuneReset(1.5);
        for (let i = 0; i < 80; i++) L3D.tune(0.1); st();      // step 0: nothing
        L3D.gfx.tier(1);
        for (let i = 0; i < 80; i++) L3D.tune(0.1); st();      // step 1: only the library's
        L3D.gfx.tier(3);
        for (let k = 0; k < 3; k++) { for (let i = 0; i < 26; i++) L3D.tune(0.1); st(); }
        return out; })()""")
    assert got == [[0, True, 1.5, True], [1, False, 1.5, True],
                   [3, False, 1.5, True], [3, False, 1, True], [3, False, 1, False]], got
    assert page.errors == []


def test_a_phone_held_at_30_keeps_everything(site, context):
    # A phone that saves battery draws every frame 33 ms apart. The library keeps its step 0 for it
    # on purpose, so the game keeps its glow, pixels and shadows too (v5's tune() dropped them all).
    page = ready(site, context)
    go(page)
    page.evaluate("L3D.tuneReset(1.5)")
    fake_frames(page, [33.3, 33.4])
    page.wait_for_timeout(4000)
    page.evaluate("() => { for (let i = 0; i < 300; i++) L3D.tune(1 / 30); }")
    assert state(page) == [0, True, 1.5, True]
    assert page.errors == []


def test_a_round_that_slows_down_later_still_steps_down(site, context):
    # A fast start ended the tuning for good (#614's review); it keeps measuring.
    page = ready(site, context)
    go(page)
    got = page.evaluate("""(() => {
        L3D.tuneReset(1.5); L3D.gfx.tier(3);
        for (let i = 0; i < 600; i++) L3D.tune(1 / 60);       // ten fast seconds
        for (let i = 0; i < 26; i++) L3D.tune(0.1);           // then one slow window
        return [L3D.gfx.tier(), L3D.gfx.bloom(), L3D.renderer.getPixelRatio(), L3D.renderer.shadowMap.enabled]; })()""")
    assert got == [3, False, 1, True], got
    assert page.errors == []


def test_a_fast_phone_keeps_everything_after_the_menu_and_the_warm_up(site, context):
    page = ready(site, context)
    page.wait_for_timeout(3000)
    go(page)
    page.evaluate("L3D.tuneReset(1.5)")
    page.wait_for_timeout(3000)
    page.evaluate("() => { for (let i = 0; i < 400; i++) L3D.tune(1 / 60); }")
    assert state(page) == [0, True, 1.5, True]
    assert page.errors == []


def test_the_menu_does_not_look_slow_to_the_library(site, context):
    # v6 (#623): lib/grafiikka-2 judges the frames it draws. v5 drew the menu only every other
    # frame, so a phone that nearly kept 60 (one frame in four a little late) looked like one under
    # 27 to the library, and it dropped all the nicer graphics on the menu for the whole visit. The
    # menu draws every frame now.
    page = ready(site, context)
    fake_frames(page, [15, 15, 15, 25])
    page.wait_for_timeout(4000)
    assert page.evaluate("typeof mode !== 'undefined' && mode") == "menu"
    assert page.evaluate("L3D.gfx.tier()") == 0
    assert page.errors == []


def test_a_slow_round_steps_the_library_down_and_then_the_game(site, context):
    # A phone at 40 frames a second in a round: the library drops its glow and steps on down to 3;
    # then the game lowers the pixels and the shadows. Nothing turns back on. The library's clock
    # moves only as this host draws, so the test waits for the steps, not for a time.
    page = ready(site, context)
    go(page)
    page.evaluate("L3D.tuneReset(1.5)")
    fake_frames(page, [25])
    page.wait_for_function("L3D.gfx.tier() >= 1 && !L3D.gfx.bloom()", timeout=20000)
    page.wait_for_function("L3D.gfx.tier() === 3", timeout=20000)
    got = page.evaluate("""(() => { const out = [];
        L3D.tuneReset();
        for (let k = 0; k < 2; k++) { for (let i = 0; i < 56; i++) L3D.tune(0.045);
          out.push([L3D.gfx.tier(), L3D.gfx.bloom(), L3D.renderer.getPixelRatio(), L3D.renderer.shadowMap.enabled]); }
        return out; })()""")
    assert got == [[3, False, 1, True], [3, False, 1, False]], got
    assert page.errors == []
