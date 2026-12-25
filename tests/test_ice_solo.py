"""Private solo viewing across saved rounds and a confirmed replay (#940)."""
import json
import shutil

import pytest

from conftest import ROOT
from test_myrskysaari_v11_join import pilot  # noqa: F401

GAMES = dict(pomppukeppi=8, jaalautta=9)
pytestmark = [pytest.mark.games(*GAMES), pytest.mark.alone]


def start(site, pilot, game):
    shutil.copytree(ROOT / 'games' / game, site.games / game)
    site.build()
    url = f'games/{game}/v{GAMES[game]}/'
    h = pilot[0]('a', url, True)
    h.tap('#go')
    assert h.evaluate('!!RM.soloSession && !RM.inRoom')
    return h, url


def follow(b):
    b.frame_locator('iframe').locator('#aipr-watch').wait_for()
    g = b.frames[-1]
    g.wait_for_function("RM.watching && iceFriends.viewing && mode==='watch' && !!world")
    return g


def finish(h, game):
    h.evaluate("""() => {
      if (world.hares) { me.wins=WINS_TO-1; me.pts=500; endEra(world); }
      else { me.stars=STARS_TO_WIN-1; endEra(world,me); }
      world.pause=.01;
    }""")
    h.wait_for_function("mode==='end'")


def shared(h, g, game):
    h.tap('#again')
    for p in (h, g):
        p.wait_for_function("mode==='netplay' && !!me && !RM.watching && world.ph==='play'")
        assert p.evaluate('me.id===RM.me && world.era===1 && !(me.wins || me.stars)')
    assert h.evaluate('RM.round') == g.evaluate('RM.round')
    assert h.evaluate('RM.me') != g.evaluate('RM.me')
    for p, dx in ((h, 50), (g, -50)):
        p.evaluate("""dx => {
          for (const [type,x] of [['pointerdown',100],['pointermove',100+dx]])
            c.dispatchEvent(new PointerEvent(type,{pointerId:5,clientX:x,clientY:H-100}));
        }""", dx)
    h.wait_for_function("world.hares ? me.want===0 && world.hares[1].want===2 : me.ix>.5 && world.seals[1].ix<-.5")


@pytest.mark.parametrize('game', GAMES)
@pytest.mark.parametrize('route', ['shelf', 'menu', 'room'])
def test_saved_match(site, pilot, game, route):
    h, url = start(site, pilot, game)
    old = h.evaluate("RM.soloSession")
    rabbit = game == 'pomppukeppi'
    saved = dict(era=2, b=2, wins=[0, 1, 0, 0], best=[2, 4, 1, 1]) if rabbit else dict(era=2, f=4, stars=[0, 1, 0, 0])
    h.evaluate("s=>{ save('auki',4); save('kesken1',s); save('vari',2); save('hattu',3) }", saved)
    h.reload()
    assert h.evaluate("old=>!!RM.soloSession && RM.soloSession!==old && world.era===2", old)
    h.evaluate("world.ph='play';world.t=2;window.move=step;step=()=>{}")
    b = pilot[0]('b', '#/kaverit' if route == 'shelf' else url, True)
    key = f'ai-pelit:{game}:'
    b.evaluate("k=>localStorage.setItem(k+'kesken1',JSON.stringify({era:3,b:1,f:1,wins:[1,0,0,0],best:[3,0,0,0],stars:[1,0,0,0]}))", key)
    saves = "k=>Object.entries(localStorage).filter(([a])=>a.startsWith(k))"
    before = b.evaluate(saves, key)
    if route == 'menu':
        b.tap('#ai-pelit-back')
        b.tap('#ai-pelit-kaverit')
    elif route == 'room':
        b.tap('#friends')
    with b.expect_response('**/friends/watch'):
        b.tap(dict(menu='#playingFriends button', shelf='.friend-join', room='#aipr-playing button')[route])
    with h.expect_request(lambda r: r.url.endswith('/presence') and r.post_data_json.get('room')):
        h.evaluate('AiPelitKaverit.activityChanged()')
    b.evaluate('AiPelitKaverit.refresh()')
    g = follow(b)
    if route == 'shelf':
        b.reload()
        g = follow(b)
    assert h.evaluate('RM.soloSession') == g.evaluate('RM.round')
    assert g.evaluate('!net && open===1 && world.era===2 && !world.seed && !world.rand')
    assert not h.locator('#ppk-room, #jaa-room').count()
    if rabbit:
        assert g.evaluate('world.board===2 && me.col===2 && world.hares[1].wins===1 && world.hares[1].best===4')
        h.evaluate("world.tiles[8]=2; world.balls=[{id:1,to:2,sx:3,sy:2,t:.25}]; me.fast=4; me.p=.42; world.qbox={x:1,y:3,life:5}")
        g.wait_for_function("world.tiles[8]===2 && world.balls[0]?.t===.25 && me.fast===4 && me.p===.42 && world.qbox.life===5")
    else:
        assert g.evaluate('world.floe===4 && me.hat===3 && world.seals[1].stars===1')
        h.evaluate("""world.parts[0].r[1]=3; world.warn=[{p:0,i:1,t:.5}]; world.holes=[{x:2,y:3,r:1,warn:1,open:0}];
          world.ring={x:1,y:2,come:0,open:3}; me.size={k:'jatti',t:4}; me.x=2; pauseGame()""")
        g.wait_for_function("world.paused && world.parts[0].r[1]===3 && world.warn[0].i===1 && world.holes[0].warn===1 && world.ring.open===3 && me.size.t===4 && me.x===2")
        h.tap('#resume')
        g.wait_for_function('!world.paused')
    b.touchscreen.tap(155, 410)
    assert g.evaluate("!stick && !net && world.t===2 && !result")
    h.evaluate("""step=move; if(world.hares){ me.pts=20; world.t=ERA_T; }
      else {world.seals.slice(1).forEach(s=>fall(world,s))}""")
    g.wait_for_function("world.ph==='erä' && world.eraWin==='me'")
    assert h.evaluate("load('kesken1').era") == 3
    h.evaluate('world.pause=.01')
    g.wait_for_function("world.era===3 && RM.watching && !net && (me.wins || me.stars)===1")
    finish(h, game)
    g.wait_for_function("!RM.watching && !world")
    assert 'Voittaja' in g.locator('#aipr-extra').inner_text()
    assert b.evaluate(saves, key) == before
    shared(h, g, game)



@pytest.mark.parametrize('game', GAMES)
def test_missing_invalid_and_old_pictures(site, pilot, game):
    phone, api, errors = pilot
    h, url = start(site, pilot, game)
    h.evaluate('RM.openSolo(RM.soloSession)')
    h.wait_for_function('RM.joined')
    relay = api.relay
    original = relay.message
    pictures = []

    def hold(room, me, text):
        if text != '_ping' and json.loads(text)['t'] == 'pic':
            pictures.append((room, me, json.loads(text)))
        else:
            original(room, me, text)

    relay.message = hold
    b = phone('b', url + '?huone=' + h.evaluate('RM.code'), True)
    b.frame_locator('iframe').locator('#aipr-watch').wait_for()
    g = b.frames[-1]
    g.wait_for_function('iceFriends.viewing')
    assert g.evaluate('!world')
    room, me, first = pictures[0]
    assert first['to'] != me
    pic = first['picture']
    broken = dict(tiles=[99]*len(pic['tiles'])) if 'tiles' in pic else dict(warn=[dict(p=99,i=2,t=1)])
    for changes in (dict(picture={}), dict(round='other'), dict(picture=dict(pic, **broken))):
        original(room, me, json.dumps(dict(first, n=99999, **changes)))
    original(room, me, json.dumps(first))
    g.wait_for_function('!!world')
    relay.message = original
    h.evaluate("world.ph='play';world.t=3")
    g.wait_for_function('world.t>=3')
    original(room, me, json.dumps(first))
    assert g.evaluate('world.t>=3')
    finish(h, game)
    g.wait_for_function('!RM.watching && !world')
    original(room, me, json.dumps(dict(first, n=999999)))
    assert g.evaluate('!world')


@pytest.mark.parametrize('game', GAMES)
def test_pending_at_finish(site, pilot, game):
    h, _ = start(site, pilot, game)
    b = pilot[0]('b', '#/kaverit', True)
    with b.expect_response('**/friends/watch'):
        b.tap('.friend-join')
    with h.expect_request(lambda r: r.url.endswith('/presence') and r.post_data_json.get('room')):
        finish(h, game)
    b.evaluate('AiPelitKaverit.refresh()')
    b.frame_locator('iframe').get_by_text('pääset mukaan seuraavaan', exact=False).wait_for()
    shared(h, b.frames[-1], game)


@pytest.mark.parametrize('game', GAMES)
def test_share_deadline_detaches_once(site, pilot, game):
    h, url = start(site, pilot, game)
    h.evaluate('RM.openSolo(RM.soloSession)')
    h.wait_for_function('RM.joined')
    follow(pilot[0]('b', url + '?huone=' + h.evaluate('RM.code'), True))
    finish(h, game)
    h.evaluate('''window.requests=0;
      const send = WebSocket.prototype.send;
      WebSocket.prototype.send = function(data) {
        if (data.includes('"_share"')) { requests++; return; }
        return send.call(this, data);
      };
      const later = window.setTimeout;
      window.setTimeout = (fn, ms, ...args) =>
        ms === 8000 ? (window.expire = fn, 12345) : later(fn, ms, ...args);
      const button = document.querySelector('#again');
      button.click(); button.click();
    ''')
    assert h.evaluate('requests===1 && RM.sharing')
    h.evaluate('expire()')
    play = h.evaluate('RM.soloSession')
    assert play and h.evaluate("!net && !RM.inRoom")
    h.evaluate('expire()')
    assert play == h.evaluate('RM.soloSession')


@pytest.mark.parametrize('game', GAMES)
def test_refusal_departure_and_offline_replay(site, pilot, game):
    from test_rooms_lib import close

    h, url = start(site, pilot, game)
    old = h.evaluate("window.original = world; RM.soloSession")
    saved = h.evaluate("load('kesken1')")
    relay = pilot[1].relay
    attempts = []

    def refuse_once(ws):
        if not attempts:
            attempts.append(True)
            return close(ws, 4004, 'Huone suljettiin')
        relay.connect(ws)

    h.route_web_socket('**/api/rooms/**', refuse_once)
    h.evaluate('RM.openSolo(RM.soloSession)')
    h.wait_for_function('!RM.inRoom')
    assert attempts and h.evaluate("original===world && mode==='play'")
    assert saved == h.evaluate("load('kesken1')")
    h.evaluate('RM.openSolo(RM.soloSession)')
    h.wait_for_function('RM.joined')
    g = follow(pilot[0]('b', url + '?huone=' + h.evaluate('RM.code'), True))
    g.evaluate('RM.leave()')
    h.wait_for_function('RM.members.filter(m=>m.on).length===1')
    finish(h, game)
    h.context.set_offline(True)
    h.tap('#again')
    assert h.evaluate("id=>!!RM.soloSession && RM.soloSession!==id && !net && !RM.inRoom && load('kesken1').era===1", old)
    h.context.set_offline(False)
    h.reload()
    h.evaluate('RM.openSolo(RM.soloSession)')
    h.wait_for_function('RM.joined')
    new = follow(pilot[0]('c', url + '?huone=' + h.evaluate('RM.code'), True))
    assert new.evaluate('RM.round') == h.evaluate('RM.soloSession')
