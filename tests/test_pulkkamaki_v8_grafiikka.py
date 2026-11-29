"""Pulkkamäki v8 (#596): the 3D games' nicer graphics (lib/grafiikka-2) — tone mapping, the shared
sky with clouds round the old dome's stars and moon, glowing lamps, a soft sled shadow, and the glow
is the first thing a slow phone gives up."""
import pytest

from conftest import turn
from test_pulkkamaki_v8 import go, open_game


HOT = """(() => { const lamps = [];
    V3.scene.traverse(o => { if (o.isPoints && o.material.vertexColors && !o.material.transparent) lamps.push(o.material.color.r); });
    const m = V3.sky.userData.moon.material.color, n = V3.santa.children.find(c => c.isMesh).material.color;
    return [lamps.length, Math.max(0, ...lamps), Math.max(m.r, m.g, m.b), Math.max(n.r, n.g, n.b)]; })()"""


def ready(site, context):
    page = open_game(site, context)
    if page.evaluate("!V3 || !V3.gfx"):
        pytest.skip("this Chromium has no WebGL")
    # The library steps itself down on slow frames; a busy test machine must not do that here.
    page.evaluate("(() => { const g = V3.gfx; g.now = () => 0; g.tier(0); })()")
    return page


def test_the_shared_graphics_are_on_and_the_old_dome_keeps_only_stars_and_moon(site, context):
    page = ready(site, context)
    go(page)
    page.wait_for_timeout(400)
    assert page.evaluate("V3.renderer.toneMapping") == 7   # NeutralToneMapping
    assert page.evaluate("V3.gfx.bloom()") is True
    page.evaluate("V3.renderer.render(V3.scene, V3.camera)")
    assert page.evaluate("V3.gfx.sky.parent === V3.scene")
    # The library's sky starts at the fog colour, so the background matches it.
    assert page.evaluate("V3.scene.background.equals(V3.scene.fog.color)")
    assert page.evaluate("V3.sky.material.visible === false && V3.sky.userData.moon.visible")
    u = "V3.gfx.sky.material.uniforms"
    assert page.evaluate(f"{u}.uZen.value.getHexString(THREE.SRGBColorSpace)") == "0d1534"
    assert 0 < page.evaluate(f"{u}.uClouds.value") < 1
    assert page.errors == []


def test_the_skys_glow_sits_round_the_moon_disc(site, context):
    page = ready(site, context)
    page.evaluate("V3.renderer.render(V3.scene, V3.camera)")
    got = page.evaluate("V3.gfx.sky.material.uniforms.uSun.value.dot(V3.sky.userData.moon.position.clone().normalize())")
    assert got > 0.999, got
    assert page.errors == []


def test_lamps_and_moon_are_brighter_than_white_so_they_glow(site, context):
    page = ready(site, context)
    go(page)
    got = page.evaluate(HOT)
    assert got[0] > 0 and got[1] > 1 and got[2] > 1 and got[3] > 1, got
    assert page.errors == []


def test_a_new_hill_takes_the_old_hills_lights_off_the_glow_list(site, context):
    page = ready(site, context)
    go(page)
    page.wait_for_timeout(300)
    count = """(() => { let lamps = 0;
        V3.scene.traverse(o => { if (o.isPoints && o.material.vertexColors && !o.material.transparent) lamps++; });
        return [GLOWS.length, lamps]; })()"""
    first = page.evaluate(count)
    assert first[1] > 0 and first[0] == first[1] + 2, first   # each lamp group, the moon and the nose
    for _ in range(3):
        page.evaluate("buildWorld(V3.hill)")
    assert page.evaluate(count) == first
    # The kept entries still switch: the moon goes back to v7's colour and glows again.
    # (In one call: the next frame sets the glow back for this step.)
    off_on = """(() => { const m = V3.sky.userData.moon.material.color; setGlow(false); const off = m.getHex();
        setGlow(true); return [off, Math.max(m.r, m.g, m.b)]; })()"""
    off, on = page.evaluate(off_on)
    assert off == 0xf6f1d8 and on > 1, (off, on)
    assert page.errors == []


def test_the_sled_shadow_fades_at_its_edge(site, context):
    page = ready(site, context)
    go(page)
    page.wait_for_timeout(300)
    assert page.evaluate("[...V3.rigs.values()].every(r => !!r.userData.shadow.material.alphaMap)")
    assert page.errors == []


def test_a_slow_phone_turns_the_glow_off_before_the_pixel_ratio(site, context):
    page = ready(site, context)
    got = page.evaluate("""(() => { V3.tuned = false; V3.warm = true; V3.tt = V3.tn = 0;
        V3.renderer.setPixelRatio(2); const out = [];
        for (let k = 0; k < 2; k++) { for (let i = 0; i < 30; i++) tune(100);
          out.push([V3.gfx.bloom(), V3.renderer.getPixelRatio()]); }
        return out; })()""")
    assert got == [[False, 2], [False, 1.5]], got
    assert page.errors == []


@pytest.mark.parametrize("fps", [60, 30])
def test_a_fast_phone_keeps_the_glow(site, context, fps):
    page = ready(site, context)
    got = page.evaluate(f"""(() => {{ V3.tuned = false; V3.warm = true; V3.tt = V3.tn = 0;
        for (let i = 0; i < 200; i++) tune(1000 / {fps});
        return [V3.gfx.bloom(), V3.tuned]; }})()""")
    assert got == [True, True], got
    assert page.errors == []


def test_without_the_library_the_game_plays_as_before_and_no_light_is_brighter_than_white(site, context):
    context.route("**/lib/grafiikka-2/*", lambda route: route.fulfill(status=404, body=""))
    page = open_game(site, context)
    if page.evaluate("!V3"):
        pytest.skip("this Chromium has no WebGL")
    go(page)
    page.wait_for_timeout(300)
    got = page.evaluate("""(() => { let hot = 0;
        V3.scene.traverse(o => { if (o.isPoints && o.material.vertexColors
          && Math.max(...o.geometry.attributes.color.array) > 1) hot++; });
        const m = V3.sky.userData.moon.material.color;
        return [!!V3.gfx, V3.sky.material.visible, hot, Math.max(m.r, m.g, m.b) <= 1, V3.renderer.toneMapping]; })()""")
    assert got == [False, True, 0, True, 0], got
    got = page.evaluate(HOT)
    assert got[0] > 0 and max(got[1:]) <= 1, got
    assert page.errors == []


def test_turning_the_phone_sideways_keeps_the_graphics_and_the_run(site, context):
    page = ready(site, context)
    go(page)
    page.wait_for_timeout(500)
    s0 = page.evaluate("me.s")
    turn(page, {"width": 740, "height": 360})
    page.wait_for_timeout(600)
    assert page.evaluate("mode") == "run" and page.evaluate("me.s") > s0
    assert page.evaluate("V3.gfx.bloom() && V3.gfx.sky.parent === V3.scene")
    assert page.errors == []


def test_on_the_librarys_last_step_the_old_dome_sky_and_v7s_light_colours_come_back(site, context):
    page = ready(site, context)
    go(page)
    page.wait_for_timeout(300)
    assert page.evaluate("V3.sky.material.visible") is False
    # A slow phone: 60 ms frames take the library to its last step, which draws no sky of its own.
    page.evaluate("(() => { let t = 0; V3.gfx.now = () => (t += 60); })()")
    page.wait_for_function("V3.gfx.tier() === 3", timeout=20000)
    page.wait_for_timeout(200)
    assert page.evaluate("V3.sky.material.visible && V3.sky.userData.moon.visible")
    assert page.evaluate("V3.gfx.sky.parent") is None
    # The game's own tone mapping is back, so no light is brighter than white: v7's colours.
    got = page.evaluate(HOT)
    assert got[0] > 0 and max(got[1:]) <= 1, got
    assert page.evaluate("V3.sky.userData.moon.material.color.getHex()") == 0xf6f1d8
    assert page.errors == []
