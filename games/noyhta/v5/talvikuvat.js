// The drawings of the winter scenes (19-24): the yeti, and what stands on the frozen shore, on the
// slope, in the cave, behind the snow fort, in the sauna and on the fell.
'use strict';
// The yeti, thief of the fourth chapter. x, y is where its feet stand; armL is the far arm and armR
// the near one, 0 straight out and up from there; hat: the knitted hat it gets at the end.
const newYeti = (x, y, o) => ({ x, y, dir: -1, rot: 0, sx: 1, sy: 1, walk: 0, armL: -0.6, armR: -0.6, mouth: 0, mood: 'virne', hold: null, hat: 0, snow: 0, tint: '#f4f8ff', show: true, ...o });
function shaggy(x, y, rx, ry, c, n = 22, seed = 0) { // an oval with a ragged edge
  const p = []; for (let i = 0; i < n * 2; i++) { const a = i / n * Math.PI, k = i % 2 ? 1.1 + hash(i + seed) * 0.08 : 0.94; p.push([x + Math.cos(a) * rx * k + wob(i, 0.6), y + Math.sin(a) * ry * k + (i % 2 ? 3 : 0)]); }
  shape(p, c, 3.2);
}
function yetiArm(s, a, c) { const x = s * 34, hx = s * (36 + Math.cos(a) * 38), hy = -66 - Math.sin(a) * 42; for (const [w, q] of [[25, INK], [19, c]]) curve(x, -70, s * 58, -62 - Math.sin(a) * 12, hx, hy, w, q); oval(hx, hy, 11, 10, '#8db3dc', 3); return [hx, hy]; }
function yetiFace(o) { // around 0, 0
  oval(0, 0, 27, 24, '#8db3dc', 3);
  for (const [x, r] of [[-7, 8], [12, 9]]) {
    if (o.mood === 'ilo' || o.mood === 'uni') { const q = o.mood === 'ilo' ? -9 : 4; curve(x - r, -5, x, -5 + q, x + r, -5, 3.5); continue; }
    oval(x, -5, r, r * (o.mood === 'pelko' ? 1.3 : 1), '#fff', 3);
    if (o.mood === 'pyorys') { ink(2); g.beginPath(); for (let i = 0; i < 20; i++) { const a = i * 0.6 + boil * 0.8, q = i / 20 * r * 0.8; g.lineTo(x + Math.cos(a) * q, -5 + Math.sin(a) * q); } g.stroke(); continue; }
    oval(x + (o.mood === 'pelko' ? 0 : 2.5), -4, 3, 3.4, INK, 0);
    const up = { virne: x < 0 ? [-15, -10] : [-10, -15], viha: x < 0 ? [-16, -9] : [-9, -16], suru: x < 0 ? [-12, -18] : [-18, -12] }[o.mood]; if (up) curve(x - r, up[0], x, (up[0] + up[1]) / 2, x + r, up[1], 4.5);
  }
  if (o.mouth > 0.05) oval(4, 12, 6 + o.mouth * 7, 2 + o.mouth * 9, '#4a2348', 3); else curve(-8, 11, 4, { suru: 4, viha: 6, uni: 13 }[o.mood] || 18, 16, 10, 3);
  for (const x of [-3, 11]) shape([[x - 3, 12], [x + 3, 12], [x, 5]], '#fff', 2); // two teeth, pointing up
}
function drawYeti(o) {
  if (!o.show) return;
  at(o.x, o.y, () => {
    const st = Math.sin(o.walk); for (const s of [-1, 1]) oval(s * 20 + s * st * 7, -6 - Math.max(0, s * st) * 10, 19, 9, '#8db3dc', 3);
    yetiArm(-1, o.armL, o.tint); shaggy(0, -60, 44, 50, o.tint);
    const [hx, hy] = [36 + Math.cos(o.armR) * 38, -66 - Math.sin(o.armR) * 42]; if (o.hold) at(hx + 6, hy - 14, o.hold);
    yetiArm(1, o.armR, o.tint);
    at(4, -114, () => { for (const s of [-1, 1]) shape([[s * 14, -26], [s * 27, -44], [s * 28, -20]], '#e9d9b4', 3); shaggy(0, 0, 35, 32, o.tint, 18, 50); at(4, 4, () => yetiFace(o)); if (o.snow) shape([[-30, -16], [-30 - o.snow, -26 - o.snow * 2], [-14, -30 - o.snow * 4], [2, -29 - o.snow * 3], [16, -31 - o.snow * 4], [30 + o.snow, -25 - o.snow * 2], [30, -16], [2, -23]], '#fff', 3, true); if (o.hat) at(0, -24, drawHat, 0, 1.35 * o.hat); });
  }, o.rot, o.sx * o.dir, o.sy);
}
function drawSleeper(p) { // the yeti on its back, head to the right; p.legs 0-1 stretched out, p.sock 1-0
  const b = Math.sin(G.t * 1.8) * 3, fx = lerp(-34, -84, p.legs);
  for (const [w, c] of [[30, INK], [24, '#f4f8ff']]) curve(-30, -26, lerp(-60, -58, p.legs), lerp(-70, -24, p.legs), fx, -20, w, c);
  at(fx, -24, () => { // the soles
    for (const [x, y] of [[8, -8], [-3, 4]]) { oval(x, y, 15, 21, '#8db3dc', 3); for (let i = 0; i < 4; i++) oval(x - 11 + i * 7.5, y - 20 + Math.abs(i - 1.5) * 2 + (p.toes || 0) * Math.sin(G.t * 30 + i) * 4, 4.6, 5.4, '#a9c8ea', 2.5); }
    if (p.sock > 0.03) { g.save(); g.beginPath(); g.rect(-40, 28 - 62 * p.sock, 80, 70); g.clip(); shape([[-20, -16], [-10, -28], [8, -26], [16, -8], [14, 24], [-16, 26]], '#d8483e', 3, true); for (const y of [-10, 2, 14]) curve(-17, y, -2, y + 3, 14, y - 1, 3.5, '#fff6e2'); g.restore(); if (p.legs > 0.9 && !p.pull) curve(-17, 12, -34, 20, -30, 40, 2.5, '#d8483e'); }
  });
  shaggy(0, -44 - b / 2, 58, 42 + b, '#f4f8ff', 26, 9); at(62, -44, () => { for (const s of [-1, 1]) shape([[22, s * 12], [40, s * 22], [16, s * 24]], '#e9d9b4', 3); shaggy(0, 0, 33, 31, '#f4f8ff', 18, 50); at(-3, -4, () => yetiFace({ mood: p.mood || 'uni', mouth: p.mouth || Math.max(0, b / 9) }), 0.25); });
  if (p.bun !== false) at(0, -98 - b * 1.5, () => drawBun(1)); for (const [w, c] of [[21, INK], [15, '#f4f8ff']]) curve(34, -62, 38, -106 - b, 17, -96 - b * 1.5, w, c); oval(17, -96 - b * 1.5, 10, 9, '#8db3dc', 3);
}
function lump(x, y, w, h, c = '#fff', line = 3) { shape([[x - w, y + 4], [x - w * 0.8, y - h * 0.7], [x - w * 0.2, y - h * 1.15], [x + w * 0.5, y - h], [x + w, y - h * 0.3], [x + w * 0.9, y + 6]], c, line, true); } // a heap of snow
function snowfall(n = 26, v = 34) { g.fillStyle = 'rgba(255,255,255,.9)'; const w = view.R - view.L, h = view.B - view.T; for (let i = 0; i < n; i++) { const y = view.T + (hash(i + 7) * h + G.t * v * (0.7 + hash(i) * 0.7)) % h, x = view.L + hash(i + 60) * w + Math.sin(G.t + i) * 9; g.beginPath(); g.arc(x, y, 2 + hash(i + 3) * 2, 0, 7); g.fill(); } }
function snowland(sky, far, near = '#eef5fc') { outdoors(sky, near, '#a9c3dc'); hills(far, 205, 2); hills('#dbe8f5', 252, 5); curve(view.L, FLOOR - 14, W / 2, FLOOR - 13, view.R, FLOOR - 14, 3, '#a9c3dc'); strokes(61, 30, view.L, FLOOR, view.R, view.B, 22, 2.5, '#c3d6ea'); }
function drawPenguin(p = {}) { // p.flap 0-1
  const f = (p.flap || 0) * 18; for (const s of [-1, 1]) { oval(s * 9, -3, 10, 5, '#f7a83a', 2.5); shape([[s * 16, -44], [s * 32, -26 - f], [s * 18, -20]], '#2e3a52', 3, true); }
  oval(0, -32, 22, 30, '#2e3a52', 3); oval(3, -26, 14, 21, '#fff', 0); for (const x of [-4, 9]) { oval(x, -46, 5, 5.5, '#fff', 2); oval(x + 1.5, -46, 1.9, 2.2, INK, 0); } shape([[2, -42], [20, -38], [2, -34]], '#f7a83a', 2.5);
}
function drawSnowman(p = {}) { // p.blow 0-1 cheeks full, p.nose, p.angry, p.head: false when it has lost its head
  oval(0, -24, 29, 26, '#fff', 3); for (const y of [-32, -20]) oval(4, y, 2.8, 2.8, INK, 0); curve(-26, -32, -40, -42, -48, -56, 4, '#6d4630'); curve(26, -32, 40, -38, 50, -50, 4, '#6d4630'); if (p.head !== false) at(0, -60, () => drawSnowHead(p));
}
function drawSnowHead(p = {}) { const b = p.blow || 0; oval(0, 0, 21 + b * 8, 19 + b * 4, '#fff', 3); for (const x of [-8, 6]) { oval(x, -5, 2.8, 3.2, INK, 0); if (p.angry) curve(x - 6, x < 0 ? -14 : -9, x, -11, x + 6, x < 0 ? -9 : -14, 3); } if (p.nose !== false) shape([[-3, 0], [-24, 4], [-3, 7]], '#f08a2c', 2.5); if (b) oval(-13, 11, 4, 4, INK, 0); else curve(-10, 10, -2, 14, 7, 9, 2.5); box(-17, -24, 34, 6, 2, '#3a3048', 3); box(-11, -42, 22, 20, 3, '#3a3048', 3); }
function drawIcicle(h = 60, w = 11, c = '#c9ecfa') { shape([[-w, 0], [w, 0], [w * 0.35, h * 0.6], [0, h], [-w * 0.4, h * 0.5]], c, 3); curve(-w * 0.4, 6, -w * 0.3, h * 0.25, -w * 0.15, h * 0.42, 2.5, '#fff'); } // hangs from 0, 0
function drawLedge(shook) { // the cliff over the frozen shore, with its row of icicles
  shape([[150, 34], [190, 62], [250, 58], [312, 70], [334, 130], [326, 220], [340, FLOOR + 6], [view.R + 30, FLOOR + 6], [view.R + 30, view.T - 60], [170, view.T - 60]], '#a9cbe6', 4); curve(200, 30, 260, 20, 330, 34, 3, '#86aed0'); curve(350, 90, 344, 150, 352, 230, 3, '#86aed0'); for (const [x, h] of [[202, 24], [262, 34], [286, 20]]) at(x, 60, () => drawIcicle(h, 7)); if (!shook) at(232, 58, () => drawIcicle(66), wob(4, 0.01));
}
function drawIceHole() { oval(0, 0, 42, 15, '#2f6f9a', 4); curve(-24, -3, -8, -7, 6, -4, 2.5, '#8fd0e8'); }
function drawSpruce(bare) { box(-6, -14, 12, 18, 2, '#6d4630', 3); for (const [y, w] of [[-10, 36], [-34, 29], [-56, 21]]) { shape([[-w, y], [0, y - 38], [w, y]], '#3f7f5f', 3); if (!bare) shape([[-w * 0.62, y - 13], [0, y - 38], [w * 0.62, y - 13], [w * 0.2, y - 17], [-w * 0.2, y - 11]], '#fff', 2.5); } }
function drawGate(w, ok) { for (const s of [-1, 1]) { curve(s * w, 0, s * w, -20, s * w, -46, 4.5); shape([[s * w, -46], [s * (w - 26), -37], [s * w, -28]], ok ? '#ffd23f' : '#d8483e', 3); } }
function drawSledge() { for (const s of [-1, 1]) curve(s * 30, 0, s * 38, 8, s * 30, 13, 5); shape([[-46, -22], [46, -22], [40, 6], [-40, 6]], '#d8483e', 3.5); curve(-42, -9, 0, -5, 42, -9, 3, '#fff6e2'); }
function drawBat(p) { at(0, 0, () => { for (const s of [-1, 1]) if (p.fly) shape([[s * 6, 14], [s * 30, 2 + Math.sin(G.t * 24) * 14], [s * 42, 16 + Math.sin(G.t * 24) * 18], [s * 24, 22], [s * 8, 26]], '#6b5a78', 3); else shape([[s * 3, 4], [s * 18, 12], [s * 11, 36], [s * 2, 34]], '#6b5a78', 3, true); oval(0, 20, 11, 14, '#8a7596', 3); oval(0, 36, 12, 11, '#8a7596', 3); for (const s of [-1, 1]) { shape([[s * 4, 45], [s * 12, 57], [s * 12, 41]], '#8a7596', 2.5); oval(s * 5, 35, 3.4, p.wake ? 5 : 1.2, '#fff', 2); } if (p.hat) at(0, 46, drawHat, Math.PI, 0.8); }); }
function drawPotOnFire() { for (const x of [-16, 0, 16]) at(x, 4, () => { const h = 20 + wob(x, 5); shape([[-9, 0], [-7, -h * 0.6], [0, -h], [7, -h * 0.5], [9, 0]], x ? '#f2703a' : '#ffd23f', 2.5, true); }); curve(-30, 8, 0, 2, 30, 8, 8, '#6d4630'); shape([[-34, -46], [34, -46], [28, -14], [-28, -14]], '#4a4458', 3.5); oval(0, -46, 34, 8, '#7fae4a', 3); oval(-10 + wob(1, 2), -47, 4, 3, '#a9d070', 0); oval(12, -46 + wob(2, 1), 3, 2, '#a9d070', 0); }
function yetiHole(x) { at(x, FLOOR - 14, () => shape([[-30, 0], [-40, -40], [-66, -78], [-54, -88], [-34, -72], [-34, -104], [-24, -140], [-14, -122], [14, -122], [24, -140], [34, -104], [34, -72], [54, -88], [66, -78], [40, -40], [30, 0]], '#dff0fb', 4)); }
function drawYarn(r) { oval(0, -r, r, r, '#d8483e', 3); for (const k of [-0.5, 0, 0.5]) curve(-r * 0.8, -r + k * r, 0, -r * 1.7 + k * r, r * 0.8, -r + k * r, 2.2, '#a93a33'); }
function drawFort() { for (let row = 0; row < 2; row++) for (let i = -8; i < 14; i++) { const x = i * 46 + row * 23, y = 238 + row * 24; if (x > view.L - 50 && x < view.R + 4) box(x, y, 46, 25, 7, '#e4f0fb', 3); } for (let x = Math.floor(view.L / 92) * 92; x < view.R; x += 92) box(x + 23, 220, 46, 20, 7, '#f4f9ff', 3); }
function drawSnowball(r = 9) { oval(0, 0, r, r, '#fff', 3); curve(-r * 0.4, r * 0.4, 0, r * 0.7, r * 0.5, r * 0.3, 2, '#c3d6ea'); }
function drawStove(p) { box(-26, -FLOOR + view.T - 10, 18, FLOOR - view.T - 60, 2, '#4a4458', 3); box(-34, -62, 68, 56, 5, '#4a4458', 3.5); for (const x of [-26, 26]) box(x - 4, -8, 8, 10, 1, '#4a4458', 3); box(-19, -44, 38, 28, 4, mix('#2b2530', '#ff9a3a', p.heat), 3); if (p.heat > 0.4) for (const x of [-8, 6]) { const h = 14 + wob(x, 4); shape([[x - 7, -18], [x, -18 - h], [x + 7, -18]], '#ffd23f', 0, true); } for (const [x, y, r] of [[-24, -66, 11], [-6, -69, 12], [13, -67, 11], [27, -64, 9], [3, -78, 10]]) oval(x, y, r, r * 0.8, mix('#8a8496', '#e0705a', p.heat * 0.7), 3); }
function drawLog() { box(-24, -9, 48, 18, 8, '#a9724a', 3); oval(24, 0, 6, 9, '#f0d3a4', 3); oval(24, 0, 2.4, 4, null, 1.5); }
function drawBucket(ladle) { if (ladle) { curve(4, -26, 18, -48, 30, -62, 5); curve(4, -26, 18, -48, 30, -62, 2.4, '#e9c08a'); } shape([[-26, -34], [26, -34], [21, 4], [-21, 4]], '#d9a066', 3); oval(0, -34, 26, 7, '#8fd0e8', 3); curve(-24, -20, 0, -15, 24, -20, 3, '#8a5a3c'); }
function drawLadle(full) { curve(-30, -4, -10, -2, 8, 0, 5); curve(-30, -4, -10, -2, 8, 0, 2.4, '#e9c08a'); shape([[6, -6], [30, -6], [26, 9], [10, 9]], '#c98f3f', 3); if (full) oval(18, -6, 11, 3, '#8fd0e8', 2); }
function drawWhisk() { curve(0, 22, 0, 8, 0, 0, 7, INK); curve(0, 22, 0, 8, 0, 0, 3.6, '#e9d9b4'); for (let i = 0; i < 13; i++) { const a = -1.57 + (i % 5 - 2) * 0.33, r = 12 + Math.floor(i / 5) * 13; oval(Math.cos(a) * r, Math.sin(a) * r, 9, 6, i % 2 ? '#5fa052' : '#7aba62', 2.2, a); } }
function drawTowel(w = 0) { shape([[-17, 0], [17, 0], [18 + w * 8, 54], [-15 + w * 14, 56]], '#fff6e2', 3); for (const y of [38, 46]) curve(-15 + w * 9, y, 0, y + 2, 17 + w * 6, y - 1, 3.5, '#d8483e'); }
function drawBackpack(open) { box(-25, -46, 50, 48, 13, '#5a7fbf', 3.5); box(-17, -24, 34, 21, 6, '#7a9cd6', 3); for (const s of [-1, 1]) curve(s * 26, -36, s * 36, -20, s * 26, -6, 5); if (open) { oval(0, -46, 21, 6, '#2b2530', 3); shape([[-22, -48], [-28, -66], [14, -68], [20, -50]], '#46689f', 3, true); } else { shape([[-26, -34], [-22, -52], [22, -52], [26, -34], [0, -28]], '#46689f', 3, true); box(-5, -36, 10, 12, 3, '#ffcf4d', 2.5); } }
function drawNeedles() { drawYarn(17); for (const s of [-1, 1]) { curve(s * -13, -8, s * 4, -28, s * 18, -46, 4.5); curve(s * -13, -8, s * 4, -28, s * 18, -46, 2, '#e9d9b4'); oval(s * 18, -47, 4, 4, '#ffcf4d', 2.5); } }
function drawReindeer(p = {}) { // to the right; p.chew
  for (const x of [-22, -12, 12, 22]) curve(x, -26, x, -12, x + 1, 0, 6, '#6d4630'); oval(0, -38, 34, 19, '#a9724a', 3); oval(-33, -46, 6, 5, '#fff6e2', 2.5); at(36, -62, () => { curve(-12, 18, -6, 6, -2, 0, 16, INK); curve(-12, 18, -6, 6, -2, 0, 10.5, '#a9724a'); for (const s of [-1, 1]) { curve(s * 5, -10, s * 20, -22, s * 14, -48, 4.5, '#6d4630'); curve(s * 14, -26, s * 26, -30, s * 28, -40, 4, '#6d4630'); } oval(4, 0, 16, 12, '#a9724a', 3); oval(4, -4, 4.5, 5, '#fff', 2.5); oval(5.5, -3, 1.9, 2.3, INK, 0); oval(18, 4 + (p.chew ? Math.sin(G.t * 16) * 1.5 : 0), 7, 6, '#d8483e', 3); });
}
function drawAurora(k) { // k 0-1 how much it has been stirred
  for (const [y, c, s] of [[18, '#6ff0b0', 0], [48, '#8fd0ff', 2], [76, '#d79cf0', 4]]) { g.globalAlpha = 0.5; g.fillStyle = c; g.beginPath(); for (let x = view.L; x <= view.R + 12; x += 12) g.lineTo(x, y + Math.sin(x / 48 + G.t * (0.5 + k * 5) + s) * (12 + k * 16)); for (let x = view.R + 12; x >= view.L; x -= 12) g.lineTo(x, y + 40 + Math.sin(x / 40 + G.t * 0.6 + s) * 14); g.fill(); } g.globalAlpha = 1;
}
function drawUfo() { oval(0, -16, 24, 22, 'rgba(180,240,220,.75)', 3.5); oval(0, -17, 10, 11, '#8fdc6a', 3); for (const x of [-4, 5]) oval(x, -20, 3.2, 4, INK, 0); oval(0, 0, 56, 15, '#c8ced8', 4); for (let i = 0; i < 5; i++) oval(-38 + i * 19, 3, 4.5, 4, Math.floor(G.t * 6 + i) % 2 ? '#ffd23f' : '#f2703a', 2.5); }
