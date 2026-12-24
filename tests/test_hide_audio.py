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
    assert len(requests) == (5 if slug == "kirkkis" else 2)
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
      return hideAudioStarts.length === 1 && hideAudioStarts[0].context === track.context && !hideAudioStarts[0].loop;
    }}""")
    page.reload()
    assert not page.evaluate("AiPelitTausta.enabled")
    page.tap("#ai-pelit-back")
    page.wait_for_function("AiPelitTausta.effect()")
    assert not page.evaluate("hideAudioStarts.some(n => n.loop)")
    page.tap("#ai-pelit-musiikki")
    page.wait_for_function("hideAudioStarts.some(n => n.loop)")
    page.route("**/tehosteet-8/*", lambda route: route.abort())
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
      window.loops = 0;
      AudioBufferSourceNode.prototype.start = function (...args) {
        if (this.loop) loops++;
        return start.apply(this, args);
      };
    }""")
    page.goto(site.url + "games/koipeliini/v3/")
    page.tap("#ai-pelit-back")
    page.wait_for_function("loops === 1")
    assert not page.evaluate("AiPelitTausta.effect()")
    page.unroute("**/tehosteet-8/*")
    page.tap("#ai-pelit-musiikki")
    page.wait_for_function("AiPelitTausta.effect()")
    page.tap("#ai-pelit-musiikki")
    assert page.evaluate("loops") == 1
