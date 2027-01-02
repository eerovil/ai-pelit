"""Mäyräpappa kalassa v1 (#1178): a pond seen from the side, as in the old browser game Muumipappa kalassa.

Eero asked for a game like that one. What its sources tell is pinned here: the rod is swung and the line reeled,
reeling too hard loses the fish, perch 0.5 kg, pike 1.5 kg and catfish 4 kg, from nine to noon in three minutes,
and the wife tells the kilos and the dish. The case numbers (A1...) are those of "Acceptance v1" on the issue."""

import pytest

from conftest import ROOT, turn

URL = "games/mayrapappa/v1/"
KEY = "ai-pelit:mayrapappa:"
# The game's clock stands still, and run(seconds) moves it through the game's own steps and events.
STILL = """requestAnimationFrame = () => 0; window.sent = []; AiPelitScores.submit = s => { sent.push(s); };
  window.seen = []; window.run = (s, each) => { for (let i = 0; i < Math.round(s * 120); i++) { each?.(); step(1 / 120);
    for (const e of events.splice(0)) { seen.push(e.type); HAPPENED[e.type](e); } } }; 0"""
# A fish on the hook in the middle of the pond, and no others to disturb.
ON_HOOK = """kind => { resetLure(); fish = []; boot = null; lure.x = view.edge * 0.5; lure.y = view.sy + depth() * 0.5; lure.wet = true;
  lure.len = reach(); hook(kind); events.length = 0; seen.length = 0; }"""
CAREFUL = "() => setReel(tension < (!lure.wet ? 92 : reeling ? 80 : 55))"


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
        page.evaluate("fish = []; boot = null")
    return page


def swing(page, seconds):
    """A real drag back and forward; the forward half takes `seconds` of the game's time. Returns where the lure lands."""
    page.evaluate("resetLure(); rod.a = rod.aim = 0.9; rod.w = rod.peak = 0")
    page.mouse.move(150, 500)
    page.mouse.down()
    page.mouse.move(290, 500, steps=4)
    page.evaluate("run(0.6)")
    for i in range(1, 7):
        page.mouse.move(290 - 33 * i, 500 - 6 * i)
        page.evaluate("s => run(s)", seconds / 6)
    page.mouse.up()
    assert page.evaluate("lure.free")
    page.evaluate("for (let i = 0; i < 300 && !lure.wet; i++) run(1 / 120)")
    return page.evaluate("lure.wet && lure.x")


def test_a_harder_swing_flies_further(site, context):   # A1
    page = open_game(site, context, size={"width": 360, "height": 740})
    slow, quick, full = swing(page, 1.1), swing(page, 0.4), swing(page, 0.1)
    edge = page.evaluate("view.edge")
    assert edge > slow > quick + 15 > full + 30
    assert full < edge * 0.3, "a full swing nearly reaches the far side"
    assert page.errors == []


def test_letting_go_without_a_swing_drops_the_lure_by_the_bank(site, context):   # A2
    page = open_game(site, context, size={"width": 360, "height": 740})
    page.evaluate("run(1)")
    tip = page.evaluate("tip().x")
    page.mouse.click(150, 500)
    page.evaluate("run(1)")
    assert page.evaluate("lure.wet && lure.free")
    assert page.evaluate("lure.x") == pytest.approx(tip, abs=15)


@pytest.mark.parametrize("how", ["reel", "rod"])
def test_the_lure_sinks_until_the_player_stops_it(site, context, how):   # A3
    page = open_game(site, context, size={"width": 360, "height": 740})
    page.evaluate("run(1); letGo(); run(2)")
    y = page.evaluate("lure.y")
    page.evaluate("run(1)")
    assert page.evaluate("lure.y") > y + 30
    if how == "reel":
        page.locator("#kela").dispatch_event("pointerdown", {"pointerId": 5})
        assert page.evaluate("reeling")
        page.locator("#kela").dispatch_event("pointerup", {"pointerId": 5})
        assert not page.evaluate("reeling")
    else:
        page.mouse.move(150, 500)
        page.mouse.down()
    assert not page.evaluate("lure.free")
    y = page.evaluate("lure.y")
    page.evaluate("run(1.5)")
    assert page.evaluate("lure.y") < y + 15


def test_only_a_moving_lure_is_bitten(site, context):   # A4
    page = open_game(site, context)
    bites = page.evaluate("""() => [false, true].map(moves => { let n = 0;
      for (let i = 0; i < 60; i++) { resetLure(); rod.a = rod.aim = 0.9; rod.w = 0; lure.x = tip().x; lure.y = view.sy + 90; lure.wet = true; lure.len = reach();
        fish = [{ ...newFish('ahven', lure.x - 20), y: lure.y, home: lure.y }];
        for (let j = 0; j < 240 && !hooked; j++) { lure.speed = moves ? 60 : 0; stepFish(fish[0], 1 / 120); }
        if (hooked) n++; } return n; })""")
    assert bites[0] == 0
    assert bites[1] > 30


def test_reeling_all_the_time_loses_a_catfish_and_says_why(site, context):   # A5
    page = open_game(site, context)
    page.evaluate(ON_HOOK, "monni")
    page.evaluate("setReel(true); run(6)")
    assert "lost" in page.evaluate("seen") and page.evaluate("caught") == []
    assert "Monni irtosi: liian kova veto" in page.evaluate("$('viesti').textContent")
    assert page.evaluate("fish.map(f => f.kind)") == ["monni"], "it swims on in the pond"


@pytest.mark.parametrize("size", [{"width": 360, "height": 640}, {"width": 740, "height": 360}])
def test_reeling_little_by_little_lands_every_kind(site, context, size):   # A6, A7
    page = open_game(site, context, size=size)
    for kind, kilos in (("monni", 4), ("hauki", 1.5), ("ahven", 0.5), ("saapas", 0)):
        page.evaluate("caught = []")
        page.evaluate(ON_HOOK, kind)
        page.evaluate(f"run(40, () => {{ if (hooked) ({CAREFUL})(); else setReel(false); }})")
        assert page.evaluate("[caught, kilos()]") == [[kind], kilos]
    assert page.errors == []


@pytest.mark.parametrize("before, kilos", [(0, 4), (0.05, 0)])
def test_a_fish_landed_on_the_last_step_counts_and_a_later_one_does_not(site, context, before, kilos):   # A8
    page = open_game(site, context)
    page.evaluate(ON_HOOK, "monni")
    # Out of the water on a short line: the very next step lands it, or `before` seconds after noon would.
    got = page.evaluate("""late => { lure.len = late ? 60 : 30; lure.x = tip().x; lure.y = tip().y + 40; lure.wet = false; lure.vx = lure.vy = 0;
      T = TUNE.round - 1 / 120; run(1 / 120); setReel(true); run(1); return [phase, kilos(), T]; }""", before)
    assert got == ["end", kilos, pytest.approx(180)]


@pytest.mark.parametrize("catch, says", [
    ([], "Ei yhtään kalaa. Syödään sitten puuroa."), (["saapas"], "Pelkkä saapas. Syödään sitten puuroa."),
    (["ahven"] * 2, "Sait 1 kilon kalaa. Teen huomenna näistä kattilallisen kalalientä."),
    (["hauki"] * 5, "Sait 7,5 kiloa kalaa. Teen huomenna näistä pellillisen kalapuikkoja."),
    (["monni"] * 5, "Sait 20 kiloa kalaa. Teen huomenna näistä padallisen kalakiusausta."),
    (["monni"] * 6, "Sait 24 kiloa kalaa. Teen huomenna näistä pariloidun kalaherkun."),
])
def test_mummi_tells_the_kilos_and_the_dish(site, context, catch, says):   # A9
    page = open_game(site, context)
    page.evaluate("c => { caught = c; T = TUNE.round - 0.01; run(0.1); }", catch)
    assert says in page.locator("#puhe").text_content()
    assert page.locator("#uudestaan").is_visible()
    assert page.evaluate("sent") == ([page.evaluate("kilos()")] if page.evaluate("kilos()") else [])


@pytest.mark.parametrize("saved, after, text", [("3.5", 4, "Uusi ennätys!"), ("9", 9, "Ennätyksesi on 9 kg."), ("{rikki", 4, "Uusi ennätys!")])
def test_the_record_only_grows(site, context, saved, after, text):   # A10
    page = open_game(site, context, saves={"ennatys": saved})
    page.evaluate("caught = ['monni']; T = TUNE.round - 0.01; run(0.1)")
    assert page.evaluate("JSON.parse(localStorage.getItem('ai-pelit:mayrapappa:ennatys'))") == after
    assert text in page.locator("#tulos").text_content()
    page.click("#uudestaan")
    assert page.evaluate("[phase, T, caught.length]") == ["play", 0, 0]


def test_turning_the_phone_keeps_the_round_and_the_fish(site, context):   # A11
    page = open_game(site, context, size={"width": 360, "height": 740})
    page.evaluate(ON_HOOK, "hauki")
    page.evaluate("caught = ['ahven']; T = 60; run(0.5)")
    turn(page, {"width": 740, "height": 360})
    page.evaluate("fit()")
    assert page.evaluate("view.W > view.H")
    page.evaluate("run(0.5)")
    assert page.evaluate("[hooked.kind, caught.length, Math.round(T)]") == ["hauki", 1, 61]
    page.evaluate(f"run(40, () => {{ if (hooked) ({CAREFUL})(); else setReel(false); }})")
    assert page.evaluate("caught") == ["ahven", "hauki"]


def test_the_mouse_is_the_rod_and_the_space_bar_reels_at_once(site, context):   # A12
    page = open_game(site, context, size={"width": 1280, "height": 720})
    page.evaluate("run(1); letGo(); run(2)")
    page.mouse.move(400, 500)
    page.mouse.down()
    assert not page.evaluate("reeling"), "a click holds the rod, it does not reel"
    page.keyboard.down("Space")
    page.mouse.move(300, 500, steps=3)
    length, angle = page.evaluate("[lure.len, rod.a]")
    page.evaluate("run(0.4)")
    assert page.evaluate("lure.len") < length - 30 and page.evaluate("rod.a") > angle + 0.2
    page.keyboard.up("Space")
    assert not page.evaluate("reeling")
    page.mouse.up()
    page.evaluate("hold('Space'); dispatchEvent(new Event('blur'))")
    assert not page.evaluate("reeling"), "a key let go elsewhere does not go on reeling"


def test_the_clock_stands_while_the_page_is_away(site, context):   # A13
    page = open_game(site, context)
    page.evaluate("last = 1000; acc = 0; T = 50; frame(61000)")   # a minute without a frame
    assert page.evaluate("T") < 50.2


def test_care_and_depth_pay(site, context):
    """Reeling all the time loses to reeling little by little, and a lure left lying earns next to nothing."""
    page = open_game(site, context)
    play = """style => { const all = []; for (let n = 0; n < 15; n++) { startRound(); let back = -1, pulse = 0, goal = 0;
      while (phase === 'play') {
        if (!hooked && !lure.free && !lure.wet && lure.len < 60) {
          if (back < 0) { back = 0; setReel(false); rod.aim = -0.6; }
          if ((back += 1 / 120) > 0.9) { rod.peak = between(4, 9.5); rod.a = 0.8; letGo(); back = -1; goal = [0.3, 0.6, 0.88][Math.floor(Math.random() * 3)]; }
        } else if (lure.free) { if (style !== 'lazy' && lure.wet && (lure.y - view.sy) / depth() > goal) setReel(true); }
        else if (hooked) setReel(style === 'hold' || tension < (!lure.wet ? 92 : reeling ? 80 : 55));
        else if (style !== 'lazy') setReel(style === 'hold' || (pulse += 1 / 120) % 0.9 < 0.45);
        step(1 / 120); } events.length = 0; all.push(kilos()); } return all.sort((a, b) => a - b)[7]; }"""
    careful, hold, lazy = (page.evaluate(play, s) for s in ("careful", "hold", "lazy"))
    assert 15 < careful < 40
    assert hold < careful * 0.7
    assert lazy < careful * 0.3
