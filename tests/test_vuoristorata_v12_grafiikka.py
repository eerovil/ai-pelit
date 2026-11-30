"""Vuoristorata v10 (#598): the 3D games' nicer graphics — tone mapping, the shared sky with
clouds in place of the game's own puffs, glow on the bolts, soft shadows on the grass. Since v11
(#629) they come from lib/grafiikka-2, which steps its own extras down on a slow phone; the game
lowers its pixel ratio and then its shadows only once the library's step has held for a whole
measured stretch, so the two never step down on the same slow seconds.
v12 (#672): lib/grafiikka-3, against z-fighting (#655): reversed depth into a float depth buffer, the
camera's near distance 0.3 m, and a sign's board a layer over its post."""
import pytest

from test_vuoristorata_v12 import build, open_page


@pytest.fixture
def page(site, browser):
    build(site)
    ctx, p = open_page(site, browser)
    if p.evaluate("!!window.noWebgl || !VR3D.gfx"):
        ctx.close()
        pytest.skip("this Chromium has no WebGL")
    # A steady 60 frames a second for the library's own judge (#655): on a loaded test host its first
    # seconds can come out slow and step the library down. The tests below set its step themselves.
    p.evaluate("(() => { let t = 0; VR3D.gfx.now = () => (t += 16); VR3D.gfx.tier(0); })()")
    yield p
    ctx.close()


def riding(page):
    page.click("#aja")
    page.wait_for_function("game.mode === 'ride'", timeout=8000)


def test_the_shared_graphics_replace_the_old_clouds(page):
    assert page.evaluate("renderer.toneMapping") == 7  # NeutralToneMapping
    assert page.evaluate("VR3D.gfx.bloom()") is True
    assert page.evaluate("VR3D.gfx.sky.parent === scene")
    # v9's own cloud puffs are hidden: the library's sky has the clouds.
    assert page.evaluate("VR3D.ownClouds.visible") is False
    # The library's sky starts at the fog colour (v9's sky blue), deeper blue overhead.
    assert page.evaluate("scene.background.equals(scene.fog.color)")
    assert page.evaluate("scene.fog.color.getHex()") == 0x9fd3f2
    assert page.evaluate("VR3D.gfx.sky.material.uniforms.uZen.value.getHexString('srgb')") == "4f8fd6"
    assert page.errors == []


def test_the_track_and_trees_cast_soft_shadows_on_the_grass_round_the_rider(page):
    riding(page)
    page.evaluate("auto = true")
    page.wait_for_function("game.car.s > 40", timeout=20000)
    got = page.evaluate("""(() => {
        const g = scene.getObjectByName('rata'); let cast = 0, basic = 0;
        g.traverse(o => { if (!o.isMesh) return; if (o.castShadow) cast++; if (o.castShadow && o.material.isMeshBasicMaterial) basic++; });
        const ground = scene.children.find(o => o.isMesh && o.geometry.type === 'PlaneGeometry');
        const t = VR3D.sun.target.position;
        return { on: renderer.shadowMap.enabled, sun: VR3D.sun.castShadow, cast, basic, ground: ground.receiveShadow,
                 radius: VR3D.sun.shadow.radius,
                 near: Math.hypot(t.x - camera.position.x, t.z - camera.position.z) };
    })()""")
    assert got["on"] and got["sun"] and got["ground"], got
    assert got["cast"] > 5 and got["basic"] == 0, got
    assert got["radius"] >= 3, got  # the library's soft shadows
    # The shadow box is centred on the ground just ahead of the rider.
    assert got["near"] < 20, got
    assert page.errors == []


def test_the_bolts_are_bright_enough_to_glow(page):
    riding(page)
    bright = page.evaluate("""(() => { let m = null; scene.getObjectByName('rata').traverse(o => {
        if (o.isMesh && o.geometry.type === 'OctahedronGeometry') m = o.material; });
        return m.emissive.r * m.emissiveIntensity; })()""")
    assert bright > 1
    assert page.errors == []


def test_the_game_uses_grafiikka_3(page):
    assert page.evaluate("AiPelitGrafiikka.version") == 3
    assert page.evaluate("[...document.scripts].some(s => s.src.endsWith('/lib/grafiikka-3/grafiikka.js'))")
    assert not page.evaluate("[...document.scripts].some(s => /grafiikka-[12]/.test(s.src))")


def test_a_slow_phone_waits_for_the_library_then_lowers_pixels_and_shadows(page):
    """10 frames a second: the library drops to its last step mid-stretch; that stretch is a
    warm-up, then the game lowers the pixel ratio, then the shadows, three seconds a step."""
    riding(page)
    got = page.evaluate("""(() => { const T = VR3D.tuning; T.done = false; T.warm = false; T.t = T.n = 0; T.tier = 0; VR3D.setRatio(2);
        const out = [];
        for (let k = 0; k < 5; k++) {
          for (let i = 0; i < 31; i++) { VR3D.tune(.1); if (k === 0 && i === 15) VR3D.gfx.tier(3); }
          out.push([VR3D.gfx.tier(), renderer.getPixelRatio(), renderer.shadowMap.enabled]); }
        return [out, T.done]; })()""")
    assert got[0] == [[3, 2, True], [3, 1, True], [3, 0.75, True], [3, 0.75, False], [3, 0.75, False]], got
    assert got[1] is True
    assert page.errors == []


def test_the_game_does_not_step_while_the_library_still_steps(page):
    """The library steps once a second; each stretch in which its step changed is not judged."""
    riding(page)
    got = page.evaluate("""(() => { const T = VR3D.tuning; T.done = false; T.warm = false; T.t = T.n = 0; T.tier = 0; VR3D.setRatio(2);
        const out = [];
        for (let k = 0; k < 3; k++) {
          for (let i = 0; i < 31; i++) VR3D.tune(.1);
          VR3D.gfx.tier(k + 1);
          out.push([renderer.getPixelRatio(), T.done]); }
        return out; })()""")
    # The first stretch ended before the library's first change, so it lowered the pixels once;
    # the next two (each with a library change in them) left them alone.
    assert got == [[1, False], [1, False], [1, False]], got
    assert page.errors == []


def test_a_phone_between_22_and_27_fps_keeps_its_shadows(page):
    """Like Hiihto v15: the shadows go only under 22 frames a second."""
    riding(page)
    got = page.evaluate("""(() => { VR3D.gfx.tier(3); const T = VR3D.tuning; T.done = false; T.warm = false; T.t = T.n = 0; T.tier = 3; VR3D.setRatio(2);
        for (let k = 0; k < 6; k++) for (let i = 0; i < 75; i++) VR3D.tune(1 / 24);
        return [VR3D.gfx.tier(), renderer.getPixelRatio(), renderer.shadowMap.enabled, T.done]; })()""")
    assert got == [3, 0.75, True, True], got
    assert page.errors == []


def test_shadows_are_half_dark_and_no_removed_filter_warns(page):
    riding(page)
    assert page.evaluate("VR3D.sun.shadow.intensity") == 0.5
    assert page.evaluate("renderer.shadowMap.type === 1")  # PCFShadowMap
    assert page.errors == []


@pytest.mark.parametrize("fps", [60, 30])
def test_a_fast_phone_keeps_the_glow(page, fps):
    """A phone held at 30 frames a second (battery saving) is not slow either."""
    riding(page)
    got = page.evaluate("""(fps) => { const T = VR3D.tuning; T.done = false; T.warm = false; T.t = T.n = 0; T.tier = 0; VR3D.setRatio(2);
        for (let i = 0; i < fps * 3 + 10; i++) VR3D.tune(1 / fps);
        return [VR3D.gfx.bloom(), VR3D.gfx.tier(), renderer.getPixelRatio(), renderer.shadowMap.enabled, T.done]; }""", fps)
    # It keeps measuring (not done), so a phone that slows down later still gets its steps.
    assert got == [True, 0, 2, True, False], got
    assert page.errors == []


def test_a_phone_that_slows_down_later_still_gets_its_steps(page):
    riding(page)
    got = page.evaluate("""(() => { const T = VR3D.tuning; T.done = false; T.warm = false; T.t = T.n = 0; T.tier = 0; VR3D.setRatio(2);
        for (let i = 0; i < 200; i++) VR3D.tune(1 / 60);
        for (let i = 0; i < 31; i++) VR3D.tune(.1);
        return renderer.getPixelRatio(); })()""")
    assert got == 1
    assert page.errors == []


def test_the_games_own_clouds_come_back_when_the_library_drops_its_clouds(page):
    riding(page)
    page.wait_for_timeout(200)
    assert page.evaluate("VR3D.ownClouds.visible") is False
    page.evaluate("VR3D.gfx.tier(2)")
    page.wait_for_function("VR3D.ownClouds.visible === true", timeout=5000)
    page.evaluate("VR3D.gfx.tier(3)")
    page.wait_for_timeout(200)
    assert page.evaluate("VR3D.ownClouds.visible") is True
    assert page.errors == []


def test_reversed_depth_into_a_float_depth_buffer_and_a_near_distance_of_30_cm(page):
    page.evaluate("renderer.render(scene, camera)")
    assert page.evaluate("VR3D.gfx.depthInfo()") == {"reversed": True, "float": True, "near": 0.3, "far": 600}
    assert page.errors == []


def test_nothing_the_seat_shows_is_nearer_than_the_near_distance(page):
    """The car's front, the lap bar and the rider's arms ride with the camera: every corner of them is
    well past 0.3 m, so none is cut open."""
    riding(page)
    near = page.evaluate("""(() => { let d = Infinity; const v = new THREE_V();
        camera.updateMatrixWorld(true);
        camera.children[0].traverse(o => { if (!o.isMesh) return; const p = o.geometry.attributes.position;
          for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld).applyMatrix4(camera.matrixWorldInverse);
            d = Math.min(d, -v.z); } });
        return d; })()""".replace("THREE_V", "camera.position.constructor"))
    assert 0.6 < near < 1.5, near
    assert page.errors == []


# Every level's track: the rank each sign board got, and any material with an offset of its own (the
# library marks each of its layers).
LAYERS = """(lib) => { if (!lib) VR3D.gfx = null; const out = { own: [], boards: new Set(), n: 0 };
  for (let n = 1; n <= 12; n++) { setLevel(n, true);
    scene.traverse(o => { if (!o.isMesh) return; const m = o.material;
      if (m.polygonOffset && (lib ? m.userData.gfxLayer === undefined : o.geometry.type !== 'CircleGeometry')) out.own.push(n + ':' + o.geometry.type);
      if (o.geometry.type === 'CircleGeometry') { out.n++;
        out.boards.add([m.userData.gfxLayer, o.renderOrder, m.polygonOffset, m.polygonOffsetFactor, m.polygonOffsetUnits].join(':')); } }); }
  return { own: out.own, boards: [...out.boards], n: out.n }; }"""


def test_every_sign_board_is_a_layer_over_its_post(page):
    """Over every level: each sign's round board (its face lies on the front of its post) is a layer of
    lib/grafiikka-3 of rank 1, and no other material sets an offset of its own."""
    got = page.evaluate(LAYERS, True)
    assert got["n"] > 12, got
    assert got["own"] == [], got
    assert got["boards"] == ["1:1:true:-1:-4"], got
    assert page.errors == []


def test_without_the_library_the_same_offset_by_hand(page):
    """A phone where the shared graphics did not load: the game gives each board the library's offset
    and draw order itself."""
    got = page.evaluate(LAYERS, False)
    assert got["n"] > 12 and got["own"] == [], got
    # No library mark: the game set the offset itself.
    assert got["boards"] == [":1:true:-1:-4"], got
    assert page.errors == []


def test_a_sign_board_lies_on_the_front_of_its_post(page):
    """Why the board is a layer: its face and the post's front are one plane (the post spans 0–10 cm
    behind it), so without an offset they fought where they overlap."""
    got = page.evaluate("""(() => { const g = scene.getObjectByName('rata'), out = [];
        const kids = g.children, V = camera.position.constructor;
        for (let i = 0; i < kids.length; i++) { const b = kids[i]; if (b.geometry.type !== 'CircleGeometry' || b.material.userData.gfxLayer === undefined) continue;
          const post = kids.slice(i + 1).find(o => o.geometry.type === 'BoxGeometry' && o.geometry.parameters.height === 2);
          if (!post) continue;
          const n = new V(0, 0, 1).transformDirection(b.matrix), c = new V().setFromMatrixPosition(b.matrix);
          const pc = new V().setFromMatrixPosition(post.matrix);
          out.push(Math.abs(n.dot(pc.sub(c)) + 0.05)); }
        return out; })()""")
    assert got and max(got) < 1e-6, got
    assert page.errors == []
