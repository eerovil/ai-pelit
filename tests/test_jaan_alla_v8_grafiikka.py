"""Jään alla v8 (#588): the 3D games' nicer graphics (lib/grafiikka-1) in all three places —
tone mapping and glow, a sky with clouds on the ice that greys with the storm, a cloudless sky
under the ice and in the caves, glowing lamps, soft shadows on the ice — and a slow phone gives
up the glow first."""
import pytest

from test_jaan_alla_v8 import open_game

U = "gfx.sky.material.uniforms"
SKY = f"[{U}.uZen.value.getHexString('srgb'), {U}.uClouds.value]"


def ready(site, browser):
    page = open_game(site, browser)
    if page.evaluate("!window.gfx"):
        pytest.skip("this Chromium has no WebGL")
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
    assert page.evaluate(SKY) == ["2a8fbf", 0]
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
    assert page.evaluate(SKY) == ["2a8fbf", 0]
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


def test_a_slow_phone_turns_the_glow_off_before_the_pixel_ratio(site, browser):
    page = ready(site, browser)
    got = page.evaluate("""(() => { renderer.setPixelRatio(2); const out = [];
        Object.assign(tuneState, { tt: 0, tn: 0, warm: false, done: false });
        for (let w = 0; w < 30; w++) tune(100);   // the first stretch only warms up
        for (let k = 0; k < 3; k++) { for (let i = 0; i < 30; i++) tune(100);
          out.push([gfx.bloom(), renderer.getPixelRatio(), renderer.shadowMap.enabled]); }
        return out; })()""")
    assert got == [[False, 2, True], [False, 1.5, True], [False, 1, True]], got
    assert page.errors == []


def test_the_menu_is_never_measured(site, browser):
    page = ready(site, browser)
    got = page.evaluate("""(() => { G.mode = 'menu'; Object.assign(tuneState, { tt: 0, tn: 0, warm: true, done: false }); for (let i = 0; i < 200; i++) tune(100); return gfx.bloom(); })()""")
    assert got is True
    assert page.errors == []
