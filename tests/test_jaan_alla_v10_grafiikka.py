"""Jään alla v8 (#588): the 3D games' nicer graphics in all three places — tone mapping and glow,
a sky with clouds on the ice that greys with the storm, a cloudless sky under the ice and in the
caves, glowing lamps, soft shadows on the ice. v9 (#622): lib/grafiikka-2, which steps its own
glow, clouds and sky down on a slow phone; the game's own steps (sharpness, then the ice's
shadows) wait until the library's step has held. v10 (#662): lib/grafiikka-3, against z-fighting (Eero saw
"paljon z-fighting flickeriä" in the 3D games, #655): reversed depth into a float depth buffer, a
near distance of 0.3 m (0.15 m in the caves), and every flat thing lying on another surface a layer."""
import pytest

from test_jaan_alla_v10 import open_game

U = "gfx.sky.material.uniforms"
SKY = f"[{U}.uZen.value.getHexString('srgb'), {U}.uClouds.value]"


def ready(site, browser):
    page = open_game(site, browser)
    # open_game already skips a Chromium with no WebGL; with WebGL the graphics must be on.
    assert page.evaluate("!!window.AiPelitGrafiikka && !!window.gfx")
    # A steady 60 frames a second for the library's own judge (#655): on a loaded test host its first
    # seconds can come out slow and step the library down (Hiihto v17 saw it).
    page.evaluate("(() => { let t = 0; gfx.now = () => (t += 16); gfx.tier(0); })()")
    return page


def frames(page, n=2):
    for _ in range(n):
        page.evaluate("window.drawn = false")
        page.wait_for_function("window.drawn === true", timeout=20000)


def test_the_shared_graphics_are_on_in_the_sea(site, browser):
    page = ready(site, browser)
    frames(page)
    assert page.evaluate("renderer.toneMapping") == 7   # NeutralToneMapping
    assert page.evaluate("gfx.bloom()") is True
    assert page.evaluate("gfx.sky.parent === world")
    # The library's sky starts at the fog colour, so the background matches it.
    assert page.evaluate("world.background.equals(world.fog.color)")
    # Under the ice: no clouds, and lighter overhead where the daylight comes through.
    assert page.evaluate(f"{U}.uClouds.value") == 0
    assert page.errors == []


def test_the_light_from_above_fades_with_depth(site, browser):
    page = ready(site, browser)
    lum = (f"(() => {{ const z = {U}.uZen.value, f = world.fog.color;"
           " return [z.r + z.g + z.b, f.r + f.g + f.b, camera.position.y]; })()")
    page.evaluate("sub.pos.y = -6; sub.vel.set(0, 0, 0)")
    page.wait_for_function("camera.position.y > -6", timeout=20000)
    frames(page)
    shallow = page.evaluate(lum)
    page.evaluate("sub.pos.set(-60, -98, -330)")   # down in the canyon round the crystal cave
    page.wait_for_function("camera.position.y < -90", timeout=20000)
    frames(page)
    deep = page.evaluate(lum)
    # Near the ice the sky overhead is clearly lighter than the water; deep down only a little.
    assert shallow[0] > shallow[1] * 1.5, shallow
    assert deep[1] < deep[0] and deep[0] - deep[1] < (shallow[0] - shallow[1]) * 0.3, (shallow, deep)
    assert page.errors == []


def test_the_ice_has_clouds_and_the_storm_greys_the_sky(site, browser):
    page = ready(site, browser)
    page.evaluate("G.s.crew.forEach(c => { c.at = 'ice'; }); surface(); G.hold = true")
    frames(page)
    assert page.evaluate("gfx.sky.parent === ice")
    clear = page.evaluate(SKY)
    page.evaluate("G.s.crew.forEach(c => { c.at = 'station'; })")   # the storm is at its worst
    frames(page)
    stormy = page.evaluate(SKY)
    assert clear[1] == pytest.approx(0.9) and stormy[1] == pytest.approx(0.5), (clear, stormy)
    assert clear[0] != stormy[0] and stormy[0] == "6f8191", (clear, stormy)
    # Back under the ice the clouds are gone again.
    page.evaluate("boardSisu(); G.hold = true")
    frames(page)
    assert page.evaluate(f"{U}.uClouds.value") == 0 and page.evaluate("gfx.sky.parent === world")
    assert page.errors == []


def test_a_cave_has_a_cloudless_sky_from_its_own_fog(site, browser):
    page = ready(site, browser)
    page.evaluate("enterSite('nordlys'); G.hold = true")
    frames(page)
    assert page.evaluate(f"{U}.uClouds.value") == 0
    assert page.evaluate("!gfx.sky.parent || gfx.sky.parent === inside")
    assert page.errors == []


def test_soft_shadows_fall_on_the_ice_only(site, browser):
    page = ready(site, browser)
    page.evaluate("G.s.crew.forEach(c => { c.at = 'ice'; }); surface(); G.hold = true")
    frames(page)
    got = page.evaluate("""(() => {
      let sun = null, casters = 0, ground = 0;
      ice.traverse(o => { if (o.isDirectionalLight) sun = o; if (o.castShadow && o.isMesh) casters++; if (o.receiveShadow) ground++; });
      let sea = 0; world.traverse(o => { if (o.castShadow) sea++; }); inside.traverse(o => { if (o.castShadow) sea++; });
      return { on: renderer.shadowMap.enabled, sun: sun.castShadow, walker: walker.group.children[0].castShadow,
               casters, ground, sea, radius: sun.shadow.radius,
               follows: Math.hypot(sun.target.position.x - walker.pos.x, sun.target.position.z - walker.pos.z) };
    })()""")
    assert got["on"] and got["sun"] and got["walker"] and got["casters"] > 20 and got["ground"] == 1, got
    assert got["sea"] == 0 and got["radius"] >= 3 and got["follows"] < 0.01, got
    assert page.errors == []


def test_the_lamps_are_brighter_than_white_so_they_glow(site, browser):
    page = ready(site, browser)
    got = page.evaluate("""(() => { const c = ice.userData.flame.material.color; return Math.max(c.r, c.g, c.b); })()""")
    assert got > 1.2, got
    assert page.errors == []


def test_the_page_loads_lib_grafiikka_3(site, browser):
    page = ready(site, browser)
    srcs = page.evaluate("[...document.scripts].map(s => s.getAttribute('src')).filter(Boolean)")
    assert "../../../lib/grafiikka-3/grafiikka.js" in srcs, srcs
    assert not any("grafiikka-1" in s or "grafiikka-2" in s for s in srcs), srcs
    assert page.evaluate("AiPelitGrafiikka.version") == 3
    assert page.errors == []


# The library has settled on its lowest step (3); the game then lowers the sharpness, stretch by
# stretch, and never touches the glow itself.
SETTLED = "gfx.tier(3); renderer.setPixelRatio(2); Object.assign(tuneState, { place: '', done: {}, tier: gfx.tier() });"


def test_a_slow_phone_lowers_the_sharpness_once_the_library_has_settled(site, browser):
    page = ready(site, browser)
    got = page.evaluate("""(() => { %s const out = [];
        for (let w = 0; w < 30; w++) tune(100);   // the first stretch only warms up
        for (let k = 0; k < 3; k++) { for (let i = 0; i < 30; i++) tune(100);
          out.push([renderer.getPixelRatio(), renderer.shadowMap.enabled]); }
        return out; })()""" % SETTLED)
    assert got == [[1.5, True], [1, True], [1, True]], got
    assert page.errors == []


def test_the_game_leaves_the_glow_to_the_library(site, browser):
    page = ready(site, browser)
    got = page.evaluate("""(() => { gfx.tier(0); renderer.setPixelRatio(2);
        Object.assign(tuneState, { place: '', done: {}, tier: gfx.tier() });
        for (let i = 0; i < 30 * 4; i++) tune(100);
        return [gfx.bloom(), gfx.tier()]; })()""")
    assert got == [True, 0], got
    assert page.errors == []


def test_a_stretch_in_which_the_library_stepped_is_not_judged(site, browser):
    page = ready(site, browser)
    got = page.evaluate("""(() => { gfx.tier(0); renderer.setPixelRatio(2);
        Object.assign(tuneState, { place: '', done: {}, tier: gfx.tier() });
        const out = [];
        for (let w = 0; w < 30; w++) tune(100);   // warm-up
        for (let k = 0; k < 4; k++) {
          for (let i = 0; i < 30; i++) { if (i === 10 && k < 2) gfx.tier(k + 2); tune(100); }
          out.push(renderer.getPixelRatio());
        }
        return out; })()""")
    # The library stepped in each of the first two stretches; only then is the phone judged.
    assert got == [2, 2, 1.5, 1], got
    assert page.errors == []


def test_the_menu_is_never_measured(site, browser):
    page = ready(site, browser)
    got = page.evaluate("""(() => { G.mode = 'menu'; Object.assign(tuneState, { place: '', done: {} }); for (let i = 0; i < 200; i++) tune(100); return gfx.bloom(); })()""")
    assert got is True
    assert page.errors == []


# Each place is measured on its own: a phone fast in the sea can still be slow on the ice, where the
# shadows are; and only the ice's measurement turns the shadows off.
SLOW = """(mode, fps) => { G.mode = mode; G.paused = false; const out = [];
  Object.assign(tuneState, { tier: gfx.tier() });
  for (let w = 0; w < Math.ceil(2.6 * fps); w++) tune(1000 / fps);   // a new place's first stretch only warms up
  for (let k = 0; k < 3; k++) { for (let i = 0; i < Math.ceil(2.6 * fps); i++) tune(1000 / fps);
    out.push([gfx.bloom(), renderer.getPixelRatio(), renderer.shadowMap.enabled]); }
  return out; }"""


def test_a_phone_fast_in_the_sea_is_still_measured_on_the_ice(site, browser):
    page = ready(site, browser)
    page.evaluate("G.s.crew.forEach(c => { c.at = 'ice'; }); gfx.tier(3); renderer.setPixelRatio(2);"
                  " Object.assign(tuneState, { place: '', done: {} })")
    sea = page.evaluate(f"({SLOW})('sub', 60)")
    assert sea[-1] == [False, 2, True], sea
    page.evaluate("surface(); G.hold = true")
    ice = page.evaluate(f"({SLOW})('ice', 15)")
    assert ice == [[False, 1.5, True], [False, 1, True], [False, 1, False]], ice
    assert page.errors == []


# The library judges only the sea's frames, so in the caves and on the ice the game steps it down
# for it (#622 helper checks): a phone fast in the sea but slow there loses the glow, clouds and
# sky there too, as the library's own rule would, and only then the sharpness.
TIERS = """(mode, fps) => { G.mode = mode; G.paused = false; const out = [];
  for (let w = 0; w < Math.ceil(2.6 * fps); w++) tune(1000 / fps);
  for (let k = 0; k < 3; k++) { for (let i = 0; i < Math.ceil(2.6 * fps); i++) tune(1000 / fps);
    out.push([gfx.tier(), gfx.bloom(), renderer.getPixelRatio()]); }
  return out; }"""


def test_a_phone_fast_in_the_sea_steps_the_library_down_in_a_slow_cave(site, browser):
    page = ready(site, browser)
    page.evaluate("gfx.tier(0); renderer.setPixelRatio(2); Object.assign(tuneState, { place: '', done: {}, tier: 0 })")
    sea = page.evaluate(f"({TIERS})('sub', 60)")
    assert sea[-1] == [0, True, 2], sea
    page.evaluate("enterSite('rauniot'); G.hold = true")
    cave = page.evaluate(f"({TIERS})('dive', 15)")
    assert cave == [[3, False, 2], [3, False, 1.5], [3, False, 1]], cave
    assert page.errors == []


def test_a_phone_fast_in_the_sea_steps_the_library_down_on_a_slow_ice(site, browser):
    page = ready(site, browser)
    page.evaluate("G.s.crew.forEach(c => { c.at = 'ice'; }); gfx.tier(0); renderer.setPixelRatio(2);"
                  " Object.assign(tuneState, { place: '', done: {}, tier: 0 }); surface(); G.hold = true")
    ice = page.evaluate(f"({TIERS})('ice', 40)")
    assert ice[-1] == [0, True, 2], ice   # fast enough: nothing changes
    page.evaluate("Object.assign(tuneState, { place: '', done: {} })")
    ice = page.evaluate(f"({TIERS})('ice', 15)")
    assert ice[0][:2] == [3, False], ice
    assert page.errors == []


def test_a_slow_sea_never_turns_the_ice_shadows_off(site, browser):
    page = ready(site, browser)
    page.evaluate("gfx.tier(3); renderer.setPixelRatio(1); Object.assign(tuneState, { place: '', done: {} })")
    got = page.evaluate(f"({SLOW})('sub', 15)")
    assert got[-1] == [False, 1, True], got
    assert page.errors == []


def test_sideways_the_graphics_fill_the_screen(site, browser):
    import shutil
    from conftest import ROOT
    shutil.copytree(ROOT / "games" / "jaan-alla", site.games / "jaan-alla")
    site.build()
    ctx = browser.new_context(viewport={"width": 740, "height": 360}, is_mobile=True, has_touch=True)
    request_close = ctx.close
    page = ctx.new_page()
    page.errors = []
    page.on("pageerror", lambda e: page.errors.append(str(e)))
    page.goto(site.url + "games/jaan-alla/v10/")
    page.wait_for_function("window.drawn === true || window.noWebgl === true", timeout=20000)
    if page.evaluate("window.noWebgl === true"):
        request_close()
        pytest.skip("this Chromium has no WebGL")
    page.evaluate("(() => { let t = 0; gfx.now = () => (t += 16); gfx.tier(0); })()")
    page.click("#uusi")
    page.evaluate("document.querySelectorAll('#card button').forEach(b => b.click()); G.hold = true")
    frames(page)
    got = page.evaluate("[renderer.domElement.clientWidth, renderer.domElement.clientHeight,"
                        " Math.round(camera.aspect * 100), gfx.bloom()]")
    assert got == [740, 360, 206, True], got
    page.evaluate("G.s.crew = G.s.crew || []; surface(); G.hold = true")
    frames(page)
    assert page.evaluate("gfx.sky.parent === ice")
    assert page.errors == []
    request_close()


def test_without_the_library_the_game_still_plays(site, browser):
    import shutil
    from conftest import ROOT
    shutil.copytree(ROOT / "games" / "jaan-alla", site.games / "jaan-alla")
    site.build()
    lib = site.root / "lib" / "grafiikka-3" / "grafiikka.js"
    lib.unlink()
    ctx = browser.new_context(viewport={"width": 360, "height": 740}, is_mobile=True, has_touch=True)
    try:
        page = ctx.new_page()
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(site.url + "games/jaan-alla/v10/")
        page.wait_for_function("window.drawn === true || window.noWebgl === true", timeout=20000)
        if page.evaluate("window.noWebgl === true"):
            pytest.skip("this Chromium has no WebGL")
        page.click("#uusi")
        page.evaluate("document.querySelectorAll('#card button').forEach(b => b.click()); input.y = 1")
        page.wait_for_timeout(800)
        assert page.evaluate("window.gfx === null && G.mode === 'sub' && sub.vel.length() > 0.5")
        page.evaluate("for (const m of ['sub', 'dive', 'ice']) { G.mode = m; for (let i = 0; i < 200; i++) tune(100); } G.mode = 'sub'")
        assert errors == []   # nothing to turn off, in any place, and no error
        # v10 (#662): the flat things still get the library's offset and draw order, by hand.
        got = page.evaluate(f"({LAYERS})()")
        assert got["own"] == [] and got["missing"] == [], got
        assert got["kinds"] == {"world": ["-:1:-1:-4"], "ice": ["-:1:-1:-4"]}, got
        assert page.evaluate("camera.near") == 0.3
        assert errors == []
    finally:
        ctx.close()


def test_reversed_depth_into_a_float_depth_buffer_and_the_near_distances(site, browser):
    """0.3 m in the sea and on the ice; 0.15 m in the caves, where the camera comes 0.3 m under the
    ceiling and about 0.4 m from a wall."""
    page = ready(site, browser)
    page.evaluate("G.mode = 'sub'; G.hold = true")
    frames(page)
    assert page.evaluate("gfx.depthInfo()") == {"reversed": True, "float": True, "near": 0.3, "far": 700}
    # The lamps are picked with the camera's own depth mode (the valot tests then run reversed).
    assert page.evaluate("camera.reversedDepth") is True
    page.evaluate("enterSite('rauniot'); G.hold = true")
    frames(page)
    assert page.evaluate("gfx.depthInfo()") == {"reversed": True, "float": True, "near": 0.15, "far": 700}
    page.evaluate("G.s.crew.forEach(c => { c.at = 'ice'; }); surface(); G.hold = true")
    frames(page)
    assert page.evaluate("gfx.depthInfo()") == {"reversed": True, "float": True, "near": 0.3, "far": 700}
    page.evaluate("boardSisu(); G.hold = true")
    frames(page)
    assert page.evaluate("gfx.depthInfo()")["near"] == 0.3
    assert page.errors == []


# Every flat thing lying on another surface, in the sea, on the ice and in a cave with rune stones:
# each plane or disc smaller than 100 m (the bases are the 700 m ice sheet and sea floor, the 420 m
# ice field, and a cave's only planes, its floor and ceiling) and each rune stone (0.06 m thick). Per scene: the set of
# [library rank, draw order, offset factor, offset units]; any of them that is not a layer; and any
# material anywhere with an offset the library did not give.
LAYERS = """() => {
  const out = { own: [], missing: [], kinds: {} };
  const flat = (name, o) => { const g = o.geometry, p = g.parameters || {};
    if (g.type === 'PlaneGeometry') return name !== 'cave' && Math.max(p.width, p.height) < 100;
    if (g.type === 'CircleGeometry') return p.radius < 100;
    return g.type === 'BoxGeometry' && p.height === 0.06; };
  const look = (name, scene) => scene.traverse(o => { if (!o.isMesh) return;
    const m = o.material, tag = m.userData.gfxLayer === undefined ? '-' : m.userData.gfxLayer;
    if (m.polygonOffset && m.userData.gfxLayer === undefined && window.gfx) out.own.push(name + ':' + o.geometry.type);
    if (!flat(name, o)) return;
    if (!m.polygonOffset) { out.missing.push(name + ':' + o.geometry.type); return; }
    (out.kinds[name] = out.kinds[name] || new Set()).add([tag, o.renderOrder, m.polygonOffsetFactor, m.polygonOffsetUnits].join(':')); });
  look('world', world); look('ice', ice);
  if (window.room) look('cave', inside);
  for (const k in out.kinds) out.kinds[k] = [...out.kinds[k]].sort();
  return out; }"""


def test_every_flat_thing_lying_on_a_surface_is_a_layer_of_the_library(site, browser):
    """The opening in the ice, the station's moon pool, both cave mouths, the wreck's name and the
    temple's door in the sea, the hole by SISU on the ice and a cave's rune stones are rank-1 layers
    of lib/grafiikka-3, and no material sets an offset of its own."""
    page = ready(site, browser)
    page.evaluate("enterSite('rauniot'); G.hold = true")
    frames(page)
    got = page.evaluate(f"({LAYERS})()")
    assert got["own"] == [] and got["missing"] == [], got
    assert got["kinds"] == {"world": ["1:1:-1:-4"], "ice": ["1:1:-1:-4"], "cave": ["1:1:-1:-4"]}, got
    counts = page.evaluate("""(() => { const n = s => { let k = 0; s.traverse(o => { if (o.isMesh && o.material.userData.gfxLayer === 1) k++; }); return k; };
      return [n(world), n(ice), n(inside)]; })()""")
    assert counts[0] == 6 and counts[1] == 1 and counts[2] > 0, counts
    assert page.errors == []
