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
    check_special_contacts(page, slug)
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


def check_special_contacts(page, slug):
    def sounds(action):
        return page.evaluate("""() => {
          started.length = 0;
          const play = AiPelitAanet.play, random = Math.random, recordings = [];
          AiPelitAanet.play = name => { recordings.push(name); return true; };
          try {
            ACTION
            return [started.filter(n => n.context === track.context).length, recordings];
          } finally {
            AiPelitAanet.play = play;
            Math.random = random;
          }
        }""".replace("ACTION", action))

    if slug == "jalkapallo":
        assert sounds("kickSound(false);") == [1, []]
        assert sounds("""
          owner = {t: 1};
          ball = {x: 0, y: 0};
          players = [{t: 0, x: 0, y: 0, lunge: 1, stun: 0, cd: 0}];
          contest(1 / 60);
          if (owner !== players[0]) throw Error('No tackle');
        """) == [0, ["potku"]]
    elif slug == "lentopallo":
        assert sounds("""
          ball = {x: 0, y: 1, vx: 14, vy: 0};
          Math.random = () => 0;
          hit({x: 0, y: 0, side: 1, hits: 0});
          if (texts.at(-1).s !== 'Karkasi käsistä!') throw Error('No mishit');
        """) == [1, []]
    elif slug == "molkky":
        assert sounds("""
          const group = {...heard, hit: heard.hit + 3, fall: heard.fall + 1};
          sounds(group);
          sounds(group);
        """) == [1, ["puu"]]
    elif slug == "tikka":
        assert sounds("sound('miss');") == [0, ["puu"]]


def test_music_switch_retries_failed_theme(site, context):
    site.build(ROOT / "games")
    page = context.new_page()
    page.add_init_script("""{
      const start = AudioBufferSourceNode.prototype.start;
      window.loops = 0;
      AudioBufferSourceNode.prototype.start = function (...args) {
        start.apply(this, args);
        if (this.loop) loops++;
      };
    }""")
    page.route("**/kentta.mp3", lambda route: route.fulfill(status=503), times=1)
    page.goto(site.url + "games/jalkapallo/v6/")
    with page.expect_response("**/kentta.mp3") as first:
        page.tap("#ai-pelit-back")
    assert first.value.status == 503
    page.wait_for_function("AiPelitTausta.effect()")
    assert page.evaluate("loops") == 0
    page.tap("#ai-pelit-musiikki")
    page.tap("#ai-pelit-musiikki")
    page.wait_for_function("loops === 1", timeout=5000)
    page.tap("#ai-pelit-musiikki")
    page.tap("#ai-pelit-musiikki")
    assert page.evaluate("loops") == 1
