// The two funfair action scenes: 38 the cups, 40 the tightrope. Like the ones before them: nothing
// starts until the first touch, nothing can be lost, and a miss plays its gag and goes on.
'use strict';

// ==== 38. The cups: under which one is the bun
const CUPS = { need: 3, at: [76, 180, 284], top: 236, floor: 388, swaps: 3, more: 2, dur: 0.44, faster: 0.07, easier: 0.08, lift: 74 };
const cupDur = P => CUPS.dur - CUPS.faster * P.got + CUPS.easier * Math.min(P.missed, 4);
const cups = {
  id: 'kupit', arcade: true, pal: 304, floor: CUPS.floor,
  setup: () => ({ go: false, phase: 'nayta', t: 0, cups: [0, 1, 2].map(i => ({ i, x: CUPS.at[i], y: 0, front: 0 })), in: 1, swap: null, left: 0, pick: null, eat: null, got: 0, missed: 0, wrong: 0, done: false, ape: newApe(180, 230, { dir: -1 }), pie: null, sock: null, big: null }),
  bg() { g.fillStyle = '#6fa9a2'; g.fillRect(view.L, view.T, view.R - view.L, 350 - view.T); for (let x = Math.floor(view.L / 60) * 60; x < view.R; x += 60) { g.fillStyle = '#7fbab2'; g.fillRect(x, view.T, 30, 350 - view.T); } g.fillStyle = '#c9a878'; g.fillRect(view.L, 348, view.R - view.L, view.B - 348); curve(view.L, 348, 180, 349, view.R, 348, 3, '#8f7350'); strokes(81, 14, view.L, 360, view.R, view.B, 30, 3, '#a98b60'); for (const x of [4, 356]) box(x - 7, view.T - 20, 14, 372 - view.T, 3, CREAM, 3.5); for (let x = 4, i = 0; x < 356; x += 44, i++) shape([[x, 40], [x + 44, 40], [x + 44, 66], [x + 22, 84], [x, 66]], i % 2 ? CREAM : CANVAS, 3.5); },
  draw(P) {
    if (P.ape && !P.ape.out) drawApe(P.ape); box(14, CUPS.top + 6, 332, 92, 4, '#a8323a', 4); for (let x = 30; x < 340; x += 40) curve(x, CUPS.top + 20, x + 3, CUPS.top + 60, x, CUPS.top + 92, 3, '#8a2630'); box(8, CUPS.top - 6, 344, 16, 5, '#c98f55', 4); const lit = P.cups.find(c => c.i === P.in);
    if (lit && lit.y < -4 && !P.eat && !P.done) at(lit.x, CUPS.top - 20, () => drawBun(1)); if (P.pick && P.pick.y < -4 && P.wait) at(P.pick.x, CUPS.top - 12, P.wait === 'kakku' ? drawPie : () => at(0, -14, drawSock)); for (const c of [...P.cups].sort((a, b) => a.front - b.front)) at(c.x, CUPS.top + 2 + c.y + c.front * 7, () => drawCup());
  },
  over(P, n) {
    if (P.eat) at(P.eat.x, P.eat.y, () => drawBun(1), P.eat.rot); if (P.pie) at(P.pie.x, P.pie.y, drawPie, P.pie.rot); if (P.sock) at(P.sock.x, P.sock.y, drawSock, P.sock.rot); if (P.ape && P.ape.out) drawApe(P.ape); if (P.big) at(P.big.x, P.big.y, () => drawCup(P.big.s, P.big.feet), P.big.rot);
    for (let i = 0; i < CUPS.need; i++) at(180 + (i - 1) * 34, Math.max(view.T, 0) + 20, () => (i < P.got ? drawBun(0.62) : oval(0, 0, 9, 7, null, 2.5))); if (!P.go && !G.act) at(184, 150 + Math.abs(Math.sin(G.t * 4)) * 12, drawFinger);
  },
  *start(P, n, m) { n.y = m.y = CUPS.floor; n.x = view.L - 60; m.x = view.L - 130; m.dir = 1; const o = P.ape, c = P.cups[1]; o.y = 340; yield par(walk(n, 60, 200), walk(m, 304, 330), to(o, { y: 230 }, 0.4, ease.back)); m.dir = -1; n.dir = 1; babble(410, 5, 0.4); o.mood = 'ilo'; yield to(c, { y: -CUPS.lift }, 0.3); n.mood = 'ilo'; n.look = [0.7, -0.8]; yield* say(n, 0.4, 'ilo'); },
  press(P, n, x, y) { if (!P.go) { if (G.act) return; P.go = true; P.t = 0; return; } if (G.act || P.phase !== 'valitse') return; const c = P.cups.find(q => Math.abs(x - q.x) < 52 && y > 110 && y < 330); if (!c) return; P.pick = c; P.phase = 'avaa'; P.t = 0; P.wait = c.i === P.in ? null : P.wrong % 2 ? 'sukka' : 'kakku'; snd('naksu', 0.5); },
  tick(P, n, m, dt) {
    if (P.done || G.act) return; const lit = P.cups.find(c => c.i === P.in), o = P.ape; if (!P.go) { lit.y = -CUPS.lift; return; } P.t += dt; n.x = 60; n.y = m.y = CUPS.floor; m.x = 304; o.armL = o.armR = 0.2;
    if (P.phase === 'nayta') { const k = clamp((P.t - 0.6) / 0.25, 0, 1); lit.y = -CUPS.lift * (1 - k); if (k === 1) { snd('puu', 0.3, 1.4); P.phase = 'sekoita'; P.left = CUPS.swaps + CUPS.more * P.got - Math.min(P.missed, 2); P.swap = null; P.t = 0; } } else if (P.phase === 'sekoita') {
      n.mood = 'pelko'; if (!P.swap) { if (!P.left) { P.phase = 'valitse'; n.mood = 'tylsa'; return; } P.left--; const by = [...P.cups].sort((a, b) => a.x - b.x), k = Math.floor(Math.random() * 3), a = by[k === 2 ? 0 : k], b = by[k === 0 ? 1 : 2]; P.swap = { a, b, ax: a.x, bx: b.x, k: 0 }; snd('suhahdus', 0.25, 1.4); }
      const s = P.swap; s.k = Math.min(1, s.k + dt / cupDur(P)); const e = s.k * s.k * (3 - 2 * s.k), q = Math.sin(s.k * Math.PI); s.a.x = lerp(s.ax, s.bx, e); s.b.x = lerp(s.bx, s.ax, e); s.a.front = q; s.b.front = -q; o.armL = o.armR = 0.2 + q * 0.7; o.x = 180 + ((s.ax + s.bx) / 2 - 180) * q * 0.5; n.look = [((s.a.x - 60) / 224), -0.6]; if (s.k === 1) { s.a.front = s.b.front = 0; P.swap = null; }
    } else if (P.phase === 'avaa') {
      P.pick.y = -CUPS.lift * Math.min(1, P.t / 0.22); if (P.t < 0.45) return; if (P.wait) { P.missed++; P.wrong++; playGag(P.wait); return; }
      const c = P.pick; if (!P.eat) { P.eat = { x: c.x, y: CUPS.top - 20, rot: 0, x0: c.x, t: P.t }; snd('pop', 0.5); n.mood = 'ilo'; n.mouth = 0.9; o.mood = 'pelko'; } const k = Math.min(1, (P.t - P.eat.t) / 0.5); P.eat.x = lerp(P.eat.x0, 76, k); P.eat.y = lerp(CUPS.top - 20, 340, k) - Math.sin(k * Math.PI) * 60; P.eat.rot = k * 6; if (k < 1) return;
      P.eat = null; n.mouth = 0; P.got++; snd('nams', 0.6); emit('muru', 78, 340, 8); n.fat = 1 + P.got * 0.08; o.mood = 'virne'; P.phase = 'vie'; P.t = 0; P.in = -1;
    } else if (P.phase === 'vie') { const more = P.got < CUPS.need; if (more && P.t >= 0.4) P.in = P.pick.i; P.pick.y = -CUPS.lift * Math.max(0, 1 - P.t / 0.2, more ? Math.min(1, (P.t - 0.4) / 0.2) : 0); if (P.t < (more ? 0.6 : 0.4)) return; if (P.got === CUPS.need) { P.done = true; playGag('kuppi'); return; } P.pick = null; P.phase = 'nayta'; P.t = 0.1; }
  },
  gag: {
    *kakku(P, n, m) {
      const o = P.ape, c = P.pick; n.mood = 'pelko'; yield 0.3; o.mood = 'ilo'; babble(410, 6, 0.4); o.armL = o.armR = 1; yield 0.4; P.wait = null; const q = P.pie = { x: c.x, y: CUPS.top - 12, rot: 0 }; yield to(q, { x: 180, y: 130 }, 0.2); o.armL = o.armR = 1.3; yield 0.35; snd('suhahdus', 0.5); o.armL = o.armR = 0.4; yield par(to(q, { x: n.x + 14, y: n.y - 56, rot: -1.57 }, 0.28, ease.in)); snd('litsahdus', 0.8); G.shake = 0.2; emit('muru', n.x + 14, n.y - 56, 16, { c: '#fffaf0', v: 200 }); n.mood = 'pyorys'; n.tint = '#fffaf0'; n.tintK = 0.9; yield to(n, { rot: -0.35 }, 0.12); yield to(n, { rot: 0 }, 0.3, ease.back); yield 0.6; // served
      snd('litsahdus', 0.4, 0.7); yield to(q, { y: n.y - 8 }, 0.5, ease.in); P.pie = null; n.tongue = 18; n.mood = 'ilo'; snd('nams', 0.4); yield to(n, { tintK: 0.4 }, 0.4); n.tongue = 0; yield* say(n, 0.4, 'ilo'); yield walk(m, 110, 330); m.dir = -1; m.mouth = 0.5; snd('nams', 0.5, 1.4); yield to(n, { tintK: 0 }, 0.3); n.tint = null; m.mouth = 0; m.mood = 'ilo'; yield* reset(P, n, m, c);
    },
    *sukka(P, n, m) {
      const o = P.ape, c = P.pick; n.mood = 'pelko'; yield 0.4; P.wait = null; const q = P.sock = { x: c.x, y: CUPS.top - 26, rot: 0 }; o.mood = 'pelko'; snd('pruut', 0.4, 0.7); emit('poly', q.x, q.y, 8, { c: '#9ac46a', v: 60 }); yield 0.3; o.armL = 1.2; yield par(hop(q, 60, 0.5, n.x + 24, n.y - 60), to(q, { rot: 6.283 }, 0.5)); n.look = [0.5, 0]; n.mood = 'ilo'; yield* say(n, 0.2, 'ilo'); yield to(n, { rot: 0.15 }, 0.2); snd('ruoho', 0.3); yield 0.3; n.rot = 0; n.mood = 'pyorys'; n.tint = '#9ac46a'; yield par(to(n, { tintK: 0.7 }, 0.4), shiver(n, 4, 0.4)); emit('poly', n.x + 24, n.y - 60, 12, { c: '#9ac46a', v: 90 }); m.mood = 'pelko'; snd('putoaminen', 0.3); // it has been there since summer
      yield to(n, { rot: -1.5 }, 0.25, ease.in); snd('tomahdys', 0.5); G.shake = 0.2; q.rot = 0; yield to(q, { y: n.y - 20 }, 0.25, ease.in); yield 0.8; yield walk(m, 112, 330); m.dir = -1; yield hop(q, 30, 0.25, 112, m.y - 56); m.mouth = 0.4; babble(560, 3); yield par(walk(m, view.R + 50, 420), to(q, { x: view.R + 50 }, (view.R + 50 - m.x) / 420, ease.lin)); P.sock = null; m.mouth = 0; yield to(n, { rot: 0 }, 0.25, ease.back); yield to(n, { tintK: 0 }, 0.3); n.tint = null; yield* say(n, 0.4, 'viha'); yield* reset(P, n, m, c);
    },
    *kuppi(P, n, m) {
      const o = P.ape; o.mood = 'viha'; n.mood = m.mood = 'ilo'; snd('onnistui', 0.3); snd('royhtays', 0.5, 0.8); yield par(hop(m, 24, 0.35), hop(n, 16, 0.35)); babble(400, 5); yield 0.3; o.mood = 'virne'; yield to(o, { y: 345 }, 0.3, ease.in); const q = P.big = { x: 180, y: 352, s: 1.75, feet: null, rot: 0 }; P.ape = null; n.look = [0.8, -0.3]; n.mood = 'tylsa'; q.y = CUPS.top - 4; snd('pop', 0.5); emit('poly', 180, CUPS.top - 40, 8); P.cups = P.cups.filter(c => c.x !== CUPS.at[1]); yield 0.7; n.mood = 'pelko'; snd('hyppy', 0.3); yield hop(q, 20, 0.4, 196, CUPS.floor); snd('puu', 0.4); yield 0.4; // a cup like any other
      for (let i = 0; i < 2; i++) { n.look = [-0.6, 0]; q.feet = 0; yield par(to(q, { x: q.x + 34, feet: 18 }, 0.5, ease.lin), tw(0.5, () => {})); snd('askel', 0.3, 1.4); n.look = [0.9, 0.2]; q.feet = null; n.mood = 'pelko'; yield 0.45; } n.mood = 'viha'; yield walk(n, q.x - 62, 200); snd('puu', 0.4, 1.5); yield shiver(q, 4, 0.2); yield 0.3; const a = P.ape = Object.assign(o, { x: q.x, y: CUPS.floor, load: 1.5, out: true, mood: 'ilo', dir: -1 }); snd('pop', 0.6); yield par(hop(q, 90, 0.5, q.x, a.y - 100), to(q, { rot: 0.3 }, 0.5)); P.big = null; snd('lasi', 0.4); emit('muru', a.x, a.y - 110, 14, { c: '#d8483e', v: 180 }); n.mood = 'pelko'; yield 0.4; babble(410, 5, 0.4); m.mood = 'viha'; yield* chase(n, a); yield walk(m, view.R + 70, 400); return true;
    },
  },
};
function* reset(P, n, m, c) { yield to(c, { y: 0 }, 0.2, ease.in); snd('puu', 0.3, 1.4); P.pick = null; const o = P.ape, f = n.fat; o.mood = 'virne'; o.armL = o.armR = 0.2; o.x = 180; rest(n); n.fat = f; m.mood = 'virne'; yield par(walk(n, 60, 260), walk(m, 304, 330)); n.dir = 1; m.dir = -1; P.phase = 'nayta'; P.t = 0; const lit = P.cups.find(q => q.i === P.in); yield to(lit, { y: -CUPS.lift }, 0.2); }

// ==== 40. The tightrope: keep upright all the way over
const ROPE = { y: 212, need: 15, grow: 1.8, tap: 0.5, hold: 2, gust: 0.75, slow: 1.3, fall: 0.85, easier: 0.16, pace: 46, net: 348 };
const rope = {
  id: 'nuora', arcade: true, pal: 84, floor: ROPE.y,
  setup: () => ({ go: false, a: 0, v: 0, down: false, side: 0, from: 0, d: 0, t: 0, missed: 0, wrong: 0, done: false, dip: 0, netX: 180, cut: false, saw: 0, ape: newApe(296, ROPE.y, { load: 1.1, dir: 1 }), plat: null, ele: null }),
  bg() { circus.bg(); },
  draw(P, n, m) {
    const s = P.d * ROPE.pace; for (let i = -2; i < 7; i++) { const x = ((i * 130 - s * 0.5) % 910 + 910) % 910 - 280; curve(x, view.T - 9, x, 20, x, 70 + (i & 1) * 22, 3); oval(x, 78 + (i & 1) * 22, 13, 13, ['#ffd23f', '#f29bb0', '#46bdb4'][(i + 3) % 3], 3); } if (P.ele) drawElephant(P.ele);
    drawNet(P.netX, P.dip); const y = ROPE.y + 2, sag = 7; for (const [w, c] of [[7, INK], [3, '#ffe9a8']]) { if (P.cut) { curve(view.L, y, view.L + 40, y + 60, view.L + 30, y + 130, w, c); curve(330, y, 326, y + 30, 330, y + 60, w, c); } else curve(view.L - 10, y - sag, 180, y + sag, view.R + 10, y - sag, w, c); }
    if (P.plat) at(P.plat.x, ROPE.y, () => { box(-10, 6, 20, view.B - ROPE.y + 20, 2, '#a8323a', 3.5); box(-44, 0, 130, 14, 4, '#c98f55', 3.5); }); if (P.ape) drawApe(P.ape); if (P.saw) at(276 + Math.sin(P.saw * 30) * 9, ROPE.y - 4, () => { box(-6, -8, 40, 11, 1, '#c8ced8', 2.5); box(30, -11, 14, 17, 4, '#8a5a3c', 3); }, -0.25);
  },
  over(P, n) {
    const y = Math.max(view.T, 0) + 22, k = Math.min(1, P.d / ROPE.need); curve(100, y, 180, y + 3, 260, y, 5); curve(100, y, 180, y + 3, 260, y, 2, '#ffe9a8'); oval(100 + 160 * k, y - 2, 8, 9, '#f08a2c', 3); box(260, y - 14, 5, 18, 1, '#8a5a3c', 2); shape([[265, y - 14], [281, y - 9], [265, y - 4]], CANVAS, 2.5);
    if (!P.go && !G.act) at(Math.sin(G.t * 2) > 0 ? 292 : 76, 300 + Math.abs(Math.sin(G.t * 4)) * 10, drawFinger); else if (!G.act && P.go && P.d < 5 && Math.abs(P.a) > 0.22) at(P.a > 0 ? 76 : 292, 300, drawFinger); // push against the lean
  },
  *start(P, n, m) { n.y = m.y = ROPE.y; n.x = view.L - 60; m.x = view.L - 130; m.dir = 1; m.hold = () => drawUmbrella(1); m.arm = 0.9; const o = P.ape; o.x = 200; yield par(walk(n, 180, 200), walk(m, 84, 190), walk(o, 296, 110)); o.dir = -1; o.mood = 'ilo'; babble(410, 5, 0.4); n.mood = 'ilo'; n.look = [0, 1]; yield 0.5; n.mood = 'pelko'; n.armL = n.armR = 1.1; yield* say(n, 0.4, 'pelko'); o.dir = 1; o.mood = 'virne'; },
  press(P, n, x) { if (!P.go) { if (G.act) return; P.go = true; } P.down = true; P.from = 0; P.side = x < 180 ? -1 : 1; if (!G.act) { P.v += P.side * ROPE.tap; snd('suhahdus', 0.15, 1.6); } },
  drag(P, n, x) { const s = x < 180 ? -1 : 1; if (!P.down || s === P.from) return; P.from = 0; P.side = s; },
  release(P) { P.side = P.from = 0; P.down = false; },
  tick(P, n, m, dt) {
    if (P.done || G.act) return; n.x = 180; n.y = m.y = ROPE.y; m.x = 84; m.hold = () => drawUmbrella(1); m.arm = 0.9; n.armL = 1.1 + P.a * 0.6; n.armR = 1.1 - P.a * 0.6; if (!P.go) { n.mood = 'pelko'; return; }
    const ease_ = 1 - ROPE.easier * Math.min(P.missed, 4); P.t += dt; P.d += dt; P.v += (P.a * ROPE.grow * ease_ + Math.sin(P.t * 1.3 + 0.6) * Math.sin(P.t * 0.47 + 1) * ROPE.gust * ease_ + P.side * ROPE.hold - P.v * ROPE.slow) * dt; P.a += P.v * dt;
    n.rot = P.a; n.walk += dt * 7; m.walk += dt * 9; m.dir = n.dir = 1; P.ape.walk += dt * 7; P.ape.x = 296 + Math.sin(P.t) * 6; n.mood = Math.abs(P.a) > 0.35 ? 'pelko' : 'ilo'; n.mouth = Math.abs(P.a) > 0.55 ? 0.6 : 0; if (P.d >= ROPE.need) { P.done = true; playGag('perilla'); return; }
    if (Math.abs(P.a) > ROPE.fall) { P.missed++; playGag(P.wrong++ % 2 ? 'norsu' : 'verkko'); }
  },
  gag: {
    *verkko(P, n, m) { // the net gives him back
      const s = Math.sign(P.a), x = 180 + s * 46; n.mouth = 0.6; n.mood = 'pelko'; snd('putoaminen', 0.4); P.netX = x; yield par(to(n, { x, y: ROPE.net, rot: s * 3.14 }, 0.4, ease.in)); snd('jousi', 0.7); const sink = (d, t, e) => par(to(P, { dip: d }, t, e), to(n, { y: ROPE.net + d }, t, e)); yield sink(44, 0.16, ease.out); yield sink(0, 0.1, ease.in); const up = Math.min(20, view.T + 90); m.mood = 'ilo'; yield to(n, { y: up, rot: s * 6.283 }, 0.4, ease.out); n.rot = 0; n.look = [0, 1]; yield 0.3; if (P.ape) P.ape.mood = 'ilo';
      yield to(n, { y: ROPE.net }, 0.4, ease.in); snd('jousi', 0.6, 1.2); yield sink(34, 0.14, ease.out); yield sink(0, 0.1, ease.in); snd('hyppy', 0.4); yield hop(n, 40, 0.55, 180, ROPE.y); snd('boing', 0.6); n.mood = 'pyorys'; n.mouth = 0; yield* land(n, 0.35); yield* say(n, 0.4, 'viha'); yield* balance(P, n, m);
    },
    *norsu(P, n, m) { // somebody was watching from below
      const s = Math.sign(P.a), e = P.ele = { x: 292, y: view.B + 80, tx: 250, ty: view.B + 60 }; n.mouth = 0.6; n.mood = 'pelko'; snd('putoaminen', 0.4); yield par(to(n, { x: 180 + s * 30, y: 330, rot: s * 2.6 }, 0.4, ease.in), to(e, { y: 344, tx: 180 + s * 30, ty: 330 }, 0.38)); snd('pop', 0.5); G.shake = 0.15; yield 0.3; n.mouth = 0; n.mood = 'pyorys'; const lift = (x, y, rot, d) => par(to(n, { x, y, rot }, d), to(e, { tx: x, ty: y - 6 }, d)); yield lift(170, 300, 0, 0.5); n.mood = 'ilo'; yield* say(n, 0.3, 'ilo'); m.mood = 'ilo'; snd('hyppy', 0.3); yield par(hop(n, 24, 0.4, 150, ROPE.net), to(e, { tx: 210, ty: 310 }, 0.3)); // a kind one
      yield 0.2; snd('torvi', 0.5, 0.7); n.mood = 'pelko'; wet(n); for (let i = 0; i < 9; i++) { emit('pisara', 200, 306, 4, { a: 3.14, v: 260 }); yield 0.06; } yield shiver(n, 5, 0.4); n.mood = 'viha'; yield 0.2; yield to(e, { tx: 150, ty: ROPE.net - 4 }, 0.25); yield lift(180, ROPE.y, 0, 0.6); emit('pisara', n.x, n.y - 40, 10); n.tint = null; n.tintK = 0; yield par(to(e, { y: view.B + 90, tx: 250, ty: view.B + 70 }, 0.5, ease.in)); P.ele = null; yield* say(n, 0.4, 'viha'); yield* balance(P, n, m);
    },
    *perilla(P, n, m) {
      const o = P.ape, p = P.plat = { x: view.R + 60 }; P.a = P.v = 0; snd('onnistui', 0.3); n.mood = m.mood = 'ilo'; yield par(to(n, { rot: 0 }, 0.2), to(p, { x: 326 }, 0.8, ease.out), to(o, { x: 318 }, 0.8)); n.walk = m.walk = o.walk = 0; o.dir = -1; babble(230, 5, 0.4); yield 0.3; o.mood = 'ilo'; babble(410, 5, 0.4); P.saw = 0.01; n.mood = 'pelko'; for (let i = 0; i < 4; i++) { snd('narina', 0.4, 1.6); emit('muru', 272, ROPE.y + 6, 3, { c: '#ffe9a8' }); yield to(P, { saw: P.saw + 0.21 }, 0.24, ease.lin); } n.look = [0.9, 0.2]; const w = walk(n, 222, 130); yield par(w, to(P, { saw: 1.8 }, w.d, ease.lin)); P.saw = 0; P.cut = true; snd('jousi', 0.7, 0.7); snd('pop', 0.5); // he brought a saw
      yield 0.5; n.look = [0, 1]; n.mouth = 0.5; m.mood = 'pelko'; yield 0.4; snd('putoaminen', 0.5); P.netX = 214; yield par(to(m, { x: 110, y: ROPE.net - 40 }, 1.1, ease.lin), along(1.1, function* () { yield to(n, { x: 214, y: ROPE.net }, 0.36, ease.in); snd('jousi', 0.8); yield par(to(P, { dip: 60 }, 0.2, ease.out), to(n, { y: ROPE.net + 60 }, 0.2, ease.out)); o.mood = 'virne'; yield 0.12; yield par(to(P, { dip: 0 }, 0.1, ease.in), to(n, { y: ROPE.net }, 0.1, ease.in)); snd('boing', 0.7); yield to(n, { x: 290, y: ROPE.y - 30, rot: 1.2 }, 0.2, ease.lin); })); // and forgot the net
      snd('kolari', 0.6); G.shake = 0.4; emit('tahti', 306, ROPE.y - 50, 10); o.mood = 'pelko'; n.mood = 'ilo'; babble(520, 5, 0.6); yield par(to(o, { x: view.R + 120, y: ROPE.y - 150, rot: 9 }, 0.6, ease.lin), to(n, { x: view.R + 90, y: ROPE.y - 90, rot: 7 }, 0.7, ease.lin), to(m, { y: ROPE.net }, 0.4, ease.lin)); n.show = false; P.ape = null; snd('jousi', 0.5, 1.4); m.mood = 'ilo'; m.dir = 1; yield par(to(m, { x: view.R + 60, y: ROPE.y - 70 }, 0.8)); m.show = false; return true;
    },
  },
};
function* balance(P, n, m) { P.from = P.side || P.from; P.side = 0; /* a finger still down from before the fall does not push him off again */ rest(n); if (P.ape) { P.ape.mood = 'virne'; P.ape.dir = 1; } m.mood = 'virne'; P.a = P.v = 0; P.t = 0; P.dip = 0; Object.assign(n, { x: 180, y: ROPE.y, rot: 0, dir: 1, armL: 1.1, armR: 1.1 }); yield 0.1; }
