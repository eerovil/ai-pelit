"""Two real phone pages with a private solo race and a confirmed shared replay."""
import json
import shutil

import pytest

from conftest import ROOT
from test_myrskysaari_v11_join import pilot  # noqa: F401

RACES = dict(aitajuoksu=17, eukonkanto=5)
pytestmark = pytest.mark.games(*RACES)
VIEW = """JSON.stringify([race.phase,race.clock,race.cdT,race.fs,race.results,
  race.runners.map(r=>[r.id,r.kind,r.name,r.color,r.asu,r.x,r.y,r.v,r.ph,r.hits,r.down,r.stum,
    r.card,r.fin,r.wife,r.s,r.downT,r.drops]),TRACK,typeof HURDLES==='undefined'?null:HURDLES])"""


def start(site, pilot, game):
    shutil.copytree(ROOT / 'games' / game, site.games / game)
    site.build()
    url = f'games/{game}/v{RACES[game]}/'
    h = pilot[0]('a', url, True)
    h.tap('#go')
    assert h.evaluate("R.soloSession && !R.inRoom && race.mode==='solo'")
    h.evaluate('window.advance=tick; tick=()=>{}')
    return h, url


def follow(b):
    b.frame_locator('iframe').locator('#aipr-watch').wait_for()
    g = b.frames[-1]
    g.wait_for_function('R.watching && race?.runners.length===4')
    return g


def match(h, g, action):
    h.evaluate(action)
    expected = h.evaluate(VIEW)
    g.wait_for_function('v=>' + VIEW + '===v', arg=expected)
    return expected


def control(h, g):
    for p in (h, g):
        p.wait_for_function("!R.watching && race?.mode==='net' && race.phase==='run' && !R.paused")
    assert h.evaluate('me.id') != g.evaluate('me.id')
    assert h.evaluate('R.round') == g.evaluate('R.round')
    for p in (h, g):
        assert p.evaluate('me.x===0')
        p.locator('#c').tap(position=p.evaluate('''() => {
          const b=pads().find(b=>b.k===1); return {x:b.x+b.w/2,y:b.y+b.h/2}
        }'''))
        p.wait_for_function('me.x>0')


@pytest.mark.parametrize('game', RACES)
@pytest.mark.parametrize('route', ['shelf', 'menu', 'room'])
def test_race(site, pilot, game, route):
    phone, api, errors = pilot
    h, url = start(site, pilot, game)
    b = phone('b', '#/kaverit' if route == 'shelf' else url, True)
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
    assert h.evaluate(VIEW) == g.evaluate(VIEW)
    match(h, g, "race.cdT=1;press(1)")
    assert g.evaluate("race.phase==='false' && me.card===1")
    if route == 'shelf':
        b.reload()
        g = follow(b)
    expected = match(h, g, """race.phase='run'; race.fs=null; press(2); advance(.04); press(3);
      race.runners[0].down=1;race.runners[0].hits=1;race.runners[0].stum=.3;advance(.04)""")
    g.locator('#c').tap(force=True, position=dict(x=50, y=680))
    g.evaluate('tick(.05);press(1)')
    assert expected == g.evaluate(VIEW) == h.evaluate(VIEW)
    if game == 'eukonkanto':
        match(h, g, 'drop(me);advance(.05)')
        assert g.evaluate('me.downT>0 && me.drops===1')
        match(h, g, 'for(let i=0;i<40;i++)advance(.05)')
        assert g.evaluate('!me.downT')
    else:
        for d in (100, 200, 400):
            for hurdles in ('true', 'false'):
                match(h, g, f'setTrack({d},{hurdles});race.dist={d};race.hurdles={hurdles}')
    match(h, g, 'me.fin=12;me.finClock=0;race.clock=17;advance(.01)')
    assert g.evaluate("race.phase==='done' && race.results.length===4")
    h.evaluate('tick=advance;tick(4)')
    g.wait_for_function('!R.watching && !race')
    assert not b.evaluate('k=>Object.keys(localStorage).some(s=>s.startsWith(k))', f'ai-pelit:{game}:')
    assert h.evaluate("load('juoksut',0)===1")
    h.tap('#go')
    control(h, g)
    assert not errors


@pytest.mark.parametrize('game', RACES)
def test_race_bad_picture_red_card_and_replay_timeout(site, pilot, game):
    h, url = start(site, pilot, game)
    h.evaluate('R.openSolo(R.soloSession)')
    h.wait_for_function('R.joined')
    g = follow(pilot[0]('b', url + '?huone=' + h.evaluate('R.code'), True))
    h.evaluate("""const packet={t:'race',round:R.soloSession,n:99999,race,flash,warn,texts};
      R.send({...packet,round:'wrong'});
      R.send({...packet,race:{...race,runners:race.runners.slice(1)}});
      R.send({...packet,race:{...race,phase:'false'}})""")
    match(h, g, "race.cdT=1;press(1)")
    match(h, g, "advance(3);race.cdT=1;press(1)")
    assert g.evaluate("race.phase==='false' && me.card===2")
    h.evaluate('advance(3);tick=advance;void 0')
    g.wait_for_function('!R.watching && !race')
    h.evaluate("""window.requests=0;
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
    """)
    assert h.evaluate('requests===1 && R.sharing')
    play = h.evaluate('expire(); R.soloSession')
    assert play and h.evaluate("race.mode==='solo' && !R.inRoom")
    assert h.evaluate('expire(); R.soloSession') == play
    assert not pilot[2]


def test_pending_at_race_results(site, pilot):
    h, _ = start(site, pilot, 'aitajuoksu')
    b = pilot[0]('b', '#/kaverit', True)
    with b.expect_response('**/friends/watch'):
        b.tap('.friend-join')
    with h.expect_request(lambda r: r.url.endswith('/presence') and r.post_data_json.get('room')):
        h.evaluate("race.phase='run'; me.fin=12; me.finClock=0;race.clock=17;advance(.01);advance(4);tick=advance;void 0")
    b.evaluate('AiPelitKaverit.refresh()')
    b.frame_locator('iframe').get_by_text('pääset mukaan seuraavaan', exact=False).wait_for()
    h.tap('#go')
    control(h, b.frames[-1])
    assert not pilot[2]


@pytest.mark.parametrize('changed', [False, True])
def test_replay_rejection_only_retries_with_changed_seats(site, pilot, changed):
    h, url = start(site, pilot, 'eukonkanto')
    h.evaluate('R.openSolo(R.soloSession)')
    h.wait_for_function('R.joined')
    invite = url + '?huone=' + h.evaluate('R.code')
    h.evaluate("race.phase='run'; me.fin=12; me.finClock=0;race.clock=17;advance(.01)")
    g = follow(pilot[0]('b', invite, True))
    assert g.evaluate('race.results') == h.evaluate('race.results')
    if changed:
        follow(pilot[0]('c', invite, True))
    h.evaluate('tick=advance;tick(4)')
    g.wait_for_function('!R.watching && !race')
    relay = pilot[1].relay
    original = relay.message
    requests = []

    def reject(room, me, text):
        if text != '_ping' and (msg := json.loads(text))['t'] == '_share':
            requests.append(msg['ids'])
            if len(requests) == 1:
                if changed:
                    departed = msg['ids'][-1]
                    del room['members'][departed], room['socks'][departed]
                    relay.peers(room)
                room['socks'][me].send(json.dumps(dict(t='_decision', round=msg['round'])))
                return
        original(room, me, text)

    relay.message = reject
    old = h.evaluate('R.soloSession')
    h.tap('#go')
    if changed:
        g.wait_for_function("race?.mode==='net'")
        assert len(requests) == 2 and requests[1] == requests[0][:-1]
    else:
        h.wait_for_function("race?.mode==='solo' && !R.inRoom")
        assert len(requests) == 1 and h.evaluate('R.soloSession') != old
    assert not pilot[2]
