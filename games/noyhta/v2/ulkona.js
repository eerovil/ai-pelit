// The outdoor tap-and-try scenes: 7 the yard, 9 the bus stop, 11 the bakery and 12 the roof.
// They work like the ones in kohtaukset.js. The mouse is a friend now: it stands at sc.pal and
// walks back there after every gag (playGag in peli.js), so a gag may leave it anywhere.
'use strict';
function* cheer(n, m) { n.mood = m.mood = 'ilo'; babble(260, 6, 0.4); for (let i = 0; i < 2; i++) yield par(hop(n, 18, 0.28), hop(m, 18, 0.28)); }
function* follow(n, m) { yield* fury(n); n.armL = n.armR = 0.9; m.mood = 'pelko'; yield par(walk(n, view.R + 70, 330), walk(m, view.R + 110, 330)); return true; }
Object.assign(NOPE, {
  *painaa(n) { // the gnome is heavier
    const P = G.P; yield walk(n, 292, 220); snd('hyppy', 0.3); yield hop(n, 40, 0.4, 262, FLOOR - 44); for (let i = 0; i < 3; i++) { yield hop(n, 26, 0.3); snd('puu', 0.4, 1 + i * 0.1); n.sy = 0.8; P.tilt = -0.9; yield 0.07; n.sy = 1; P.tilt = -1; }
    n.look = [-0.8, 0.3]; n.dir = -1; n.mood = 'tylsa'; yield 0.7; yield hop(n, 30, 0.4, 296, FLOOR); yield walk(n, 112, 200); n.dir = 1;
  },
  *kuuma(n, x) { yield walk(n, x - 62, 200); n.dir = 1; n.armR = 0.2; G.P.open = 1; G.P.heat = 1; snd('narina', 0.3); yield 0.3; emit('liekki', x - 30, FLOOR - 50, 12, { a: Math.PI, v: 180 }); snd('suhahdus', 0.6, 0.7); n.tint = '#2b2530'; n.tintK = 0.85; n.mood = 'pelko'; n.puff = 1; yield 0.5; G.P.open = G.P.heat = 0; snd('metalli', 0.3); n.puff = 0; n.mood = 'tylsa'; emit('poly', ...chest(n), 6, { c: '#6b6472' }); yield 0.8; n.tint = null; yield walk(n, 130, 240); n.dir = 1; },
  *nokka(n, x) { yield walk(n, x - 70, 200); n.dir = 1; n.look = [0.6, -0.9]; n.armR = 1.4; yield hop(n, 30, 0.35); const b = G.P.gull; for (let i = 0; i < 3; i++) { yield to(b, { rot: -0.7, y: b.y + 10, x: b.x - 12 }, 0.07); snd('naksu', 0.6, 1 + i * 0.2); emit('tahti', n.x + 12, n.y - 96, 2); n.sy = 0.85; yield to(b, { rot: 0, y: b.y - 10, x: b.x + 12 }, 0.09); n.sy = 1; } n.armR = 0.4; n.mood = 'suru'; yield* cry(b, 2); yield walk(n, 118, 200); n.dir = 1; },
});

// ==== 7. The yard: a bun on the bird table, a seesaw, and a gnome who sits on it
const yard = {
  id: 'piha', pal: 322,
  setup: () => ({ on: false, flower: 0, ball: { x: 92, y: 130, rot: 0, place: 'aita' }, gnome: { x: 160, y: FLOOR - 7, rot: -0.12, face: 0 }, tilt: -1, bun: true, snail: { x: 96, medal: false }, flag: false, gull: newGull(0, 0, { show: false }) }),
  bg() { outdoors('#a9d8ea', '#9ccb6a', '#6f9a48'); hills('#86b85c', 140, 1); drawFence(); grass(60, '#7bab50'); },
  draw(P) { drawTable2(P); at(92, FLOOR - 4, () => drawFlower(P.flower)); if (P.ball.place === 'aita') at(P.ball.x, P.ball.y, drawBall, P.ball.rot); at(26, FLOOR, () => drawTapPost(P.on)); at(213, FLOOR, () => drawPlank(P.tilt)); at(P.gnome.x, P.gnome.y, () => drawGnome(P.gnome.face), P.gnome.rot); },
  over(P) { if (P.ball.place !== 'aita') at(P.ball.x, P.ball.y, drawBall, P.ball.rot); if (P.flag) { curve(168, FLOOR + 62, 168, FLOOR + 30, 168, FLOOR + 4, 3.5); shape([[168, FLOOR + 4], [196, FLOOR + 12], [168, FLOOR + 22]], '#d8483e', 3); } at(P.snail.x, FLOOR + 58, () => drawSnail(P.snail)); drawGull(P.gull); },
  *start(P, n, m) { n.x = view.L - 110; m.x = view.L - 50; m.dir = 1; n.mood = 'ilo'; yield par(walk(n, 124, 230), walk(m, 322, 260)); m.dir = -1; n.look = [0.5, -1]; n.mood = 'pelko'; yield 0.3; n.armR = m.arm = 1.2; yield* cheer(n, m); m.arm = 0; },
  hot: P => [
    { x: 40, y: 246, r: 32, id: 'hana' }, { x: P.snail.x, y: FLOOR + 42, r: 26, id: 'etana' }, { x: P.gnome.x, y: P.gnome.y - 34, r: 32, id: 'tonttu' },
    ...(P.ball.place === 'aita' ? [{ x: 92, y: 130, r: 26, nope: 'ylos', at: 92 }] : P.ball.place === 'maa' ? [{ x: P.ball.x, y: P.ball.y, r: 26, id: 'pallo' }] : []),
    P.ball.place === 'pois' ? { x: 220, y: 274, r: 46, id: 'lauta' } : { x: 258, y: 252, r: 34, nope: 'painaa' },
  ],
  next: P => ({ aita: 'hana', maa: 'pallo', pois: 'lauta' }[P.ball.place]),
  gag: {
    *hana(P, n, m) {
      yield walk(n, 78, 200); n.dir = -1; n.armR = 0.2; for (let i = 0; i < 2; i++) { snd('narina', 0.3, 1.4); yield shiver(n, 2, 0.3); } n.mood = 'tylsa'; n.look = [0.8, 0]; yield 0.4; n.mouth = 0.4; yield 0.4; P.on = true; snd('loiskis', 0.6); n.mood = 'pelko'; n.mouth = 1; n.tint = '#5aa6d6'; n.tintK = 0.45;
      const wet = tw(1.3, k => { if (Math.random() < 0.8) emit('pisara', 54, 262, 2, { a: -0.3 - Math.sin(k * 20) * 0.5, v: 300 }); if (P.flower < 1) P.flower = Math.max(P.flower, k); }, ease.lin);
      yield par(wet, to(n, { x: 168, rot: 0.25 }, 0.5, ease.out)); P.on = false; n.mouth = 0; n.rot = 0; P.flower = 1;
      if (P.ball.place === 'aita') { snd('boing', 0.4); P.ball.place = 'maa'; yield hop(P.ball, 60, 0.6, 142, FLOOR + 20); snd('osuma', 0.3); yield hop(P.ball, 16, 0.3); } // the flower grew up under the ball
      n.dir = 1; n.mood = 'viha'; yield 0.4; n.puff = 1.4; babble(260, 5); m.mood = 'pelko'; yield tw(0.7, k => { n.rot = k === 1 ? 0 : Math.sin(k * 45) * 0.16; if (Math.random() < 0.5) emit('pisara', ...chest(n), 2, { v: 260 }); }); n.tint = null; n.puff = 0; yield 0.3; yield* say(m, 0.4, 'pelko'); yield walk(n, 60, 200); n.dir = 1;
    },
    *pallo(P, n, m) {
      const b = P.ball; yield walk(n, 74, 200); n.dir = 1; n.mood = 'ilo'; yield to(n, { rot: -0.3 }, 0.3); yield to(n, { rot: 0.25 }, 0.08); snd('potku', 0.6); b.place = 'pois'; n.rot = 0; const G0 = P.gnome;
      yield par(to(b, { x: 152, y: FLOOR - 40, rot: 5 }, 0.14, ease.lin)); snd('osuma', 0.5); emit('tahti', 156, FLOOR - 50, 4); G.shake = 0.1;
      yield par(hop(b, 80, 0.6, 312, FLOOR - 62), hop(G0, 50, 0.6, 144, FLOOR), to(G0, { rot: 6.28 }, 0.6), to(P, { tilt: 1 }, 0.4, ease.back)); G0.rot = 0; snd('tomahdys', 0.4); m.mood = 'pelko'; snd('boing', 0.5); yield to(m, { sy: 0.7, sx: 1.2 }, 0.06); yield par(to(m, { sy: 1, sx: 1 }, 0.3), hop(b, 90, 0.7, n.x + 34, FLOOR - 52)); // off the friend's face, back to the sender's
      snd('osuma', 0.6); n.mood = 'pyorys'; yield par(to(n, { sx: 0.6, sy: 1.2 }, 0.06), hop(b, 60, 0.8, view.R + 40, FLOOR + 40)); yield to(n, { sx: 1, sy: 1 }, 0.3, ease.back); yield* say(m, 0.6, 'ilo', 6); G0.face = 1; yield 0.6; G0.face = 0;
    },
    *lauta(P, n, m) {
      yield walk(n, 118, 200); n.dir = 1; yield hop(n, 40, 0.4, 158, FLOOR - 40); snd('puu', 0.4); yield par(to(P, { tilt: -1 }, 0.18), to(n, { y: FLOOR - 8 }, 0.18)); n.look = [0.8, -0.4]; yield* say(n, 0.4, 'ilo'); m.arm = 1.2; yield* say(m, 0.3, 'ilo');
      m.arm = 0; snd('hyppy', 0.5); yield hop(m, 190, 0.8, 266, FLOOR - 42); snd('boing', 0.6); m.sy = 0.7; n.mouth = 1; n.armR = 1.5; const up = to(n, { y: 176, sy: 1.25, sx: 0.85 }, 0.35, ease.out);
      yield par(up, to(P, { tilt: 1 }, 0.12), to(m, { y: FLOOR - 6 }, 0.12)); m.sy = 1; P.bun = false; n.hold = bun(1); n.armR = 0.9; snd('onnistui', 0.3); n.mouth = 0; n.mood = 'ilo'; n.sx = n.sy = 1; yield 0.35;
      yield to(n, { y: FLOOR - 40 }, 0.3, ease.in); snd('puu', 0.6); yield par(to(P, { tilt: -1 }, 0.1), to(n, { y: FLOOR - 8 }, 0.1), hop(m, 160, 0.9, 306, FLOOR)); yield* land(m, 0.6); yield hop(n, 20, 0.3, 124, FLOOR); yield* cheer(n, m); yield 0.2; yield* swoop(P.gull, n); return yield* follow(n, m);
    },
    *tonttu(P, n) {
      const q = P.gnome; yield walk(n, q.x - 62, 200); n.dir = 1; n.mood = 'tylsa'; n.look = [0.9, 0]; yield 0.5; n.armR = 0.1; snd('naksu', 0.4); yield shiver(q, 2, 0.3); yield 0.3; n.armR = 0.4; n.dir = -1; yield 0.3; q.face = 1; snd('narina', 0.15, 1.8); yield 0.7;
      n.dir = 1; q.face = 0; n.mood = 'pelko'; yield 0.6; n.mood = 'tylsa'; n.dir = -1; yield 0.35; q.face = 2; snd('pruut', 0.6); yield 0.4; n.dir = 1; q.face = 0; n.puff = 1.2; n.mood = 'viha'; yield 0.4; n.puff = 0; yield* fury(n);
    },
    *etana(P, n, m) {
      const s = P.snail; yield walk(n, 82, 200); n.dir = 1; P.flag = true; n.mood = 'viha'; n.rot = 0.2; m.arm = 1.3; yield* say(m, 0.3, 'ilo', 1); yield 0.3; snd('naksu', 0.6); m.arm = 0; n.rot = 0; snd('suhahdus', 0.5); yield walk(n, view.R + 70, 520); // far past the flag
      yield par(to(s, { x: 150 }, 1.3, ease.lin)); s.medal = true; snd('voitto', 0.4); emit('tahti', 165, FLOOR + 30, 8); m.mood = 'ilo'; yield 0.7; n.mood = 'suru'; n.tongue = 12; yield walk(n, 210, 120); n.dir = -1; n.look = [0.6, 0.8]; yield 0.8; n.tongue = 0; yield* say(n, 0.4, 'viha'); s.medal = false; P.flag = false; yield par(to(s, { x: 96 }, 0.8, ease.lin), walk(n, 118, 200)); n.dir = 1;
    },
  },
};
function drawTable2(P) { at(166, 112, () => drawTable(P.bun)); }

// ==== 9. The bus stop: no bus stops here until someone shows it a big red sign
const stop = {
  id: 'pysakki', pal: 262,
  setup: () => ({ lid: 0, brolly: null, open: 0, sign: { x: 326, y: 132, rot: 0, place: 'tolppa' }, bus: null, faces: null, nap: true, knit: 0, yarn: null, gull: newGull(196, 112, { hold: bun(1) }) }),
  bg() {
    outdoors('#f6d9b8', '#c9c2cc', '#8f8797'); for (let x = Math.floor(view.L / 74) * 74, i = 0; x < view.R; x += 74, i++) { const h = 70 + hash(i + 5) * 60; box(x, FLOOR - 14 - h, 70, h + 4, 2, ['#d99b7c', '#b9a3c9', '#8fb8c4'][i % 3], 0); g.fillStyle = '#fff3cf'; for (let k = 0; k < 6; k++) g.fillRect(x + 10 + (k % 3) * 20, FLOOR - h + Math.floor(k / 3) * 30, 11, 15); }
    curve(view.L, FLOOR - 14, 180, FLOOR - 13, view.R, FLOOR - 14, 3); g.fillStyle = '#6b6472'; g.fillRect(view.L, FLOOR + 44, view.R - view.L, view.B); curve(view.L, FLOOR + 44, 180, FLOOR + 45, view.R, FLOOR + 44, 4); for (let x = Math.floor(view.L / 90) * 90; x < view.R; x += 90) box(x, FLOOR + 92, 46, 7, 2, '#fff6e2', 0);
    box(132, 124, 9, FLOOR - 126, 2, '#4d566b', 3); box(286, 124, 9, FLOOR - 126, 2, '#4d566b', 3); g.fillStyle = 'rgba(207,230,245,.6)'; g.fillRect(141, 128, 145, 116); box(120, 113, 186, 13, 4, '#46bdb4', 3.5); // the shelter
    box(158, FLOOR - 36, 92, 8, 3, '#c99a63', 3); for (const x of [168, 236]) curve(x, FLOOR - 27, x, FLOOR - 14, x, FLOOR - 2, 5);
  },
  draw(P) { curve(326, FLOOR, 326, 200, 326, 132, 6); at(192, FLOOR - 4, () => drawGranny(P)); at(36, FLOOR, () => drawBin(P.lid)); oval(98, FLOOR + 16, 40, 10, '#8fc6de', 3); curve(78, FLOOR + 14, 90, FLOOR + 11, 104, FLOOR + 14, 2.5, '#fff'); if (P.brolly) at(P.brolly.x, P.brolly.y, () => drawUmbrella(P.open), P.brolly.rot); at(P.sign.x, P.sign.y, drawStopSign, P.sign.rot); drawGull(P.gull); },
  over(P, n) { if (P.yarn) curve(P.yarn.x, P.yarn.y, 186, FLOOR - 10, n.x, n.y - 40, 2.5, '#9d93b8'); if (P.bus !== null) at(P.bus, FLOOR + 84, () => drawBus(P.faces), wob(5, 0.006)); },
  *start(P, n, m) {
    P.gull.show = false; n.x = 118; m.x = 262; n.y = m.y = view.T - 60; n.mood = 'pelko'; yield par(to(n, { y: FLOOR }, 0.5, ease.in), tw(0.1, () => {})); snd('tomahdys', 0.5); G.shake = 0.2; yield* land(n, 0.6); yield to(m, { y: FLOOR }, 0.4, ease.in); snd('tomahdys', 0.4); yield* land(m, 0.6);
    Object.assign(P.gull, { show: true, x: view.L - 60, y: 60 }); yield glide(P.gull, 196, 112, 0.9); P.gull.fly = 0; P.gull.dir = -1; yield* cry(P.gull, 2); n.look = [0.5, -1]; yield* say(n, 0.4, 'viha');
  },
  hot: P => [
    { x: 36, y: FLOOR - 28, r: 32, id: 'roskis' }, { x: 98, y: FLOOR + 18, r: 30, id: 'latakko' }, { x: 192, y: FLOOR - 56, r: 38, id: 'mummo' },
    ...(P.brolly ? [{ x: P.brolly.x, y: P.brolly.y - 34, r: 30, id: 'varjo' }] : []), P.sign.place === 'tolppa' ? { x: 326, y: 132, r: 30, nope: 'ylos', at: 310 } : { x: P.sign.x, y: P.sign.y, r: 32, id: 'merkki' },
  ],
  next: P => (P.sign.place === 'maa' ? 'merkki' : P.brolly ? 'varjo' : 'roskis'),
  gag: {
    *roskis(P, n, m) {
      yield walk(n, 92, 200); n.dir = -1; n.mood = 'ilo'; yield to(P, { lid: 1.6 }, 0.2); snd('metalli', 0.3); yield par(hop(n, 70, 0.45, 38, FLOOR - 40), to(n, { rot: -2.6 }, 0.45)); n.show = false; n.rot = 0; P.lid = 0.4; snd('tomahdys', 0.4);
      for (let i = 0; i < 4; i++) { snd('rouske', 0.4, 0.8 + i * 0.1); emit('muru', 36, FLOOR - 60, 4, { a: -1.5, v: 230, c: ['#7aa35a', '#e8686a', '#fff', '#ffd23f'][i] }); P.lid = i % 2 ? 0.3 : 0.9; yield 0.25; }
      if (!P.brolly && P.sign.place === 'tolppa') { P.brolly = { x: 36, y: FLOOR - 40, rot: 0 }; snd('suhahdus', 0.5); yield par(hop(P.brolly, 90, 0.7, 146, FLOOR + 32), to(P.brolly, { rot: 6.5 }, 0.7)); P.brolly.rot = 0.22; snd('puu', 0.4); } else { snd('royhtays', 0.6); P.lid = 1.2; yield 0.5; }
      n.show = true; n.x = 38; n.y = FLOOR - 40; P.lid = 1.6; yield par(hop(n, 50, 0.45, 92, FLOOR)); P.lid = 0; snd('metalli', 0.3); yield* land(n); n.tint = '#7aa35a'; n.tintK = 0.4; emit('poly', n.x, n.y - 90, 5, { c: '#a9c46a', d: 1.2, v: 40 }); m.mood = 'pelko'; n.mood = 'ilo'; yield* say(n, 0.5, 'ilo'); yield 0.5;
    },
    *varjo(P, n) {
      const b = P.brolly; yield walk(n, b.x - 36, 200); n.dir = 1; n.armR = 1.2; yield to(b, { x: n.x + 44, y: n.y - 64, rot: 0 }, 0.3); n.mood = 'ilo'; yield 0.4; P.open = 1; snd('pop', 0.6); yield 0.4; snd('humina', 0.6); n.mood = 'pelko'; n.puff = 0.7; n.mouth = 0.8;
      const fly = (x, y, d) => { const x0 = n.x, y0 = n.y; return tw(d, k => { n.x = lerp(x0, x, k); n.y = lerp(y0, y, k); n.rot = Math.sin(k * 9) * 0.25; b.x = n.x + 44; b.y = n.y - 64; b.rot = n.rot; if (Math.random() < 0.3) emit('poly', n.x - 40, n.y, 1, { a: -0.5, v: 90 }); }); };
      yield fly(60, 190, 0.8); yield fly(262, 206, 0.9); snd('metalli', 0.7); G.shake = 0.2; emit('tahti', 312, 150, 6); P.open = 0; n.rot = 0; const s = P.sign; s.place = 'maa';
      yield par(hop(s, 30, 0.6, 222, FLOOR + 34), to(s, { rot: 6.28 }, 0.6), to(n, { y: FLOOR }, 0.4, ease.in), hop(b, 60, 0.8, view.R + 60, 60), to(b, { rot: 7 }, 0.8)); P.brolly = null; s.rot = 0; snd('tomahdys', 0.5); n.mouth = n.puff = 0; n.mood = 'pyorys'; yield* land(n, 0.7); yield 0.5; yield walk(n, 118, 200); n.dir = 1;
    },
    *merkki(P, n, m) {
      const s = P.sign; yield par(walk(n, 158, 200), walk(m, 286, 200)); n.dir = 1; m.dir = -1; yield* say(n, 0.3, 'ilo'); snd('hyppy', 0.3); n.armR = m.arm = 1.4; yield to(s, { y: FLOOR - 106 }, 0.4, ease.back); // held up together
      for (let i = 0; i < 2; i++) { yield par(hop(n, 14, 0.25), hop(m, 14, 0.25), hop(s, 14, 0.25)); } P.bus = view.R + 210; snd('humina', 0.4); yield to(P, { bus: 215 }, 0.9, ease.out); snd('jarru', 0.6); G.shake = 0.2; yield 0.3;
      s.y = -900; P.gull.fly = 1; yield* cry(P.gull, 2); P.gull.hold = bun(1); yield glide(P.gull, 130, 160, 0.5); P.gull.show = false; P.faces = [() => drawGull({ ...newGull(0, 24), hold: bun(1), y: 14, x: 0 })]; snd('pop', 0.4); yield 0.4;
      n.show = m.show = false; P.faces.push(() => drawHero({ ...newHero(0, 30), mood: 'viha' }), () => drawMouse({ ...newMouse(0, 26), mood: 'ilo' })); snd('pop', 0.5); yield 0.7; snd('torvi', 0.35, 1.2); yield to(P, { bus: view.L - 230 }, 1.1, ease.in); yield 0.2; return true;
    },
    *latakko(P, n, m) {
      yield walk(n, 60, 200); n.dir = 1; n.look = [0.7, 1]; n.mood = 'tylsa'; yield 0.4; n.mood = 'ilo'; yield hop(n, 60, 0.45, 98, FLOOR + 8); snd('loiskis', 0.7); emit('pisara', 98, FLOOR + 6, 16, { a: -1.5, v: 280 }); n.sunk = 1; yield to(n, { y: FLOOR + 96 }, 0.16); // much deeper than it looked
      for (let i = 0; i < 3; i++) { emit('pisara', 98 + i * 8 - 8, FLOOR + 4, 2, { a: -1.5, v: 70 }); snd('kupla', 0.5, 0.8 + i * 0.2); yield 0.35; } yield walk(m, 150, 240); m.dir = -1; m.mood = 'tylsa'; yield 0.5; n.fat = 1.3; n.tint = '#5aa6d6'; n.tintK = 0.4; n.look = [0.8, 0]; snd('hyppy', 0.4); yield to(n, { y: FLOOR + 6 }, 0.2, ease.back); n.sunk = 0; yield 0.4;
      n.mouth = 0.7; snd('loiskis', 0.6); m.mood = 'pelko'; yield tw(0.9, k => { n.fat = 1.3 - k * 0.3; emit('pisara', n.x + 24, n.y - 44, 1, { a: -0.15, v: 330 }); }, ease.lin); n.mouth = 0; n.mood = 'ilo'; yield* say(m, 0.5, 'pelko', 7); yield hop(n, 20, 0.3, 122, FLOOR); n.tint = null;
    },
    *mummo(P, n) {
      yield walk(n, 132, 200); n.dir = 1; n.look = [0.9, -0.2]; n.mood = 'tylsa'; yield 0.4; P.nap = false; snd('naksu', 0.4); P.yarn = { x: 200, y: FLOOR - 40 }; n.mood = 'pelko'; const s = tw(1.6, k => { P.knit = k; n.rot = Math.sin(k * 60) * 0.1; if (Math.random() < 0.12) snd('naksu', 0.2, 1.6); }, ease.lin); yield s; // knits the fur right off
      n.rot = 0; n.bald = 1; P.yarn = null; snd('pop', 0.6); n.armL = n.armR = -0.6; yield shiver(n, 3, 1); P.nap = true; yield 0.4; n.mood = 'viha'; yield walk(n, 152, 120); snd('suhahdus', 0.5); P.knit = 0; n.bald = 0; n.puff = 1.5; emit('karva', ...chest(n), 9); yield to(n, { puff: 0 }, 0.4); yield* say(n, 0.4, 'ilo'); yield walk(n, 118, 200); n.dir = 1;
    },
  },
};

// ==== 11. The bakery: the gull ate the bun, so the friends bake one of their own
const bakery = {
  id: 'leipomo', pal: 268,
  setup: () => ({ sack: 0, dough: 0, puff: 0, eyes: false, yeast: true, pin: { x: 110, y: 138, rot: 0 }, heat: 0, bulge: 0, open: 0, inside: false, swords: null, giant: null }),
  bg() {
    walls('#f6e2c0', '#c98f6a', '#a87c50'); for (let x = Math.floor(view.L / 60) * 60; x < view.R; x += 60) for (let y = Math.floor(view.T / 40) * 40, k = 0; y < FLOOR - 40; y += 40, k++) box(x + (k % 2) * 30, y, 60, 40, 0, null, 0.8);
    box(view.L - 9, 150, Math.max(172 - view.L, 0), 10, 2, '#8a5a3c', 3.5); for (let x = 156, i = 0; x > view.L; x -= 44, i++) if (i !== 1) at(x - (i === 0 ? 4 : 0), 133, () => (i % 3 === 2 ? drawBun(0.9) : box(-13, -18, 26, 34, i % 2 ? 9 : 3, ['#46bdb4', '#e8686a', '#ffd36b'][i % 3], 3)));
    box(268, view.T - 9, 100, 176 - view.T + 9, 2, '#8b93a3', 4); for (let y = FLOOR + 20; y < view.B; y += 36) curve(view.L, y, W / 2, y + 1, view.R, y, 2, '#a87050');
  },
  draw(P) { at(318, FLOOR - 4, () => drawOven({ ...P, dough: P.inside })); at(P.pin.x, P.pin.y, drawPin, P.pin.rot); at(30, FLOOR, () => drawSack(P.sack)); at(214, FLOOR, drawBasket); if (P.yeast) at(82, FLOOR + 40, drawYeast); if (P.swords) for (const s of P.swords) at(s.x, s.y, drawBaguette, s.rot, s.s || 1, 1); },
  over(P) { if (P.gullOn) drawGull(P.gull); if (P.dough !== 3) at(166, FLOOR + 62, () => drawBowl(P.dough, P.puff, P.eyes)); if (P.yeastFly) at(P.yeastFly.x, P.yeastFly.y, drawYeast, P.yeastFly.rot); if (P.giant) at(P.giant.x, P.giant.y, () => drawBun(P.giant.s), P.giant.rot); },
  *start(P, n, m) {
    const b = P.gull = newGull(200, FLOOR, { hold: bun(1) }); P.gullOn = true; n.x = view.L - 110; m.x = view.L - 50; m.dir = 1; yield par(walk(n, 120, 260), walk(m, 144, 260)); snd('nams', 0.6); b.hold = null; b.mouth = 1; yield 0.15; b.mouth = 0; b.mood = 'ilo'; emit('muru', 170, FLOOR - 30, 5); n.mood = m.mood = 'pelko'; yield 0.7; snd('royhtays', 0.5); yield 0.5; // gone in one gulp
    yield glide(b, view.R + 80, 60, 0.7); P.gullOn = false; n.mood = 'suru'; yield walk(m, 268, 220); m.dir = -1; m.mood = 'ilo'; m.arm = 1.3; yield* say(m, 0.6, 'ilo', 6); m.arm = 0; yield* say(n, 0.4, 'ilo');
  },
  hot: P => [
    { x: 30, y: FLOOR - 32, r: 34, id: 'jauho' }, { x: 82, y: FLOOR + 22, r: 28, id: 'hiiva' }, { x: P.pin.x, y: P.pin.y, r: 34, id: 'kaulin' }, { x: 214, y: FLOOR - 48, r: 32, id: 'patonki' },
    P.dough === 2 ? { x: 322, y: FLOOR - 66, r: 42, id: 'uuni' } : { x: 322, y: FLOOR - 66, r: 42, nope: 'kuuma', at: 322 },
  ],
  next: P => ['jauho', 'hiiva', 'uuni'][P.dough],
  gag: {
    *jauho(P, n, m) {
      yield walk(n, 84, 200); n.dir = -1; n.armR = 0.2; for (let i = 0; i < 3; i++) { snd('narina', 0.25, 0.8 + i * 0.2); yield to(P, { sack: 0.12 * (i + 1) }, 0.15); yield to(P, { sack: 0 }, 0.12); } yield to(P, { sack: 1.1 }, 0.3, ease.in); snd('tomahdys', 0.4); emit('poly', 70, 240, 22, { c: '#fffdf6', v: 190, d: 1.3 }); n.tint = '#ffffff'; n.tintK = 1; n.mood = 'tylsa'; n.dir = 1; yield 0.9;
      if (P.dough) { n.armL = n.armR = 1.3; n.mood = 'pelko'; n.mouth = 0.8; babble(150, 8, 1); m.mood = 'pelko'; yield par(walk(n, 190, 90), shiver(m, 2, 0.8)); snd('hyppy', 0.4); yield hop(m, 90, 0.5); n.mouth = 0; yield* say(n, 0.6, 'ilo', 7); } else { // a ghost the second time; the first time a sneeze
        yield walk(n, 116, 140); for (let i = 0; i < 3; i++) { n.mouth = 0.3 + i * 0.3; n.sx = 1 + i * 0.07; snd('naksu', 0.15, 1.5 + i * 0.2); yield 0.25; } n.mouth = 1; n.puff = 1.3; snd('pruut', 0.5, 1.5); snd('suhahdus', 0.7); emit('poly', n.x + 30, n.y - 40, 20, { c: '#fffdf6', a: 0.7, v: 230, d: 0.9 }); G.shake = 0.2; n.sx = 1; yield 0.3; P.dough = 1; snd('pop', 0.4); }
      n.mouth = n.puff = 0; yield to(P, { sack: 0 }, 0.3, ease.back); n.tintK = 0.4; emit('poly', ...chest(n), 8, { c: '#fffdf6' }); yield 0.3; n.tint = null; yield walk(n, 112, 200); n.dir = 1;
    },
    *hiiva(P, n, m) {
      yield walk(n, 92, 200); P.yeast = false; const y = P.yeastFly = { x: 82, y: FLOOR + 40, rot: 0 }; yield to(y, { x: n.x + 40, y: n.y - 46 }, 0.3); n.dir = 1; n.armR = 0.5; n.look = [0.8, 0]; yield 0.4;
      if (P.dough === 1) {
        yield walk(n, 108); y.x = n.x + 40; snd('suhahdus', 0.3); yield to(y, { x: 160, y: FLOOR - 20, rot: 2.6 }, 0.35); for (let i = 0; i < 3; i++) { emit('muru', 170, FLOOR - 4, 3, { c: '#c99a63' }); snd('naksu', 0.2); yield 0.12; } P.yeastFly = null; P.yeast = true; yield 0.4; for (let i = 0; i < 3; i++) { snd('kupla', 0.5, 0.6 + i * 0.2); yield 0.2; } P.dough = 2; snd('litsahdus', 0.5); yield to(P, { puff: 1 }, 0.5, ease.back); // it rises, and it is curious
        P.eyes = true; n.mood = 'pelko'; yield 0.6; n.armR = 0.1; yield 0.3; snd('nams', 0.6); yield hop(n, 40, 0.3, 162, FLOOR + 20); n.show = false; P.eyes = false; for (let i = 0; i < 3; i++) { yield to(P, { puff: 1.3 }, 0.12); snd('kupla', 0.4); yield to(P, { puff: 0.9 }, 0.12); }
        yield walk(m, 236, 240); m.dir = -1; m.arm = 0.1; for (let i = 0; i < 3; i++) { snd('narina', 0.3, 1 + i * 0.2); yield to(m, { rot: 0.2 }, 0.2); yield to(m, { rot: 0 }, 0.1); } n.show = true; n.long = 0.6; n.tint = '#f6dfae'; n.tintK = 0.8; snd('pop', 0.7); yield par(hop(n, 90, 0.6, 104, FLOOR), to(P, { puff: 0 }, 0.4), to(n, { long: 0 }, 0.6)); yield* land(n, 0.6); n.tint = null; yield* say(m, 0.5, 'ilo', 6);
      } else { // eaten as it is: now the hero rises
        n.mood = 'ilo'; n.mouth = 1; yield to(y, { x: n.x + 10, y: n.y - 40 }, 0.2); P.yeastFly = null; snd('nams', 0.6); n.mouth = 0; yield 0.5; for (let i = 1; i < 4; i++) { snd('kupla', 0.5, 1 - i * 0.12); yield to(n, { fat: 1 + i * 0.25 }, 0.25, ease.back); n.mood = 'pelko'; } babble(420, 5, 1);
        yield to(n, { y: 176, rot: 0.3 }, 1.1); yield par(walk(m, 200, 260), to(n, { x: 176, rot: -0.2 }, 0.8)); m.dir = -1; m.arm = 1.5; yield hop(m, 40, 0.3); snd('pop', 0.6); snd('pruut', 0.7); const f = n.fat, x = n.x; yield tw(0.9, k => { n.fat = lerp(f, 1, k); n.x = x + Math.sin(k * 14) * 90 * (1 - k); n.y = lerp(176, FLOOR, k * k); n.rot = k * 12.566; }, ease.lin); n.rot = 0; snd('tomahdys', 0.4); P.yeast = true; yield* land(n, 0.6); yield walk(n, 112, 200); n.dir = 1;
      }
    },
    *uuni(P, n, m) {
      yield walk(n, 120, 200); yield walk(m, 236, 240); P.dough = 3; P.open = 1; snd('metalli', 0.4); snd('narina', 0.4); n.armR = 0.1; yield par(walk(n, 230, 120), walk(m, 268, 60), tw(0.9, k => { emit('poly', lerp(180, 300, k), FLOOR - 40, 1, { c: '#f6dfae', v: 30, d: 0.3 }); })); P.inside = true; P.open = 0; snd('metalli', 0.5); yield par(walk(n, 124, 240), walk(m, 196, 240)); n.dir = m.dir = 1;
      yield par(to(P, { heat: 1 }, 0.8)); n.mood = m.mood = 'ilo'; yield 0.5; for (let i = 1; i < 5; i++) { snd('narina', 0.3, 1.1 - i * 0.12); yield to(P, { bulge: i / 4 }, 0.35, ease.back); if (i === 3) n.mood = m.mood = 'pelko'; } yield shiver(n, 2, 0.5); snd('valinta', 0.7, 1.4); yield 0.35;
      P.open = 1; P.inside = false; P.bulge = 0; snd('tomahdys', 0.8); snd('pop', 0.6); G.shake = 0.5; emit('poly', 300, 240, 16, { v: 230 }); const b = P.giant = { x: 300, y: FLOOR - 50, s: 1.4, rot: 0 }; yield to(b, { s: 2.6, x: 270, y: FLOOR - 46 }, 0.3, ease.back); yield 0.5; n.mood = m.mood = 'ilo'; yield* cheer(n, m); snd('lasku', 0.5); n.mood = m.mood = 'pelko';
      const roll = (x, d2) => { const x0 = b.x; return tw(d2, k => { b.x = lerp(x0, x, k); b.rot = (b.x - 270) / 50; if (b.x < m.x + 30 && m.sy > 0.5) { m.sy = 0.12; m.sx = 1.6; snd('litsahdus', 0.6); } if (b.x < n.x + 30 && n.sy > 0.5) { n.sy = 0.12; n.sx = 1.7; snd('litsahdus', 0.6); } }, ease.in); }; yield roll(view.L - 90, 1.2); snd('tomahdys', 0.5); G.shake = 0.3; yield 0.5; // over both, and out of the door
      snd('boing', 0.5); yield par(to(n, { sx: 1, sy: 1 }, 0.4, ease.back), to(m, { sx: 1, sy: 1 }, 0.4, ease.back)); n.mood = 'viha'; yield par(walk(n, view.L - 110, 330), walk(m, view.L - 80, 300)); return true;
    },
    *kaulin(P, n, m) {
      const p = P.pin; yield walk(n, 128, 200); n.dir = -1; n.look = [0.3, -1]; n.armR = 1.4; yield hop(n, 30, 0.35); snd('puu', 0.4); n.mood = 'pelko'; yield par(to(p, { y: FLOOR - 108, x: 128 }, 0.3, ease.in)); snd('osuma', 0.6); n.mood = 'pyorys'; emit('tahti', 128, 200, 5); yield 0.3; yield par(hop(p, 40, 0.5, 60, FLOOR - 11), to(n, { rot: 1.5, y: FLOOR - 10 }, 0.4)); n.rot = 0; n.y = FLOOR;
      n.sy = 0.5; for (const x of [170, 80]) { snd('lasku', 0.3); yield par(to(p, { x, y: FLOOR - 22, rot: x / 12 }, 0.45), to(n, { sy: x === 170 ? 0.25 : 0.1, sx: x === 170 ? 1.5 : 2 }, 0.45)); } p.rot = 0; yield 0.4; // rolled out thin
      yield walk(m, 196, 240); m.dir = -1; m.mood = 'ilo'; m.arm = 0.2; snd('narina', 0.4); yield par(to(n, { rot: -1.57, y: FLOOR - 60 }, 0.4)); m.arm = 1; for (let i = 0; i < 3; i++) { snd('suhahdus', 0.4, 1 + i * 0.1); yield to(n, { rot: -1.2 }, 0.12); yield to(n, { rot: -1.9 }, 0.12); } yield to(n, { rot: 0, y: FLOOR }, 0.2); snd('pop', 0.7); yield to(n, { sx: 1, sy: 1 }, 0.35, ease.back); yield hop(p, 30, 0.6, 110, 138); snd('puu', 0.3); yield* say(n, 0.4, 'viha'); n.dir = 1;
    },
    *patonki(P, n, m) {
      yield par(walk(n, 128, 200), walk(m, 236, 200)); n.dir = 1; m.dir = -1; const [a, b] = P.swords = [{ x: 203, y: FLOOR - 50, rot: -1.5 }, { x: 225, y: FLOOR - 50, rot: -1.5 }]; snd('suhahdus', 0.4); n.armR = 0.6; m.arm = 0.6; yield par(hop(a, 40, 0.3, 190, FLOOR - 62), to(a, { rot: -0.8 }, 0.3), to(b, { x: 200, y: FLOOR - 58, rot: 3.9 }, 0.3)); n.mood = 'viha'; yield 0.4;
      for (let i = 0; i < 5; i++) { const q = i % 2 ? 0.7 : -0.7; yield par(to(a, { rot: -0.8 + q }, 0.13), to(b, { rot: 3.9 - q }, 0.13), hop(n, 8, 0.13), hop(m, 8, 0.13)); snd('puu', 0.4, 1 + i * 0.08); emit('muru', 195, FLOOR - 66, 3); } a.s = 0.35; snd('naksu', 0.7); emit('muru', 200, FLOOR - 66, 9); yield 0.3; n.mood = 'pelko'; yield 0.5; // broken off short
      yield to(b, { rot: 3.2, x: 150, y: FLOOR - 96 }, 0.15); snd('osuma', 0.4); n.hatY = -14; n.sy = 0.85; yield 0.2; n.sy = 1; yield to(b, { rot: 3.9, x: 200, y: FLOOR - 58 }, 0.2); yield* say(m, 0.5, 'ilo', 6); n.mood = 'tylsa'; yield 0.4; n.mouth = 1; yield to(a, { x: n.x + 8, y: n.y - 40 }, 0.2); snd('rouske', 0.6); a.s = 0.01; n.mouth = 0; n.mood = 'ilo'; yield 0.5; P.swords = null; yield walk(n, 112, 200); n.dir = 1;
    },
  },
};

// ==== 12. The roof: the giant bun sits in the chimney, the gull sits on the bun. The end.
const roof = {
  id: 'katto', pal: 262,
  setup: () => ({ vane: 0, giant: { x: 192, y: FLOOR - 108, s: 2.1, rot: 0 }, smoke: 0, aerial: 0, piece: null, bits3: null, peep: 0.5, sad: false, gull: newGull(192, FLOOR - 142), guard: true, hug: false }),
  bg() {
    outdoors('#f3a98a', '#b8574f', '#7c3a35'); oval(286, 150, 34, 34, '#ffe27a', 0); g.fillStyle = '#c97f86'; for (let x = Math.floor(view.L / 58) * 58, i = 0; x < view.R; x += 58, i++) g.fillRect(x, 200 + hash(i + 3) * 50, 52, 100);
    g.fillStyle = '#b8574f'; g.fillRect(view.L, FLOOR - 14, view.R - view.L, view.B); for (let y = FLOOR + 8, k = 0; y < view.B; y += 26, k++) for (let x = Math.floor(view.L / 40) * 40 - (k % 2) * 20; x < view.R; x += 40) { g.beginPath(); g.arc(x + 20, y - 8, 20, 0.2, 2.94); ink(2.5, '#8c3f39'); g.stroke(); } curve(view.L, FLOOR - 14, 180, FLOOR - 13, view.R, FLOOR - 14, 4);
  },
  draw(P) { at(38, FLOOR - 6, () => drawVane(P.vane)); at(112, FLOOR - 6, () => drawAerial(P.aerial)); if (P.giant) at(P.giant.x, P.giant.y, () => drawBun(P.giant.s), P.giant.rot); at(192, FLOOR - 6, drawChimney); at(314, FLOOR, () => drawNest(P)); },
  over(P) { drawGull(P.gull); if (P.piece) at(P.piece.x, P.piece.y, () => drawBun(P.piece.s, 1), P.piece.rot); if (P.bits3) for (const b of P.bits3) if (b.s > 0.05) at(b.x, b.y, () => drawBun(b.s, b.side), b.rot || 0); },
  *start(P, n, m) { n.x = view.L - 110; m.x = view.L - 60; m.dir = 1; yield par(walk(n, 118, 260), walk(m, 262, 280)); m.dir = -1; n.look = [0.6, -0.9]; yield* cheer(n, m); yield* cry(P.gull, 3); m.mood = 'pelko'; yield* say(n, 0.5, 'viha'); },
  hot: P => [
    { x: 38, y: 176, r: 36, id: 'viiri' }, { x: 112, y: 214, r: 28, id: 'antenni' }, { x: 314, y: FLOOR - 26, r: 34, id: 'poikaset' },
    ...(P.giant ? [P.guard ? { x: 192, y: 186, r: 44, nope: 'nokka', at: 192 } : { x: 192, y: 200, r: 48, id: 'piippu' }] : [{ x: P.piece.x, y: P.piece.y, r: 32, id: 'pala' }]),
  ],
  next: P => (P.giant ? (P.guard ? 'viiri' : 'piippu') : 'pala'),
  gag: {
    *viiri(P, n, m) {
      yield walk(n, 74, 200); n.dir = -1; n.look = [0.6, -1]; n.armR = 1.4; snd('hyppy', 0.4); yield hop(n, 30, 0.4, 38, 196); n.mood = 'ilo'; snd('narina', 0.4, 0.8); snd('humina', 0.6); const b = P.gull, off = P.guard; if (off) b.mood = 'pelko'; m.mood = 'pelko';
      yield tw(1.7, k => { P.vane = k * k * 44; n.dir = Math.sin(P.vane) > 0 ? 1 : -1; if (k > 0.5) n.mood = 'pyorys'; if (Math.random() < 0.5) emit('poly', 70, 190, 1, { a: 0, v: 420, d: 0.6 }); if (off) { b.rot = k * 0.5; b.x = 192 + Math.sin(k * 50) * 3 * k; } }, ease.lin);
      if (off) { P.guard = false; snd('lintu', 0.5, 0.6); yield par(tw(0.7, k => { b.rot = 0.5 + k * 12; }, ease.lin), hop(b, 50, 0.7, view.R + 60, 150)); b.show = false; b.rot = 0; } P.vane = 0; snd('suhahdus', 0.5); yield par(hop(n, 40, 0.5, 120, FLOOR), to(n, { rot: 6.283 }, 0.5)); n.rot = 0; n.dir = 1; snd('tomahdys', 0.4); yield* land(n, 0.6); yield 0.5;
    },
    *piippu(P, n, m) {
      const q = P.giant; yield par(walk(n, 128, 200), walk(m, 256, 200)); n.dir = 1; m.dir = -1; n.armR = 1.2; m.arm = 1.2; for (let i = 0; i < 3; i++) { snd('narina', 0.35, 0.8 + i * 0.2); yield par(to(q, { rot: i % 2 ? 0.14 : -0.14 }, 0.22), to(n, { sy: 1.15 }, 0.22), to(m, { sy: 1.15 }, 0.22)); yield par(to(n, { sy: 1 }, 0.1), to(m, { sy: 1 }, 0.1)); } q.rot = 0; n.mood = 'tylsa'; yield 0.4;
      for (let i = 0; i < 4; i++) { snd('kupla', 0.5, 0.7 + i * 0.12); emit('poly', 192 + (i % 2 ? 34 : -34), 204, 3, { c: '#6b6472' }); yield to(q, { s: 2.2 + i * 0.12 }, 0.16, ease.back); } n.mood = m.mood = 'pelko'; yield 0.3; snd('tomahdys', 0.8); snd('pop', 0.7); G.shake = 0.5; emit('poly', 192, 200, 26, { c: '#6b6472', v: 260, a: -1.5, d: 1.2 }); n.tint = '#2b2530'; n.tintK = 0.85; // the smoke had nowhere to go
      yield to(q, { y: view.T - 90, rot: 6 }, 0.5, ease.out); n.look = [0.4, -1]; yield 0.7; yield to(q, { y: FLOOR - 80, rot: 12 }, 0.4, ease.in); P.giant = null; snd('osuma', 0.7); G.shake = 0.4; emit('muru', 192, FLOOR - 90, 26, { v: 240 }); P.piece = { x: 192, y: FLOOR - 90, s: 1.7, rot: 0 }; const [a, b] = P.bits3 = [{ x: 192, y: FLOOR - 90, s: 1.2, side: -1 }, { x: 192, y: FLOOR - 90, s: 1.2, side: 1 }];
      yield par(hop(P.piece, 60, 0.6, 156, FLOOR + 40), hop(a, 70, 0.6, 130, FLOOR - 46), hop(b, 70, 0.6, 244, FLOOR - 40)); snd('onnistui', 0.3); n.tint = null; n.mood = m.mood = 'ilo'; for (let i = 3; i--;) { snd(i ? 'rouske' : 'nams', 0.45); n.mouth = m.mouth = 1; yield 0.16; n.mouth = m.mouth = 0; a.s = b.s = i * 0.4; emit('muru', 130, 256, 3); emit('muru', 240, 258, 3); yield 0.26; } P.bits3 = null; snd('royhtays', 0.4); yield 0.4; P.peep = 1; P.sad = true; for (let i = 0; i < 3; i++) { snd('lintu', 0.25, 1.5 + i * 0.1); yield 0.2; } n.mood = 'tylsa'; yield walk(n, 116, 200); n.dir = 1;
    },
    *pala(P, n, m) {
      const p = P.piece; P.peep = 1; P.sad = true; yield walk(n, 112, 200); n.armR = 0.5; n.dir = 1; snd('suhahdus', 0.4); yield hop(p, 30, 0.4, n.x + 40, n.y - 52); n.mood = 'ilo'; n.mouth = 1; yield to(p, { x: n.x + 30 }, 0.3); for (let i = 0; i < 3; i++) { snd('lintu', 0.3, 1.5 + i * 0.1); yield 0.17; } n.mouth = 0; n.mood = 'tylsa'; n.look = [1, 0]; yield 0.9; // three pairs of eyes
      n.mouth = 0.7; n.dir = -1; yield to(p, { x: n.x - 34 }, 0.2); yield* cry({ mouth: 0 }, 1); m.mood = 'virne'; snd('lintu', 0.4, 1.7); yield 0.6; n.mouth = 0; n.mood = 'suru'; yield 0.8; n.dir = 1; yield to(p, { x: n.x + 40 }, 0.2); n.look = [0.8, 0.3];
      const x0 = n.x; yield par(walk(n, 250, 90), tw((250 - x0) / 90, k => { p.x = lerp(x0, 250, k) + 40; }, ease.lin), walk(m, 200, 60)); m.dir = 1; yield 0.5; yield hop(p, 30, 0.5, 314, FLOOR - 52); P.sad = false; for (let i = 4; i--;) { snd('rouske', 0.4, 1.5); p.s = i * 0.4 + 0.02; emit('muru', 314, FLOOR - 50, 5); yield 0.25; } p.s = 0.001; P.peep = 0.3; m.mood = 'ilo'; yield 0.4;
      const b = P.gull; Object.assign(b, { x: view.R + 60, y: 130, show: true, mood: 'viha' }); yield glide(b, 280, 184, 0.6); n.mood = m.mood = 'pelko'; n.puff = 1; yield 0.7; b.mood = 'suru'; yield 0.8; b.mood = 'ilo'; n.puff = 0; b.dir = -1; yield glide(b, n.x + 44, FLOOR, 0.5); b.fly = 0; n.mood = 'tylsa'; yield 0.3; b.fly = 1; snd('pop', 0.4); yield to(n, { sx: 0.75, sy: 1.12 }, 0.2); emit('karva', ...chest(n), 6); yield 0.7; b.fly = 0; yield to(n, { sx: 1, sy: 1 }, 0.25, ease.back); // a hug
      n.mood = 'ilo'; babble(260, 8, 0.4); for (let i = 0; i < 4; i++) { snd('hyppy', 0.2, 1 + i * 0.1); yield par(hop(n, 18, 0.28), hop(m, 18, 0.28), hop(b, 18, 0.28)); } snd('voitto', 0.5); emit('tahti', 180, 160, 14, { v: 200 }); yield 0.8; return true;
    },
    *poikaset(P, n) {
      yield walk(n, 250, 200); n.dir = 1; n.mood = 'ilo'; n.look = [0.7, 0.5]; babble(330, 5, 0.3); yield 0.7; P.peep = 1; for (let i = 0; i < 3; i++) { snd('lintu', 0.3, 1.5 + i * 0.1); yield 0.17; } n.rot = 0.2; yield 0.3; n.hat = 0; n.rot = 0; snd('nams', 0.7); emit('karva', n.x + 30, n.y - 80, 6); n.mood = 'pelko'; P.peep = 0; yield 0.9; // the hat went down
      for (let i = 0; i < 3; i++) { P.peep = 0.4; snd('kupla', 0.4); yield 0.15; P.peep = 0; yield 0.15; } P.peep = 1; snd('royhtays', 0.6, 1.5); P.hatFly = { x: 314, y: FLOOR - 40, rot: 0 }; yield par(hop(P.hatFly, 90, 0.7, n.x, n.y - 80), to(P.hatFly, { rot: 6.283 }, 0.7)); P.hatFly = null; n.hat = 1; n.tint = '#a9c46a'; n.tintK = 0.4; n.mood = 'suru'; P.peep = 0.5; yield 0.8; n.tint = null; yield walk(n, 118, 200); n.dir = 1;
    },
    *antenni(P, n, m) {
      yield walk(n, 80, 200); n.dir = 1; n.armR = 0.7; n.mood = 'tylsa'; yield 0.3; snd('narina', 0.4, 1.7); yield to(P, { aerial: 1 }, 0.3); n.mood = 'pelko'; n.puff = 1.8; for (let i = 0; i < 8; i++) { emit('tahti', 112, 210, 1); snd('naksu', 0.3, 1.2 + (i % 3) * 0.3); n.tint = i % 2 ? '#ffe14d' : '#2b2530'; n.tintK = 0.8; yield 0.09; } n.tint = null; n.puff = 0.5; n.mood = 'ilo'; m.mood = 'ilo'; // it picks up dance music
      for (let i = 0; i < 6; i++) { emit('nuotti', n.x, n.y - 100, 1, { a: -1.5, v: 60, d: 1 }); snd('pop', 0.35, [1, 1.25, 1.5, 1.25, 1.6, 2][i]); n.dir *= -1; m.dir *= -1; n.armL = i % 2 ? 1.4 : -0.3; n.armR = i % 2 ? -0.3 : 1.4; yield par(hop(n, 20, 0.26), hop(m, 20, 0.26)); } n.puff = 0; yield to(P, { aerial: -0.9 }, 0.1); snd('jousi', 0.5); snd('osuma', 0.4); n.sx = 0.7; yield to(P, { aerial: 0 }, 0.6, ease.back); yield to(n, { sx: 1 }, 0.2); n.dir = 1; yield* say(n, 0.3, 'viha');
    },
  },
};
