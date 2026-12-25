"""Private solo games viewed through the room page (#930)."""

import shutil

import pytest

from conftest import ROOT
from test_myrskysaari_v11_join import pilot  # noqa: F401

GAMES = dict(minigolf=7, frisbeegolf=11, molkky=11, curling=8)
pytestmark = [pytest.mark.games(*GAMES), pytest.mark.alone]
SHOT = dict(minigolf="shoot(-1,.5,round.seq,'solo')",
            frisbeegolf="startShot(aim)", molkky="turn=1; doThrow(aim,true)",
            curling="hammer=0; doThrow(aim)")
VIEW = dict(minigolf='[round,aim]', frisbeegolf='[round,aim,view]',
            molkky='[world,players,aim,phase,turn,score,misses,outs,throwN]',
            curling='[stones,aim,phase,end,ends,hammer,sweep,score,throwN]')
FINISH = dict(minigolf='round.hole=8; round.players[0].scores=Array(9).fill(2); advance()',
              frisbeegolf='round.hole=8; current().scores=Array(9).fill(2); current().done=true; advance()',
              molkky='winner=1; score=[10,50]; endGame()', curling='score=[2,4]; endMatch()')
KEY = dict(minigolf='kierros', frisbeegolf='kierros', molkky='peli', curling='ottelu')


def start(site, pilot, game):
    phone, api, errors = pilot
    shutil.copytree(ROOT / 'games' / game, site.games / game)
    site.build()
    url = f'games/{game}/v{GAMES[game]}/'
    h = phone('a', url, True)
    h.tap('#play' if 'golf' in game else '#go')
    assert h.evaluate('!!R.soloSession && !R.inRoom')
    return h, url


def follow(b):
    b.frame_locator('iframe').locator('#aipr-watch').wait_for()
    g = b.frames[-1]
    g.wait_for_function("R.watching && turnFriends.viewing && (typeof round==='object' ? !!round : phase!=='wait')")
    return g


@pytest.mark.parametrize('game', GAMES)
@pytest.mark.parametrize('route', ['shelf', 'menu', 'room'])
def test_solo(site, pilot, game, route):
    phone, api, errors = pilot
    h, url = start(site, pilot, game)
    golf = 'golf' in game
    tick = 'step' if golf else 'update'
    key = f'ai-pelit:{game}:{KEY[game]}'
    h.reload()
    h.tap('#resume')
    h.evaluate(f"""() => {{
      {SHOT[game]}; {tick}(.05); window.advanceTime={tick}; {tick}=()=>{{}};
    }}""")
    b = phone('b', '#/kaverit' if route == 'shelf' else url, True)
    b.evaluate("k => localStorage.setItem(k,'null')", key)
    if route == 'menu':
        b.tap('#ai-pelit-back')
        b.tap('#ai-pelit-kaverit')
    elif route == 'room':
        b.tap('#friends' if golf else '#multi')
    with b.expect_response('**/friends/watch'):
        b.tap(dict(menu='#playingFriends button', shelf='.friend-join', room='#aipr-playing button')[route])
    assert api.want == h.evaluate('R.soloSession')
    with h.expect_request(lambda r: r.url.endswith('/presence') and r.post_data_json.get('room')):
        h.evaluate('AiPelitKaverit.activityChanged()')
    b.evaluate('AiPelitKaverit.refresh()')
    g = follow(b)
    if route == 'shelf':
        b.reload()
        g = follow(b)
    view = 'JSON.stringify(' + VIEW[game] + ')'
    expected = h.evaluate(view)
    assert g.evaluate(view) == expected
    b.touchscreen.tap(155, 410)
    g.evaluate(f'for(let i=0;i<100;i++) {tick}(.05)')
    assert g.evaluate(view) == expected
    h.evaluate(f'{tick}=advanceTime; {FINISH[game]}')
    g.wait_for_function('!R.watching')
    assert b.evaluate('k=>localStorage.getItem(k)', key) == 'null'
    assert b.evaluate("k=>Object.keys(localStorage).filter(s=>s.startsWith(k))", f'ai-pelit:{game}:') == [key]
    h.tap('#next' if golf else '#go')
    for p in (h, g):
        p.wait_for_function('!R.watching && !!R.round && ' + ('online && !!round' if golf else 'net.on && phase==="aim"'))
    assert h.evaluate('R.round') == g.evaluate('R.round')
    mine = 'mine()' if game == 'minigolf' else 'myTurn()'
    assert h.evaluate(mine) != g.evaluate(mine)
    assert not errors
