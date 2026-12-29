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
  skyKey = ''; sprites.clear(); city = null;
  if (phase === 'end') snapCamera();   // the camera rests there, so a turned phone needs it framed again
}
// The tower's top stands here on the screen.
const anchorY = () => H - Math.min(H * 0.36, 190 * U + (W > H ? 0 : 60 * U));
const anchorX = () => W > H && (phase === 'menu' || phase === 'end') ? W * 0.3 : W / 2;

function cameraGoal() {
  const top = topY();
  if (phase === 'play') return [topFloor() ? topFloor().x : 0, Math.max(top, 60), 1];
  if (phase === 'menu') return [0, 200, 1];
  // The whole site, from the ground to the top the tower had, above the end card.
  const late = phase === 'end' || fallT > (wreck ? 2 : 0.7);   // room for the end card, before it comes
  const z = Math.min(1, (H * (W > H ? 0.8 : late ? 0.4 : 0.66)) / (top + 60) / U);
  const mid = floors.length ? floors.reduce((a, f) => a + f.x, 0) / floors.length : 0;
  const base = late ? H * (W > H ? 0.92 : 0.5) : H * 0.88;
  return [mid + (wreck ? wreck.dir * Math.min(top * 0.25, W * 0.2 / (U * z)) : 0), (base - anchorY()) / (U * z), z];
}
function moveCamera(dt) {
  const [x, y, z] = cameraGoal(), k = 1 - Math.exp(-dt * (phase === 'fall' ? 5 : 4));
  camX += (x - camX) * k; camY += (y - camY) * k; zoom *= (z / zoom) ** k;
}
function snapCamera() { [camX, camY, zoom] = cameraGoal(); }

// ---- Sky: a day that goes on as the tower grows, by the camera's height in metres ----
const SKY = [[0, [88, 168, 226], [214, 238, 248]], [60, [70, 146, 214], [196, 226, 244]], [130, [78, 98, 168], [255, 192, 146]],
  [200, [30, 36, 78], [142, 92, 120]], [300, [10, 13, 34], [34, 42, 80]], [450, [4, 6, 16], [18, 24, 50]]];
let skyKey = '';
const sprites = new Map();   // finished pictures of floors, drawn once and copied after
let city = null;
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
function canvas(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; }
function shade(q, x, y, w, h, stops, down) {
  const l = down ? q.createLinearGradient(0, y, 0, y + h) : q.createLinearGradient(x, 0, x + w, 0);
  stops.forEach((s, i) => l.addColorStop(i / (stops.length - 1), s)); q.fillStyle = l; q.fillRect(x, y, w, h);
}

// The city behind, in three rows: the farther, the paler. Flat and drawn, so the tower stands out.
// One picture, 720 units wide, that repeats.
function makeCity() {
  const k = 2; city = [];
  [['#bcd9e8', '#aecfe0', 90, 60], ['#98bfd4', '#89b2c9', 70, 90], ['#749fb8', '#6791ab', 40, 80]].forEach(([wall, dark, low, vary], row) => {
    const c = canvas(720 * k, 190 * k), q = c.getContext('2d'); q.scale(k, k);
    let x = 0, i = row * 40;
    while (x < 720) {
      const w = Math.min(720 - x, 30 + rnd(i) * 34), h = low + rnd(i + 9) * vary, y = 190 - h;
      q.fillStyle = rnd(i + 1) > 0.5 ? wall : dark; q.beginPath(); q.roundRect(x, y, w, h + 6, 3); q.fill();
      if (rnd(i + 4) > 0.6) { q.beginPath(); q.roundRect(x + w * 0.3, y - 7, w * 0.3, 9, 2); q.fill(); }
      if (row) for (let wy = y + 9; wy < 182; wy += 13) for (let wx = x + 6; wx < x + w - 8; wx += 10) {
        if (rnd(wx * 3 + wy + i) > 0.45) { q.fillStyle = rnd(wx + wy * 5) > 0.8 ? '#ffe9ad' : '#ffffff40'; q.fillRect(wx, wy, 4.5, 6); }
      }
      x += w; i++;
    }
    city.push(c);
  });
}
// Drawn clouds: round shapes with a soft edge and a light blue belly.
let clouds = null, puff = null;
function makeClouds() {
  puff = canvas(64, 64); const q = puff.getContext('2d'), l = q.createRadialGradient(32, 32, 0, 32, 32, 32);
  l.addColorStop(0, '#d9cfc0cc'); l.addColorStop(0.5, '#cfc4b466'); l.addColorStop(1, '#cfc4b400'); q.fillStyle = l; q.fillRect(0, 0, 64, 64);
  clouds = [0, 1, 2].map(n => {
    const c = canvas(300, 130), q = c.getContext('2d');
    q.filter = 'blur(1.5px)';
    for (const [col, dy] of [['#d3e6f2', 6], ['#ffffff', 0]]) {
      q.fillStyle = col; q.beginPath(); q.roundRect(38, 74 + dy, 224, 34, 17); q.fill();
      for (let i = 0; i < 4; i++) { const r = 24 + rnd(n * 9 + i) * 10 + (i === 1 || i === 2 ? 12 : 0); q.beginPath(); q.arc(76 + i * 50 + rnd(n + i) * 8, 82 - (i === 1 || i === 2 ? 12 : 0) + dy, r, 0, 7); q.fill(); }
    }
    return c;
  });
}

function backdrop(high) {
  const m = high / 16, u = U * Math.sqrt(zoom);
  if (!city) makeCity();
  if (!clouds) makeClouds();
  if (m > 150) {
    g.fillStyle = '#fff'; g.globalAlpha = Math.min(1, (m - 150) / 120);
    for (let i = 0; i < 70; i++) { const s = 0.7 + rnd(i + 7) * 1.1; g.fillRect(rnd(i) * W, (rnd(i + 99) * H * 1.2 + high * 0.02) % H, s, s); }
    g.globalAlpha = 1;
  }
  for (let i = 0; i < 30; i++) {
    const cy = 620 + i * 190, sy = H * 0.5 + (high - cy) * U * zoom * 0.5;
    if (sy < -90 || sy > H + 90) continue;
    const s = (0.6 + rnd(i + 20) * 0.9) * u, sx = ((rnd(i + 3) * 1.7 * W + T * (2 + rnd(i) * 3)) % (W + 300 * s)) - 150 * s;
    g.globalAlpha = cy > 3200 ? 0.22 : 0.9;
    g.drawImage(clouds[i % 3], sx - 150 * s, sy - 65 * s, 300 * s, 130 * s);
    g.globalAlpha = 1;
    if (i % 7 === 3) plane(((T * 26 * u + rnd(i) * 900) % (W + 200)) - 100, sy + 70 * s, u);
  }
  // The city sinks and shrinks as the tower grows.
  const horizon = H * 0.84 + high * U * zoom * 0.1, small = Math.max(0.4, 1 / (1 + m / 120));
  if (horizon < H + 200 * u) {
    [0.75, 0.95, 1.2].forEach((far, row) => {
      const s = u * small * far, base = horizon + row * 16 * s, w = 720 * s;
      for (let x = -((row * 260 * s) % w); x < W; x += w) g.drawImage(city[row], x, base - 190 * s, w + 1, 190 * s);
    });
    g.fillStyle = '#6791ab'; g.fillRect(0, horizon + 32 * u * small * 1.2 - 1, W, H);
  }
}
function plane(x, y, u) {
  g.save(); g.translate(x, y); g.scale(u * 0.7, u * 0.7);
  g.fillStyle = '#e8ecf0'; g.beginPath(); g.ellipse(0, 0, 25, 3.6, 0, 0, 7); g.fill();
  g.fillStyle = '#9aa7b3'; g.beginPath(); g.moveTo(4, 1); g.lineTo(-9, 9); g.lineTo(-13, 9); g.lineTo(-5, 1); g.fill();
  g.beginPath(); g.moveTo(-18, -2); g.lineTo(-27, -11); g.lineTo(-23, -11); g.lineTo(-13, -2); g.fill();
  g.restore();
}

// ---- A floor: a finished building module, drawn once in world units (origin at its bottom centre) ----
const WALL = {
  tiili: [['#d0735a', '#b65c46'], ['#dc9069', '#c27852'], ['#bd6257', '#a34f45']],
  rappaus: [['#f1d79c', '#dcbd7e'], ['#b9d3cd', '#9ebcb5'], ['#efb692', '#da9c77']],
  puu: [['#c0905c', '#a87a49'], ['#b9584a', '#9f463a'], ['#7fa287', '#698c71']],
  betoni: [['#c8c9c4', '#b0b2ae'], ['#b7bfc6', '#a0a9b1']],
  lasi: [['#5f9bb5', '#4a839d']],
  aula: [['#98a3b0', '#828d9b']],
};
const INK = '#4a3b3f';   // the soft dark line round everything built
function windowAt(q, x, y, w, h, s, plain) {
  const lit = rnd(s) > 0.66;
  q.fillStyle = plain ? '#5b4a44' : '#fffaf0'; q.beginPath(); q.roundRect(x - 1.8, y - 1.8, w + 3.6, h + 3.6, 2.4); q.fill();
  q.fillStyle = lit ? '#ffdf94' : '#6b9fbd'; q.beginPath(); q.roundRect(x, y, w, h, 1.4); q.fill();
  if (!lit) { q.fillStyle = '#ffffff45'; q.beginPath(); q.moveTo(x + w * 0.25, y); q.lineTo(x + w * 0.7, y); q.lineTo(x, y + h * 0.75); q.lineTo(x, y + h * 0.3); q.fill(); }
  else if (rnd(s + 1) > 0.4) { q.fillStyle = '#fff3cf'; q.fillRect(x, y, w * 0.24, h); q.fillRect(x + w * 0.76, y, w * 0.24, h); }
  q.fillStyle = plain ? '#5b4a44' : '#fffaf0'; q.fillRect(x + w / 2 - 0.8, y, 1.6, h);
  q.fillStyle = '#00000026'; q.fillRect(x - 2.5, y + h + 1.8, w + 5, 2);
}
function paintFloor(q, f) {
  const { w, h, seed } = f, kind = WALL[f.kind] ? f.kind : 'rappaus', [light, dark] = WALL[kind][seed % WALL[kind].length];
  const L = -w / 2, slab = 5;
  q.save(); q.beginPath(); q.roundRect(L + 1, -h, w - 2, h, 3); q.clip();
  q.fillStyle = light; q.fillRect(L, -h, w, h); q.fillStyle = dark; q.fillRect(-L - 11, -h, 11, h);   // one flat colour and its shady side
  if (kind === 'tiili') {   // a brick here and there says the whole wall
    q.fillStyle = '#ffffff30';
    for (let i = 0; i < Math.round(h / 4); i++) { q.fillStyle = i % 2 ? '#ffffff30' : '#6b2a1c2e'; const row = Math.floor(rnd(seed + i) * (h - 14) / 5); q.beginPath(); q.roundRect(L + 3 + Math.floor(rnd(seed + i + 40) * 9) * 9 + (row % 2) * 4, -h + 7 + row * 5, 8, 3.6, 1); q.fill(); }
  } else if (kind === 'puu') { q.fillStyle = '#00000020'; for (let x = L + 9; x < -L; x += 8) q.fillRect(x, -h, 1, h); }
  else if (kind === 'betoni') { q.fillStyle = '#0000001c'; q.fillRect(-0.6, -h, 1.2, h); for (const d of [-1, 1]) for (const e of [0.3, 0.75]) { q.beginPath(); q.arc(d * w * 0.09, -h * e, 1.1, 0, 7); q.fill(); } }
  // A six-metre module is two storeys; the others are one, with windows as tall as they allow.
  const rows = h >= 90 ? 2 : 1, tall = (h - slab * 2) / rows;
  for (let r = 0; r < rows; r++) {
    const y0 = -h + slab + r * tall;
    if (kind === 'lasi') {
      const n = Math.round(w / 18), pw = (w - 6) / n;
      for (let i = 0; i < n; i++) {
        const x = L + 3 + i * pw; q.fillStyle = rnd(seed + i * 3 + r) > 0.78 ? '#ffdf94' : i % 2 ? '#a5d3e4' : '#8fc4da';
        q.beginPath(); q.roundRect(x + 1.2, y0 + 2, pw - 2.4, tall - 4, 2); q.fill();
      }
      q.fillStyle = '#ffffff40'; q.beginPath(); q.moveTo(L + w * 0.3, y0); q.lineTo(L + w * 0.45, y0); q.lineTo(L + w * 0.2, y0 + tall); q.lineTo(L + w * 0.05, y0 + tall); q.fill();
    } else if (kind === 'aula') {
      for (let i = 0; i < 3; i++) windowAt(q, L + 8 + i * 28, y0 + 5, 20, tall - (i === 1 ? 5 : 11), 5 + i * 3, true);
    } else {
      const n = w > 80 ? 3 : 2, wide = 15, high = Math.min(tall - 14, 34);
      const deck = rnd(seed + 60 + r) > 0.5 ? Math.floor(rnd(seed + 61) * n) : -1;
      for (let i = 0; i < n; i++) {
        const x = (i - (n - 1) / 2) * (w / n) - wide / 2;
        windowAt(q, x, y0 + 6.5, wide, i === deck ? tall - 8 : high, seed + i * 5 + r * 17, false);
        if (i === deck) {   // a balcony with a railing
          const by = y0 + tall, bx = x - 4.5, bw = wide + 9;
          q.fillStyle = '#fffaf0'; q.beginPath(); q.roundRect(bx, by - 3, bw, 3.4, 1); q.fill();
          q.fillStyle = INK; q.fillRect(bx, by - 13, bw, 1.6); for (let k = 0.4; k < bw; k += 4.4) q.fillRect(bx + k, by - 13, 1.1, 10.5);
        }
      }
    }
  }
  // Pale slabs above and below, with a little shadow under the upper one.
  q.fillStyle = '#00000024'; q.fillRect(L, -h + slab, w, 2.5);
  q.fillStyle = '#e4dfd3'; q.fillRect(L, -h, w, slab); q.fillStyle = '#cbc5b8'; q.fillRect(L, -slab, w, slab);
  q.restore();
  q.strokeStyle = INK; q.lineWidth = 1.5; q.beginPath(); q.roundRect(L + 0.75, -h + 0.75, w - 1.5, h - 1.5, 3); q.stroke();
}
function drawFloor(f) {
  const key = `${f.kind}|${f.w}|${f.h}|${f.seed % 24}`, k = Math.min(4, U * DPR);
  let c = sprites.get(key);
  if (!c) {
    c = canvas((f.w + 4) * k, (f.h + 4) * k); const q = c.getContext('2d');
    q.scale(k, k); q.translate(f.w / 2 + 2, f.h + 2); paintFloor(q, { ...f, seed: f.seed % 24 }); sprites.set(key, c);
  }
  g.drawImage(c, -f.w / 2 - 2, -f.h - 2, f.w + 4, f.h + 4);
}

function tower(r) {
  const top = topY(), s = sway(r), n = wreck ? wreck.at : floors.length, view = (W > H ? 260 : 330) / zoom;
  for (let i = 0; i < n; i++) {
    const f = floors[i];
    if (f.y + f.h < camY - view || f.y > camY + 900 / zoom) continue;
    const x = f.x + s * bend(f.y, top), turn = Math.atan2(s * (bend(f.y + f.h, top) - bend(f.y, top)), f.h);
    g.save(); g.translate(x, -f.y); g.rotate(turn); drawFloor(f); g.restore();
  }
}
// A floor by its own middle, turned: falling, or lying on the ground.
function loose(o) { g.save(); g.translate(o.x, -o.y); g.rotate(o.a); g.translate(0, o.h / 2); drawFloor(o); g.restore(); }

// ---- The crane: a lattice jib, a trolley, two cables, a hook block and slings ----
function jib(y, tx) {
  const x0 = camX - W / U, x1 = camX + W / U, h = 24;
  g.strokeStyle = '#f2b431'; g.lineWidth = 4; g.lineCap = 'round'; g.beginPath(); g.moveTo(x0, -y); g.lineTo(x1, -y); g.moveTo(x0, -y - h); g.lineTo(x1, -y - h); g.stroke();
  g.strokeStyle = '#dc9a20'; g.lineWidth = 2.2; g.beginPath();
  for (let x = Math.floor(x0 / 28) * 28; x < x1; x += 28) { g.moveTo(x, -y); g.lineTo(x + 14, -y - h); g.lineTo(x + 28, -y); }
  g.stroke();
  g.fillStyle = '#3b434b'; g.fillRect(tx - 13, -y - 1, 26, 7); g.fillStyle = '#20262b'; for (const d of [-9, 9]) { g.beginPath(); g.arc(tx + d, -y - 1, 3, 0, 7); g.fill(); }
}
function hanging(r) {
  const c = crane; if (!c) return;
  const top = topY(), air = c.state === 'fall' ? T + r - c.t0 : 0, born = Math.min(1, (T + r - c.born) / 0.25);
  const hx = c.state === 'fall' ? c.x : hookX(c, r), x = c.state === 'fall' ? fallX(c, air) : hx;
  const y = top + TUNE.gap - (c.state === 'fall' ? TUNE.g * air * air / 2 : 0) + (1 - born) * 110;
  const swing = (hx - c.cx) / TUNE.swing, tilt = -0.07 * swing * Math.max(0, 1 - air * 4);
  const hook = top + TUNE.gap + c.h + 26 + (c.state === 'fall' ? Math.min(60, air * 160) : (1 - born) * 110), arm = top + TUNE.gap + 230, tx = c.cx + (hx - c.cx) * 0.55;
  jib(arm, tx);
  g.strokeStyle = INK; g.lineWidth = 1.6;
  g.beginPath(); g.moveTo(tx - 5, -arm); g.lineTo(hx - 4, -hook - 10); g.moveTo(tx + 5, -arm); g.lineTo(hx + 4, -hook - 10); g.stroke();
  if (c.state === 'hang') {
    g.beginPath(); for (const d of [-1, 1]) { const ex = d * (c.w / 2 - 7); g.moveTo(hx, -hook + 5); g.lineTo(hx + ex * Math.cos(tilt) + c.h * Math.sin(tilt), -(y + c.h * Math.cos(tilt)) + ex * Math.sin(tilt)); } g.stroke();
  }
  g.fillStyle = '#f7b733'; g.beginPath(); g.roundRect(hx - 7, -hook - 12, 14, 12, 2); g.fill();
  g.fillStyle = '#20262b'; g.fillRect(hx - 7, -hook - 7, 14, 2.4);
  g.strokeStyle = '#4a5259'; g.lineWidth = 2.2; g.beginPath(); g.arc(hx, -hook + 3.5, 3.4, -1.6, 2.6); g.stroke();
  g.save(); g.translate(x, -y); g.rotate(tilt); drawFloor(c);
  const left = patience(floors.length) - (T - c.born);
  if (c.state === 'hang' && left < 2 && Math.floor(left * 5) % 2) { g.strokeStyle = '#ff4d3d'; g.lineWidth = 3; g.strokeRect(-c.w / 2, -c.h, c.w, c.h); }
  g.restore();
  if (c.wind) windsock(hx + 7, -hook - 6, c.wind);
}
function windsock(x, y, wind) {
  const d = Math.sign(wind), k = Math.abs(wind) / 34, wave = Math.sin(T * 9) * 2.5;
  g.save(); g.translate(x, y); g.fillStyle = '#6b7488'; g.fillRect(-1, -28, 2, 28); g.scale(d, 1);
  for (let i = 0; i < 5; i++) { const l = 7 + 6 * k, dy = n => -26 + (1 - k) * n * 3 + wave * n / 5; g.fillStyle = i % 2 ? '#f2efe8' : '#e2542f'; g.beginPath(); g.moveTo(i * l, dy(i)); g.lineTo((i + 1) * l, dy(i + 1)); g.lineTo((i + 1) * l, dy(i + 1) + 10 - i); g.lineTo(i * l, dy(i) + 11 - i); g.fill(); }
  g.restore();
}

function lines() {
  const list = MARKS.map(([m, name]) => [m, name, '#ffffffcc']);
  if (roundBest > 0) list.push([roundBest, 'Ennätys', '#ffd166']);
  g.textAlign = 'left'; g.font = '700 11px system-ui,sans-serif'; g.lineJoin = 'round';
  const left = camX - anchorX() / U + 8;
  for (const [m, name, col] of list) {
    const y = m * 16;
    if (Math.abs(y - topY()) > 700) continue;
    g.strokeStyle = col; g.lineWidth = 1.2; g.setLineDash([6, 6]);
    g.beginPath(); g.moveTo(camX - W / U, -y); g.lineTo(camX + W / U, -y); g.stroke(); g.setLineDash([]);
    const at = -y + (col === '#ffd166' ? 13 : -5), text = `${name} ${m} m`;
    g.strokeStyle = '#16304bcc'; g.lineWidth = 3; g.strokeText(text, left, at); g.fillStyle = col; g.fillText(text, left, at);
  }
}

// The building site: a slab, sand, and grass with a street in front, in flat colours.
function ground(u) {
  const x0 = camX - W / u, w = 2 * W / u, bar = (c, x, y, l, h, r = 0) => { g.fillStyle = c; g.beginPath(); g.roundRect(x, y, l, h, r); g.fill(); };
  bar('#86b867', x0, 0, w, 2 * H / u); bar('#9cca79', x0, 0, w, 5);
  bar('#d9d4c6', x0, 42, w, 52); bar('#6f7780', x0, 46, w, 44);
  for (let x = Math.floor(x0 / 44) * 44; x < x0 + w; x += 44) bar('#f7f3e6', x, 66, 22, 2.6, 1.3);
  bar('#dcbf86', -200, -2, 400, 15, 7); bar('#d6d3c8', -150, -2, 300, 8, 3);
}

function draw(r) {
  const high = camY;
  sky(high / 16);
  g.setTransform(DPR, 0, 0, DPR, 0, 0); g.clearRect(0, 0, W, H);
  backdrop(high);
  const u = U * zoom;
  g.save(); g.translate(anchorX(), anchorY()); g.scale(u, u); g.translate(-camX, camY);
  if (camY < 400 / zoom) ground(u);
  if (phase === 'play') lines();
  tower(r);
  if (wreck) for (const o of wreck.bodies) loose(o);
  for (const t of tumbling) loose(t);
  if (phase === 'play') hanging(r);
  for (const b of bits) { const k = b.t / b.life, s = b.r * (1 + k * 2.2) * (phase === 'play' ? 1 : 2); g.globalAlpha = (1 - k) * 0.8; g.drawImage(puff, b.x - s, -b.y - s, 2 * s, 2 * s); }
  g.globalAlpha = 1;
  g.restore();
}

// A small crooked tower behind the menu.
function menuTower() {
  let y = 0;
  [['aula', 0], ['tiili', 6], ['rappaus', -9], ['lasi', 8], ['puu', -4], ['tiili', 12], ['rappaus', 2]].forEach(([kind, x], i) => {
    floors.push({ x, y, h: 48, w: 92, kind, seed: i * 7 + 2 }); y += 48;
  });
  amp = 0; snapCamera();
}
