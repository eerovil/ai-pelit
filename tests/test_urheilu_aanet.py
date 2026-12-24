"""Athletics audio (#741). Exercise the actual event and its fallback in every game."""

import pytest

from test_hiljaiset_aanet import real  # noqa: F401

IMPACT = "th = {mine:true, mark:-1}; landed()"
EVENTS = {
    "aitajuoksu": (14, "rima", "soloRace(); me.x=HURDLES[0]-.1; me.v=8; move(me,.03,1)"),
    "keihas": (21, "suhahdus", "th={mine:true}; throwNow(-1,8,35)"),
    "korkeushyppy": (18, "ponnistus", "th={mine:true,bar:1.6}; takeOff(1,7)"),
    "kuula": (15, "tomahdys", IMPACT),
    "moukari": (17, "tomahdys", IMPACT),
    "pituushyppy": (21, "hiekka", "th={mine:true,relX:-.1,vrel:10,ang:20,q:1}; landed()"),
    "saappaanheitto": (4, "tomahdys", IMPACT),
    "seivashyppy": (19, "seivas", "th={mine:true}; plantNow(-1,8)"),
    "uimahyppy": (2, "loiskis", "K.solo(); enter({mine:true,drops:[]},{splash:2,halves:1,judges:[5,5,5,5,5]})"),
    "voimistelu": (14, "tomahdys", "newRoutine(); flight={phi0:0,tau0:0}; phi=L=0; land({foot:[0,0]},0)"),
}


@pytest.mark.games(*EVENTS)
@pytest.mark.parametrize("game", EVENTS)
def test_athletics_audio(real, context, game):
    version, old, event = EVENTS[game]
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.add_init_script("""{
      const start = AudioBufferSourceNode.prototype.start;
      window.loops = [];
      const connect = AudioNode.prototype.connect;
      AudioNode.prototype.connect = function (target, ...args) {
        this.outputNode = target;
        return connect.call(this, target, ...args);
      };
      AudioBufferSourceNode.prototype.start = function (...args) {
        if (this.loop) loops.push(this);
        return start.apply(this, args);
      };
      window.hidePage = hidden => {
        Object.defineProperty(document, 'hidden', {configurable:true, value:hidden});
        document.dispatchEvent(new Event('visibilitychange'));
      };
    }""")
    page.goto(f"{real.url}games/{game}/v{version}/")
    assert page.evaluate("!!window.AiPelitTausta && !loops.length")
    page.tap("#ai-pelit-back")
    page.wait_for_function("loops.length && AiPelitTausta.effect()")
    assert page.evaluate("loops.length === 1 && Math.abs(loops[0].buffer.duration-30)<.1")
    assert page.evaluate(f"performance.getEntriesByType('resource').some(r=>r.name.endsWith('/tehosteet-3/{game}.mp3'))")
    page.tap("#ai-pelit-aani-mykista")
    assert page.evaluate("loops[0].outputNode.outputNode.gain.value") == 0
    page.tap("#ai-pelit-aani-mykista")
    assert page.evaluate("loops[0].outputNode.outputNode.gain.value") == 1
    page.evaluate("hidePage(true)")
    page.wait_for_function("loops[0].context.state === 'suspended'")
    page.evaluate("hidePage(false)")
    page.wait_for_function("loops[0].context.state === 'running'")
    page.tap("#ai-pelit-musiikki")
    assert page.get_attribute("#ai-pelit-musiikki", "aria-pressed") == "false"
    assert page.evaluate("loops[0].outputNode.gain.value") == 0
    if game not in ("aitajuoksu", "voimistelu", "uimahyppy"):
        event = f"const previous = th; {event}; th = previous"
    trigger = """() => {
      const heard = [], play = AiPelitAanet.play, cue = AiPelitTausta.effect;
      AiPelitAanet.play = (name, opts) => {
        const ok = play(name, opts);
        if (name === '%s' && ok) heard.push('old');
        return ok;
      };
      AiPelitTausta.effect = (...args) => {
        const ok = cue(...args);
        if (ok) heard.push('new');
        return ok;
      };
      %s;
      return heard;
    }""" % (old, event)

    ready = f"AiPelitAanet.play('{old}', {{vol:0}})"
    page.wait_for_function(ready)
    assert page.evaluate(trigger) == ["new"]
    page.reload()
    assert not page.evaluate("AiPelitTausta.enabled")
    page.tap("#ai-pelit-back")
    page.wait_for_function("AiPelitTausta.effect()")
    assert page.evaluate("loops.length") == 0
    page.tap("#ai-pelit-musiikki")
    page.wait_for_function("loops.length === 1")
    page.route("**/lib/*-3/*.mp3", lambda route: route.abort())
    page.reload()
    page.tap("#ai-pelit-back")
    page.wait_for_function(ready)
    assert page.evaluate(trigger) == ["old"]
    assert page.evaluate("loops.length") == 0
    assert errors == []
