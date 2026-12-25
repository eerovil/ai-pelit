"""Private solo pictures and the transition to the normal gift ring."""
import json
import shutil

import pytest

from conftest import ROOT
from test_lahjarinki_v2 import PATH, expire, pack
from test_myrskysaari_v11_join import pilot  # noqa: F401


def follow(b):
    b.frame_locator('#game').locator('#aipr-watch').wait_for()
    g = b.locator('#game').element_handle().content_frame()
    g.wait_for_function('R.watching && view?.house && !game && !online && !el("play").hidden')
    return g


def finish(h):
    h.evaluate("""() => {
        while (view.phase !== 'done') {
            game.ms=0;
            advance(performance.now());
        }
    }""")
    assert h.inner_text('#solo') == 'Pelaa uudestaan'


def shared(h, g, shot=lambda: None):
    for p in (h, g):
        p.wait_for_function("online && !R.watching && view?.phase==='pack' && view.house===1")
    shot()
    assert h.evaluate('round') == g.evaluate('round')
    for house in range(1, 11):
        g.wait_for_function('n=>view.house===n && view.phase==="pack"', arg=house)
        assert h.evaluate("view.recipient") == g.evaluate("view.num") != h.evaluate("view.num")
        assert g.evaluate("view.recipient") == h.evaluate("view.num")
        pack(g, h.evaluate('view.clue'))
        assert h.evaluate('view.got.length') == 0
        pack(h, g.evaluate('view.clue'))
        g.wait_for_function('n=>view.phase==="show" && view.score===2*n', arg=house)
        expire(h)
    for p in (g, h):
        p.wait_for_selector('#solo')
        assert '20 / 20' in p.inner_text('#intro')
        p.tap('#solo')
        p.wait_for_selector('#aipr-room')


@pytest.mark.parametrize('route', ['shelf', 'menu', 'room'])
def test_routes(site, pilot, route):
    shutil.copytree(ROOT / 'games/lahjarinki', site.games / 'lahjarinki')
    site.build()
    phone, api, _ = pilot
    url = 'games/' + PATH
    h = phone('a', url, True)
    h.tap('#solo')
    assert h.evaluate('!!R.soloSession && !R.inRoom')
    h.evaluate("""() => {
        game.house=6;game.total=6; nextHouse(); mine().want=[1,1,2]; publish();
        game.ms=0; advance(performance.now());
    }""")
    b = phone('b', '#/kaverit' if route == 'shelf' else url, True)
    b.evaluate("localStorage.setItem('ai-pelit:lahjarinki:paras','6')")
    if route == 'menu':
        b.tap('#ai-pelit-back')
        b.tap('#ai-pelit-kaverit')
    elif route == 'room':
        b.tap('#multi')
    join = b.locator(dict(shelf='.friend-join', menu='#playingFriends button', room='#aipr-playing button')[route])
    join.wait_for()
    saves = "Object.entries(localStorage).filter(([k])=>k.startsWith('ai-pelit:lahjarinki:'))"
    before = b.evaluate(saves)
    with b.expect_response('**/friends/watch'):
        join.tap()
    assert api.want == h.evaluate('R.soloSession')
    with h.expect_response(lambda r: r.url.endswith('/presence') and r.request.post_data_json.get('room')):
        h.evaluate('AiPelitKaverit.activityChanged()')
    b.evaluate('AiPelitKaverit.refresh()')
    g = follow(b)
    assert g.evaluate('[view.own,view.clue,view.phase]') == [None, None, 'pack']
    g.tap('#toys button:first-child', force=True)
    g.evaluate('() => {window.heard=[];sound.play=name=>heard.push(name)}')
    pack(h, [1, 1])
    g.wait_for_function('view.got.length===2')
    assert g.evaluate('heard') == ['boing', 'boing']
    b.reload()
    g = follow(b)
    b.set_viewport_size(dict(width=740, height=360))
    g.wait_for_function('innerWidth>innerHeight')
    assert g.evaluate('[round,view.got,view.own]') == [api.want, [1, 1], None]
    assert g.inner_text('#order') == '❓'
    g.evaluate('() => {window.heard=[];sound.play=name=>heard.push(name)}')
    h.tap('#toys button:nth-child(3)')
    g.wait_for_function("view.phase==='show' && view.score===1")
    assert g.evaluate('heard') == ['lasku', 'onnistui']
    assert g.evaluate('view.own') == [1, 1, 2]
    expire(h)
    g.wait_for_function("view.house===8 && view.phase==='look'")
    assert g.inner_text('#order') == h.inner_text('#order')
    finish(h)
    g.wait_for_selector('#aipr-extra:has-text("1 / 10")')
    assert g.evaluate('heard.at(-1)') == 'kello'
    assert h.evaluate('localStorage.getItem(bestKey)') == '1'
    h.tap('#solo')
    shared(h, g)
    assert b.evaluate(saves) == before


def solo(site, pilot):
    shutil.copytree(ROOT / 'games/lahjarinki', site.games / 'lahjarinki')
    site.build()
    h = pilot[0]('a', 'games/' + PATH, True)
    h.tap('#solo')
    return h


def watch(h, pilot):
    h.evaluate('R.openSolo(R.soloSession)')
    h.wait_for_function('R.joined')
    return follow(pilot[0]('b', 'games/' + PATH + '?huone=' + h.evaluate('R.code'), True))


def test_stall_and_stale_clues(site, pilot):
    h = solo(site, pilot)
    h.evaluate('window.tick=advance;advance=()=>{}')
    relay = pilot[1].relay
    send = relay.message
    pictures = []

    def record(room, me, text):
        if text != '_ping' and (msg := json.loads(text))['t'] == 'pic':
            pictures.append((room, me, msg))
        send(room, me, text)

    relay.message = record
    g = watch(h, pilot)
    room, me, first = pictures[0]
    assert first['to'] != me and first['picture']['phase'] == 'look'
    assert g.evaluate("""() => {
        const sample = t => { watchClock(received+t); return el('bar').style.transform };
        const a=sample(0), b=sample(80), c=sample(300), d=sample(900);
        watchClock(received+1001);
        return a!==b && b!==c && c===d && !view && !el('order').textContent;
    }""")
    h.evaluate('game.ms=0; tick(last)')
    g.wait_for_function("view?.phase==='pack'")
    packet = pictures[-1][2]
    assert packet['picture']['own'] is None and packet['picture']['clue'] is None
    assert not {'want','players','caller'} & packet['picture'].keys()
    for msg in [first, dict(first, n=999), dict(first, n=999, round='old'),
                dict(packet, n=999, picture=dict(packet['picture'], got=[-1]))]:
        send(room, me, json.dumps(msg))
    h.evaluate('game.ms-=50;publish()')
    g.wait_for_function("view?.ms===14950")
    assert g.inner_text('#order') == '❓'


def test_pending_at_finish(site, pilot):
    h = solo(site, pilot)
    b = pilot[0]('b', '#/kaverit', True)
    with b.expect_response('**/friends/watch'):
        b.tap('.friend-join')
    assert pilot[1].want and not h.evaluate('R.inRoom')
    with h.expect_request(lambda r: r.url.endswith('/presence') and r.post_data_json.get('room')):
        finish(h)
    b.evaluate('AiPelitKaverit.refresh()')
    b.frame_locator('#game').locator('#aipr-info:has-text("mukaan seuraavaan")').wait_for()
    h.tap('#solo')
    shared(h, b.frames[-1])


def test_lost_confirmation(site, pilot):
    h = solo(site, pilot)
    g = watch(h, pilot)
    old = h.evaluate('R.soloSession')
    finish(h)
    g.wait_for_selector('#aipr-extra:has-text("Perillä")')
    h.evaluate("""() => {
      window.requests=0;
      const send = WebSocket.prototype.send;
      WebSocket.prototype.send = function(data) {
        if (data.includes('"_share"')) { requests++; return; }
        return send.call(this, data);
      };
      const later = window.setTimeout;
      window.setTimeout = (fn, ms, ...args) =>
        ms === 8000 ? (window.expire = fn, 12345) : later(fn, ms, ...args);
      el('solo').click(); el('solo').click();
    }""")
    assert h.evaluate('requests===1 && R.sharing && !online')
    h.evaluate('expire()')
    play = h.evaluate('R.soloSession')
    assert play and play != old and h.evaluate('!R.inRoom && !online && view.house===1')
    h.evaluate('expire()')
    assert play == h.evaluate('R.soloSession')


def test_changed_roster(site, pilot):
    h = solo(site, pilot)
    url = 'games/' + PATH
    g = watch(h, pilot)
    follow(pilot[0]('c', url + '?huone=' + h.evaluate('AiPelitRooms.code'), True))
    finish(h)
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
    h.tap('#solo')
    g.wait_for_function('online && view?.house===1')
    assert len(seats) == 2 and seats[1] == seats[0][:-1]


def test_connections_resume_without_old_wishes(site, pilot):
    from test_rooms_lib import close

    h = solo(site, pilot)
    h.evaluate('window.tick=advance;advance=()=>{game.rev++}')
    g = watch(h, pilot)
    relay = pilot[1].relay
    room = relay.rooms[h.evaluate('R.code')]
    play = h.evaluate('R.soloSession')
    for who in [next(i for i in room['socks'] if i != room['host']), room['host']]:
        relay.blocked.add(who)
        close(room['socks'][who], 1001, 'disconnect')
        g.wait_for_function("view===null && el('play').hidden && !el('order').textContent")
        h.evaluate('game.ms=0;tick(last)')
        relay.blocked.remove(who)
        g.wait_for_function('phase=>view?.phase===phase', arg=h.evaluate('game.phase'))
        assert g.evaluate('round') == play
        assert g.inner_text('#order') == h.inner_text('#order')
        assert not g.evaluate('!!game || online')


def test_resume_reveal_without_repeating_sound(site, pilot):
    h = solo(site, pilot)
    h.evaluate('window.tick=advance;advance=()=>{}')
    g = watch(h, pilot)
    g.evaluate('() => {window.heard=[];sound.play=name=>heard.push(name)}')
    h.evaluate('game.ms=0;tick(last);game.ms=0;tick(last)')
    g.wait_for_function("view?.phase==='show'")
    assert g.evaluate('heard') == ['kello', 'virhe']
    g.evaluate('clearPreview()')
    h.evaluate('game.ms-=50;publish()')
    g.wait_for_function('view?.ms===2550')
    assert g.evaluate('heard') == ['kello', 'virhe']


def test_host_leaves_preview(site, pilot):
    h = solo(site, pilot)
    g = watch(h, pilot)
    play = h.evaluate('R.soloSession')
    h.evaluate('R.leave()')
    g.wait_for_function("!R.watching && el('play').hidden && !el('order').textContent")
    assert h.evaluate('game && R.soloSession') == play


def test_lost_first_start(site, pilot):
    h = solo(site, pilot)
    g = watch(h, pilot)
    finish(h)
    g.wait_for_function('!R.watching')
    relay = pilot[1].relay
    original = relay.message
    dropped = []

    def message(room, me, text):
        if text != '_ping' and me == room['host']:
            msg = json.loads(text)
            if msg['t'] == '_start' or dropped:
                dropped.append(msg)
                return
        original(room, me, text)

    relay.message = message
    h.evaluate("() => {window.starts=0; R.on('start', () => starts++)}")
    h.tap('#solo')
    h.wait_for_function('online')
    round_id = h.evaluate('R.round')
    assert dropped[0]['round'] == round_id
    relay.drop(h)
    relay.message = original
    relay.back(h)
    g.wait_for_function("online && view?.phase==='pack' && view.house===1", timeout=4000)
    assert round_id == g.evaluate('R.round') == h.evaluate('R.round')
    assert h.evaluate('starts') == 1
