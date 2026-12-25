"""#581: a friend's phone shows the thrower's picked level (its implement) through the whole ready turn, not only
once the throw starts: the thrower's phone sends it as the ready turn begins (a level saved from before) and at
each chip tap (kuula, moukari, saappaanheitto; keihäs sends it as it runs)."""

import pytest

from test_hiljaiset_aanet import real  # noqa: F401
from yleisurheilu_glide import pair
from yleisurheilu_glide import close_athletics_pages  # noqa: F401

pytestmark = pytest.mark.games("kuula", "moukari", "saappaanheitto")

GAMES = ["kuula/v17", "moukari/v19", "saappaanheitto/v6"]


@pytest.mark.parametrize("path", GAMES)
def test_the_ready_turn_sends_the_saved_level(real, context, path):
    page = context.new_page()
    page.goto(f"{real.url}games/{path}/")
    page.wait_for_function("typeof K !== 'undefined'")
    page.click("#go")
    page.wait_for_function("K.comp && K.mine()")
    sent = page.evaluate("""() => {
      requestAnimationFrame = () => 0; const out = [], net = K.isNet, send = K.send;
      K.isNet = () => true; K.send = m => out.push(m);
      pick = 'super'; newTurn(K.mine(), true, 4321);
      for (let i = 0; i < 600 && th.phase === 'wait'; i++) step(1 / 60);
      K.isNet = net; K.send = send;
      return out.filter(m => m.t === 'p').map(m => [m.a[m.a.length - 2], m.a[m.a.length - 1], m.a.includes('ready')]); }""")
    assert sent and sent[0] == ["super", 4321, True], sent


@pytest.mark.parametrize("path", GAMES)
def test_a_friend_sees_a_chip_tap_before_the_throw(site, browser, path):
    athlete, watcher = pair(site, browser, path)
    athlete.wait_for_function("th && th.mine && th.phase === 'ready'", timeout=15000)
    for lv in ("super", "aloittelija"):
        athlete.evaluate("lv => { const b = chipBoxes().find(b => b.m === lv); tapChip(b.x + 5, b.y + 5); }", lv)
        assert athlete.evaluate("[th.lv, th.phase]") == [lv, "ready"]
        watcher.wait_for_function("lv => th && th.lv === lv", arg=lv, timeout=5000)
        assert watcher.evaluate("th.phase") in ("wait", "ready")
    assert not athlete.errors and not watcher.errors, athlete.errors + watcher.errors
