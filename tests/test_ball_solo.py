"""Private match pictures and the first shared match, through the room page."""
import json
import shutil

import pytest

from conftest import ROOT
from test_myrskysaari_v11_join import pilot  # noqa: F401

GAMES = {'jalkapallo': 8, 'lentopallo': 11}
pytestmark = pytest.mark.games(*GAMES)


def start(site, pilot, game, route):
    phone, api, errors = pilot
    shutil.copytree(ROOT / 'games' / game, site.games / game)
    site.build()
    url = f'games/{game}/v{GAMES[game]}/'
    h = phone('a', url, True)
    if game == 'jalkapallo' and route == 'shelf':
        h.evaluate("save('ottelu',{sc:[2,1],cl:40,lv:level})")
        h.reload()
        h.tap('#resume')
    else:
        if game == 'lentopallo':
            h.tap('#m1' if route == 'menu' else '#m2')
        h.tap('#go')
    assert h.evaluate('!!R.soloSession && !R.inRoom')
    h.evaluate('window.stepMatch=update; update=()=>{}')
    return h, url


def follow(b):
    b.frame_locator('iframe').locator('#aipr-watch').wait_for()
    g = b.frames[-1]
    g.wait_for_function('R.watching && turnFriends.viewing && !!ball')
    return g


def finish(h, football):
    h.evaluate("state='play'; clock=.01; stepMatch(.02); pauseT=0; stepMatch(.02)" if football else
               "score=[10,4]; state='play'; pointTo(0,'Testi'); pauseT=0; stepMatch(.02)")


@pytest.mark.parametrize('game', GAMES)
@pytest.mark.parametrize('route', ['shelf', 'menu', 'room'])
def test_solo(site, pilot, game, route):
    phone, api, errors = pilot
    football = game == 'jalkapallo'
    h, url = start(site, pilot, game, route)
    b = phone('b', '#/kaverit' if route == 'shelf' else url, True)
    b.evaluate("""game=>{
        const key='ai-pelit:'+game+':';
        for(const [k,v] of Object.entries({taso:9,muoto:'1v1',voitot:42,ottelu:{sc:[5,4],lv:9,cl:12}}))
            localStorage.setItem(key+k, JSON.stringify(v));
    }""", game)
    saves = "game=>Object.fromEntries(Object.entries(localStorage).filter(([k])=>k.startsWith('ai-pelit:'+game+':')))"
    before = b.evaluate(saves, game)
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
    if football:
        if route == 'shelf':
            assert g.evaluate('[score,clock]') == [[2, 1], 40]
        assert g.evaluate("state==='kickoff' && owner!==null")
        h.evaluate("state='play'; clock=23; saveT=0; stepMatch(.05)")
        g.wait_for_function("state==='play' && clock===22.95")
        assert h.evaluate("load('ottelu',null).cl") == 23
        h.evaluate('take(players[2]); clock=22.001')
        g.wait_for_function("owner===players[2] && clockText()==='0:23'")
    else:
        assert g.evaluate("state==='serve' && server===mine && ball.held")
        assert g.evaluate('players.length') == (2 if route == 'menu' else 4)
        h.evaluate("toss(mine); stepMatch(.05); touches=2; touchSide=1")
        g.wait_for_function("state==='play' && touches===2 && touchSide===1 && !ball.held")
    h.evaluate('ball.x=1.23; players[0].x=-1.24')
    g.wait_for_function('ball.x===1.23 && players[0].x===-1.24')
    if route == 'shelf':
        b.reload()
        g = follow(b)
    view = '[state,score,players.map(p=>[p.x,p.y]),ball.x,ball.y]'
    expected = g.evaluate(view)
    b.touchscreen.tap(275, 650)
    g.evaluate('for(let i=0;i<100;i++) update(.05)')
    assert g.evaluate(view) == expected
    assert g.evaluate('!net.on && level===9')
    assert h.evaluate('!net.on')
    h.evaluate("goal(0)" if football else "touchSide=1; touches=3; hit(players[1])")
    g.wait_for_function("state==='goal'" if football else "state==='point'")
    assert g.evaluate('score') == h.evaluate('score')
    if not football:
        assert g.evaluate('touches===4 && msg.s.includes("Neljä")')
    finish(h, football)
    g.wait_for_function('!R.watching')
    assert 'Tulos:' in g.locator('#aipr-extra').inner_text()
    assert h.evaluate("load('voitot',0)") == 1
    assert b.evaluate(saves, game) == before
    h.evaluate('update=stepMatch')
    h.tap('#go')
    for p in (h, g):
        p.wait_for_function('!R.watching && !!R.round && net.on && !!players.length')
    assert h.evaluate('R.round') == g.evaluate('R.round')
    assert h.evaluate('myTeam' if football else 'mine.side') != g.evaluate('myTeam' if football else 'mine.side')
    assert not errors


def by_code(site, pilot, game):
    h, url = start(site, pilot, game, 'room')
    h.evaluate('R.openSolo(R.soloSession)')
    h.wait_for_function('R.joined')
    b = pilot[0]('b', url + '?huone=' + h.evaluate('R.code'), True)
    return h, follow(b)


@pytest.mark.parametrize('game', GAMES)
def test_admission_at_finish(site, pilot, game):
    phone, api, errors = pilot
    h, url = start(site, pilot, game, 'room')
    b = phone('b', '#/kaverit', True)
    with b.expect_response('**/friends/watch'):
        b.tap('.friend-join')
    assert api.want and not h.evaluate('R.inRoom')
    with h.expect_request(lambda r: r.url.endswith('/presence') and r.post_data_json.get('room')):
        finish(h, game == 'jalkapallo')
    b.evaluate('AiPelitKaverit.refresh()')
    b.frame_locator('iframe').get_by_text('pääset mukaan seuraavaan', exact=False).wait_for()
    g = b.frames[-1]
    assert g.evaluate('!net.on && !turnFriends.viewing && !players.length')
    h.tap('#go')
    g.wait_for_function('net.on && !R.watching && !!players.length')
    assert g.evaluate('score') == [0, 0]
    assert not errors


@pytest.mark.parametrize('game', GAMES)
def test_recovery_and_departure(site, pilot, game):
    h, g = by_code(site, pilot, game)
    relay = pilot[1].relay
    relay.drop(h)
    h.wait_for_function('!R.connected')
    h.evaluate('score=[5,3]')
    relay.back(h)
    g.wait_for_function('score[0]===5')
    g.evaluate('R.leave()')
    h.wait_for_function('R.members.filter(m=>m.on).length===1')
    old = h.evaluate('R.soloSession')
    finish(h, game == 'jalkapallo')
    h.context.set_offline(True)
    h.tap('#go')
    assert h.evaluate('old=>!!R.soloSession && R.soloSession!==old && !net.on && !R.inRoom', old)
    assert h.evaluate('score') == [0, 0]


@pytest.mark.parametrize('game', GAMES)
def test_missing_invalid_out_of_order(site, pilot, game):
    phone, api, errors = pilot
    h, url = start(site, pilot, game, 'room')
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
    g.wait_for_function("turnFriends.viewing && state==='room'")
    assert not g.evaluate('players.length')
    room, me, first = pictures[0]
    for changes in (dict(round='other'), dict(picture={}), dict(picture=dict(first['picture'], p=[None]*6)),
                    dict(picture=dict(first['picture'], tx=[None])), dict(result='Not finished')):
        original(room, me, json.dumps(dict(first, n=99999, **changes)))
    original(room, me, json.dumps(first))
    g.wait_for_function('!!ball')
    relay.message = original
    h.evaluate('score=[6,5]')
    g.wait_for_function('score[0]===6')
    original(room, me, json.dumps(first))
    assert g.evaluate('score[0]') == 6
    finish(h, game == 'jalkapallo')
    g.wait_for_function('!R.watching')
    original(room, me, json.dumps(dict(first, n=999999)))
    assert g.evaluate("state==='room' && !turnFriends.viewing")
    assert not errors


def test_resume_removed_and_host_reload(site, pilot):
    h, url = start(site, pilot, 'jalkapallo', 'shelf')
    old = h.evaluate('R.soloSession')
    h.evaluate('score=[3,2]; clock=33; saveT=0; stepMatch(.02)')
    h.reload()
    h.tap('#resume')
    assert h.evaluate('old=>R.soloSession!==old && clock===33 && score[0]===3', old)
    h.reload()
    h.evaluate("save('ottelu',null)")
    h.tap('#resume')
    assert h.evaluate("!R.soloSession && state==='menu'")


def test_no_mode_write_or_unconfirmed_replay(site, pilot):
    h, g = by_code(site, pilot, 'lentopallo')
    assert g.evaluate("load('muoto',null)") is None
    finish(h, False)
    g.wait_for_function('!R.watching')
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
    assert h.evaluate("requests===1 && R.sharing && !net.on && document.querySelector('#m1').disabled")
    h.evaluate('expire()')
    play = h.evaluate('R.soloSession')
    assert play and h.evaluate("!net.on && !R.inRoom")
    h.evaluate('expire()')
    assert play == h.evaluate('R.soloSession')


@pytest.mark.parametrize('game', GAMES)
def test_friends_and_local_replay_release_controls(site, pilot, game):
    h, _ = start(site, pilot, game, 'room')
    football = game == 'jalkapallo'
    hold = ("held[2]='shoot'; stick.id=1; input.jx=1; input.shootT=10; myCtrl().input.shootDown=true"
            if football else "held[2]='right'; refresh()")
    released = ("!Object.keys(held).length && " +
                ("stick.id===null && !input.jx && input.shootT===-1 && !myCtrl().input.shootDown"
                 if football else "!input.right"))
    h.evaluate(hold)
    h.tap('#ai-pelit-back')
    h.tap('#ai-pelit-kaverit')
    assert h.evaluate(released)
    h.tap('#closeFriends')
    h.evaluate(hold)
    finish(h, football)
    h.tap('#go')
    assert h.evaluate(released)
