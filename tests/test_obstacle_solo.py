"""Watch a solo obstacle round and play the next one together (#950)."""
import json
import shutil

import pytest

from conftest import ROOT
from test_myrskysaari_v11_join import pilot  # noqa: F401

LAVA = 'lattia-on-laavaa'
GAMES = {LAVA: 10, 'kaaosrata': 17}
pytestmark = [pytest.mark.games(*GAMES), pytest.mark.alone]


def begin(h, game):
    h.tap('#go')


def start(site, pilot, game, alternate=False):
    shutil.copytree(ROOT / 'games' / game, site.games / game)
    site.build()
    url = f'games/{game}/v{GAMES[game]}/'
    h = pilot[0]('a', url, True)
    if alternate:
        if game == LAVA:
            h.evaluate('roomN=4')
        else:
            h.tap('#course-next')
    begin(h, game)
    assert h.evaluate('!!AiPelitRooms.soloSession && !AiPelitRooms.inRoom')
    return h, url


def follow(b):
    b.frame_locator('iframe').locator('#aipr-watch').wait_for()
    g = b.frames[-1]
    g.wait_for_function("AiPelitRooms.watching && obstacleFriends.viewing && !!me")
    return g


def finish(h, game, won=False):
    if game == LAVA:
        h.evaluate("""win=>{
          world.ph='play';world.rt=Math.max(world.rt,5);
          if(win){for(const k of world.kids.slice(1))fall(world,k);soloStep(STEP)}
          fall(world,me);soloStep(STEP);endT=1.19
        }""", won)
        h.wait_for_function("mode==='end'")
    else:
        h.evaluate("""win=>{
          race.phase='run';race.clock=LIMIT;
          if(win){me.fin=LIMIT-1;race.firstFin=me.fin}
          tick(.01);race.doneT=3.5
        }""", won)
        h.wait_for_function("!race")


def replay(h, game):
    h.tap('#again' if game == LAVA else '#go')


def shared(h, g, game):
    lava = game == LAVA
    if not lava:
        h.tap('#course-next')
    layout = 'world.level' if lava else 'course.id'
    expected = h.evaluate(layout)
    replay(h, game)
    for p in (h, g):
        p.wait_for_function("!AiPelitRooms.watching && " + (
            "net && mode==='netplay' && world.ph==='count'" if lava else
            "race?.mode==='net' && race.phase==='cd'"))
        assert p.evaluate(layout) == expected
    assert h.evaluate('AiPelitRooms.round') == g.evaluate('AiPelitRooms.round')
    assert h.evaluate('AiPelitRooms.me') != g.evaluate('AiPelitRooms.me')
    for p, dx in ((h, 65), (g, -65)):
        p.evaluate("""dx => {
          for (const [type,x] of [['pointerdown',100],['pointermove',100+dx]])
            c.dispatchEvent(new PointerEvent(type,{pointerId:5,clientX:x,clientY:290}));
        }""", dx)
        p.wait_for_function("sign=>me.ix*sign>0", arg=dx)
    for p in (h, g):
        p.wait_for_function("world.ph==='play'" if lava else "race.phase==='run'")


@pytest.mark.parametrize('game', GAMES)
@pytest.mark.parametrize('route', ['shelf', 'menu', 'room'])
def test_watch_round(site, pilot, game, route):
    h, url = start(site, pilot, game, route == 'menu')
    lava = game == LAVA
    h.evaluate("world.rt=-.01" if lava else "race.cdT=2.99")
    h.wait_for_function("world.ph==='play'" if lava else "race.phase==='run'")
    b = pilot[0]('b', '#/kaverit' if route == 'shelf' else url, True)
    key = f'ai-pelit:{game}:'
    b.evaluate("k=>localStorage.setItem(k+'voitot','42')", key)
    saves = "k=>Object.entries(localStorage).filter(([a])=>a.startsWith(k)).sort()"
    before = b.evaluate(saves, key)
    if route == 'menu':
        b.tap('#ai-pelit-back')
        b.tap('#ai-pelit-kaverit')
    elif route == 'room':
        b.tap('#friends' if lava else '#multi')
    with b.expect_response('**/friends/watch'):
        b.tap(dict(menu='#playingFriends button', shelf='.friend-join', room='#aipr-playing button')[route])
    with h.expect_request(lambda r: r.url.endswith('/presence') and r.post_data_json.get('room')):
        h.evaluate('AiPelitKaverit.activityChanged()')
    b.evaluate('AiPelitKaverit.refresh()')
    g = follow(b)
    roster = ('world.kids' if lava else 'race.runners') + '.map(p=>[p.id,p.name])'
    players = h.evaluate(roster)
    assert len(players) == (6 if lava else 8)
    assert g.evaluate(roster) == players
    if lava:
        g.wait_for_function('!!window.L3D?.draw')
        if route == 'menu':
            # Nine seconds of 60 Hz draws with a new host picture every third frame.
            quality = g.evaluate("""() => {
                L3D.gfx.tier(3); L3D.tuneReset(1.5);
                const rd = L3D.renderer, render = rd.render;
                rd.render = () => {};
                try {
                    for (let i=0; i<540; i++)
                        L3D.draw(world, me, world.sceneTime + Math.floor(i/3)/20);
                    return [rd.getPixelRatio(), rd.shadowMap.enabled];
                } finally { rd.render = render; }
            }""")
            assert quality == [1.5, True]
        g.locator('#ai-pelit-tulokset-nappi').wait_for(state='hidden')
    if route == 'shelf':
        b.reload()
        g = follow(b)
        b.set_viewport_size(dict(width=740, height=360))
    assert h.evaluate('AiPelitRooms.soloSession') == g.evaluate('AiPelitRooms.round')
    assert g.evaluate("(typeof net==='undefined' || !net) && mode==='watch'" if lava else "race.mode==='watch'")
    b.touchscreen.tap(155, 210)
    assert g.evaluate('!stick')
    if lava:
        h.evaluate("""() => {
          window.advance=soloStep;soloStep=()=>{};
          world.rt=world.floatAt+2;doShove(me);fall(world,world.kids[1])
        }""")
        g.wait_for_function("me.dash>0 && world.kids[1].out")
        view = '[world.level,world.seed,world.rt,lavaAt(world.rt,world),floatsAt(world,world.rt),me.o]'
        assert g.evaluate(view) == h.evaluate(view)
        # Let the normal step resolve simultaneous falls before it captures the rows.
        # Leave one computer in motion for the camera to follow during the delay.
        h.evaluate("""()=>{
          soloStep=advance;me.y=-2;world.kids[2].y=30;soloStep(STEP)
        }""")
        g.wait_for_function('me.out && world.rt>me.outRt && !world.kids[2].out && world.kids[2].y<30')
        h.wait_for_function("mode==='end'")
    else:
        h.evaluate("""()=>{window.advance=tick;tick=()=>{};
          me.stun=.5;me.cp=1;me.y=CPS[1]+4;me.fall=.7}""")
        g.wait_for_function("me.stun===.5 && me.fall===.7")
        assert g.evaluate('[course.id,me.cp,me.y,me.o]') == h.evaluate('[course.id,me.cp,me.y,outfit.id]')
        h.evaluate("()=>{respawn(me)}")
        g.wait_for_function("me.fall===0 && me.y===CPS[1]")
        h.evaluate("()=>{tick=advance}")
        finish(h, game, route == 'menu')
    g.wait_for_function("!AiPelitRooms.watching")
    summary = g.locator('#aipr-extra').inner_text()
    assert 'Pelaaja' in summary
    assert ('Laavaan!' if lava else '🏆' if route == 'menu' else 'Aika loppui!') in summary
    assert b.evaluate(saves, key) == before
    shared(h, g, game)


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
    g.wait_for_function('obstacleFriends.viewing')
    assert g.evaluate('!me')
    room, me, first = pictures[0]
    assert first['to'] != me
    pic = first['picture']
    assert len(json.dumps(first)) < 64000
    lava = game == LAVA
    broken = dict(rt=1e15) if lava else dict(runners=[*pic['runners'][:7], None])
    for changes in (dict(picture={}), dict(round='other'), dict(picture=dict(pic, **broken))):
        original(room, me, json.dumps(dict(first, n=99999, **changes)))
    bad_end = dict(pic, phase='done')
    if not lava:
        runners = pic['runners']
        bad_end['order'] = [r['id'] for r in sorted(runners, key=lambda r: -r['best'])]
        bad_cp = dict(pic, runners=[dict(runners[0], cp=999), *runners[1:]])
        original(room, me, json.dumps(dict(first, n=99998, picture=bad_cp)))
    original(room, me, json.dumps(dict(first, n=99999, picture=bad_end, result='Ei vielä')))
    original(room, me, json.dumps(first))
    g.wait_for_function("!!me")
    assert g.evaluate('!net' if lava else "race.mode==='watch'")
    # A frozen host picture must survive several repaints without local camera easing.
    camera = "L3D.chase" if lava else "K3D.chase"
    g.wait_for_function(camera)
    frozen = g.evaluate(camera)
    g.evaluate("()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true))))")
    assert g.evaluate(camera) == frozen
    relay.message = original
    h.evaluate('world.rt=-.01' if lava else 'race.cdT=2.99')
    moving = "world.rt>0" if lava else "race.clock>0"
    g.wait_for_function(moving)
    original(room, me, json.dumps(first))
    assert g.evaluate(moving)
    finish(h, game)
    g.wait_for_function('!AiPelitRooms.watching')
    original(room, me, json.dumps(dict(first, n=999999)))
    assert g.evaluate('!obstacleFriends.viewing && !me')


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
      function again() {
        (document.querySelector('#again') || document.querySelector('#go')).click();
      }
      again(); again();
    ''')
    assert h.evaluate('requests===1 && AiPelitRooms.sharing')
    h.evaluate('expire()')
    play = h.evaluate('AiPelitRooms.soloSession')
    assert play and h.evaluate("(typeof net==='undefined' || !net) && !AiPelitRooms.inRoom")
    h.evaluate('expire()')
    assert play == h.evaluate('AiPelitRooms.soloSession')


@pytest.mark.parametrize('game', GAMES)
def test_refusal_departure_and_offline_replay(site, pilot, game):
    from test_rooms_lib import close

    h, url = start(site, pilot, game)
    old = h.evaluate("AiPelitRooms.soloSession")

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
    assert h.evaluate("mode==='play' && !!world" if game == LAVA else "race?.mode==='solo'")
    assert attempts and h.evaluate("(typeof net==='undefined' || !net) && !!AiPelitRooms.soloSession")

    h.evaluate('AiPelitRooms.openSolo(AiPelitRooms.soloSession)')
    h.wait_for_function('AiPelitRooms.joined')
    g = follow(pilot[0]('b', url + '?huone=' + h.evaluate('AiPelitRooms.code'), True))
    g.evaluate('AiPelitRooms.leave()')
    h.wait_for_function('AiPelitRooms.members.filter(m=>m.on).length===1')
    finish(h, game)
    h.context.set_offline(True)
    replay(h, game)
    assert h.evaluate("id=>!!AiPelitRooms.soloSession && AiPelitRooms.soloSession!==id && (typeof net==='undefined' || !net) && !AiPelitRooms.inRoom", old)
    h.context.set_offline(False)
    h.reload()
    assert h.evaluate('!AiPelitRooms.soloSession && !AiPelitRooms.inRoom')


@pytest.mark.parametrize('game', GAMES)
def test_invitation_follows_new_play(site, pilot, game):
    from test_myrskysaari_v11_join import open_invite

    h, _ = start(site, pilot, game)
    open_invite(h)
    h.locator('#aipr-invList li', has_text='Testic').locator('button').tap()
    h.locator('#aipr-invList', has_text='Kutsuttu').wait_for()
    h.tap('#aipr-invClose')
    code, old = h.evaluate('[AiPelitRooms.code,AiPelitRooms.soloSession]')
    finish(h, game)
    replay(h, game)
    play = h.evaluate('AiPelitRooms.soloSession')
    assert play and play != old and h.evaluate('AiPelitRooms.code') == code
    b = pilot[0]('c', '#/kaverit', True)
    b.locator('[data-invite] button', has_text='Liity').click()
    g = follow(b)
    assert g.evaluate('AiPelitRooms.round') == play
    if game == LAVA:
        h.evaluate("""()=>{world.rt=2; world.ph='play';
          for (const k of world.kids.slice(1)) fall(world,k);
          soloStep(STEP)}""")
        g.wait_for_function('soloWon && !me.out && world.rt>2.1')
        assert h.evaluate("load('auki',1)") == 2
        finish(h, game)
        g.wait_for_function('!AiPelitRooms.watching')
        assert 'Voitto!' in g.locator('#aipr-extra').inner_text()
