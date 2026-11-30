"""Pomppukeppi v3 (#595): the 3D games' nicer graphics (lib/grafiikka-2) — tone mapping, the shared
sky over the fog colour, glow on my hare's ring, soft round shadows — and the glow is the first thing
a slow phone gives up, before the pixel ratio.
v4 (#669): lib/grafiikka-3, against z-fighting: Eero saw "paljon z-fighting flickeriä" in the 3D games (#655)."""
import pytest

from conftest import turn
from test_pomppukeppi_v4 import go, open_game


def ready(site, context, **kw):
    page = open_game(site, context, **kw)
    if not page.evaluate("!!(V3 && V3.gfx)"):
        pytest.skip("this Chromium has no WebGL")
    # A steady 60 frames a second for the library's own judge (#655): on a loaded test host its first
    # seconds can come out slow and step the library down (Hiihto v17 saw it).
    page.evaluate("(() => { let t = 0; V3.gfx.now = () => (t += 16); V3.gfx.tier(0); })()")
    return page


def test_the_shared_graphics_are_on(site, context):
    page = ready(site, context)
    go(page)
    page.evaluate("render3d(world, me, 0.016)")
    assert page.evaluate("AiPelitGrafiikka.version") == 3
    assert page.evaluate("V3.renderer.toneMapping") == 7  # NeutralToneMapping
    assert page.evaluate("V3.gfx.sky.parent === V3.scene")
    # The sky's horizon is the fog colour, so the background stays equal to it; overhead it is blue.
    assert page.evaluate("V3.scene.background.equals(V3.scene.fog.color)")
    u = "V3.gfx.sky.material.uniforms"
    assert page.evaluate(f"{u}.uZen.value.getHexString(THREE.SRGBColorSpace)") == "4f95d6"
    # My hare's ring is brighter than white, so it glows; the shadows have a soft edge.
    assert page.evaluate("V3.marker.material.color.r") > 1
    assert page.evaluate("V3.hares.every(r => !!r.shadow.material.alphaMap)")
    # three.js reads an alphaMap's green channel: the blob is solid in the middle, clear at the edge.
    g = page.evaluate("""(() => { const c = V3.hares[0].shadow.material.alphaMap.image.getContext('2d');
        return [c.getImageData(32, 32, 1, 1).data[1], c.getImageData(1, 32, 1, 1).data[1]]; })()""")
    assert g[0] > 200 and g[1] < 30, g
    assert page.evaluate("V3.balls.every(b => !!b.sh.material.alphaMap)")
    assert page.errors == []


def test_turning_the_phone_keeps_the_graphics_and_the_round(site, context):
    page = ready(site, context)
    go(page)
    page.evaluate("me.pts = 4")
    turn(page, {"width": 740, "height": 360})
    page.wait_for_timeout(300)
    page.evaluate("render3d(world, me, 0.016)")
    assert page.evaluate("V3.w") == 740
    assert page.evaluate("[mode, world.ph, me.pts]") == ["play", "play", 4]
    assert page.evaluate("V3.gfx.sky.parent === V3.scene")
    assert page.errors == []


def run_tune(page, fps, rounds):
    return page.evaluate("""([fps, rounds]) => {
        V3.tuned = false; V3.warm = false; V3.frames = V3.ms = 0; V3.gfx.bloom(true); V3.renderer.setPixelRatio(2);
        const out = [];
        for (let k = 0; k < rounds; k++) { for (let i = 0; i < 90; i++) tune(1000 / fps);
          out.push([V3.gfx.bloom(), V3.renderer.getPixelRatio(), V3.tuned]); }
        return out; }""", [fps, rounds])


def test_a_slow_phone_turns_the_glow_off_before_the_pixel_ratio(site, context):
    page = ready(site, context)
    if not page.evaluate("V3.gfx.bloom(true)"):
        pytest.skip("this Chromium has no float render target, so no glow")
    got = run_tune(page, 15, 6)
    # The first 90 frames are warm-up and change nothing.
    assert got == [[True, 2, False], [False, 2, False], [False, 1.5, False], [False, 1, False], [False, 1, True], [False, 1, True]], got
    assert page.errors == []


@pytest.mark.parametrize("fps", [60, 30])
def test_a_fast_phone_keeps_the_glow(site, context, fps):
    """A phone held at 30 frames a second (battery saving) is not slow either."""
    page = ready(site, context)
    if not page.evaluate("V3.gfx.bloom(true)"):
        pytest.skip("this Chromium has no float render target, so no glow")
    assert run_tune(page, fps, 3) == [[True, 2, False], [True, 2, True], [True, 2, True]]
    assert page.errors == []


def test_reversed_depth_into_a_float_depth_buffer_and_a_near_distance_of_30_cm(site, context):
    page = ready(site, context)
    go(page)
    page.evaluate("render3d(world, me, 0.016)")
    assert page.evaluate("V3.gfx.depthInfo()") == {"reversed": True, "float": True, "near": 0.3, "far": 120}
    # The camera is far further from the board than that, on every board and both ways round.
    for b in (1, 2, 3):
        for land in ("false", "true"):
            d = page.evaluate(f"""() => {{ const n = BOARDS[{b} - 1].n; placeCamera(n, {land});
                return V3.camera.position.length(); }}""")
            assert d > 5, (b, land, d)
    assert page.errors == []


# Every board's flat things lying on the tiles: their ranks, draw order and offsets, and any material
# in the scene with an offset of its own (the library marks each of its layers).
LAYERS = """() => { const out = { own: [], kinds: {} };
  const add = (k, o) => { const m = o.material, v = [m.userData.gfxLayer, o.renderOrder, m.polygonOffset, m.polygonOffsetFactor, m.polygonOffsetUnits].join(':');
    (out.kinds[k] = out.kinds[k] || new Set()).add(v); };
  for (let b = 1; b <= BOARDS.length; b++) { const w = newWorld(b, world.hares, 1); buildBoard(w); render3d(w, w.hares[0], 0.016);
    V3.scene.traverse(o => { if (!o.isMesh) return;
      if (o.material.polygonOffset && o.material.userData.gfxLayer === undefined) out.own.push(b + ':' + o.geometry.type);
      if (o.geometry.type === 'CircleGeometry') add('shadow', o);
      if (o.geometry.type === 'CylinderGeometry' && o.material.color.getHex() === 0x2a1c10) add('hole', o);
      if (o === V3.tiles) add('tiles', o); }); }
  for (const k in out.kinds) out.kinds[k] = [...out.kinds[k]].sort();
  return out; }"""


def test_everything_lying_on_the_tiles_is_a_layer_of_the_library_in_order(site, context):
    """On every board: the holes and the soft shadows of the hares and snowballs are layers of
    lib/grafiikka-3, each rank above what it lies on, and no material sets an offset of its own."""
    page = ready(site, context)
    go(page)
    got = page.evaluate(LAYERS)
    assert got["own"] == [], got["own"]
    assert got["kinds"] == {
        "tiles": [":0:false:0:0"],
        "hole": ["1:1:true:-1:-4"],
        "shadow": ["2:2:true:-2:-8"],
    }, got["kinds"]
    assert page.errors == []


def test_without_the_library_the_same_offsets_by_hand(site, context):
    """A phone where the shared graphics did not load: the game gives each layer the library's offset
    and draw order itself."""
    page = ready(site, context)
    go(page)
    got = page.evaluate("""() => { V3.gfx = null; const w = newWorld(2, [], 1); buildBoard(w); const r = hareRig(0); const out = {};
      const put = (k, o) => { out[k] = [o.renderOrder, o.material.polygonOffset, o.material.polygonOffsetFactor, o.material.polygonOffsetUnits]; };
      V3.board.traverse(o => { if (o.isMesh && o.geometry.type === 'CylinderGeometry') put('hole', o); });
      put('shadow', r.shadow); V3.scene.remove(r.g, r.shadow);
      return out; }""")
    assert got == {"hole": [1, True, -1, -4], "shadow": [2, True, -2, -8]}, got
    assert page.errors == []


def test_a_hole_lies_between_the_tile_and_the_shadows(site, context):
    """Helper check on #681: v3's hole top (0.09) was over the shadows (0.075), so a snowball's
    shadow vanished crossing a hole. Now tile top < hole top < shadow."""
    page = ready(site, context)
    go(page)
    got = page.evaluate("""() => { const w = newWorld(2, world.hares, 1); buildBoard(w); render3d(w, w.hares[0], 0.016);
      const box = o => new THREE.Box3().setFromObject(o); let hole = null;
      V3.board.traverse(o => { if (o.isMesh && o.geometry.type === 'CylinderGeometry') hole = o; });
      V3.board.updateMatrixWorld(true);
      return [-0.02 + 0.08, box(hole).max.y, V3.hares[0].shadow.position.y]; }""")
    # A snowball's shadow is placed at the same height as a hare's (render3d).
    tile, hole, hare = got
    assert tile < hole < hare, got
    assert hole - tile < 0.01, got
    assert page.errors == []
