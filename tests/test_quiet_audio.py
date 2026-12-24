"""Generated cues, the menu and the original recordings (#748)."""
import json

import pytest

from conftest import ROOT

EVENTS = {
    "pasianssi": ("deal(123, 3); drawStock()", "valinta"),
    "shakki": ("newSoloGame(); play(legalMoves(current().pos)[0])", "puu"),
    "piano": ("document.getElementById('nofail').click()", None),
    "raksa": ("jobSound('naulaus', 'isku')", "puu"),
    "marjakori": ("motion = null; state = Marjakori.newLevel(1, 7); play(...Marjakori.legalMoves(state)[0])", "valinta"),
    "vauvan-syotto": ("newLevel(); miss()", "litsahdus"),
}
pytestmark = [pytest.mark.games(*EVENTS), pytest.mark.alone]


@pytest.mark.parametrize("slug", EVENTS)
def test_quiet_audio(site, context, slug):
    site.build(ROOT / "games")
    version = json.loads((ROOT / "games" / slug / "game.json").read_text())["versions"][-1]["n"]
    event, old = EVENTS[slug]
    page = context.new_page()
    requests = []
    page.on("request", lambda r: requests.append(r.url) if "/lib/tehosteet-9/" in r.url or r.url.endswith("/rauha.mp3") else None)
    page.add_init_script("""{
      const start = AudioBufferSourceNode.prototype.start, connect = AudioNode.prototype.connect;
      window.quietStarts = [];
      AudioNode.prototype.connect = function (to, ...args) {
        this.nextNode = to;
        return connect.call(this, to, ...args);
      };
      AudioBufferSourceNode.prototype.start = function (...args) {
        quietStarts.push(this);
        return start.apply(this, args);
      };
    }""")
    page.goto(f"{site.url}games/{slug}/v{version}/")
    assert page.evaluate("!!window.AiPelitTausta")
    assert not requests and page.evaluate("quietStarts.length") == 0
    page.tap("#ai-pelit-back")
    page.wait_for_function("window.track = quietStarts.find(n => n.loop && n.buffer.duration > 29)")
    page.wait_for_function("AiPelitTausta.effect()")
    assert page.evaluate(f"performance.getEntriesByName(location.origin+'/lib/tehosteet-9/{slug}.mp3').length") == 1
    expected = {"marjakori": 3, "raksa": 3, "vauvan-syotto": 3, "pasianssi": 3, "shakki": 3}
    assert len(requests) == len(set(requests)) == expected.get(slug, 2)
    if slug == "piano":
        page.evaluate("document.getElementById('go').click()")
        assert page.evaluate("track.nextNode.gain.value") == 0
        page.evaluate("songDone()")
        assert page.evaluate("track.nextNode.gain.value") == 0
        page.evaluate("gameOver()")
        page.wait_for_function("() => (window.track = quietStarts.filter(n => n.loop).at(-1)).nextNode.gain.value > 0")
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
    # Deal, the fan of three and the top card are distinct sounds.
    count = 3 if slug == "pasianssi" else 1
    assert page.evaluate(f"""() => {{
      quietStarts.length = 0;
      {event};
      const cues = quietStarts.filter(n => n.context === track.context);
      return cues.length === {count} && !cues[0].loop;
    }}""")
    page.reload()
    assert not page.evaluate("AiPelitTausta.enabled")
    page.tap("#ai-pelit-back")
    page.wait_for_function("AiPelitTausta.effect()")
    assert not page.evaluate("quietStarts.some(n => n.loop)")
    assert page.evaluate(f"""() => {{
      const ctx = quietStarts.at(-1).context;
      quietStarts.length = 0;
      {event};
      return quietStarts.filter(n => n.context === ctx && !n.loop).length === {count};
    }}""")
    page.tap("#ai-pelit-musiikki")
    page.wait_for_function("quietStarts.some(n => n.loop)")
    page.route("**/tehosteet-*/*", lambda route: route.abort())
    page.route("**/rauha.mp3", lambda route: route.abort())
    page.reload()
    page.tap("#ai-pelit-back")
    if old is None:
        before = page.evaluate("noFail")
        for missing in (False, True):
            if missing:
                page.evaluate("delete window.AiPelitTausta")
            assert page.evaluate(f"() => {{ {event}; return noFail }}") == (before if missing else not before)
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
    page.route("**/tehosteet-9/*", lambda route: route.fulfill(body="invalid MP3"))
    page.add_init_script("""{
      const start = AudioBufferSourceNode.prototype.start;
      window.loops = 0;
      AudioBufferSourceNode.prototype.start = function (...args) {
        if (this.loop) loops++;
        return start.apply(this, args);
      };
    }""")
    page.goto(site.url + "games/pasianssi/v4/")
    page.tap("#ai-pelit-back")
    page.wait_for_function("loops === 1")
    assert not page.evaluate("AiPelitTausta.effect()")
    page.unroute("**/tehosteet-9/*")
    page.tap("#ai-pelit-musiikki")
    page.wait_for_function("AiPelitTausta.effect()")
    page.tap("#ai-pelit-musiikki")
    page.wait_for_function("loops === 2")


def test_piano_first_gesture_starts_song_and_late_music_waits_for_menu(site, context):
    site.build(ROOT / "games")
    page = context.new_page()
    page.add_init_script("""{
      const start = AudioBufferSourceNode.prototype.start;
      window.loops = 0;
      AudioBufferSourceNode.prototype.start = function (...args) {
        if (this.loop) loops++;
        return start.apply(this, args);
      };
      const decode = AudioContext.prototype.decodeAudioData;
      AudioContext.prototype.decodeAudioData = async function (...args) {
        const buf = await decode.apply(this, args);
        if (buf.duration > 29) await new Promise(resolve => window.resumeTheme = resolve);
        return buf;
      };
    }""")
    page.goto(site.url + "games/piano/v13/")
    page.tap("#go")
    page.wait_for_function("!!window.resumeTheme")
    page.evaluate("resumeTheme()")
    page.tap("#ai-pelit-back")
    page.tap("#ai-pelit-musiikki")
    page.tap("#ai-pelit-musiikki")
    page.evaluate("dispatchEvent(new Event('pagehide')); dispatchEvent(new Event('pageshow'))")
    page.wait_for_function("AiPelitTausta.effect()")
    assert page.evaluate("loops") == 0
    page.evaluate("safe = true; songDone()")
    page.wait_for_function("loops === 1")
