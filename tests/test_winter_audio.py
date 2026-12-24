"""The five winter games share Pilkki's theme and each keeps its own fallback."""
import pytest
from conftest import ROOT

pytestmark = pytest.mark.games("hiihto", "jaalautta", "makihyppy", "pulkkamaki", "curling")


@pytest.mark.alone
@pytest.mark.parametrize("game,clip,old,event", [
    ("hiihto/v18", "suksi", "lumi", "swish()"),
    ("jaalautta/v7", "railo", "jaa", """
        soundsOf(null);
        soundsOf({seals: [], warn: []});
        soundsOf({seals: [], warn: [1]});
        soundsOf(null);
    """),
    ("makihyppy/v15", "hyppyri", "suhahdus", "th = {}; takeOff(); th = null"),
    ("pulkkamaki/v10", "pulkka", "lumi", "onMyEvent('land')"),
    ("curling/v6", "kivi", "puu", "clack()"),
])
def test_winter_audio(site, context, game, clip, old, event):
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
    theme = site.url + "lib/musiikki-1/talvi.mp3"
    cue = site.url + f"lib/tehosteet-2/{clip}.mp3"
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
    # Capture the cue synchronously before another source (e.g. Hiihto wind) starts.
    page.wait_for_function("""() => {
      if (!AiPelitTausta.effect()) return false;
      window.cueBuffer = clips.at(-1).buffer;
      return true;
    }""")
    assert not page.evaluate("AiPelitTausta.enabled")
    assert theme not in requests
    assert page.evaluate("""() => {
        clips.length = 0;
        """ + event + """;
        const matches = clips.filter(c => c.buffer === cueBuffer);
        window.cueNode = matches[0];
        return matches.length;
    }""") == 1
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
    for url in (theme, cue):
        page.route(url, lambda route: route.abort())
    for missing_player in (False, True):
        if missing_player:
            page.route(site.url + "lib/musiikki-1/soitin.js", lambda route: route.abort())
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
