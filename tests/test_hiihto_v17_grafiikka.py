"""Hiihto v15 (#583): the 3D games' nicer graphics (lib/grafiikka-1) — tone mapping, the shared
sky with clouds, glow, the snow's texture — a grey day greys the sky and thins the clouds, and the
glow is the first thing a slow phone gives up. Since v16 (#620) the library is lib/grafiikka-2, which
steps its own extras down on a slow phone; the game's own tuning then lowers only the pixels.
Since v17 (#655) it is lib/grafiikka-3, against z-fighting: Eero saw "paljon z-fighting flickeriä"."""
import pytest

from test_hiihto_v17 import open_game


def ready(site, context):
    page = open_game(site, context)
    page.wait_for_function("typeof V3 === 'object' && V3 && V3.scene")
    if page.evaluate("!V3.gfx"):
        pytest.skip("this Chromium has no WebGL")
    # A steady 60 frames a second for the library's own judge (#655): on a loaded test host its first
    # seconds came out slow, it stepped down to step 3, and the game's own sky dome came back
    # (1 failure in 133 under host-tests.sh). A test of the steps sets its own clock after this.
    page.evaluate("(() => { let t = 0; V3.gfx.now = () => (t += 16); V3.gfx.tier(0); })()")
    page.wait_for_function("V3.sky.material.visible === false", timeout=5000)
    return page


def test_the_shared_graphics_are_on_and_the_old_dome_keeps_only_its_sun(site, context):
    page = ready(site, context)
    assert page.evaluate("V3.renderer.toneMapping") == 7
    assert page.evaluate("V3.gfx.bloom()") is True
    page.evaluate("V3.renderer.render(V3.scene, V3.camera)")
    assert page.evaluate("V3.gfx.sky.parent === V3.scene")
    # The library's sky starts at the fog colour, so the background matches it.
    assert page.evaluate("V3.scene.background.equals(V3.scene.fog.color)")
    assert page.evaluate("V3.sky.material.visible === false && V3.sky.userData.sun.visible")
    assert page.errors == []


def test_a_grey_day_greys_the_sky_and_thins_the_clouds(site, context):
    page = ready(site, context)
    u = "V3.gfx.sky.material.uniforms"
    page.evaluate("paintSky(false); V3.renderer.render(V3.scene, V3.camera)")
    clear = page.evaluate(f"[{u}.uZen.value.getHexString(THREE.SRGBColorSpace), {u}.uClouds.value]")
    page.evaluate("paintSky(true); V3.renderer.render(V3.scene, V3.camera)")
    grey = page.evaluate(f"[{u}.uZen.value.getHexString(THREE.SRGBColorSpace), {u}.uClouds.value]")
    assert clear == ["5e9ad8", 1] and grey == ["8f9cab", 0.5], (clear, grey)
    assert page.errors == []


def test_a_slow_phone_turns_the_glow_off_before_the_pixel_ratio(site, context):
    page = ready(site, context)
    got = page.evaluate("""(() => { const m = mode; mode = 'race'; V3.tuned = false; V3.warm = true; V3.tt = V3.tn = 0;
        V3.renderer.setPixelRatio(2); const out = [];
        for (let k = 0; k < 2; k++) { for (let i = 0; i < 30; i++) tune(100);
          out.push([V3.gfx.bloom(), V3.renderer.getPixelRatio()]); }
        mode = m; return out; })()""")
    assert got == [[False, 2], [False, 1.5]], got
    assert page.errors == []


def test_the_skys_glow_sits_round_the_sun_disc(site, context):
    page = ready(site, context)
    page.evaluate("V3.renderer.render(V3.scene, V3.camera)")
    got = page.evaluate("V3.gfx.sky.material.uniforms.uSun.value.dot(V3.sky.userData.sun.position.clone().normalize())")
    assert got > 0.999, got
    assert page.errors == []


def test_the_library_steps_down_on_a_slow_phone(site, context):
    """v15 on grafiikka-1 slowed a Redmi Note 5 (#617); v16 took grafiikka-2, which drops to nothing added
    when the phone draws under 27 frames a second, and the game keeps running. v17 (#655) takes
    grafiikka-3, which steps the same way."""
    page = ready(site, context)
    assert page.evaluate("AiPelitGrafiikka.version") == 3
    assert page.evaluate("V3.gfx.tier()") == 0
    # Every frame 60 ms apart: a phone at 17 frames a second.
    page.evaluate("(() => { let t = 0; V3.gfx.now = () => (t += 60); })()")
    page.wait_for_function("V3.gfx.tier() === 3", timeout=20000)
    assert page.evaluate("[V3.gfx.bloom(), !!V3.gfx.sky.parent]") == [False, False]
    page.wait_for_timeout(500)
    assert page.errors == []


def test_after_the_library_stepped_down_the_games_tuning_lowers_only_the_pixels(site, context):
    """The game's own tuning and the library's steps do not fight: with the library already at its lowest
    step, the game's glow step is skipped (the glow is off), it lowers the pixel ratio, and the library's
    step stays where it was (neither steps back up)."""
    page = ready(site, context)
    got = page.evaluate("""(() => { const m = mode; mode = 'race'; V3.gfx.tier(3);
        V3.tuned = false; V3.warm = true; V3.tt = V3.tn = 0; V3.renderer.setPixelRatio(2); const out = [];
        for (let k = 0; k < 2; k++) { for (let i = 0; i < 30; i++) tune(100);
          out.push([V3.gfx.tier(), V3.gfx.bloom(), V3.renderer.getPixelRatio()]); }
        mode = m; return out; })()""")
    assert got == [[3, False, 1.5], [3, False, 1]], got
    assert page.errors == []


def test_at_the_lowest_step_the_games_own_sky_dome_comes_back(site, context):
    """At step 3 grafiikka-2 draws no sky; the game's own gradient dome (and its sun) shows instead of a flat
    haze colour (#620 helper check)."""
    page = ready(site, context)
    page.wait_for_timeout(300)
    assert page.evaluate("V3.sky.material.visible") is False
    page.evaluate("V3.gfx.tier(3)")
    page.wait_for_function("V3.sky.material.visible === true", timeout=5000)
    assert page.evaluate("!!V3.gfx.sky.parent") is False
    assert page.errors == []


def test_the_sun_disc_is_drawn_after_the_librarys_sky(site, context):
    """grafiikka-2 draws its sky last (renderOrder 1e9); the dome's sun disc comes after it so it is not covered."""
    page = ready(site, context)
    assert page.evaluate("V3.sky.userData.sun.renderOrder > V3.gfx.sky.renderOrder")
    # Its pixels: look straight at the disc, draw once and read the middle of the screen at once.
    rgb = page.evaluate("""(() => { paintSky(false); const R = V3.renderer, c = V3.camera, d = V3.sky.userData.sun;
        c.position.y += 150; V3.scene.updateMatrixWorld(true); c.lookAt(d.getWorldPosition(new THREE.Vector3())); c.updateMatrixWorld(true);
        R.render(V3.scene, c); const gl = R.getContext(), px = new Uint8Array(4);
        gl.readPixels(gl.drawingBufferWidth >> 1, gl.drawingBufferHeight >> 1, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
        return [px[0], px[1], px[2]]; })()""")
    # The disc is 0xfff3c8 (pale yellow, blue well under red); the sky round it is blue-white.
    assert rgb[0] > 230 and rgb[2] < rgb[0] - 20, rgb
    assert page.errors == []


def test_a_library_step_starts_the_games_count_again(site, context):
    """The frames that stalled while the library's cheaper step compiled do not count against it: a step in the
    middle of the game's 2.5 s stretch starts it again, so the pixels stay (#635 helper check)."""
    page = ready(site, context)
    got = page.evaluate("""(() => { const m = mode; mode = 'race'; V3.gfx.tier(0);
        V3.tuned = false; V3.warm = true; V3.renderer.setPixelRatio(2); tune(16); V3.tt = V3.tn = 0;
        for (let i = 0; i < 20; i++) tune(100);
        V3.gfx.tier(1); for (let i = 0; i < 10; i++) tune(100);
        const kept = V3.renderer.getPixelRatio();
        for (let i = 0; i < 20; i++) tune(100);
        mode = m; return [kept, V3.renderer.getPixelRatio()]; })()""")
    # Still slow on the cheaper step: only then (after a whole stretch on it) do the pixels go.
    assert got == [2, 1.5], got
    assert page.errors == []


# ---- v17 (#655): sharp depth, so the road and the lanes do not flicker through the snow ----

def course_with_road(page):
    page.wait_for_function("V3 && V3.gfx && typeof build3d === 'function'")
    # Level 3 crosses a road (v4).
    return page.evaluate("""(() => { setStyle('perinteinen'); level = 3; newRace(); draw();
        if (V3.course !== course) build3d(); V3.renderer.render(V3.scene, V3.camera); return !!course.road; })()""")


def test_reversed_depth_into_a_float_depth_buffer_and_a_near_distance_of_30_cm(site, context):
    page = ready(site, context)
    page.evaluate("V3.renderer.render(V3.scene, V3.camera)")
    assert page.evaluate("V3.gfx.depthInfo()") == {"reversed": True, "float": True, "near": 0.3, "far": 900}
    assert page.errors == []


def test_every_surface_on_the_land_is_a_layer_of_the_library(site, context):
    """The skating lanes, the road and its centre dashes: drawn after what they lie on, with the library's
    offset, and no material in the world sets its own offset."""
    page = ready(site, context)
    page.evaluate("V3.renderer.render(V3.scene, V3.camera)")
    got = page.evaluate("""(() => { const out = { own: [], layers: {} };
      V3.world.traverse(o => { if (!o.isMesh) return;
        const m = o.material;
        if (m.polygonOffset && m.userData.gfxLayer === undefined) out.own.push(o.type);
        if (m.userData.gfxLayer !== undefined) { const k = m.userData.gfxLayer + ':' + o.renderOrder + ':' + m.polygonOffsetFactor; out.layers[k] = (out.layers[k] || 0) + 1; } });
      return out; })()""")
    assert got["own"] == [], got
    assert any(k.startswith("1:1:-1") for k in got["layers"]), got
    assert page.errors == []


def test_the_road_and_its_dashes_are_layers_on_a_course_that_crosses_a_road(site, context):
    page = ready(site, context)
    if not course_with_road(page):
        pytest.skip("no course with a road came up")
    got = page.evaluate("""(() => { const r = []; V3.world.traverse(o => { if (o.isMesh && o.material.userData.gfxLayer) r.push(o.material.userData.gfxLayer); });
      return [r.filter(x => x === 1).length, r.filter(x => x === 2).length]; })()""")
    assert got[0] >= 2 and got[1] >= 20, got
    assert page.errors == []


def test_every_road_dash_lies_on_the_road_neither_under_nor_hovering(site, context):
    """Helper check and review (#655): the road is flat between columns up to 18 m apart. Dashes at the
    land's curved height lay up to 0.76 m under it; one flat dash lifted to its highest point hovered
    over the road's low side. Each dash now bends with the road: every corner, column point and the
    middle of each piece is 0-5 cm over the road."""
    page = ready(site, context)
    if not course_with_road(page):
        pytest.skip("no course with a road came up")
    got = page.evaluate("""(() => { const road = [], dashes = [];
      V3.world.traverse(o => { if (!o.isMesh || !o.material.userData) return;
        if (o.material.userData.gfxLayer === 2) dashes.push(o);
        else if (o.material.userData.gfxLayer === 1 && o.geometry.index) road.push(o); });
      V3.world.updateMatrixWorld(true);
      const ray = new THREE.Raycaster(), down = new THREE.Vector3(0, -1, 0), gaps = [];
      const gap = p => { ray.set(new THREE.Vector3(p.x, p.y + 50, p.z), down);
        const hit = ray.intersectObjects(road, false)[0]; if (hit) gaps.push(p.y - hit.point.y); };
      for (const d of dashes) {
        const a = d.geometry.attributes.position, ix = d.geometry.index.array, v = k => new THREE.Vector3().fromBufferAttribute(a, k).applyMatrix4(d.matrixWorld);
        for (let k = 0; k < a.count; k++) gap(v(k));
        for (let t = 0; t < ix.length; t += 3) gap(v(ix[t]).add(v(ix[t + 1])).add(v(ix[t + 2])).divideScalar(3));
      }
      return [dashes.length, gaps.length, Math.min(...gaps), Math.max(...gaps)]; })()""")
    n, hits, lowest, highest = got
    assert n >= 20 and hits >= n * 6, got
    assert 0 < lowest and highest < 0.05, got
    assert page.errors == []
