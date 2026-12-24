// Props, the pictures in the choice bubble, and the flying bits (dust, stars, drops, flames).
'use strict';

function drawSock() {
  shape([[-12, -24], [6, -24], [7, -2], [22, 6], [22, 17], [6, 19], [-11, 9]], '#e8e2d0', 3, false);
  g.fillStyle = '#d8483e'; g.fillRect(-10, -19, 15, 4); g.fillRect(-10, -10, 16, 4); g.fillStyle = '#7aa35a'; g.beginPath(); g.arc(12, 12, 4, 0, 7); g.fill();
}
function drawChili() { shape([[-16, -12], [-4, -15], [8, -4], [20, 14], [2, 10], [-14, 2]], '#df3a2c', 3, true); curve(-11, -11, -18, -16, -15, -24, 5, '#4f8a3c'); }
function drawSpoon() { curve(-14, 18, 0, 2, 8, -6, 8); curve(-14, 18, 0, 2, 8, -6, 4, '#c8ced8'); oval(13, -12, 8, 12, '#dfe4ec', 3, 0.7); }
function drawFeather() { shape([[-16, 18], [-12, -4], [8, -22], [20, -20], [14, 0], [-6, 12]], '#8fd0e8', 3, true); curve(-19, 22, -4, 2, 14, -15, 2.5); }
function drawPlug() { curve(-24, 8, -20, 0, -10, 0, 5); box(-12, -11, 20, 22, 6, '#fff6e2', 3); curve(8, -5, 14, -5, 20, -5, 4); curve(8, 5, 14, 5, 20, 5, 4); }
function drawFist() { box(-15, -13, 28, 26, 9, '#9d93b8', 3); for (const x of [-8, -1, 6]) curve(x, -12, x, -8, x, -3, 2.5); curve(-15, 4, -4, 0, 6, 4, 3); }
function drawHand() { for (const [x, y] of [[-12, -12], [-4, -19], [5, -19], [13, -12]]) { curve(x * 0.6, 4, x * 0.9, -4, x, y, 9); curve(x * 0.6, 4, x * 0.9, -4, x, y, 4.5, '#9d93b8'); } oval(0, 7, 12, 11, '#9d93b8', 3); g.fillStyle = '#9d93b8'; g.fillRect(-6, -4, 12, 8); }
function drawTongue() { shape([[-16, -14], [16, -14], [14, -2], [-14, -2]], '#5a2038', 3); shape([[-9, -8], [9, -8], [11, 12], [0, 22], [-11, 12]], '#e8788a', 3, true); curve(0, -6, 0, 2, 0, 8, 2); }
function drawHorn() { shape([[-20, -3], [2, -4], [18, -17], [18, 17], [2, 5], [-20, 4]], '#ffcf4d', 3); oval(-20, 0, 3, 6, '#d99b2b', 2.5); }
function drawCheese() { shape([[-20, 10], [-20, -4], [18, -14], [20, 10]], '#ffd23f', 3); for (const [x, y, r] of [[-8, 3, 4], [6, -3, 3.4], [11, 5, 2.6]]) oval(x, y, r, r, '#e0a92a', 0); }
function drawHeadIcon() { at(0, 6, () => { const n = newHero(0, 24); n.look = [0.7, 0]; drawHero(n); }, 0, 0.52); }
const PICS = {
  kasi: drawHand, hattu: () => at(0, 14, drawHat, 0, 0.95), sukka: drawSock, nyrkki: drawFist, sulka: drawFeather, pistoke: drawPlug,
  kieli: drawTongue, lusikka: drawSpoon, chili: drawChili, paa: drawHeadIcon, torvi: drawHorn, juusto: drawCheese,
};

// ---- Scene props
function drawTrap(p) { // a mouse trap with a temper; p.open 0-1 jaw, p.sick 0-1
  const c = p.sick ? mix('#c98f55', '#8fb04e', p.sick) : '#c98f55';
  box(-42, -13, 84, 13, 3, c, 3);
  at(-34, -13, () => { // the jaw
    ink(4, '#8b93a3'); g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -30); g.lineTo(8, -38); g.lineTo(60, -38); g.stroke();
    ink(1.5); g.beginPath(); for (let i = 0; i < 5; i++) { g.moveTo(16 + i * 9, -37); g.lineTo(20 + i * 9, -28); g.lineTo(24 + i * 9, -37); } g.fillStyle = '#fff'; g.fill(); g.stroke();
    for (const x of [18, 36]) {
      if (p.sick > 0.5) { curve(x - 5, -52, x, -48, x + 5, -44, 3); curve(x + 5, -52, x, -48, x - 5, -44, 3); continue; }
      oval(x, -47, 7, 7, '#fff', 2.5); oval(x - 2.5, -46, 2.5, 3, INK, 0); curve(x - 8, x < 20 ? -56 : -52, x, -53, x + 8, x < 20 ? -52 : -56, 4);
    }
  }, lerp(0.35, -0.55, p.open));
}
function drawSpider(y, top) {
  curve(0, top, 0, (top + y) / 2, 0, y - 12, 1.6, '#e8e2d0');
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) curve(s * 9, y, s * (22 + i), y - 16 + i * 7 + wob(i + s, 1.5), s * (24 + i * 1.5), y + 2 + i * 6, 2.6);
  oval(0, y, 14, 13, '#54465e', 3);
  for (const [x, r] of [[-5, 5], [5, 5.5]]) { oval(x, y - 1, r, r, '#fff', 2); oval(x, y, 1.8, 2, INK, 0); }
}
function drawButton() { oval(0, -13, 13, 13, '#e8686a', 3); oval(0, -13, 8.5, 8.5, null, 1.8); for (const [x, y] of [[-3, -16], [3, -16], [-3, -10], [3, -10]]) oval(x, y, 1.5, 1.5, INK, 0); }
function drawCord(p) { // from the wall socket to the vacuum
  box(12, 218, 30, 34, 6, '#fff6e2', 3);
  if (!p.off) { curve(30, 236, 34, 304, 100, 312, 4); curve(100, 312, 200, 322, 300, 296, 4); at(26, 236, () => box(-7, -8, 15, 16, 4, INK, 0)); } else { curve(60, 306, 120, 324, 300, 296, 4); at(52, 304, drawPlug, 2.8, 0.7); for (const x of [22, 32]) oval(x, 235, 2.5, 2.5, INK, 0); }
}
function drawVacuum(p) { // p.sag 0-1 out of breath, p.bulge 0-1 a lump on its way through the hose, p.eyes
  const by = 238 + p.sag * 14, shiver = p.on ? wob(2, 2) : 0;
  g.save(); g.translate(shiver, 0);
  for (const [w, c] of [[17, INK], [11, '#6b7487']]) { g.beginPath(); g.moveTo(208, 286); g.bezierCurveTo(196, 180 + p.sag * 80, 262, 170 + p.sag * 60, 268, by - 6); ink(w, c); g.stroke(); }
  if (p.bulge > 0 && p.bulge < 1) { const k = p.bulge, q = 1 - k, x = q * q * q * 208 + 3 * q * q * k * 196 + 3 * q * k * k * 262 + k * k * k * 268, y = q * q * q * 286 + 3 * q * q * k * 180 + 3 * q * k * k * 170 + k * k * k * (by - 6); oval(x, y, 17, 15, '#6b7487', 3); }
  shape([[178, FLOOR], [184, 282], [222, 280], [232, FLOOR]], '#4d566b', 3);
  oval(300, by + 22, 44, 34 - p.sag * 6 + (p.full || 0) * 8, '#e2574c', 3.5);
  oval(272, 293, 9, 9, '#3b4254', 3); oval(326, 293, 9, 9, '#3b4254', 3);
  box(284, by + 26, 34, 8, 4, '#a93a33', 2.5);
  for (const x of [288, 312]) {
    if (p.sag > 0.5) { curve(x - 6, by + 4, x, by + 9, x + 6, by + 14, 3); curve(x + 6, by + 4, x, by + 9, x - 6, by + 14, 3); } else if (p.eyes === 'kiinni') curve(x - 8, by + 12, x, by + 2, x + 8, by + 12, 3);
    else { oval(x, by + 8, 9, 9, '#fff', 3); oval(x - 4, by + 9, 3, 3.6, INK, 0); curve(x - 10, by + (x < 300 ? -5 : 1), x, by - 1, x + 10, by + (x < 300 ? 1 : -5), 4.5); }
  }
  g.restore();
}
function drawCat(p) { // a portrait that is not only a portrait
  g.save(); g.translate(120, 96); g.rotate(p.catTilt || 0);
  box(-44, -50, 88, 96, 4, '#b57a34', 3.5); box(-34, -40, 68, 76, 2, p.cat ? '#5d1f2c' : '#7fa5a0', 2.5);
  shape([[-24, 34], [-26, -8], [-22, -30], [-8, -16], [8, -16], [22, -30], [26, -8], [24, 34]], '#e59a4a', 3);
  for (const x of [-11, 11]) { if (p.cat) { oval(x, -2, 8, 9, '#ffe14d', 2.5); oval(x, -2, 1.8, 7, INK, 0); } else curve(x - 6, -2, x, 3, x + 6, -2, 3); }
  if (p.cat) { oval(0, 17, 12, 10, '#5a2038', 3); g.fillStyle = '#fff'; for (const x of [-7, 3]) { g.beginPath(); g.moveTo(x, 9); g.lineTo(x + 2, 17); g.lineTo(x + 5, 9); g.fill(); } } else { oval(0, 8, 3, 2, '#c4574c', 2); curve(-7, 13, 0, 17, 7, 13, 2.5); }
  g.restore();
}
function drawIce(p) { // the bun in its ice cube; p.melt 0-1
  const k = 1 - p.melt, w = 38, h = 78 * k;
  if (p.melt > 0) { g.fillStyle = 'rgba(120,190,226,.75)'; g.beginPath(); g.ellipse(0, 2, 60 * p.melt, 9 * p.melt, 0, 0, 7); g.fill(); }
  if (p.bun !== false) at(0, -17 - 21 * k, () => drawBun(1.05));
  if (k > 0.03) {
    box(-w, -h, w * 2, h, 12 * k, 'rgba(160,216,240,.55)', 3.5);
    curve(-26, -h + 12, -18, -h + 9, -8, -h + 10, 4, 'rgba(255,255,255,.9)'); if (h > 40) curve(-27, -h + 22, -28, -h + 30, -27, -h + 36, 4, 'rgba(255,255,255,.9)');
    if (p.crack) { g.beginPath(); g.moveTo(20, -h); g.lineTo(12, -h + 14); g.lineTo(22, -h + 24); ink(2, '#fff'); g.stroke(); }
  }
}
function drawJelly(sq) { at(0, 0, () => { oval(0, 2, 38, 7, '#f4f1ea', 3); shape([[-28, 0], [-24, -34], [-14, -44], [14, -44], [24, -34], [28, 0]], 'rgba(226,60,92,.86)', 3); curve(-15, -34, -18, -22, -19, -10, 4, 'rgba(255,255,255,.7)'); oval(0, -47, 6, 6, '#b81f3f', 3); }, 0, 1 + sq * 0.35, 1 - sq * 0.5); }
function drawChick(y) { at(0, y, () => { oval(0, -14, 13, 13, '#ffdc4d', 3); shape([[11, -17], [21, -13], [11, -10]], '#f08a2c', 2.5); oval(5, -18, 2.2, 2.6, INK, 0); curve(-5, -12, -14, -10 + wob(6, 3), -12, -4, 3); curve(-3, -27, -2, -33, 2, -34, 2.5); }); }
function drawEgg(p) { // p.open: the lid is off, p.chick: its height, null when it is out
  if (p.chick !== null && p.open) { g.save(); g.beginPath(); g.rect(-60, -200, 120, 184); g.clip(); drawChick(p.chick); g.restore(); }
  if (!p.open) { oval(0, -23, 18, 23, '#fff4e0', 3); return; }
  shape([[-18, -22], [-12, -28], [-6, -21], [0, -28], [6, -21], [12, -28], [18, -22], [15, -6], [0, 1], [-15, -6]], '#fff4e0', 3);
}
function drawHole(p) {
  shape([[250, FLOOR], [250, 246], [258, 222], [290, 208], [322, 222], [330, 246], [330, FLOOR]], '#1d1822', 4);
  if (p.eyes) for (const x of [282, 300]) { oval(x, 262, 7, 7, '#fff', 0); oval(x - 3, 263, 2.4, 2.8, INK, 0); g.fillStyle = '#1d1822'; g.fillRect(x - 8, 253, 16, 8); }
}
function drawPot() { curve(0, -20, 4, -36, -2, -48, 4, '#4f8a3c'); for (let i = 0; i < 6; i++) oval(-2 + Math.cos(i * 1.05) * 9, -52 + Math.sin(i * 1.05) * 9, 6, 6, '#f7a8c4', 2); oval(-2, -52, 5, 5, '#ffd23f', 2); shape([[-17, -22], [17, -22], [12, 0], [-12, 0]], '#cc6b3e', 3); box(-20, -28, 40, 9, 3, '#dd7d4d', 3); }
function drawAnt(p) { const w = p.antWalk || 0; at(p.antX, FLOOR + 14, () => { for (const x of [-7, 0, 7]) { const s = Math.sin(w + x) * 3; curve(x, -6, x + s, -2, x + s, 2, 2); } oval(-9, -8, 7, 5.5, '#7a2f22', 2); oval(0, -7, 4, 4, '#7a2f22', 2); oval(9, -10, 6, 5.5, '#7a2f22', 2); oval(11, -11, 1.6, 1.8, '#fff', 0); curve(11, -15, 15, -20, 18, -20, 1.8); if (p.antLoad) at(0, -21, () => drawCrumb()); }, 0, p.antDir || 1, 1); }
function drawCrumb() { shape([[-6, -4], [2, -7], [7, 0], [1, 6], [-6, 4]], '#d98e43', 2.5); }
function drawCar(x) { at(x, FLOOR, () => { box(-40, -30, 80, 22, 8, '#3f7fc4', 3); shape([[6, -30], [14, -48], [20, -48], [16, -30]], '#cfe6f5', 2.5); for (const q of [-23, 23]) { oval(q, -8, 9, 9, '#39313f', 3); oval(q, -8, 3, 3, '#fff', 0); } at(-44, -20, () => { curve(0, 0, -4, 0, -8, 0, 4); oval(-13, -6, 5, 5, '#ffd23f', 2.5); oval(-13, 6, 5, 5, '#ffd23f', 2.5); }, x / 14); }); }
function drawMug() { box(8, -30, 16, 18, 8, null, 5); box(-15, -36, 28, 36, 5, '#5aa6d6', 3); curve(-10, -24, -1, -18, 8, -24, 3, '#fff'); }
function drawButter() { box(-24, -5, 48, 5, 2, '#f4f1ea', 3); box(-17, -22, 34, 18, 4, '#ffe27a', 3); curve(-10, -16, -4, -17, 2, -16, 3, '#fff'); }
function drawFork() { curve(-26, -4, 0, -10, 12, -14, 7); curve(-26, -4, 0, -10, 12, -14, 3.4, '#dfe4ec'); for (const q of [-5, 0, 5]) curve(12, -14, 20, -18 + q, 27, -21 + q, 3.4); oval(-2, -3, 6, 4, '#c98f55', 2.5); }
function drawCookie() { shape([[0, -15], [5, -5], [15, -4], [7, 3], [10, 14], [0, 8], [-10, 14], [-7, 3], [-15, -4], [-5, -5]], '#b06a34', 3); for (const [x, y] of [[-6, -2], [0, -9], [6, -2], [0, 4]]) oval(x, y, 1.7, 1.7, '#fff', 0); }
function drawCactus() { box(-9, -24, 18, 34, 9, '#5fa052', 3); curve(9, -4, 18, -4, 17, -14, 6, '#5fa052'); shape([[-12, 8], [12, 8], [9, 20], [-9, 20]], '#cc6b3e', 3); ink(1.6); g.beginPath(); for (const [x, y] of [[-4, -16], [3, -10], [-3, -3], [4, 2]]) { g.moveTo(x - 3, y); g.lineTo(x + 3, y - 2); } g.stroke(); }
function drawBoot() { shape([[-13, -24], [7, -24], [8, -2], [22, 4], [23, 16], [-13, 16]], '#3f7f5f', 3); box(-15, -28, 24, 8, 3, '#59a37e', 3); box(-15, 13, 39, 6, 2, INK, 0); }
function drawFinger() { curve(0, 0, 4, 16, 8, 30, 17); curve(0, 0, 4, 16, 8, 30, 11, '#fff6e2'); }

// ---- Flying bits
const bits = [];
function emit(kind, x, y, n, o = {}) {
  for (let i = 0; i < n; i++) { const a = o.a !== undefined ? o.a + rnd(-0.35, 0.35) : rnd(0, 6.28), v = (o.v || 90) * rnd(0.4, 1.1); bits.push({ kind, x: x + rnd(-6, 6), y: y + rnd(-6, 6), vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0, d: (o.d || 0.7) * rnd(0.7, 1.2), r: rnd(0.7, 1.3) * (o.r || 1), c: o.c }); }
  if (bits.length > 160) bits.splice(0, bits.length - 160);
}
function stepBits(dt) {
  for (const b of bits) { b.t += dt; b.x += b.vx * dt; b.y += b.vy * dt; b.vy += ({ pisara: 420, tahti: 160, zeta: -20, muru: 420, karva: 40 }[b.kind] || 0) * dt; b.vx *= 1 - dt * 1.5; }
  for (let i = bits.length; i--;) if (bits[i].t >= bits[i].d) bits.splice(i, 1);
}
function drawBits() {
  for (const b of bits) {
    const k = b.t / b.d, r = b.r;
    g.globalAlpha = clamp((1 - k) * 2, 0, 1);
    if (b.kind === 'poly') oval(b.x, b.y, 7 * r * (0.6 + k), 6 * r * (0.6 + k), b.c || '#e6dfee', 2);
    else if (b.kind === 'tahti') { const p = []; for (let i = 0; i < 10; i++) { const a = i * 0.628 + k * 3, q = (i % 2 ? 3.5 : 8.5) * r; p.push([b.x + Math.cos(a) * q, b.y + Math.sin(a) * q]); } shape(p, '#ffd23f', 2); } else if (b.kind === 'pisara') oval(b.x, b.y, 3 * r, 4.5 * r, b.c || '#8fd0e8', 1.5);
    else if (b.kind === 'liekki') { oval(b.x, b.y, 13 * r * (0.5 + k), 11 * r * (0.5 + k), k < 0.4 ? '#ffd23f' : '#f2703a', 0); } else if (b.kind === 'muru') oval(b.x, b.y, 3 * r, 2.6 * r, b.c || '#d98e43', 1.5);
    else if (b.kind === 'karva') curve(b.x - 5, b.y, b.x, b.y - 4 * r, b.x + 5, b.y + 2, 3, '#9d93b8');
    else if (b.kind === 'zeta' || b.kind === 'nuotti') { ink(3); g.beginPath(); if (b.kind === 'zeta') { g.moveTo(b.x - 5 * r, b.y - 6 * r); g.lineTo(b.x + 5 * r, b.y - 6 * r); g.lineTo(b.x - 5 * r, b.y + 6 * r); g.lineTo(b.x + 5 * r, b.y + 6 * r); } else { g.moveTo(b.x + 4, b.y); g.lineTo(b.x + 4, b.y - 16); g.lineTo(b.x + 11, b.y - 12); } g.stroke(); if (b.kind === 'nuotti') oval(b.x, b.y, 4.5, 3.5, INK, 0); }
  }
  g.globalAlpha = 1;
}
