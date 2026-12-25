"""Private solo round and handoff through the room page (#916)."""
import json

import pytest

from test_myrskysaari_v11_join import pilot  # noqa: F401
from test_myyrajahti_v2 import FREEZE, KEY, PATH, TO, move, solo, whack

URL = 'games/' + PATH


def start(phone):
    h = phone('a', URL, True)
    solo(h)
    assert h.evaluate('!!R.soloSession && !R.inRoom')
    h.wait_for_function('!!window.AiPelitKaverit')
    return h


def follow(b):
    b.frame_locator('iframe').locator('#aipr-watch').wait_for()
    g = b.frames[-1]
    g.wait_for_function('R.watching && G && G.hits === 1')
    return g


@pytest.mark.parametrize('route', ['shelf', 'menu', 'room'])
def test_watch_and_play(pilot, route):
    phone, api, errors = pilot
    h = start(phone)
    h.evaluate(TO, 900)
    whack(h, h.evaluate('G.garden[0].hole'))
    h.evaluate(TO, 1950)
    b = phone('b', '#/kaverit' if route == 'shelf' else URL, True)
    b.evaluate("k => localStorage.setItem(k,'5')", KEY)
    if route == 'menu':
        b.tap('#solo')
        b.tap('#ai-pelit-back')
        b.tap('#ai-pelit-kaverit')
        b.once('dialog', lambda d: d.accept())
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
        b.reload()
        g = follow(b)
    view = '[G.garden,G.clock,G.down,G.taken,G.hits,el("points").textContent]'
    assert g.evaluate(view) == h.evaluate(view)
    assert not g.evaluate('G.ref')
    g.locator('.hole').nth(h.evaluate('G.garden[1].hole')).tap(force=True)
    assert g.evaluate(view) == h.evaluate(view)
    # Lose the immediate blow. A later snapshot must restore even its original timestamp.
    assert h.evaluate("state().t === 's'")
    h.evaluate('window.send = R.send; R.send = () => {}')
    whack(h, h.evaluate('G.garden[1].hole'))
    h.evaluate('R.send = window.send')
    h.evaluate(TO, 2150)
    g.wait_for_function('G.clock === 2150 && G.hits === 2')
    assert g.evaluate(view) == h.evaluate(view)
    assert not api.presence['b'*32][3]
    b.set_viewport_size(dict(width=740, height=360))
    old = h.evaluate('state()')
    hog = h.evaluate("G.garden.find(c => c.kind === 'hedgehog')")
    h.evaluate(TO, hog['t'] + hog['up'] - 50)
    whack(h, hog['hole'])
    h.evaluate(TO, hog['t'] + hog['up'] + 50)
    g.wait_for_function('G.score.solo === 0 && G.hits === 2')
    h.evaluate('old => {R.send(old); R.send({...state(), down:null})}', old)
    h.evaluate('sync()')
    g.wait_for_function('seq => G.seq === seq', arg=h.evaluate('G.seq'))
    assert g.evaluate(view) == h.evaluate(view)
    assert g.evaluate('i => holes[i].dizzy && holes[i].y < DOWN', hog['hole'])
    # Restore a positive score, then lose the connection across results.
    for _ in range(2):
        c = h.evaluate("G.garden.find(c => c.kind === 'mole' && c.t > G.clock)")
        h.evaluate(TO, c['t'] + 200)
        whack(h, c['hole'])
    if route == 'menu':
        api.relay.drop(h)
        h.wait_for_function('!R.connected')
    h.evaluate(TO, 41000)
    if route == 'menu':
        api.relay.back(h)
        h.wait_for_function('R.joined')
    assert h.evaluate('localStorage.getItem(BEST)') == '20'
    b.frame_locator('iframe').get_by_text('pääset mukaan seuraavaan', exact=False).wait_for()
    g.wait_for_function('!G && !R.watching', timeout=2000)
    assert b.evaluate('k => localStorage.getItem(k)', KEY) == '5'
    play_together(h, b)
    assert not errors


def play_together(h, b):
    h.tap('#again')
    g = b.frames[-1]
    for p in (h, g):
        p.wait_for_function('G?.online && !R.watching && G.players.length === 2')
        p.evaluate(FREEZE)
    assert h.evaluate('G.round') == g.evaluate('G.round')
    assert h.evaluate('G.me') != g.evaluate('G.me')
    for i, p in enumerate((h, g)):
        ms, hole = h.evaluate('i => [G.garden[i].t+300,G.garden[i].hole]', i)
        move([h, g], ms)
        p.locator(".cell").nth(hole).tap()
        h.wait_for_function('G.ref.open.size === 1')
        move([h, g], ms + 200)
    for p in (h, g):
        assert p.evaluate('Object.values(G.score)') == [10, 10]


def test_results_during_join(pilot):
    phone, api, _ = pilot
    h = start(phone)
    b = phone('b', '#/kaverit', True)
    with b.expect_response('**/friends/watch'):
        b.tap('.friend-join')
    with h.expect_request(lambda r: r.url.endswith('/presence') and r.post_data_json.get('room')):
        h.evaluate(TO, 41000)
    b.evaluate('AiPelitKaverit.refresh()')
    b.frame_locator('iframe').get_by_text('pääset mukaan seuraavaan', exact=False).wait_for()
    play_together(h, b)


def test_offline_and_stale(pilot):
    phone, api, _ = pilot
    h = start(phone)
    api.want = h.evaluate('R.soloSession')
    h.context.set_offline(True)
    h.evaluate(TO, 900)
    whack(h, h.evaluate('G.garden[0].hole'))
    h.evaluate(TO, 41000)
    h.tap('#again')
    assert h.evaluate('!G.online && best === 10 && !R.inRoom')
    h.context.set_offline(False)
    with h.expect_response('**/presence'):
        h.evaluate('AiPelitKaverit.activityChanged()')
    h.evaluate('id => R.openSolo(id)', api.want)
    assert h.evaluate('!R.inRoom') and h.evaluate('R.soloSession') != api.want
    h.evaluate(TO, 41000)
    h.tap('#home')
    assert h.evaluate('!R.soloSession && !R.inRoom')


@pytest.mark.parametrize('count', [2, 3])
def test_leave_during_confirmation(pilot, count):
    phone, api, _ = pilot
    h = start(phone)
    h.evaluate('R.openSolo(R.soloSession)')
    h.wait_for_function('R.joined')
    url = URL + '?huone=' + h.evaluate('R.code')
    viewers = []
    for key in 'bc'[:count - 1]:
        viewer = phone(key, url, True)
        viewer.frame_locator('iframe').locator('#aipr-watch').wait_for()
        viewers.append(viewer)
    h.evaluate(TO, 41000)
    initial = h.evaluate('R.members.map(p => p.id)')
    relay = api.relay
    original = relay.message
    proposals = []

    def message(room, me, text):
        if text != '_ping' and (msg := json.loads(text)).get('t') == '_share':
            proposals.append(msg['ids'])
            if len(proposals) == 1:
                # The last viewer leaves after the tap but before the worker commits.
                del room['members'][initial[-1]]
                del room['socks'][initial[-1]]
                relay.peers(room)
                room['socks'][me].send(json.dumps(dict(t='_decision', round=msg['round'])))
                return
        original(room, me, text)

    relay.message = message
    if count == 2:
        h.tap('#again')
        h.wait_for_function('G && !G.done && !G.online && !R.inRoom && !R.sharing', timeout=3000)
        assert proposals == [initial]
    else:
        play_together(h, viewers[0])
        assert not h.evaluate('R.sharing')
        assert proposals == [initial, initial[:-1]]


@pytest.mark.parametrize('action', ['leave', 'timeout', 'menu'])
def test_unavailable_replay(pilot, action):
    phone, api, _ = pilot
    h = start(phone)
    h.evaluate('R.openSolo(R.soloSession)')
    h.wait_for_function('R.joined')
    b = phone('b', URL + '?huone=' + h.evaluate('R.code'), True)
    b.frame_locator('iframe').locator('#aipr-watch').wait_for()
    if action == 'leave':
        b.frames[-1].evaluate('R.leave()')
        h.wait_for_function('R.members.length === 1')
    h.evaluate(TO, 41000)
    if action != 'leave':
        h.evaluate('''window.requests = 0;
          const sendFrame = WebSocket.prototype.send;
          WebSocket.prototype.send = function(data) {
            if (data.includes('"_share"')) { requests++; return; }
            return sendFrame.call(this, data);
          };
          const later = window.setTimeout;
          window.setTimeout = (fn, ms, ...args) =>
            ms === 8000 ? (window.expire = fn, 12345) : later(fn, ms, ...args);''')
    h.tap('#again')
    if action != 'leave':
        h.tap('#again')
        assert h.evaluate('requests === 1 && R.sharing')
        if action == 'menu':
            h.tap('#home')
        h.evaluate('expire()')
    if action == 'menu':
        assert h.evaluate('!G && !R.inRoom && !R.soloSession')
    else:
        assert h.evaluate('!G.online && !G.done && !R.inRoom')
