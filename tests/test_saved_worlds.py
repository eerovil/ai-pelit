"""Private solo viewing and explicit handoff of the host's world (#987)."""
import shutil

import pytest

from conftest import ROOT

GAMES = {'palikkamaa': 5, 'last-signal': 21}
pytestmark = [pytest.mark.games(*GAMES), pytest.mark.alone]


def build_world(site, game):
    shutil.copytree(ROOT / 'games' / game, site.games / game)
    site.build()
    return f'games/{game}/v{GAMES[game]}/'


def begin(page, game):
    if game == 'palikkamaa':
        page.wait_for_function('window.V3 && V3.ready')
        page.tap('#goSurvive')
        page.wait_for_function("screenNow==='play'")
    else:
        page.wait_for_function('window.drawn')
        page.tap('#uusi')
        page.tap("#card button:has-text('Aloita')")


@pytest.mark.parametrize('game', GAMES)
def test_private_start(site, context, game):
    page = context.new_page()
    page.goto(site.url + build_world(site, game))
    begin(page, game)
    assert page.evaluate('!!AiPelitRooms.soloSession && !AiPelitRooms.inRoom')


from test_myrskysaari_v11_join import pilot  # noqa: F401


def follow(b):
    b.frame_locator('iframe').locator('#worldPreview img').wait_for()
    g = b.frames[-1]
    assert g.evaluate('AiPelitRooms.watching && AiPelitRooms.watchingSolo')
    return g


def watch(site, pilot, game):
    path = build_world(site, game)
    h = pilot[0]('a', path, True)
    begin(h, game)
    h.evaluate('AiPelitRooms.openSolo(AiPelitRooms.soloSession)')
    h.wait_for_function('AiPelitRooms.joined')
    b = pilot[0]('b', path+'?huone='+h.evaluate('AiPelitRooms.code'), True)
    return h, follow(b)


@pytest.mark.parametrize('game', GAMES)
def test_watch(site, pilot, game):
    h, g = watch(site, pilot, game)
    assert h.evaluate('AiPelitRooms.soloSession') == g.evaluate('AiPelitRooms.round')
    assert g.evaluate('!party && !G' if game == 'palikkamaa' else '!net && !G.s')
    image = "document.querySelector('#worldPreview img').src"
    src = g.evaluate(image)
    h.evaluate('G.p.yaw+=1' if game == 'palikkamaa' else 'input.x=1')
    g.wait_for_function('old=>'+image+'!==old', arg=src)


@pytest.mark.parametrize('mode', ['vapaa','selviytyminen'])
def test_island(site, pilot, mode):
    h, g = watch(site, pilot, 'palikkamaa')
    h.tap('#pause', timeout=3000)
    h.select_option('#sharedMode', mode)
    h.tap('#goTogether')
    start = h.locator('#shareWorld button').last
    start.wait_for(timeout=3000)
    private = h.evaluate('localStorage.getItem(KEY+G.mode)')
    h.tap('#shareWorld button:first-of-type')
    assert h.evaluate("!party && !Object.keys(localStorage).some(k=>k.startsWith(KEY+'huone:'))")
    h.tap('#goTogether')
    start.tap(timeout=3000)
    h.wait_for_function('party?.ready && screenNow==="play"', timeout=5000)
    g.wait_for_function('party && G && !rooms.watching', timeout=5000)
    assert h.evaluate('G.mode') == g.evaluate('G.mode') == mode
    assert h.evaluate('G.w.seed') == g.evaluate('G.w.seed')
    assert h.evaluate("localStorage.getItem(KEY+'selviytyminen')") == private
    assert g.evaluate('!Object.keys(localStorage).some(k=>k.startsWith(KEY))')
