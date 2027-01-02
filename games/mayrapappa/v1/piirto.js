'use strict';
// Draws the pond, pappa and the catch on the canvas. The still scenery is painted once onto its own
// canvas and again when the size or the morning's light changes.
const INK = '#3b2616';
const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
const rgb = c => `rgb(${c})`;
function shape(c, fill, build, line = 1.6) { c.beginPath(); build(c); if (fill) { c.fillStyle = fill; c.fill(); } if (line) { c.lineWidth = line; c.strokeStyle = INK; c.stroke(); } }
const oval = (c, fill, x, y, rx, ry, a = 0, line = 1.6) => shape(c, fill, p => p.ellipse(x, y, rx, ry, a, 0, 7), line);
// The same "random" numbers on every painting, so nothing jumps when the light changes.
function steady(seed) { return () => (seed = (seed * 16807) % 2147483647) / 2147483647; }

// ---- Fish: nose at 0,0 pointing right, `size` long ----
const COLOURS = { ahven: ['#6f8f3a', '#e9dfa0', '#d9532c'], hauki: ['#4f7440', '#dfe2a6', '#a8763c'], monni: ['#57534f', '#b9aea0', '#45413e'] };
function drawFish(c, kind, size, wag = 0) {
  if (kind === 'saapas') { drawBoot(c, size); return; }
  const [back, belly, fin] = COLOURS[kind], h = size * { ahven: 0.19, hauki: 0.11, monni: 0.15 }[kind], L = size, line = size > 30 ? 1.3 : 0.9;
  const tail = wag * h;
  c.lineJoin = 'round';
  shape(c, fin, p => { p.moveTo(-L * 0.8, 0); p.lineTo(-L, -h * 1.1 + tail); p.lineTo(-L * 0.94, tail); p.lineTo(-L, h * 1.1 + tail); p.closePath(); }, line);
  if (kind === 'monni') shape(c, fin, p => { p.moveTo(-L * 0.45, h * 0.6); p.quadraticCurveTo(-L * 0.7, h * 1.5, -L * 0.88, h * 0.3); p.closePath(); }, line);
  const at = kind === 'hauki' ? 0.68 : 0.36;
  shape(c, fin, p => { p.moveTo(-L * (at - 0.1), -h * 0.8); p.lineTo(-L * (at + 0.04), -h * 1.8); p.lineTo(-L * (at + 0.18), -h * 0.6); p.closePath(); }, line);
  const g = c.createLinearGradient(0, -h, 0, h); g.addColorStop(0, back); g.addColorStop(0.55, back); g.addColorStop(1, belly);
  shape(c, g, p => {
    p.moveTo(0, h * 0.15); p.bezierCurveTo(-L * 0.08, -h * 1.1, -L * 0.45, -h * 1.5, -L * 0.84, -h * 0.25 + tail * 0.4);
    p.lineTo(-L * 0.84, h * 0.25 + tail * 0.4); p.bezierCurveTo(-L * 0.45, h * 1.5, -L * 0.1, h * 1.1, 0, h * 0.15);
  }, line);
  c.strokeStyle = '#2c3a1e99'; c.lineWidth = size * 0.045;
  if (kind === 'ahven') for (const s of [0.3, 0.44, 0.58, 0.7]) { c.beginPath(); c.moveTo(-L * s, -h * 0.85); c.lineTo(-L * s, h * 0.25); c.stroke(); }
  if (kind === 'hauki') { c.fillStyle = '#dfe2a6aa'; for (let i = 0; i < 9; i++) c.fillRect(-L * (0.25 + i * 0.062), (i % 3 - 1) * h * 0.4, 2.6, 1.5); }
  if (kind === 'monni') for (const s of [-1, 1]) { c.strokeStyle = INK; c.lineWidth = 1.1; c.beginPath(); c.moveTo(-2, s * 2); c.quadraticCurveTo(6, s * 9 + 3, -5, s * 13 + 5); c.stroke(); }
  oval(c, '#fff', -L * 0.13, -h * 0.3, size * 0.035 + 0.9, size * 0.035 + 0.9, 0, 0.7);
  oval(c, INK, -L * 0.125, -h * 0.3, size * 0.018 + 0.5, size * 0.018 + 0.5, 0, 0);
}
function drawBoot(c, size) {   // hangs from its top edge, like a fish from its nose
  const k = size / 26;
  c.save(); c.rotate(Math.PI / 2); c.scale(k, k);
  shape(c, '#6b4a2e', p => { p.moveTo(-6, 0); p.lineTo(5, 0); p.lineTo(6, 14); p.quadraticCurveTo(18, 15, 17, 24); p.lineTo(-6, 24); p.closePath(); }, 1.4);
  shape(c, '#2f2018', p => p.rect(-7, 23, 25, 3), 0.8);
  shape(c, '#8a6442', p => p.rect(-7, -1, 13, 4), 1);
  c.restore();
}

// ---- The scenery ----
const still = document.createElement('canvas');
let stillKey = '';
function cottage(c, x, y, s) {
  c.save(); c.translate(x, y); c.scale(s, s);
  shape(c, '#7d3b2a', p => p.rect(14, -84, 12, 24));
  const wall = c.createLinearGradient(-34, 0, 34, 0); wall.addColorStop(0, '#f6cf58'); wall.addColorStop(1, '#d99f2e');
  shape(c, wall, p => p.rect(-34, -46, 68, 48));
  c.strokeStyle = '#b57f2255'; c.lineWidth = 1; for (let i = -28; i < 34; i += 7) { c.beginPath(); c.moveTo(i, -45); c.lineTo(i, 1); c.stroke(); }
  shape(c, '#4f7f86', p => { p.moveTo(-43, -43); p.lineTo(0, -82); p.lineTo(43, -43); p.closePath(); });
  oval(c, '#fff6e0', 0, -56, 7, 7);
  for (const wx of [-22, 12]) { shape(c, '#fff', p => p.rect(wx - 2, -34, 16, 18)); shape(c, '#9fd3e6', p => { p.rect(wx, -32, 5, 14); p.rect(wx + 7, -32, 5, 14); }, 0.8); }
  shape(c, '#8c2f1b', p => p.rect(-5, -26, 13, 28));
  c.restore();
}
function sunflower(c, x, y, s) {
  shape(c, null, p => { p.moveTo(x, y); p.lineTo(x, y - 17 * s); }, 1.6 * s);
  for (let i = 0; i < 9; i++) oval(c, '#f4b91f', x + Math.cos(i * 0.7) * 4 * s, y - 19 * s + Math.sin(i * 0.7) * 4 * s, 2.8 * s, 1.6 * s, i * 0.7, 0);
  oval(c, '#6b3d17', x, y - 19 * s, 2.7 * s, 2.7 * s, 0, 0);
}
function hill(c, x, y, w, h, top, low) {
  const g = c.createLinearGradient(0, y - h, 0, y + 10); g.addColorStop(0, top); g.addColorStop(1, low);
  shape(c, g, p => { p.moveTo(x - w, y + 30); p.bezierCurveTo(x - w * 0.5, y - h * 1.3, x + w * 0.5, y - h * 1.3, x + w, y + 30); }, 0);
}
function paintScenery(c, noon) {
  const { W, H, sy, edge } = view, r = steady(41);
  const sky = c.createLinearGradient(0, 0, 0, sy);   // a pink morning turns into a blue noon
  sky.addColorStop(0, rgb(mix([92, 112, 168], [62, 146, 222], noon))); sky.addColorStop(0.65, rgb(mix([240, 176, 160], [160, 211, 242], noon))); sky.addColorStop(1, rgb(mix([255, 217, 170], [222, 241, 250], noon)));
  c.fillStyle = sky; c.fillRect(0, 0, W, sy);
  const sun = { x: W * (0.12 + 0.4 * noon), y: sy * (0.62 - 0.4 * noon) }, glow = c.createRadialGradient(sun.x, sun.y, 5, sun.x, sun.y, 80);
  glow.addColorStop(0, '#fff7d0'); glow.addColorStop(0.2, '#ffeeb0aa'); glow.addColorStop(1, '#ffeeb000');
  c.fillStyle = glow; c.fillRect(0, 0, W, sy);
  c.fillStyle = `rgba(255,255,255,${0.35 + noon * 0.45})`;
  for (let i = 0; i < W / 130; i++) { const x = (i + r() * 0.6) * 140, y = sy * (0.2 + r() * 0.3); for (let j = 0; j < 5; j++) { c.beginPath(); c.ellipse(x + j * 15, y - (j % 2) * 5, 17, 8, 0, 0, 7); c.fill(); } }
  hill(c, W * 0.1, sy, W * 0.5, 78, '#8fb56a', '#5f8f45'); hill(c, W * 0.95, sy, W * 0.55, 92, '#86ad60', '#55853d');
  hill(c, W * 0.5, sy, W * 0.42, 52, '#79ab4c', '#44772f');
  cottage(c, W * 0.42, sy - 26, 0.95);
  for (let i = 0; i < W / 32; i++) sunflower(c, W * 0.03 + r() * W * 0.24, sy - 10 - r() * 22, 0.7 + r() * 0.3);
  c.fillStyle = '#4b8433'; c.fillRect(0, sy - 12, W, 13);

  const water = c.createLinearGradient(0, sy, 0, H);
  water.addColorStop(0, rgb(mix([66, 128, 160], [58, 150, 190], noon))); water.addColorStop(0.35, '#1f6490'); water.addColorStop(1, '#0c2c4c');
  c.fillStyle = water; c.fillRect(0, sy, W, H - sy);
  for (let i = 0; i < W / 70; i++) {   // the light in the water
    const x = i * 80 + r() * 30, g = c.createLinearGradient(0, sy, 0, H); g.addColorStop(0, '#ffffff1f'); g.addColorStop(0.8, '#ffffff00');
    c.fillStyle = g; c.beginPath(); c.moveTo(x, sy); c.lineTo(x + 26, sy); c.lineTo(x - 30, H); c.lineTo(x - 90, H); c.fill();
  }
  // The bottom and the bank are one piece of earth.
  const earth = c.createLinearGradient(edge, sy, W, H); earth.addColorStop(0, '#6e4526'); earth.addColorStop(1, '#3a2212');
  shape(c, earth, p => { p.moveTo(0, H); p.lineTo(0, H - 14); for (let x = 0; x <= bankX(H - 16); x += 14) p.lineTo(x, H - 15 - Math.sin(x * 0.09) * 2); p.lineTo(edge, sy); p.lineTo(edge + 30, sy - 20); p.lineTo(W, sy - 22); p.lineTo(W, H); }, 2);
  for (let i = 0; i < 90; i++) { const y = sy + r() * (H - sy), x = bankX(y) + 8 + r() * (W - bankX(y)); c.fillStyle = r() < 0.5 ? '#8a5c3566' : '#24150b77'; c.beginPath(); c.ellipse(x, y, 1 + r() * 3.5, 1 + r() * 2, r() * 3, 0, 7); c.fill(); }
  for (let i = 0; i < W / 75; i++) { const x = 12 + r() * (bankX(H) - 24), s = 6 + r() * 9; oval(c, '#77716c', x, H - 15, s * 1.3, s * 0.8, 0, 1.2); oval(c, '#ffffff25', x - s * 0.3, H - 18, s * 0.5, s * 0.25, 0, 0); }
  // The grass over the bank.
  shape(c, '#4f8d35', p => { p.moveTo(edge - 4, sy + 3); p.quadraticCurveTo(edge + 6, sy - 15, edge + 30, sy - 22); p.lineTo(W, sy - 24); p.lineTo(W, sy - 8); p.quadraticCurveTo(edge + 40, sy - 6, edge - 4, sy + 3); }, 0);
  c.lineWidth = 1.5;
  for (let x = edge; x < W; x += 3) { const y = sy - 20 * Math.min(1, (x - edge) / 30) + 2; c.strokeStyle = r() < 0.5 ? '#3d7428' : '#78b24c'; c.beginPath(); c.moveTo(x, y + 3); c.lineTo(x + r() * 6 - 3, y - 4 - r() * 7); c.stroke(); }
}
function scenery(c) {
  const noon = phase === 'menu' ? 0.35 : Math.round(T / TUNE.round * 30) / 30, key = [c.canvas.width, c.canvas.height, noon].join();
  if (key !== stillKey) {
    stillKey = key; still.width = c.canvas.width; still.height = c.canvas.height;
    const s = still.getContext('2d'); s.scale(still.width / view.W, still.height / view.H); paintScenery(s, noon);
  }
  c.drawImage(still, 0, 0, view.W, view.H);
}

// ---- The badgers: feet at 0,0, looking left ----
function badgerHead(c, happy) {
  oval(c, '#5b5e66', 13, -13, 5, 6); oval(c, '#f4f1ea', 13, -13, 2.5, 3, 0, 0);
  shape(c, '#f4f1ea', p => { p.moveTo(15, -8); p.bezierCurveTo(14, -24, -8, -22, -12, -8); p.quadraticCurveTo(-26, -5, -25, 1); p.quadraticCurveTo(-20, 8, -4, 8); p.quadraticCurveTo(15, 9, 15, -8); });
  shape(c, '#2e2f36', p => { p.moveTo(13, -16); p.quadraticCurveTo(0, -17, -18, -3); p.quadraticCurveTo(-2, -2, 14.5, -5); p.closePath(); }, 0);
  oval(c, INK, -25, -1.5, 3.6, 2.9, 0, 0);
  oval(c, '#fff', -4, -8, 3, 3.2, 0, 0); oval(c, '#111', -5, -7.6, 1.6, 1.9, 0, 0);
  shape(c, null, p => { p.moveTo(-19, 4); p.quadraticCurveTo(-13, happy ? 7.5 : 1.5, -7, 3); }, 1.4);
}
function pappa(c, happy) {
  oval(c, '#4c4f57', 2, -23, 21, 25);
  shape(c, '#b8402a', p => { p.moveTo(-17, -36); p.quadraticCurveTo(2, -50, 20, -36); p.quadraticCurveTo(27, -18, 18, -5); p.quadraticCurveTo(0, 2, -15, -6); p.quadraticCurveTo(-22, -20, -17, -36); });
  for (const y of [-31, -22, -13]) oval(c, '#f6cf58', -14, y, 1.9, 1.9, 0, 0.8);
  oval(c, '#3a3c43', -14, -2, 12, 5.5); oval(c, '#3a3c43', 8, -1, 12, 5.5);
  c.save(); c.translate(-1, -54); badgerHead(c, happy);
  oval(c, '#e4bd62', 2, -19, 23, 5, -0.06); shape(c, '#eccb78', p => { p.moveTo(-10, -20); p.quadraticCurveTo(-9, -36, 3, -35); p.quadraticCurveTo(14, -35, 15, -21); p.closePath(); });
  shape(c, '#b8402a', p => { p.moveTo(-10.5, -20); p.lineTo(-9.8, -24); p.quadraticCurveTo(3, -27, 14.6, -25); p.lineTo(15, -21); p.quadraticCurveTo(2, -17, -10.5, -20); }, 0.8);
  c.restore();
}
function mummi(c) {
  shape(c, '#4f7f86', p => { p.moveTo(-14, -40); p.quadraticCurveTo(0, -50, 14, -40); p.lineTo(23, -2); p.quadraticCurveTo(0, 4, -23, -2); p.closePath(); });
  shape(c, '#fff6e0', p => { p.moveTo(2, -38); p.lineTo(17, -34); p.lineTo(21, -4); p.quadraticCurveTo(10, 0, -2, -1); p.closePath(); }, 1.1);
  c.save(); c.translate(1, -54); c.scale(-0.95, 0.95); badgerHead(c, true);
  shape(c, '#c8432b', p => { p.moveTo(-9, -16); p.quadraticCurveTo(0, -29, 14, -20); p.quadraticCurveTo(22, -8, 14, 9); p.quadraticCurveTo(13, -10, -9, -16); });
  for (const [x, y] of [[2, -20], [10, -17], [15, -8]]) oval(c, '#fff', x, y, 1.5, 1.5, 0, 0);
  c.restore();
  shape(c, null, p => { p.moveTo(12, -33); p.quadraticCurveTo(25, -26, 20, -18); }, 5); oval(c, '#4c4f57', 20, -17, 4, 4, 0, 1.2);
}

// ---- Rod, line, lure and what hangs on it ----
function lineColour() { return rgb(mix([250, 250, 240], [226, 32, 18], clamp((tension - 45) / (TUNE.limit - 45), 0, 1))); }
function drawRod(c) {
  const h = hand(), at = tip(), bend = clamp(tension / TUNE.stiff, 0, 55), dx = lure.x - at.x, dy = lure.y - at.y, d = Math.hypot(dx, dy) || 1;
  const shake = tension > TUNE.limit ? between(-1.5, 1.5) : 0, end = { x: at.x + dx / d * bend + shake, y: at.y + dy / d * bend + shake };
  const butt = { x: h.x + Math.sin(rod.a) * 15, y: h.y + Math.cos(rod.a) * 15 }, mid = { x: h.x + (at.x - h.x) * 0.6, y: h.y + (at.y - h.y) * 0.6 };
  c.lineCap = 'round';
  c.strokeStyle = lineColour(); c.lineWidth = tension > 60 ? 1.7 : 1.1; c.beginPath(); c.moveTo(end.x, end.y);
  // A loose line hangs in an arc, a tight one is straight.
  const slack = lure.free ? 22 : clamp(lure.len - d, 0, 40);
  c.quadraticCurveTo((end.x + lure.x) / 2, (end.y + lure.y) / 2 + slack, lure.x, lure.y); c.stroke();
  for (const [w, col] of [[5, INK], [2.6, '#c98d45']]) { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(butt.x, butt.y); c.quadraticCurveTo(mid.x, mid.y, end.x, end.y); c.stroke(); }
  oval(c, '#cfd3d8', h.x + 4, h.y + 9, 5.5, 5.5); const spin = lure.len * 0.16; shape(c, null, p => { p.moveTo(h.x + 4, h.y + 9); p.lineTo(h.x + 4 + Math.cos(spin) * 8, h.y + 9 + Math.sin(spin) * 8); }, 2);
  const s = { x: view.W - 66, y: view.sy - 60 };
  for (const [w, col] of [[11, INK], [8, '#b8402a']]) { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(s.x, s.y); c.quadraticCurveTo(s.x - 9, s.y + 9, h.x + 3, h.y + 1); c.stroke(); }
  oval(c, '#4c4f57', h.x, h.y, 5.5, 5);
}
function drawLure(c, now) {
  c.save(); c.translate(lure.x, lure.y);
  const at = tip();
  if (hooked) { c.rotate(Math.atan2(at.y - lure.y, at.x - lure.x) + (lure.wet ? Math.sin(now * 9) * 0.25 : Math.sin(now * 14) * 0.08)); if (hooked.kind !== 'saapas' && lure.wet && at.x < lure.x) c.scale(1, -1); drawFish(c, hooked.kind, KINDS[hooked.kind].size, Math.sin(now * (hooked.burst > 0 ? 34 : 14))); }
  else {
    c.rotate(lure.wet ? Math.sin(now * 12) * Math.min(0.5, lure.speed / 120) : 0);
    oval(c, '#e2392a', 0, 3, 3.6, 6.5, 0, 1.1); oval(c, '#fff', 0, 6, 2.6, 3, 0, 0); oval(c, '#fff', -1, 0, 1.2, 1.2, 0, 0.6);
    shape(c, null, p => { p.moveTo(0, 9); p.quadraticCurveTo(0, 15, 4, 13); }, 1.2);
  }
  c.restore();
}

function drawWatch(c) {
  const x = view.W - 47, y = view.sy + 42, R = 27, t = 9 + T / TUNE.round * 3, hour = t / 12 * Math.PI * 2, minute = t % 1 * Math.PI * 2;
  shape(c, null, p => p.ellipse(x, y - R - 7, 5, 6, 0, 0, 7), 2.6);
  const g = c.createLinearGradient(x - R, y - R, x + R, y + R); g.addColorStop(0, '#ffe9a3'); g.addColorStop(0.5, '#d9a43a'); g.addColorStop(1, '#8f6318');
  oval(c, g, x, y, R, R); oval(c, '#fffaf0', x, y, R - 5, R - 5, 0, 1);
  // The time that is left, up to noon.
  c.fillStyle = TUNE.round - T < 20 ? '#e2392a66' : '#f2b63255'; c.beginPath(); c.moveTo(x, y); c.arc(x, y, R - 6, hour - Math.PI / 2, Math.PI * 1.5); c.fill();
  for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6, l = i % 3 ? 3 : 5; shape(c, null, p => { p.moveTo(x + Math.sin(a) * (R - 7), y - Math.cos(a) * (R - 7)); p.lineTo(x + Math.sin(a) * (R - 7 - l), y - Math.cos(a) * (R - 7 - l)); }, i % 3 ? 1 : 2); }
  for (const [a, l, w] of [[hour, 11, 3], [minute, 17, 1.8]]) shape(c, null, p => { p.moveTo(x, y); p.lineTo(x + Math.sin(a) * l, y - Math.cos(a) * l); }, w);
  oval(c, INK, x, y, 2, 2, 0, 0);
}
function text(c, s, x, y, size, align = 'center') { c.font = `900 ${size}px system-ui,sans-serif`; c.textAlign = align; c.lineJoin = 'round'; c.lineWidth = size / 4; c.strokeStyle = '#3b2616'; c.strokeText(s, x, y); c.fillStyle = '#fff6e0'; c.fillText(s, x, y); }
function drawCatch(c) {   // the catch hangs on a line across the sky, as many as there are
  const y = 52, right = view.W - 16, gap = Math.min(24, (right - 30) / Math.max(1, caught.length));
  if (caught.length) { c.strokeStyle = INK; c.lineWidth = 1.4; c.beginPath(); c.moveTo(8, y); c.lineTo(Math.min(right, 24 + gap * caught.length), y); c.stroke(); }
  caught.forEach((k, i) => { c.save(); c.translate(22 + gap * i, y); c.rotate(-Math.PI / 2); drawFish(c, k, KINDS[k].size * 0.72); c.restore(); });
  text(c, kg(kilos()) + ' kg', view.W / 2, 34, 22);
}

function drawEnd(c) {
  const { W, H } = view, wide = W > H, floor = wide ? H * 0.8 : H * 0.66, x = wide ? W * 0.68 : W * 0.5, s = wide ? 1.7 : 1.75;
  const sky = c.createLinearGradient(0, 0, 0, floor); sky.addColorStop(0, '#3e92de'); sky.addColorStop(1, '#def1fa'); c.fillStyle = sky; c.fillRect(0, 0, W, H);
  hill(c, W * 0.15, floor, W * 0.6, 120, '#8fb56a', '#5f8f45'); hill(c, W * 0.9, floor, W * 0.6, 90, '#86ad60', '#55853d');
  const g = c.createLinearGradient(0, floor - 20, 0, H); g.addColorStop(0, '#5c9c3e'); g.addColorStop(1, '#2f5f22'); c.fillStyle = g; c.fillRect(0, floor - 18, W, H);
  cottage(c, x - 20, floor - 12, s * 1.35);
  for (const [fx, fs] of [[-150, 1.6], [-128, 1.2], [140, 1.5], [118, 1.1]]) sunflower(c, x + fx, floor + 6, fs);
  c.save(); c.translate(x - 58, floor + 26); c.scale(s, s); mummi(c); c.restore();
  c.save(); c.translate(x + 62, floor + 26); c.scale(s, s); pappa(c, kilos() > 0);
  const big = ['monni', 'hauki', 'ahven', 'saapas'].find(k => caught.includes(k));   // pappa shows his best
  if (big) { c.translate(-22, -30); c.rotate(-Math.PI / 2); drawFish(c, big, KINDS[big].size * 0.6); oval(c, '#4c4f57', 1, 0, 4, 4, 0, 1.2); }
  c.restore();
}

function draw(c, now, dt) {
  c.setTransform(c.canvas.width / view.W, 0, 0, c.canvas.height / view.H, 0, 0);
  if (phase === 'end') { drawEnd(c); return; }
  scenery(c);
  if (boot) { c.save(); c.translate(boot.x - 8, boot.y - 21); c.rotate(-Math.PI / 2 - 0.25); drawBoot(c, 24); c.restore(); }
  for (const f of fish) {
    c.save(); c.translate(f.x + f.dir * KINDS[f.kind].size / 2, f.y); c.scale(f.dir, 1);
    drawFish(c, f.kind, KINDS[f.kind].size, Math.sin(now * (f.chase > 0 ? 20 : 6) + f.seed));
    c.restore();
  }
  c.save(); c.translate(view.W - 58, view.sy - 16); pappa(c, !hooked); c.restore();
  if (phase === 'play') { drawLure(c, now); drawRod(c); }
  for (const d of drops) { d.t += dt; d.vy += 500 * dt; d.x += d.vx * dt; d.y += d.vy * dt; oval(c, '#e9f8ffcc', d.x, d.y, 2.2, 2.2, 0, 0); }
  for (let i = drops.length - 1; i >= 0; i--) if (drops[i].y > view.sy + 4) drops.splice(i, 1);
  c.strokeStyle = '#ffffffaa'; c.lineWidth = 1.6; c.beginPath();
  for (let x = 0; x <= view.edge; x += 6) c.lineTo(x, view.sy + Math.sin(x * 0.07 + now * 1.6) * 1.5); c.stroke();
  if (phase !== 'play') return;
  drawWatch(c); drawCatch(c);
  if (flash.t > 0 && KINDS[flash.kind].kg) text(c, '+' + kg(KINDS[flash.kind].kg) + ' kg', view.W - 62, view.sy - 122 - (1.6 - flash.t) * 14, 20);
}
