"""Kaaosrata v12 (#589): the 3D games' shared nicer graphics, since v13 (#617) lib/grafiikka-2. A slow phone turns the glow off
first, and only then draws fewer pixels (Eero's request). The game loads lib/three, so these tests are `alone`
and run on the AgentDeck host."""
from test_kaaosrata_v13_asut import go, open_game


def test_the_course_uses_the_shared_nicer_graphics(site, context):
    page = open_game(site, context)
    go(page)
    page.wait_for_timeout(300)
    assert page.evaluate("!!window.AiPelitGrafiikka && !!K3D.gfx")
    # The glow is on at the start (this host's GPU has float buffers); the library's sky is in the scene.
    assert page.evaluate("K3D.gfx.bloom()") is True
    assert page.evaluate("!!K3D.gfx.sky.parent")
    assert page.errors == []


def test_the_runners_shadow_has_a_soft_edge(site, context):
    """The round shadow under each runner fades out to its rim (an alpha map, full in the middle, none at the rim)."""
    page = open_game(site, context)
    go(page)
    centre, half, rim = page.evaluate("""(() => {
      const img = K3D.shadow().alphaMap && K3D.shadow().alphaMap.image;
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
    page.wait_for_function("K3D.gfx && K3D.gfx.bloom()", timeout=20000)
    pr0 = page.evaluate("K3D.pixelRatio()")
    # Every frame measured as 50 ms apart: a phone at 20 frames a second.
    page.evaluate("(() => { let n = 0; K3D.now = () => (n += 50); })()")
    page.wait_for_function("!K3D.gfx.bloom()", timeout=20000)
    assert page.evaluate("K3D.pixelRatio()") == pr0
    if pr0 > 0.75:
        page.wait_for_function(f"K3D.pixelRatio() < {pr0}", timeout=20000)
        assert page.evaluate("K3D.gfx.bloom()") is False
    assert page.errors == []


def test_a_phone_held_at_30_frames_a_second_keeps_its_glow(site, context):
    """As in Hiihto v9: slow is below 27 frames a second, so a phone whose screen is held at 30 (battery saving)
    keeps the glow and its sharpness."""
    page = open_game(site, context)
    go(page)
    page.wait_for_function("K3D.gfx && K3D.gfx.bloom()", timeout=20000)
    pr0 = page.evaluate("K3D.pixelRatio()")
    page.evaluate("(() => { let n = 0; K3D.now = () => (n += 33.4); })()")
    # Long enough for the warm-up stretch and three judged stretches of 90 frames.
    page.wait_for_timeout(8000)
    assert page.evaluate("[K3D.gfx.bloom(), K3D.pixelRatio()]") == [True, pr0]
    assert page.errors == []


def test_v13_uses_grafiikka_2_which_steps_down_on_a_slow_phone(site, context):
    """v12 on grafiikka-1 ran at 17 frames a second on a Redmi Note 5, 60 without it (#617). v13 takes
    grafiikka-2, which drops to nothing added when the phone is that slow, and the race goes on."""
    page = open_game(site, context)
    go(page)
    page.wait_for_function("K3D.gfx && K3D.gfx.bloom()", timeout=20000)
    assert page.evaluate("AiPelitGrafiikka.version") == 2
    assert page.evaluate("K3D.gfx.tier()") == 0
    # Every frame 60 ms apart: a phone at 17 frames a second.
    page.evaluate("(() => { let t = 0; K3D.gfx.now = () => (t += 60); })()")
    page.wait_for_function("K3D.gfx.tier() === 3", timeout=20000)
    assert page.evaluate("[K3D.gfx.bloom(), !!K3D.gfx.sky.parent]") == [False, False]
    page.wait_for_timeout(500)
    assert page.errors == []
