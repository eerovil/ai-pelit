"""Lentokone v4 (#624; v3 #591): the 3D games' nicer graphics, now lib/grafiikka-2 — tone mapping,
the shared sky with clouds in place of the game's own dome by day, the dome's sunset with the shared
clouds at dusk, glowing runway lights. On a slow phone the library steps itself down first; the
game's own pixel-ratio step waits until the library has nothing left to drop.
v5 (#665): lib/grafiikka-3, against z-fighting: Eero saw "paljon z-fighting flickeriä" in the 3D
games (#655). The runway, its paint, the water and the plane's shadow are layers of the library."""
import pytest

from test_lentokone_v5 import go, open_game


def ready(site, context):
    page = open_game(site, context)
    if page.evaluate("!V3 || !V3.gfx"):
        pytest.skip("this Chromium has no WebGL")
    # The library judges its own frame rate; a slow test host must not step it down mid-test
    # (#655): a steady 60 frames a second on its own clock. A test of the steps sets its own after this.
    page.evaluate("(() => { let t = 0; V3.gfx.now = () => (t += 16); V3.gfx.tier(0); })()")
    return page


def test_the_shared_graphics_are_on_and_replace_the_old_sky(site, context):
    page = ready(site, context)
    go(page)
    page.wait_for_timeout(300)
    assert page.evaluate("V3.renderer.toneMapping") == 7
    assert page.evaluate("V3.gfx.bloom()") is True
    assert page.evaluate("V3.gfx.sky.parent === V3.scene")
    assert page.evaluate("V3.sky.material.visible || !!V3.clouds.parent") is False
    # The library's sky starts at the fog colour, so the background matches it.
    assert page.evaluate("V3.scene.background.equals(V3.scene.fog.color)")
    assert page.errors == []


def test_dusk_keeps_the_sunset_with_thinner_clouds_and_lights_glow(site, context):
    page = ready(site, context)
    got = []
    for dusk in ("false", "true", "false"):
        got.append(page.evaluate(f"""(() => {{ V3.painted = false; setLook({dusk});
            V3.renderer.render(V3.scene, V3.camera);
            const l = V3.fields[0].userData.lights[0].material.color;
            return [V3.gfx.sky.parent === V3.scene, V3.sky.material.visible, V3.clouds.parent === V3.sky,
                    V3.clouds.material.uniforms.uClouds.value, Math.max(l.r, l.g, l.b) > 1]; }})()"""))
    day = [True, False, False, 1, False]
    assert got == [day, [False, True, True, 0.6, True], day], got
    assert page.errors == []


def test_the_glide_path_lights_glow(site, context):
    page = ready(site, context)
    go(page)
    page.wait_for_timeout(300)
    assert page.evaluate("Math.max(...V3.fields.map(g => g.userData.papi[0].material.color.r))") > 1
    assert page.errors == []


def tick(page, tier):
    """One 2.5 s window of tune() at 10 fps with the library at the given step."""
    return page.evaluate(f"""(() => {{ if (V3.gfx.tier() !== {tier}) V3.gfx.tier({tier});
        for (let i = 0; i < 25; i++) tune(100);
        return [V3.gfx.tier(), V3.renderer.getPixelRatio(), !!V3.tuned]; }})()""")


def start_tune(page):
    page.evaluate("""V3.tuned = false; V3.warm = true; V3.waited = false; V3.tier = V3.gfx.tier();
        V3.tt = V3.tn = 0; V3.renderer.setPixelRatio(2);""")


def test_the_pixel_ratio_waits_one_window_for_the_library(site, context):
    page = ready(site, context)
    start_tune(page)
    # 10 fps. The library gets one window to step down; when it does, the window in which its
    # shaders compiled is skipped, and it gets another. At its last step the pixel ratio drops half
    # a step a window, then the game stops judging.
    got = [tick(page, t) for t in (0, 1, 1, 3, 3, 3, 3)]
    assert got == [[0, 2, False], [1, 2, False], [1, 2, False], [3, 2, False], [3, 1.5, False],
                   [3, 1, False], [3, 1, True]], got
    page.evaluate("V3.gfx.tier(0)")
    assert page.evaluate("V3.gfx.bloom()") is True   # the game never switched the glow off for good
    assert page.errors == []


def test_a_library_that_holds_its_step_does_not_keep_the_pixel_ratio_for_ever(site, context):
    page = ready(site, context)
    start_tune(page)
    # The library keeps step 1 (a phone held near 30 by its own count) while the game counts 10 fps.
    got = [tick(page, 1) for _ in range(4)]
    assert got == [[1, 2, False], [1, 2, False], [1, 1.5, False], [1, 1, False]], got
    assert page.errors == []


def test_steps_keep_the_day_sky_right(site, context):
    page = ready(site, context)
    go(page)
    look = """(() => { V3.renderer.render(V3.scene, V3.camera); return [V3.gfx.sky.parent === V3.scene,
        V3.sky.material.visible, V3.clouds.parent === V3.sky, V3.scene.background !== null]; })()"""
    got = []
    for t in (1, 2, 3):
        page.evaluate(f"V3.gfx.tier({t})")
        page.wait_for_timeout(200)   # a frame of the game's own loop
        got.append(page.evaluate(look))
    # Steps 1-2: the library's sky, the cloud dome stays off (no clouds drawn twice). Step 3: the
    # library draws no sky, so the game's own dome is back instead of a flat colour.
    assert got == [[True, False, False, True], [True, False, False, True], [False, True, False, False]], got
    assert page.errors == []


def test_a_slow_phone_steps_the_library_down_by_itself(site, context):
    page = ready(site, context)
    go(page)
    # 60 ms a frame on the library's clock: under 27 frames a second, so it goes to step 3.
    page.evaluate("(() => { let t = 0; V3.gfx.now = () => (t += 60); })()")
    page.wait_for_function("V3.gfx.tier() === 3", timeout=20000)
    assert page.evaluate("V3.gfx.bloom()") is False
    assert page.errors == []


def test_the_red_glide_path_light_stays_red_and_the_blob_shadow_is_soft(site, context):
    page = ready(site, context)
    got = page.evaluate("""(() => { const m = V3.fields[0].userData.papi[0].material;
        lightColor(m, '#ff2a2a', GLOW_RED); const red = m.color.toArray();
        return [red, !!V3.shadow.material.alphaMap]; })()""")
    (r, gr, b), soft = got
    # Linear red at most 1.4 and the others tiny: tone mapped it stays a strong red.
    assert 1 < r <= 1.4 and gr < 0.05 and b < 0.05, got
    assert soft is True
    assert page.errors == []


def test_the_shared_graphics_are_grafiikka_3(site, context):
    page = ready(site, context)
    assert page.evaluate("AiPelitGrafiikka.version") == 3
    assert page.errors == []


def test_reversed_depth_into_a_float_depth_buffer_and_a_near_distance_of_40_cm(site, context):
    page = ready(site, context)
    go(page)
    page.wait_for_timeout(300)
    assert page.evaluate("V3.gfx.depthInfo()") == {"reversed": True, "float": True, "near": 0.4, "far": 9000}
    assert page.errors == []


# Every surface lying on another one: its rank, draw order and offset (the library marks each of its
# layers), and any material in the scene with an offset of its own.
LAYERS = """() => { const out = { own: [], kinds: {} };
  const add = (k, o) => { const m = o.material, v = [m.userData.gfxLayer, o.renderOrder, m.polygonOffsetFactor, m.polygonOffsetUnits].join(':');
    (out.kinds[k] = out.kinds[k] || new Set()).add(v); };
  V3.scene.traverse(o => { if (o.isMesh && o.material.polygonOffset && o.material.userData.gfxLayer === undefined) out.own.push(o.type); });
  add('water', V3.water); add('shadow', V3.shadow);
  for (const g of V3.fields) { add('runway', g.userData.runway); add('paint', g.userData.marks); }
  for (const k in out.kinds) out.kinds[k] = [...out.kinds[k]].sort();
  return out; }"""


def test_everything_lying_on_the_land_is_a_layer_of_the_library_in_order(site, context):
    """The water and every runway lie on the land, the runway's paint on the runway, and the plane's
    shadow on all of them: each a layer of lib/grafiikka-3, rank above what it lies on, and no
    material sets an offset of its own."""
    page = ready(site, context)
    got = page.evaluate(LAYERS)
    assert got["own"] == [], got["own"]
    want = {"water": 1, "runway": 1, "paint": 2, "shadow": 3}
    assert sorted(got["kinds"]) == sorted(want), got["kinds"]
    for k, rank in want.items():
        assert got["kinds"][k] == [f"{rank}:{rank}:{-rank}:{-4 * rank}"], (k, got["kinds"][k])
    # The land itself is no layer, and the paint is a mesh apart from the runway (v4 merged them).
    assert page.evaluate("[V3.land.renderOrder, V3.land.material.polygonOffset, V3.fields[0].userData.marks !== V3.fields[0].userData.runway]") == [0, False, True]
    assert page.errors == []


def test_without_the_library_the_same_offsets_by_hand(site, context):
    """A phone where the shared graphics did not load: the game gives each layer the library's offset
    and draw order itself."""
    page = ready(site, context)
    got = page.evaluate("""() => { V3.gfx = null; const g = airfield(FIELDS[0], 0), r = {};
      for (const k of ['runway', 'marks']) { const o = g.userData[k];
        r[k] = [o.renderOrder, o.material.polygonOffset, o.material.polygonOffsetFactor, o.material.polygonOffsetUnits]; }
      return r; }""")
    assert got == {"runway": [1, True, -1, -4], "marks": [2, True, -2, -8]}, got
    assert page.errors == []
