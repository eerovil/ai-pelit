"""A solo spectator sees the lit scene and can mine only on confirmed replay."""
import json
import shutil

from conftest import ROOT
from test_myrskysaari_v11_join import pilot  # noqa: F401

URL = 'games/mohkale/v10/'


def open_host(site, pilot):
    shutil.copytree(ROOT / 'games/mohkale', site.games / 'mohkale')
    site.build()
    return pilot[0]('a', URL, True)


def begin(h, level=0):
    h.tap('#new')
    h.locator('#lv-list button').nth(level).tap()
    h.wait_for_function("!!flight")
    h.evaluate('flight.t=flight.T')
    h.wait_for_function("mode==='dive'")
    assert h.evaluate('!!R.soloSession && !R.inRoom')


def finish(h, win=True):
    h.evaluate("""win=>{
        if(win) G.mass=1; else G.day=DAYS;
        dayOver('home'); flight.t=flight.T
    }""", win)
    h.wait_for_selector('#again')
    assert h.evaluate("G.result.won") == win


def test_private_replay(site, pilot):
    h = open_host(site, pilot)
    for level in range(6):
        begin(h, level)
        play = h.evaluate('R.soloSession')
        finish(h, level % 2 == 0)
        h.tap('#again')
        h.wait_for_function("!!flight")
        assert h.evaluate('[G.lvl,G.day,R.soloSession!=="" && R.soloSession!=='+json.dumps(play)+']') == [level, 1, True]
        h.evaluate('flight.t=flight.T')
        h.wait_for_function("mode==='dive'")
        finish(h)
        h.tap('#end-menu')
        assert h.evaluate('!R.soloSession')


def follow(b):
    b.frame_locator('iframe').locator('#scene img').wait_for()
    g = b.frames[-1]
    assert g.evaluate("R.watching && R.watchingSolo && !G && !NET && !frameId")
    return g


def watch(h, pilot, who='b'):
    h.evaluate('R.openSolo(R.soloSession)')
    h.wait_for_function('R.joined')
    return follow(pilot[0](who, URL+'?huone='+h.evaluate('R.code'), True))


def shared(h, g):
    from test_mohkale_v10_rooms import DIG_ORE
    for p in (h, g):
        p.wait_for_function("!R.watching && NET && NET.view==='dive' && G?.dive && !R.paused")
        assert p.evaluate('[G.lvl,G.day,G.money,G.up.tool]') == [0, 1, 0, 0]
    assert h.evaluate('G.seed') == g.evaluate('G.seed')
    for p, other in [(g, h), (h, g)]:
        cells = p.evaluate(DIG_ORE, 3)
        assert len(cells) == 3
        other.wait_for_function('cells=>cells.every(j=>!grid[j])', arg=cells)
    h.evaluate('G.mass=1;hostNight(true)')
    for p in (h, g):
        p.wait_for_selector('#end-menu')
        assert p.evaluate('G.result.won && $("again").hidden')


def test_watch_ship_and_share(site, pilot):
    h = open_host(site, pilot)
    begin(h, 2)
    play = h.evaluate('R.soloSession')
    g = watch(h, pilot)
    assert g.evaluate('R.round') == play
    h.tap('#pause')
    g.wait_for_selector('#detail:has-text("Tauko")')
    h.tap('#continue')
    h.evaluate("dayOver('out')")
    g.wait_for_selector('#detail:has-text("Paluu")')
    h.evaluate('if(flight)flight.t=flight.T')
    g.wait_for_selector('#detail:has-text("Happi loppui")')
    assert h.evaluate('R.soloSession') == play
    h.tap('#report-ok')
    from test_mohkale_v10_rooms import to_hatch
    to_hatch(h)
    g.wait_for_selector('#detail:has-text("Laskeutuja")')
    h.tap('#go')
    h.wait_for_function("mode==='dive'")
    finish(h, False)
    g.wait_for_function('!R.watching')
    g.get_by_text('osui Maahan', exact=False).first.wait_for()
    assert h.is_visible('#together')
    h.tap('#again')
    shared(h, g)


def test_replay_preserves_other_tab(site, pilot, browser):
    shutil.copytree(ROOT / 'games/mohkale', site.games / 'mohkale')
    site.build()
    ctx = browser.new_context(has_touch=True)
    h = ctx.new_page()
    h.goto(site.url + URL)
    begin(h, 4)
    h.evaluate("store('taso', 0)")
    h.reload()
    h.tap('#resume')
    h.wait_for_function("mode==='dive'")
    finish(h)
    h.tap('#again')
    h.wait_for_function('!!flight')
    assert h.evaluate('G.lvl') == 4
    h.evaluate('flight.t=flight.T')
    h.wait_for_function("mode==='dive'")
    finish(h)
    other = h.context.new_page()
    other.goto(site.url + URL)
    begin(other, 2)
    other.tap('#pause')
    saved = other.evaluate('slot()')
    h.tap('#again')
    h.wait_for_selector('#resume')
    assert h.evaluate('slot()') == saved
    ctx.close()


def test_no_capture_without_viewer_and_stalled_picture(site, pilot):
    h = open_host(site, pilot)
    h.evaluate("""window.encodes=0
        const encode=HTMLCanvasElement.prototype.toDataURL;
        HTMLCanvasElement.prototype.toDataURL=function(...args){
          encodes++;return encode.apply(this,args)
        };true""")
    begin(h)
    h.tap('#pause')
    assert h.evaluate('encodes') == 0
    h.evaluate("G.secret='never-public';store('ennatys',12345678)")
    relay = pilot[1].relay
    original = relay.message
    pictures = []

    def message(room, me, text):
        if text != '_ping' and (msg := json.loads(text))['t'] == 'pic':
            assert len(text) <= 64000
            assert 'never-public' not in text and '12345678' not in text
            pictures.append(msg)
        original(room, me, text)

    relay.message = message
    g = watch(h, pilot)
    g.wait_for_selector('#detail:has-text("Tauko")')
    room = relay.rooms[h.evaluate('R.code')]
    ws = next(v for k, v in room['socks'].items() if k != room['host'])
    msg = pictures[-1]
    pic = msg['picture']
    assert set(pic) == {'image', 'meters', 'detail'}
    pose = "[$('scene').firstChild.src,$('meters').textContent,$('detail').textContent]"
    before = g.evaluate(pose)
    fake = dict(msg, n=10000, picture=dict(pic, meters='bad'))
    fake['from'] = room['host']
    for patch in [{'from': 'other'}, {'round': 'old'}, {'n': 0},
                  {'picture': dict(pic, image='data:image/jpeg;base64,AAAA')},
                  {'picture': dict(pic, image=pic['image']+'A'*58000)}]:
        ws.send(json.dumps({**fake, **patch}))
    g.evaluate('()=>new Promise(done=>setTimeout(done,450))')
    assert g.evaluate(pose) == before
    h.tap('#continue')
    g.wait_for_function("!$('detail').textContent")
    h.tap('#pause')
    h.tap('#to-menu')
    assert h.evaluate('!R.soloSession && !R.inRoom')


def test_pending_at_impact(site, pilot):
    h = open_host(site, pilot)
    begin(h)
    b = pilot[0]('b', '#/kaverit', True)
    with b.expect_response('**/friends/watch'):
        b.tap('.friend-join')
    assert pilot[1].want == h.evaluate('R.soloSession')
    finish(h, False)
    b.evaluate('AiPelitKaverit.refresh()')
    b.frame_locator('iframe').get_by_text('pääset mukaan seuraavaan', exact=False).wait_for()
    h.tap('#again')
    shared(h, b.frames[-1])


def test_invited_replay(site, pilot):
    from test_myrskysaari_v11_join import open_invite
    h = open_host(site, pilot)
    begin(h, 3)
    open_invite(h)
    h.locator('#aipr-invList li', has_text='Testic').locator('button').tap()
    h.locator('#aipr-invList', has_text='Kutsuttu').wait_for()
    h.tap('#aipr-invClose')
    code = h.evaluate('R.code')
    finish(h)
    h.tap('#again')
    h.wait_for_function("!!flight && R.joined")
    assert h.evaluate('[R.code,G.lvl]') == [code, 3]
    c = pilot[0]('c', '#/kaverit', True)
    c.locator('[data-invite] button', has_text='Liity').click()
    assert follow(c).evaluate('R.round') == h.evaluate('R.soloSession')


def test_lost_confirmation(site, pilot):
    h = open_host(site, pilot)
    begin(h, 2)
    watch(h, pilot)
    finish(h)
    h.evaluate("""window.requests=0;
      const send = WebSocket.prototype.send;
      WebSocket.prototype.send = function(data) {
        if (data.includes('"_share"')) { requests++; return; }
        return send.call(this, data);
      };
      const later = window.setTimeout;
      window.setTimeout = (fn, ms, ...args) =>
        ms === 8000 ? (window.expire = fn, 12345) : later(fn, ms, ...args);
      $('again').click(); $('again').click();
    """)
    assert h.evaluate('requests===1 && R.sharing')
    h.evaluate('expire()')
    h.wait_for_function("!!flight && !!R.soloSession && !R.inRoom")
    assert h.evaluate('G.lvl') == 2


def test_changed_roster(site, pilot):
    h = open_host(site, pilot)
    begin(h)
    g = watch(h, pilot)
    follow(pilot[0]('c', URL+'?huone='+h.evaluate('R.code'), True))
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
    h.tap('#again')
    shared(h, g)
    assert len(seats) == 2 and seats[1] == seats[0][:-1]


def test_four_seats_and_overflow(site, pilot):
    h = open_host(site, pilot)
    begin(h)
    pilot[1].names.update({k * 32: 'Testi' + k for k in 'de'})
    first = watch(h, pilot)
    for k in 'cde':
        follow(pilot[0](k, URL+'?huone='+h.evaluate('R.code'), True))
    h.wait_for_function('R.members.length===5')
    finish(h)
    h.tap('#again')
    first.wait_for_function("NET && NET.view==='dive'")
    assert h.evaluate('R.players.length') == 4
