"""Mäyräpappa kalassa v1 (#1178): a pond seen from the side, as in the old browser game Muumipappa kalassa.

Eero asked for a game like that one, and for the same mechanics. What its 2001 version does is pinned here: the line is
loose unless the reel is held, letting the reel go in mid-swing casts, a fish bites when its mouth meets the lure, one
long pull loses it, 5 perch, 2 pike and 1 catfish at 0.5, 1.5 and 4 kg, the clock from nine to noon from the first
touch, and the wife tells the kilos, rounded up, and the dish. B1... are the cases of "Acceptance v2" on the issue."""

import pytest

from conftest import ROOT, turn

URL = "games/mayrapappa/v1/"
KEY = "ai-pelit:mayrapappa:"
# The game's clock stands still, and run(seconds) moves it through the game's own steps and events.
STILL = """requestAnimationFrame = () => 0; window.sent = []; AiPelitScores.submit = s => { sent.push(s); };
  window.seen = []; window.run = (s, each) => { for (let i = 0; i < Math.round(s * 120); i++) { each?.(); step(1 / 120);
    for (const e of events.splice(0)) { seen.push(e.type); HAPPENED[e.type](e); } } }; 0"""
# A fish on the hook in the middle of the pond, and no others to disturb.
ON_HOOK = """kind => { resetLure(); fish = []; started = true; lure.x = view.edge * 0.5; lure.y = view.sy + depth() * 0.5; lure.wet = true;
  lure.len = reach(); hook(kind); events.length = 0; seen.length = 0; }"""
CAREFUL = "() => setReel(!lure.wet || strain < 3.5 && (reeling || Math.random() < 0.02))"


def open_game(site, context, saves=None, size=None, start=True):
    site.build(ROOT / "games")
    page = context.new_page()
    page.errors = []
    page.on("pageerror", lambda e: page.errors.append(str(e)))
    if size:
        page.set_viewport_size(size)
    if saves:
        page.goto(site.url + URL)
        for k, v in saves.items():
            page.evaluate("([k, v]) => localStorage.setItem(k, v)", [KEY + k, v])
    page.goto(site.url + URL)
    page.evaluate(STILL)
    page.wait_for_timeout(50)
    if start:
        page.click("#aloita")
        page.evaluate("fish = []")
    return page


def swing(page, seconds):
    """The reel held, a real drag back and forward in `seconds` of the game's time, and the reel let go. Returns where it lands."""
    page.evaluate("resetLure(); rod.a = rod.aim = 0.9; rod.w = rod.peak = 0; hold('k')")
    page.mouse.move(150, 500)
    page.mouse.down()
    page.mouse.move(290, 500, steps=4)
    page.evaluate("run(0.6)")
    for i in range(1, 7):
        page.mouse.move(290 - 33 * i, 500 - 6 * i)
        page.evaluate("s => run(s)", seconds / 6)
    page.evaluate("unhold('k')")
    page.mouse.up()
    page.evaluate("for (let i = 0; i < 300 && !lure.wet; i++) run(1 / 120)")
    return page.evaluate("lure.wet && lure.x")


def test_letting_the_reel_go_in_mid_swing_casts_and_a_harder_swing_flies_further(site, context):   # B1
    page = open_game(site, context, size={"width": 360, "height": 740})
    slow, quick, full = swing(page, 1.1), swing(page, 0.4), swing(page, 0.1)
    edge = page.evaluate("view.edge")
    assert edge > slow > quick + 15 > full + 30
    assert full < edge * 0.3, "a full swing nearly reaches the far side"
    assert page.errors == []


def test_letting_the_rod_go_does_not_cast(site, context):   # B1
    page = open_game(site, context, size={"width": 360, "height": 740})
    page.evaluate("hold('k')")
    page.mouse.move(290, 500)
    page.mouse.down()
    page.mouse.move(90, 460, steps=5)
    page.evaluate("run(0.1)")
    page.mouse.up()
    page.evaluate("run(1)")
    assert not page.evaluate("lure.wet") and page.evaluate("lure.len") == 26
    assert "cast" not in page.evaluate("seen")


def test_the_line_is_loose_whenever_the_reel_is_not_held(site, context):   # B2
    page = open_game(site, context, size={"width": 360, "height": 740})
    page.evaluate("run(1)")
    assert page.evaluate("[lure.wet, T, lure.len]") == [False, 0, 26], "locked, and the clock stands, before the first touch"
    page.mouse.click(150, 500)
    page.evaluate("run(1.5)")
    y, line = page.evaluate("[lure.y, lure.len]")
    assert page.evaluate("lure.wet && T") == pytest.approx(1.5)
    page.evaluate("run(1)")
    assert page.evaluate("lure.y") > y + 30 and page.evaluate("lure.len") > line + 30, "it sinks and the line runs out"
    page.locator("#kela").dispatch_event("pointerdown", {"pointerId": 5})
    line = page.evaluate("lure.len")
    page.evaluate("run(0.5)")
    assert page.evaluate("lure.len") < line - 40
    page.locator("#kela").dispatch_event("pointerup", {"pointerId": 5})
    line = page.evaluate("lure.len")
    page.evaluate("run(1)")
    assert page.evaluate("lure.len") > line


@pytest.mark.parametrize("reel", [False, True])
def test_a_fish_bites_when_its_mouth_meets_the_lure_and_not_before(site, context, reel):   # B3
    page = open_game(site, context)
    got = page.evaluate("""reel => { resetLure(); started = true; lure.x = 120; lure.y = view.sy + 90; lure.wet = true; lure.len = reach(); reeling = reel;
      const f = { ...newFish('ahven'), x: 60, y: lure.y, to: { x: 300, y: lure.y } }; fish = [f]; let gap = 0;
      for (let i = 0; i < 600 && !hooked; i++) { gap = lure.x - f.x - 12; stepFish(f, 1 / 120); } return [hooked?.kind, gap]; }""", reel)
    assert got == ["ahven", pytest.approx(10, abs=0.5)]


def test_fish_do_not_follow_the_lure_and_one_hangs_at_a_time(site, context):   # B3
    page = open_game(site, context)
    got = page.evaluate("""() => { resetLure(); started = true; lure.x = 120; lure.y = view.sy + 90; lure.wet = true; lure.len = reach(); lure.speed = 60;
      const f = { ...newFish('ahven'), x: 100, y: lure.y + 30, to: { x: 20, y: lure.y + 30 } }; fish = [f];
      for (let i = 0; i < 60; i++) stepFish(f, 1 / 120); const away = f.x < 90;
      hook('hauki'); Object.assign(f, { x: lure.x - 14, y: lure.y, to: { x: 300, y: lure.y } }); stepFish(f, 1 / 120); return [away, hooked.kind, fish.length]; }""")
    assert got == [True, "hauki", 1]


def test_one_long_pull_loses_a_catfish_and_says_why(site, context):   # B4
    page = open_game(site, context)
    page.evaluate(ON_HOOK, "monni")
    page.evaluate("hold('k'); run(4.9)")
    assert "lost" not in page.evaluate("seen")
    page.evaluate("run(1)")
    assert "lost" in page.evaluate("seen") and page.evaluate("caught") == []
    assert "Monni irtosi: kelasit liian pitkään" in page.evaluate("$('viesti').textContent")
    assert page.evaluate("fish.map(f => f.kind)") == ["monni"], "it swims on in the pond"


def test_letting_go_for_a_moment_starts_the_count_again_and_gives_line(site, context):   # B4
    page = open_game(site, context)
    page.evaluate(ON_HOOK, "monni")
    page.evaluate("hold('k'); run(4); unhold('k')")
    line = page.evaluate("lure.len")
    page.evaluate("run(0.5)")
    assert page.evaluate("strain") == 0 and page.evaluate("lure.len") > line
    page.evaluate("hold('k'); run(4)")
    assert page.evaluate("hooked.kind") == "monni"


def test_a_hooked_fish_tires(site, context):   # B4
    page = open_game(site, context)
    page.evaluate(ON_HOOK, "hauki")
    page.evaluate("run(9)")
    assert page.evaluate("hooked.left") == pytest.approx(0.5, abs=0.02)


@pytest.mark.parametrize("size", [{"width": 360, "height": 640}, {"width": 740, "height": 360}])
def test_reeling_with_pauses_lands_every_kind_and_another_swims_in(site, context, size):   # B5
    page = open_game(site, context, size=size)
    for kind, kilos in (("monni", 4), ("hauki", 2), ("ahven", 1)):
        page.evaluate("caught = []; T = 0")
        page.evaluate(ON_HOOK, kind)
        page.evaluate(f"run(60, () => {{ if (hooked) ({CAREFUL})(); else setReel(false); fish.forEach(f => f.shy = 9); }})")
        assert page.evaluate("[caught, kilos(), fish.map(f => f.kind)]") == [[kind], kilos, [kind]]
    assert page.errors == []


def test_the_pond_has_five_perch_two_pike_and_a_catfish(site, context):   # B5
    page = open_game(site, context, start=False)
    page.click("#aloita")
    assert page.evaluate("fish.map(f => f.kind)") == ["ahven"] * 5 + ["hauki"] * 2 + ["monni"]
    assert page.evaluate("fish.every(f => f.x < 0)"), "they swim in from the far side"


@pytest.mark.parametrize("line, kilos", [(30, 4), (60, 0)])
def test_the_last_fish_can_be_landed_a_moment_after_noon(site, context, line, kilos):   # B6
    page = open_game(site, context)
    page.evaluate(ON_HOOK, "monni")
    page.evaluate("T = TUNE.round - 1 / 120; run(1 / 120)")
    assert page.evaluate("phase") == "play" and "Kello on 12" in page.evaluate("$('viesti').textContent")
    # On a short line out of the water the very last step lands it; a longer line is too late.
    got = page.evaluate("""len => { lure.len = len; lure.x = tip().x; lure.y = tip().y + 40; lure.wet = false; lure.vx = lure.vy = 0; reeling = true;
      T = TUNE.round + TUNE.late - 1 / 120; run(1 / 120); run(1); return [phase, kilos(), T]; }""", line)
    assert got == ["end", kilos, pytest.approx(186)]


@pytest.mark.parametrize("catch, says", [
    ([], "Ei yhtään kalaa. Syödään sitten puuroa."), (["ahven"], "Sait 1 kilon kalaa. Teen huomenna näistä kupillisen kalalientä."),
    (["hauki"] * 3, "Sait 5 kiloa kalaa. Teen huomenna näistä pellillisen kalapuikkoja."),
    (["monni"] * 3, "Sait 12 kiloa kalaa. Teen huomenna näistä padallisen kalakiusausta."),
    (["monni"] * 6, "Sait 24 kiloa kalaa. Teen huomenna näistä pariloidun kalaherkun."),
])
def test_mummi_tells_the_kilos_and_the_dish(site, context, catch, says):   # B6
    page = open_game(site, context)
    page.evaluate("c => { caught = c; started = true; T = TUNE.round + TUNE.late - 0.01; run(0.1); }", catch)
    assert says in page.locator("#puhe").text_content()
    assert page.locator("#uudestaan").is_visible()
    assert page.evaluate("sent") == ([page.evaluate("kilos()")] if page.evaluate("kilos()") else [])


@pytest.mark.parametrize("saved, after, text", [("3.5", 4, "Uusi ennätys!"), ("9", 9, "Ennätyksesi on 9 kg."), ("{rikki", 4, "Uusi ennätys!")])
def test_the_record_only_grows(site, context, saved, after, text):   # B8
    page = open_game(site, context, saves={"ennatys": saved})
    page.evaluate("caught = ['monni']; started = true; T = TUNE.round + TUNE.late - 0.01; run(0.1)")
    assert page.evaluate("JSON.parse(localStorage.getItem('ai-pelit:mayrapappa:ennatys'))") == after
    assert text in page.locator("#tulos").text_content()
    page.click("#uudestaan")
    assert page.evaluate("[phase, T, caught.length]") == ["play", 0, 0]


def test_turning_the_phone_keeps_the_round_and_the_fish(site, context):   # B8
    page = open_game(site, context, size={"width": 360, "height": 740})
    page.evaluate(ON_HOOK, "hauki")
    page.evaluate("caught = ['ahven']; T = 60; fish = []; run(0.5)")
    turn(page, {"width": 740, "height": 360})
    page.evaluate("fit()")
    assert page.evaluate("view.W > view.H")
    page.evaluate("run(0.5)")
    assert page.evaluate("[hooked.kind, caught.length, Math.round(T)]") == ["hauki", 1, 61]
    page.evaluate(f"run(40, () => {{ if (hooked) ({CAREFUL})(); else setReel(false); }})")
    assert page.evaluate("caught") == ["ahven", "hauki"]


def test_the_mouse_is_the_rod_and_the_space_bar_reels_at_once(site, context):   # B8
    page = open_game(site, context, size={"width": 1280, "height": 720})
    page.evaluate("started = true; run(2.5)")
    page.mouse.move(400, 500)
    page.mouse.down()
    assert not page.evaluate("reeling"), "a click holds the rod, it does not reel"
    page.keyboard.down("Space")
    page.mouse.move(300, 500, steps=3)
    length, angle = page.evaluate("[lure.len, rod.a]")
    page.evaluate("run(0.4)")
    assert page.evaluate("lure.len") < length - 25 and page.evaluate("rod.a") > angle + 0.2
    page.keyboard.up("Space")
    assert not page.evaluate("reeling")
    page.mouse.up()
    page.evaluate("hold('Space'); dispatchEvent(new Event('blur'))")
    assert not page.evaluate("reeling"), "a key let go elsewhere does not go on reeling"


@pytest.mark.parametrize("size", [{"width": 360, "height": 740}, {"width": 740, "height": 360}])
def test_the_kilos_and_the_watch_stay_clear_of_the_phones_cutout(site, context, size):   # B8
    page = open_game(site, context, size=size)
    page.evaluate("caught = ['ahven', 'hauki']; $('wrap').style.padding = '40px 50px 0 0'; frame(performance.now())")
    top, right, scale, box = page.evaluate("[view.top, view.right, canvas.clientWidth / view.W, canvas.getBoundingClientRect().toJSON()]")
    assert [top * scale, right * scale] == pytest.approx([40, 50], abs=0.5)
    assert [box["x"], box["y"], box["width"], box["height"]] == [0, 0, size["width"], size["height"]], "the picture still fills the screen"
    # Where they are really drawn: every text and every circle of the watch.
    spots = page.evaluate("""() => { const out = []; const t = ctx.fillText, a = ctx.arc;
      ctx.fillText = (s, x, y) => out.push(['kg', y]); ctx.arc = (x, y, r) => out.push(['watch', x + r]);
      drawCatch(ctx); drawWatch(ctx); ctx.fillText = t; ctx.arc = a; return out; }""")
    assert all(at * scale > 40 + 10 for what, at in spots if what == "kg")
    assert all(at * scale < size["width"] - 50 for what, at in spots if what == "watch")
    assert {what for what, _ in spots} == {"kg", "watch"}


def test_the_clock_stands_while_the_page_is_away(site, context):   # B8
    page = open_game(site, context)
    page.evaluate("started = true; last = 1000; acc = 0; T = 50; frame(61000)")   # a minute without a frame
    assert page.evaluate("T") < 50.2


def test_pauses_and_depth_pay(site, context):   # B7
    """One long pull after another loses the big ones, and the bottom, where the catfish is, earns the most."""
    page = open_game(site, context)
    play = """style => { const all = []; for (let n = 0; n < 15; n++) { startRound(); let sw = -1, pull = 0, wait = 0, goal = 0, up = true;
      while (phase === 'play') {
        if (hooked) { pull += 1 / 120; up = true; setReel(style === 'hold' || pull % 3.4 < 2.9); }
        else if (!lure.wet && lure.len < 60 && reeling) {
          if (sw < 0) { sw = 0; rod.aim = -0.6; }
          sw += 1 / 120; if (sw > 0.8) rod.aim = Math.min(1.1, -0.6 + (sw - 0.8) / 0.2 * 1.7);
          if (sw > 1.05) { up = false; setReel(false); sw = -1; wait = pull = 0; goal = style === 'deep' ? 0.93 : between(0.15, 0.9); }
        } else { pull = 0; wait += 1 / 120; if (wait > 1.5 && !lure.wet || lure.wet && (lure.y - view.sy) / depth() > goal) up = true; setReel(up); }
        step(1 / 120); } events.length = 0; all.push(kilos()); } return all.sort((a, b) => a - b)[7]; }"""
    deep, hold = (page.evaluate(play, s) for s in ("deep", "hold"))
    assert 12 < deep < 26, "the best dish takes 17 kg"
    assert hold < deep * 0.8
