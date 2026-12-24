// The two space action scenes: 26 the flight, 28 the choir. Like the ones before them: nothing
// starts until the first touch, nothing can be lost, and a hit plays its gag and goes on.
'use strict';

// ==== 26. The flight: drag the rocket anywhere, along the crumbs the thief drops
const FLY = { need: 8, speed: 150, follow: 420, reach: 40, wide: 7, hit: 40, lift: 62 }; // lift: the rocket is above the finger, not under it
const flight = {
  id: 'lento', arcade: true,
  setup: () => ({ go: false, tx: null, ty: null, r: { x: 180, y: 250, rot: 0 }, h: newHero(0, 0), things: [], got: 0, missed: 0, n: 0, wait: 0, last: 180, road: 0, done: false, crash: null, ufo: null, moon: null, dish: null, foam: 1 }),
  bg() { starry('#191b3e', 60); },
  draw(P) {
    const h = view.B - view.T + 80; for (let i = 0; i < 34; i++) { const v = 0.3 + hash(i + 3) * 0.9, y = view.T - 40 + (hash(i + 60) * h + P.road * v) % h, x = lerp(view.L, view.R, hash(i + 20)); curve(x, y, x, y + 3, x, y + 4 + v * 9, 2.2, '#aeb4e8'); }
    if (P.moon) { oval(180, P.moon.y + 420, 460, 420, '#d6cfe2', 4); for (const [x, y] of [[90, 60], [260, 74], [180, 120]]) at(x, P.moon.y + y, () => drawCrater(30)); }
    for (const t of P.things) at(t.x, t.y, t.kind === 'muru' ? () => { if (!t.ok) drawCrumbs(1.25); } : t.kind === 'kivi' ? () => drawSpaceRock(t) : () => drawSatellite(t), t.tilt || 0); if (P.ufo) at(P.ufo.x, P.ufo.y, drawUfo, P.ufo.rot);
    const r = P.r, n = P.h; at(r.x, r.y, () => {
      for (let i = 0; i < 6; i++) if (P.foam > 0.1) oval((hash(i + boil) - 0.5) * 26, 108 + i * 13 * P.foam, 13 - i, 11 - i, i % 2 ? '#fff' : '#f0dcc4', 0);
      at(0, 78, () => { drawRocket({ nose: 1, door: 1, soda: 1 }); g.save(); g.beginPath(); g.rect(-17, -50, 34, 46); g.clip(); drawMouse({ ...newMouse(-8, 14), dir: 1, mood: P.mood || 'ilo', sx: 0.72, sy: 0.72 }); g.restore(); }); drawHero({ ...n, x: 60, y: 62, dir: -1 }); if (P.dish) at(60 + P.dish.x, 62 + P.dish.y, drawDish, P.dish.rot, 1.2);
    }, r.rot, 0.62);
  },
  over(P) { for (let i = 0; i < FLY.need; i++) at(180 + (i - (FLY.need - 1) / 2) * 25, 24, () => (i < P.got ? drawCrumbs(0.8) : oval(0, 0, 4, 4, '#7f86c4', 0))); if (!P.go && !G.act) at(180 + Math.sin(G.t * 2.4) * 60, P.r.y + 84 + Math.cos(G.t * 2.4) * 14, drawFinger); },
  *start(P, n, m) { // the cast is drawn on the rocket, not on the stage
    n.x = m.x = -3000; n.show = m.show = false; P.r.y = view.B + 130; const u = P.ufo = { x: 180, y: view.B + 60, rot: 0 }; P.h.mood = 'viha'; snd('humina', 0.4); yield to(u, { y: Math.max(view.T, -60) + 60 }, 1, ease.out); babble(700, 5, 0.4); yield shiver(u, 5, 0.4); snd('suhahdus', 0.6); yield par(to(u, { y: view.T - 90 }, 0.5, ease.in), to(P.r, { y: 250 }, 1, ease.out)); P.ufo = null; yield* say(P.h, 0.4, 'viha');
  },
  press(P, n, x, y) { if (!G.act) P.go = true; P.tx = x; P.ty = y - FLY.lift; }, drag(P, n, x, y) { if (P.go) { P.tx = x; P.ty = y - FLY.lift; } }, release(P) { P.tx = null; },
  tick(P, n, m, dt) {
    n.x = m.x = -3000; if (!G.act || P.moon === null) P.road += (P.go ? FLY.speed : 30) * dt; if (!P.go || P.done || G.act) return;
    const r = P.r, h = P.h; let vx = 0; if (P.tx !== null) { const dx = clamp(P.tx, 26, 334) - r.x, dy = clamp(P.ty, 84, 326) - r.y, d = Math.hypot(dx, dy), k = d ? Math.min(1, FLY.follow * dt / d) : 0; r.x += dx * k; r.y += dy * k; vx = dx * k / dt; }
    r.rot += (clamp(vx / 1000, -0.35, 0.35) - r.rot) * Math.min(1, dt * 9); h.rot = Math.sin(G.t * 7) * 0.1 - r.rot; h.mood = 'ilo'; h.armR = 0.5; h.armL = 1 + Math.sin(G.t * 9) * 0.4; P.mood = 'ilo';
    if ((P.wait -= dt) <= 0) { // two crumbs, then something in the way on the other side
      const y = view.T - 60; if (P.n++ % 3 < 2) { const x = clamp(P.last + rnd(50, 105) * (Math.random() < 0.5 ? -1 : 1), 50, 310); P.last = x; P.things.push({ kind: 'muru', x, y, tilt: rnd(-1, 1) }); } else P.things.push({ kind: P.n % 6 ? 'kivi' : 'satelliitti', x: P.last > 180 ? rnd(46, 110) : rnd(250, 314), y, r: 30, spin: 0, tilt: P.n % 6 ? 0 : 0.3 }); P.wait = 0.85;
    }
    for (const t of P.things) {
      t.y += FLY.speed * dt; if (t.kind === 'kivi') t.spin += dt * 1.2; if (t.past || t.ok) continue; const d = Math.hypot(t.x - r.x, t.y - r.y);
      if (t.kind === 'muru') { if (d < FLY.reach + FLY.wide * Math.min(P.missed, 5)) { t.ok = true; P.got++; snd('nams', 0.4, 1 + P.got * 0.05); emit('muru', t.x, t.y, 6, { c: '#d98e43' }); if (P.got >= FLY.need) { P.done = true; playGag('kuu'); return; } } else if (t.y > view.B + 30) { t.ok = true; P.missed++; } } else if (d < FLY.hit) { t.past = true; P.crash = t; P.wait = Math.max(P.wait, 0.8); playGag(t.kind); return; }
    }
    P.things = P.things.filter(t => t.y < view.B + 60);
  },
  gag: {
    *kivi(P) { // it was asleep
      const t = P.crash, r = P.r, h = P.h, s = r.x < t.x ? -1 : 1; snd('osuma', 0.6); snd('tomahdys', 0.4); G.shake = 0.25; emit('tahti', (t.x + r.x) / 2, (t.y + r.y) / 2, 6); h.mood = P.mood = 'pelko'; h.mouth = 0.8; yield par(to(r, { x: clamp(t.x + s * 104, 40, 320), y: clamp(t.y + 40, 110, 300), rot: 0 }, 0.35, ease.out)); t.wake = true; h.mouth = 0; yield 0.4; t.mouth = 1; snd('karhu', 0.4, 0.8); babble(90, 6); yield shiver(t, 4, 0.6); t.mouth = 0; h.mood = 'viha'; yield* say(h, 0.5, 'viha');
      snd('suhahdus', 0.4); yield to(t, { x: t.x + s * 40 }, 0.12, ease.in); snd('boing', 0.6); emit('tahti', r.x - s * 30, r.y, 4); h.mood = 'pyorys'; h.mouth = 1; yield par(to(r, { rot: s * 6.283, x: 180, y: 250 }, 0.8, ease.out), to(t, { x: t.x - s * 30 }, 0.3)); r.rot = 0; h.mouth = 0; t.mouth = 0; yield* leave(P, t);
    },
    *satelliitti(P) { // a new hat, with music
      const t = P.crash, r = P.r, h = P.h, s = r.x < t.x ? -1 : 1; snd('metalli', 0.7); snd('kolari', 0.3); G.shake = 0.25; emit('tahti', t.x, t.y, 6); h.mood = P.mood = 'pelko'; t.dish = false; const d = P.dish = { x: 0, y: -260, rot: 3 }; yield par(to(r, { x: clamp(t.x + s * 96, 50, 310), y: clamp(t.y + 60, 120, 300), rot: 0 }, 0.4, ease.out), to(d, { y: -86, rot: 0 }, 0.5, ease.in)); snd('pop', 0.6); h.sy = 0.85; yield to(h, { sy: 1 }, 0.2, ease.back); h.mood = 'tylsa'; yield 0.4; snd('valinta', 0.4, 1.5); h.mood = P.mood = 'ilo'; h.rot = 0;
      for (let i = 0; i < 10; i++) { sing([392, 440, 523, 440, 392, 330, 392, 523, 587, 523][i], 0.2, 0.7); emit('nuotti', r.x + 34, r.y - 50, 1, { a: -1.4, v: 70, d: 0.8, c: '#ffe27a' }); h.armL = i % 2 ? 1.4 : 0; h.armR = i % 2 ? 0 : 1.4; yield par(to(h, { rot: i % 2 ? 0.2 : -0.2 }, 0.18), to(r, { rot: i % 2 ? 0.08 : -0.08 }, 0.18)); } snd('naksu', 0.5); snd('pruut', 0.4); h.mood = 'pelko'; yield par(to(d, { y: -330, x: -60, rot: -5 }, 0.4, ease.in), to(h, { rot: 0 }, 0.2), to(r, { rot: 0 }, 0.2)); P.dish = null; yield* leave(P, t);
    },
    *kuu(P) {
      const r = P.r, h = P.h; P.tx = null; yield par(to(r, { x: 180, y: 250, rot: 0 }, 0.5), ...P.things.map(t => to(t, { y: t.y + view.B - view.T + 120 }, 0.9, ease.in))); P.things = []; const u = P.ufo = { x: 180, y: view.T - 60, rot: 0 }; snd('humina', 0.4); yield to(u, { y: Math.max(view.T, -90) + 76 }, 0.6, ease.out); h.mood = 'viha'; yield* say(h, 0.5, 'viha'); h.mood = 'ilo'; yield to(r, { y: 206 }, 0.7, ease.in); h.armL = h.armR = 1.3; yield 0.2; // nearly
      snd('pruut', 0.5); yield to(P, { foam: 0.4 }, 0.15); h.mood = P.mood = 'pelko'; snd('kupla', 0.4); yield to(P, { foam: 0.8 }, 0.15); snd('pruut', 0.4, 0.8); yield to(P, { foam: 0 }, 0.3); emit('pisara', r.x, r.y + 60, 3, { a: 1.5, v: 20 }); h.mood = 'tylsa'; yield 0.7; babble(700, 5, 0.4); snd('suhahdus', 0.5); yield to(u, { x: view.R + 90, y: view.T - 20, rot: 0.3 }, 0.5, ease.in); P.ufo = null; // the bottle is empty
      h.mood = 'pelko'; h.mouth = 1; const o = P.moon = { y: view.B + 30 }; snd('putoaminen', 0.6); yield par(to(r, { rot: 3.1416 }, 0.7), to(o, { y: Math.min(view.B - 90, 340) }, 1.2)); yield to(r, { y: o.y - 40 }, 0.35, ease.in); snd('kolari', 0.7); snd('tomahdys', 0.6); G.shake = 0.6; emit('poly', r.x, o.y, 22, { c: '#d6cfe2', v: 240 }); emit('tahti', r.x, o.y - 40, 8); h.mood = P.mood = 'pyorys'; h.mouth = 0; yield 1; return true;
    },
  },
};
function* leave(P, t) { yield par(to(P.r, { x: 180, y: 250, rot: 0 }, 0.4), to(t, { y: view.B + 80 }, 0.6, ease.in)); P.things = P.things.filter(o => o !== t); P.crash = null; P.h.mood = 'viha'; P.h.armL = P.h.armR = 0.4; }

// ==== 28. The choir: sing the tune back, and the door opens
const CHOIR = { first: 2, last: 5, beat: 0.52, slower: 0.12, rest: 6, floor: 382, y: 262 };
const VOICES = [[48, 262, '#8fdc6a', 2, 1], [136, 330, '#f2a0c0', 1, 1.12], [224, 392, '#8fc8f0', 3, 0.92], [312, 523, '#ffd36b', 2, 0.8]]; // x, note, colour, eyes, size
const choir = {
  id: 'kuoro', arcade: true, pal: 250, floor: CHOIR.floor,
  setup: () => ({ go: false, tune: [], turn: false, k: 0, t: 0.4, idle: 0, slow: 0, wrong: 0, round: 0, done: false, doors: 0, drop: null, all: VOICES.map(([x, f, c, eyes, s]) => Object.assign(newAlien(x, CHOIR.y, { c, eyes, sx: s, sy: s, dir: x < 180 ? 1 : -1 }), { f, hold_: 0 })) }),
  bg() { g.fillStyle = '#8a6fa6'; g.fillRect(view.L, view.T, view.R - view.L, view.B - view.T); for (let x = Math.floor(view.L / 90) * 90; x < view.R; x += 90) curve(x, view.T, x, 100, x, 196, 3, '#735a90'); porthole(52, 90, 24); porthole(308, 90, 24); g.fillStyle = '#5f4a7a'; g.fillRect(view.L, 196, view.R - view.L, view.B - 196); curve(view.L, 196, 180, 197, view.R, 196, 3, '#4c3a64'); box(view.L - 20, CHOIR.y - 2, view.R - view.L + 40, 26, 6, '#c98f3f', 3.5); strokes(19, 18, view.L, 300, view.R, view.B, 30, 3, '#4c3a64'); },
  draw(P) { at(180, 196, () => drawDoors(P.doors)); for (const a of P.all) drawAlien(a); },
  over(P) { for (let i = 0; i < CHOIR.last - CHOIR.first + 1; i++) at(180 + (i - (CHOIR.last - CHOIR.first) / 2) * 28, 44, () => (i < P.round ? oval(0, 0, 9, 9, '#ffd23f', 3) : oval(0, 0, 4, 4, '#4c3a64', 0))); if (P.drop) at(P.drop.x, P.drop.y, () => drawNote(2.4), P.drop.rot || 0); if (!P.go && !G.act) at(140, CHOIR.y - 24 + Math.abs(Math.sin(G.t * 4)) * 10, drawFinger); },
  *start(P, n, m) { n.x = 110; m.x = 250; n.y = m.y = view.T - 70; n.mood = m.mood = 'pelko'; yield par(to(n, { y: CHOIR.floor }, 0.6, ease.in), to(m, { y: CHOIR.floor }, 0.75, ease.in)); m.dir = -1; snd('tomahdys', 0.4); yield* land(n, 0.5); n.look = [0.3, -1]; for (const a of P.all) a.dir = a.x < 180 ? 1 : -1; yield 0.3; chord(P, 0.8); yield 0.9; hush(P); n.mood = 'ilo'; yield* say(n, 0.4, 'ilo'); },
  press(P, n, x, y) {
    if (G.act) return; if (!P.go) { P.go = true; P.tune = [Math.floor(Math.random() * 4)]; while (P.tune.length < CHOIR.last) { let i; do i = Math.floor(Math.random() * 4); while (i === P.tune[P.tune.length - 1]); P.tune.push(i); } P.t = 0.35; return; }
    if (!P.turn || P.pass) return; const i = VOICES.findIndex(v => Math.abs(v[0] - x) < 44 && y > CHOIR.y - 112 && y < CHOIR.y + 26); if (i < 0) { emit('poly', x, y, 3, { v: 40, d: 0.4 }); return; } P.idle = 0; note(P, i, 0.4);
    if (i !== P.tune[P.k]) { P.turn = false; P.k = 0; P.t = 0.5; P.slow = Math.min(P.slow + 1, 3); playGag(P.wrong++ % 2 ? 'nuotti' : 'puhallus'); return; } n.mood = 'ilo'; n.armL = n.armR = 1; if (++P.k === P.round + CHOIR.first) { P.pass = true; P.t = 0.55; }
  },
  tick(P, n, m, dt) {
    for (const a of P.all) { if (a.hold_ > 0) a.hold_ -= dt; const on = a.hold_ > 0; a.lit += ((on ? 1 : 0) - a.lit) * Math.min(1, dt * 16); if (!G.act) { a.mouth = a.lit; a.y = CHOIR.y - a.lit * 16; a.armL = a.armR = lerp(-0.7, 1.1, a.lit); a.mood = on ? 'ilo' : 'virne'; } }
    if (!P.go || P.done || G.act) return; n.x = 110; n.y = m.y = CHOIR.floor; m.x = 250; n.look = [0.3, -1]; m.arm = 0.3 + Math.max(...P.all.map(a => a.lit)) * 0.9;
    if (P.pass) { if ((P.t -= dt) > 0) return; P.pass = P.turn = false; P.k = 0; P.t = 0.6; P.round++; snd('valinta', 0.5, 1 + P.round * 0.1); emit('tahti', 180 + (P.round - 1 - (CHOIR.last - CHOIR.first) / 2) * 28, 44, 6); n.armL = n.armR = 0.4; if (P.round + CHOIR.first > CHOIR.last) { P.done = true; playGag('ovi'); } return; }
    if (P.turn) { if ((P.idle += dt) > CHOIR.rest) { P.turn = false; P.k = 0; P.t = 0.2; } return; } // forgotten: they sing it again
    if ((P.t -= dt) <= 0) { if (P.k === P.round + CHOIR.first) { P.turn = true; P.k = 0; P.idle = 0; return; } const d = CHOIR.beat + CHOIR.slower * P.slow; note(P, P.tune[P.k++], d * 0.72); P.t = P.k === P.round + CHOIR.first ? d * 0.8 : d; n.mood = 'virne'; }
  },
  gag: {
    *puhallus(P, n, m) { // a false note, and four angry faces
      snd('pruut', 0.5); babble(160, 4, -0.5); n.mood = 'ilo'; n.mouth = 1; yield 0.4; n.mouth = 0; for (const a of P.all) { a.hold_ = 0; a.mood = 'pelko'; a.mouth = 0; a.armL = a.armR = 1.2; } snd('lasi', 0.4); yield 0.6; for (const a of P.all) { a.mood = 'viha'; a.armL = a.armR = -0.5; } n.mood = 'pelko'; yield 0.4; for (const a of P.all) a.mouth = 1; snd('torvi', 0.5, 0.7); chord(P, 0.7, 0.5); n.puff = 2; n.long = 0.2; m.mood = 'pelko'; G.shake = 0.5; const x0 = n.x; yield tw(0.9, k => { n.x = x0 - k * 22 + Math.sin(k * 60) * 3; n.rot = -0.3 * k; n.hatRot = Math.sin(k * 50) * 0.3; }, ease.lin); for (const a of P.all) a.mouth = 0;
      n.long = 0; n.mood = 'pyorys'; yield to(n, { rot: 0, x: 110 }, 0.4, ease.back); yield* say(m, 0.4, 'ilo', 5); n.puff = 0; yield* tidy(P);
    },
    *nuotti(P, n, m) { // a wrong note is a heavy thing
      snd('pruut', 0.4, 0.8); n.mood = 'ilo'; yield 0.3; for (const a of P.all) { a.hold_ = 0; a.mouth = 0; a.mood = 'pelko'; a.armL = a.armR = 0.9; } n.look = [0, -1]; const d = P.drop = { x: n.x, y: view.T - 60, rot: 0 }; snd('putoaminen', 0.4); yield 0.3; n.mood = 'pelko'; yield to(d, { y: n.y - 70 }, 0.4, ease.in); snd('gongi', 0.6, 0.8); snd('tomahdys', 0.5); G.shake = 0.3; emit('tahti', n.x, n.y - 80, 6); n.sy = 0.4; n.sx = 1.5; n.mood = 'pyorys'; yield par(hop(d, 60, 0.6, 180, view.B + 60), to(d, { rot: 4 }, 0.6)); P.drop = null; yield 0.3; snd('boing', 0.5); yield to(n, { sx: 1, sy: 1 }, 0.35, ease.back); for (const a of P.all) a.mood = 'ilo'; babble(700, 7, 0.3); m.mood = 'ilo'; yield par(...P.all.map((a, i) => hop(a, 8 + i * 3, 0.35))); yield* tidy(P);
    },
    *ovi(P, n, m) {
      n.mood = m.mood = 'ilo'; for (let i = 0; i < 4; i++) { note(P, i, 0.3); P.all[i].mouth = 1; P.all[i].mood = 'ilo'; yield hop(P.all[i], 16, 0.16); } chord(P, 1); for (const a of P.all) { a.mouth = 1; a.armL = a.armR = 1.2; } snd('onnistui', 0.3); emit('tahti', 180, 120, 14, { v: 200 }); yield par(hop(n, 30, 0.4), hop(m, 34, 0.4)); yield 0.5; hush(P); snd('metalli', 0.4); snd('suhahdus', 0.5); yield to(P, { doors: 1 }, 0.5); yield par(to(P.all[1], { x: 110 }, 0.3), to(P.all[2], { x: 250 }, 0.3)); n.look = [0.3, -1]; yield* say(n, 0.4, 'ilo'); // the door listens too
      yield par(walk(n, 168, 160), walk(m, 214, 160)); m.dir = -1; snd('hyppy', 0.4); yield par(hop(n, 60, 0.6, 180, 216), to(n, { sx: 0.7, sy: 0.7 }, 0.6)); yield par(to(n, { y: 196, sx: 0.5, sy: 0.5 }, 0.3)); n.show = false; snd('hyppy', 0.3, 1.3); yield par(hop(m, 60, 0.6, 180, 212), to(m, { sx: 0.7, sy: 0.7 }, 0.6)); yield to(m, { y: 196, sx: 0.5, sy: 0.5 }, 0.2); m.show = false; yield to(P, { doors: 0 }, 0.25, ease.in); snd('metalli', 0.5); yield 0.3; return true;
    },
  },
};
function note(P, i, d) { const a = P.all[i]; a.hold_ = d; sing(a.f, d + 0.08); emit('nuotti', a.x, a.y - 108 * a.sy, 1, { a: -1.5, v: 50, d: 0.7, c: '#ffe27a' }); }
function chord(P, d, k = 1) { for (const a of P.all) { a.hold_ = d; a.mouth = 0.9; a.mood = 'ilo'; sing(a.f * k, d, 0.35); } }
function hush(P) { for (const a of P.all) { a.hold_ = 0; a.mouth = 0; a.armL = a.armR = -0.7; a.mood = 'virne'; } }
function* tidy(P) { yield par(...P.all.map(a => to(a, { armL: -0.7, armR: -0.7, y: CHOIR.y, mouth: 0 }, 0.25))); hush(P); }
function drawNote(k) { for (const [w, c] of [[3, INK], [0, '#ffe27a']]) { oval(-6 * k, 10 * k, 8 * k + w, 6 * k + w, c, 0); curve(0, 9 * k, 0, 0, 0, -16 * k, 3 * k + 2 * w, c); curve(0, -16 * k, 8 * k, -12 * k, 9 * k, -3 * k, 3 * k + 2 * w, c); } }
