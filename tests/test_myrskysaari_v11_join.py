"""One solo game, watched from Kaverit and from an invitation (#880)."""
import json
import re
import shutil

import pytest

from conftest import ROOT
from test_kaverit import FriendsApi
from test_myrskysaari_v11 import KEY, TOUCH, open_game
from test_rooms_lib import Relay, close


class Pilot(FriendsApi):
    def __init__(self):
        super().__init__()
        self.names = {k * 32: 'Testi' + k for k in 'abc'}
        self.friends = {frozenset(('a' * 32, k * 32)) for k in 'bc'}
        self.sessions = {}
        self.phases = {}
        self.want = ''
        self.hints = False

    def answer(self, route):
        req = route.request
        body = json.loads(req.post_data or '{}')
        if req.url.endswith('/watch'):
            if body.get('resolve'):
                return route.fulfill(json={'room': self.presence['a' * 32][3], 'pid':self.state(body['player'])['pid']})
            self.want = '' if body.get('cancel') else body['solo']
            return route.fulfill(json={'ok': True, 'hint': 'b'*32 if self.hints else None})
        if req.url.endswith('/presence'):
            self.phases[body['player']] = body.get('phase')
            self.sessions[body['player']] = body.get('solo')
        if req.url.endswith('/invites'):
            self.instance = body['instance']
        super().answer(route)

    def state(self, me):
        s = super().state(me)
        for invite in s['invites']:
            invite['instance'] = self.instance
        for f in s['friends']:
            if f['game'] in ('kameleontti', 'myyrajahti', 'keihas', 'kuula', 'moukari', 'saappaanheitto',
                              'pituushyppy', 'makihyppy', 'korkeushyppy', 'seivashyppy') and self.sessions.get(self.by_pid(f['pid'])):
                f['ready'], f['room'] = bool(f['room']), None
            f['phase'] = self.phases.get(self.by_pid(f['pid']))
            f['solo'] = self.sessions.get(self.by_pid(f['pid']))
        if self.want and self.sessions.get(me) == self.want:
            s['wanted'] = self.want
        if self.hints and me == 'a'*32:
            s['hint'] = 'a'*32
        return s


@pytest.fixture
def pilot(site, browser):
    shutil.copytree(ROOT / 'games/myyrajahti', site.games / 'myyrajahti')
    shutil.copytree(ROOT / 'games/kameleontti', site.games / 'kameleontti')
    shutil.copytree(ROOT / 'games/myrskysaari', site.games / 'myrskysaari')
    site.build()
    api, relay = Pilot(), Relay()
    api.relay = relay
    relay.lead = True
    errors, pages = [], []

    def phone(k, path='', shell=False):
        page = browser.new_page(viewport={'width': 360, 'height': 740}, has_touch=True, is_mobile=True)
        pages.append(page)
        page.set_default_timeout(9000)
        page.on('pageerror', lambda e: errors.append(e.stack))
        page.add_init_script(f"""Element.prototype.requestFullscreen = undefined; window.__aiPelitHuoneSivu = {json.dumps(shell)};
          localStorage.setItem('ai-pelit:_kaverit:on','true');
          localStorage.setItem('ai-pelit:_pelaaja:nimi','"Testi{k}"');
          localStorage.setItem('ai-pelit:_pelaaja:id','"{k*32}"');""")
        if api.hints:
            page.add_init_script("""window.streams = [];
              window.EventSource = class {
                constructor(url) { this.url=url; streams.push(this) }
                close() { this.closed=true }
              }""")
        api.attach(page.context)
        relay.attach(page)
        page.goto(site.url + path)
        return page

    yield phone, api, errors
    for page in pages:
        page.close()
    assert not errors


def open_invite(page):
    assert not page.is_visible('#invite')
    page.tap('#ai-pelit-back')
    page.tap('#ai-pelit-kaverit')
    page.tap('#invite')


def test_pending_shelf_join_at_results(pilot):
    phone, api, _ = pilot
    h = phone('a', 'games/myrskysaari/v11/', True)
    h.tap('#go')
    h.wait_for_function('!!RM.soloSession')
    b = phone('b', '#/kaverit', True)
    with b.expect_response('**/friends/watch'):
        b.tap('.friend-join')
    b.get_by_text("Tämä voi kestää noin 15 sekuntia.", exact=False).wait_for()
    assert api.want and not h.evaluate('RM.inRoom')
    with h.expect_request(lambda r: r.url.endswith('/presence') and r.post_data_json.get('room'), timeout=4000):
        h.evaluate('world.ph="over"; soloEnd(); showEnd()')
    b.evaluate('AiPelitKaverit.refresh()')
    b.wait_for_url(re.compile('/huone/'))
    h.wait_for_function('RM.members.length === 2')
    b.frame_locator('iframe').get_by_text('pääset mukaan seuraavaan', exact=False).wait_for()
    h.tap('#again')
    b.frames[-1].wait_for_function("mode === 'netplay' && !RM.watching && !!me")


def test_invitation_survives_solo_replay(pilot):
    phone, api, _ = pilot
    h = phone('a', 'games/myrskysaari/v11/', True)
    h.tap('#go')
    open_invite(h)
    h.locator('#aipr-invList li', has_text='Testic').locator('button').tap()
    h.locator('#aipr-invList', has_text='Kutsuttu').wait_for()
    h.tap('#aipr-invClose')
    code = h.evaluate('RM.code')
    h.evaluate('world.ph="over"; soloEnd(); showEnd()')
    h.tap('#again')
    assert h.evaluate('RM.code') == code
    play = h.evaluate('RM.soloSession')
    assert play != api.instance
    c = phone('c', '#/kaverit')
    c.locator('[data-invite] button', has_text='Liity').click()
    c.wait_for_url(re.compile('/games/myrskysaari/'))
    c.wait_for_function('RM.watching && !!me')
    assert c.evaluate('RM.round') == play


def test_failed_invitation_banner(pilot):
    phone, api, _ = pilot
    api.instance = 'e' * 32
    api.invites.append(dict(id=1, to='c'*32, name='Testia', game='myrskysaari', version=11,
                            room='KISA', **{'from': 'd'*32}))
    c = phone('c', 'games/myrskysaari/v11/')
    c.route('**/invites/1/answer', lambda r: r.fulfill(status=409, json={}))
    c.locator('#aipk button', has_text='Liity').tap()
    c.locator('#aipk p', has_text='Kutsuun liittyminen ei onnistunut.').wait_for(timeout=2000)
    assert c.locator('#aipk button', has_text='Yritä uudelleen').is_visible()


def test_solo_invite_and_shelf(pilot):
    phone, api, errors = pilot
    h = phone('a', 'games/myrskysaari/v11/', True)
    h.tap('#go')
    h.wait_for_function('!!RM.soloSession')
    h.evaluate('window.original = world; brains.fill(null)')
    open_invite(h)
    h.tap('#aipr-invClose')
    assert h.evaluate('world === original && !RM.inRoom')
    b = phone('b', '#/kaverit', True)
    for action in ('.friend-join', '.cancel-watch', '.friend-join'):
        with b.expect_response('**/friends/watch'):
            b.click(action, timeout=6000)
    h.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
    h.wait_for_function('RM.members.length === 1')
    code = h.evaluate('RM.code')
    open_invite(h)
    h.locator('#aipr-invList li', has_text='Testic').locator('button').tap()
    h.tap('#aipr-invClose')
    h.wait_for_function("() => !!window.AiPelitKaverit.state")
    assert api.invites[0]['room'] == code
    h.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
    b.evaluate('AiPelitKaverit.refresh()')
    b.wait_for_url(re.compile('/huone/'))
    frame = b.frame_locator('iframe')
    frame.locator('#aipr-watch').wait_for()
    assert api.instance == h.evaluate('RM.soloSession')
    c = phone('c', '#/kaverit')
    c.locator('[data-invite] button', has_text='Liity').click()
    c.wait_for_url(re.compile('/games/myrskysaari/'))
    c.wait_for_function('RM.watching && !!me')
    h.wait_for_function('RM.members.length === 3')
    assert h.evaluate('world === original && !net')
    h.evaluate('me.yaw = 1.21')
    c.wait_for_function('Math.abs(me.yaw - 1.21) < .01')
    c.evaluate("localStorage.setItem('ai-pelit:myrskysaari:voitot', '888')")
    assert c.evaluate("localStorage.getItem('ai-pelit:myrskysaari:voitot')") is None
    c.reload()
    c.wait_for_function("window.AiPelitRooms && AiPelitRooms.watching && !!me")
    c.evaluate('RM.leave()')
    h.wait_for_function('RM.members.length === 2')
    h.set_viewport_size({'width':740,'height':360})
    assert h.evaluate('world === original && !net')
    h.evaluate('me.ko=3; world.ph="play"; knockOut(world,me,world.rt,8)')
    h.locator('#again').wait_for(timeout=12000)
    assert h.evaluate(f"localStorage.getItem('{KEY}paras-pudotukset')") == '3'
    h.tap('#again')
    h.wait_for_function("mode === 'netplay' && RM.players.length === 2")
    frame.locator('body.playing').wait_for()
    b.frames[-1].wait_for_function("mode === 'netplay' && !RM.watching && !!me")
    guest = b.frames[-1]
    guest.evaluate(TOUCH, ['pointerdown', 1, 45, 205])
    assert guest.evaluate('!!stick')
    guest.evaluate("localStorage.setItem('ai-pelit:myrskysaari:voitot', '888')")
    assert guest.evaluate("localStorage.getItem('ai-pelit:myrskysaari:voitot')") == '888'
    guest.evaluate('RM.leave()')
    h.wait_for_function('Array.from(net.recs.values()).some(r => r.drive)')
    open_invite(h)
    h.locator('#aipr-invList li', has_text='Testib').locator('button').tap()
    h.tap('#aipr-invClose')
    assert api.invites[0]['room'] == code
    h.evaluate('world.ph="over"; hostEnd(); showEnd()')
    h.tap('#again')
    assert h.evaluate('mode === "play" && !net && !RM.inRoom')
    assert not errors


def test_offline_start_invite_and_replay_all_modes(site, context):
    page = open_game(site, context)
    context.set_offline(True)
    for m in range(4):
        page.tap(f'#modes [data-m="{m}"]')
        page.tap('#go')
        page.wait_for_function("mode === 'play' && !RM.inRoom && !net")
        assert page.evaluate('world.m') == m
        first = page.evaluate('RM.soloSession')
        page.evaluate('world.ph="over"; soloEnd(); showEnd()')
        open_invite(page)
        page.tap('#aipr-invClose')
        assert page.evaluate("mode==='end' && !RM.inRoom")
        page.tap('#again')
        assert page.evaluate('!net && !RM.inRoom && world.m') == m
        assert page.evaluate('RM.soloSession') != first
        page.evaluate('world.ph="over"; soloEnd(); showEnd()')
        page.tap('#toMenu')
        assert not page.evaluate('RM.soloSession')
    assert not page.errors


@pytest.mark.parametrize("send", [False, True])
def test_failed_room_then_invite_at_results(site, context, send):
    page = open_game(site, context)
    class RefusingRelay(Relay):
        refuse = True

        def connect(self, ws):
            if self.refuse:
                return close(ws, 4004, "Huone suljettiin")
            super().connect(ws)

    api = Pilot()
    api.attach(context)
    page.evaluate("""() => {
      localStorage.setItem('ai-pelit:_kaverit:on','true');
      localStorage.setItem('ai-pelit:_pelaaja:nimi','"Testia"');
      localStorage.setItem('ai-pelit:_pelaaja:id', JSON.stringify('a'.repeat(32)));
    }""")
    relay = RefusingRelay()
    relay.lead = True
    relay.attach(page)
    page.reload()
    page.tap('#go')
    page.evaluate('window.original = world; brains.fill(null)')
    open_invite(page)
    create = page.locator('#aipr-inv button', has_text='Luo huonekoodi')
    create.click()
    page.locator('#aipr-invNone', has_text='Huone suljettiin').wait_for(timeout=8000)
    assert not page.evaluate('RM.inRoom')
    assert page.evaluate('world === original && !net')
    page.tap('#aipr-invClose')
    relay.refuse = False
    page.evaluate('world.ph="over"; soloEnd(); showEnd()')
    open_invite(page)
    create.click()
    page.wait_for_function('RM.joined')
    code = page.evaluate('RM.code')
    if send:
        friend = page.locator('#aipr-invList li', has_text='Testic')
        friend.locator('button').tap()
        friend.get_by_text('Kutsuttu', exact=False).wait_for()
        assert api.invites[0]['room'] == page.evaluate('RM.code')
    page.tap('#aipr-invClose')
    assert page.evaluate('world === original && mode === "end" && !net')
    page.tap('#again')
    assert page.evaluate('mode === "play" && !net')
    if send:
        assert page.evaluate('RM.code') == code
    else:
        assert not page.evaluate('RM.inRoom')
    assert not page.errors


def open_with_controls(b, width):
    b.evaluate(TOUCH, ['pointerdown', 5, 50, 210])
    b.evaluate(TOUCH, ['pointerdown', 6, width * 0.65, 180])
    b.evaluate("() => {let j=jumpBtn(); c.dispatchEvent(new PointerEvent('pointerdown',{pointerId:7,clientX:j.x,clientY:j.y}))}")
    assert b.evaluate('!!stick && !!look && jumpPtr === 7')
    b.tap('#ai-pelit-back')
    assert b.evaluate('!stick && !look && jumpPtr === null')


def replay_and_check_presence(h, b, api):
    code = h.evaluate('RM.code')
    assert code and not api.presence['b'*32][3]

    def shared(response):
        if not response.url.endswith('/presence'):
            return False
        body = response.request.post_data_json
        return body.get('room') == code and not body.get('solo')

    with h.expect_response(shared, timeout=5000), b.expect_response(shared, timeout=5000):
        h.tap('#again')
    for phone in 'ab':
        assert api.presence[phone*32][3] == code
        assert not api.sessions[phone*32]


def test_join_from_play(pilot):
    phone, api, _ = pilot
    h = phone('a', 'games/myrskysaari/v11/', True)
    h.tap('#go')
    h.evaluate('brains.fill(null)')
    b = phone('b', 'games/myrskysaari/v11/', True)
    b.tap('#go')
    b.evaluate('window.original = world; brains.fill(null)')
    assert not b.is_visible('#invite')
    open_with_controls(b, 360)
    b.tap('#ai-pelit-kaverit')
    b.locator('#playingFriends', has_text='Testia').wait_for()
    assert 'Testic' not in b.inner_text('#playingFriends')
    b.set_viewport_size(dict(width=740, height=360))
    assert b.evaluate('''async () => {
      const button = document.querySelector('#playingFriends button');
      await AiPelitKaverit.refresh();
      return button.isConnected;
    }''')
    b.once('dialog', lambda d: d.dismiss())
    b.tap('#playingFriends button')
    assert not api.want
    b.once('dialog', lambda d: d.accept())
    with b.expect_response('**/friends/watch'):
        b.tap('#playingFriends button')
    assert api.want
    assert b.inner_text('#friendStatus') == 'Yhdistetään peliin…'
    with b.expect_response('**/friends/watch'):
        b.tap('#closeFriends')
    assert not api.want
    open_invite(h)
    with h.expect_request(lambda r: r.url.endswith('/presence') and r.post_data_json.get('room')):
        h.get_by_text('Luo huonekoodi').tap()
    h.tap('#aipr-invClose')
    assert b.evaluate('AiPelitKaverit.refresh().then(s => s.friends[0].room)') == h.evaluate('RM.code')
    assert b.evaluate('world === original && !RM.inRoom')
    b.tap('#ai-pelit-back')
    b.tap('#ai-pelit-kaverit')
    b.once('dialog', lambda d: d.accept())
    with b.expect_response('**/friends/watch'):
        b.tap('#playingFriends button')
    b.wait_for_url(re.compile('/huone/'))
    b.frame_locator('iframe').locator('#aipr-watch').wait_for()
    watcher = b.frames[-1]
    watcher.tap('#ai-pelit-back')
    watcher.tap('#ai-pelit-kaverit')
    assert not watcher.is_visible('#invite')
    watcher.tap('#closeFriends')
    h.evaluate('world.ph="over"; soloEnd(); showEnd()')
    replay_and_check_presence(h, b, api)
    b.frames[-1].wait_for_function("mode === 'netplay' && !RM.watching && !!me")


def test_menu_existing_room_and_dismissal(pilot):
    phone, api, _ = pilot
    path = 'games/myrskysaari/v11/'
    h = phone('a', path)
    h.tap('#friends')
    h.tap('#aipr-create')
    h.wait_for_function('RM.joined')
    h.evaluate('AiPelitKaverit.activityChanged()')
    h.wait_for_function("AiPelitKaverit.state?.friends.length === 2")
    b = phone('b', path, True)
    b.set_viewport_size(dict(width=740, height=360))
    b.tap('#go')
    b.evaluate('window.original = world; brains.fill(null)')
    open_with_controls(b, 740)
    b.touchscreen.tap(610, 190)
    assert b.evaluate('!stick && !look && jumpPtr === null && world === original')
    assert not b.is_visible('#ai-pelit-valikko')
    b.tap('#ai-pelit-back')
    b.tap('#ai-pelit-kaverit')
    b.locator('#playingFriends button').wait_for()
    b.route('**/friends?*', lambda r: r.fulfill(status=503, json={}))
    b.once('dialog', lambda d: d.accept())
    b.tap('#playingFriends button')
    b.locator('#friendStatus', has_text='Peliin ei pääse').wait_for()
    assert b.evaluate('!RM.inRoom && world === original')
    b.unroute('**/friends?*')
    b.tap('#closeFriends')
    b.tap('#ai-pelit-back')
    b.tap('#ai-pelit-kaverit')
    b.once('dialog', lambda d: d.accept())
    b.tap('#playingFriends button')
    b.wait_for_url(re.compile('/huone/'))
    h.wait_for_function('RM.members.length === 2')
    h.tap('#aipr-start')
    guest = b.frames[-1]
    guest.wait_for_function("mode === 'netplay' && !!me")
    guest.tap('#ai-pelit-back')
    guest.tap('#ai-pelit-kaverit')
    guest.locator('#playingFriends', has_text='Testia').wait_for()
    assert guest.locator('#playingFriends button').count() == 0
    assert guest.is_visible('#invite')


def test_late_menu_read_during_join(pilot):
    phone, api, _ = pilot
    path = 'games/myrskysaari/v11/'
    h = phone('a', path, True)
    h.tap('#go')
    h.evaluate('brains.fill(null)')
    b = phone('b', path, True)
    b.tap('#go')
    b.tap('#ai-pelit-back')
    b.tap('#ai-pelit-kaverit')
    b.locator('#playingFriends button').wait_for()
    # Hold a menu read until the tap and its fresh check have succeeded.
    held = []
    b.route('**/friends?*', lambda r: held.append(r), times=1)
    with b.expect_request('**/friends?*'):
        b.evaluate('AiPelitKaverit.watch(true)')
    b.once('dialog', lambda d: d.accept())
    with b.expect_response('**/friends/watch'):
        b.tap('#playingFriends button')
    with b.expect_event('requestfinished', predicate=lambda r: r == held[0].request):
        held[0].fulfill(json=api.state('b' * 32))
    b.evaluate('AiPelitKaverit.refresh()')
    assert b.inner_text('#friendStatus') == 'Yhdistetään peliin…'
    assert api.want


@pytest.mark.games('myrskysaari', 'kameleontti')
@pytest.mark.parametrize('path', ['games/myrskysaari/v11/', 'games/kameleontti/v6/'])
def test_join_solo_from_room_screen(pilot, path):
    phone, api, _ = pilot
    h = phone('a', 'games/myrskysaari/v11/', True)
    h.tap('#go')
    h.evaluate('brains.fill(null)')
    b = phone('b', path, True)
    b.tap('#friends')
    b.fill('#aipr-codeIn', 'AB')
    row = b.locator('#aipr-playing li')
    row.wait_for()
    assert 'Testia' in row.inner_text() and 'Myrskysaari' in row.inner_text()
    assert b.locator('#aipr-playing').bounding_box()['y'] < b.locator('#aipr-open').bounding_box()['y']
    assert b.evaluate("""async () => {
      const button = document.querySelector('#aipr-playing button');
      await AiPelitKaverit.refresh();
      return button.isConnected;
    }""")
    b.set_viewport_size(dict(width=740, height=360))
    assert row.locator('button').evaluate('''button => {
      const range = document.createRange();
      range.selectNodeContents(button);
      return range.getClientRects().length === 1;
    }''')
    with b.expect_response('**/friends/watch'):
        row.get_by_text('Liity').tap()
    with b.expect_response('**/friends/watch'):
        b.get_by_role('button', name='Peruuta', exact=True).tap()
    assert not api.want
    open_invite(h)
    with h.expect_request(lambda r: r.url.endswith('/presence') and r.post_data_json.get('room')):
        h.get_by_text('Luo huonekoodi').tap()
    h.tap('#aipr-invClose')
    b.evaluate('AiPelitKaverit.refresh()')
    assert b.input_value('#aipr-codeIn') == 'AB' and not b.evaluate('RM.inRoom')
    row.get_by_text('Liity').tap()
    b.wait_for_url(re.compile('/huone/'))
    b.frame_locator('iframe').locator('#aipr-watch').wait_for()
    h.evaluate('world.ph="over"; soloEnd(); showEnd()')
    h.tap('#again')
    b.frames[-1].wait_for_function("mode === 'netplay' && !RM.watching && !!me")


@pytest.mark.games('myrskysaari', 'kameleontti')
@pytest.mark.parametrize('path', ['games/myrskysaari/v11/', 'games/kameleontti/v6/'])
def test_room_screen_friend_availability_and_recheck(pilot, path):
    from test_kaverit import now_iso
    phone, api, _ = pilot
    b = phone('a', path, True)
    b.tap('#friends')
    b.locator('#aipr-open').wait_for()
    assert not b.is_visible('#aipr-playing')
    _, slug, v, _ = path.split('/')
    version = int(v[1:])
    api.presence['c'*32] = ('myrskysaari', 11, now_iso(100), 'KISA')
    api.presence['b'*32] = (slug, version, now_iso(), None)
    b.evaluate('AiPelitKaverit.refresh()')
    row = b.locator('#aipr-playing li')
    row.wait_for()
    assert 'Testib' in row.inner_text() and row.locator('button').count() == 0
    h = phone('b', path)
    h.tap('#friends')
    h.tap('#aipr-create')
    h.wait_for_function('RM.joined')
    with h.expect_response('**/presence'):
        h.evaluate('AiPelitKaverit.activityChanged()')
    b.evaluate('AiPelitKaverit.refresh()')
    join = row.get_by_text('Liity')
    join.wait_for()
    b.route('**/friends?*', lambda r: r.fulfill(status=503, json={}), times=1)
    join.tap()
    b.locator('#aipr-err', has_text='Yritä uudelleen').wait_for()
    assert b.is_visible('#aipr-create') and not b.evaluate('RM.inRoom')
    join.wait_for(state='detached')
    b.evaluate('AiPelitKaverit.refresh()')
    join.wait_for()
    api.presence['b'*32] = (slug, version, now_iso(), None)
    join.tap()
    join.wait_for(state='detached')
    assert b.is_visible('#aipr-codeIn')
    b.context.set_offline(True)
    b.locator('#aipr-playing').wait_for(state='hidden')
    assert b.is_visible('#aipr-create')
    b.context.set_offline(False)
    with h.expect_response('**/presence'):
        h.evaluate('AiPelitKaverit.activityChanged()')
    b.evaluate('AiPelitKaverit.refresh()')
    join.tap()
    b.wait_for_url(re.compile('/huone/'))
    h.wait_for_function('RM.members.length === 2')


@pytest.mark.parametrize('menu', [False, True, 'room'])
def test_join_hints(pilot, menu):
    import time
    phone, api, _ = pilot
    api.hints = True
    game = 'games/myrskysaari/v11/'
    h = phone('a', game, True)
    h.tap('#go')
    h.evaluate('brains.fill(null)')
    h.wait_for_function('streams.length === 1', timeout=2000)
    assert h.evaluate('streams[0].url') == h.evaluate('location.origin') + '/api/join/' + 'a'*32
    b = phone('b', game if menu else '#/kaverit', True)
    if menu == 'room':
        b.tap('#friends')
    elif menu:
        b.tap('#go')
        b.tap('#ai-pelit-back')
        b.tap('#ai-pelit-kaverit')
        b.once('dialog', lambda d: d.accept())
    button = b.locator('#aipr-playing button' if menu == 'room' else
                       '#playingFriends button' if menu else '.friend-join')
    button.wait_for()
    start = time.monotonic()
    with b.expect_response('**/friends/watch'):
        button.tap()
    b.wait_for_function('streams.length === 1')
    assert b.evaluate('streams[0].url') == b.evaluate('location.origin') + '/api/join/' + 'b'*32
    with h.expect_request(lambda r: r.url.endswith('/presence') and r.post_data_json.get('room'), timeout=3000):
        h.evaluate("streams[0].onmessage({data:'check'})")
    h.wait_for_function('streams[0].closed')
    b.evaluate("streams[0].onopen()" if menu else "streams[0].onmessage({data:'check'})")
    b.frame_locator('iframe').locator('#aipr-watch').wait_for(timeout=3000)
    print('Tap to watcher (mock network)', menu, time.monotonic() - start)
