// The two castle action scenes: 32 the tower, 34 the dark hall. Like the ones before them: nothing
// starts until the first touch, nothing can be lost, and a miss plays its gag and goes on.
'use strict';

// ==== 32. The tower: drop the crates on top of each other, up to the window
const STACK = { need: 6, x: 200, floor: 382, tall: 34, hook: 62, swing: 100, speed: 1.45, faster: 0.1, near: 38, wider: 6, fall: 620 };
const pileTop = P => STACK.floor - 8 - P.pile.length * STACK.tall; // the floor, the pallet and the crates
const tower = {
  id: 'torni', arcade: true, pal: 310, floor: STACK.floor,
  setup: () => ({ go: false, a: 0, x: STACK.x, full: true, k: 0, fall: null, pile: [], missed: 0, wrong: 0, wait: 0, done: false, boo: null, plank: null }),
  bg() { g.fillStyle = STONE; g.fillRect(view.L, view.T, view.R - view.L, 352 - view.T); stones(Math.floor(view.L / 52) * 52, Math.floor(view.T / 30) * 30, view.R + 52, 330); g.fillStyle = '#a58f86'; g.fillRect(view.L, 350, view.R - view.L, view.B - 350); curve(view.L, 350, 180, 351, view.R, 350, 3, '#836f68'); strokes(61, 16, view.L, 362, view.R, view.B, 34, 3, '#836f68'); at(306, 104, () => { drawArch(27, 36, '#ffe9a8'); box(-33, 32, 66, 10, 3, STONE2, 3.5); }); box(STACK.x - 38, STACK.floor - 8, 76, 8, 2, '#8a5a3c', 3); },
  draw(P) {
    for (const x of [-50, 34, 410]) at(x, 150, () => drawTorch(1)); for (const c of P.pile) at(c.x, c.y, () => at(0, STACK.tall / 2, () => drawCrate(c.k)), c.rot);
    const x = P.x; for (const [w, c] of [[6, INK], [2.5, '#c99a63']]) curve(x, view.T - 9, x, 0, x, STACK.hook - 40, w, c); if (P.full) { for (const s of [-1, 1]) curve(x, STACK.hook - 32, x + s * 12, STACK.hook - 24, x + s * 22, STACK.hook - 14, 3); at(x, STACK.hook + 20, () => drawCrate(P.k)); } curve(x, STACK.hook - 40, x + 12, STACK.hook - 34, x, STACK.hook - 28, 7); curve(x, STACK.hook - 40, x + 12, STACK.hook - 34, x, STACK.hook - 28, 3, '#c8ced8');
    if (P.fall) at(P.fall.x, P.fall.y, () => at(0, STACK.tall / 2, () => drawCrate(P.fall.k)), P.fall.rot);
  },
  over(P, n) { if (P.boo) drawGhost(P.boo); if (P.plank) at(n.x, n.y + P.plank.y, () => { box(-34, -5, 68, 10, 2, '#c98f55', 3); box(-34, 5, 68, 9, 2, '#b9764a', 3); }, 0.12); for (let i = 0; i < STACK.need; i++) at(16 + 20 * (i % 3), Math.max(view.T, 0) + 26 + (i > 2 ? 20 : 0), () => (i < P.pile.length ? box(-8, -8, 16, 16, 2, '#ffd23f', 3) : box(-4, -4, 8, 8, 1, '#625d7c', 0))); if (!P.go && !G.act) at(STACK.x + 4, 200 + Math.abs(Math.sin(G.t * 4)) * 12, drawFinger); },
  *start(P, n, m) { n.x = view.L - 60; m.x = view.L - 130; m.dir = 1; n.y = m.y = STACK.floor; const o = P.boo = newGhost(200, 330, { dir: 1, load: 1.2 }); yield par(walk(n, 52, 200), walk(m, 310, 330)); m.dir = -1; o.mood = 'ilo'; babble(620, 5, 0.3); yield to(o, { x: 290, y: 190 }, 0.6); yield par(to(o, { x: 306, y: 132, sx: 0.4, sy: 0.4 }, 0.4, ease.in)); P.boo = null; n.look = [0.8, -1]; yield* say(n, 0.4, 'viha'); },
  press(P) { if (G.act) return; if (!P.go) { P.go = true; return; } if (!P.full || P.fall || P.wait > 0) return; P.full = false; P.fall = { x: P.x, y: STACK.hook + 3, v: 60, rot: 0, k: P.k }; snd('naksu', 0.5); snd('ketju', 0.3, 1.3); },
  tick(P, n, m, dt) {
    if (!G.act && P.go && !P.done) { P.a += dt * (STACK.speed + STACK.faster * P.pile.length); P.x = STACK.x + Math.sin(P.a) * STACK.swing; } for (const c of P.pile) if (c.x !== c.tx) c.x += clamp(c.tx - c.x, -90 * dt, 90 * dt); if (!P.go || P.done || G.act) return;
    n.x = 52; n.y = m.y = STACK.floor; m.x = 310; n.look = [0.8, -0.8]; n.mood = P.fall ? 'pelko' : 'ilo'; m.arm = P.fall ? 1 : 0.2; if (P.wait > 0 && (P.wait -= dt) <= 0) { P.full = true; P.k++; snd('ketju', 0.25); }
    const c = P.fall; if (!c) return; c.v += 900 * dt; c.y += Math.min(c.v, STACK.fall) * dt; const y = pileTop(P) - STACK.tall / 2; if (c.y < y) return;
    const under = P.pile.length ? P.pile[P.pile.length - 1].tx : STACK.x; if (Math.abs(c.x - under) > STACK.near + STACK.wider * Math.min(P.missed, 5)) { P.missed++; playGag(P.wrong++ % 2 ? 'kummitus' : 'laatikko'); return; }
    c.y = y; c.tx = clamp(clamp(c.x, under - 20, under + 20), STACK.x - 32, STACK.x + 32); c.rot = (hash(P.pile.length + 3) - 0.5) * 0.08; P.pile.push(c); P.fall = null; P.wait = 0.45; snd('puu', 0.6, 0.8 + P.pile.length * 0.08); G.shake = 0.1; emit('poly', c.x, y + 16, 5, { v: 110 }); if (P.pile.length === STACK.need) { P.done = true; playGag('ikkuna'); }
  },
  gag: {
    *laatikko(P, n, m) { // caught, in a way
      const c = P.fall; n.mood = 'pelko'; n.armL = n.armR = 1.3; const x = clamp(c.x, 66, 334); yield par(to(n, { x: x < STACK.x ? Math.min(x, 118) : Math.max(x, 282) }, 0.22), to(c, { x: x < STACK.x ? Math.min(x, 118) : Math.max(x, 282), y: STACK.floor - 110, rot: 0.3 }, 0.24, ease.in)); P.fall = null; snd('puu', 0.8); snd('kolari', 0.4); G.shake = 0.3; emit('muru', n.x, n.y - 90, 14, { c: '#c98f55', v: 190 }); emit('tahti', n.x, n.y - 90, 5); P.plank = { y: -92 }; n.mood = 'pyorys'; n.armL = n.armR = 0.2; n.sy = 0.6; n.sx = 1.2; yield to(n, { sx: 1, sy: 1 }, 0.3, ease.back); snd('pop', 0.4); yield to(P.plank, { y: -38 }, 0.2, ease.in); yield 0.5; m.mood = 'ilo'; babble(520, 5, 0.3); n.mood = 'tylsa'; yield 0.6; // a box to wear
      n.mood = 'viha'; yield shiver(n, 5, 0.35); P.plank = null; emit('muru', n.x, n.y - 40, 10, { c: '#b9764a', v: 170 }); snd('puu', 0.5, 1.4); yield* refill(P, n, m);
    },
    *kummitus(P, n, m) { // not every crate is empty
      const c = P.fall, x = c.x < STACK.x ? 124 : 276; yield par(to(c, { x, y: STACK.floor - 17, rot: 0 }, 0.3, ease.in)); snd('puu', 0.8); G.shake = 0.2; yield 0.3; yield walk(n, x < STACK.x ? 72 : 226, 260); n.dir = 1; n.look = [0.9, 0.5]; n.mood = 'ilo'; for (let i = 0; i < 2; i++) { snd('puu', 0.4, 1.5); yield shiver(c, 4, 0.25); yield 0.15; } P.fall = null; emit('muru', x, STACK.floor - 17, 12, { c: '#c98f55', v: 190 }); snd('pop', 0.7); const o = P.boo = newGhost(x + 8, STACK.floor, { sx: 0.3, sy: 0.3, mouth: 1, dir: -1, armL: 1.2, armR: 1.2 }); yield to(o, { sx: 0.8, sy: 0.8, y: STACK.floor - 24 }, 0.15, ease.back); babble(700, 7, 0.8); // boo
      n.mood = 'pelko'; n.mouth = 1; n.puff = 1.5; n.armL = n.armR = 1.4; snd('hyppy', 0.6); emit('karva', n.x, n.y - 50, 16, { v: 140 }); n.bald = 1; yield hop(n, 90, 0.6); n.mouth = 0; yield 0.4; o.mouth = 0; o.mood = 'ilo'; m.mood = 'ilo'; yield par(hop(o, 14, 0.4), hop(m, 20, 0.4)); snd('suhahdus', 0.4); yield to(o, { y: view.T - 60, x: 230 }, 0.6, ease.in); P.boo = null; n.mood = 'suru'; n.armL = n.armR = 0; yield 0.4; snd('pop', 0.6); emit('karva', n.x, n.y - 50, 10); n.bald = 0; yield* refill(P, n, m);
    },
    *ikkuna(P, n, m) {
      const top = pileTop(P), px = P.pile[STACK.need - 1].tx; n.mood = m.mood = 'ilo'; snd('onnistui', 0.3); emit('tahti', px, top - 20, 12, { v: 180 }); yield par(hop(n, 26, 0.35), hop(m, 26, 0.35)); yield walk(n, px - 58, 200); n.dir = 1; const climb = (o, d, x) => tw(d, k => { o.y = lerp(STACK.floor, top, k); o.x = x + Math.sin(k * 25) * 3; o.armL = 0.6 + Math.sin(k * 25); o.armR = 0.6 - Math.sin(k * 25); o.walk = k * 25; }, ease.lin); yield climb(n, 1.1, px - 58); n.walk = 0; snd('hyppy', 0.3); yield hop(n, 24, 0.3, px - 8, top); yield* land(n, 0.2); // up it goes
      const wobble = d => tw(d, k => { P.pile.forEach((c, i) => { c.x = c.tx + (k === 1 ? 0 : Math.sin(k * d * 9) * i * 1.6); }); }, ease.lin); snd('narina', 0.5); n.mood = 'pelko'; yield par(wobble(0.7), tw(0.7, k => { n.x = px - 8 + (k === 1 ? 0 : Math.sin(k * 6.3) * 9); }, ease.lin)); snd('hyppy', 0.3); yield hop(m, 70, 0.6, px + 24, top); m.dir = 1; n.dir = 1; yield 0.2; snd('hyppy', 0.5); yield par(hop(n, 40, 0.45, 306, 136), to(n, { sx: 0.6, sy: 0.6 }, 0.45)); yield par(hop(m, 40, 0.45, 306, 134), to(m, { sx: 0.6, sy: 0.6 }, 0.45)); yield par(to(n, { sx: 0.3, sy: 0.3, y: 120 }, 0.25), to(m, { sx: 0.3, sy: 0.3, y: 120 }, 0.3)); n.show = m.show = false;
      snd('narina', 0.6, 0.8); yield wobble(0.6); snd('kolari', 0.6); snd('puu', 0.7, 0.7); G.shake = 0.5; yield par(...P.pile.slice(1).map((c, i) => hop(c, 40 + i * 8, 0.5 + i * 0.07, STACK.x - 110 + i * 48, STACK.floor - 17)), ...P.pile.slice(1).map((c, i) => to(c, { rot: (i % 2 ? 1 : -1) * 6.283 }, 0.5 + i * 0.07, ease.lin))); emit('poly', STACK.x, STACK.floor, 12, { v: 160 }); yield 0.4; return true; // nobody else will come this way
    },
  },
};
function* refill(P, n, m) { rest(n); m.mood = 'virne'; yield par(walk(n, 52, 260), walk(m, 310, 260)); n.dir = 1; m.dir = -1; P.wait = 0.3; }

// ==== 34. The dark hall: whose eyes are those
const DARK = { need: 5, floor: 382, lift: 58, reach: 54, near: 34, look: 0.45, follow: 900 };
const NOOKS = [[60, 116], [180, 96], [300, 116], [60, 226], [180, 208], [300, 226]];
const darkHall = {
  id: 'pimea', arcade: true, pal: 250, floor: DARK.floor,
  setup: () => ({ go: false, hold: false, dark: 0, x: 180, y: 300, tx: 180, ty: 300, who: [null, null, null, null, null, null], seen: 0, at: -1, got: 0, missed: 0, gone: null, lost: 0, done: false, big: null, bones: null, crowd: null }),
  bg() { g.fillStyle = '#7a6f9a'; g.fillRect(view.L, view.T, view.R - view.L, 330 - view.T); stones(Math.floor(view.L / 52) * 52, Math.floor(view.T / 30) * 30, view.R + 52, 300, 8); g.fillStyle = '#8d6f76'; g.fillRect(view.L, 328, view.R - view.L, view.B - 328); curve(view.L, 328, 180, 329, view.R, 328, 3, '#5f4a58'); for (const [x, y] of NOOKS) at(x, y, () => { drawArch(36, 44, '#3a3357'); box(-42, 40, 84, 9, 3, STONE2, 3); }); },
  draw(P) { NOOKS.forEach(([x, y], i) => { const w = P.who[i]; if (w) at(x, y + 40, () => drawSomebody(w), 0, 1); }); if (P.gone) at(P.gone.x, P.gone.y, () => drawGhost(newGhost(0, 0, { mood: 'pelko', mouth: 0.6, armL: 1.2, armR: 1.2 })), 0, 0.62); if (P.bones) at(P.bones.x, P.bones.y, () => drawBones(P.bones)); if (P.crowd) for (const o of P.crowd) drawGhost(o); },
  over(P, n, m) {
    if (P.dark > 0) {
      g.fillStyle = `rgba(20,16,38,${0.95 * P.dark})`; g.beginPath(); g.rect(view.L - 20, view.T - 20, view.R - view.L + 40, view.B - view.T + 40); g.closePath(); g.moveTo(P.x + DARK.reach, P.y); g.arc(P.x, P.y, DARK.reach, 0, 7); g.fill('evenodd'); g.globalAlpha = 0.16 * P.dark; oval(P.x, P.y, DARK.reach, DARK.reach, '#ffd23f', 0); g.globalAlpha = P.dark;
      NOOKS.forEach(([x, y], i) => { const w = P.who[i]; if (!w || Math.hypot(P.x - x, P.y - y) < DARK.reach - 8) return; const j = w === 'haamu', q = j ? Math.sin(G.t * 9) * 3 : 0; if ((G.t + i * 0.7) % 2.6 < 0.12) return; for (const s of [-1, 1]) if (j) { oval(x + s * 10 + q, y, 8, 9, '#fff', 0); oval(x + s * 10 + q * 1.5, y + 1, 3.4, 4, INK, 0); } else { oval(x + s * 11, y, 7, 4.5, '#ffc83d', 0); oval(x + s * 11, y, 1.8, 4.4, INK, 0); } });
      g.globalAlpha = 1; if (P.big) { const b = P.big; for (const s of [-1, 1]) { oval(b.x + s * 40, b.y, 34 * b.k, 38 * b.k, '#ffc83d', 0); oval(b.x + s * 40, b.y + 8, 9 * b.k, 24 * b.k, INK, 0); } if (b.teeth) for (let i = 0; i < 7; i++) shape([[b.x - 63 + i * 18, b.y + 58], [b.x - 54 + i * 18, b.y + 78], [b.x - 45 + i * 18, b.y + 58]], '#fff', 0); } drawMouse(m); drawHero(n); if (P.bones) at(P.bones.x, P.bones.y, () => drawBones(P.bones)); at(P.x, P.y + DARK.lift, drawLantern);
    }
    for (let i = 0; i < DARK.need; i++) at(180 + (i - (DARK.need - 1) / 2) * 28, Math.max(view.T, 0) + 24, () => drawCandle(i < P.got)); if (!P.go && !G.act) at(180 + Math.sin(G.t * 2.4) * 50, 360, drawFinger);
  },
  *start(P, n, m) { n.x = view.L - 60; m.x = view.L - 130; m.dir = 1; n.y = m.y = DARK.floor; yield par(walk(n, 110, 200), walk(m, 250, 280)); m.dir = -1; snd('puu', 0.6, 0.6); G.shake = 0.2; n.mood = m.mood = 'pelko'; yield to(P, { dark: 1 }, 0.35); hide(P); snd('kaiku', 0.3); yield 0.5; n.look = [0.3, -1]; babble(620, 5, 0.4); yield* say(n, 0.4, 'pelko'); },
  press(P, n, x, y) { if (G.act) return; P.go = P.hold = true; P.tx = x; P.ty = y - DARK.lift; }, drag(P, n, x, y) { if (P.go) { P.hold = true; P.tx = x; P.ty = y - DARK.lift; } }, release(P) { P.hold = false; },
  tick(P, n, m, dt) {
    if (!P.go || P.done || G.act) return; n.x = 110; m.x = 250; n.y = m.y = DARK.floor; const dx = clamp(P.tx, 20, 340) - P.x, dy = clamp(P.ty, 60, 300) - P.y, d = Math.hypot(dx, dy), k = d ? Math.min(1, DARK.follow * dt / d) : 0; P.x += dx * k; P.y += dy * k; n.look = [clamp((P.x - n.x) / 90, -1, 1), -1]; n.mood = 'pelko'; n.armL = n.armR = 0.7; m.mood = 'pelko';
    if (P.gone) { P.gone.y -= 260 * dt; if ((P.lost -= dt) > 0) return; P.gone = null; if (P.got === DARK.need) { P.done = true; playGag('valo'); return; } hide(P); return; }
    const i = NOOKS.findIndex(([x, y], q) => P.who[q] && Math.hypot(P.x - x, P.y - y) < DARK.near); if (i !== P.at || !P.hold) { P.at = i; P.seen = 0; return; } if (i < 0 || (P.seen += dt) < DARK.look) return; const w = P.who[i]; P.seen = 0; P.at = -1;
    if (w !== 'haamu') { P.missed++; P.found = i; playGag(w); return; } P.who[i] = null; P.got++; P.gone = { x: NOOKS[i][0], y: NOOKS[i][1] + 40 }; P.lost = 0.7; snd('pop', 0.6); snd('valinta', 0.4, 1 + P.got * 0.1); babble(700, 5, 0.6); emit('tahti', ...NOOKS[i], 8); emit('tahti', 180 + (P.got - 1 - (DARK.need - 1) / 2) * 28, Math.max(view.T, 0) + 24, 4); n.mood = 'ilo'; m.mood = 'ilo';
  },
  gag: {
    *silmat(P, n, m) { // such big eyes on such a small thing
      const i = P.found; P.hold = false; yield par(to(P, { x: NOOKS[i][0], y: NOOKS[i][1] }, 0.2)); n.mood = 'ilo'; babble(230, 6, 0.4); m.mood = 'ilo'; babble(520, 4, 0.3); yield par(hop(n, 14, 0.3), hop(m, 16, 0.3)); yield par(hop(n, 14, 0.3), hop(m, 16, 0.3)); snd('kupla', 0.3, 1.8); yield 0.4; const b = P.big = { x: 180, y: 200, k: 0, teeth: false }; snd('syvyys', 0.6); yield to(b, { k: 1 }, 0.5, ease.back); n.look = [0.3, -1]; n.mood = m.mood = 'pelko'; yield 0.5; b.teeth = true; snd('karhu', 0.5, 0.6); G.shake = 0.4; n.puff = 1.3; n.mouth = 1; yield shiver(n, 4, 0.7); // and its mother
      b.teeth = false; yield to(b, { k: 0 }, 0.2); P.big = null; P.who[i] = null; n.mouth = n.puff = 0; yield* swoon(n); yield* relight(P, n, m);
    },
    *luuranko(P, n, m) { // ribs are a xylophone
      const i = P.found, s = P.bones = { x: NOOKS[i][0], y: NOOKS[i][1] + 40, jaw: 0, heap: 0, dance: false }; P.who[i] = null; P.hold = false; snd('puu', 0.4, 1.5); yield hop(s, 30, 0.5, 180, DARK.floor); n.dir = 1; yield par(to(P, { x: 180, y: DARK.floor - 50 }, 0.3)); for (let q = 0; q < 6; q++) { s.jaw = q % 2; snd('naksu', 0.4, 1.4); yield 0.09; } s.jaw = 0; yield 0.3; n.mood = 'ilo'; n.hold = drawBone; const tune = [262, 330, 392, 523, 392, 330, 262, 392, 523, 523]; s.dance = true; m.mood = 'ilo';
      for (let q = 0; q < tune.length; q++) { sing(tune[q], 0.16, 0.8); snd('puu', 0.25, tune[q] / 262); n.armR = q % 2 ? 0.7 : -0.1; emit('nuotti', 180, DARK.floor - 70, 1, { a: -1.5, v: 70, d: 0.8, c: '#ffe27a' }); yield par(hop(m, 12, 0.18), to(n, { rot: q % 2 ? 0.1 : -0.1 }, 0.18)); } n.rot = 0; s.dance = false; n.armR = 1.2; yield 0.15; n.armR = -0.2; snd('puu', 0.7); snd('kolari', 0.4); yield to(s, { heap: 1 }, 0.3, ease.in); emit('poly', 180, DARK.floor, 6); n.mood = 'pelko'; yield 0.7; n.hold = null; s.jaw = 1; snd('naksu', 0.5); yield 0.2; s.jaw = 0; n.mood = 'tylsa'; yield 0.3; snd('puu', 0.4, 1.4); yield hop(s, 30, 0.5, 180, view.B + 90); P.bones = null; yield* relight(P, n, m);
    },
    *valo(P, n, m) {
      P.hold = false; P.who.fill(null); n.mood = m.mood = 'ilo'; snd('onnistui', 0.3); yield 0.2; P.crowd = NOOKS.map(([x, y], i) => newGhost(x, y + 40, { sx: 0.62, sy: 0.62, dir: x > 180 ? -1 : 1, mood: 'virne', armL: 0, armR: 0 })).concat([newGhost(24, 330, { sx: 0.8, sy: 0.8, dir: 1 }), newGhost(336, 330, { sx: 0.8, sy: 0.8 })]); snd('nousu', 0.4); yield to(P, { dark: 0 }, 0.7); yield* say(n, 0.4, 'ilo'); yield 0.4; n.look = [-0.8, -0.8]; yield 0.4; n.look = [0.8, -0.8]; n.mood = 'pelko'; yield 0.5; n.mood = 'ilo'; n.armR = 1.2; for (let i = 0; i < 4; i++) { n.armR = i % 2 ? 0.8 : 1.3; yield 0.14; } babble(230, 3, 0.5); // hello
      yield 0.4; for (const o of P.crowd) { o.armL = o.armR = 1.2; o.mouth = 1; } snd('kaiku', 0.5); babble(700, 10, 0.6); G.shake = 0.4; n.mood = m.mood = 'pelko'; n.puff = 1.4; n.mouth = 1; snd('hyppy', 0.5); yield par(hop(n, 50, 0.4), hop(m, 60, 0.4)); snd('suhahdus', 0.5); const go = view.R + 90; yield par(walk(m, go, 330), walk(n, go, 300), ...P.crowd.map((o, i) => tw(1.5, k => { o.x += (lerp(o.x, go + 40, k) - o.x) * 0.12; o.y += (300 - (i % 4) * 34 - o.y) * 0.05 * k; o.dir = 1; }, ease.lin))); yield 0.2; return true; // wrong room
    },
  },
};
function hide(P) { // the ghost in one nook, the others' eyes in some of the rest
  const free = [0, 1, 2, 3, 4, 5].filter(i => Math.hypot(P.x - NOOKS[i][0], P.y - NOOKS[i][1]) > 80).sort(() => Math.random() - 0.5); P.who = [null, null, null, null, null, null]; ['haamu', 'silmat', 'luuranko', 'silmat'].slice(0, P.missed > 2 ? 2 : P.missed ? 3 : 4).forEach((w, i) => { P.who[free[i]] = w; }); P.at = -1; P.seen = 0;
}
function drawSomebody(w) { if (w === 'haamu') at(0, 0, () => drawGhost(newGhost(0, 0, { mood: 'pelko' })), 0, 0.62); else if (w === 'silmat') at(0, -12, () => drawBug(1)); else at(0, 0, () => drawBones({}), 0, 0.72); }
function* swoon(n) { n.mood = 'pyorys'; yield to(n, { rot: -1.5 }, 0.3, ease.in); snd('tomahdys', 0.5); emit('tahti', n.x, n.y - 40, 5); yield 0.7; yield to(n, { rot: 0 }, 0.3, ease.back); }
function* relight(P, n, m) { rest(n); m.mood = 'pelko'; yield par(walk(n, 110, 260), walk(m, 250, 260)); n.dir = 1; m.dir = -1; yield to(P, { x: 180, y: 290 }, 0.3); P.tx = 180; P.ty = 290; hide(P); }
