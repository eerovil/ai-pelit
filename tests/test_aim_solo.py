"""Private solo pictures in darts and clay shooting (#936)."""
import json
import shutil

import pytest

from conftest import ROOT
from test_myrskysaari_v11_join import open_invite, pilot  # noqa: F401

D, S = 'tikka', 'kiekkoammunta'
GAMES = {D: 11, S: 7}
pytestmark = pytest.mark.games(*GAMES)
GO = {D: '#go', S: '#trap'}
NEXT = {D: '#go', S: '#again'}
SHOT = {D: 'throwAt(0,0)', S: 'call();step(.2);fire()'}
VIEW = {D: '[mode,round,cur,dartsLeft,players.map(p=>p.score),turnDarts,stuck,flying,banner,freeTurns,freeSum,freeBest]',
        S: '[round.mode,round.index,round.phase,round.aim,round.discs,round.shots,round.results,round.ammo,round.message,flash,effects]'}
FINISH = {D: 'round=10; dartsLeft=1; throwAt(0,0); step(.3); step(1.4); step(1.5)',
          S: '''round.index=plan().length-1;round.offset=24;round.results.fill(false);round.results[24]=null;
              prepare();call();step(5)'''}
READY = {D: "net && phase==='play'", S: 'online && match && !!round'}
PLAY = {D: "phase==='play'", S: "!!round && screen==='play'"}


def start(site, pilot, game, go=None):
    shutil.copytree(ROOT / 'games' / game, site.games / game)
    site.build()
    url = f'games/{game}/v{GAMES[game]}/'
    h = pilot[0]('a', url, True)
    h.tap(go or GO[game])
    assert h.evaluate('!!R.soloSession && !R.inRoom')
    return h, url


def follow(b, game):
    b.frame_locator('iframe').locator('#aipr-watch').wait_for()
    g = b.frames[-1]
    g.wait_for_function('R.watching && turnFriends.viewing && ' + PLAY[game])
    return g


def by_code(h, pilot, game, url):
    h.evaluate('R.openSolo(R.soloSession)')
    h.wait_for_function('R.joined')
    b = pilot[0]('b', url + '?huone=' + h.evaluate('R.code'), True)
    return follow(b, game)


def freeze(h, script=''):
    h.evaluate('() => {' + script + ';window.tick=step;step=()=>{}}')


def shared(h, g, game, mode, button=None):
    h.tap(button or NEXT[game])
    for p in (h, g):
        p.wait_for_function('!R.watching && !!R.round && ' + READY[game])
        assert p.evaluate('mode' if game == D else 'round.mode') == mode
    assert h.evaluate('R.round') == g.evaluate('R.round')
    assert h.evaluate('mine()') and not g.evaluate('mine()')
    if game == D:
        h.evaluate('for(let i=0;i<3;i++){throwAt(0,0);step(.3)}step(1.4)')
        g.wait_for_function('mine() && !flying')
        g.evaluate('release(0,0)')
        h.wait_for_function('cur===1 && players[1].score!==turnStart')
    else:
        for i in range(3 if mode == 'skeet' else 5):
            h.wait_for_function(f'round.index==={i} && round.phase==="ready"')
            h.evaluate('call();step(5)')
        g.wait_for_function('mine() && !round.watch && round.phase==="ready"')
        g.evaluate('call();fire();step(5)')
        h.wait_for_function('match.turn===1 && match.index===1')


@pytest.mark.parametrize('game', GAMES)
@pytest.mark.parametrize('route', ['shelf', 'menu', 'room'])
def test_routes(site, pilot, game, route):
    h, url = start(site, pilot, game)
    freeze(h, SHOT[game] + ';step(.01)')
    b = pilot[0]('b', '#/kaverit' if route == 'shelf' else url, True)
    key = f'ai-pelit:{game}:' + ('mokki2' if game == D else 'kierros')
    b.evaluate("k=>localStorage.setItem(k,'123')", key)
    if route == 'menu':
        b.tap('#ai-pelit-back')
        b.tap('#ai-pelit-kaverit')
    elif route == 'room':
        b.tap('#multi' if game == D else '#friends')
    with b.expect_response('**/friends/watch'):
        b.tap(dict(menu='#playingFriends button', shelf='.friend-join', room='#aipr-playing button')[route])
    assert pilot[1].want == h.evaluate('R.soloSession')
    with h.expect_request(lambda r: r.url.endswith('/presence') and r.post_data_json.get('room')):
        h.evaluate('AiPelitKaverit.activityChanged()')
    b.evaluate('AiPelitKaverit.refresh()')
    g = follow(b, game)
    if route == 'shelf':
        b.reload()
        g = follow(b, game)
        b.set_viewport_size(dict(width=740, height=360))
    expected = h.evaluate(VIEW[game])
    assert g.evaluate(VIEW[game]) == expected
    b.touchscreen.tap(155, 210)
    g.evaluate("step(6);document.dispatchEvent(new Event('visibilitychange'))")
    assert g.evaluate(VIEW[game]) == expected
    assert h.evaluate(VIEW[game]) == expected
    h.evaluate('tick(.4)')
    g.wait_for_function('!flying && players[0].score===10' if game == D else 'effects.length || round.message')
    h.evaluate('step=tick;' + FINISH[game])
    g.wait_for_function('!R.watching')
    assert ('20 p' if game == D else '/25') in g.locator('#aipr-extra').inner_text()
    assert b.evaluate("k=>localStorage.getItem(k)", key) == '123'
    assert b.evaluate("k=>Object.keys(localStorage).filter(s=>s.startsWith(k))", f'ai-pelit:{game}:') == [key]
    shared(h, g, game, 'mokki' if game == D else 'trap')


@pytest.mark.parametrize('board', ['mokki', 'darts'])
def test_stop_practice(site, pilot, board):
    h, url = start(site, pilot, D, f'[data-b={board}]')
    g = by_code(h, pilot, D, url)
    assert g.evaluate('freeBoard') == board
    assert g.locator('#stop').is_hidden()
    freeze(h, "for(let i=0;i<3;i++){throwAt(0,0);step(.3)}step(1.4);throwAt(3,4)")
    g.wait_for_function('freeTurns===1 && !!flying')
    assert g.evaluate('[freeSum,freeBest]') == [30 if board == 'mokki' else 150] * 2
    h.tap('#stop')
    g.wait_for_function('!R.watching')
    assert 'keskiarvo' in g.locator('#aipr-extra').inner_text()
    assert h.locator('#kisa').inner_text() == 'Pistekisa yksin'
    h.evaluate('step=tick')
    if board == 'mokki':
        shared(h, g, D, '501', '#go501')
    else:
        old = h.evaluate('R.soloSession')
        h.tap('[data-b=mokki]')
        assert h.evaluate("!net && mode==='vapaa' && freeTurns===0 && !!R.soloSession")
        assert old != h.evaluate('R.soloSession')


@pytest.mark.parametrize('opponent', ['keski', 'kaveri'])
def test_bust_and_next_turn(site, pilot, opponent):
    h, url = start(site, pilot, D, '#kisa')
    g = by_code(h, pilot, D, url)
    assert g.evaluate('mode') == 'kisa'
    h.evaluate(FINISH[D])
    g.wait_for_function('!R.watching')
    assert '50 p' in g.locator('#aipr-extra').inner_text()
    g.evaluate('R.leave()')
    h.wait_for_function('R.members.filter(p=>p.on).length===1')
    h.tap(f'[data-o={opponent}]')
    h.tap('#go501')
    g = by_code(h, pilot, D, url)
    freeze(h, 'players[0].score=turnStart=20;throwAt(0,0);step(.3)')
    g.wait_for_function("banner?.text.startsWith('Yli')")
    assert g.evaluate('players[0].score') == 20
    h.evaluate('tick(1.4);tick(.2)')
    g.wait_for_function('cur===1 && dartsLeft===3')
    assert g.evaluate('aim') == h.evaluate('soloSight()')
    if opponent == 'keski':
        assert not g.evaluate('bot')
        h.evaluate('tick(.9)')
        g.wait_for_function('flying?.p===1')
        h.evaluate('tick(.3)')
        g.wait_for_function('stuck.length===1')
    else:
        h.evaluate('hold={t:1.1}')
        g.wait_for_function('watchedHold===1.1')
        assert g.evaluate('aim') == h.evaluate('soloSight()')


@pytest.mark.parametrize('mode', ['trap', 'skeet'])
def test_resume_pending(site, pilot, mode):
    h, url = start(site, pilot, S, '#' + mode)
    freeze(h, '''call();step(5);call();step(.4);
      const d=round.discs[0], t=direction(d).distance/PELLETS;
      const a=direction({...d,x:d.x+d.vx*t,y:d.y+d.vy*t-1.5*t*t,z:d.z+d.vz*t});
      round.aim={yaw:a.yaw,pitch:a.pitch}; fire()''')
    h.tap('#pause')
    assert not h.evaluate('R.soloSession')
    h.reload()
    freeze(h)
    h.tap('#resume')
    g = by_code(h, pilot, S, url)
    assert g.evaluate(VIEW[S]) == h.evaluate(VIEW[S])
    assert g.evaluate('[round.discs.length,round.shots.length,round.results[0]]') == [1 if mode == 'trap' else 2, 1, False]
    h.evaluate('tick(.15)')
    g.wait_for_function('round.results[1]===true && effects.some(e=>e.ring)')
    assert g.evaluate(VIEW[S]) == h.evaluate(VIEW[S])
    h.evaluate('tick(5);step=tick;' + FINISH[S])
    g.wait_for_function('!R.watching')
    assert mode.capitalize() in g.locator('#aipr-extra').inner_text()
    shared(h, g, S, mode)


@pytest.mark.parametrize('game', GAMES)
def test_admission_at_finish(site, pilot, game):
    h, _ = start(site, pilot, game)
    b = pilot[0]('b', '#/kaverit', True)
    with b.expect_response('**/friends/watch'):
        b.tap('.friend-join')
    with h.expect_request(lambda r: r.url.endswith('/presence') and r.post_data_json.get('room')):
        h.evaluate(FINISH[game])
    b.evaluate('AiPelitKaverit.refresh()')
    b.frame_locator('iframe').get_by_text('pääset mukaan seuraavaan', exact=False).wait_for()
    shared(h, b.frames[-1], game, 'trap' if game == S else 'mokki')


@pytest.mark.parametrize('game', GAMES)
def test_invalid_and_stale(site, pilot, game):
    h, url = start(site, pilot, game)
    relay = pilot[1].relay
    original = relay.message
    pictures = []

    def hold(room, me, text):
        if text != '_ping' and json.loads(text)['t'] == 'pic':
            pictures.append((room, me, json.loads(text)))
        else:
            original(room, me, text)

    relay.message = hold
    h.evaluate('R.openSolo(R.soloSession)')
    h.wait_for_function('R.joined')
    b = pilot[0]('b', url + '?huone=' + h.evaluate('R.code'), True)
    b.frame_locator('iframe').locator('#aipr-watch').wait_for()
    g = b.frames[-1]
    g.wait_for_function('turnFriends.viewing')
    assert not g.evaluate(PLAY[game])
    room, me, first = pictures[0]
    assert first['to'] != me
    bad = dict(first['picture'], stuck=[None]) if game == D else dict(first['picture'], effects=[None])
    # The relay, not a payload field, identifies the sender.
    original(room, first['to'], json.dumps(dict(first, n=99999)))
    for changes in (dict(picture={}), dict(round='other'), dict(picture=bad), dict(result='premature')):
        original(room, me, json.dumps(dict(first, n=99999, **changes)))
    original(room, me, json.dumps(first))
    g.wait_for_function(PLAY[game])
    relay.message = original
    freeze(h, SHOT[game])
    g.wait_for_function('!!flying' if game == D else 'round.shots.length===1')
    original(room, me, json.dumps(first))
    h.evaluate('tick(.01)')
    g.wait_for_function('flying?.t>0' if game == D else 'round.time>.205')
    assert g.evaluate(VIEW[game]) == h.evaluate(VIEW[game])
    h.evaluate('step=tick;step(.4);' + FINISH[game])
    g.wait_for_function('!R.watching')
    original(room, me, json.dumps(dict(first, n=100000)))
    assert not g.evaluate(PLAY[game])


@pytest.mark.parametrize('game', GAMES)
def test_timeout_and_offline(site, pilot, game):
    h, url = start(site, pilot, game)
    g = by_code(h, pilot, game, url)
    h.evaluate(FINISH[game])
    g.wait_for_function('!R.watching')
    h.evaluate('''id=>{
      window.requests=0;
      const send=WebSocket.prototype.send;
      WebSocket.prototype.send=function(data){
        if(data.includes('"_share"')){requests++;return}
        return send.call(this,data);
      };
      const later=window.setTimeout;
      window.setTimeout=(fn,ms,...args)=>ms===8000?(window.expire=fn,12345):later(fn,ms,...args);
      document.querySelector(id).click();document.querySelector(id).click();
    }''', NEXT[game])
    assert h.evaluate('requests===1 && R.sharing')
    h.evaluate('expire()')
    old = h.evaluate('R.soloSession')
    assert old and h.evaluate('!R.inRoom && ' + PLAY[game])
    h.evaluate('expire()')
    assert old == h.evaluate('R.soloSession')
    h.reload()
    h.context.set_offline(True)
    h.tap('#resume' if game == S else '#go')
    assert h.evaluate('!R.inRoom && !!R.soloSession && ' + PLAY[game])


@pytest.mark.parametrize('game', GAMES)
def test_changed_roster_retries_once(site, pilot, game):
    h, url = start(site, pilot, game)
    g = by_code(h, pilot, game, url)
    phone, api, errors = pilot
    c = phone('c', url + '?huone=' + h.evaluate('R.code'), True)
    follow(c, game)
    h.evaluate(FINISH[game])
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
    h.tap(NEXT[game])
    g.wait_for_function(READY[game])
    assert len(seats) == 2 and seats[1] == seats[0][:-1]


@pytest.mark.parametrize('game', GAMES)
@pytest.mark.parametrize('lost', ['_start', 'setup'])
def test_host_loses_connection_after_seat_confirmation(site, pilot, game, lost):
    h, url = start(site, pilot, game)
    g = by_code(h, pilot, game, url)
    h.evaluate(FINISH[game])
    g.wait_for_function('!R.watching')
    relay = pilot[1].relay
    original = relay.message
    dropped = []

    def message(room, me, text):
        if text != '_ping' and me == room['host']:
            msg = json.loads(text)
            if msg['t'] == ({S: 'state', D: 'g'}[game] if lost == 'setup' else lost) or dropped:
                dropped.append(msg)
                return
            if msg['t'] == '_start':
                del room['first']
        original(room, me, text)

    relay.message = message
    h.evaluate("id=>{window.starts = 0; R.on('start', () => starts++); document.querySelector(id).click()}", NEXT[game])
    h.wait_for_function(READY[game])
    round_id = h.evaluate('R.round')
    assert dropped[0]['round'] == round_id
    relay.drop(h)
    relay.message = original
    relay.back(h)
    g.wait_for_function(READY[game], timeout=4000)
    assert round_id == g.evaluate('R.round') == h.evaluate('R.round')
    assert h.evaluate('starts') == 1


@pytest.mark.parametrize('game', GAMES)
def test_depart_and_local_replay(site, pilot, game):
    h, url = start(site, pilot, game)
    freeze(h, SHOT[game])
    g = by_code(h, pilot, game, url)
    before = h.evaluate(VIEW[game])
    g.evaluate('R.leave()')
    h.wait_for_function('R.members.filter(p=>p.on).length===1')
    assert h.evaluate(VIEW[game]) == before
    h.evaluate('step=tick;step(.4);' + FINISH[game])
    old = h.evaluate('R.soloSession')
    h.tap(NEXT[game])
    assert h.evaluate('!!R.soloSession && !R.inRoom && ' + PLAY[game])
    assert old != h.evaluate('R.soloSession')


def test_stop_first_throw(site, pilot):
    h, url = start(site, pilot, D, '[data-b=mokki]')
    freeze(h, SHOT[D])
    g = by_code(h, pilot, D, url)
    h.tap('#stop')
    g.wait_for_function('!R.watching')
    assert 'Vapaa heitto päättyi' in g.locator('#aipr-extra').inner_text()
    assert h.evaluate('!flying && !after && !hold && !freeTurns')
    h.tap('#multi')
    assert h.evaluate('!R.soloSession')
    h.locator('#tk-room').wait_for(state='attached')


@pytest.mark.parametrize('game', GAMES)
def test_invitation_survives_local_replay(site, pilot, game):
    h, _ = start(site, pilot, game)
    open_invite(h)
    h.locator('#aipr-invList li', has_text='Testic').locator('button').tap()
    h.locator('#aipr-invList', has_text='Kutsuttu').wait_for()
    h.tap('#aipr-invClose')
    code, old = h.evaluate('[R.code, R.soloSession]')
    h.evaluate(FINISH[game])
    h.tap('#kisa' if game == D else '#again')
    assert code and h.evaluate('R.code') == code
    play = h.evaluate('R.soloSession')
    assert play and play != old
    friend = pilot[0]('c', '#/kaverit', True)
    friend.locator('[data-invite] button', has_text='Liity').tap()
    g = follow(friend, game)
    assert g.evaluate('R.round') == play
    if game == D:
        assert g.evaluate('mode') == 'kisa'
        h.evaluate(FINISH[D])
        g.wait_for_function('!R.watching')
        h.tap('#kisa')
        assert h.evaluate("!net && !R.inRoom && mode==='kisa' && !!R.soloSession")
