// The drawings of the space scenes (25-30): the small alien and its choir, the home-made rocket, and
// what stands on the launch pad, on the moon, in the laboratory and on the bridge.
'use strict';
// The alien, thief of the fifth chapter. x, y is where its feet stand; arms: 0 straight out, up from
// there; eyes: 1, 2 or 3; lit 0-1 while it sings.
const newAlien = (x, y, o) => ({ x, y, dir: -1, rot: 0, sx: 1, sy: 1, walk: 0, armL: -0.7, armR: -0.7, mouth: 0, mood: 'virne', hold: null, c: '#8fdc6a', eyes: 2, lit: 0, tears: false, show: true, ...o });
function alienEye(x, y, r, o) {
  if (o.mood === 'ilo') { curve(x - r, y + 3, x, y - r * 1.3, x + r, y + 3, 3); return; }
  oval(x, y, r, r * (o.mood === 'pelko' ? 1.25 : 1.05), '#fff', 2.5); oval(x + (o.mood === 'pelko' ? 0 : 1.5), y + 1, r * (o.mood === 'pelko' ? 0.28 : 0.5), r * (o.mood === 'pelko' ? 0.3 : 0.6), INK, 0);
  if (o.mood === 'viha') curve(x - r, y - r * (x > 2 ? 0.5 : 1.3), x, y - r, x + r, y - r * (x > 2 ? 1.3 : 0.5), 4);
  if (o.mood === 'suru') curve(x - r, y - r * (x > 2 ? 1.5 : 1), x, y - r * 1.4, x + r, y - r * (x > 2 ? 1 : 1.5), 3);
}
function drawAlien(o) {
  if (!o.show) return;
  at(o.x, o.y, () => {
    if (o.lit > 0.05) { g.globalAlpha = 0.5 * o.lit; oval(0, -42, 52, 60, '#fff6c9', 0); g.globalAlpha = 1; }
    const st = Math.sin(o.walk), dark = mix(o.c, '#2b2530', 0.25);
    for (const s of [-1, 1]) { curve(s * 7, -14, s * 9, -8, s * 10 + s * st * 4, -3 - Math.max(0, s * st) * 6, 5); oval(s * 11 + s * st * 4, -3 - Math.max(0, s * st) * 6, 7, 4, dark, 2.5); }
    const hand = (s, a) => { const hx = s * (14 + Math.cos(a) * 20), hy = -28 - Math.sin(a) * 22; curve(s * 11, -28, s * 22, -26 - Math.sin(a) * 8, hx, hy, 6.5); curve(s * 11, -28, s * 22, -26 - Math.sin(a) * 8, hx, hy, 2.6, o.c); oval(hx, hy, 5, 5, o.c, 2.5); return [hx, hy]; };
    hand(-1, o.armL); oval(0, -24, 15, 16, o.c, 3); oval(1, -20, 8, 9, mix(o.c, '#ffffff', 0.45), 0);
    for (const s of o.eyes === 1 ? [0] : [-1, 1]) { curve(s * 9, -72, s * 14, -84, s * 16 + wob(s + 3, 1.2), -92, 3.4); oval(s * 16 + wob(s + 3, 1.2), -94, 4.6, 4.6, '#ffd23f', 2.5); }
    oval(0, -56, 29, 22 + o.mouth * 3, o.c, 3);
    if (o.eyes === 1) alienEye(3, -62, 12, o); else { alienEye(-9, -60, 8, o); alienEye(12, -60, 9, o); if (o.eyes === 3) alienEye(2, -74, 6, o); }
    if (o.mouth > 0.05) oval(3, -43, 5 + o.mouth * 5, 1 + o.mouth * 8, '#4a2348', 2.5); else curve(-6, -44, 3, { suru: -50, viha: -49, pelko: -46 }[o.mood] || -38, 12, -45, 3);
    if (o.tears) for (const s of [-12, 16]) curve(s, -52, s * 1.3, -44, s * 1.25, -34 + wob(s, 3), 4, '#8fd0e8');
    const [hx, hy] = hand(1, o.armR); if (o.hold) at(hx + 5, hy - 10, o.hold);
  }, o.rot, o.sx * o.dir, o.sy);
}
function starry(top, n = 90) { // the sky of space behind everything
  g.fillStyle = top; g.fillRect(view.L, view.T, view.R - view.L, view.B - view.T);
  for (let i = 0; i < n; i++) { g.globalAlpha = 0.4 + hash(i + 7) * 0.6; g.fillStyle = i % 7 ? '#fff' : '#ffe9a8'; g.beginPath(); g.arc(lerp(view.L, view.R, hash(i)), lerp(view.T, view.B, hash(i + 90)), 0.8 + hash(i + 5) * 1.6, 0, 7); g.fill(); } g.globalAlpha = 1;
}
function drawEarth(r) { oval(0, 0, r, r, '#4f9fd8', 3); g.save(); g.beginPath(); g.arc(0, 0, r - 1.5, 0, 7); g.clip(); for (const [x, y, a, b] of [[-0.5, -0.3, 0.5, 0.4], [0.5, 0.2, 0.4, 0.5], [-0.2, 0.7, 0.4, 0.25]]) oval(x * r, y * r, a * r, b * r, '#6fbf6a', 0); curve(-r, -r * 0.7, 0, -r * 0.45, r * 0.5, -r * 0.8, r * 0.16, '#fff'); g.restore(); }

// ---- 25 and 26, the rocket: a rubbish bin with fins, a traffic cone and a bottle
function drawCone(k = 1) { box(-25 * k, -6 * k, 50 * k, 8 * k, 3, '#e8622c', 3); shape([[-17 * k, -6 * k], [17 * k, -6 * k], [5 * k, -56 * k], [-5 * k, -56 * k]], '#f2703a', 3); for (const [y, w] of [[-20, 13], [-38, 8.4]]) shape([[-w * k, y * k], [w * k, y * k], [(w - 2.4) * k, (y - 9) * k], [-(w - 2.4) * k, (y - 9) * k]], '#fff', 0); }
function drawSoda(k = 0) { const w = 11 + k * 5; shape([[-w, 0], [w, 0], [w, -26], [5, -38], [5, -46], [-5, -46], [-5, -38], [-w, -26]], '#7a3f22', 3); box(-6, -52, 12, 7, 2, '#d8483e', 2.5); box(-w, -24, w * 2, 12, 1, '#fff6e2', 2); curve(-w + 4, -8, -w + 4, -20, -w + 5, -28, 2.5, '#b98a6a'); }
function drawMints() { box(-20, -8, 40, 16, 7, '#dff5ff', 3); for (const x of [-9, 0, 9]) curve(x, -8, x + 2, 0, x, 8, 2, '#46bdb4'); oval(20, 0, 4, 7, '#fff', 2.5); }
function drawRocket(p = {}) { // stands on 0, 0; p.nose, p.door 0 shut - 1 fallen off, p.soda the engine
  if (p.soda) at(0, 24, drawSoda);
  for (const s of [-1, 1]) shape([[s * 26, -44], [s * 54, -8], [s * 50, 4], [s * 24, -8]], '#d8483e', 3.5);
  shape([[-29, -2], [29, -2], [34, -104], [-34, -104]], '#aab4c2', 3.5); for (const x of [-18, -6, 6, 18]) curve(x, -10, x * 1.06, -54, x * 1.12, -96, 2.5, '#7f8a9a'); box(-38, -112, 76, 12, 5, '#c8ced8', 3.5);
  if (p.door) box(-17, -50, 34, 46, 5, '#4a4458', 3); else { box(-17, -50, 34, 46, 5, '#c8ced8', 3); oval(10, -26, 2.8, 2.8, INK, 0); } oval(0, -74, 14, 14, '#8fd0e8', 3.5); curve(-7, -78, -4, -83, 2, -83, 3, '#fff');
  if (p.nose) at(0, -112, () => drawCone(1.15));
}
function drawScope() { for (const x of [-20, 0, 20]) curve(0, -46, x * 0.6, -20, x, 0, 5, '#6d4630'); at(0, -50, () => { box(-34, -9, 62, 18, 4, '#4a4458', 3); box(26, -12, 16, 24, 4, '#6b6480', 3); box(-42, -5, 9, 10, 2, '#c8ced8', 2.5); }, -0.7); }
function drawButtonPost(p) { box(-8, -40, 16, 44, 3, '#c8ced8', 3); if (p.glove) { const l = p.glove * 74; ink(3.5, '#7f8a9a'); g.beginPath(); for (let i = 0; i <= 10; i++) g.lineTo(-i * l / 10 - 8, -52 + (i % 2 ? 7 : -7)); g.stroke(); at(-l - 14, -52, () => { oval(0, 0, 17, 15, '#d8483e', 3.5); oval(4, -9, 8, 6, '#d8483e', 3); }); } box(-19, -66, 38, 28, 6, '#ffd23f', 3.5); oval(0, -53 + (p.down ? 3 : 0), 11, p.down ? 5 : 9, p.alarm && Math.sin(G.t * 20) > 0 ? '#ff9a8a' : '#d8483e', 3); }
function drawScopeView(p) { // what is seen in the telescope; p.k 0-1 how open, p.eye 0-1
  const y = 90, r = 86 * p.k; if (r < 1) return; g.save(); g.beginPath(); g.arc(180, y, r, 0, 7); g.clip(); g.fillStyle = '#1b1f45'; g.fillRect(80, y - 100, 200, 200); for (let i = 0; i < 16; i++) oval(100 + hash(i) * 160, y - 80 + hash(i + 9) * 160, 1.5, 1.5, '#fff', 0);
  oval(180, y + 118, 110, 80, '#d8d3e0', 3); if (p.eye < 1) drawAlien(newAlien(180, y + 48, { mood: 'ilo', hold: bun(0.8), armR: 0.5, mouth: Math.max(0, Math.sin(G.t * 12)) * 0.6 }));
  if (p.eye) at(180, y, () => { oval(0, 0, 100, 92, '#8fdc6a', 0); oval(0, 0, 62, 60, '#fff', 4); oval(Math.sin(G.t * 5) * 9, 4, 25, 29, INK, 0); oval(-10, -8, 8, 8, '#fff', 0); }, 0, p.eye); g.restore(); g.beginPath(); g.arc(180, y, r, 0, 7); ink(9); g.stroke();
}
function drawSpaceRock(t) { // t.r, t.wake: it has a face when somebody bumps into it
  const p = []; for (let i = 0; i < 11; i++) { const a = i / 11 * 6.283, q = t.r * (0.86 + hash(i + Math.floor(t.r * 7)) * 0.26); p.push([Math.cos(a) * q, Math.sin(a) * q]); }
  at(0, 0, () => { shape(p, '#a08a9c', 3.5); for (const [x, y, q] of [[-0.4, -0.45, 0.2], [0.45, 0.4, 0.24], [-0.35, 0.5, 0.14]]) oval(x * t.r, y * t.r, q * t.r, q * t.r * 0.8, '#806c80', 2.5); }, t.wake ? 0 : t.spin || 0);
  if (t.wake) { for (const x of [-9, 9]) { oval(x, -6, 8, 8, '#fff', 3); oval(x - 3, -5, 3, 3.4, INK, 0); curve(x - 9, x < 0 ? -17 : -11, x, -14, x + 9, x < 0 ? -11 : -17, 4); } if (t.mouth > 0.05) oval(-2, 12, 10, 1 + t.mouth * 9, '#4a2348', 3); else curve(-10, 13, -2, 7, 8, 13, 3.5); }
}
function drawDish() { shape([[-22, -16], [22, -16], [10, 2], [-10, 2]], '#e8edf4', 3, true); curve(0, -14, 1, -24, 0, -30, 3); oval(0, -32, 4, 4, '#d8483e', 2.5); }
function drawSatellite(t) { for (const s of [-1, 1]) { curve(s * 12, 0, s * 18, 0, s * 24, 0, 5); box(s > 0 ? 22 : -60, -13, 38, 26, 2, '#4f7fd0', 3); for (const x of [34, 47]) curve(s * x, -12, s * x, 0, s * x, 12, 2, '#a9c8ea'); } box(-14, -15, 28, 30, 4, '#ffd23f', 3); if (t.dish !== false) at(0, -14, drawDish); }
function drawCrumbs(k = 1) { for (const [x, y, r] of [[0, 0, 10], [12, 7, 5], [-11, 6, 4.5]]) oval(x * k, y * k, r * k, r * 0.85 * k, '#d98e43', 2.5); oval(-3 * k, -2 * k, 3 * k, 2 * k, '#8a4a1f', 0); }

// ---- 27, the moon
function drawCrater(w = 40) { oval(0, 0, w, w * 0.34, '#a59db4', 3.5); oval(0, 3, w * 0.76, w * 0.2, '#7d748e', 0); }
function drawRover(p) { // p.awake
  for (const x of [-22, 0, 22]) at(x, -8, () => { oval(0, 0, 9, 9, '#4a4458', 3); curve(-5, 0, 0, 0, 5, 0, 2.5, '#c8ced8'); }, p.roll || 0);
  box(-32, -32, 64, 18, 5, '#e8edf4', 3); shape([[-30, -34], [6, -34], [-2, -44], [-36, -44]], '#4f7fd0', 3); curve(18, -32, 20, -44, 20, -52, 5); box(8, -68, 30, 19, 6, '#ffd23f', 3); oval(25, -59, 6, p.awake ? 6 : 1.5, '#fff', 2.5); if (p.awake) oval(27, -59, 2.4, 2.8, INK, 0); if (p.awake) curve(-32, -30, -42, -38, -44, -48 + Math.sin(G.t * 26) * 5, 3.5);
}
function drawFlag() { curve(0, 0, 0, -50, 0, -104, 7); curve(0, 0, 0, -50, 0, -104, 3, '#e8edf4'); shape([[2, -102], [46, -100 + wob(2, 1.5)], [44, -72 + wob(3, 1.5)], [2, -72]], '#f29bb0', 3); at(23, -87, () => drawBun(0.42)); }
function drawHatch(k) { // k 0 shut - 1 open
  oval(0, 4, 44, 14, '#6b7488', 3.5); if (k > 0.05) { oval(0, 4, 36, 10, '#ffe9a8', 2.5); at(30, 0, () => { box(-6, -72 * k, 13, 74 * k, 6, '#aab4c2', 3.5); }, 0.14); } else { oval(0, 0, 38, 11, '#aab4c2', 3.5); curve(-14, -2, 0, -20, 14, -2, 8); curve(-14, -2, 0, -20, 14, -2, 3.6, '#ffd23f'); }
}
function drawMoonHill(bite) { shape([[-52, 8], [-44, -26], [-14, -48], [22, -42], [46, -16], [54, 8]], bite ? '#ffd36b' : '#ded8e8', 3.5, true); if (bite) { shape([[-52, 8], [-47, -18], [-34, -14], [-26, -20], [-16, -14], [-8, -24], [0, -30], [4, -46], [22, -42], [46, -16], [54, 8]], '#ded8e8', 3, true); oval(-26, -30, 4, 3, '#e0a83c', 0); oval(-11, -36, 3, 2.4, '#e0a83c', 0); } oval(12, -18, 9, 6, '#b9b1c8', 2.5); oval(30, -6, 5, 3.5, '#b9b1c8', 2.5); }
function drawWorm(p) { // up from a crater, p.h tall; p.hat it has taken
  const h = p.h, b = Math.sin(G.t * 5) * 4; curve(0, 0, b * 2, -h / 2, b, -h, 33); curve(0, 0, b * 2, -h / 2, b, -h, 27, '#f29bb0'); for (let y = 12; y < h - 8; y += 13) curve(-12 + b, -y, b, -y + 5, 12 + b, -y, 2.5, '#d9798f');
  for (const x of [-7, 8]) { oval(x + b, -h - 2, 7, 7.5, '#fff', 2.5); oval(x + b + (p.dir || -1) * 2, -h - 1, 2.4, 2.8, INK, 0); } if (p.mouth) oval(b, -h + 13, 7, 6 * p.mouth, '#4a2348', 2.5); else curve(b - 6, -h + 11, b, -h + 16, b + 7, -h + 11, 3); if (p.hat) at(b, -h - 12, drawHat, 0, 0.7);
}

// ---- 28-30, inside the ship
function shipWall(top, floor, line) { walls(top, floor, line); for (let x = Math.floor(view.L / 90) * 90; x < view.R; x += 90) { curve(x, view.T, x, 100, x, FLOOR - 14, 3, line); for (const y of [20, 150, 270]) oval(x + 9, y, 2.6, 2.6, line, 0); } strokes(57, 20, view.L, FLOOR, view.R, view.B, 30, 3, line); }
function porthole(x, y, r) { oval(x, y, r + 8, r + 8, '#aab4c2', 3.5); oval(x, y, r, r, '#1b1f45', 3.5); for (let i = 0; i < 9; i++) oval(x + (hash(i + x) - 0.5) * r * 1.3, y + (hash(i + 30 + x) - 0.5) * r * 1.3, 1.6, 1.6, '#fff', 0); }
function drawDoors(k) { box(-44, -112, 88, 116, 12, '#4a5672', 4); g.save(); g.beginPath(); g.rect(-36, -104, 72, 106); g.clip(); g.fillStyle = '#ffe9a8'; g.fillRect(-36, -104, 72, 106); for (const s of [-1, 1]) at(s * k * 36, 0, () => { box(s > 0 ? 0 : -36, -106, 36, 112, 2, '#aab4c2', 3); oval(s * 9, -50, 4, 4, '#ffd23f', 2.5); }); g.restore(); }
function drawLever(k) { box(-17, -30, 34, 60, 6, '#4a5672', 3.5); at(0, 0, () => { curve(0, 0, 0, -14, 0, -30, 7); oval(0, -32, 9, 9, '#d8483e', 3); }, lerp(-0.6, 3.7, k)); oval(0, 0, 5, 5, '#c8ced8', 2.5); }
function drawCard() { box(-17, -11, 34, 22, 4, '#8fdc6a', 3); box(-17, -6, 34, 5, 0, INK, 0); oval(8, 5, 3.5, 3.5, '#ffd23f', 1.5); }
function drawTube(p) { // the buns under glass, p.lock true, p.open 0-1, p.buns how many are left
  box(-40, -14, 80, 18, 5, '#4a5672', 3.5); for (let i = 0; i < p.buns; i++) { const a = G.t * 1.6 + i * 2.09; at(Math.cos(a) * 13, -72 + i * 26 - 20 + Math.sin(G.t * 2 + i) * 4, () => drawBun(0.72), Math.sin(a) * 0.3); }
  g.globalAlpha = 0.3; g.fillStyle = '#c9ecfa'; g.fillRect(-32, -290, 64, 276 - p.open * 92); g.globalAlpha = 1; for (const s of [-1, 1]) curve(s * 32, -290, s * 32, -120, s * 32, -14 - p.open * 92, 4); if (!p.open) curve(-22, -40, -23, -80, -21, -120, 4, '#fff'); box(-38, -132, 76, 13, 4, '#aab4c2', 3.5);
  box(-62, -52, 22, 34, 4, '#4a5672', 3); oval(-51, -43, 5, 5, p.red ? '#ff5a4a' : p.lock ? '#d8483e' : '#8fdc6a', 2.5); curve(-57, -30, -51, -30, -45, -30, 3.5, '#c8ced8');
}
function drawRay(p) { curve(0, -40, 0, 0, 0, 30, 9); at(0, 34, () => { box(-15, -8, 30, 22, 6, '#aab4c2', 3.5); shape([[-9, 14], [9, 14], [14, 34], [-14, 34]], '#d79cf0', 3.5); oval(0, 34, 14, 4.5, '#fff', 2.5); }); if (p.beam) { g.globalAlpha = 0.45 + wob(3, 0.2); shape([[-13, 68], [13, 68], [52, FLOOR], [-52, FLOOR]], '#d79cf0', 0); g.globalAlpha = 1; } }
function drawCleaner(p) { // a floor robot, p.mouth 0-1 open, p.full it has eaten the hero
  const w = 34 + (p.full || 0) * 12; box(-w, -30 - (p.full || 0) * 16, w * 2, 26 + (p.full || 0) * 16, 14, '#e8edf4', 3.5); for (const x of [-20, 20]) oval(x, -3, 7, 6, '#4a4458', 3); for (const x of [-9, 9]) { oval(x, -21 - (p.full || 0) * 14, 6.5, p.awake ? 6.5 : 1.5, '#8fd0e8', 2.5); if (p.awake) oval(x + 1, -21 - (p.full || 0) * 14, 2.2, 2.6, INK, 0); }
  if (p.mouth) { oval(w - 4, -13, 9, 6 + p.mouth * 9, '#4a4458', 3); } for (let i = 0; i < 4; i++) curve(-w + 6 + i * 6, -4, -w + 3 + i * 6, 0, -w + 2 + i * 6 + wob(i, 1.5), 5, 2.5, '#d8483e');
}
function drawChair() { curve(0, -34, 0, -18, 0, 0, 13); curve(0, -34, 0, -18, 0, 0, 7, '#aab4c2'); oval(0, 0, 30, 7, '#4a5672', 3.5); box(-34, -46, 68, 14, 7, '#d8483e', 3.5); box(18, -112, 16, 74, 8, '#d8483e', 3.5); }
function drawMusicBox(on) { box(-30, -30, 60, 34, 5, '#c98f3f', 3.5); for (const x of [-15, 15]) { oval(x, -13, 10 + (on ? wob(x, 1.5) : 0), 10 + (on ? wob(x, 1.5) : 0), '#4a4458', 3); oval(x, -13, 4, 4, '#c8ced8', 2); } curve(-20, -30, 0, -52, 20, -30, 4); curve(22, -30, 32, -44, 36, -58, 2.5); }
function drawRemote() { box(-10, -20, 20, 40, 5, '#4a4458', 3); for (const [x, y, c] of [[-3, -12, '#d8483e'], [4, -5, '#ffd23f'], [-3, 2, '#8fdc6a'], [4, 9, '#8fd0e8']]) oval(x, y, 3.4, 3.4, c, 1.5); }
function drawPanel(p) { shape([[-44, 4], [-36, -34], [36, -34], [44, 4]], '#4a5672', 3.5); [-22, 0, 22].forEach((x, i) => at(x, -30, () => { curve(0, 0, 0, -12, 0, -22, 5); oval(0, -24, 7, 7, ['#ffd23f', '#d8483e', '#8fd0e8'][i], 2.5); }, p.pull ? Math.sin(G.t * 30 + i) * 0.7 : 0.35 - i * 0.35)); for (const x of [-20, -7, 6, 19]) oval(x, -10, 4, 4, Math.floor(G.t * 3 + x) % 2 ? '#8fdc6a' : '#d79cf0', 2); }
const BIG = { x: 128, y: 96, rx: 116, ry: 74 }; // the window of the bridge
function bigWindow(paint) { g.save(); g.beginPath(); g.ellipse(BIG.x, BIG.y, BIG.rx, BIG.ry, 0, 0, 7); g.clip(); paint(); g.restore(); oval(BIG.x, BIG.y, BIG.rx, BIG.ry, null, 9); oval(BIG.x, BIG.y, BIG.rx, BIG.ry, null, 4); }
function drawWhale(p) { // looks in through the window, p.tongue 0-1
  oval(0, 0, 92, 62, '#7f97c4', 4); oval(0, 34, 74, 30, '#c9dff4', 0); shape([[-88, -10], [-128, -44], [-120, 0], [-132, 34]], '#7f97c4', 4, true); for (const x of [18, 58]) { oval(x, -18, 12, 13, '#fff', 3); oval(x + 2, -14, 4.5, 5.5, INK, 0); } curve(6, 18, 40, 34, 76, 14, 4); if (p.tongue) { curve(40, 24, 44, 40, 40 + Math.sin(G.t * 9) * 26, 28 - p.tongue * 34, 25); curve(40, 24, 44, 40, 40 + Math.sin(G.t * 9) * 26, 28 - p.tongue * 34, 19, '#f29bb0'); }
}
