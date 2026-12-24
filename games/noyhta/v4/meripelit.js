// The two action scenes at sea: 14, fishing (tap to drop the hook that swings) and 16, the dive
// (hold to rise, let go to sink). As in toiminta.js: nothing moves before the first touch, neither
// can be lost, and a bad catch or a bump plays a gag and the game goes on.
'use strict';

// ==== 14. Fishing for the octopus from the rubber duck
const FISH = { tip: [222, 112], rest: 34, swing: 0.95, down: 330, up: 420, low: 384, need: 3, reach: 46 };
const fishing = {
  id: 'onki', arcade: true, pal: 158, floor: 176,
  setup: () => ({ go: false, t: 0, sw: 0, a: 0, l: FISH.rest, out: 0, hits: 0, wide: 0, bend: 0, boat: 0, sail: 0, octo: newOcto(170, 372, { hold: bun(1), up: 0.4 }), puffer: { x: 60, y: 258, k: 0, rot: 0 }, eel: { x: 330, y: 292, rot: 0 }, zap: 0, boot: null, ink: 0, done: false }),
  bg() { outdoors('#a9dcec', '#2f7ba0', '#2f7ba0'); oval(60, 60, 30, 30, '#fff2a8', 0); g.fillStyle = '#3f9ac4'; g.fillRect(view.L, 196, view.R - view.L, 110); g.fillStyle = '#358bb4'; g.fillRect(view.L, 262, view.R - view.L, 60); g.fillStyle = '#2f7ba0'; g.fillRect(view.L, 320, view.R - view.L, view.B - 320); strokes(31, 22, view.L, 220, view.R, view.B, 24, 2.5, '#5fb0d4'); },
  hook(P) { return [FISH.tip[0] + Math.sin(P.a) * P.l, FISH.tip[1] + P.bend + Math.cos(P.a) * P.l]; },
  draw(P) { drawOcto(P.octo); at(P.puffer.x, P.puffer.y, () => drawPuffer(P.puffer.k), P.puffer.rot, P.puffer.dir || 1, 1); at(P.eel.x, P.eel.y, () => drawEel(P.zap), P.eel.rot, P.eel.dir || 1, 1); },
  over(P, n) {
    at(126 + P.sail, 206 + P.boat, () => drawDuck(P.flat ? 0 : 1), Math.sin(G.t * 2) * 0.03, -1.3, 1.1); waves(206, '#8fd0e8'); const [tx, ty] = FISH.tip, [hx, hy] = this.hook(P), y0 = P.boat;
    if (y0 < 60 && !P.sail) { curve(n.x + 30, n.y - 50, 172, 84, tx, ty + P.bend, 6, '#8a5a3c'); curve(tx, ty + P.bend, (tx + hx) / 2, (ty + P.bend + hy) / 2, hx, hy - 16, 2.5, P.zap ? '#ffe14d' : INK); at(hx, hy, drawHook); }
    if (P.boot) at(P.boot.x, P.boot.y, THINGS2.saapas, P.boot.rot); if (P.ink) at(n.x + 20, n.y - 60, () => drawInk(P.ink));
    for (let i = 0; i < FISH.need; i++) oval(286 + i * 24, 84, 8, 8, i < P.hits ? '#f0824a' : '#fff6e2', 3);
    if (!P.go && !G.act) at(tx + 6, 226 + Math.abs(Math.sin(G.t * 4)) * 14, drawFinger);
  },
  *start(P, n, m) { const o = P.octo; n.x = view.L - 150; m.x = n.x + 54; n.y = m.y = 176; const x0 = n.x; snd('loiskis', 0.4); m.dir = 1; yield tw(1.2, k => { n.x = lerp(x0, 104, k); m.x = n.x + 54; P.sail = n.x - 104; }, ease.out); m.dir = -1; babble(170, 6); for (let i = 0; i < 4; i++) { o.mouth = i % 2 ? 0 : 1; yield 0.13; } yield* say(n, 0.5, 'viha'); },
  press(P) { if (G.act || P.out) return; P.go = true; P.out = 1; snd('suhahdus', 0.35); },
  tick(P, n, m, dt) {
    const o = P.octo, p = P.puffer, e = P.eel; if (!P.go || P.done || G.act) return;
    P.t += dt; const slide = (c, x) => { if (Math.abs(x - c.x) > 0.01) c.dir = Math.sign(x - c.x); c.x = x; };
    slide(o, 170 + Math.sin(P.t * 0.9) * 120); o.y = 372 + Math.sin(P.t * 2) * 5; slide(p, 180 - Math.cos(P.t * 0.62) * 120); p.y = 258 + Math.sin(P.t * 1.7) * 9; slide(e, 180 + Math.cos(P.t * 0.5) * 150); e.y = 292 + Math.sin(P.t * 1.3) * 7;
    n.x = 104; n.y = m.y = 176 + Math.sin(P.t * 2) * 2; m.x = 158; n.look = [0.7, 0.8]; n.mood = 'viha';
    if (!P.out) { P.sw += dt * 1.9; P.a = Math.sin(P.sw) * FISH.swing; return; }
    P.l += dt * (P.out > 0 ? FISH.down : -FISH.up); const [x, y] = this.hook(P);
    if (P.out < 0) { if (P.l <= FISH.rest) { P.l = FISH.rest; P.out = 0; } return; }
    const hit = (c, cy, r) => Math.hypot(x - c.x, y - cy) < r, got = id => { P.out = 0; P.sw = 0; if (id === 'veto') P.done = true; playGag(id); };
    if (hit(o, o.y - 48, FISH.reach + P.wide)) { P.hits++; P.wide = 0; got(P.hits >= FISH.need ? 'veto' : 'osuma'); } else if (hit(p, p.y, 24)) got('pallokala'); else if (Math.abs(x - e.x) < 44 && Math.abs(y - e.y) < 18) got('ankerias'); else if (y > FISH.low || x < 8 || x > 352) { P.out = -1; P.wide += 6; snd('kupla', 0.4); emit('poly', x, y, 3, { c: '#8fd0e8' }); }
  },
  reel(P, d = 0.4) { return to(P, { l: FISH.rest, a: 0 }, d); },
  gag: {
    *osuma(P, n, m) {
      const o = P.octo; snd('osuma', 0.6); o.mood = 'pelko'; o.mouth = 1; emit('tahti', o.x, o.y - 60, 4); n.mood = 'ilo'; m.mood = 'ilo'; yield par(to(P, { bend: 14 }, 0.15), hop(o, 26, 0.35)); yield par(to(P, { bend: 0 }, 0.2), to(n, { rot: -0.2 }, 0.2)); o.mouth = 0; o.mood = 'virne'; n.rot = 0;
      if (P.hits === 1) { // it puts something else on the hook
        const b = P.boot = { x: 0, y: 0, rot: 0 }, l0 = P.l, a0 = P.a; snd('narina', 0.4); yield tw(0.8, k => { P.l = lerp(l0, FISH.rest, k); P.a = a0 * (1 - k); const [x, y] = this.hook(P); b.x = x; b.y = y + 34; }); babble(300, 5, 0.6); yield 0.4; n.mood = 'tylsa'; yield 0.5; snd('suhahdus', 0.4); yield par(hop(b, 60, 0.5, m.x, m.y - 78), to(b, { rot: 3.14 }, 0.5)); snd('osuma', 0.4); m.mood = 'tylsa'; m.sy = 0.8; b.y += 8; yield 0.8; m.sy = 1; snd('pop', 0.3); yield hop(b, 50, 0.6, 20, view.B + 60); P.boot = null; m.mood = 'virne';
      } else { // and then it squirts, straight up out of the sea
        yield this.reel(P); n.look = [0.9, 1]; snd('kuplat', 0.4); const x0 = o.x, y0 = o.y; yield to(o, { x: 226, y: 262 }, 0.6); o.dir = -1; yield 0.3; o.mouth = 1; snd('litsahdus', 0.7); snd('pruut', 0.4, 1.3); yield tw(0.35, k => { emit('pisara', lerp(o.x, n.x, k), lerp(o.y - 60, n.y - 60, k), 2, { c: '#3a3048', v: 60 }); }); n.tint = '#2b2530'; n.tintK = 0.9; n.mood = 'tylsa'; P.ink = 0.4; yield to(P, { ink: 1 }, 0.5); P.ink = 0; o.mouth = 0; babble(170, 6); yield to(o, { x: x0, y: y0 }, 0.6); yield* say(m, 0.5, 'ilo', 6); snd('suhahdus', 0.3); yield shiver(n, 4, 0.4); emit('pisara', ...chest(n), 10, { c: '#3a3048' }); n.tint = null;
      }
    },
    *pallokala(P, n, m) {
      const p = P.puffer; n.mood = 'ilo'; p.dir = 1; const l0 = P.l, a0 = P.a; snd('narina', 0.4); yield tw(0.6, k => { P.l = lerp(l0, FISH.rest, k); P.a = a0 * (1 - k); const [x, y] = this.hook(P); p.x = x; p.y = y + 14; }); yield hop(p, 30, 0.4, n.x + 58, n.y - 62); babble(330, 4, 0.5); p.dir = -1; yield 0.3; snd('halytys', 0.15, 1.4); n.look = [0.9, 0]; yield to(p, { k: 1 }, 0.2, ease.back); n.mood = 'pelko'; n.puff = 1; snd('osuma', 0.4); yield hop(n, 40, 0.4); // full of spikes, right by the nose
      n.puff = 0; yield 0.5; snd('pruut', 0.7, 1.4); m.mood = 'pelko'; const x0 = p.x, y0 = p.y; yield tw(1.3, k => { p.x = x0 + Math.sin(k * 15) * 110 * k; p.y = y0 - Math.sin(k * 9.4) * 60; p.k = 1 - k; p.rot = k * 25; emit('poly', p.x, p.y, 1, { v: 50 }); }, ease.lin); p.rot = 0; yield to(p, { y: 226 }, 0.25, ease.in); snd('loiskis', 0.5); spray(p.x, 206, 9); yield to(p, { x: 180 - Math.cos(P.t * 0.62) * 120, y: 258 + Math.sin(P.t * 1.7) * 9 }, 0.4); n.mood = 'pyorys'; yield 0.5; // lets the air out, and is gone
    },
    *ankerias(P, n, m) {
      const zap = function* (o, d) { snd('halytys', 0.2, 1.8); snd('naksu', 0.6); for (let t = 0; t < d; t += 0.08) { P.zap = !P.zap; o.tint = P.zap ? '#ffe14d' : null; o.tintK = 0.9; o.rot = P.zap ? 0.12 : -0.12; if (P.zap) emit('tahti', o.x, o.y - 60, 1); yield 0.08; } P.zap = 0; o.tint = null; o.rot = 0; };
      n.mouth = 1; n.mood = 'pelko'; n.puff = 1.5; n.armL = n.armR = 1.4; yield* zap(n, 0.9); n.tint = '#2b2530'; n.tintK = 0.7; n.mouth = 0; n.puff = 1; n.mood = 'pyorys'; yield par(this.reel(P)); emit('poly', n.x, n.y - 90, 5); yield* say(m, 0.5, 'ilo', 6); m.dir = -1; m.arm = 0.4; yield to(m, { x: 146 }, 0.3); snd('naksu', 0.6); m.mood = 'pelko'; m.mouth = 1; yield* zap(m, 0.5); m.mouth = 0; m.sy = 0.8; yield 0.6; m.sy = 1; n.tint = null; n.puff = 0; m.arm = 0; yield to(m, { x: 158 }, 0.2); // and passes it on
    },
    *veto(P, n, m) {
      const o = P.octo; snd('osuma', 0.6); o.mood = 'viha'; o.dir = 1; n.mood = 'ilo'; const at0 = [o.x, o.y]; for (let i = 0; i < 4; i++) { snd('narina', 0.4, 0.7 + i * 0.15); yield par(to(P, { bend: 26 }, 0.2), to(n, { rot: -0.25 }, 0.2), to(o, { y: at0[1] - 18 }, 0.2)); yield par(to(P, { bend: 8 }, 0.15), to(n, { rot: 0.1 }, 0.15), to(o, { y: at0[1] }, 0.15)); if (i === 2) m.mood = 'pelko'; } n.rot = 0; n.mood = 'tylsa'; o.mood = 'virne'; yield 0.6; // who caught whom?
      n.mood = 'pelko'; n.mouth = m.mouth = 1; snd('pop', 0.6); snd('pruut', 0.5, 0.7); P.flat = true; yield 0.35; snd('loiskis', 0.7); spray(126, 206, 20); const d = view.B + 160 - 176; yield tw(1.1, k => { P.boat = d * k; n.y = 176 + d * k; m.y = 176 + d * k * 0.9; n.x = 104 + 60 * k; m.x = 158 + 50 * k; n.rot = k * 2; m.rot = -k * 2; o.y = at0[1] + 240 * k; if (Math.random() < 0.5) emit('poly', n.x, n.y - 60, 1, { c: '#8fd0e8', a: -1.5 }); }, ease.in); snd('kuplat', 0.5); yield 0.4; return true;
    },
  },
};
const THINGS2 = { saapas: () => { shape([[-12, -34], [8, -34], [8, -12], [24, -8], [24, 2], [-12, 2]], '#6d4630', 3.5); curve(-12, 2, 6, 4, 26, 2, 5); } };

// ==== 16. The dive: hold to rise, let go to sink; catch the air, dodge what stings
const DIVE = { x: 104, top: 128, low: 386, up: 640, sink: 460, max: 200, speed: 150, need: 8, air: 56, bump: 52 };
const dive = {
  id: 'sukellus', arcade: true, pal: 40, floor: 270,
  setup: () => ({ go: false, hold: false, vy: 0, road: 0, wait: 0, bag: [], y: 180, things: [], got: 0, done: false, bare: false, wig: null, given: null, whale: null, jaw: 0, octo: null }),
  bg() { g.fillStyle = '#2b6f96'; g.fillRect(view.L, view.T, view.R - view.L, view.B - view.T); g.globalAlpha = 0.1; for (let i = 0; i < 5; i++) { const x = lerp(view.L, view.R, (i + 0.3) / 5); shape([[x, view.T], [x + 34, view.T], [x - 30, view.B], [x - 110, view.B]], '#fff', 0); } g.globalAlpha = 1; },
  draw(P) {
    const low = Math.max(view.B - 8, 396), s = view.R - view.L + 160; for (let i = 0; i < 9; i++) { const x = view.L - 80 + (((i * 131 - P.road * 0.6) % s) + s) % s, h = 40 + hash(i) * 50; curve(x, low + 10, x - 14, low - h / 2, x + 8, low - h, 9, '#2f8a78'); }
    if (P.octo) drawOcto(P.octo); for (const t of P.things) at(t.x, t.y, t.kind === 'kupla' ? () => drawBubble(22) : t.kind === 'siili' ? drawUrchin : drawJelly2, t.rot || 0);
  },
  over(P, n, m) {
    helmets({ ...n, show: n.show && !P.bare }, m); if (P.wig) at(P.wig.x, P.wig.y, drawJelly2, P.wig.rot); if (P.given) at(P.given.x, P.given.y, () => drawBubble(P.given.r));
    if (P.whale !== null) drawWhaleMouth(P.whale, P.jaw); else for (let i = 0; i < DIVE.need; i++) at(180 + (i - (DIVE.need - 1) / 2) * 26, 76, () => (i < P.got ? drawBubble(10) : oval(0, 0, 4, 4, '#8fd0e8', 0)));
    if (!P.go && !G.act) at(DIVE.x + 90, 250 + Math.abs(Math.sin(G.t * 4)) * 12, drawFinger);
  },
  *start(P, n, m) { const o = P.octo = newOcto(view.L - 60, 230, { dir: 1, hold: bun(1), up: 0.6 }); n.x = view.L - 200; m.x = view.L - 280; n.y = m.y = 270; m.dir = 1; snd('kuplat', 0.4); yield par(to(o, { x: view.R + 90, y: 150 }, 1.9, ease.lin), to(n, { x: DIVE.x }, 1.9, ease.out), to(m, { x: 40 }, 1.9, ease.out)); P.octo = null; n.dir = 1; yield* say(n, 0.4, 'viha'); },
  press(P) { P.hold = true; if (!G.act) P.go = true; },
  release(P) { P.hold = false; },
  tick(P, n, m, dt) {
    if (!P.go || P.done || G.act) return;
    P.vy = clamp(P.vy + (P.hold ? -DIVE.up : DIVE.sink) * dt, -DIVE.max, DIVE.max); n.y += P.vy * dt; if (n.y < DIVE.top || n.y > DIVE.low) { n.y = clamp(n.y, DIVE.top, DIVE.low); P.vy = 0; }
    n.x = DIVE.x; n.dir = m.dir = 1; n.rot = clamp(P.vy / 700, -0.3, 0.3); n.walk += dt * 9; n.mood = 'viha'; n.armL = n.armR = P.hold ? 1.1 : 0.2; m.x = 40; m.y += (n.y - 6 - m.y) * Math.min(1, dt * 2.5); m.walk += dt * 9; m.rot = n.rot * 0.6; P.road += DIVE.speed * dt;
    if ((P.wait -= dt) <= 0) { if (!P.bag.length) P.bag = ['kupla', 'kupla', 'siili', 'kupla', 'kupla', 'meduusa']; const kind = P.bag.shift(); let y; do y = rnd(96, 326); while (Math.abs(y - P.y) < (kind === 'kupla' ? 0 : 110) || Math.abs(y - P.y) > 170); P.y = y; P.things.push({ kind, x: view.R + 50, y, y0: y }); P.wait = 0.85; }
    for (const t of P.things) {
      t.x -= DIVE.speed * dt; t.y = t.y0 + Math.sin(G.t * 2 + t.y0) * 6; const d = Math.hypot(t.x - n.x, t.y - n.y + 46);
      if (t.kind === 'kupla' && d < DIVE.air) { t.gone = true; P.got++; snd('kupla', 0.5, 1 + P.got * 0.08); emit('poly', t.x, t.y, 4, { c: '#dff5ff', v: 90 }); if (P.got >= DIVE.need) { P.done = true; P.things = P.things.filter(q => !q.gone); n.rot = m.rot = 0; playGag('virta'); return; } } else if (t.kind !== 'kupla' && d < DIVE.bump) { P.things = P.things.filter(q => q !== t && q.x > 330); P.vy = 0; P.wait = 0.9; n.rot = m.rot = 0; playGag(t.kind); return; }
    }
    P.things = P.things.filter(t => !t.gone && t.x > view.L - 50);
  },
  gag: {
    *meduusa(P, n, m) { // a wig that will not come off
      const w = P.wig = { x: n.x + 40, y: n.y - 70, rot: 0 }; snd('litsahdus', 0.6); n.mood = 'pelko'; yield to(w, { x: n.x + 4, y: n.y - 92 }, 0.2); n.mood = 'tylsa'; m.dir = 1; yield 0.5; n.mood = 'ilo'; babble(330, 6, 0.5); n.armL = 1.3; yield 0.7; for (let i = 0; i < 3; i++) { snd('boing', 0.4, 1 + i * 0.15); yield par(hop(n, 24, 0.25), hop(w, 34, 0.25)); }
      n.mood = 'pyorys'; n.puff = 1; for (let i = 0; i < 8; i++) { n.tint = i % 2 ? '#f2a0d8' : null; n.tintK = 0.7; snd('naksu', 0.2, 1.6); yield 0.08; } n.tint = null; n.puff = 0; yield* say(m, 0.5, 'ilo', 6); snd('pop', 0.5); yield par(to(w, { x: n.x - 30, y: view.T - 70, rot: -0.4 }, 0.7, ease.in)); P.wig = null; yield to(n, { y: 270 }, 0.2); // stung after all
    },
    *siili(P, n, m) { // out of air
      snd('pop', 0.8); P.bare = true; emit('poly', ...chest(n), 14, { c: '#dff5ff', v: 220 }); n.mood = 'pelko'; n.puff = 0.4; yield 0.4; n.tint = '#4f8adf'; n.tintK = 0; n.armL = n.armR = 1.3; yield par(to(n, { tintK: 0.8, puff: 1.6 }, 1), shiver(n, 3, 1)); m.mood = 'pelko'; m.dir = 1; m.mouth = 0.6; const b = P.given = { x: m.x + 34, y: m.y - 46, r: 4 }; snd('kuplat', 0.5);
      for (let i = 1; i < 4; i++) { yield to(b, { r: i * 13 }, 0.22, ease.back); snd('kupla', 0.4, 1.4 - i * 0.15); } m.mouth = 0; yield to(b, { x: n.x, y: n.y - 64, r: 60 }, 0.4); P.given = null; P.bare = false; n.tint = null; n.puff = 0; n.mood = 'ilo'; snd('suhahdus', 0.4); yield* say(n, 0.5, 'ilo'); yield to(n, { y: 270 }, 0.2); // the friend blows a new one
    },
    *virta(P, n, m) {
      yield par(to(n, { y: 250 }, 0.4), to(m, { y: 250 }, 0.4)); n.mood = m.mood = 'ilo'; const o = P.octo = newOcto(view.R + 80, 260, { dir: -1, hold: bun(1), up: 0.8, mood: 'pelko', mouth: 1 }); snd('syvyys', 0.6); yield to(o, { x: 236 }, 0.6); babble(170, 7, 0.8); yield 0.3; n.mood = m.mood = 'pelko'; G.shake = 0.6; P.things = []; P.whale = view.R + 120; // why is it coming back?
      yield to(P, { whale: 205 }, 1.2, ease.out); n.mouth = m.mouth = 1; snd('humina', 0.6); const q = [o, n, m].map(c => [c, c.x, c.y]); yield tw(1.1, k => { q.forEach(([c, x, y], i) => { const s = clamp(k * 1.4 - i * 0.2, 0, 1); c.x = lerp(x, 470, s * s); c.y = lerp(y, 270, s); c.rot = s * 7; }); G.shake = 0.1; }, ease.lin); n.show = m.show = o.show = false; yield to(P, { jaw: 1 }, 0.25, ease.in); snd('nams', 0.8); snd('tomahdys', 0.6); G.shake = 0.4; yield 0.5; snd('royhtays', 0.5, 0.5); yield 0.7; return true;
    },
  },
};
function drawWhaleMouth(x, jaw) { // from the right, higher than the picture; x is its lips, jaw 0 open - 1 shut
  const r = Math.max(view.R, x) + 260, up = lerp(110, 246, jaw), dn = lerp(392, 256, jaw); g.fillStyle = '#5a1f38'; g.fillRect(x + 30, up - 10, r - x, dn - up + 20);
  shape([[r, view.T - 260], [x + 150, view.T - 90], [x + 30, up - 90], [x, up - 14], [x + 14, up + 6], [r, up + 34]], '#4a6f96', 5); shape([[r, view.B + 260], [x + 150, view.B + 60], [x + 40, dn + 70], [x, dn + 12], [x + 16, dn - 8], [r, dn - 30]], '#c8d6e4', 5);
  for (let i = 0; i < 7; i++) curve(x + 24 + i * 24, up + 8 + i * 2, x + 26 + i * 24, up + 20, x + 24 + i * 24, up + 34 - jaw * 26, 6, '#f6e6d8'); oval(x + 112, up - 62, 15, 17, '#fff', 4); oval(x + 107, up - 58, 6, 7, INK, 0); curve(x + 92, up - 86, x + 112, up - 92, x + 132, up - 80, 5);
}
