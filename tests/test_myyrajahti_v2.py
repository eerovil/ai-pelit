"""Myyräjahti (#897): a whack-a-mole alone, and in one shared garden where the quickest blow gets the points."""
import shutil

import pytest

from conftest import ROOT
from test_rooms_lib import join, make_room, phones  # noqa: F401 (fixture)

PATH = "myyrajahti/v2/"
KEY = "ai-pelit:myyrajahti:paras"
# The test runs the clock itself: no frame moves the round on.
FREEZE = "cancelAnimationFrame(frameId); frame = () => {};"
TO = "ms => { while (G && !G.done && G.clock < ms) { step(Math.min(50, ms - G.clock)); if (!G.done) draw(); } }"


@pytest.fixture
def page(site, context):
    site.build(ROOT / "games")
    p = context.new_page()
    p.errors = []
    p.on("pageerror", lambda e: p.errors.append(str(e)))
    p.set_viewport_size(dict(width=360, height=740))
    p.add_init_script("Element.prototype.requestFullscreen = undefined; localStorage.setItem('ai-pelit:_pelaaja:kysytty', 'true')")
    yield p
    assert not p.errors


def solo(p):
    p.tap("#solo")
    p.evaluate(FREEZE)


def whack(p, hole):
    """A finger on the hole itself."""
    b = p.locator(".hole").nth(hole).bounding_box()
    p.touchscreen.tap(b["x"] + b["width"] / 2, b["y"] + b["height"] / 2)


def test_solo_from_shelf_to_second_round(site, page):
    page.goto(site.url)
    page.tap('.shelf-row[data-slug="myyrajahti"] a.play')
    page.wait_for_selector("#solo")
    page.wait_for_function("!!window.AiPelitScores")
    submitted = page.evaluate("window.sent = []; AiPelitScores.submit = s => sent.push(s); sent")
    assert submitted == []
    solo(page)
    whack(page, 0)
    assert page.evaluate("[G.huti < 0, G.score.solo, G.garden.slice(0, 3).map(c => c.kind)]") == [True, 0, ["mole"] * 3]
    points = 0
    for kind, pts in [("mole", 10), ("gold", 30), ("hedgehog", -20)]:
        c = page.evaluate("k => G.garden.find(c => c.kind === k && c.t > G.clock)", kind)
        page.evaluate(TO, c["t"] + 300)
        whack(page, c["hole"])
        points += pts
        assert page.evaluate("G.score.solo") == points
        whack(page, c["hole"])  # the same critter once more
        assert page.evaluate("[G.score.solo, el('points').textContent]") == [points, str(points)]
    page.evaluate(TO, 70000)
    assert page.inner_text("#result") == f"{points} p"
    assert "Uusi ennätys" in page.inner_text("#title")
    assert page.evaluate("k => [localStorage.getItem(k), sent]", KEY) == [str(points), [points]]
    page.tap("#again")
    page.evaluate(FREEZE)
    assert page.evaluate("[G.score.solo, G.hits, G.clock < 0, el('end').hidden]") == [0, 0, True, True]
    # A round with nothing hit leaves the record and the list alone.
    page.evaluate(TO, 70000)
    assert page.inner_text("#result") == "0 p"
    assert page.evaluate("k => [localStorage.getItem(k), sent.length]", KEY) == [str(points), 1]
    page.tap("#home")
    assert f"{points} p" in page.inner_text("#best")


def test_hedgehog_never_takes_below_zero_and_an_empty_hole_holds_the_hammer(site, page):
    page.goto(site.url + "games/" + PATH)
    solo(page)
    hog = page.evaluate("G.garden.find(c => c.kind === 'hedgehog')")
    page.evaluate(TO, hog["t"] + 300)
    whack(page, hog["hole"])
    assert page.evaluate("[G.score.solo, G.taken[%d]]" % hog["n"]) == [0, "solo"]
    c = page.evaluate("G.garden.find(c => c.t > G.clock + 2000 && c.kind === 'mole')")
    page.evaluate(TO, c["t"] + 200)
    empty = page.evaluate("c => holes.findIndex((h, i) => !G.garden.some(d => d.hole === i && Math.abs(d.t - c.t) < 4000))", c)
    if empty < 0:
        empty = page.evaluate("holes.findIndex((h, i) => !G.garden.some(d => d.hole === i && G.clock >= d.t && G.clock <= d.t + d.up + LATE))")
    whack(page, empty)
    whack(page, c["hole"])
    assert page.evaluate("G.score.solo") == 0
    page.evaluate("step(HUTI)")
    whack(page, c["hole"])
    assert page.evaluate("G.score.solo") == 10


def test_a_hedgehog_says_hands_off_and_a_round_is_forty_seconds(site, page):
    """Eero: it was not clear enough that the hedgehog must not be hit, and the round was too long."""
    page.goto(site.url + "games/" + PATH)
    assert "ÄLÄ LYÖ!" in page.inner_text("#guide") and "älä osu siiliin" in page.inner_text("#menu")
    solo(page)
    page.evaluate("draw()")
    assert page.inner_text("#time") == "⏱ 40"
    hogs = page.evaluate("G.garden.filter(c => c.kind === 'hedgehog')")
    for i, hog in enumerate(hogs[:4]):
        page.evaluate(TO, hog["t"] + 300)
        hole = page.locator(".hole").nth(hog["hole"])
        assert "no" in hole.get_attribute("class").split()
        assert hole.locator("b").is_visible() == (i < 3)
        # No other hole carries the red ring unless a hedgehog is up in it.
        assert page.evaluate("""holes.every((h, i) => h.box.classList.contains('no') === G.garden.some(c =>
            c.kind === 'hedgehog' && c.hole === i && G.clock > c.t && G.clock < c.t + c.up))""")
    whack(page, hog["hole"])
    page.evaluate("draw()")
    assert page.evaluate("[el('play').classList.contains('ouch'), holes[%d].box.classList.contains('no')]" % hog["hole"]) == [True, False]


def test_lazy_play_does_not_pay(site, page):
    """Nothing 0; hammering every hole far less than a person who looks, over many gardens."""
    page.goto(site.url + "games/" + PATH)
    r = page.evaluate("""() => {
      const out = {idle: [], sweep: [], slow: [], person: [], most: []};
      for (let seed = 1; seed <= 40; seed++) {
        const garden = makeGarden(seed, 1);
        out.most.push(garden.reduce((s, c) => s + Math.max(0, POINTS[c.kind]), 0));
        for (const how of ['idle', 'sweep', 'slow', 'person']) {
          const ref = new Referee(garden, ['a'], 0);
          let ready = 0, hole = 0;
          for (let ms = 0; ms < ROUND; ms += 10) {
            if (how === 'idle' || ms < ready) continue;
            const live = c => !ref.taken[c.n] && ms >= c.t && ms <= c.t + c.up + LATE;
            if (how === 'sweep') {
              const c = garden.find(c => c.hole === hole && live(c));
              ready = ms + (c ? 100 : HUTI);
              if (c) ref.claim('a', c.n, ms - c.t, ms);
              hole = (hole + 1) % HOLES;
            } else {
              // Sees a critter after 0.45 s (the slow one 0.8 s) and moves the finger for 0.25 s between blows.
              const c = garden.find(c => c.kind !== 'hedgehog' && live(c) && ms >= c.t + (how === 'slow' ? 800 : 450));
              if (c) { ref.claim('a', c.n, ms - c.t, ms); ready = ms + 250; }
            }
            ref.settle(ms);
          }
          out[how].push(ref.score.a);
        }
      }
      const mean = a => a.reduce((x, y) => x + y) / a.length;
      return Object.fromEntries(Object.entries(out).map(([k, a]) => [k, {mean: mean(a), max: Math.max(...a), min: Math.min(...a)}]));
    }""")
    print(r)
    assert r["idle"]["max"] == 0
    assert r["sweep"]["max"] < r["person"]["min"] * .6
    assert r["slow"]["max"] < r["person"]["min"]  # speed pays
    assert r["person"]["max"] <= r["most"]["max"]


def test_gardens_are_fair_for_every_count(site, page):
    page.goto(site.url + "games/" + PATH)
    bad = page.evaluate("""() => {
      const bad = [];
      for (let players = 1; players <= 8; players++) for (let seed = 0; seed < 60; seed++) {
        const g = makeGarden(seed, players), until = Array(HOLES).fill(-1);
        if (JSON.stringify(g) !== JSON.stringify(makeGarden(seed, players))) bad.push('differs');
        g.forEach((c, i) => {
          if (c.n !== i || c.t <= until[c.hole] || c.up < 550 || c.t + c.up > ROUND || (i && c.t < g[i - 1].t)) bad.push([players, seed, i]);
          until[c.hole] = c.t + c.up;
        });
        if (g.length < 60) bad.push(['few', players, g.length]);
      }
      return bad.slice(0, 5);
    }""")
    assert bad == []


@pytest.mark.parametrize("width,height", [(360, 640), (360, 740), (740, 360)])
def test_screens_fit_and_a_turn_keeps_the_round(site, page, width, height):
    page.set_viewport_size(dict(width=width, height=height))
    page.goto(site.url + "games/" + PATH)
    inside = """sel => [...document.querySelectorAll(sel)].every(n => { const b = n.getBoundingClientRect();
      return b.width > 0 && b.left >= 0 && b.top >= 0 && b.right <= innerWidth && b.bottom <= innerHeight; })"""
    assert page.evaluate(inside, "#menu h1, #menu button, #guide, #ai-pelit-tulokset-nappi")
    solo(page)
    page.evaluate(TO, 5000)
    page.set_viewport_size(dict(width=height, height=width))
    page.wait_for_function("getComputedStyle(el('field')).gridTemplateColumns.split(' ').length === (innerWidth > innerHeight ? 4 : 3)")
    page.wait_for_function("holes[0].box.offsetWidth <= holes[0].cell.offsetWidth && holes[0].box.offsetHeight <= holes[0].cell.offsetHeight")
    assert page.evaluate("G.clock") == 5000
    assert page.evaluate(inside, ".hole, #top")
    c = page.evaluate("G.garden.find(c => c.t > G.clock && c.kind === 'mole')")
    page.evaluate(TO, c["t"] + 300)
    whack(page, c["hole"])
    assert page.evaluate("G.score.solo") == 10
    page.evaluate(TO, 70000)
    assert page.evaluate(inside, "#end button, #result, #title")


# ---- With friends ----
def room(phones, n):  # noqa: F811
    shutil.copytree(ROOT / "games/myyrajahti", phones.site.games / "myyrajahti")
    phones.site.build()
    host, code = make_room(phones, PATH)
    pages = [host] + [join(phones, f"Testi {i}", code, PATH) for i in range(1, n)]
    begin(pages)
    return pages


def begin(pages):
    pages[0].wait_for_function(f"R.members.filter(m => m.on).length === {len(pages)}")
    pages[0].tap("#aipr-start")
    for p in pages:
        p.wait_for_function("G && !G.done && G.players.length === %d" % len(pages))
        p.evaluate(FREEZE)


def move(pages, ms):
    """Every phone's clock at `ms`, the host's first, and its word heard by all."""
    pages[0].evaluate(TO, ms)
    pages[0].evaluate("sync()")
    for p in pages[1:]:
        p.wait_for_function("ms => G.clock >= ms", arg=ms)
        p.evaluate("draw()")


def pick(host, kind, after):
    return host.evaluate("([k, t]) => G.garden.find(c => c.kind === k && c.t > t)", [kind, after])


@pytest.mark.parametrize("count", [2, 3, 8])
def test_one_garden_one_result_and_a_new_round(phones, count):  # noqa: F811
    pages = room(phones, count)
    host = pages[0]
    gardens = [p.evaluate("JSON.stringify(G.garden)") for p in pages]
    assert len(set(gardens)) == 1
    assert host.evaluate("[...document.querySelectorAll('.hole')].every(n => n.getBoundingClientRect().bottom <= innerHeight)")
    # The names stay clear of the room's microphone, which floats at their right end.
    assert host.evaluate("[...document.querySelectorAll('#names span')].every(n => n.getBoundingClientRect().right <= innerWidth - 60)")
    # Each phone in turn gets a mole of its own; the last one also a golden one.
    after = 0
    for i, p in enumerate(pages):
        c = pick(host, "mole", after)
        after = c["t"] + c["up"]
        move(pages, c["t"] + 300)
        whack(p, c["hole"])
        host.wait_for_function("n => G.ref.open.has(n)", arg=c["n"])
        host.evaluate("step(DECIDE)")
        for q in pages:
            q.wait_for_function("n => G.taken[n]", arg=c["n"])
    c = pick(host, "gold", after)
    move(pages, c["t"] + 300)
    whack(pages[-1], c["hole"])
    host.wait_for_function("n => G.ref.open.has(n)", arg=c["n"])
    host.evaluate(TO, 70000)
    for p in pages:
        p.wait_for_function("G.done && !el('end').hidden")
        rows = p.locator("#ranks li").all_inner_texts()
        assert len(rows) == count
        assert rows[0].startswith("1.") and rows[0].endswith("40 p")
        # The rest are level: they share second place.
        assert all(r.startswith("2.") and r.endswith("10 p") for r in rows[1:])
        assert p.evaluate("k => localStorage.getItem(k)", KEY) is None
    assert "Sinä voitit" in pages[-1].inner_text("#title")
    assert f"Testi {count - 1} voitti" in host.inner_text("#title")
    for p in reversed(pages):
        p.tap("#again")
    begin(pages)
    for p in pages:
        assert p.evaluate("[Object.values(G.score).every(s => s === 0), Object.keys(G.taken).length]") == [True, 0]
    assert not any(p.errors for p in pages)


def test_quicker_reaction_wins_though_its_word_comes_later(phones):  # noqa: F811
    host, a, b = pages = room(phones, 3)
    c = pick(host, "mole", 0)
    move(pages, c["t"] + 500)
    # Phone a hits after 0.5 s and is heard first; phone b hit after 0.3 s on its own screen.
    whack(a, c["hole"])
    host.wait_for_function("n => G.ref.open.get(n)?.claims.length === 1", arg=c["n"])
    host.evaluate("step(DECIDE - 1)")
    b.evaluate("ms => { G.clock = ms; }", c["t"] + 300)
    whack(b, c["hole"])
    host.wait_for_function("n => G.ref.open.get(n)?.claims.length === 2", arg=c["n"])
    assert host.evaluate("G.taken") == {}
    host.evaluate("step(1)")
    ids = [p.evaluate("R.me") for p in pages]
    for p in pages:
        p.wait_for_function("n => G.taken[n]", arg=c["n"])
        assert p.evaluate("ids => ids.map(i => G.score[i])", ids) == [0, 0, 10]
    assert "Testi 2 ehti!" in a.locator(".float").all_inner_texts()
    # What cannot be: the same critter again, one not up yet, one that is not there, a wrong time.
    later = pick(host, "mole", c["t"] + 5000)
    a.evaluate("""([n, later]) => { for (const x of [{n, react: 1}, {n: later, react: 1}, {n: 9999, react: 1},
        {n: 'x', react: 1}, {n: n + 1, react: -5}, {n: n + 1, react: 99999}, {n: n + 1}])
        R.send({t: 'hit', round: G.round, ...x}); R.send({t: 'hit', round: 'old', n: n + 1, react: 1}); }""", [c["n"], later["n"]])
    host.evaluate("window.heard = 0; R.on('message', m => { if (m.t === 'last') heard = 1; })")
    a.evaluate("R.send({t: 'last'})")
    host.wait_for_function("heard === 1")
    host.evaluate("step(200)")
    assert host.evaluate("[G.ref.open.size, Object.keys(G.taken).length]") == [0, 1]
    assert not any(p.errors for p in pages)


def test_reload_drop_and_going_on_without(phones):  # noqa: F811
    host, a, b = pages = room(phones, 3)
    c = pick(host, "mole", 0)
    move(pages, c["t"] + 300)
    whack(a, c["hole"])
    host.wait_for_function("n => G.ref.open.has(n)", arg=c["n"])
    host.evaluate("step(DECIDE)")
    garden = host.evaluate("JSON.stringify(G.garden)")
    me = a.evaluate("R.me")
    a.reload()
    a.wait_for_function("G && G.taken && Object.keys(G.taken).length === 1")
    a.evaluate(FREEZE)
    assert a.evaluate("JSON.stringify(G.garden)") == garden
    assert a.evaluate("[G.score[R.me], el('points').textContent]") == [10, "10"]
    host.wait_for_function("!R.paused")
    # A phone without a connection stops the clock for all; a blow then does nothing.
    phones.relay.drop(b)
    host.wait_for_function("R.paused")
    host.evaluate("last = performance.now() - 200")
    clock = host.evaluate("(() => { const t = G.clock; if (!(G.online && R.paused)) step(200); return [t, G.clock]; })()")
    assert clock[0] == clock[1]
    d = host.evaluate("G.garden.find(c => c.t > G.clock && c.kind === 'mole')")
    host.evaluate(f"strike({d['hole']})")
    assert host.evaluate("[G.ref.open.size, G.huti < 0]") == [0, True]
    host.tap("#aipr-goOn")
    host.wait_for_function("!R.paused")
    move([host, a], d["t"] + 300)
    whack(a, d["hole"])
    host.wait_for_function("n => G.ref.open.has(n)", arg=d["n"])
    host.evaluate(TO, 70000)
    a.wait_for_function("G.done")
    assert a.evaluate("R.me") == me
    rows = a.locator("#ranks li").all_inner_texts()
    assert len(rows) == 3 and rows[0].endswith("20 p")
    assert not host.errors and not a.errors


def test_a_running_round_on_real_frames(phones):  # noqa: F811
    """No frozen clock: the phones' own frames keep them together, and a host that leaves ends the round."""
    shutil.copytree(ROOT / "games/myyrajahti", phones.site.games / "myyrajahti")
    phones.site.build()
    host, code = make_room(phones, PATH)
    guest = join(phones, "Testi 1", code, PATH)
    host.wait_for_function("R.members.filter(m => m.on).length === 2")
    host.tap("#aipr-start")
    guest.wait_for_function("G && G.clock > 1500", timeout=15000)
    gap = abs(host.evaluate("G.clock + (performance.now() - last)") - guest.evaluate("G.clock + (performance.now() - last)"))
    assert gap < 600
    host.reload()
    guest.wait_for_function("!G", timeout=15000)
    assert not host.errors and not guest.errors


def test_a_round_cut_short_leaves_no_animals_for_the_next(phones):  # noqa: F811
    host, guest = pages = room(phones, 2)
    move(pages, 6000)
    old = host.evaluate("G.seed")
    assert all(p.evaluate("holes.some(h => h.shown)") for p in pages)
    host.evaluate("R.stopRound()")
    for p in pages:
        p.wait_for_function("!G")
    begin(pages)
    assert host.evaluate("G.seed") != old
    for ms in range(200, 9000, 200):
        move(pages, ms)
        for p in pages:
            assert p.evaluate("holes.every(h => !h.shown || G.garden.includes(h.shown))"), ms
    assert not any(p.errors for p in pages)
