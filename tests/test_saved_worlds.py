"""Private solo viewing and explicit handoff of the host's world (#987)."""
import shutil
import json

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


    # Keep the actual canvas JPEG and insert an APP13 segment before its frame.
    # An overlong segment must be rejected before the browser tries decoding it.
    g.evaluate("""() => {
        const decode = Image.prototype.decode;
        window.decoded = [];
        Image.prototype.decode = function() { decoded.push(this.src); return decode.call(this); };
    }""")
    bad, good = h.evaluate(r"""src => {
        const r = AiPelitRooms, bytes = atob(src.slice(23));
        const app13 = 'Photoshop 3.0\0';
        function send(n, length) {
            const header = '\xff\xed' + String.fromCharCode(length >> 8, length & 255) + app13;
            const image = src.slice(0,23) + btoa(bytes.slice(0,2) + header + bytes.slice(2));
            r.send({t:'pic', round:r.streaming, instance:r.instance, n,
                    picture:{image, meters:'APP13', detail:''}});
            return image;
        }
        return [send(10001, 65535), send(10000, app13.length + 2)];
    }""", src)
    g.wait_for_function('src=>'+image+'===src', arg=good, timeout=3000)
    assert g.evaluate('src=>!decoded.includes(src)', bad)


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
    # Opening the rendered world releases all controls carried over from the preview.
    g.wait_for_function('party && G && !rooms.watching && screenNow==="play"', timeout=5000)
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


@pytest.mark.parametrize('mode', ['vapaa', 'selviytyminen'])
def test_existing_island_from_another_code(site, pilot, mode):
    path = build_world(site, 'palikkamaa')
    h = pilot[0]('a', path, True)
    h.wait_for_function('window.V3 && V3.ready')
    h.tap('#goFree' if mode == 'vapaa' else '#goSurvive')
    h.wait_for_function("screenNow==='play'")
    h.evaluate('rooms.openSolo(rooms.soloSession)')
    h.wait_for_function('rooms.joined')
    h.tap('#pause')
    g = follow(pilot[0]('b', path+'?huone='+h.evaluate('rooms.code'), True))
    h.select_option('#sharedMode', mode)
    key = h.evaluate("""()=>{
      const k=KEY+'huone:'+G.mode+':'+(rooms.code==='ABCD'?'EFGH':'ABCD');
      save();
      const island=JSON.parse(localStorage.getItem(KEY+G.mode));
      Object.assign(island,{day:21,mode:G.mode,flow:[],seed:123456});
      localStorage.setItem(k,JSON.stringify(island));
      return k;
    }""")
    h.tap('#goTogether')
    h.locator('#shareWorld button').last.wait_for()
    assert 'tallennetulle' in h.inner_text('#shareWorld')
    private = h.evaluate('localStorage.getItem(KEY+G.mode)')
    h.locator('#shareWorld button').last.tap()
    g.wait_for_function('party && G && G.w.seed===123456')
    assert h.evaluate('G.day') == 21
    h.evaluate('G.day++; save()')
    assert h.evaluate('k=>JSON.parse(localStorage.getItem(k)).day', key) == 22
    assert h.evaluate('localStorage.getItem(KEY+G.mode)') == private
    assert h.evaluate("Object.keys(localStorage).filter(k=>k.startsWith(KEY+'huone:'))") == [key]


@pytest.mark.parametrize('game', GAMES)
def test_second_tab_blocks_confirmation(site, pilot, game):
    h, g = watch(site, pilot, game)
    with h.expect_popup() as popup:
        h.evaluate("window.open(location.pathname, '_blank'); true")
    other = popup.value
    other.wait_for_function("""async () => (await navigator.locks.query()).held
        .filter(l=>l.name.startsWith('ai-pelit:peli:')).length===2""")
    if game == 'palikkamaa':
        h.tap('#pause')
        h.tap('#goTogether')
        note = '#stopNote'
    else:
        lab(h)
        h.tap('text=Jaa tallennettu retki')
        note = '#card p'
    h.wait_for_function("sel=>document.querySelector(sel).textContent.includes('keskeytyi')", arg=note)
    assert h.evaluate('!worldSave.busy && !!AiPelitRooms.soloSession')
    assert g.evaluate('AiPelitRooms.watchingSolo')
    other.close()


def test_bad_newest_expedition_cannot_overwrite_legacy(site, context):
    from test_last_signal_v21 import save_with
    h = context.new_page()
    h.goto(site.url + build_world(site, 'last-signal'))
    h.evaluate("""s=>{localStorage.setItem(KEY+'peli',JSON.stringify(s));
                      localStorage.setItem(SAVE15,'{}')}""", save_with())
    h.reload()
    h.wait_for_function('window.drawn')
    assert not h.is_visible('#jatka')
    h.tap('#uusi')
    h.wait_for_function("document.querySelector('#menuText').textContent.includes('ei voitu avata')")
    assert h.evaluate('!G.s && localStorage.getItem(SAVE15)==="{}"')
    assert h.evaluate("JSON.parse(localStorage.getItem(KEY+'peli'))") == save_with()


def test_interrupted_lab_start(site, pilot):
    relay = pilot[1].relay
    deliver = relay.message
    held, sent = [], []

    def interrupt(room, me, text):
        if me == room["host"] and text.startswith("{"):
            kind = json.loads(text)["t"]
            sent.append(kind)
            if kind == "_start":
                held.append((room, me, text))
                return
        deliver(room, me, text)

    relay.message = interrupt
    h, g = watch(site, pilot, 'last-signal')
    lab(h)
    h.evaluate('G.s.day=9')
    h.tap('text=Jaa tallennettu retki')
    start = h.locator('#shareWorld button').last
    start.wait_for()
    checkpoint = h.evaluate('localStorage.getItem(SAVE15)')
    assert json.loads(checkpoint)['day'] == 9
    h.evaluate('''() => {
        const send = WebSocket.prototype.send;
        WebSocket.prototype.send = function(text) {
            if (text.startsWith('{') && JSON.parse(text).t === '_start') window.startSent = true;
            return send.call(this, text);
        };
    }''')
    start.evaluate('button=>{button.click(); button.click()}')
    h.wait_for_function('window.startSent && document.querySelector("#shareWorld button:last-child").disabled')
    # A returned peers message with the pending start is not a commit.
    assert g.evaluate('!G.s && AiPelitRooms.watching')
    h.tap('#shareWorld button:first-of-type')
    assert len(held) == sent.count('_share') == 1
    assert 'pic' in sent and not {'s', 'sp', 'f'}.intersection(sent)
    assert h.evaluate('!!R.soloSession && !net && !worldSave.busy && G.s.day===9')
    assert h.evaluate('localStorage.getItem(SAVE15)') == checkpoint
