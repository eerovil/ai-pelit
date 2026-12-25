"""Athletics audio (#741, #810). Exercise the actual event and its fallback in every game."""

import pytest

from test_hiljaiset_aanet import real  # noqa: F401

IMPACT = "th = {mine:true, mark:-1}; landed()"
EVENTS = {
    "aitajuoksu": (17, "rima", "soloRace(); me.x=HURDLES[0]-.1; me.v=8; move(me,.03,1)"),
    "keihas": (24, "suhahdus", "th={mine:true}; throwNow(-1,8,35)"),
    "korkeushyppy": (20, "ponnistus", "th={mine:true,bar:1.6}; takeOff(1,7)"),
    "kuula": (17, "tomahdys", IMPACT),
    "moukari": (19, "tomahdys", IMPACT),
    "pituushyppy": (24, "hiekka", "th={mine:true,relX:-.1,vrel:10,ang:20,q:1}; landed()"),
    "saappaanheitto": (6, "tomahdys", IMPACT),
    "seivashyppy": (21, "seivas", "th={mine:true}; plantNow(-1,8)"),
    "uimahyppy": (5, "loiskis", "K.solo(); enter({mine:true,drops:[]},{splash:2,halves:1,judges:[5,5,5,5,5]})"),
    "voimistelu": (15, "tomahdys", "newRoutine(); flight={phi0:0,tau0:0}; phi=L=0; land({foot:[0,0]},0)"),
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
      window.loops = []; window.clips = [];
      const connect = AudioNode.prototype.connect;
      AudioNode.prototype.connect = function (target, ...args) {
        this.outputNode = target;
        return connect.call(this, target, ...args);
      };
      AudioBufferSourceNode.prototype.start = function (...args) {
        if (this.loop) loops.push(this); else clips.push(this);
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
    assert page.evaluate("""() => {
      const track = loops[0], data = track.buffer.getChannelData(0);
      const rms = Math.sqrt(data.reduce((s,x) => s+x*x,0)/data.length);
      return Math.abs(20*Math.log10(rms*track.outputNode.gain.value)+36)<.5;
    }""")
    variant = {
        "moukari": "spin", "saappaanheitto": "spin", "kuula": "pivot",
        "voimistelu": "grip", "uimahyppy": "spring",
    }.get(game, "stride")
    page.wait_for_function("""key => {
      clips.length = 0;
      for (const family of ['probeA','probeB']) AiPelitTausta.effect(key, {family, vol:0});
      return clips.length === 2 && clips[0].buffer !== clips[1].buffer;
    }""", arg=variant)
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
      const heard = [], play = AiPelitAanet.play, cue = window.AiPelitTausta?.effect;
      AiPelitAanet.play = (name, opts) => {
        const ok = play(name, opts);
        if (name === '%s' && ok) heard.push('old');
        return ok;
      };
      if (cue) AiPelitTausta.effect = (...args) => {
        const ok = cue(...args);
        if (ok && (!args[0] || args[0] === 'default')) heard.push('new');
        return ok;
      };
      %s;
      return heard;
    }""" % (old, event)

    ready = f"AiPelitAanet.play('{old}', {{vol:0}})"
    page.wait_for_function(ready)
    assert page.evaluate(trigger) == ["new"]
    check_actions(page, game)
    if game == "korkeushyppy":
        check_watched_jump(page)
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
    page.route("**/tausta-1/soitin.js", lambda route: route.abort())
    page.reload()
    page.tap("#ai-pelit-back")
    page.wait_for_function(ready)
    assert page.evaluate(trigger) == ["old"]
    assert errors == []


def check_actions(page, game):
    run = "K.solo(); th.mine=true; th.phase='ready'; "
    actions, expected = {
        "aitajuoksu": ("""
          soloRace(); race.phase='run'; step(me,1); me.v=8;
          me.x=HURDLES[0]-.1; me.y=2; move(me,.03,1);
          me.x=HURDLES[1]-.1; me.y=0; move(me,.03,2);
          move(me,STUMBLE,3); me.x=TRACK-.01; me.v=8; move(me,.02,4); move(me,.02,5);
        """, "stride default recover finish"),
        "keihas": (run + "press(1);startAim(1);throwNow(-1,8,35);landed()", "stride flex default turf"),
        "korkeushyppy": (run + """
          press(1);takeOff(1,7);th.f.fail=true;
          for(let i=0;i<200 && th.phase==='air';i++)step(.01);
        """, "stride default bar mat"),
        "kuula": (run + "press(2);throwNow(2,0,38);landed()", "pivot release default"),
        "moukari": (run + """
          th.phase='spin';th.a=TAU*SWINGS-.001;th.v=20;step(.01);throwNow(0,20);landed();
          // A late position takes the watched hammer back across the same low point.
          th={...th,mine:false,phase:'spin',a:TAU*2.992,v:20,lap:undefined};
          step(.03);
          watchFrom({t:'p',id:th.id,a:[TAU*2.994,20,'spin',th.lv,th.seq]});
          step(.03);
        """, "chain spin release default chain spin"),
        "pituushyppy": (run + "press(1);jumpNow(-.1,10,20);th.q=1;landed()", "stride board default"),
        "saappaanheitto": (run + """
          th.phase='spin';th.turn=TAU;th.lap=0;step(.001);step(.001);throwNow(-1,18,-1);landed()
        """, "rubber spin release default"),
        "seivashyppy": (run + """
          press(1);plantNow(TAKEOFF,8);th.held=true;
          for(let i=0;i<500 && th.phase!=='land';i++)step(.01);
        """, "stride default bend release bar mat"),
        "uimahyppy": ("""
          startBounce(th);
          for (const splash of [0,3]) enter({mine:true,drops:[]},{splash,halves:1,judges:[5,5,5,5,5]});
          th.mine=true; th.phase='ready'; th.d=null; timeOut();
          th.mine=false; th.phase='ready'; watchFrom({t:'entry',seq:th.seq,id:th.id,r:th.res});
        """, "spring default bubbles default bubbles default default"),
        "voimistelu": ("newRoutine();release();grab(0);giant()", "release grip swing"),
    }[game]
    calls = page.evaluate("""() => {
      const calls=[], original=AiPelitTausta.effect;
      AiPelitTausta.effect=(cue='default',opts={})=>{calls.push([cue,opts]);return true};
      try { ACTION; return calls; }
      finally { AiPelitTausta.effect=original; }
    }""".replace("ACTION", actions))
    assert [key for key, _ in calls] == expected.split()
    if game == "uimahyppy":
        assert calls[1][1]["vol"] < calls[3][1]["vol"]
        assert calls[1][1]["rate"] > calls[3][1]["rate"]


def check_watched_jump(page):
    # The jumper's final message can arrive before or after our local simulation lands.
    assert page.evaluate("""() => {
      const calls=[], original=AiPelitTausta.effect;
      AiPelitTausta.effect=(cue,opts)=>{calls.push([cue,opts.vol]);return true};
      try {
        for (const early of [true,false]) {
          th.mine=false; th.phase='ready'; th.bar=3; th.knock=null;
          watchFrom({id:th.id,t:'up',a:[1,7]});
          if (!early) for(let i=0;i<200 && th.phase==='air';i++)step(.01);
          for(let i=0;i<2;i++)watchFrom({id:th.id,t:'done',a:[1,7,null,null]});
          if (th.mark !== 'X') throw Error('Expected missed jump');
        }
        return calls;
      } finally { AiPelitTausta.effect=original; }
    }""") == [["bar", .55], ["mat", .5]] * 2
