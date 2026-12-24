"""The first three mixes and the shared player's recovery paths (#797)."""
import pytest
from conftest import ROOT

pytestmark = pytest.mark.games("crossi", "kirkkis", "marjakori")


def opened(site, context, path):
    site.build(ROOT / "games")
    page = context.new_page()
    page.add_init_script("""{
      const start = AudioBufferSourceNode.prototype.start, connect = AudioNode.prototype.connect;
      window.clips = [];
      AudioNode.prototype.connect = function(to, ...rest) {
        this.next = to;
        return connect.call(this, to, ...rest);
      };
      AudioBufferSourceNode.prototype.start = function(...args) {
        clips.push(this);
        return start.apply(this, args);
      };
    }""")
    page.goto(site.url + 'games/' + path + '/')
    assert page.evaluate('!!window.AiPelitTausta && !clips.length')
    return page


def test_crossi_ride(site, context):
    page = opened(site, context, 'crossi/v2')
    page.tap('#ai-pelit-back')
    page.wait_for_function('clips.some(c=>c.loop && c.buffer.duration>29)')
    page.wait_for_function("AiPelitTausta.effect('dirt') && AiPelitTausta.effect('wood')")
    ride = page.evaluate("""() => {
      const names = [], play = AiPelitTausta.effect;
      AiPelitTausta.effect = (name, opts) => {names.push(name); return play(name, opts)};
      const course = COURSES.findIndex(c => c.name === 'Tukkitie');
      function cross(jump) {
        start(course);
        names.length = 0;
        on.kaasu = true;
        if (jump) {
          S.bike = makeBike(10, 2.5);
          for (const part of [S.bike, S.bike.front, S.bike.rear]) part.vx = 12;
        }
        const touched = new Set();
        // The first log spans 12–12.6 m. Stop before the next one.
        for (let i=0; i<1800 && !S.down && S.bike.x<15; i++) {
          stepRun();
          for (const w of [S.bike.front, S.bike.rear]) if (w.wood) touched.add(w);
        }
        return [S.bike.rear.x > 13, touched.size, names.filter(n=>n==='wood').length];
      }
      const roll = cross(false), dirt = names.filter(n=>n==='dirt').length, jump = cross(true);
      names.length = 0;
      const bike = makeBike(0, 0);
      for (const [step, log] of [[1, 4], [7, 4], [8, 13], [60, 13]]) {
        S.steps = step;
        bike.front.wood = log;
        roadSound(bike, {});
      }
      return {roll, dirt, jump, rearmed: names};
    }""")
    assert ride["roll"] == [True, 2, 2]
    assert ride["dirt"] > 1
    assert ride["jump"] == [True, 0, 0]
    assert ride["rearmed"] == ["wood"] * 3


def test_kirkkis_cover(site, context):
    page = opened(site, context, 'kirkkis/v14')
    page.tap('#hide')
    assert page.evaluate('typeof AiPelitTausta.loop === "function"')
    page.wait_for_function("AiPelitTausta.effect('step') && clips.some(c=>c.loop && c.buffer.duration<10)")
    names = page.evaluate("""() => {
      const names = [];
      AiPelitTausta.effect = n => names.push(n);
      player.x=BUSHES[0].x; player.y=BUSHES[0].y; player.moving=5;
      yardSound(.05, null); yardSound(.05, BUSHES[0]);
      show(['save',0]); show(['all',0]);
      return names;
    }""")
    assert names == ["hide", "save", "all"]


def test_berry_chain(site, context):
    page = opened(site, context, 'marjakori/v4')
    assert page.evaluate("""() => {
      const names = [];
      AiPelitTausta.effect = n => names.push(n);
      for(let i=1;i<100;i++){
        state=Marjakori.newLevel(1,i); motion=null;
        play(...Marjakori.legalMoves(state)[0]);
        if(motion.frames.length>1) break;
      }
      names.length=0;
      const t=Date.now;
      try {
        for(let i=0;i<motion.frames.length;i++) {
          Date.now=()=>motion.at+165+260*i;
          draw(); draw();
        }
        return motion.frames.length>1 && names.filter(n=>n==='fall').length===motion.frames.length;
      } finally {Date.now=t}
    }""")


def test_expired_decode_and_stopped_loop(site, context):
    page = opened(site, context, 'kirkkis/v14')
    page.evaluate("""() => {
      const decode = AudioContext.prototype.decodeAudioData, timeout = window.setTimeout;
      window.timers = [];
      window.setTimeout = (fn, ms, ...args) => {
        if (ms === 15000) timers.push(fn);
        return timeout(fn, ms, ...args);
      };
      AudioContext.prototype.decodeAudioData = async function(...args) {
        const buf = await decode.apply(this, args);
        if (buf.duration > 29 && !window.old) {
          window.old = buf;
          await new Promise(resolve => window.finishOld = resolve);
        }
        if (buf.duration > 7 && buf.duration < 10) {
          await new Promise(resolve => window.finishForest = resolve);
        }
        return buf;
      };
      window.music = () => clips.filter(n=>n.loop && n.buffer.duration>29);
      AiPelitTausta.loop('forest');
    }""")
    page.tap('#ai-pelit-back')
    page.wait_for_function('!!window.finishOld && !!window.finishForest')
    page.evaluate("""() => {
      AiPelitTausta.loop('forest').stop();
      finishForest();
      timers.forEach(fn=>fn());
    }""")
    page.tap('#ai-pelit-musiikki')
    page.wait_for_function('performance.getEntriesByName(location.origin+"/lib/musiikki-8/piilo.mp3").length===2')
    assert page.evaluate('clips.every(c=>!c.loop)')
    page.tap('#ai-pelit-musiikki')
    page.wait_for_function('music().length===1')
    page.evaluate('finishOld()')
    page.evaluate("dispatchEvent(new Event('pagehide'))")
    assert page.evaluate('music()[0].next.gain.value===0')
    page.evaluate("""() => {
      localStorage.setItem('ai-pelit:_aani:voimakkuus','50');
      dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}));
    }""")
    page.wait_for_function('music().length===2')
    assert page.evaluate("""clips.filter(n=>n.loop).length === 2 &&
        music().every(c=>c.buffer!==old) && music()[1].next.next.gain.value===.25""")
    page.evaluate("""() => {
      Storage.prototype.setItem=()=>{throw Error('disabled')};
      AiPelitTausta.enabled=false;
      dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}));
    }""")
    assert page.get_attribute('#ai-pelit-musiikki', 'aria-pressed') == 'false'


def test_variants_guest_duplicates_and_master(site, context):
    page = opened(site, context, 'kirkkis/v14')
    page.tap('#hide')
    page.wait_for_function("""() => {
      const a=AiPelitTausta;
      clips.length=0;
      a.effect('step',{family:'a'}); a.effect('step',{family:'b'});
      return clips.length===2 && clips[0].buffer!==clips[1].buffer;
    }""")
    assert page.evaluate("""() => {
      let count=0;
      sfx.spot=()=>count++;
      const m={...roundMsg('ks'), s:20, ev:[['spot',0],['spot',1]]};
      guestState(m); guestState(m); guestState({...m,s:19}); guestState({...m,s:NaN});
      guestState({...m,t:'kr',s:18}); guestState(m);
      guestState({...m,s:21});
      guestState({...m,t:'kfin',s:22}); guestState({...m,s:23});
      return count;
    }""") == 4


def test_mix_and_cached_replay(site, context):
    page = opened(site, context, 'marjakori/v4')
    page.goto(site.url)
    page.wait_for_function("navigator.serviceWorker.controller !== null")
    page.goto(site.url+'games/marjakori/v4/')
    page.tap('#ai-pelit-back')
    page.wait_for_function("clips.some(n=>n.loop) && AiPelitTausta.effect('fall')")
    page.wait_for_function("""async () => !!(await caches.match('/lib/musiikki-9/rauha.mp3')) &&
        !!(await caches.match('/lib/tehosteet-8/kameleontti.mp3')) &&
        !!(await caches.match(location.href))""")
    context.set_offline(True)
    try:
        page.reload()
        page.tap('#ai-pelit-back')
        page.wait_for_function("clips.some(n=>n.loop) && AiPelitTausta.effect('fall')")
        assert page.evaluate("""() => {
          const n=clips.find(n=>n.loop), a=n.buffer.getChannelData(0);
          const rms=Math.sqrt(a.reduce((s,x)=>s+x*x,0)/a.length)*n.next.gain.value*n.next.next.gain.value;
          return Math.abs(20*Math.log10(rms)+36)<.5;
        }""")
    finally:
        context.set_offline(False)


def test_rejected_unlock_then_missing_script(site, context):
    page = opened(site, context, 'crossi/v2')
    page.evaluate("""() => {
      window.realAudio=AudioContext;
      window.AudioContext=class {constructor(){throw Error('locked')}};
      window.dispatchEvent(new Event('pointerdown'));
    }""")
    assert page.evaluate("!AiPelitTausta.effect('dirt')")
    page.evaluate("() => {window.AudioContext=realAudio}")
    page.tap("#ai-pelit-back")
    page.wait_for_function("AiPelitTausta.effect('dirt')")
    page.route("**/tausta-1/soitin.js", lambda route: route.abort())
    page.reload()
    page.tap('#radat button:first-child')
    assert page.evaluate("""() => {
      on.kaasu=true;
      for(let i=0;i<500;i++) stepRun();
      return !window.AiPelitTausta && S.bike.x>0;
    }""")
