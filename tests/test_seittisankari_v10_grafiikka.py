"""Seittisankari v7 (#597): the 3D games' shared nicer graphics. A slow phone turns the glow off
first, and only then draws fewer pixels (Eero's request). v9 (#628): the graphics are lib/grafiikka-2,
which steps itself down on a slow phone; the game's own step does not fight it. The game loads
lib/three, so these tests are `alone` and run on the AgentDeck host."""
from test_seittisankari_v10 import go, open_game


def test_the_city_uses_the_shared_nicer_graphics(site, context):
    page = open_game(site, context)
    page.wait_for_function("window.L3D && L3D.ready && !L3D.failed", timeout=20000)
    assert page.evaluate("!!window.AiPelitGrafiikka && !!L3D.gfx")
    # The glow is on at the start (this host's GPU has float buffers), with the soft blob shadows.
    assert page.evaluate("L3D.gfx.bloom()") is True
    assert page.errors == []


def test_the_heroes_shadow_has_a_soft_edge(site, context):
    """The game has no shadow maps, so the library's soft shadows reach nothing: the dark circle
    under the hero fades out to its rim itself (an alpha map, full in the middle, none at the rim)."""
    page = open_game(site, context)
    go(page)
    page.wait_for_function("L3D.ready && L3D.heroShadows().length > 0", timeout=20000)
    centre, half, rim = page.evaluate("""(() => {
      const m = L3D.heroShadows()[0].material, img = m.alphaMap && m.alphaMap.image;
      if (!img) return [null, null, null];
      const g = img.getContext('2d'), w = img.width, at = x => g.getImageData(x, w / 2, 1, 1).data[0];
      return [at(w / 2), at(Math.round(w * 0.75)), at(w - 1)];
    })()""")
    assert centre == 255
    assert rim < 20 and rim < half < centre
    assert page.errors == []


def test_a_slow_phone_turns_the_glow_off_before_drawing_fewer_pixels(site, context):
    page = open_game(site, context)
    go(page)
    page.wait_for_function("L3D.ready && L3D.gfx && L3D.gfx.bloom()", timeout=20000)
    pr0 = page.evaluate("L3D.pixelRatio()")
    # Every frame reported as 20 fps to the game and 40 fps to the library: a slow phone.
    # v9 (#628): the library turns the glow off itself; the game then draws fewer pixels.
    page.evaluate("""(() => { const d = L3D.draw; L3D.draw = (s, dt) => d(s, 0.05);
      let t = 0; L3D.gfx.now = () => (t += 25); })()""")
    page.wait_for_function("!L3D.gfx.bloom()", timeout=20000)
    assert page.evaluate("L3D.gfx.tier()") >= 1
    assert page.evaluate("L3D.pixelRatio()") == pr0
    if pr0 > 0.75:
        page.wait_for_function(f"L3D.pixelRatio() < {pr0}", timeout=20000)
        assert page.evaluate("L3D.gfx.bloom()") is False
    assert page.errors == []


def test_v9_loads_grafiikka_2(site, context):
    page = open_game(site, context)
    page.wait_for_function("window.L3D && L3D.ready && !L3D.failed", timeout=20000)
    srcs = page.evaluate("[...document.scripts].map(s => s.getAttribute('src') || '')")
    assert "../../../lib/grafiikka-2/grafiikka.js" in srcs
    assert not any("grafiikka-1" in s for s in srcs)
    assert page.evaluate("L3D.gfx.tier()") == 0
    assert page.errors == []


def test_when_the_library_already_dropped_the_glow_the_game_lowers_pixels_next(site, context):
    """The library's own step turned the glow off: the game's slow-phone step does not spend a
    round on the glow, it draws fewer pixels, and the library's step stays where it was."""
    page = open_game(site, context)
    go(page)
    page.wait_for_function("L3D.ready && L3D.gfx && L3D.gfx.bloom()", timeout=20000)
    pr0 = page.evaluate("L3D.pixelRatio()")
    if pr0 <= 0.75:
        return
    # The library's own clock at 60 fps, so a slow test host does not step it on.
    page.evaluate("""(() => { let t = 0; L3D.gfx.now = () => (t += 16); })()""")
    page.evaluate("L3D.gfx.tier(1)")
    assert page.evaluate("L3D.gfx.bloom()") is False
    page.evaluate("""(() => { const d = L3D.draw; L3D.draw = (s, dt) => d(s, 0.05); })()""")
    # The game's first window only warms up, the second one steps: about 5 s of play at 20 fps.
    page.wait_for_function(f"L3D.pixelRatio() < {pr0}", timeout=20000)
    assert page.evaluate("L3D.gfx.tier()") == 1
    page.evaluate("L3D.gfx.tier(0)")
    assert page.evaluate("L3D.gfx.bloom()") is True   # the game never asked for the glow off
    assert page.errors == []


def test_a_phone_the_library_judges_too_slow_drops_to_its_last_step_and_still_plays(site, context):
    page = open_game(site, context)
    go(page)
    page.wait_for_function("L3D.ready && L3D.gfx", timeout=20000)
    # The library's clock says 45 ms a frame (22 fps): it goes straight to step 3, nothing added.
    page.evaluate("""(() => { let t = 0; L3D.gfx.now = () => (t += 45); })()""")
    page.wait_for_function("L3D.gfx.tier() === 3", timeout=20000)
    assert page.evaluate("L3D.gfx.bloom()") is False
    page.wait_for_timeout(500)
    assert page.evaluate("L3D.ready && !L3D.failed && mode === 'play'")
    assert page.errors == []


def test_a_phone_held_at_30_fps_keeps_its_glow_and_its_pixels(site, context):
    """v9 (#628): a phone held at 30 frames a second to save battery draws 33 ms frames however light
    the picture is. The library keeps its step there, and the game's own step follows it: no glow
    turned off, no pixels taken away."""
    page = open_game(site, context)
    go(page)
    page.wait_for_function("L3D.ready && L3D.gfx && L3D.gfx.bloom()", timeout=20000)
    pr0 = page.evaluate("L3D.pixelRatio()")
    page.evaluate("""(() => { const d = L3D.draw; L3D.draw = (s, dt) => d(s, 0.033);
      let t = 0; L3D.gfx.now = () => (t += 33); })()""")
    # The game counts 33 ms for each frame drawn: 6.5 s here is several of its 2.5 s windows.
    page.wait_for_timeout(6500)
    assert page.evaluate("L3D.gfx.tier()") == 0
    assert page.evaluate("L3D.gfx.bloom()") is True
    assert page.evaluate("L3D.pixelRatio()") == pr0
    assert page.errors == []
