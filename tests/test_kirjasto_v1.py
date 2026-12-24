"""Kirjastoapulainen v1 (#796): a library helper's working day, from the first book to home.

The rules (world.js is plain functions) are tested in the page on rounds of their own, the rest by
playing with fingers. Case numbers (A1...) are the acceptance cases on the issue."""
import json
import shutil

import pytest

from conftest import ROOT, turn

pytestmark = pytest.mark.alone
URL = "games/kirjasto/v1/"
KEY = "ai-pelit:kirjasto:"
FINGER = """([t, id, x, y]) => document.getElementById('c').dispatchEvent(new PointerEvent(t,
  { pointerId: id, clientX: x, clientY: y, bubbles: true, pointerType: 'touch' }))"""
# The bot walks with the stick, round the furniture and the people (a search over a 0.2 m grid), and
# presses the button: goto(g, ok) goes to the nearest spot where ok(action) holds.
TOOLS = r"""
const Q = 0.2, NX = Math.round(ROOM_W / Q), NZ = Math.round(ROOM_D / Q), kinds = g => g.fx.map(f => f[0]);
const free = (g, x, z) => x > BODY && x < ROOM_W - BODY && z > BODY && z < ROOM_D - BODY && SOLID.every(b => boxDist(x, z, b) > BODY + 0.02)
  && Object.keys(PEOPLE).every(id => { const p = personAt(g, id); return Math.hypot(p[0] - x, p[1] - z) > BODY + 0.3; });
function goto(g, ok) {
  const spot = c => [(c % NX + 0.5) * Q, (Math.floor(c / NX) + 0.5) * Q], from = new Map(), open = [];
  let near = -1, nd = 9;
  for (let c = 0; c < NX * NZ; c++) { const [x, z] = spot(c), d = Math.hypot(x - g.x, z - g.z); if (d < nd && free(g, x, z)) { nd = d; near = c; } }
  from.set(near, -1); open.push(near);
  for (let h = 0; h < open.length; h++) {
    const c = open[h], [x, z] = spot(c);
    if (ok(actionOf({ ...g, x, z }))) {
      const way = []; for (let q = c; q >= 0; q = from.get(q)) way.unshift(spot(q));
      for (const [tx, tz] of way) for (let i = 0; Math.hypot(tx - g.x, tz - g.z) > 0.08; i++) { if (i > 300) return false; const dx = tx - g.x, dz = tz - g.z, d = Math.hypot(dx, dz), k = Math.min(1, d * 4); step(g, dx / d * k, dz / d * k); }
      for (let i = 0; i < 20; i++) step(g, 0, 0);
      return ok(actionOf(g));
    }
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const q = c + dx + dz * NX, [a, b] = spot(q); if (!from.has(q) && Math.abs(a - x) < 1 && q >= 0 && q < NX * NZ && free(g, a, b)) { from.set(q, c); open.push(q); } }
  }
  return false;
}
// Plays g on until phase `stop`. A sentence tells where it got stuck, null: it got there.
function bot(g, stop = 'valmis') {
  for (let n = 0; n < 200 && g.phase !== stop; n++) {
    let want;
    if (g.sit) { getUp(g); continue; }
    if (g.phase === 'koti') { for (let i = 0; i < 1200 && g.phase === 'koti'; i++) step(g, 0, 0); continue; }
    if (shelving(g)) want = held(g).length ? a => a && a.k === 'hylly' && a.i === active(g).genre : a => a && a.k === 'ota';
    else if (g.phase === 'etsi') { const left = PLACES.map((_, i) => i).filter(i => !g.tried.includes(i)); want = a => a && a.k === 'kurkista' && a.i === left[0]; }
    else want = a => a && ['istu', 'anna', 'lahde'].includes(a.k);
    if (!goto(g, want)) return [g.day, g.seed, g.phase, g.x, g.z];
    const b = active(g), a = act(g);
    if (a.k === 'hylly' && DAYS[g.day].row) placeAt(g, b, gapOf(b));
  }
  return g.phase === stop ? null : [g.day, g.seed, 'never done', g.phase];
}
"""
# The same on the screen: jump next to the next thing and use the real buttons.
PLAY = r"""
const jump = (x, z) => { game.x = x; game.z = z; game.vx = game.vz = 0; last = null; };
const settle = () => { banner = 0; show('vaihe', false); hud(); };
"""


def rules(page, body):
    return page.evaluate("() => {" + TOOLS + body + "}")


def screen(page, body):
    return page.evaluate("() => {" + TOOLS + PLAY + body + "}")


def build(site):
    if not (site.games / "kirjasto").exists():
        shutil.copytree(ROOT / "games" / "kirjasto", site.games / "kirjasto")
        site.build()


def open_game(site, context, **saves):
    build(site)
    page = context.new_page()
    # back.js's full screen comes some time after the tap and its resize lifts the fingers.
    page.add_init_script("Element.prototype.requestFullscreen = () => Promise.resolve()")
    page.errors = []
    page.on("pageerror", lambda e: page.errors.append(str(e)))
    page.goto(site.url)
    page.evaluate("s => { for (const k in s) localStorage.setItem(k, s[k]); }", {KEY + k: json.dumps(v) for k, v in saves.items()})
    page.goto(site.url + URL)
    page.wait_for_function("window.G3D && G3D.ready")
    return page


@pytest.fixture
def page(site, context):
    p = open_game(site, context)
    yield p
    assert p.errors == []


def start(page, day=0, seed=5):
    page.evaluate(f"day = {day}; play(true); game = newDay({day}, {seed}); banner = 0; show('vaihe', false); hud()")


def test_a1_the_right_shelf_takes_the_book_and_a_wrong_one_does_not(page):
    out = rules(page, """const g = newDay(0, 3); goto(g, a => a && a.k === 'ota'); act(g);
      const b = active(g), n = held(g).length, wrong = (b.genre + 2) % 6; g.fx = [];
      goto(g, a => a && a.k === 'hylly' && a.i === wrong); act(g); const bad = [kinds(g), b.at, g.miss]; g.fx = [];
      goto(g, a => a && a.k === 'hylly' && a.i === b.genre); act(g); return [n, bad, kinds(g), b.at, g.miss];""")
    assert out == [3, [["vaara"], "kasi", 1], ["hyllyssa"], "hylly", 1]


def test_a1_playing_the_first_book_with_a_thumb_and_the_button(page):
    page.tap("#aloita")
    page.wait_for_function("mode === 'play' && !busy()")
    page.evaluate("game = newDay(0, 5)")
    page.evaluate(FINGER, ["pointerdown", 5, 100, 500])
    page.evaluate(FINGER, ["pointermove", 5, 100, 430])
    page.wait_for_function("document.getElementById('toimi').textContent === 'Ota kirjoja' && !document.getElementById('toimi').hidden")
    page.evaluate(FINGER, ["pointerup", 5, 100, 430])
    assert page.evaluate("game.z < 17.5 && stick === null")
    page.tap("#toimi")
    assert page.locator("#kortit .kortti").count() == 3
    page.tap("#kortit .kortti:nth-child(2)")
    assert page.evaluate("game.pick") == 1
    title = page.evaluate("active(game).title")
    screen(page, "goto(game, a => a && a.k === 'hylly' && a.i === active(game).genre); last = null; hud();")
    page.tap("#toimi")
    assert page.evaluate("game.books.find(b => b.at === 'hylly').title") == title
    page.wait_for_function("document.getElementById('viesti').textContent.includes('Oikea paikka')")


def test_a11_a_mouse_presses_the_button_twice_in_a_row(page):
    start(page)
    def click():
        r = page.locator("#toimi").bounding_box()
        page.mouse.click(r["x"] + r["width"] / 2, r["y"] + r["height"] / 2)
    screen(page, "window.HOLD = true; goto(game, a => a && a.k === 'ota'); settle();")
    click()
    assert page.evaluate("[held(game).length, actPtr]") == [3, None]
    screen(page, "goto(game, a => a && a.k === 'hylly' && a.i === active(game).genre); settle();")
    click()
    assert page.evaluate("game.books.filter(b => b.at === 'hylly').length") == 1


def test_a2_the_meeting_tells_what_is_lost_and_only_then_it_is_searched(page):
    start(page)
    assert screen(page, "const r = bot(game, 'kokous'); game.fx = []; return r;") is None
    # Nothing can be searched before the meeting.
    assert rules(page, "return PLACES.map((_, i) => goto(game, a => a && a.k === 'kurkista' && a.i === i)).some(Boolean);") is False
    screen(page, "goto(game, a => a && a.k === 'istu'); settle();")
    page.tap("#toimi")
    said = []
    while page.locator("#puhe").is_visible():
        said.append(page.inner_text("#puhuja") + ": " + page.inner_text("#puheTeksti"))
        page.tap("#puheOk")
    assert said[1] == "Aaro: Minun sukkani on hävinnyt! Varpaita palelee!"
    assert page.evaluate("PLACES[game.place].clue") in said[2] and "sukan" in said[3]
    assert page.evaluate("game.phase") == "etsi" and "sukka" in page.inner_text("#tehtava")


def test_a3_the_lost_thing_is_found_in_its_place_and_given_back(page):
    out = rules(page, """const g = newDay(0, 11); bot(g, 'etsi'); g.fx = []; const wrong = (g.place + 1) % 10;
      goto(g, a => a && a.k === 'kurkista' && a.i === wrong); act(g); const first = [g.fx[0][0], g.phase]; g.fx = [];
      const again = goto(g, a => a && a.k === 'kurkista' && a.i === wrong);
      goto(g, a => a && a.k === 'kurkista' && a.i === g.place); act(g); const found = [kinds(g), g.phase]; g.fx = [];
      goto(g, a => a && a.k === 'anna'); act(g); return [first, again, found, kinds(g), g.phase];""")
    assert out == [["tyhja", "etsi"], False, [["loytyi"], "vie"], ["kiitos"], "lounas"]


def test_a3_a_wrong_place_tells_warm_or_cold(page):
    out = rules(page, """const say = (place, i) => { const g = newDay(0, 1), b = PLACES[i].box; g.phase = 'etsi'; g.place = place; g.x = b[0]; g.z = b[1]; look_(g, i); return g.fx[0][1]; };
      const k = id => PLACES.findIndex(p => p.id === id); return [say(k('kasvi'), k('akvaario')), say(k('pallo'), k('akvaario')), say(k('sohva'), k('jaakaappi'))];""")
    assert out == ["Polttaa!", "Lämpenee…", "Kylmää!"]


def test_a4_lunch_comes_every_day_between_the_search_and_the_afternoon(page):
    out = rules(page, """return DAYS.map((_, d) => { const g = newDay(d, 4), seen = []; for (const p of PHASES.slice(1)) { if (bot(g, p)) return 'stuck'; seen.push(p + g.books.filter(b => b.at === 'karry').length); } return seen.join(' '); });""")
    assert out == [f"kokous0 etsi0 vie0 lounas0 ip{n} lahto0 koti0 valmis0" for n in (3, 3, 4, 4, 5)]


def test_a4_eating_the_lunch(page):
    start(page)
    screen(page, "bot(game, 'lounas'); game.fx = []; goto(game, a => a && a.k === 'istu'); settle();")
    page.tap("#toimi")
    assert "Makaronilaatikkoa" in page.inner_text("#ruoka")
    bites = 0
    while page.locator("#lounas").is_visible():
        page.tap("#syo")
        bites += 1
    assert bites == 5 and page.evaluate("[game.phase, onCart(game).length]") == ["ip", 3]


def test_a5_home_only_when_every_book_is_shelved(page):
    out = rules(page, """const g = newDay(0, 8), early = []; for (const p of ['aamu', 'kokous', 'etsi', 'vie', 'lounas', 'ip']) { bot(g, p); early.push(goto({ ...g, x: 7, z: 18.4 }, a => a && a.k === 'lahde')); }
      bot(g, 'lahto'); const all = g.books.every(b => b.at === 'hylly'); return [early.some(Boolean), all, goto(g, a => a && a.k === 'lahde')];""")
    assert out == [False, True, True]


def test_a5_a6_the_walk_home_ends_the_day_and_opens_the_next(page):
    start(page)
    screen(page, "bot(game, 'lahto'); game.fx = []; goto(game, a => a && a.k === 'lahde'); settle();")
    page.tap("#toimi")
    page.wait_for_function("mode === 'end'", timeout=20000)
    assert page.inner_text("#endTahdet") == "⭐⭐⭐" and "Kotona" in page.inner_text("#end h1")
    assert page.evaluate(f"[localStorage.getItem('{KEY}paiva'), localStorage.getItem('{KEY}tahdet'), localStorage.getItem('{KEY}kesken')]") == ["2", '{"1":3}', "null"]
    page.tap("#valikko")
    assert page.evaluate("[game, last]") == [None, None]   # the menu's helper stands inside, not at the home door
    assert page.evaluate("[...document.querySelectorAll('#paivat button')].map(b => b.disabled)") == [False, False, True, True, True]
    page.tap("#aloita")
    assert page.evaluate("game.day") == 1


def test_a6_stars_come_from_the_mistakes_alone(page):
    assert page.evaluate("[0, 1, 2, 4, 5, 30].map(starsFor)") == [3, 3, 2, 2, 1, 1]
    # Standing still for ten minutes costs nothing.
    assert rules(page, "const g = newDay(0, 2); for (let i = 0; i < 36000; i++) step(g, 0, 0); return [g.phase, g.miss, clock(g), bot(g)];") == ["aamu", 0, "8.00", None]


def test_a7_the_alphabet_ends_with_the_finnish_letters(page):
    assert page.evaluate("['Öhman', 'Aalto', 'Åberg', 'Ylinen', 'Äijälä', 'Zeus'].sort(byAbc)") == ["Aalto", "Ylinen", "Zeus", "Åberg", "Äijälä", "Öhman"]
    # The right gap is the only right one, and the label shows enough letters to tell.
    bad = rules(page, """const bad = []; for (let d = 1; d < 5; d++) for (let s = 1; s <= 200; s++) for (const b of newDay(d, s * 77).books) {
      const g = { day: d }, all = [...b.row, b.author].map(n => label(g, n)); if (new Set(all).size !== all.length) bad.push(all);
      const line = b.row.slice(); line.splice(gapOf(b), 0, b.author); for (let i = 1; i < line.length; i++) if (abcKey(line[i - 1]) >= abcKey(line[i])) bad.push(line); } return bad;""")
    assert bad == []


def test_a7_a_wrong_gap_is_marked_and_the_right_one_takes_the_book(page):
    start(page, day=1)
    screen(page, "goto(game, a => a && a.k === 'ota'); act(game); game.fx = []; goto(game, a => a && a.k === 'hylly' && a.i === active(game).genre); settle();")
    page.tap("#toimi")
    gaps = page.locator("#riviHylly button")
    assert gaps.count() == 4 and page.evaluate("Math.min(...[...document.querySelectorAll('#riviHylly button')].map(b => b.getBoundingClientRect().width)) >= 28")
    right = page.evaluate("gapOf(row)")
    gaps.nth((right + 1) % 4).tap()
    assert page.evaluate("[game.miss, row !== null]") == [1, True] and gaps.nth((right + 1) % 4).is_disabled()
    gaps.nth(right).tap()
    assert page.evaluate("[game.miss, row, game.books.filter(b => b.at === 'hylly').length]") == [1, None, 1]


def test_a7_from_thursday_the_card_tells_only_the_name_until_a_mistake(page):
    start(page, day=3)
    screen(page, "goto(game, a => a && a.k === 'ota'); act(game); game.fx = []; hud();")
    card = page.locator("#kortit .kortti").first
    genre = page.evaluate("GENRES[active(game).genre].name")
    assert genre not in card.inner_text()
    screen(page, "goto(game, a => a && a.k === 'hylly' && a.i !== active(game).genre); act(game); events();")
    assert genre in card.inner_text() and genre in page.inner_text("#viesti")


def test_a8_the_hamster_runs_once_on_friday(page):
    out = rules(page, """return [1, 2, 3, 4, 5, 6].map(s => { const g = newDay(4, s); bot(g, 'etsi'); g.fx = []; const p0 = g.place;
      goto(g, a => a && a.k === 'kurkista' && a.i === p0); act(g); const ran = [kinds(g).join(), g.phase, g.place !== p0]; g.fx = [];
      goto(g, a => a && a.k === 'kurkista' && a.i === g.place); act(g); return [...ran, kinds(g).join(), g.phase].join(' '); });""")
    assert set(out) == {"karkasi etsi true loytyi vie"}


@pytest.mark.parametrize("day", range(5))
def test_a9_every_random_day_can_be_walked_through(page, day):
    assert rules(page, f"const bad = []; for (let s = 1; s <= 30; s++) {{ const g = newDay({day}, s * 7919), r = bot(g); if (r || g.miss) bad.push(r || g.miss); }} return bad;") == []


def test_a10_a_reload_goes_on_from_the_same_spot(site, page):
    start(page, day=0)
    # HOLD stops the once-a-second save: only leaving the page can save this.
    screen(page, "window.HOLD = true; bot(game, 'etsi'); game.fx = []; jump(7, 14.25);")
    want = page.evaluate("[game.phase, game.place, game.x.toFixed(2), game.books.map(b => b.at).join()]")
    assert want[0] == "etsi" and want[2] == "7.00"
    page.goto(site.url + URL)
    page.wait_for_function("G3D.ready")
    assert "maanantai" in page.inner_text("#jatka")
    page.tap("#jatka")
    assert page.evaluate("[game.phase, game.place, game.x.toFixed(2), game.books.map(b => b.at).join()]") == want


def test_a10_hiding_the_page_saves_the_day(page):
    start(page)
    saved = screen(page, f"""window.HOLD = true; bot(game, 'etsi'); game.fx = []; jump(7, 14.25); const read = () => JSON.parse(localStorage.getItem('{KEY}kesken'));
      const before = read().phase; Object.defineProperty(document, 'hidden', {{ value: true, configurable: true }}); document.dispatchEvent(new Event('visibilitychange'));
      return [before, read().phase, read().z];""")
    assert saved == ["aamu", "etsi", 14.25]


@pytest.mark.parametrize("phase", ["kokous", "lounas"])
def test_a10_a_reload_at_the_table_sits_down_again(site, page, phase):
    start(page)
    screen(page, f"bot(game, '{phase}'); game.fx = []; goto(game, a => a && a.k === 'istu'); settle(); act(game); events();")
    page.goto(site.url + URL)
    page.wait_for_function("G3D.ready")
    page.tap("#jatka")
    page.wait_for_function("!document.getElementById('toimi').hidden")
    page.tap("#toimi")
    assert page.locator("#puhe" if phase == "kokous" else "#lounas").is_visible()


@pytest.mark.parametrize("kesken", ["x", 5, [], {"v": 1}, {"v": 1, "day": 9}])
def test_a10_a_broken_save_gives_a_clean_menu(site, context, kesken):
    page = open_game(site, context, kesken=kesken, paiva="hui", tahdet=[1])
    assert page.locator("#aloita").is_visible() and page.locator("#jatka").is_hidden()
    page.tap("#aloita")
    assert page.evaluate("game.day") == 0 and page.errors == []


def test_a10_turning_the_phone_keeps_the_day_and_lifts_the_thumb(page):
    start(page)
    page.evaluate(FINGER, ["pointerdown", 5, 100, 500])
    page.evaluate(FINGER, ["pointermove", 5, 150, 500])
    seed = page.evaluate("game.seed")
    turn(page, {"width": 740, "height": 360})
    page.wait_for_function("LAND")
    assert page.evaluate("[mode, game.seed, stick]") == ["play", seed, None]


@pytest.mark.parametrize("w,h", [(360, 640), (360, 740), (390, 844), (740, 360)])
def test_a11_everything_fits_the_screen(page, w, h):
    turn(page, {"width": w, "height": h})
    page.wait_for_function(f"innerWidth === {w} && innerHeight === {h} && LAND === {str(w > h).lower()}")
    fits = """ids => ids.filter(id => { const r = document.getElementById(id).getBoundingClientRect();
      return !r.width || r.left < -0.5 || r.top < -0.5 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5; })"""
    assert page.evaluate(fits, ["aloita", "asu", "paivat"]) == []
    start(page, day=4)
    screen(page, "goto(game, a => a && a.k === 'ota'); act(game); game.fx = []; goto(game, a => a && a.k === 'hylly' && a.i === active(game).genre); settle();")
    assert page.evaluate(fits, ["tila", "kortit", "toimi", "tauko"]) == []
    page.tap("#toimi")
    assert page.evaluate(fits, ["riviHylly", "riviKirja", "riviPois"]) == []
    page.tap("#riviPois")
    page.evaluate("bites = 5; eat(true)")
    assert page.evaluate(fits, ["lautanen", "syo"]) == []
    page.evaluate("closePanels(); talk([['Olli', PLACES[1].clue + PLACES[4].clue]], () => {})")
    assert page.evaluate(fits, ["puhe", "puheOk"]) == []
    page.evaluate("closePanels(); game.phase = 'valmis'; finish()")
    assert page.evaluate(fits, ["seuraava", "uudestaan", "valikko", "endNote"]) == []


def test_a12_a_phone_without_3d_gets_a_note(site, context):
    build(site)
    page = context.new_page()
    page.add_init_script("HTMLCanvasElement.prototype.getContext = (old => function (k, ...a) { return /webgl/.test(k) ? null : old.call(this, k, ...a); })(HTMLCanvasElement.prototype.getContext)")
    page.goto(site.url + URL)
    page.wait_for_function("!document.getElementById('vika').hidden")
    assert "3D-kuvaa" in page.inner_text("#vika")
