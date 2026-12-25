"""Private spectators join a running ball game and play its confirmed replay."""
import json
import shutil

import pytest

from conftest import ROOT
from test_myrskysaari_v11_join import pilot  # noqa: F401

GAMES = {'pingis': 10, 'pesis': 4}
pytestmark = [pytest.mark.games(*GAMES), pytest.mark.alone]


def begin(h, game, resume=False):
    if resume:
        if game == 'pingis':
            h.evaluate("save('kesken',{sc:[4,2],lvl:1,first:1})")
        else:
            h.tap('#go')
            h.evaluate("score=[4,2]; outs=1; tries=1; keep()")
        h.reload()
        h.tap('#resume')
    else:
        h.tap('#go')
    assert h.evaluate('!!AiPelitRooms.soloSession && !AiPelitRooms.inRoom')


def start(site, pilot, game, resume=False):
    shutil.copytree(ROOT / 'games' / game, site.games / game)
    site.build()
    url = f'games/{game}/v{GAMES[game]}/'
    h = pilot[0]('a', url, True)
    begin(h, game, resume)
    return h, url


@pytest.mark.parametrize('game', GAMES)
def test_resume(site, pilot, game):
    h, _ = start(site, pilot, game, True)
    assert h.evaluate('game.sc' if game == 'pingis' else 'score') == [4, 2]


def freeze(h, game):
    """Stop only simulation, with the ball in the air."""
    if game == 'pingis':
        h.wait_for_function('!!V3 || no3d')
        assert h.evaluate('!!V3 && !no3d')
        h.evaluate("""window.stepMatch=playFrame; playFrame=()=>{};
            game.wait=0; tryServe(game.sv,0); stepMatch(.05)""")
    else:
        h.evaluate("""window.stepMatch=update; update=()=>{};
            assignCtl(); toss(); stepMatch(.05)""")


def viewof(game):
    return ('JSON.stringify([game.sc,game.ph,game.sv,game.r,scene().outfits.map(o=>o.id),'
            'bats.map(b=>[b.x,b.y,b.z,b.swing]),((b)=>[b.x,b.y,b.z])(scene().ball)])' if game == 'pingis' else
            'JSON.stringify([state,score,inn,bt,batter,outs,tries,snapshot().p.map(p=>p.slice(0,4)),'
            'snapshot().r,snapshot().b,snapshot().pn])')


def follow(b):
    b.frame_locator('iframe').locator('#aipr-watch').wait_for()
    g = b.frames[-1]
    g.wait_for_function("matchFriends.viewing && (typeof game!=='undefined' ? !!game : !!players.length)")
    return g


def finish(h, game):
    if game == 'pingis':
        h.evaluate("game.sc=[10,4]; soloPoint(game.flight,0); soloNext(); playFrame=stepMatch; void 0")
    else:
        h.evaluate("score=[5,3]; inn=bt=1; batter=-1; runners=[]; endInning(); stT=10; stepMatch(.05); update=stepMatch; void 0")


def shared(h, g, game):
    ping = game == 'pingis'
    h.tap('#again' if ping else '#go')
    for p in (h, g):
        p.wait_for_function('!AiPelitRooms.watching && !!AiPelitRooms.round && ' +
                            ('!!net && !!game' if ping else 'net.on && players.length===18'))
        assert p.evaluate('game.sc' if ping else 'score') == [0, 0]
    assert h.evaluate('AiPelitRooms.round') == g.evaluate('AiPelitRooms.round')
    assert [p.evaluate('view' if ping else 'myTeam') for p in (h, g)] == [0, 1]
    if ping:
        for i, p in enumerate((h, g)):
            p.evaluate("""x=>c.dispatchEvent(new PointerEvent('pointerdown',
                {pointerId:7,clientX:x,clientY:550,bubbles:true}))""", 90 + 180*i)
            assert p.evaluate('finger===7')
        server = (h, g)[h.evaluate('game.sv')]
        server.wait_for_function("game.wait<=0 && netCanPlay()")
        assert server.evaluate('tryServe(view,0)')
        for p in (h, g):
            p.wait_for_function("game.ph==='play'")
    else:
        h.wait_for_function("state==='pitch' && mode()==='bat'")
        h.evaluate("pitch.t=bestT(pitch.ap); act('bat',0)")
        g.wait_for_function("state==='play'")
        h.evaluate("inn=1; startInning(1)")
        g.wait_for_function("mode()==='bat' && !!lp")
        g.evaluate("act('bat',0,{timeStamp:(lp.t0+bestT(lp.ap))*1000})")
        h.wait_for_function("state==='play' && runners.some(r=>r.i===9)")


@pytest.mark.parametrize('game', GAMES)
@pytest.mark.parametrize('route', ['shelf', 'menu', 'room'])
def test_solo(site, pilot, game, route):
    phone, api, errors = pilot
    ping = game == 'pingis'
    h, url = start(site, pilot, game, route == 'shelf')
    freeze(h, game)
    b = phone('b', '#/kaverit' if route == 'shelf' else url, True)
    b.evaluate("""game=>{
        const key='ai-pelit:'+game+':';
        for(const [k,v] of Object.entries({taso:2,kesken:{sc:[3,3],lvl:2,first:1},voitot:{},
          stats:{taso:9,juoksut:42},ottelu:{sc:[5,4],lv:9}}))
            localStorage.setItem(key+k, JSON.stringify(v));
    }""", game)
    saves = "game=>Object.fromEntries(Object.entries(localStorage).filter(([k])=>k.startsWith('ai-pelit:'+game+':')))"
    before = b.evaluate(saves, game)
    if route == 'menu':
        b.tap('#ai-pelit-back')
        b.tap('#ai-pelit-kaverit')
    elif route == 'room':
        b.tap('#friends' if ping else '#multi')
    with b.expect_response('**/friends/watch'):
        b.tap(dict(menu='#playingFriends button', shelf='.friend-join', room='#aipr-playing button')[route])
    assert api.want == h.evaluate('AiPelitRooms.soloSession')
    with h.expect_request(lambda r: r.url.endswith('/presence') and r.post_data_json.get('room')):
        h.evaluate('AiPelitKaverit.activityChanged()')
    b.evaluate('AiPelitKaverit.refresh()')
    g = follow(b)
    view = viewof(game)
    assert g.evaluate(view) == h.evaluate(view)
    h.evaluate('stepMatch(.05)')
    g.wait_for_function('v=>'+view+'===v', arg=h.evaluate(view))
    if ping:
        h.tap('#pause')
        g.wait_for_function("mode==='watchPause'")
    else:
        h.evaluate("hit(0); stepMatch(.05); ball.held=12; throwTo(4); stepMatch(.02)")
        g.wait_for_function("!!ball.th && runners.length===1")
    if route == 'shelf':
        b.reload()
        g = follow(b)
    expected = g.evaluate(view)
    b.touchscreen.tap(275, 650)
    assert g.evaluate(view) == expected
    assert g.evaluate('!net && finger===null && level===2' if ping else
                      '!net.on && !lp && !myPlayer() && level===9 && stats.juoksut===42')
    if ping:
        h.tap('#resume')
        h.evaluate('soloPoint(game.flight,0)')
        g.wait_for_function("game.ph==='point'")
        assert h.evaluate("load('kesken').sc") == g.evaluate('game.sc')
    else:
        h.evaluate('players[0].runs=1; endInning(); stT=10; stepMatch(.05)')
        g.wait_for_function("inn===1 && bt===1 && batter===9")
    assert g.evaluate('AiPelitRooms.round') == api.want
    finish(h, game)
    g.wait_for_function('!AiPelitRooms.watching')
    assert ('11–4' if ping else '5–3') in g.locator('#aipr-extra').inner_text()
    assert h.evaluate("recOf(level)[0]===1 && !load('kesken')" if ping else
                      "stats.voitot===1 && stats.taso===2 && !load('ottelu')")
    assert b.evaluate(saves, game) == before
    shared(h, g, game)


@pytest.mark.parametrize('game', GAMES)
def test_missing_invalid_and_old_pictures(site, pilot, game):
    phone, api, errors = pilot
    h, url = start(site, pilot, game)
    freeze(h, game)
    h.evaluate('AiPelitRooms.openSolo(AiPelitRooms.soloSession)')
    h.wait_for_function('AiPelitRooms.joined')
    relay = api.relay
    original = relay.message
    pictures = []

    def hold(room, me, text):
        if text != '_ping' and json.loads(text)['t'] == 'pic':
            pictures.append((room, me, json.loads(text)))
        else:
            original(room, me, text)

    relay.message = hold
    b = phone('b', url + '?huone=' + h.evaluate('AiPelitRooms.code'), True)
    b.frame_locator('iframe').locator('#aipr-watch').wait_for()
    g = b.frames[-1]
    g.wait_for_function('matchFriends.viewing')
    assert g.evaluate("typeof game!=='undefined' ? !game : !players.length")
    room, me, first = pictures[0]
    assert first['to'] != me
    pic = first['picture']
    assert len(json.dumps(first)) < 64000
    ping = game == 'pingis'
    broken = dict(bats=pic['bats'][1:]) if ping else dict(ba=18)
    for changes in (dict(picture={}), dict(round='other'), dict(result='invalid'), dict(picture=dict(pic, **broken))):
        original(room, me, json.dumps(dict(first, n=99999, **changes)))
    original(room, me, json.dumps(first))
    g.wait_for_function("!!game" if ping else "!!players.length")
    relay.message = original
    h.evaluate("stepMatch(.05)")
    view = viewof(game)
    expected = h.evaluate(view)
    g.wait_for_function('v=>'+view+'===v', arg=expected)
    original(room, me, json.dumps(first))
    assert g.evaluate(view) == expected
    finish(h, game)
    g.wait_for_function('!AiPelitRooms.watching')
    original(room, me, json.dumps(dict(first, n=999999)))
    assert g.evaluate("!matchFriends.viewing && (typeof game!=='undefined' ? !game : !players.length)")


@pytest.mark.parametrize('game', GAMES)
def test_pending_at_finish(site, pilot, game):
    h, _ = start(site, pilot, game)
    freeze(h, game)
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
    freeze(h, game)
    h.evaluate('AiPelitRooms.openSolo(AiPelitRooms.soloSession)')
    h.wait_for_function('AiPelitRooms.joined')
    follow(pilot[0]('b', url + '?huone=' + h.evaluate('AiPelitRooms.code'), True))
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
      const button = document.querySelector(typeof game!=='undefined' ? '#again' : '#go');
      button.click(); button.click();
    ''')
    assert h.evaluate('requests===1 && AiPelitRooms.sharing')
    h.evaluate('expire()')
    play = h.evaluate('AiPelitRooms.soloSession')
    assert play and h.evaluate("(typeof game!=='undefined' ? !net : !net.on) && !AiPelitRooms.inRoom")
    h.evaluate('expire()')
    assert play == h.evaluate('AiPelitRooms.soloSession')


@pytest.mark.parametrize('game', GAMES)
def test_refusal_departure_and_offline_replay(site, pilot, game):
    from test_rooms_lib import close

    h, url = start(site, pilot, game)
    freeze(h, game)
    old = h.evaluate("window.original = typeof game!=='undefined' ? game : players; AiPelitRooms.soloSession")

    relay = pilot[1].relay
    attempts = []

    def refuse_once(ws):
        if not attempts:
            attempts.append(True)
            return close(ws, 4004, 'Huone suljettiin')
        relay.connect(ws)

    h.route_web_socket('**/api/rooms/**', refuse_once)
    h.evaluate('AiPelitRooms.openSolo(AiPelitRooms.soloSession)')
    h.wait_for_function('!AiPelitRooms.inRoom')
    assert attempts and h.evaluate("original===(typeof game!=='undefined' ? game : players)")

    h.evaluate('AiPelitRooms.openSolo(AiPelitRooms.soloSession)')
    h.wait_for_function('AiPelitRooms.joined')
    g = follow(pilot[0]('b', url + '?huone=' + h.evaluate('AiPelitRooms.code'), True))
    relay.drop(h)
    h.wait_for_function('!AiPelitRooms.connected')
    h.evaluate('stepMatch(.05)')
    relay.back(h)
    g.wait_for_function('v=>'+viewof(game)+'===v', arg=h.evaluate(viewof(game)))
    g.evaluate('AiPelitRooms.leave()')
    h.wait_for_function('AiPelitRooms.members.filter(m=>m.on).length===1')
    finish(h, game)
    h.context.set_offline(True)
    h.tap('#again' if game == 'pingis' else '#go')
    assert h.evaluate("id=>!!AiPelitRooms.soloSession && AiPelitRooms.soloSession!==id && (typeof game!=='undefined' ? !net : !net.on) && !AiPelitRooms.inRoom", old)
    h.context.set_offline(False)
    h.wait_for_function("typeof game!=='undefined' ? !!load('kesken') : !!load('ottelu')")
    h.reload()
    h.tap('#resume')
    h.evaluate('AiPelitRooms.openSolo(AiPelitRooms.soloSession)')
    h.wait_for_function('AiPelitRooms.joined')
    new = follow(pilot[0]('c', url + '?huone=' + h.evaluate('AiPelitRooms.code'), True))
    assert new.evaluate('AiPelitRooms.round') == h.evaluate('AiPelitRooms.soloSession')


def test_hidden_pingis_publishes_pause_without_frames(site, pilot):
    h, url = start(site, pilot, 'pingis')
    h.add_init_script("""const request = window.requestAnimationFrame.bind(window);
        window.suspended = false;
        window.requestAnimationFrame = fn => request(function frame(t) {
            if (suspended) request(frame);
            else fn(t);
        });
        Object.defineProperty(document, 'hidden', {get: () => suspended});
        window.hidePhone = hidden => {
            suspended = hidden;
            document.dispatchEvent(new Event('visibilitychange'));
        };""")
    h.reload()
    h.tap('#resume')
    freeze(h, 'pingis')
    h.evaluate('AiPelitRooms.openSolo(AiPelitRooms.soloSession)')
    h.wait_for_function('AiPelitRooms.joined')
    b = pilot[0]('b', url + '?huone=' + h.evaluate('AiPelitRooms.code'), True)
    g = follow(b)
    g.wait_for_function("mode==='watch' && game.ph==='play'")
    h.evaluate("stepMatch(.05); hidePhone(true)")
    assert h.evaluate("mode==='paused'")
    g.wait_for_function("mode==='watchPause'", timeout=2000)
    view = viewof('pingis')
    g.wait_for_function('v=>'+view+'===v', arg=h.evaluate(view))
    h.evaluate('hidePhone(false)')
    h.tap('#resume')
    h.evaluate('stepMatch(.05)')
    g.wait_for_function("v=>mode==='watch' && "+view+'===v', arg=h.evaluate(view))
