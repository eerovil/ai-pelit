// The drawings of the outdoor scenes (7-12): the gull, and what stands in the yard, at the bus
// stop, on the bus, in the bakery and on its roof.
'use strict';
// The gull. x, y is where its feet stand; fly: wings out; hold: what is in its beak.
const newGull = (x, y, o) => ({ x, y, dir: -1, rot: 0, sx: 1, sy: 1, fly: 0, mouth: 0, mood: 'viha', hold: null, show: true, ...o });
function drawGull(b) {
  if (!b.show) return;
  at(b.x, b.y, () => {
    const flap = b.fly ? Math.sin(G.t * 17) : 0;
    if (b.fly) for (const q of [-4, 8]) curve(q, -12, q - 6, -6, q - 12, -3, 3, '#f08a2c'); else for (const q of [-5, 7]) { curve(q, -12, q, -6, q, -1, 3, '#f08a2c'); curve(q - 2, -1, q + 3, -1, q + 8, 0, 4, '#f08a2c'); }
    if (b.fly) shape([[-2, -34], [-24, -44 - flap * 22], [-44, -42 - flap * 34], [-22, -26 - flap * 6]], '#8d97a8', 3, true); // the far wing
    shape([[-38, -30], [-20, -38], [6, -42], [24, -34], [24, -16], [4, -7], [-16, -12]], '#fff', 3, true);
    at(20, -44, () => { // head and beak
      oval(0, 0, 16, 15, '#fff', 3);
      const o = b.mouth * 9;
      shape([[11, 1 + o * 0.4], [32, 5 + o], [12, 9 + o]], '#e07a20', 2.5); shape([[10, -5], [30, -4 - o * 0.4], [38, 5 - o * 0.3], [28, 4], [11, 4]], '#f7a83a', 2.5);
      if (b.mood === 'pyorys') { ink(2.5); g.beginPath(); for (let i = 0; i < 18; i++) { const a = i * 0.6 + boil * 0.8, q = i / 18 * 7; g.lineTo(4 + Math.cos(a) * q, -3 + Math.sin(a) * q); } g.stroke(); } else if (b.mood === 'ilo') curve(-2, -2, 4, -10, 10, -2, 3); else {
        oval(4, -3, 6, b.mood === 'pelko' ? 8 : 6, '#ffe14d', 2.5); oval(6, -2, 2, 2.4, INK, 0);
        if (b.mood === 'viha') curve(-4, -12, 4, -9, 12, -6, 4.5); if (b.mood === 'suru') { curve(-4, -7, 3, -11, 11, -13, 3.5); oval(4, 9, 3, 4.5, '#8fd0e8', 1.5); }
      }
      if (b.hold) at(34, 12, b.hold);
    });
    if (b.fly) shape([[8, -32], [-10, -50 - flap * 26], [-38, -56 - flap * 44], [-20, -30 - flap * 8]], '#a9b3c4', 3, true); else shape([[14, -32], [-12, -34], [-42, -20], [-10, -14], [10, -18]], '#a9b3c4', 3, true);
  }, b.rot, b.sx * b.dir, b.sy);
}
function glide(b, x, y, d, e) { if (x !== b.x) b.dir = Math.sign(x - b.x); b.fly = 1; return to(b, { x, y }, d, e); }
function* cry(b, n = 3) { for (let i = 0; i < n; i++) { snd('lintu', 0.35, 0.65 + i * 0.05); b.mouth = 1; yield 0.13; b.mouth = 0; yield 0.09; } }
// Swoops in, takes what the hero holds and is gone: how the friends lose every bun.
function* swoop(b, n) {
  Object.assign(b, { x: view.L - 60, y: 90, show: true, mood: 'viha' }); snd('lintu', 0.4, 0.7);
  yield glide(b, n.x + 4, n.y - 26, 0.55, ease.in); n.hold = null; b.hold = bun(1); snd('suhahdus', 0.5); emit('karva', n.x + 20, n.y - 70, 4); n.mood = 'pelko'; n.puff = 1;
  yield glide(b, view.R + 80, 60, 0.7, ease.lin); n.puff = 0; b.show = false;
}

function outdoors(sky, ground, line) { // the sky, a few clouds and hills behind everything
  walls(sky, ground, line);
  for (let i = 0; i < 7; i++) { const x = lerp(view.L, view.R, (i + 0.2 + hash(i) * 0.6) / 7), y = lerp(Math.min(view.T + 40, 30), 96, hash(i + 9)); for (const [q, r] of [[-20, 13], [0, 19], [20, 14]]) oval(x + q, y - r * 0.4, r, r * 0.8, '#ffffff', 0); }
}
function hills(c, y, seed) { g.fillStyle = c; g.beginPath(); g.moveTo(view.L, FLOOR - 14); for (let x = view.L; x <= view.R + 20; x += 20) g.lineTo(x, y + Math.sin(x / 57 + seed) * 12 + Math.sin(x / 23 + seed) * 4); g.lineTo(view.R, FLOOR - 14); g.fill(); }
function grass(seed, c, y0 = FLOOR - 10) { ink(2.5, c); g.beginPath(); for (let i = 0; i < 70; i++) { const x = lerp(view.L, view.R, hash(seed + i)), y = lerp(y0, view.B, hash(seed + i + 300)); g.moveTo(x, y); g.lineTo(x + 3, y - 8); g.moveTo(x + 5, y); g.lineTo(x + 9, y - 6); } g.stroke(); }

// ---- 7 and 8, the yard
function drawFence() { for (let x = Math.floor(view.L / 30) * 30; x < view.R; x += 30) shape([[x + 2, FLOOR - 12], [x + 2, 160], [x + 15, 147], [x + 28, 160], [x + 28, FLOOR - 12]], '#e9c08a', 3); for (const y of [184, 254]) box(view.L - 9, y, view.R - view.L + 18, 11, 2, '#c99a63', 3); }
function drawTapPost(on) { box(-7, -58, 14, 58, 3, '#8a5a3c', 3); curve(4, -50, 26, -54, 27, -38, 11); curve(4, -50, 26, -54, 27, -38, 6, '#ffcf4d'); at(12, -62, () => { box(-13, -4, 26, 8, 4, '#d8483e', 3); }, on ? G.t * 6 : 0); }
function drawFlower(k) { const h = 26 + k * 108; curve(0, 0, wob(2, 2) - 8, -h / 2, 0, -h, 6, '#4f8a3c'); shape([[0, -h * 0.35], [20, -h * 0.35 - 14], [24, -h * 0.35 - 2]], '#5fa052', 2.5, true); shape([[0, -h * 0.55], [-20, -h * 0.55 - 14], [-24, -h * 0.55 - 2]], '#5fa052', 2.5, true); at(0, -h, () => { const r = 0.4 + k * 0.6; for (let i = 0; i < 9; i++) oval(Math.cos(i * 0.698) * 15 * r, Math.sin(i * 0.698) * 15 * r, 8 * r, 8 * r, '#ffd23f', 2.5); oval(0, 0, 11 * r, 11 * r, '#8a4a1f', 2.5); }); }
function drawBall() { oval(0, 0, 15, 15, '#fff', 3); shape([[0, -7], [6, -2], [4, 5], [-4, 5], [-6, -2]], INK, 0); for (let i = 0; i < 5; i++) { const a = i * 1.257 - 1.57; curve(Math.cos(a) * 7, Math.sin(a) * 7, Math.cos(a) * 10, Math.sin(a) * 10, Math.cos(a) * 14, Math.sin(a) * 14, 2); } }
function drawGnome(f) { // f: 0 a statue, 1 looks back, 2 its tongue is out
  shape([[-16, 0], [-14, -26], [14, -26], [16, 0]], '#3f7fc4', 3); oval(0, -32, 13, 12, '#f2c9a8', 3); shape([[-14, -34], [2, -72], [14, -34]], '#d8483e', 3);
  shape([[-13, -31], [13, -31], [8, -14], [0, -6], [-8, -14]], '#fff', 3, true); for (const x of [-5, 5]) oval(x + (f ? -2 : 0), -34, f ? 2.6 : 1.8, f ? 3 : 1.8, INK, 0); oval(0, -30, 3.5, 3, '#e8a090', 2); if (f === 2) shape([[-4, -24], [4, -24], [1, -13], [-3, -13]], '#e8788a', 2.5);
}
function drawSnail(p) { shape([[-22, 0], [-14, -8], [12, -8], [16, -22], [24, -22], [26, 0]], '#e6c98f', 3, true); curve(19, -20, 18, -28, 15 + wob(2, 1.5), -33, 2.5); curve(23, -20, 25, -28, 28 + wob(3, 1.5), -32, 2.5); oval(-4, -16, 15, 14, '#c9774f', 3); ink(2.5); g.beginPath(); for (let i = 0; i < 24; i++) { const a = i * 0.5, q = i / 24 * 11; g.lineTo(-4 + Math.cos(a) * q, -16 + Math.sin(a) * q); } g.stroke(); if (p.medal) oval(20, -8, 6, 6, '#ffd23f', 2.5); }
function drawPlank(t) { shape([[-13, 0], [0, -24], [13, 0]], '#c99a63', 3); at(0, -24, () => { box(-66, -5, 132, 9, 3, '#46bdb4', 3); }, t * 0.3); }
function drawTable(b) { curve(-30, view.T - 90, -30, -40, -28, 0, 2); curve(30, view.T - 90, 30, -40, 28, 0, 2); box(-36, -2, 72, 9, 2, '#8a5a3c', 3); if (b) at(0, -18, () => drawBun(1)); }
function drawFork2() { for (const [w, c] of [[17, INK], [11, '#8a5a3c']]) { curve(0, 0, 0, -30, 0, -46, w, c); curve(0, -44, -18, -56, -20, -88, w - 2, c); curve(0, -44, 18, -56, 20, -88, w - 2, c); } }
function drawPants() { shape([[-22, -10], [22, -10], [24, 10], [7, 12], [0, 3], [-7, 12], [-24, 10]], '#fff', 3); g.fillStyle = '#e8686a'; for (const [x, y] of [[-13, 0], [12, 1], [0, -4]]) { g.beginPath(); g.arc(x, y, 3.2, 0, 7); g.fill(); } }

// ---- 9 and 10, the bus stop and the bus
function drawBin(open) { shape([[-20, -52], [20, -52], [16, 0], [-16, 0]], '#5fa052', 3); for (const x of [-8, 0, 8]) curve(x, -44, x, -26, x * 0.9, -8, 2.5, '#3f7a35'); at(-20, -54, () => box(-3, -7, 46, 9, 4, '#4f8a3c', 3), -open); }
function drawUmbrella(open) { curve(0, 0, 0, -30, 0, -58, 4); curve(0, 0, 1, 9, 9, 4, 4); if (open) { shape([[-46, -56], [-32, -84], [0, -96], [32, -84], [46, -56], [30, -62], [15, -56], [0, -62], [-15, -56], [-30, -62]], '#e8686a', 3); curve(-15, -57, -13, -80, 0, -95, 2); curve(15, -57, 13, -80, 0, -95, 2); } else shape([[-3, -14], [-8, -34], [0, -62], [8, -34], [3, -14]], '#e8686a', 3); }
function drawStopSign() { oval(0, 0, 25, 25, '#d8483e', 3.5); oval(0, 0, 20, 20, null, 2); box(-14, -5, 28, 10, 2, '#fff', 2); }
function drawGranny(p) { // p.nap: asleep, p.knit 0-1 how long the scarf is
  shape([[-24, 0], [-22, -46], [-8, -62], [12, -62], [24, -44], [26, 0]], '#a86fb0', 3, true); for (const x of [-9, 11]) oval(x, -2, 10, 5, INK, 0);
  if (p.knit) { const l = p.knit * 46; box(-16, -34, 15, l, 3, '#9d93b8', 3); for (let y = 7; y < l - 4; y += 9) curve(-14, -34 + y, -9, -32 + y, -3, -34 + y, 2, '#6f6588'); }
  curve(-20, -26, -6, -36, 6, -44, 2.5, '#8b93a3'); curve(12, -26, 0, -36, -12, -44, 2.5, '#8b93a3'); oval(-14, -30, 5, 5, '#f2c9a8', 2.5); oval(6, -30, 5, 5, '#f2c9a8', 2.5);
  at(0, -76, () => { oval(0, 0, 19, 18, '#f2c9a8', 3); shape([[-20, 0], [-19, -18], [0, -24], [19, -18], [20, 0], [10, -10], [-10, -10]], '#e6e2ee', 3, true); oval(2, -27, 9, 8, '#e6e2ee', 3); for (const x of [-9, 5]) { oval(x, 0, 6.5, 6.5, '#fff', 2.5); if (p.nap) curve(x - 4, 1, x, 4, x + 4, 1, 2); else oval(x - 2, 1, 2, 2, INK, 0); } curve(-6, 11, -1, p.nap ? 11 : 14, 5, 11, 2.5); });
}
function drawBus(faces) { // its nose to the left; 0, 0 is under its middle
  box(-190, -190, 380, 172, 22, '#ffb02e', 4); box(-190, -72, 380, 14, 0, '#d8483e', 3);
  for (let i = 0; i < 4; i++) { const x = -92 + i * 68; box(x, -168, 56, 64, 8, '#cfe6f5', 3.5); if (faces && faces[i]) { g.save(); g.beginPath(); g.rect(x + 2, -166, 52, 60); g.clip(); at(x + 27, -104, faces[i], 0, 0.62); g.restore(); } }
  box(-160, -168, 54, 148, 6, '#8a4a1f', 3.5); curve(-133, -166, -133, -90, -133, -22, 3); box(-194, -168, 24, 70, 6, '#cfe6f5', 3.5); oval(-184, -44, 8, 8, '#fff6a8', 3);
  for (const x of [-70, 120]) { oval(x, -14, 27, 27, '#39313f', 4); at(x, -14, () => { oval(0, 0, 11, 11, '#c8ced8', 3); curve(-8, 0, 0, 0, 8, 0, 3); }, G.t * 5); }
}
function drawHandbag() { curve(-12, -8, 0, -34, 12, -8, 5, '#6d4630'); box(-20, -10, 40, 28, 7, '#a93a33', 3); oval(0, -9, 5, 4, '#ffd23f', 2.5); }
function drawSeat() { box(-42, -92, 84, 92, 16, '#3f7fc4', 3.5); box(-34, -84, 68, 34, 10, '#5a9ad8', 2.5); box(-30, -98, 60, 10, 5, '#c8ced8', 3); }
function drawDog() { oval(0, -18, 24, 22, '#c98a4f', 3); for (const s of [-1, 1]) shape([[s * 18, -34], [s * 32, -28], [s * 30, -4], [s * 20, -12]], '#8a5a3c', 3, true); for (const x of [-8, 8]) oval(x, -24, 3, 3.6, INK, 0); oval(0, -12, 12, 9, '#f2dcc0', 2.5); oval(0, -17, 5, 4, INK, 0); shape([[-5, -6], [5, -6], [4, 7], [-4, 7]], '#e8788a', 2.5, true); }

// ---- 11, the bakery
function drawSack(k) { at(0, 0, () => { shape([[-24, 0], [-27, -34], [-17, -58], [17, -58], [27, -34], [24, 0]], '#f4ead6', 3, true); shape([[-15, -56], [-20, -70], [20, -70], [15, -56]], '#fffdf6', 3); curve(0, -14, -2, -28, 0, -42, 3, '#c99a63'); for (const y of [-22, -31, -40]) { curve(0, y, -8, y - 3, -9, y - 9, 3, '#c99a63'); curve(0, y, 8, y - 3, 9, y - 9, 3, '#c99a63'); } }, k); }
function drawYeast() { box(-14, -30, 28, 30, 5, '#e8686a', 3); box(-16, -37, 32, 10, 3, '#fff6e2', 3); oval(0, -14, 8, 7, '#fff6e2', 2.5); for (const [x, y] of [[-3, -14], [3, -16], [1, -11]]) oval(x, y, 1.7, 1.7, '#c99a63', 0); }
function drawBowl(d, puff = 0, eyes = false) { // d: 0 empty, 1 flour, 2 dough
  if (d === 1) shape([[-36, -40], [-14, -58], [12, -60], [36, -40]], '#fffdf6', 3, true);
  if (d === 2) { shape([[-42, -34], [-46, -62 - puff * 40], [-20, -84 - puff * 70 + wob(1, 2)], [20, -84 - puff * 70 + wob(2, 2)], [46, -62 - puff * 40], [42, -34]], '#f6dfae', 3, true); if (eyes) for (const x of [-9, 10]) { oval(x, -74 - puff * 30, 9, 10, '#fff', 3); oval(x, -74 - puff * 30, 2.4, 2.8, INK, 0); } }
  shape([[-46, -42], [46, -42], [34, -4], [18, 0], [-18, 0], [-34, -4]], '#5aa6d6', 3.5); curve(-34, -28, 0, -20, 36, -28, 4, '#fff');
}
function drawPin() { box(-42, -4, 84, 8, 4, '#8a5a3c', 3); box(-28, -11, 56, 22, 8, '#e9c08a', 3); }
function drawBaguette() { shape([[-34, 4], [-26, -6], [26, -7], [36, 2], [26, 8], [-26, 9]], '#d98e43', 3, true); for (const x of [-16, -2, 12]) curve(x, 4, x + 3, -1, x + 8, -4, 2.5, '#8a4a1f'); }
function drawBasket() { for (const [x, r] of [[-11, -1.75], [0, -1.55], [11, -1.35]]) at(x, -46, drawBaguette, r); shape([[-24, -36], [24, -36], [18, 0], [-18, 0]], '#c99a63', 3); curve(-21, -24, 0, -22, 21, -24, 2.5, '#8a5a3c'); curve(-20, -12, 0, -10, 19, -12, 2.5, '#8a5a3c'); }
function drawOven(p) { // p.heat 0-1, p.bulge 0-1, p.open 0-1
  const q = p.bulge * wob(4, 3); at(q, 0, () => { box(-48, -128, 96, 128, 10, '#8b93a3', 4); box(-36, -86, 72, 62, 8, mix('#3b2a2a', '#ff9a3d', p.heat), 3.5); if (p.dough) oval(0, -42, 26 + p.bulge * 14, 14 + p.bulge * 20, '#f6dfae', 3); if (p.open < 0.5) for (const x of [-18, 0, 18]) curve(x, -80, x, -55, x, -30, 2.5); for (const x of [-26, -8, 10]) oval(x, -108, 6, 6, '#fff6e2', 2.5); oval(30, -108, 8, 8, p.heat > 0.5 ? '#ffd23f' : '#6b7487', 2.5); if (p.open) box(-38, -22, 76, 12 + p.open * 8, 3, '#6b7487', 3.5); }, 0, 1 + p.bulge * 0.12, 1 + p.bulge * 0.06);
}
function drawFlame() { for (const [r, c] of [[1, '#f2703a'], [0.55, '#ffd23f']]) shape([[-22 * r, 0], [-26 * r, -22 * r], [-8 * r, -30 * r + wob(1, 3)], [-4 * r, -58 * r + wob(2, 4)], [14 * r, -30 * r], [26 * r, -20 * r + wob(3, 3)], [20 * r, 0]], c, r === 1 ? 3 : 0, true); }

// ---- 12, the roof
function drawVane(r) { curve(0, 0, 0, -60, 0, -124, 6, INK); at(0, -128, () => { shape([[-34, -4], [22, -4], [22, -11], [40, 0], [22, 11], [22, 4], [-34, 4], [-42, 10], [-42, -10]], '#ffcf4d', 3); shape([[-14, -5], [-20, -26], [-8, -20], [2, -24], [4, -38], [14, -34], [18, -24], [10, -5]], '#d8483e', 3, true); }, 0, Math.cos(r) || 0.01, 1); }
function drawAerial(b) { curve(0, 0, 0, -50, b * 40, -100, 4); for (const [y, l] of [[-62, 24], [-78, 18], [-94, 12]]) { const x = b * 40 * Math.pow(-y / 100, 2); curve(x - l, y, x, y + b * 6, x + l, y, 3.5); } }
function drawChimney() { box(-38, -84, 76, 90, 2, '#b8574f', 4); for (let y = -68; y < 0; y += 18) curve(-36, y, 0, y, 36, y, 2, '#8c3f39'); for (let i = 0; i < 8; i++) { const x = -26 + (i % 2) * 18 + (i % 4 > 1 ? 24 : 0), y = -68 + Math.floor(i / 2) * 18; curve(x, y, x, y + 9, x, y + 18, 2, '#8c3f39'); } box(-44, -94, 88, 14, 3, '#7c3a35', 4); }
function drawNest(p) { // three chicks; p.peep 0-1 how loudly, p.sad
  for (const [i, x] of [[0, -21], [1, 0], [2, 21]]) at(x, -20 - Math.abs(Math.sin(G.t * 6 + i)) * 4 * p.peep, () => {
    oval(0, -10, 12, 14, '#e4e0ea', 3); for (const s of [-1, 1]) oval(s * 4.5 - 1, -13, 3.6, p.sad ? 5 : 3.6, '#fff', 2); for (const s of [-1, 1]) oval(s * 4.5 - 2, -12, 1.5, 1.9, INK, 0);
    const o = p.peep * (0.4 + 0.6 * Math.abs(Math.sin(G.t * 9 + i * 2))); shape([[-6, -7], [0, -9 - o * 4], [6, -7], [0, -5 + o * 9]], '#f7a83a', 2.5);
  });
  shape([[-44, -24], [44, -24], [34, 0], [-34, 0]], '#8a5a3c', 3, true); ink(2.5, '#5e3b26'); g.beginPath(); for (let i = 0; i < 16; i++) { const x = (hash(i + 3) - 0.5) * 66, y = -20 + hash(i + 40) * 16; g.moveTo(x, y); g.lineTo(x + 16, y - 5 + hash(i) * 10); } g.stroke();
}
