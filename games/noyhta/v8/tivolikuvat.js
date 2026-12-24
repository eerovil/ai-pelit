// The drawings of the funfair scenes (37-42): the monkey, and what stands at the gate, on the cup
// table, among the mirrors, on the tightrope, in the circus ring and at the Ferris wheel.
'use strict';
const APE = '#9a6240', APE2 = '#f3d0a2', CANVAS = '#d8483e', CREAM = '#fff3dc';
// The monkey, thief of the seventh chapter. x, y between its feet; load: the size of the bun on its head.
const newApe = (x, y, o) => ({ x, y, dir: -1, rot: 0, sx: 1, sy: 1, walk: 0, talk: 0, armL: 0.2, armR: 0.2, mouth: 0, mood: 'virne', hold: null, load: 0, show: true, ...o });
function drawApe(o) {
  if (!o.show) return;
  at(o.x, o.y, () => {
    const step = Math.sin(o.walk), limb = (x0, y0, cx, cy, x1, y1) => { curve(x0, y0, cx, cy, x1, y1, 12); curve(x0, y0, cx, cy, x1, y1, 6.5, APE); };
    const hand = (s, a) => { const hx = s * (15 + Math.cos(a) * 25), hy = -38 - Math.sin(a) * 27; limb(s * 13, -40, s * 24, -34 - Math.sin(a) * 8, hx, hy); oval(hx, hy, 5.5, 5.5, APE2, 2.5); return [hx, hy]; };
    limb(-12, -14, -46, -2, -40 + wob(3, 2), -36); for (const s of [-1, 1]) { const y = -Math.max(0, s * step) * 8; limb(s * 8, -16, s * 13, -9, s * 10 + s * step * 5, y - 4); oval(s * 10 + s * step * 5 + 4, y - 3, 8, 4.5, APE2, 2.5); }
    hand(-1, o.load ? 1.35 : o.armL); oval(0, -29, 18, 20, APE, 3.5); oval(3, -26, 11, 13, APE2, 0);
    for (const s of [-1, 1]) { oval(s * 21, -60, 8.5, 9.5, APE, 3); oval(s * 21, -60, 4, 5, APE2, 0); } oval(0, -61, 21, 19, APE, 3.5); for (const x of [-6, 9]) oval(x, -64, 9, 10, APE2, 0); oval(2, -53, 15, 9.5, APE2, 0);
    for (const x of [-5, 10]) { if (o.mood === 'ilo') curve(x - 5, -62, x, -71, x + 5, -62, 3); else if (o.mood === 'pyorys') { curve(x - 4, -69, x, -65, x + 4, -61, 2.8); curve(x + 4, -69, x, -65, x - 4, -61, 2.8); } else { oval(x, -65, 5.5, o.mood === 'pelko' ? 8 : 6.5, '#fff', 2.2); oval(x + 1.5, -64, 2.3, 2.8, INK, 0); } if (o.mood === 'viha' || o.mood === 'suru' || o.mood === 'virne') { const k = (x < 0) === (o.mood !== 'suru') ? 1 : -1; curve(x - 6, -75 - k * 2.5, x, -74, x + 6, -75 + k * 2.5, 3.2); } }
    const open = Math.max(o.mouth, o.talk ? Math.abs(Math.sin(o.talk * 24)) * 0.6 : 0); if (open > 0.05) oval(3, -50, 5 + open * 4, 1 + open * 8, '#5a2038', 2.5); else curve(-7, -52, 3, { suru: -58, viha: -57, pelko: -52, pyorys: -55 }[o.mood] || -44, 13, -53, 2.8);
    shape([[-10, -76], [-7, -93], [10, -93], [13, -76]], CANVAS, 3); curve(1, -93, 14, -96, 17, -85 + wob(1), 2.5); oval(17, -83, 3, 3.5, '#ffd23f', 2);
    if (o.load) at(1, -91 - o.load * 15, () => drawBun(o.load), 0.08); const [hx, hy] = hand(1, o.load ? 1.35 : o.armR); if (o.hold) at(hx + 3, hy - 6, o.hold);
  }, o.rot, o.sx * o.dir, o.sy);
}
function drawBunting(y, seed = 0) { curve(view.L, y, 180, y + 2, view.R, y, 2.5); for (let x = Math.floor(view.L / 26) * 26, i = 0; x < view.R; x += 26, i++) shape([[x, y], [x + 18, y], [x + 9, y + 18]], ['#d8483e', '#ffd23f', '#46bdb4', '#f29bb0'][(i + seed) % 4], 2); }
function drawTent(w, h, c = CANVAS) { // its foot in the middle at 0, 0
  for (let i = 0; i < 6; i++) { const a = lerp(-w, w, i / 6), b = lerp(-w, w, (i + 1) / 6); shape([[a, 0], [a * 1.08, -h * 0.55], [b * 1.08, -h * 0.55], [b, 0]], i % 2 ? CREAM : c, 0); shape([[a * 1.2, -h * 0.55], [0, -h], [b * 1.2, -h * 0.55]], i % 2 ? CREAM : c, 0); }
  shape([[-w, 0], [-w * 1.08, -h * 0.55], [w * 1.08, -h * 0.55], [w, 0]], null, 3); shape([[-w * 1.2, -h * 0.55], [0, -h], [w * 1.2, -h * 0.55]], null, 3.5); curve(0, -h, 0, -h - 8, 0, -h - 18, 3); shape([[0, -h - 18], [16, -h - 13], [0, -h - 8]], '#ffd23f', 2);
}
function fairground() {
  walls('#ffd3b0', '#d9b57f', '#a98352'); for (const [x, y] of [[-170, 40], [90, 34], [450, 60]]) for (const q of [-22, 0, 22]) oval(x + q, y - (q ? 0 : 8), 20, 13, '#fff1e0', 0);
  g.globalAlpha = 0.55; for (const x of [-190, 108, 450]) at(x, FLOOR - 12, () => drawTent(62, 150)); for (const x of [-70, 200, 560]) at(x, FLOOR - 12, () => drawTent(48, 110, '#46bdb4')); g.globalAlpha = 1; drawBunting(8); strokes(71, 18, view.L, FLOOR + 8, view.R, view.B, 26, 3, '#a98352');
}

// ---- 37, the gate
function drawStriker(p) { // p.puck 0-1 how high, p.bell: it hangs there, p.pad 0-1 pressed
  box(-9, -262, 18, 262, 4, CREAM, 3.5); for (let i = 0; i < 6; i++) box(-9, -250 + i * 40, 18, 18, 0, ['#d8483e', '#f08a2c', '#ffd23f', '#8fdc6a', '#46bdb4', '#5a8fd0'][i], 2); box(-16, -14, 58, 14, 4, '#8a5a3c', 3); box(12, -22 + (p.pad || 0) * 7, 30, 9, 4, '#ffd23f', 3); if (p.bell) at(0, -262, () => drawFairBell()); at(0, lerp(-24, -240, p.puck), () => box(-13, -7, 26, 14, 5, '#4a4458', 3));
}
function drawFairBell() { shape([[-19, 8], [-15, -12], [-6, -22], [6, -22], [15, -12], [19, 8]], '#ffcf4d', 3.5); oval(0, 10, 5, 5, '#d99b2b', 2.5); }
function drawMallet() { curve(0, 6, 0, -20, 0, -44, 9); curve(0, 6, 0, -20, 0, -44, 4.5, '#c98f55'); box(-23, -72, 46, 29, 6, '#b9764a', 3.5); for (const x of [-15, 11]) curve(x, -72, x + 1, -58, x, -44, 3, '#8a5a3c'); }
function drawCoin() { oval(0, 0, 13, 13, '#ffd23f', 3); oval(0, 0, 8, 8, null, 1.8); curve(0, -4, 1, 0, 0, 4, 3); }
function drawTicket() { shape([[-16, -9], [16, -9], [16, -3], [13, 0], [16, 3], [16, 9], [-16, 9], [-16, 3], [-13, 0], [-16, -3]], '#f29bb0', 2.8); at(-1, 0, () => drawBun(0.28)); }
function drawTicketBox(p) { // it sells tickets: p.mouth 0-1, p.mood, p.tongue
  box(-24, -92, 48, 92, 7, '#46bdb4', 3.5); shape([[-30, -92], [0, -112], [30, -92]], CANVAS, 3.5); for (const x of [-9, 9]) { if (p.mood === 'pyorys') { curve(x - 5, -78, x, -73, x + 5, -68, 3); curve(x + 5, -78, x, -73, x - 5, -68, 3); } else { oval(x, -73, 7, 7.5, '#fff', 2.5); oval(x - 2, -72, 2.6, 3, INK, 0); curve(x - 7, -83 + (x < 0 ? 0 : 0), x, -80, x + 7, -83, 3); } }
  box(-14, -54, 28, 6 + (p.mouth || 0) * 18, 3, '#1f3f4a', 3); if (p.tongue) shape([[-8, -50], [8, -50], [6, -26], [-6, -26]], '#e8788a', 2.5, true); box(-15, -20, 30, 9, 3, '#1f726d', 2.5);
}
function drawArchway() { for (const s of [-1, 1]) box(s * 42 - 8, -170, 16, 170, 4, CREAM, 3.5); shape([[-56, -160], [-44, -196], [0, -214], [44, -196], [56, -160]], CANVAS, 4); at(0, -184, () => drawBun(0.85)); for (let i = 0; i < 7; i++) oval(-45 + i * 15, -166, 4, 4, (boil + i) % 2 ? '#ffd23f' : '#fff', 2); }
function drawTurnstile(k) { box(-7, -56, 14, 56, 3, '#7f8a9a', 3.5); for (let i = 0; i < 3; i++) { const a = k * 6.283 + i * 2.094, x = Math.cos(a) * 38; curve(0, -48, x / 2, -47, x, -46 + Math.sin(a) * 5, 9); curve(0, -48, x / 2, -47, x, -46 + Math.sin(a) * 5, 4.5, '#ffd23f'); } oval(0, -52, 10, 6, '#aab4c2', 3); }
const AIR = [[-34, -70, '#d8483e'], [34, -66, '#46bdb4'], [-17, -98, '#ffd23f'], [20, -100, '#f29bb0'], [0, -66, '#8fdc6a']];
function drawBalloons(n) { AIR.forEach(([x, y, c], i) => { if (i < n) curve(0, 0, x * 0.3, y * 0.5, x, y + 20, 1.8); }); AIR.forEach(([x, y, c], i) => { if (i >= n) return; oval(x + wob(i, 1), y, 18, 21, c, 3); oval(x - 6, y - 7, 4, 6, 'rgba(255,255,255,.7)', 0); }); oval(0, 0, 4, 4, INK, 0); }
function drawFloss(p) { // the candy floss machine: p.k 0-1 how big the cloud in it is
  if (p.k > 0.02) for (let i = 0; i < 7; i++) oval((i - 3) * 11 * p.k + wob(i, 1.5), -40 - (i % 2) * 14 * p.k, 16 * p.k, 14 * p.k, i % 2 ? '#ffb3cf' : '#f99abf', 0); shape([[-42, -40], [42, -40], [32, -14], [-32, -14]], '#c8ced8', 3.5); box(-26, -14, 52, 18, 4, '#f29bb0', 3.5); oval(0, -40, 42, 6, p.k > 0.02 ? null : '#aab4c2', 3);
}

// ---- 38, the cups
function drawCup(s = 1, feet = null) { at(0, 0, () => { if (feet !== null) for (const q of [-1, 1]) oval(q * 11 + Math.sin(feet) * q * 4, -Math.max(0, q * Math.sin(feet)) * 6, 9, 5, APE2, 2.5); shape([[-29, -3], [-20, -62], [20, -62], [29, -3]], CANVAS, 3.5); shape([[-27, -16], [-25.5, -26], [25.5, -26], [27, -16]], '#ffd23f', 2.5); curve(-29, -3, 0, 3, 29, -3, 3.5); curve(-20, -62, 0, -57, 20, -62, 3); curve(-13, -53, -15, -44, -17, -34, 4, 'rgba(255,255,255,.6)'); }, 0, s); }
function drawPie() { oval(0, 5, 24, 8, '#d98e43', 3); for (const [x, y, r] of [[-12, -3, 11], [11, -3, 11], [0, -9, 13]]) oval(x, y, r, r * 0.9, '#fffaf0', 2.5); oval(0, -21, 5, 5, '#d8483e', 2.5); }

// ---- 39, the mirrors
function drawFrame(w, h, c = '#ffcf4d') { box(-w / 2 - 7, -h - 7, w + 14, h + 14, 9, c, 3.5); box(-w / 2, -h, w, h, 5, '#cfe9f2', 3); g.globalAlpha = 0.6; for (const q of [0.2, 0.42]) curve(-w / 2 + 6, -h * (1 - q) + 14, 0, -h * (1 - q) - 4, w / 2 - 8, -h * (1 - q) - 22, 5, '#fff'); g.globalAlpha = 1; }
function drawReflection(x, w, h, o, sx, sy) { // the hero o as the glass at x shows it
  if (!o || !o.show) return; g.save(); g.beginPath(); g.rect(x - w / 2 + 2, FLOOR - 22 - h + 2, w - 4, h - 4); g.clip(); g.globalAlpha = 0.85; at(x + (x - o.x) * 0.4, FLOOR - 26, () => drawHero({ ...o, x: 0, y: 0, dir: o.dir, sx: o.sx * sx, sy: o.sy * sy }), 0, 0.72); g.restore();
}
function drawCurtain(k) { // k 0 hangs - 1 fallen down
  if (k >= 1) return; at(0, k * 90, () => { shape([[-36, -112], [36, -112], [34, -40], [37, 6], [-37, 6], [-34, -40]], '#7d4fa0', 3.5); for (const x of [-20, -4, 13]) curve(x, -108, x + 4, -50, x, 2, 2.5, '#5a3677'); });
}
function drawKey() { for (const [w, c] of [[15, INK], [9, '#ffcf4d']]) { curve(-8, 0, 16, 0, 40, 0, w, c); curve(28, 2, 28, 8, 28, 13, w, c); curve(39, 2, 39, 8, 39, 11, w, c); g.beginPath(); g.arc(-20, 0, 13, 0, 7); ink(w, c); g.stroke(); } }
function drawHandMirror() { curve(0, 16, 0, 30, 0, 46, 13); curve(0, 16, 0, 30, 0, 46, 7, '#f29bb0'); oval(0, -4, 25, 25, '#f29bb0', 3.5); oval(0, -4, 18, 18, '#cfe9f2', 3); curve(-9, -4, -5, -12, 3, -14, 4, '#fff'); }
function drawDoorSet(p) { // three doors, one inside the other: p.a, p.b, p.c 0-1 open; p.eye: somebody peeks from the smallest
  const leaf = (w, h, k, c, inner) => { box(-w / 2, -h, w, h, 4, '#2f2540', 3.5); if (k > 0.05) inner(); at(-w / 2, 0, () => { box(0, -h, w, h, 4, c, 3.5); if (k < 0.5) { oval(w - w * 0.17, -h * 0.47, w * 0.06 + 1.5, w * 0.06 + 1.5, '#ffcf4d', 2.5); oval(w - w * 0.17, -h * 0.36, w * 0.035 + 1, w * 0.05 + 1, INK, 0); } }, 0, 1 - k * 0.86, 1); };
  leaf(74, 126, p.a, '#46bdb4', () => leaf(46, 78, p.b, '#f29bb0', () => leaf(24, 40, p.c, '#ffd23f', () => { if (p.eye) { oval(0, -20, 9, 11, APE2, 2.5); oval(0, -21, 6, 7, '#fff', 2); oval(0, -21, 2.5, 3.5, INK, 0); } })));
}

// ---- 40, the tightrope
function drawElephant(o) { // o.x, o.y the middle of its head, o.tx, o.ty the tip of its trunk
  at(o.x, o.y, () => { for (const s of [-1, 1]) { oval(s * 58, -4, 34, 40, '#a9b0c4', 3.5, s * 0.2); oval(s * 58, 0, 20, 26, '#e8b8c4', 0, s * 0.2); } oval(0, 0, 44, 42, '#a9b0c4', 3.5); for (const s of [-1, 1]) { oval(s * 20, -10, 7, 8, '#fff', 2.5); oval(s * 20, -12, 2.8, 3.4, INK, 0); } shape([[-22, -40], [0, -72], [22, -40]], '#ffd23f', 3); });
  for (const [w, c] of [[30, INK], [23, '#a9b0c4']]) { g.beginPath(); g.moveTo(o.x, o.y + 12); g.bezierCurveTo(o.x - 70, o.y + 10, o.tx - 60, o.ty + 40, o.tx, o.ty); ink(w, c); g.stroke(); }
}
function drawNet(x, dip) { const y = 348; g.beginPath(); for (const s of [-1, 1]) for (let i = 0; i < 9; i++) { const a = x + s * i * 14; g.moveTo(a, y + dip * Math.max(0, 1 - i / 9)); g.lineTo(x + s * (i + 1) * 14, y + dip * Math.max(0, 1 - (i + 1) / 9)); } ink(7); g.stroke(); ink(3, CREAM); g.stroke(); for (const s of [-1, 1]) { curve(x + s * 126, y, x + s * 128, y + 30, x + s * 130, y + 60, 8); curve(x + s * 126, y, x + s * 128, y + 30, x + s * 130, y + 60, 4, '#c98f55'); } }

// ---- 41, the circus ring
function drawPodium(c) { shape([[-30, 0], [-24, -34], [24, -34], [30, 0]], c, 3.5); for (const x of [-14, 0, 14]) oval(x, -16, 4, 4, '#ffd23f', 2); oval(0, -34, 25, 6, CREAM, 3); }
function drawSeal(p) { // looks right; its nose is at 22, -72 plus p.nod; p.clap 0-1, p.mood
  shape([[-34, 2], [-44, -10], [-24, -8], [-20, -30], [-8, -56], [6, -74], [20, -70], [19, -56], [15, -34], [18, 0]], '#6f7f9c', 3.5, true); oval(6, -22, 9, 16, '#a9b6cc', 0); const a = (p.clap || 0) * 0.9; for (const s of [0, 1]) at(4 + s * 8, -30, () => shape([[-4, 0], [6, 0], [16, 24], [4, 20]], '#5b6a86', 3, true), s ? -a - 0.1 : 0.7 - a);
  at(0, -(p.nod || 0), () => { oval(21, -67, 5, 4, INK, 0); if (p.mood === 'ilo') curve(6, -66, 10, -73, 14, -66, 3); else { oval(10, -67, 4, 5, '#fff', 2); oval(11, -67, 1.8, 2.3, INK, 0); } for (const y of [-62, -58]) curve(18, y, 26, y, 33, y + 2, 1.6); });
}
function drawIronBall() { oval(0, 0, 17, 17, '#3f3a4d', 3); oval(-6, -6, 4, 5, '#8d87a3', 0); }
function drawLion(p) { // sits, looks left; p.mouth 0-1, p.mood
  curve(38, -8, 66, -8, 62, -36 + wob(1, 3), 9); curve(38, -8, 66, -8, 62, -36 + wob(1, 3), 4.5, '#e8b04a'); oval(62, -40, 7, 9, '#a8602c', 3); oval(18, -24, 30, 27, '#e8b04a', 3.5); for (const x of [-4, 26]) oval(x, -3, 12, 6, '#e8b04a', 3);
  at(-8, -52, () => { const q = []; for (let i = 0; i < 14; i++) q.push([Math.cos(i * 0.449) * (i % 2 ? 31 : 38), Math.sin(i * 0.449) * (i % 2 ? 31 : 38)]); shape(q, '#a8602c', 3.5, true); oval(0, 0, 23, 22, '#f0c25e', 3); for (const x of [-9, 8]) { if (p.mood === 'ilo') curve(x - 5, -4, x, -12, x + 5, -4, 3); else { oval(x, -7, 5, p.mood === 'uni' ? 1 : 6, '#fff', 2.2); if (p.mood !== 'uni') oval(x - 1.5, -6, 2, 2.6, INK, 0); } } if (p.mouth > 0.05) { oval(-3, 9, 9 + p.mouth * 7, 2 + p.mouth * 13, '#5a2038', 3); for (const x of [-9, 1]) shape([[x, 5 - p.mouth * 8], [x + 6, 5 - p.mouth * 8], [x + 3, 12 - p.mouth * 8]], '#fff', 1.5); } else curve(-12, 8, -3, 14, 6, 8, 3); oval(-3, 1 - p.mouth * 7, 5, 3.5, INK, 0); });
}
function drawCannon(p) { // its hinge at 0, 0; p.rot the barrel, p.fat 0-1 swollen, p.eyes, p.fuse 0-1 how much is left, p.lit
  at(0, 0, () => { const f = (p.fat || 0) * 12; shape([[-34, -22 - f * 0.4], [30, -21 - f], [74, -17], [74, 17], [30, 21 + f], [-34, 22 + f * 0.4], [-44, 0]], '#4d5a86', 3.5, false); box(68, -23, 12, 46, 4, '#ffd23f', 3.5); if (p.eyes) for (const x of [22, 44]) { oval(x, -4, 7.5, p.eyes === 'kiinni' ? 1.5 : 8, '#fff', 2.5); if (p.eyes !== 'kiinni') oval(x + 2, -3, 2.8, 3.4, INK, 0); } const q = p.fuse === undefined ? 1 : p.fuse; if (q > 0.02) { curve(-38, -14, -46, -32 * q, -34 - 14 * q, -14 - 28 * q, 4, '#c99a63'); if (p.lit) at(-34 - 14 * q, -14 - 28 * q, () => { oval(0, 0, 7 + wob(1, 2), 7 + wob(2, 2), '#f2703a', 0); oval(0, 0, 3.5, 3.5, '#ffd23f', 0); }); } }, p.rot);
  oval(-6, 8, 25, 25, '#d8483e', 3.5); for (let i = 0; i < 4; i++) { const a = i * 0.785; curve(-6 - Math.cos(a) * 22, 8 - Math.sin(a) * 22, -6, 8, -6 + Math.cos(a) * 22, 8 + Math.sin(a) * 22, 4, '#ffd23f'); } oval(-6, 8, 6, 6, CREAM, 3);
}
function drawHoop(lit = 1) { for (const [w, c] of [[11, INK], [5, '#f08a2c']]) { g.beginPath(); g.ellipse(0, 0, 25, 34, 0, 0, 7); ink(w, c); g.stroke(); } if (lit) for (let i = 0; i < 11; i++) { const a = i * 0.571, x = Math.cos(a) * 27, y = Math.sin(a) * 36, h = 13 + wob(i, 5); shape([[x - 6, y + 3], [x + wob(i + 9, 3), y - h], [x + 6, y + 3]], i % 2 ? '#f2703a' : '#ffd23f', 0); } }

// ---- 42, the Ferris wheel
const WHEEL = { x: 214, y: 124, r: 84 };
const cabin = (a, i) => [WHEEL.x + Math.sin(a + i * 1.0472) * WHEEL.r, WHEEL.y - Math.cos(a + i * 1.0472) * WHEEL.r]; // where the i:th one hangs; 0 is on top when a is 0
function drawWheel(a, who) { // who(i) draws what sits in the i:th cabin
  const { x, y, r } = WHEEL; for (const s of [-1, 1]) { curve(x, y, x + s * 34, 200, x + s * 58, FLOOR - 8, 13); curve(x, y, x + s * 34, 200, x + s * 58, FLOOR - 8, 7, '#8d87a3'); } for (const [w, c] of [[9, INK], [4, '#ffd23f']]) { g.beginPath(); g.arc(x, y, r, 0, 7); ink(w, c); g.stroke(); } for (let i = 0; i < 6; i++) { const [cx, cy] = cabin(a, i); curve(x, y, (x + cx) / 2, (y + cy) / 2, cx, cy, 4, '#c8ced8'); oval(cx, cy, 5, 5, (boil + i) % 2 ? '#ffd23f' : '#fff', 2.5); } oval(x, y, 12, 12, CANVAS, 3.5);
  for (let i = 0; i < 6; i++) { const [cx, cy] = cabin(a, i); if (who) at(cx, cy + 40, () => who(i)); curve(cx, cy, cx - 13, cy + 10, cx - 21, cy + 24, 3); curve(cx, cy, cx + 13, cy + 10, cx + 21, cy + 24, 3); shape([[cx - 24, cy + 24], [cx + 24, cy + 24], [cx + 17, cy + 46], [cx - 17, cy + 46]], ['#d8483e', '#46bdb4', '#f29bb0'][i % 3], 3.5); }
}
function drawOrgan(k) { // the barrel organ; k turns its crank
  box(-30, -66, 56, 46, 5, '#a8323a', 3.5); for (let i = 0; i < 5; i++) box(-24 + i * 9.5, -60 + Math.abs(i - 2) * 4, 6.5, 22, 2, '#ffcf4d', 2); for (const x of [-16, 12]) oval(x, -10, 11, 11, '#8a5a3c', 3.5); const a = k * 6.283; curve(26, -42, 34, -42, 36, -42, 6); curve(36, -42, 36 + Math.cos(a) * 7, -42 + Math.sin(a) * 7, 36 + Math.cos(a) * 14, -42 + Math.sin(a) * 14, 5); oval(36 + Math.cos(a) * 14, -42 + Math.sin(a) * 14, 5, 5, CANVAS, 2.5);
}
function drawBananas(n = 3) { for (let i = 0; i < n; i++) at(0, 0, () => { shape([[-4, -16], [2, -17], [7, -2], [22, 8], [16, 13], [0, 8], [-7, -4]], '#ffe14d', 3, true); }, (i - (n - 1) / 2) * 0.55 + 0.2); oval(0, -16, 4.5, 4, '#8a5a3c', 2.5); }
function drawPeel() { for (const s of [-1, 0, 1]) curve(0, -12, s * 10, -10, s * 17, 0, 9); for (const s of [-1, 0, 1]) curve(0, -12, s * 10, -10, s * 17, 0, 4.5, '#ffe14d'); }
function drawFirework(lit, q = 1) { curve(0, 0, 0, 20, 0, 44, 4, '#c99a63'); box(-11, -26, 22, 42, 3, '#5a8fd0', 3.5); shape([[-15, -26], [0, -50], [15, -26]], CANVAS, 3.5); for (const y of [-16, -4]) curve(-10, y + 4, 0, y, 10, y - 4, 4, '#ffd23f'); if (q > 0.02) { curve(0, 16, 8, 16 + 6 * q, 6 + 6 * q, 17 + 13 * q, 3); if (lit) oval(6 + 6 * q, 17 + 13 * q, 6 + wob(1, 2), 6 + wob(2, 2), '#f2703a', 0); } }
function drawLolly(lick = 0) { curve(0, 26, 0, 50, 0, 78, 9); curve(0, 26, 0, 50, 0, 78, 4.5, CREAM); oval(0, 0, 30 - lick * 3, 30 - lick * 2, '#f29bb0', 3.5); for (let i = 0; i < 6; i++) { const a = i * 1.047; curve(0, 0, Math.cos(a + 0.7) * 14, Math.sin(a + 0.7) * 14, Math.cos(a) * 26, Math.sin(a) * 26, 5, i % 2 ? '#fff' : '#d8483e'); } }
function drawSparks(x, y, k, s = 1, seed = 0) { // a bun of fire in the sky, k 0-1 its life
  if (k <= 0 || k >= 1) return; const q = 1 - (1 - k) * (1 - k); g.globalAlpha = clamp((1 - k) * 2.2, 0, 1); for (let i = 0; i < 26; i++) { const a = i / 26 * 6.283; oval(x + Math.cos(a) * 52 * s * q, y + Math.sin(a) * 40 * s * q + k * k * 14, 4 * s, 4 * s, ['#ffd23f', '#f29bb0', '#8fdc6a', '#8fd0e8'][(i + seed) % 4], 0); } for (let i = 0; i < 20; i++) { const a = i * 0.55, r = i / 20; oval(x + Math.cos(a) * 38 * s * q * r, y + Math.sin(a) * 28 * s * q * r + k * k * 14, 3.4 * s, 3.4 * s, '#fff6e2', 0); } g.globalAlpha = 1;
}
