// The two small action scenes: 3, a chase over the kitchen table (tap to jump), and 5, snacks
// falling from the pantry shelf (drag to catch). Neither can be lost, and nothing moves before the
// first touch. Being hit plays a gag, and that is how those gags are found.
'use strict';

// ==== 3. The table: tap to jump over what the mouse leaves on the way
const RUN = { v: 190, g: 1400, jump: 520, need: 8, hero: 100, reach: 28, height: 24, early: 0.14 };
const THINGS = { muki: drawMug, voi: drawButter, haarukka: drawFork };
const table = {
  id: 'poyta', arcade: true,
  setup: () => ({ go: false, scroll: 0, v: 0, clears: 0, things: [], wait: 0.9, order: [], vy: 0, early: 0, edge: null, mug: false, gap: 190, done: false, napkin: false }),
  bg() {
    walls('#f2cf8a', '#e8f0ec', '#c79c4f');
    strokes(12, 60, view.L, view.T, view.R, FLOOR - 40, 6, 3, '#ecc272');
    const y = 36; box(196, y, 116, 120, 5, '#fff6e2', 4); box(206, y + 10, 96, 100, 2, '#a9d8ea', 3); curve(254, y + 10, 254, y + 60, 254, y + 110, 4); curve(206, y + 58, 254, y + 58, 302, y + 58, 4);
    shape([[188, y - 6], [230, y - 6], [212, y + 60], [188, y + 96]], '#d8483e', 3.5); shape([[320, y - 6], [278, y - 6], [296, y + 60], [320, y + 96]], '#d8483e', 3.5);
    if (view.T < -60) { const x = 90; curve(x, view.T, x, view.T + 40, x, 10, 3); shape([[x - 42, 44], [x - 18, 8], [x + 18, 8], [x + 42, 44]], '#46bdb4', 4); }
  },
  draw(P) {
    const y0 = FLOOR - 14, size = 44, off = P.scroll % (size * 2), right = P.edge === null ? view.R : Math.min(P.edge, view.R); // the checked cloth slides by
    g.save(); g.beginPath(); g.rect(view.L, y0 + 2, Math.max(0, right - view.L), view.B); g.clip(); g.fillStyle = '#e4807a';
    for (let r = 0; r * 34 + y0 < view.B; r++) for (let x = Math.floor(view.L / (size * 2)) * size * 2 - off + (r % 2) * size; x < view.R; x += size * 2) g.fillRect(x, y0 + 2 + r * 34, size, 34);
    g.restore();
    if (P.edge !== null && P.edge < view.R) { const w = view.R - P.edge + 2, low = view.B - 34; g.fillStyle = '#f2cf8a'; g.fillRect(P.edge, y0 - 3, w, view.B); g.fillStyle = '#b98a62'; g.fillRect(P.edge, low, w, 40); curve(P.edge, low, P.edge + w / 2, low, view.R, low, 4); /* the drop, the floor far below */ curve(P.edge, y0, P.edge, FLOOR + 60, P.edge, view.B, 4); }
    for (const t of P.things) at(t.x, FLOOR, THINGS[t.kind]);
  },
  over(P, n, m) {
    if (P.mug) at(n.x, n.y - 58, () => { drawMug(); }, 3.14, 1.7, -1.7 * -1);
    if (P.napkin) at(m.x + 14, m.y - 100, () => { shape([[-44, 0], [-30, -26], [0, -36], [30, -26], [44, 0], [22, -8], [0, 0], [-22, -8]], '#fff', 3); curve(-40, 0, -20, 24, -4, 44, 1.6); curve(40, 0, 20, 24, -4, 44, 1.6); });
    if (!P.go && !G.act) { drawArc(n); at(n.x + 20, FLOOR + 30 + Math.abs(Math.sin(G.t * 4)) * 12, drawFinger); }
  },
  *start(P, n, m) { n.x = view.L - 60; m.x = view.L + 20; m.dir = 1; m.hold = bun(0.9); m.arm = 0.8; yield par(walk(m, RUN.hero + P.gap, 260), walk(n, RUN.hero, 200)); m.dir = -1; m.mood = 'ilo'; yield* say(m, 0.6); m.dir = 1; m.mood = 'virne'; m.hold = bun(0.9); P.things.push({ x: RUN.hero + 150, kind: 'muki', next: true }); snd('puu', 0.3); },
  press(P, n) {
    if (G.act) return; // a tap during a gag does nothing
    if (!P.go) { P.go = true; P.things = []; }
    if (n.y >= FLOOR) this.jump(P, n); else P.early = RUN.early; // a tap just before landing still counts
  },
  jump(P, n) { P.vy = RUN.jump; n.y = FLOOR - 0.01; P.early = 0; n.sx = 0.86; n.sy = 1.16; snd('hyppy', 0.3, 1.1); emit('poly', n.x, FLOOR, 3, { v: 50 }); },
  tick(P, n, m, dt) {
    if (!P.go || P.done) return;
    P.v = P.v < RUN.v ? Math.min(RUN.v, P.v + dt * 500) : RUN.v;
    if (G.act) P.v = 40; // a gag is on: the world only creeps
    const dx = P.v * dt; P.scroll += dx; m.walk += dt * 20; m.dir = 1;
    const gap = 190 - P.clears * 13; P.gap += clamp(gap - P.gap, -60 * dt, 60 * dt); m.x = RUN.hero + P.gap; m.y = FLOOR;
    for (const t of P.things) t.x -= dx;
    if (G.act) return;
    n.walk += dt * 17; n.x = RUN.hero;
    if (n.y < FLOOR || P.vy > 0) {
      P.early -= dt; P.vy -= RUN.g * dt; n.y -= P.vy * dt; n.walk = 1; n.sx = lerp(n.sx, 1, dt * 6); n.sy = 2 - n.sx;
      if (n.y >= FLOOR) { n.y = FLOOR; P.vy = 0; n.sx = n.sy = 1; snd('askel', 0.25); if (P.early > 0) this.jump(P, n); }
    }
    P.wait -= dt;
    if (P.wait <= 0 && P.clears + P.things.filter(t => !t.past).length < RUN.need) {
      if (!P.order.length) P.order = Object.keys(THINGS).sort(() => Math.random() - 0.5);
      P.things.push({ x: Math.max(m.x + 20, RUN.hero + 175), kind: P.order.pop() }); snd('pop', 0.25); P.wait = rnd(1.35, 2.1);
    }
    for (const t of P.things) {
      if (t.past) continue;
      if (Math.abs(t.x - n.x) < RUN.reach && FLOOR - n.y < RUN.height) { t.past = true; t.gone = true; P.wait = 1.1; n.y = FLOOR; P.vy = 0; P.early = 0; n.sx = n.sy = 1; playGag(t.kind); break; }
      if (t.x < n.x - RUN.reach) { t.past = true; P.clears++; snd('valinta', 0.3, 1 + P.clears * 0.07); emit('tahti', n.x, n.y - 90, 2, { v: 50 }); }
    }
    P.things = P.things.filter(t => !t.gone && t.x > view.L - 60);
    if (P.clears >= RUN.need && n.y >= FLOOR) { P.done = true; playGag('reuna'); }
  },
  gag: {
    *muki(P, n) { P.mug = true; n.mood = 'pyorys'; snd('puu', 0.5); emit('tahti', n.x, 230, 5); n.armL = n.armR = 1.2; for (const x of [80, 122, 86, 100]) yield walk(n, x, 130); snd('narina', 0.3, 1.5); yield to(n, { sy: 1.3 }, 0.25); snd('pop', 0.6); P.mug = false; yield to(n, { sy: 1 }, 0.25, ease.back); n.dir = 1; },
    *voi(P, n) { snd('litsahdus', 0.5); n.mood = 'pelko'; n.mouth = 0.8; n.tint = '#ffe27a'; n.tintK = 0.6; babble(400, 5, 1); yield par(to(n, { rot: 12.566, x: 170 }, 0.9, ease.out), tw(0.9, k => { n.y = FLOOR - Math.sin(k * 3.14) * 18; }, ease.lin)); n.rot = 0; n.mouth = 0; n.mood = 'pyorys'; yield* land(n, 0.6); n.tongue = 14; snd('nams', 0.4); yield 0.35; n.tongue = 0; n.tint = null; yield walk(n, RUN.hero, 200); n.dir = 1; },
    *haarukka(P, n) { snd('jousi', 0.5); n.mood = 'pelko'; n.puff = 0.6; emit('tahti', n.x, 280, 4); yield par(to(n, { rot: -18.85 }, 1.2, ease.lin), hop(n, 230, 1.2)); n.rot = 0; snd('tomahdys', 0.5); G.shake = 0.2; yield* land(n, 0.7); n.mood = 'pyorys'; yield 0.4; },
    *reuna(P, n, m) {
      const run = (from, to_, d) => tw(d, k => { P.edge = lerp(from, to_, k); P.scroll += 3; n.walk += 0.25; }, ease.lin); P.things = [];
      const mx = m.x; yield par(run(view.R + 20, 236, (view.R - 216) / 210), walk(m, Math.max(mx, 214), 60));
      m.dir = 1; snd('suhahdus', 0.4); P.napkin = true; yield hop(m, 50, 0.5, 292, FLOOR - 20); yield par(to(m, { y: view.B + 130, x: 320 }, 2.2, ease.lin), walk(n, 290, 170)); // on past the edge, as one does
      n.look = [0.6, 0]; n.mood = 'tylsa'; yield 0.5; n.look = [0, 1]; yield 0.6; n.mood = 'pelko'; n.look = [0, 0]; n.armR = 1.3; yield 0.7; snd('putoaminen', 0.45); yield to(n, { y: view.B + 120, sy: 1.4, sx: 0.8 }, 0.6, ease.in); yield 0.3; snd('tomahdys', 0.5); G.shake = 0.3; yield 0.5; return true;
    },
  },
};
function drawArc(n) { ink(3, 'rgba(43,37,48,.45)'); g.setLineDash([3, 10]); g.beginPath(); g.arc(n.x + 78, FLOOR - 40, 74, 3.3, 6.12); g.stroke(); g.setLineDash([]); }

// ==== 5. The pantry: snacks rain down, and the hero only wanted the bun
const RAIN = { need: 10, speed: 560, shelf: 104 };
const pantry = {
  id: 'komero', arcade: true,
  setup: () => ({ go: false, tx: null, eaten: 0, items: [], wait: 0.5, mt: 180, bag: [], hole: 0, done: false, crack: 0 }),
  bg() {
    walls('#b9a3c9', '#8d6a8f', '#7d668f');
    strokes(44, 50, view.L, view.T, view.R, FLOOR - 20, 4, 3, '#c6b2d4');
    for (let y = RAIN.shelf - 190; y > view.T - 10; y -= 150) { box(view.L - 9, y, view.R - view.L + 18, 12, 2, '#8a5a3c', 3.5); for (let x = view.L + 34, i = 0; x < view.R; x += 66, i++) { const h = 44 + hash(i + y) * 34, c = ['#d8483e', '#46bdb4', '#ffd36b', '#7aa35a'][i % 4]; box(x - 20, y - h, 42, h, i % 2 ? 10 : 3, c, 3); box(x - 14, y - h * 0.7, 30, 16, 2, '#fff6e2', 2); } }
    box(view.L - 9, RAIN.shelf, view.R - view.L + 18, 13, 2, '#8a5a3c', 3.5);
    for (let y = FLOOR + 20; y < view.B; y += 34) curve(view.L, y, W / 2, y + 1, view.R, y, 2, '#745475');
  },
  draw(P, n) {
    if (P.crack && !P.hole) { ink(3); g.beginPath(); for (let i = 0; i < 6; i++) { const a = i * 1.05; g.moveTo(n.x + Math.cos(a) * 20, FLOOR + 3 + Math.sin(a) * 4); g.lineTo(n.x + Math.cos(a + 0.2) * 95 * P.crack, FLOOR + 5 + Math.sin(a) * 18 * P.crack); } g.stroke(); }
    if (P.hole) oval(n.x, FLOOR + 5, 96 * P.hole, 19 * P.hole, '#1d1822', 4);
  },
  over(P, n) {
    for (const t of P.items) at(t.x, t.y, { keksi: drawCookie, kaktus: drawCactus, saapas: drawBoot }[t.kind], t.kind === 'keksi' ? t.y / 40 : Math.sin(t.y / 25) * 0.25);
    if (!P.go && !G.act) at(180 + Math.sin(G.t * 2.4) * 70, FLOOR + 26, drawFinger);
  },
  *start(P, n, m) { n.x = 180; m.y = RAIN.shelf; m.x = view.R + 50; m.hold = bun(0.9); m.arm = 0.8; n.y = view.T - 70; n.mood = 'pelko'; yield to(n, { y: FLOOR }, 0.5, ease.in); snd('tomahdys', 0.4); yield* land(n, 0.6); yield walk(m, 230, 190); n.look = [0.4, -1]; n.mood = 'viha'; yield* say(n, 0.6); yield* say(m, 0.5, 'ilo'); m.mood = 'virne'; },
  press(P, n, x) { P.go = true; P.tx = x; }, drag(P, n, x) { if (P.go) P.tx = x; }, release(P) { P.tx = null; },
  tick(P, n, m, dt) {
    if (!P.go || P.done) return;
    // the mouse strolls on its shelf and drops what is at hand
    const d = P.mt - m.x; if (Math.abs(d) < 4) P.mt = rnd(40, 320); else { m.dir = Math.sign(d); m.x += Math.sign(d) * Math.min(Math.abs(d), 125 * dt); m.walk += dt * 13; }
    if (!G.act && P.tx !== null) { const x = clamp(P.tx, 20 + 26 * n.fat, 340 - 26 * n.fat), q = x - n.x, s = clamp(q, -RAIN.speed * dt, RAIN.speed * dt); n.x += s; if (Math.abs(q) > 3) { n.dir = Math.sign(q); n.walk += Math.abs(s) / 9; } else n.walk = 0; } else if (!G.act) n.walk = 0;
    if (!G.act) { n.look = [0.3, -0.9]; n.mouth = P.items.some(t => t.kind === 'keksi' && Math.abs(t.x - n.x) < 70 && t.y > 140) ? 0.8 : 0; P.wait -= dt; }
    if (P.wait <= 0) {
      if (!P.bag.length) P.bag = ['keksi', 'keksi', 'kaktus', 'keksi', 'keksi', 'saapas', 'keksi'].sort(() => Math.random() - 0.5);
      P.items.push({ kind: P.bag.pop(), x: clamp(m.x, 34, 326), y: RAIN.shelf + 14, v: 40 }); snd('pop', 0.2); P.wait = rnd(0.6, 0.95);
    }
    for (const t of P.items) {
      t.v = Math.min(t.v + 260 * dt, 190); t.y += t.v * dt;
      const top = FLOOR - 15 - R0 * 1.75 * n.fat;
      if (!G.act && t.y > top && t.y < FLOOR - 12 && Math.abs(t.x - n.x) < (t.kind === 'keksi' ? 20 : 4) + 24 * n.fat) {
        t.gone = true; n.mouth = 0;
        if (t.kind !== 'keksi') { playGag(t.kind); break; }
        P.eaten++; n.fat = 1 + P.eaten * 0.085; snd('rouske', 0.45, 1.1 - P.eaten * 0.03); emit('muru', t.x, t.y, 5, { c: '#b06a34', a: -1.5 }); n.sx = 1.12; n.sy = 0.9;
        if (P.eaten >= RAIN.need) { P.done = true; playGag('lattia'); break; }
      } else if (t.y >= FLOOR + 4) { t.gone = true; emit('muru', t.x, FLOOR, 5, { a: -1.5, c: { keksi: '#b06a34', kaktus: '#5fa052', saapas: '#3f7f5f' }[t.kind] }); snd('osuma', 0.15); }
    }
    P.items = P.items.filter(t => !t.gone);
    if (!G.act) { n.sx += (1 - n.sx) * Math.min(1, dt * 9); n.sy += (1 - n.sy) * Math.min(1, dt * 9); }
  },
  gag: {
    *kaktus(P, n) { // full of holes: off like a balloon
      const x = n.x; n.mood = 'pelko'; n.puff = 1; babble(420, 4, 1); snd('pop', 0.5); yield shiver(n, 3, 0.4); n.puff = 0; P.eaten = Math.max(0, P.eaten - 2); snd('pruut', 0.6); const f = n.fat, to_ = 1 + P.eaten * 0.085;
      const path = [[x, FLOOR], [60, 200], [300, 230], [90, 150], [270, 180], [x, FLOOR]];
      for (let i = 1; i < path.length; i++) { const [a, b] = path[i - 1], [c, d] = path[i]; yield tw(0.27, k => { n.x = lerp(a, c, k); n.y = lerp(b, d, k); n.rot += 0.35; n.fat = lerp(f, to_, (i - 1 + k) / 5); }, ease.lin); emit('poly', n.x, n.y - 40, 3); } n.rot = 0; snd('tomahdys', 0.4); yield* land(n, 0.5); n.mood = 'viha'; },
    *saapas(P, n) { snd('tomahdys', 0.6); G.shake = 0.25; n.mood = 'pyorys'; emit('tahti', n.x, 230, 6); yield to(n, { sy: 0.2, sx: 1.8 }, 0.07); yield 0.7; snd('boing', 0.45); yield to(n, { sy: 1, sx: 1 }, 0.4, ease.back); n.mood = 'viha'; },
    *lattia(P, n, m) {
      P.items = []; n.mood = 'ilo'; n.x = clamp(n.x, 90, 270); yield to(n, { sx: 1, sy: 1 }, 0.2); yield 0.4; snd('royhtays', 0.5); yield 0.5; n.mood = 'viha'; n.look = [0.3, -1]; yield* say(n, 0.6); m.mood = 'ilo';
      for (let i = 1; i < 4; i++) { yield hop(n, 12 + i * 6, 0.35); snd('narina', 0.35, 1.2 - i * 0.2); snd('tomahdys', 0.4); G.shake = 0.2; P.crack = i / 3; yield to(n, { sy: 0.85, sx: 1.12 }, 0.07); yield to(n, { sy: 1, sx: 1 }, 0.2); }
      n.mood = 'pelko'; n.look = [0, 1]; yield 0.8; P.hole = 1; n.sunk = 1; snd('puu', 0.6); snd('putoaminen', 0.4); emit('poly', n.x, FLOOR, 10, { v: 160 }); yield to(n, { y: FLOOR + 260 }, 0.6, ease.in); yield 0.4; snd('tomahdys', 0.4); G.shake = 0.3; yield* say(m, 0.8, 'ilo', 6); yield 0.4; n.fat = 1; return true;
    },
  },
};
