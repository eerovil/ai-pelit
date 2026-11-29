"""Seittisankari v7 (#597): the 3D games' shared nicer graphics (lib/grafiikka-1). A slow phone turns
the glow off first, and only then draws fewer pixels (Eero's request). The game loads lib/three, so
these tests are `alone` and run on the AgentDeck host."""
from test_seittisankari_v8 import go, open_game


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
    # Every frame reported as 20 fps: a slow phone.
    page.evaluate("""(() => { const d = L3D.draw; L3D.draw = (s, dt) => d(s, 0.05); })()""")
    page.wait_for_function("!L3D.gfx.bloom()", timeout=20000)
    assert page.evaluate("L3D.pixelRatio()") == pr0
    if pr0 > 0.75:
        page.wait_for_function(f"L3D.pixelRatio() < {pr0}", timeout=20000)
        assert page.evaluate("L3D.gfx.bloom()") is False
    assert page.errors == []
