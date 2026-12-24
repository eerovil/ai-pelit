"""Generated cues, the menu and the original recordings (#744)."""
import json

import pytest

from conftest import ROOT

EVENTS = {
    "unohdetut": ("game.fx = [['swing', 1, 1]]; happened()", "suhahdus"),
    "myrskysaari": ("""{
        const w = {m:0, rt:0, circles:[{}, {}], ps:[], ph:'count'};
        soundsOf(null); soundsOf(w); w.ph = 'play'; soundsOf(w); soundsOf(w);
    }""", "gongi"),
    "jaan-alla": ("G.pingT = 0; step(1/60)", "kaiku"),
    "last-signal": ("G.pingCd = 0; doPing(); doPing()", "kaiku"),
    "raketti": ("ship = freshFlight(); stick.power = 1; step(); step(); stick.power = 0; step()", None),
    "mohkale": ("lastSound = {}; launchSound()", "nousu"),
    "areena": ("sfx.start()", "gongi"),
}
SETUP = {"jaan-alla": "newGame()", "last-signal": "begin(fresh())"}
pytestmark = pytest.mark.games(*EVENTS)


@pytest.mark.parametrize("slug", [
    pytest.param(g, marks=pytest.mark.alone) if g in ("unohdetut", "myrskysaari", "jaan-alla") else g
    for g in EVENTS
])
def test_adventure_audio(site, context, slug):
    site.build(ROOT / "games")
    version = json.loads((ROOT / "games" / slug / "game.json").read_text())["versions"][-1]["n"]
    event, old = EVENTS[slug]
    page = context.new_page()
    requests = []
    page.on("request", lambda r: requests.append(r.url) if "/lib/tehosteet-6/" in r.url or r.url.endswith("/seikkailu.mp3") else None)
    page.add_init_script("""{
      const start = AudioBufferSourceNode.prototype.start, connect = AudioNode.prototype.connect;
      window.adventureAudioStarts = [];
      AudioNode.prototype.connect = function (to, ...args) {
        this.nextNode = to;
        return connect.call(this, to, ...args);
      };
      AudioBufferSourceNode.prototype.start = function (...args) {
        this.startOffset = args[1] || 0;
        this.startedAt = this.context.currentTime;
        adventureAudioStarts.push(this);
        return start.apply(this, args);
      };
    }""")
    page.goto(f"{site.url}games/{slug}/v{version}/")
    assert not requests and page.evaluate("adventureAudioStarts.length") == 0
    page.tap("#ai-pelit-back")
    page.wait_for_function("window.track = adventureAudioStarts.find(n => n.loop && n.buffer.duration > 23)")
    page.wait_for_function("AiPelitTausta.effect()")
    assert page.evaluate(f"performance.getEntriesByName(location.origin+'/lib/tehosteet-6/{slug}.mp3').length") == 1
    if slug == 'unohdetut':
        page.wait_for_function("track.context.currentTime - track.startedAt > .25")
        page.evaluate("AiPelitTausta.scene('fight','forest')")
        page.evaluate("AiPelitTausta.scene('trail','forest')")
        page.evaluate("window.track = adventureAudioStarts.filter(n => n.buffer === track.buffer).at(-1)")
        assert page.evaluate("track.startOffset") >= .25
        assert sorted(url.split('/')[-1] for url in requests) == [
            'areena.mp3', 'jaan-alla.mp3', 'seikkailu.mp3', 'unohdetut.mp3']
    else:
        expected = {
            'raketti': ['raketti', 'seikkailu'], 'mohkale': ['mohkale'],
            'areena': ['areena', 'unohdetut'], 'myrskysaari': ['myrskysaari'],
            'jaan-alla': ['jaan-alla', 'last-signal', 'seikkailu'],
            'last-signal': ['jaan-alla', 'last-signal', 'mohkale'],
        }
        assert sorted(url.split('/')[-1] for url in requests) == [name + '.mp3' for name in expected[slug]]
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
    page.evaluate(SETUP.get(slug, "void 0"))
    assert page.evaluate(f"""() => {{
      adventureAudioStarts.length = 0;
      {event};
      return adventureAudioStarts.filter(n => n.context === track.context && !n.loop).length === 1;
    }}""")
    page.reload()
    assert not page.evaluate("AiPelitTausta.enabled")
    page.tap("#ai-pelit-back")
    page.wait_for_function("AiPelitTausta.effect()")
    assert not page.evaluate("adventureAudioStarts.some(n => n.loop)")
    page.tap("#ai-pelit-musiikki")
    page.wait_for_function("adventureAudioStarts.some(n => n.loop)")
    page.route("**/tehosteet-*/*", lambda route: route.abort())
    page.route("**/musiikki-*/*.mp3", lambda route: route.abort())
    page.reload()
    page.tap("#ai-pelit-back")
    page.evaluate(SETUP.get(slug, "void 0"))
    if slug == "raketti":
        assert page.evaluate(f"""() => {{
          startSound(); paused = false; {event};
          stick.power = 1; step(); updateSound();
          return sound.gain && ship.thrust > 0 && !AiPelitTausta.effect();
        }}""")
        return
    page.wait_for_function(f"AiPelitAanet.ready('{old}')")
    assert page.evaluate(f"""() => {{
      const play = AiPelitAanet.play, heardOld = [];
      AiPelitAanet.play = (name, opts) => {{
        heardOld.push(name);
        return play(name, opts);
      }};
      {event};
      delete window.AiPelitTausta;
      {event};
      return heardOld.filter(n => n === "{old}");
    }}""") == [old, old]
