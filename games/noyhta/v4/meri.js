// The third chapter's tap-and-try scenes: 13 the beach, 15 the wreck, 17 inside the whale and 18
// the island. Built as the scenes in kohtaukset.js. An octopus is now the one who takes the bun.
'use strict';
Object.assign(NOPE, {
  *lerppu(n, x) { yield walk(n, x - 6, 200); n.mood = 'ilo'; yield hop(n, 40, 0.4); snd('pruut', 0.6, 0.8); n.sy = 0.7; n.sx = 1.25; n.mood = 'tylsa'; emit('poly', n.x + 50, FLOOR, 4); yield 0.7; yield to(n, { sx: 1, sy: 1 }, 0.2, ease.back); yield* say(n, 0.4, 'viha'); yield walk(n, 112, 200); n.dir = 1; },
  *lukko(n, x) { yield walk(n, x - 56, 200); n.dir = 1; n.armR = 0; n.look = [0.8, 0.8]; for (let i = 0; i < 3; i++) { snd('metalli', 0.3, 1.2 + i * 0.1); yield to(n, { x: x - 50 }, 0.07); yield to(n, { x: x - 58 }, 0.14); } yield* say(n, 0.4, 'viha'); snd('osuma', 0.4); n.rot = 0.3; yield 0.1; n.rot = 0; n.mood = 'pyorys'; yield 0.7; yield walk(n, 112, 200); n.dir = 1; },
});
function above(y, f) { g.save(); g.beginPath(); g.rect(view.L, view.T, view.R - view.L, y - view.T); g.clip(); f(); g.restore(); }
function waves(y, c, h = 7) { ink(3, c); g.beginPath(); for (let x = Math.floor(view.L / 34) * 34; x < view.R + 34; x += 34) { const q = Math.sin(G.t * 1.6 + x / 60) * 3; g.moveTo(x + 4, y + q); g.quadraticCurveTo(x + 13, y - h + q, x + 23, y + q); } g.stroke(); }
const spray = (x, y, n = 12) => emit('pisara', x, y, n, { a: -1.5, v: 260 });

// ==== 13. The beach: a present from the gull, and an arm from the sea
const beach = {
  id: 'ranta', pal: 262,
  setup: () => ({ spade: { x: 88, y: FLOOR + 44, rot: 0.15 }, pump: null, press: 0, duck: { x: 186, y: FLOOR + 48, k: 0, rot: 0 }, castle: 0, crab: { x: 318, y: FLOOR + 50, rot: 0, snap: 0 }, heap: 0, arm: null, octo: null, gull: null, bun: null, wet: 0 }),
  bg() { outdoors('#a9dcec', '#f2d796', '#c9a45c'); oval(300, 96, 30, 30, '#fff2a8', 0); g.fillStyle = '#3f9ac4'; g.fillRect(view.L, 196, view.R - view.L, FLOOR - 196); curve(view.L, 196, W / 2, 195, view.R, 196, 3, '#2f7ba0'); strokes(31, 26, view.L, 208, view.R, 262, 26, 2.5, '#8fd0e8'); shape([[view.L - 9, 282], [60, 276], [180, 285], [300, 277], [view.R + 9, 283], [view.R + 9, FLOOR + 6], [view.L - 9, FLOOR + 6]], '#f2d796', 0); curve(view.L, 281, 180, 277, view.R, 281, 5, '#fff'); strokes(8, 34, view.L, FLOOR, view.R, view.B, 9, 2.5, '#d9b86e'); },
  draw(P) {
    waves(230, '#8fd0e8'); above(270, () => { if (P.arm) at(P.arm.x, 270, () => drawTentacle(P.arm.h, P.arm.hold)); if (P.octo) drawOcto(P.octo); }); at(40, FLOOR + 4, () => drawCastle(P.castle));
  },
  over(P, n, m) {
    if (P.gull) drawGull(P.gull); if (P.bun) at(P.bun.x, P.bun.y, () => drawBun(1)); if (P.heap) at(m.x, FLOOR + 4, drawHeap, 0, 1, P.heap); at(P.duck.x, P.duck.y, () => drawDuck(P.duck.k), P.duck.rot); at(P.spade.x, P.spade.y, drawSpade, P.spade.rot);
    if (P.pump) at(P.pump.x, P.pump.y, () => { drawPumpBar(P.press); drawPump(); }, P.pump.rot || 0); at(P.crab.x, P.crab.y, () => drawCrab(P.crab.snap), P.crab.rot);
  },
  *start(P, n, m) {
    n.x = view.L - 110; m.x = view.L - 50; m.dir = 1; const b = P.gull = newGull(view.R + 60, 90, { fly: 1, hold: bun(1), mood: 'ilo' }); yield par(walk(n, 112, 260), walk(m, 262, 320), glide(b, 214, FLOOR, 1.1)); b.fly = 0; m.dir = -1; yield* cry(b, 2); b.hold = null; P.bun = { x: 178, y: FLOOR - 40 }; yield hop(P.bun, 20, 0.35, 176, FLOOR - 14); // a present
    n.mood = m.mood = 'ilo'; babble(300, 6, 0.5); yield par(hop(n, 20, 0.3), hop(m, 20, 0.3)); const a = P.arm = { x: 196, h: 0, hold: null }; snd('kuplat', 0.4); yield to(a, { h: 78 }, 0.5, ease.back); n.look = [0.9, -0.4]; n.mood = m.mood = 'pelko'; yield 0.35; yield to(P.bun, { x: 176, y: 178 }, 0.12); P.bun = null; a.hold = bun(1); snd('suhahdus', 0.5); yield 0.35; yield to(a, { h: -40 }, 0.3, ease.in); P.arm = null; spray(196, 262); snd('loiskis', 0.6);
    const o = P.octo = newOcto(214, 330, { hold: bun(1) }); yield to(o, { y: 268 }, 0.4, ease.back); yield* say(m, 0.3, 'pelko'); babble(170, 6); for (let i = 0; i < 4; i++) { o.mouth = i % 2 ? 0 : 1; yield 0.13; } yield to(o, { y: 350 }, 0.3, ease.in); P.octo = null; spray(214, 262); b.dir = 1; yield glide(b, view.R + 80, 60, 0.7); P.gull = null; yield* fury(n);
  },
  hot: P => [
    { x: 88, y: FLOOR + 22, r: 32, id: 'lapio' }, { x: 36, y: FLOOR - 26, r: 34, id: 'linna' }, { x: P.crab.x, y: P.crab.y - 14, r: 32, id: 'rapu' },
    P.duck.k ? { x: 190, y: FLOOR + 20, r: 48, id: 'ankka' } : { x: 196, y: FLOOR + 40, r: 36, nope: 'lerppu', at: 186 }, ...(P.pump && !P.duck.k ? [{ x: P.pump.x, y: P.pump.y - 28, r: 34, id: 'pumppu' }] : []),
  ],
  next: P => (P.duck.k ? 'ankka' : P.pump ? 'pumppu' : 'lapio'),
  gag: {
    *lapio(P, n, m) {
      const s = P.spade; yield walk(n, 96, 200); n.dir = 1; n.armR = 0.4; yield to(s, { x: 136, y: FLOOR - 6, rot: -0.5 }, 0.2); m.mood = 'virne'; const first = !P.pump;
      for (let i = 0; i < 5; i++) { snd('hiekka', 0.5, 0.9 + i * 0.05); yield to(s, { rot: -1, y: FLOOR + 4 }, 0.12); emit('muru', 140, FLOOR - 6, 7, { c: '#e9c27a', a: -0.75, v: 330 }); yield to(s, { rot: 0.5, y: FLOOR - 26 }, 0.14); if (first) { m.mood = 'tylsa'; P.heap = 0.25 * (i + 1); } }
      if (first) { // the mouse is under it, and finds something there
        n.mood = 'ilo'; babble(300, 4, 0.4); yield 0.4; n.look = [0.9, 0.2]; n.mood = 'pelko'; for (let i = 0; i < 3; i++) { yield to(P, { heap: 1.35 }, 0.1); snd('hiekka', 0.3, 1.3); yield to(P, { heap: 1.15 }, 0.12); } P.heap = 0; snd('pop', 0.6); emit('muru', m.x, FLOOR - 40, 20, { c: '#e9c27a', v: 260 }); P.pump = { x: m.x, y: FLOOR - 90, rot: 0 }; m.mood = 'pyorys'; yield par(hop(m, 60, 0.6), hop(P.pump, 60, 0.7, 258, FLOOR + 56)); snd('metalli', 0.4); m.mood = 'ilo'; yield* say(m, 0.4);
      } else { snd('loiskis', 0.6); n.mood = 'pelko'; n.mouth = 1; yield tw(1.1, k => { n.y = FLOOR - Math.sin(k * 3.14) * 120; n.rot = Math.sin(k * 25) * 0.2; emit('pisara', n.x + 8, lerp(FLOOR, n.y, Math.random()), 2, { a: -1.5, v: 160 }); }, ease.lin); n.y = FLOOR; n.rot = n.mouth = 0; snd('litsahdus', 0.5); yield* land(n, 0.6); yield* say(m, 0.5, 'ilo', 6); }
      n.armR = 0.4; yield to(s, { x: 88, y: FLOOR + 44, rot: 0.15 }, 0.25); yield walk(n, 112, 200); n.dir = 1;
    },
    *pumppu(P, n, m) {
      const p = P.pump; yield par(walk(n, 236, 220), walk(m, 306, 200)); m.dir = -1; m.mood = 'ilo'; m.arm = 0.5; n.mood = 'ilo'; yield hop(n, 40, 0.35, p.x, FLOOR - 4); // the hose is in the wrong end
      for (let i = 1; i < 5; i++) { yield par(to(P, { press: 1 }, 0.12), to(n, { y: FLOOR + 14, sy: 0.8 }, 0.12)); snd('pruut', 0.3, 1.5 + i * 0.1); if (i > 2) m.mood = 'pelko'; yield par(to(P, { press: 0 }, 0.18), to(n, { y: FLOOR - 4, sy: 1 }, 0.18), to(m, { sx: 1 + i * 0.3, sy: 1 + i * 0.07 }, 0.18, ease.back)); }
      n.mood = 'pelko'; yield* say(m, 0.5, 'pelko', 7); yield hop(n, 30, 0.35, 112, FLOOR); n.dir = 1; yield walk(m, 262, 90); snd('suhahdus', 0.7); emit('poly', 226, FLOOR + 20, 9, { a: 2.9, v: 170 }); yield par(to(m, { sx: 1, sy: 1 }, 0.9), to(P.duck, { k: 1 }, 0.9, ease.back)); // out of the mouse, into the duck
      snd('boing', 0.6); m.mood = 'pyorys'; yield to(m, { rot: 0.3 }, 0.15); yield to(m, { rot: 0 }, 0.3); snd('onnistui', 0.3); n.mood = m.mood = 'ilo'; yield hop(P.duck, 22, 0.35); m.arm = 0; yield* say(n, 0.4, 'ilo');
    },
    *ankka(P, n, m) {
      const d = P.duck; yield walk(n, 132, 220); yield par(hop(n, 50, 0.4, 176, FLOOR + 14), hop(m, 50, 0.45, 226, FLOOR + 14)); m.dir = 1; snd('boing', 0.5); n.mood = m.mood = 'ilo'; n.armR = 1.2; yield 0.5; n.mood = m.mood = 'tylsa'; yield 0.9; // nothing happens on dry land
      n.look = [-0.8, 0.6]; d.rot = 0; snd('narina', 0.4, 1.4); P.crab.snap = 1; yield par(hop(P.crab, 20, 0.45, 128, FLOOR + 50)); P.crab.snap = 0; snd('naksu', 0.7); yield 0.15; snd('pop', 0.6); snd('pruut', 0.7, 0.8); G.shake = 0.3; n.mood = m.mood = 'pelko'; n.mouth = 1; n.armL = n.armR = 1.4; // the crab helps
      const q = [d, n, m].map(o => [o, o.x, o.y]), end = view.R + 130 - 176; yield tw(1.5, k => { for (const [o, x, y] of q) { o.x = x + end * k * k + Math.sin(k * 20) * 14 * (1 - k); o.y = y - Math.min(1, k * 2) * 34 - Math.abs(Math.sin(k * 14)) * 16; } emit('poly', d.x - 56, d.y - 14, 1, { a: 3.1, v: 200 }); if (k > 0.35) emit('pisara', d.x, 270, 1, { a: -1.8, v: 200 }); }, ease.lin); snd('loiskis', 0.6); yield 0.3; return true;
    },
    *linna(P, n, m) {
      yield walk(n, 82, 200); n.dir = -1; n.mood = 'ilo'; snd('hyppy', 0.4); yield hop(n, 40, 0.5, 40, FLOOR - 44); n.dir = 1; n.armL = n.armR = 1.3; snd('torvi', 0.3, 1.3); babble(260, 6, 0.4); yield 0.7; snd('narina', 0.3, 0.7); n.mood = 'pelko'; yield 0.4; snd('hiekka', 0.7); emit('muru', 40, FLOOR - 20, 22, { c: '#e9c27a', v: 200 }); yield par(to(P, { castle: 1 }, 0.15), to(n, { y: FLOOR }, 0.15)); yield* land(n, 0.6); // a king for a moment
      n.armL = n.armR = 0.4; n.mood = 'suru'; n.tint = '#e9c27a'; n.tintK = 0.7; yield 0.6; yield* say(n, 0.4, 'suru'); n.puff = 1.2; snd('suhahdus', 0.4); yield shiver(n, 5, 0.4); emit('muru', ...chest(n), 16, { c: '#e9c27a', v: 220 }); n.tint = null; n.puff = 0; yield par(walk(n, 112, 200), walk(m, 78, 420)); m.dir = -1; for (let i = 0; i < 4; i++) { m.arm = i % 2 ? 0.9 : -0.2; snd('hiekka', 0.4, 1.3); emit('poly', 40, FLOOR - 20, 4, { c: '#f2d796' }); yield to(P, { castle: 0.75 - i * 0.25 }, 0.13); } m.mood = 'ilo'; n.dir = -1; n.mood = 'tylsa'; yield 0.5;
    },
    *rapu(P, n, m) {
      const c = P.crab; yield par(walk(n, 236, 220), walk(m, 196, 200)); n.dir = 1; n.mood = 'ilo'; n.look = [0.8, 0.8]; n.armR = -0.1; babble(320, 4, 0.4); yield 0.4; yield to(c, { snap: 1 }, 0.2); yield 0.4; yield hop(c, 30, 0.25, n.x + 34, n.y - 38); c.snap = 0; snd('naksu', 0.7); n.mood = 'pelko'; n.mouth = 1; n.puff = 1; babble(430, 8, 1); // onto the nose
      for (let i = 0; i < 5; i++) { const x = n.x - 26; snd('hyppy', 0.25, 1.2); yield par(hop(n, 34, 0.24, x), hop(c, 34, 0.24, x + 34)); c.rot = i % 2 ? 0.4 : -0.4; } n.mouth = 0; n.mood = 'viha'; yield to(n, { rot: -0.35 }, 0.15); n.rot = 0.2; c.snap = 0.5; snd('suhahdus', 0.5); yield par(hop(c, 90, 0.7, 318, FLOOR + 50), to(c, { rot: 12.566 }, 0.7)); c.rot = n.rot = n.puff = 0; snd('hiekka', 0.5); for (let i = 0; i < 2; i++) { yield to(c, { snap: 1 }, 0.1); snd('naksu', 0.3, 1.5); yield to(c, { snap: 0 }, 0.1); } yield walk(n, 112, 200); n.dir = 1; yield* say(n, 0.4, 'viha');
    },
  },
};

// ==== 15. The wreck: the octopus hides in a locked chest
const wreck = {
  id: 'hylky', pal: 276,
  setup: () => ({ bell: 0, fish: null, stuck: false, lock: true, lid: 0, clam: 0, horse: { x: 324, y: FLOOR + 52, rot: 0 }, octo: null, ink: 0 }),
  bg() {
    seabed('#2f7ba0', '#d9c08a'); shape([[150, FLOOR - 12], [118, 170], [170, 186], [view.R + 60, 128], [view.R + 60, FLOOR - 12]], '#7a5138', 4); for (const q of [0, 1, 2]) curve(130 + q * 7, 204 + q * 32, 240, 196 + q * 34, view.R + 20, 168 + q * 36, 2.5, '#5a3826'); curve(118, 170, 160, 190, view.R + 20, 134, 9, '#5a3826');
    for (const x of [196, 262, 328]) { oval(x, 220, 15, 15, '#c99a3a', 3.5); oval(x, 220, 9.5, 9.5, '#1d3a4f', 3); } box(152, 40, 13, 150, 3, '#6d4630', 3.5); shape([[166, 52], [250, 72], [226, 100], [244, 132], [166, 146]], '#e6dcc4', 3.5); strokes(4, 18, view.L, FLOOR, view.R, view.B, 10, 2.5, '#b99a62');
  },
  draw(P) { at(12, FLOOR, () => drawBell(P.bell)); at(210, FLOOR + 2, () => { if (P.octo) { g.save(); g.beginPath(); g.rect(-150, -400, 300, 372); g.clip(); drawOcto(P.octo); g.restore(); } drawChest(P.lid, P.lock); }); if (P.fish) drawSword(P.fish); },
  over(P, n, m) { helmets(n, m); at(96, FLOOR + 66, () => drawClam(P.clam)); at(P.horse.x, P.horse.y, drawSeahorse, P.horse.rot); if (P.ink) at(200, 190, () => drawInk(P.ink)); if (P.out) drawOcto(P.out); },
  *start(P, n, m) {
    n.x = 96; n.y = view.T - 40; m.x = 40; m.y = view.T - 100; m.dir = 1; const o = P.out = newOcto(120, FLOOR - 40, { dir: 1, hold: bun(1), up: 0.3 }); yield par(to(o, { x: 210, y: FLOOR - 50 }, 0.8)); P.lock = false; yield to(P, { lid: 1.1 }, 0.2); yield hop(o, 20, 0.35, 210, FLOOR - 4); P.out = null; yield to(P, { lid: 0 }, 0.15); P.lock = true; snd('naksu', 0.6); // in, and the lock shut
    snd('kuplat', 0.4); yield par(to(n, { x: 112, y: FLOOR }, 1.1, ease.out), to(m, { x: 276, y: FLOOR }, 1.3, ease.out)); m.dir = -1; emit('poly', 112, FLOOR, 5, { c: '#d9c08a' }); n.look = [0.8, 0.5]; yield* say(n, 0.5, 'viha');
  },
  hot: P => [
    { x: 34, y: 214, r: 38, id: 'kello' }, { x: 96, y: FLOOR + 46, r: 36, id: 'simpukka' }, { x: 322, y: FLOOR + 10, r: 38, id: 'merihevonen' }, P.lock ? { x: 212, y: FLOOR - 24, r: 38, nope: 'lukko', at: 210 } : { x: 212, y: FLOOR - 24, r: 40, id: 'arkku' },
    ...(P.stuck ? [{ x: P.fish.x + 66, y: P.fish.y, r: 42, id: 'miekkakala' }] : []),
  ],
  next: P => (P.stuck ? 'miekkakala' : P.lock ? 'kello' : 'arkku'),
  gag: {
    *kello(P, n, m) {
      const ring = function* (v) { snd('gongi', v); for (let i = 0; i < 4; i++) yield to(P, { bell: (i % 2 ? -0.5 : 0.5) / (1 + i * 0.4) }, 0.12); yield to(P, { bell: 0 }, 0.12); };
      yield walk(n, 78, 200); n.dir = -1; n.armR = 1.2; yield* ring(0.5); n.mood = 'ilo'; yield 0.2;
      if (P.lock && !P.stuck) { // somebody was asleep in there
        const f = P.fish = { x: 262, y: 220, rot: 0, dir: -1 }; snd('halytys', 0.3, 1.2); m.mood = 'pelko'; yield 0.25; n.dir = 1; n.mood = 'pelko'; f.x = 270; yield to(f, { x: 214, y: 214 }, 0.45); yield 0.5; snd('suhahdus', 0.6); yield par(to(f, { x: 44, y: 226 }, 0.4, ease.in), to(n, { sy: 0.5, sx: 1.3 }, 0.2)); n.sy = n.sx = 1; f.dir = 1; f.x = 34; yield 0.25; snd('suhahdus', 0.6);
        yield par(to(f, { x: 150, y: 152 }, 0.35, ease.in), hop(n, 26, 0.35, 104)); snd('puu', 0.7); G.shake = 0.2; f.mood = 'pyorys'; emit('muru', 150, 152, 8, { c: '#6d4630' }); snd('jousi', 0.5); yield tw(0.8, k => { f.rot = Math.sin(k * 40) * 0.2 * (1 - k); }, ease.lin); // stuck in the mast
        Object.assign(f, { rot: 0, x: 154 }); P.stuck = true; const at0 = f.x; f.x = at0; yield* say(n, 0.4, 'ilo');
      } else { snd('ketju', 0.4); yield 0.2; n.mood = 'pelko'; n.look = [-0.3, -1]; snd('kaiku', 0.3); yield tw(1.1, k => { n.x = 78 + Math.sin(k * 70) * 7 * (1 - k); n.sx = 1 + Math.sin(k * 60) * 0.15 * (1 - k); }, ease.lin); n.x = 78; n.sx = 1; n.mood = 'pyorys'; yield 0.7; } // the whole hero rings
      yield walk(n, 112, 200); n.dir = 1;
    },
    *miekkakala(P, n, m) {
      const f = P.fish; P.stuck = false; yield walk(n, 60, 220); n.dir = 1; snd('hyppy', 0.3); yield hop(n, 20, 0.35, 20, 216); n.armR = 0.4; for (let i = 0; i < 3; i++) { snd('narina', 0.4, 0.8 + i * 0.2); yield par(to(n, { rot: -0.3 }, 0.25), to(f, { x: 150 }, 0.25)); yield par(to(n, { rot: 0 }, 0.1), to(f, { x: 154 }, 0.1)); }
      snd('pop', 0.7); yield par(to(f, { x: 116, rot: -6.283 }, 0.4), hop(n, 40, 0.6, 24, FLOOR)); f.rot = 0; f.mood = 'viha'; yield* land(n, 0.6); n.mood = 'pelko'; yield walk(n, 164, 330); n.dir = -1; f.dir = 1; yield to(f, { x: 60, y: FLOOR - 24 }, 0.4); yield 0.5; n.mouth = 1; m.mood = 'pelko'; snd('suhahdus', 0.7); // right in front of the chest
      yield par(to(f, { x: 200, y: FLOOR - 18 }, 0.35, ease.in), hop(n, 120, 0.7, 112, FLOOR)); snd('metalli', 0.7); snd('naksu', 0.6); emit('tahti', 206, FLOOR - 20, 6); P.lock = false; n.mouth = 0; n.dir = 1; yield 0.4; f.mood = 'pyorys'; f.dir = -1; yield to(f, { x: 60, y: 190 }, 0.5); yield to(f, { x: view.L - 40, y: 150 }, 0.5); P.fish = null; snd('onnistui', 0.3); n.mood = m.mood = 'ilo'; yield par(hop(n, 24, 0.35), hop(m, 24, 0.35));
    },
    *arkku(P, n, m) {
      yield par(walk(n, 146, 200), walk(m, 284, 200)); n.dir = 1; m.dir = -1; n.armR = 1; snd('narina', 0.5, 0.7); yield to(P, { lid: 0.3 }, 0.4); const o = P.octo = newOcto(0, 10, { hold: bun(1) }); n.look = [0.8, 0.3]; yield 0.4; snd('pop', 0.6); yield par(to(P, { lid: 1.5 }, 0.15, ease.back), to(o, { y: -24, up: 1 }, 0.3, ease.back)); n.mood = m.mood = 'pelko'; n.puff = 1; babble(170, 6); yield 0.5; n.mood = 'viha'; n.puff = 0; n.armL = n.armR = 1.2; yield 0.4;
      o.mouth = 1; snd('litsahdus', 0.7); snd('pruut', 0.5); yield to(P, { ink: 0.5 }, 0.35); P.octo = null; P.out = newOcto(210, 200, { dir: 1, hold: bun(1), up: 1 }); n.tint = '#2b2530'; n.tintK = 0.9; yield par(to(P, { ink: 1 }, 0.9), to(P.out, { x: view.R + 90, y: 130 }, 0.9, ease.in)); P.ink = 0; P.out = null; n.mood = m.mood = 'tylsa'; yield 0.9; snd('kuplat', 0.4); n.puff = 1; yield shiver(n, 4, 0.3); emit('poly', ...chest(n), 9, { c: '#3a3048' }); n.tint = null; n.puff = 0; yield* fury(n); // blacker than before
      yield par(to(n, { x: view.R + 80, y: 190, rot: 1.1 }, 0.9, ease.in), to(m, { x: view.R + 120, y: 200, rot: -0.9 }, 1, ease.in)); yield 0.2; return true;
    },
    *simpukka(P, n, m) {
      yield walk(n, 96, 200); n.look = [0.3, 1]; snd('narina', 0.3); yield to(P, { clam: 1 }, 0.4); n.mood = 'ilo'; yield 0.4; n.armL = n.armR = -0.6; yield to(n, { y: FLOOR + 34, rot: 0.3 }, 0.3); yield 0.2; P.clam = 0.12; snd('puu', 0.7); n.mood = 'pelko'; n.mouth = 1; babble(420, 6, 1); for (let i = 0; i < 4; i++) { yield to(n, { rot: 0.3 - (i % 2 ? 0 : 0.5), sy: 1.2 }, 0.13); snd('narina', 0.25, 1.2 + i * 0.15); } // it bites
      yield* say(m, 0.5, 'ilo', 6); P.clam = 1; snd('pop', 0.6); n.mouth = 0; yield par(hop(n, 110, 0.8, 112, FLOOR), to(n, { rot: -6.283, sy: 1 }, 0.8)); n.rot = 0; yield* land(n); for (let i = 0; i < 3; i++) { P.clam = 0.7; yield 0.1; P.clam = 0.1; snd('puu', 0.4, [1, 1.3, 1.6][i]); yield 0.16; } P.clam = 0; yield* say(n, 0.4, 'viha'); // and applauds itself
    },
    *merihevonen(P, n, m) {
      const h = P.horse; yield walk(m, 214, 200); yield par(walk(n, 280, 220)); m.dir = 1; snd('hyppy', 0.4); n.mood = 'ilo'; yield hop(n, 60, 0.45, 326, FLOOR - 26); n.dir = -1; yield 0.4; n.mood = 'pelko'; n.armL = n.armR = 1.4; babble(330, 9, 0.8); // a rodeo
      const x0 = h.x, y0 = h.y; yield tw(2.2, k => { const q = Math.sin(k * 3.14), a = Math.sin(k * 42); h.x = x0 - q * 130 + a * 9; h.y = y0 - q * 90 - Math.abs(a) * 20; h.rot = a * 0.4; n.x = h.x + 2 + a * 14; n.y = h.y - 76; n.rot = -a * 0.5; if (Math.random() < 0.08) snd('boing', 0.2, 1.3); }, ease.lin); Object.assign(h, { x: x0, y: y0, rot: 0 }); snd('jousi', 0.5); yield par(hop(n, 70, 0.7, 150, FLOOR), to(n, { rot: -6.283 }, 0.7)); n.rot = 0; snd('tomahdys', 0.4); yield* faint(n); yield walk(n, 112, 200); n.dir = 1;
    },
  },
};

// ==== 17. Inside the whale: the way out is up
const belly = {
  id: 'valas', pal: 254,
  setup: () => ({ barrel: { x: 38, y: FLOOR + 2, rot: 0 }, ready: false, uvula: 0, pepper: null, paper: 0, octo: null, lit: -1 }),
  bg() {
    walls('#b8486a', '#d9627e', '#8c2f4e'); for (let i = 0, x = Math.floor(view.L / 70) * 70 - 8; x < view.R; x += 70, i++) for (const [w, c] of [[17, INK], [11, '#f6e6d8']]) curve(x, view.T - 10, x - 34, 150, x + 4, FLOOR - 16, w, c); for (const x of [190]) { oval(x, view.T + 2, 44, 22, '#5a1f38', 4); } strokes(6, 30, view.L, FLOOR + 2, view.R, view.B, 18, 3, '#c24d6b');
    g.fillStyle = 'rgba(120,200,220,.55)'; g.beginPath(); g.ellipse(250, FLOOR + 60, 84, 15, 0, 0, 7); g.fill();
  },
  draw(P) { at(190, view.T, () => drawUvula(P.uvula)); if (P.octo) drawOcto(P.octo); if (P.lit >= 0) { const x = 62 + P.lit * 70 - 0; curve(x, view.T - 10, x - 34, 150, x + 4, FLOOR - 16, 11, '#ffe14d'); } at(P.barrel.x, P.barrel.y, () => drawBarrel(P.barrel.rot)); at(320, FLOOR + 2, () => drawOldMan(P)); },
  over(P) { if (P.pepper) at(P.pepper.x, P.pepper.y, () => drawPepper(P.pepper.tilt), P.pepper.rot || 0); },
  *start(P, n, m) {
    n.x = 112; n.y = view.T - 60; m.x = 254; m.y = view.T - 130; n.mood = m.mood = 'pelko'; n.mouth = 1; yield par(to(n, { y: FLOOR, rot: 6.283 }, 0.7, ease.in), to(m, { y: FLOOR, rot: -6.283 }, 0.85, ease.in)); n.rot = m.rot = n.mouth = 0; snd('litsahdus', 0.6); yield* land(n, 0.6); m.dir = -1; const o = P.octo = newOcto(70, FLOOR - 6, { dir: 1, hold: bun(1) }); babble(170, 5); n.dir = -1; yield 0.6;
    yield to(o, { x: 128, y: 190, up: 1 }, 0.5); snd('suhahdus', 0.5); yield to(o, { x: 190, y: view.T - 40, sx: 0.5, sy: 1.5 }, 0.6, ease.in); snd('pop', 0.6); P.octo = null; n.dir = 1; n.look = [0.8, -1]; yield* fury(n); // it knows the way
  },
  hot: P => [
    P.ready ? { x: 190, y: 140, r: 44, id: 'kitapurje' } : { x: 190, y: 140, r: 40, nope: 'ylos', at: 190 }, { x: 320, y: FLOOR - 50, r: 42, id: 'vaari' }, { x: 62, y: 172, r: 38, id: 'kylkiluut' },
    ...(P.ready ? [] : [{ x: P.barrel.x, y: FLOOR - 24, r: 34, id: 'tynnyri' }]), ...(P.pepper ? [{ x: P.pepper.x, y: P.pepper.y - 26, r: 34, id: 'pippuri' }] : []),
  ],
  next: P => (P.pepper ? 'pippuri' : P.ready ? 'kitapurje' : 'tynnyri'),
  gag: {
    *tynnyri(P, n, m) {
      const b = P.barrel; yield walk(n, 72, 200); n.dir = -1; snd('hyppy', 0.3); yield hop(n, 40, 0.4, 38, FLOOR - 50); n.dir = 1; n.mood = 'ilo'; yield 0.3; n.mood = 'pelko'; n.armL = n.armR = 1.2; snd('rullaus', 0.5); // it rolls, the wrong way first
      const roll = (x, d) => { const x0 = b.x, r0 = b.rot; return tw(d, k => { b.x = lerp(x0, x, k); b.rot = r0 + (b.x - x0) / 26; n.x = b.x; n.y = FLOOR - 50; n.walk = -b.rot * 4; n.rot = Math.sin(k * 20) * 0.15; }); }; yield roll(20, 0.3); yield roll(212, 1.3); m.mood = 'pelko'; snd('osuma', 0.5); emit('tahti', 236, FLOOR - 40, 5); yield par(hop(m, 70, 0.6, 254)); yield roll(190, 0.4); b.rot = 0; n.rot = n.walk = 0; P.ready = true; snd('puu', 0.5); m.mood = 'virne'; // on end, under the thing that hangs there
      yield 0.2; yield hop(n, 30, 0.45, 112, FLOOR); n.dir = 1; n.look = [0.8, -1]; yield* say(n, 0.4, 'ilo');
    },
    *kitapurje(P, n, m) {
      const top = FLOOR - 50; yield walk(n, 146, 200); snd('hyppy', 0.3); yield hop(n, 36, 0.4, 176, top); n.mood = 'viha'; n.dir = 1; for (let i = 0; i < 4; i++) { n.armR = 1.4; yield 0.07; n.armR = 0.6; snd('osuma', 0.4, 1 + i * 0.08); yield par(to(P, { uvula: -0.16 - i * 0.05 }, 0.14), hop(n, 8, 0.14)); yield to(P, { uvula: 0 }, 0.14); } n.mood = 'ilo'; yield to(P, { uvula: -0.42 }, 0.3); n.look = [0.2, -0.9]; yield 0.15; n.mood = 'pelko';
      yield to(P, { uvula: 0.12 }, 0.18, ease.in); snd('boing', 0.7); yield par(hop(n, 50, 0.6, 84, FLOOR), to(n, { rot: -6.283 }, 0.6), to(P, { uvula: 0 }, 0.6, ease.back)); n.rot = 0; yield* land(n, 0.6); if (P.pepper) { n.mood = 'pyorys'; yield 0.8; } else { // the boxing bag hits back; and the whale hiccups
        for (let i = 0; i < 3; i++) { snd('royhtays', 0.3, 1.5); G.shake = 0.25; yield par(hop(n, 30, 0.3), hop(m, 30, 0.3), hop(P.barrel, 18, 0.3)); yield 0.25; } P.pepper = { x: 222, y: view.T - 20, tilt: 0, rot: 0 }; snd('putoaminen', 0.4); yield par(to(P.pepper, { y: FLOOR - 60, rot: 5 }, 0.5, ease.in)); m.mood = 'pyorys'; snd('puu', 0.6); yield par(hop(P.pepper, 40, 0.5, 196, FLOOR + 58), to(P.pepper, { rot: 6.283 }, 0.5), to(m, { sy: 0.7 }, 0.1)); P.pepper.rot = 0; m.sy = 1; } // something it once ate
      yield walk(n, 112, 200); n.dir = 1;
    },
    *pippuri(P, n, m) {
      const p = P.pepper; yield walk(n, 118, 200); n.dir = 1; n.armR = 0.7; yield to(p, { x: n.x + 44, y: n.y - 54 }, 0.3); n.mood = 'ilo'; for (let i = 0; i < 6; i++) { p.tilt = i % 2 ? 0.4 : -0.4; snd('rouske', 0.35, 1.3); emit('poly', p.x, p.y - 40, 5, { c: '#6b6472', v: 120, d: 1.6 }); yield 0.13; } yield to(p, { x: 170, y: FLOOR + 58, tilt: 0 }, 0.25);
      n.mood = 'suru'; n.mouth = 0.8; yield 0.4; n.mouth = 0; n.mood = 'tylsa'; yield 0.6; m.mouth = 1; m.mood = 'pelko'; yield 0.4; m.mouth = 0; m.mood = 'virne'; yield 0.4; P.paper = 1; yield 0.6; // everybody nearly sneezes
      n.mood = m.mood = 'pelko'; snd('syvyys', 0.6); for (let i = 0; i < 3; i++) { G.shake = 0.35; yield par(to(n, { sy: 1.25, sx: 0.85 }, 0.4), to(m, { sy: 1.25, sx: 0.85 }, 0.4), to(P, { uvula: (i % 2 ? 0.2 : -0.2) }, 0.4)); n.sy = m.sy = n.sx = m.sx = 1; } yield 0.3;
      snd('pruut', 0.7, 0.6); snd('loiskis', 0.8); G.shake = 0.8; for (let i = 0; i < 3; i++) spray(100 + i * 80, FLOOR, 14); n.mouth = 1; yield par(to(n, { x: 180, y: view.T - 90, rot: 9 }, 0.6, ease.in), to(m, { x: 210, y: view.T - 60, rot: -9 }, 0.7, ease.in), to(P.barrel, { y: FLOOR - 70, rot: 1 }, 0.7)); snd('pop', 0.7); yield to(P.barrel, { y: FLOOR + 2, rot: 0 }, 0.2, ease.in); P.paper = 0; yield 0.8; return true; // but only the whale does; the old man reads on
    },
    *kylkiluut(P, n, m) {
      yield walk(n, 76, 200); n.dir = 1; n.armL = n.armR = 1; n.mood = 'ilo'; const at_ = [84, 154, 224]; for (const [i, k] of [[0, 1], [1, 1.25], [2, 1.5], [1, 1.25], [0, 1], [2, 1.5], [2, 1.5]].entries()) { yield hop(n, 26, 0.22, at_[k[0]] - 8); P.lit = k[0]; snd('puu', 0.6, k[1]); emit('nuotti', at_[k[0]], 170, 1, { a: -1.5, v: 60, d: 1 }); m.dir = i % 2 ? 1 : -1; yield 0.08; P.lit = -1; } m.mood = 'ilo'; m.dir = -1; yield 0.2; // the ribs are in tune
      snd('syvyys', 0.4, 1.6); n.mood = m.mood = 'pelko'; G.shake = 0.5; yield tw(0.9, k => { n.rot = Math.sin(k * 40) * 0.4 * (1 - k); m.rot = -n.rot; }, ease.lin); n.rot = m.rot = 0; yield* say(n, 0.4, 'ilo'); yield walk(n, 112, 200); n.dir = 1; // the whale is ticklish
    },
    *vaari(P, n, m) {
      yield walk(m, 176, 200); yield walk(n, 262, 200); n.dir = 1; m.dir = 1; n.mood = 'ilo'; n.look = [0.9, 0]; yield* say(n, 0.6, 'ilo', 5); yield 0.5; P.paper = 1; n.mood = 'tylsa'; yield 0.7; n.armL = n.armR = 1.4; babble(330, 9, 0.6); for (let i = 0; i < 4; i++) { n.dir *= -1; yield hop(n, 30, 0.25); } n.dir = 1; n.armL = n.armR = 0.4; yield 0.4; // nothing impresses him
      n.armR = 0.3; yield 0.2; P.paper = 0; babble(120, 3); yield 0.4; snd('suhahdus', 0.5); P.paper = 0.6; yield 0.08; P.paper = 0; snd('osuma', 0.5); n.sy = 0.7; n.mood = 'pyorys'; emit('tahti', n.x, n.y - 90, 4); yield to(n, { sy: 1 }, 0.3, ease.back); yield* say(m, 0.5, 'ilo', 6); yield 0.3; yield walk(n, 112, 220); n.dir = 1; n.mood = 'viha';
    },
  },
};

// ==== 18. The island: the end of the third chapter
const island = {
  id: 'saari', pal: 292,
  setup: () => ({ palm: 0, octo: newOcto(240, 148, { hold: bun(1) }), nut: null, halves: null, bottle: { x: 44, y: FLOOR + 40, rot: -0.2 }, note: 0, fin: { x: 318, y: FLOOR + 84, fish: 0, rot: 0 }, turtle: null, bits3: null, sway: 0 }),
  bg() {
    outdoors('#ffd9a0', '#3f9ac4', '#2f7ba0'); oval(84, 190, 40, 40, '#fff2c0', 0); g.fillStyle = '#3f9ac4'; g.fillRect(view.L, 214, view.R - view.L, view.B - 214); curve(view.L, 214, W / 2, 213, view.R, 214, 3, '#2f7ba0'); strokes(31, 40, view.L, 226, view.R, view.B, 26, 2.5, '#8fd0e8');
    shape([[-60, FLOOR + 40], [20, FLOOR - 14], [180, FLOOR - 24], [340, FLOOR - 14], [420, FLOOR + 40], [330, FLOOR + 62], [180, FLOOR + 68], [30, FLOOR + 62]], '#f2d796', 4, true); strokes(8, 20, 30, FLOOR - 6, 320, FLOOR + 48, 9, 2.5, '#d9b86e');
  },
  draw(P) { if (P.turtle) drawTurtleAt(P.turtle); at(236, FLOOR, () => drawPalm(P.palm)); if (P.octo.y < 200) drawOcto({ ...P.octo, x: P.octo.x + P.palm * 26 }); at(236 + P.palm * 26, FLOOR - 146, drawLeaves); if (P.octo.y >= 200) drawOcto(P.octo); },
  over(P) {
    waves(FLOOR + 92, '#8fd0e8'); at(P.bottle.x, P.bottle.y, drawBottle, P.bottle.rot); if (P.note) at(92, FLOOR - 126, () => { box(-26, -30 * P.note, 52, 60 * P.note, 3, '#fff6e2', 3); if (P.note === 1) { drawBun(0.8); curve(-18, 22, 0, 18, 18, 22, 3, '#d8483e'); } }); at(P.fin.x, P.fin.y, () => { if (P.fin.fish) drawFish(1); else drawFin(); }, P.fin.rot);
    if (P.nut) at(P.nut.x, P.nut.y, () => drawNut(), P.nut.rot); if (P.halves) for (const h of P.halves) at(h.x, h.y, () => drawNut(1), h.rot); if (P.bits3) for (const b of P.bits3) if (b.s > 0.05) at(b.x, b.y, () => drawBun(b.s, b.side));
  },
  finale(P, n, m) { P.octo = newOcto(262, FLOOR, { mood: 'ilo', up: 1 }); P.turtle = { x: 24, y: FLOOR - 34, mouth: 0, shut: true }; n.x = 120; m.x = 190; },
  *start(P, n, m) {
    n.x = 84; m.x = 150; n.y = m.y = view.T - 80; n.mood = m.mood = 'pelko'; n.mouth = 1; yield par(to(n, { x: 112, y: FLOOR, rot: 6.283 }, 0.7, ease.in), to(m, { x: 292, y: FLOOR, rot: 6.283 }, 0.9, ease.in)); n.rot = m.rot = n.mouth = 0; snd('hiekka', 0.7); emit('poly', n.x, FLOOR, 9, { c: '#f2d796' }); m.dir = -1; yield* land(n, 0.7); n.mood = m.mood = 'tylsa'; yield 0.5; babble(170, 6); for (let i = 0; i < 4; i++) { P.octo.mouth = i % 2 ? 0 : 1; yield 0.13; } n.look = [0.8, -0.9]; yield* fury(n);
  },
  hot: P => [
    { x: 44, y: FLOOR + 38, r: 34, id: 'pullo' }, { x: 316, y: FLOOR + 66, r: 34, id: 'eva' }, { x: 230, y: FLOOR - 60, r: 34, id: 'palmu' },
    ...(P.octo.y < 200 ? [{ x: 240, y: 96, r: 42, nope: 'ylos', at: 214 }] : [{ x: P.octo.x, y: P.octo.y - 46, r: 44, id: 'mustekala' }]), ...(P.halves && P.octo.y < 200 ? [{ x: 172, y: FLOOR + 40, r: 32, id: 'kookos' }] : []),
  ].filter(h => !(h.id === 'palmu' && P.octo.y >= 200)),
  next: P => (P.octo.y >= 200 ? 'mustekala' : P.halves ? 'kookos' : 'palmu'),
  gag: {
    *palmu(P, n, m) {
      yield walk(n, 194, 200); n.dir = 1; n.armR = 0.4; n.mood = 'viha'; for (let i = 0; i < 4; i++) { snd('narina', 0.3, 0.8 + i * 0.12); yield par(to(P, { palm: i % 2 ? -0.5 : 0.5 }, 0.16), to(n, { rot: i % 2 ? -0.12 : 0.12 }, 0.16)); P.octo.mood = 'pelko'; } n.rot = 0; yield to(P, { palm: 0 }, 0.3, ease.back); P.octo.mood = 'virne'; n.look = [0.4, -1]; yield 0.3; const c = P.nut = { x: 210, y: 158, rot: 0 }; snd('putoaminen', 0.3, 1.3); yield to(c, { x: n.x + 2, y: n.y - 112 }, 0.35, ease.in); snd('puu', 0.8); n.sy = 0.6; n.sx = 1.3; n.mood = 'pyorys'; emit('tahti', n.x, n.y - 90, 6);
      yield par(hop(c, 40, 0.45, 172, FLOOR + 36), to(c, { rot: -8 }, 0.45), to(n, { sx: 1, sy: 1 }, 0.3, ease.back)); if (!P.halves) { snd('naksu', 0.7); emit('pisara', 172, FLOOR + 36, 8); P.nut = null; P.halves = [{ x: 158, y: FLOOR + 38, rot: -0.15 }, { x: 188, y: FLOOR + 42, rot: 0.2 }]; } else { snd('hyppy', 0.3); yield to(c, { x: view.L - 40, rot: -20 }, 0.7); P.nut = null; } yield* say(m, 0.6, 'ilo', 6); yield* say(n, 0.4, 'viha'); yield walk(n, 112, 200); n.dir = 1; // in two, as hard as the head
    },
    *kookos(P, n, m) {
      const [a, b] = P.halves, o = P.octo; yield walk(n, 140, 200); n.dir = 1; n.armL = n.armR = 0.3; yield par(to(a, { x: n.x + 30, y: n.y - 52, rot: 1.57 }, 0.3), to(b, { x: n.x + 58, y: n.y - 52, rot: -1.57 }, 0.3)); n.mood = 'tylsa'; yield 0.2; const clop = function* (i) { a.x += 9; b.x -= 9; snd('puu', 0.55, i % 4 === 3 ? 1.7 : 1.25); emit('nuotti', n.x + 44, n.y - 70, 1, { a: -1.5, v: 60, d: 1 }); yield 0.09; a.x -= 9; b.x += 9; }; // a horse, or a drum
      for (let i = 0; i < 4; i++) { yield* clop(i); yield 0.14; } o.mood = 'ilo'; n.mood = 'ilo'; m.mood = 'ilo'; for (let i = 0; i < 6; i++) { yield* clop(i); o.up = i % 2; o.dir *= -1; m.dir *= -1; yield par(hop(o, 14, 0.17), hop(m, 16, 0.17), to(n, { rot: i % 2 ? 0.1 : -0.1 }, 0.17)); } n.rot = 0; o.dir = -1; m.dir = -1; snd('suhahdus', 0.4); snd('lasku', 0.3); yield to(o, { y: 190, up: 0.6 }, 0.3); yield to(o, { x: 208, y: FLOOR }, 0.4, ease.in); // it cannot stay up there
      yield par(to(a, { x: 158, y: FLOOR + 38, rot: -0.15 }, 0.25), to(b, { x: 188, y: FLOOR + 42, rot: 0.2 }, 0.25)); for (let i = 0; i < 5; i++) { snd('pop', 0.35, [1, 1.25, 1.5, 1.25, 2][i]); o.up = i % 2 ? 0.2 : 1; n.armL = i % 2 ? 1.4 : -0.3; n.armR = i % 2 ? -0.3 : 1.4; m.arm = i % 2; yield par(hop(o, 16, 0.24), hop(n, 20, 0.24), hop(m, 20, 0.24)); } o.up = 0; yield walk(n, 112, 200); n.dir = 1; o.mood = 'virne'; yield* say(n, 0.3, 'viha');
    },
    *mustekala(P, n, m) {
      const o = P.octo; yield par(walk(n, 130, 200), walk(m, 280, 200)); n.dir = 1; m.dir = -1; o.dir = -1; yield* fury(n); o.mood = 'suru'; o.hold = null; P.bits3 = [{ x: o.x - 46, y: o.y - 58, s: 1 }]; babble(180, 6); yield 0.7; const t = P.bits3[0]; yield to(t, { x: 176, y: FLOOR - 100 }, 0.4); n.armL = n.armR = 0.4; n.mood = 'tylsa'; yield 0.7; // it only wanted company
      yield par(to(o, { x: 196, up: 0.7 }, 0.4), walk(m, 236, 200)); n.mood = 'pelko'; snd('pop', 0.4); yield par(to(n, { sx: 0.75, sy: 1.1, x: 146 }, 0.2), to(m, { sx: 0.75, sy: 1.1 }, 0.2)); m.mood = 'pelko'; o.mood = 'ilo'; snd('narina', 0.3, 1.4); yield 0.9; yield par(to(n, { sx: 1, sy: 1, x: 126 }, 0.25, ease.back), to(m, { sx: 1, sy: 1, x: 262 }, 0.25, ease.back)); n.mood = m.mood = 'ilo'; o.up = 0; snd('naksu', 0.6); P.bits3 = [{ ...t, side: -1 }, { ...t, side: 1 }]; const [a, b] = P.bits3; yield par(to(a, { x: 166, y: FLOOR - 58 }, 0.4), to(b, { x: 230, y: FLOOR - 40 }, 0.4)); n.mouth = m.mouth = 0.8; yield 0.5; // a hug with every arm, and a half for each
      n.mouth = m.mouth = 0; snd('syvyys', 0.6); G.shake = 0.7; n.mood = m.mood = o.mood = 'pelko'; const q = P.turtle = { x: -40, y: FLOOR + 130, mouth: 0 }; yield 0.7; spray(20, FLOOR + 50, 14); snd('loiskis', 0.6); yield to(q, { x: 14, y: FLOOR - 34 }, 0.7, ease.back); n.dir = -1; yield 0.7; q.mouth = 1; yield 0.3; snd('suhahdus', 0.6); yield par(to(a, { x: 50, y: FLOOR - 30 }, 0.25, ease.in), to(b, { x: 50, y: FLOOR - 30 }, 0.32, ease.in)); a.s = b.s = 0; q.mouth = 0; snd('nams', 0.7); for (let i = 0; i < 3; i++) { yield 0.15; q.mouth = i % 2 ? 0 : 0.3; } q.mouth = 0; // the island was hungry
      n.mood = m.mood = o.mood = 'tylsa'; yield 0.9; snd('royhtays', 0.7, 0.7); q.mouth = 1; yield 0.5; q.mouth = 0; q.shut = true; n.mood = 'ilo'; babble(260, 8, 0.4); m.mood = o.mood = 'ilo'; n.dir = 1; o.up = 1; for (let i = 0; i < 4; i++) { snd('hyppy', 0.2, 1 + i * 0.1); yield par(hop(n, 18, 0.28), hop(m, 18, 0.28), hop(o, 18, 0.28), to(q, { y: FLOOR - 34 + (i % 2) * 8 }, 0.28)); } snd('voitto', 0.5); emit('tahti', 180, 160, 14, { v: 200 }); yield 0.8; return true;
    },
    *pullo(P, n, m) {
      const b = P.bottle; yield walk(n, 78, 200); n.dir = -1; yield to(b, { x: 88, y: FLOOR - 60, rot: -1.2 }, 0.3); n.dir = 1; snd('pop', 0.6, 1.4); b.rot = 0.4; yield 0.2; snd('suhahdus', 0.3); yield to(P, { note: 1 }, 0.3, ease.back); n.look = [0.2, -1]; n.mood = 'ilo'; babble(320, 6, 0.6); yield 1.1; n.mood = 'suru'; yield* say(n, 0.6, 'suru'); n.mood = 'viha'; n.mouth = 1; yield to(P, { note: 0.3 }, 0.15); P.note = 0; snd('rouske', 0.6); emit('muru', n.x + 10, n.y - 60, 8, { c: '#fff6e2' }); n.mouth = 0; yield 0.4; // only a picture of a bun; eaten all the same
      n.mood = 'tylsa'; yield 0.4; snd('royhtays', 0.4); yield hop(b, 60, 0.5, 44, FLOOR + 40); b.rot = -0.2; yield walk(n, 112, 200); n.dir = 1;
    },
    *eva(P, n, m) {
      const f = P.fin; yield walk(m, 196, 240); m.dir = 1; m.mood = n.mood = 'pelko'; yield walk(n, 256, 110); n.dir = 1; n.look = [0.7, 1]; babble(300, 4, 1); snd('syvyys', 0.3); yield to(f, { x: 340 }, 0.4); yield to(f, { x: 300 }, 0.6); yield 0.3; spray(300, FLOOR + 80, 12); snd('loiskis', 0.6); f.fish = 1; f.rot = -0.4; n.puff = 1; n.mouth = 1; yield hop(f, 110, 0.8, 318, FLOOR + 84); n.puff = n.mouth = 0; n.mood = 'tylsa'; f.rot = 0; yield 0.8; // a very small shark
      n.mood = 'ilo'; babble(330, 7, 0.5); n.rot = -0.2; yield 0.5; n.rot = 0; snd('litsahdus', 0.5); emit('pisara', 290, FLOOR + 40, 14, { a: -2.3, v: 260 }); n.tint = '#8fd0e8'; n.tintK = 0.4; n.mood = 'suru'; yield 0.7; f.fish = 0; yield* say(m, 0.4, 'ilo', 5); n.tint = null; yield walk(n, 112, 200); n.dir = 1;
    },
  },
};
function drawTurtleAt(t) { at(t.x, t.y, () => drawTurtle(t)); }
