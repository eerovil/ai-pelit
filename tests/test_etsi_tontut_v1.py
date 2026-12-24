import json
import shutil

import pytest

from conftest import ROOT, turn

URL = "games/etsi-tontut/v1/"
SIZES = [(360, 640), (360, 740), (390, 844), (740, 360)]


@pytest.fixture
def game(site, browser):
    """Open the game on a touch phone of a given size."""
    shutil.copytree(ROOT / "games" / "etsi-tontut", site.games / "etsi-tontut")
    site.build()
    contexts, pages = [], []

    def start(size=(360, 740)):
        ctx = browser.new_context(viewport={"width": size[0], "height": size[1]}, has_touch=True, is_mobile=True)
        contexts.append(ctx)
        page = ctx.new_page()
        page.errors = []
        page.on("pageerror", lambda e: page.errors.append(str(e)))
        page.goto(site.url + URL)
        page.wait_for_selector("#paikat button")
        pages.append(page)
        return page

    yield start
    errors = [e for p in pages for e in p.errors]
    for ctx in contexts:
        ctx.close()
    assert errors == []


def screen_spot(page, i):
    return page.evaluate("""i => { const f = Peli.state.elves[i], m = Peli.shown(f), L = Peli.layout, b = kuva.getBoundingClientRect();
      return [b.left + (m.x + (f.room && L.wide ? 600 : 0)) * L.k, b.top + (m.y + (f.room && !L.wide ? 500 : 0)) * L.k]; }""", i)


def tap_elf(page, i):
    page.touchscreen.tap(*screen_spot(page, i))


def hiding(page):
    return page.evaluate("Peli.state.elves.map((f, i) => f.by < 0 ? i : -1).filter(i => i >= 0)")


def play_out(page):
    for i in hiding(page):
        if i in hiding(page):
            tap_elf(page, i)
    page.wait_for_selector("#loppu:not([hidden])")


@pytest.mark.parametrize("size", SIZES)
@pytest.mark.parametrize("hard", [False, True])
def test_every_place_is_played_through_by_tapping_on_every_screen(game, size, hard):
    page = game(size)
    if hard:
        page.tap("[data-taso=vaikea]")
    page.tap("[data-paikka='0']")
    for place in range(5):
        assert page.evaluate("[Peli.state.place, Peli.state.hard]") == [place, hard]
        for i in range(8):
            tap_elf(page, i)
            assert page.evaluate("i => Peli.state.elves[i].by", i) == 0
        page.wait_for_selector("#loppu:not([hidden])")
        page.tap("#seuraava")
    assert page.evaluate("Object.values(Peli.save.done)") == [1] * 5


@pytest.mark.parametrize("size", SIZES)
def test_every_screen_fits_without_scrolling(game, size):
    page = game(size)
    fits = """sel => { return [...document.querySelectorAll(sel)].filter(e => { const r = e.getBoundingClientRect();
        return r.width && (r.left < 0 || r.top < 0 || r.right > innerWidth + .5 || r.bottom > innerHeight + .5 || e.scrollWidth > e.clientWidth + 1); }).map(e => e.id || e.textContent); }"""
    page.tap("[data-pelaajat='4']")
    assert page.evaluate(fits, "#sisus, #sisus button, #selitys, h1") == []
    page.tap("[data-paikka='1']")
    # Every message takes at most two lines, so the bar holds it.
    line = "getComputedStyle(viesti).lineHeight.replace('px', '') * 2 + 1"
    height = "viesti.getBoundingClientRect().height"
    assert page.evaluate(f"{height} <= {line}")
    tap_elf(page, 0)
    assert page.evaluate(f"{height} <= {line}")
    for text in ["Keltaiset etsivät ensin.", "Löytyi, +2! Nyt keltaiset.", "Etsi 8 tonttua ja napauta!", "Ei tonttua siinä. Etsi rauhassa!", "Joku piileskelee renkaan sisällä."]:
        assert page.evaluate(f"t => {{ viesti.textContent = t; return {height} <= {line}; }}", text), text
    assert page.evaluate(fits, "#kuva, #ylos, #alas, #alas button, #viesti, #joukkueet, #maara") == []
    page.tap("#vihje")
    assert page.evaluate(fits, "#alas, #viesti, #alas button") == []
    play_out(page)
    assert page.evaluate(fits, "#kortti, #kortti button, .rivi, #juttu") == []


def test_every_hiding_place_is_big_enough_and_apart_from_the_others(game):
    page = game((360, 640))
    bad = page.evaluate("""() => { const bad = [];
      Kuvat.PLACES.forEach((p, n) => { Peli.start(n); const k = Peli.layout.k;
        p.rooms.forEach((room, r) => { const all = room.spots.map((_, spot) => Peli.shown({ room: r, spot }));
          if (all.length < 8) bad.push([p.id, r, 'too few']);
          all.forEach((a, i) => {
            if (a.h * 2 * k < 20) bad.push([p.id, r, i, 'small', a.h * 2 * k]);
            if (a.x < 15 || a.x > 585 || a.y - a.h < 0 || a.y + a.h > 500) bad.push([p.id, r, i, 'outside']);
            all.slice(0, i).forEach((b, j) => { if (Math.hypot(a.x - b.x, a.y - b.y) < 48) bad.push([p.id, r, i, j, 'close']); });
          }); }); });
      return bad; }""")
    assert bad == []


def test_the_next_round_of_a_place_hides_the_elves_elsewhere(game):
    page = game()
    rounds = page.evaluate("[1, 2].map(() => { Peli.start(0); return Peli.state.elves.map(f => f.room + ':' + f.spot); })")
    assert len(set(rounds[0])) == len(set(rounds[1])) == 8
    assert not set(rounds[0]) & set(rounds[1])


def test_a_miss_a_drag_and_waiting_cost_nothing(game):
    page = game()
    page.tap("[data-pelaajat='2']")
    page.tap("[data-paikka='0']")
    before = page.evaluate("JSON.stringify(Peli.state)")
    # A point of the picture far from every elf.
    x, y = page.evaluate("""() => { const b = kuva.getBoundingClientRect(), L = Peli.layout;
      for (let y = b.top + 5; y < b.bottom; y += 10) for (let x = b.left + 5; x < b.right; x += 10)
        if (Peli.state.elves.every(f => { const m = Peli.shown(f); return Math.hypot(b.left + m.x * L.k - x, b.top + (m.y + f.room * 500) * L.k - y) > 85; })) return [x, y]; }""")
    page.touchscreen.tap(x, y)
    assert "Ei tonttua" in page.inner_text("#viesti")
    sx, sy = screen_spot(page, 0)
    page.mouse.move(sx, sy); page.mouse.down(); page.mouse.move(sx + 90, sy); page.mouse.move(sx, sy); page.mouse.up()
    assert page.evaluate("JSON.stringify(Peli.state)") == before


def test_a_shaky_finger_beside_the_elf_still_finds_it(game):
    page = game()
    page.tap("[data-paikka='0']")
    page.evaluate("Peli.state.elves.forEach((f, i) => { f.room = i < 4 ? 0 : 1; f.spot = i % 4; }); Peli.showRound()")
    x, y = screen_spot(page, 0)
    page.mouse.move(x - 25, y - 10); page.mouse.down(); page.mouse.move(x - 5, y + 10); page.mouse.up()
    assert page.evaluate("Peli.state.elves[0].by") == 0


def test_teams_take_turns_and_a_hint_halves_the_points(game):
    page = game()
    page.tap("[data-pelaajat='2']")
    page.tap("[data-paikka='2']")
    tap_elf(page, 0)
    assert page.evaluate("[Peli.state.turn, Peli.state.points]") == [1, [2, 0]]
    assert "vihreät" in page.inner_text("#viesti")
    # A double tap on the elf just found does not play the next team's turn.
    tap_elf(page, 0)
    assert page.evaluate("[Peli.state.turn, Peli.state.points]") == [1, [2, 0]]
    page.tap("#vihje")
    assert page.evaluate("[Peli.state.hint, document.querySelectorAll('.vihje').length]") == [1, 1]
    page.tap("#vihje")
    assert page.is_disabled("#vihje")
    tap_elf(page, page.evaluate("Peli.state.target"))
    assert page.evaluate("[Peli.state.turn, Peli.state.points, Peli.state.hint]") == [0, [2, 1], 0]
    play_out(page)
    assert page.locator(".rivi").count() == 2
    assert page.evaluate("Peli.state.points") == [8, 7]


def test_the_wide_hint_ring_holds_its_elf(game):
    page = game()
    page.tap("[data-paikka='0']")
    bad = page.evaluate("""() => { const bad = [];
      Kuvat.PLACES.forEach((p, n) => p.rooms.forEach((room, r) => room.spots.forEach((_, spot) => {
        Peli.start(n); const s = Peli.state; s.elves[0] = { room: r, spot, by: -1 }; s.target = 0;
        document.getElementById('vihje').click();
        const c = document.querySelector('.vihje'), m = Peli.shown(s.elves[0]);
        if (Math.hypot(c.getAttribute('cx') - m.x, c.getAttribute('cy') - m.y) + m.h > +c.getAttribute('r')) bad.push([p.id, r, spot]);
      }))); return bad; }""")
    assert bad == []


def test_a_reload_and_a_turn_of_the_phone_keep_the_round(game):
    page = game()
    page.tap("[data-pelaajat='3']")
    page.tap("[data-paikka='3']")
    tap_elf(page, 5)
    before = page.evaluate("JSON.stringify(Peli.state)")
    turn(page, {"width": 740, "height": 360})
    page.wait_for_function("Peli.layout.wide")
    assert page.evaluate("JSON.stringify(Peli.state)") == before
    page.reload()
    page.wait_for_function("Peli.state && Peli.layout.wide")
    assert page.evaluate("JSON.stringify(Peli.state)") == before
    play_out(page)
    page.reload()
    page.wait_for_selector("#loppu:not([hidden])")
    page.tap("#lopusta")
    page.reload()
    assert page.is_visible("#valikko") and page.evaluate("Peli.save.done") == {"paja": 1}


def test_leaving_right_after_the_last_elf_shows_no_old_result(game):
    page = game()
    page.tap("[data-paikka='0']")
    for i in range(8):
        tap_elf(page, i)
    page.tap("#valikkoon")
    page.tap("[data-paikka='1']")
    page.wait_for_timeout(1700)
    assert page.is_hidden("#loppu") and len(hiding(page)) == 8


@pytest.mark.parametrize("teams", [2, 3, 4])
def test_every_team_gets_as_many_turns(game, teams):
    page = game()
    page.tap(f"[data-pelaajat='{teams}']")
    page.tap("[data-paikka='1']")
    play_out(page)
    turns = page.evaluate("Peli.state.points.map((_, t) => Peli.state.elves.filter(f => f.by === t).length)")
    assert len(turns) == teams and len(set(turns)) == 1


@pytest.mark.parametrize("bad", ["{", "null", "5", '{"place":9}', '{"place":0,"players":1,"turn":0,"points":[0],"elves":[]}'])
def test_a_broken_save_opens_the_menu(game, bad):
    page = game()
    page.evaluate("v => { localStorage.setItem('ai-pelit:etsi-tontut:kierros', v); localStorage.setItem('ai-pelit:etsi-tontut:tallenne', v); }", bad)
    page.reload()
    page.tap("[data-paikka='0']")
    assert len(hiding(page)) == 8
    assert json.loads(page.evaluate("localStorage.getItem('ai-pelit:etsi-tontut:kierros')"))["place"] == 0


def test_a_still_picture_changes_nothing_on_the_page(game):
    page = game()
    page.tap("[data-paikka='4']")
    page.wait_for_timeout(300)
    assert page.evaluate("""() => new Promise(done => { let n = 0; new MutationObserver(m => n += m.length).observe(document.getElementById('peli'), { subtree: true, childList: true, attributes: true, characterData: true });
      setTimeout(() => done(n + document.getAnimations().length), 500); })""") == 0
