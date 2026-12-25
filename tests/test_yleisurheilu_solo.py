"""Private solo meets through the real room frame (#922)."""
import json
import shutil

import pytest

from conftest import ROOT
from test_myrskysaari_v11_join import pilot  # noqa: F401

EVENTS = dict(keihas=24, kuula=17, moukari=19, saappaanheitto=6, pituushyppy=24,
              makihyppy=17, korkeushyppy=20, seivashyppy=21)
ACTION = dict(keihas='throwNow(-1,9,36)', kuula='throwNow(1,0,38)', moukari='throwNow(0,22)',
              saappaanheitto='throwNow(-.6,18,-1)', pituushyppy='jumpNow(-.1,9,24)',
              makihyppy='takeOff()', korkeushyppy='takeOff(1.5,8)', seivashyppy='vaultNow(TAKEOFF,9,.9,.65)')
pytestmark = pytest.mark.games(*EVENTS)


def start(site, pilot, game):
    phone, api, errors = pilot
    shutil.copytree(ROOT / 'games' / game, site.games / game)
    site.build()
    url = f'games/{game}/v{EVENTS[game]}/'
    h = phone('a', url, True)
    h.tap('#go')
    assert h.evaluate('!!R.soloSession && !R.inRoom && K.comp.mode === "solo"')
    h.wait_for_function('!!window.AiPelitKaverit')
    return h, url


def follow(b):
    b.frame_locator('iframe').locator('#aipr-watch').wait_for()
    g = b.frames[-1]
    g.wait_for_function('R.watching && th && K.comp.mode === "solo"')
    return g


FINISH = """() => {
  for (let i=0; !K.ending && i<12; ++i) K.report(th.seq, K.F.missed ?? -1);
  return K.ending?.res;
}"""


def dismiss(h):
    h.evaluate('K.skip(); K.skip(); step(.01)')
    h.locator('#go').wait_for()


@pytest.mark.parametrize('game', EVENTS)
@pytest.mark.parametrize('route', ['shelf', 'menu', 'room'])
def test_watch_meet(site, pilot, game, route):
    phone, api, errors = pilot
    h, url = start(site, pilot, game)
    h.evaluate("""() => {
      for(let i=0;i<100 && th.phase==='wait';i++) step(.05);
      """ + ACTION[game] + """; step(.05);
      window.tick = step;
      step = () => {};
    }""")
    b = phone('b', '#/kaverit' if route == 'shelf' else url, True)
    key = f'ai-pelit:{game}:ennatys'
    b.evaluate("k => localStorage.setItem(k,'5')", key)
    if route == 'menu':
        b.tap('#ai-pelit-back')
        b.tap('#ai-pelit-kaverit')
    elif route == 'room':
        b.tap('#multi')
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
    view = 'JSON.stringify([K.comp,th])'
    expected = h.evaluate(view)
    assert g.evaluate(view) == expected
    g.locator('#c').tap(force=True, position=dict(x=60, y=620))
    g.evaluate('for(let i=0;i<100;i++) step(.05)')
    assert g.evaluate(view) == expected == h.evaluate(view)
    h.evaluate('step = tick')
    results = h.evaluate(FINISH)
    assert results
    g.wait_for_function('!!K.ending')
    assert g.evaluate('K.ending.res') == results
    dismiss(h)
    g.wait_for_function('!R.watching && !K.comp')
    assert b.evaluate('k => localStorage.getItem(k)', key) == '5'
    assert b.evaluate("k => Object.keys(localStorage).filter(s=>s.startsWith(k))", f'ai-pelit:{game}:') == [key]
    h.tap('#go')
    for p in (h, g):
        p.wait_for_function('K.isNet() && !!th && !R.watching')
    assert h.evaluate('R.me') != g.evaluate('R.me')
    assert h.evaluate('K.comp.room') == g.evaluate('K.comp.room')
    first, second = (h, g) if h.evaluate('th.mine') else (g, h)
    assert not second.evaluate('th.mine')
    first.evaluate('K.report(th.seq,K.F.missed ?? -1)')
    second.wait_for_function('th.mine')
    first.wait_for_function('!th.mine')
    assert not errors


def watch_by_code(site, pilot, game):
    phone, api, errors = pilot
    h, url = start(site, pilot, game)
    h.evaluate('R.openSolo(R.soloSession)')
    h.wait_for_function('R.joined')
    b = phone('b', url + '?huone=' + h.evaluate('R.code'), True)
    return h, follow(b)


@pytest.mark.parametrize('lost', ['_start', 'c'])
def test_host_loses_connection_after_seat_confirmation(site, pilot, lost):
    h, g = watch_by_code(site, pilot, 'keihas')
    h.evaluate(FINISH)
    dismiss(h)
    g.wait_for_function('!R.watching')
    relay = pilot[1].relay
    original = relay.message
    dropped = []

    def message(room, me, text):
        if text != '_ping' and me == room['host']:
            msg = json.loads(text)
            if msg['t'] == lost or dropped:
                dropped.append(msg)
                return
            if msg['t'] == '_start':
                del room['first']
        original(room, me, text)

    relay.message = message
    h.evaluate("window.starts = 0; R.on('start', () => starts++); document.querySelector('#go').click()")
    h.wait_for_function('K.isNet()')
    round_id = h.evaluate('R.round')
    assert dropped[0]['round'] == round_id
    relay.drop(h)
    relay.message = original
    relay.back(h)
    g.wait_for_function('K.isNet() && !K.comp.wait && th', timeout=4000)
    assert round_id == g.evaluate('R.round') == h.evaluate('R.round')
    assert h.evaluate('starts') == 1
