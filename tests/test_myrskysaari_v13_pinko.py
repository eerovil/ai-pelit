"""Myrskysaari v6 (eerovil/eeron-omat-taskit#534): the owner asked for a sprint; how it is done
(the stick pushed far forward, a breath that runs out) is ours."""
from test_myrskysaari_v13 import FACE, SIX, open_game, go
from test_myrskysaari_v13_aseet import WORLD
from test_myrskysaari_v13_rooms import QUIET, his, phones, room  # noqa: F401


def finger(page, *points):
    """Finger 1 goes down at the first point, through the others, and stays down."""
    cdp = page.context.new_cdp_session(page)
    for i, (x, y) in enumerate(points):
        cdp.send("Input.dispatchTouchEvent", {"type": "touchMove" if i else "touchStart", "touchPoints": [{"x": x, "y": y, "id": 1}]})
    return cdp


SPEED = "Math.hypot(me.vx, me.vz)"


def alone(page):
    page.evaluate(FACE)
    # Along the open grass, looking away from everyone.
    page.evaluate("() => { world.ps.slice(1).forEach(k => { k.hp = 1e5; }); me.hp = 1e5; me.yaw = Math.PI / 2; world.items.forEach(o => { o.taken = true; }); }")


def test_only_a_far_push_forward_sprints(site, context):
    page = open_game(site, context)
    go(page)
    for points, fast in ([((90, 500), (90, 460))], False), ([((90, 500), (90, 450), (90, 400))], True), ([((90, 400), (90, 450), (90, 520))], False), ([((50, 500), (110, 500), (175, 500))], False):
        alone(page)
        page.evaluate("() => { me.breath = 1; me.tired = false; me.vx = me.vz = 0; }")
        cdp = finger(page, *points[0])
        page.wait_for_timeout(500)
        speed = page.evaluate(SPEED)
        assert (speed > 8) == fast, (points, speed)
        cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
    # Once done for a moment the hint is gone for good.
    assert page.evaluate("sprinted") is False
    alone(page)
    finger(page, (90, 500), (90, 450), (90, 400))
    page.wait_for_function("sprinted && load('pinkottu', false)")
    assert page.errors == []


def test_the_breath_runs_out_and_comes_back(site, context):
    page = open_game(site, context)
    r = page.evaluate("() => { " + WORLD + """
      a.ix = 0; a.iz = -1; a.sprint = true; const v = [];
      // On the spot, so nothing is in the way: ten seconds with the finger held far.
      for (let i = 0; i < 600; i++) { put2(a); move(a, STEP); v.push(Math.hypot(a.vx, a.vz) > RUN + 0.5); }
      const first = v.indexOf(false, 30), again = v.indexOf(true, first);
      a.sprint = false; for (let i = 0; i < 330; i++) { put2(a); move(a, STEP); }
      return [first / 60, (again - first) / 60, a.breath, Math.hypot(a.vx, a.vz)];
      function put2(k) { k.x = 0; k.z = 24; k.y = 0; } }""")
    assert 2.8 < r[0] < 3.3 and 1.4 < r[1] < 2 and r[2] == 1 and abs(r[3] - 5.6) < 0.01, r


def test_on_an_opponent_one_shoots_and_does_not_sprint(site, context):
    page = open_game(site, context)
    go(page)
    page.evaluate(FACE)
    page.evaluate("() => { world.ps[1].hp = me.hp = 1e5; stick = { id: 9, x0: 90, y0: 500, x: 90, y: 425 }; }")
    page.wait_for_function("me.shots > 0")
    assert page.evaluate("sight !== null && !me.sprint")
    # Filling the blaster, the hands are free.
    page.evaluate("() => { Object.assign(me, { x: 0, z: 24, mag: 0, reload: 1.5 }); }")
    page.wait_for_function("sight !== null && me.reload > 0 && me.sprint")
    assert page.errors == []


def test_the_computer_sprints_out_of_the_storm(site, context):
    page = open_game(site, context)
    page.evaluate("() => { requestAnimationFrame = () => 0; }")
    assert page.evaluate("() => { " + WORLD + """
      const st = stormAt(w, w.rt), n = st.next, s = Math.hypot(n.x, n.z) > 1 ? -1 : 1, d = Math.hypot(n.x, n.z) || 1;
      put(a, s * n.x / d * 27, s * n.z / d * 27); put(b, n.x, n.z); const br = cpuBrain(1, 5);
      const calm = (cpuThink(w, a, br, STEP), a.sprint); w.rt = 0; while (!stormAt(w, w.rt).closing) w.rt += 0.5;
      br.foe = ''; let ran = 0; for (let i = 0; i < 90; i++) { cpuThink(w, a, br, STEP); move(a, STEP); if (Math.hypot(a.vx, a.vz) > 7) ran++; }
      return [calm, ran > 20]; }""") == [False, True]


def test_a_friends_sprint_is_seen_moving_smoothly(phones):  # noqa: F811
    host, guest = room(phones)
    host.evaluate(QUIET)
    for p in (host, guest):
        p.evaluate("() => { world.ps.forEach(k => { k.hp = 1e5; }); }")
    guest.evaluate("() => { Object.assign(me, { x: 9, z: 24, y: topAt(9, 24), yaw: Math.PI / 2 }); }")
    guest.wait_for_timeout(500)
    host.evaluate("() => { const k = " + his(guest) + "; window.seenX = []; (function f() { seenX.push([performance.now(), k.dx, k.dz]); requestAnimationFrame(f); })(); }")
    guest.evaluate("() => { stick = { id: 9, x0: 90, y0: 500, x: 90, y: 425 }; }")
    guest.wait_for_timeout(1400)
    s = host.evaluate("seenX")
    # Over any fifth of a second: faster than running, and never a leap.
    speeds, j = [], 0
    for i in range(len(s)):
        while s[i][0] - s[j][0] > 200:
            j += 1
        if s[i][0] - s[j][0] > 150:
            speeds.append(((s[i][1] - s[j][1]) ** 2 + (s[i][2] - s[j][2]) ** 2) ** 0.5 / (s[i][0] - s[j][0]) * 1000)
    assert 7 < max(speeds) < 13, max(speeds)
    assert host.errors == [] and guest.errors == []
