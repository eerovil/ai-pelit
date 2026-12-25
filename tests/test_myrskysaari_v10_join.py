"""One solo game, watched from Kaverit and from an invitation (#880)."""
import json
import re
import shutil

from conftest import ROOT
from test_kaverit import FriendsApi, pid_of
from test_rooms_lib import Relay


class Pilot(FriendsApi):
    def __init__(self):
        super().__init__()
        self.names = {k * 32: 'Testi' + k for k in 'abc'}
        self.friends = {frozenset(('a' * 32, k * 32)) for k in 'bc'}
        self.sessions = {}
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
            self.sessions[body['player']] = body.get('solo')
        super().answer(route)

    def state(self, me):
        s = super().state(me)
        for f in s['friends']:
            f['solo'] = self.sessions.get(self.by_pid(f['pid']))
        if self.want and self.sessions.get(me) == self.want:
            s['wanted'] = self.want
        return s


def test_solo_invite_and_shelf(site, browser):
    shutil.copytree(ROOT / 'games/myrskysaari', site.games / 'myrskysaari')
    site.build()
    api, relay = Pilot(), Relay()
    relay.lead = True
    errors = []

    def phone(k, path='', shell=False):
        page = browser.new_page(viewport={'width': 360, 'height': 740}, has_touch=True, is_mobile=True)
        page.on('pageerror', lambda e: errors.append(e.stack))
        page.add_init_script(f"""Element.prototype.requestFullscreen = undefined; window.__aiPelitHuoneSivu = {json.dumps(shell)};
          localStorage.setItem('ai-pelit:_kaverit:on','true');
          localStorage.setItem('ai-pelit:_pelaaja:nimi','"Testi{k}"');
          localStorage.setItem('ai-pelit:_pelaaja:id','"{k*32}"');""")
        api.attach(page.context)
        relay.attach(page)
        page.goto(site.url + path)
        return page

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
    h.locator('#aipr-invList li', has_text='Testic').locator('button').click()
    h.tap('#aipr-invClose')
    h.wait_for_function("() => !!window.AiPelitKaverit.state")
    assert api.invites[0]['room'] == code
    h.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
    b.evaluate('AiPelitKaverit.refresh()')
    b.wait_for_url(re.compile('/huone/'))
    frame = b.frame_locator('iframe')
    frame.locator('#aipr-watch').wait_for()
    c = phone('c', 'games/myrskysaari/v10/?huone=' + code)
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
    h.evaluate('world.ph="play"; knockOut(world,me,world.rt,8)')
    h.tap('#again', timeout=12000)
    h.wait_for_function("mode === 'netplay' && RM.players.length === 2")
    frame.locator('body.playing').wait_for()
    b.frames[-1].wait_for_function("mode === 'netplay' && !RM.watching && !!me")
    b.frames[-1].evaluate('RM.leave()')
    h.wait_for_function('Array.from(net.recs.values()).some(r => r.drive)')
    assert not errors
    for p in (h, b, c):
        p.close()
