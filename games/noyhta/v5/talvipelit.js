// The two winter action scenes: 20 the sledge, 22 the snowball fight. Like the ones before them:
// nothing moves until the first touch, nothing can be lost, and a hit plays its gag and goes on.
'use strict';

// ==== 20. The sledge: drag to steer down the slope, through the gates
const SLED = { y: 190, need: 7, speed: 165, steer: 330, gate: 42, wide: 9, hit: 34 };
const sledge = {
  id: 'kelkka', arcade: true, pal: 212, floor: SLED.y,
  setup: () => ({ go: false, tx: null, road: 0, wait: 0, n: 0, things: [], got: 0, missed: 0, done: false, yeti: null, heap: null, cap: null, ramp: null, lift: 0 }),
  bg() { g.fillStyle = '#eef5fc'; g.fillRect(view.L, view.T, view.R - view.L, view.B - view.T); lump(-150, 330, 90, 40, '#fff', 0); lump(520, 200, 90, 40, '#fff', 0); },
  draw(P, n) {
    n.dir = -1; const h = view.B - view.T + 120, w = view.R - view.L; ink(3, '#c3d6ea'); g.beginPath(); for (let i = 0; i < 26; i++) { const y = view.B + 60 - (hash(i + 9) * h + P.road) % h, x = view.L + hash(i) * w; g.moveTo(x, y); g.quadraticCurveTo(x + 12, y + 5, x + 26, y); } g.stroke();
    if (P.go || G.act) for (const s of [-1, 1]) curve(n.x + s * 30, SLED.y, n.x + s * 30, 120, n.x + s * 30 - n.rot * 160, view.T - 10, 4, '#b7cde4'); // the tracks behind
    for (let i = 0; i < 12; i++) { const y = view.B + 70 - (i * 71 + P.road) % (h + 60), s = i % 2 ? 1 : -1; at(180 + s * (190 + hash(i) * 26), y, () => drawSpruce(false), 0, 1.1); }
    if (P.ramp !== null) at(180, P.ramp, () => shape([[-74, -12], [74, -12], [60, 34], [-60, 34]], '#bfdcf2', 4));
    for (const t of P.things) at(t.x, t.y, t.kind === 'portti' ? () => drawGate(t.w, t.ok) : t.kind === 'kuusi' ? () => drawSpruce(t.bare) : () => drawSnowman(t)); if (P.yeti) drawYeti(P.yeti);
  },
  over(P, n) {
    if (P.sledge !== false) at(n.x, n.y + 6, drawSledge, n.rot); if (P.heap) lump(P.heap.x, P.heap.y, P.heap.w, P.heap.w * 0.9); if (P.cap) at(P.cap.x, P.cap.y, () => drawSnowHead({ angry: true }), P.cap.rot, 1.7);
    for (let i = 0; i < SLED.need; i++) at(180 + (i - (SLED.need - 1) / 2) * 26, 40, () => (i < P.got ? shape([[-6, 9], [-6, -10], [10, -4], [-6, 2]], '#ffd23f', 3) : oval(0, 0, 4, 4, '#a9c3dc', 0))); if (!P.go && !G.act) at(180 + Math.sin(G.t * 2.4) * 70, 270, drawFinger); snowfall(16);
  },
  *start(P, n, m) { n.x = 180; m.x = 212; n.y = m.y = view.T - 60; m.dir = -1; const y = P.yeti = newYeti(180, 210, { dir: 1, hold: bun(1) }); snd('askel', 0.4, 0.6); yield par(to(y, { y: view.B + 150, x: 230 }, 1.5, ease.in), tw(1.5, k => { y.walk = k * 24; }, ease.lin)); P.yeti = null; n.mood = m.mood = 'ilo'; yield par(to(n, { y: SLED.y }, 0.6, ease.out), to(m, { y: SLED.y - 6 }, 0.6, ease.out)); snd('lumi', 0.5); yield* say(n, 0.4, 'viha'); },
  press(P, n, x) { if (!G.act) P.go = true; P.tx = x; }, drag(P, n, x) { if (P.go) P.tx = x; }, release(P) { P.tx = null; },
  tick(P, n, m, dt) {
    if (!P.go || P.done || G.act) return;
    const q = P.tx === null ? 0 : clamp(clamp(P.tx, 30, 330) - n.x, -SLED.steer * dt, SLED.steer * dt); n.x += q; n.y = SLED.y; n.rot += (clamp(-q / dt / 1100, -0.28, 0.28) - n.rot) * Math.min(1, dt * 10); n.mood = 'ilo'; n.armL = n.armR = 0.9; n.look = [0.3, 0.8]; m.x = n.x + 32; m.y = SLED.y - 6 + Math.abs(Math.sin(P.road / 30)) * -3; m.dir = -1; m.mood = 'ilo'; P.road += SLED.speed * dt;
    if ((P.wait -= dt) <= 0) { // a gate, then something in the way, then a gate
      const y = view.B + 60; if (P.n++ % 2 === 0) { const x = clamp((P.last || 180) + rnd(70, 130) * (Math.random() < 0.5 ? -1 : 1), 76, 284); P.last = x; P.things.push({ kind: 'portti', x, y, w: SLED.gate + SLED.wide * Math.min(P.missed, 4) }); } else P.things.push({ kind: P.n % 4 ? 'lumiukko' : 'kuusi', x: P.last > 180 ? rnd(50, 130) : rnd(230, 310), y }); P.wait = 0.95; // on the side where the last gate is not
    }
    for (const t of P.things) {
      const y0 = t.y; t.y -= SLED.speed * dt; const at0 = SLED.y + 8; if (t.y > at0 || y0 <= at0) { if (t.kind !== 'portti' && !t.past && Math.abs(t.y - at0 - 4) < 14 && Math.abs(t.x - n.x) < SLED.hit) { P.things = P.things.filter(o => o === t || o.kind === 'portti' && o.y > view.B - 40); P.crash = t; P.wait = Math.max(P.wait, 0.8); playGag(t.kind); return; } continue; }
      t.past = t.kind !== 'portti' && Math.abs(t.x - n.x) >= SLED.hit; if (t.kind !== 'portti') { if (!t.past) { P.things = P.things.filter(o => o === t || o.kind === 'portti' && o.y > view.B - 40); P.crash = t; P.wait = Math.max(P.wait, 0.8); playGag(t.kind); return; } continue; }
      if (Math.abs(t.x - n.x) < t.w - 6) { t.ok = true; P.got++; snd('valinta', 0.5, 1 + P.got * 0.06); emit('tahti', n.x, SLED.y - 50, 5); if (P.got >= SLED.need) { P.done = true; P.things = P.things.filter(o => o.y < SLED.y + 20); playGag('hyppyri'); return; } } else { P.missed++; snd('kupla', 0.3, 0.7); }
    }
    P.things = P.things.filter(t => t.y > view.T - 60);
  },
  gag: {
    *kuusi(P, n, m) { // all the snow of the tree at once
      const t = P.crash; snd('puu', 0.7); G.shake = 0.3; n.mood = m.mood = 'pelko'; yield par(to(n, { rot: 0.15 }, 0.1), shiver(t, 4, 0.3)); n.rot = 0; yield 0.2; t.bare = true; const h = P.heap = { x: n.x + 12, y: view.T - 30, w: 40 }; snd('putoaminen', 0.3); yield to(h, { y: SLED.y - 10, w: 74 }, 0.4, ease.in); snd('lumi', 0.7); emit('poly', n.x, SLED.y - 40, 12, { c: '#fff', v: 180 }); n.show = m.show = false; yield 0.7; babble(230, 4); yield shiver(h, 3, 0.5); P.heap = null; n.show = m.show = true; snd('pop', 0.6); emit('poly', h.x, SLED.y - 50, 16, { c: '#fff', v: 220 }); n.tint = '#ffffff'; n.tintK = 0.7; n.mood = 'tylsa'; yield 0.6; n.puff = 1; yield shiver(n, 4, 0.3); n.tint = null; n.puff = 0;
      yield* backOnTrack(P, n, m);
    },
    *lumiukko(P, n, m) { // the head changes owner
      const t = P.crash, c = P.cap = { x: t.x, y: t.y - 60, rot: 0 }; t.head = false; snd('lumi', 0.7); snd('tomahdys', 0.4); G.shake = 0.2; n.mood = 'pelko'; emit('poly', t.x, t.y - 20, 18, { c: '#fff', v: 260 }); P.things = P.things.filter(o => o !== t); m.mood = 'pelko'; yield to(c, { x: n.x + 2, y: view.T + 40, rot: 6.283 }, 0.35, ease.out); c.rot = 0; yield to(c, { x: n.x + 2, y: n.y - 62 }, 0.3, ease.in); snd('pop', 0.6); n.sy = 0.85; yield to(n, { sy: 1 }, 0.2, ease.back); yield 0.4; n.armL = n.armR = 1.3; babble(140, 6); yield* say(m, 0.7, 'ilo', 6);
      yield shiver(c, 4, 0.4); P.cap = null; snd('lasi', 0.3); snd('lumi', 0.6); emit('poly', c.x, c.y, 16, { c: '#fff', v: 240 }); n.mood = 'viha'; n.mouth = 0.6; yield 0.2; snd('rouske', 0.5); emit('muru', n.x + 10, n.y - 44, 5, { c: '#f08a2c' }); n.mouth = 0; yield 0.3; yield* backOnTrack(P, n, m); // and the nose is eaten
    },
    *hyppyri(P, n, m) {
      yield par(to(n, { x: 180, rot: 0 }, 0.5), to(m, { x: 212 }, 0.5)); P.ramp = view.B + 40; n.mood = m.mood = 'pelko'; yield par(to(P, { ramp: SLED.y + 20, road: P.road + view.B - SLED.y }, (view.B + 20 - SLED.y) / 300, ease.lin), ...P.things.map(t => to(t, { y: view.T - 90 }, 0.8, ease.lin))); snd('jousi', 0.6); n.mood = 'ilo'; n.mouth = 1; const s = { k: 0 }; babble(420, 8, 1); P.things = [];
      yield tw(1.5, k => { s.k = Math.sin(k * 3.1416); n.y = SLED.y - s.k * 60; m.y = SLED.y - 6 - s.k * 74; n.sx = n.sy = 1 + s.k * 0.5; n.rot = k * 6.283; m.sx = m.sy = 1 + s.k * 0.5; m.rot = -k * 6.283; P.ramp = SLED.y + 20 - k * 500; P.road += 5; }, ease.lin); n.rot = m.rot = 0; n.mouth = 0; P.ramp = null; n.mood = m.mood = 'pelko'; n.look = [0, 1]; yield 0.4; snd('putoaminen', 0.5); yield par(to(n, { y: view.B + 120, sx: 0.4, sy: 0.4 }, 0.8, ease.in), to(m, { y: view.B + 120, sx: 0.4, sy: 0.4 }, 0.9, ease.in)); snd('lumi', 0.8); snd('kaiku', 0.3); G.shake = 0.3; yield 0.4; return true; // straight into a hole
    },
  },
};
function* backOnTrack(P, n, m) { yield par(to(n, { x: 180, rot: 0, y: SLED.y }, 0.35), to(m, { x: 212, y: SLED.y - 6 }, 0.35), ...P.things.filter(t => t === P.crash).map(t => to(t, { y: view.T - 90 }, 0.5))); n.mood = 'viha'; m.mood = 'virne'; P.things = P.things.filter(t => t !== P.crash); P.crash = null; }

// ==== 22. The snowball fight: tap the yeti where it pops up behind its fort
const FIGHT = { need: 5, slow: 2.1, fast: 1.45, reach: 52, fly: 0.3, floor: 384, hero: 150 };
const HIDES = [[58, 268, 0.72], [180, 268, 0.72], [302, 268, 0.72], [116, 200, 0.56], [244, 200, 0.56]]; // where its feet are, and how big it looks from there
const faceAt = i => [HIDES[i][0], HIDES[i][1] - 104 * HIDES[i][2]];
const snowfight = {
  id: 'lumisota', arcade: true, pal: 226, floor: FIGHT.floor,
  setup: () => ({ go: false, up: { i: 1, kind: 'jeti', t: 0.3, life: 9, hit: 0 }, wait: 0, ball: null, back: null, hits: 0, last: 1, bag: [], away: 0, done: false, roll: null }),
  bg() { snowland('#c9dff4', '#93abd4', '#e3eefa'); shape([[view.L - 40, 200], [40, 60], [100, 120], [190, 6], [280, 130], [330, 80], [view.R + 60, 200]], '#a9c0e2', 4); shape([[190, 6], [160, 60], [186, 52], [206, 70], [226, 58]], '#fff', 3); },
  draw(P) {
    for (const row of [3, 0]) {
      if (row) for (const x of [116, 244]) lump(x, 196, 54, 30, '#d3e3f3', 0); const u = P.up;
      if (u && (u.i > 2) === (row === 3)) { const [x, y, s] = HIDES[u.i], k = u.hit ? 1 - Math.max(0, u.hit - 0.5) * 2 : clamp(Math.min(u.t / 0.16, (u.life - u.t) / 0.16), 0, 1); g.save(); g.beginPath(); g.rect(view.L, view.T, view.R - view.L, (row ? 176 : 236) - view.T); g.clip(); at(x, y + (1 - k) * 150 * s, () => (u.kind === 'jeti' ? drawYeti(newYeti(0, 0, { dir: x > 190 ? -1 : 1, hold: u.arm ? () => drawSnowball(13) : null, armR: u.arm ? 1.3 : 0.5, armL: 0.6, mood: u.hit ? 'pyorys' : 'virne', snow: P.hits })) : u.kind === 'pingviini' ? at(0, 0, () => drawPenguin({ flap: 1 }), 0, 1.9) : at(0, 0, () => drawSnowman({}), 0, 1.35)), 0, s); g.restore(); }
      if (row) for (const x of [116, 244]) { lump(x, 194, 62, 28); } else drawFort();
    }
    if (P.big) drawYeti(P.big);
  },
  over(P) {
    if (P.ball) { const b = P.ball, k = clamp(b.t / FIGHT.fly, 0, 1); at(lerp(FIGHT.hero + 30, b.to[0], k), lerp(FIGHT.floor - 60, b.to[1], k) - Math.sin(k * 3.14) * 60, () => drawSnowball(lerp(13, 8, k))); } if (P.back) at(P.back.x, P.back.y, () => drawSnowball(P.back.r));
    if (P.roll) for (let i = 0; i < 7; i++) at(view.L + (i + 0.5) * (view.R - view.L) / 7, P.roll.y - hash(i) * 40, () => oval(0, 0, 76, 66, '#fff', 4), P.roll.y / 60); for (let i = 0; i < FIGHT.need; i++) at(180 + (i - (FIGHT.need - 1) / 2) * 28, 30, () => (i < P.hits ? drawSnowball(10) : oval(0, 0, 4, 4, '#7f97c4', 0))); if (!P.go && !G.act) at(188, faceAt(1)[1] + 30 + Math.abs(Math.sin(G.t * 4)) * 12, drawFinger); snowfall(18);
  },
  *start(P, n, m) { P.up = null; n.x = 90; m.x = 280; n.y = m.y = view.T - 60; n.mood = m.mood = 'pelko'; n.rot = 2; snd('putoaminen', 0.3); yield par(to(n, { x: FIGHT.hero, y: FIGHT.floor, rot: 6.283 }, 0.7, ease.in), to(m, { x: 226, y: FIGHT.floor }, 0.8, ease.in)); n.rot = 0; snd('lumi', 0.7); emit('poly', FIGHT.hero, FIGHT.floor, 10, { c: '#fff' }); yield* land(n, 0.6); P.up = { i: 1, kind: 'jeti', t: 0, life: 9, hit: 0 }; snd('pop', 0.4); yield tw(0.2, k => { P.up.t = k * 0.2; }, ease.lin); babble(110, 5); yield* say(n, 0.4, 'viha'); },
  press(P, n, x, y) {
    if (G.act || P.ball || P.done) return;
    const u = P.up; if (!u || u.hit || Math.hypot(x - faceAt(u.i)[0], y - faceAt(u.i)[1]) > FIGHT.reach) { if (P.go) { emit('poly', x, y, 3, { v: 40, d: 0.4 }); snd('kupla', 0.25); } return; }
    P.go = true; P.ball = { t: 0, to: faceAt(u.i), u }; snd('suhahdus', 0.4, 1.3); n.armR = 1.4;
  },
  tick(P, n, m, dt) {
    if (!P.go || P.done || G.act) return;
    const b = P.ball, u = P.up; n.x = FIGHT.hero; n.y = m.y = FIGHT.floor; m.x = 226; m.arm = 0.3 + Math.sin(G.t * 9) * 0.3; if (!b) n.armR = 0.4;
    if (b) { b.t += dt; if (b.t >= FIGHT.fly) { P.ball = null; const h = b.u; snd('lumi', 0.6); emit('poly', ...b.to, 9, { c: '#fff', v: 170 }); if (h.kind !== 'jeti') { h.hit = 0.001; playGag(h.kind); return; } h.hit = 0.001; h.arm = false; P.hits++; snd('osuma', 0.5); emit('tahti', b.to[0], b.to[1] - 20, 4); G.shake = 0.12; n.mood = 'ilo'; } }
    if (u) {
      if (u.hit) u.hit += dt * 1.6; else if (!(P.ball && P.ball.u === u)) u.t += dt; u.arm = !u.hit && u.kind === 'jeti' && u.t > u.life * 0.55; // a tapped one waits for its ball
      if (u.hit >= 1) { P.up = null; P.wait = 0.4; n.mood = 'viha'; if (P.hits >= FIGHT.need) { P.done = true; playGag('vyory'); return; } } else if (u.t >= u.life) { const from = faceAt(u.i); P.up = null; P.wait = 0.5; if (u.kind === 'jeti' && P.away++ % 3 === 0) { P.back = { x: from[0], y: from[1], r: 7 }; playGag('pallo'); return; } }
    } else if ((P.wait -= dt) <= 0) {
      if (!P.bag.length) P.bag = ['jeti', 'jeti', 'pingviini', 'jeti', 'jeti', 'lumiukko'].sort(() => Math.random() - 0.5); let i; do i = Math.floor(Math.random() * 5); while (i === P.last); P.last = i; P.up = { i, kind: P.bag.pop(), t: 0, life: lerp(FIGHT.slow, FIGHT.fast, P.hits / FIGHT.need), hit: 0 }; snd('pop', 0.25);
    }
  },
  gag: {
    *pallo(P, n, m) { // too slow: it throws first
      const b = P.back; snd('suhahdus', 0.4); n.mood = 'pelko'; yield to(b, { x: n.x, y: n.y - 56, r: 24 }, 0.35, ease.in); P.back = null; snd('lumi', 0.7); emit('poly', n.x, n.y - 56, 14, { c: '#fff', v: 200 }); n.tint = '#ffffff'; n.tintK = 0.85; n.mood = 'tylsa'; n.sy = 0.85; yield to(n, { sy: 1 }, 0.2, ease.back); yield* say(m, 0.4, 'ilo', 5); n.puff = 1; yield shiver(n, 4, 0.3); n.tint = null; n.puff = 0; yield* say(n, 0.3, 'viha');
    },
    *pingviini(P, n, m) { // it throws back, and it has friends
      const [x, y] = faceAt(P.up.i); n.mood = 'pelko'; snd('lintu', 0.4, 0.5); yield 0.4; for (let i = 0; i < 5; i++) { const b = P.back = { x: x + (i % 3 - 1) * 14, y, r: 6 }; snd('suhahdus', 0.3, 1.2 + i * 0.1); yield to(b, { x: n.x + (i % 3 - 1) * 18, y: n.y - 40 - i * 8, r: 15 }, 0.2, ease.in); emit('poly', b.x, b.y, 5, { c: '#fff' }); snd('lumi', 0.4, 1 + i * 0.1); n.tint = '#ffffff'; n.tintK = 0.2 + i * 0.15; n.rot = i % 2 ? 0.12 : -0.12; } P.back = null; n.rot = 0; n.mood = 'pyorys'; yield* say(m, 0.5, 'ilo', 6); P.up = null; P.wait = 0.4; n.tint = null; yield* say(n, 0.3, 'viha');
    },
    *lumiukko(P, n, m) { // only a snowman: and the ball comes back
      const [x, y] = faceAt(P.up.i); n.mood = 'ilo'; n.armL = n.armR = 1.3; babble(300, 5, 0.5); yield 0.4; const b = P.back = { x, y, r: 8 }; snd('boing', 0.5); n.look = [0.2, -1]; yield to(b, { x: n.x + 20, y: Math.max(view.T, -60) - 20, r: 14 }, 0.5, ease.out); n.mood = 'tylsa'; yield 0.4; n.mood = 'pelko'; yield to(b, { x: n.x, y: n.y - 84, r: 26 }, 0.35, ease.in); P.back = null; snd('lumi', 0.7); snd('tomahdys', 0.3); emit('poly', n.x, n.y - 84, 14, { c: '#fff' }); n.sy = 0.6; n.sx = 1.3; n.mood = 'pyorys'; yield to(n, { sx: 1, sy: 1 }, 0.4, ease.back); yield* say(m, 0.4, 'ilo', 5); P.up = null; P.wait = 0.4; yield* say(n, 0.3, 'viha');
    },
    *vyory(P, n, m) {
      const y = P.big = newYeti(180, 330, { mood: 'viha', snow: 5, hold: bun(1), sx: 0.72, sy: 0.72 }); yield to(y, { y: 236 }, 0.35, ease.back); n.mood = m.mood = 'ilo'; yield par(hop(n, 20, 0.3), hop(m, 20, 0.3)); y.dir = -1; yield* roar(y, 1.1); n.mood = m.mood = 'pelko'; snd('kaiku', 0.5); yield 0.6; snd('syvyys', 0.7); G.shake = 1.4; y.mood = 'pelko'; y.dir = 1; for (let i = 0; i < 6; i++) { emit('poly', 190 + (i - 3) * 22, 60 + i * 8, 5, { c: '#fff', v: 160 }); yield 0.13; } // never shout in the mountains
      P.roll = { y: view.T - 110 }; snd('rullaus', 0.7); yield to(P.roll, { y: 200 }, 0.8, ease.in); P.big = null; n.mouth = 1; yield to(P.roll, { y: FIGHT.floor - 40 }, 0.35, ease.lin); n.show = m.show = false; snd('lumi', 0.8); yield to(P.roll, { y: view.B + 120 }, 0.4, ease.lin); P.roll = null; yield 0.4; snd('pop', 0.5); yield 0.3; return true;
    },
  },
};
