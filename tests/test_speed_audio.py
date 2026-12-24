"""Speed games share one theme and retain their original fallback cues."""
import pytest
from conftest import ROOT

pytestmark = pytest.mark.games("kaahari", "yoajo", "lentokone", "yliaani", "vuoristorata", "skuutti", "sormiskeitti")


@pytest.mark.alone
@pytest.mark.parametrize("game,clip,old,event", [
    ("kaahari/v9", "kaahari", "nousu", "const r = race, k = me; race = {phase:'run'}; me = {item:'turbo', fin:null, boost:0}; useItem(); race = r; me = k"),
    pytest.param("kaahari/v9", "kaahari", "nousu", """
        const r = race, k = me, pad = T.padsAt[0], pos = at(T, pad.s, pad.lat);
        race = {phase:'run'};
        me = {...newKart(0, 'me'), ...pos, idx:pos.i, s:pad.s};
        drive(me, 1/60, 0, false);
        drive(me, 1/60, 0, false);
        race = r; me = k;
    """, id="boost-pad"),
    pytest.param("kaahari/v9", "kaahari", "nousu", """
        const r = race, k = me;
        race = {phase:'run'};
        me = {...newKart(0, 'me'), ...at(T, 0, 0), v:100, drift:1, dTime:2.2};
        drive(me, 1/60, 0, false);
        race = r; me = k;
    """, id="drift-release"),
    ("yoajo/v24", "yoajo", "kamera", "flashSound()"),
    ("lentokone/v7", "lentokone", "lasku", "const before = p; p = {events:['touch']}; events(); p = before"),
    ("yliaani/v3", "yliaani", "rajahdys", "game.fx.push({t:'boom'}); events()"),
    ("vuoristorata/v14", "vuoristorata", "jarru", "unlockAudio(); game.mode = 'ride'; const car = {...newCar(), brake:true, v:10}; sound(car); sound(car); game.mode = 'menu'"),
    ("skuutti/v7", "skuutti", "lasku", "sound('land')"),
    pytest.param("sormiskeitti/v12", "sormiskeitti", "pop",
                 "st = 'roll'; s = L + 1.4 * R; tap(); reset()", id="normal-ollie"),
    ("sormiskeitti/v12", "sormiskeitti", "pop", "st = 'air'; airF = 0; tap(); reset()"),
])
def test_speed_audio(site, context, game, clip, old, event):
    site.build(ROOT / "games")
    context.add_init_script("""{
      const start = AudioBufferSourceNode.prototype.start;
      window.clips = [];
      const connect = AudioNode.prototype.connect;
      AudioNode.prototype.connect = function (to, ...args) {
        this.output = to;
        return connect.call(this, to, ...args);
      };
      AudioBufferSourceNode.prototype.start = function (...args) {
        clips.push(this);
        return start.apply(this, args);
      };
    }""")
    page = context.new_page()
    errors, requests = [], []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("request", lambda r: requests.append(r.url))
    theme = site.url + "lib/musiikki-5/vauhti.mp3"
    cue = site.url + f"lib/tehosteet-5/{clip}.mp3"
    page.goto(site.url + f"games/{game}/")
    assert page.evaluate("!!window.AiPelitTausta")
    assert theme not in requests and cue not in requests
    page.tap("#ai-pelit-back")
    page.wait_for_function("clips.some(c => c.loop && c.buffer.duration > 29)")
    assert requests.count(theme) == requests.count(cue) == 1
    page.tap("#ai-pelit-musiikki")
    assert page.get_attribute("#ai-pelit-musiikki", "aria-pressed") == "false"
    page.reload()
    requests.clear()
    page.tap("#ai-pelit-back")
    # Capture the cue synchronously before another source starts.
    page.wait_for_function("""() => {
      if (!AiPelitTausta.effect()) return false;
      window.cueBuffer = clips.at(-1).buffer;
      return true;
    }""")
    assert not page.evaluate("AiPelitTausta.enabled")
    assert theme not in requests
    assert page.evaluate("""() => {
        const original = AiPelitAanet.play;
        const names = [];
        AiPelitAanet.play = (name, opts) => { names.push(name); return original(name, opts); };
        clips.length = 0;
        """ + event + """;
        AiPelitAanet.play = original;
        window.fallbacks = names;
        const matches = clips.filter(c => c.buffer === cueBuffer);
        window.cueNode = matches[0];
        return matches.length;
    }""") == 1
    assert old not in page.evaluate("fallbacks")
    if clip == "sormiskeitti":
        assert page.evaluate("fallbacks").count("onnistui") == 1
    page.tap("#ai-pelit-musiikki")
    page.wait_for_function("clips.some(c => c.loop && c.buffer.duration > 29)")
    page.tap("#ai-pelit-aani-mykista")
    assert page.evaluate("""() => {
      const master = cueNode.output.output;
      const music = clips.find(c => c.loop && c.buffer.duration > 29);
      return master === music.output.output && master.gain.value === 0;
    }""")
    page.tap("#ai-pelit-aani-mykista")
    assert page.evaluate("cueNode.output.output.gain.value > 0")
    page.evaluate("""() => {
      window.musicCtx = clips.find(c => c.loop && c.buffer.duration > 29).context;
      Object.defineProperty(document, 'hidden', {value: true, configurable: true});
      document.dispatchEvent(new Event('visibilitychange'));
    }""")
    page.wait_for_function("musicCtx.state === 'suspended'")
    page.evaluate("delete document.hidden; document.dispatchEvent(new Event('visibilitychange'))")
    page.wait_for_function("musicCtx.state === 'running'")
    # A bad theme must not block a healthy cue, or vice versa.
    for failed in (theme, cue):
        page.route(failed, lambda route: route.fulfill(body="invalid MP3"))
        page.reload()
        page.tap("#ai-pelit-back")
        if failed == theme:
            page.wait_for_function("AiPelitTausta.effect()")
            assert not page.evaluate("clips.some(c => c.loop && c.buffer.duration > 29)")
        else:
            page.wait_for_function("clips.some(c => c.loop && c.buffer.duration > 29)")
            assert not page.evaluate("AiPelitTausta.effect()")
        page.unroute(failed)
    for url in (theme, cue):
        page.route(url, lambda route: route.abort())
    for missing_player in (False, True):
        if missing_player:
            page.route(site.url + "lib/musiikki-5/soitin.js", lambda route: route.abort())
        page.reload()
        assert page.evaluate("!!window.AiPelitTausta") is not missing_player
        page.tap("#ai-pelit-back")
        page.wait_for_function("name => AiPelitAanet.ready(name)", arg=old)
        # Decoding can finish before the tap resumes the audio context.
        page.wait_for_function("name => AiPelitAanet.play(name, {vol: 0})", arg=old)
        assert page.evaluate("""name => {
          const play = AiPelitAanet.play;
          let heard = false;
          AiPelitAanet.play = (key, opts) => {
            const ok = play(key, opts);
            if (key === name) heard = ok;
            return ok;
          };
          """ + event + """;
          return heard;
        }""", old)
        assert errors == []
