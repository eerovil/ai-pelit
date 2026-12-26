"""Kirkkis v16 (#988): friends watch a solo round from the player's view and play from the next one.
A1... are the cases on the issue."""
import json
import shutil

import pytest

from conftest import ROOT
from moving_view import check_moving_view
from test_kirkkis_v16_3d import FINGER, MAPS, SPY, frames
from test_myrskysaari_v11_join import pilot  # noqa: F401
from test_rooms_lib import close

pytestmark = [pytest.mark.games('kirkkis'), pytest.mark.alone]
URL = 'games/kirkkis/v16/'
MODES = ['kirkkis', 'piilosta', 'hippa']
ODD = "Object.entries(localStorage).filter(([k]) => k.startsWith('ai-pelit:kirkkis:')).sort()"
# What a phone shows: the state behind the picture and the words drawn in it.
VIEW = """JSON.stringify([mapId, mode, phase, timer.toFixed(3), seekLeft, people.indexOf(seeker), msg, prints.length,
  [player.x, player.y, player.a, player.breath].map(n => n.toFixed(3)), player.winded, G3D.back().toFixed(2),
  G3D.cam.position.toArray().map(n => n.toFixed(2)), people.map(p => [p.name, p.color, p.st]), (phase === 'count' && seeker === player ? [] : shownNow || []).map(p => people.indexOf(p)),
  words.filter(w => !w.includes('vedä: käänny') && !w.includes('🕹️')).sort()])"""
# (The hints about the player's own thumbs are for the player alone.)
HOLD = 'window.realStep = window.realStep || step; step = () => {}; void 0'
# The count ends and the round stands still in the search.
SEEK = "if (window.realStep) step = realStep; timer = 0.01; step(0.02); void 0"
GO = 'step = realStep; void 0'
READY = 'typeof soloView !== "undefined" && soloView.viewing && G3D.ok && racing()'


@pytest.fixture
def solo(site, pilot):  # noqa: F811
    shutil.copytree(ROOT / 'games/kirkkis', site.games / 'kirkkis', dirs_exist_ok=True)
    site.build()
    phone, api, errors = pilot

    def go(role='hide', mode='kirkkis', map='piha'):
        h = phone('a', URL, True)
        h.set_default_timeout(20000)
        h.wait_for_function('G3D.ok')
        h.evaluate(SPY)
        h.evaluate(f"pickSolo('{map}')")
        h.tap(f'#modes button[data-mode={mode}]')
        h.tap('#' + role)
        assert h.evaluate('!!AiPelitRooms.soloSession && !AiPelitRooms.inRoom')
        return h
    return go


def follow(b):
    b.set_default_timeout(20000)
    b.frame_locator('iframe').locator('#aipr-watch').wait_for()
    g = b.frames[-1]
    g.wait_for_function(READY, timeout=20000)
    g.evaluate(SPY)
    frames(g)
    return g


def by_code(h, pilot, k='b'):  # noqa: F811
    if not h.evaluate('AiPelitRooms.inRoom'):
        h.evaluate('AiPelitRooms.openSolo(AiPelitRooms.soloSession)')
        h.wait_for_function('AiPelitRooms.joined')
    b = pilot[0](k, URL + '?huone=' + h.evaluate('AiPelitRooms.code'), True)
    return b, follow(b)


def same(h, g):
    frames(h)
    want = h.evaluate(VIEW)
    try:
        g.wait_for_function(f'v => {VIEW} === v', arg=want, timeout=6000)
    except Exception:
        assert g.evaluate(VIEW) == want
        raise


def finish(h, g=None):
    """The search ends by the clock; the round then rests its 2.2 s and the menu comes."""
    h.evaluate("if (window.realStep) step = realStep; if (phase === 'count') timer = 0.01; void 0")
    h.wait_for_function("phase === 'seek' || phase === 'end'")
    h.evaluate("phase === 'seek' && end()")
    if g:
        g.wait_for_function("phase === 'end'")
    h.wait_for_function("phase === 'menu'")


@pytest.mark.parametrize('route', ['shelf', 'menu', 'room'])
def test_every_way_in_shows_the_moving_picture(solo, pilot, route):  # noqa: F811
    """A1, A2, A5, A8, A13"""
    phone, api, _ = pilot
    h = solo('seek')
    session = h.evaluate('AiPelitRooms.soloSession')
    b = phone('b', '#/kaverit' if route == 'shelf' else URL, True)
    if route == 'menu':
        b.tap('#ai-pelit-back')
        b.tap('#ai-pelit-kaverit')
    elif route == 'room':
        b.wait_for_function('G3D.ok', timeout=20000)
        b.tap('#multi')
    saves = b.evaluate(ODD)
    with b.expect_response('**/friends/watch'):
        b.tap(dict(menu='#aipr-playing button', shelf='.friend-join', room='#aipr-playing button')[route])
    assert api.want == session
    with h.expect_request(lambda r: r.url.endswith('/presence') and r.post_data_json.get('room')):
        h.evaluate('AiPelitKaverit.activityChanged()')
    b.evaluate('AiPelitKaverit.refresh()')
    g = follow(b)
    assert g.evaluate('AiPelitRooms.round') == session
    check_moving_view(h, g, clock='timer', view=VIEW, freeze=lambda: h.evaluate(HOLD))
    # The viewer's thumb and a turned phone change nothing.
    b.set_viewport_size(dict(width=740, height=360))
    g.evaluate('window.sentWhat = []; const s = AiPelitRooms.send; AiPelitRooms.send = (...a) => { sentWhat.push(a[0].t + new Error().stack); s(...a); }; void 0')
    b.touchscreen.tap(275, 250)
    g.evaluate(FINGER, ['pointerdown', 1, 90, 250])
    g.evaluate(FINGER, ['pointermove', 1, 90, 200])
    b.set_viewport_size(dict(width=360, height=740))
    frames(g, 10)
    same(h, g)
    assert g.evaluate('sentWhat') == []
    finish(h, g)
    g.wait_for_function('!AiPelitRooms.watching && !soloView.viewing')
    assert h.evaluate('lastRes[0]') in g.locator('#aipr-extra').inner_text()
    assert b.evaluate(ODD) == saves


@pytest.mark.parametrize('map', MAPS)
def test_the_picture_is_the_same_in_every_game_role_and_yard(solo, pilot, map):  # noqa: F811
    """A2, A3: also for one who joins while the player stands still, back against a wall."""
    h = solo('hide', 'kirkkis', map)
    b, g = by_code(h, pilot)
    for mode in MODES:
        for role in ('hide', 'seek'):
            # A replay in the same room, without the waiting in between.
            h.evaluate("([m, r]) => { if (window.realStep) step = realStep; soloMode = m; newRound(r); }", [mode, role])
            h.evaluate(HOLD)
            same(h, g)                                  # the count, eyes shut or not
            h.evaluate(GO)
            h.evaluate(SEEK)
            h.evaluate("for (let i = 0; i < 60 && phase === 'seek'; i++) step(1 / 30); " + HOLD)
            same(h, g)
            h.evaluate("""() => { const s = SOLIDS.find(s => !s.r && s.w > 2 && G3D.topOf(s) > 2) || SOLIDS[0];
              Object.assign(player, s.r ? { x: s.x, y: s.y + s.r + .4, a: Math.PI / 2 } : { x: s.x + s.w / 2, y: s.y + s.h + .4, a: Math.PI / 2 }); collide(player); }""")
            frames(h, 40)
            same(h, g)
    pulled = h.evaluate('G3D.back()')
    c, late = by_code(h, pilot, 'c')
    same(h, late)
    assert pulled < 3 and late.evaluate('G3D.back()') == pytest.approx(pulled, abs=0.02)


def test_nobody_out_of_the_picture_is_in_the_message(solo, pilot):  # noqa: F811
    """A4"""
    relay = pilot[1].relay
    h = solo('seek')
    pics, original = [], relay.message

    def spy(room, me, text):
        if text != '_ping' and json.loads(text)['t'] == 'pic':
            pics.append(json.loads(text)['picture'])
        original(room, me, text)
    relay.message = spy
    b, g = by_code(h, pilot)
    frames(h, 20)
    assert pics and all(p['at'] is None and p['say'] == '' for m in pics for p in m['who'][1:]), 'eyes shut'
    assert all(m['prints'] == [] for m in pics)
    assert set(pics[-1]) == {'phase', 'map', 'mode', 's', 'tm', 'sl', 'sk', 'back', 'time', 'breath', 'winded', 'msg', 'msgT', 'prints', 'who'}
    assert set(pics[-1]['who'][1]) == {'n', 'c', 'st', 'f', 'say', 'bt', 'at'}
    h.evaluate(SEEK + ';' + HOLD)
    assert h.evaluate("phase === 'seek'")

    def spot(js):
        """One hider put somewhere, the others far behind the player."""
        h.evaluate("""js => { Object.assign(player, { x: 14, y: 26, a: -Math.PI / 2 }); SOLIDS.length = 0; BUSHES.length = 0;
          bots.forEach((p, i) => Object.assign(p, { x: 10 + i, y: 39, bubble: 'salaisuus', bt: 9 })); (0, eval)(js); }""", js)
        frames(h, 40)
        del pics[:]
        h.evaluate('msgT += 1; void 0')
        h.wait_for_timeout(300)
        frames(g)
        assert pics
        assert len({json.dumps((m['who'][1]['at'] or [])[:4]) for m in pics}) == 1
        return pics[-1]['who'][1], g.evaluate('figures().includes(1)')

    who, seen = spot("Object.assign(bots[0], { x: 14, y: 20 })")
    assert who['at'][:2] == [14, 20] and who['at'][3] == 1 and seen and who['say'] == 'salaisuus'
    who, seen = spot("0")
    assert who['at'] is None and who['say'] == '' and not seen, 'behind the camera'
    # A wall between, taller than anyone.
    wall = "SOLIDS.push({ x: 8, y: 22, w: 12, h: 1 }); G3D.topOf = () => 5;"
    who, seen = spot(wall + "Object.assign(bots[0], { x: 14, y: 20 })")
    assert who['at'] is None and who['say'] == '' and not seen, 'behind a wall'
    # Steps heard outside the picture tell the way, not the place.
    h.evaluate("prints = [{ x: 14, y: 37, t: .9 }, { x: 14, y: 20, t: .9 }]; void 0")
    frames(h, 3)
    h.wait_for_timeout(300)
    behind, ahead = pics[-1]['prints']
    assert behind[1] is None and abs(behind[0] % 6.2832 - 1.5708) < 0.01 and ahead[:2] == [14, 20]
    h.evaluate('prints = []; void 0')
    # Only a shoulder beyond the corner: in the picture, so sent, but without a name.
    who, seen = spot(wall.replace('w: 12', 'w: 6.15') + "Object.assign(bots[0], { x: 14, y: 20 })")
    assert who['at'][3] == 0 and who['say'] == '' and seen
    who, seen = spot("BUSHES.push({ x: 14, y: 20, r: 2 }); Object.assign(bots[0], { x: 14, y: 20 })")
    assert who['at'] is None and not seen, 'deep in a bush'


def test_a_rescue_is_the_same_game(solo, pilot):  # noqa: F811
    """A7"""
    h = solo('hide')
    b, g = by_code(h, pilot)
    session = h.evaluate('AiPelitRooms.soloSession')
    h.evaluate(SEEK + ';' + HOLD)
    h.evaluate('allSaved(hiders()[0]); void 0')
    g.wait_for_function("msg.includes('pelastettu')")
    g.wait_for_function("phase === 'count' && seekLeft !== null")
    same(h, g)
    assert h.evaluate('AiPelitRooms.soloSession') == session and h.evaluate('AiPelitRooms.soloPhase') == 'play'
    assert g.evaluate('AiPelitRooms.watching && soloView.viewing')
    for p in (h, g):
        assert not p.is_visible('#multi') and not p.is_visible('#aipr-extra'), 'no start button and no result'
    # The recount runs out and the same round goes on.
    h.evaluate(SEEK + ';' + HOLD)
    g.wait_for_function("phase === 'seek' && seekLeft === null")
    same(h, g)
    assert h.evaluate('AiPelitRooms.soloSession') == session == g.evaluate('AiPelitRooms.round')


@pytest.mark.parametrize('mode,map', [('kirkkis', 'metsa'), ('piilosta', 'koulu'), ('hippa', 'kirkko')])
def test_the_next_round_is_played_together(solo, pilot, mode, map):  # noqa: F811
    """A8, A9"""
    h = solo('hide', mode, map)
    b, g = by_code(h, pilot)
    finish(h, g)
    h.wait_for_function("document.getElementById('multi').textContent === '▶ Pelaa yhdessä: Testib odottaa'")
    assert h.evaluate("document.querySelectorAll('.next').length") == 1
    seeks = h.evaluate('nextSeeker === player')
    named = h.evaluate('nextSeeker.name')
    h.evaluate("const m = document.getElementById('multi'); m.click(); m.click()")
    for p in (h, g):
        p.wait_for_function("inRound() && !AiPelitRooms.watching && phase === 'count'")
        assert p.evaluate('[mode, mapId, people.length]') == [mode, map, 5]
    assert h.evaluate('AiPelitRooms.round') == g.evaluate('AiPelitRooms.round')
    seeker = h.evaluate('seeker.name')
    assert seeker == ('Testia' if seeks else named if named in h.evaluate('people.map(p => p.name)') else seeker)
    assert g.evaluate('seeker.name') == seeker
    assert g.evaluate('player.name') == 'Testib' and h.evaluate('player.name') == 'Testia'
    # The first peers after the start must not reset the round.
    frames(h, 20)
    assert h.evaluate("people.length === 5 && player.name === 'Testia' && phase !== 'menu'")
    # Each thumb moves its own player.
    h.evaluate("setIt(bots[0]); people.forEach(p => { p.st = p === seeker ? 'count' : 'hiding'; p.freeze = 0; }); timer = 60; void 0")
    g.wait_for_function('seeker !== player && canMove()')
    # In the open, well apart, both facing up the yard.
    for p, dx in ((h, -4), (g, 4)):
        p.evaluate("dx => { SOLIDS.length = 0; Object.assign(player, { x: BASE.x + dx, y: BASE.y + 3, a: -Math.PI / 2 }); }", dx)
    spots = 'dx => people.filter(p => p.id).every(p => Math.abs(Math.abs(p.x - BASE.x) - 4) < 0.05 && Math.abs(p.y - BASE.y - 3) < 0.05)'
    for p in (h, g):
        p.wait_for_function(spots)
    for p, other in ((h, g), (g, h)):
        me = p.evaluate('player.name')
        spot = 'n => { const p = people.find(p => p.name === n); return [p.x, p.y]; }'
        p.wait_for_timeout(500)  # the other's last steps have glided in
        still = p.evaluate(spot, other.evaluate('player.name'))
        was = p.evaluate(spot, me)
        p.evaluate(FINGER, ['pointerdown', 1, 90, 450])
        p.evaluate(FINGER, ['pointermove', 1, 90, 400])
        p.wait_for_function('([x, y]) => Math.hypot(player.x - x, player.y - y) > 0.7', arg=was)
        p.evaluate(FINGER, ['pointerup', 1, 90, 400])
        other.wait_for_function('([n, x, y]) => { const p = people.find(p => p.name === n); return Math.hypot(p.x - x, p.y - y) > 0.5; }', arg=[me, *was])
        assert p.evaluate(spot, other.evaluate('player.name')) == pytest.approx(still, abs=0.05)
    h.evaluate("timer = 0.01; void 0")
    h.wait_for_function("phase === 'seek'")
    h.evaluate('end()')
    for p in (h, g):
        p.wait_for_function("phase === 'room' && played")
    # The room goes on as any room: its picker is back in its place.
    h.locator('#aipr-extra button[data-map]').first.wait_for()


@pytest.mark.parametrize('way', ['#aipr-watch button', '#ai-pelit-uusikierros'])
def test_the_host_starts_a_new_round_while_a_friend_watches(solo, pilot, way):  # noqa: F811
    """The owner's report on #1024: a friend joined midway, and the host had no "Aloita uusi kierros"."""
    h = solo('hide')
    b, g = by_code(h, pilot)
    h.evaluate(SEEK)
    if way.startswith('#ai-pelit'):
        h.tap('#ai-pelit-back')
    assert 'Aloita uusi kierros' in h.locator(way).inner_text()
    h.wait_for_timeout(1100)  # the bar takes a tap in its first second as an accident
    h.tap(way)
    for p in (h, g):
        p.wait_for_function("inRound() && !AiPelitRooms.watching && AiPelitRooms.players.length === 2 && phase === 'count'")
    assert h.evaluate("people.filter(p => p.ctrl === 'remote').length") == 1
    assert not h.evaluate('AiPelitRooms.soloSession')


def test_playing_alone_is_still_a_choice(solo, pilot):  # noqa: F811
    """A6, A8"""
    h = solo('hide')
    assert h.evaluate("""() => { let n = 0; const real = G3D.project; window.asked = () => n; const s = AiPelitRooms.send;
      AiPelitRooms.send = (...a) => { n++; s(...a); }; return n; }""") == 0
    frames(h, 20)
    assert h.evaluate('asked()') == 0, 'nobody watches, nothing is sent'
    by_code(h, pilot)
    finish(h)
    old = h.evaluate('AiPelitRooms.soloSession')
    h.wait_for_function("document.getElementById('multi').textContent.includes('odottaa')")
    h.tap('#seek')
    assert h.evaluate("id => phase === 'count' && !!AiPelitRooms.soloSession && AiPelitRooms.soloSession !== id && !inRound()", old)
    finish(h)
    h.context.set_offline(True)
    h.tap('#hide')
    assert h.evaluate("phase === 'count' && seeker !== player")
    h.context.set_offline(False)


def test_a_shown_code_still_opens_the_next_solo_round(solo, pilot):  # noqa: F811
    """A1 (the code told to somebody, #1024)"""
    h = solo('hide')
    h.tap('#ai-pelit-back')
    h.tap('#ai-pelit-kaverit')
    h.wait_for_function('AiPelitRooms.joined')
    h.tap('#aipr-back')
    code = h.evaluate('AiPelitRooms.code')
    finish(h)
    h.tap('#seek')
    assert h.evaluate('AiPelitRooms.code') == code
    b, g = by_code(h, pilot)
    g.wait_for_function("soloView.viewing && phase === 'count' && seeker === player")
    assert g.evaluate('AiPelitRooms.round') == h.evaluate('AiPelitRooms.soloSession')


def test_no_answer_leaves_the_menu(solo, pilot):  # noqa: F811
    """A11"""
    h = solo('hide')
    b, g = by_code(h, pilot)
    finish(h, g)
    h.wait_for_function("document.getElementById('multi').textContent.includes('odottaa')")
    h.evaluate("""() => { window.asks = 0; const send = WebSocket.prototype.send, later = window.setTimeout;
      WebSocket.prototype.send = function (d) { if (d.includes('"_share"')) { asks++; return; } return send.call(this, d); };
      window.setTimeout = (fn, ms, ...a) => ms === 8000 ? (window.expire = fn, 12345) : later(fn, ms, ...a);
      const m = document.getElementById('multi'); m.click(); m.click(); }""")
    assert h.evaluate('asks') == 1
    h.wait_for_function("document.getElementById('multi').textContent === 'Yhdistetään…'")
    h.evaluate('expire()')
    frames(h, 5)
    assert 'Voit pelata yksin' in h.inner_text('#info')
    assert h.evaluate("phase === 'menu' && !AiPelitRooms.inRoom && !AiPelitRooms.soloSession")
    assert h.inner_text('#multi') == '👥 Liity kaverin peliin'
    h.tap('#hide')
    assert h.evaluate("phase === 'count' && !!AiPelitRooms.soloSession")


def test_a_friend_who_left_is_not_offered(solo, pilot):  # noqa: F811
    """A11"""
    h = solo('hide')
    b, g = by_code(h, pilot)
    c, g2 = by_code(h, pilot, 'c')
    finish(h, g)
    h.wait_for_function("document.getElementById('multi').textContent === '▶ Pelaa yhdessä: 2 odottaa'")
    g.evaluate('AiPelitRooms.leave()')
    h.wait_for_function("document.getElementById('multi').textContent === '▶ Pelaa yhdessä: Testic odottaa'")
    g2.evaluate('AiPelitRooms.leave()')
    h.wait_for_function("document.getElementById('multi').textContent === '👥 Liity kaverin peliin'")
    h.tap('#multi')
    h.wait_for_selector('#aipr-codeIn')


def test_lost_connection_and_bad_pictures(solo, pilot):  # noqa: F811
    """A12"""
    relay = pilot[1].relay
    h = solo('hide')
    pics, original = [], relay.message

    def spy(room, me, text):
        if text != '_ping' and json.loads(text)['t'] == 'pic':
            pics.append((room, me, json.loads(text)))
        original(room, me, text)
    relay.message = spy
    b, g = by_code(h, pilot)
    h.evaluate(HOLD)
    same(h, g)
    room, me, last = pics[-1]
    pic = last['picture']
    who = pic['who']
    bad = [{}, dict(pic, map='kuu'), dict(pic, map='toString'), dict(pic, phase='menu'), dict(pic, mode='x'), dict(pic, tm=None),
           dict(pic, who=who[:3]), dict(pic, sk=9), dict(pic, who=[dict(who[0], at=None)] + who[1:]),
           dict(pic, who=[dict(who[0], at=[1e6, 2, 0, 1, 0, 0, 0])] + who[1:]),
           dict(pic, who=[dict(who[0], c='url(x)')] + who[1:]), dict(pic, back='3')]
    before = g.evaluate(VIEW)
    for i, p in enumerate(bad):
        original(room, me, json.dumps(dict(last, n=90000 + i, picture=p)))
    original(room, me, json.dumps(dict(last, n=1, picture=dict(pic, tm=1))))
    frames(g, 10)
    assert g.evaluate(VIEW) == before
    relay.drop(h)
    h.wait_for_function('!AiPelitRooms.connected')
    g.wait_for_function("phase === 'wait'")
    frames(g)
    assert g.evaluate("words.join(' ')").startswith('Odotetaan')
    relay.back(h)
    h.evaluate("timer -= 1; void 0")
    g.wait_for_function('racing()')
    same(h, g)


def test_a_refused_room_keeps_the_solo_round(solo, pilot):  # noqa: F811
    """A11, A12"""
    relay = pilot[1].relay
    h = solo('hide')
    tried = []

    def refuse(ws):
        tried.append(1)
        close(ws, 4004, 'Huone suljettiin')
    h.route_web_socket('**/api/rooms/**', refuse)
    h.evaluate('window.was = people; AiPelitRooms.openSolo(AiPelitRooms.soloSession)')
    h.wait_for_function('!AiPelitRooms.inRoom')
    assert tried and h.evaluate("people === was && phase === 'count' && !!AiPelitRooms.soloSession")
    assert relay


def test_several_friends_share_the_round(solo, pilot):  # noqa: F811
    """A10: each phone gets a place and computer players fill the rest."""
    h = solo('hide')
    views = [by_code(h, pilot, k)[1] for k in 'bcd']
    finish(h)
    h.wait_for_function("document.getElementById('multi').textContent.includes('3 odottaa')")
    h.tap('#multi')
    for p in [h, *views]:
        p.wait_for_function("inRound() && phase === 'count'")
    assert h.evaluate("people.filter(p => p.ctrl === 'remote').length") == 3
    assert h.evaluate('people.length') == 5


def test_a_friend_who_drops_out_during_the_tap(solo, pilot):  # noqa: F811
    """A11: the round starts with those left."""
    h = solo('hide')
    b, g = by_code(h, pilot)
    by_code(h, pilot, 'c')
    finish(h, g)
    h.wait_for_function("document.getElementById('multi').textContent.includes('2 odottaa')")
    relay = pilot[1].relay
    original, seats = relay.message, []

    def message(room, me, text):
        if text != '_ping' and (msg := json.loads(text))['t'] == '_share':
            seats.append(msg['ids'])
            if len(seats) == 1:
                gone = msg['ids'][-1]
                del room['members'][gone], room['socks'][gone]
                relay.peers(room)
                room['socks'][me].send(json.dumps(dict(t='_decision', round=msg['round'])))
                return
        original(room, me, text)
    relay.message = message
    h.tap('#multi')
    for p in (h, g):
        p.wait_for_function("inRound() && !AiPelitRooms.watching && phase === 'count'")
    assert len(seats) == 2 and seats[1] == seats[0][:-1]
    assert h.evaluate("people.filter(p => p.ctrl === 'remote').length") == 1


def test_the_start_survives_a_dropped_connection(solo, pilot):  # noqa: F811
    """A12: the seats are agreed, and the player's phone drops before anyone hears of the round."""
    h = solo('hide')
    b, g = by_code(h, pilot)
    finish(h, g)
    h.wait_for_function("document.getElementById('multi').textContent.includes('odottaa')")
    relay = pilot[1].relay
    original, lost = relay.message, []

    def message(room, me, text):
        if text != '_ping' and me == room['host'] and (lost or json.loads(text)['t'] == 'kr'):
            lost.append(1)
            return
        original(room, me, text)
    relay.message = message
    h.evaluate("window.starts = 0; AiPelitRooms.on('start', () => starts++); void 0")
    h.tap('#multi')
    h.wait_for_function("inRound() && phase === 'count'")
    assert lost
    relay.drop(h)
    h.wait_for_function('!AiPelitRooms.connected')
    relay.message = original
    relay.back(h)
    g.wait_for_function("inRound() && !AiPelitRooms.watching && phase === 'count' && player.name === 'Testib'")
    assert h.evaluate("starts === 1 && player.name === 'Testia' && phase === 'count'")
    assert h.evaluate('AiPelitRooms.round') == g.evaluate('AiPelitRooms.round')
