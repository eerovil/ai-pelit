"""The nine dispatchers shared by local play and room events (#742)."""
import json

import pytest

from conftest import ROOT

EVENTS = {
    "jalkapallo": ("kickSound(true)", "potku"),
    "lentopallo": ("slap({}, true)", "lyonti"),
    "pesis": ("eventSound('lyonti')", "puu"),
    "pingis": ("hitSound('drive')", "puu"),
    "frisbeegolf": ("sound('suhahdus')", "suhahdus"),
    "minigolf": ("sound('puu')", "puu"),
    "molkky": ("sounds({...heard, hit: heard.hit + 1})", "puu"),
    "tikka": ("sound('thunk')", "puu"),
    "kiekkoammunta": ("sound('lasi', .12, 1.1)", "lasi"),
}
pytestmark = pytest.mark.games(*EVENTS)


@pytest.mark.parametrize("slug", [
    pytest.param(g, marks=pytest.mark.alone) if g in ("pingis", "frisbeegolf", "molkky") else g
    for g in EVENTS
])
def test_sports_audio(site, context, slug):
    site.build(ROOT / "games")
    version = json.loads((ROOT / "games" / slug / "game.json").read_text())["versions"][-1]["n"]
    event, old = EVENTS[slug]
    page = context.new_page()
    page.add_init_script("""{
      const start = AudioBufferSourceNode.prototype.start, connect = AudioNode.prototype.connect;
      window.started = [];
      AudioNode.prototype.connect = function (to, ...args) {
        this.nextNode = to;
        return connect.call(this, to, ...args);
      };
      AudioBufferSourceNode.prototype.start = function (...args) {
        started.push(this);
        return start.apply(this, args);
      };
    }""")
    page.goto(f"{site.url}games/{slug}/v{version}/")
    assert page.evaluate("started.length") == 0
    page.tap("#ai-pelit-back")
    page.wait_for_function("window.track = started.find(n => n.loop && n.buffer.duration > 29)")
    page.wait_for_function("AiPelitTausta.effect()")
    assert page.evaluate(f"performance.getEntriesByName(location.origin+'/lib/tehosteet-4/{slug}.mp3').length") == 1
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
      started.length = 0;
      {event};
      return started.length === 1 && started[0].context === track.context && !started[0].loop;
    }}""")
    page.reload()
    assert not page.evaluate("AiPelitTausta.enabled")
    page.tap("#ai-pelit-back")
    page.wait_for_function("AiPelitTausta.effect()")
    assert not page.evaluate("started.some(n => n.loop)")
    page.tap("#ai-pelit-musiikki")
    page.wait_for_function("started.some(n => n.loop)")
    page.route("**/tehosteet-4/*", lambda route: route.abort())
    page.route("**/kentta.mp3", lambda route: route.abort())
    page.reload()
    page.tap("#ai-pelit-back")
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
      return heardOld;
    }}""") == [old, old]
