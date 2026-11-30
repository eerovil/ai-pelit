"""Jäälautta v4 (#587): the 3D games' nicer graphics (lib/grafiikka-1, since v5 #621 lib/grafiikka-2) — tone mapping, glow only
on what has its own light (not the sunlit ice), the ice's and sea's surface — and the glow is the first thing a slow
phone gives up.
v6 (#661): lib/grafiikka-3, against z-fighting (#655): reversed depth into a float depth buffer, and every
surface lying on the ice a layer of the library."""
import pytest

from test_jaalautta_v6 import go, ice_brightness, open_game


def steady(page):
    """The library measures real frames; a slow headless host must not step it down mid-test."""
    page.evaluate("J3D.gfx.now = (() => { let t = 0; return () => (t += 16); })()")


# The seals to the floe's other side, two frames before a reading of the ice at p.x - 2: a computer
# seal walking over the spot darkened it by up to 44 levels, failing the test on v5 and v6 alike (#661).
AWAY = """() => new Promise(done => { const p = world.parts[0];
  world.seals.forEach((s, i) => { s.x = p.x + 2.5; s.y = p.y - 1.5 + i; s.vx = s.vy = 0; });
  requestAnimationFrame(() => requestAnimationFrame(() => done())); })"""


def ready(site, context, width=360, height=740):
    page = open_game(site, context, width, height)
    page.wait_for_function("J3D.ready || J3D.failed", timeout=15000)
    if page.evaluate("J3D.failed || !J3D.gfx"):
        pytest.skip("this Chromium has no WebGL")
    # A steady 60 frames a second from the start (#655): on a loaded test host the library's first
    # seconds can come out slow and step it down before a test sets its own clock.
    steady(page)
    page.evaluate("J3D.gfx.tier(0)")
    return page


def test_the_shared_graphics_are_on(site, context):
    page = ready(site, context)
    steady(page)
    go(page)
    page.wait_for_timeout(300)
    # Neutral tone mapping and the glow on; the library's sky off, as the camera never sees the
    # horizon; the lights dimmed by as much as the exposure is raised.
    assert page.evaluate("J3D.renderer.toneMapping") == 7
    assert page.evaluate("J3D.gfx.bloom()") is True
    assert page.evaluate("J3D.gfx.sky.parent") is None
    assert page.evaluate("Math.abs(J3D.renderer.toneMappingExposure * 0.6 - 1) < 1e-9")
    assert page.errors == []


@pytest.mark.parametrize("size", [(360, 740), (740, 360)])
def test_the_ice_stays_white_and_the_lantern_glows(site, context, size):
    page = ready(site, context, *size)
    steady(page)
    go(page)
    # The gull's ring lit on the floe's middle: its lantern is brighter than white, so it glows.
    # The lit meshes are counted two frames after the ring opens: the computer seals walk to an open
    # ring (ai.js) and may take it within 300 ms, which made this count fail now and then.
    lit = page.evaluate("""() => new Promise(done => { const p = world.parts[0];
      world.ring = { x: p.x + 2, y: p.y, come: 0, open: 4 };
      requestAnimationFrame(() => requestAnimationFrame(() => { let n = 0;
        J3D.scene.traverse(o => { if (o.isMesh && o.material.emissiveIntensity > 1) n++; }); done(n); })); })""")
    page.wait_for_timeout(300)
    mx, my = page.evaluate("() => { const p = world.parts[0]; return J3D.project(p.x - 2, 0.14, p.y); }")
    page.evaluate(AWAY)
    assert ice_brightness(page, mx, my) > 170
    # The glow stays off the white ice, so a hole's dark water and a seal in it keep their
    # contrast: test_an_open_hole_and_a_seal_in_it_show_on_the_3d_ice pins that.
    assert lit >= 2
    assert page.errors == []


def test_a_slow_phone_turns_the_glow_off_before_the_pixel_ratio(site, context):
    page = ready(site, context)
    steady(page)
    go(page)
    got = page.evaluate("""(() => {
        let now = 0; const real = performance.now; performance.now = () => now;
        const t = J3D.tuning; Object.assign(t, { t: 0, n: 0, warm: true, done: false, at: 0 });
        J3D.renderer.setPixelRatio(1.5); const out = [];
        try {
          // Ten frames a second: every 2.5 s of them is a step down.
          for (let k = 0; k < 3; k++) { for (let i = 0; i < 26; i++) { now += 100; J3D.tune(); }
            out.push([J3D.gfx.bloom(), J3D.renderer.getPixelRatio()]); }
        } finally { performance.now = real; }
        return out; })()""")
    assert got == [[False, 1.5], [False, 1.25], [False, 1]], got
    # The HUD marks stay where the seals are on the frame the pixel ratio steps down.
    assert page.evaluate("J3D.project(world.parts[0].x, 0, world.parts[0].y)[0]") > 100
    assert page.errors == []


def test_v5s_light_on_grafiikka_3_keeps_the_picture_bright_on_every_step(site, context):
    """v5 (#621): lib/grafiikka-2 steps itself down on a slow phone, and each step sets the exposure back to
    its own. Steps 0-2 keep v4's dimmed lights and raised exposure (the lantern, rim light and grade as in v4);
    step 3 draws with three.js's own colours, where the exposure does nothing, so the lights get their own
    strength back and the ice stays as bright as before."""
    page = ready(site, context)
    steady(page)
    go(page)
    assert page.evaluate("AiPelitGrafiikka.version") == 3
    assert page.evaluate("J3D.gfx.tier()") == 0
    sun = "(() => { let s = 0; J3D.scene.traverse(o => { if (o.isDirectionalLight) s = o.intensity; }); return s; })()"
    dim = page.evaluate(sun)
    page.wait_for_timeout(300)
    mx, my = page.evaluate("() => { const p = world.parts[0]; return J3D.project(p.x - 2, 0.14, p.y); }")
    page.evaluate(AWAY)
    before = ice_brightness(page, mx, my)
    # Every frame 60 ms apart: a phone at 17 frames a second; the library drops to nothing added.
    page.evaluate("(() => { let t = 0; J3D.gfx.now = () => (t += 60); })()")
    page.wait_for_function("J3D.gfx.tier() === 3", timeout=20000)
    page.wait_for_timeout(300)
    assert page.evaluate("J3D.gfx.bloom()") is False
    assert page.evaluate("J3D.renderer.toneMappingExposure") == 1
    assert abs(page.evaluate(sun) * 0.6 - dim) < 1e-9
    page.evaluate(AWAY)
    after = ice_brightness(page, mx, my)
    assert after > 170 and abs(after - before) < 40, (before, after)
    assert page.errors == []


@pytest.mark.parametrize("tier", [1, 2])
def test_a_middle_step_keeps_v4s_lights_and_exposure(site, context, tier):
    page = ready(site, context)
    steady(page)
    go(page)
    sun = "(() => { let s = 0; J3D.scene.traverse(o => { if (o.isDirectionalLight) s = o.intensity; }); return s; })()"
    dim = page.evaluate(sun)
    page.evaluate(f"J3D.gfx.tier({tier})")
    page.wait_for_timeout(300)
    assert page.evaluate("J3D.gfx.bloom()") is False
    assert page.evaluate("Math.abs(J3D.renderer.toneMappingExposure * 0.6 - 1) < 1e-9")
    assert page.evaluate(sun) == dim
    assert page.evaluate("J3D.renderer.toneMapping") == 7
    assert page.errors == []


def test_the_frame_a_step_happens_on_is_drawn_with_that_steps_light(site, context):
    """The library steps down inside render(), before it draws; the game draws that frame again with the new
    step's lights and exposure, so no frame flashes dark."""
    page = ready(site, context)
    steady(page)
    go(page)
    got = page.evaluate("""(() => {
        const rd = J3D.renderer, orig = rd.render, seen = [];
        let sunL; J3D.scene.traverse(o => { if (o.isDirectionalLight) sunL = o; });
        J3D.gfx.tier(2);
        // The next judged frame steps to 3 inside render().
        const real = J3D.gfx.tier; let once = true;
        rd.render = function (sc, cam) {
          if (once) { once = false; real(3); }
          seen.push([rd.toneMappingExposure, sunL.intensity]);
          return orig.call(this, sc, cam);
        };
        try { J3D.render(world, 0, { x0: 0, y0: 0, x1: 360, y1: 740 }, null); } finally { rd.render = orig; }
        return seen; })()""")
    # The last draw of the frame is at step 3's exposure with the sun at its own strength.
    exp, inten = got[-1]
    assert len(got) == 2 and exp == 1 and inten > got[0][1], got
    assert page.errors == []


def test_the_games_own_steps_wait_for_the_librarys(site, context):
    """The game's pixel ratio and shadow steps start their count again whenever the library takes a step, so
    the two never both step down for the same slow stretch."""
    page = ready(site, context)
    steady(page)
    go(page)
    got = page.evaluate("""(() => {
        let now = 0; const real = performance.now; performance.now = () => now;
        const t = J3D.tuning; Object.assign(t, { t: 0, n: 0, warm: true, done: false, at: 0, tier: J3D.gfx.tier() });
        J3D.renderer.setPixelRatio(1.5); const out = [];
        try {
          for (let i = 0; i < 20; i++) { now += 100; J3D.tune(); }
          J3D.gfx.tier(3);   // the library steps down 2 s into the slow stretch
          for (let i = 0; i < 20; i++) { now += 100; J3D.tune(); }
          out.push(J3D.renderer.getPixelRatio());
          for (let i = 0; i < 10; i++) { now += 100; J3D.tune(); }
          out.push(J3D.renderer.getPixelRatio());
        } finally { performance.now = real; }
        return out; })()""")
    # 2 s after the library's step the game has not stepped; still slow at 2.5 s, it does.
    assert got == [1.5, 1.25], got
    assert page.errors == []


def test_reversed_depth_into_a_float_depth_buffer_and_a_near_distance_of_half_a_metre(site, context):
    page = ready(site, context)
    go(page)
    page.wait_for_timeout(200)
    assert page.evaluate("J3D.gfx.depthInfo()") == {"reversed": True, "float": True, "near": 0.5, "far": 300}
    assert page.errors == []


# One frame with everything that lies on the ice: a warned crack, a closed hole's cracks, an open
# hole, the gull's ring with its glow, and a block falling on a seal with its shadow under it. Each
# flat thing's [library rank, draw order, offset factor, offset units], and any material in the scene
# with an offset of its own.
FRAME = """() => { const w = world, p = w.parts[0], sl = w.seals[1], sp = w.seals[2];
  w.warn = [{ p: 0, i: 3, t: 1 }];
  w.holes = [{ x: p.x - 3, y: p.y, r: 1, warn: 1, open: 0 }, { x: p.x + 3, y: p.y, r: 1, warn: 0, open: 5 }];
  w.ring = { x: p.x, y: p.y + 3, come: 0, open: 4 };
  Object.assign(sl, { out: CRUSH_DROP / 2, crushed: true, outX: p.x, outY: p.y - 3 });
  Object.assign(sp, { out: CRUSH_DROP + 0.3, crushed: true, outX: p.x + 1, outY: p.y + 1 });
  J3D.render(w, 1, { x0: 0, y0: 0, x1: 360, y1: 740 }, w.seals[0]);
  const out = { own: [], kinds: {} };
  const add = (k, o) => { const m = o.material;
    (out.kinds[k] = out.kinds[k] || new Set()).add([m.userData.gfxLayer, o.renderOrder, m.polygonOffset && m.polygonOffsetFactor, m.polygonOffset && m.polygonOffsetUnits].join(':')); };
  J3D.scene.traverse(o => { const m = o.material; if (!m || Array.isArray(m)) return;
    if (m.polygonOffset && m.userData.gfxLayer === undefined) out.own.push(o.type);
    if (o.isLine) add('crack', o);
    else if (o.geometry.type === 'CylinderGeometry') add('hole', o);
    else if (o.geometry.type === 'TorusGeometry' && o.visible) add({ ffcc33: 'ring', ffd84a: 'me', dff2ff: 'splash' }[m.color.getHexString()], o);
    else if (o.geometry.type === 'CircleGeometry') add(m.color.getHexString() === 'fff0a0' ? 'glow' : 'shade', o); });
  for (const k in out.kinds) out.kinds[k] = [...out.kinds[k]].sort();
  return out; }"""


def test_everything_lying_on_the_ice_is_a_layer_of_the_library(site, context):
    """The holes, cracks, the gull's ring, the player's marker and the splash rings lie on the ice (rank 1), the ring's glow and the falling block's shadow
    over them (rank 2); no material in the scene sets an offset of its own."""
    page = ready(site, context)
    go(page)
    got = page.evaluate(FRAME)
    assert got["own"] == [], got["own"]
    want = {"crack": 1, "hole": 1, "ring": 1, "me": 1, "splash": 1, "glow": 2, "shade": 2}
    assert sorted(got["kinds"]) == sorted(want), got["kinds"]
    for k, rank in want.items():
        assert got["kinds"][k] == [f"{rank}:{rank}:{-rank}:{-4 * rank}"], (k, got["kinds"][k])
    assert page.errors == []


def test_without_the_library_the_same_offsets_by_hand(site, context):
    """A phone where the shared graphics did not load: the game gives each layer the library's offset
    and draw order itself."""
    page = ready(site, context)
    go(page)
    page.evaluate("""() => { J3D.gfx = null; J3D.scene.traverse(o => { const m = o.material;
      if (m && !Array.isArray(m)) { delete m.userData.gfxLayer; m.polygonOffset = false; } }); }""")
    got = page.evaluate(FRAME)
    # The player's marker is made (and layered) once, before the test can take the library away.
    want = {"crack": 1, "hole": 1, "ring": 1, "splash": 1, "glow": 2, "shade": 2}
    for k, rank in want.items():
        assert got["kinds"][k] == [f":{rank}:{-rank}:{-4 * rank}"], (k, got["kinds"][k])
    assert page.errors == []
