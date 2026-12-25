"""Speed games share one theme and retain their original fallback cues."""
import pytest
from conftest import ROOT

pytestmark = pytest.mark.games("kaahari", "yoajo", "lentokone", "yliaani", "vuoristorata", "skuutti", "sormiskeitti")


@pytest.mark.alone
@pytest.mark.parametrize("game,clip,old,event", [
    ("kaahari/v10", "kaahari", "nousu", "const r = race, k = me; race = {phase:'run'}; me = {item:'turbo', fin:null, boost:0}; useItem(); race = r; me = k"),
    pytest.param("kaahari/v10", "kaahari", "nousu", """
        const r = race, k = me, pad = T.padsAt[0], pos = at(T, pad.s, pad.lat);
        race = {phase:'run'};
        me = {...newKart(0, 'me'), ...pos, idx:pos.i, s:pad.s};
        drive(me, 1/60, 0, false);
        drive(me, 1/60, 0, false);
        race = r; me = k;
    """, id="boost-pad"),
    pytest.param("kaahari/v10", "kaahari", "nousu", """
        const r = race, k = me;
        race = {phase:'run'};
        me = {...newKart(0, 'me'), ...at(T, 0, 0), v:100, drift:1, dTime:2.2};
        drive(me, 1/60, 0, false);
        race = r; me = k;
    """, id="drift-release"),
    ("yoajo/v24", "yoajo", "kamera", "flashSound()"),
    ("lentokone/v7", "lentokone", "lasku", "const before = p; p = {events:['touch']}; events(); p = before"),
    ("yliaani/v3", "yliaani", "rajahdys", "game.fx.push({t:'boom'}); events()"),
    ("vuoristorata/v15", "vuoristorata", "jarru", "unlockAudio(); game.mode = 'ride'; const car = {...newCar(), brake:true, v:10}; sound(car); sound(car); game.mode = 'menu'"),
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
    assert page.evaluate("""() => {
        const m = clips.find(c => c.loop && c.buffer.duration > 29);
        const a = m.buffer.getChannelData(0);
        const rms = Math.sqrt(a.reduce((sum, x) => sum + x*x, 0) / a.length);
        return Math.abs(20 * Math.log10(rms * m.output.gain.value * m.output.output.gain.value) + 36) < .5;
    }""")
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
            page.route(site.url + "lib/tausta-1/soitin.js", lambda route: route.abort())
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


@pytest.mark.alone
@pytest.mark.parametrize("game,action,expected", [
    ("kaahari/v10", """
        soloRace(); race.phase = 'run'; me.v = 90; me.lat = 0;
        const rival = race.karts[1];
        rival.lat = 0; rival.prog = T.L + 2; me.prog = T.L - 13; engineSound();
        me.prog = T.L + 3; engineSound(); engineSound();
        me.drift = 1; me.lat = T.hw + 10;
        engineSound(); engineSound();
    """, ["pass", "gravel", "slide"]),
    ("lentokone/v7", """
        const gear = BTNS.find(b => b.id === 'gear');
        p.ground = true; gear.act(); p.ground = false; gear.act(); gear.act();
        p.events.push('touch'); events(); events();
    """, ["gear", "gear", "default"]),
    ("skuutti/v7", "sound('pump', 1); sound('launch'); sound('land')", ["pump", "lip", "default"]),
    ("sormiskeitti/v12", """
        st = 'roll'; tap(); s = L + R * Math.PI / 2 - 1; v = 12; step(); step();
        avy = -20; step();
    """, ["push", "lip", "land"]),
    ("vuoristorata/v15", """
        unlockAudio(); game.mode = 'ride';
        const car = {...newCar(), v:10, s:11}; sound(car);
        car.s = 13; sound(car);
        const bend = game.track.S.find(o => o.kind === 'curve').s;
        car.s = bend - .01; sound(car);
        car.s = bend + .01;
        sound(car); sound(car);
    """, ["joint", "curve"]),
    ("yliaani/v3", """
        const save = G3D.event; G3D.event = () => {};
        game.fx.push({t:'near'}, {t:'smash', o:{k:'lasi'}}); events(); events(); G3D.event = save;
    """, ["near", "debris"]),
    ("yoajo/v24", """
        newLeg(1); P.lat = 4; drive(.01); drive(.01);
        const t = {kind:'auto', v:8, s:P.s-1, lat:1, len:4, wid:1.8};
        meet(t,.01); meet(t,.01);
    """, ["gravel", "pass"]),
])
def test_action_edges(site, context, game, action, expected):
    site.build(ROOT / 'games')
    page = context.new_page()
    page.goto(site.url + 'games/' + game + '/')
    assert page.evaluate("""() => {
        const calls = [];
        AiPelitTausta.effect = (key = 'default') => { calls.push(key); return true; };
        """ + action + """
        return calls;
    }""") == expected


@pytest.mark.alone
def test_yoajo_racer_sounds_only_when_passing_from_behind(site, context):
    site.build(ROOT / 'games')
    page = context.new_page()
    page.goto(site.url + 'games/yoajo/v24/')
    first, gaps, final_gap = page.evaluate("""() => {
        newLeg(3); things = [];
        const car = release({kind:'takaa'}), gaps = [];
        AiPelitTausta.effect = key => {
            if (key === 'pass') gaps.push(car.s - P.s);
            return true;
        };
        move(car, .01); meet(car, .01);
        const first = gaps.length;
        for (let i = 0; i < 600 && car.s < P.s + 20; i++) {
            move(car, .01); meet(car, .01);
        }
        return [first, gaps, car.s - P.s];
    }""")
    assert first == 0
    assert final_gap >= 20
    assert len(gaps) == 1 and abs(gaps[0]) < 6
