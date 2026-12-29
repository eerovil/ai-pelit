"""Kanttori v1 (#1089): a cantor's week in a small church: the choir, a funeral, a wedding and the Sunday service.

The rules (rules.js is plain functions) are tested in the page on jobs of their own, the rest with real touches.
A1 to A10 are the acceptance cases on #1089."""
import json
import os
import re
import shutil

import pytest

from conftest import ROOT, turn

pytestmark = pytest.mark.alone
URL = "games/kanttori/v1/"
KEY = "ai-pelit:kanttori:"
SHOTS = os.environ.get("SHOTS")
SIZES = [(360, 740), (360, 640), (740, 360)]
# A player for the hymns: o.tempo in right beats, o.breath waits at a line's end, o.vol a fixed loudness. Returns the job.
BOT = """
const hymn1 = (week, day, o) => { const g = newJob(week, day, 3); g.bad = []; g.dead = 0; let next = 1, up = 0;
  while (!g.over && g.t < 240 && g.dead < 3) { g.vol = o.vol === undefined ? wanted(g) : o.vol;
    if (g.t >= next) { press(g); const end = g.phase === 'loppu', iv = g.beat * o.tempo; up = g.t + (end ? (o.breath ? 1 : 0.3) * g.beat : iv * 0.6); next = g.t + (end && o.breath ? 1.75 * g.beat : iv); }
    if (up && g.t >= up) { lift(g); up = 0; }
    stepJob(g, 1 / 60); for (const [f, a] of g.fx.splice(0)) { if (f === 'moite') g.bad.push(a); if (f === 'sammui') g.dead++; } }
  return { stars: g.over ? g.over.stars : 0, share: g.over ? g.over.share : 0, dead: g.dead, bad: [...new Set(g.bad)], t: g.t }; };
const march1 = (week, seed, when) => { const g = newJob(week, 2, seed); let n = 0; while (!g.over && g.t < 200) { if (g.t >= n) { press(g); n = g.t + g.beat; } if (!g.armed && g.phase !== 'alku' && when(g)) arm(g); stepJob(g, 1 / 60); g.fx = []; } return g.over; };
const choir1 = (week, react) => { const g = newJob(week, 0, 7); press(g); let busy = 0; while (!g.over) { stepJob(g, 1 / 60); g.fx = []; if (g.t > busy) { const s = g.singers.find(s => s.off && g.t - s.since > react); if (s) { grab(g, s.i); for (let i = 0; i < 300 && s.off; i++) tune(g, -Math.sign(s.off) * 2); release(g); busy = g.t + 1; } } } return g.over; };
"""


@pytest.fixture
def open_game(site, context):
    if not (site.games / "kanttori").exists():
        shutil.copytree(ROOT / "games" / "kanttori", site.games / "kanttori")
        site.build()

    def start(size=(360, 740), **saves):
        page = context.new_page()
        page.set_viewport_size({"width": size[0], "height": size[1]})
        page.add_init_script("Element.prototype.requestFullscreen = () => Promise.resolve()")
        page.errors = []
        page.on("pageerror", lambda e: page.errors.append(str(e)))
        page.goto(site.url)
        page.evaluate("s => { for (const k in s) localStorage.setItem(k, s[k]); }", {KEY + k: json.dumps(v) for k, v in saves.items()})
        page.goto(site.url + URL)
        page.wait_for_function("window.G3D && G3D.ready")
        return page
    return start


def rules(page, body):
    out = page.evaluate("() => { window.HOLD = 1; " + BOT + body + "}")
    assert page.errors == []
    return out


class Finger:
    """A real touch, through the browser: it lands on whatever is under it."""
    def __init__(self, page):
        self.cdp = page.context.new_cdp_session(page)

    def send(self, kind, *at):
        self.cdp.send("Input.dispatchTouchEvent", {"type": kind, "touchPoints": [{"x": at[0], "y": at[1]}] if at else []})

    def tap(self, x, y):
        self.send("touchStart", x, y)
        self.send("touchEnd")

    def drag(self, a, b, steps=8):
        self.send("touchStart", *a)
        for i in range(1, steps + 1):
            self.send("touchMove", a[0] + (b[0] - a[0]) * i / steps, a[1] + (b[1] - a[1]) * i / steps)
        self.send("touchEnd")


def test_leading_a_hymn_well_wins_and_each_mistake_is_named(open_game):
    """A1, A2, A3, A4, A7, A8: the right tempo with breaths fills the church; every lazy or wild way does worse."""
    page = open_game()
    out = rules(page, """const o = {}; for (const [k, d, p] of [['good', 3, { tempo: 1, breath: 1 }], ['sad', 1, { tempo: 1, breath: 1 }], ['mash', 3, { tempo: 0.35 }], ['fast', 3, { tempo: 0.6, breath: 1 }], ['slow', 3, { tempo: 1.7, breath: 1 }],
      ['breathless', 3, { tempo: 1 }], ['loud', 1, { tempo: 1, breath: 1, vol: 1 }], ['faint', 3, { tempo: 1, breath: 1, vol: 0 }], ['fastSad', 1, { tempo: 0.6, breath: 1 }]]) o[k] = hymn1(0, d, p); return o;""")
    assert out["good"]["stars"] == 3 and out["good"]["dead"] == 0
    assert out["sad"]["stars"] == 3
    for k, why in (("mash", "nopea"), ("fast", "nopea"), ("slow", "hidas"), ("breathless", "hengitys"), ("loud", "kovaa"), ("faint", "hiljaa"), ("fastSad", "nopea")):
        assert out[k]["stars"] < 3 and why in out[k]["bad"], (k, out[k])
        assert out[k]["share"] < out["good"]["share"]


def test_every_week_can_be_won(open_game):
    page = open_game()
    out = rules(page, "return HARD.map((_, w) => [hymn1(w, 1, { tempo: 1, breath: 1 }).stars, hymn1(w, 3, { tempo: 1, breath: 1 }).stars, choir1(w, 1.5).stars, choir1(w, 1e9).stars]);")
    assert len(out) == 6
    for week in out:
        assert week[:3] == [3, 3, 3] and week[3] == 1, out


def test_a_hymn_left_alone_dies_and_one_tap_starts_the_verse_again(open_game):
    """A3."""
    page = open_game()
    out = rules(page, """const g = newJob(0, 3, 1); for (let i = 0; i < 4; i++) { press(g); for (let t = 0; t < g.beat; t += 1 / 60) stepJob(g, 1 / 60); }
      for (let t = 0; t < 12 && g.phase !== 'sammui'; t += 1 / 60) stepJob(g, 1 / 60); const dead = [g.phase, g.k]; press(g); return { dead, after: [g.phase, g.k, g.verse], voice: g.voice };""")
    assert out["dead"][0] == "sammui"
    assert out["after"] == ["soi", 1, 0] and out["voice"] > 0.7


def test_a_shaky_finger_does_not_play_two_beats_and_taps_after_the_end_do_nothing(open_game):
    page = open_game()
    out = rules(page, """const g = newJob(0, 3, 1); press(g); stepJob(g, 0.05); press(g); const k = g.k; let n = 0;
      while (!g.over && n++ < 20000) { if (g.t - g.tapT > g.beat * (g.phase === 'loppu' ? 1.7 : 1)) { press(g); lift(g); } stepJob(g, 1 / 60); } const heard = g.heard.length; press(g); lift(g); stepJob(g, 0.1);
      return { k, all: heard === g.presses.length * g.want.length, still: g.heard.length === heard, stars: g.over.stars };""")
    assert out["k"] == 1 and out["all"] and out["still"] and out["stars"] == 2, "never louder in the last verse"


def test_the_people_come_after_the_organ_and_never_before(open_game):
    page = open_game()
    out = rules(page, """const g = newJob(2, 3, 1); let bad = 0, sung = 0, played = 0, big = 0; for (let i = 0; i < 40; i++) { if (g.phase === 'loppu') lift(g); press(g);
      for (let t = 0; t < g.beat * (g.phase === 'loppu' ? 1.7 : 1); t += 1 / 60) { stepJob(g, 1 / 60); if (g.phase === 'loppu') lift(g); for (const [f] of g.fx.splice(0)) { if (f === 'urut') played++; if (f === 'veisuu') { sung++; if (sung > played) bad++; } } big = Math.max(big, g.lag); } } return { bad, sung, played, big };""")
    assert out["sung"] > 30 and out["bad"] == 0
    assert out["big"] > 0.3, "the people drag"


def test_the_march_must_end_as_the_couple_arrive(open_game):
    """A6: too early, just right, too late; both ends are told."""
    page = open_game()
    out = rules(page, """const smart = g => (AISLE - g.x) / g.pace < (tapsToEnd(g) + 2) * g.beat + 2.3, r = { right: [], early: [], never: [] };
      for (let s = 1; s < 7; s++) { r.right.push(march1(0, s, smart)); r.early.push(march1(0, s, g => g.x > AISLE * 0.4)); r.never.push(march1(0, s, () => false)); } return r;""")
    assert [o["stars"] for o in out["right"]] == [3] * 6
    assert all(o["stars"] == 1 and o["off"] < -5 for o in out["early"])
    assert all(o["stars"] == 1 and o["off"] > 5 for o in out["never"])


def test_choir_pull_the_right_voice(open_game):
    """A5: the off-key singer is fixed, a good one is only spoilt by pulling, and a mere touch changes nothing."""
    page = open_game()
    out = rules(page, """const g = newJob(0, 0, 7); press(g); while (!g.singers.some(s => s.off)) stepJob(g, 1 / 60); const s = g.singers.find(s => s.off), o = g.singers.find(s => !s.off), was = s.off;
      grab(g, o.i); tune(g, 10); release(g); const touched = o.off; grab(g, o.i); tune(g, 60); release(g); const spoilt = o.off, still = s.off === was;
      grab(g, s.i); tune(g, was > 0 ? -200 : 200); tune(g, 50); release(g); return { touched, spoilt, still, fixed: s.off };""")
    assert out["touched"] == 0 and out["spoilt"] > 20 and out["still"] and out["fixed"] == 0


def test_hymn_tunes(open_game):
    """Every beat has four voices, a line starts with a sounding note, and the tunes begin as in their sources."""
    page = open_game()
    out = rules(page, """return Object.fromEntries(Object.entries(HYMNS).map(([k, T]) => [k, { lines: T.lines.length, bad: T.lines.filter(L => !L.beats.length || L.beats[0][0].some((n, i) => i && n <= 0) || L.beats.flat().some(s => s.length !== 5 || s.slice(1).some(n => Math.abs(n) < 36 || Math.abs(n) > 81))).length,
      tune: T.lines[0].beats.flat().map(s => s[1]).filter(n => n > 0) }]));""")
    assert set(out) == {"linnamme", "kaunis", "enkeli", "suvi"}
    assert all(h["bad"] == 0 for h in out.values())
    assert out["linnamme"]["tune"] == [72, 72, 72, 67, 69, 71, 72, 71, 69, 67]
    assert out["kaunis"]["tune"] == [65, 65, 65, 67, 64, 65]
    assert out["enkeli"]["tune"] == [72, 71, 69, 71, 69, 67, 69, 71, 72]
    assert out["suvi"]["tune"] == [64, 64, 62, 60, 59, 60, 60]


@pytest.mark.parametrize("size", SIZES)
def test_a_service_by_touch_from_menu_to_menu(open_game, size):
    """A1, A9, A10: menu, taps on the beat, the slider, the end screen, the star saved over a reload."""
    page = open_game(size, tahdet={"0": 1, "1": 1, "2": 1})
    f = Finger(page)
    w, h = size
    page.click("#aloita")
    page.wait_for_function("mode === 'play' && game.kind === 'jumalanpalvelus'")
    page.evaluate("window.HOLD = 1")
    f.tap(w * 0.7, h * 0.7)
    assert page.evaluate("[game.phase, game.k]") == ["soi", 1]
    s = page.evaluate("slider()")
    f.drag((s["x"] + 20, s["y"] + s["h"] / 2), (s["x"] + 20, s["y"] + 4))
    assert page.evaluate("game.vol") > 0.9 and page.evaluate("game.k") == 1, "the slider is no beat"
    # The rest of the hymn in the game's own time, by the same calls as the finger's; the last beat by touch.
    page.evaluate("""() => { const until = game.presses.length - 1; let n = 0; while (!(game.verse === game.want.length - 1 && game.k === until) && n++ < 40000) { game.vol = wanted(game);
      if (game.t - game.tapT >= game.beat * (game.phase === 'loppu' ? 1.7 : 1)) { press(game); lift(game); } stepJob(game, 1 / 60); events(); } for (let t = 0; t < game.beat; t += 1 / 60) stepJob(game, 1 / 60); events(); }""")
    page.wait_for_timeout(300)
    if SHOTS:
        page.screenshot(path=f"{SHOTS}/kanttori-virsi-{w}x{h}.png")
    f.tap(w * 0.7, h * 0.7)
    page.evaluate("() => { delete window.HOLD; }")
    page.wait_for_function("mode === 'end'", timeout=15000)
    assert page.evaluate("starsOf(0, 3)") == 3
    for sel in ("#seuraava", "#uudelleen", "#valikko"):
        box = page.locator(sel).bounding_box()
        assert box["x"] >= 0 and box["y"] >= 0 and box["x"] + box["width"] <= w and box["y"] + box["height"] <= h
    page.click("#seuraava")
    page.wait_for_function("mode === 'play' && game.week === 1 && game.kind === 'kuoro'")
    page.reload()
    page.wait_for_function("window.G3D && G3D.ready && mode === 'menu'")
    assert page.evaluate("[starsOf(0, 3), at_]") == [3, 4]
    for box in page.evaluate("[...document.querySelectorAll('#menu button:not([hidden])')].map(b => { const r = b.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; })"):
        assert box[0] >= 0 and box[1] >= 0 and box[2] <= w and box[3] <= h
    assert page.errors == []


def test_turning_and_a_pause_keep_the_round(open_game):
    """A9: turned mid-hymn, and a pause is not a slow beat."""
    page = open_game(tahdet={"0": 1, "1": 1, "2": 1})
    page.click("#aloita")
    page.evaluate("() => { window.HOLD = 1; for (let i = 0; i < 5; i++) { press(game); for (let t = 0; t < game.beat; t += 1 / 60) stepJob(game, 1 / 60); } events(); }")
    before = page.evaluate("[game.k, game.verse, game.heard.length]")
    turn(page, {"width": 740, "height": 360})
    page.wait_for_function("LAND === true")
    assert page.evaluate("[game.k, game.verse, game.heard.length]") == before
    page.click("#tauko")
    page.wait_for_timeout(300)
    page.click("#jatka")
    voice = page.evaluate("game.voice")
    page.evaluate("() => { press(game); events(); }")
    assert page.evaluate("[game.k, mode]") == [before[0] + 1, "play"]
    assert page.evaluate("game.voice") >= voice
    assert page.errors == []


def test_a_pause_does_not_move_the_end_of_the_march(open_game):
    """A6, A9: a march ended early stays early over a pause, and a silent march is told as the reason."""
    page = open_game(tahdet={"0": 1, "1": 1})
    page.click("#aloita")
    early = page.evaluate("""() => { window.HOLD = 1; press(game); arm(game); let n = game.t + game.beat;
      while (game.endT === null) { if (game.t >= n) { press(game); n = game.t + game.beat; } stepJob(game, 1 / 60); }
      for (let t = 0; t < 6; t += 1 / 60) stepJob(game, 1 / 60); events(); return [game.kind, game.endT, game.arriveT, game.over]; }""")
    assert early[0] == "haat" and early[1] > 0 and early[2] is None and not early[3], early
    page.click("#tauko")
    page.click("#jatka")
    assert page.evaluate("game.endT") == early[1]
    page.evaluate("() => { while (!game.over) stepJob(game, 1 / 60); events(); }")
    assert page.evaluate("game.over.stars") == 1
    page.wait_for_function("document.getElementById('endNote').textContent.includes('liian aikaisin')")
    # Late by 1.2 s and silent for 1.9 s: the silence cost the star, so the end screen names it.
    page.evaluate("() => { game.over = { stars: 2, off: 1.2, gap: 1.9 }; over(); }")
    assert page.text_content("#endNote") == "Marssi oli välillä hiljaa 1,9 s."
    page.evaluate("() => { game.over = { stars: 2, off: 2.5, gap: 0.4 }; over(); }")
    assert page.text_content("#endNote") == "Pari odotti alttarilla 2,5 s."
    assert page.errors == []


def test_the_slider_keeps_off_a_notch(open_game):
    """Held sideways with the notch on the left, the slider moves in by its width and still answers the finger."""
    page = open_game((740, 360), tahdet={"0": 1, "1": 1, "2": 1})
    f = Finger(page)
    f.cdp.send("Emulation.setSafeAreaInsetsOverride", {"insets": {"left": 47, "right": 47}})
    page.click("#aloita")
    page.wait_for_function("SAFE().l === 47 && SAFE().r === 47")
    s = page.evaluate("slider()")
    assert s["x"] == 61
    if SHOTS:
        page.wait_for_timeout(900)
        page.screenshot(path=f"{SHOTS}/kanttori-lovi.png")
    f.tap(s["x"] + s["w"] / 2, s["y"] + s["h"] * 0.1)
    assert abs(page.evaluate("game.vol") - 0.9) < 0.02
    assert page.errors == []


@pytest.mark.parametrize("size", [(360, 740), (740, 360)])
def test_a_singer_is_tuned_by_a_finger(open_game, size):
    page = open_game(size)
    page.click("#aloita")
    f = Finger(page)
    f.tap(size[0] * 0.5, size[1] * 0.75)
    page.evaluate("() => { window.HOLD = 1; while (!game.singers.some(s => s.off)) stepJob(game, 1 / 60); events(); }")
    page.wait_for_function("G3D.heads.length === 8")
    page.wait_for_timeout(900)   # the view has glided to its place
    n, x, y, off = page.evaluate("(() => { const s = game.singers.find(s => s.off), h = G3D.heads[s.i]; return [s.i, h[0] * W, h[1] * H + 8, s.off]; })()")
    if SHOTS:
        page.screenshot(path=f"{SHOTS}/kanttori-kuoro-{size[0]}x{size[1]}.png")
    # Eero, on the draft: in tune, the note's round head is on the line, not the middle of the whole sign.
    rows = """([n, off]) => { const s = game.singers[n], was = [s.off, s.snap]; game.hold = n; s.off = off; s.snap = !off; cx.setTransform(DPR, 0, 0, DPR, 0, 0);
      cx.clearRect(0, 0, W, H); overChoir(game); const [u, v] = G3D.heads[n], line = v * H - (LAND ? 34 : 44), out = [];
      for (let d = -30; d <= 26; d++) { const p = cx.getImageData(Math.round((u * W - 3) * DPR), Math.round((line + d) * DPR), 1, 1).data; const [r, g, b] = p;
        if (off ? r > 200 && b < 160 : g > 210 && r < 215) out.push(d); }
      [s.off, s.snap] = was; game.hold = null; return out; }"""
    on = page.evaluate(rows, [n, 0])
    assert len(on) >= 5 and abs(on[0] + on[-1]) <= 3, on
    above, below = page.evaluate(rows, [n, -160]), page.evaluate(rows, [n, 160])
    assert above and below and min(above) > 0 and max(below) < 0 or min(below) > 0 and max(above) < 0, (above, below)
    f.drag((x, y), (x, y + off / 0.9 * 1.1))
    assert page.evaluate("n => game.singers[n].off", n) == 0
    assert page.evaluate("[game.fixed, game.hold]") == [1, None]
    assert page.errors == []


@pytest.mark.parametrize("size", [(360, 740), (740, 360)])
def test_the_ending_is_ordered_with_its_button(open_game, size):
    page = open_game(size, tahdet={"0": 1, "1": 1})
    page.click("#aloita")
    f = Finger(page)
    f.tap(size[0] * 0.8, size[1] * 0.7)
    page.click("#paatos")
    assert page.evaluate("[game.armed, game.k]") == [True, 1]
    page.click("#paatos")
    assert page.evaluate("game.armed") is False
    page.wait_for_timeout(400)
    if SHOTS:
        page.screenshot(path=f"{SHOTS}/kanttori-haat-{size[0]}x{size[1]}.png")
    assert page.errors == []


def test_days_open_in_order_and_broken_saves_do_no_harm(open_game):
    page = open_game(tahdet={"0": 2, "1": "x", "7": 99}, osattu=[1])
    assert page.evaluate("[...document.querySelectorAll('#paivat button')].map(b => b.disabled)") == [False, False, True, True]
    assert page.evaluate("[at_, starsOf(0, 0), starsOf(0, 1), starsOf(1, 3)]") == [1, 2, 0, 3]
    assert page.errors == []


def test_soft_sounds_and_no_network(open_game):
    """No crowd noise (#337), and nothing from outside the site."""
    folder = ROOT / "games/kanttori/v1"
    source = " ".join((folder / n).read_text(encoding="utf-8") for n in ("hymns.js", "rules.js", "sound.js", "draw3d.js", "ui.js", "index.html", "style.css"))
    assert "http" not in source
    assert set(re.search(r"AiPelitAanet\.load\(\[(.*?)\]", source).group(1).replace("'", "").split(", ")) <= {"valinta", "onnistui", "voitto", "naksu", "askel", "virhe"}
