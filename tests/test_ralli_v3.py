"""Ralli v3 (#784, the view from behind the car #1094, B1-B10 on that issue): the view from the driver's seat, the two thumbs, the car, the three stages, the
co-driver's notes, the rally's times and saves. A1-A14 are the acceptance cases on the issue."""

import json
import shutil

import pytest

from conftest import ROOT, turn

pytestmark = pytest.mark.alone

URL = "games/ralli/v3/"
KEY = "ai-pelit:ralli:"
SIZES = [(360, 640), (360, 740), (740, 360)]
STAGES = 3
NO_WEBGL = "const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (k, ...a) { return /webgl/.test(k) ? null : g.call(this, k, ...a); };"


@pytest.fixture
def game(site, browser):
    shutil.copytree(ROOT / "games" / "ralli", site.games / "ralli")
    site.build()
    contexts, pages = [], []

    def start(size=(360, 740), store=None, block=None, script=None):
        ctx = browser.new_context(viewport={"width": size[0], "height": size[1]}, has_touch=True, is_mobile=True)
        contexts.append(ctx)
        if store:
            ctx.add_init_script("if (!sessionStorage.seeded) { sessionStorage.seeded = 1; const s = %s; for (const k in s) localStorage.setItem('%s' + k, s[k]); }" % (json.dumps(store), KEY))
        if script:
            ctx.add_init_script(script)
        if block:
            ctx.route(block, lambda r: r.abort())
        page = ctx.new_page()
        page.errors = []
        page.on("pageerror", lambda e: page.errors.append(str(e)))
        page.goto(site.url + URL)
        page.add_script_tag(path=str(ROOT / "tests" / "ralli_kuski.js"))
        page.wait_for_function("mode === 'valikko'")
        page.cdp = ctx.new_cdp_session(page)
        pages.append(page)
        return page

    yield start
    errors = [e for p in pages for e in p.errors]
    for ctx in contexts:
        ctx.close()
    assert errors == []


def freeze(page):
    """Stop the frame loop, so only the test moves the run."""
    page.evaluate("() => { window.requestAnimationFrame = () => 1; }")


def touch(page, kind, *spots):
    page.cdp.send("Input.dispatchTouchEvent", {"type": kind, "touchPoints": [{"x": x, "y": y, "id": i} for i, (x, y) in enumerate(spots)]})


def saved(page, name):
    return page.evaluate("k => JSON.parse(localStorage.getItem(k))", KEY + name)


def drive(page, n):
    """Open one stage from the menu and wait for the start."""
    page.locator("#patkat button").nth(n).tap()
    page.wait_for_function("mode === 'ajo' && S.going", timeout=15000)


# Drives the open stage to its end through the game's own step, with the scripted driver's hands.
FINISH = """() => {
  const real = hands; S.going = true; S.hold = 0;
  try { hands = () => kuski(S.stage, S.car, 0.55); for (let i = 0; i < 120 * 240 && mode === 'ajo'; i++) stepRun(); } finally { hands = real; }
  return { mode, t: S.t, added: S.added, splits: S.splits.length, damage: S.car.damage };
}"""


def test_a1_the_view_is_the_drivers_and_the_wheel_turns_with_the_steering(game):
    page = game()
    drive(page, 0)
    r = page.evaluate("""() => {
      const real = hands, out = {}; cancelAnimationFrame(raf);
      const look = steer => { hands = () => ({ steer, gas: 0.6, brake: 0, hand: false }); putOnRoad(S.stage, S.car, 40); for (let i = 0; i < 40; i++) stepCar(S.stage, S.car, hands()); drawView(S.car, 1 / 60, hands(), { held: false }); return V.cab.wheel.rotation.z; };
      out.left = look(-1); out.right = look(1); out.straight = look(0);
      const p = V.camera.position; out.away = Math.hypot(p.x - S.car.x, p.z - S.car.z); out.up = p.y - S.car.y;
      hands = real; return out;
    }""")
    # Seen from above a turn to the left is a turn against the clock: rotation.z grows.
    assert r["left"] > 0.3 and r["right"] < -0.3 and abs(r["straight"]) < 0.1, r
    assert r["away"] < 1 and 0.9 < r["up"] < 1.6, r


@pytest.mark.parametrize("size", [(360, 740), (740, 360)])
def test_a2_two_thumbs_steer_and_give_gas_at_the_same_time(game, size):
    page = game(size)
    drive(page, 0)
    w, h = size
    left, right = [w * 0.25, h * 0.7], [w * 0.8, h * 0.5]
    touch(page, "touchStart", left, right)
    touch(page, "touchMove", [left[0] + 62, left[1]], [right[0], right[1] - 60])
    page.wait_for_function("(() => { const q = hands(); return q.steer > 0.95 && q.gas > 0.95 && !q.brake; })()", timeout=5000)
    page.wait_for_function("S.car.vx > 3", timeout=8000)
    touch(page, "touchMove", [left[0] - 62, left[1]], [right[0], right[1] + 60])
    page.wait_for_function("(() => { const q = hands(); return q.steer < -0.95 && q.brake > 0.95 && !q.gas; })()", timeout=5000)
    # Lifting one finger lets go of its own control only. An end that names a point lifts just that finger, here the right one.
    page.cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": [{"x": right[0], "y": right[1] + 60, "id": 1}]})
    page.wait_for_function("(() => { const q = hands(); return q.steer < -0.95 && !q.brake && !q.gas; })()", timeout=5000)
    touch(page, "touchEnd")
    page.wait_for_function("(() => { const q = hands(); return !q.steer && !q.brake && !q.gas; })()", timeout=5000)
    spot = page.evaluate("(() => { const r = $('kasijarru').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()")
    touch(page, "touchStart", spot)
    page.wait_for_function("hands().hand", timeout=5000)
    touch(page, "touchEnd")
    page.wait_for_function("!hands().hand", timeout=5000)


def test_a3_a4_brakes_handbrake_and_grip(game):
    page = game()
    r = page.evaluate("""() => STAGES.map((_, n) => {
      const st = stageAt(n), at = (v, input, sec) => { const c = makeCar(st); putOnRoad(st, c, 30); c.vx = v; const h = c.h, x = c.x, z = c.z; let t = 0;
        while (t < sec && c.vx > 0.3) { stepCar(st, c, input); t += DT; } return { way: Math.hypot(c.x - x, c.z - z), turned: c.h - h, v: c.vx }; };
      const input = (o) => ({ steer: 0, gas: 0, brake: 0, hand: false, ...o });
      return { brake: at(20, input({ brake: 1 }), 9).way, free: at(20, input({}), 2).v, plain: at(15, input({ steer: 1 }), 0.9).turned, bend: at(18, input({ steer: 1 }), 0.5).turned, hand: at(15, input({ steer: 1, hand: true }), 0.9).turned };
    })""")
    for s in r:
        assert s["brake"] < 60 and s["free"] > 14, r
        assert s["hand"] > s["plain"] * 1.15 > 0, r     # the tail comes round
    gravel, wet, snow = (s["brake"] for s in r)
    assert gravel < wet < snow, r
    gravel, wet, snow = (s["bend"] for s in r)          # the same speed and wheel turn less on a slipperier road
    assert gravel > wet * 1.05 > wet > snow * 1.05 > 0, r


@pytest.mark.parametrize("n", range(STAGES))
def test_a5_every_stage_can_be_driven_in_about_two_minutes(game, n):
    page = game()
    freeze(page)
    page.evaluate("n => { prepare(n); show('ajo'); }", n)
    r = page.evaluate(FINISH)
    assert r["mode"] == "tulos" and r["splits"] == 2 and r["added"] == 0, r
    assert 90 < r["t"] < 180, r
    best = saved(page, "parhaat")[["sora", "yo", "lumi"][n]]
    assert best["t"] == r["t"] and len(best["split"]) == 2


@pytest.mark.parametrize("n", range(STAGES))
def test_a6_full_gas_without_steering_never_finishes(game, n):
    page = game()
    freeze(page)
    page.evaluate("n => { prepare(n); show('ajo'); }", n)
    # The game's own steps, so a car lost in the forest is put back on the road as it is for a player.
    r = page.evaluate("""() => { const real = hands; hands = () => ({ steer: 0, gas: 1, brake: 0, hand: false });
      try { for (let i = 0; i < 120 * 180 && mode === 'ajo'; i++) stepRun(); } finally { hands = real; }
      return { mode, s: Math.round(S.safe), finish: S.stage.finish }; }""")
    assert r["mode"] == "ajo" and r["s"] < r["finish"] * 0.4, r


@pytest.mark.parametrize("n", range(STAGES))
def test_an_ordinary_thumb_stays_on_the_road(game, n):
    """The owner could not stay on the road at all: only a perfect scripted driver could. This one sees
    late, steers in jerks and never catches a slide; without the help it needed 12-16 returns a stage."""
    page = game()
    r = page.evaluate("""n => [{}, { late: 0.4, sloppy: 0.4 }, { gain: 4 }, { lift: 'merkki' }].map((how, i) => ajaPeukalolla(stageAt(n), i + 1, how))""", n)
    assert all(q["done"] and q["backs"] <= 1 and q["off"] < 6 for q in r), r
    assert sum(q["backs"] for q in r) <= 1 and sum(q["outs"] for q in r) <= 4, r


@pytest.mark.parametrize("n", range(STAGES))
def test_the_speed_never_changes_by_itself(game, n):
    """The owner: "Ei oo hyvä kun vauhti muuttuu itsestään". A bend ahead must make no difference to
    what the pedals do: the same car, once with the road's bends and once with them taken out."""
    page = game()
    r = page.evaluate("""n => { const st = stageAt(n), flat = { ...st, pts: st.pts.map(p => ({ ...p, k: 0 })) }, out = [];
      for (const q of st.corners) for (const [gas, brake] of [[1, 0], [0.5, 0], [0, 0], [0, 1]]) {
        const v = [st, flat].map(road => { const c = makeCar(st); putOnRoad(road, c, Math.max(st.start, q.from - 25)); c.vx = 32;
          for (let i = 0; i < 60; i++) stepCar(road, c, { steer: 0, gas, brake, hand: false }); return c.vx; });
        out.push(Math.abs(v[0] - v[1])); }
      return out; }""", n)
    assert len(r) > 20 and max(r) < 1e-9, r


def test_the_note_says_when_to_brake_and_the_car_does_not(game):
    page = game()
    freeze(page)
    r = page.evaluate("""() => { prepare(0); show('ajo'); S.going = true; S.hold = 0; const st = S.stage, q = st.corners.find(q => q.from > 1000);
      const at = v => { putOnRoad(st, S.car, q.from - 40); S.car.vx = v; Kartturi.shown = ''; hud(0.01); return $('nuotti').textContent.includes('Jarruta!'); };
      return [at(38), at(8)]; }""")
    assert r == [True, False], r


@pytest.mark.parametrize("n", range(STAGES))
def test_the_first_place_can_be_reached_and_is_not_free(game, n):
    page = game()
    quick, careful, first = page.evaluate("""n => { const st = stageAt(n); let sum = 0;
      for (let q = 0; q < 200; q++) sum += Math.min(...rivalTimes(q, n).map(r => r.t));
      return [ajaPatka(st, 0.8), ajaPatka(st, 0.55), sum / 200]; }""", n)
    assert quick["done"] and quick["off"] == 0 and quick["t"] < first * 1.03, (quick, first)
    assert careful["t"] > first * 1.03, (careful, first)


def test_a7_a_tree_stops_and_hurts_the_car_and_the_service_repairs_it(game):
    page = game()
    freeze(page)
    r = page.evaluate("""() => {
      const st = stageAt(0), c = makeCar(st), t = st.solids.find(q => q.r > 0.1), full = { steer: 0, gas: 1, brake: 0, hand: false };
      const speed = damage => { const k = makeCar(st); k.engine = damage; for (let i = 0; i < 120 * 3; i++) stepCar(st, k, full); return k.vx; };
      const near = st.pts.reduce((a, p) => Math.hypot(p.x - t.x, p.z - t.z) < Math.hypot(a.x - t.x, a.z - t.z) ? p : a);
      putOnRoad(st, c, near.s); c.x = t.x - Math.sin(c.h) * 6; c.z = t.z + Math.cos(c.h) * 6; c.vx = 18;
      for (let i = 0; i < 80; i++) stepCar(st, c, { ...full, gas: 0 });
      return { v: c.vx, damage: c.damage, whole: speed(0), broken: speed(90) };
    }""")
    assert r["v"] < 9 and r["damage"] > 15, r
    assert r["broken"] < r["whole"] * 0.85, r
    page.evaluate("() => { newRally = null; R = { seed: 5, times: [], damage: 0 }; prepare(0); show('ajo'); S.car.damage = S.car.engine = 90; S.car.at.s = 1e9; const st = S.stage; S.safe = st.finish - 1; putOnRoad(st, S.car, st.finish - 3); S.car.vx = 10; }")
    page.evaluate("() => { S.going = true; S.hold = 0; for (let i = 0; i < 200 && mode === 'ajo'; i++) stepRun(); }")
    assert page.evaluate("mode") == "tulos"
    assert 25 < saved(page, "kesken")["damage"] <= 35
    assert "Huolto korjasi" in page.inner_text("#huolto")


def test_a8_back_on_the_road_costs_five_seconds_and_never_gains_distance(game):
    page = game()
    freeze(page)
    r = page.evaluate("""() => {
      prepare(0); show('ajo'); S.going = true; S.hold = 0; putOnRoad(S.stage, S.car, 100); stepRun();
      const p = S.stage.pts[200], before = timeNow(); S.car.x = p.x + Math.cos(p.h) * 15; S.car.z = p.z + Math.sin(p.h) * 15; S.car.at = S.stage.onRoad(S.car.x, S.car.z, 200);
      stepRun(); const far = S.car.at.s; back();
      return { far, s: S.car.at.s, lat: S.car.at.lat, v: S.car.vx, cost: timeNow() - before };
    }""")
    assert r["far"] > 350 and r["s"] < 104 and abs(r["lat"]) < 0.5 and r["v"] == 0, r
    assert 5 <= r["cost"] < 5.1, r


def test_a9_the_car_is_held_until_the_start_and_after_a_pause(game):
    page = game()
    freeze(page)
    r = page.evaluate("""() => {
      const real = hands; prepare(0); show('ajo'); hands = () => ({ steer: 0, gas: 1, brake: 0, hand: false });
      const s = S.car.at.s; for (let i = 0; i < 30; i++) run(0.1); const waiting = [S.car.at.s - s, S.steps];
      for (let i = 0; i < 30; i++) run(0.1); const gone = S.car.at.s - s, steps = S.steps;
      $('tauko').click(); const paused = mode; $('jatka').click(); run(0.1); run(0.1); const after = S.steps - steps; hands = real;
      return { waiting, gone, paused, mode, after };
    }""")
    assert r["waiting"] == [0, 0] and r["gone"] > 5, r
    assert r["paused"] == "tauko" and r["mode"] == "ajo" and r["after"] == 0, r


@pytest.mark.parametrize("n", range(STAGES))
def test_a10_the_codriver_tells_every_corner_in_order_before_it_comes(game, n):
    page = game()
    r = page.evaluate("""n => {
      const st = stageAt(n), c = makeCar(st), said = [], real = Kartturi.speak, late = [];
      const corners = st.corners.map(k => st.notes.some(q => q.s === k.from && q.dir === Math.sign(k.deg)));
      Kartturi.reset(); Kartturi.speak = text => { said.push(text); };
      for (let i = 0; c.at.s < st.finish && i < 120 * 200; i++) { stepCar(st, c, kuski(st, c, 0.55)); if (i % 4) continue; Kartturi.follow(st.notes, c.at.s, c.vx);
        st.notes.forEach((q, j) => { if (c.at.s >= q.s && Kartturi.said < j) late.push(j); }); }
      Kartturi.speak = real;
      return { corners, said, want: st.notes.map(q => q.say), late, sorted: st.notes.every((q, i) => !i || q.s >= st.notes[i - 1].s) };
    }""", n)
    assert len(r["corners"]) > 8 and all(r["corners"]) and r["sorted"]
    assert r["said"] == r["want"] and r["late"] == []


def test_a11_a_rally_adds_up_three_stages_and_the_next_one_starts_clean(game):
    page = game()
    freeze(page)
    page.evaluate("() => { begin = (n, rally) => { R = rally || null; prepare(n); show('lataus'); show('ajo'); }; }")
    page.set_default_timeout(6000)
    page.locator("#uusi").tap()
    times = []
    for n in range(STAGES):
        assert page.evaluate("[mode, S.n]") == ["ajo", n]
        if n == STAGES - 1:     # the nickname is asked for once, after the last stage: already answered here
            page.evaluate("localStorage.setItem('ai-pelit:_pelaaja:kysytty', 'true')")
        times.append(page.evaluate(FINISH)["t"])
        rows = page.evaluate("[...document.querySelectorAll('#tulostaulu li span')].map(e => e.textContent)")
        assert len(rows) == 9 and rows.count("Sinä") == 1
        if n == 1:
            assert saved(page, "kesken")["times"] == times
        page.locator("#seuraava").tap()
    r = page.evaluate("() => { const rows = table(R.seed, [0, 1, 2], R.total); return { mode, total: R.total, times: rows.map(q => q.t), place: placeOf(rows) }; }")
    assert r["mode"] == "loppu" and r["total"] == pytest.approx(sum(times), abs=0.011)
    assert r["times"] == sorted(r["times"]) and r["times"][r["place"] - 1] == r["total"]
    assert f"{r['place']}. sija" in page.inner_text("#loppunimi") or r["place"] == 1
    assert saved(page, "kesken") is None and saved(page, "parhaat")["ralli"]["t"] == r["total"]
    page.locator("#uusiralli").tap()
    assert page.evaluate("[mode, S.n, R.times.length, R.damage, S.car.damage, S.added, S.steps]") == ["ajo", 0, 0, 0, 0, 0, 0]


def test_a12_a_reload_goes_on_from_the_next_stage(game):
    page = game(store={"kesken": json.dumps({"seed": 7, "times": [130.5], "damage": 12})})
    assert "2. erikoiskoe: Korpivaara" in page.inner_text("#jatkaralli")
    page.locator("#jatkaralli").tap()
    page.wait_for_function("mode === 'ajo'", timeout=15000)
    assert page.evaluate("[S.n, R.times, S.car.damage]") == [1, [130.5], 12]
    page.reload()
    page.wait_for_function("mode === 'valikko'")
    assert page.is_visible("#jatkaralli")


def test_a13_turning_the_phone_keeps_the_run_and_everything_fits(game):
    page = game()
    drive(page, 0)
    page.evaluate("() => { S.stuck = 99; }")
    for w, h in SIZES + SIZES[:1]:
        turn(page, {"width": w, "height": h})
        page.wait_for_function("([w, h]) => V.w === w && V.h === h", arg=[w, h], timeout=5000)
        out = page.evaluate("""() => { $('palauta').hidden = false; const box = id => $(id).getBoundingClientRect(), b = ['kasijarru', 'palauta', 'tauko', 'kamera'].map(box), hit = (p, q) => p.left < q.right && q.left < p.right && p.top < q.bottom && q.top < p.bottom;
          return { out: [...b, box('nuotti'), box('kello')].filter(r => r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight).length, hit: hit(b[0], b[1]) || hit(b[1], b[2]) || hit(box('nuotti'), box('kello')) }; }""")
        assert out == {"out": 0, "hit": False}, (w, h)
        assert page.evaluate("mode") == "ajo"
    steps = page.evaluate("S.steps")
    assert steps > 0
    for screen in ["valikko", "tulos", "tauko"]:
        for w, h in SIZES:
            turn(page, {"width": w, "height": h})
            page.evaluate("m => { S.t = 130; show(m); }", screen)
            wide = page.evaluate("() => { const e = [...document.querySelectorAll('.ruutu')].find(q => !q.hidden); return [...e.querySelectorAll('button')].filter(b => b.offsetWidth).every(b => { b.scrollIntoView({ block: 'nearest' }); const r = b.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight; }); }")
            assert wide, (screen, w, h)


def test_a14_without_3d_the_game_says_so(game):
    page = game(script=NO_WEBGL)
    assert "3D-grafiikkaa" in page.inner_text("#vika")
    assert page.locator("#uusi").is_disabled()


def test_a14_no_network_no_voice_and_broken_saves(game):
    page = game(store={"parhaat": '{"sora":{"t":"x"},"yo":5,"ralli":[]}', "kesken": '{"seed":1,"times":[1,2,3,4]}', "aani": "{"}, block="**/api/**", script="Object.defineProperty(window, 'speechSynthesis', { value: undefined });")
    assert page.is_hidden("#jatkaralli") and page.inner_text("#patkat").count("ei ajettu") == 3
    drive(page, 2)
    page.wait_for_function("S.steps > 30")
    assert "m" in page.inner_text("#nuotti")


def test_hiding_the_page_pauses_and_lets_the_thumbs_go(game):
    page = game()
    drive(page, 0)
    touch(page, "touchStart", [90, 500])
    page.evaluate("() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }")
    assert page.evaluate("[mode, hold.ohjaus]") == ["tauko", None]


# ---- The view from behind the car (#1094) ----
def view(page):
    return page.evaluate("() => ({ behind, scene: V.behind, meter: !$('mittari').hidden, car: V.auto.root.visible, away: Math.hypot(V.camera.position.x - S.car.x, V.camera.position.z - S.car.z), text: $('nakyma').textContent })")


@pytest.mark.parametrize("choice", [None, "{", '"jotain"', "7"])
def test_b1_b10_the_first_view_is_the_drivers_and_v1_saves_are_kept(game, choice):
    store = {"parhaat": json.dumps({"sora": {"t": 130.5, "split": [40, 80]}}), "kesken": json.dumps({"seed": 7, "times": [130.5], "damage": 12})}
    if choice:
        store["kuvakulma"] = choice
    page = game(store=store)
    v = view(page)
    assert not v["behind"] and not v["scene"] and not v["meter"] and not v["car"] and v["away"] < 1, v
    assert "2.10,50" in page.inner_text("#patkat") and page.is_visible("#jatkaralli")


@pytest.mark.parametrize("size", [(360, 740), (740, 360)])
def test_b2_the_camera_button_changes_the_view_and_the_run_goes_on(game, size):
    page = game(size)
    drive(page, 0)
    w, h = size
    thumb = [w * 0.8, h * 0.5]
    touch(page, "touchStart", thumb)
    touch(page, "touchMove", [thumb[0], thumb[1] - 60])
    page.wait_for_function("hands().gas > 0.95 && S.car.vx > 2", timeout=8000)
    spot = page.evaluate("(() => { const r = $('kamera').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()")
    for behind in [True, False]:
        steps = page.evaluate("S.steps")
        up = [thumb[0], thumb[1] - 60]
        touch(page, "touchStart", up, spot)
        page.cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": [{"x": spot[0], "y": spot[1], "id": 1}]})
        # A second finger makes no click in Chromium's touch emulation, so the click itself is sent here.
        if page.evaluate("behind") != behind:
            page.evaluate("$('kamera').click()")
        page.wait_for_function("([b, n]) => V.behind === b && V.auto.root.visible === b && S.steps > n + 20", arg=[behind, steps], timeout=5000)
        assert page.evaluate("[mode, hands().gas > 0.95, S.added]") == ["ajo", True, 0]
        assert (view(page)["away"] > 4) == behind
    touch(page, "touchEnd")
    page.locator("#kamera").tap()
    page.wait_for_function("V.behind && V.auto.root.visible", timeout=5000)


def test_b3_the_choice_is_in_the_menu_and_the_pause_and_is_remembered(game):
    page = game()
    page.locator("#nakyma").tap()
    page.wait_for_function("V.auto.root.visible")
    assert "takaa" in page.inner_text("#nakyma") and saved(page, "kuvakulma") == "takaa"
    page.reload()
    page.wait_for_function("mode === 'valikko' && V.auto.root.visible")
    assert view(page)["behind"] and view(page)["away"] > 4
    drive(page, 2)
    page.locator("#tauko").tap()
    steps = page.evaluate("S.steps")
    page.locator("#nakyma2").tap()
    page.wait_for_function("!V.auto.root.visible")
    assert "sisältä" in page.inner_text("#nakyma2") and page.evaluate("[mode, S.steps]") == ["tauko", steps]
    assert view(page)["away"] < 1 and saved(page, "kuvakulma") == "sisalta"


@pytest.mark.parametrize("size", [(360, 640), (740, 360)])
@pytest.mark.parametrize("n", range(STAGES))
def test_b4_b9_the_whole_car_is_seen_from_behind_through_the_stage(game, n, size):
    """Every second frame's step of a whole stage, with a pull on the handbrake now and then. Only the drawing is left out."""
    page = game(size)
    freeze(page)
    r = page.evaluate("""n => {
      prepare(n); show('ajo'); setView(true); drawView(S.car, 0, hands(), {}); S.going = true; S.hold = 0; V.renderer.render = () => {};
      const st = S.stage, real = hands, p = new THREE.Vector3(), out = { frames: 0, cut: 0, low: 9, front: 0, turn: 0 }; let was = null;
      hands = () => { const k = kuski(st, S.car, 0.55); return S.car.at.s % 400 < 12 && S.car.vx > 9 ? { ...k, steer: 1, hand: true } : k; };
      for (let i = 0; i < 120 * 240 && mode === 'ajo'; i++) {
        stepRun(); if (i % 2 || mode !== 'ajo') continue;
        drawView(S.car, 1 / 60, hands(), {}); V.camera.updateMatrixWorld(); V.auto.root.updateMatrixWorld(true); out.frames++;
        for (const x of [-0.9, 0.9]) for (const y of [0, 1.5]) for (const z of [-2.1, 2.1]) { p.set(x, y, z).applyMatrix4(V.auto.root.matrixWorld).project(V.camera); if (Math.abs(p.x) > 1 || Math.abs(p.y) > 1) out.cut++; }
        const q = V.camera.position; out.low = Math.min(out.low, q.y - st.ground(q.x, q.z).y);
        if (Math.cos(V.tail.h - S.car.h) < 0.3) out.front++;
        const h = V.camera.rotation.y; if (was !== null && !S.added) out.turn = Math.max(out.turn, Math.abs(wrap(h - was)) * 60); was = h;
      }
      hands = real; return { ...out, mode, t: S.t, added: S.added };
    }""", n)
    assert r["mode"] == "tulos" and r["frames"] > 4000, r
    assert r["cut"] == 0 and r["front"] == 0 and r["low"] > 0.6, r
    assert r["turn"] < 2.3, r     # radians a second: no jerks


@pytest.mark.parametrize("n", range(STAGES))
def test_b9_the_view_does_not_change_the_time(game, n):
    page = game()
    freeze(page)
    times = [page.evaluate("([n, b]) => { setView(b); prepare(n); mode = 'x'; show('ajo'); }", [n, b]) or page.evaluate(FINISH)["t"] for b in (False, True)]
    assert times[0] == times[1]


def test_b5_a_tree_in_the_way_is_hidden_and_comes_back(game):
    page = game()
    freeze(page)
    r = page.evaluate("""() => {
      prepare(0); show('ajo'); setView(true); const st = S.stage, c = S.car, out = [], m = new THREE.Matrix4();
      const size = t => { const w = V.stands.get(t); w.mesh.getMatrixAt(w.i, m); return Math.hypot(m.elements[0], m.elements[1], m.elements[2]); };
      for (const type of [0, 1, 2]) {
        const t = st.solids.find(q => q.type === type && q.i > 60), p = st.pts[t.i], full = size(t);
        putOnRoad(st, c, p.s); c.x = t.x + Math.sin(c.h) * 3.5; c.z = t.z - Math.cos(c.h) * 3.5; V.eyeY = null; drawView(c, 0, hands(), {}); const hidden = size(t);
        setView(false); drawView(c, 0, hands(), {}); const inside = size(t);
        setView(true); drawView(c, 0, hands(), {}); const again = size(t);
        putOnRoad(st, c, 40); V.eyeY = null; drawView(c, 0, hands(), {}); out.push([full, hidden, inside, again, size(t), V.gone.size]);
      }
      return out; }""")
    for full, hidden, inside, again, after, gone in r:
        assert full > 5 and hidden == 0 and again == 0 and inside == pytest.approx(full) and after == pytest.approx(full), r


def test_b6_b7_wheels_brake_lights_and_the_numbers_on_the_screen(game):
    page = game()
    freeze(page)
    r = page.evaluate("""() => {
      prepare(0); show('ajo'); setView(true); S.going = true; S.hold = 0; const c = S.car, out = {};
      const go = (o, v) => { putOnRoad(S.stage, c, 40); c.vx = v; const q = { steer: 0, gas: 0, brake: 0, hand: false, ...o }; for (let i = 0; i < 20; i++) stepCar(S.stage, c, q); hud(0.01); drawView(c, 1 / 60, q, {}); return [V.auto.wheels[0].post.rotation.y, V.auto.wheels[2].post.rotation.y, V.auto.lamp.color.r, $('mittari').textContent]; };
      out.left = go({ steer: -1 }, 12); out.right = go({ steer: 1 }, 12); out.brake = go({ brake: 1 }, 20); out.still = go({}, 0);
      c.damage = 60; out.hurt = go({}, 20); setView(false); out.hidden = $('mittari').hidden; return out; }""")
    assert r["left"][0] > 0.02 and r["right"][0] < -0.02 and r["left"][1] == r["right"][1] == 0, r
    assert r["brake"][2] > r["left"][2] * 2, r
    assert r["still"][3].startswith("0km/h") and "1. vaihde" in r["still"][3] and "VIKA" not in r["still"][3], r
    assert "VIKA" in r["hurt"][3] and r["hidden"], r


def test_b8_the_numbers_never_meet_a_note_or_a_button(game):
    page = game()
    freeze(page)
    for w, h in SIZES:
        turn(page, {"width": w, "height": h})
        r = page.evaluate("""() => {
          setView(true); const bad = [], hit = (p, q) => p.left < q.right && q.left < p.right && p.top < q.bottom && q.top < p.bottom; let seen = 0;
          for (let n = 0; n < 3; n++) { if (!S || S.n !== n) prepare(n); mode = 'x'; show('ajo'); S.going = true; S.hold = 0; S.added = 600; S.car.damage = 90;
            for (const q of S.stage.notes) { S.car.at = S.stage.onRoad(...(p => [p.x, p.z])(S.stage.pts[Math.max(6, Math.floor(q.s / STEP) - 20)]), Math.max(6, Math.floor(q.s / STEP) - 20)); S.car.vx = 55; S.car.gear = 6; Kartturi.shown = ''; hud(0.01); $('palauta').hidden = false; seen++;
              const b = Object.fromEntries(['mittari', 'nuotti', 'nuotti2', 'kello', 'kamera', 'tauko', 'janalla', 'polkimet', 'kasijarru', 'palauta'].map(id => [id, $(id).getBoundingClientRect()])), ids = Object.keys(b);
              for (const i of ids) { if (b[i].left < 0 || b[i].right > innerWidth || b[i].bottom > innerHeight) bad.push(i); for (const j of ids) if (i < j && hit(b[i], b[j])) bad.push(i + '+' + j); } } }
          return { seen, bad: [...new Set(bad)] }; }""")
        assert r["seen"] > 60 and r["bad"] == [], (w, h, r)


def test_a_slow_phone_drops_the_shadows_at_once_and_the_car_keeps_a_patch_under_it(game):
    page = game()
    freeze(page)
    r = page.evaluate("""() => { prepare(0); show('ajo'); setView(true); const out = [], look = () => { drawView(S.car, 0, hands(), {}); return [V.slow, V.sun.castShadow, V.auto.blob.visible]; };
      const pace = dt => { V.slow = 0; V.sun.castShadow = true; V.frames = []; let t = 0; for (let i = 0; i < 90 && !V.slow; i++) { tune(dt); t += dt; } return [...look(), t < 2.1]; };
      return [pace(1 / 60), pace(1 / 34), pace(1 / 22)]; }""")
    assert r == [[0, True, False, True], [1, True, False, True], [3, False, True, True]], r


@pytest.mark.parametrize("inset", [0, 47])
def test_b8_the_message_never_meets_the_numbers_or_the_notes(game, inset):
    """The message's own text is measured: its element is as wide as the screen. 47 px is a phone's notch."""
    page = game()
    freeze(page)
    for w, h in SIZES:
        turn(page, {"width": w, "height": h})
        r = page.evaluate("""top => {
          document.documentElement.style.setProperty('--t', (innerHeight > innerWidth ? top : 0) + 'px');
          setView(true); prepare(0); mode = 'x'; show('ajo'); S.going = true; S.hold = 0; S.car.damage = 90; const bad = [], seen = [];
          const look = name => { S.car.vx = 55; S.car.gear = 6; Kartturi.shown = ''; hud(0.01); const words = document.createTreeWalker($('viesti'), NodeFilter.SHOW_TEXT), rects = []; while (words.nextNode()) { const q = document.createRange(); q.selectNodeContents(words.currentNode); rects.push(...q.getClientRects()); } seen.push($('viesti').textContent);
            for (const id of ['mittari', 'nuotti', 'nuotti2', 'kello', 'kamera', 'tauko']) { const b = $(id).getBoundingClientRect(); for (const m of rects) if (m.left < b.right && b.left < m.right && m.top < b.bottom && b.top < m.bottom) bad.push(name + '+' + id); } };
          S.added = 88; split(); look('split'); back(); look('back'); return { bad: [...new Set(bad)], seen }; }""", inset)
        assert "Väliaika" in r["seen"][0] and "Takaisin tielle" in r["seen"][1], r
        assert r["bad"] == [], (w, h, r)
