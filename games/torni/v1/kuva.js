'use strict';
// Huojuva torni: the picture. Reads the state in peli.js and changes nothing in it.
const cv = document.getElementById('c'), g = cv.getContext('2d');
let W = 360, H = 740, DPR = 1, U = 1;    // U: pixels to a world unit while playing
let camX = 0, camY = 0, zoom = 1;        // the world point drawn at the anchor, and the zoom out at the end
function resize() {
  const r = cv.getBoundingClientRect();   // the canvas's own box, so nothing is stretched (Hiihto v5)
  W = r.width || innerWidth; H = r.height || innerHeight;
  DPR = Math.min(2, devicePixelRatio || 1);
  if (cv.width !== Math.round(W * DPR) || cv.height !== Math.round(H * DPR)) { cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR); }
  U = Math.min(W / 360, H / 440);
  skyKey = '';
}
// The tower's top stands here on the screen.
const anchorY = () => H - Math.min(H * 0.36, 190 * U + (W > H ? 0 : 60 * U));
const anchorX = () => W > H && (phase === 'menu' || phase === 'end') ? W * 0.3 : W / 2;

function cameraGoal() {
  const top = topY();
  if (phase === 'play') return [topFloor() ? topFloor().x : 0, Math.max(top, 60), 1];
  if (phase === 'menu') return [0, 200, 1];
  // The whole crooked tower, from the ground to its top, above the end card.
  const z = Math.min(1, (H * (W > H ? 0.8 : phase === 'fall' ? 0.7 : 0.4)) / (top + 60) / U);
  const mid = floors.length ? floors.reduce((a, f) => a + f.x, 0) / floors.length : 0;
  const base = phase === 'fall' ? H * 0.9 : H * (W > H ? 0.92 : 0.5);
  return [mid + (fallT > 1.1 || phase === 'end' ? fallDir * Math.min(top * 0.35, W * 0.3 / (U * z)) : 0), (base - anchorY()) / (U * z), z];
}
function moveCamera(dt) {
  const [x, y, z] = cameraGoal(), k = 1 - Math.exp(-dt * (phase === 'fall' ? 5 : 4));
  camX += (x - camX) * k; camY += (y - camY) * k; zoom *= (z / zoom) ** k;
}
function snapCamera() { [camX, camY, zoom] = cameraGoal(); }

// ---- Sky: day, clouds, dusk, stars, by the camera's height in metres ----
const SKY = [[0, [91, 184, 245], [216, 241, 255]], [60, [62, 150, 226], [178, 224, 255]], [130, [60, 92, 176], [255, 190, 140]],
  [200, [30, 34, 92], [150, 84, 140]], [300, [8, 10, 34], [30, 36, 92]], [450, [2, 3, 12], [14, 18, 50]]];
let skyKey = '';
const mix = (a, b, k) => 'rgb(' + a.map((v, i) => Math.round(v + (b[i] - v) * k)) + ')';
function sky(m) {
  const key = String(Math.round(m));
  if (key === skyKey) return;
  skyKey = key;
  let i = 0; while (i < SKY.length - 2 && m > SKY[i + 1][0]) i++;
  const [a, b] = [SKY[i], SKY[i + 1]], k = Math.max(0, Math.min(1, (m - a[0]) / (b[0] - a[0])));
  document.getElementById('wrap').style.background = `linear-gradient(${mix(a[1], b[1], k)},${mix(a[2], b[2], k)})`;
}
const rnd = n => { const v = Math.sin(n * 127.1) * 43758.5453; return v - Math.floor(v); };

function box(x, y, w, h, r) { g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); }

function backdrop(high) {
  const u = U * Math.sqrt(zoom), m = high / 16;
  if (m > 150) {
    g.fillStyle = '#fff'; g.globalAlpha = Math.min(1, (m - 150) / 120);
    for (let i = 0; i < 60; i++) g.fillRect(rnd(i) * W, (rnd(i + 99) * H * 1.2 + high * 0.02) % H, 1 + rnd(i + 7) * 1.6, 1 + rnd(i + 7) * 1.6);
    g.fillStyle = '#f4efd8'; g.beginPath(); g.arc(W * 0.2, H * 0.3, 20 * U, 0, 7); g.fill();
    g.globalAlpha = 1;
  }
  // The city: two rows of houses that sink and shrink as the tower grows.
  const horizon = H * 0.86 + high * U * zoom * 0.1, small = Math.max(0.35, 1 / (1 + m / 90));
  if (horizon < H + 260) for (const [row, col] of [[0, '#9cc3dc'], [1, '#6f9dbd']]) {
    g.fillStyle = col;
    const s = u * small * (row ? 1 : 0.8), step = 46 * s, n = Math.ceil(W / step) + 1;
    const base = horizon + row * 26 * s;
    for (let i = 0; i < n; i++) { const h = (50 + rnd(i + row * 50) * 100) * s; g.fillRect(i * step - (row ? step / 2 : 0), base - h, step - 3 * s, h); }
    g.fillRect(0, base - 1, W, H - base + 1);
  }
  // Clouds and passers-by hang at their own heights and pass at half speed.
  for (let i = 0; i < 26; i++) {
    const cy = 500 + i * 170, sy = H * 0.5 + (high - cy) * U * zoom * 0.5;
    if (sy < -60 || sy > H + 60) continue;
    const sx = ((rnd(i + 3) * 1.4 * W + T * (6 + rnd(i) * 8)) % (W * 1.4)) - W * 0.2, s = (0.7 + rnd(i + 20) * 0.8) * u;
    g.globalAlpha = cy > 3000 ? 0.18 : 0.75; g.fillStyle = '#fff';
    for (const [ox, oy, r] of [[-22, 0, 14], [0, -7, 20], [22, 0, 15]]) { g.beginPath(); g.arc(sx + ox * s, sy + oy * s, r * s, 0, 7); g.fill(); }
    g.globalAlpha = 1;
    if (i % 4 === 1) passer(cy, W - sx, sy + 50 * s, u);
  }
}
function passer(cy, sx, sy, u) {
  g.save(); g.translate(sx, sy); g.scale(u, u);
  if (cy < 1500) {      // a hot-air balloon
    g.fillStyle = '#ef6f6c'; g.beginPath(); g.arc(0, -16, 15, 0, 7); g.fill();
    g.fillStyle = '#ffd166'; g.fillRect(-4, -31, 8, 30); g.fillStyle = '#7a5230'; g.fillRect(-5, 5, 10, 7);
  } else if (cy < 3300) {   // a small plane
    g.fillStyle = '#f4f6fb'; box(-20, -5, 38, 10, 5); g.fillStyle = '#ef6f6c'; g.fillRect(-20, -13, 7, 10); g.fillRect(-4, 0, 12, 4);
    g.fillStyle = '#35506b'; g.fillRect(8, -3, 5, 4);
  } else {              // a satellite
    g.fillStyle = '#4c78c9'; g.fillRect(-24, -4, 16, 8); g.fillRect(8, -4, 16, 8); g.fillStyle = '#d9dde6'; g.fillRect(-7, -7, 14, 14);
  }
  g.restore();
}

// ---- A floor, drawn round its bottom centre in world units (y down) ----
const LOOK = {
  aula: ['#8d99ae', '#5c677d', 'AULA'], koti: ['#f2a65a', '#c97b34', ''], sauna: ['#b9794a', '#8a5530', 'SAUNA'],
  kirjasto: ['#7aa95c', '#557d3d', 'KIRJASTO'], kasvihuone: ['#9ad9c0', '#5fa98c', 'KASVIT'], disko: ['#a06cd5', '#7445a3', 'DISKO'],
  kissala: ['#f28fb0', '#c4607f', 'KISSALA'], leipomo: ['#ffd37a', '#d19d3a', 'LEIPOMO'],
};
const HOMES = [['#f2a65a', '#c97b34'], ['#ee7e6b', '#bd5444'], ['#5fb0c9', '#3b839b'], ['#e8dcc0', '#b9a983']];
const SKIN = ['#f6d3b0', '#d9a37a', '#8d5a3b', '#f3c6a0'];
function drawFloor(f, afraid) {
  const { w, h, seed } = f, look = LOOK[f.kind] || LOOK.koti;
  const [main, dark] = f.kind === 'koti' ? HOMES[seed % HOMES.length] : look;
  g.fillStyle = main; box(-w / 2, -h, w, h, 4);
  g.fillStyle = dark; g.fillRect(-w / 2, -5, w, 5); g.fillRect(-w / 2 - 2, -h, w + 4, 4);
  const text = look[2], n = w > 80 ? 3 : 2, ww = 17, wy = -h + 10, wh = Math.min(24, h - 21);
  for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * (w / n) - ww / 2, lit = rnd(seed + i * 5) > 0.35;
    g.fillStyle = f.kind === 'disko' ? ['#ff5d8f', '#5dfdcb', '#ffe45e'][(i + Math.floor(T * 3)) % 3] : lit ? '#fff3c4' : '#35506b';
    box(x, wy, ww, wh, 2);
    if (lit && f.kind !== 'aula') resident(x + ww / 2, wy + wh, seed + i, f.kind === 'kissala', afraid);
  }
  if (text) { g.fillStyle = '#fff'; g.font = '800 7px system-ui,sans-serif'; g.textAlign = 'center'; g.fillText(text, 0, h > 52 ? -h + 48 : -6.5); }
  // A taller floor, won with straight ones in a row, has a golden band.
  if (h > 52) { g.fillStyle = '#ffd166'; g.fillRect(-w / 2, -11, w, 4); }
}
function resident(x, y, s, cat, afraid) {
  g.fillStyle = cat ? ['#6b5b53', '#e39a4f', '#d8d3cd'][s % 3] : SKIN[s % 4];
  g.beginPath(); g.arc(x, y - 6, 5.5, 0, 7); g.fill();
  if (cat) { g.beginPath(); g.moveTo(x - 5, y - 8); g.lineTo(x - 4, y - 15); g.lineTo(x, y - 11); g.lineTo(x + 4, y - 15); g.lineTo(x + 5, y - 8); g.fill(); }
  else { g.fillStyle = ['#4a2f20', '#d9a441', '#22222a', '#b5532a'][(s >> 1) % 4]; g.beginPath(); g.arc(x, y - 7.5, 5.5, Math.PI, 0); g.fill(); }
  g.fillStyle = '#22222a';
  g.fillRect(x - 3, y - 7, 1.6, 1.8); g.fillRect(x + 1.4, y - 7, 1.6, 1.8);
  if (afraid) { g.beginPath(); g.arc(x, y - 2.8, 1.7, 0, 7); g.fill(); } else g.fillRect(x - 1.5, y - 3.6, 3, 1);
}

// How much of the top's sway a height has: the ground stands still, the top bends most.
function bend(y, top) { return top ? Math.sqrt(y / top) * Math.exp(-(top - y) / 330) : 0; }

function tower(r) {
  const top = topY(), s = sway(r), afraid = wobShown > 0.7 || phase === 'fall';
  // The end: the tower leans over like a tree, its top first, and lies down on the ground.
  const a = phase === 'end' ? Math.PI / 2 : phase === 'fall' ? Math.min(Math.PI / 2, 0.75 * Math.max(0, fallT + r - 1) ** 2.4) : 0;
  const view = (W > H ? 260 : 330) / zoom;
  for (const f of floors) {
    if (f.y + f.h < camY - view || f.y > camY + 900 / zoom) continue;
    let x = f.x + s * bend(f.y, top), y = f.y, turn = Math.atan2(s * (bend(f.y + f.h, top) - bend(f.y, top)), f.h);
    if (a) {
      const k = Math.min(Math.PI / 2, a * (1.15 - 0.15 * f.y / top));
      x += fallDir * f.y * Math.sin(k); y = f.y * Math.cos(k) + (f.w / 2) * Math.sin(k); turn = fallDir * k;
    }
    g.save(); g.translate(x, -y); g.rotate(turn); drawFloor(f, afraid); g.restore();
  }
}

function hanging(r) {
  const c = crane; if (!c) return;
  const top = topY(), air = c.state === 'fall' ? T + r - c.t0 : 0;
  const born = Math.min(1, (T + r - c.born) / 0.25);
  const hx = c.state === 'fall' ? c.x : hookX(c, r), rope = top + TUNE.gap + c.h;
  const x = c.state === 'fall' ? fallX(c, air) : hx;
  const y = top + TUNE.gap - (c.state === 'fall' ? TUNE.g * air * air / 2 : 0) + (1 - born) * 200;
  // The rope hangs from far above and leans with the swing.
  g.strokeStyle = '#3d4657'; g.lineWidth = 3;
  const lift = c.state === 'fall' ? air * 260 : (1 - born) * 200;
  g.beginPath(); g.moveTo(c.cx + (hx - c.cx) * 0.4, -(rope + 700)); g.lineTo(hx, -(rope + 24 + lift)); g.stroke();
  g.fillStyle = '#ffb703'; box(hx - 9, -(rope + 32 + lift), 18, 14, 4);
  if (c.state === 'hang') { g.lineWidth = 2; g.beginPath(); g.moveTo(-c.w / 2 + 8 + hx, -(y + c.h)); g.lineTo(hx, -(rope + 20 + lift)); g.lineTo(hx + c.w / 2 - 8, -(y + c.h)); g.stroke(); }
  g.save(); g.translate(x, -y);
  drawFloor(c, false);
  const left = patience(floors.length) - (T - c.born);
  if (c.state === 'hang' && left < 2 && Math.floor(left * 5) % 2) { g.strokeStyle = '#ff4d4d'; g.lineWidth = 4; g.strokeRect(-c.w / 2, -c.h, c.w, c.h); }
  g.restore();
  if (c.wind) windsock(hx, -(rope + 34 + lift), c.wind);
}
function windsock(x, y, wind) {
  const d = Math.sign(wind), k = Math.abs(wind) / 34, wave = Math.sin(T * 9) * 3;
  g.save(); g.translate(x, y); g.scale(d, 1);
  g.fillStyle = '#6b7488'; g.fillRect(-1.5, -26, 3, 26);
  for (let i = 0; i < 4; i++) { const l = 9 + 7 * k; g.fillStyle = i % 2 ? '#fff' : '#ff5a4f'; g.beginPath(); g.moveTo(i * l, -26 + wave * i / 4); g.lineTo((i + 1) * l, -25 + wave * (i + 1) / 4); g.lineTo((i + 1) * l, -15 + wave * (i + 1) / 4 - i); g.lineTo(i * l, -13 + wave * i / 4 - i); g.fill(); }
  g.restore();
}

function lines() {
  const list = MARKS.map(([m, name]) => [m, name, '#ffffffcc']);
  if (roundBest > 0) list.push([roundBest, 'Ennätys', '#ffd166']);
  g.textAlign = 'left'; g.font = '800 11px system-ui,sans-serif'; g.lineWidth = 2;
  const left = camX - anchorX() / U + 8;
  for (const [m, name, col] of list) {
    const y = m * 16;
    if (Math.abs(y - topY()) > 700) continue;
    g.strokeStyle = g.fillStyle = col; g.setLineDash([7, 7]);
    g.beginPath(); g.moveTo(camX - W / U, -y); g.lineTo(camX + W / U, -y); g.stroke(); g.setLineDash([]);
    const at = -y + (col === '#ffd166' ? 13 : -5), text = `${name} ${m} m`;
    g.strokeStyle = '#16304bcc'; g.lineWidth = 3; g.lineJoin = 'round'; g.strokeText(text, left, at); g.fillText(text, left, at); g.lineWidth = 2;
  }
}

// Everyone gets down safely: the residents float to the ground under umbrellas.
function umbrellas() {
  const t = phase === 'end' ? 2.6 : fallT - 1.1;
  if (t < 0) return;
  for (let i = 0; i < 9; i++) {
    const sx = W * (0.08 + 0.84 * rnd(i + 31)) + Math.sin(t * 2 + i) * 9, sy = H * (0.06 + rnd(i + 5) * 0.25) + t * H * 0.09;
    g.save(); g.translate(sx, sy); g.scale(U * 1.2, U * 1.2); g.rotate(Math.sin(t * 2 + i) * 0.15);
    g.fillStyle = ['#ef476f', '#ffd166', '#06d6a0', '#4cc9f0'][i % 4]; g.beginPath(); g.arc(0, -16, 14, Math.PI, 0); g.fill();
    g.strokeStyle = '#333'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(0, -16); g.lineTo(0, 0); g.stroke();
    resident(0, 11, i * 3 + 1, i % 4 === 2, false);
    g.fillStyle = ['#3a6ea5', '#7a4ea3', '#c1553b'][i % 3]; box(-4, 10, 8, 9, 3); g.restore();
  }
}

function draw(r) {
  const high = camY;
  sky(high / 16);
  g.setTransform(DPR, 0, 0, DPR, 0, 0); g.clearRect(0, 0, W, H);
  backdrop(high);
  const u = U * zoom;
  g.save(); g.translate(anchorX(), anchorY()); g.scale(u, u); g.translate(-camX, camY);
  if (camY < 400 / zoom) {
    g.fillStyle = '#6cab5d'; g.fillRect(camX - W / u, 0, 2 * W / u, 2 * H / u);
    g.fillStyle = '#558c49'; g.fillRect(camX - W / u, 0, 2 * W / u, 6);
  }
  if (phase === 'play') lines();
  tower(r);
  for (const t of tumbling) { g.save(); g.translate(t.x, -t.y - t.h / 2); g.rotate(t.a); g.translate(0, t.h / 2); drawFloor(t, true); g.restore(); }
  if (phase === 'play') hanging(r);
  for (const b of bits) { g.globalAlpha = 1 - b.t / b.life; g.fillStyle = b.c; g.beginPath(); g.arc(b.x, -b.y, b.r, 0, 7); g.fill(); }
  g.globalAlpha = 1;
  g.restore();
  if (phase === 'fall' || phase === 'end') umbrellas();
}

// A small crooked tower behind the menu.
function menuTower() {
  let y = 0;
  [['aula', 0], ['koti', 6], ['sauna', -9], ['kissala', 8], ['disko', -4], ['koti', 14], ['leipomo', 2]].forEach(([kind, x], i) => {
    floors.push({ x, y, h: 48, w: 92, kind, seed: i * 7 + 2 }); y += 48;
  });
  wobShown = 0.3; swayAt = 1; snapCamera();
}
