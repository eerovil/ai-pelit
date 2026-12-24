"""Generated cues, the menu and the original recordings (#746)."""
import json

import pytest

from conftest import ROOT

EVENTS = {
    "kaaosrata": ("jumpSound()", "hyppy"),
    "lattia-on-laavaa": ("""{
        me = {out:false}; const w = {kids:[me]};
        soundsOf(null); soundsOf(w); me.out = true; soundsOf(w); soundsOf(w);
    }""", "kupla"),
    "pomppukeppi": ("""{
        me = {hopN:0}; const w = {hares:[me, {hopN:0}], ph:'play', balls:[]};
        soundsOf(null); soundsOf(w); w.hares[1].hopN++; soundsOf(w);
        me.hopN++; soundsOf(w); soundsOf(w);
    }""", "jousi"),
    "pomppulento": ("sound('fire', 1)", "rajahdys"),
    "seittisankari": ("swingSound()", "suhahdus"),
    "trampoliini": ("sound('boing', 9)", "boing"),
    "vain-ylos": ("jumpSound()", "hyppy"),
    "pallorata": ("sound('star')", "valinta"),
}
pytestmark = pytest.mark.games(*EVENTS)


@pytest.mark.parametrize("slug", [
    pytest.param(g, marks=pytest.mark.alone) if g not in ("pomppulento", "trampoliini") else g
    for g in EVENTS
])
def test_bounce_audio(site, context, slug):
    site.build(ROOT / "games")
    version = json.loads((ROOT / "games" / slug / "game.json").read_text())["versions"][-1]["n"]
    event, old = EVENTS[slug]
    page = context.new_page()
    requests = []
    page.on("request", lambda r: requests.append(r.url) if "/lib/tehosteet-7/" in r.url or r.url.endswith("/loikka.mp3") else None)
    page.add_init_script("""{
      const start = AudioBufferSourceNode.prototype.start, connect = AudioNode.prototype.connect;
      window.bounceAudioStarts = [];
      AudioNode.prototype.connect = function (to, ...args) {
        this.nextNode = to;
        return connect.call(this, to, ...args);
      };
      AudioBufferSourceNode.prototype.start = function (...args) {
        bounceAudioStarts.push(this);
        return start.apply(this, args);
      };
    }""")
    page.goto(f"{site.url}games/{slug}/v{version}/")
    assert not requests and page.evaluate("bounceAudioStarts.length") == 0
    page.tap("#ai-pelit-back")
    page.wait_for_function("window.track = bounceAudioStarts.find(n => n.loop && n.buffer.duration > 29)")
    page.wait_for_function("AiPelitTausta.effect()")
    assert page.evaluate(f"performance.getEntriesByName(location.origin+'/lib/tehosteet-7/{slug}.mp3').length") == 1
    assert len(requests) == 2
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
      bounceAudioStarts.length = 0;
      {event};
      return bounceAudioStarts.length === 1 && bounceAudioStarts[0].context === track.context && !bounceAudioStarts[0].loop;
    }}""")
    if slug == "lattia-on-laavaa":
        for order in ["[me, other]", "[other, me]"]:
            assert page.evaluate("""() => {
              bounceAudioStarts.length = 0;
              const other = {out:false}; me = {out:false};
              const w = {kids:ORDER}; soundsOf(null); soundsOf(w);
              me.out = other.out = true; soundsOf(w);
              return bounceAudioStarts.map(n => n.nextNode.gain.value).sort();
            }""".replace("ORDER", order)) == pytest.approx([.26, .65])
    page.reload()
    assert not page.evaluate("AiPelitTausta.enabled")
    page.tap("#ai-pelit-back")
    page.wait_for_function("AiPelitTausta.effect()")
    assert not page.evaluate("bounceAudioStarts.some(n => n.loop)")
    page.tap("#ai-pelit-musiikki")
    page.wait_for_function("bounceAudioStarts.some(n => n.loop)")
    page.route("**/tehosteet-7/*", lambda route: route.abort())
    page.route("**/loikka.mp3", lambda route: route.abort())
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
