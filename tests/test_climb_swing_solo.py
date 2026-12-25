"""A friend can watch a solo climb or mission before playing together."""
import json
import shutil

import pytest

from conftest import ROOT
from test_myrskysaari_v11_join import pilot  # noqa: F401

GAMES = {'vain-ylos': 5, 'seittisankari': 13}
pytestmark = [pytest.mark.games(*GAMES), pytest.mark.alone]


def begin(h, game):
    h.tap('#alusta' if game == 'vain-ylos' else '#free')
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
    g.wait_for_function("mode==='watch' && (typeof climbView!=='undefined'?!!climbView.current():!!world)")
    return g


def finish(h, game):
    if game == 'vain-ylos':
        from test_vain_ylos_v5 import summit
        h.evaluate('window.HOLD=false')
        summit(h)
        h.tap('#uudestaan')
    else:
        h.tap('#switchCity')
        h.tap('#share-kilpa')


def shared(h, g, game, shot=lambda: None):
    climb = game == 'vain-ylos'
    for p in (h, g):
        p.wait_for_function("!AiPelitRooms.watching && " + ("mode==='play' && climbRoom.active() && game.t>0.15" if climb
                            else "mode==='netplay' && net.ready"))
    shot()
    g.evaluate('jumpPtr=2' if climb else 'jumpQ=true')
    g.wait_for_function('game.y>0' if climb else 'world.hero.y>0')
    assert h.evaluate('game.y===0' if climb else 'world.hero.y===0')
    if climb:
        from test_vain_ylos_v5 import summit
        g.evaluate('jumpPtr=null')
        for p in (h, g):
            summit(p)
        for p in (h, g):
            p.wait_for_selector("#aipr-result:has-text('Kaikki perillä')")
    else:
        from test_seittisankari_v13_rooms import ON_ROOF
        g.evaluate(ON_ROOF)
        for p in (h, g):
            p.wait_for_function("result && result.net")
        assert g.evaluate('result.won') and not h.evaluate('result.won')


def watch(h, pilot, url):
    h.evaluate('AiPelitRooms.openSolo(AiPelitRooms.soloSession)')
    h.wait_for_function('AiPelitRooms.joined')
    return follow(pilot[0]('b', url+'?huone='+h.evaluate('AiPelitRooms.code'), True))


@pytest.mark.parametrize('game', GAMES)
@pytest.mark.parametrize('route', ['shelf', 'menu', 'room'])
def test_routes(site, pilot, game, route):
    h, url = start(site, pilot, game)
    freeze(h, game)
    b = pilot[0]('b', '#/kaverit' if route == 'shelf' else url, True)
    climb = game == 'vain-ylos'
    prefix = f'ai-pelit:{game}:'
    key = prefix + ('paras-korkeus' if climb else 'tehtavat')
    b.evaluate("k=>localStorage.setItem(k,'123')", key)
    if route == 'menu':
        b.tap('#ai-pelit-back')
        b.tap('#ai-pelit-kaverit')
    elif route == 'room':
        b.tap('#multi' if climb else '#friends')
    join = b.locator(dict(shelf='.friend-join', menu='#playingFriends button', room='#aipr-playing button')[route])
    join.wait_for()
    saves = 'p=>Object.fromEntries(Object.entries(localStorage).filter(([k])=>k.startsWith(p)))'
    before = b.evaluate(saves, prefix)
    with b.expect_response('**/friends/watch'):
        join.tap()
    assert pilot[1].want == h.evaluate('AiPelitRooms.soloSession')
    with h.expect_response(lambda r: r.url.endswith('/presence') and r.request.post_data_json.get('room')):
        h.evaluate('AiPelitKaverit.activityChanged()')
    b.evaluate('AiPelitKaverit.refresh()')
    g = follow(b)
    if route == 'shelf':
        b.reload()
        g = follow(b)
        b.set_viewport_size(dict(width=740, height=360))
        g.wait_for_function('innerWidth>innerHeight')
    assert g.evaluate('AiPelitRooms.round') == pilot[1].want
    b.touchscreen.tap(155, 210)
    g.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
    assert g.evaluate(viewof(game)) == h.evaluate(viewof(game))
    assert b.evaluate(saves, prefix) == before
    finish(h, game)
    shared(h, g, game)


@pytest.mark.parametrize('game', GAMES)
def test_result(site, pilot, game):
    h, url = start(site, pilot, game)
    climb = game == 'vain-ylos'
    if not climb:
        h.tap('#quit')
        h.evaluate('playChapter(0)')
    session = h.evaluate('AiPelitRooms.soloSession')
    g = watch(h, pilot, url)
    if climb:
        from test_vain_ylos_v5 import summit
        summit(h)
        g.wait_for_function('climbView.current().won')
        h.tap('#jaa')
        h.tap('#tauko')
        h.tap('#alusta')
        assert 'Varmasti' in h.inner_text('#alusta')
        h.tap('#jatka')
    else:
        g.wait_for_selector('#watchCaption')
        h.tap('#cutSkip')
        h.evaluate('world.fail={kind:world.kind};storyFail()')
        g.wait_for_selector('#watchCaption:has-text("Liian myöhään")')
        h.tap('#cardGo')
        h.evaluate('world.chDone=true;storyRecord(world);storyEnd()')
        h.tap('#cutSkip')
        g.wait_for_selector('#watchCaption:has-text("Aika")')
    assert g.evaluate('AiPelitRooms.round') == session
    finish(h, game)
    shared(h, g, game)
    assert h.evaluate("load('kiipeily').won>0" if climb else "load('tarina').done===1 && !load('tarina').curs[0]")


def viewof(game):
    if game == 'vain-ylos':
        return "((v)=>v && JSON.stringify([v.t,v.y,v.won].map(n=>Math.round(n*1000))))(mode==='watch'?climbView.current():game)"
    return "(world && JSON.stringify([Math.round(world.t*1000),world.goal,world.done,world.kind,world.hero.st]))"


def freeze(h, game):
    h.evaluate('window.HOLD=true' if game == 'vain-ylos' else 'window.advance=tick;tick=()=>{}')


def hold_pictures(h, pilot, url):
    h.evaluate('AiPelitRooms.openSolo(AiPelitRooms.soloSession)')
    h.wait_for_function('AiPelitRooms.joined')
    relay = pilot[1].relay
    original = relay.message
    pictures = []

    def hold(room, me, text):
        if text != '_ping' and json.loads(text)['t'] == 'pic':
            pictures.append((room, me, json.loads(text)))
        else:
            original(room, me, text)

    relay.message = hold
    b = pilot[0]('b', url + '?huone=' + h.evaluate('AiPelitRooms.code'), True)
    b.frame_locator('iframe').locator('#aipr-watch').wait_for()
    g = b.frames[-1]
    g.wait_for_function("mode==='watch'")
    return g, relay, original, pictures


@pytest.mark.parametrize('game', GAMES)
def test_between_messages_and_stall(site, pilot, game):
    h, url = start(site, pilot, game)
    climb = game == 'vain-ylos'
    if climb:
        from test_vain_ylos_v5 import BOT
        h.evaluate('() => {' + BOT + 'game=run(onThing(WORLD.route.find(o=>o.m).step),20)}')
    else:
        h.evaluate("world.done=2;startMission(world);webPtr=1")
        h.wait_for_function("world.hero.st==='swing'")
        h.evaluate("L3D.draw=()=>{}")  # Stop camera easing too for the two-packet test.
    freeze(h, game)
    # Arrival and rendering can be several frames apart on a busy GPU.
    # Start the viewer clock only once both real host samples have arrived.
    g, relay, original, pictures = hold_pictures(h, pilot, url)
    g.evaluate("window.ms=1000; performance.now=()=>ms")
    room, me, first = pictures[0]
    original(room, me, json.dumps(first))
    g.wait_for_function('!!climbView.current()' if climb else '!!world')
    stamp = 'pos' if climb else 'w'
    g.evaluate("""([key,t])=>AiPelitRooms.on('message',m=>{
        if(m.t==='pic' && m.picture[key].t>t) window.received=true
    })""", [stamp, first['picture'][stamp]['t']])
    relay.message = original
    if climb:
        h.evaluate('movePlatform(game,game.t+.18)')
        read = "climbView.current().t"
    else:
        h.evaluate("world.t+=.18;world.crooks[0].x+=6")
        read = "world.crooks[0].x"
    end = h.evaluate('packGame(game).t' if climb else read)
    if climb:
        offset = h.evaluate('game.y-WORLD.things[game.on].y')
    else:
        assert g.evaluate('world.hero.anchor') == h.evaluate('(({x,y,z})=>({x,y,z}))(world.hero.anchor)')
    g.wait_for_function('window.received')
    g.evaluate('ms+=180')
    g.wait_for_function('end=>'+read+'>end-'+('.175' if climb else '5.95')+' && '+read+'<end-.001',arg=end)
    if climb:
        assert g.evaluate('climbView.current().y-WORLD.things[climbView.current().on].y') == pytest.approx(offset,abs=.003)
    else:
        assert g.evaluate('L3D.crookBeams()[0][3]-world.crooks[0].x') == pytest.approx(0,abs=.01)
    g.evaluate('ms+=300')
    g.wait_for_function('end=>Math.abs('+read+'-end)<.0001',arg=end)
    g.evaluate('ms+=500')
    g.evaluate('()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true))))')
    assert g.evaluate(read) == pytest.approx(end,abs=.001)


@pytest.mark.parametrize('game', GAMES)
def test_incomplete_or_old_picture(site, pilot, game):
    h, url = start(site, pilot, game)
    freeze(h, game)
    g, relay, original, pictures = hold_pictures(h, pilot, url)
    view = viewof(game)
    assert not g.evaluate(view)
    room, me, first = pictures[0]
    assert first['to'] != me and len(json.dumps(first)) < 64000
    missing = 'pos' if game == 'vain-ylos' else 'camera'
    broken = dict(first['picture'])
    del broken[missing]
    for changes in (dict(picture={}), dict(round='old'), dict(result='bad'), dict(picture=broken)):
        original(room, me, json.dumps(dict(first, n=99999, **changes)))
    original(room, me, json.dumps(first))
    g.wait_for_function('v=>'+view+'===v', arg=h.evaluate(view))
    relay.message = original
    h.evaluate('game.t+=2' if game == 'vain-ylos' else 'world.t+=2')
    expected = h.evaluate(view)
    g.wait_for_function('v=>'+view+'===v', arg=expected)
    original(room, me, json.dumps(first))
    assert g.evaluate(view) == expected


@pytest.mark.parametrize('game', GAMES)
def test_failed_save_and_refused_start(site, pilot, game):
    h, url = start(site, pilot, game)
    climb = game == 'vain-ylos'
    watch(h, pilot, url)
    if climb:
        h.wait_for_function('game.t>1')
        h.tap('#tauko')
    else:
        h.tap('#switchCity')
    state = h.evaluate(viewof(game))
    h.evaluate("""window.realSave=Storage.prototype.setItem;
      Storage.prototype.setItem=()=>{throw Error('full')};window.alert=s=>window.failure=s""")
    button = '#multi' if climb else '#share-kilpa'
    h.tap(button)
    assert 'Tallennus' in h.evaluate('window.failure')
    assert h.evaluate('!!AiPelitRooms.streaming && !AiPelitRooms.sharing')
    old = h.evaluate('AiPelitRooms.soloSession')
    h.evaluate("""Storage.prototype.setItem=realSave;AiPelitRooms.shareNext=()=>false""")
    h.tap(button)
    assert old != h.evaluate('AiPelitRooms.soloSession')
    assert h.evaluate("mode==='menu' && game.t>1" if climb else "mode==='play' && !net")
    if climb:
        assert state == h.evaluate(viewof(game))


@pytest.mark.parametrize('game', GAMES)
def test_deadline_keeps_solo_world(site, pilot, game):
    h, url = start(site, pilot, game)
    watch(h, pilot, url)
    h.tap('#tauko' if game == 'vain-ylos' else '#switchCity')
    h.evaluate("""window.requests=0;
      const send = WebSocket.prototype.send;
      WebSocket.prototype.send = function(data) {
        if (data.includes('"_share"')) { requests++; return; }
        return send.call(this, data);
      };
      const later = window.setTimeout;
      window.setTimeout = (fn, ms, ...args) =>
        ms === 8000 ? (window.expire = fn, 12345) : later(fn, ms, ...args);
      window.original = typeof game!=='undefined' ? game : world;
      const button = document.querySelector(typeof game!=='undefined' ? '#multi' : '#share-vapaa');
      button.click(); button.click();
    """)
    assert h.evaluate('requests===1 && AiPelitRooms.sharing')
    h.evaluate('expire()')
    play = h.evaluate('AiPelitRooms.soloSession')
    assert play and h.evaluate("(typeof game!=='undefined' ? original===game : original===world) && !AiPelitRooms.inRoom")
    h.evaluate('expire()')
    assert play == h.evaluate('AiPelitRooms.soloSession')


def test_pause_shares_after_changed_roster(site, pilot):
    h, url = start(site, pilot, 'vain-ylos')
    g = watch(h, pilot, url)
    follow(pilot[0]('c', url + '?huone=' + h.evaluate('AiPelitRooms.code'), True))
    h.tap('#tauko')
    relay = pilot[1].relay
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
    h.tap('#multi')
    g.wait_for_function('climbRoom.active() && game.t>0')
    assert len(seats) == 2 and seats[1] == seats[0][:-1]
