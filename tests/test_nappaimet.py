"""Desktop keys (#752): public/nappaimet.js turns key presses into fingers on each game's own touch
controls. Every game in its list is played here with real key presses in its newest version, so a
new version that moves a control fails its own case; the rest tests the script itself on a small
page. Run one game's case with `-k <slug>`."""
import re
import shutil

import pytest

import build
from conftest import ROOT, game_page, make_game, wait_for_worker
import build  # conftest puts scripts/ on the path

SIZE = {"width": 1280, "height": 720}
SLUGS = build.key_lines((ROOT / "public" / "nappaimet.js").read_text(encoding="utf-8"), "GAMES")
OWN_KEYS = {"aitajuoksu", "eukonkanto", "keihas", "korkeushyppy", "kuula", "moukari", "pituushyppy", "seivashyppy",
            "makihyppy", "mayrapappa", "sormiskeitti", "kaaosrata", "jaan-alla"}


def newest(slug):
    return max((ROOT / "games" / slug).glob("v*"), key=lambda d: int(d.name[1:]))


def click(selector):
    return f"document.querySelector({selector!r}).click()"


GO = click("#go")
RIGHT = ("KeyD", "stick && stick.x > stick.x0 + 40", "!stick")
UP = ("ArrowUp", "stick && stick.y < stick.y0 - 40", "!stick")


def held(k):
    return f"Object.values(held).includes('{k}')", f"!Object.values(held).includes('{k}')"


# Taival opens only with the player's own game file, so its own screen is run here on a made-up game.
TAIVAL = """if (!window.keys) { window.keys = []; el('launch').hidden = true;
  const fighter = () => ({ name: 'Pilvi', hp: 12, max: 18, level: 5, species: 1, moves: [] }), view = () => new DataView(new ArrayBuffer(0x40000));
  const rom = view(), work = view(); work.setUint32(0x36dfc, 0x8000000, true); rom.setUint32(0, 24, true); rom.setUint32(4, 20, true);
  playOpening({ work, rom, internal: view(), picture: new Uint32Array(240 * 160), tick(key) { keys.push(key); } },
    { inspect: () => ({ field: true, group: 3, map: 0, actor: 0, x: 4, y: 3, stationary: true, free: true }), fighter, box: fighter, hideBoxes() {} },
    { creature: () => document.createElement('canvas'), draw() {} }, () => true, () => [], fi => fi, () => {}); }"""
LEAN = "parseFloat(document.querySelector('#stick').style.getPropertyValue('--%s') || 0)"


# Each game: what starts a round, what tells that it runs, and for each key what is true while it is
# down and what is true once it is up again (None: the press did something that stays), and what is
# set up before the press, if the key needs it.
CASES = {
    "alkulima": ([click("#levansyoja"), "P.paikat.push({ k: 'suihku', a: 3.14 }); paivitaPelaaja(); tayta = () => {}; oliot = [P]"], "tila === 'peli'", [
        ("KeyD", "tatti && tatti.dx > 40", "!tatti"), ("Space", "P.suihkuLepo > 0", None), ("KeyE", "tila === 'muokkaus'", None)]),
    "areena": ([GO], "state === 'fight'", [
        ("KeyD", "pad.id !== null && pad.x > pad.ox + 40", "pad.id === null"), ("Space", "held.sword != null", "held.sword == null"),
        ("KeyE", "held.bow != null", "held.bow == null"), ("ShiftLeft", "held.dash != null", "held.dash == null")]),
    "crossi": ([click("#radat button")], "mode === 'ajo'", [
        ("KeyW", "on.kaasu", "!on.kaasu"), ("ArrowDown", "on.jarru", "!on.jarru"), ("KeyA", "on.taakse", "!on.taakse"),
        ("ArrowRight", "on.eteen", "!on.eteen"), ("Space", "on.kaasu", "!on.kaasu"), ("KeyP", "mode === 'tauko'", None)]),
    "hiihto": (["chooseWax(0)"], "mode === 'race'", [
        ("Space", "[...touches.values()].some(t => !t.swiped)", "touches.size === 0"),
        ("KeyD", "(window.lane0 ??= P.lane, P.lane === 2)", None), ("ArrowLeft", "P.lane === 1", None),
        ("KeyV", "P.vMode", None)]),
    "jaalautta": ([GO], "mode === 'play' && world.ph === 'play'", [RIGHT, UP, ("Space", "lungeFlash > 0 || me.want > 0 || me.lunges > 0", None)]),
    "jalkapallo": ([GO], "state === 'play' || state === 'kickoff'", [
        ("KeyD", "stick.id !== null && stick.dx > 40", "stick.id === null"), ("Space", *held("shoot")), ("KeyE", *held("pass"))]),
    "koiralenkki": ([GO], "mode === 'play' && world.ph === 'play'", [RIGHT, UP, ("Space", "btn !== null && me.hold", "btn === null && !me.hold")]),
    "kaahari": ([GO], "race && race.phase === 'run'", [
        ("KeyA", "input.left", "!input.left"), ("ArrowRight", "input.right", "!input.right"), ("Space", "input.drift", "!input.drift"),
        ("KeyE", "[...fingers.values()].includes('item')", "fingers.size === 0")]),
    "kameleontti": ([click("#m-maalaus"), click("#r-piilo"), GO], "mode === 'play' && world.phase === 'hide'", [
        RIGHT, UP, ("Space", "held === 'hyppy'", "held !== 'hyppy'"), ("KeyR", "(window.pose0 ??= 0, me.pose !== 0)", None),
        ("KeyT", "me.pose === 0", None),
        ("KeyE", "painting", None), ("Enter", "!painting", None),
        ("KeyQ", "!!fly", None, "me.ready = true"), ("KeyR", "held === 'alas'", "held !== 'alas'"), ("KeyQ", "!fly", None)]),
    "kanttori": ([click("#aloita"), "if (!G3D.ready) throw 0; begin(3)"], "mode === 'play' && game.kind === 'jumalanpalvelus'", [
        ("KeyW", "game.vol > 0.7", "!fingers.size"), ("KeyS", "game.vol < 0.4", "!fingers.size"), ("Space", "game.held && game.k === 1", "!game.held"),
        ("KeyE", "game.armed", None, "begin(2); press(game); hud()")]),
    "kirjasto": ([click("#aloita")], "mode === 'play' && !busy()", [RIGHT, UP,
        ("Space", "actPtr !== null", "actPtr === null", "game.x = 7; game.z = 16.5; hud()")]),
    "kirkkis": ([click("#modes button[data-mode=kirkkis]"), click("#hide")], "phase === 'count' || phase === 'seek'", [
        ("KeyD", "joy && joy.x > joy.ox + 50", "!joy"), ("KeyW", "joy && joy.y < joy.oy - 50", "!joy")]),
    "koipeliini": ([], "runner.mode === 'ready'", [
        ("KeyA", "[...fingers.values()].includes('blue')", "fingers.size === 0"), ("KeyD", "[...fingers.values()].includes('red')", "fingers.size === 0")]),
    "koulupako": ([click("#alusta")], "mode === 'play'", [RIGHT, UP, ("Space", "jumpPtr !== null", "jumpPtr === null"),
        ("KeyE", "usePtr !== null", "usePtr === null", "nearUse = () => ({ id: 'ulko', label: 'Ovi' })")]),
    "labyrintti": ([click("#aloita")], "mode === 'play'", [RIGHT, UP]),
    "halkosavotta": ([click("#aloita")], "mode === 'play' && G3D.ready", [RIGHT, UP,
        ("Space", "game.at && game.at.ph === 'aim'", None, "game.x = game.trees[0].x; game.z = game.trees[0].z + 0.9; hud()"), ("KeyE", "!game.at", None)]),
    "kotipuuhat": ([click("#aloita")], "mode === 'play' && G3D.ready", [RIGHT, UP, ("KeyE", "game.mop", None),
        ("Space", "game.at && game.at.k === 'top'", None, "game.x = 4.3; game.z = 0.8; hud()"), ("Space", "!game.at", None)]),
    "lumikola": ([click("#aloita"), "owned = TOOLS.map(t => t.id); swap(game, 3); hud()"], "mode === 'play' && game.tool === 3", [RIGHT, UP,
        ("KeyR", "game.side < 0.9 && game.side > 0.5", "!aim"), ("KeyQ", "game.side > 0.99", "!aim"), ("KeyE", "game.tool !== 3", None)]),
    "last-signal": ([click("#uusi"), "if (!G.paused) throw 0; document.querySelector('#panel button').click()"], "G.mode === 'sub' && !G.paused && (r => document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))(document.querySelector('#stick').getBoundingClientRect())?.closest('#stick')", [
        ("KeyD", "input.x > 0.9", "input.x === 0"), ("ArrowUp", "input.y < -0.9", "input.y === 0"), ("KeyQ", "G.pingCd > 0", None)]),
    "lattia-on-laavaa": ([GO], "mode === 'play' && world.ph === 'play'", [
        RIGHT, UP, ("Space", "jumpPtr !== null", "jumpPtr === null"), ("KeyE", "shoveFlash > 0 || me.cd > 0", None)]),
    "lentokone": (["beginFlight()"], "mode === 'fly'", [
        ("KeyD", "stick.id !== null && p.sx > 0.9", "stick.id === null"), ("KeyR", "thrHold.id !== null && p.thr > 0.5", "thrHold.id === null"),
        ("KeyF", "p.thr < 0.2", "thrHold.id === null"), ("KeyV", "BTNS[1].down != null", "p.flaps > 0")]),
    "lentopallo": ([GO], "state === 'serve' || state === 'play'", [
        ("KeyA", *held("left")), ("ArrowRight", *held("right")), ("Space", *held("jump")), ("KeyW", *held("jump"))]),
    "mahdoton-talo": ([click("#jatka")], "mode === 'play'", [RIGHT, UP]),
    "luontokuvaaja": ([click("#paikat button")], "mode === 'play'", [
        RIGHT, UP, ("Space", "up", None, "setCamera(false)"), ("Space", "trip.film < 12", None, "setCamera(true)"),
        ("KeyR", "zoom > 2.4", None, "setCamera(true)"), ("KeyQ", "zoom < 1.5", None), ("KeyE", "!up", None),
        ("KeyP", "mode === 'menu'", None), ("KeyP", "mode === 'play'", None)]),
    "mohkale": ([click("#new"), click("#lv-list button"), "flight.t = flight.T"], "mode === 'dive' && !flight", [
        ("KeyD", "ctl.sx > 0.9", "ctl.sx === 0"), ("KeyS", "ctl.sy > 0.9", "ctl.sy === 0"), ("Space", "ctl.dig", "!ctl.dig")]),
    "myrskysaari": ([GO], "playing()", [RIGHT, UP, ("Space", "jumpPtr !== null", "jumpPtr === null")]),
    "nelja-varia": ([click("#aloita")], "mode === 'peli'", [
        (key, f"[...down.values()].includes({i})", "down.size === 0", "game.next = 1e9") for i, key in enumerate(["KeyA", "KeyS", "KeyD", "KeyF"])]),
    "orava": ([GO], "S && S.mode", [
        ("KeyD", "input.right", "!input.right"), ("ArrowUp", "input.up", "!input.up"), ("Space", "document.querySelector('#jump').classList.contains('on')", "!document.querySelector('#jump').classList.contains('on')")]),
    "palikkamaa": ([click("#goSurvive")], "screenNow === 'play'", [
        ("KeyD", "input.mx > 0.9", "input.mx === 0"), ("ArrowUp", "input.my < -0.9", "input.my === 0"), ("Space", "input.jump", "!input.jump"),
        ("KeyC", "input.down", "!input.down", "G.mode = 'vapaa'; G.fly = true")]),
    "pallorata": ([click("#aloita")], "round.phase === 'run'", [("KeyD", "ball.aimX > 0.5", None)]),
    "pesis": ([GO], "players.length === 18", [
        ("Space", "pressed.bat > 0", None, "mode = () => 'bat'"),
        ("KeyA", "pressed.foot1 > 0", None, "mode = () => 'run'"), ("KeyD", "pressed.foot2 > 0", None),
        ("Digit2", "pressed.throw2 > 0", None, "mode = () => 'throw'"), ("Digit4", "pressed.throw4 > 0", None)]),
    "piano": ([GO, "lives = 99"], "state === 'play'", [
        (k, f"Object.values(down).includes({i})", f"!Object.values(down).includes({i})") for i, k in enumerate(["KeyD", "KeyF", "KeyJ", "Digit4"])]),
    "pomppukeppi": ([GO], "mode === 'play'", [RIGHT, UP]),
    "pomppulento": ([GO], "phase === 'aim'", [("Space", "phase === 'power'", None)]),
    "pulkkamaki": ([GO], "mode === 'run'", [
        ("KeyD", "steerFinger !== null && steerOf(pointers.get(steerFinger)) > 0.95", "pointers.size === 0"), ("Space", "pointers.size === 1", "pointers.size === 0")]),
    "raketti": (["begin(freshFlight('kiertorata'))"], "ship.phase === 'flight'", [("KeyD", "stick.on && stick.power > 0.9 && stick.angle > 1.5", "!stick.on")]),
    "seittisankari": ([click("#free")], "playing()", [
        RIGHT, UP, ("Space", "webPtr !== null", "webPtr === null"), ("KeyE", "jumpFlash > 0 || jumpQ", None), ("KeyQ", "pullPtr !== null", "pullPtr === null")]),
    "skuutti": ([GO], "phase === 'ride'", [("Space", "crouch", "!crouch")]),
    "taksikuski": ([click("#vuorot button"), click("#aloita")], "mode === 'ajo'", [
        ("KeyD", "stickNow().x > 0.7", "stickNow().x === 0"), ("ArrowUp", "stickNow().y > 0.7", "stickNow().y === 0"),
        ("KeyP", "mode === 'tauko'", None)]),
    "tahtipaja": (["if (!G3D.ready || !sized) throw 0; landOn(world.bodies.find(b => b.name === 'Mars')); land.k = 1; window.yaw0 = land.yaw"], "land && land.alt !== null", [
        ("KeyW", "going && Math.hypot(land.x, land.z) > 0.5", "!going"), ("ArrowUp", "going", "!going"), ("KeyD", "land.yaw < yaw0 - 0.05", "!fingers.size"), ("ArrowLeft", "land.yaw > yaw0 + 0.05", "!fingers.size"), ("Space", "land.air", None)]),
    "taival": ([TAIVAL], "!document.querySelector('#walk').hidden", [
        ("KeyD", LEAN % "x" + " > 30", LEAN % "x" + " === 0"), ("ArrowUp", LEAN % "y" + " < -30", LEAN % "y" + " === 0"),
        ("Space", "keys.includes('a')", None), ("KeyE", "keys.includes('start')", None)]),
    "trampoliini": ([GO], "phase === 'air' || phase === 'mat'", [
        ("Space", "squat", "!squat"), ("KeyD", "held === -1", "held === 0"), ("KeyA", "held !== 0", "held === 0"), ("KeyW", "twistHeld", "!twistHeld")]),
    "uimahyppy": ([GO], "th && th.mine && th.phase === 'ready'", [("KeyA", "twistHeld", "!twistHeld"), ("Space", "ptr !== null", "ptr === null")]),
    # Exercise the key bindings in play. A socket without a world snapshot stays on Connecting.
    # No world answers here, and the opening words would wait for it.
    "unohdetut": (["WorldLink.start = () => {}", "Stage.begin = () => {}", GO], "mode === 'play'", [
        RIGHT, UP, ("Space", "hitPress > 0", None, "spotNear = () => null", "Deal.facing = () => null"), ("ShiftLeft", "taps.dodge > 0", None, "game.sword = true"), ("KeyE", "taps.cast > 0", None, "game.fire = true"),
        ("Space", "mode === 'card'", "document.querySelector('#cardText').textContent === 'b'", "cards(['a', 'b']); lineT -= 1000")]),
    "ralli": ([click("#patkat button")], "mode === 'ajo'", [
        ("KeyW", "hands().gas > 0.9", "hands().gas === 0"), ("ArrowDown", "hands().brake > 0.9", "hands().brake === 0"), ("KeyA", "hands().steer < -0.9", "hands().steer === 0"),
        ("Space", "hands().hand", "!hands().hand"), ("KeyP", "mode === 'tauko'", None)]),
    "vain-ylos": ([click("#alusta")], "mode === 'play'", [RIGHT, UP, ("Space", "jumpPtr !== null", "jumpPtr === null")]),
    "voimistelu": (["newRoutine()"], "mode === 'bar'", [("Space", "hold", "!hold"), ("KeyW", "mode === 'air'", None)]),
    "vuoristorata": ([click("#aja")], "!document.querySelector('#ohjaimet').classList.contains('hidden')", [
        ("Space", "held.boost.size", "!held.boost.size"), ("ArrowDown", "held.brake.size", "!held.brake.size")]),
    "yliaani": (["if (!G3D.ready) throw 0; " + click("#aloita")], "mode === 'play'", [("KeyD", "game.tx > 1", "!drag"), ("KeyW", "drag && drag.up > 0", "!drag")]),
    "yoajo": (["act({ id: 'aja' })"], "mode === 'drive'", [
        ("KeyW", "input.gas > 0.9", "input.gas === 0"), ("ArrowDown", "input.brake > 0.9", "input.brake === 0"), ("KeyA", "input.steer < -0.9", "input.steer === 0")]),
}


# The key labels each game shows once its round runs (#1079), and none before it, but for the games
# that open straight into play (AT_ONCE). Empty: it draws no
# button there, so its keys are told by the hint only.
LABELS = {
    "alkulima": ["Väli", "E"],
    "areena": ["WASD", "Väli", "E", "Vaihto"], "crossi": ["A ←", "D →", "W ↑ · Väli", "S ↓", "P"], "hiihto": ["V"], "jaalautta": ["Väli"],
    "jalkapallo": ["WASD", "Väli", "E"], "koiralenkki": ["Väli"], "kaahari": ["A ←", "D →", "Väli", "E · W ↑"],
    "kameleontti": ["Väli", "E", "R", "T", "Enter"], "kanttori": ["Väli", "W · S"], "kirjasto": [], "kirkkis": [], "koipeliini": ["A ←", "D →"], "koulupako": ["Väli"],
    "halkosavotta": [], "kotipuuhat": ["E"], "labyrintti": [], "mahdoton-talo": [], "lumikola": ["E", "Q · R"], "last-signal": ["WASD", "Väli", "Q"], "lattia-on-laavaa": ["Väli", "E"],
    "lentokone": ["WASD", "R · F", "G", "V", "B", "P"], "lentopallo": ["A ←", "D →", "W ↑ · Väli"], "luontokuvaaja": ["Väli · E", "P"], "mohkale": ["Väli"], "myrskysaari": ["Väli"],
    "nelja-varia": ["A", "S", "D", "F"], "orava": ["WASD", "Väli"], "palikkamaa": ["WASD", "Väli"], "pallorata": [], "pesis": ["Väli"],
    "piano": ["D · 1", "F · 2", "J · 3", "K · 4"], "pomppukeppi": [], "pomppulento": [], "pulkkamaki": [], "raketti": [],
    "seittisankari": ["Väli", "E", "Q"], "skuutti": [], "taksikuski": ["P"], "tahtipaja": ["W ↑", "Väli"], "taival": ["WASD", "Väli", "E"], "trampoliini": ["A ←", "D →", "W ↑", "W ↑"], "uimahyppy": ["A ←", "D →"],
    "unohdetut": ["Väli"], "ralli": ["A D", "W S", "Väli", "P"], "vain-ylos": ["Väli"], "voimistelu": [], "vuoristorata": ["Väli · W ↑", "S ↓"],
    "yliaani": [], "yoajo": ["WASD", "L"],
}
AT_ONCE = {"jaalautta", "koiralenkki", "koipeliini"}
TAGS = "[...document.querySelectorAll('#ai-pelit-key-labels kbd')].map(e => e.textContent)"


def shows(page, labels):
    try:
        page.wait_for_function(f"want => JSON.stringify({TAGS}.sort()) === JSON.stringify(want)", arg=sorted(labels), timeout=5000, polling=50)
    except Exception:
        assert sorted(page.evaluate(TAGS)) == sorted(labels)
        raise


def is_3d(slug):
    return "lib/three" in (newest(slug) / "index.html").read_text(encoding="utf-8")


def case(slug):
    return pytest.param(slug, marks=[pytest.mark.games(slug)] + ([pytest.mark.alone] if is_3d(slug) else []))


def test_every_game_in_the_list_has_a_case_and_none_has_keys_of_its_own():
    assert sorted(CASES) == sorted(SLUGS) == sorted(LABELS)
    assert not OWN_KEYS & set(SLUGS)


def start(slug, site, browser, menu=False):
    shutil.copytree(ROOT / "games" / slug, site.games / slug)
    site.build()
    ctx = browser.new_context(viewport=SIZE, service_workers="block")
    page = ctx.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    begin, runs, _ = CASES[slug]
    page.goto(f"{site.url}games/{slug}/{newest(slug).name}/index.html")
    page.wait_for_function("window.AiPelitKeys && document.readyState === 'complete'", polling=50)
    if menu and slug not in AT_ONCE:
        page.wait_for_timeout(450)      # two rounds of the labels
        assert page.evaluate(TAGS) == []
    for js in begin:
        page.wait_for_function("js => { try { (0, eval)(js); return true; } catch (e) { return false; } }", arg=js, timeout=15000, polling=100)
    page.wait_for_function(f"() => !!({runs})", timeout=20000, polling=50)
    return page, errors


def set_up(page, before):
    for js in before:
        page.evaluate("js => { (0, eval)(js); return new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))); }", js)


@pytest.mark.parametrize("slug", [case(s) for s in CASES])
def test_keys_work_the_games_controls(slug, site, browser):
    page, errors = start(slug, site, browser, menu=True)
    shows(page, LABELS[slug])
    for key, down, up, *before in CASES[slug][2]:
        set_up(page, before)
        page.keyboard.down(key)
        page.wait_for_function(f"() => !!({down})", timeout=5000, polling=16)
        page.keyboard.up(key)
        if up:
            page.wait_for_function(f"() => !!({up})", timeout=5000, polling=16)
    assert errors == []
    page.context.close()


# ---- Games with keys of their own: the label tells the key that does what the button does ----
OWN_LABELS = {
    "aitajuoksu": ["←", "→", "Väli", "Väli"], "eukonkanto": ["←", "→", "↓", "Väli"], "kaaosrata": ["Väli"], "keihas": ["←", "→", "Väli", "Väli"],
    "korkeushyppy": ["←", "→", "Väli", "Väli"], "kuula": ["←", "→"], "makihyppy": ["←", "→", "Väli", "Väli"], "moukari": ["←", "Väli"],
    "pituushyppy": ["←", "→", "Väli", "Väli"], "seivashyppy": ["←", "→", "Väli", "Väli"],
}


@pytest.mark.parametrize("slug", [case(s) for s in OWN_LABELS])
def test_a_games_own_keys_are_told_right_on_its_buttons(slug, site, browser):
    shutil.copytree(ROOT / "games" / slug, site.games / slug)
    site.build()
    page = browser.new_context(viewport=SIZE, service_workers="block").new_page()
    page.goto(f"{site.url}games/{slug}/{newest(slug).name}/index.html")
    page.wait_for_function("window.AiPelitKeys && document.readyState === 'complete'", polling=50)
    page.wait_for_timeout(500)
    shows(page, [])     # the menu lies over them
    page.evaluate(GO)
    page.wait_for_function("typeof th === 'undefined' ? race && me : th && th.mine && th.phase === 'ready'", timeout=20000, polling=50)
    shows(page, OWN_LABELS[slug])
    # What the game does with a key and with a finger is written down instead of done.
    page.evaluate("""() => { window.did = [];
      for (const name of ['press', 'startAim', 'startPush', 'jumpPress', 'hold', 'action', 'setInput'])
        if (typeof window[name] === 'function') window[name] = a => did.push(name === 'press' ? 'press ' + a : name === 'setInput' ? 'turn ' + [...holding.values()] : name); }""")
    for code in page.evaluate("slug => Object.keys(AiPelitKeys.own[slug].keys)", slug):
        if (slug, code) == ("kuula", "Space"):      # the push has its pad only once the thrower moves
            page.evaluate("pushing = () => true")
            shows(page, ["Väli", "Väli"])
        page.evaluate("did.length = 0")
        page.keyboard.down(code)
        by_key = page.evaluate("did[0]")
        page.keyboard.up(code)
        page.evaluate("did.length = 0")
        page.mouse.move(*page.evaluate("""([slug, code]) => { const b = AiPelitKeys.own[slug].keys[code]();
            return b.w ? [b.x + b.w / 2, b.y + b.h / 2] : [b.x, b.y]; }""", [slug, code]))
        page.mouse.down()
        by_finger = page.evaluate("did[0]")
        page.mouse.up()
        assert by_key and by_key == by_finger, code
    page.context.close()


@pytest.mark.games("jaan-alla")
@pytest.mark.alone
def test_the_submarines_own_keys_are_told_right_on_its_buttons(site, browser):
    shutil.copytree(ROOT / "games" / "jaan-alla", site.games / "jaan-alla")
    site.build()
    page = browser.new_context(viewport=SIZE, service_workers="block").new_page()
    page.goto(f"{site.url}games/jaan-alla/{newest('jaan-alla').name}/index.html")
    page.wait_for_function("window.AiPelitKeys && document.readyState === 'complete'", polling=50)
    page.click("#uusi")
    page.click("text=Sukella!")
    shows(page, ["WASD", "Väli", "Q"])
    for key, field in ("Space", "up"), ("q", "down"):
        page.keyboard.down(key)
        assert page.evaluate(f"input.{field}")
        page.keyboard.up(key)
    page.keyboard.down("d")
    assert page.evaluate("input.x") == 1
    page.keyboard.up("d")
    page.evaluate("Object.assign(sub.pos, { x: DOCK.x, y: -10, z: DOCK.z })")     # by the station there is something to do
    page.wait_for_function(f"{TAGS}.includes('Enter')", timeout=5000, polling=50)
    page.keyboard.press("Enter")
    page.wait_for_function("G.paused", timeout=5000, polling=50)
    page.context.close()


@pytest.mark.parametrize("slug, before, more", [
    pytest.param("koulupako", "nearUse = () => ({ id: 'ulko', label: 'Ovi' })", ["E"], marks=[pytest.mark.games("koulupako"), pytest.mark.alone]),
    pytest.param("hiihto", "style = 'luistelu'", ["←", "→"], marks=[pytest.mark.games("hiihto"), pytest.mark.alone]),
    pytest.param("pesis", "mode = () => 'throw'", ["1", "2", "3", "4"], marks=pytest.mark.games("pesis")),
])
def test_a_button_that_comes_later_shows_its_key_too(slug, before, more, site, browser):
    page, errors = start(slug, site, browser)
    page.evaluate("js => (0, eval)(js)", before)
    page.wait_for_function(f"more => more.every(k => {TAGS}.includes(k))", arg=more, timeout=5000, polling=16)
    page.context.close()


# Each: the game stops drawing a button (or all of them) while its round's page stays, and which labels are left.
GONE = {
    "lentokone": ("step = () => {}; p.ground = false", ["WASD", "R · F", "G", "V", "P"]),
    "unohdetut": ("Object.defineProperty(Stage, 'quiet', { get: () => true })", []),
    "kameleontti": ("requestAnimationFrame = () => 0; net = { camera: [0, 0, false, 0, null, 1] }", []),
    "koiralenkki": ("requestAnimationFrame = () => 0; me = null; mode = 'netplay'", []),
    "koulupako": ("requestAnimationFrame = () => 0; for (const [k, v] of [['near', { label: 'Ovi' }], ['dead', { t: 0 }]]) Object.defineProperty(game, k, { get: () => v, set() {} })", ["Väli"]),
    "myrskysaari": ("requestAnimationFrame = () => 0; world.m = Object.keys(MODES).find(m => MODES[m].back); me.out = 1", []),
    "yoajo": ("controls = 'kaksi'", ["A D", "W S", "L"]),
}


@pytest.mark.parametrize("slug", [case(s) for s in GONE])
def test_no_label_where_the_game_draws_no_button(slug, site, browser):
    page, _ = start(slug, site, browser)
    shows(page, LABELS[slug])
    js, left = GONE[slug]
    page.evaluate("js => { (0, eval)(js); }", js)
    shows(page, left)
    page.wait_for_timeout(450)
    assert sorted(page.evaluate(TAGS)) == sorted(left)
    if slug == "yoajo":     # with two thumbs the keys still drive
        for key, down, up in CASES[slug][2]:
            page.keyboard.down(key)
            page.wait_for_function(f"() => !!({down})", timeout=5000, polling=16)
            page.keyboard.up(key)
            page.wait_for_function(f"() => !!({up})", timeout=5000, polling=16)
    page.context.close()


# Where Space presses a button of the game, a click in the middle of the play area does the same.
CLICKS = ["areena", "crossi", "jaalautta", "jalkapallo", "kaahari", "koiralenkki", "koulupako", "lattia-on-laavaa", "lentopallo", "luontokuvaaja", "mohkale",
          "myrskysaari", "orava", "pesis", "unohdetut", "vain-ylos", "vuoristorata"]


@pytest.mark.parametrize("slug", [case(s) for s in CLICKS])
def test_a_click_does_what_space_does(slug, site, browser):
    page, errors = start(slug, site, browser)
    down, up, *before = next(k for k in CASES[slug][2] if k[0] == "Space")[1:]
    set_up(page, before)
    page.mouse.move(640, 300)
    if slug in VIEWS:       # the first click gives the game the mouse
        page.mouse.click(640, 300)
        page.wait_for_function(LOCKED, timeout=5000, polling=16)
    assert not page.evaluate(f"!!({down})")
    page.mouse.down()
    page.wait_for_function(f"() => !!({down})", timeout=5000, polling=16)
    page.mouse.up()
    if up:
        page.wait_for_function(f"() => !!({up})", timeout=5000, polling=16)
    assert errors == []
    page.context.close()


@pytest.mark.parametrize("slug", [case("last-signal")])
def test_a_click_steers_at_the_helm_walks_inside_and_acts_on_a_dive(slug, site, browser):
    page, errors = start(slug, site, browser)
    acts = "G.acts && G.acts[0] && document.querySelector('#act').offsetWidth"
    page.evaluate("window.did = 0; document.querySelector('#act').addEventListener('click', e => { did++; e.stopImmediatePropagation(); }, true)")
    page.mouse.click(640, 300)
    assert page.evaluate("[!!G.subTo, G.mode, did]") == [True, "sub", 0]
    set_up(page, ["G.s.flags.koti = true; openHome()"])     # without the first visit's card
    page.wait_for_function(f"() => G.mode === 'home' && {acts}", timeout=20000, polling=50)
    assert page.evaluate("crew.to") is None
    page.mouse.click(*page.evaluate("""() => {      // three steps along the deck from where the player stands
      const V = G.view, f = Math.abs(sub.face) > 0.2 ? sub.face : sub.dir;
      return [V.ox + V.sc * (sub.x + (crew.x - 3) * f * SS), V.oy + V.sc * (sub.y + crew.y * SS)]; }"""))
    assert page.evaluate("[!!crew.to, G.mode, did]") == [True, "home", 0]
    set_up(page, ["startDive()"])
    page.wait_for_function(f"() => G.mode === 'dive' && {acts}", timeout=20000, polling=50)
    page.mouse.click(640, 300)
    assert page.evaluate("[G.mode, did]") == ["dive", 1]
    assert errors == []
    page.context.close()


@pytest.mark.parametrize("slug", [case("palikkamaa")])
def test_a_click_in_the_block_world_is_a_finger_not_a_jump(slug, site, browser):
    page, errors = start(slug, site, browser)
    page.evaluate("() => { window.taps = 0; const was = tapAt; tapAt = r => { taps++; was(r); }; }")
    page.keyboard.down("KeyW")
    page.wait_for_function("input.my < -0.9", timeout=5000, polling=16)
    page.mouse.click(640, 300)
    assert page.evaluate("[taps, input.jump]") == [1, False]
    yaw = page.evaluate("G.p.yaw")
    page.mouse.down()
    page.mouse.move(760, 300, steps=4)
    assert page.evaluate("G.p.yaw") != yaw
    assert page.evaluate("[input.jump, input.my]") == [False, -1]
    page.mouse.up()
    page.mouse.down()
    page.wait_for_function("input.aim", timeout=5000, polling=16)
    assert not page.evaluate("input.jump")
    page.mouse.up()
    page.keyboard.up("KeyW")
    assert errors == []
    page.context.close()


# ---- The mouse turns the camera ----
# Where each game keeps its view, and what opens and closes something that needs the pointer.
VIEWS = {
    "kameleontti": ("view.yaw", "painting = true", "painting = false"),
    "kirkkis": ("player.a", "phase = 'end'; endT = 99", "phase = 'count'; timer = 60"),
    "koulupako": ("game.yaw", "mode = 'menu'; document.querySelector('#menu').hidden = false", "document.querySelector('#menu').hidden = true; mode = 'play'"),
    "labyrintti": ("game.yaw", "document.querySelector('#menu').hidden = false", "document.querySelector('#menu').hidden = true"),
    "luontokuvaaja": ("trip.yaw", "pause()", "resume()"),
    "mahdoton-talo": ("game.yaw", "document.querySelector('#menu').hidden = false", "document.querySelector('#menu').hidden = true"),
    "myrskysaari": ("me.yaw", "document.querySelector('#menu').hidden = false", "document.querySelector('#menu').hidden = true"),
    "seittisankari": ("cam.yaw", "document.querySelector('#menu').hidden = false", "document.querySelector('#menu').hidden = true"),
    "taksikuski": ("view", "show('tauko')", "show('ajo')"),
    "vain-ylos": ("game.yaw", "document.querySelector('#menu').hidden = false", "document.querySelector('#menu').hidden = true"),
}
LOCKED = "!!document.pointerLockElement"


def test_every_game_with_mouse_look_has_a_case():
    text = (ROOT / "public" / "nappaimet.js").read_text(encoding="utf-8").split("var GAMES = {")[1].split("\n  };")[0]
    parts = re.split(r"^    '?([a-z][a-z-]*)'?: ", text, flags=re.M)
    assert sorted(VIEWS) == sorted(s for s, body in zip(parts[1::2], parts[2::2]) if "look: " in body or body.startswith("jump,"))


@pytest.mark.parametrize("slug", [case(s) for s in VIEWS])
def test_the_mouse_turns_the_view_and_a_menu_gets_the_pointer_back(slug, site, browser):
    shutil.copytree(ROOT / "games" / slug, site.games / slug)
    site.build()
    ctx = browser.new_context(viewport=SIZE, service_workers="block")
    page = ctx.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    begin, runs, _ = CASES[slug]
    yaw, menu, back = VIEWS[slug]
    page.goto(f"{site.url}games/{slug}/{newest(slug).name}/index.html")
    page.wait_for_function("window.AiPelitKeys && document.readyState === 'complete'", polling=50)
    for js in begin:
        page.wait_for_function("js => { try { (0, eval)(js); return true; } catch (e) { return false; } }", arg=js, timeout=15000, polling=100)
    page.wait_for_function(f"() => !!({runs})", timeout=20000, polling=50)
    page.mouse.move(640, 300)
    page.mouse.click(640, 300)
    page.wait_for_function(LOCKED, timeout=5000, polling=16)

    def turns():
        was = page.evaluate(yaw)
        # Sent by hand: under a pointer lock older test browsers (149) report a driven mouse as not moving.
        page.evaluate("for (let i = 0; i < 4; i++) document.dispatchEvent(new MouseEvent('mousemove', { movementX: 15 }))")
        page.wait_for_function(f"was => Math.abs({yaw} - was) > 0.1", arg=was, timeout=5000, polling=16)

    turns()
    page.keyboard.down("KeyW")      # running and looking at once
    turns()
    page.keyboard.up("KeyW")
    page.evaluate("letGo()" if slug != "seittisankari" else "lookPtr = null")   # the game forgets its fingers
    turns()
    page.evaluate(menu)
    page.wait_for_function(f"!({LOCKED})", timeout=5000, polling=16)
    page.evaluate(back)
    page.wait_for_function(LOCKED, timeout=5000, polling=16)
    turns()
    assert errors == []
    ctx.close()


@pytest.mark.parametrize("slug", [case("taksikuski")])
def test_the_taxi_drivers_head_turns_back_when_the_mouse_rests(slug, site, browser):
    page, errors = start(slug, site, browser)
    page.mouse.move(640, 300)
    page.mouse.click(640, 300)
    page.wait_for_function(LOCKED, timeout=5000, polling=16)
    assert page.evaluate("inside")
    page.keyboard.down("KeyW")
    page.wait_for_function("G.taxi.v > 3", timeout=5000, polling=16)
    page.evaluate("for (let i = 0; i < 10; i++) document.dispatchEvent(new MouseEvent('mousemove', { movementX: -15 }))")
    page.wait_for_function("view < -0.3", timeout=5000, polling=16)
    page.wait_for_function("Math.abs(view) < 0.05", timeout=5000, polling=16)
    assert page.evaluate("!!look && mode === 'ajo'"), "the mouse still holds its looking finger down"
    page.keyboard.up("KeyW")
    assert errors == []
    page.context.close()


@pytest.mark.parametrize("slug", [case("luontokuvaaja")])
def test_the_nature_photographer_is_played_with_the_mouse_and_the_keys(slug, site, browser):
    page, errors = start(slug, site, browser)
    page.mouse.move(640, 300)
    page.mouse.click(640, 300)
    page.wait_for_function(LOCKED, timeout=5000, polling=16)
    page.wait_for_timeout(300)
    assert page.evaluate("Math.abs(trip.yaw) + Math.abs(trip.pitch)") < 0.1    # taking the mouse turns nothing
    page.keyboard.down("KeyW")
    page.wait_for_function("trip.speed > SNEAK * 1.5", timeout=5000, polling=16)
    page.keyboard.down("ShiftLeft")     # sneaks: the heart of the game
    page.wait_for_function("trip.speed > SNEAK * 0.5 && trip.speed <= SNEAK * 1.01", timeout=5000, polling=16)
    page.keyboard.up("ShiftLeft")
    page.wait_for_function("trip.speed > SNEAK * 1.5", timeout=5000, polling=16)
    page.keyboard.up("KeyW")
    page.mouse.click(640, 300)
    page.wait_for_function("up", timeout=5000, polling=16)
    shows(page, ["Väli", "E", "P", "Q · R"])
    page.keyboard.down("KeyW")      # walks while the picture is taken
    was = page.evaluate("zoom")
    page.mouse.wheel(0, -100)
    page.wait_for_function("was => zoom > was", arg=was, timeout=5000, polling=16)
    near = page.evaluate("zoom")
    page.mouse.wheel(0, 100)
    page.wait_for_function("near => zoom < near", arg=near, timeout=5000, polling=16)
    page.mouse.click(640, 300)
    page.wait_for_function("trip.film === 11", timeout=5000, polling=16)
    page.wait_for_timeout(400)      # the print on the screen does not take the mouse away
    assert page.evaluate(LOCKED) and page.evaluate("!!stick && !document.getElementById('vedos').hidden")
    page.keyboard.up("KeyW")
    page.evaluate("document.exitPointerLock()")     # as Esc does; then the slider by hand, and the keys again
    page.wait_for_function(f"!({LOCKED})", timeout=5000, polling=16)
    page.click("#zoomi")
    page.keyboard.down("KeyD")
    page.wait_for_function("stick && stick.x > stick.x0 + 40", timeout=5000, polling=16)
    page.keyboard.up("KeyD")
    assert errors == []
    page.context.close()


@pytest.fixture(autouse=True)
def stand_ins_are_only_v1(monkeypatch):
    """rooms/solo.json names real versions (areena/12), which a stand-in game with a v1 only does not have."""
    monkeypatch.setattr(build, "SOLO", {})


# ---- The script itself, on a small page that stands in for Areena ----
PAGE = game_page("Areena", """<canvas id="c" style="position:fixed;inset:0;width:100%;height:100%"></canvas><input id="nimi">
<button id="nappi" style="position:fixed;right:10px;top:10px">Nappi</button>""", """
  var log = [], full = 0, clicks = 0, now = new Map();
  Element.prototype.requestFullscreen = () => { full++; return Promise.resolve(); };
  document.querySelector('#nappi').onclick = () => clicks++;
  const c = document.getElementById('c');
  let mode = 'play', state = 'play', matchFriends = { viewing: false }, padHome = () => ({ x: innerWidth * 0.2, y: innerHeight * 0.7 });
  let buttons = () => [{ k: 'sword', x: innerWidth - 80, y: innerHeight - 80, r: 40 }];
  for (const t of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel']) c.addEventListener(t, e => {
    if (t === 'pointerdown') { c.setPointerCapture(e.pointerId); now.set(e.pointerId, { x0: e.clientX, y0: e.clientY }); }
    const p = now.get(e.pointerId); if (p) { p.x = e.clientX; p.y = e.clientY; }
    if (t === 'pointerup' || t === 'pointercancel') now.delete(e.pointerId);
    log.push(t);
  });
  const stick = () => { const p = [...now.values()].find(p => p.x0 < innerWidth / 2); return p && [Math.sign(Math.round(p.x - p.x0)), Math.sign(Math.round(p.y - p.y0))]; };
  const sword = () => [...now.values()].some(p => p.x0 > innerWidth / 2);
""")


@pytest.fixture(autouse=True)
def no_solo_versions(monkeypatch):
    """The small pages borrow real games' slugs with a v1 only; rooms/solo.json names those games' real versions."""
    monkeypatch.setattr(build, "SOLO", {})


@pytest.fixture
def play(site, browser):
    make_game(site.games, "areena", [PAGE])
    site.build()
    contexts = []

    def open_page(**options):
        ctx = browser.new_context(**{"viewport": SIZE, "service_workers": "block", **options})
        contexts.append(ctx)
        page = ctx.new_page()
        page.goto(f"{site.url}games/areena/v1/index.html")
        page.wait_for_function("window.AiPelitKeys")
        return page

    yield open_page
    for ctx in contexts:
        ctx.close()


def test_stick_and_button_together_each_let_go_by_its_own_key(play):
    page = play()
    page.keyboard.down("d")
    assert page.evaluate("stick()") == [1, 0]
    page.keyboard.down("w")
    assert page.evaluate("stick()") == [1, -1]
    page.keyboard.down("Space")
    assert page.evaluate("[stick(), sword()]") == [[1, -1], True]
    page.keyboard.up("d")
    assert page.evaluate("[stick(), sword()]") == [[0, -1], True]
    page.keyboard.up("w")
    assert page.evaluate("[stick() || null, sword()]") == [None, True]
    page.keyboard.up("Space")
    assert page.evaluate("[now.size, full]") == [0, 0]   # and a key never fills the screen


@pytest.mark.parametrize("event", ["window.dispatchEvent(new Event('blur'))", "window.dispatchEvent(new Event('resize'))",
    "Object.defineProperty(document, 'hidden', { value: true }); document.dispatchEvent(new Event('visibilitychange'))"])
def test_everything_is_let_go_when_the_page_loses_the_keys(play, event):
    page = play()
    page.keyboard.down("d")
    page.keyboard.down("Space")
    assert page.evaluate("now.size") == 2
    page.evaluate(event)
    assert page.evaluate("[now.size, log.includes('pointerup')]") == [0, False]   # cancelled: no button acts
    page.keyboard.up("d")
    page.keyboard.up("Space")
    page.keyboard.down("a")
    assert page.evaluate("stick()") == [-1, 0]


def test_typing_shortcuts_and_page_buttons_keep_their_keys(play):
    page = play()
    page.focus("#nimi")
    page.keyboard.type("wasd wasd")
    assert page.evaluate("[document.querySelector('#nimi').value, log.length]") == ["wasd wasd", 0]
    page.evaluate("document.activeElement.blur()")
    page.keyboard.press("Control+d")
    assert page.evaluate("log.length") == 0
    page.mouse.click(SIZE["width"] - 30, 20)
    assert page.evaluate("clicks") == 1
    page.keyboard.press("Space")        # the mouse clicked it: Space is the game's
    assert page.evaluate("[clicks, log.includes('pointerdown')]") == [1, True]
    page.evaluate("document.activeElement.blur(); log = []")
    while page.evaluate("document.activeElement.id") != "nappi":
        page.keyboard.press("Tab")
    page.keyboard.press("Space")        # reached with Tab: Space is the button's
    assert page.evaluate("[clicks, log.length]") == [2, 0]


def test_a_direction_held_while_a_menu_closes_takes_hold(play):
    page = play()
    page.evaluate("document.body.insertAdjacentHTML('beforeend', '<div id=valikko style=\"position:fixed;inset:0;z-index:9\"></div>')")
    page.keyboard.down("d")
    assert page.evaluate("now.size") == 0
    page.evaluate("document.querySelector('#valikko').remove()")
    page.keyboard.down("d")             # the keyboard repeats a held key
    assert page.evaluate("stick()") == [1, 0]


def test_a_click_hits_beside_the_keys_and_leaves_the_other_buttons_alone(play):
    page = play()
    page.keyboard.down("w")
    page.mouse.move(300, 300)               # the stick's side: a finger there would take the stick
    page.mouse.down()
    assert page.evaluate("[now.size, stick(), sword()]") == [2, [0, -1], True]
    page.mouse.up()
    assert page.evaluate("[now.size, stick(), sword()]") == [1, [0, -1], False]
    page.keyboard.up("w")
    page.click("#nappi")
    assert page.evaluate("[now.size, clicks]") == [0, 1]
    page.evaluate("buttons = () => [{ k: 'sword', x: 1200, y: 640, r: 40 }, { k: 'bow', x: 900, y: 300, r: 30 }]")
    page.mouse.move(910, 310)
    page.mouse.down()
    assert page.evaluate("[...now.values()].map(p => p.x0)") == [910]   # the bow's own press
    page.mouse.up()
    page.mouse.click(300, 300, button="right")
    page.evaluate("buttons = () => []")     # no sword now: a finger as before
    page.mouse.move(300, 300)
    page.mouse.down()
    assert page.evaluate("[...now.values()].map(p => p.x0)") == [300]
    page.mouse.up()
    assert page.evaluate("now.size") == 0


def test_a_touch_is_never_turned_into_the_action(play):
    page = play(has_touch=True)
    page.evaluate("c.addEventListener('pointerdown', e => window.spot = e.clientX)")
    page.touchscreen.tap(300, 300)
    assert page.evaluate("spot") == 300


def test_the_hint_is_for_computers_only_and_takes_no_click(play):
    page = play()
    hint = page.locator("#ai-pelit-keys")
    assert "WASD" in hint.text_content()
    assert hint.evaluate("el => getComputedStyle(el).pointerEvents") == "none"
    hint.wait_for(state="detached", timeout=12000)
    phone = play(viewport={"width": 360, "height": 740}, is_mobile=True, has_touch=True)
    phone.touchscreen.tap(100, 400)
    assert phone.evaluate("[document.querySelector('#ai-pelit-keys'), log.includes('pointerdown'), full > 0]") == [None, True, True]


def test_the_labels_sit_on_the_buttons_and_go_with_them(play):
    page = play()
    shows(page, ["WASD", "Väli"])
    x, y, hidden = page.evaluate("""() => { const e = [...document.querySelectorAll('#ai-pelit-key-labels kbd')].find(e => e.textContent === 'Väli'), r = e.getBoundingClientRect();
      return [r.x + r.width / 2, r.y + r.height / 2, getComputedStyle(e).pointerEvents]; }""")
    assert abs(x - (SIZE["width"] - 50)) < 8 and abs(y - (SIZE["height"] - 110)) < 8 and hidden == "none"
    page.evaluate("buttons = () => []")                 # the game has no such button now
    shows(page, ["WASD"])
    page.evaluate("matchFriends.viewing = true")        # the player only watches
    shows(page, [])
    page.evaluate("matchFriends.viewing = false")
    shows(page, ["WASD"])
    page.evaluate("state = 'room'")                     # between rounds in a friends' room
    shows(page, [])
    page.evaluate("state = 'play'")
    shows(page, ["WASD"])
    page.evaluate("document.body.insertAdjacentHTML('beforeend', '<div id=menu style=\"position:fixed;inset:0\">Valikko</div>')")
    shows(page, [])


def test_a_phone_gets_labels_only_when_a_keyboard_is_used(play):
    page = play(viewport={"width": 360, "height": 740}, has_touch=True, is_mobile=True)
    page.touchscreen.tap(300, 660)
    page.wait_for_timeout(500)
    assert page.evaluate("!document.querySelector('#ai-pelit-key-labels, #ai-pelit-keys')")
    page.keyboard.press("d")                            # a keyboard joined to a tablet
    shows(page, ["WASD", "Väli"])
    page.touchscreen.tap(300, 660)
    shows(page, [])


def test_a_game_outside_the_list_gets_no_keys(site, context):
    make_game(site.games, "shakki", [PAGE])
    site.build()
    page = context.new_page()
    page.goto(f"{site.url}games/shakki/v1/index.html")
    page.wait_for_function("window.AiPelitKeys")
    page.keyboard.press("d")
    page.keyboard.press("Space")
    assert page.evaluate("log.length") == 0


def test_in_a_room_the_keys_work_after_a_click_outside_the_games_frame(site, play, browser):
    page = play()
    page.goto(site.url + "404.html")
    page.set_content("<input id=out><iframe id=f style='width:900px;height:500px'></iframe><script>window.AiPelitRoomShell = {}</script>")
    page.evaluate("document.querySelector('#f').src = '/games/areena/v1/index.html'")
    frame = next(f for f in page.frames if f != page.main_frame)
    frame.wait_for_function("window.AiPelitKeys && window.log")
    page.mouse.click(1000, 650)
    page.keyboard.down("d")
    assert frame.evaluate("stick()") == [1, 0]
    page.keyboard.up("d")
    assert frame.evaluate("now.size") == 0
    page.keyboard.down("d")
    assert frame.evaluate("now.size") == 1
    page.evaluate("window.dispatchEvent(new Event('blur'))")    # another window: the key-up never comes
    assert frame.evaluate("now.size") == 0
    page.keyboard.up("d")
    log = frame.evaluate("log.filter(t => t === 'pointerdown').length")
    page.click("#out")
    page.keyboard.type("d")
    assert frame.evaluate("log.filter(t => t === 'pointerdown').length") == log


def test_the_keys_work_offline(site, browser):
    make_game(site.games, "areena", [PAGE])
    site.build()
    ctx = browser.new_context(viewport=SIZE)
    page = ctx.new_page()
    page.goto(site.url)
    wait_for_worker(page)
    page.goto(f"{site.url}games/areena/v1/index.html")
    page.wait_for_function("window.AiPelitKeys")
    ctx.set_offline(True)
    page.reload()
    page.wait_for_function("window.AiPelitKeys")
    page.keyboard.down("d")
    assert page.evaluate("stick()") == [1, 0]
    ctx.close()
