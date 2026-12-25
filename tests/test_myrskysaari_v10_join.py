"""One solo game, watched from Kaverit and from an invitation (#880)."""
import json
import re
import shutil

import pytest

from conftest import ROOT
from test_kaverit import FriendsApi
from test_myrskysaari_v10 import KEY, TOUCH, open_game
from test_rooms_lib import Relay, close


class Pilot(FriendsApi):
    def __init__(self):
        super().__init__()
        self.names = {k * 32: 'Testi' + k for k in 'abc'}
        self.friends = {frozenset(('a' * 32, k * 32)) for k in 'bc'}
        self.sessions = {}
        self.phases = {}
        self.want = ''

    def answer(self, route):
        req = route.request
        body = json.loads(req.post_data or '{}')
        if req.url.endswith('/watch'):
            if body.get('resolve'):
                return route.fulfill(json={'room': self.presence['a' * 32][3]})
            self.want = '' if body.get('cancel') else body['solo']
            return route.fulfill(json={'ok': True})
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
            f['phase'] = self.phases.get(self.by_pid(f['pid']))
            f['solo'] = self.sessions.get(self.by_pid(f['pid']))
        if self.want and self.sessions.get(me) == self.want:
            s['wanted'] = self.want
        return s


@pytest.fixture
def pilot(site, browser):
    shutil.copytree(ROOT / 'games/myrskysaari', site.games / 'myrskysaari')
    site.build()
    api, relay = Pilot(), Relay()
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
        api.attach(page.context)
        relay.attach(page)
        page.goto(site.url + path)
        return page

    yield phone, api, errors
    for page in pages:
        page.close()
    assert not errors


def test_pending_shelf_join_at_results(pilot):
    phone, api, _ = pilot
    h = phone('a', 'games/myrskysaari/v10/', True)
    h.tap('#go')
    h.locator('#invite').wait_for()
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
    h = phone('a', 'games/myrskysaari/v10/', True)
    h.tap('#go')
    h.tap('#invite')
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
    api.invites.append(dict(id=1, to='c'*32, name='Testia', game='myrskysaari', version=10,
                            room='KISA', **{'from': 'd'*32}))
    c = phone('c', 'games/myrskysaari/v10/')
    c.route('**/invites/1/answer', lambda r: r.fulfill(status=409, json={}))
    c.locator('#aipk button', has_text='Liity').tap()
    c.locator('#aipk p', has_text='Kutsuun liittyminen ei onnistunut.').wait_for(timeout=2000)
    assert c.locator('#aipk button', has_text='Yritä uudelleen').is_visible()


def test_solo_invite_and_shelf(pilot):
    phone, api, errors = pilot
    h = phone('a', 'games/myrskysaari/v10/', True)
    h.tap('#go')
    h.locator('#invite').wait_for()
    h.evaluate('window.original = world; brains.fill(null)')
    h.tap('#invite')
    h.tap('#aipr-invClose')
    assert h.evaluate('world === original && !RM.inRoom')
    b = phone('b', '#/kaverit', True)
    for action in ('.friend-join', '.cancel-watch', '.friend-join'):
        with b.expect_response('**/friends/watch'):
            b.click(action, timeout=6000)
    h.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
    h.wait_for_function('RM.members.length === 1')
    code = h.evaluate('RM.code')
    h.tap('#invite')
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
    h.tap('#invite')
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
        page.tap('#invite')
        page.tap('#aipr-invClose')
        assert page.evaluate("mode==='end' && !RM.inRoom")
        page.tap('#again')
        assert page.evaluate('!net && !RM.inRoom && world.m') == m
        assert page.evaluate('RM.soloSession') != first
        page.evaluate('world.ph="over"; soloEnd(); showEnd()')
        page.tap('#toMenu')
        assert not page.evaluate('RM.soloSession')
    assert not page.errors


def test_failed_room_then_invite_at_results(site, context):
    page = open_game(site, context)
    class RefusingRelay(Relay):
        refuse = True

        def connect(self, ws):
            if self.refuse:
                return close(ws, 4004, "Huone suljettiin")
            super().connect(ws)

    relay = RefusingRelay()
    relay.lead = True
    relay.attach(page)
    page.reload()
    page.tap('#go')
    page.evaluate('window.original = world; brains.fill(null)')
    page.tap('#invite')
    create = page.locator('#aipr-inv button', has_text='Luo huonekoodi')
    create.click()
    page.locator('#aipr-invNone', has_text='Huone suljettiin').wait_for(timeout=8000)
    assert not page.evaluate('RM.inRoom')
    assert page.evaluate('world === original && !net')
    page.tap('#aipr-invClose')
    relay.refuse = False
    page.evaluate('world.ph="over"; soloEnd(); showEnd()')
    page.tap('#invite')
    create.click()
    page.wait_for_function('RM.joined')
    page.tap('#aipr-invClose')
    assert page.evaluate('world === original && mode === "end" && !net')
    page.tap('#again')
    assert page.evaluate('mode === "play" && !RM.inRoom && !net')
    assert not page.errors
