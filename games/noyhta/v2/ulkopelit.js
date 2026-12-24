// The two outdoor action scenes: 8, a slingshot (pull back and let go), and 10, on the bus (tap
// the gull where it pops up). As in toiminta.js: nothing moves before the first touch, neither can
// be lost, and a miss plays a gag and the game goes on.
'use strict';

// ==== 8. The slingshot: the hero is what gets shot
const SHOT = { x: 92, pull: 70, least: 18, v: 11.5, g: 900, reach: 46, need: 3, line: 344 };
const sling = {
  id: 'linko', arcade: true, pal: 166,
  setup: () => ({ go: false, from: null, px: 0, py: 0, fly: null, hits: 0, wide: 0, t: 0, done: false, pants: null, gull: newGull(252, 176, { fly: 1, hold: bun(1) }) }),
  bg() { outdoors('#a9d8ea', '#9ccb6a', '#6f9a48'); hills('#86b85c', 190, 3); hills('#7bab50', 240, 5); grass(20, '#7bab50'); for (const x of [SHOT.line + 6, SHOT.line + 236]) box(x - 5, 150, 10, FLOOR - 150, 3, '#8a5a3c', 3); curve(SHOT.line + 6, 158, SHOT.line + 120, 182, SHOT.line + 236, 158, 2.5); for (let i = 0; i < 4; i++) at(SHOT.line + 36 + i * 50, 184, i % 2 ? drawSock : drawPants); },
  draw(P, n) { band(P, n, 20); at(SHOT.x, FLOOR + 2, drawFork2); oval(238, FLOOR + 6, 62, 11, '#8a5a3c', 3); curve(206, FLOOR + 3, 226, FLOOR, 250, FLOOR + 4, 3, '#a9805f'); },
  over(P, n) {
    band(P, n, -20); drawGull(P.gull); if (P.pants) at(n.x + 2, n.y - 76, drawPants, 0.1);
    if (P.from) { const [vx, vy] = this.aim(P); if (vx || vy) for (let t = 0.08; t < 0.5; t += 0.07) oval(n.x + vx * t, n.y - 40 + vy * t + SHOT.g * t * t / 2, 4.5, 4.5, '#fff', 2); }
    if (!P.go && !G.act) { const k = (G.t * 0.7) % 1; at(SHOT.x - 6 - Math.min(k * 1.5, 1) * 50, FLOOR - 10 + Math.min(k * 1.5, 1) * 34, drawFinger); }
  },
  aim(P) { const l = Math.hypot(P.px, P.py); return l < SHOT.least ? [0, 0] : [-P.px * SHOT.v, -P.py * SHOT.v]; },
  *start(P, n, m) { P.gull.y = 60; n.x = view.L - 110; m.x = view.L - 50; m.dir = 1; yield par(walk(m, 166, 250), walk(n, SHOT.x, 230), to(P.gull, { y: 176 }, 1)); yield* cry(P.gull, 3); n.look = [0.7, -0.7]; yield* say(n, 0.4, 'viha'); m.mood = 'ilo'; yield* say(m, 0.4); },
  press(P, n, x, y) { if (G.act || P.fly) return; if (!P.go) { P.go = true; P.t = 0; } P.from = [x, y]; P.px = P.py = 0; },
  drag(P, n, x, y) { if (!P.from) return; const dx = x - P.from[0], dy = y - P.from[1], l = Math.hypot(dx, dy), k = l > SHOT.pull ? SHOT.pull / l : 1; if (Math.hypot(dx * k - P.px, dy * k - P.py) > 14) snd('narina', 0.1, 1 + l / 100); P.px = Math.min(dx * k, 12); P.py = clamp(dy * k, -20, 60); },
  release(P) { if (!P.from) return; P.from = null; const [vx, vy] = this.aim(P); if (vx > 0) { P.fly = { vx, vy, spin: 0 }; snd('jousi', 0.5); snd('hyppy', 0.4); } else snd('boing', 0.25); P.px = P.py = 0; },
  tick(P, n, m, dt) {
    const b = P.gull;
    if (!P.done && !G.act) { P.t += dt; if (P.go) { b.x = 252 + Math.sin(P.t * 1.1) * 52; b.y = 176 + Math.sin(P.t * 1.9) * 34; } else b.y = 176 + Math.sin(P.t * 3) * 5; b.dir = -1; b.rot = 0; }
    if (!P.go || P.done || G.act) return;
    const f = P.fly;
    if (!f) { n.x = SHOT.x + P.px; n.y = FLOOR + P.py; n.mood = P.from && Math.hypot(P.px, P.py) > SHOT.least ? 'pelko' : 'viha'; n.rot = 0; n.dir = 1; return; }
    f.vy += SHOT.g * dt; n.x += f.vx * dt; n.y += f.vy * dt; n.rot = clamp(Math.atan2(f.vy, f.vx) * 0.5, -0.8, 0.8); n.mood = 'pelko'; n.mouth = 0.8; n.armL = n.armR = 1.3;
    const end = id => { P.fly = null; n.mouth = 0; n.rot = 0; if (id === 'nappaus') P.done = true; playGag(id); };
    if (Math.hypot(b.x + 4 - n.x, b.y - 24 - (n.y - 46)) < SHOT.reach + P.wide) { P.hits++; P.wide = 0; end(P.hits >= SHOT.need ? 'nappaus' : 'osuma'); } else if (n.x > SHOT.line) { P.wide += 8; end('pyykki'); } else if (n.y >= FLOOR && f.vy > 0) { P.wide += 8; end('muta'); }
  },
  gag: {
    *osuma(P, n) {
      const b = P.gull; snd('osuma', 0.7); snd('lintu', 0.5, 0.6); G.shake = 0.2; b.mood = 'pyorys'; emit('poly', b.x, b.y - 25, 9, { c: '#fff', v: 160 }); emit('tahti', b.x, b.y - 40, 4); n.mood = 'ilo'; yield par(to(b, { rot: 6.283 }, 0.7), hop(n, 40, 0.8, 150, FLOOR)); snd('tomahdys', 0.4); b.rot = 0; yield* land(n, 0.5);
      b.mood = 'viha'; yield* cry(b, 2); n.mood = 'viha'; yield walk(n, SHOT.x, 260);
    },
    *pyykki(P, n, m) { snd('boing', 0.5); yield par(to(n, { x: SHOT.line + 24, sx: 0.7 }, 0.1)); yield 0.2; P.pants = true; n.mood = 'tylsa'; snd('jousi', 0.5); yield par(hop(n, 60, 0.9, 206, FLOOR), to(n, { sx: 1, rot: -6.283 }, 0.9)); n.rot = 0; yield* land(n, 0.6); n.look = [0.4, 0]; yield 0.7; yield* say(m, 0.6, 'ilo', 7); n.mood = 'viha'; yield walk(n, SHOT.x, 220); P.pants = null; snd('suhahdus', 0.4); n.dir = 1; },
    *muta(P, n, m) { snd('litsahdus', 0.6); snd('loiskis', 0.4); emit('pisara', n.x, FLOOR, 14, { c: '#8a5a3c', a: -1.5, v: 220 }); n.y = FLOOR; n.tint = '#8a5a3c'; n.tintK = 0.85; yield to(n, { sy: 0.4, sx: 1.4 }, 0.07); yield 0.4; yield to(n, { sy: 1, sx: 1 }, 0.3, ease.back); n.mood = 'suru'; yield 0.4; yield walk(n, m.x + (n.x > m.x ? 58 : -58), 160); n.dir = Math.sign(m.x - n.x); m.mood = 'pelko'; n.puff = 1.2; snd('pruut', 0.4); yield tw(0.5, k => { n.rot = k === 1 ? 0 : Math.sin(k * 45) * 0.15; if (Math.random() < 0.5) emit('pisara', ...chest(n), 2, { v: 240, c: '#8a5a3c' }); }); n.tint = null; n.puff = 0; yield* say(m, 0.4, 'pelko'); yield walk(n, SHOT.x, 220); n.dir = 1; },
    *nappaus(P, n, m) {
      const b = P.gull; snd('osuma', 0.7); b.mood = 'pelko'; b.dir = 1; n.armL = n.armR = 1.5; n.mood = 'ilo'; yield to(n, { x: b.x, y: b.y + 92, rot: 0 }, 0.12); snd('lintu', 0.6, 0.6); emit('poly', b.x, b.y, 8, { c: '#fff' });
      const lift = (o, x, y, d) => { const q = [n, b, ...(o ? [m] : [])].map(c => [c, c.x, c.y]); return tw(d, k => { for (const [c, x0, y0] of q) { c.x = x0 + x * k; c.y = y0 + y * k; } n.rot = Math.sin(k * 12) * 0.18; }); }; // hangs from its feet
      yield lift(false, 0, FLOOR - 40 - n.y, 0.7); yield walk(m, n.x - 6, 300); m.arm = 1.5; m.mood = 'pelko'; yield hop(m, 30, 0.3); yield 0.2; snd('narina', 0.4); yield to(m, { y: n.y + 62 > FLOOR + 40 ? FLOOR : n.y + 62 }, 0.1); snd('humina', 0.5); yield lift(true, 60, -140, 1); yield* cry(b, 2); yield lift(true, view.R + 160 - n.x, -110, 1); yield 0.2; return true;
    },
  },
};
function band(P, n, x) { if (P.fly || G.act) { curve(SHOT.x - 20, FLOOR - 80, SHOT.x, FLOOR - 74 + wob(1, 3), SHOT.x + 20, FLOOR - 80, 5, '#d8483e'); return; } curve(SHOT.x + x, FLOOR - 80, n.x, n.y - 40, n.x - 24, n.y - 40, 5, '#d8483e'); }

// ==== 10. On the bus: tap the gull where it pops up, and only the gull
const POP = { need: 7, slow: 1.7, fast: 1.05, reach: 50 };
const SPOTS = [[62, 196], [180, 196], [298, 196], [62, 92], [180, 92], [298, 92]];
const ride = {
  id: 'bussi', arcade: true, pal: 240,
  setup: () => ({ go: false, road: 0, hits: 0, up: { i: 1, kind: 'lokki', t: 0.2, life: 9, hit: 0 }, wait: 0, jump: null, last: 1, bag: [], done: false }),
  bg() {
    walls('#ffd98a', '#8b93a3', '#5e6678'); const x0 = Math.floor(view.L / 118) * 118 + 3; for (let x = x0 - 118; x < view.R; x += 118) box(x + 6, 106, 106, 86, 12, '#bfe3f2', 4); // the windows
    box(view.L - 9, 92, view.R - view.L + 18, 9, 3, '#c8ced8', 3.5); for (let x = x0 - 118; x < view.R; x += 118) if (x > view.L - 60) curve(x, 96, x, 200, x, FLOOR - 8, 4, '#d8483e'); for (let y = FLOOR + 18; y < view.B; y += 30) curve(view.L, y, W / 2, y + 1, view.R, y, 2, '#6b7487');
  },
  draw(P) {
    const x0 = Math.floor(view.L / 118) * 118 + 3; g.save(); g.beginPath(); for (let x = x0 - 118; x < view.R; x += 118) g.rect(x + 9, 110, 100, 78); g.clip(); g.fillStyle = '#86b85c'; g.fillRect(view.L, 164, view.R - view.L, 30); for (let i = 0; i < 9; i++) { const s = view.R - view.L + 120, x = view.L - 60 + (((i * 131 - P.road) % s) + s) % s; box(x - 4, 140, 8, 40, 2, '#8a5a3c', 2.5); oval(x, 134, 19, 21, '#5fa052', 3); } g.restore();
    const u = P.up; for (const row of [3, 0]) {
      if (u && Math.floor(u.i / 3) * 3 === row) { const [x, y] = SPOTS[u.i], k = u.hit ? 1 - u.hit : clamp(Math.min(u.t / 0.14, (u.life - u.t) / 0.14), 0, 1), low = row ? 92 : 214; g.save(); g.beginPath(); g.rect(view.L, view.T, view.R - view.L, low - view.T); g.clip(); at(x, y + (u.kind === 'koira' ? 0 : 30) + (1 - k) * 80, () => { if (u.kind === 'lokki') drawGull({ ...newGull(-12, 0, { dir: 1, hold: bun(0.9), mood: u.hit ? 'pyorys' : 'viha' }) }); else if (u.kind === 'koira') drawDog(); else drawGranny({ nap: false }); }); g.restore(); }
      if (!row) for (const x of [62, 180, 298]) at(x, FLOOR - 4, drawSeat);
    }
  },
  over(P) { if (P.gull) drawGull(P.gull); if (P.bagHit) at(P.bagHit.x, P.bagHit.y, drawHandbag, P.bagHit.rot); for (let i = 0; i < P.hits; i++) at(180 + (i - (POP.need - 1) / 2) * 26, FLOOR + 46, () => shape([[-3, 12], [-7, -2], [2, -13], [8, -8], [5, 6]], '#fff', 2.5, true), 0.3); if (!P.go && !G.act) at(SPOTS[1][0] + 8, SPOTS[1][1] + 12 + Math.abs(Math.sin(G.t * 4)) * 12, drawFinger); },
  *start(P, n, m) { P.up = null; n.x = view.L - 110; m.x = view.L - 50; m.dir = 1; yield par(walk(m, 240, 250), walk(n, 120, 230)); m.dir = -1; snd('torvi', 0.3, 1.2); yield* say(n, 0.5, 'viha'); P.up = { i: 1, kind: 'lokki', t: 0, life: 9, hit: 0 }; snd('pop', 0.4); yield tw(0.2, k => { P.up.t = k * 0.2; }); yield* cry({}, 2); },
  press(P, n, x, y) {
    if (G.act || P.jump) return;
    const u = P.up; if (!u || u.hit || Math.hypot(x - SPOTS[u.i][0], y - SPOTS[u.i][1]) > POP.reach) { if (P.go) { emit('poly', x, y, 3, { v: 40, d: 0.4 }); snd('kupla', 0.25); } return; }
    P.go = true; u.hit = 0.001; P.jump = { t: 0, x: n.x, to: SPOTS[u.i], kind: u.kind }; snd('hyppy', 0.35);
  },
  tick(P, n, m, dt) {
    if (!P.go || P.done) return;
    P.road += dt * 210; if (G.act) return;
    n.y = FLOOR; const j = P.jump, u = P.up;
    if (j) { // there and back, quicker than the gull
      const t0 = j.t; j.t += dt; const [tx, ty] = j.to, k = j.t < 0.16 ? j.t / 0.16 : Math.max(0, 1 - (j.t - 0.16) / 0.26); n.x = lerp(j.x, tx, k); n.y = lerp(FLOOR, ty + 78, Math.sin(k * 1.57)); n.dir = j.t < 0.16 ? Math.sign(tx - j.x) || 1 : 1; n.armR = 1.3; n.mood = 'ilo';
      if (t0 < 0.16 && j.t >= 0.16) { if (j.kind !== 'lokki') { P.up = null; P.jump = null; P.wait = 0.5; n.y = FLOOR; n.x = 120; playGag(j.kind); return; } P.hits++; snd('osuma', 0.5); snd('lintu', 0.4, 0.7); emit('poly', tx, ty, 7, { c: '#fff', v: 150 }); emit('tahti', tx, ty - 20, 3); G.shake = 0.12; }
      if (j.t >= 0.42) { P.jump = null; n.x = 120; n.armR = 0.4; n.mood = 'viha'; if (P.hits >= POP.need) { P.done = true; P.up = null; playGag('jarrutus'); return; } }
    } else { n.x = 120; n.y = FLOOR - Math.abs(Math.sin(P.road / 40)) * 3; m.y = FLOOR - Math.abs(Math.sin(P.road / 40 + 1)) * 3; }
    if (u) { if (u.hit) u.hit += dt * 4; else u.t += dt; if (u.hit >= 1 || u.t >= u.life) { if (!u.hit && u.kind === 'lokki') snd('lintu', 0.2, 1); P.up = null; P.wait = 0.35; } } else if (!P.jump && (P.wait -= dt) <= 0) {
      if (!P.bag.length) P.bag = ['lokki', 'lokki', 'mummo', 'lokki', 'lokki', 'koira'].sort(() => Math.random() - 0.5); let i; do i = Math.floor(Math.random() * 6); while (i === P.last); P.last = i; const kind = P.bag.pop(); P.up = { i: kind === 'lokki' ? i : i % 3, kind, t: 0, life: lerp(POP.slow, POP.fast, P.hits / POP.need), hit: 0 }; snd('pop', 0.25);
    }
  },
  gag: {
    *mummo(P, n, m) { P.up = { i: 1, kind: 'mummo', t: 0.5, life: 99, hit: 0 }; n.mood = 'pelko'; yield 0.5; const b = P.bagHit = { x: 200, y: 150, rot: 0 }; for (let i = 0; i < 3; i++) { yield par(to(b, { x: n.x + 6, y: n.y - 104, rot: -1.2 }, 0.13, ease.in)); snd('tomahdys', 0.5, 1 + i * 0.1); emit('tahti', n.x, n.y - 96, 3); n.sy = 0.75; yield 0.05; yield par(to(b, { x: 200, y: 150, rot: 0.4 }, 0.16), to(n, { sy: 1 }, 0.12)); } P.bagHit = null; n.mood = 'pyorys'; m.mood = 'ilo'; yield* say(m, 0.6, 'ilo', 7); P.up = null; },
    *koira(P, n) { P.up = { i: 1, kind: 'koira', t: 0.5, life: 99, hit: 0 }; n.mood = 'pelko'; n.dir = 1; yield 0.4; for (let i = 0; i < 3; i++) { snd('litsahdus', 0.5, 1.1 + i * 0.1); emit('pisara', n.x + 20, n.y - 60, 6); n.tint = '#8fd0e8'; n.tintK = 0.3; yield to(n, { sy: 1.2, sx: 0.9, hatY: 20 }, 0.16); yield to(n, { sy: 1, sx: 1, hatY: 0 }, 0.14); } P.up = null; n.hatRot = 0.5; n.mood = 'tylsa'; yield 0.8; n.tint = null; n.hatRot = 0; yield* say(n, 0.3, 'viha'); },
    *jarrutus(P, n, m) {
      const b = P.gull = newGull(180, 150, { fly: 1, hold: bun(1), mood: 'pyorys' }); yield* cry(b, 2); n.look = [0.5, -0.8]; yield 0.3; snd('jarru', 0.8); G.shake = 0.6; n.mood = m.mood = 'pelko'; n.mouth = 1; yield par(to(n, { x: view.R + 80, rot: 9 }, 0.8, ease.in), to(m, { x: view.R + 120, rot: 7 }, 0.7, ease.in), to(b, { x: view.R + 100, rot: 8 }, 0.75, ease.in)); snd('tomahdys', 0.6); yield 0.2; snd('metalli', 0.4); yield 0.25; snd('lasi', 0.3); yield 0.4; return true; // all the way to the front
    },
  },
};
