'use strict';
// Plays songs from the player's own file. Runs in an AudioWorklet, so its clock is the speaker's and not the game's.
class SongEngine {
  static CLOCKS = [...Array(25).keys(), 28,30,32,36,40,42,44,48,52,54,56,60,64,66,68,72,76,78,80,84,88,90,92,96];
  static NOISE = [...Array(14).keys()].flatMap(i => [7,6,5,4].map(n => (13-i)*16+n)).concat([3,2,1,0]);
  static DELTA = [0,1,4,9,16,25,36,49,-64,-49,-36,-25,-16,-9,-4,-1];
  static VOLUME_REGISTER = [0,0,1,1,1,1,2,2,2,2,3,3,3,3,4,4]; // wave voice loudness, in quarters
  static PITCH = [-2004,-1891,-1785,-1685,-1591,-1501,-1417,-1337,-1262,-1192,-1125,-1062];
  static DUTY = [1/8, 1/4, 1/2, 3/4];
  static FRAME = 16777216/280896;

  constructor(rom, rate) {
    this.rom = rom;
    this.view = new DataView(rom.buffer, rom.byteOffset, rom.byteLength);
    this.rate = rate;
    // The game's own six: music, three for effects, two for cries.
    this.players = Array.from({ length:6 }, (_, order) => ({ order, tracks:[], paused:false, gain:1, target:1, level:order ? .35 : .2 }));
    this.pcm = Array.from({ length:5 }, () => ({ on:false }));
    this.cgb = Array.from({ length:4 }, (_, i) => ({ on:false, cgb:i+1, phase:0, lfsr:0x7fff }));
    this.left = rate/SongEngine.FRAME;
    this.untilFrame = 0;
    this.c15 = 0;
    this.reverb = 0;
    this.echo = new Float32Array(Math.round(this.left*8)*2);
    this.echoAt = 0;
    this.waves = new Map();
  }

  at(pointer) {
    const offset = pointer-0x8000000;
    if (!(offset >= 0 && offset < this.rom.length-16)) throw Error('address');
    return offset;
  }
  byte(p) { return this.rom[this.at(p)]; }
  word(p) { return this.view.getUint32(this.at(p), true); }

  // --- songs ---
  play(order, header, gain = 1) {
    const player = this.players[order];
    this.stop(order);
    const tones = this.word(header+4), echo = this.byte(header+3);
    if (echo & 128) this.reverb = echo & 127;
    const parts = Array.from({ length:this.byte(header) }, (_, i) => this.word(header+8+4*i));
    this.start(player, this.byte(header+2), parts, tones);
    player.gain = player.target = gain;
  }

  start(player, priority, parts, tones) {
    this.stop(player.order);
    Object.assign(player, { priority, tones, paused:false, ended:false, tempo:150, counter:0 });
    player.tracks = parts.map((at, i) => ({
      on:true, player, order:player.order*16+i, at, wait:0, stack:[], repeats:0, key:60, velocity:127, running:0,
      shift:0, tune:0, bend:0, range:2, vol:0, pan:0, mod:0, modM:0, modT:0, lfoSpeed:22, lfoCount:0,
      lfoDelay:0, lfoLeft:0, priority:0, echoVolume:0, echoLength:0, tone:null, waited:0, changed:true,
    }));
  }

  // The game writes a cry's few commands in memory each time, so here they come as values.
  cry(order, { tone, tunes, vol, pan, release, key, length }) {
    this.start(this.players[order], 255, tunes, 0);
    this.players[order].tracks.forEach((track, i) => {
      Object.assign(track, { tone:{ ...this.tone(tone), release }, vol, pan, tune:tunes[i], cry:{ key, length } });
    });
  }

  stop(order) {
    const player = this.players[order];
    for (const track of player.tracks) this.silence(track);
    player.tracks = [];
  }

  pause(order, paused) {
    const player = this.players[order];
    if (paused && !player.paused) for (const track of player.tracks) this.silence(track);
    player.paused = paused;
  }

  voices(track) { return [...this.pcm, ...this.cgb].filter(v => v.track === track); }
  sounding(track) { return this.voices(track).some(v => v.on); }
  silence(track) {
    for (const v of this.voices(track)) { v.on = false; v.track = null; }
  }

  // --- the player's step, once a screen frame as in the original ---
  frame() {
    for (const player of this.players) {
      if (player.paused || !player.tracks.length) continue;
      try {
        for (player.counter += player.tempo; player.counter >= 150; player.counter -= 150) this.tick(player);
        if (player.gain !== player.target) this.approach(player);
        for (const track of player.tracks) if (track.changed) this.refresh(track);
      } catch {
        // A song that cannot be read goes silent; everything else plays on.
        this.stop(player.order);
      }
    }
    this.c15 = this.c15 ? this.c15-1 : 14;
    for (const voice of this.cgb) if (voice.on) this.envelopeCgb(voice);
    for (const voice of this.pcm) if (voice.on) this.envelopePcm(voice);
  }

  // About 0.4 s from silent to full, however fast the game itself faded.
  approach(player) {
    const way = player.target-player.gain;
    player.gain = Math.abs(way) < .04 ? player.target : player.gain+Math.sign(way)*.04;
    for (const track of player.tracks) track.changed = true;
  }

  tick(player) {
    for (const track of player.tracks) {
      for (const voice of this.voices(track)) if (voice.on && voice.gate && !--voice.gate) voice.stopping = true;
      if (!track.on) continue;
      const { cry } = track;
      if (cry) {
        if (!cry.began) this.note(track, cry.key, 127, 0);
        else if (cry.length-- <= 0) this.end(track);
        cry.began = true;
        continue;
      }
      while (track.on && !track.wait) this.command(track);
      if (!track.on) continue;
      track.wait--;
      if (!track.lfoSpeed || !track.mod) continue;
      if (track.lfoLeft) { track.lfoLeft--; continue; }
      track.lfoCount = track.lfoCount+track.lfoSpeed & 255;
      const wave = track.lfoCount >= 64 && track.lfoCount < 192 ? 128-track.lfoCount : track.lfoCount << 24 >> 24;
      const modM = track.mod*wave >> 6;
      if (modM !== track.modM) { track.modM = modM; track.changed = true; }
    }
    if (!player.tracks.some(t => t.on || this.sounding(t))) player.tracks = [];
  }

  end(track) {
    track.on = false;
    for (const voice of this.voices(track)) voice.stopping = true;
  }

  command(track) {
    let code = this.byte(track.at);
    if (code < 0x80) code = track.running;
    else {
      track.at++;
      if (code >= 0xbd) track.running = code;
    }
    const next = () => this.byte(track.at++);
    const jump = () => { track.at = this.word(track.at); };
    if (code >= 0xcf) {
      let gate = SongEngine.CLOCKS[code-0xcf];
      if (this.byte(track.at) < 0x80) track.key = next();
      else return this.note(track, track.key, track.velocity, gate);
      if (this.byte(track.at) < 0x80) {
        track.velocity = next();
        if (this.byte(track.at) < 0x80) gate += next();
      }
      return this.note(track, track.key, track.velocity, gate);
    }
    if (code <= 0xb0) { track.wait = SongEngine.CLOCKS[code-0x80] ?? 0; return; }
    track.changed = true;
    switch (code) {
      case 0xb1: return this.end(track);
      // An effect that repeats stops once the game has stopped it; one that ends by itself plays on.
      case 0xb2: return track.player.ended ? this.end(track) : jump();
      case 0xb3:
        if (track.stack.length === 3) return this.end(track);
        track.stack.push(track.at+4);
        return jump();
      case 0xb4: if (track.stack.length) track.at = track.stack.pop(); return;
      case 0xb5: {
        const times = next();
        if (!times || ++track.repeats < times) return jump();
        track.repeats = 0;
        track.at += 4;
        return;
      }
      case 0xba: track.priority = next(); return;
      case 0xbb: track.player.tempo = 2*next(); return;
      case 0xbc: track.shift = next() << 24 >> 24; return;
      case 0xbd: track.tone = this.tone(track.player.tones+12*next()); return;
      case 0xbe: track.vol = next(); return;
      case 0xbf: track.pan = next()-64; return;
      case 0xc0: track.bend = next()-64; return;
      case 0xc1: track.range = next(); return;
      case 0xc2: track.lfoSpeed = next(); if (!track.lfoSpeed) this.calm(track); return;
      case 0xc3: track.lfoDelay = next(); return;
      case 0xc4: track.mod = next(); if (!track.mod) this.calm(track); return;
      case 0xc5: track.modT = next(); return;
      case 0xc8: track.tune = next()-64; return;
      case 0xcd: return this.extended(track, next);
      case 0xce: {
        if (this.byte(track.at) < 0x80) track.key = next();
        // The newest note is the first in the original's chain.
        const held = this.voices(track).filter(v => v.on && !v.stopping && v.midi === track.key).sort((a,b) => b.born-a.born)[0];
        if (held) held.stopping = true;
        return;
      }
      default: throw Error(`command ${code.toString(16)}`);
    }
  }

  extended(track, next) {
    const code = next();
    const field = { 4:'attack', 5:'decay', 6:'sustain', 7:'release', 10:'length', 11:'sweep' }[code];
    if (field) track.tone[field] = next();
    else if (code === 1) { track.tone.wav = this.word(track.at); track.at += 4; }
    else if (code === 2) track.tone.type = next();
    else if (code === 8) track.echoVolume = next();
    else if (code === 9) track.echoLength = next();
    else if (code === 12) {
      const length = next()+256*next();
      if (track.waited < length) { track.waited++; track.at -= 4; track.wait = 1; }
      else track.waited = 0;
    } else throw Error(`extended ${code}`);
  }

  calm(track) { track.lfoCount = 0; track.modM = 0; }

  tone(p) {
    const at = this.at(p);
    const [type, key, length, sweep, , , , , attack, decay, sustain, release] = this.rom.subarray(at, at+12);
    return { type, key, length, sweep, wav:this.word(p+4), split:this.word(p+8), attack, decay, sustain, release };
  }

  // --- notes ---
  note(track, midi, velocity, gate) {
    let { tone } = track, key = midi, rhythmPan = 0;
    if (!tone) return;
    if (tone.type & 0xc0) {
      const drum = !(tone.type & 0x40);
      tone = this.tone(tone.wav+12*(drum ? midi : this.byte(tone.split+midi)));
      if (tone.type & 0xc0) return;
      if (drum) {
        if (tone.sweep & 128) rhythmPan = (tone.sweep-0xc0)*2;
        key = tone.key;
      }
    }
    const priority = Math.min(255, track.player.priority+track.priority);
    const voice = this.free(tone.type & 7, priority, track);
    if (!voice) return;
    track.lfoLeft = track.lfoDelay;
    if (track.lfoDelay) this.calm(track);
    this.born = (this.born || 0)+1;
    Object.assign(voice, tone, {
      on:true, fresh:true, stopping:false, stage:'attack', track, midi, key, velocity, gate, priority, rhythmPan, born:this.born,
      level:track.player.level, echoVolume:track.echoVolume, echoLength:track.echoLength, echoing:false,
    });
    if (!voice.cgb) voice.wave = this.sample(tone);
    else if (voice.cgb === 3) voice.table = this.waveTable(tone.wav);
    this.refresh(track);
  }

  free(cgb, priority, track) {
    if (cgb) {
      const voice = this.cgb[cgb-1];
      if (!voice.on || voice.stopping || voice.priority < priority) return voice;
      return voice.priority === priority && voice.track.order >= track.order ? voice : null;
    }
    const idle = this.pcm.find(v => !v.on);
    if (idle) return idle;
    // Notes already dying go first, then the least important, then the latest track.
    let best = null, limit = { priority, order:track.order };
    for (const voice of this.pcm) {
      const mine = { priority:voice.priority, order:voice.track?.order ?? 99 };
      if (voice.stopping && !best?.stopping) { best = voice; limit = mine; continue; }
      if (!voice.stopping && best?.stopping) continue;
      if (mine.priority < limit.priority || (mine.priority === limit.priority && mine.order >= limit.order)) {
        best = voice;
        limit = mine;
      }
    }
    return best;
  }

  refresh(track) {
    let loud = track.vol*Math.floor(64*track.player.gain) >> 5;
    if (track.modT === 1) loud = loud*(track.modM+128) >> 7;
    const pan = Math.max(-128, Math.min(127, 2*track.pan+(track.modT === 2 ? track.modM : 0)));
    track.right = (pan+128)*loud >> 8;
    track.leftLoud = (127-pan)*loud >> 8;
    const pitch = (track.tune+track.bend*track.range)*4+track.shift*256+(track.modT ? 0 : 16*track.modM);
    track.changed = false;
    for (const voice of this.voices(track)) {
      voice.right = Math.min(255, (128+voice.rhythmPan)*voice.velocity*track.right >> 14);
      voice.leftLoud = Math.min(255, (127-voice.rhythmPan)*voice.velocity*track.leftLoud >> 14);
      this.tuneVoice(voice, Math.max(0, voice.key+(pitch >> 8)), pitch & 255);
      if (voice.cgb) this.loudness(voice);
    }
  }

  tuneVoice(voice, key, fine) {
    if (!voice.cgb) {
      const cents = key > 178 ? 178+255/256 : key+fine/256;
      voice.step = voice.type & 8 ? SongEngine.FRAME*224/this.rate : voice.wave.rate*2**((cents-60)/12)/this.rate;
      return;
    }
    if (voice.cgb === 4) {
      const code = SongEngine.NOISE[Math.max(0, Math.min(59, key-21))];
      voice.step = 524288/((code & 7) || .5)/2**((code >> 4)+1)/this.rate;
      return;
    }
    // Whole numbers, rounded as the console rounds them: a high note is audibly off otherwise.
    const [at, part] = key <= 35 ? [0, 0] : key > 166 ? [130, 255] : [key-36, fine];
    const of = n => SongEngine.PITCH[n%12] >> Math.floor(n/12);
    voice.register = 2048+of(at)+(part*(of(at+1)-of(at)) >> 8);
    if (voice.type & 8) voice.register = voice.register+1 & 0x7fe;
    this.hertz(voice);
  }
  hertz(voice) { voice.step = (voice.cgb === 3 ? 65536 : 131072)/(2048-voice.register)/this.rate; }

  loudness(voice) {
    voice.sides = [1,1];
    if (voice.right >> 1 >= voice.leftLoud) voice.sides = [0,1];
    else if (voice.leftLoud >> 1 >= voice.right) voice.sides = [1,0];
    voice.goal = voice.right+voice.leftLoud >> 4;
    if (voice.sides[0] !== voice.sides[1]) voice.goal = Math.min(15, voice.goal);
    voice.hold = voice.goal*voice.sustain+15 >> 4;
  }

  // --- samples from the file ---
  sample({ wav, type }) {
    const id = `${wav}:${type & 0x30}`;
    if (this.waves.has(id)) return this.waves.get(id);
    const at = this.at(wav);
    const size = this.word(wav+12);
    if (size > 0x100000) throw Error('sample');
    let data;
    if (type & 0x30 && this.view.getUint16(at, true)) data = this.unpack(wav+16, size);
    else {
      this.at(wav+16+size);
      data = Float32Array.from(new Int8Array(this.rom.buffer, this.rom.byteOffset+at+16, size));
    }
    if (type & 0x10) data.reverse();
    const wave = { data, size, rate:this.word(wav+4)/1024, loop:this.rom[at+3] & 0xc0 ? this.word(wav+8) : -1 };
    this.waves.set(id, wave);
    return wave;
  }

  unpack(p, size) {
    const out = new Float32Array(size), start = this.at(p);
    for (let block = 0, i = 0; i < size; block++) {
      const at = start+33*block;
      let value = this.rom[at] << 24 >> 24;
      for (let n = 0; n < 64 && i < size; n++) {
        const pair = this.rom[at+1+(n >> 1)];
        if (n) value = value+SongEngine.DELTA[n & 1 ? pair & 15 : pair >> 4] << 24 >> 24;
        out[i++] = value;
      }
    }
    return out;
  }

  // Running total of the 32 steps, so each output sample can be the average over its own time.
  waveTable(p) {
    if (this.waves.has(p)) return this.waves.get(p);
    const steps = Array.from(this.rom.subarray(this.at(p), this.at(p)+16)).flatMap(b => [b >> 4, b & 15]);
    const mean = steps.reduce((a,b) => a+b)/32;
    const total = [0];
    for (const step of steps) total.push(total.at(-1)+(step-mean)/32);
    this.waves.set(p, total);
    return total;
  }

  // --- envelopes, once a frame ---
  envelopePcm(v) {
    if (v.fresh) {
      if (v.stopping) { v.on = false; return; }
      Object.assign(v, { fresh:false, env:0, position:0 });
    }
    if (v.echoing) { if (--v.echoLength <= 0) v.on = false; }
    else if (v.stopping) {
      v.env = v.env*v.release >> 8;
      if (v.env <= v.echoVolume) this.echoStage(v);
    } else if (v.stage === 'decay') {
      v.env = v.env*v.decay >> 8;
      if (v.env <= v.sustain) {
        v.env = v.sustain;
        v.stage = 'sustain';
        if (!v.env) this.echoStage(v);
      }
    } else if (v.stage === 'attack') {
      v.env += v.attack;
      if (v.env >= 255) { v.env = 255; v.stage = 'decay'; }
    }
    const env = v.env*13 >> 4, level = (v.level = v.track?.player.level ?? v.level)/256/128;
    v.targetRight = (env*v.right >> 8)*level;
    v.targetLeft = (env*v.leftLoud >> 8)*level;
  }
  echoStage(v) {
    v.env = v.echoVolume;
    v.echoing = true;
    if (!v.env) v.on = false;
  }

  envelopeCgb(v) {
    const once = this.c15 ? 1 : 2; // the console's own envelope runs a little faster than the screen
    const hold = () => {
      if (!v.sustain) return echo();
      v.stage = 'sustain'; v.env = v.hold; v.count = 7;
    };
    const decay = () => {
      v.stage = 'decay'; v.count = v.decay;
      if (v.decay) v.env = v.goal; else hold();
    };
    const echo = () => {
      v.env = v.goal*v.echoVolume+255 >> 8;
      if (v.env) v.echoing = true; else v.on = false;
    };
    if (v.fresh) {
      if (v.stopping) { v.on = false; return; }
      Object.assign(v, { fresh:false, env:0, count:v.attack, releasing:false, age:0, sweepAge:0 });
      if (v.cgb !== 3) v.phase = 0;
      v.lfsr = 0x7fff;
      this.loudness(v);
      if (!v.attack) decay();
    } else if (v.echoing) {
      if (--v.echoLength <= 0) v.on = false;
      return;
    } else if (v.stopping && !v.releasing) {
      v.releasing = true;
      v.count = v.release;
      if (!v.release) echo();
    } else if (!v.count) step();
    if (!v.on || v.echoing) return;
    v.count--;
    if (once === 2) { if (!v.count) step(); v.count--; }
    function step() {
      if (v.releasing) { if (--v.env <= 0) echo(); else v.count = v.release; }
      else if (v.stage === 'sustain') { v.env = v.hold; v.count = 7; }
      else if (v.stage === 'decay') { if (--v.env <= v.hold) hold(); else v.count = v.decay; }
      else if (++v.env >= v.goal) decay();
      else v.count = v.attack;
    }
  }

  // --- sound out ---
  render(left, right) {
    for (let from = 0; from < left.length;) {
      if (this.untilFrame < 1) { this.frame(); this.untilFrame += this.left; }
      const to = Math.min(left.length, from+Math.floor(this.untilFrame));
      left.fill(0, from, to);
      right.fill(0, from, to);
      for (const voice of this.pcm) if (voice.on) this.addPcm(voice, left, right, from, to);
      this.addEcho(left, right, from, to);
      for (const voice of this.cgb) if (voice.on) this.addCgb(voice, left, right, from, to);
      this.untilFrame -= to-from;
      from = to;
    }
  }

  addPcm(v, left, right, from, to) {
    const { data, size, loop } = v.wave, { step, targetLeft, targetRight } = v;
    const after = loop >= 0 ? data[loop] : 0;
    let p = v.position;
    for (let i = from; i < to; i++) {
      const n = p | 0, now = data[n];
      const value = now+((n+1 < size ? data[n+1] : after)-now)*(p-n);
      left[i] += value*targetLeft;
      right[i] += value*targetRight;
      p += step;
      if (p >= size) {
        if (loop < 0 || loop >= size) { v.on = false; break; }
        p = loop+(p-size)%(size-loop);
      }
    }
    v.position = p;
  }

  addEcho(left, right, from, to) {
    const gain = this.reverb/512;
    if (!gain) return;
    const { echo } = this, length = echo.length/2;
    let at = this.echoAt, far = (at-Math.round(this.left*7)+length)%length, near = (at-Math.round(this.left*6)+length)%length;
    for (let i = from; i < to; i++) {
      const back = (echo[2*far]+echo[2*far+1]+echo[2*near]+echo[2*near+1])*gain;
      echo[2*at] = left[i] += back;
      echo[2*at+1] = right[i] += back;
      if (++at === length) at = 0;
      if (++far === length) far = 0;
      if (++near === length) near = 0;
    }
    this.echoAt = at;
  }

  addCgb(v, left, right, from, to) {
    const level = v.level = v.track?.player.level ?? v.level;
    const loud = level*(v.cgb === 3 ? SongEngine.VOLUME_REGISTER[Math.min(15, v.env)]/128 : v.env/32);
    const onLeft = v.sides[0]*loud, onRight = v.sides[1]*loud;
    if (loud) (v.cgb === 4 ? this.noise : v.cgb === 3 ? this.wave : this.square).call(this, v, left, right, from, to, onLeft, onRight);
    const seconds = (to-from)/this.rate;
    v.age += seconds;
    if (v.length && v.age >= ((v.cgb === 3 ? 256 : 64)-v.length)/256) v.on = false;
    if (v.cgb === 1) this.slide(v, seconds);
  }

  // Each output sample is the average over its own time; only the ones an edge falls in need working out.
  square(v, left, right, from, to, onLeft, onRight) {
    const { step } = v, duty = SongEngine.DUTY[v.wav & 3];
    let p = v.phase;
    for (let i = from; i < to; i++) {
      const q = p+step;
      let value;
      if (q < duty) value = 1-duty;
      else if (p >= duty && q < 1) value = -duty;
      else {
        const end = q-Math.floor(q);
        value = (Math.min(end, duty)-duty*end-Math.min(p, duty)+duty*p)/step;
      }
      left[i] += value*onLeft;
      right[i] += value*onRight;
      p = q < 1 ? q : q-Math.floor(q);
    }
    v.phase = p;
  }

  wave(v, left, right, from, to, onLeft, onRight) {
    const { step, table } = v;
    let p = v.phase, before = tableAt(p);
    function tableAt(x) { const n = x*32 | 0; return table[n]+(table[n+1]-table[n])*(x*32-n); }
    for (let i = from; i < to; i++) {
      p += step;
      if (p >= 1) p -= Math.floor(p); // a whole turn adds up to nothing
      const now = tableAt(p), value = (now-before)/step;
      before = now;
      left[i] += value*onLeft;
      right[i] += value*onRight;
    }
    v.phase = p;
  }

  // Picked and not averaged, as the console does: averaging would make the hiss too quiet.
  noise(v, left, right, from, to, onLeft, onRight) {
    const { step } = v, width = v.wav & 1 ? 0x4040 : 0x4000;
    const loud = step > 1 ? Math.sqrt(this.rate/65536)/2 : .5; // the console picks 65536 a second
    let { phase, lfsr } = v;
    for (let i = from; i < to; i++) {
      for (phase += step; phase >= 1; phase--) {
        const bit = (lfsr ^ lfsr >> 1) & 1;
        lfsr = lfsr >> 1 & ~width | (bit ? width : 0);
      }
      const value = lfsr & 1 ? -loud : loud;
      left[i] += value*onLeft;
      right[i] += value*onRight;
    }
    v.phase = phase;
    v.lfsr = lfsr;
  }

  slide(v, seconds) {
    const every = v.sweep >> 4 & 7, by = v.sweep & 7;
    if (!every || v.sweep & 128) return;
    v.sweepAge += seconds;
    for (; v.sweepAge >= every/128; v.sweepAge -= every/128) {
      if (!by) continue;
      v.register += (v.sweep & 8 ? -1 : 1)*(v.register >> by);
      if (v.register > 2047) { v.on = false; return; }
      this.hertz(v);
    }
  }
}

// What the game's orders mean when the sound runs at its own pace beside a game that may be far ahead.
class SoundDesk {
  constructor(engine) {
    this.engine = engine;
    this.heard = new Map();
    this.music = { paused:true };
    this.tune = null; // the player with a short tune, which the music waits for
  }

  take({ order, song, cry, tune, fast, important, music, ended }, now) {
    const { engine } = this;
    if (ended !== undefined) { engine.players[ended].ended = true; return; }
    if (music) return this.follow(music);
    if (this.tune === order && !tune) return;
    engine.players[order].ended = true; // also when the new sound is skipped
    const name = cry ? cry.tone : song;
    if (fast && (!important || now-(this.heard.get(name) ?? -1) < .15)) return;
    this.heard.set(name, now);
    try {
      if (cry) engine.cry(order, cry);
      else engine.play(order, song);
    } catch {
      engine.stop(order);
      return;
    }
    if (tune) {
      this.tune = order;
      engine.pause(0, true);
    }
  }

  follow(music) {
    const { engine } = this;
    this.music = music;
    if (music.song) {
      try { engine.play(0, music.song, music.gain); }
      catch { engine.stop(0); }
    }
    engine.players[0].target = music.gain;
    engine.pause(0, music.paused || this.tune !== null);
  }

  render(left, right) {
    this.engine.render(left, right);
    if (this.tune === null || this.engine.players[this.tune].tracks.length) return;
    this.tune = null;
    this.engine.players[0].gain = 0;
    this.engine.pause(0, this.music.paused);
  }
}

if (globalThis.AudioWorkletProcessor) registerProcessor('taival', class extends AudioWorkletProcessor {
  constructor({ processorOptions:{ rom } }) {
    super();
    const desk = new SoundDesk(new SongEngine(rom, sampleRate));
    this.port.onmessage = ({ data }) => desk.take(data, currentTime);
    this.process = (_, [[left, right]]) => {
      desk.render(left, right);
      return true;
    };
  }
});
