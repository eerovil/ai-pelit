"""A joinable round starts while the friend list is already open (#906)."""
import pytest

from test_kaverit import now_iso
from test_myrskysaari_v13_join import SOLO, pilot
pytestmark = [pytest.mark.alone, pytest.mark.games("myrskysaari", "kameleontti")]
# The versions whose solo rounds friends can watch now, so that a new version needs no change here.
NOW = {slug: int(n) for slug, n in (k.split('/') for k in SOLO)}


def viewer(pilot, route='shelf', game='myrskysaari', version=NOW['myrskysaari']):
    phone, api, _ = pilot
    api.hints = True
    original = api.state

    def state(me):
        s = original(me)
        if me == 'b'*32:
            s['discovery'] = 'd'*32
        return s

    api.state = state
    b = phone('b', '#/kaverit' if route == 'shelf' else f'games/{game}/v{version}/', True)
    if route == 'room':
        b.tap('#friends')
    elif route == 'menu':
        b.tap('#ai-pelit-back')
        b.tap('#ai-pelit-kaverit')
    b.wait_for_function("streams.some(s => s.url.endsWith('d'.repeat(32)))", timeout=2000)
    b.evaluate("window.list = streams.find(s => s.url.endsWith('d'.repeat(32)))")
    api.presence['a'*32] = (game, version, now_iso(), None)
    api.sessions['a'*32] = '1'*32
    api.phases['a'*32] = 'play'
    return b, api, b.locator({'room':'#aipr-playing button', 'menu':'#aipr-playing button',
                              'shelf':'.friend-join'}[route])


@pytest.mark.parametrize('game,version', [(g, NOW[g]) for g in ('kameleontti', 'myrskysaari')])
@pytest.mark.parametrize('route', ['shelf','menu','room'])
def test_discovery(pilot, route, game, version):
    b, api, button = viewer(pilot, route, game, version)
    assert not button.count()
    b.evaluate('list.onopen()')
    button.wait_for(timeout=2000)
    api.phases['a'*32] = 'results'
    b.evaluate('list.onmessage()')
    button.wait_for(state='detached', timeout=2000)
    api.phases['a'*32] = 'play'
    api.sessions['a'*32] = '2'*32
    b.evaluate('list.onmessage()')
    button.wait_for(timeout=2000)
    b.route('**/friends?*', lambda r: r.fulfill(status=503, json={}), times=1)
    b.evaluate('list.onmessage()')
    button.wait_for(state='detached', timeout=2000)
    b.evaluate("window.dispatchEvent(new Event('online'))")
    button.wait_for(timeout=2000)
    if route == 'menu':
        b.tap('#aipr-back')
    elif route == 'shelf':
        b.tap('.back')
    else:
        b.evaluate('AiPelitKaverit.watch(false)')
    b.wait_for_function('list.closed')


def test_discovery_burst_and_identity(pilot):
    b, api, button = viewer(pilot)
    held = []
    b.route('**/friends?*', lambda r: held.append(r))
    with b.expect_request('**/friends?*'):
        b.evaluate('list.onopen(); list.onmessage(); list.onmessage()')
    stale = api.state('b'*32)
    b.evaluate('list.onmessage(); list.onmessage()')
    b.wait_for_timeout(160)
    assert len(held) == 1
    with b.expect_request('**/friends?*'):
        held[0].fulfill(json=stale)
    button.wait_for()
    with b.expect_request('**/friends?*'):
        b.evaluate("""() => {
          const key='ai-pelit:_pelaaja:id';
          localStorage.setItem(key,JSON.stringify('c'.repeat(32)));
          dispatchEvent(new StorageEvent('storage',{key}));
        }""")
    assert b.evaluate('list.closed')
    button.wait_for(state='detached')
    held[2].fulfill(json=api.state('c'*32) | {'friends':[]})
    with b.expect_event('requestfinished', predicate=lambda r: r == held[1].request):
        held[1].fulfill(json=stale)
    b.wait_for_function("AiPelitKaverit.state?.pid === '" + api.state('c'*32)['pid'] + "'")
    assert not button.count()


def test_failed_newer_read_fences_old_offer_and_poll_recovers(pilot):
    b, api, button = viewer(pilot)
    b.evaluate("""() => {
      const original = window.fetch;
      window.fetch = () => new Promise(resolve => {
        window.release = data => resolve(Response.json(data));
        window.fetch = async () => Response.json({});
      });
      window.old = AiPelitKaverit.refresh(true);
      window.restore = () => { window.fetch = original; };
    }""")
    assert b.evaluate('AiPelitKaverit.refresh(true)') is None
    assert b.evaluate('data => { restore(); release(data); return old; }', api.state('b'*32)) is None
    assert not button.count()
    # Hide and restore, then lose the relay without an error callback.
    b.evaluate("dispatchEvent(new Event('pagehide'))")
    assert b.evaluate('list.closed')
    b.evaluate("dispatchEvent(new Event('pageshow'))")
    button.wait_for()
    api.phases['a'*32] = 'away'
    b.clock.install()
    b.evaluate('AiPelitKaverit.watch(true)')
    button.wait_for(state='detached')
    api.phases['a'*32] = 'play'
    b.clock.fast_forward(10001)
    button.wait_for(timeout=2000)
