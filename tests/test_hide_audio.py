"""Generated cues, the menu and the original recordings (#747)."""
import json

import pytest

from conftest import ROOT

EVENTS = {
    "kameleontti": ("""{
        pickMap = 'koti'; pickMode = 'esine'; pickRole = 'piilo'; soloRound();
        const p = world.house.props.find(p => KINDS[p[0]].hide);
        me.x = START[0]; me.z = START[1] - 1;
        world.solids = []; world.house.props = [[p[0], me.x, me.z]]; press('muutu');
    }""", "pop"),
    "kirkkis": ("sfx.spot()", "onnistui"),
    "koulupako": ("play(newGame()); jumpPtr = 1; tick(); tick(); jumpPtr = null", "hyppy"),
    "labyrintti": ("""{
        level = 2; play(true);
        game = newGame(2, 2);  // Picking up this key does not also open its gate.
        const m = game.m, c = m.keys[0].c;
        game.x = midOf(c % m.n); game.z = midOf(Math.floor(c / m.n)); tick();
    }""", "onnistui"),
    "koipeliini": ("""runner = startPose(); runner.mode = 'run'; runner.lean = 1.95;
        advance(last + 500); advance(last + 500)""", None),
    "orava": ("sound('crunch')", "rouske"),
    "eukonkanto": ("me = runner('me'); me.x = WET[0] - .01; me.v = 4; move(me, .02, 0)", "loiskis"),
    "puhelinkoppi": ("sound('whoosh')", "suhahdus"),
}
pytestmark = [pytest.mark.games(*EVENTS), pytest.mark.alone]


@pytest.mark.parametrize("slug", EVENTS)
def test_hide_audio(site, context, slug):
    site.build(ROOT / "games")
    version = json.loads((ROOT / "games" / slug / "game.json").read_text())["versions"][-1]["n"]
    event, old = EVENTS[slug]
    page = context.new_page()
    requests = []
    page.on("request", lambda r: requests.append(r.url) if "/lib/tehosteet-8/" in r.url or r.url.endswith("/piilo.mp3") else None)
    page.add_init_script("""{
      const start = AudioBufferSourceNode.prototype.start, connect = AudioNode.prototype.connect;
      window.hideAudioStarts = [];
      AudioNode.prototype.connect = function (to, ...args) {
        this.nextNode = to;
        return connect.call(this, to, ...args);
      };
      AudioBufferSourceNode.prototype.start = function (...args) {
        hideAudioStarts.push(this);
        return start.apply(this, args);
      };
    }""")
    page.goto(f"{site.url}games/{slug}/v{version}/")
    assert page.evaluate("!!window.AiPelitTausta")
    assert not requests and page.evaluate("hideAudioStarts.length") == 0
    page.tap("#ai-pelit-back")
    page.wait_for_function("window.track = hideAudioStarts.find(n => n.loop && n.buffer.duration > 29)")
    page.wait_for_function("AiPelitTausta.effect()")
    assert page.evaluate(f"performance.getEntriesByName(location.origin+'/lib/tehosteet-8/{slug}.mp3').length") == 1
    expected = {"kirkkis": 5, "koipeliini": 3, "kameleontti": 4, "koulupako": 3, "labyrintti": 3, "eukonkanto": 3, "puhelinkoppi": 3}
    assert len(requests) == len(set(requests)) == expected.get(slug, 2)
    page.tap("#ai-pelit-aani-mykista")
    assert page.evaluate("track.nextNode.nextNode.gain.value") == 0
    page.tap("#ai-pelit-aani-mykista")
    assert page.evaluate("track.nextNode.nextNode.gain.value") > 0
    page.tap("#ai-pelit-musiikki")
    assert page.evaluate("track.nextNode.gain.value") == 0
    page.evaluate("""() => {
      window.hidePage = hidden => {
        Object.defineProperty(document, 'hidden', {configurable:true, value:hidden});
        document.dispatchEvent(new Event('visibilitychange'));
      };
      hidePage(true);
    }""")
    page.wait_for_function("track.context.state === 'suspended'")
    page.evaluate("hidePage(false)")
    page.wait_for_function("track.context.state === 'running'")
    assert page.evaluate(f"""() => {{
      hideAudioStarts.length = 0;
      {event};
      const hits = hideAudioStarts.filter(n => !n.loop);
      return hits.length === 1 && hits[0].context === track.context;
    }}""")
    page.reload()
    assert not page.evaluate("AiPelitTausta.enabled")
    page.tap("#ai-pelit-back")
    page.wait_for_function("AiPelitTausta.effect()")
    assert not page.evaluate("hideAudioStarts.some(n => n.loop)")
    page.tap("#ai-pelit-musiikki")
    page.wait_for_function("hideAudioStarts.some(n => n.loop)")
    page.route("**/tehosteet-*/*", lambda route: route.abort())
    page.route("**/piilo.mp3", lambda route: route.abort())
    page.reload()
    page.tap("#ai-pelit-back")
    if old is None:
        for missing in (False, True):
            if missing:
                page.evaluate("delete window.AiPelitTausta")
            assert page.evaluate(f"() => {{ {event}; return runner.mode }}") == "fell"
        return
    page.wait_for_function(f"AiPelitAanet.ready('{old}')")
    assert page.evaluate(f"""() => {{
      const originalPlay = AiPelitAanet.play, heardOld = [];
      AiPelitAanet.play = (name, opts) => {{
        heardOld.push(name);
        return originalPlay(name, opts);
      }};
      {event};
      delete window.AiPelitTausta;
      {event};
      return heardOld;
    }}""") == [old, old]


def test_cue_decode_failure_does_not_block_music_and_retries_on_tap(site, context):
    site.build(ROOT / "games")
    page = context.new_page()
    page.route("**/tehosteet-8/*", lambda route: route.fulfill(body="invalid MP3"))
    page.add_init_script("""{
      const start = AudioBufferSourceNode.prototype.start;
      window.loops = [];
      window.stops = [];
      const stop = AudioBufferSourceNode.prototype.stop;
      AudioBufferSourceNode.prototype.stop = function (...args) {
        if (this.loop) stops.push(this);
        return stop.apply(this, args);
      };
      AudioBufferSourceNode.prototype.start = function (...args) {
        if (this.loop) loops.push(this);
        return start.apply(this, args);
      };
    }""")
    page.goto(site.url + "games/koipeliini/v3/")
    page.tap("#ai-pelit-back")
    page.wait_for_function("loops.length === 1")
    assert not page.evaluate("AiPelitTausta.effect()")
    page.unroute("**/tehosteet-8/*")
    page.tap("#ai-pelit-musiikki")
    page.wait_for_function("AiPelitTausta.effect()")
    assert page.evaluate("loops.length === 1 && stops.length === 1 && stops[0] === loops[0]")
    page.tap("#ai-pelit-musiikki")
    assert page.evaluate("loops.length === 2 && stops.length === 1 && loops[1] !== loops[0]")


def test_movement_mixes():
    for slug in [*EVENTS, "noyhta"]:
        game = ROOT / "games" / slug
        html = next(game.glob("v*/index.html")).read_text()
        assert html.count("/tausta-1/soitin.js") == 1, slug
        assert html.index("Tausta?.select") < html.index("/back.js")
        theme = "7/loikka', 0.65" if slug == "noyhta" else "8/piilo', 1"
        assert f"../musiikki-{theme}]" in html


def test_movement_events(site, context):
    site.build(ROOT / "games")

    def check(slug, action, expected):
        page = context.new_page()
        version = next((ROOT / "games" / slug).glob("v*")).name
        page.goto(f"{site.url}games/{slug}/{version}/")
        assert page.evaluate("""() => {
          const cues = [];
          AiPelitTausta.effect = (name = 'default') => { cues.push(name); return true };
          AiPelitTausta.loop = name => {
            cues.push(name);
            return {stop() { cues.push('stop') }};
          };
        """ + action + " ;return cues}") == expected, slug
        page.close()

    check("koipeliini", """
      runner = startPose(); runner.mode = 'run'; last = 0;
      fingers.set(1, 'red'); advance(200); fingers.clear(); advance(350);
    """, ["shift", "lift", "plant"])
    check("orava", """
      startGo(); toTrunk(0, 10); input.up = true;
      for (let i=0; i<20; i++) move(1/60);
      input.up = false; move(1/60); finish(false, 'test'); showMenu();
    """, ["forest", "climb", "stop"])
    check("kameleontti", """
      soloRound();
      world.shots = [{n:1, by:me.id, hit:world.ks[1].id, o:[0,0,0], p:[1,1,1]}];
      news(); news();
    """, ["found"])
    check("koulupako", """
      play(enter(newGame(), 1));
      const f = P.forks[0];
      game.x = f.x[f.right]; game.z = f.zw + .001; game.vz = -4;
      tick(); tick(); showMenu();
      play(enter(newGame(), 4));
      for (let i=0; i<90; i++) tick();
      showMenu();
    """, ["room", "pipe", "stop", "room", "pursuit", "stop"])
    check("labyrintti", """
      play(true);
      game.fx.push(['locked', {colour:0}], ['open'], ['lever', {time:5}], ['shut']);
      tick(); tick();
    """, ["locked", "open", "lever", "shut"])
    check("eukonkanto", """
      race = {phase:'run'};
      for (const y of [0, 1]) {
        me = Object.assign(runner('me'), {x:LOGS[0]-.01, y, v:5});
        move(me,.02,0);
        if (!y) { me.stum=.01; move(me,.02,0); }
      }
      me.downT=.01; move(me,.02,0); move(me,.02,0);
      me.y=0; me.x=WET[0]+1; step(me,1);
    """, ["scrape", "recover", "clear", "recover", "wet"])
    check("puhelinkoppi", """
      noise = 0;
      for (const wx of [0,5]) {
        newRound(); launch({v0:3, wx});
        for (let i=0; i<180 && state!=='result'; i++) step(1/60);
      }
    """, ["default", "upright", "default", "spin", "inverted"])


@pytest.mark.games("noyhta")
def test_noyhta_keeps_effects_with_music_disabled(site, context):
    site.build(ROOT / "games")
    page = context.new_page()
    page.goto(site.url + "games/noyhta/v5/")
    page.tap("#ai-pelit-back")
    page.tap("#ai-pelit-musiikki")
    page.wait_for_function("SOUNDS.length === 40 && SOUNDS.every(AiPelitAanet.ready)", timeout=8000)
    assert page.evaluate("!AiPelitTausta.enabled && snd('boing')")
