"""Private solo meets through the real room frame (#922)."""
import json
import shutil

import pytest

from conftest import ROOT
from test_myrskysaari_v11_join import pilot  # noqa: F401

EVENTS = dict(uimahyppy=5, keihas=24, kuula=17, moukari=19, saappaanheitto=6, pituushyppy=24,
              makihyppy=17, korkeushyppy=20, seivashyppy=21)
ACTION = dict(uimahyppy='volttiGo(th)', keihas='throwNow(-1,9,36)', kuula='throwNow(1,0,38)', moukari='throwNow(0,22)',
              saappaanheitto='throwNow(133*DEG,18,-1)', pituushyppy='jumpNow(-.1,9,24)',
              makihyppy='th.tau=0; camInit=true; takeOff()', korkeushyppy='takeOff(1.5,8)', seivashyppy='th.x=TAKEOFF; vaultNow(TAKEOFF,9,.9,.65)')
pytestmark = pytest.mark.games(*EVENTS)


def start(site, pilot, game):
    phone, api, errors = pilot
    shutil.copytree(ROOT / 'games' / game, site.games / game)
    site.build()
    url = f'games/{game}/v{EVENTS[game]}/'
    h = phone('a', url, True)
    h.tap('#go')
    assert h.evaluate('!!R.soloSession && !R.inRoom && K.comp.mode === "solo"')
    h.wait_for_function('!!window.AiPelitKaverit')
    return h, url


def follow(b):
    b.frame_locator('iframe').locator('#aipr-watch').wait_for()
    g = b.frames[-1]
    g.wait_for_function('R.watching && th && K.comp.mode === "solo"')
    return g


FINISH = """() => {
  for (let i=0; !K.ending && i<12; ++i) K.report(th.seq, K.F.missed ?? -1);
  return K.ending?.res;
}"""


def dismiss(h):
    h.evaluate('K.skip(); K.skip(); step(.01)')
    h.locator('#go').wait_for()


@pytest.mark.parametrize('game', EVENTS)
@pytest.mark.parametrize('route', ['shelf', 'menu', 'room'])
def test_watch_meet(site, pilot, game, route):
    phone, api, errors = pilot
    h, url = start(site, pilot, game)
    h.evaluate("""() => {
      for(let i=0;i<100 && th.phase==='wait';i++) step(.05);
      """ + ACTION[game] + """; step(.05);
      window.tick = step;
      step = () => {};
    }""")
    b = phone('b', '#/kaverit' if route == 'shelf' else url, True)
    key = f'ai-pelit:{game}:ennatys'
    b.evaluate("k => localStorage.setItem(k,'5')", key)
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
    if route == 'shelf':
        b.set_viewport_size(dict(width=740, height=360))
        g.wait_for_function('land')
        b.set_viewport_size(dict(width=360, height=740))
        b.reload()
        g = follow(b)
    view = 'JSON.stringify([K.comp,th])'
    expected = h.evaluate(view)
    assert g.evaluate(view) == expected
    g.locator('#c').tap(force=True, position=dict(x=60, y=620))
    g.evaluate('for(let i=0;i<100;i++) step(.05)')
    assert g.evaluate(view) == expected == h.evaluate(view)
    h.evaluate('step = tick')
    results = h.evaluate(FINISH)
    assert results
    g.wait_for_function('!!K.ending')
    assert g.evaluate('K.ending.res') == results
    dismiss(h)
    g.wait_for_function('!R.watching && !K.comp')
    assert b.evaluate('k => localStorage.getItem(k)', key) == '5'
    assert b.evaluate("k => Object.keys(localStorage).filter(s=>s.startsWith(k))", f'ai-pelit:{game}:') == [key]
    h.tap('#go')
    for p in (h, g):
        p.wait_for_function('K.isNet() && !!th && !R.watching')
    assert h.evaluate('R.me') != g.evaluate('R.me')
    assert h.evaluate('K.comp.room') == g.evaluate('K.comp.room')
    first, second = (h, g) if h.evaluate('th.mine') else (g, h)
    assert not second.evaluate('th.mine')
    control(first, game)
    if game == 'uimahyppy':
        entry(first, second)
    else:
        first.evaluate('K.report(th.seq,K.F.missed ?? -1)')
    second.wait_for_function('th.mine')
    first.wait_for_function('!th.mine')
    control(second, game)
    if game == 'uimahyppy':
        entry(second, first)
        for _ in range(8):
            seq = h.evaluate('K.comp.seq')
            current = h if h.evaluate('th.mine') else g
            current.evaluate('K.report(th.seq,95)')
            for p in (h, g):
                p.wait_for_function('n=>K.ending || K.comp.seq>n', arg=seq)
        assert h.evaluate('K.ending.res') == g.evaluate('K.ending.res')
    assert not errors


def watch_by_code(site, pilot, game):
    phone, api, errors = pilot
    h, url = start(site, pilot, game)
    h.evaluate('R.openSolo(R.soloSession)')
    h.wait_for_function('R.joined')
    b = phone('b', url + '?huone=' + h.evaluate('R.code'), True)
    return h, follow(b)


@pytest.mark.parametrize('lost', ['_start', 'c'])
def test_host_loses_connection_after_seat_confirmation(site, pilot, lost):
    h, g = watch_by_code(site, pilot, 'keihas')
    h.evaluate(FINISH)
    dismiss(h)
    g.wait_for_function('!R.watching')
    relay = pilot[1].relay
    original = relay.message
    dropped = []

    def message(room, me, text):
        if text != '_ping' and me == room['host']:
            msg = json.loads(text)
            if msg['t'] == lost or dropped:
                dropped.append(msg)
                return
            if msg['t'] == '_start':
                del room['first']
        original(room, me, text)

    relay.message = message
    h.evaluate("window.starts = 0; R.on('start', () => starts++); document.querySelector('#go').click()")
    h.wait_for_function('K.isNet()')
    round_id = h.evaluate('R.round')
    assert dropped[0]['round'] == round_id
    relay.drop(h)
    relay.message = original
    relay.back(h)
    g.wait_for_function('K.isNet() && !K.comp.wait && th', timeout=4000)
    assert round_id == g.evaluate('R.round') == h.evaluate('R.round')
    assert h.evaluate('starts') == 1


def control(page, game):
    page.wait_for_function('!R.paused && th.mine')
    page.evaluate("for(let i=0;i<100 && th.phase==='wait';i++) step(.05)")
    assert page.evaluate('th.phase') == 'ready'
    if game == 'uimahyppy':
        page.locator('[data-act=voltti]').tap()
        assert page.evaluate("th.phase === 'dive'")
        return
    if game == 'saappaanheitto':
        page.evaluate("addEventListener('pointerup', () => window.swung = th.phase, {capture:true, once:true})")
        pos = page.evaluate('({x:ring.cx+ring.r*.7,y:ring.cy})')
    else:
        pos = page.evaluate('''k => {
          const p = pads().find(p=>p.k===k);
          return {x:p.x+p.w/2,y:p.y+p.h/2};
        }''', 3 if game == 'makihyppy' else 1)
    page.locator('#c').tap(position=pos)
    assert page.evaluate("window.swung === 'spin'" if game == 'saappaanheitto' else "th.phase !== 'ready'")


@pytest.mark.parametrize('game', EVENTS)
def test_resume_and_watch_at_podium(site, pilot, game):
    phone, api, errors = pilot
    h, url = start(site, pilot, game)
    old = h.evaluate("K.report(th.seq,K.F.missed ?? -1); [R.soloSession, K.comp.seq]")
    h.reload()
    h.tap('#cont')
    assert h.evaluate('K.comp.seq') == old[1]
    assert h.evaluate('R.soloSession') != old[0]
    h.evaluate('R.openSolo(R.soloSession)')
    h.wait_for_function('R.joined')
    res = h.evaluate(FINISH)
    b = phone('b', url + '?huone=' + h.evaluate('R.code'), True)
    b.frame_locator('iframe').locator('#aipr-watch').wait_for()
    g = b.frames[-1]
    g.wait_for_function('!!K.ending')
    assert g.evaluate('K.ending.res') == res
    g.evaluate('R.leave()')
    h.wait_for_function('R.members.length === 1')
    dismiss(h)
    h.tap('#go')
    assert h.evaluate("!R.inRoom && K.comp.mode === 'solo' && R.soloSession")


def test_share_deadline_detaches_once(site, pilot):
    h, g = watch_by_code(site, pilot, 'kuula')
    h.evaluate(FINISH)
    dismiss(h)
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
    assert h.evaluate('requests===1 && R.sharing')
    h.evaluate('expire()')
    play = h.evaluate('R.soloSession')
    assert play and h.evaluate("K.comp.mode==='solo' && !R.inRoom")
    h.evaluate('expire()')
    assert play == h.evaluate('R.soloSession')


def test_pictures_are_complete_and_in_order(site, pilot):
    phone, api, errors = pilot
    h, url = start(site, pilot, 'keihas')
    h.evaluate('R.openSolo(R.soloSession)')
    h.wait_for_function('R.joined')
    relay = api.relay
    original = relay.message
    pictures = []

    def message(room, me, text):
        if text != '_ping' and json.loads(text)['t'] == 'pic':
            pictures.append((room, me, text))
            return
        original(room, me, text)

    relay.message = message
    b = phone('b', url + '?huone=' + h.evaluate('R.code'), True)
    b.frame_locator('iframe').locator('#aipr-watch').wait_for()
    g = b.frames[-1]
    assert g.evaluate('K.comp.wait && !th')
    room, me, text = pictures[0]
    assert json.loads(text)['to'] != me
    h.evaluate('K.report(th.seq, -1)')
    seq = h.evaluate('K.comp.seq')
    relay.message = original
    g.wait_for_function('seq => th?.seq === seq', arg=seq)
    for pic in (text, json.dumps(dict(json.loads(text), n=99999))):
        original(room, me, pic)
    assert g.evaluate('th.seq') == seq
    results = h.evaluate(FINISH)
    g.wait_for_function('!!K.ending')
    assert g.evaluate('K.ending.res') == results
    dismiss(h)
    g.wait_for_function('!K.comp')
    original(room, me, text)
    assert g.evaluate('!K.comp')


def test_changed_roster_retries_once(site, pilot):
    h, g = watch_by_code(site, pilot, 'keihas')
    phone, api, errors = pilot
    c = phone('c', 'games/keihas/v24/?huone=' + h.evaluate('R.code'), True)
    follow(c)
    h.evaluate(FINISH)
    dismiss(h)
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
    g.wait_for_function('K.isNet() && !!th')
    assert len(seats) == 2 and seats[1] == seats[0][:-1]


def entry(diver, other):
    seq = diver.evaluate("for(let i=0;i<80 && th.phase==='dive';i++)step(.05);th.seq")
    other.wait_for_function("th.phase==='water'")
    assert diver.evaluate('th.res') == other.evaluate('th.res')
    diver.evaluate('K.report(th.seq,th.res.pts)')
    for p in (diver, other):
        p.wait_for_function('n=>th && th.seq>n', arg=seq)


def test_diving_bounce_water_and_final(site, pilot):
    h, g = watch_by_code(site, pilot, 'uimahyppy')
    h.evaluate("""for(let i=0;i<100 && th.phase==='wait';i++)step(.05);
      startBounce(th);step(.05);window.advance=step;step=()=>{}""")
    g.wait_for_function("th.phase==='bounce'")
    assert h.evaluate('th.b') == g.evaluate('th.b')
    h.evaluate("""takeOff(th,V_HOP);
      for(let i=0;i<80 && th.phase==='dive';i++)advance(.05)""")
    g.wait_for_function("th.phase==='water'")
    assert g.evaluate('th.res') == h.evaluate('th.res')
    h.evaluate("""const scene={th:{...th,phase:'land',res:{...th.res,judges:[]}},bend,clock,pop,camY,land};
      R.send({t:'pic',round:R.soloSession,n:99999,scene,comp:K.comp,ending:null,best:K.best});
      advance(.05)""")
    g.wait_for_function('v=>th.t===v', arg=h.evaluate('th.t'))
    assert len(g.evaluate('th.res.judges')) == 5
    h.evaluate("""K.report(th.seq,th.res.pts);K.report(th.seq,95);K.report(th.seq,95);
      for(let i=0;i<100 && th.phase==='wait';i++)advance(.05);
      volttiGo(th);advance(.05)""")
    g.wait_for_function("K.comp.round===4 && th.phase==='dive'")
    assert g.evaluate('!BOARD && K.comp.final.length===8 && BOARD_Y===7.5')
    assert g.evaluate('K.comp.throwers[0].marks') == h.evaluate('K.comp.throwers[0].marks')
    h.evaluate('step=advance;K.report(th.seq,95);K.report(th.seq,95)')
    g.wait_for_function('!!K.ending')
    assert g.evaluate('K.ending.res') == h.evaluate('K.ending.res')
    assert not pilot[2]
