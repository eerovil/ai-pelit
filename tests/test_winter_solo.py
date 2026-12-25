"""Private winter races and the first full race with friends (#944)."""
import json
import shutil

import pytest

from conftest import ROOT
from test_myrskysaari_v11_join import pilot  # noqa: F401

GAMES = dict(hiihto=20, pulkkamaki=12)
pytestmark = [pytest.mark.games(*GAMES), pytest.mark.alone]


def rect(p, name):
    p.wait_for_function(f"!!ui.{name}")
    x, y = p.evaluate(f"() => {{const r=ui.{name};return [r.x+r.w/2,r.y+r.h/2]}}")
    p.touchscreen.tap(x, y)


def begin(h, game):
    if game == 'hiihto':
        rect(h, 'wax[0]')
    else:
        h.tap('#go')


def start(site, pilot, game, alternate=False):
    shutil.copytree(ROOT / 'games' / game, site.games / game)
    site.build()
    url = f'games/{game}/v{GAMES[game]}/'
    h = pilot[0]('a', url, True)
    if alternate:
        if game == 'hiihto':
            h.evaluate("level=maxLevel=3;setStyle('luistelu')")
        else:
            h.tap('#view')
    begin(h, game)
    assert h.evaluate('!!RM.soloSession && !RM.inRoom')
    return h, url


def follow(b):
    b.frame_locator('iframe').locator('#aipr-watch').wait_for()
    g = b.frames[-1]
    g.wait_for_function("RM.watching && winterFriends.viewing && mode!=='netwait'")
    return g


def finish(h, game, passed=True):
    if game == 'hiihto':
        h.evaluate("passed=>{mode='race';P.road='done';P.z=course.len;if(!passed)P.t=course.par+1;step(.01);resultT=1}", passed)
        h.wait_for_function("mode==='done'")
    else:
        h.evaluate("mode='run';me.s=hill.len;me.fin=true;endT=.01")
        h.wait_for_function("mode==='end'")


def replay(h, game):
    if game == 'hiihto':
        h.touchscreen.tap(155, 410)
    else:
        h.tap('#again')


def shared(h, g, game):
    ski = game == 'hiihto'
    expected = h.evaluate('[level+Number(result.passed),style]' if ski else 'hill.n')
    replay(h, game)
    for p in (h, g):
        if ski:
            p.wait_for_function("net && mode==='wax'")
            assert p.evaluate('[level,style]') == expected
            p.evaluate('chooseWax(0)')
        else:
            p.wait_for_function("net && mode==='count'")
            assert p.evaluate('hill.n') == expected
    for p in (h, g):
        p.wait_for_function("!RM.watching && " + ("mode==='race'" if ski else "mode==='run'"))
    assert h.evaluate('RM.round') == g.evaluate('RM.round')
    assert h.evaluate('RM.me') != g.evaluate('RM.me')
    for p, dx in ((h, 65), (g, -65)):
        p.evaluate("""dx => {
          for (const [type,x] of [['pointerdown',100],['pointermove',100+dx]])
            c.dispatchEvent(new PointerEvent(type,{pointerId:5,clientX:x,clientY:490}));
        }""", dx)
    if ski:
        h.wait_for_function("P.lane>net.skiers.find(k=>k.kind==='net').lane")
    else:
        h.wait_for_function("me.steer>0 && net.sleds.find(r=>r.kind==='net').sl.steer<0")


@pytest.mark.parametrize('game', GAMES)
@pytest.mark.parametrize('route', ['shelf', 'menu', 'room'])
def test_watch_race(site, pilot, game, route):
    h, url = start(site, pilot, game, route == 'menu')
    ski = game == 'hiihto'
    h.evaluate("countT=.01")
    h.wait_for_function("mode==='race'" if ski else "mode==='run'")
    b = pilot[0]('b', '#/kaverit' if route == 'shelf' else url, True)
    key = f'ai-pelit:{game}:'
    b.evaluate("""k=>localStorage.setItem(k+(k.includes('hiihto')?'tyyli':'kamera'),
        JSON.stringify(k.includes('hiihto')?'luistelu':'back'))""", key)
    saves = "k=>Object.entries(localStorage).filter(([a])=>a.startsWith(k)).sort()"
    before = b.evaluate(saves, key)
    if route == 'menu':
        b.tap('#ai-pelit-back')
        b.tap('#ai-pelit-kaverit')
    elif route == 'room':
        rect(b, 'friends') if ski else b.tap('#friends')
    with b.expect_response('**/friends/watch'):
        b.tap(dict(menu='#playingFriends button', shelf='.friend-join', room='#aipr-playing button')[route])
    with h.expect_request(lambda r: r.url.endswith('/presence') and r.post_data_json.get('room')):
        h.evaluate('AiPelitKaverit.activityChanged()')
    b.evaluate('AiPelitKaverit.refresh()')
    g = follow(b)
    if route == 'shelf':
        b.reload()
        g = follow(b)
        b.set_viewport_size(dict(width=740, height=360))
    assert h.evaluate('RM.soloSession') == g.evaluate('RM.round')
    assert g.evaluate('!net')
    b.touchscreen.tap(155, 210)
    if ski:
        assert g.evaluate('!touches.size && style') == h.evaluate('style')
        h.evaluate("""say(npcs[0],'Moi');
          if(course.road){P.z=course.road.z0-1.2;P.v=6}
          else {P.fallT=1.5;falls++}""")
        g.wait_for_function("bubbles.some(b=>b.text==='Moi') && P.fallT>0 && falls && (!course.road || P.road==='edge')")
    else:
        assert g.evaluate('!pointers.size && sleds.length===4 && me===sleds[0] && me.view') == h.evaluate('camView')
        h.evaluate("me.air=true;me.y+=20;me.trick={type:'front',t:0};me.gifts=[0];me.points=20")
        g.wait_for_function("me.air && me.trick?.type==='front' && me.gifts.includes(0)")
        h.evaluate("me.fin=true;finishLine()")
        g.wait_for_function("me.fin && endT>0")
    finish(h, game, route != 'menu')
    g.wait_for_function("!RM.watching")
    summary = g.locator('#aipr-extra').inner_text()
    if ski:
        assert ('Aikaraja ylittyi' if route == 'menu' else 'Taso läpi') in summary
    else:
        for i, row in enumerate(h.evaluate('result.rows'), 1):
            name = 'Laskija' if row['me'] else row['name']
            assert f"{i}. {name} {row['points']} p" in summary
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
    g.wait_for_function('winterFriends.viewing')
    assert g.evaluate("mode==='netwait'")
    room, me, first = pictures[0]
    assert first['to'] != me
    pic = first['picture']
    assert len(json.dumps(first)) < 64000
    ski = game == 'hiihto'
    broken = dict(traffic=[None]) if ski else dict(sleds=[*pic['sleds'][:3], None])
    for changes in (dict(picture={}), dict(round='other'), dict(picture=dict(pic, **broken))):
        original(room, me, json.dumps(dict(first, n=99999, **changes)))
    original(room, me, json.dumps(first))
    g.wait_for_function("mode!=='netwait'")
    assert not g.evaluate('net')
    relay.message = original
    h.evaluate('countT=.01')
    moving = "mode==='race' && P.t>0" if ski else "mode==='run' && runT>0"
    g.wait_for_function(moving)
    original(room, me, json.dumps(first))
    assert g.evaluate(moving)
    finish(h, game)
    g.wait_for_function('!RM.watching')
    original(room, me, json.dumps(dict(first, n=999999)))
    assert g.evaluate('!winterFriends.viewing && !net')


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
      function again() {
        if (typeof chooseWax==='function') down(5,100,200);
        else document.querySelector('#again').click();
      }
      again(); again();
    ''')
    assert h.evaluate('requests===1 && RM.sharing')
    h.evaluate('expire()')
    if game == 'hiihto':
        h.wait_for_function("mode==='wax'")
        begin(h, game)
    play = h.evaluate('RM.soloSession')
    assert play and h.evaluate("!net && !RM.inRoom")
    h.evaluate('expire()')
    assert play == h.evaluate('RM.soloSession')


@pytest.mark.parametrize('game', GAMES)
def test_refusal_departure_and_offline_replay(site, pilot, game):
    from test_rooms_lib import close

    h, url = start(site, pilot, game)
    old = h.evaluate("RM.soloSession")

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
    assert attempts and h.evaluate("!net && !!RM.soloSession")

    h.evaluate('RM.openSolo(RM.soloSession)')
    h.wait_for_function('RM.joined')
    g = follow(pilot[0]('b', url + '?huone=' + h.evaluate('RM.code'), True))
    g.evaluate('RM.leave()')
    h.wait_for_function('RM.members.filter(m=>m.on).length===1')
    finish(h, game)
    h.context.set_offline(True)
    replay(h, game)
    if game == 'hiihto':
        begin(h, game)
    assert h.evaluate("id=>!!RM.soloSession && RM.soloSession!==id && !net && !RM.inRoom", old)
    h.context.set_offline(False)
    h.reload()
    assert h.evaluate('!RM.soloSession && !RM.inRoom')
