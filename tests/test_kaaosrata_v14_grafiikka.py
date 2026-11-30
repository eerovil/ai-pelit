"""Kaaosrata v12 (#589): the 3D games' shared nicer graphics, since v13 (#617) lib/grafiikka-2. A slow phone turns the glow off
first, and only then draws fewer pixels (Eero's request). v14 (#663): lib/grafiikka-3, against z-fighting: Eero saw
"paljon z-fighting flickeriä" in the 3D games (#655). The game loads lib/three, so these tests are `alone`
and run on the AgentDeck host."""
from conftest import ROOT
from test_kaaosrata_v14_asut import URL, go, open_game


def ready(site, context):
    """A solo race in 3D, the library's own clock at a steady 60 frames a second (#655): on a loaded test host its
    first seconds can come out slow and step it down (Hiihto v17 saw it). A test of the steps sets its own clock."""
    page = open_game(site, context)
    go(page)
    page.wait_for_function("!!K3D.gfx", timeout=20000)
    page.evaluate("(() => { let t = 0; K3D.gfx.now = () => (t += 16); K3D.gfx.tier(0); })()")
    return page


def test_the_course_uses_the_shared_nicer_graphics(site, context):
    page = ready(site, context)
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
    page = ready(site, context)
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
    page = ready(site, context)
    page.wait_for_function("K3D.gfx && K3D.gfx.bloom()", timeout=20000)
    pr0 = page.evaluate("K3D.pixelRatio()")
    page.evaluate("(() => { let n = 0; K3D.now = () => (n += 33.4); })()")
    # Long enough for the warm-up stretch and three judged stretches of 90 frames.
    page.wait_for_timeout(8000)
    assert page.evaluate("[K3D.gfx.bloom(), K3D.pixelRatio()]") == [True, pr0]
    assert page.errors == []


def test_grafiikka_3_steps_down_on_a_slow_phone(site, context):
    """v12 on grafiikka-1 ran at 17 frames a second on a Redmi Note 5, 60 without it (#617). v13 took
    grafiikka-2, which drops to nothing added when the phone is that slow, and the race goes on; v14's
    grafiikka-3 (#663) does the same."""
    page = ready(site, context)
    page.wait_for_function("K3D.gfx.bloom()", timeout=20000)
    assert page.evaluate("AiPelitGrafiikka.version") == 3
    assert page.evaluate("K3D.gfx.tier()") == 0
    # Every frame 60 ms apart: a phone at 17 frames a second.
    page.evaluate("(() => { let t = 0; K3D.gfx.now = () => (t += 60); })()")
    page.wait_for_function("K3D.gfx.tier() === 3", timeout=20000)
    assert page.evaluate("[K3D.gfx.bloom(), !!K3D.gfx.sky.parent]") == [False, False]
    page.wait_for_timeout(500)
    assert page.errors == []


def test_reversed_depth_into_a_float_depth_buffer_and_a_near_distance_of_30_cm(site, context):
    page = ready(site, context)
    page.wait_for_timeout(200)
    assert page.evaluate("K3D.gfx.depthInfo()") == {"reversed": True, "float": True, "near": 0.3, "far": 200}
    assert page.errors == []


# Every course built: which rank each kind of flat thing lying on the floor got, as
# "gfxLayer:renderOrder:factor:units", and any material in the world with an offset of its own.
LAYERS = """() => { const out = { own: [], kinds: {}, n: {} }, lib = !!K3D.gfx;
  const add = (k, o) => { const m = o.material, v = [lib ? m.userData.gfxLayer : '-', o.renderOrder, m.polygonOffsetFactor, m.polygonOffsetUnits].join(':');
    (out.kinds[k] = out.kinds[k] || new Set()).add(v); out.n[k] = (out.n[k] || 0) + 1; };
  for (const c of RADAT) { useCourse(c.id); K3D.build();
    K3D.world.traverse(o => { if (!o.isMesh) return;
      for (const m of [].concat(o.material)) if (lib && m.polygonOffset && m.userData.gfxLayer === undefined) out.own.push(c.id + ':' + o.geometry.type);
      const g = o.geometry.type, m = o.material;
      if (g === 'PlaneGeometry' && m.isMeshStandardMaterial) add('belt', o);
      else if (g === 'PlaneGeometry' && m.side !== THREE_SIDE) add('paint', o);
      else if (g === 'PlaneGeometry') add('sign', o);
      else if (o.scale.y === 0.04) add('cross', o);
      else if (o.renderOrder || m.polygonOffset) add('other', o); }); }
  K3D.scene.traverse(o => { if (o.isMesh && o.geometry.type === 'CircleGeometry') add('shadow', o); });
  for (const k in out.kinds) out.kinds[k] = [...out.kinds[k]].sort();
  return out; }""".replace("THREE_SIDE", "2")  # THREE.DoubleSide: the standing MAALI sign


def test_everything_lying_on_the_floor_is_a_layer_of_the_library_in_order(site, context):
    """On every course: the belts, the disc crosses, the section names, the checkpoint lines, the finish
    line and the runners' round shadows are layers of lib/grafiikka-3, each rank above what it lies on,
    the standing MAALI sign and the solid shapes are not, and no material sets an offset of its own."""
    page = ready(site, context)
    got = page.evaluate(LAYERS)
    assert got["own"] == [], got["own"]
    want = {"belt": 1, "cross": 1, "paint": 2, "shadow": 3}
    assert sorted(got["kinds"]) == sorted([*want, "sign"]), got
    for k, rank in want.items():
        assert got["kinds"][k] == [f"{rank}:{rank}:{-rank}:{-4 * rank}"], (k, got["kinds"][k])
    assert got["kinds"]["sign"] == [":0:0:0"], got["kinds"]["sign"]  # no layer, no order, no offset
    # Six belts over the four courses, a cross of two bars on each of six discs, eight runners' shadows.
    assert got["n"]["belt"] == 6 and got["n"]["cross"] == 12 and got["n"]["shadow"] >= 8, got["n"]
    assert page.errors == []


def test_without_the_library_the_same_offsets_by_hand(site, context):
    """A phone where the shared graphics did not load: the game gives each layer the library's offset and draw order
    itself."""
    site.build(ROOT / "games")
    page = context.new_page()
    page.errors = []
    page.on("pageerror", lambda e: page.errors.append(str(e)))
    page.route("**/lib/grafiikka-3/**", lambda route: route.abort())
    page.goto(site.url + URL)
    go(page)
    page.wait_for_timeout(300)
    assert page.evaluate("[typeof AiPelitGrafiikka, K3D.gfx]") == ["undefined", None]
    got = page.evaluate(LAYERS)
    want = {"belt": 1, "cross": 1, "paint": 2, "shadow": 3}
    for k, rank in want.items():
        assert got["kinds"][k] == [f"-:{rank}:{-rank}:{-4 * rank}"], (k, got["kinds"][k])
    assert page.errors == []


def test_a_point_behind_the_camera_has_no_screen_point(site, context):
    """A runner's name tag is placed by K3D.project: a point behind the camera gets none. With reversed depth such a
    point projects to a depth below 0, which v13's test (depth above 1) let through, mirrored onto the screen."""
    page = ready(site, context)
    page.wait_for_timeout(200)
    got = page.evaluate("""() => { const c = K3D.cam.position, x = c.x, h = c.y - 2;
      // The game's y runs up the course, three.js's -z; the camera looks up the course.
      const ahead = K3D.project(x, h, -c.z + 10), behind = K3D.project(x, h, -c.z - 10);
      const v = new K3D.cam.position.constructor(x, h, c.z + 10).project(K3D.cam);
      return [K3D.gfx.depthInfo().reversed, !!ahead, behind, v.z < 0]; }""")
    assert got == [True, True, None, True], got
    assert page.errors == []
