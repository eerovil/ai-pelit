// The winter tap-and-try scenes: 19 the frozen shore, 21 the yeti's cave, 23 the sauna and 24 the
// fell. They work like the ones in kohtaukset.js; 20 and 22 are the action scenes in talvipelit.js.
'use strict';
const SHARD = '#c9ecfa';
function* frozen(n) { snd('jaa', 0.6); n.tint = '#9fdcf2'; n.tintK = 0.85; n.mood = 'pelko'; n.puff = 0.8; n.armL = n.armR = 1; yield 0.7; } // stiff as a stick
function* thaw(n) { yield shiver(n, 4, 0.5); snd('lasi', 0.4, 1.3); emit('muru', ...chest(n), 14, { c: SHARD, v: 220 }); n.tint = null; n.puff = 0; n.armL = n.armR = 0.4; }
function* roar(y, d = 0.9) { snd('karhu', 0.6); y.mood = 'viha'; y.mouth = 1; y.armL = y.armR = 0.9; G.shake = d; yield tw(d, k => { y.rot = Math.sin(k * 50) * 0.03; }, ease.lin); y.mouth = 0; y.rot = 0; y.armL = y.armR = -0.6; }
Object.assign(NOPE, {
  *jaassa(n, x) { // the cube does not move, the feet do
    yield walk(n, x - 76, 200); n.dir = 1; n.armL = n.armR = 0; n.rot = 0.3; for (let i = 0; i < 3; i++) { snd('hiekka', 0.25, 1.5); yield tw(0.45, k => { n.walk = k * 26; n.x = x - 76 + Math.sin(k * 40) * 2; }, ease.lin); } n.walk = 0; n.mood = 'pelko'; snd('suhahdus', 0.4); yield to(n, { rot: 1.5, y: FLOOR - 8 }, 0.18, ease.in); snd('tomahdys', 0.5); n.mood = 'tylsa'; yield 0.7; yield to(n, { rot: 0, y: FLOOR }, 0.25, ease.back); yield walk(n, 112, 200); n.dir = 1;
  },
  *kylma(n) { // water on a cold stove
    yield walk(n, 84, 200); n.hold = () => drawLadle(true); yield walk(n, 146, 200); n.dir = 1; n.armR = 0.9; yield 0.2; n.armR = 0; n.hold = () => drawLadle(false); snd('loiskis', 0.3, 1.3); emit('pisara', 190, FLOOR - 80, 8, { a: 1.5, v: 60 }); n.look = [0.8, -0.2]; yield 0.9; for (let i = 0; i < 2; i++) { snd('kupla', 0.4, 1.6); emit('pisara', 180 + i * 24, FLOOR - 6, 1, { a: 1.5, v: 10 }); yield 0.5; } n.mood = 'tylsa'; yield 0.6; n.hold = null; yield walk(n, 112, 200); n.dir = 1;
  },
  *karjuu(n) { // nobody takes a bun from a yeti that is cold
    const y = G.P.yeti; yield walk(n, 216, 200); n.dir = 1; n.armR = 0.7; yield 0.3; y.dir = -1; n.mood = 'pelko'; G.M.mood = 'pelko'; n.puff = 2; n.armL = n.armR = 1.3; snd('karhu', 0.6); G.shake = 0.7; y.mouth = 1; yield par(tw(0.9, k => { y.rot = Math.sin(k * 50) * 0.03; }, ease.lin), to(n, { x: 112 }, 0.8, ease.out)); y.mouth = y.rot = 0; n.puff = 0; n.mood = 'pyorys'; emit('tahti', n.x, n.y - 90, 4); yield 0.6; yield shiver(y, 3, 0.5);
  },
});

// ==== 19. The frozen shore: the bun is in a block of ice
const frozenShore = {
  id: 'jaa', pal: 298,
  setup: () => ({ cube: { melt: 0, crack: false }, shook: false, pick: null, bird: { x: 40, y: FLOOR, rot: 0, dir: 1, flap: 0 }, man: { nose: true }, fish: null, yeti: null, bun: null, snow: null }),
  bg() { snowland('#bfdcf2', '#a9c3e4', '#d3eaf6'); strokes(17, 16, view.L, FLOOR + 4, view.R, view.B, 60, 3, '#fff'); lump(20, FLOOR - 8, 60, 26); },
  draw(P) { drawLedge(P.shook); if (P.cube) at(236, FLOOR, () => drawIce(P.cube)); if (P.pick) at(P.pick.x, P.pick.y, () => drawIcicle(66), P.pick.rot); },
  over(P) {
    at(92, FLOOR + 72, drawIceHole); at(P.bird.x, P.bird.y, () => drawPenguin(P.bird), P.bird.rot, P.bird.dir, 1); at(316, FLOOR + 92, () => drawSnowman(P.man));
    if (P.fish) at(P.fish.x, P.fish.y, () => drawFish(1), P.fish.rot); if (P.yeti) drawYeti(P.yeti); if (P.bun) at(P.bun.x, P.bun.y, () => drawBun(1)); if (P.snow) lump(P.snow.x, P.snow.y, 46, 34); snowfall();
  },
  *start(P, n, m) {
    n.x = view.L - 60; m.x = view.L - 130; m.dir = 1; n.rot = m.rot = 1.4; n.mood = m.mood = 'pelko'; n.mouth = 1; snd('suhahdus', 0.5); snd('tuuli', 0.4); yield par(to(n, { x: 112, y: FLOOR - 24 }, 0.9, ease.out), to(m, { x: 298, y: FLOOR - 14 }, 1.2, ease.out)); n.mouth = 0; yield par(to(n, { rot: 0, y: FLOOR }, 0.25, ease.back), to(m, { rot: 0, y: FLOOR }, 0.25, ease.back)); m.dir = -1; n.mood = 'ilo'; n.look = [0.9, 0.2]; yield* say(n, 0.5, 'ilo'); n.puff = 0.6; yield shiver(n, 2, 0.4); n.puff = 0;
  },
  hot: P => [
    { x: 40, y: FLOOR - 32, r: 34, id: 'pingviini' }, { x: 92, y: FLOOR + 70, r: 36, id: 'avanto' }, { x: 316, y: FLOOR + 44, r: 40, id: 'lumiukko' }, { x: 236, y: FLOOR - 40, r: 40, ...(P.cube && P.cube.crack ? { id: 'kuutio' } : { nope: 'jaassa', at: 236 }) },
    ...(P.pick ? [{ x: 172, y: FLOOR - 32, r: 28, id: 'jaapuikko' }] : P.shook ? [] : [{ x: 232, y: 90, r: 36, nope: 'ylos', at: 222 }]),
  ],
  next: P => (P.cube && P.cube.crack ? 'kuutio' : P.pick ? 'jaapuikko' : 'pingviini'),
  gag: {
    *pingviini(P, n, m) {
      const b = P.bird; yield walk(n, 94, 200); n.dir = -1; n.armR = 0.2; snd('pop', 0.4, 1.4); b.flap = 1; yield par(to(b, { x: 34 }, 0.08)); snd('lintu', 0.3, 0.6); yield 0.4; n.armR = 0.4; for (let i = 0; i < 4; i++) { b.flap = i % 2; yield 0.09; } snd('hyppy', 0.3); yield par(hop(b, 26, 0.25, 40, FLOOR - 20), to(b, { rot: 1.5 }, 0.25)); snd('suhahdus', 0.5); // on its belly, under everyone
      yield par(to(b, { x: 262 }, 0.7, ease.in), hop(n, 60, 0.45), tw(0.45, () => {})); yield par(to(b, { x: 292 }, 0.08, ease.lin), hop(m, 44, 0.4)); snd('jaa', 0.6); snd('tomahdys', 0.4); G.shake = 0.4; emit('tahti', 330, FLOOR - 24, 4); n.dir = 1; n.mood = 'pelko'; yield 0.3;
      if (!P.shook) { P.shook = true; const p = P.pick = { x: 232, y: 58, rot: 0 }; snd('naksu', 0.6); yield 0.25; snd('putoaminen', 0.3); yield to(p, { x: 172, y: FLOOR - 62 }, 0.4, ease.in); snd('jaa', 0.7, 1.2); emit('muru', 172, FLOOR, 8, { c: SHARD, a: -1.5 }); yield tw(0.5, k => { p.rot = Math.sin(k * 40) * 0.2 * (1 - k); }, ease.lin); p.rot = 0; }
      else { P.snow = { x: n.x, y: view.T - 40 }; yield to(P.snow, { y: n.y - 84 }, 0.4, ease.in); snd('lumi', 0.6); n.sy = 0.7; n.sx = 1.2; emit('poly', n.x, n.y - 80, 9, { c: '#fff' }); n.mood = 'tylsa'; yield 0.9; P.snow = null; yield* thaw(n); yield to(n, { sx: 1, sy: 1 }, 0.2, ease.back); }
      b.dir = -1; yield to(b, { rot: 0, y: FLOOR }, 0.2, ease.back); yield tw(1.1, k => { b.x = lerp(292, 40, k); b.rot = Math.sin(k * 40) * 0.13; b.flap = 0.4; }, ease.lin); Object.assign(b, { x: 40, rot: 0, dir: 1, flap: 0 }); yield walk(n, 112, 200); n.dir = 1;
    },
    *jaapuikko(P, n, m) {
      yield walk(n, 146, 200); n.dir = 1; n.armR = 0; snd('narina', 0.4, 1.4); yield par(to(P.pick, { y: FLOOR - 74 }, 0.25), to(n, { rot: -0.2 }, 0.25)); P.pick = null; snd('pop', 0.5); n.rot = 0; n.hold = () => at(-4, 6, () => drawIcicle(62, 11), -1.25); n.mood = 'ilo'; yield* say(n, 0.4, 'ilo'); n.mood = 'viha'; yield walk(n, 152, 160);
      for (let i = 0; i < 4; i++) { yield par(to(n, { rot: -0.35, armR: 1.3 }, 0.18)); yield par(to(n, { rot: 0.25, armR: -0.1 }, 0.08, ease.in)); snd('jaa', 0.6, 0.9 + i * 0.12); G.shake = 0.12; emit('muru', 202, FLOOR - 52, 6, { c: SHARD, a: -2, v: 180 }); if (i === 2) P.cube.crack = true; yield 0.1; }
      n.rot = 0; n.hold = null; snd('lasi', 0.6); emit('muru', 186, FLOOR - 60, 14, { c: SHARD, v: 240 }); n.mood = 'suru'; m.mood = 'ilo'; yield 0.6; yield* say(m, 0.4, 'ilo'); yield walk(n, 112, 200); n.dir = 1; // a crack at last, and no more pick
    },
    *kuutio(P, n, m) {
      yield walk(n, 156, 200); n.dir = 1; n.mood = 'ilo'; n.mouth = 0.5; yield 0.3; snd('litsahdus', 0.4); yield to(n, { tongue: 34 }, 0.3); yield 0.4; n.mouth = 0; n.mood = 'pelko'; yield to(n, { x: 126, tongue: 64 }, 0.3); snd('narina', 0.4); yield to(n, { x: 150, tongue: 40 }, 0.12); babble(300, 4, 0.6); // stuck by the tongue
      m.mood = 'ilo'; yield* say(m, 0.4, 'ilo', 6); m.dir = -1; yield walk(m, 60, 330); m.dir = 1; yield walk(m, 92, 200); m.dir = -1; for (let i = 0; i < 3; i++) { snd('narina', 0.4, 1 + i * 0.25); yield par(to(n, { x: 112 - i * 8, tongue: 78 + i * 8 }, 0.35), to(m, { x: 58 - i * 7 }, 0.35)); yield par(to(n, { x: 126 - i * 6, tongue: 64 + i * 6 }, 0.12), to(m, { x: 72 - i * 6 }, 0.12)); }
      snd('jousi', 0.6); n.mouth = 1; yield par(to(n, { x: 212, y: FLOOR - 10, rot: 1.2, tongue: 0 }, 0.16, ease.in), to(m, { x: 40, rot: -1.4, y: FLOOR - 8 }, 0.25)); P.cube = null; snd('lasi', 0.8); snd('jaa', 0.7); G.shake = 0.4; emit('muru', 236, FLOOR - 40, 34, { c: SHARD, v: 320 }); const b = P.bun = { x: 236, y: FLOOR - 40 }; n.mouth = 0;
      yield par(to(b, { x: 226, y: 118 }, 0.6, ease.out), to(n, { rot: 0, y: FLOOR }, 0.4), to(m, { rot: 0, y: FLOOR }, 0.4)); n.mood = 'ilo'; n.armL = n.armR = 1.4; n.look = [0.2, -1]; const y = P.yeti = newYeti(view.R + 70, FLOOR + 6, { armL: 1.2, armR: 0.8, walk: 1 }); snd('syvyys', 0.4); yield par(to(b, { y: 176 }, 0.7, ease.in), walk(y, 292, (view.R - 222) / 0.7)); P.bun = null; y.hold = bun(1); snd('nams', 0.3); n.mood = m.mood = 'pelko'; n.puff = 1; yield 0.5; // a big hand was quicker
      y.mood = 'ilo'; babble(110, 7); yield hop(y, 12, 0.3); y.mood = 'virne'; y.dir = 1; for (let i = 0; i < 2; i++) { snd('askel', 0.5, 0.6); G.shake = 0.15; yield walk(y, y.x + 70, 260); } yield walk(y, view.R + 90, 300); n.puff = 0; return yield* follow(n, m);
    },
    *avanto(P, n, m) {
      yield walk(n, 78, 200); n.dir = 1; n.look = [0.2, 1]; yield 0.4; n.mood = 'ilo'; babble(300, 5, 0.5); n.armL = n.armR = 1.3; snd('hyppy', 0.4); yield par(hop(n, 90, 0.7, 92, FLOOR + 60)); n.show = false; spray(92, FLOOR + 66, 22); snd('loiskis', 0.7); yield 0.6; for (let i = 0; i < 3; i++) { snd('kupla', 0.4, 1 + i * 0.2); emit('poly', 92, FLOOR + 66, 2, { c: '#dff5ff', v: 50 }); yield 0.25; }
      n.show = true; n.y = FLOOR + 60; n.dir = 1; n.tint = '#9fdcf2'; n.tintK = 0.85; const f = P.fish = { x: 92, y: FLOOR + 40, rot: 0 }; snd('pop', 0.7); yield par(hop(n, 80, 0.6, 112, FLOOR), hop(f, 150, 1, 60, FLOOR + 72)); P.fish = null; spray(70, FLOOR + 70, 8); yield* frozen(n); yield walk(m, 176, 240); m.dir = -1; m.arm = 0.8; for (let i = 0; i < 3; i++) { snd('jaa', 0.4, 1.4 + i * 0.15); yield par(to(m, { arm: 0.2 }, 0.09)); m.arm = 0.8; yield 0.16; } n.rot = 0.1; yield* thaw(n); n.rot = 0; yield* say(n, 0.5, 'viha'); // knock, knock
    },
    *lumiukko(P, n, m) {
      const s = P.man; yield walk(n, 262, 210); n.dir = 1; n.y = FLOOR; yield to(n, { y: FLOOR + 40 }, 0.2); n.armR = 0.2; snd('pop', 0.5); s.nose = false; n.hold = () => at(4, 0, () => shape([[-4, -5], [22, 0], [-4, 5]], '#f08a2c', 2.5), -0.4); n.mood = 'ilo'; yield 0.4; n.hold = null; for (let i = 0; i < 3; i++) { snd('rouske', 0.5, 1 + i * 0.1); n.mouth = i % 2 ? 0 : 0.6; yield 0.16; } n.mouth = 0;
      s.angry = true; snd('narina', 0.3, 0.6); n.look = [0.8, -0.2]; yield 0.6; n.mood = 'pelko'; yield to(s, { blow: 1 }, 0.6); yield 0.2; snd('tuuli', 0.6); for (let i = 0; i < 5; i++) emit('poly', 292, FLOOR + 40, 4, { c: '#fff', a: 3.14, v: 420 }); n.tint = '#ffffff'; n.tintK = 0.8; n.puff = 1.6; yield par(to(n, { x: 112, y: FLOOR, rot: -6.283 }, 0.6, ease.out), to(s, { blow: 0 }, 0.4)); n.rot = 0; n.mood = 'pyorys'; yield 0.6; // it wants the nose back
      yield* thaw(n); n.mood = 'tylsa'; snd('royhtays', 0.5); yield 0.2; emit('muru', n.x + 20, n.y - 50, 4, { c: '#f08a2c', a: -0.6, v: 240 }); yield 0.35; s.nose = true; s.angry = false; snd('pop', 0.5, 1.3); yield* say(m, 0.4, 'ilo', 5);
    },
  },
};

// ==== 21. The cave: the yeti sleeps with the bun on its belly
const cave = {
  id: 'luola', pal: 36,
  setup: () => ({ y: { legs: 0, sock: 1, toes: 0, mood: 'uni' }, yeti: null, hole: false, chime: [0, 0, 0, 0], ball: 0, pull: null, bat: { x: 214, y: 34, fly: false, wake: false, hat: false }, last: null }),
  bg() {
    walls('#54658c', '#9fb4d4', '#44527a'); strokes(29, 40, view.L, view.T, view.R, FLOOR - 24, 24, 4, '#61739c'); shape([[view.L - 10, view.T - 10], [view.R + 10, view.T - 10], [view.R + 10, 26], [300, 44], [250, 26], [200, 40], [150, 22], [90, 40], [30, 24], [view.L - 10, 40]], '#3e4a70', 4); strokes(88, 18, view.L, FLOOR, view.R, view.B, 34, 3, '#c3d3ea');
    shape([[160, FLOOR + 6], [176, FLOOR - 12], [350, FLOOR - 14], [366, FLOOR + 6]], '#a9724a', 3.5, true); for (const x of [-150, -90, 420, 500]) at(x, FLOOR - 12, () => shape([[-26, 0], [-12, -60], [0, -96], [14, -52], [28, 0]], '#7f97c4', 3.5));
  },
  draw(P) { if (P.hole) yetiHole(330); P.chime.forEach((c, i) => at(48 + i * 30, 34, () => drawIcicle(84 - i * 14, 9), Math.sin(G.t * 40) * c * 0.12)); at(P.bat.x, P.bat.y, () => drawBat(P.bat)); if (P.y) at(262, FLOOR, () => drawSleeper(P.y)); if (P.yeti) drawYeti(P.yeti); },
  over(P, n) { if (P.pull) curve(164, FLOOR - 6, (164 + n.x) / 2, FLOOR + 10, n.x, n.y - 40, 2.5, '#d8483e'); if (P.ball) at(n.x, n.y, () => { drawYarn(P.ball); if (P.ball > 34) for (const x of [-8, 10]) { oval(x, -P.ball * 1.15, 8, 9, '#fff', 3); oval(x + 1, -P.ball * 1.15, 2, 2.4, INK, 0); } }, P.roll || 0); if (P.last) at(P.last.x, P.last.y, () => drawYarn(11), P.last.rot); at(306, FLOOR + 88, drawPotOnFire); },
  *start(P, n, m) { n.x = view.L - 60; m.x = view.L - 120; m.dir = 1; yield par(walk(n, 112, 170), walk(m, 36, 130)); m.dir = 1; snd('syvyys', 0.3); emit('zeta', 300, FLOOR - 80, 2, { a: -1.2, v: 50, d: 1.6 }); yield 0.5; n.mood = 'pelko'; n.look = [0.9, 0]; yield* say(n, 0.4, 'pelko', 2); m.mood = 'pelko'; yield 0.3; n.look = [0.8, -0.3]; n.mood = 'viha'; yield 0.3; },
  hot: P => [
    { x: 92, y: 78, r: 48, id: 'kellopeli' }, { x: 214, y: 58, r: 30, id: 'lepakko' }, { x: 306, y: FLOOR + 62, r: 40, id: 'keitto' }, { x: 262, y: FLOOR - 92, r: 36, nope: 'kiinni', at: 196 },
    ...(P.y && P.y.legs ? [{ x: 176, y: FLOOR - 24, r: 32, id: P.y.sock ? 'lanka' : 'varpaat' }] : []),
  ],
  next: P => (!P.y || !P.y.legs ? 'kellopeli' : P.y.sock ? 'lanka' : 'varpaat'),
  gag: {
    *kellopeli(P, n, m) {
      const tune = [0, 1, 2, 3, 2, 3]; yield walk(n, 48, 200); for (let i = 0; i < tune.length; i++) { const k = tune[i]; n.armR = 1.5; n.look = [0.2, -1]; yield hop(n, 66, 0.3, 48 + k * 30); P.chime[k] = 1; snd('lasi', 0.3, [0.8, 1, 1.2, 1.6][k]); emit('nuotti', 48 + k * 30, 120, 1, { a: -1.2, v: 50, d: 1 }); P.chime = P.chime.map((c, q) => (q === k ? c : c * 0.4)); } n.armR = 0.4; n.mood = 'ilo'; yield 0.3; P.chime = [0, 0, 0, 0];
      if (!P.y.legs) { P.y.mouth = 0.8; snd('karhu', 0.2, 1.4); n.mood = m.mood = 'pelko'; yield 0.6; P.y.mouth = 0; snd('narina', 0.3, 0.7); yield to(P.y, { legs: 1 }, 0.6, ease.back); P.y.mood = 'uni'; emit('zeta', 310, FLOOR - 80, 2, { a: -1.2, v: 50, d: 1.5 }); yield 0.5; } // it stretches: such a big sock
      else { P.y.mouth = 0.6; babble(110, 5); yield 0.5; P.y.mouth = 0; snd('naksu', 0.5); emit('muru', n.x, 60, 8, { c: SHARD, a: 1.5 }); yield 0.4; snd('jaa', 0.6); n.sy = 0.7; emit('tahti', n.x, n.y - 90, 4); n.mood = 'pyorys'; yield to(n, { sy: 1 }, 0.3, ease.back); yield 0.4; }
      yield walk(n, 112, 200); n.dir = 1;
    },
    *lanka(P, n, m) {
      const y = P.y; yield walk(n, 132, 200); n.dir = 1; n.armR = -0.2; n.look = [0.6, 0.8]; yield 0.2; y.pull = P.pull = true; snd('narina', 0.3, 1.5); n.mood = 'ilo'; yield par(walk(n, 70, 150), to(y, { sock: 0.72 }, 0.4)); n.dir = 1; // one pull more, and one more
      P.ball = 4; n.mood = 'pelko'; snd('rullaus', 0.5); n.armL = n.armR = 1.3; yield tw(1.7, k => { y.sock = lerp(0.72, 0, k); P.ball = 4 + k * 40; n.x = 70 + Math.sin(k * 22) * 14 * (1 - k); n.dir = Math.sin(k * 44) > 0 ? 1 : -1; }, ease.lin); y.sock = 0; y.pull = P.pull = null; n.dir = 1; yield 0.5; babble(300, 5, 0.5); // wound up
      m.dir = 1; yield walk(m, 34, 200); m.dir = 1; m.mood = 'ilo'; snd('potku', 0.5); yield tw(0.8, k => { n.x = lerp(70, 132, k); P.roll = k * 6.283; }); P.roll = 0; snd('pop', 0.7); const b = P.last = { x: n.x, y: n.y - 60, rot: 0 }; P.ball = 0; n.puff = 1; n.mood = 'pyorys'; emit('karva', ...chest(n), 6); yield par(hop(b, 70, 0.6, m.x + 24, FLOOR - 34), to(b, { rot: 9 }, 0.6), hop(n, 40, 0.5, 112, FLOOR)); snd('nams', 0.2, 1.5); P.last = null; n.puff = 0; m.hold = () => drawYarn(9); yield* say(m, 0.6, 'ilo', 5); // it may come in useful
    },
    *varpaat(P, n, m) {
      const y = P.y; yield walk(n, 126, 160); n.dir = 1; n.mood = 'ilo'; m.mood = 'pelko'; yield 0.3; for (let i = 0; i < 3; i++) { y.toes = 1; n.armR = i % 2 ? 0.2 : -0.3; snd('kupla', 0.35, 1.4 + i * 0.2); y.mouth = 0.3 + i * 0.3; babble(130 + i * 20, 5, 0.5); yield shiver(n, 1.5, 0.45); y.toes = 0; y.mood = i ? 'ilo' : 'uni'; yield 0.2; } y.toes = 1; y.mouth = 1; for (let i = 0; i < 5; i++) { babble(150, 4, 0.8); G.shake = 0.1; yield 0.2; } // the only place where a yeti is ticklish
      P.y = null; const q = P.yeti = newYeti(262, FLOOR, { mood: 'ilo', mouth: 1, armL: 0.9, armR: 0.9, hold: bun(1) }); snd('boing', 0.5, 0.7); yield hop(q, 50, 0.4); G.shake = 0.3; snd('tomahdys', 0.5); emit('poly', 262, FLOOR, 8); n.mood = m.mood = 'ilo'; for (let i = 0; i < 4; i++) { babble(150, 4, 0.6); n.talk = 0.2; yield par(to(q, { rot: i % 2 ? 0.14 : -0.14 }, 0.18), hop(n, 16, 0.18), hop(m, 16, 0.18)); } n.talk = 0; q.rot = 0; q.mouth = 0; q.mood = 'virne'; yield 0.5; // all laugh, until one remembers
      n.mood = 'viha'; q.mood = 'pelko'; n.armL = n.armR = 1.3; yield 0.4; snd('askel', 0.5, 0.6); q.dir = 1; yield par(to(q, { x: 330 }, 0.35, ease.in)); P.hole = true; snd('kolari', 0.4); snd('jaa', 0.7); G.shake = 0.6; emit('muru', 330, FLOOR - 70, 26, { c: SHARD, v: 300 }); q.show = false; yield 0.7; m.mood = 'pelko'; yield* say(m, 0.4, 'pelko'); yield* fury(n); yield par(walk(n, view.R + 70, 330), walk(m, view.R + 110, 380)); return true;
    },
    *lepakko(P, n, m) {
      const b = P.bat; yield walk(n, 176, 200); n.dir = 1; n.look = [0.7, -1]; n.armR = 1.4; yield* say(n, 0.4, 'ilo'); b.wake = true; snd('lintu', 0.3, 1.7); yield 0.4; b.fly = true; snd('suhahdus', 0.4, 1.3); n.mood = 'pelko'; yield to(b, { x: n.x + 4, y: n.y - 134 }, 0.35, ease.in); n.hat = 0; b.hat = true; snd('pop', 0.6); yield to(b, { x: 250, y: 110 }, 0.3); yield to(b, { x: 214, y: 34 }, 0.4); b.fly = false; yield 0.4; b.wake = false; // a warm place to sleep
      n.mood = 'viha'; for (let i = 0; i < 3; i++) { n.armL = n.armR = 1.5; snd('hyppy', 0.25, 1 + i * 0.1); yield hop(n, 60, 0.36); } n.mood = 'suru'; yield 0.4; yield walk(m, 120, 240); m.dir = 1; m.mood = 'ilo'; m.mouth = 0.6; yield 0.3; m.mouth = 0; snd('pilli', 0.35, 1.5); yield 0.3; b.wake = true; b.hat = false; const h = P.hatFly = { x: 214, y: 90, rot: 3.14 }; yield to(h, { x: n.x + 4, y: n.y - 82, rot: 0 }, 0.5, ease.in); P.hatFly = null; n.hat = 1; snd('pop', 0.4); n.sy = 0.85; yield to(n, { sy: 1 }, 0.2, ease.back); n.mood = 'ilo'; yield 0.3; b.wake = false; yield walk(n, 112, 200); n.dir = 1; // one whistle and it lets go
    },
    *keitto(P, n, m) {
      yield walk(n, 262, 190); n.y = FLOOR; n.dir = 1; yield to(n, { y: FLOOR + 30 }, 0.2); n.hold = drawSpoon; n.armR = -0.2; snd('lusikka', 0.4); n.mood = 'ilo'; yield 0.5; n.armR = 0.9; n.mouth = 0.8; yield 0.25; snd('nams', 0.6); n.mouth = 0; n.hold = null; n.armR = 0.4; yield 0.6; n.mood = 'pelko'; n.tint = '#e8503a'; n.tintK = 0; yield par(to(n, { tintK: 0.9, puff: 1.2 }, 0.8), shiver(n, 2, 0.8)); n.mouth = 1; snd('halytys', 0.25, 1.4); // chili, of course
      snd('suhahdus', 0.6, 0.7); n.dir = -1; for (let i = 0; i < 6; i++) { emit('liekki', n.x - 40, n.y - 44, 5, { a: 3.14, v: 260 }); yield 0.08; } if (P.y) { P.y.mouth = 0.7; } n.mouth = 0.6; yield par(walk(n, 62, 420), to(n, { y: FLOOR }, 0.3)); snd('litsahdus', 0.4); n.mouth = 0; yield* say(m, 0.5, 'ilo', 6); snd('lumi', 0.5); n.tongue = 26; n.look = [-0.4, 0.6]; n.rot = -0.2; emit('poly', 40, FLOOR - 20, 8, { c: '#fff' }); snd('suhahdus', 0.3, 1.4); yield to(n, { tintK: 0, puff: 0 }, 0.7); if (P.y) P.y.mouth = 0; n.tint = null; n.tongue = n.rot = 0; n.mood = 'tylsa'; yield 0.5; yield walk(n, 112, 200); n.dir = 1;
    },
  },
};

// ==== 23. The sauna: the yeti sits on the top bench
const sauna = {
  id: 'mokki', pal: 306,
  setup: () => ({ heat: 0, soft: false, steam: 0, yeti: newYeti(292, FLOOR - 30, { hold: bun(1), armR: 0.3 }), whisk: { x: 52, y: 142, rot: 3.14, show: true }, towel: { x: 126, y: 128, w: 0, show: true }, ladle: true }),
  bg() {
    walls('#c98f55', '#a9724a', '#7a4d30'); for (let y = FLOOR - 40; y > view.T - 30; y -= 28) curve(view.L, y, W / 2, y + 1, view.R, y, 2.5, '#a9724a'); for (let y = FLOOR + 14; y < view.B; y += 30) curve(view.L, y, W / 2, y + 1, view.R, y, 2.5, '#8a5a3c'); strokes(12, 30, view.L, view.T, view.R, FLOOR - 20, 14, 2, '#b57d47');
    box(12, 28, 74, 62, 4, '#bfdcf2', 5); lump(48, 84, 34, 14, '#fff', 0); curve(49, 30, 49, 60, 49, 88, 4, '#7a4d30'); for (const [x, y] of [[52, 118], [126, 122]]) oval(x, y, 4, 4, INK, 0);
  },
  draw(P) { for (const [x, y] of [[8, -8], [34, -8], [20, -25]]) at(x, FLOOR + y, drawLog); at(200, FLOOR, () => drawStove(P)); if (P.yeti) drawYeti(P.yeti); box(240, FLOOR - 40, view.R - 230, 13, 3, '#e9c08a', 3.5); for (const x of [254, 350]) box(x, FLOOR - 27, 11, 26, 1, '#c99a63', 3); if (P.towel.show) at(P.towel.x, P.towel.y, () => drawTowel(P.towel.w)); if (P.whisk.show && P.whisk.y < FLOOR) at(P.whisk.x, P.whisk.y, drawWhisk, P.whisk.rot); },
  over(P) { if (P.whisk.show && P.whisk.y >= FLOOR) at(P.whisk.x, P.whisk.y, drawWhisk, P.whisk.rot); at(110, FLOOR + 92, () => drawBucket(P.ladle)); if (P.steam > 0.02) { g.globalAlpha = Math.min(P.steam, 0.96); for (let i = 0; i < 26; i++) oval(view.L + hash(i) * (view.R - view.L) + Math.sin(G.t * 0.7 + i) * 14, view.T + hash(i + 40) * (view.B - view.T) * 0.9, 70, 52, '#fbf6f0', 0); g.globalAlpha = 1; } },
  *start(P, n, m) { n.x = view.L - 60; m.x = view.L - 120; m.dir = 1; n.tint = '#9fdcf2'; n.tintK = 0.6; yield par(walk(n, 112, 180), walk(m, 306, 330)); m.dir = -1; yield shiver(n, 3, 0.6); n.look = [0.9, -0.5]; P.yeti.mood = 'virne'; babble(110, 5); yield hop(P.yeti, 8, 0.3); n.tint = null; yield* say(n, 0.5, 'viha'); },
  hot: P => [
    ...(P.heat ? [] : [{ x: 24, y: FLOOR - 16, r: 34, id: 'halko' }]), { x: 204, y: FLOOR - 42, r: 34, id: 'luukku' }, { x: 126, y: 154, r: 34, id: 'pyyhe' }, { x: 112, y: FLOOR + 76, r: 38, ...(P.heat ? { id: 'kauha' } : { nope: 'kylma' }) },
    P.soft ? { x: 56, y: FLOOR + 36, r: 36, id: 'vihta' } : { x: 52, y: 154, r: 32, nope: 'ylos', at: 60 },
  ],
  next: P => (P.soft ? 'vihta' : P.heat ? 'kauha' : 'halko'),
  gag: {
    *halko(P, n, m) {
      yield walk(n, 58, 200); n.dir = -1; snd('puu', 0.4); n.armL = n.armR = 0.6; yield 0.2; n.dir = 1; n.hold = drawLog; yield* say(n, 0.3, 'viha'); yield tw(0.8, k => { n.x = lerp(58, 142, k); n.walk = k * 16; n.rot = Math.sin(k * 20) * 0.12; }, ease.lin); n.rot = 0; n.mood = 'ilo'; snd('metalli', 0.4); yield to(n, { armR: -0.2, rot: 0.15 }, 0.2); n.hold = null; snd('puu', 0.6); yield to(n, { rot: 0 }, 0.15); snd('suhahdus', 0.4, 0.7); emit('liekki', 200, FLOOR - 30, 8, { a: -1.5, v: 90 });
      yield to(P, { heat: 1 }, 0.8); P.heat = 1; m.mood = 'ilo'; P.yeti.mood = 'ilo'; n.armR = 0; yield 0.7; emit('muru', 190, FLOOR - 40, 4, { c: '#ffd23f', a: 3.6, v: 200 }); snd('naksu', 0.5); yield 0.15; n.mood = 'pelko'; snd('hyppy', 0.4); emit('liekki', n.x - 26, n.y - 20, 4, { v: 40 }); yield hop(n, 60, 0.4, 112); n.dir = 1; yield shiver(n, 3, 0.4); // a spark in the tail
    },
    *kauha(P, n, m) {
      const y = P.yeti; yield walk(n, 100, 200); P.ladle = false; n.hold = () => drawLadle(true); snd('loiskis', 0.3, 1.3); yield walk(n, 140, 180); n.dir = 1; n.mood = 'ilo'; yield to(n, { armR: 1.3 }, 0.2); yield to(n, { armR: 0 }, 0.12, ease.in); n.hold = () => drawLadle(false); emit('pisara', 190, FLOOR - 100, 12, { a: 0.6, v: 120 }); snd('suhahdus', 0.8, 0.8); snd('humina', 0.3); for (let i = 0; i < 4; i++) emit('poly', 200, FLOOR - 84, 4, { c: '#fff', a: -1.5, v: 200 }); yield to(P, { steam: 1 }, 0.7); n.hold = null; P.ladle = true; yield 0.6; // nobody sees anything
      if (!P.soft) { snd('naksu', 0.5); yield to(P.whisk, { x: 44, y: FLOOR + 46, rot: 1.2 }, 0.35, ease.in); snd('osuma', 0.4); y.mood = 'ilo'; y.tint = '#ffe6e0'; y.armL = -0.9; P.soft = true; } n.tint = '#e8707a'; n.tintK = 0.7; n.mood = 'pyorys'; babble(110, 6); yield to(P, { steam: 0 }, 1.1); yield 0.3; n.long = 0.3; yield to(n, { sy: 0.45, sx: 1.35 }, 0.7); snd('litsahdus', 0.4); yield* say(m, 0.5, 'ilo', 5); yield 0.3; yield to(n, { sy: 1, sx: 1, long: 0, tintK: 0 }, 0.4, ease.back); n.tint = null; yield walk(n, 112, 200); n.dir = 1; // melted
    },
    *vihta(P, n, m) {
      const y = P.yeti; yield walk(n, 58, 200); P.whisk.show = false; n.hold = drawWhisk; n.mood = 'ilo'; yield par(walk(n, 228, 200), walk(m, 180, 260)); n.dir = 1; m.dir = 1; y.dir = 1; y.mood = 'uni'; y.armR = -0.8; yield 0.2;
      for (let i = 0; i < 6; i++) { yield to(n, { armR: 1.3, rot: -0.15 }, 0.12); yield to(n, { armR: 0.1, rot: 0.12 }, 0.07, ease.in); snd('ruoho', 0.5, 0.9 + i * 0.05); emit('muru', 262, FLOOR - 92, 5, { c: '#7aba62', v: 170 }); y.mood = 'ilo'; y.x = 292 + (i % 2 ? 3 : 0); if (i % 2) babble(120, 3); y.tint = i > 3 ? '#f4f8ff' : '#ffe6e0'; yield 0.08; } n.rot = 0; n.hold = null; y.mood = 'pelko'; yield 0.5; // clean, warm and dry: and what does fur do then
      n.mood = m.mood = 'pelko'; snd('narina', 0.5, 0.6); for (let i = 1; i < 5; i++) { snd('pop', 0.4, 1.2 - i * 0.12); yield to(y, { sx: 1 + i * 0.16, sy: 1 + i * 0.12, x: 292 - i * 6 }, 0.16, ease.back); yield 0.1; } y.mood = 'ilo'; yield par(to(n, { x: 120, rot: -0.4 }, 0.3, ease.out), to(m, { x: 70, rot: -0.4 }, 0.3, ease.out)); yield 0.5; n.rot = m.rot = 0; babble(110, 6); y.mood = 'virne'; y.dir = 1;
      for (let i = 0; i < 4; i++) { snd('boing', 0.45, 0.7 + i * 0.08); G.shake = 0.12; yield par(hop(y, 44, 0.4, y.x + (view.R + 150 - 270) / 4, FLOOR), to(y, { rot: (i % 2 ? 0.1 : -0.1) }, 0.4)); } P.yeti = null; snd('puu', 0.6); snd('tuuli', 0.4); n.puff = 1.6; n.mood = 'tylsa'; yield 0.7; n.puff = 0; return yield* follow(n, m); // like a dandelion, bun and all
    },
    *luukku(P, n, m) {
      yield walk(n, 146, 200); n.dir = 1; if (!P.heat) { n.look = [0.8, 0.4]; yield to(n, { rot: 0.3, x: 158 }, 0.3); snd('narina', 0.4); yield* say(n, 0.4, 'ilo'); snd('kaiku', 0.3); yield 0.2; snd('pruut', 0.4, 0.7); emit('poly', 180, FLOOR - 40, 14, { c: '#3a3048', a: 3.5, v: 180 }); n.rot = 0; n.tint = '#2b2530'; n.tintK = 0.9; n.mood = 'tylsa'; yield 1; n.mouth = 0.7; snd('lintu', 0.2, 0.5); emit('poly', n.x + 20, n.y - 50, 4, { c: '#6b6472' }); yield 0.4; n.mouth = 0; n.puff = 1; yield shiver(n, 5, 0.4); n.tint = null; n.puff = 0; emit('poly', ...chest(n), 10, { c: '#3a3048' }); yield* say(m, 0.4, 'ilo'); } // full of soot
      else { n.dir = -1; n.mood = 'ilo'; yield to(n, { x: 160, rot: 0.1 }, 0.3); yield 0.5; n.look = [0, 0.8]; n.mood = 'tylsa'; snd('suhahdus', 0.4, 1.2); emit('poly', 176, FLOOR - 24, 4, { c: '#fff' }); yield 0.4; n.mood = 'pelko'; n.mouth = 1; n.tint = '#e8503a'; n.tintK = 0.5; babble(420, 6, 1); snd('putoaminen', 0.3, 1.6); yield hop(n, 190, 0.8, 112, FLOOR + 66); spray(112, FLOOR + 60, 16); snd('loiskis', 0.7); snd('suhahdus', 0.5); emit('poly', 112, FLOOR + 40, 9, { c: '#fff', a: -1.5 }); n.tint = null; n.mouth = 0; n.mood = 'ilo'; yield 1; yield hop(n, 40, 0.4, 112, FLOOR); } // warmed its behind; the bucket helps
      yield walk(n, 112, 200); n.dir = 1;
    },
    *pyyhe(P, n, m) {
      const t = P.towel; yield walk(n, 126, 200); n.armR = 1.5; snd('hyppy', 0.3); yield hop(n, 40, 0.35); t.show = false; n.armR = 0.4; n.hold = null; n.tint = '#fff6e2'; n.tintK = 0.9; n.long = -0.12; n.mood = 'ilo'; yield* say(n, 0.6, 'ilo'); n.look = [0, 0]; yield 0.3; yield walk(m, 186, 260); m.dir = -1; m.mood = 'virne'; m.arm = 0.4; yield 0.2; snd('suhahdus', 0.6); n.mood = 'pyorys'; m.hold = () => at(0, 0, () => drawTowel(1), 0.6, 0.7); n.tint = null; n.long = 0; // like a top
      yield par(walk(m, 236, 260), tw(0.9, k => { n.dir = Math.sin(k * 60 * (1 - k * 0.5)) > 0 ? 1 : -1; n.rot = Math.sin(k * 20) * 0.1; }, ease.lin)); n.rot = 0; n.dir = -1; yield 0.4; m.dir = -1; yield walk(m, 172, 260); m.arm = 1.2; yield 0.15; m.arm = 0; snd('osuma', 0.7); emit('tahti', n.x + 24, n.y - 30, 4); n.mood = 'pelko'; n.mouth = 1; yield hop(n, 70, 0.45, 84); n.mouth = 0; yield* say(m, 0.5, 'ilo', 6); m.hold = null; t.show = true; t.w = 1; yield to(t, { w: 0 }, 0.5, ease.back); yield* say(n, 0.4, 'viha'); yield walk(n, 112, 200); n.dir = 1; // snap
    },
  },
};

// ==== 24. The fell: northern lights, and a yeti that is cold
const fell = {
  id: 'tunturi', pal: 208,
  setup: () => ({ yeti: newYeti(292, FLOOR, { hold: bun(1), mood: 'suru', armR: 0.2, tint: '#dce9fa' }), open: false, yarn: null, cap: null, stir: 0, deer: { nose: 0, x: 26, chew: true }, junk: [], bits3: null, ufo: null, beam: 0 }),
  bg() {
    walls('#1e2850', '#cfdcf0', '#8fa6cc'); g.fillStyle = '#fff'; for (let i = 0; i < 70; i++) { g.beginPath(); g.arc(lerp(view.L, view.R, hash(i)), lerp(view.T, 220, hash(i + 90)), 0.8 + hash(i + 5) * 1.4, 0, 7); g.fill(); }
    hills('#3a4a80', 214, 4); hills('#5d72a8', 250, 1); curve(view.L, FLOOR - 14, W / 2, FLOOR - 13, view.R, FLOOR - 14, 3, '#8fa6cc'); strokes(77, 26, view.L, FLOOR, view.R, view.B, 24, 3, '#eef5fc');
  },
  draw(P) { drawAurora(P.stir); at(P.deer.x, FLOOR - 6, () => drawReindeer(P.deer), 0, 0.86); if (P.beam) { g.globalAlpha = 0.45 * P.beam; shape([[P.ufo.x - 30, P.ufo.y + 6], [P.ufo.x + 30, P.ufo.y + 6], [P.ufo.x + 120, FLOOR + 14], [P.ufo.x - 120, FLOOR + 14]], '#c8ffd8', 0); g.globalAlpha = 1; } drawYeti(P.yeti); },
  over(P) { at(44, FLOOR + 84, () => drawBackpack(P.open)); for (const j of P.junk) at(j.x, j.y, j.f, j.rot); if (P.yarn) at(P.yarn.x, P.yarn.y, drawNeedles, P.yarn.rot); if (P.cap) at(P.cap.x, P.cap.y, drawHat, P.cap.rot, P.cap.s); if (P.bits3) for (const b of P.bits3) if (b.s > 0.05) at(b.x, b.y, () => drawBun(b.s), b.rot || 0); if (P.ufo) at(P.ufo.x, P.ufo.y, drawUfo, P.ufo.rot); snowfall(14, 20); },
  finale(P, n, m) { Object.assign(P.yeti, { hat: 1, mood: 'ilo', hold: null, armL: 0.7, armR: 0.7, tint: '#f4f8ff' }); P.open = true; n.x = 104; m.x = 200; },
  *start(P, n, m) { n.x = view.L - 60; m.x = view.L - 120; m.dir = 1; snd('tuuli', 0.5); yield par(walk(n, 112, 150), walk(m, 208, 200)); m.dir = -1; n.mood = 'viha'; n.look = [0.9, -0.2]; yield* fury(n); yield shiver(P.yeti, 4, 0.6); emit('pisara', 306, FLOOR - 104, 2, { a: 1.5, v: 20 }); n.mood = 'suru'; yield 0.6; },
  hot: P => [
    ...(P.open ? [] : [{ x: 44, y: FLOOR + 62, r: 36, id: 'reppu' }]), { x: 128, y: 62, r: 50, id: 'revontulet' }, { x: 40, y: FLOOR - 42, r: 34, id: 'poro' }, ...(P.cap ? [{ x: P.cap.x, y: P.cap.y - 20, r: 40, id: 'jeti' }] : []), ...(P.yarn ? [{ x: P.yarn.x, y: P.yarn.y - 20, r: 34, id: 'puikot' }] : []),
    { x: 296, y: FLOOR - 66, r: 48, ...(P.cap ? { id: 'jeti' } : { nope: 'karjuu' }) },
  ],
  next: P => (P.cap ? 'jeti' : P.yarn ? 'puikot' : 'reppu'),
  gag: {
    *reppu(P, n, m) {
      yield walk(n, 84, 200); n.dir = -1; n.look = [0.4, 1]; yield 0.2; P.open = true; snd('narina', 0.4, 1.5); n.armR = -0.4; const out = [[drawMug, -60, 0], [drawBoot, 100, 0], [drawFork, 250, 0], [drawPin, 330, 0]]; for (const [f, x] of out) { const j = { f, x: 44, y: FLOOR + 40, rot: 0 }; P.junk.push(j); snd('suhahdus', 0.3, 1.2); n.rot = n.rot ? 0 : -0.2; yield par(hop(j, 130, 0.45, x + 40, view.B + 60), to(j, { rot: 7 }, 0.45)); } n.rot = 0; P.junk = []; snd('metalli', 0.4); snd('lasi', 0.2); // everything but
      m.mood = 'pelko'; yield 0.3; const y = P.yarn = { x: 44, y: FLOOR + 40, rot: 0 }; snd('pop', 0.5); yield par(hop(y, 60, 0.5, 120, FLOOR + 74), to(y, { rot: 3 }, 0.5)); yield to(y, { x: 178, rot: 6.283 }, 0.4, ease.out); y.rot = 0; m.mood = 'ilo'; yield* say(m, 0.5, 'ilo'); yield walk(n, 112, 200); n.dir = 1; // the yarn from the sock
    },
    *puikot(P, n, m) {
      yield walk(m, 178, 200); m.dir = 1; P.yarn = null; m.hold = () => at(-4, 6, drawNeedles, 0, 0.8); n.look = [0.8, 0.3]; m.mood = 'ilo'; const knit = function* (k) { for (let i = 0; i < k; i++) { m.arm = i % 2 ? 0.5 : -0.1; snd('naksu', 0.25, 1.5 + (i % 3) * 0.2); emit('muru', m.x + 26, m.y - 40, 1, { c: '#46bdb4', a: -1.5 }); yield 0.07; } }; yield* knit(16);
      snd('pop', 0.5, 0.7); const c = P.cap = { x: 200, y: FLOOR - 60, rot: 0, s: 0.4 }; yield to(c, { s: 2.1, y: FLOOR - 110 }, 0.4, ease.back); yield to(c, { x: n.x, y: n.y - 20 }, 0.4, ease.in); P.cap = null; n.hide = true; snd('tomahdys', 0.3); yield 0.5; babble(200, 5); yield walk(n, 60, 120); snd('osuma', 0.3); yield walk(n, 112, 120); n.dir = 1; yield* say(m, 0.4, 'ilo', 5); n.hide = false; snd('pop', 0.5); emit('karva', ...chest(n), 5); n.mood = 'tylsa'; // too big
      yield* knit(12); const d = P.cap = { x: 200, y: FLOOR - 60, rot: 0, s: 0.4 }; snd('pop', 0.5, 1.2); m.hold = null; yield to(d, { s: 1.35 }, 0.3, ease.back); snd('hyppy', 0.2); yield hop(d, 40, 0.4, 178, FLOOR + 62); snd('valinta', 0.4); n.mood = 'ilo'; yield* say(m, 0.4, 'ilo'); // just right
    },
    *jeti(P, n, m) {
      const y = P.yeti, c = P.cap; yield walk(n, 160, 200); n.dir = 1; yield to(c, { x: n.x + 30, y: n.y - 70 }, 0.25); yield par(walk(n, 218, 160), to(c, { x: 246 }, 58 / 160, ease.lin), walk(m, 150, 240)); m.dir = 1; y.dir = -1; y.mood = 'viha'; snd('karhu', 0.25, 1.2); y.mouth = 0.6; n.mood = 'pelko'; yield 0.5; n.mood = 'ilo'; y.mouth = 0; snd('hyppy', 0.4); yield par(hop(n, 70, 0.55), to(c, { x: 288, y: FLOOR - 134 }, 0.35)); P.cap = null; y.hat = 1; snd('pop', 0.5); y.mood = 'pelko'; yield 0.6; y.tint = '#f4f8ff'; y.mood = 'ilo'; babble(130, 7, 0.4); emit('tahti', 290, FLOOR - 150, 5); yield hop(y, 16, 0.35); G.shake = 0.15; // only the head was cold
      y.hold = null; P.bits3 = [{ x: 230, y: FLOOR - 82, s: 1 }]; const b0 = P.bits3[0]; yield to(b0, { x: 222, y: FLOOR - 118 }, 0.3); snd('naksu', 0.6); P.bits3 = [0, 1, 2].map(() => ({ x: 222, y: FLOOR - 118, s: 0.6, rot: 0 })); const [a, b, d] = P.bits3; yield par(to(n, { x: 200 }, 0.3), to(m, { x: 128 }, 0.3), to(a, { x: 222, y: FLOOR - 56 }, 0.4), to(b, { x: 166, y: FLOOR - 50 }, 0.4), to(d, { x: 252, y: FLOOR - 92 }, 0.4)); n.mouth = m.mouth = y.mouth = 0.8; yield 0.7; // one for each, so close
      snd('humina', 0.5); snd('syvyys', 0.4); const u = P.ufo = { x: 190, y: view.T - 60, rot: 0 }; yield to(u, { y: 52 }, 0.9, ease.out); n.mouth = m.mouth = y.mouth = 0; n.mood = m.mood = y.mood = 'pelko'; n.look = [0.1, -1]; yield to(P, { beam: 1 }, 0.25); snd('nousu', 0.5); yield 0.3; yield par(...[a, b, d].map((q, i) => to(q, { x: 190, y: 66, rot: 6 + i, s: 0.2 }, 1.1 + i * 0.12, ease.in)), tw(1.3, k => { u.rot = Math.sin(k * 20) * 0.06; n.armL = n.armR = 1.5; }, ease.lin)); a.s = b.s = d.s = 0; snd('nams', 0.5, 1.5); yield to(P, { beam: 0 }, 0.2); yield 0.4;
      babble(700, 7, 0.6); yield par(hop(u, 14, 0.3)); snd('suhahdus', 0.7, 1.4); yield to(u, { x: view.R + 120, y: view.T - 80, rot: 0.4 }, 0.45, ease.in); P.ufo = null; emit('tahti', Math.min(view.R - 20, 340), Math.max(view.T + 30, 20), 3); n.mood = m.mood = y.mood = 'tylsa'; n.armL = n.armR = 0.4; yield 1.2; yield* fury(n); n.mood = m.mood = y.mood = 'ilo'; y.armL = y.armR = 0.8; for (let i = 0; i < 4; i++) { snd('hyppy', 0.2, 1 + i * 0.1); yield par(hop(n, 18, 0.28), hop(m, 18, 0.28), hop(y, 14, 0.28)); } snd('voitto', 0.5); emit('tahti', 180, 160, 14, { v: 200 }); yield 0.8; return true; // well, well
    },
    *revontulet(P, n, m) {
      yield walk(n, 128, 200); n.look = [0.1, -1]; n.mood = 'ilo'; n.armL = n.armR = 1.5; yield 0.3; snd('hyppy', 0.4); yield to(n, { y: 190 }, 0.35, ease.out); P.stir = 1; for (let i = 0; i < 6; i++) { snd('lasi', 0.25, [1, 1.25, 1.5, 2, 1.5, 1.25][i]); emit('nuotti', n.x + (i % 2 ? 40 : -40), 80, 1, { a: -1.5, v: 60, d: 1 }); n.tint = ['#6ff0b0', '#8fd0ff', '#d79cf0'][i % 3]; n.tintK = 0.8; n.puff = 0.8; yield to(n, { x: 128 + (i % 2 ? -26 : 26), y: 180 + (i % 3) * 10, rot: i % 2 ? -0.3 : 0.3 }, 0.28); } // a harp as big as the sky
      n.mood = 'pelko'; snd('naksu', 0.5); P.stir = 0.3; yield 0.3; snd('putoaminen', 0.3); yield to(n, { x: 112, y: FLOOR, rot: 0 }, 0.4, ease.in); snd('lumi', 0.6); emit('poly', n.x, n.y, 10, { c: '#fff' }); yield* land(n, 0.6); P.stir = 0; for (let i = 0; i < 6; i++) { n.tint = ['#6ff0b0', '#8fd0ff', '#d79cf0'][i % 3]; yield 0.12; } yield* say(m, 0.5, 'ilo'); n.tint = null; n.puff = 0; n.mood = 'ilo'; yield 0.3;
    },
    *poro(P, n, m) {
      const d = P.deer; yield walk(n, 118, 160); n.dir = -1; d.chew = false; n.look = [0.6, -0.2]; yield 0.4; n.armR = 0.5; n.mood = 'ilo'; yield to(n, { x: 112, rot: -0.1 }, 0.15); snd('torvi', 0.35, 1.5); n.rot = 0; yield 0.4; babble(320, 5, 0.5); for (let i = 0; i < 3; i++) { yield to(n, { x: 110, rot: -0.1 }, 0.09); snd('torvi', 0.3, [1.2, 1.5, 1.9][i]); yield to(n, { x: 116, rot: 0 }, 0.12); } // the nose works like a horn
      n.mood = 'pelko'; yield to(d, { x: 6 }, 0.35); yield 0.35; snd('torvi', 0.5, 0.7); yield to(d, { x: 44 }, 0.1, ease.in); n.mouth = 1; emit('tahti', 96, FLOOR - 60, 4); snd('boing', 0.5); m.mood = 'pelko'; yield par(to(d, { x: 26 }, 0.4), hop(n, 110, 0.8, 190, FLOOR), to(n, { rot: 6.283 }, 0.8), hop(m, 50, 0.5)); n.rot = n.mouth = 0; snd('lumi', 0.5); yield* land(n, 0.6); d.chew = true; n.dir = -1; yield* say(n, 0.4, 'viha'); yield walk(n, 112, 200); n.dir = 1; // and so does yours
    },
  },
};
