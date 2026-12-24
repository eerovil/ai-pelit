"""Lahjarinki, through the same buttons on every phone."""
import shutil

import pytest

from conftest import ROOT
from test_rooms_lib import phones, join, make_room

PATH = "lahjarinki/v1/"


def start(pages):
    pages[0].tap("#aipr-start")
    for p in pages:
        p.wait_for_function("view?.phase === 'pack' && view.house === 1 && !view.score")


def room(phones, n):
    shutil.copytree(ROOT / "games/lahjarinki", phones.site.games / "lahjarinki")
    phones.site.build()
    h, code = make_room(phones, PATH)
    pages = [h] + [join(phones, "Testi", code, PATH) for _ in range(n - 1)]
    start(pages)
    return pages


def expire(h):
    h.evaluate("game.ms=0; advance(performance.now())")


def pack(p, want):
    for i, t in enumerate(want):
        p.tap(f"#toys button:nth-child({t+1})")
        p.wait_for_function(f"view.got.length === {i+1}")


@pytest.mark.parametrize("count", range(2, 9))
def test_ring(phones, count):
    pages = room(phones, count)
    h = pages[0]
    for house in range(1, 11 if count in (2, 8) else 2):
        orders = {}
        for p in pages:
            p.wait_for_function(f"view.house === {house} && view.phase === 'pack'")
            target, clue = p.evaluate("[view.to,view.clue]")
            assert str(target) in p.inner_text("#tell")
            orders[target] = clue
        assert len(orders) == count
        for p in pages:
            pack(p, orders[p.evaluate("view.num")])
        for p in pages:
            p.wait_for_function(f"view.phase === 'show' && view.score === {count*house}")
            assert "Kaikki perillä" in p.inner_text("#status")
        expire(h)
    if count in (2, 8):
        for p in reversed(pages):
            p.wait_for_selector("#solo")
            assert f"{count*10} / {count*10}" in p.inner_text("#intro")
            p.tap("#solo")
        start(pages)
    assert not any(p.errors for p in pages)


def test_wrong_missing_repeat_and_recovery(phones):
    h, g, other = room(phones, 3)
    toy = h.evaluate("view.clue[0]")
    pack(g, [toy])
    g.reload()
    g.wait_for_function(f"view?.got[0] === {toy}")
    g.evaluate("""() => {
        for (const slot of [0,2]) R.send({t:'pick',round,house:1,slot,toy:0});
    }""")
    pack(h, [(other.evaluate("view.clue[0]")+1) % 6])
    expire(h)
    assert h.evaluate("[game.score,game.total]") == [1, 3]
    expire(h)
    g.wait_for_function("view.house===2")
    g.evaluate("R.send({t:'pick',round,house:1,slot:0,toy:1})")
    phones.relay.drop(g)
    h.wait_for_function("R.paused")
    assert h.evaluate("() => {let t=game.ms; advance(last+5000); return t===game.ms}")
    h.tap("#aipr-goOn")
    other.wait_for_function("!!view.own")
    assert h.evaluate("game.players[1].got.length") == 0
    phones.relay.drop(other)
    h.wait_for_function("R.paused")
    h.tap("#aipr-goOn")
    h.wait_for_function("!!view.own")
    phones.relay.back(g)
    g.wait_for_function("view.out")
    pack(h, h.evaluate("view.own"))
    expire(h)
    g.wait_for_function("view.house===3 && !view.out")
    h.reload()
    g.wait_for_selector("#aipr-room")
    assert not h.errors and not g.errors


@pytest.mark.parametrize("width,height", [(360, 640), (740, 360), (390, 844)])
def test_solo(site, context, width, height):
    site.build(ROOT / "games")
    p = context.new_page()
    errors = []
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.set_viewport_size(dict(width=width, height=height))
    p.add_init_script("""window.played=[];
        const original=AudioBufferSourceNode.prototype.start;
        AudioBufferSourceNode.prototype.start=function(...args){
          played.push(this.loop);return original.apply(this,args);
        }""")
    p.goto(site.url)
    p.tap('.shelf-row[data-slug="lahjarinki"] a.play')
    p.tap("#solo")
    p.wait_for_function("played.includes(true)")
    p.tap("#ai-pelit-back")
    p.tap("#ai-pelit-musiikki")
    assert not p.evaluate("AiPelitTausta.enabled")
    p.tap("#ai-pelit-musiikki")
    p.tap("#ai-pelit-back")
    context.set_offline(True)
    for house in range(1, 11):
        want = p.evaluate("view.own")
        if house == 4:
            p.set_viewport_size(dict(width=height, height=width))
        expire(p)
        assert p.inner_text("#order") == "❓"
        assert p.evaluate("el('toys').getBoundingClientRect().bottom <= innerHeight")
        pack(p, want)
        assert p.evaluate("view.score") == house
        expire(p)
    assert "10 / 10" in p.inner_text("#intro")
    assert p.evaluate("played.includes(false)")
    p.tap("#solo")
    assert p.evaluate("view.house === 1 && view.score === 0")
    assert not errors
