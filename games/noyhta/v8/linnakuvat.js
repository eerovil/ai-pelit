// The drawings of the castle scenes (31-36): the ghost, the dragon, and what stands at the gate, in
// the tower, in the armoury, in the witch's kitchen and in the throne hall.
'use strict';
const STONE = '#8f8aa8', STONE2 = '#777291', JOINT = '#625d7c';
// The ghost, thief of the sixth chapter. x, y is the lowest point of its sheet; solid 0-1: covered in flour.
const newGhost = (x, y, o) => ({ x, y, dir: -1, rot: 0, sx: 1, sy: 1, armL: 0.2, armR: 0.2, mouth: 0, mood: 'virne', hold: null, tears: false, solid: 0, show: true, ...o });
function drawGhost(o) {
  if (!o.show) return;
  at(o.x, o.y + (o.solid > 0.5 ? 0 : Math.sin(G.t * 2.6) * 4), () => {
    const c = mix('#dfe9ff', '#fffdf6', o.solid), p = [[-30, -8], [-32, -52], [-20, -86], [2, -94], [24, -84], [33, -50], [31, -8]];
    for (let i = 1; i < 6; i++) p.push([31 - i * 10.2, (i % 2 ? 4 : -10) + (o.solid > 0.5 ? 0 : wob(i, 1.5))]);
    const hand = (s, a) => { const hx = s * (27 + Math.cos(a) * 20), hy = -46 - Math.sin(a) * 24; curve(s * 24, -46, s * 36, -42 - Math.sin(a) * 8, hx, hy, 15); curve(s * 24, -46, s * 36, -42 - Math.sin(a) * 8, hx, hy, 9.5, c); return [hx, hy]; };
    g.globalAlpha = 0.82 + 0.18 * o.solid; hand(-1, o.armL); shape(p, c, 3.5, true); g.globalAlpha = 1;
    if (o.solid) for (let i = 0; i < 9; i++) oval((hash(i + 4) - 0.5) * 44, -20 - hash(i + 40) * 58, 2.6 * o.solid, 2 * o.solid, '#e2d8c4', 0);
    for (const x of [-8, 13]) { if (o.mood === 'ilo') curve(x - 7, -60, x, -72, x + 7, -60, 3.5); else { oval(x, -63, 6, o.mood === 'pelko' ? 11 : 8.5, INK, 0); oval(x + 2, -67, 2, 2.4, '#fff', 0); } if (o.mood === 'viha' || o.mood === 'suru') { const k = (x < 0) === (o.mood === 'viha') ? 1 : -1; curve(x - 8, -76 - k * 3, x, -76, x + 8, -76 + k * 3, 4); } oval(x + (x < 0 ? -7 : 7), -50, 5, 3, '#f7b8c8', 0); }
    if (o.mouth > 0.05) oval(3, -43, 5 + o.mouth * 5, 1 + o.mouth * 10, '#4a2348', 2.5); else curve(-5, -45, 3, { suru: -52, viha: -51, pelko: -47 }[o.mood] || -38, 12, -46, 3);
    if (o.tears) for (const s of [-14, 20]) curve(s, -54, s * 1.2, -44, s * 1.15, -32 + wob(s, 3), 4, '#8fd0e8');
    const [hx, hy] = hand(1, o.armR); if (o.hold) at(hx + 4, hy - 8, o.hold);
  }, o.rot, o.sx * o.dir, o.sy);
}
function stones(x0, y0, x1, y1, seed = 3) { ink(2.5, JOINT); g.beginPath(); for (let y = y0, r = 0; y < y1; y += 30, r++) for (let x = x0 + (r % 2 ? 26 : 0) + 6; x < x1 - 18; x += 52) if (hash(x * 3 + y + seed) > 0.45) { g.moveTo(x, y + 26); g.lineTo(x, y + 6); g.lineTo(Math.min(x + 34, x1 - 6), y + 6); } g.stroke(); }
function castleWall(floor = '#a58f86', line = '#836f68', wall = STONE) { walls(wall, floor, line); stones(Math.floor(view.L / 52) * 52, Math.floor(view.T / 30) * 30, view.R + 52, FLOOR - 34); strokes(61, 20, view.L, FLOOR + 6, view.R, view.B, 34, 3, line); }
function drawTorch(k = 1) { box(-4, 0, 8, 30, 3, '#6d4630', 3); box(-9, -4, 18, 9, 3, '#4a4458', 3); if (k) at(0, -5, () => { shape([[-9, 0], [-10 + wob(1), -12], [wob(2, 3), -30 + wob(3, 3)], [10 + wob(4), -12], [9, 0]], '#f2703a', 3, true); oval(0, -7, 4.5, 7, '#ffd23f', 0); }, 0, k); }
function drawBone() { for (const [w, c] of [[11, INK], [6, '#fff6e2']]) { for (const s of [-1, 1]) for (const q of [-1, 1]) oval(s * 17, q * 4, w / 2 + (w > 8 ? 1 : 0), w / 2 + (w > 8 ? 1 : 0), c, 0); curve(-16, 0, 0, 0, 16, 0, w, c); } }

// ---- 31, the gate
function drawFrog(p = {}) { // p.puff 0-1 its throat, p.hat it wears one
  for (const s of [-1, 1]) { oval(s * 19, -8, 11, 9, '#5fa052', 3, s * 0.5); curve(s * 16, 0, s * 22, 1, s * 28, 0, 4); } oval(0, -13, 21, 15, '#7fc466', 3); oval(0, -4 , 12 + (p.puff || 0) * 5, 6 + (p.puff || 0) * 8, '#d9f0b8', 2);
  for (const s of [-1, 1]) { oval(s * 10, -29, 8, 8, '#7fc466', 3); oval(s * 10, -29, 5, 5, '#fff', 0); oval(s * 10 + 1, -28, 2.4, 3, INK, 0); } curve(-12, -16, 0, -10, 12, -16, 3); if (p.hat) at(0, -34, drawHat, -0.1, 0.75);
}
function drawSkull(x, y, k = 0, r = 1) { at(x, y, () => { shape([[-15, -4], [-13, -20], [0, -26], [13, -20], [15, -4], [9, 2], [-9, 2]], '#fff6e2', 3, true); for (const q of [-6, 6]) oval(q, -9, 4.4, 5, INK, 0); curve(0, -4, 1, -2, 2, -4, 2.2); at(0, k * 7, () => { box(-8, -1, 16, 8, 3, '#fff6e2', 2.5); for (const q of [-3, 2]) curve(q, 0, q, 2, q, 5, 1.6); }); }, 0, r); }
function drawWindowBones(p) { // the skeleton at the winch, in its window; p.arm it has both arms, p.wave, p.jaw, p.wake
  shape([[-31, 34], [-31, -26], [-18, -48], [0, -56], [18, -48], [31, -26], [31, 34]], '#2f2a48', 4); g.save(); g.beginPath(); g.rect(-31, -80, 62, 113); g.clip();
  curve(0, 40, 0, 20, 0, 0, 5, '#fff6e2'); for (const y of [12, 20, 28]) curve(-13, y, 0, y + 5, 13, y, 4, '#fff6e2'); at(0, 0, () => drawSkull(0, -4, p.jaw || 0), p.wake ? 0 : 0.35 + Math.sin(G.t * 2) * 0.04); g.restore();
  curve(12, 10, 24, 14, 26, 32, 5, '#fff6e2'); if (p.arm) { const a = p.wave ? Math.sin(G.t * 14) * 0.4 - 1.2 : 0.4; at(-12, 10, () => { curve(0, 0, -10, 2, -20, 0, 11); curve(0, 0, -10, 2, -20, 0, 6, '#fff6e2'); for (const q of [-4, 0, 4]) curve(-20, 0, -24, q / 2, -28, q, 3, '#fff6e2'); }, -a); } box(-36, 32, 72, 10, 3, STONE2, 3.5);
}
function drawBridge(k) { // k 0 up against the gate - 1 down over the moat; 0, 0 is its hinge
  const l = k < 0.5 ? -112 * Math.cos(k * 3.1416) : -64 * Math.cos(k * 3.1416), w = 36 + k * 12; shape([[-36, 0], [36, 0], [w, l], [-w, l]], '#a9724a', 4); for (const q of [-0.5, 0, 0.5]) curve(q * 72, 0, q * (36 + w), l / 2, q * w * 2, l, 2.5, '#6d4630'); for (const q of [0.2, 0.8]) { const a = lerp(36, w, q); curve(-a, l * q, 0, l * q, a, l * q, 5, '#4a4458'); }
}
function drawOwl(p) { // p.turn: how far the head has gone round, p.wake
  const s = Math.cos(p.turn || 0); oval(0, -20, 17, 22, '#8a6a4f', 3); oval(0, -14, 10, 14, '#d9bb94', 0); for (const x of [-6, 6]) curve(x, 0, x, 3, x + 2, 6, 3.5, '#f08a2c');
  at(0, -42, () => { shape([[-18, 8], [-19, -10], [-15, -21], [-6, -14], [6, -14], [15, -21], [19, -10], [18, 8]], '#8a6a4f', 3, false); if (s > 0) for (const x of [-7, 7]) { oval(x * s + Math.sin(p.turn || 0) * 9, -3, 7 * s + 0.5, 8, '#fff', 2.5); oval(x * s + Math.sin(p.turn || 0) * 9, -3, p.wake ? 3 * s : 5 * s, p.wake ? 3.6 : 1, INK, 0); } if (s > 0) shape([[-3 + Math.sin(p.turn || 0) * 11, 2], [3 + Math.sin(p.turn || 0) * 11, 2], [Math.sin(p.turn || 0) * 11, 9]], '#f08a2c', 2); });
}
function drawGargoyle(p) { // on the wall, looks left; p.wake, p.fat 0-1 cheeks full
  box(4, -22, 40, 46, 4, STONE2, 3.5); const b = p.fat || 0; shape([[10, -26], [2, -46], [-8, -24]], '#a9a4bd', 3); oval(-8, -4, 24 + b * 6, 21 + b * 6, '#a9a4bd', 3.5); for (const [x, y] of [[-18, -11], [-3, -12]]) { oval(x, y, 5.5, p.wake ? 6 : 1.5, '#fff', 2.5); if (p.wake) oval(x - 1.5, y + 1, 2.2, 2.6, INK, 0); curve(x - 6, y - 10, x, y - 7, x + 6, y - 9, 3.5); } oval(-24 - b * 4, 6, 6, 4 + b * 2, '#4a4458', 3);
}
// ---- 32, the tower
function drawCrate(k = 0) { box(-27, -34, 54, 34, 3, ['#c98f55', '#b9764a', '#d6a566'][k % 3], 3.5); curve(-22, -28, 0, -17, 22, -6, 5, '#8a5a3c'); curve(-22, -6, 0, -17, 22, -28, 5, '#8a5a3c'); curve(-27, -34, 0, -34, 27, -34, 3.5); }
function drawArch(w, h, inside) { shape([[-w, h], [-w, -h * 0.35], [-w * 0.6, -h * 0.85], [0, -h], [w * 0.6, -h * 0.85], [w, -h * 0.35], [w, h]], inside, 4.5); }

// ---- 33, the armoury
function drawHelmet(open = 0) { shape([[-19, 14], [-20, -8], [-10, -22], [8, -22], [20, -8], [19, 14]], '#c8ced8', 3.5, true); curve(-2, -22, -10, -40, -26, -30 + wob(1, 2), 7, '#d8483e'); box(-15, -10 - open * 14, 32, 15, 4, open ? '#aab4c2' : '#aab4c2', 3); if (!open) for (const x of [-7, 1, 9]) curve(x, -7, x, -3, x, 1, 2.6); }
function drawArmour(p) { // p.k 0 whole - 1 its parts are at p.to; p.open the visor, p.eyes, p.club 0-1 how far its fist has come down
  const k = p.k || 0, [tx, ty] = p.to || [0, 0], part = (i, x, y, f) => { const q = clamp(k * 1.6 - i * 0.12, 0, 1); at(lerp(x, tx + (hash(i) - 0.5) * 30, q), lerp(y, ty - i * 9, q) - Math.sin(q * 3.1416) * 40, f, q * (i % 2 ? 6.283 : -6.283)); };
  for (const s of [-1, 1]) part(s < 0 ? 0 : 1, s * 11, -20, () => { box(-7, -20, 14, 36, 4, '#aab4c2', 3); box(-8, 14, 20, 8, 3, '#c8ced8', 3); }); part(2, 0, -62, () => { shape([[-24, -24], [24, -24], [17, 24], [-17, 24]], '#c8ced8', 3.5, true); curve(0, -20, 1, 0, 0, 20, 2.5); });
  part(3, 0, -102, () => { if (p.open) { oval(0, 0, 15, 13, '#1d1822', 0); } drawHelmet(p.open || 0); if (p.open && p.eyes) for (const x of [-5, 7]) oval(x, -1, 4, 5, '#ffe14d', 0); }); part(4, -27, -66, () => box(-6, -14, 12, 34, 5, '#aab4c2', 3)); part(5, 27, -74, () => at(0, 0, () => { box(-6, -4, 12, 32, 5, '#aab4c2', 3); at(0, 32, () => { curve(0, 14, 0, -14, 0, -44, 6, '#6d4630'); oval(0, 16, 13, 13, '#7f8a9a', 3.5); }); }, -2.6 + (p.club || 0) * 1.9));
}
function drawMagnet() { g.lineCap = 'butt'; for (const [w, c] of [[23, INK], [16, '#d8483e']]) { g.beginPath(); g.moveTo(-13, -26); g.lineTo(-13, -4); g.arc(0, -4, 13, Math.PI, 0, true); g.lineTo(13, -26); g.strokeStyle = c; g.lineWidth = w; g.stroke(); } for (const x of [-13, 13]) box(x - 10, -34, 20, 10, 1, '#e8edf4', 3); }
function drawBlade(l = 58) { shape([[-5, 0], [5, 0], [5, -l], [0, -l - 9], [-5, -l]], '#dfe4ec', 3); curve(0, -4, 0, -l / 2, 0, -l, 1.8, '#8b93a3'); }
function drawSwordInStone(p = {}) { // 0, 0 is under the stone; p.up: held by the sword, stone in the air
  at(0, -30, () => { curve(0, 0, 0, -22, 0, -38, 11); curve(0, 0, 0, -22, 0, -38, 6, '#dfe4ec'); box(-17, -44, 34, 8, 3, '#ffd23f', 3); curve(0, -46, 0, -54, 0, -62, 9); curve(0, -46, 0, -54, 0, -62, 4.5, '#6d4630'); oval(0, -65, 6, 6, '#ffd23f', 3); }); shape([[-31, 2], [-34, -18], [-18, -36], [12, -38], [32, -20], [30, 2]], '#a9a4bd', 3.5, true); curve(-14, -22, -8, -12, -16, -6, 2.5, JOINT); if (p.eyes) for (const x of [-7, 9]) oval(x, -18, 4, 5, INK, 0);
}
function drawShield(r = 0) { at(0, 0, () => { shape([[-27, -30], [0, -36], [27, -30], [25, 4], [0, 34], [-25, 4]], '#3f7fc4', 4, false); shape([[0, -35], [27, -30], [25, 4], [0, 33]], '#ffd23f', 0); shape([[-27, -30], [0, -36], [27, -30], [25, 4], [0, 34], [-25, 4]], null, 4); drawBun(0.62); }, r); }
function drawRoll(w) { box(-30, -w, 60, w * 2, w, '#c8453c', 3.5); for (const s of [-1, 1]) { oval(s * 30, 0, w * 0.34, w * 0.96, '#e8786a', 3); oval(s * 30, 0, w * 0.14, w * 0.45, null, 2.5); } }
function drawRug(x0, x1, y) { shape([[x0, y - 13], [x1, y - 13], [x1 + 8, y + 15], [x0 - 8, y + 15]], '#c8453c', 3.5); shape([[x0 + 8, y - 8], [x1 - 8, y - 8], [x1 - 3, y + 10], [x0 + 3, y + 10]], null, 2.5); for (let i = 0; i < 5; i++) for (const [x, s] of [[x0, -1], [x1, 1]]) curve(x + s * i * 1.7, y - 11 + i * 6, x + s * (6 + i * 1.7), y - 10 + i * 6, x + s * (11 + i * 1.7), y - 9 + i * 6 + wob(i), 2.5, '#ffd23f'); }
function drawOakDoor(p) { // p.open 0-1, p.tongue the knocker's
  drawArch(44, 78, '#2f2a48'); at(-40, 0, () => { shape([[0, 76], [0, -26], [14, -62], [40, -74], [66, -62], [80, -26], [80, 76]], '#a9724a', 3.5); for (const x of [27, 53]) curve(x, -66, x, 0, x, 74, 2.5, '#6d4630'); for (const y of [-20, 46]) curve(2, y, 30, y, 60, y, 7, '#4a4458'); at(58, 14, () => { oval(0, 0, 11, 11, '#ffd23f', 3); for (const x of [-4, 4]) oval(x, -2, 1.8, 2.2, INK, 0); if (p.tongue) { curve(0, 4, 0, 12, wob(3, 2), 20, 9); curve(0, 4, 0, 12, wob(3, 2), 20, 5, '#e8788a'); } else { ink(3.5); g.beginPath(); g.arc(0, 8, 8, 0.1, 3.04); g.stroke(); } }); }, 0, Math.max(0.06, 1 - (p.open || 0)), 1);
}
// ---- 34, the dark hall
function drawLantern() { curve(0, -30, 0, -26, 0, -20, 3.5); box(-11, -20, 22, 24, 4, '#ffe9a8', 3.5); box(-13, -24, 26, 6, 2, '#4a4458', 3); box(-13, 2, 26, 6, 2, '#4a4458', 3); oval(0, -7, 3.5, 6, '#f2703a', 0); }
function drawCandle(on) { box(-5, -2, 10, 16, 2, '#fff6e2', 2.5); if (on) { oval(0, -9, 4, 7, '#ffd23f', 2.5); } else curve(0, -3, 1, -5, 0, -7, 2.2); }
function drawBug(k = 0) { oval(0, 0, 12, 8, '#d8483e', 3); curve(0, -8, 0, 0, 0, 8, 2); for (const s of [-1, 1]) for (const x of [-6, 0, 6]) curve(x, 6, x + s, 10, x + s * 2, 13, 2); for (const s of [-1, 1]) { curve(s * 4, -6, s * 8, -12, s * 9, -18, 3); oval(s * 9, -22, 8 + k, 9 + k, '#fff', 2.5); oval(s * 9 + 1, -21, 3, 3.6, INK, 0); } }
function drawBones(p) { // a whole skeleton, 0, 0 between its feet; p.heap 0-1 fallen down, p.dance, p.jaw, p.hat
  const h = p.heap || 0, s = p.dance ? Math.sin(G.t * 9) : 0, w = '#fff6e2'; if (h < 0.9) at(0, 0, () => { const b = (x1, y1, cx, cy, x2, y2, q) => { curve(x1, y1, cx, cy, x2, y2, q + 4.5); curve(x1, y1, cx, cy, x2, y2, q, w); }; for (const q of [-1, 1]) { b(q * 6, -34, q * (12 + s * 5), -18, q * 9 + s * 3, -1, 3.5); b(q * 9, -66, q * 24, -58 - q * s * 16, q * 25, -46 - q * s * 26, 3.5); } b(0, -34, s * 3, -50, 0, -72, 4); for (const y of [-64, -56, -48]) b(-13, y, 0, y + 6, 13, y, 3.2); b(-10, -35, 0, -31, 10, -35, 5); }, 0, 1, 1 - h); else for (let i = 0; i < 6; i++) at(-24 + i * 10, -5 - (i % 3) * 5, drawBone, hash(i) * 3, 0.7); at(s * 4, lerp(-74, -12, h), () => { drawSkull(0, 0, p.jaw || 0); if (p.hat) at(0, -20, drawHat, 0, 0.8); }, s * 0.15);
}
// ---- 35, the witch's kitchen
function drawBroom() { curve(0, -120, 0, -70, 0, -26, 9); curve(0, -120, 0, -70, 0, -26, 5, '#a9724a'); shape([[-6, -34], [6, -34], [18, 4], [-18, 4]], '#e0b354', 3.5); for (const x of [-8, 0, 8]) curve(x * 0.4, -26, x * 0.8, -12, x * 1.3, 2, 2.2, '#a9772c'); box(-9, -40, 18, 9, 3, '#d8483e', 3); }
function drawWand() { curve(-20, 12, 0, 0, 16, -10, 8); curve(-20, 12, 0, 0, 16, -10, 4, '#6b5a78'); const p = []; for (let i = 0; i < 10; i++) { const a = i * 0.628 - 1.57, q = i % 2 ? 5 : 12; p.push([20 + Math.cos(a) * q, -13 + Math.sin(a) * q]); } shape(p, '#ffd23f', 3); }
function drawPumpkin(k = 0) { // k 0 a pumpkin - 1 a carriage
  const r = 27 + k * 26, h = 22 + k * 22; if (k > 0.5) for (const s of [-1, 1]) at(s * 30, -8, () => { oval(0, 0, 14, 14, '#c99a63', 3.5); for (let i = 0; i < 3; i++) curve(-12 * Math.cos(i * 1.05), -12 * Math.sin(i * 1.05), 0, 0, 12 * Math.cos(i * 1.05), 12 * Math.sin(i * 1.05), 2.5); }, G.P.roll || 0);
  at(0, -h - k * 12, () => { for (const [x, w] of [[-0.55, 0.45], [0.55, 0.45], [0, 0.5]]) oval(x * r, 0, w * r, h, '#f08a2c', 3.5); curve(0, -h, 2, -h - 8, 8, -h - 12, 6, '#5fa052'); if (k > 0.5) { box(-16, -20, 32, 34, 14, '#ffe9a8', 3.5); } else { for (const x of [-9, 9]) shape([[x - 6, -2], [x, -11], [x + 6, -2]], '#4a2348', 2.5); curve(-11, 6, 0, 14, 11, 6, 3.5); } });
}
function drawCauldron(p) { // p.glow the colour of the soup, p.eye somebody is in it, 0-1
  for (const x of [-20, 0, 20]) at(x, 2, () => { const k = 0.8 + wob(x, 0.15); shape([[-8, 0], [0, -24 * k], [8, 0]], '#f2703a', 2.5, true); }); for (const s of [-1, 1]) curve(s * 28, -14, s * 32, -4, s * 34, 4, 7); if (p.eye) at(0, -66 - p.eye * 22, () => { oval(0, 0, 15, 15, '#8fdc6a', 3); oval(0, 0, 9, 9, '#fff', 2.5); oval(Math.sin(G.t * 4) * 3, 0, 3.6, 4, INK, 0); });
  shape([[-40, -62], [-46, -30], [-24, -6], [24, -6], [46, -30], [40, -62]], '#4a4458', 4, true); oval(0, -62, 42, 10, '#6b6480', 3.5); oval(0, -61, 34, 6.5, p.glow || '#8fdc6a', 2.5); for (let i = 0; i < 3; i++) { const q = (G.t * 0.7 + i / 3) % 1; oval(-16 + i * 16, -62 - q * 26, 5 * (1 - q) + 1, 5 * (1 - q) + 1, p.glow || '#8fdc6a', 2); }
}
function drawSpellBook(k) { // on its stand; k 0-1 how wide its mouth is
  shape([[-12, 6], [12, 6], [5, -16], [-5, -16]], '#6d4630', 3.5); at(0, -18, () => { at(0, 0, () => { box(-28, -7, 56, 11, 3, '#7a4fa0', 3.5); box(-25, -11, 50, 7, 1, '#fff6e2', 2.5); }); at(-28, -10, () => { box(0, -11, 56, 11, 3, '#7a4fa0', 3.5); for (const x of [18, 38]) { oval(x, -12, 6.5, 6.5, '#fff', 2.5); oval(x + 1, -11, 2.4, 2.8, INK, 0); } if (k > 0.1) for (let i = 0; i < 6; i++) shape([[6 + i * 8, 0], [10 + i * 8, 8], [14 + i * 8, 0]], '#fff', 2); }, -0.75 * k); });
}
function drawJars() { box(-54, 0, 108, 8, 2, '#6d4630', 3.5); [['#8fdc6a', 26], ['#d79cf0', 34], ['#ffb35a', 22], ['#8fd0e8', 30]].forEach(([c, h], i) => at(-40 + i * 25, 0, () => { box(-9, -h, 18, h, 5, c, 3); box(-6, -h - 6, 12, 7, 2, '#c99a63', 2.5); if (i === 1) for (const x of [-3, 4]) oval(x, -h / 2, 2.6, 3, INK, 0); })); }
function drawTeapot() { curve(17, -20, 32, -24, 31, -38, 10); curve(17, -20, 32, -24, 31, -38, 5, '#c9b49a'); g.beginPath(); g.arc(-22, -20, 9, 0, 7); ink(5); g.stroke(); oval(0, -20, 23, 19, '#c9b49a', 3.5); box(-13, -42, 26, 7, 3, '#d8483e', 3); oval(0, -45, 4, 4, '#d8483e', 2.5); for (const x of [-5, 8]) { oval(x, -24, 5, 6, '#fff', 2.5); oval(x + 1, -23, 2, 2.4, INK, 0); } oval(31, -40, 3.5, 3, '#d8483e', 2); }

// ---- 36, the throne hall
function drawThrone() { shape([[-38, 0], [-38, -112], [-26, -132], [-12, -118], [0, -142], [12, -118], [26, -132], [38, -112], [38, 0]], '#ffd23f', 4); box(-28, -106, 56, 72, 8, '#a8323a', 3); box(-42, -40, 84, 14, 5, '#d8483e', 3.5); box(-40, -26, 80, 28, 3, '#e0a83c', 3.5); }
// The dragon lies on its belly along the lower edge, the tail to the left; head: how high it lifts the head, 0-1.
const newDragon = (x, y) => ({ x, y, head: 0, wake: 0, mouth: 0, tail: 0, look: -1, mood: 'uni', breathe: 0 });
function drawDragon(d) {
  at(d.x, d.y, () => {
    const c = '#6fbf8a', q = 1 + Math.sin(G.t * 1.8) * 0.02, hx = 78 - d.head * 6, hy = -18 - d.head * 70, tx = -112, ty = -24 - d.tail * 14 + Math.sin(G.t * 2) * 2;
    for (const [w, k] of [[25, INK], [18, c]]) curve(-46, -14, -96, 8, tx, ty, w, k); shape([[tx - 12, ty + 2], [tx - 4, ty - 26], [tx + 14, ty - 4]], '#f2703a', 3); shape([[-66, 6], [-64, -26], [-26, -48 * q], [22, -46 * q], [54, -22], [56, 6]], c, 4, true); for (const x of [-34, -14, 8, 28]) shape([[x - 9, -40 + Math.abs(x) * 0.12], [x, -58 + Math.abs(x) * 0.1], [x + 9, -40 + Math.abs(x) * 0.12]], '#f2703a', 3); shape([[-20, -36], [-34, -74], [-8, -62], [4, -72], [12, -36]], '#8fd8a6', 3.5);
    for (const [w, k] of [[29, INK], [22, c]]) curve(42, -18, 66 + d.head * 14, -20 - d.head * 20, hx, hy, w, k); for (const x of [-38, 34]) oval(x, 4, 17, 8, c, 3.5);
    at(hx, hy, () => { const m = d.mouth; if (m > 0.05) shape([[-12, 6], [36, 8 + m * 14], [30, 20 + m * 14], [-10, 18]], c, 3.5, true); shape([[-20, 6], [-16, -20], [8, -24], [44, -10], [46, 8], [20, 14]], c, 4, true); for (const x of [-12, -1]) shape([[x - 5, -19], [x - 8, -36], [x + 6, -21]], '#fff6e2', 3); if (d.wake) { oval(6, -14, 8, 9, '#fff', 3); oval(9, -13, 3, 4, INK, 0); if (d.mood === 'viha') curve(-3, -26, 6, -23, 14, -18, 4.5); } else curve(-1, -12, 6, -8, 13, -12, 3.5); oval(39, -6, 2.6, 2.4, INK, 0); if (m <= 0.05) curve(14, 8, 28, 10, 42, 4, 3); }, 0, d.look, 1);
  });
}
function drawCrown(k = 1) { at(0, 0, () => { shape([[-20, 0], [-24, -24], [-11, -13], [0, -30], [11, -13], [24, -24], [20, 0]], '#ffd23f', 3.5); for (const [x, y, c] of [[-24, -25, '#d8483e'], [0, -31, '#8fd0e8'], [24, -25, '#d8483e']]) oval(x, y, 3.6, 3.6, c, 2); box(-21, -6, 42, 8, 2, '#e0a83c', 3); }, 0, k); }
function drawPedestal() { box(-20, -40, 40, 42, 2, '#c8c2d8', 3.5); box(-25, -48, 50, 11, 3, '#dcd7e8', 3.5); shape([[-22, -48], [-19, -60], [0, -57], [19, -60], [22, -48]], '#a8323a', 3, true); }
function drawKing(p) { // the portrait; p.wake, p.mouth, p.tongue, p.hand 0-1 how far it reaches out
  box(-42, -50, 84, 98, 4, '#ffd23f', 4); box(-32, -40, 64, 78, 2, '#4f7a6a', 3); g.save(); g.beginPath(); g.rect(-31, -39, 62, 76); g.clip(); shape([[-34, 44], [-22, 14], [22, 14], [34, 44]], '#a8323a', 3); oval(0, -4, 18, 20, '#f2c9a8', 3); shape([[-17, 2], [-12, 26], [0, 33], [12, 26], [17, 2], [0, 9]], '#e8edf4', 3, true); at(0, -20, () => drawCrown(0.72)); g.restore();
  for (const x of [-7, 7]) { oval(x, -8, 4.6, p.wake ? 5.4 : 4, '#fff', 2); oval(x + (p.wake ? -1.5 : 0), -7, 1.8, 2.2, INK, 0); curve(x - 6, -15, x, -17, x + 6, -15, 3, '#e8edf4'); } if (p.tongue) { curve(0, 8, 0, 14, 1, 20, 10); curve(0, 8, 0, 14, 1, 20, 6, '#e8788a'); } else curve(-6, 8, 0, p.mouth ? 14 : 8, 6, 8, 3); if (p.hand) { const l = p.hand; curve(18, 30, 18 + l * 26, 48, 8 + l * 30, 30 + l * 62, 15); curve(18, 30, 18 + l * 26, 48, 8 + l * 30, 30 + l * 62, 9, '#a8323a'); oval(8 + l * 30, 32 + l * 62, 11, 10, '#fff', 3); }
}
