"""The 3D games' nicer graphics, version 3 (#655): public/lib/grafiikka-3/grafiikka.js, on a test-only
game (tests/fixtures/grafiikka-3-demo.html). Version 3 is version 2 (#617) plus sharper depth: Eero saw
"paljon z-fighting flickeriä" in the 3D games. The tests carried over from version 2 run with reversed
depth on (the demo asks for it); the depth tests are at the end.
Version 2: The same look Eero kept in grafiikka-1 (#583), at a price
a mid-range phone can pay: Eero asked to take grafiikka-1 out of every game and redo it "niin ettei
performance kärsi". On a slow phone the library steps itself down to nothing added at all."""

import io
from pathlib import Path

import pytest
from PIL import Image

from conftest import make_game

# Draws with three.js, so it runs alone (#116), as the 3D games' tests do.
pytestmark = pytest.mark.alone

DEMO = (Path(__file__).parent / "fixtures" / "grafiikka-3-demo.html").read_text()


def open_demo(site, context, query=""):
    make_game(site.games, "gfxdemo", [DEMO])
    site.build()
    page = context.new_page()
    page.set_viewport_size({"width": 360, "height": 740})
    page.errors = []
    page.on("pageerror", lambda e: page.errors.append(str(e)))
    page.goto(f"{site.url}games/gfxdemo/v1/{query}")
    page.wait_for_function("window.drawn === true || window.noWebgl === true", timeout=15000)
    if page.evaluate("window.noWebgl === true"):
        pytest.skip("this Chromium has no WebGL")
    return page


def shot(page):
    return Image.open(io.BytesIO(page.screenshot())).convert("RGB")


def frames(page, n=3):
    page.evaluate("n => new Promise(r => { let k = 0; const f = () => ++k >= n ? r() : requestAnimationFrame(f); requestAnimationFrame(f); })", n)


def clock(page, steps):
    """Every frame the library measures is the next of these gaps (ms) apart, round and round.
    window.gfxT is its time now."""
    page.evaluate("""s => { let i = 0; window.gfxT = 0; gfx.now = () => (gfxT += s[i++ % s.length]); }""", steps)


def steps_seen(page, n):
    """Draws n frames and gives {step: the library's clock time (ms) when it was first seen after a frame}."""
    return {int(k): v for k, v in page.evaluate("""n => new Promise(r => { let k = 0; const seen = {};
      const f = () => { const s = gfx.tier(); if (!(s in seen)) seen[s] = gfxT; ++k >= n ? r(seen) : requestAnimationFrame(f); };
      requestAnimationFrame(f); })""", n).items()}


def test_a_clock_swapped_after_a_late_start_is_judged_from_its_own_start(site, context):
    """The real clock was far ahead when the swapped one began at 0 (a busy host loading slowly)."""
    page = open_demo(site, context, "?auto=1")
    page.evaluate("""() => { let t = 60000; gfx.now = () => (t += 16.7); }""")
    frames(page, 10)
    clock(page, [166])
    assert steps_seen(page, 30).get(3, 1e9) <= 2700
    assert page.errors == []


def shader_has(page, key, text):
    """Whether the compiled programs with this cache key contain the text, one answer per program."""
    return page.evaluate("""([key, text]) => {
      const gl = renderer.getContext();
      return renderer.info.programs.filter(p => p.cacheKey.includes(key)).map(p =>
        gl.getAttachedShaders(p.program).map(s => gl.getShaderSource(s)).join('\\n').includes(text));
    }""", [key, text])


def ground_spread(page):
    # Looking straight down at open ground, far from the box and the ball and their shadows.
    page.evaluate("gfx.set({ clouds: 0 }); gfx.bloom(false); camera.position.set(30, 3, 30); camera.lookAt(30, 0, 29.99)")
    frames(page)
    img = shot(page)
    vals = [sum(img.getpixel((x, y))) for x in range(20, img.width - 20, 17) for y in range(80, img.height - 20, 17)]  # below the back chip
    return max(vals) - min(vals)


# ---- the look, as in grafiikka-1 ----

def test_tone_mapping_soft_shadows_and_the_sky_are_on(site, context):
    page = open_demo(site, context)
    assert page.evaluate("renderer.toneMapping") == page.evaluate("THREE.NeutralToneMapping")
    assert page.evaluate("sun.shadow.radius") >= 3
    assert page.evaluate("gfx.tier()") == 0
    # The sky follows the camera and is never picked by a tap. It is drawn after the solid shapes,
    # with the depth test on, so only the pixels nothing covers pay for it.
    assert page.evaluate("gfx.sky.parent === scene && gfx.sky.renderOrder > 1000 && gfx.sky.material.depthTest")
    assert page.evaluate("new THREE.Raycaster(camera.position, new THREE.Vector3(0, 1, 0)).intersectObject(gfx.sky).length") == 0
    assert page.errors == []


def test_the_sky_is_bluer_overhead_and_the_box_stays_in_front_of_it(site, context):
    page = open_demo(site, context, "?bloom=0")
    page.evaluate("gfx.set({ clouds: 0 }); camera.lookAt(0, 6, -10)")
    frames(page)
    img = shot(page)
    top = img.getpixel((img.width // 2, 4))
    hor = page.evaluate("'#' + scene.fog.color.getHexString()")
    assert top[2] > top[0] + 40, top
    assert sum(top) < sum(int(hor[i:i + 2], 16) for i in (1, 3, 5)), (top, hor)
    # The red box, drawn before the sky, is not painted over by it.
    page.evaluate("camera.position.set(0, 2.2, 7); camera.lookAt(-1, 0.6, -1)")
    frames(page)
    img = shot(page)
    r, g, b = img.getpixel((img.width // 2, img.height // 2))
    assert r > g + 40 and r > b + 40, (r, g, b)
    assert page.errors == []


def test_far_away_shapes_inside_the_far_plane_are_not_hidden_by_the_sky(site, context):
    page = open_demo(site, context, "?bloom=0")
    # A red wall at 95 % of the camera's far distance; grafiikka-1's dome sat at 90 %.
    page.evaluate("""(() => { const w = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshBasicMaterial({ color: '#ff0000', fog: false }));
        w.position.set(0, 2.2, 7 - camera.far * 0.95); scene.add(w); camera.lookAt(0, 2.2, -100); })()""")
    frames(page)
    img = shot(page)
    r, g, b = img.getpixel((img.width // 2, 200))
    assert r > 200 and g < 60 and b < 60, (r, g, b)
    assert page.errors == []


def test_the_zenith_and_the_sun_can_be_set(site, context):
    page = open_demo(site, context)
    page.evaluate("gfx.set({ zenith: '#ff0000', clouds: 0.5, sun: new THREE.Vector3(0, 0, -2) })")
    frames(page)
    assert page.evaluate("[gfx.sky.material.uniforms.uZen.value.r, gfx.sky.material.uniforms.uZen.value.g]") == [1, 0]
    assert page.evaluate("gfx.sky.material.uniforms.uClouds.value") == 0.5
    assert page.evaluate("gfx.sky.material.uniforms.uSun.value.toArray()") == [0, 0, -1]
    page.evaluate("gfx.set({ zenith: null, sun: null })")
    frames(page)
    r, g, b = page.evaluate("gfx.sky.material.uniforms.uZen.value.toArray()")
    assert b > r and b > g, (r, g, b)
    x, y, z = page.evaluate("gfx.sky.material.uniforms.uSun.value.toArray()")
    assert y > 0.5 and z < 0, (x, y, z)
    assert page.errors == []


def test_the_glow_brightens_round_the_bright_ball_and_turns_off(site, context):
    page = open_demo(site, context)
    assert page.evaluate("gfx.bloom()") is True
    x, y = page.evaluate("""(() => { const p = ball.position.clone(); p.x += 0.5; p.project(camera);
        return [Math.round((p.x + 1) / 2 * innerWidth), Math.round((1 - p.y) / 2 * innerHeight)]; })()""")
    on = shot(page).getpixel((x, y))
    page.evaluate("gfx.bloom(false)")
    frames(page)
    off = shot(page).getpixel((x, y))
    assert page.evaluate("gfx.bloom()") is False
    assert sum(on) > sum(off) + 15, (on, off)
    assert page.errors == []


def test_the_ground_texture_varies_the_ground_and_can_be_off(site, context):
    textured = ground_spread(open_demo(site, context))
    flat = ground_spread(open_demo(site, context, "?ground=0"))
    assert flat < 6 and textured > flat + 12, (flat, textured)


def test_far_ground_is_as_bright_with_the_texture_as_without(site, context):
    def mean(query):
        page = open_demo(site, context, query)
        page.evaluate("gfx.set({ clouds: 0 }); camera.position.set(40, 60, 40); camera.lookAt(40, 0, 39.99)")
        frames(page)
        img = shot(page)
        vals = [sum(img.getpixel((x, y))) for x in range(20, img.width - 20, 9) for y in range(80, img.height - 20, 9)]
        return sum(vals) / len(vals)
    textured, flat = mean("?bloom=0"), mean("?bloom=0&ground=0")
    assert abs(textured - flat) < 3, (textured, flat)


def test_a_cloud_dome_for_a_game_with_its_own_sky(site, context):
    page = open_demo(site, context)
    assert page.evaluate("""(() => { const d = gfx.cloudDome(100); scene.add(d); scene.fog = null; scene.background = null;
        gfx.set({ clouds: 0.25 }); renderer.render(scene, camera);
        return [d.material.transparent, d.material.depthWrite, d.material.uniforms.uClouds.value]; })()""") == [True, False, 0.25]
    assert page.errors == []


def test_turning_the_phone_sideways_keeps_the_sky_and_the_glow(site, context):
    page = open_demo(site, context)
    page.set_viewport_size({"width": 740, "height": 360})
    frames(page, 5)
    img = shot(page)
    assert img.size == (740, 360)
    top = img.getpixel((img.width // 2 + 100, 4))
    assert top[2] > top[0] + 20, top
    x, y = page.evaluate("""(() => { const p = ball.position.clone(); p.x += 0.5; p.project(camera);
        return [Math.round((p.x + 1) / 2 * innerWidth), Math.round((1 - p.y) / 2 * innerHeight)]; })()""")
    on = img.getpixel((x, y))
    page.evaluate("gfx.bloom(false)")
    frames(page)
    assert sum(on) > sum(shot(page).getpixel((x, y))) + 15
    assert page.errors == []


# ---- the quality steps ----

def test_a_smooth_phone_keeps_everything(site, context):
    page = open_demo(site, context, "?auto=1")
    clock(page, [16.7])
    frames(page, 300)   # five seconds of its clock
    assert page.evaluate("[gfx.tier(), gfx.bloom()]") == [0, True]
    assert page.errors == []


def test_a_phone_at_6_frames_a_second_drops_to_nothing_added_within_about_2_seconds(site, context):
    """Jään alla v8 ran at 6 frames a second on the Redmi Note 5: a second holds only 6 frames."""
    page = open_demo(site, context, "?auto=1")
    clock(page, [166])
    seen = steps_seen(page, 30)
    assert seen.get(3, 1e9) <= 2700   # 2.5 s of its clock, the first not judged, and one frame
    assert set(seen) == {0, 3}        # straight there
    # Step 3 is the game as it was without the library: its own tone mapping, no sky, no glow, no soft shadows.
    frames(page, 3)
    assert page.evaluate("[renderer.toneMapping, !!gfx.sky.parent, gfx.bloom(), sun.shadow.radius]") == [
        page.evaluate("THREE.NoToneMapping"), False, False, 1]
    assert page.errors == []


def test_the_first_second_is_not_judged(site, context):
    """Building the shaders makes the first frames slow on any phone."""
    page = open_demo(site, context, "?auto=1")
    clock(page, [166])
    frames(page, 5)   # 0.8 s of its clock
    assert page.evaluate("gfx.tier()") == 0
    assert page.errors == []


def test_a_phone_at_45_frames_a_second_steps_down_one_at_a_time(site, context):
    page = open_demo(site, context, "?auto=1")
    clock(page, [22])
    seen = steps_seen(page, 5000 // 22)
    # The first second is not judged; then one step a judged second.
    assert 1900 <= seen[1] <= 2300 and 2900 <= seen[2] <= 3300 and 3900 <= seen[3] <= 4300, seen
    assert page.evaluate("gfx.bloom()") is False
    assert page.errors == []


def test_a_phone_held_at_30_frames_a_second_keeps_its_effects(site, context):
    """A phone held at 30 a second (battery saving) draws even 33 ms frames however light the picture is,
    so dropping the effects would gain nothing (as Hiihto v9 and Kaaosrata v12 keep their glow)."""
    page = open_demo(site, context, "?auto=1")
    clock(page, [33.4])
    frames(page, 200)   # 6.7 s of its clock
    assert page.evaluate("[gfx.tier(), gfx.bloom()]") == [0, True]
    assert page.errors == []


def test_a_phone_short_of_time_at_about_30_a_second_steps_down(site, context):
    """Frames of 17, 33 and 50 ms mixed: the phone misses the screen's refresh, it is not held at 30."""
    page = open_demo(site, context, "?auto=1")
    clock(page, [16.7, 33.4, 50.1, 33.4])
    frames(page, 4000 // 33 + 2)
    assert page.evaluate("gfx.tier()") >= 1
    assert page.errors == []


def test_a_hidden_page_or_a_paused_game_is_not_judged(site, context):
    """A single long gap now and then (the page hidden, the game paused) among smooth frames."""
    page = open_demo(site, context, "?auto=1")
    clock(page, [16.7] * 40 + [900])
    frames(page, 41 * 4)
    assert page.evaluate("gfx.tier()") == 0
    assert page.errors == []


def test_a_phone_under_two_frames_a_second_drops_to_nothing_added(site, context):
    page = open_demo(site, context, "?auto=1")
    clock(page, [600])
    frames(page, 8)
    assert page.evaluate("[gfx.tier(), gfx.bloom()]") == [3, False]
    assert page.errors == []


def test_setting_the_step_back_up_brings_the_clouds_back(site, context):
    page = open_demo(site, context)
    page.evaluate("gfx.tier(2)")
    frames(page, 3)
    assert page.evaluate("'GFX_NO_CLOUDS' in gfx.sky.material.defines")
    page.evaluate("gfx.tier(0)")
    frames(page, 3)
    assert page.evaluate("['GFX_NO_CLOUDS' in gfx.sky.material.defines, gfx.bloom()]") == [False, True]
    assert page.errors == []


def test_the_sun_option_glows_without_a_directional_light(site, context):
    page = open_demo(site, context)
    page.evaluate("scene.remove(sun); gfx.set({ sun: new THREE.Vector3(0, 0.2, -1) })")
    frames(page, 40)
    assert page.evaluate("gfx.sky.material.uniforms.uSunCol.value.r") > 0.1
    assert page.errors == []


def test_each_step_compiles_its_own_shader_and_step_3_adds_nothing(site, context):
    page = open_demo(site, context)
    frames(page)
    assert shader_has(page, "grafiikka-3:0", "gfxRim") and all(shader_has(page, "grafiikka-3:0", "gfxRim"))
    assert all(shader_has(page, "grafiikka-3:0", "gfxNoise"))
    page.evaluate("gfx.tier(2)")
    frames(page)
    assert shader_has(page, "grafiikka-3:2", "gfxRim") and all(shader_has(page, "grafiikka-3:2", "gfxRim"))
    assert not any(shader_has(page, "grafiikka-3:2", "gfxNoise"))
    assert page.evaluate("[gfx.sky.material.defines.GFX_NO_CLOUDS !== undefined, sun.shadow.radius]") == [True, 1]
    page.evaluate("gfx.tier(3)")
    frames(page)
    assert shader_has(page, "grafiikka-3:3", "gfxRim") and not any(shader_has(page, "grafiikka-3:3", "gfxRim"))
    assert page.errors == []


def test_step_3_draws_the_ground_flat(site, context):
    page = open_demo(site, context)
    page.evaluate("gfx.tier(3)")
    assert ground_spread(page) < 6


def test_a_game_that_turns_the_glow_off_itself_keeps_it_off(site, context):
    page = open_demo(site, context)
    page.evaluate("gfx.bloom(false); gfx.tier(0)")
    frames(page)
    assert page.evaluate("gfx.bloom()") is False
    assert page.errors == []


# ---- depth (#655) ----

def colours_round_the_middle(page):
    """(red, green) pixel counts in a box round the screen's middle, where the planes are 200 m away.
    On this host's 24-bit depth a 1 cm gap there still held; 2 mm fought (measured)."""
    frames(page)
    img = shot(page)
    cx, cy = img.width // 2, img.height // 2
    red = green = 0
    for x in range(cx - 120, cx + 120, 3):
        for y in range(cy - 60, cy + 60, 3):
            r, g, _ = img.getpixel((x, y))
            if r > 150 and g < 100:
                red += 1
            elif g > 150 and r < 100:
                green += 1
    return red, green


def test_host_chromium_has_reversed_depth_and_draws_it_into_a_float_depth_buffer(site, context):
    page = open_demo(site, context)
    info = page.evaluate("gfx.depthInfo()")
    assert info == {"reversed": True, "float": True, "near": 0.1, "far": 300}
    page.evaluate("gfx.bloom(false)")
    frames(page)
    assert page.evaluate("gfx.depthInfo().float") is True
    # Step 3 too: the depth is the fix, so a phone that steps down keeps it (#655 D9).
    for step in (1, 2, 3):
        page.evaluate(f"gfx.tier({step})")
        frames(page)
        assert page.evaluate("gfx.depthInfo().float") is True, step
    assert page.evaluate("gfx.depthInfo()")["reversed"] is True
    assert page.errors == []


def test_a_canvas_with_no_size_does_not_turn_the_float_path_off(site, context):
    page = open_demo(site, context)
    page.evaluate("gfx.bloom(false)")
    page.evaluate("renderer.setSize(0, 0, false); renderer.render(scene, camera)")
    page.evaluate("renderer.setSize(360, 640, false)")
    frames(page)
    assert page.evaluate("gfx.depthInfo().float") is True
    assert page.errors == []


def test_without_reversed_depth_the_library_draws_as_grafiikka_2_did(site, context):
    page = open_demo(site, context, "?rev=0&bloom=0")
    frames(page)
    assert page.evaluate("gfx.depthInfo()") == {"reversed": False, "float": False, "near": 0.1, "far": 300}
    assert page.errors == []


def test_two_planes_2_mm_apart_200_m_away_the_upper_one_wins_every_pixel(site, context):
    page = open_demo(site, context, "?zf=0.002&bloom=0")
    red, green = colours_round_the_middle(page)
    assert green > 500 and red == 0, (red, green)


@pytest.mark.parametrize("step", [1, 2, 3])
def test_the_upper_plane_still_wins_every_pixel_at_each_lower_step(site, context, step):
    """The picture a phone that stepped down sees. On this host's GPU reversed depth straight to the
    screen also held at step 3 (checked with the old step-3 rule), so the float-depth check in
    test_host_chromium_has_reversed_depth_and_draws_it_into_a_float_depth_buffer is what fails if
    step 3 drops the float picture again; a phone's 24-bit screen buffer may not hold."""
    page = open_demo(site, context, "?zf=0.002&bloom=0")
    page.evaluate(f"gfx.tier({step})")
    red, green = colours_round_the_middle(page)
    assert green > 500 and red == 0, (step, red, green)


def test_the_same_planes_flicker_on_normal_depth_the_bug_this_fixes(site, context):
    """The same picture on a 24-bit depth buffer with the near distance at 0.1 m, as most games had."""
    page = open_demo(site, context, "?zf=0.002&bloom=0&rev=0")
    red, green = colours_round_the_middle(page)
    assert red > (red + green) * 0.05, (red, green)


@pytest.mark.parametrize("rev", ["1", "0"])
def test_a_layer_2_mm_above_its_ground_shows_in_both_depth_modes(site, context, rev):
    """gfx.layer gives the normal-depth (negative) offset; three.js flips it itself on reversed depth."""
    page = open_demo(site, context, f"?zf=0.002&layer=1&bloom=0&near=0.3&rev={rev}")
    red, green = colours_round_the_middle(page)
    assert green > 500 and red == 0, (red, green)
    assert page.evaluate("[green.renderOrder, green.material.polygonOffset, green.material.polygonOffsetFactor, green.material.userData.gfxLayer]") == [1, True, -1, 1]


def test_a_layer_of_another_rank_gets_its_own_material(site, context):
    page = open_demo(site, context)
    assert page.evaluate("""() => {
      const m = new THREE.MeshLambertMaterial(), a = new THREE.Mesh(new THREE.PlaneGeometry(), m), b = new THREE.Mesh(new THREE.PlaneGeometry(), m);
      gfx.layer(a); gfx.layer(b, 2);
      return [a.material === m, b.material !== m, a.renderOrder, b.renderOrder, b.material.polygonOffsetUnits];
    }""") == [True, True, 1, 2, -8]


@pytest.mark.parametrize("rev", ["1", "0"])
def test_the_sky_stays_behind_the_ground_in_both_depth_modes(site, context, rev):
    page = open_demo(site, context, f"?rev={rev}&bloom=0")
    page.evaluate("gfx.set({ clouds: 0 }); camera.position.set(0, 2, 7); camera.lookAt(0, 0, -3)")
    frames(page)
    img = shot(page)
    # Bottom of the screen looks at the green ground, not the sky's blue.
    r, g, b = img.getpixel((img.width // 2, img.height - 40))
    assert g > b and g > r, (r, g, b)
    assert page.evaluate("!!scene.getObjectByName('grafiikka-sky')")


def test_a_camera_nearer_than_15_cm_is_warned_about_once(site, context):
    page = open_demo(site, context, "?near=0.05")
    page.warns = []
    page.on("console", lambda m: m.type == "warning" and page.warns.append(m.text))
    page.reload()
    page.wait_for_function("window.drawn === true")
    frames(page, 5)
    assert sum("camera.near 0.05" in w for w in page.warns) == 1, page.warns
