"""One private race, then a confirmed start for both drivers (#947)."""
import json
import shutil

import pytest

from conftest import ROOT
from test_myrskysaari_v11_join import pilot  # noqa: F401

GAMES = dict(kaahari=10, vuoristorata=15)
pytestmark = [pytest.mark.games(*GAMES), pytest.mark.alone]


def begin(h, game):
    h.tap('#go' if game == 'kaahari' else '#aja')
    assert h.evaluate('!!AiPelitRooms.soloSession && !AiPelitRooms.inRoom')


def start(site, pilot, game):
    shutil.copytree(ROOT / 'games' / game, site.games / game)
    site.build()
    url = f'games/{game}/v{GAMES[game]}/'
    h = pilot[0]('a', url, True)
    begin(h, game)
    return h, url


def follow(b):
    b.frame_locator('iframe').locator('#aipr-watch').wait_for()
    g = b.frames[-1]
    g.wait_for_function("""AiPelitRooms.watching && trackFriends.viewing &&
      (typeof race!=='undefined' ? race?.mode==='watch' : !net && game.mode!=='netwait')""")
    return g


def finish(h, game):
    if game == 'kaahari':
        h.evaluate("goRun(70); me.prog=LAPS*T.L+3; tick(.01); race.doneT=0; tick(.01)")
        h.wait_for_function("race.phase==='over'")
    else:
        h.evaluate("game.mode='ride';game.car.s=game.track.finish;game.car.v=10;game.car.t=80;step(.01)")
        h.wait_for_function("game.mode==='done'")


def shared(h, g, game, change=False):
    kart = game == 'kaahari'
    if change and kart:
        h.locator('.track').nth(1).tap()
    h.tap('#go' if kart else '#seuraava' if change else '#uudestaan')
    for p in (h, g):
        p.wait_for_function("race.mode==='net' && race.phase==='run'" if kart else "!!net && game.mode==='ride'")
        if change:
            assert p.evaluate("race.tr===1" if kart else "game.level===2")
        assert p.evaluate("!AiPelitRooms.watching && (typeof race!=='undefined' ? me.id===R.me && me.lap===0 : meK().id===RM.me && !game.car.fin)")
    assert h.evaluate('AiPelitRooms.round') == g.evaluate('AiPelitRooms.round')
    assert h.evaluate('AiPelitRooms.me') != g.evaluate('AiPelitRooms.me')
    for p, side in ((h, 'left'), (g, 'right')):
        if kart:
            p.evaluate("""side=>{const b=BTN[side]; c.dispatchEvent(new PointerEvent('pointerdown',
              {pointerId:5,clientX:b.x+20,clientY:b.y+20}))}""", side)
            assert p.evaluate('input.' + side)
        else:
            p.evaluate("""side=>{const b=$(side==='left'?'vauhti':'jarru'); b.setPointerCapture=()=>{};
              b.dispatchEvent(new PointerEvent('pointerdown',{pointerId:5}))}""", side)
            p.wait_for_function('game.car.boost' if side == 'left' else 'game.car.brake')


@pytest.mark.parametrize('game', GAMES)
@pytest.mark.parametrize('route', ['shelf', 'menu', 'room'])
def test_drive(site, pilot, game, route):
    h, url = start(site, pilot, game)
    kart = game == 'kaahari'
    if kart:
        h.evaluate("""goRun(6); me.item='pommi';useItem(); me.item='tnt';useItem();
          me.item='turbo'; me.drift=1; me.boost=.7; me.lap=1; race.fruits[0].t=1;
          race.crates[0].t=2; window.move=tick; tick=()=>{}""")
    else:
        h.evaluate("""go(); game.car.s=game.track.zones[0].s0-12;game.car.t=6;game.car.v=18;
          game.car.took.add(0);crash('side');window.move=step;step=()=>{}""")
    b = pilot[0]('b', '#/kaverit' if route == 'shelf' else url, True)
    key = f'ai-pelit:{game}:'
    saves = "k=>Object.entries(localStorage).filter(([a])=>a.startsWith(k))"
    before = b.evaluate(saves, key)
    if route == 'menu':
        b.tap('#ai-pelit-back')
        b.tap('#ai-pelit-kaverit')
    elif route == 'room':
        b.tap('#multi' if kart else '#kaverit')
    with b.expect_response('**/friends/watch'):
        b.tap(dict(menu='#playingFriends button', shelf='.friend-join', room='#aipr-playing button')[route])
    with h.expect_request(lambda r: r.url.endswith('/presence') and r.post_data_json.get('room')):
        h.evaluate('AiPelitKaverit.activityChanged()')
    b.evaluate('AiPelitKaverit.refresh()')
    g = follow(b)
    if route == 'shelf':
        b.reload()
        g = follow(b)
    assert h.evaluate('AiPelitRooms.soloSession') == g.evaluate('AiPelitRooms.round')
    b.touchscreen.tap(55, 680)
    if kart:
        assert g.evaluate("""race.t===6 && !fingers.size && me.item==='turbo' && me.lap===1 &&
          me.drift===1 && me.boost===.7 && race.karts.length===KARTS && race.bombs.length===1 &&
          race.tnts.length===1 && race.fruits[0].t===1 && race.crates[0].t===2""")
        h.evaluate('me.x=123; race.karts[1].prog=321')
        g.wait_for_function('me.x===123 && race.karts[1].prog===321')
        h.evaluate('tick=move')
    else:
        assert g.evaluate("""game.car.t===6 && !held.boost.size && game.car.took.has(0) &&
          game.mode==='crash' && game.crashFrom.v===18 && $('merkki').textContent.includes('12 m')""")
        h.evaluate('step=move;game.crashT=CRASH_WAIT')
        g.wait_for_function("game.mode==='ride' && game.car.t>6")
    finish(h, game)
    g.wait_for_function('!AiPelitRooms.watching')
    assert 'Maalissa' in g.locator('#aipr-extra').inner_text()
    assert b.evaluate(saves, key) == before
    shared(h, g, game, route == "room")


@pytest.mark.parametrize('game', GAMES)
def test_missing_invalid_and_old_pictures(site, pilot, game):
    phone, api, errors = pilot
    h, url = start(site, pilot, game)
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
    g.wait_for_function('trackFriends.viewing')
    assert g.evaluate("typeof race!=='undefined' ? !race || race.mode!=='watch' : game.mode==='netwait'")
    room, me, first = pictures[0]
    assert first['to'] != me
    pic = first['picture']
    assert len(json.dumps(first)) < 64000
    kart = game == 'kaahari'
    broken = dict(karts=pic['karts'][1:]) if kart else dict(car=dict(pic['car'], took=[-1]))
    for changes in (dict(picture={}), dict(round='other'), dict(picture=dict(pic, **broken))):
        original(room, me, json.dumps(dict(first, n=99999, **changes)))
    original(room, me, json.dumps(first))
    g.wait_for_function("race?.mode==='watch'" if kart else "game.mode==='count'")
    relay.message = original
    h.evaluate("goRun(3)" if kart else "go();game.car.t=3")
    advanced = 'race.t>=3' if kart else 'game.car.t>=3'
    g.wait_for_function(advanced)
    original(room, me, json.dumps(first))
    assert g.evaluate(advanced)
    finish(h, game)
    g.wait_for_function('!AiPelitRooms.watching')
    original(room, me, json.dumps(dict(first, n=999999)))
    assert g.evaluate("!trackFriends.viewing && (typeof race!=='undefined' ? race?.mode!=='watch' : game.mode==='menu')")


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
      const button = document.querySelector('#go, #uudestaan');
      button.click(); button.click();
    ''')
    assert h.evaluate('requests===1 && AiPelitRooms.sharing')
    h.evaluate('expire()')
    play = h.evaluate('AiPelitRooms.soloSession')
    assert play and h.evaluate("(typeof race!=='undefined' ? race.mode==='solo' : !net) && !AiPelitRooms.inRoom")
    h.evaluate('expire()')
    assert play == h.evaluate('AiPelitRooms.soloSession')


@pytest.mark.parametrize('game', GAMES)
def test_refusal_departure_and_offline_replay(site, pilot, game):
    from test_rooms_lib import close

    h, url = start(site, pilot, game)
    old = h.evaluate("window.original = typeof race!=='undefined' ? race : game.car; AiPelitRooms.soloSession")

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
    assert attempts and h.evaluate("original===(typeof race!=='undefined' ? race : game.car)")

    h.evaluate('AiPelitRooms.openSolo(AiPelitRooms.soloSession)')
    h.wait_for_function('AiPelitRooms.joined')
    g = follow(pilot[0]('b', url + '?huone=' + h.evaluate('AiPelitRooms.code'), True))
    g.evaluate('AiPelitRooms.leave()')
    h.wait_for_function('AiPelitRooms.members.filter(m=>m.on).length===1')
    finish(h, game)
    h.context.set_offline(True)
    h.tap('#go' if game == 'kaahari' else '#uudestaan')
    assert h.evaluate("id=>!!AiPelitRooms.soloSession && AiPelitRooms.soloSession!==id && (typeof race!=='undefined' ? race.mode==='solo' : !net) && !AiPelitRooms.inRoom", old)
    h.context.set_offline(False)
    h.reload()
    begin(h, game)
    h.evaluate('AiPelitRooms.openSolo(AiPelitRooms.soloSession)')
    h.wait_for_function('AiPelitRooms.joined')
    new = follow(pilot[0]('c', url + '?huone=' + h.evaluate('AiPelitRooms.code'), True))
    assert new.evaluate('AiPelitRooms.round') == h.evaluate('AiPelitRooms.soloSession')
