"""Frisbeegolf v6 (#586): the 3D games' nicer graphics — tone mapping, the shared sky with clouds in
place of the game's own dome, glow — and the glow is the first thing a slow phone gives up, before the
pixel ratio and the shadows. Since v7 (#619) lib/grafiikka-2, which also steps itself down on a slow
phone; the game's own steps and the library's do not fight. v8 (#660): lib/grafiikka-3, against
z-fighting: Eero saw "paljon z-fighting flickeriä" in the 3D games (#655)."""
import pytest

from test_frisbeegolf_v11 import open_game, swipe


def ready(site, browser):
    ctx, p = open_game(site, browser)
    if p.evaluate("!scene3d.gfx"):
        pytest.skip("this Chromium has no WebGL")
    # The library judges its own frame times; this headless browser draws on demand, so its clock is
    # pinned to 60 frames a second and only the tests below that slow it see it step down.
    p.evaluate("(() => { let t = 0; scene3d.gfx.now = () => (t += 1000 / 60); })()")
    return ctx, p


def test_the_shared_graphics_replace_the_old_sky(site, browser):
    ctx, p = ready(site, browser)
    p.click('#play')
    p.evaluate("drawScene(0)")
    assert p.evaluate("scene3d.renderer.toneMapping") == 7  # NeutralToneMapping
    assert p.evaluate("scene3d.gfx.bloom()") is True
    assert p.evaluate("scene3d.gfx.sky.parent === scene3d.scene")
    # The game's own dome (and its cloud puffs) is hidden: the library's sky has the clouds.
    assert p.evaluate("scene3d.sky.visible") is False
    # The library's sky starts at the fog colour, so the background matches it; overhead it keeps
    # v5's blue, and its glow sits toward the sun light.
    assert p.evaluate("scene3d.scene.background.equals(scene3d.scene.fog.color)")
    u = "scene3d.gfx.sky.material.uniforms"
    assert p.evaluate(f"{u}.uZen.value.getHexString(scene3d.T.SRGBColorSpace)") == "5e9fd0"
    sun = p.evaluate(f"""(() => {{ const v = scene3d, d = v.sun.position.clone().sub(v.sun.target.position).normalize();
        return {u}.uSun.value.dot(d); }})()""")
    assert sun > 0.999, sun
    assert p.errors == []
    ctx.close()


def test_the_graphics_stay_on_through_a_throw(site, browser):
    ctx, p = ready(site, browser)
    p.click('#play')
    swipe(p, .6)
    p.evaluate("for (let i = 0; i < 20; i++) step(.05); drawScene(.05)")
    assert p.evaluate("round.phase") == 'fly'
    assert p.evaluate("scene3d.gfx.bloom() && scene3d.gfx.sky.parent === scene3d.scene")
    p.evaluate("finishFlight(); drawScene(0)")
    assert p.errors == []
    ctx.close()


def test_a_slow_phone_turns_the_glow_off_before_the_pixel_ratio_and_shadows(site, browser):
    ctx, p = ready(site, browser)
    p.click('#play')
    got = p.evaluate("""(() => { const v = scene3d, ph = round.phase; round.phase = 'fly';
        v.tuned = 0; v.samples = v.elapsed = 0; v.renderer.setPixelRatio(2); const out = [];
        // 10 frames a second, one step per two seconds of flight.
        for (let k = 0; k < 4; k++) { for (let i = 0; i < 21; i++) tune(.1);
          out.push([v.gfx.bloom(), v.renderer.getPixelRatio(), v.renderer.shadowMap.enabled]); }
        round.phase = ph; return out; })()""")
    assert got == [[False, 2, True], [False, 1, True], [False, 1, False], [False, 1, False]], got
    assert p.errors == []
    ctx.close()


@pytest.mark.parametrize('fps', [60, 30])
def test_a_fast_phone_keeps_the_glow(site, browser, fps):
    """A phone held at 30 frames a second (battery saving) is not slow either."""
    ctx, p = ready(site, browser)
    p.click('#play')
    got = p.evaluate("""(fps) => { const v = scene3d, ph = round.phase; round.phase = 'fly';
        v.tuned = 0; v.samples = v.elapsed = 0;
        for (let i = 0; i < fps * 2 + 10; i++) tune(1 / fps);
        round.phase = ph; return [v.gfx.bloom(), v.tuned]; }""", fps)
    assert got == [True, 2], got
    assert p.errors == []
    ctx.close()


def test_v8_uses_grafiikka_3_which_steps_down_on_a_slow_phone(site, browser):
    """At 17 frames a second the library drops to nothing added by itself; it leaves the game's own
    pixel ratio and shadows alone, so the game's steps still have something to do."""
    ctx, p = ready(site, browser)
    p.click('#play')
    assert p.evaluate("AiPelitGrafiikka.version") == 3
    assert p.evaluate("scene3d.gfx.tier()") == 0
    pr = p.evaluate("scene3d.renderer.getPixelRatio()")
    got = p.evaluate("""(() => { let t = 0; scene3d.gfx.now = () => (t += 60);
        for (let i = 0; i < 60; i++) drawScene(.06);
        drawScene(.06);
        const v = scene3d; return [v.gfx.tier(), v.gfx.bloom(), !!v.gfx.sky.parent, v.renderer.getPixelRatio(), v.renderer.shadowMap.enabled]; })()""")
    assert got == [3, False, False, pr, True], got
    # With the library's sky gone, the game's own dome (blue overhead, clouds) is drawn again.
    assert p.evaluate("scene3d.sky.visible") is True
    assert p.errors == []
    ctx.close()


def test_after_the_library_stepped_down_the_game_goes_straight_to_the_pixel_ratio(site, browser):
    """The library has already dropped the glow (its step 3), so the game's first slow stretch of flight
    lowers the pixel ratio, the next the shadows; nothing steps the library back up."""
    ctx, p = ready(site, browser)
    p.click('#play')
    got = p.evaluate("""(() => { const v = scene3d, ph = round.phase; round.phase = 'fly';
        v.gfx.tier(3); v.tuned = 0; v.samples = v.elapsed = 0; v.renderer.setPixelRatio(2); const out = [];
        for (let k = 0; k < 3; k++) { for (let i = 0; i < 21; i++) tune(.1);
          out.push([v.gfx.tier(), v.gfx.bloom(), v.renderer.getPixelRatio(), v.renderer.shadowMap.enabled]); }
        round.phase = ph; return out; })()""")
    assert got == [[3, False, 1, True], [3, False, 1, False], [3, False, 1, False]], got
    assert p.errors == []
    ctx.close()


def test_the_games_glow_step_leaves_the_librarys_step_alone(site, browser):
    """When the game finds the flight slow before the library has, it turns only the glow off; the
    library keeps its step and its own judging."""
    ctx, p = ready(site, browser)
    p.click('#play')
    got = p.evaluate("""(() => { const v = scene3d, ph = round.phase; round.phase = 'fly';
        v.tuned = 0; v.samples = v.elapsed = 0;
        for (let i = 0; i < 21; i++) tune(.1);
        round.phase = ph; return [v.gfx.tier(), v.gfx.bloom(), !!v.gfx.sky.parent]; })()""")
    assert got == [0, False, True], got
    assert p.errors == []
    ctx.close()


# The game's own clock for the library (#619): frames are driven through tick() with made-up times, and
# requestAnimationFrame is held so no real frame comes in between.
TICKS = """(gaps) => { const v = scene3d, raf = window.requestAnimationFrame;
    window.requestAnimationFrame = () => 1; v.gfx.now = () => gfxClock;
    let t = performance.now(); lastFrame = 0;
    for (const [g, animating] of gaps) { t += g; chained = animating; frame = 0; tick(t); }
    window.requestAnimationFrame = raf; frame = 0; chained = false; return v.gfx.tier(); }"""


def test_lone_redraws_after_idle_pauses_do_not_look_like_a_slow_phone(site, browser):
    """This game draws only when something moves. Taps (the map, a turn) half a second or more apart, or
    a few hundred milliseconds apart, are not slow frames, so a fast phone keeps the nicer graphics."""
    ctx, p = ready(site, browser)
    p.click('#play')
    p.evaluate("drawScene(0)")
    gaps = [[700, False]] * 8 + [[300, False]] * 20 + [[100, False]] * 20
    assert p.evaluate(TICKS, gaps) == 0
    assert p.errors == []
    ctx.close()


def test_a_running_animation_on_a_slow_phone_still_steps_the_library_down(site, browser):
    """Frames of one running animation (a flight, a drag, the camera moving) 60 ms apart are a phone at
    17 frames a second: the library drops to its step 3, as on the Redmi Note 5."""
    ctx, p = ready(site, browser)
    p.click('#play')
    p.evaluate("drawScene(0)")
    assert p.evaluate(TICKS, [[60, True]] * 80) == 3
    assert p.errors == []
    ctx.close()


def test_reversed_depth_into_a_float_depth_buffer_and_a_near_distance_of_30_cm(site, browser):
    ctx, p = ready(site, browser)
    p.click('#play')
    p.evaluate("drawScene(0)")
    assert p.evaluate("scene3d.gfx.depthInfo()") == {"reversed": True, "float": True, "near": 0.3, "far": 350}
    assert p.errors == []
    ctx.close()


def test_next_to_a_tree_the_eye_stays_clear_of_the_trunk(site, browser):
    """A lie at any side of any course tree, just outside its collision ring (r + 0.1) or after a tree hit
    (r + 0.15): the eye stays at least 0.45 m from the bark (0.5 m, or 0.47 m wedged between the two
    spruces 1.6 m apart on Kuusikon reuna), so the near cut (0.3 m) never opens a trunk, even at the
    screen's edge, 43° off the middle (helper check on #676: v7's eye could stand 0.12 m from the bark)."""
    ctx, p = ready(site, browser)
    p.click('#play')
    got = p.evaluate("""() => { const bad = []; let n = 0;
      for (let hole = 0; hole < HOLES.length; hole++) { round.hole = hole; const h = HOLES[hole];
        for (const [x, z, r] of h.trees) { if (Math.abs(x) > 40) continue;
          for (const gap of [.1, .15]) for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4;
            current().lie = [x + Math.sin(a) * (r + gap), z + Math.cos(a) * (r + gap)]; view.yaw = a + Math.PI; drawScene(0); n++;
            const e = scene3d.camera.position, d = Math.hypot(e.x - x, e.z - z);
            if (d < r + .45) bad.push([hole, x, z, d - r]); } } }
      return [n, bad.slice(0, 10), scene3d.camera.near]; }""")
    assert got[0] > 500 and got[1] == [] and got[2] == 0.3, got
    assert p.errors == []
    ctx.close()


# Glide the camera from `from` (x, z offsets from the lie, at eye height) back to the thrower at
# 60 frames a second, as drawScene does after a landing; per glide: the least bark clearance on the way,
# the frames it took, whether it stopped moving and how far it stopped from the thrower's eye.
GLIDE = """(hole, lie, from, yaw) => { const v = scene3d, h = HOLES[hole];
  round.hole = hole; drag = null; mapOpen = false; current().lie = lie; view.yaw = yaw; view.pitch = -5;
  drawScene(0); const end = v.camera.position.clone(), posts = trunkPosts(h);
  v.position.set(lie[0] + from[0], end.y, lie[1] + from[1]);
  let least = Infinity, frames = 0;
  for (; frames < 240 && (frames < 2 || v.moving); frames++) { drawScene(1 / 60); const e = v.camera.position;
    for (const [x, z, r, top] of posts) if (e.y <= top + .3) least = Math.min(least, Math.hypot(e.x - x, e.z - z) - r); }
  return [least, frames, v.moving, v.camera.position.distanceTo(end)]; }"""


def test_the_cameras_glide_back_to_the_thrower_goes_round_a_trunk(site, browser):
    """The disc landed just past a tree and the chase camera is on the far side: on every frame of the
    glide back (60 frames a second) the camera drawn stays clear of the trunk, and it reaches the
    thrower's eye and stops, from every side, head-on too (reviews of #676: v7 and the first fix
    glided through the trunk; the second pinned a head-on camera behind it for good, and a swipe
    throw waits for the camera to stop)."""
    ctx, p = ready(site, browser)
    p.click('#play')
    got = p.evaluate("""() => { const glide = %s, h = HOLES[0], [x, z, r] = h.trees.find(t => t[0] === -6 && t[1] === 9);
      return [[-6.35, 0], [-.35, -6], [5.65, .05], [-.35, 6], [-12, 0]].map(f => glide(0, [x + r + .1, z], f, Math.PI / 2)); }""" % GLIDE)
    for least, frames, moving, off in got:
        assert least >= .45 and frames < 240 and not moving and off < .02, got
    assert p.errors == []
    ctx.close()


def test_every_trunk_on_the_course_is_glided_round(site, browser):
    """Every tree and basket on all nine holes: the disc lies 0.1 m outside it on 4 sides and the
    camera comes back from 6 m straight across it (head-on) and a little to one side; every glide
    stays clear of the bark and arrives within 4 s (240 frames)."""
    ctx, p = ready(site, browser)
    p.click('#play')
    got = p.evaluate("""() => { const glide = %s, v = scene3d, draw = v.renderer.render; v.renderer.render = () => {};
      const bad = []; let n = 0, slowest = 0, least = Infinity;
      try { for (let hole = 0; hole < HOLES.length; hole++) for (const [x, z, r] of trunkPosts(HOLES[hole]))
        for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2, s = Math.sin(a), c = Math.cos(a);
          const lie = [x + s * (r + .1), z + c * (r + .1)];
          for (const side of [0, .3]) { const from = [-s * (2 * r + 6.2) + c * side, -c * (2 * r + 6.2) - s * side];
            const g = glide(hole, lie, from, a + Math.PI); n++; slowest = Math.max(slowest, g[1]); least = Math.min(least, g[0]);
            if (g[0] < .45 || g[1] >= 240 || g[2] || g[3] > .02) bad.push([hole, x, z, k, side, ...g]); } } }
      finally { v.renderer.render = draw; }
      return [n, slowest, least, bad.slice(0, 8)]; }""" % GLIDE)
    assert got[0] > 500 and got[3] == [], got
    assert p.errors == []
    ctx.close()


def test_after_a_rattle_the_eye_stands_clear_of_the_basket(site, browser):
    """A disc that rattles off the chains stays within 0.38 m of the pole (flight.js): the eye is kept
    0.95 m from the pole, below the basket's top, on every hole and side (v7's stood 0.1 m over the
    top ring, which the 0.3 m near cut would open); the next putt still throws from the lie."""
    ctx, p = ready(site, browser)
    p.click('#play')
    got = p.evaluate("""() => { const bad = []; let n = 0;
      for (let hole = 0; hole < HOLES.length; hole++) { round.hole = hole; const [bx, bz] = HOLES[hole].basket;
        for (const gap of [0, .2, .37]) for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4;
          current().lie = [bx + Math.sin(a) * gap, bz + Math.cos(a) * gap]; view.yaw = a; drawScene(0); n++;
          const e = scene3d.camera.position, d = Math.hypot(e.x - bx, e.z - bz);
          if (d < .95 - 1e-6) bad.push([hole, gap, k, d]); } }
      return [n, bad.slice(0, 10)]; }""")
    assert got == [216, []], got
    # The swipe throw starts where it did in v7, with the camera standing over the lie, not where the
    # camera was pushed to.
    moved = p.evaluate("""() => { const v = scene3d, [bx, bz] = HOLES[round.hole].basket; let most = 0, pushed = 0;
      drag = { type: 'swipe', x: 0, y: 0, cx: 0, cy: -40, vx: 0, vy: -1 };
      for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4;
        current().lie = [bx + Math.sin(a) * .2, bz + Math.cos(a) * .2]; view.yaw = a + Math.PI; drawScene(0);
        const at = makeSwipeLaunch().origin, lie = current().lie, gy = ground(HOLES[round.hole], ...lie);
        pushed = Math.max(pushed, Math.hypot(v.camera.position.x - lie[0], v.camera.position.z - lie[1]));
        v.camera.position.set(lie[0], gy + 1.5, lie[1]); v.camera.updateMatrixWorld();
        const own = makeSwipeLaunch().origin; most = Math.max(most, Math.hypot(at[0] - own[0], at[1] - own[1], at[2] - own[2])); }
      drag = null; return [pushed, most]; }""")
    assert moved[0] > .5 and moved[1] < 1e-6, moved
    assert p.errors == []
    ctx.close()


# Every hole's flat things on the grass: which ranks each got, and any material with an offset of its
# own (the library marks each of its layers).
LAYERS = """() => { const out = { own: [], kinds: {} }, v = scene3d;
  const add = (k, o) => { const m = o.material, s = [m.userData.gfxLayer, o.renderOrder, m.polygonOffsetFactor, m.polygonOffsetUnits].join(':');
    (out.kinds[k] = out.kinds[k] || new Set()).add(s); };
  for (let n = 0; n < HOLES.length; n++) { v.hole = -1; buildHole(n);
    v.group.traverse(o => { if (!o.material) return;
      for (const m of Array.isArray(o.material) ? o.material : [o.material])
        if (m.polygonOffset && m.userData.gfxLayer === undefined) out.own.push(n + ':' + o.type);
      if (o.userData.pad) add(o.userData.pad, o);
      if (o.userData.pond) add('pond' + o.material.color.getHexString(), o);
      if (o === v.discShadow) add('shadow', o);
      if (o === v.terrain) add('grass', o); }); }
  for (const k in out.kinds) out.kinds[k] = [...out.kinds[k]].sort();
  return out; }"""


def test_everything_lying_on_the_grass_is_a_layer_of_the_library_in_order(site, browser):
    """Over every hole: the tee pad, the basket's pad, a pond's shore, water and deep middle and the
    disc's shadow are layers of lib/grafiikka-3, each rank above what it lies on, and no material sets
    an offset of its own (v7's shadow did)."""
    ctx, p = ready(site, browser)
    got = p.evaluate(LAYERS)
    assert got["own"] == [], got["own"]
    shore, lake, deep = (p.evaluate(f"new scene3d.T.Color('{c}').getHexString()") for c in ('#c9b98b', '#4c95a8', '#2f6f86'))
    want = {"tee": 1, "basket": 1, "pond" + shore: 1, "pond" + lake: 2, "pond" + deep: 3, "shadow": 4}
    assert got["kinds"].pop("grass") == [":0:0:0"], got["kinds"]
    assert sorted(got["kinds"]) == sorted(want), got["kinds"]
    for k, rank in want.items():
        assert got["kinds"][k] == [f"{rank}:{rank}:{-rank}:{-4 * rank}"], (k, got["kinds"][k])
    assert p.errors == []
    ctx.close()


def test_without_the_library_the_same_offsets_by_hand(site, browser):
    """A phone where the shared graphics did not load: the game gives each layer the library's offset and
    draw order itself."""
    ctx, p = ready(site, browser)
    got = p.evaluate("""() => { const v = scene3d, r = {}; v.gfx = null; v.hole = -1; buildHole(4);
      v.group.traverse(o => { if (o.userData.pond || o === v.discShadow)
        r[o.renderOrder] = [o.material.polygonOffset, o.material.polygonOffsetFactor, o.material.polygonOffsetUnits]; });
      return r; }""")
    assert got == {"1": [True, -1, -4], "2": [True, -2, -8], "3": [True, -3, -12], "4": [True, -4, -16]}, got
    ctx.close()


def test_the_ponds_lie_on_the_grass_and_the_pads_stick_out_of_it(site, browser):
    """Every corner and triangle middle of a pond's shore, water and deep middle is 2-7 cm above the grass
    drawn below it (v7's flat pond on Lammen laita had the grass up to 16 cm through it), each over the
    one under it; and the tee and basket pads stand out of the grass under their whole top and reach
    under it at their foot (on Kallion yli v7's sank up to 8 cm under the slope)."""
    ctx, p = ready(site, browser)
    got = p.evaluate("""() => { const v = scene3d, T = v.T, out = { n: 0, bad: [], pads: [] };
      const ray = new T.Raycaster(), down = new T.Vector3(0, -1, 0);
      const below = (q) => { ray.set(new T.Vector3(q.x, q.y + 5, q.z), down); const hit = ray.intersectObject(v.terrain)[0]; return hit ? hit.point.y : null; };
      for (let n = 0; n < HOLES.length; n++) { v.hole = -1; buildHole(n); v.group.updateMatrixWorld(true);
        v.group.traverse(o => {
          if (o.userData.pond) { const p = o.geometry.attributes.position, ix = o.geometry.index.array, pts = [];
            for (let i = 0; i < p.count; i++) pts.push(new T.Vector3().fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld));
            for (let t = 0; t < ix.length; t += 3) pts.push(pts[ix[t]].clone().add(pts[ix[t + 1]]).add(pts[ix[t + 2]]).divideScalar(3));
            for (const q of pts) { const g = below(q), gap = g === null ? null : q.y - g; out.n++;
              if (!(gap > .02 && gap < .07)) out.bad.push([n, o.material.color.getHexString(), gap]); } }
          if (o.userData.pad) { const box = new T.Box3().setFromObject(o); let top = Infinity, foot = -Infinity;
            for (let i = 0; i <= 10; i++) for (let j = 0; j <= 10; j++) {
              const x = box.min.x + (box.max.x - box.min.x) * i / 10, z = box.min.z + (box.max.z - box.min.z) * j / 10;
              if (o.userData.pad === 'basket' && Math.hypot(x - (box.min.x + box.max.x) / 2, z - (box.min.z + box.max.z) / 2) > 1.1) continue;
              const g = below(new T.Vector3(x, box.max.y, z)); top = Math.min(top, box.max.y - g); foot = Math.max(foot, box.min.y - g); }
            out.pads.push([n, o.userData.pad, top, foot]); } }); }
      return out; }""")
    assert got["n"] > 1000 and got["bad"] == [], got["bad"][:20]
    assert len(got["pads"]) == 18
    for n, pad, top, foot in got["pads"]:
        assert top > .03 and foot < 0, (n, pad, top, foot)
    assert p.errors == []
    ctx.close()


def test_the_basket_label_is_hidden_when_the_basket_is_behind_the_camera(site, browser):
    """With reversed depth a point behind the camera projects to a depth below 0: judged in the camera's
    own space, the label is shown with the basket ahead and hidden with it behind."""
    ctx, p = ready(site, browser)
    p.click('#play')
    got = p.evaluate("""() => { const out = []; for (const yaw of [0, Math.PI]) {
        view.yaw = yaw; view.pitch = -5; drawScene(0); out.push(document.getElementById('basketLabel').hidden); }
      return [scene3d.camera.reversedDepth === true || scene3d.renderer.capabilities.reversedDepthBuffer === true, out]; }""")
    assert got == [True, [False, True]], got
    assert p.errors == []
    ctx.close()
