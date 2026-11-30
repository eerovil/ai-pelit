"""Seittisankari v7 (#597): the 3D games' shared nicer graphics. A slow phone turns the glow off
first, and only then draws fewer pixels (Eero's request). v9 (#628): the graphics are lib/grafiikka-2,
which steps itself down on a slow phone; the game's own step does not fight it. v10 (#671):
lib/grafiikka-3, against z-fighting (#655: "3d peleissä paljon z-fighting flickeriä"). The game loads
lib/three, so these tests are `alone` and run on the AgentDeck host."""
from test_seittisankari_v10 import go, open_game


def pin_clock(page):
    """A steady 60 frames a second for the library's own judge (#655): on a loaded test host its
    first seconds can come out slow and step the library down. A test of the steps sets its own
    clock after this."""
    page.evaluate("(() => { let t = 0; L3D.gfx.now = () => (t += 16); L3D.gfx.tier(0); })()")


def test_the_city_uses_the_shared_nicer_graphics(site, context):
    page = open_game(site, context)
    page.wait_for_function("window.L3D && L3D.ready && !L3D.failed", timeout=20000)
    assert page.evaluate("!!window.AiPelitGrafiikka && !!L3D.gfx")
    pin_clock(page)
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
    page.wait_for_function("L3D.ready && L3D.gfx", timeout=20000)
    pin_clock(page)
    page.wait_for_function("L3D.gfx.bloom()", timeout=20000)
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


def test_v10_loads_grafiikka_3(site, context):
    page = open_game(site, context)
    page.wait_for_function("window.L3D && L3D.ready && !L3D.failed", timeout=20000)
    pin_clock(page)
    srcs = page.evaluate("[...document.scripts].map(s => s.getAttribute('src') || '')")
    assert "../../../lib/grafiikka-3/grafiikka.js" in srcs
    assert not any("grafiikka-1" in s or "grafiikka-2" in s for s in srcs)
    assert page.evaluate("AiPelitGrafiikka.version") == 3
    assert page.evaluate("L3D.gfx.tier()") == 0
    assert page.errors == []


def test_when_the_library_already_dropped_the_glow_the_game_lowers_pixels_next(site, context):
    """The library's own step turned the glow off: the game's slow-phone step does not spend a
    round on the glow, it draws fewer pixels, and the library's step stays where it was."""
    page = open_game(site, context)
    go(page)
    page.wait_for_function("L3D.ready && L3D.gfx", timeout=20000)
    pin_clock(page)
    page.wait_for_function("L3D.gfx.bloom()", timeout=20000)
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
    page.wait_for_function("L3D.ready && L3D.gfx", timeout=20000)
    pin_clock(page)
    page.wait_for_function("L3D.gfx.bloom()", timeout=20000)
    pr0 = page.evaluate("L3D.pixelRatio()")
    page.evaluate("""(() => { const d = L3D.draw; L3D.draw = (s, dt) => d(s, 0.033);
      let t = 0; L3D.gfx.now = () => (t += 33); })()""")
    # The game counts 33 ms for each frame drawn: 6.5 s here is several of its 2.5 s windows.
    page.wait_for_timeout(6500)
    assert page.evaluate("L3D.gfx.tier()") == 0
    assert page.evaluate("L3D.gfx.bloom()") is True
    assert page.evaluate("L3D.pixelRatio()") == pr0
    assert page.errors == []


def test_reversed_depth_into_a_float_depth_buffer_and_a_near_distance_of_30_cm(site, context):
    """v10 (#671): this host's Chromium has reversed depth and float depth buffers, as most phones do."""
    page = open_game(site, context)
    go(page)
    page.wait_for_function("L3D.ready && L3D.gfx", timeout=20000)
    pin_clock(page)
    page.wait_for_timeout(200)
    assert page.evaluate("L3D.gfx.depthInfo()") == {"reversed": True, "float": True, "near": 0.3, "far": 800}
    assert page.errors == []


# Every mesh in the scene with play going on: the rank and offset of each flat thing lying on another,
# and any material with an offset of its own (the library marks each of its layers).
LAYERS = """() => { const out = { own: [], ground: null, far: null, shadows: [] };
  const v = o => [o.material.userData.gfxLayer === undefined ? null : o.material.userData.gfxLayer, o.renderOrder,
    o.material.polygonOffset, o.material.polygonOffsetFactor, o.material.polygonOffsetUnits];
  L3D.ground.parent.parent.traverse(o => { if (!o.isMesh) return;
    for (const m of [].concat(o.material)) if (m.polygonOffset && m.userData.gfxLayer === undefined) out.own.push(o.type); });
  out.ground = v(L3D.ground); out.far = v(L3D.far);
  out.shadows = [...new Set(L3D.heroShadows().map(m => v(m).join(':')))];
  return out; }"""


def test_the_shadows_are_layers_of_the_library_and_the_streets_stand_clear(site, context):
    """v10 (#671): the heroes' blob shadows lie on the streets and the roofs: a layer of lib/grafiikka-3,
    and no material in the scene sets an offset of its own. The streets lie on nothing: the land past
    the city is 30 cm under them, and an offset on the streets would pull them over the parks' and
    sidewalks' tops far away on a phone without reversed depth (helper check on #673)."""
    page = open_game(site, context)
    go(page)
    page.wait_for_function("L3D.ready && L3D.heroShadows().length > 0", timeout=20000)
    pin_clock(page)
    got = page.evaluate(LAYERS)
    assert got["own"] == [], got["own"]
    assert got["far"] == [None, 0, False, 0, 0]
    assert got["ground"] == [None, 0, False, 0, 0]
    assert page.evaluate("L3D.far.position.y") == -0.3
    assert got["shadows"] == ["1:1:true:-1:-4"]
    assert page.errors == []


def test_without_the_library_the_same_offsets_by_hand(site, context):
    """A phone where the shared graphics did not load: the game gives each layer the library's offset
    and draw order itself."""
    context.route("**/lib/grafiikka-3/**", lambda route: route.abort())
    page = open_game(site, context)
    go(page)
    page.wait_for_function("L3D.ready && !L3D.failed && L3D.heroShadows().length > 0", timeout=20000)
    assert page.evaluate("!window.AiPelitGrafiikka && !L3D.gfx")
    got = page.evaluate(LAYERS)
    # Unmarked offsets: only each hero's shadow, nothing else in the scene.
    assert len(got["own"]) == page.evaluate("L3D.heroShadows().length"), got["own"]
    assert got["far"] == [None, 0, False, 0, 0]
    assert got["ground"] == [None, 0, False, 0, 0]
    assert got["shadows"] == [":1:true:-1:-4"]   # no library mark: null joins as nothing
    assert page.errors == []


def test_a_point_behind_the_camera_has_no_screen_point(site, context):
    """The web's aim marks and the crooks' labels: a point behind the camera is not drawn. With
    reversed depth v9's depth test let it through, mirrored (Yöajo's helper find on #658)."""
    page = open_game(site, context)
    go(page)
    page.wait_for_function("L3D.ready && L3D.gfx", timeout=20000)
    pin_clock(page)
    got = page.evaluate("""() => { const c = L3D.camAt(), h = world.hero;
      const dx = h.x - c[0], dz = h.z - c[2], n = Math.hypot(dx, dz) || 1;
      const ahead = L3D.project(c[0] + dx / n * 20, h.y + 1.5, c[2] + dz / n * 20);
      const behind = L3D.project(c[0] - dx / n * 20, h.y + 1.5, c[2] - dz / n * 20);
      return [!!ahead, behind]; }""")
    assert got == [True, None], got
    assert page.errors == []
