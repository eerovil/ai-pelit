"""Private solo pictures and confirmed replay for Areena and Shakki."""
import json
import shutil

import pytest

from conftest import ROOT
from test_myrskysaari_v11_join import pilot  # noqa: F401

GAMES = {'areena': 12, 'shakki': 6}
pytestmark = pytest.mark.games(*GAMES)


def begin(h, game, resume=False):
    if game == 'areena':
        h.tap('#go')
    elif resume:
        h.tap('#play')
        h.evaluate("play(findMove(derived.pos,'e2e4')); play(findMove(derived.pos,'e7e5')); keepSolo()")
        h.reload()
        h.tap('#resume')
        assert h.evaluate('derived.uci') == ['e2e4', 'e7e5']
    else:
        h.tap('#play')
    assert h.evaluate('!!AiPelitRooms.soloSession && !AiPelitRooms.inRoom')


def start(site, pilot, game, resume=False):
    shutil.copytree(ROOT / 'games' / game, site.games / game)
    site.build()
    url = f'games/{game}/v{GAMES[game]}/'
    h = pilot[0]('a', url, True)
    begin(h, game, resume)
    return h, url


@pytest.mark.parametrize('game', GAMES)
def test_start(site, pilot, game):
    start(site, pilot, game, True)


def freeze(h, game):
    if game == 'areena':
        h.evaluate("""window.stepMatch=step; step=()=>{}; stateT=.01; held.bow=2;
          stepMatch(.05); delete held.bow; stepMatch(.05)""")
    else:
        h.evaluate("""window.stepMatch=()=>{
            selected=selected===sqIndex('g1') ? sqIndex('b1') : sqIndex('g1');
            askDraw()
        }; stepMatch()""")


def viewof(game):
    if game == 'areena':
        return """JSON.stringify([state,fighters.map(pack),me.max,foe.max,
            arrows.map(a=>[a.x,a.y,a.vx,a.vy,fighters.indexOf(a.from)]),texts,
            matchFriends.viewing ? matchFriends.level : level])"""
    return 'JSON.stringify([derived.uci,derived.pos.b,derived.pos.turn,game.mine,selected,inspect,thinking,result])'


def follow(b):
    b.frame_locator('iframe').locator('#aipr-watch').wait_for()
    g = b.frames[-1]
    g.wait_for_function("matchFriends.viewing && (typeof game!=='undefined' ? !!game : !!me)")
    return g


def finish(h, game):
    if game == 'areena':
        h.evaluate("""foe.dash=0; damage(foe,200,me.x,me.y,0);
            stateT=.01; stepMatch(.05); step=stepMatch; void 0""")
    else:
        h.tap('#resign')
        h.tap('#resign')


def shared(h, g, game):
    arena = game == 'areena'
    h.tap('#go' if arena else '#again')
    for p in (h, g):
        p.wait_for_function('!R.watching && !!R.round && ' +
                            ("!!net && state==='count'" if arena else 'online && !!game && !derived.uci.length'))
    assert h.evaluate('R.round') == g.evaluate('R.round')
    if arena:
        for p in (h, g):
            assert p.evaluate("!net.watch && me.id===R.me && me.hp===me.max && fighters.length===2")
            p.evaluate("""const b=buttons().find(b=>b.k==='bow');
                c.dispatchEvent(new PointerEvent('pointerdown',{pointerId:8, clientX:b.x, clientY:b.y}))""")
        h.wait_for_function('fighters.every(f=>f.ammo<5)')
        g.wait_for_function('fighters.every(f=>f.ammo<5)')
        h.evaluate('foe.dash=0; damage(foe,200,me.x,me.y,0); stateT=.01')
        for p in (h, g):
            p.wait_for_function('net.done')
    else:
        assert [p.evaluate('game.mine') for p in (h, g)] == ['w', 'b']
        for n, (p, move) in enumerate([(h,'f2f3'), (g,'e7e5'), (h,'g2g4'), (g,'d8h4')], 1):
            assert p.evaluate('m=>submitMove(findMove(derived.pos,m))', move)
            for phone in (h, g):
                phone.wait_for_function('n=>derived.uci.length===n', arg=n)
        for p in (h, g):
            assert p.evaluate('result.why') == 'matti'


@pytest.mark.parametrize('game', GAMES)
@pytest.mark.parametrize('route', ['shelf', 'menu', 'room'])
def test_solo(site, pilot, game, route):
    phone, api, errors = pilot
    chess = game == 'shakki'
    h, url = start(site, pilot, game, route == 'shelf')
    freeze(h, game)
    b = phone('b', '#/kaverit' if route == 'shelf' else url, True)
    b.evaluate("""game=>{
        const key='ai-pelit:'+game+':';
        for(const [k,v] of Object.entries({taso:2, peli:{moves:['e2e4']},voitot:7,
          harjoitus:{moves:['d2d4']}, 'tilasto:0':{v:2,h:1,t:0}}))
            localStorage.setItem(key+k, JSON.stringify(v));
    }""", game)
    saves = "game=>Object.fromEntries(Object.entries(localStorage).filter(([k])=>k.startsWith('ai-pelit:'+game+':')))"
    if route == 'menu':
        b.tap('#ai-pelit-back')
        b.tap('#ai-pelit-kaverit')
    elif route == 'room':
        b.tap('#friends' if chess else '#multi')
    # Opening Areena room setup saves the fighter name before joining.
    before = b.evaluate(saves, game)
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
    if not chess:
        h.evaluate('me.dash=.15; foe.swing=.2; damage(foe,5,me.x,me.y,0)')
        g.wait_for_function("me.dash>0 && foe.swing>0 && foe.flash>0 && me.ammo===4 && foe.hp===foe.max-5")
    b.reload()
    g = follow(b)
    expected = h.evaluate(view)
    g.wait_for_function('v=>'+view+'===v', arg=expected)
    b.touchscreen.tap(155, 410)
    assert g.evaluate(view) == expected
    assert g.evaluate('!online && !submitMove(legalMoves(derived.pos)[0])' if chess else
                      '!net && pad.id===null && level===2 && wins===7')
    assert g.evaluate('R.round') == api.want
    finish(h, game)
    g.wait_for_function('!R.watching')
    assert ('Luovutus' if chess else 'voitti') in g.locator('#aipr-extra').inner_text()
    assert h.evaluate("load('tilasto:0').h===1 && !load('peli')" if chess else
                      "wins===1 && level===2")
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
    assert g.evaluate("typeof game!=='undefined' ? !game : !me")
    room, me, first = pictures[0]
    assert first['to'] != me
    pic = first['picture']
    assert len(json.dumps(first)) < 64000
    chess = game == 'shakki'
    broken = dict(moves=['e2e7']) if chess else dict(fighters=[])
    for changes in (dict(picture={}), dict(round='other'), dict(result='invalid'), dict(picture=dict(pic, **broken))):
        original(room, me, json.dumps(dict(first, n=99999, **changes)))
    original(room, me, json.dumps(first))
    g.wait_for_function("!!game" if chess else "!!me")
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
    assert g.evaluate("!matchFriends.viewing && (typeof game!=='undefined' ? !game : !me)")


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
    assert play and h.evaluate("(typeof game!=='undefined' ? !online : !net) && !AiPelitRooms.inRoom")
    h.evaluate('expire()')
    assert play == h.evaluate('AiPelitRooms.soloSession')


@pytest.mark.parametrize('game', GAMES)
def test_refusal_departure_and_offline_replay(site, pilot, game):
    from test_rooms_lib import close

    h, url = start(site, pilot, game)
    freeze(h, game)
    old = h.evaluate("window.original = typeof game!=='undefined' ? game : me; AiPelitRooms.soloSession")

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
    assert attempts and h.evaluate("original===(typeof game!=='undefined' ? game : me)")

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
    h.tap('#again' if game == 'shakki' else '#go')
    assert h.evaluate("id=>!!AiPelitRooms.soloSession && AiPelitRooms.soloSession!==id && (typeof game!=='undefined' ? !online : !net) && !AiPelitRooms.inRoom", old)
    h.context.set_offline(False)
    h.reload()
    h.tap('#resume' if game == 'shakki' else '#go')
    h.evaluate('AiPelitRooms.openSolo(AiPelitRooms.soloSession)')
    h.wait_for_function('AiPelitRooms.joined')
    new = follow(pilot[0]('c', url + '?huone=' + h.evaluate('AiPelitRooms.code'), True))
    assert new.evaluate('AiPelitRooms.round') == h.evaluate('AiPelitRooms.soloSession')


def direct(pilot, h, url, key='b'):
    h.evaluate('R.openSolo(R.soloSession)')
    h.wait_for_function('R.joined')
    return follow(pilot[0](key, url + '?huone=' + h.evaluate('R.code'), True))


def test_countdown_knockout_and_loss(site, pilot):
    h, url = start(site, pilot, 'areena')
    h.evaluate('window.tick=step; step=()=>{}; level=8; newFight()')
    g = direct(pilot, h, url)
    assert g.evaluate("[state, countText(), me.max, foe.max, matchFriends.level]") == ['count', '3', 100, 145, 8]
    h.evaluate('stateT=.01; tick(.05); damage(me,200,foe.x,foe.y,0)')
    g.wait_for_function("state==='ko' && me.out && !net")
    h.evaluate('stateT=.01; tick(.05); step=tick; void 0')
    g.wait_for_function('!R.watching')
    assert h.evaluate('losses===1 && level===8')
    assert '💀' not in g.locator('#aipr-extra').inner_text()
    shared(h, g, 'areena')


def test_practice_mate_undo_branch_reload_and_replay(site, pilot):
    from test_shakki_v6 import set_moves, tap

    h, url = start(site, pilot, 'shakki')
    h.tap('#toMenu')
    h.tap('#colors button[data-c=b]')
    h.tap('#practice')
    moves = ['f2f3', 'e7e5', 'g2g4']
    set_moves(h, moves)
    g = direct(pilot, h, url)
    play = h.evaluate('R.soloSession')
    assert g.evaluate('flipped() && game.practice')
    tap(h, 'd8')
    g.wait_for_function("selected===inspect && selected===sqIndex('d8') && movesFrom(selected).length>0")
    tap(h, 'h4')
    g.wait_for_function("result?.why==='matti' && derived.uci[3]==='d8h4'")
    h.tap('#endUndo')
    g.wait_for_function('derived.uci.length===3 && !result')
    h.evaluate("submitMove(findMove(derived.pos,'d8e7')); clearTimeout(aiTimer)")
    g.wait_for_function("derived.uci[3]==='d8e7' && thinking")
    h.evaluate("undo(); submitMove(findMove(derived.pos,'d8h4'))")
    g.wait_for_function("derived.uci[3]==='d8h4' && !thinking && result.why==='matti'")
    assert g.evaluate('R.round') == play
    assert g.evaluate("!load('harjoitus') && !load('tilasto:0')")
    h.reload()
    h.tap('#resumePractice')
    assert h.evaluate('R.soloSession') != play
    h.tap('#endUndo')
    assert h.evaluate('derived.uci') == moves
    g = direct(pilot, h, url, 'c')
    h.evaluate("submitMove(findMove(derived.pos,'d8h4'))")
    g.wait_for_function("result?.why==='matti'")
    shared(h, g, 'shakki')
    assert h.evaluate("load('harjoitus').moves") == moves + ['d8h4']
    assert h.evaluate("load('peli').moves") == []


def test_promotion_and_draw(site, pilot):
    from test_shakki_v6 import set_moves, tap

    h, url = start(site, pilot, 'shakki')
    set_moves(h, ['a2a4','b7b5','a4b5','a7a6','b5a6','c8b7','a6b7','b8c6'])
    g = direct(pilot, h, url)
    assert g.evaluate('derived.moves.filter(m=>m.cap).length') == 3
    tap(h, 'b7')
    tap(h, 'a8')
    g.wait_for_function("game.promotion && $('status').textContent.includes('korotus')")
    h.tap('#promoCancel')
    g.wait_for_function('!game.promotion')
    tap(h, 'a8')
    h.tap('#promoPieces button[data-p=n]')
    g.wait_for_function("derived.uci[8]==='b7a8n'")
    set_moves(h, ['g1f3','g8f6','f3g1','f6g8'] * 2)
    h.evaluate("result=gameStatus(derived); finish()")
    g.wait_for_function('!R.watching')
    assert 'Tasapeli' in g.locator('#aipr-extra').inner_text()


@pytest.mark.parametrize('game', GAMES)
def test_unpaused_and_recover_missing_start(site, pilot, game):
    h, url = start(site, pilot, game)
    chess = game == 'shakki'
    if chess:
        h.evaluate("submitMove(findMove(derived.pos,'e2e4'))")
    g = direct(pilot, h, url)
    if chess:
        g.wait_for_function('derived.uci.length===2 && !thinking')
        h.evaluate('submitMove(legalMoves(derived.pos)[0])')
        g.wait_for_function('derived.uci.length>=3')
    else:
        g.wait_for_function("state==='fight' && foe.y!==60")
        h.evaluate("window.stepMatch=step;step=()=>{};void 0")
    finish(h, game)
    g.wait_for_function('!R.watching')
    relay = pilot[1].relay
    original = relay.message
    dropped = []

    def lose_start(room, me, text):
        if text != '_ping' and me == room['host']:
            msg = json.loads(text)
            if msg['t'] == '_start' or dropped:
                dropped.append(msg)
                return
        original(room, me, text)

    relay.message = lose_start
    h.evaluate("window.starts=0; R.on('start',()=>starts++); void 0")
    h.tap('#again' if chess else '#go')
    ready = 'online && !!game && !derived.uci.length' if chess else '!!net && !net.done'
    h.wait_for_function(ready)
    round_id = h.evaluate('R.round')
    assert dropped[0]['round'] == round_id
    relay.drop(h)
    relay.message = original
    relay.back(h)
    g.wait_for_function(ready)
    assert round_id == g.evaluate('R.round') == h.evaluate('R.round')
    assert h.evaluate('starts') == 1


def test_chess_overflow_and_invalid_resume(site, pilot):
    h, url = start(site, pilot, 'shakki')
    h.tap('#toMenu')
    h.evaluate("save('peli',{...load('peli'),moves:['e2e7']});$('resume').click()")
    assert h.evaluate('!game && !R.soloSession')
    begin(h, 'shakki')
    g = direct(pilot, h, url)
    extra = follow(pilot[0]('c', url + '?huone=' + h.evaluate('R.code'), True))
    finish(h, 'shakki')
    h.tap('#again')
    for guest in (g, extra):
        guest.wait_for_function('online && !!game && !derived.uci.length')
        assert guest.evaluate('R.round') == h.evaluate('R.round')
    assert sum(guest.evaluate('R.watching') for guest in (g, extra)) == 1


def test_changed_roster_retries_once(site, pilot):
    h, url = start(site, pilot, 'areena')
    freeze(h, 'areena')
    g = direct(pilot, h, url)
    phone, api, errors = pilot
    c = phone('c', url + '?huone=' + h.evaluate('R.code'), True)
    follow(c)
    finish(h, 'areena')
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
    g.wait_for_function("!!net && fighters.length===2")
    assert len(seats) == 2 and seats[1] == seats[0][:-1]


def test_watched_name_and_arrow_follow_drawn_fighter(site, pilot):
    h, url = start(site, pilot, 'areena')
    freeze(h, 'areena')
    g = direct(pilot, h, url)
    # Control the viewer's render clock while the host sends another 50 ms of play.
    g.evaluate("""stamp=>{
        window.nowMs=10000; performance.now=()=>nowMs;
        me.tr.snap(stamp,{x:me.x,y:me.y,travel},10);
        window.firstX=me.x; window.firstY=arrows[0].y; nowMs+=50;
    }""", h.evaluate('soloClock'))
    h.evaluate("me.x+=10; stepMatch(.05)")
    g.wait_for_function('me.x>firstX')
    frames = g.evaluate("""() => {
        const translate=x.translate.bind(x), text=x.strokeText.bind(x);
        let body, label, arrow;
        x.translate=(a,b)=>{
            if (Math.abs(b-W2(me.x,me.y)[1])<.01) body=a;
            if (Math.abs(a-W2(arrows[0].x,0)[0])<.01 && b<W2(0,me.y-10)[1]) arrow=b;
            translate(a,b);
        };
        x.strokeText=(s,a,b)=>{if(s===me.name)label=a;text(s,a,b)};
        return [10145,10500,10800].map(t=>{
            nowMs=t; draw();
            const p=(body-W2(firstX,0)[0])/((me.x-firstX)*scale);
            return [p,(label-body)/scale,(arrow-W2(0,firstY)[1])/((arrows[0].y-firstY)*scale)];
        });
    }""")
    assert 0 < frames[0][0] < 1
    assert all(
        abs(offset) < .001 and abs(arrow - body) < .001 for body, offset, arrow in frames), frames
    assert frames[1][0] == pytest.approx(1)
    assert frames[2] == pytest.approx(frames[1])
