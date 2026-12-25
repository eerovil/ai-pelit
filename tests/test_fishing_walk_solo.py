"""Private solo pictures and the first shared round."""
import json
import shutil

import pytest
from playwright.sync_api import TimeoutError as PlaywrightTimeoutError

from conftest import ROOT
from moving_view import check_moving_view
from test_myrskysaari_v11_join import pilot  # noqa: F401

GAMES = {'koiralenkki': 2, 'pilkki': 11}
pytestmark = [pytest.mark.games(*GAMES), pytest.mark.alone]


def begin(h, game, resume=False):
    h.tap('#go')
    if resume:
        if game == 'pilkki':
            h.evaluate('myG=425; myN=1; left=144; keepContest()')
            h.reload()
            h.tap('#resume')
            assert h.evaluate('myG') == 425
        else:
            h.evaluate("world.dogs[0].pts=14; keepWalk()")
            h.reload()
            h.wait_for_function("mode==='play'")
            assert h.evaluate('world.dogs[0].pts') == 14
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
    start(site, pilot, game, True)


def freeze(h, game):
    if game == 'koiralenkki':
        h.wait_for_function('!!V3')
        h.evaluate("""window.realStep=step; step=()=>{}; window.think=dogThink;dogThink=()=>{}; world.cd=1; void 0""")
    else:
        h.evaluate("window.realStep=update; update=()=>{}; radar='kaiku'; void 0")


def viewof(game):
    if game == 'koiralenkki':
        return '(world && JSON.stringify(packWalk(world)))'
    return ('JSON.stringify([phase,seed,me.x,me.y,left,myG,myN,radar,bait,baitOpen,drill,'
            'beat,jigD,nib,fight?.T,landed,snapWhy,rivals.map(r=>[r.x,r.y,r.g])])')


def follow(b):
    b.frame_locator('iframe').locator('#aipr-watch').wait_for()
    g = b.frames[-1]
    g.wait_for_function("typeof walkView!=='undefined' ? walkView.viewing && !!world : fishingView.viewing && playing()")
    return g


def finish(h, game, success=False):
    if game == 'koiralenkki':
        h.evaluate("""ok=>{step=realStep; dogThink=think; world.ph='play';
            if(ok){world.walker.y=world.len+1;world.dogs.forEach(d=>d.y=world.len)}
            else world.hearts=0}""", success)
        h.wait_for_function("mode==='end'")
    else:
        h.evaluate('update=realStep;left=.001;update(DT)')


def shared(h, g, game, shot=None):
    dog = game == 'koiralenkki'
    h.tap('#again' if dog else '#go')
    for p in (h, g):
        p.wait_for_function('!AiPelitRooms.watching && !!AiPelitRooms.round && ' +
                            ("mode==='netplay' && !!me" if dog else "net.on && phase==='ice'"))
        assert p.evaluate("world.t<2 && !joyOf(world)" if dog else "left>290 && !myG && !myN")
    assert h.evaluate('AiPelitRooms.round') == g.evaluate('AiPelitRooms.round')
    if dog:
        assert sorted(p.evaluate('me===world.walker') for p in (h, g)) == [False, True]
        for p in (h, g):
            p.wait_for_function("world.ph==='play'")
            p.evaluate("""for (const [type,x] of [['pointerdown',110],['pointermove',160]])
                c.dispatchEvent(new PointerEvent(type,{pointerId:6,clientX:x,clientY:330,bubbles:true}))""")
            p.wait_for_function('me.ix>0')
    else:
        for p in (h, g):
            p.evaluate("""c.dispatchEvent(new PointerEvent('pointerdown',
                {pointerId:6,clientX:actBtn.x+12,clientY:actBtn.y+12,bubbles:true}))""")
            p.wait_for_function("phase==='drill'")
        h.evaluate('turnAuger(40)')
        assert h.evaluate("phase==='jig'") and g.evaluate("phase==='drill'")
    if shot:
        shot()
    h.evaluate('world.hearts=0' if dog else 'left=.01')
    for p in (h, g):
        p.wait_for_function("mode==='end'" if dog else "phase==='done'")


@pytest.mark.parametrize('game', GAMES)
def test_moving_view(site, pilot, game):
    phone, api, _ = pilot
    h, _ = start(site, pilot, game)
    b = phone('b', '#/kaverit', True)
    session = h.evaluate('AiPelitRooms.soloSession')
    with b.expect_response('**/friends/watch'):
        b.tap('.friend-join')
    assert session and api.want == session
    with h.expect_request(lambda r: r.url.endswith('/presence') and r.post_data_json.get('room')):
        h.evaluate('AiPelitKaverit.activityChanged()')
    b.evaluate('AiPelitKaverit.refresh()')
    g = follow(b)
    assert g.evaluate('AiPelitRooms.round') == session
    check_moving_view(h, g, clock='world.t' if game == 'koiralenkki' else 'left',
                      view=viewof(game), freeze=lambda: freeze(h, game))


def test_stuck_viewer(browser):
    with browser.new_page() as page:
        page.set_default_timeout(500)
        with pytest.raises(PlaywrightTimeoutError):
            check_moving_view(page, page, clock='42', view='JSON.stringify([42])',
                              freeze=lambda: pytest.fail('Froze before the viewer moved'))


@pytest.mark.parametrize('game', GAMES)
@pytest.mark.parametrize('route', ['shelf', 'menu', 'room'])
def test_solo(site, pilot, game, route):
    phone, api, errors = pilot
    dog = game == 'koiralenkki'
    h, url = start(site, pilot, game, route == 'shelf')
    freeze(h, game)
    b = phone('b', '#/kaverit' if route == 'shelf' else url, True)
    h.evaluate('keepWalk()' if dog else 'keepContest()')
    slot = 'kesken2' if dog else 'kisa3'
    saved = h.evaluate("k=>localStorage.getItem(k)", f'ai-pelit:{game}:{slot}')
    assert saved
    b.evaluate("""([game,slot,saved])=>{
        const key='ai-pelit:'+game+':';
        localStorage.setItem(key+slot,saved);
        localStorage.setItem(key+'taso','2');
        sessionStorage.setItem('koiralenkki:vuorot','prior');
    }""", [game,slot,saved])
    saves = "game=>Object.fromEntries(Object.entries(localStorage).filter(([k])=>k.startsWith('ai-pelit:'+game+':')))"
    before = b.evaluate(saves, game)
    if route == 'menu':
        b.tap('#ai-pelit-back')
        b.tap('#ai-pelit-kaverit')
    elif route == 'room':
        b.tap('#friends' if dog else '#multi')
    with b.expect_response('**/friends/watch'):
        b.tap(dict(menu='#playingFriends button', shelf='.friend-join', room='#aipr-playing button')[route])
    assert api.want == h.evaluate('AiPelitRooms.soloSession')
    with h.expect_request(lambda r: r.url.endswith('/presence') and r.post_data_json.get('room')):
        h.evaluate('AiPelitKaverit.activityChanged()')
    b.evaluate('AiPelitKaverit.refresh()')
    g = follow(b)
    view = viewof(game)
    assert g.evaluate(view) == h.evaluate(view)
    if dog:
        moves = ["world.ph='play';world.cd=0;world.walker.y+=1;world.t+=2;world.dogs[0].pts++;"
                 "world.dogs[0].wraps.push({p:world.posts[0],side:1,bend:.5});relast(world,world.dogs[0])"]
    else:
        moves = ["radar='ei';iceAction();turnAuger(9)", "radar='kaiku';turnAuger(40);baitOpen=true",
                 "baitOpen=false;jigD=2;nib=.4;radar='tutka';bite(pond[0])",
                 "strike();fight.T=.84", "snap()", "toJig();bite(pond[1]);strike();land()"]
    for move in moves:
        h.evaluate(move)
        g.wait_for_function('v=>'+view+'===v', arg=h.evaluate(view))
    if route == 'shelf':
        b.reload()
        g = follow(b)
    expected = h.evaluate(view)
    b.set_viewport_size(dict(width=740, height=360))
    b.touchscreen.tap(275, 250)
    assert g.evaluate(view) == expected
    assert g.evaluate('!net && !stick && btn===null' if dog else '!net.on && !holding')
    assert g.evaluate('AiPelitRooms.round') == api.want
    success = route == 'menu'
    finish(h, game, success)
    g.wait_for_function('!AiPelitRooms.watching')
    result = ('Kotona' if success else 'Sydämet') if dog else 'sija'
    assert result in g.locator('#aipr-extra').inner_text()
    assert b.evaluate(saves, game) == before
    assert b.evaluate("sessionStorage.getItem('koiralenkki:vuorot')") == 'prior'
    shared(h, g, game)
    if dog:
        assert g.evaluate('world.level') == (2 if success else 1)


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
    dog = game == 'koiralenkki'
    g.wait_for_function('walkView.viewing' if dog else 'fishingView.viewing')
    assert g.evaluate("!world" if dog else "phase==='room'")
    room, me, first = pictures[0]
    assert first['to'] != me
    pic = first['picture']
    assert len(json.dumps(first)) < 64000
    broken = dict(d=[]) if dog else dict(rivals=[])
    for changes in (dict(picture={}), dict(round='other'), dict(result='invalid'), dict(picture=dict(pic, **broken))):
        original(room, me, json.dumps(dict(first, n=99999, **changes)))
    original(room, me, json.dumps(first))
    g.wait_for_function("!!world" if dog else "playing()")
    relay.message = original
    h.evaluate("typeof walkView!=='undefined' ? world.t+=1 : left-=1")
    view = viewof(game)
    expected = h.evaluate(view)
    g.wait_for_function('v=>'+view+'===v', arg=expected)
    original(room, me, json.dumps(first))
    assert g.evaluate(view) == expected
    finish(h, game)
    g.wait_for_function('!AiPelitRooms.watching')
    original(room, me, json.dumps(dict(first, n=999999)))
    assert g.evaluate("!walkView.viewing && !world" if dog else "!fishingView.viewing && !playing()")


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
      const button = document.querySelector(typeof walkView!=='undefined' ? '#again' : '#go');
      button.click(); button.click();
    ''')
    assert h.evaluate('requests===1 && AiPelitRooms.sharing')
    h.evaluate('expire()')
    play = h.evaluate('AiPelitRooms.soloSession')
    assert play and h.evaluate("(typeof walkView!=='undefined' ? !net : !net.on) && !AiPelitRooms.inRoom")
    h.evaluate('expire()')
    assert play == h.evaluate('AiPelitRooms.soloSession')


@pytest.mark.parametrize('game', GAMES)
def test_refusal_departure_and_offline_replay(site, pilot, game):
    from test_rooms_lib import close

    h, url = start(site, pilot, game)
    freeze(h, game)
    old = h.evaluate("window.original = typeof walkView!=='undefined' ? world : rivals; AiPelitRooms.soloSession")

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
    assert attempts and h.evaluate("original===(typeof walkView!=='undefined' ? world : rivals)")

    h.evaluate('AiPelitRooms.openSolo(AiPelitRooms.soloSession)')
    h.wait_for_function('AiPelitRooms.joined')
    g = follow(pilot[0]('b', url + '?huone=' + h.evaluate('AiPelitRooms.code'), True))
    relay.drop(h)
    h.wait_for_function('!AiPelitRooms.connected')
    h.evaluate('typeof walkView!=="undefined" ? world.t+=1 : left-=1')
    g.wait_for_function("!world" if game == 'koiralenkki' else "phase==='room'")
    relay.back(h)
    g.wait_for_function('v=>'+viewof(game)+'===v', arg=h.evaluate(viewof(game)))
    g.evaluate('AiPelitRooms.leave()')
    h.wait_for_function('AiPelitRooms.members.filter(m=>m.on).length===1')
    finish(h, game)
    h.context.set_offline(True)
    h.tap('#again' if game == 'koiralenkki' else '#go')
    assert h.evaluate("id=>!!AiPelitRooms.soloSession && AiPelitRooms.soloSession!==id && (typeof walkView!=='undefined' ? !net : !net.on) && !AiPelitRooms.inRoom", old)
    h.context.set_offline(False)
    h.wait_for_function("typeof walkView!=='undefined' ? !!load('kesken2') : !!load(SAVE)")
    h.reload()
    if game == 'pilkki':
        h.tap('#resume')
    h.wait_for_function('!!AiPelitRooms.soloSession')
    h.evaluate('AiPelitRooms.openSolo(AiPelitRooms.soloSession)')
    h.wait_for_function('AiPelitRooms.joined')
    new = follow(pilot[0]('c', url + '?huone=' + h.evaluate('AiPelitRooms.code'), True))
    assert new.evaluate('AiPelitRooms.round') == h.evaluate('AiPelitRooms.soloSession')
