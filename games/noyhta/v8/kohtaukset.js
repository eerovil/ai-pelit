// The four tap-and-try scenes (1, 2, 4, 6). A scene has: setup() its props, bg() its still
// background, draw() its props, start() how it opens, hot() what can be tapped now, next() the
// thing that takes the story on, and gag: one script per joke. The right order is in the props: a
// gag can leave something new in the room (a sock falls down, a jar opens), and hot() then offers
// it. Every other gag puts things back, so nothing ever gets stuck. A gag that returns true ends
// the scene.
'use strict';
const G = { i: 0, sc: null, P: {}, N: newHero(), M: newMouse(), act: null, iris: 0, idle: 0, t: 0, shake: 0, mode: 'valikko' };

// ---- Moves every gag is made of
function walk(o, x, v = 150) {
  const x0 = o.x, w0 = o.walk, d = Math.abs(x - x0) / v;
  if (x !== x0) o.dir = Math.sign(x - x0);
  return tw(d, k => { o.x = lerp(x0, x, k); o.walk = k === 1 ? 0 : w0 + Math.abs(o.x - x0) / 9; }, ease.lin);
}
function par(...ws) { const d = Math.max(...ws.map(w => w.d)); return tw(d, k => { for (const w of ws) w.f((w.e || ease.lin)(w.d ? Math.min(1, k * d / w.d) : 1)); }, ease.lin); }
function hop(o, h, d, x = o.x, y = o.y) { const x0 = o.x, y0 = o.y; return tw(d, k => { o.x = lerp(x0, x, k); o.y = lerp(y0, y, k) - 4 * h * k * (1 - k); }, ease.lin); }
function shiver(o, a, d) { const x0 = o.x; return tw(d, k => { o.x = x0 + (k === 1 ? 0 : Math.sin(k * d * 70) * a); }, ease.lin); }
function* land(o, k = 0.35) { yield to(o, { sx: 1 + k, sy: 1 - k }, 0.07); yield to(o, { sx: 1, sy: 1 }, 0.25, ease.back); }
function* say(o, d, mood, n = 4) { if (mood) o.mood = mood; babble(o === G.M ? 520 : 230, n, mood === 'pelko' ? 0.8 : 0); yield tw(d, k => { o.talk = k === 1 ? 0 : k * d + 0.01; }, ease.lin); }
const ground = () => (G.sc && G.sc.floor) || FLOOR; // where the cast stands in this scene
function rest(n, x) { const keep = { x: x === undefined ? n.x : x, y: ground(), look: [0.6, 0], bald: n.bald }; Object.assign(n, newHero(), keep); n.bald = 0; }
function* faint(n) { n.mood = 'pyorys'; yield to(n, { rot: -1.5 * n.dir, y: FLOOR - 4 }, 0.3, ease.in); snd('tomahdys', 0.5); emit('tahti', n.x, n.y - 40, 5); yield 1; yield to(n, { rot: 0, y: FLOOR }, 0.3, ease.back); }
// Things that cannot be done yet: no gag to collect, but the hero shows why.
const NOPE = {
  *ylos(n, x) { yield walk(n, x, 200); n.look = [0.2, -1]; n.armL = n.armR = 1.4; for (let i = 0; i < 3; i++) { snd('hyppy', 0.25, 1 + i * 0.1); yield hop(n, 26, 0.35); yield* land(n, 0.2); } n.armL = n.armR = 0.4; yield* say(n, 0.5, 'viha'); yield walk(n, 112, 200); n.dir = 1; },
  *kiinni(n, x) { yield walk(n, x, 200); n.dir = 1; n.armR = 0; n.look = [0.8, 0.8]; for (let i = 0; i < 3; i++) { snd('narina', 0.25, 1.2 + i * 0.2); yield to(n, { rot: -0.25, sy: 1.1 }, 0.25); yield to(n, { rot: 0, sy: 1 }, 0.12); } n.mood = 'suru'; yield 0.5; },
};
const chest = n => [n.x, n.y - 48];
function* fury(n) { // fists up, stamping: how most thefts end
  n.mood = 'viha'; n.armL = n.armR = 1.3; babble(210, 9);
  for (let i = 0; i < 4; i++) { n.talk = 0.2 + i; n.puff = 0.6; yield hop(n, 14, 0.17); snd('askel', 0.3); emit('poly', n.x, FLOOR, 2, { v: 60 }); }
  n.talk = 0; n.puff = 0;
}
function* chase(n, m) { yield par(walk(m, view.R + 90, 260), tw(0.2, () => {})); yield* fury(n); n.armL = n.armR = 0.9; yield walk(n, view.R + 70, 330); }
function walls(top, floor, line) { // a wall and a floor over everything the phone shows
  g.fillStyle = top; g.fillRect(view.L, view.T, view.R - view.L, FLOOR - 14 - view.T);
  g.fillStyle = floor; g.fillRect(view.L, FLOOR - 14, view.R - view.L, view.B - FLOOR + 14);
  curve(view.L, FLOOR - 14, W / 2, FLOOR - 13, view.R, FLOOR - 14, 3, line);
}
function strokes(seed, n, x0, y0, x1, y1, len, w, c) { ink(w, c); g.beginPath(); for (let i = 0; i < n; i++) { const x = lerp(x0, x1, hash(seed + i)), y = lerp(y0, y1, hash(seed + i + 400)); g.moveTo(x, y); g.lineTo(x + len * (0.5 + hash(i + seed)), y + 1); } g.stroke(); }

// ==== 1. Under the sofa: a mouse trap with a temper holds the bun
const sofa = {
  id: 'sohva',
  setup: () => ({ trap: { open: 1, sick: 0 }, bun: { x: 246, y: FLOOR - 20, show: true, rot: 0 }, spider: 74, hung: true, tries: 0, button: { x: 30, rot: 0 }, sock: null, flatHat: null }),
  bg() {
    walls('#6b5a78', '#a9805f', '#54465e');
    g.fillStyle = '#8a7596'; g.fillRect(view.L, 190, view.R - view.L, FLOOR - 204);
    for (let y = FLOOR + 14; y < view.B; y += 34) curve(view.L, y, W / 2, y + 1, view.R, y, 2, '#8b6649');
    strokes(3, 26, view.L, FLOOR, view.R, view.B, 26, 2, '#94704f');
    const y = 34; // the sofa from below: cloth, springs and two legs
    box(view.L - 20, view.T - 20, view.R - view.L + 40, y - view.T + 20, 12, '#b8574f', 4);
    strokes(90, 40, view.L, view.T, view.R, y - 12, 14, 3, '#a34a43');
    box(view.L - 20, y - 8, view.R - view.L + 40, 14, 5, '#7c3a35', 4);
    for (const x of [60, 210]) { ink(3, '#c3b9cc'); g.beginPath(); for (let i = 0; i < 26; i++) g.lineTo(x + Math.cos(i * 0.9) * 11, y + 8 + i * 1.3); g.stroke(); }
    for (const x of [Math.max(view.L + 10, -70), Math.min(view.R - 34, 408)]) shape([[x - 4, y + 4], [x + 28, y + 4], [x + 21, FLOOR - 6], [x + 3, FLOOR - 6]], '#6d4630', 4);
    strokes(7, 14, view.L, FLOOR - 4, view.R, FLOOR + 6, 9, 2, '#cfc6d8');
  },
  draw(P) {
    at(P.button.x, FLOOR, () => at(0, -13, () => at(0, 13, drawButton), P.button.rot));
    if (P.bun.show) at(P.bun.x, P.bun.y, () => drawBun(1), P.bun.rot);
    at(246, FLOOR, () => drawTrap(P.trap));
    if (P.sock) at(P.sock.x, P.sock.y, drawSock, P.sock.rot);
    if (P.flatHat) at(P.flatHat.x, P.flatHat.y, drawHat, P.flatHat.rot, P.flatHat.sx || 1, P.flatHat.sy || 1);
  },
  over(P) { if (P.hung) { curve(322, P.spider, 324, P.spider + 14, 320, P.spider + 24, 1.6, '#e8e2d0'); at(322, P.spider + 44, drawSock, wob(8, 0.03)); } at(322, 0, () => drawSpider(P.spider, 38)); },
  *start(P, n) {
    n.x = 104; n.mood = 'uni';
    for (let i = 0; i < 3; i++) { emit('zeta', n.x + 26, n.y - 80, 1, { a: -1.2, v: 40, d: 1.2 }); yield to(n, { sx: 1.06, sy: 0.94 }, 0.45); yield to(n, { sx: 1, sy: 1 }, 0.45); }
    n.mood = 'tylsa'; n.mouth = 0.2; yield 0.35; n.mouth = 0; // sniffs
    n.mood = 'ilo'; snd('boing', 0.4); yield hop(n, 40, 0.4); yield* land(n);
    yield* say(n, 0.5, 'ilo'); n.mood = 'viha';
  },
  hot: P => [
    { x: 246, y: 268, r: 46, id: P.trap.sick ? 'pulla' : ['kasi', 'hattu'][P.tries % 2] },
    { x: 322, y: P.spider + (P.hung ? 20 : 0), r: P.hung ? 46 : 30, id: 'hamahakki' }, { x: 30, y: FLOOR - 13, r: 26, id: 'nappi' },
    ...(P.sock && !P.trap.sick ? [{ x: P.sock.x, y: P.sock.y, r: 28, id: 'sukka' }] : []),
  ],
  next: P => (P.hung ? 'hamahakki' : P.trap.sick ? 'pulla' : 'sukka'),
  gag: {
    *kasi(P, n) {
      P.tries++; yield walk(n, 168); n.look = [0.9, 0.5]; yield to(n, { armR: 0.05 }, 0.5);
      yield 0.35; P.trap.open = 0; snd('naksu', 0.7); snd('osuma', 0.5); G.shake = 0.2; n.mood = 'pelko'; n.puff = 1; n.mouth = 1; emit('tahti', 200, 262, 6);
      babble(420, 6, 1); yield par(shiver(n, 4, 0.7)); snd('hyppy', 0.4);
      n.armR = 1.4; P.trap.open = 1; yield hop(n, 110, 0.8, 96); yield* land(n);
      n.puff = 0; n.mouth = 0; n.mood = 'suru';
      for (let i = 0; i < 3; i++) { n.armR = 0.9; yield 0.12; n.armR = 1.3; emit('poly', n.x + 40, n.y - 70, 1, { v: 20 }); yield 0.12; }
    },
    *hattu(P, n) {
      P.tries++; yield walk(n, 130); yield to(n, { armR: 1.4, hatY: 10 }, 0.25);
      n.hat = 0; P.flatHat = { x: n.x, y: n.y - 100, rot: 0 }; snd('suhahdus', 0.5);
      yield par(hop(P.flatHat, 50, 0.55, 250, FLOOR - 30), to(P.flatHat, { rot: 6.28 }, 0.55, ease.lin)); n.armR = 0.4;
      for (let i = 0; i < 4; i++) { P.trap.open = i % 2; snd('rouske', 0.5, 0.9 + i * 0.1); emit('muru', 246, 262, 4, { c: '#46bdb4', a: -1.5 }); n.mood = 'pelko'; yield 0.2; }
      P.trap.open = 1; snd('pruut', 0.6); P.flatHat.sy = 0.3; P.flatHat.sx = 1.3;
      yield par(hop(P.flatHat, 70, 0.6, n.x, n.y - 82), to(P.flatHat, { rot: 0 }, 0.6));
      yield 0.3; n.mood = 'suru'; yield 0.6; snd('pop', 0.5); yield to(P.flatHat, { sx: 0.9, sy: 1.15 }, 0.2, ease.back);
      P.flatHat = null; n.hat = 1; yield* say(n, 0.7, 'viha');
    },
    *sukka(P, n) {
      yield walk(n, 120); yield par(to(P.sock, { x: n.x + 44, y: n.y - 70, rot: 0 }, 0.25), to(n, { armR: 0.7 }, 0.25)); n.mood = 'tylsa';
      emit('poly', P.sock.x, P.sock.y, 3, { c: '#a9c46a', v: 30, d: 1 }); yield 0.7; n.mood = 'ilo';
      snd('suhahdus', 0.5); yield par(hop(P.sock, 60, 0.6, 250, FLOOR - 46), to(P.sock, { rot: 5.9 }, 0.6)); n.armR = 0.4;
      emit('poly', 250, 250, 7, { c: '#a9c46a', v: 60, d: 1.4 }); snd('litsahdus', 0.4);
      yield par(to(P.trap, { sick: 1 }, 0.9), shiver(P.trap, 0, 0.9)); snd('narina', 0.4); yield to(P.trap, { open: 1.6 }, 0.6); yield* say(n, 0.4, 'ilo');
    },
    *pulla(P, n, m) {
      yield walk(n, 186); P.bun.show = false; n.hold = bun(1); n.armR = 0.9; snd('onnistui', 0.3); yield hop(n, 26, 0.35); yield 0.5;
      // the first theft: a tap on the wrong shoulder
      n.look = [0, -0.6]; m.x = view.L - 60; m.dir = 1; yield walk(m, 104, 170); m.arm = 0.6; snd('naksu', 0.5); yield 0.35;
      n.look = [0.9, 0]; n.mood = 'tylsa'; yield hop(m, 120, 0.65, 268); yield 0.1; n.hold = null; m.dir = -1; m.hold = bun(1); m.arm = 0.8; yield* say(m, 0.6); n.mood = 'pelko'; yield 0.4;
      yield* chase(n, m); return true;
    },
    *hamahakki(P, n) {
      snd('narina', 0.3, 1.6); n.look = [0.9, -0.6]; yield walk(n, 292); n.dir = 1; n.look = [0.3, -0.9]; yield 0.3;
      yield to(P, { spider: 196 }, 0.35, ease.in); snd('boing', 0.5); n.mood = 'pelko'; n.puff = 1.2; n.mouth = 1; yield shiver(n, 3, 0.6); n.puff = 0; n.mouth = 0;
      if (P.hung) { P.hung = false; P.sock = { x: 322, y: 240, rot: 0 }; snd('suhahdus', 0.4); yield par(hop(P.sock, 60, 0.7, 164, FLOOR - 19), to(P.sock, { rot: 6.28 }, 0.7, ease.lin)); snd('litsahdus', 0.4); emit('poly', 164, FLOOR - 10, 4, { c: '#a9c46a', v: 40, d: 1 }); }
      yield* faint(n); yield to(P, { spider: 74 }, 0.7); n.dir = -1; yield* say(n, 0.5, 'viha'); yield walk(n, 104);
    },
    *nappi(P, n) {
      yield walk(n, 84); n.dir = -1; yield 0.2; snd('lasku', 0.4);
      yield par(to(P.button, { x: n.x + 6, rot: 4 }, 0.5)); n.mood = 'pelko'; n.y = FLOOR - 24; babble(330, 7);
      for (let i = 0; i < 6; i++) { const x = [120, 60, 130, 50, 110, 84][i]; yield par(to(n, { x: x - 6, walk: n.walk + 9, rot: (x - 85) / 160 }, 0.32), to(P.button, { x, rot: x / 12 }, 0.32)); snd('askel', 0.25, 1.4); }
      snd('putoaminen', 0.35); yield par(hop(n, 70, 0.6, 126, FLOOR), to(n, { rot: 6.28 }, 0.6), to(P.button, { x: 30, rot: 0 }, 0.6)); n.rot = 0; n.dir = 1; snd('tomahdys', 0.5); yield* land(n, 0.6);
    },
  },
};

// ==== 2. The living room: a vacuum cleaner sits under the bun
const room = {
  id: 'imuri',
  setup: () => ({ sag: 0, bulge: 0, on: false, eyes: '', full: 0, off: false, cat: false, catTilt: 0, pic: { x: 120, y: 96, rot: 0 }, feather: null, bun: { x: 300, y: 222, show: true, rot: 0 }, car: null }),
  bg() {
    walls('#8cc5b8', '#d99a7c', '#5f958a');
    ink(9, '#99d0c3'); g.beginPath(); for (let x = Math.floor(view.L / 40) * 40; x < view.R; x += 40) { g.moveTo(x, view.T); g.lineTo(x, FLOOR - 26); } g.stroke();
    box(view.L - 9, FLOOR - 30, view.R - view.L + 18, 17, 2, '#f4eede', 3);
    g.fillStyle = '#c0504a'; g.beginPath(); g.ellipse(W / 2, FLOOR + 32, 210, 34, 0, 0, 7); g.fill(); ink(3); g.stroke(); oval(W / 2, FLOOR + 32, 176, 24, '#e8c27a', 2.5);
    strokes(60, 40, W / 2 - 130, FLOOR + 18, W / 2 + 130, FLOOR + 46, 12, 2.5, '#c99a4e');
    if (view.T < -60) { box(214, view.T + 30, 110, Math.min(130, -view.T), 5, '#fff6e2', 4); box(224, view.T + 40, 90, Math.min(110, -view.T - 20), 2, '#bfe3f2', 3); curve(269, view.T + 40, 269, view.T + 90, 269, view.T + 20 + Math.min(130, -view.T), 4); }
  },
  draw(P) { drawCord(P); if (P.pic) drawCat(P); if (P.feather) at(P.feather.x, P.feather.y, drawFeather, P.feather.rot); if (P.bun.show) at(P.bun.x, P.bun.y, () => drawBun(1.05), P.bun.rot); drawVacuum(P); if (P.car) { drawCar(P.car.x); } },
  *start(P, n) { n.x = view.L - 50; yield walk(n, 92, 210); n.look = [0.9, -0.3]; yield* say(n, 0.6, 'ilo'); P.on = true; snd('narina', 0.35, 0.7); yield 0.5; P.on = false; n.mood = 'viha'; },
  hot: P => [
    { x: 298, y: 262, r: 52, id: 'nyrkki' }, { x: 206, y: 288, r: 26, id: 'suutin' }, { x: 120, y: 96, r: 46, id: P.pic ? 'kissa' : 'pistoke' },
    ...(P.feather ? [{ x: P.feather.x, y: P.feather.y, r: 28, id: 'sulka' }] : []),
  ],
  next: P => (!P.pic ? 'pistoke' : P.feather ? 'sulka' : 'kissa'),
  gag: {
    *nyrkki(P, n) {
      yield walk(n, 148, 200); n.armR = 1.2; yield 0.25; n.armR = 0; snd('potku', 0.5); emit('tahti', 200, 270, 4); yield 0.3;
      P.on = true; const hum = G.hum = S && S.loop('humina', { vol: 0.35 }); n.mood = 'pelko'; n.puff = 0.8; n.armR = 0.2; babble(400, 6, 1);
      yield shiver(n, 3, 0.7); yield to(n, { long: 0.5, x: 160 }, 0.4, ease.in); snd('suhahdus', 0.6);
      yield to(n, { x: 205, sx: 0.12, sy: 0.12 }, 0.28, ease.in); n.show = false; snd('pop', 0.5);
      yield tw(0.9, k => { P.bulge = k; }, ease.lin); P.bulge = 0; P.full = 1; snd('kupla', 0.5); P.eyes = 'kiinni'; yield 0.7; snd('pruut', 0.6);
      if (hum) hum.stop(); P.on = false; P.full = 0; P.eyes = ''; Object.assign(n, { show: true, x: 290, y: 200, sx: 0.4, sy: 1.7, long: 0, puff: 0, mood: 'pyorys', dir: -1 });
      emit('poly', 300, 200, 9, { a: -1.6, v: 160 }); yield par(hop(n, 90, 0.8, 120, FLOOR), to(n, { rot: -6.28 }, 0.8, ease.lin)); n.rot = 0; snd('tomahdys', 0.4);
      yield 0.7; snd('boing', 0.5); yield to(n, { sx: 1.5, sy: 0.55 }, 0.12); yield to(n, { sx: 1, sy: 1 }, 0.4, ease.back); n.dir = 1;
    },
    *sulka(P, n) {
      yield walk(n, 54); snd('valinta', 0.3); P.feather = null; n.hold = () => at(4, -8, drawFeather, 0.6, 0.9); yield walk(n, 160); n.mood = 'ilo'; n.armR = 0.5;
      for (let i = 0; i < 6; i++) { n.armR = i % 2 ? 0.7 : 0.2; P.eyes = 'kiinni'; snd('askel', 0.15, 1.8); yield 0.14; }
      for (let i = 1; i < 4; i++) { P.full = i * 0.7; snd('narina', 0.2, 1 + i * 0.25); yield 0.32; } n.mood = 'pelko'; n.look = [0.9, 0]; yield 0.3;
      P.full = 0; P.eyes = ''; snd('jarru', 0.5); snd('suhahdus', 0.6, 0.7); G.shake = 0.35; n.hold = null; n.bald = 1; n.hat = 1;
      emit('karva', 170, 250, 24, { a: Math.PI, v: 330, d: 1.6 }); emit('poly', 190, 280, 8, { a: Math.PI, v: 260 });
      const pic = P.pic; yield par(hop(n, 24, 0.5, 74), to(n, { rot: -0.5 }, 0.5), hop(pic, 40, 0.8, view.L - 90, 210), to(pic, { rot: -7 }, 0.8, ease.lin)); P.pic = null; snd('puu', 0.5); // the wall behind it is bare now
      yield to(n, { rot: 0 }, 0.2); n.look = [0.3, 0.9]; yield 0.8; n.look = [0, 0]; n.armL = -0.4; n.armR = -0.4; yield* say(n, 0.6, 'pelko', 5);
      yield shiver(n, 2, 0.9); n.bald = 0; n.puff = 1.6; snd('pop', 0.6); yield to(n, { puff: 0 }, 0.5, ease.out); n.mood = 'viha';
    },
    *kissa(P, n) {
      yield walk(n, 78); n.look = [0.5, -1]; n.mood = 'tylsa'; n.tongue = 14; snd('pruut', 0.4); yield 0.7; n.tongue = 0;
      P.cat = true; snd('narina', 0.5, 1.9); babble(160, 3); G.shake = 0.2; yield tw(0.7, k => { P.catTilt = k === 1 ? 0 : Math.sin(k * 40) * 0.05; });
      n.mood = 'pelko'; n.puff = 1; yield 0.3; n.puff = 0; n.hide = 1; snd('pop', 0.5); yield 0.7; P.cat = false; if (!P.feather) { const f = P.feather = { x: 96, y: 130, rot: 0 }; yield par(to(f, { y: FLOOR - 14, rot: 0.9 }, 1.1, ease.lin), tw(1.1, k => { f.x = lerp(96, 34, k) + Math.sin(k * 12) * 16 * (1 - k); }, ease.lin)); } yield walk(n, 30, 60); yield 0.3; yield walk(n, 92, 60);
      yield 0.4; n.hide = 0; snd('pop', 0.4, 1.3); n.dir = 1; n.look = [0.1, -1]; yield 0.6; n.look = [0.6, 0];
    },
    *suutin(P, n) { // the nozzle takes only the hat, and gives it back somewhere else
      yield walk(n, 152); n.look = [0.9, 0.9]; yield to(n, { rot: 0.5 }, 0.3); P.on = true; snd('suhahdus', 0.5, 1.3); n.hatY = 0; yield to(n, { hatY: -30, hatRot: 1 }, 0.2); n.hat = 0; n.hatY = n.hatRot = 0; snd('pop', 0.5);
      yield to(n, { rot: 0 }, 0.2); n.mood = 'pelko'; yield tw(0.8, k => { P.bulge = k; }, ease.lin); P.bulge = 0; P.on = false; yield* say(n, 0.8, 'viha', 6); n.armR = 1.3; snd('potku', 0.4); G.shake = 0.15; yield 0.2; snd('pruut', 0.4);
      P.hatFly = { x: 300, y: 210, rot: 0 }; yield par(hop(P.hatFly, 110, 0.9, n.x, FLOOR - 16), to(P.hatFly, { rot: 9.42 }, 0.9, ease.lin)); P.hatFly = null; n.hat = 1; n.hatRot = 0.5; yield* land(n); yield 0.5; n.hatRot = 0; snd('naksu', 0.4);
    },
    *pistoke(P, n, m) {
      yield walk(n, 92); n.dir = 1; n.armR = 0.9; n.look = [0.5, -1]; yield 0.3;
      for (let i = 0; i < 3; i++) { snd('narina', 0.25, 1.3); yield to(n, { long: 0.18, rot: 0.25 }, 0.22); yield to(n, { long: 0, rot: 0.05 }, 0.15); }
      P.off = true; snd('pop', 0.6); yield par(hop(n, 30, 0.45, 130), to(n, { rot: 6.28 }, 0.45)); n.rot = 0; n.dir = 1; yield* land(n);
      snd('jarru', 0.4, 0.6); yield par(to(P, { sag: 1 }, 1), to(P.bun, { y: 238 }, 1)); yield 0.3; n.mood = 'ilo';
      yield par(hop(P.bun, 26, 0.5, 236, FLOOR - 16), to(P.bun, { rot: -2 }, 0.5)); snd('osuma', 0.3); yield to(P.bun, { x: 196, rot: -4 }, 0.5); n.armR = 1; yield* say(n, 0.5, 'ilo');
      P.car = { x: view.L - 80 }; m.dir = 1; m.onCar = 1; snd('lasku', 0.4); yield tw(0.75, k => { P.car.x = lerp(view.L - 80, 196, k); m.x = P.car.x - 6; m.y = FLOOR - 28; if (P.car.x > n.x - 50) { n.mood = 'pelko'; n.y = FLOOR - 60 * Math.sin(Math.min(1, (P.car.x - n.x + 50) / 110) * 3.14); } }, ease.lin);
      n.y = FLOOR; P.bun.show = false; m.hold = bun(1); m.arm = 1; snd('torvi', 0.3, 1.4);
      yield tw(0.8, k => { P.car.x = lerp(196, view.R + 100, k); m.x = P.car.x - 6; }, ease.in); yield* fury(n); yield walk(n, view.R + 70, 330); return true;
    },
  },
};

// ==== 4. The fridge: the bun is frozen in an ice cube
const fridge = {
  id: 'jaakaappi',
  setup: () => ({ ice: { melt: 0 }, jelly: 0, egg: { open: false, chick: 20 }, chickOut: null, tries: 0, jar: { x: 300, y: FLOOR - 160, rot: 0, open: 0 }, dark: 0, eyes: 0, mouseEyes: null }),
  bg() {
    walls('#cfe8f2', '#e9f5fa', '#8fb8c9');
    for (let y = FLOOR - 160; y > view.T - 20; y -= 170) { box(view.L - 9, y, view.R - view.L + 18, 12, 2, '#b4d8e6', 3); if (y < 130) { at(70, y, () => { box(-24, -74, 48, 74, 6, '#fff', 3); shape([[-24, -74], [-14, -94], [14, -94], [24, -74]], '#e6eef2', 3); box(-24, -50, 48, 22, 0, '#5aa6d6', 0); }); at(170, y, () => { for (const [x, h] of [[-26, 40], [6, 52]]) { box(x, -h, 30, h, 6, '#e8b04c', 3); box(x + 2, -h - 6, 26, 9, 3, '#c9473d', 3); } }); at(285, y, () => { shape([[-40, 0], [-34, -34], [36, -44], [44, 0]], '#ffd23f', 3); for (const [x, q, r] of [[-14, -15, 6], [16, -24, 5], [24, -9, 4]]) oval(x, q, r, r, '#e0a92a', 2); }); } }
    for (let x = view.L + 14; x < view.R; x += 26) curve(x, FLOOR - 4, x - 5, FLOOR + 60, x - 12, view.B, 2, '#c4dfe9');
    strokes(33, 30, view.L, 150, view.R, FLOOR - 20, 8, 3, '#fff');
  },
  draw(P) { at(306, FLOOR, () => drawJelly(P.jelly)); at(30, FLOOR, () => drawEgg(P.egg)); at(212, FLOOR, () => drawIce(P.ice)); at(P.jar.x, P.jar.y, () => drawJar(P.jar.open), P.jar.rot); },
  over(P) {
    if (P.chickOut) at(P.chickOut.x, P.chickOut.y, () => drawChick(0), 0, P.chickOut.dir || 1, 1);
    if (P.dark) { g.fillStyle = `rgba(20,16,28,${P.dark})`; g.fillRect(view.L, view.T, view.R - view.L, view.B - view.T); }
    const pair = (x, y, r, q) => { for (const s of [-1, 1]) { oval(x + s * r * 1.15, y, r, r * 1.1, '#fff', 0); oval(x + s * r * 1.15 + q * r * 0.45, y, r * 0.4, r * 0.45, INK, 0); } };
    if (P.eyes) pair(G.N.x + 5, FLOOR - 58, 11, P.eyes);
    if (P.mouseEyes) pair(P.mouseEyes, FLOOR - 62, 7, -1);
  },
  *start(P, n) { n.x = 98; n.y = view.T - 60; n.mood = 'pelko'; snd('putoaminen', 0.35); yield to(n, { y: FLOOR, rot: 6.28 }, 0.7, ease.in); n.rot = 0; snd('tomahdys', 0.5); yield* land(n, 0.6); yield shiver(n, 2, 0.8); n.look = [1, 0.3]; yield* say(n, 0.5, 'ilo'); n.mood = 'viha'; },
  hot: P => [
    { x: 212, y: 262, r: 40, id: ['kieli', 'lusikka'][P.tries % 2] }, { x: 306, y: 276, r: 34, id: 'hyytelo' }, { x: 30, y: 276, r: 30, id: 'muna' },
    { x: P.jar.x, y: P.jar.y - 18, r: 24, ...(P.jar.open ? { id: 'chili' } : P.jar.y < FLOOR ? { nope: 'ylos', at: 286 } : { nope: 'kiinni', at: 98 }) },
  ],
  next: P => (P.jar.open ? 'chili' : P.jar.y < FLOOR ? 'hyytelo' : 'muna'),
  gag: {
    *kieli(P, n) {
      const tip = () => 176 - n.x - 10; // from the mouth to the ice
      P.tries++; yield walk(n, 126); n.mood = 'ilo'; yield tw(0.4, k => { n.tongue = tip() * k; }); snd('litsahdus', 0.4); yield 0.7; n.mood = 'pelko'; snd('jaa', 0.3);
      for (const x of [96, 122, 72, 112, 50]) { yield tw(0.35, ((a) => k => { n.x = lerp(a, x, k); n.tongue = tip(); n.walk = k * 7; })(n.x)); snd('narina', 0.25, x < 80 ? 1.6 : 1.1); babble(300, 2); }
      yield 0.4; snd('boing', 0.5); yield tw(0.12, ((a) => k => { n.x = lerp(a, 148, k); n.tongue = tip(); })(n.x)); G.shake = 0.25; snd('osuma', 0.5); n.long = -0.35; emit('tahti', 172, 240, 7); n.mood = 'pyorys'; n.tongue = 20; yield 0.6; yield to(n, { long: 0 }, 0.2, ease.back);
      yield par(hop(n, 20, 0.4, 98)); n.mood = 'suru'; yield* say(n, 0.8, 'suru', 5); n.tongue = 0;
    },
    *lusikka(P, n) {
      P.tries++; yield walk(n, 118); n.hold = () => at(2, -10, drawSpoon, 0, 1.2); yield to(n, { armR: 1.4, rot: -0.2 }, 0.35); yield 0.15; n.armR = 0.1; n.rot = 0.1; snd('metalli', 0.5); emit('tahti', 172, 236, 4); G.shake = 0.15;
      n.mood = 'pyorys'; n.hat = 0; P.hatFly = { x: n.x, y: n.y - 84, rot: 0 };
      const up = hop(P.hatFly, 90, 1.5, n.x, n.y - 80), sh = shiver(n, 7, 1.5); yield par(up, sh, tw(1.5, k => { n.sx = 1 + Math.sin(k * 90) * 0.12 * (1 - k); n.sy = 2 - n.sx; })); n.sx = n.sy = 1; P.hatFly = null; n.hat = 1; yield* land(n); n.hold = null; snd('lusikka', 0.4); yield 0.4; n.mood = 'viha';
    },
    *hyytelo(P, n) {
      yield walk(n, 248); n.mood = 'ilo'; yield hop(n, 70, 0.55, 306, FLOOR - 44);
      for (const h of [60, 110, 190]) { snd('boing', 0.45, 1.3 - h / 400); P.jelly = 1; yield to(P, { jelly: 0 }, 0.12, ease.out); if (h > 100) n.mood = 'pelko'; const up = [hop(n, h, 0.45 + h / 300), to(P, { jelly: -0.25 }, 0.2), to(n, { rot: n.rot + 6.283 }, 0.45 + h / 300)], knock = h > 150 && P.jar.y < FLOOR; if (knock) { snd('metalli', 0.4); up.push(hop(P.jar, 40, 0.8, 150, FLOOR), to(P.jar, { rot: -6.283 }, 0.8, ease.lin)); } yield par(...up); if (knock) { P.jar.rot = 0; snd('osuma', 0.4); emit('poly', 150, FLOOR, 4); } } // the highest bounce hits the shelf
      n.rot = 0; snd('litsahdus', 0.6); emit('pisara', 306, 270, 12, { a: -1.57, v: 200, c: '#e23c5c' }); P.jelly = 1; n.y = FLOOR - 14; n.tint = '#e23c5c'; n.tintK = 0.7; yield 0.7; yield par(hop(n, 50, 0.6, 232, FLOOR), to(P, { jelly: 0 }, 0.6, ease.back)); n.dir = -1;
      n.tongue = 16; snd('nams', 0.5); yield 0.5; n.tongue = 0; yield shiver(n, 6, 0.5); emit('pisara', n.x, 250, 10, { c: '#e23c5c' }); n.tint = null; yield walk(n, 98);
    },
    *muna(P, n) {
      const e = P.egg; yield walk(n, 96); n.dir = -1; n.mood = 'tylsa'; n.look = [0.9, 0.5]; for (let i = 0; i < 3; i++) { snd('naksu', 0.4, 1 + i * 0.2); yield 0.22; }
      e.open = true; e.chick = 6; snd('pop', 0.5); yield to(e, { chick: -14 }, 0.25, ease.back); n.mood = 'ilo'; snd('lintu', 0.12, 2.2); yield 0.7;
      e.chick = null; const c = P.chickOut = { x: 30, y: FLOOR - 14, dir: 1 }; yield hop(c, 40, 0.5, n.x, FLOOR - 102); n.mood = 'tylsa'; n.look = [0, -1]; yield 0.4;
      for (let i = 0; i < 4; i++) { snd('puu', 0.35, 1.5); yield hop(c, 9, 0.15); n.sy = 0.9; yield to(n, { sy: 1 }, 0.08); emit('tahti', n.x, FLOOR - 100, 1); }
      yield* say(n, 0.7, 'viha', 6);
      if (P.jar.y === FLOOR && !P.jar.open) { yield hop(c, 30, 0.5, P.jar.x, FLOOR - 38); n.dir = 1; n.look = [0.8, 0.6]; for (let i = 0; i < 4; i++) { snd('puu', 0.35, 1.8); yield hop(c, 9, 0.15); } P.jar.open = 1; snd('pop', 0.6); emit('tahti', P.jar.x, FLOOR - 40, 5); yield 0.5; } // a beak opens what hands cannot
      c.dir = -1; yield hop(c, 40, 0.5, 30, FLOOR - 6); P.chickOut = null; yield 0.15; e.open = false; e.chick = 20; snd('naksu', 0.4); n.mood = 'tylsa'; n.look = [0.9, 0]; yield 0.6;
    },
    *chili(P, n, m) {
      yield walk(n, 100); n.dir = 1; P.jar.open = 2; snd('valinta', 0.3); n.hold = () => at(4, -6, drawChili); n.armR = 0.8; n.mood = 'ilo'; yield 0.4; n.mouth = 1; yield 0.25; n.hold = null; snd('rouske', 0.5); n.mouth = 0; yield 0.3; snd('nams', 0.5); yield 0.5;
      n.mood = 'tylsa'; yield 0.4; n.tint = '#e8331f'; n.mood = 'pelko'; snd('kupla', 0.4); yield to(n, { tintK: 1, puff: 0.8 }, 0.9, ease.lin); emit('poly', n.x, 200, 8, { a: -1.57, v: 120 }); yield shiver(n, 4, 0.5);
      yield walk(n, 108, 400); n.dir = 1; n.mouth = 1; n.mood = 'viha'; snd('suhahdus', 0.6, 0.5); const w = to(P.ice, { melt: 1 }, 1.7, ease.lin), f = w.f; let last = 0;
      w.f = k => { f(k); if (k - last > 0.03) { last = k; emit('liekki', n.x + 26, n.y - 36, 2, { a: 0.02, v: 260, d: 0.55 }); emit('pisara', 212, 250, 1, { a: -1.57, v: 120 }); } }; yield w;
      n.mouth = 0; n.puff = 0; yield to(n, { tintK: 0 }, 0.5); n.tint = null; snd('royhtays', 0.4); emit('poly', n.x + 26, n.y - 40, 2, { a: 0, v: 40 }); yield 0.5; n.mood = 'ilo'; yield walk(n, 150); yield* say(n, 0.4, 'ilo');
      // the light goes out: only eyes are left, and there are too many of them
      snd('naksu', 0.5); P.dark = 0.97; P.eyes = 0.8; yield 1; snd('askel', 0.3, 1.3); yield 0.3; P.mouseEyes = 262; yield 0.8; P.eyes = -0.8; yield 0.4; P.eyes = 0.8; yield 0.5; P.mouseEyes = null; snd('suhahdus', 0.4); yield 0.6;
      P.ice.bun = false; m.show = false; P.dark = 0; P.eyes = 0; snd('naksu', 0.5); n.mood = 'pelko'; n.look = [0.9, 0.6]; yield 0.9; yield* fury(n); yield walk(n, view.R + 70, 330); return true;
    },
  },
};

// ==== 6. The mouse hole, a tug of war and the end
const TUG = { tap: 0.075, back: 0.08 };
const hole = {
  id: 'kolo',
  setup: () => ({ eyes: true, pot: { x: 58, y: 128, rot: 0, on: false }, antX: 24, antWalk: 0, antDir: 1, antLoad: false, cheese: null, chunk: { x: 92, y: 117, rot: 0, place: 'hylly' }, horn: true, tug: null, halves: null, crumb: null, share: false }),
  bg() {
    walls('#d8b0a4', '#b98a62', '#a87c70');
    for (let x = Math.floor(view.L / 52) * 52; x < view.R; x += 52) for (let y = Math.floor(view.T / 52) * 52, k = 0; y < 230; y += 52, k++) { const q = x + (k % 2 ? 26 : 0); oval(q, y, 5, 5, '#c4887c', 0); for (let i = 0; i < 5; i++) oval(q + Math.cos(i * 1.256) * 8, y + Math.sin(i * 1.256) * 8, 4, 4, '#e6c8bd', 0); }
    box(view.L - 9, 244, view.R - view.L + 18, 44, 2, '#f4e6d0', 3.5); curve(view.L, 256, 0, 256, view.R, 256, 2, '#cbb592');
    for (let y = FLOOR + 22; y < view.B; y += 36) curve(view.L, y, W / 2, y + 1, view.R, y, 2, '#9a7050');
    box(18, 128, 84, 10, 3, '#8a5a3c', 3.5); curve(30, 139, 30, 150, 42, 139, 3); curve(90, 139, 90, 150, 78, 139, 3);
  },
  draw(P) { drawHole(P); if (P.horn) at(196, FLOOR - 16, drawHorn, 0, 0.9); if (P.chunk && P.chunk.place !== 'muurahainen') at(P.chunk.x, P.chunk.y, drawCheese, P.chunk.rot); if (!P.pot.on) at(P.pot.x, P.pot.y, drawPot, P.pot.rot); drawAnt(P); if (P.chunk && P.chunk.place === 'muurahainen') at(P.antX, FLOOR - 10 + Math.abs(Math.sin(P.antWalk)) * 2, drawCheese, 0, 0.9); if (P.crumb) at(P.crumb.x, P.crumb.y, drawCrumb); },
  over(P, n, m) {
    if (P.pot.on) at(n.x, n.y - 80 * n.sy, drawPot, P.pot.rot);
    if (P.cheese) { curve(P.cheese.hx, P.cheese.hy, (P.cheese.hx + P.cheese.x) / 2, P.cheese.y + 14, P.cheese.x, P.cheese.y, 2); at(P.cheese.x, P.cheese.y, drawCheese); }
    if (P.tug) { const x = (n.x + m.x) / 2 + 2; at(x, FLOOR - 40 + wob(3, 1.5), () => drawBun(1.1), 0, 1 + P.tug.k * 0.5, 1 - P.tug.k * 0.25); if (P.tug.n < 4 || G.idle > 2) at(x - 4, FLOOR + 26 + Math.abs(Math.sin(G.t * 6)) * 12, drawFinger); }
    if (P.halves) for (const h of P.halves) if (h.show !== false) at(h.x, h.y, () => drawBun(h.s || 1.1, h.side), h.rot || 0);
  },
  *start(P, n, m) { m.x = 180; m.dir = 1; m.hold = bun(0.9); m.arm = 0.8; P.eyes = false; n.x = view.L - 60; yield par(walk(m, 290, 200), walk(n, 120, 230)); m.show = false; snd('pop', 0.4); P.eyes = true; yield 0.3; yield* say(n, 0.7, 'viha', 6); },
  hot: P => [
    { x: 290, y: 262, r: 46, id: 'paa' }, { x: 50, y: 96, r: 34, id: 'ruukku' }, { x: P.antX, y: FLOOR + 2, r: 28, id: 'muurahainen' }, { x: 196, y: FLOOR - 16, r: 24, id: 'torvi' },
    ...(P.chunk.place === 'hylly' ? [{ x: 96, y: 117, r: 20, nope: 'ylos', at: 96 }] : P.chunk.place === 'lattia' ? [{ x: P.chunk.x, y: P.chunk.y, r: 24, id: 'juusto' }] : []),
  ],
  next: P => ({ hylly: 'torvi', muurahainen: 'muurahainen', lattia: 'juusto' }[P.chunk.place]),
  gag: {
    *paa(P, n) {
      yield walk(n, 70); n.walk = 0; for (let i = 0; i < 3; i++) { snd('askel', 0.3); n.walk += 1.6; yield 0.16; } P.eyes = false; yield walk(n, 236, 420); yield to(n, { rot: 1.5, x: 262, y: FLOOR - 30 }, 0.1); snd('tomahdys', 0.5); G.shake = 0.3; n.stuck = 1; emit('poly', 262, 260, 6);
      for (let i = 0; i < 5; i++) { n.walk += 4; yield tw(0.25, ((w) => k => { n.walk = w + k * 12; })(n.walk)); if (i % 2) babble(190, 3); }
      for (let i = 0; i < 3; i++) { snd('narina', 0.3, 1 + i * 0.2); yield to(n, { sy: 1.35 }, 0.25); yield to(n, { sy: 1 }, 0.15); }
      snd('pop', 0.6); n.stuck = 0; n.walk = 0; yield par(hop(n, 50, 0.6, 130, FLOOR), to(n, { rot: 0, sx: 0.45, sy: 1.6 }, 0.6)); P.eyes = true; n.mood = 'pyorys'; yield 0.8; snd('boing', 0.4); yield to(n, { sx: 1, sy: 1 }, 0.4, ease.back);
    },
    *torvi(P, n) {
      yield walk(n, 168); n.dir = 1; P.horn = false; n.hold = () => at(8, -14, drawHorn, 0, 1.1); n.armR = 0.5; yield 0.3; snd('torvi', 0.3, 1.1); n.puff = 0.3; emit('nuotti', 215, 235, 3, { a: -0.4, v: 60, d: 1 }); yield 0.6; n.puff = 0; n.mood = 'ilo'; yield 0.7; n.mood = 'tylsa'; yield 0.4;
      P.eyes = false; snd('torvi', 0.55, 0.6); G.shake = 0.5; n.hold = null; n.mood = 'pelko'; n.puff = 1.5; emit('nuotti', 260, 250, 9, { a: Math.PI, v: 260, d: 1.1 }); emit('poly', 250, 260, 6, { a: Math.PI, v: 220 });
      yield par(hop(n, 30, 0.6, 60), to(n, { rot: -6.283 }, 0.6)); n.rot = 0; P.horn = true; yield* land(n, 0.5); n.mood = 'pyorys';
      const c = P.chunk; if (c.place === 'hylly') { for (const r of [0.2, -0.15, 0.3]) yield to(c, { rot: r }, 0.13); snd('putoaminen', 0.25); yield par(hop(c, 12, 0.6, P.antX, FLOOR - 10), to(c, { rot: 0 }, 0.6)); c.place = 'muurahainen'; snd('pop', 0.5); } // the blast shook the shelf
      yield 0.9; n.puff = 0; P.eyes = true; n.mood = 'viha'; yield walk(n, 112); // out of the way of the ant
    },
    *ruukku(P, n) {
      const p = P.pot; yield walk(n, 58); n.dir = 1; n.look = [0, -1]; n.mood = 'ilo'; yield hop(n, 16, 0.25); snd('puu', 0.3); yield tw(0.7, k => { p.rot = Math.sin(k * 25) * 0.15 * k; }); n.mood = 'pelko'; p.rot = 0;
      yield to(p, { y: FLOOR - 80 }, 0.25, ease.in); p.on = true; snd('tomahdys', 0.5); G.shake = 0.2; emit('poly', 58, 220, 5); yield to(n, { sy: 0.45, sx: 1.4 }, 0.08); n.mood = 'pyorys'; yield 0.6; yield to(n, { sy: 1, sx: 1 }, 0.3, ease.back);
      n.mood = 'ilo'; yield walk(n, 180, 80); n.armL = n.armR = 1.1; for (let i = 0; i < 3; i++) { emit('nuotti', n.x, 190, 1, { a: -1.5, v: 40 }); n.dir *= -1; yield hop(n, 12, 0.3); } yield walk(n, 58, 120); p.on = false; snd('suhahdus', 0.3); yield par(hop(p, 30, 0.6, 58, 128), hop(n, 10, 0.4)); snd('puu', 0.3); n.dir = 1;
    },
    *muurahainen(P, n) {
      yield walk(n, 96); n.dir = -1; n.look = [0.8, 0.9]; n.mood = 'tylsa'; yield 0.5; n.mood = 'viha'; n.armR = 1.2; yield* say(n, 0.4); P.antDir = 1; const go = (x, d) => { const a = P.antX; return tw(d, k => { P.antX = lerp(a, x, k); P.antWalk += 0.6; }, ease.lin); };
      yield go(n.x, 0.5); if (P.chunk.place === 'muurahainen') { Object.assign(P.chunk, { x: P.antX, y: FLOOR - 10, place: 'lattia' }); snd('suhahdus', 0.4); yield hop(P.chunk, 50, 0.45, 156, FLOOR - 10); } n.mood = 'pelko'; n.armR = 0.4; // hands free for something bigger
      n.look = [0, 1]; yield 0.3; snd('hyppy', 0.3); yield to(n, { y: FLOOR - 14 }, 0.3); const nx = n.x; babble(330, 5);
      const carry = (x, d) => { const a = P.antX; P.antDir = Math.sign(x - a); return tw(d, k => { P.antX = lerp(a, x, k); n.x = P.antX; P.antWalk += 0.6; n.rot = k === 1 ? 0 : Math.sin(k * 20) * 0.08; }, ease.lin); };
      yield carry(200, 1); yield carry(40, 1.1); yield carry(nx + 20, 0.6); snd('tomahdys', 0.3); yield hop(n, 20, 0.35, 92, FLOOR); yield* land(n); P.antDir = -1; yield go(24, 0.6); P.antDir = 1; n.dir = -1; n.mood = 'tylsa'; yield 0.5; n.dir = 1;
    },
    *juusto(P, n, m) {
      yield walk(n, 102); P.chunk.place = 'syotti'; P.chunk.x = -999; const c = P.cheese = { x: n.x + 48, y: FLOOR - 50, hx: n.x + 46, hy: FLOOR - 52 }; n.armR = 0.4; yield 0.2; snd('suhahdus', 0.4); yield hop(c, 40, 0.5, 240, FLOOR - 12); yield 0.5;
      P.eyes = false; Object.assign(m, { show: true, x: 290, dir: -1, hold: bun(0.9), arm: 0.8, mood: 'ilo' }); yield* say(m, 0.5);
      for (const x of [212, 184]) { snd('narina', 0.15, 2); yield par(to(c, { x }, 0.35), walk(m, x + 46, 110)); yield 0.2; } n.mood = 'ilo'; yield 0.3; P.cheese = null; m.hold = null; n.x = 126; n.armR = 0.1; m.arm = 0; m.x = 206; m.mood = 'pelko'; n.mood = 'viha'; snd('naksu', 0.4);
      const g0 = P.tug = { k: 0, n: 0 }; while (g0.k < 1) { const s = (Math.sin(G.t * 13) * 2.5); n.x = 126 - g0.k * 22 + s; m.x = 206 + g0.k * 14 + s; n.rot = -0.12 - g0.k * 0.2; m.rot = 0.12; yield 1 / 60; }
      P.tug = null; P.share = true; n.rot = m.rot = 0; snd('pop', 0.6); snd('osuma', 0.4); G.shake = 0.2; emit('muru', 164, 260, 14); P.crumb = { x: 164, y: 258 }; const [a, b] = P.halves = [{ x: 154, y: 258, side: -1, rot: 0 }, { x: 174, y: 258, side: 1, rot: 0 }];
      yield par(hop(n, 40, 0.5, 74), hop(m, 40, 0.5, 262), hop(a, 40, 0.5, 118, FLOOR - 40), hop(b, 40, 0.5, 218, FLOOR - 40), hop(P.crumb, 60, 0.5, 164, FLOOR - 5)); n.mood = m.mood = 'pelko'; yield 1; n.look = [0.6, 0.8]; yield 0.4; n.mood = m.mood = 'ilo'; babble(240, 4, 0.5); yield 0.7;
      for (let i = 3; i--;) { snd(i ? 'rouske' : 'nams', 0.45); n.mouth = m.mouth = 1; yield 0.16; n.mouth = m.mouth = 0; a.s = b.s = 0.3 + i * 0.27; if (!i) P.halves = null; emit('muru', 118, 258, 3); emit('muru', 218, 258, 3); yield 0.28; } snd('royhtays', 0.35); yield 0.8;
      n.look = [0.6, 0.9]; n.mood = 'tylsa'; m.mood = 'virne'; yield 0.7; n.mood = 'viha'; yield* say(n, 0.4); m.mood = 'pelko'; // one crumb is left
      const w = [walk(n, 128, 260), walk(m, 204, 260)]; yield par(...w); snd('tomahdys', 0.4); emit('poly', 165, 270, 14, { v: 130 }); G.shake = 0.2; yield 0.3;
      P.antDir = 1; const run = (x, d) => { const q = P.antX; P.antDir = Math.sign(x - q); return tw(d, k => { P.antX = lerp(q, x, k); P.antWalk += 0.6; if (P.antLoad) P.crumb = null; }, ease.lin); };
      yield run(160, 0.7); P.antLoad = true; snd('naksu', 0.4); n.look = [0.5, 1]; yield run(view.L - 40, 1.6); n.mood = 'pelko'; m.mood = 'pelko'; yield 0.8; n.mood = m.mood = 'ilo'; babble(260, 8, 0.4); for (let i = 0; i < 3; i++) yield par(hop(n, 16, 0.3), hop(m, 16, 0.3)); snd('voitto', 0.4); return true;
    },
  },
};
