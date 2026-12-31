"""Taival's own sound (#1112), on an invented game file: its songs and instruments are made up here."""
import functools
import threading
from http.server import ThreadingHTTPServer
from pathlib import Path

import pytest

from conftest import QuietHandler

ROOT = Path(__file__).resolve().parent.parent
GAME = ROOT / "games/taival/v10"
pytestmark = pytest.mark.games("taival")

# A file with one looping 440 Hz instrument, and the six players of the game's memory.
WORLD = """() => {
  const rom = new Uint8Array(0x8000), view = new DataView(rom.buffer), base = 0x8000000;
  const internal = new DataView(new ArrayBuffer(0x8000)), songs = base+0x100;
  let free = 0x2000;
  const headers = {};
  rom.set([0,60,0,0, 0,0x11,0,8, 255,0,255,0],0x1000);             // instrument 0
  view.setUint8(0x1103,0x40);                                      // its sample loops
  view.setUint32(0x1104,64*440*1024,true);
  view.setUint32(0x110c,64,true);
  for (let i = 0; i < 64; i++) view.setInt8(0x1110+i,100*Math.sin(i*Math.PI/32));
  // body(at) gives the commands; at is where the note after the start sits, for a jump back.
  function song(n, body, instruments = base+0x1000) {
    const at = free+16, bytes = [0xbb,75, 0xbd,0, 0xbe,127, ...body(at+6)];
    free += 256;
    view.setUint8(at-16,1);
    view.setUint32(at-12,instruments,true);
    view.setUint32(at-8,base+at,true);
    rom.set(bytes,at);
    view.setUint32(0x100+8*n,base+at-16,true);
    headers[n] = base+at-16;
  }
  const long = [0xff,60,127,0xb0], back = at => [0xb2, at&255, at>>8, 0, 8];
  song(300,at => [...long,...back(at)]);                           // music, repeats
  song(301,at => [0xff,72,127,0xb0,...back(at)]);                  // other music, an octave up
  song(302,at => [0xe7,60,127,0x98, 0xe7,72,127,0x98,...back(at)]);// 24 frames low, 24 high
  song(13,() => [0xe7,67,127,0x98,0xb1]);                          // a hit
  song(27,at => [...long,...back(at)]);                            // an effect that repeats
  song(16,() => [0xe7,67,127,0x98,0xb1]);                          // a faint
  song(20,() => [0xe7,67,127,0x98,0xb1]);                          // an effect of no importance
  song(256,() => [0xff,48,127,0xb0,0xb1]);                         // a short tune, 1.6 s
  song(257,() => [0xb9]);                                          // unreadable commands
  song(258,() => [0xb1],0x1234);                                   // unreadable place
  const places = [0x7300,0x7340,0x7380,0x73d0,0x6f70,0x6fb0], put = (at,v) => internal.setUint32(at,v,true);
  window.game = {
    engine:{ rom:view, internal }, songs, headers, rom,
    set(order, { header, song, clock, stopped, level }) {
      const at = places[order], tracks = 0x4000+order*256;
      put(at+0x2c,0x3000000+tracks);
      if (song) header = headers[song];
      if (header !== undefined) put(at,header);
      if (clock !== undefined) put(at+12,clock);
      if (stopped !== undefined) put(at+4,stopped ? 0x80000000 : 1);
      if (level !== undefined) internal.setUint8(tracks+0x13,level);
    },
    start(order, song) { this.set(order,{ song, clock:1, stopped:false, level:64 }); },
    cry(order) {
      const at = 0x6f00+52*(order-4);
      put(at+4,base+0x1000);
      for (const [offset,value] of [[0,1],[0x12,64],[0x1d,120],[0x28,64],[0x2a,60],[0x2e,140]]) internal.setUint8(at+offset,value);
      this.set(order,{ header:0x3000000+at, clock:1, stopped:false });
    },
  };
  window.phone = () => {
    const sound = new SongEngine(rom,48000), desk = new SoundDesk(sound), sent = [];
    let now = 0;
    const watch = soundWatch(game.engine,songs,order => { sent.push(order); desk.take(order,now); });
    return { sound, desk, sent, watch,
      listen(seconds) {
        const n = Math.round(seconds*48000), left = new Float32Array(n), right = new Float32Array(n);
        for (let i = 0; i < n; i += 128) desk.render(left.subarray(i,i+128),right.subarray(i,i+128));
        now += seconds;
        let ups = 0, power = 0;
        for (let i = 1; i < n; i++) { ups += left[i-1]<0 && left[i]>=0; power += left[i]**2; }
        return { hertz:Math.round(ups/seconds/20)*20, loud:Math.sqrt(power/n) };
      },
    };
  };
}"""


@pytest.fixture
def page(browser):
    page = browser.new_page()
    # A real address: the audio thread's own file does not come through page.route.
    server = ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(QuietHandler, directory=GAME))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    page.goto(f"http://127.0.0.1:{server.server_address[1]}/phone.css")
    for name in ["songs", "sound"]:
        page.add_script_tag(path=GAME / (name + ".js"))
    page.evaluate(WORLD)
    yield page
    page.close()
    server.shutdown()


def test_music_has_its_own_pitch_loop_and_pace(page):
    assert page.evaluate("""() => {
      const p = phone();
      game.start(0,300);
      p.watch(false);
      const pitch = p.listen(1).hertz;
      p.listen(20);
      const repeats = p.listen(1).hertz;
      // The game runs 50 steps for each frame of sound: the notes still change every 0.4 s.
      game.start(0,302);
      const notes = [];
      let clock = 1;
      for (let part = 0; part < 6; part++) {
        for (let i = 0; i < 24*50; i++) { game.set(0,{clock:++clock}); p.watch(true); }
        p.listen(.1);
        notes.push(p.listen(.2).hertz);
        p.listen(24*280896/2**24-.3);
      }
      return [pitch, repeats, notes, p.sent.length];
    }""") == [440, 440, [440, 880] * 3, 2]


def test_watcher_tells_what_the_game_started_and_stopped(page):
    assert page.evaluate("""() => {
      const names = Object.fromEntries(Object.entries(game.headers).map(([n,h]) => [h,+n])), sent = [];
      const watch = soundWatch(game.engine,game.songs,o => sent.push(o)), take = () => {
        watch(false);
        return sent.splice(0).map(o => o.music ? [names[o.music.song] || 0,o.music.gain,o.music.paused] :
          'ended' in o ? 'end '+o.ended : [o.order,names[o.song],o.tune,o.important]);
      };
      const out = [];
      game.start(0,300); game.start(1,20); game.set(2,{song:13,clock:9,stopped:true});
      out.push(take());                                   // a save: its music, not the effect half way
      game.set(0,{clock:2}); game.set(1,{clock:2});
      out.push(take());                                   // nothing new
      game.start(1,20); game.start(2,13);
      out.push(take());                                   // the same effect again, another one
      game.set(1,{clock:0}); out.push(take());
      game.set(1,{clock:1}); out.push(take());            // begun again before it got anywhere
      game.set(1,{stopped:true}); game.set(0,{clock:5,level:32});
      out.push(take());                                   // one ends, the music is turned down
      game.set(0,{stopped:true}); game.start(2,256);
      out.push(take());                                   // a short tune
      game.set(0,{stopped:false}); out.push(take());      // the music goes on, not from the start
      game.set(0,{song:301,clock:0,level:0}); out.push(take());
      game.set(0,{clock:1,level:64}); out.push(take());   // new music, never with the old loudness
      return out;
    }""") == [
        [[300, 1, False]], [], [[1, 20, False, False], [2, 13, False, True]], ["end 1"], [[1, 20, False, False]],
        [[0, .5, False], "end 1"], [[0, .5, True], [2, 256, True, True]], [[0, .5, False]],
        [[0, .5, True]], [[301, 1, False]],
    ]


def test_fast_stretch_keeps_hits_and_skips_the_rest(page):
    assert page.evaluate("""() => {
      const on = (p,order) => p.sound.players[order].tracks.length > 0;
      const p = phone(), out = {};
      p.watch(true);
      game.start(1,13); p.watch(true);
      game.set(1,{stopped:true}); p.watch(true);          // over in the game before a sample was played
      out.hit = p.listen(.1).loud > .001;
      p.listen(.049);
      const first = p.sound.players[1].tracks;
      game.start(1,13); p.watch(true);
      out.at149 = p.sound.players[1].tracks !== first;
      p.listen(.001);
      game.start(1,20); p.watch(true); game.start(1,13); p.watch(true);
      out.at150 = p.sound.players[1].tracks !== first;
      game.start(2,20); p.watch(true);
      out.skipped = on(p,2);
      game.set(2,{song:20,clock:0}); p.watch(false); game.start(2,20); p.watch(false);
      out.normal = on(p,2);
      // One that repeats ends when the game stops it or gives its place to a sound that is skipped.
      out.repeating = [() => game.set(3,{stopped:true}), () => game.start(3,20)].map(end => {
        game.start(3,27); p.watch(true);
        p.listen(5);
        const before = on(p,3);
        end(); p.watch(true);
        p.listen(2);
        return [before,on(p,3)];
      });
      return out;
    }""") == {"hit": True, "at149": False, "at150": True, "skipped": False, "normal": True,
              "repeating": [[True, False], [True, False]]}


def test_faint_is_heard_in_a_fast_stretch(page):
    assert page.evaluate("""() => {
      const p = phone();
      p.watch(true);
      game.start(1,16); p.watch(true);
      return p.listen(.1).loud > .001;
    }""")


def test_music_and_effects_keep_their_quiet_levels(page):
    # The same instrument at full strength: any change of either level shows here (#337, nothing loud).
    music, effect = page.evaluate("""() => [[0,300],[1,13]].map(([order,song]) => {
      const p = phone();
      p.watch(false);
      game.start(order,song); p.watch(false);
      p.listen(.1);
      const { loud } = p.listen(.2);
      game.set(order,{stopped:true});
      return loud;
    })""")
    assert .041 < music < .045
    assert .072 < effect < .079


def test_short_tune_plays_out_and_the_music_waits(page):
    assert page.evaluate("""() => {
      const p = phone();
      game.start(0,300); p.watch(true);
      p.listen(.5);
      game.start(2,256); game.set(0,{stopped:true}); p.watch(true);
      const tune = p.listen(.4).hertz;
      // The game is long past it: an effect in the same place, and other music.
      game.start(2,13); game.start(0,301); p.watch(true);
      const still = p.listen(.4).hertz;
      p.listen(.85);
      const soft = p.listen(.05).loud;
      p.listen(1);
      const after = p.listen(.5);
      // Music the game has stopped does not come back after a tune.
      game.start(2,256); game.set(0,{stopped:true}); p.watch(true);
      p.listen(3);
      return [tune, still, after.hertz, soft < after.loud/2, p.listen(.5).loud < 1e-4];
    }""") == [220, 220, 880, True, True]


def test_fade_follows_the_game(page):
    assert page.evaluate("""() => {
      const p = phone();
      game.start(0,300); p.watch(false);
      const full = p.listen(1).loud;
      game.set(0,{level:32}); p.watch(false);
      p.listen(1);
      const half = p.listen(1).loud/full;
      game.set(0,{level:64}); p.watch(false);
      p.listen(1);
      return [half > .4 && half < .6, Math.abs(p.listen(1).loud/full-1) < .05];
    }""") == [True, True]


def test_unreadable_song_is_silent_alone(page):
    assert page.evaluate("""() => {
      const p = phone();
      game.start(0,300); p.watch(false);
      return [257,258].map(bad => {
        game.start(2,bad); p.watch(false);
        p.listen(1);
        const music = p.listen(.5).hertz;                 // no short tune holds it for ever
        game.start(0,bad); p.watch(false);
        p.listen(1);
        const silent = p.listen(.5).loud < 1e-4;
        game.start(1,13); p.watch(false);
        const others = p.listen(.2).loud > .001;
        game.start(0,300); game.set(1,{stopped:true}); p.watch(false);
        return [music,silent,others];
      });
    }""") == [[440, True, True]] * 2


def test_cry_from_the_games_memory(page):
    assert page.evaluate("""() => {
      const p = phone();
      p.watch(false);
      p.listen(.01);                                      // between two frames of the sound
      game.cry(4); p.watch(true);
      const cry = p.listen(1), again = p.sound.players[4].tracks;
      p.listen(4);
      return [cry.hertz, cry.loud > .001, again.length, p.listen(.5).loud < 1e-4];
    }""") == [440, True, 1, True]


LISTEN = """() => {
  const connect = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function (to) {
    window.context = this.context;
    window.ear = this.context.createAnalyser();
    connect.call(this,ear);
    return connect.call(this,to);
  };
  window.loudest = () => {
    const wave = new Float32Array(ear.fftSize);
    ear.getFloatTimeDomainData(wave);
    return Math.max(...wave);
  };
}"""


def test_sound_starts_without_a_step_and_sleeps_with_the_page(page):
    page.evaluate(LISTEN)
    page.evaluate("game.start(0,300); window.step = startSound(game.engine,game.songs)")
    page.wait_for_function("window.ear && loudest() > .001")
    assert page.evaluate("game.rom.length") == 0x8000
    for hidden, state in [(True, "suspended"), (False, "running")]:
        page.evaluate("""hidden => {
          Object.defineProperty(document,'hidden',{value:hidden,configurable:true});
          document.dispatchEvent(new Event('visibilitychange'));
        }""", hidden)
        page.wait_for_function("state => context.state === state", arg=state)
    page.wait_for_function("loudest() > .001")


def test_older_chrome_accepts_the_processor(page):
    # Chrome 130 looks for process on the class before it takes it.
    assert page.evaluate("""async () => {
      window.AudioWorkletProcessor = class {};
      window.registerProcessor = (name,processor) => window.taken = [name,typeof processor.prototype.process];
      (0,eval)(await (await fetch('songs.js')).text());
      return taken;
    }""") == ['taival', 'function']


def test_sound_sleeps_when_the_page_was_left_while_loading(page):
    page.evaluate(LISTEN)
    page.evaluate("""() => {
      Object.defineProperty(document,'hidden',{value:true,configurable:true});
      game.start(0,300);
      startSound(game.engine,game.songs);
    }""")
    page.wait_for_function("window.ear")
    page.wait_for_timeout(500)
    assert page.evaluate("[context.state, loudest()]") == ["suspended", 0]
    page.evaluate("""() => {
      Object.defineProperty(document,'hidden',{value:false,configurable:true});
      document.dispatchEvent(new Event('visibilitychange'));
    }""")
    page.wait_for_function("loudest() > .001")


@pytest.mark.parametrize("trouble", [
    "delete window.AudioContext",
    "delete window.AudioWorkletNode",
    "AudioWorklet.prototype.addModule = async () => { throw Error('network'); }",
    "game.engine.internal = new DataView(new ArrayBuffer(4))",
])
def test_trouble_leaves_the_game_silent(page, trouble):
    errors = []
    page.on("pageerror", lambda error: errors.append(error))
    page.evaluate("() => { %s }" % trouble)
    assert page.evaluate("""async () => {
      const step = startSound(game.engine,game.songs);
      for (let i = 0; i < 20; i++) { step(false); await new Promise(done => setTimeout(done,20)); }
      return true;
    }""")
    assert errors == []
