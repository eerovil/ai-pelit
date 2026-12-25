"""Private solo games viewed through the room page (#930)."""

import json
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
    assert 'Tulos:' in g.locator('#aipr-extra').inner_text()
    assert b.evaluate('k=>localStorage.getItem(k)', key) == 'null'
    assert b.evaluate("k=>Object.keys(localStorage).filter(s=>s.startsWith(k))", f'ai-pelit:{game}:') == [key]
    h.tap('#next' if golf else '#go')
    for p in (h, g):
        p.wait_for_function('!R.watching && !!R.round && ' + ('online && !!round' if golf else 'net.on && phase==="aim"'))
    assert h.evaluate('R.round') == g.evaluate('R.round')
    mine = 'mine()' if game == 'minigolf' else 'myTurn()'
    assert h.evaluate(mine) != g.evaluate(mine)
    assert not errors


def watch_by_code(site, pilot, game):
    phone, api, errors = pilot
    h, url = start(site, pilot, game)
    h.evaluate('R.openSolo(R.soloSession)')
    h.wait_for_function('R.joined')
    b = phone('b', url + '?huone=' + h.evaluate('R.code'), True)
    return h, follow(b)


def test_share_deadline_detaches_once(site, pilot):
    h, g = watch_by_code(site, pilot, 'curling')
    h.evaluate(FINISH["curling"])
    h.evaluate('''window.requests=0;
      const send = WebSocket.prototype.send;
      WebSocket.prototype.send = function(data) {
        if (data.includes('"_share"')) { requests++; return; }
        return send.call(this, data);
      };
      const later = window.setTimeout;
      window.setTimeout = (fn, ms, ...args) =>
        ms === 8000 ? (window.expire = fn, 12345) : later(fn, ms, ...args);
      const button = document.querySelector('#go');
      button.click(); button.click();
    ''')
    assert h.evaluate('requests===1 && R.sharing')
    h.evaluate('expire()')
    play = h.evaluate('R.soloSession')
    assert play and h.evaluate("!net.on && !R.inRoom")
    h.evaluate('expire()')
    assert play == h.evaluate('R.soloSession')


def test_changed_roster_retries_once(site, pilot):
    h, g = watch_by_code(site, pilot, 'curling')
    phone, api, errors = pilot
    c = phone('c', 'games/curling/v8/?huone=' + h.evaluate('R.code'), True)
    follow(c)
    h.evaluate(FINISH["curling"])
    relay = api.relay
    original = relay.message
    seats = []

    def message(room, me, text):
        if text != '_ping' and (msg := json.loads(text))['t'] == '_share':
            seats.append(msg['ids'])
            if len(seats) == 1:
                departed = msg['ids'][-1]
                del room['members'][departed], room['socks'][departed]
                relay.peers(room)
                room['socks'][me].send(json.dumps(dict(t='_decision', round=msg['round'])))
                return
        original(room, me, text)

    relay.message = message
    h.tap('#go')
    g.wait_for_function("net.on && phase==='aim'")
    assert len(seats) == 2 and seats[1] == seats[0][:-1]


def test_overflow(site, pilot):
    phone, api, errors = pilot
    h, g = watch_by_code(site, pilot, 'curling')
    guests = [g]
    for k in 'cde':
        api.names[k*32] = 'Testi' + k
        guests.append(follow(phone(k, 'games/curling/v8/?huone=' + h.evaluate('R.code'), True)))
    h.evaluate(FINISH['curling'])
    h.tap('#go')
    for guest in guests:
        guest.wait_for_function('net.on && phase==="aim"')
    assert sum(guest.evaluate('R.watching') for guest in guests) == 1
    assert all(guest.evaluate('R.round') == h.evaluate('R.round') for guest in guests)


@pytest.mark.parametrize('game', GAMES)
def test_pending_at_finish(site, pilot, game):
    h, _ = start(site, pilot, game)
    b = pilot[0]('b', '#/kaverit', True)
    with b.expect_response('**/friends/watch'):
        b.tap('.friend-join')
    with h.expect_request(lambda r: r.url.endswith('/presence') and r.post_data_json.get('room')):
        h.evaluate(FINISH[game])
    b.evaluate('AiPelitKaverit.refresh()')
    b.frame_locator('iframe').get_by_text('pääset mukaan seuraavaan', exact=False).wait_for()
    h.tap('#next' if 'golf' in game else '#go')
    b.frames[-1].wait_for_function('!!R.round && !R.watching')


@pytest.mark.parametrize('game', ['minigolf', 'frisbeegolf'])
def test_all_holes(site, pilot, game):
    h, g = watch_by_code(site, pilot, game)
    for hole in range(8):
        h.evaluate('round.players[0].scores.push(2);round.players[0].done=true;advance()')
        g.wait_for_function("i=>round.hole===i && round.phase==='hole'", arg=hole)
        if game == 'minigolf':
            h.evaluate('step(1.3)')
        else:
            h.tap('#next')
        g.wait_for_function("i=>round.hole===i && round.phase==='aim'", arg=hole+1)
        assert g.evaluate('R.watching && round.players[0].scores.length') == hole+1
    h.evaluate(FINISH[game])
    g.wait_for_function('!R.watching')
    assert '18' in g.locator('#aipr-extra').inner_text()


@pytest.mark.parametrize('game', ['molkky', 'curling'])
def test_score_changes(site, pilot, game):
    h, g = watch_by_code(site, pilot, game)
    if game == 'molkky':
        h.evaluate('turn=0;misses[0]=2;scoreThrow()')
        g.wait_for_function('phase==="show" && outs[0] && misses[0]===3 && winner===1')
        h.evaluate('next()')
        g.wait_for_function('!R.watching')
    else:
        h.evaluate('hammer=1; doThrow(aim); sweep=.7; update=()=>{}')
        g.wait_for_function('phase==="slide" && sweep===.7')
        h.evaluate('stones=[];scoreEnd()')
        g.wait_for_function('phase==="endshow" && ends.length===1')
        h.evaluate('nextEnd()')
        g.wait_for_function('phase==="aim" && end===2 && R.watching')


def test_missing_invalid_and_old_pictures(site, pilot):
    phone, api, errors = pilot
    h, url = start(site, pilot, 'minigolf')
    h.evaluate('R.openSolo(R.soloSession)')
    h.wait_for_function('R.joined')
    relay = api.relay
    original = relay.message
    pictures = []

    def hold(room, me, text):
        if text != '_ping' and json.loads(text)['t'] == 'pic':
            pictures.append((room, me, json.loads(text)))
        else:
            original(room, me, text)

    relay.message = hold
    b = phone('b', url + '?huone=' + h.evaluate('R.code'), True)
    b.frame_locator('iframe').locator('#aipr-watch').wait_for()
    g = b.frames[-1]
    g.wait_for_function('turnFriends.viewing')
    assert g.evaluate('!round')
    room, me, first = pictures[0]
    assert first['to'] != me
    for changes in (dict(picture={}), dict(round='other'), dict(picture=dict(first['picture'], aim={}))):
        original(room, me, json.dumps(dict(first, n=99999, **changes)))
    original(room, me, json.dumps(first))
    g.wait_for_function('!!round && !aim')
    relay.message = original
    h.evaluate('aim={a:1,p:.6}')
    g.wait_for_function('aim?.p===.6')
    original(room, me, json.dumps(first))
    assert g.evaluate('aim.p') == .6
    h.evaluate('aim=null')
    g.wait_for_function('!aim')


@pytest.mark.parametrize('game', GAMES)
def test_departure_and_offline_resume(site, pilot, game):
    h, g = watch_by_code(site, pilot, game)
    old = h.evaluate('R.soloSession')
    g.evaluate('R.leave()')
    h.wait_for_function('R.members.filter(m=>m.on).length===1')
    h.evaluate(FINISH[game])
    h.tap('#next' if 'golf' in game else '#go')
    assert h.evaluate('old=>!!R.soloSession && !R.inRoom && R.soloSession!==old', old)
    key = f'ai-pelit:{game}:{KEY[game]}'
    saved = h.evaluate('k=>localStorage.getItem(k)', key)
    assert saved and saved != 'null'
    h.reload()
    h.context.set_offline(True)
    h.tap('#resume')
    assert h.evaluate('!!R.soloSession && !R.inRoom')
    expected = json.loads(saved)
    if game == 'molkky':
        # As in the previous version, separate pins that touch after rounding.
        expected['pins'] = h.evaluate('''pairs=>{
          const pins=pairs.map(([x,y],i)=>pin(FORM[i][0],x,y))
          inYard(pins)
          return pins.map(p=>[r3(p.x),r3(p.y)])
        }''', expected['pins'])
    assert h.evaluate('k=>JSON.parse(localStorage.getItem(k))', key) == expected


def test_finish_during_outage(site, pilot):
    h, g = watch_by_code(site, pilot, 'minigolf')
    relay = pilot[1].relay
    relay.drop(h)
    h.wait_for_function('!R.connected')
    h.evaluate(FINISH['minigolf'])
    relay.back(h)
    g.wait_for_function('!R.watching && !round')
    assert h.evaluate("round.phase==='end'")


@pytest.mark.parametrize('lost', ['_start', 'setup'])
def test_host_loses_connection_after_seat_confirmation(site, pilot, lost):
    h, g = watch_by_code(site, pilot, 'curling')
    h.evaluate(FINISH["curling"])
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
    h.wait_for_function('net.on')
    round_id = h.evaluate('R.round')
    assert dropped[0]['round'] == round_id
    relay.drop(h)
    relay.message = original
    relay.back(h)
    g.wait_for_function('net.on && phase==="aim"', timeout=4000)
    assert round_id == g.evaluate('R.round') == h.evaluate('R.round')
    assert h.evaluate('starts') == 1
