"""A friend follows a local Kameleontti round and plays the next (#905)."""
import pytest

from test_kameleontti_v10_rooms import URL, QUIET, paint
from test_myrskysaari_v12_join import pilot, replay_and_check_presence


@pytest.mark.parametrize('route', ['shelf', 'menu', 'room'])
def test_solo_friend(pilot, route):
    phone, api, errors = pilot
    h = phone('a', URL, True)
    h.evaluate(QUIET)
    blind = route == 'menu'
    h.evaluate("pickRole='etsii'; pickMode='esine'" if blind else "pickRole='piilo'; pickMode='maalaus'")
    h.tap('#go')
    if not blind:
        paint(h, '#123456')
    play = h.evaluate('RM.soloSession')
    b = phone('b', '#/kaverit' if route == 'shelf' else URL, True)
    if route == 'room':
        b.tap('#friends')
    elif route == 'menu':
        b.tap('#ai-pelit-back')
        b.tap('#ai-pelit-kaverit')
    with b.expect_response('**/friends/watch'):
        b.tap({'room':'#aipr-playing button', 'menu':'#aipr-playing button', 'shelf':'.friend-join'}[route])
    assert api.want == play
    with h.expect_request(lambda r: r.url.endswith('/presence') and r.post_data_json.get('room')):
        h.evaluate('AiPelitKaverit.activityChanged()')
    b.evaluate('AiPelitKaverit.refresh()')
    b.frame_locator('iframe').locator('#aipr-watch').wait_for()
    g = b.frames[-1]
    g.wait_for_function('net?.camera && me')
    assert g.evaluate('RM.watching && RM.watchingSolo && RM.me') == 'me'
    assert g.evaluate('world.seed') == h.evaluate('world.seed')
    assert not api.presence['b'*32][3]
    if blind:
        assert g.evaluate('world.ks.length') == 1
        h.evaluate("world.phase='hunt';world.t=60")
        g.wait_for_function("world.ks.length === 5 && world.phase === 'hunt'")
    else:
        g.wait_for_function("me.pal.includes('#123456')")
        paint(h, '#abcdef')
        g.wait_for_function("me.pal.includes('#abcdef')")
    h.evaluate('view.yaw=1.23; view.pitch=.1; me.x=2')
    g.wait_for_function('view.yaw === 1.23 && me.x === 2')
    if not blind:   # the friend sees the zoom and the flight too (#1033)
        h.evaluate("painting = true; setZoom(2, .5, .4)")
        g.wait_for_function("painting && zoom.s === 2 && zoom.y === .4")
        h.evaluate("painting = false; me.ready = true; press('lennä'); fly.x = 3")
        g.wait_for_function("fly?.x === 3")
        h.evaluate("press('takaisin')")
        g.wait_for_function("!fly")
    b.touchscreen.tap(275, 540)
    b.set_viewport_size({'width':740,'height':360})
    assert g.evaluate('net.h === -1 && !net.mine && !net.shots.length')
    if route == 'shelf':
        b.reload()
        b.frame_locator('iframe').locator('#aipr-watch').wait_for()
        g = b.frames[-1]
        g.wait_for_function("net?.camera && me.pal.includes('#abcdef')")
    h.evaluate("world.phase='hunt';world.t=.01")
    h.locator('#again').wait_for()
    assert h.evaluate('RM.soloSession') == play
    replay_and_check_presence(h, b, api)
    g.wait_for_function("mode === 'netplay' && !RM.watching && me && net.h >= 0")
    assert h.evaluate('RM.round') == g.evaluate('RM.round')
    assert h.evaluate('me.id') != g.evaluate('me.id')
    assert not errors


def test_friend_leaves_before_replay(pilot):
    phone, api, errors = pilot
    api.hints = True
    b = phone('b', '#/kaverit', True)
    h = phone('a', URL, True)
    h.evaluate(QUIET)
    h.evaluate("pickRole='piilo'; pickMode='esine'; pickMap='koti'")
    h.tap('#go')
    h.wait_for_function('streams.length === 1')
    b.evaluate('AiPelitKaverit.refresh()')
    with b.expect_response('**/friends/watch'):
        b.tap('.friend-join')
    b.wait_for_function('streams.length === 1')
    with h.expect_request(lambda r: r.url.endswith('/presence') and r.post_data_json.get('room')):
        h.evaluate("streams[0].onmessage({data:'check'})")
    b.evaluate("streams[0].onmessage({data:'check'})")
    b.frame_locator('iframe').locator('#aipr-watch').wait_for()
    g = b.frames[-1]
    g.wait_for_function('net?.camera && me')
    assert h.evaluate("become(world, me, 'tuoli')")
    g.wait_for_function("me.prop === 'tuoli'")
    assert not g.evaluate("Object.keys(localStorage).filter(k => k.startsWith('ai-pelit:kameleontti:'))")
    g.evaluate('RM.leave()')
    h.wait_for_function('RM.members.length === 1')
    h.evaluate("world.phase='hunt';world.t=.01")
    h.tap('#again')
    assert h.evaluate('!net && !RM.inRoom && wins.piilo === 1')
    assert not errors
