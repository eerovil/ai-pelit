// The drawings of the sea scenes (13-18): the octopus, and what stands on the beach, floats, lies
// on the sea floor, in the whale's belly and on the small island.
'use strict';
// The octopus, thief of the third chapter. x, y is under its arms; up: 0-1 the arms in the air.
const newOcto = (x, y, o) => ({ x, y, dir: -1, rot: 0, sx: 1, sy: 1, up: 0, mouth: 0, mood: 'virne', hold: null, show: true, ...o });
function drawOcto(o) {
  if (!o.show) return;
  at(o.x, o.y, () => {
    for (const [w, c] of [[12.5, INK], [7, '#f0824a']]) for (let i = 0; i < 6; i++) {
      const s = i < 3 ? -1 : 1, k = i % 3, wv = Math.sin(G.t * 4 + i * 1.3) * 4;
      curve(s * (5 + k * 7), -28, s * (14 + k * 16), lerp(2 - k * 4, -22 - k * 8, o.up), s * (17 + k * 14), lerp(-4 - k * 7, -62 - k * 7, o.up) + wv, w, c);
    }
    oval(0, -56, 31, 33, '#f0824a', 3.5); g.fillStyle = '#c95a2c'; for (const [x, y, r] of [[-17, -74, 4], [-8, -82, 3], [14, -80, 4.5], [22, -68, 3]]) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
    for (const [x, r] of [[-7, 10], [14, 11]]) {
      if (o.mood === 'ilo') { curve(x - r, -52, x, -66, x + r, -52, 3.5); continue; }
      oval(x, -56, r, r * (o.mood === 'pelko' ? 1.3 : 1.05), '#fff', 3);
      if (o.mood === 'pyorys') { ink(2); g.beginPath(); for (let i = 0; i < 20; i++) { const a = i * 0.6 + boil * 0.8, q = i / 20 * r * 0.8; g.lineTo(x + Math.cos(a) * q, -56 + Math.sin(a) * q); } g.stroke(); continue; }
      g.fillStyle = INK; g.fillRect(x + 1 - (o.mood === 'pelko' ? 3 : 6), -57, o.mood === 'pelko' ? 6 : 12, 4.5); // a flat pupil
      if (o.mood === 'virne') curve(x - r, x < 0 ? -69 : -63, x, -66, x + r, x < 0 ? -63 : -69, 4.5); if (o.mood === 'suru') curve(x - r, x < 0 ? -64 : -71, x, -69, x + r, x < 0 ? -71 : -64, 4);
    }
    if (o.mouth > 0.05) oval(4, -36, 7, 2 + o.mouth * 7, '#5a2038', 3); else curve(-5, -37, 4, o.mood === 'suru' ? -43 : -31, 13, -38, 3);
    if (o.hold) { curve(20, -30, 40, -24, 44, -44, 12.5); curve(20, -30, 40, -24, 44, -44, 7, '#f0824a'); at(46, -58, o.hold); }
  }, o.rot, o.sx * o.dir, o.sy);
}
function drawTentacle(h, hold) { // one arm straight up from the water, h high
  const w = wob(2, 3); for (const [q, c] of [[21, INK], [15, '#f0824a']]) { g.beginPath(); g.moveTo(0, 20); g.bezierCurveTo(-22, -h * 0.4, 24 + w, -h * 0.6, 0, -h); ink(q, c); g.stroke(); curve(0, -h, -12, -h - 18, -20, -h - 4, q - 3, c); }
  for (let i = 1; i < 5; i++) oval(-4 + i % 2 * 3, -h * i / 5.5, 3, 3, '#ffd0b0', 0); if (hold) at(-20, -h - 14, hold);
}
function drawInk(k) { g.globalAlpha = clamp(2 - 2 * k, 0, 1) * 0.92; for (let i = 0; i < 9; i++) oval((hash(i) - 0.5) * 190 * k, (hash(i + 20) - 0.5) * 130 * k, 22 + 34 * k, 20 + 28 * k, '#3a3048', 0); g.globalAlpha = 1; }

// ---- 13, the beach
function drawDuck(k) { // the rubber duck to ride on: k 0 flat, 1 blown up
  const h = 7 + k * 17, x = lerp(58, 40, k), y = lerp(-8, -58, k);
  oval(0, -h, 54, h, '#ffd23f', 3.5); if (k > 0.6) oval(-6, -h - 6, 27, 8, '#c99a2a', 3);
  if (k > 0.2) curve(38, -h, 44, y / 2, x, y + 10, 20, '#ffd23f'); oval(x, y, 15 + k * 2, 8 + k * 8, '#ffd23f', 3); shape([[x + 12, y - 4], [x + 29, y + 2], [x + 11, y + 6]], '#f08a2c', 3);
  if (k > 0.9) oval(x + 5, y - 4, 3, 3.6, INK, 0); else { curve(x, y - 5, x + 4, y - 1, x + 8, y + 3, 2.5); curve(x + 8, y - 5, x + 4, y - 1, x, y + 3, 2.5); }
}
function drawSpade() { curve(0, -62, 0, -36, 0, -12, 6, '#c99a63'); box(-10, -68, 20, 8, 4, '#c99a63', 2.5); shape([[-12, -18], [12, -18], [11, 4], [0, 14], [-11, 4]], '#e8686a', 3); }
function drawCastle(k) { // k: how badly it has fallen in
  at(0, 0, () => { for (const x of [-26, 26]) { shape([[x - 13, 0], [x - 11, -44], [x + 11, -44], [x + 13, 0]], '#e9c27a', 3); for (const q of [-8, 0, 8]) box(x + q - 3, -51, 6, 8, 1, '#e9c27a', 2.5); } shape([[-22, 0], [-20, -32], [20, -32], [22, 0]], '#f2d08e', 3); shape([[-8, 0], [-8, -12], [0, -19], [8, -12], [8, 0]], '#8a5a3c', 3, false); curve(26, -52, 26, -64, 26, -74, 3); shape([[27, -74], [45, -68], [27, -61]], '#e8686a', 2.5); }, 0, 1 + k * 0.35, 1 - k * 0.8);
}
function drawCrab(p) { // p.snap 0-1 how wide the claws are open
  for (const s of [-1, 1]) { for (let i = 0; i < 3; i++) curve(s * 14, -8, s * (24 + i * 3), -12 + i * 4 + wob(i + s, 1), s * (24 + i * 4), 0, 3); curve(s * 16, -14, s * 30, -18, s * 28, -32, 5); at(s * 28, -36, () => { shape([[-8, 4], [-9, -10], [-2, -16], [0, -4]], '#e2574c', 2.5, true); shape([[8, 4], [9, -10], [2, -16], [0, -4]], '#e2574c', 2.5, true); }, s * 0.2 + (p || 0) * 0.5 * s); curve(s * 6, -20, s * 7, -28, s * 7, -32, 3); oval(s * 7, -34, 5, 5, '#fff', 2.5); oval(s * 7, -34, 1.8, 2, INK, 0); }
  oval(0, -12, 21, 13, '#e2574c', 3); curve(-6, -8, 0, -4, 6, -8, 2.5);
}
function drawPump() { box(-20, -6, 40, 8, 3, '#6b7487', 3); box(-9, -40, 18, 36, 4, '#46bdb4', 3); curve(9, -8, 26, -12, 32, 2, 4); }
function drawPumpBar(k) { curve(0, -40, 0, -52, 0, -60 + k * 18, 5); curve(-16, -62 + k * 18, 0, -62 + k * 18, 16, -62 + k * 18, 7); }
function drawHeap() { shape([[-46, 4], [-34, -30], [-10, -56], [14, -58], [36, -30], [48, 4]], '#e9c27a', 3, true); }

// ---- 14 and 16, under the surface
function drawPuffer(k) { // k 0-1 how far it is blown up
  const r = 15 + k * 22; ink(3); g.beginPath(); for (let i = 0; i < 14; i++) { const a = i * 0.449; g.moveTo(Math.cos(a) * r, Math.sin(a) * r); g.lineTo(Math.cos(a) * (r + 4 + k * 7), Math.sin(a) * (r + 4 + k * 7)); } g.stroke();
  shape([[-r + 3, 0], [-r - 13, -9], [-r - 13, 9]], '#f7c948', 3); oval(0, 0, r, r * 0.94, '#f7c948', 3); for (const x of [2, 13]) { oval(x + k * 3, -5 - k * 3, 6 + k * 2, 6 + k * 2, '#fff', 2.5); oval(x + 2 + k * 3, -5 - k * 3, 2, 2.2, INK, 0); } oval(9 + k * 4, 6 + k * 5, 4, 3 + k * 2, '#5a2038', 2.5);
}
function drawEel(zap) { for (const [w, c] of [[17, INK], [11, zap ? '#ffe14d' : '#4f8a7a']]) { g.beginPath(); for (let i = 0; i <= 12; i++) g.lineTo(-44 + i * 7, Math.sin(i * 0.8 + G.t * 7) * 7); ink(w, c); g.stroke(); } const y = Math.sin(9.6 + G.t * 7) * 7; oval(42, y, 12, 10, zap ? '#ffe14d' : '#4f8a7a', 3); oval(45, y - 3, 4, 4, '#fff', 2.5); oval(46, y - 3, 1.6, 1.8, INK, 0); curve(40, y + 5, 46, y + 3, 52, y + 5, 2.5); }
function drawHook() { curve(0, -14, 0, -4, 0, 4, 4, '#dfe4ec'); g.beginPath(); g.arc(-6, 4, 6, 0, 2.9); ink(6.5); g.stroke(); g.beginPath(); g.arc(-6, 4, 6, 0, 2.9); ink(3, '#dfe4ec'); g.stroke(); oval(0, -14, 3, 3, '#dfe4ec', 2); }
function drawJelly2() { for (let i = 0; i < 5; i++) { const x = -16 + i * 8; curve(x, 4, x + Math.sin(G.t * 5 + i) * 7, 20, x, 36 + (i % 2) * 7, 3, '#b85fa8'); } shape([[-26, 6], [-25, -14], [-10, -28], [10, -28], [25, -14], [26, 6], [13, 1], [0, 7], [-13, 1]], '#f29ad8', 3); for (const x of [-7, 8]) { oval(x, -9, 5, 5.5, '#fff', 2.5); oval(x - 1, -8, 1.8, 2, INK, 0); } }
function drawUrchin() { ink(3.5); g.beginPath(); for (let i = 0; i < 18; i++) { const a = i * 0.349, l = 31 + hash(i) * 6; g.moveTo(Math.cos(a) * 14, Math.sin(a) * 14); g.lineTo(Math.cos(a) * l, Math.sin(a) * l); } g.stroke(); oval(0, 0, 18, 18, '#5b4a86', 3); for (const x of [-6, 7]) { oval(x, -3, 5, 5, '#fff', 2.5); oval(x - 1, -3, 1.8, 2, INK, 0); } }
function drawBubble(r) { oval(0, 0, r, r, 'rgba(220,244,255,.35)', 0); ink(2.5, '#eaf8ff'); g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke(); curve(-r * 0.6, -r * 0.2, -r * 0.55, -r * 0.6, -r * 0.15, -r * 0.7, 4, '#fff'); }
function helmets(n, m) { if (n.show) at(n.x, n.y, () => at(0, -64, () => drawBubble(60)), n.rot); if (m.show) at(m.x, m.y, () => at(m.dir * 6, -50, () => drawBubble(50)), m.rot); } // their air
function seabed(top, sand) { // light above, sand below, and weed
  walls(top, sand, mix(sand, '#2b2530', 0.4)); g.globalAlpha = 0.12; for (let i = 0; i < 5; i++) { const x = lerp(view.L, view.R, (i + 0.3) / 5); shape([[x, view.T], [x + 30, view.T], [x - 20, FLOOR - 16], [x - 80, FLOOR - 16]], '#fff', 0); } g.globalAlpha = 1;
  for (let i = 0; i < 9; i++) { const x = lerp(view.L, view.R, hash(i + 60)), h = 34 + hash(i + 80) * 56; curve(x, FLOOR - 12, x - 12, FLOOR - 12 - h / 2, x + 7, FLOOR - 12 - h, 8, '#3f8a6a'); }
}

// ---- 15, the wreck
function drawBell(k) { box(-5, -118, 10, 118, 3, '#6d4630', 3); box(-8, -124, 46, 9, 3, '#6d4630', 3); at(28, -114, () => { shape([[-15, 32], [-12, 10], [0, 0], [12, 10], [15, 32]], '#ffcf4d', 3); oval(0, 34, 5, 5, '#d99b2b', 2.5); }, k); }
function drawSword(b) { // the swordfish; its nose is at 0, 0 and points right
  at(b.x, b.y, () => { shape([[0, 0], [-46, -6], [-46, 5]], '#dfe4ec', 3); shape([[-118, -22], [-104, 0], [-118, 22], [-98, 7], [-98, -6]], '#3f6fae', 3); shape([[-80, -16], [-68, -36], [-60, -16]], '#3f6fae', 3); shape([[-44, 0], [-56, -17], [-80, -17], [-106, 0], [-80, 15], [-56, 14]], '#5a8fd0', 3, true); if (b.mood === 'pyorys') { ink(2.5); curve(-66, -8, -61, -3, -56, 2, 2.5); curve(-56, -8, -61, -3, -66, 2, 2.5); } else { oval(-60, -4, 6, 6, '#fff', 2.5); oval(-58, -4, 2, 2.2, INK, 0); curve(-68, -14, -60, -13, -52, -8, 4); } curve(-58, 8, -53, 5, -47, 7, 2.5); }, b.rot, b.dir || 1, 1);
}
function drawChest(open, lock) { box(-36, -30, 72, 30, 3, '#8a5a3c', 3.5); for (const x of [-24, 24]) box(x - 4, -30, 8, 30, 0, '#ffcf4d', 2.5); at(-36, -30, () => { shape([[0, 0], [2, -18], [14, -26], [58, -26], [70, -18], [72, 0]], '#a06a45', 3.5); for (const x of [12, 60]) box(x - 4, -25, 8, 25, 0, '#ffcf4d', 2.5); }, -open); if (lock) { oval(0, -30, 7, 8, null, 4); box(-9, -28, 18, 16, 3, '#c8ced8', 3); oval(0, -20, 2.4, 3.4, INK, 0); } }
function drawClam(k) { // k 0-1 how wide it gapes
  const top = -0.1 - k * 0.75; if (k > 0.15) { oval(0, -12, 34, 10 + k * 6, '#f2a0b0', 2.5); oval(8, -16, 8, 8, '#fff', 2.5); }
  shape([[-40, -10], [-26, 0], [26, 0], [42, -10], [28, -16], [14, -9], [0, -17], [-14, -9], [-28, -16]], '#b99ad8', 3.5); at(-38, -10, () => { shape([[0, 0], [10, -22], [38, -32], [66, -22], [80, 0], [66, 5], [52, -2], [38, 6], [24, -2], [10, 5]], '#cbb0e6', 3.5); for (const x of [22, 38, 54]) curve(x, -2, x, -14, x * 0.5 + 19, -27, 2.5, '#8f72b0'); for (const x of [28, 48]) { oval(x, -31, 5.5, 5.5, '#fff', 2.5); oval(x, -31, 2, 2, INK, 0); } }, top);
}
function drawSeahorse() { g.beginPath(); g.moveTo(2, -62); g.bezierCurveTo(-26, -44, 26, -26, 2, -8); g.bezierCurveTo(-8, 2, -20, -6, -10, -13); ink(21); g.stroke(); ink(15, '#5fc0a0'); g.stroke(); shape([[14, -44], [30, -52], [28, -32]], '#8fe0c4', 2.5); oval(-3, -72, 14, 13, '#5fc0a0', 3); box(-32, -73, 22, 9, 4, '#5fc0a0', 3); oval(-5, -75, 4.5, 4.5, '#fff', 2.5); oval(-6, -75, 1.8, 2, INK, 0); for (const x of [-10, -2, 6]) curve(x, -84, x, -90, x + 3, -94, 3); }

// ---- 17, inside the whale
function drawBarrel(r) { at(0, -26, () => { shape([[-20, -26], [20, -26], [26, 0], [20, 26], [-20, 26], [-26, 0]], '#a06a45', 3.5, false); for (const y of [-15, 13]) curve(-24, y, 0, y + 3, 24, y, 5, '#6b7487'); curve(-8, -24, -10, 0, -8, 24, 2, '#6d4630'); curve(8, -24, 10, 0, 8, 24, 2, '#6d4630'); }, r); }
function drawUvula(a) { at(0, 0, () => { const l = 136 - view.T; curve(0, -8, 0, l / 2, 0, l, 31); curve(0, -8, 0, l / 2, 0, l, 24, '#f2708e'); oval(0, l + 8, 22, 26, '#f2708e', 3.5); curve(-9, l - 1, -13, l + 8, -9, l + 17, 4, '#ffc0d0'); }, a); } // hangs from 0, 0 at the top of the picture
function drawPepper(tilt = 0) { at(0, -24, () => { box(-14, -22, 28, 46, 6, '#6d4630', 3.5); oval(0, -28, 13, 11, '#8a5a3c', 3.5); oval(0, -42, 5, 5, '#ffcf4d', 2.5); curve(-7, -10, -7, 4, -7, 16, 3, '#a9805f'); }, tilt); }
function drawOldMan(p) { // on his crate, with the paper; p.paper 0-1 held up
  box(-24, -26, 48, 26, 3, '#c99a63', 3.5); curve(-24, -13, 0, -13, 24, -13, 2.5, '#8a5a3c'); for (const x of [-12, 6]) { curve(x, -28, x - 14, -24, x - 14, -4, 8, '#3f5f8a'); oval(x - 18, -3, 9, 5, INK, 0); } shape([[-18, -26], [-16, -62], [16, -62], [20, -26]], '#ffd23f', 3.5, true);
  at(0, -76, () => { oval(0, 0, 16, 16, '#f2c9a8', 3); shape([[-17, 2], [-15, 22], [0, 32], [15, 22], [17, 2], [0, 10]], '#fff', 3, true); shape([[-24, -8], [-15, -12], [-10, -27], [12, -27], [16, -12], [25, -8]], '#ffd23f', 3); for (const x of [-8, 5]) oval(x, -2, 2.4, 2.8, INK, 0); });
  at(-14, -48 - p.paper * 26, () => { shape([[-24, -18], [0, -14], [24, -18], [24, 18], [0, 22], [-24, 18]], '#f4f1ea', 3); curve(0, -14, 0, 4, 0, 22, 2); for (const y of [-6, 1, 8]) { curve(-19, y, -11, y + 1, -4, y + 1, 2, '#8b93a3'); curve(5, y + 1, 12, y + 1, 19, y, 2, '#8b93a3'); } }, 0.05);
}

// ---- 18, the island
function drawPalm(b) { const x = b * 26; for (const [w, c] of [[21, INK], [15, '#b98a62']]) curve(0, 0, -16, -70, x, -146, w, c); for (let i = 1; i < 6; i++) curve(-13 + i * 0.6 + (b * i * i) * 0.4, -i * 24, -7, -i * 24 + 4, 1 + (b * i * i) * 0.6, -i * 24, 2.5, '#8a5a3c'); }
function drawLeaves() { for (const [a, l] of [[-2.9, 70], [-2.4, 58], [-0.75, 58], [-0.25, 70], [0.25, 50], [2.9, 52]]) at(0, 0, () => shape([[0, 0], [l * 0.4, -15], [l, 5], [l * 0.75, 6], [l * 0.55, 1], [l * 0.35, 8]], '#5fa052', 3, false), a, 1, Math.cos(a) < 0 ? -1 : 1); }
function drawNut(half) { if (half) { g.beginPath(); g.arc(0, 0, 14, 0, Math.PI); g.closePath(); g.fillStyle = '#8a5a3c'; g.fill(); ink(3); g.stroke(); oval(0, 0, 14, 4.5, '#fffdf6', 2.5); return; } oval(0, 0, 14, 14, '#8a5a3c', 3); for (const [x, y] of [[-4, -4], [4, -5], [1, 2]]) oval(x, y, 2, 2, INK, 0); }
function drawBottle() { box(-26, -9, 38, 18, 8, 'rgba(150,214,180,.8)', 3); box(10, -5, 14, 10, 2, 'rgba(150,214,180,.8)', 3); box(23, -4, 7, 8, 2, '#c98f55', 2.5); box(-18, -4, 22, 8, 2, '#fff6e2', 2); }
function drawFin() { shape([[-20, 0], [-6, -34], [6, -38], [8, -18], [22, 0]], '#7d8ca3', 3.5); curve(-32, 3, -22, -4, -12, 3, 3, '#fff'); curve(12, 3, 22, -3, 34, 3, 3, '#fff'); }
function drawFish(x = 0) { shape([[-24, -9], [-14, 0], [-24, 9]], '#ff9a5a', 2.5); oval(0, 0, 16, 11, '#ff9a5a', 3); oval(7, -3, 4, 4, '#fff', 2); oval(8, -3, 1.6, 1.8, INK, 0); curve(8, 5, 11, 3, 14, 4, 2); if (x) at(-2, -10, drawFin, 0, 0.55); }
function drawTurtle(t) { // the island's own head, up from the water; t.mouth 0-1
  curve(-44, 70, -34, 10, 0, 0, 47); curve(-44, 70, -34, 10, 0, 0, 40, '#7fae5a'); oval(6, -8, 37, 30, '#7fae5a', 3.5); oval(16, -20, 11, 12, '#fff', 3); if (t.shut) curve(5, -20, 16, -12, 27, -20, 3); else oval(19, -19, 3.4, 4, INK, 0);
  if (t.mouth > 0.05) oval(28, 4, 13, 3 + t.mouth * 12, '#5a2038', 3); else curve(12, 6, 26, 14, 40, 2, 3.5);
}
