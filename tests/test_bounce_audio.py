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
CONTRASTS = {
    "kaaosrata": ("""
        me = {cd:0};
        for (const gap of [2,.3,.2,2,2,-.1,-.2,.1,2]) obstacleAudio(1,gap,1);
    """, ["passBy", "hit"]),
    "lattia-on-laavaa": ("""
        me = {y:1, jumps:0}; const w = {kids:[me],ph:'play',rt:27,pieces:[{kind:'sofa'}]};
        soundsOf(null); soundsOf(w); me.jumps++; soundsOf(w);
        me.ground=true; me.gpId='p0'; soundsOf(w); me.ground=false; soundsOf(w);
        me.ground=true; me.gpId='f1'; soundsOf(w); w.rt++; soundsOf(w); soundsOf(w);
    """, ["jump", "soft", "raft", "rise"]),
    "pomppukeppi": ("""
        me = {i:0,p:.7,hopN:1}; const w={hares:[me],ph:'play',era:1,tiles:[1,1,1],balls:[]};
        soundsOf(null); soundsOf(w); me.p=.9; soundsOf(w);
        me.hopN++; me.p=0; soundsOf(w); soundsOf(w);
        w.tiles.fill(0); soundsOf(w); soundsOf(w); w.tiles.fill(-1); soundsOf(w);
        w.era++; w.tiles.fill(0); soundsOf(w);
    """, ["compress", "default", "capture"]),
    "pallorata": ("sound('bump'); sound('land');", ["block", "land"]),
    "pomppulento": ("""
        for (curArea=0;curArea<4;curArea++) sound('bump',.6);
        curArea=0; for (const k of ['skip','mud','splash','spring','tramp']) sound(k,.7);
    """, ["grass", "sand", "street", "cloud", "skip", "mud", "splash", "spring", "tramp"]),
    "seittisankari": ("""
        const h={x:0,y:1,z:0,vx:4,vy:-2,vz:3,st:'swing',rope:4,anchor:{x:0,y:4,z:0}};
        webAudio(h,'air'); h.y=-1; webAudio(h,'swing'); h.vy=1; webAudio(h,'swing');
        webAudio(h,'swing'); h.st='pull'; webAudio(h,'swing');
    """, ["anchor", "default", "strain", "arc", "anchor"]),
    "trampoliini": ("""
        stand(0); mat(CONTACT*.6); mat(CONTACT*.1);
        J.y=10; J.rot=-3.2; J.twist=.55; air(.001); air(.001);
    """, ["bed", "flip", "twist"]),
    "vain-ylos": ("""
        for (const k of ['unknown','halot','grilli'])
          footSound({on:WORLD.things.findIndex(o=>o.kind===k)},.3,1);
    """, ["ground", "wood", "hard"]),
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
    assert len(requests) == len(set(requests)) >= 2
    assert page.evaluate("track.nextNode.gain.value") == pytest.approx(0.65)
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
    action, expected = CONTRASTS[slug]
    assert page.evaluate(f"""() => {{
      const saved = AiPelitTausta.effect, events = [];
      AiPelitTausta.effect = name => {{ events.push(name); return true; }};
      {action}
      AiPelitTausta.effect = saved;
      return events;
    }}""") == expected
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


def test_each_game_uses_one_balanced_theme_and_rotates_recordings():
    for slug in EVENTS:
        html = next((ROOT / "games" / slug).glob("v*/index.html")).read_text()
        assert html.count("/tausta-1/soitin.js") == 1, slug
        assert html.index("/tausta-1/soitin.js") < html.index("Tausta?.select(") < html.index("/back.js")
        assert "['../musiikki-7/loikka', 0.65]" in html
        assert any(line.count("['../") >= 2 for line in html.splitlines()), slug
