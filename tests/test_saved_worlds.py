"""Private solo viewing and explicit handoff of the host's world (#987)."""
import shutil

import pytest

from conftest import ROOT

GAMES = {'palikkamaa': 5, 'last-signal': 21}
pytestmark = [pytest.mark.games(*GAMES), pytest.mark.alone]


def build_world(site, game):
    shutil.copytree(ROOT / 'games' / game, site.games / game)
    site.build()
    return f'games/{game}/v{GAMES[game]}/'


def begin(page, game):
    if game == 'palikkamaa':
        page.wait_for_function('window.V3 && V3.ready')
        page.tap('#goSurvive')
        page.wait_for_function("screenNow==='play'")
    else:
        page.wait_for_function('window.drawn')
        page.tap('#uusi')
        page.tap("#card button:has-text('Aloita')")


@pytest.mark.parametrize('game', GAMES)
def test_private_start(site, context, game):
    page = context.new_page()
    page.goto(site.url + build_world(site, game))
    begin(page, game)
    assert page.evaluate('!!AiPelitRooms.soloSession && !AiPelitRooms.inRoom')


from test_myrskysaari_v11_join import pilot  # noqa: F401


def follow(b):
    b.frame_locator('iframe').locator('#worldPreview img').wait_for()
    g = b.frames[-1]
    assert g.evaluate('AiPelitRooms.watching && AiPelitRooms.watchingSolo')
    return g


def watch(site, pilot, game, seed_guest=False):
    path = build_world(site, game)
    h = pilot[0]('a', path, True)
    begin(h, game)
    h.evaluate('AiPelitRooms.openSolo(AiPelitRooms.soloSession)')
    h.wait_for_function('AiPelitRooms.joined')
    url = path+'?huone='+h.evaluate('AiPelitRooms.code')
    if not seed_guest:
        return h, follow(pilot[0]('b', url, True))
    b = pilot[0]('b', path, True)
    key = h.evaluate('KEY+G.mode' if game == 'palikkamaa' else 'SAVE15')
    raw = h.evaluate('''k => {
        const s = JSON.parse(localStorage.getItem(k));
        s.day = 37;
        return JSON.stringify(s, null, 1);
    }''', key)
    b.evaluate('([k,s])=>localStorage.setItem(k,s)', [key, raw])
    b.goto(site.url + url)
    guest = follow(b)
    def unchanged():
        assert b.evaluate('k=>localStorage.getItem(k)', key) == raw
    unchanged()

    def exit_guest():
        unchanged()
        with b.expect_navigation():
            guest.evaluate('AiPelitRooms.leave()')
        h.wait_for_function('AiPelitRooms.members.filter(m=>m.on).length===1')
        unchanged()
    return h, guest, exit_guest


@pytest.mark.parametrize('game', GAMES)
def test_watch(site, pilot, game):
    h, g = watch(site, pilot, game)
    assert h.evaluate('AiPelitRooms.soloSession') == g.evaluate('AiPelitRooms.round')
    assert g.evaluate('!party && !G' if game == 'palikkamaa' else '!net && !G.s')
    image = "document.querySelector('#worldPreview img').src"
    src = g.evaluate(image)
    h.evaluate('G.p.yaw+=1' if game == 'palikkamaa' else 'input.x=1')
    g.wait_for_function('old=>'+image+'!==old', arg=src)


@pytest.mark.parametrize('mode', ['vapaa','selviytyminen'])
def test_island(site, pilot, mode):
    h, g, exit_guest = watch(site, pilot, 'palikkamaa', seed_guest=True)
    h.tap('#pause', timeout=3000)
    h.select_option('#sharedMode', mode)
    h.tap('#goTogether')
    start = h.locator('#shareWorld button').last
    start.wait_for(timeout=3000)
    private = h.evaluate('localStorage.getItem(KEY+G.mode)')
    h.tap('#shareWorld button:first-of-type')
    assert h.evaluate("!party && !Object.keys(localStorage).some(k=>k.startsWith(KEY+'huone:'))")
    h.tap('#goTogether')
    start.tap(timeout=3000)
    h.wait_for_function('party?.ready && screenNow==="play"', timeout=5000)
    g.wait_for_function('party && G && !rooms.watching', timeout=5000)
    assert h.evaluate('G.mode') == g.evaluate('G.mode') == mode
    assert h.evaluate('G.w.seed') == g.evaluate('G.w.seed')
    assert h.evaluate("localStorage.getItem(KEY+'selviytyminen')") == private
    g.evaluate('input.my=.7')
    h.wait_for_function('[...party.actors.values()].some(a=>a!==G && a.controls.my)')
    exit_guest()


def lab(h):
    h.evaluate("""() => {
      openHome(); closeCard(); walkTo(4.5,-1.2);
      for(let i=0;i<180;i++) step(1/60);
      drawHud()
    }""")
    h.tap('#pad button:has-text("Laboratorio")', timeout=3000)


def test_expedition(site, pilot):
    h, g, exit_guest = watch(site, pilot, 'last-signal', seed_guest=True)
    lab(h)
    h.evaluate('G.s.day=7; chartSeen[12]=1; G.mapNew=true')
    h.tap('text=Jaa tallennettu retki', timeout=3000)
    h.locator('#shareWorld button').last.tap(timeout=3000)
    h.wait_for_function('net?.host', timeout=4000)
    g.wait_for_function('net && G.s?.day===7 && !R.watching', timeout=4000)
    assert h.evaluate('JSON.parse(localStorage.getItem(SAVE15)).day') == 7
    assert g.evaluate('chartSeen[12]===1')
    g.tap('text=Selvä')
    g.evaluate('walkTo(4.5,-1.2); true')
    h.wait_for_function('Object.values(net.others).some(o=>o.tx>1)')
    exit_guest()


@pytest.mark.parametrize('game', GAMES)
def test_stale_confirmation(site, pilot, game):
    h, g = watch(site, pilot, game)
    if game == 'palikkamaa':
        h.tap('#pause')
        button = '#goTogether'
    else:
        lab(h)
        button = 'text=Jaa tallennettu retki'
    h.tap(button)
    start = h.locator('#shareWorld button').last
    start.wait_for()
    path = f'games/{game}/v{GAMES[game]}/'
    late = pilot[0]('c', path+'?huone='+h.evaluate('AiPelitRooms.code'), True)
    follow(late)
    start.wait_for(state='detached')
    assert h.evaluate('!!AiPelitRooms.soloSession')
    assert g.evaluate('AiPelitRooms.watchingSolo')
    h.tap(button)
    start.wait_for()
    key = 'KEY+G.mode' if game == 'palikkamaa' else 'SAVE15'
    h.evaluate(f"localStorage.setItem({key},'outside')")
    start.wait_for(state='detached')
    h.evaluate('save()')
    assert h.evaluate(f'localStorage.getItem({key})') == 'outside'
    assert g.evaluate('AiPelitRooms.watchingSolo')


def test_cargo_travel_and_quota(site, pilot):
    h, g = watch(site, pilot, 'last-signal')
    lab(h)
    for field in ['G.coast','G.auto','G.carry[0]','G.s.pack.osa','G.s.tuore','crew.to','sub.vx']:
        assert h.evaluate(f"() => {{ const old={field}; {field}=1; const ok=docked(); {field}=old; G.carry=[]; return !ok }}")
    h.evaluate("""G.mapNew=true; chartSeen[12]=1; window.oldWrite=Storage.prototype.setItem;
      Storage.prototype.setItem=function(k,v){if(k===SAVE15) throw Error(); oldWrite.call(this,k,v)}; true""")
    h.tap('text=Jaa tallennettu retki')
    h.wait_for_function("document.querySelector('#card p').textContent.includes('keskeytyi')")
    assert h.evaluate('G.mapNew && !net')
    assert g.evaluate('R.watchingSolo && !G.s')
    assert h.evaluate('Storage.prototype.setItem=oldWrite; save() && !G.mapNew')


def test_ambiguous_island(site, pilot):
    h, g = watch(site, pilot, 'palikkamaa')
    h.tap('#pause')
    h.select_option('#sharedMode','vapaa')
    h.evaluate("""for (const k of ['ABCD','EFGH']) localStorage.setItem(KEY+'huone:vapaa:'+k,'broken')""")
    for k in ['ABCD','EFGH']:
        h.tap('#goTogether')
        h.wait_for_function("document.querySelector('#stopNote').textContent.includes('keskeytyi')")
        assert h.evaluate("!party && G && !worldSave.busy")
        assert g.evaluate('rooms.watchingSolo')
        h.evaluate("""k=>{ $('stopNote').textContent='';localStorage.removeItem(KEY+'huone:vapaa:'+k) }""", k)
