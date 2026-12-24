'use strict';
// Drawing only: reads the bike and the course, changes neither.
const canvas = document.getElementById('kuva'), g = canvas.getContext('2d');
const backCanvas = document.getElementById('tausta'), bg = backCanvas.getContext('2d', { alpha: false });
const LOOKS = {
  kesa:   { sky: ['#5fb4e8', '#d9f0f4'], far: '#9cc7bd', near: '#6fa583', top: '#6cbf3f', soil: '#7a5535', deep: '#533722' },
  metsa:  { sky: ['#6fa7c4', '#e6eed6'], far: '#7fa898', near: '#3f7458', top: '#4d8f35', soil: '#5f4630', deep: '#3e2c1d', trees: true },
  kallio: { sky: ['#e0a26c', '#fbe6c0'], far: '#c08c73', near: '#8f6558', top: '#b9b3a8', soil: '#7c7873', deep: '#55524f' },
  luola:  { sky: ['#1e1a2c', '#3a3048'], far: '#2b2438', near: '#352c46', top: '#8d7aa8', soil: '#5a4c70', deep: '#352c46' },
  meri:   { sky: ['#4aa3d8', '#f6e7c8'], far: '#7fb0c4', near: '#5c93ab', top: '#c99a62', soil: '#8c6238', deep: '#5f4124' },
  yo:     { sky: ['#0d1536', '#3b3c72'], far: '#232a55', near: '#1a2145', top: '#4c7f6a', soil: '#34405c', deep: '#212a42', trees: true, stars: true },
  talvi:  { sky: ['#27406e', '#e9a9a0'], far: '#8fa3c4', near: '#5f7aa3', top: '#f4f8ff', soil: '#8b9bb5', deep: '#5e6d8a', trees: true, stars: true },
};
const view = { w: 0, h: 0, dpr: 1, x: 0, y: 0, zoom: 0, look: '' };

function fit() {
  const r = canvas.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
  if (r.width === view.w && r.height === view.h && dpr === view.dpr) return false;
  Object.assign(view, { w: r.width, h: r.height, dpr, look: '' });
  for (const c of [canvas, backCanvas]) { c.width = Math.round(r.width * dpr); c.height = Math.round(r.height * dpr); }
  return true;
}

// Follows the bike: it sits left of the middle, and speed shows more of the road ahead.
function aim(b, snap) {
  const land = view.w > view.h, speed = Math.min(1, Math.hypot(b.vx, b.vy) / 13);
  const wide = land ? 17 + 4 * speed : 10.5 + 3.5 * speed, k = snap ? 1 : 0.07;
  view.zoom += (view.w / wide - view.zoom) * (snap ? 1 : 0.04);
  view.x += (b.x + (view.w / view.zoom) * (0.12 + 0.12 * speed) - view.x) * (snap ? 1 : 0.14);
  view.y += (b.y + (land ? 0.2 : 0.4) - view.y) * (snap ? 1 : Math.max(k, Math.min(0.3, Math.abs(b.vy) * 0.02)));
}
// The pads cover the bottom, so the bike is drawn above the middle of the screen.
const middle = () => view.h * (view.w > view.h ? 0.41 : 0.44);

// The sky never moves: it is drawn once on its own canvas (Skuutti v5).
function drawSky(name) {
  if (view.look === name) return;
  view.look = name;
  const L = LOOKS[name], w = backCanvas.width, h = backCanvas.height, sky = bg.createLinearGradient(0, 0, 0, h * 0.8);
  sky.addColorStop(0, L.sky[0]); sky.addColorStop(1, L.sky[1]);
  bg.fillStyle = sky; bg.fillRect(0, 0, w, h);
  if (L.stars) {
    bg.fillStyle = '#fff';
    for (let i = 0; i < 60; i++) { bg.globalAlpha = 0.3 + (i % 5) / 8; bg.fillRect((i * 0.754877) % 1 * w, (i * 0.56984) % 1 * h * 0.5, 2 * view.dpr, 2 * view.dpr); }
    bg.globalAlpha = 1;
  }
  if (name !== 'luola') { bg.fillStyle = L.stars ? '#f3efd8' : '#fff3b8'; bg.beginPath(); bg.arc(w * 0.76, h * 0.17, 26 * view.dpr, 0, 7); bg.fill(); }
}

function ridge(share, base, high, colour, trees) {
  const move = view.x * view.zoom * share, y0 = middle() + base + view.y * view.zoom * share * 0.5;
  g.fillStyle = colour; g.beginPath(); g.moveTo(0, view.h);
  for (let sx = 0; sx <= view.w + 12; sx += 12) {
    const q = (sx + move) / 90;
    const y = y0 - high * (0.5 + 0.3 * Math.sin(q) + 0.2 * Math.sin(q * 2.3 + 1));
    g.lineTo(sx, y);
  }
  g.lineTo(view.w, view.h); g.fill();
  if (!trees) return;
  g.beginPath();
  const gap = 34;
  for (let i = Math.floor(move / gap) - 1; i < (move + view.w) / gap + 1; i++) {
    const sx = i * gap - move + (i * 7919 % 13), q = (sx + move) / 90, h = 34 + Math.abs(i * 31 % 23);
    const y = y0 - high * (0.5 + 0.3 * Math.sin(q) + 0.2 * Math.sin(q * 2.3 + 1)) + 4;
    g.moveTo(sx - 9, y); g.lineTo(sx, y - h); g.lineTo(sx + 9, y);
  }
  g.fill();
}

// Stones lie in the ground itself, each in its own cell of the course: only the camera moves (#756).
// None is cut by the surface.
const STONE_W = 1.3, STONE_H = 1.5;
function stones(line, i, j, x0, x1, deepY) {
  const from = Math.max(x0, line[i][0]), to = Math.min(x1, line[j][0]);
  for (let cx = Math.floor(from / STONE_W); cx * STONE_W < to; cx++) {
    let top = Infinity;   // the lowest ground over this cell
    for (let k = i; k < j; k++) if (line[k + 1][0] > (cx - 0.4) * STONE_W && line[k][0] < (cx + 1.4) * STONE_W) top = Math.min(top, line[k][1], line[k + 1][1]);
    for (let cy = Math.floor(deepY / STONE_H); cy * STONE_H < top; cy++) {
      const q = Math.abs(Math.sin(cx * 12.9898 + cy * 78.233) * 43758.5453) % 1, r = q * 97 % 1, y = (cy + r) * STONE_H;
      if (q > 0.6 || y > top - 0.6) continue;
      g.beginPath(); g.ellipse((cx + q / 0.6) * STONE_W, y, 0.18 + r * 0.24, 0.1 + r * 0.13, r * 2 - 0.6, 0, 7); g.fill();
    }
  }
}

function drawGround(course, L, x0, x1, deepY) {
  for (const w of course.water) {
    if (w.x1 < x0 || w.x0 > x1) continue;
    g.fillStyle = course.look === 'luola' ? '#d9541e' : '#2f7fb0'; g.fillRect(w.x0, deepY, w.x1 - w.x0, w.y + 0.25 - deepY);
    g.fillStyle = '#ffffff70'; g.fillRect(w.x0, w.y + 0.17, w.x1 - w.x0, 0.08);
  }
  for (const line of course.lines) {
    const a = line[0], z = line[line.length - 1], roof = a[0] === z[0] && a[1] === z[1];
    if (z[0] < x0 || a[0] > x1) continue;
    // Only the points in view, one more on each side.
    let i = 0, j = line.length - 1;
    if (!roof) { while (i + 1 < j && line[i + 1][0] < x0) i++; while (j - 1 > i && line[j - 1][0] > x1) j--; }
    const path = () => { g.beginPath(); for (let k = i; k <= j; k++) g[k === i ? 'moveTo' : 'lineTo'](line[k][0], line[k][1]); };
    path();
    if (!roof) { g.lineTo(line[j][0], deepY); g.lineTo(line[i][0], deepY); }
    g.closePath(); g.fillStyle = L.soil; g.fill();
    g.save(); g.clip(); g.fillStyle = L.deep;
    if (!roof) stones(line, i, j, x0, x1, deepY);
    g.restore();
    path(); g.strokeStyle = L.top; g.lineWidth = 0.16; g.lineJoin = 'round'; g.stroke();
  }
}

function arc(o, from, to) {
  for (const [w, c] of [[0.26, '#7b2d1e'], [0.12, '#ffcf4a']]) {
    g.beginPath(); g.strokeStyle = c; g.lineWidth = w;
    g.arc(o.x, o.y + o.r, o.r + 0.1, from, to); g.stroke();
  }
}

function sausage(x, y, t) {
  g.save(); g.translate(x, y + Math.sin(t * 3 + x) * 0.08); g.rotate(0.35);
  g.lineCap = 'round';
  g.strokeStyle = '#fff6'; g.lineWidth = 0.52; g.beginPath(); g.moveTo(-0.26, 0); g.quadraticCurveTo(0, -0.14, 0.26, 0); g.stroke();
  g.strokeStyle = '#a8371f'; g.lineWidth = 0.3; g.stroke();
  g.strokeStyle = '#e8794e'; g.lineWidth = 0.08; g.beginPath(); g.moveTo(-0.22, 0.07); g.quadraticCurveTo(0, -0.05, 0.22, 0.07); g.stroke();
  g.restore();
}

function campfire(x, y, t) {
  g.lineCap = 'round'; g.strokeStyle = '#6b4424'; g.lineWidth = 0.2;
  g.beginPath(); g.moveTo(x - 0.6, y + 0.1); g.lineTo(x + 0.6, y + 0.35); g.moveTo(x + 0.6, y + 0.1); g.lineTo(x - 0.6, y + 0.35); g.stroke();
  for (const [w, h, c] of [[0.5, 1.7, '#f0641e'], [0.33, 1.2, '#ffa726'], [0.17, 0.7, '#fff0a0']]) {
    const s = Math.sin(t * 9 + w * 20) * 0.12;
    g.fillStyle = c; g.beginPath(); g.moveTo(x - w, y + 0.3); g.quadraticCurveTo(x - w, y + h * 0.6, x + s, y + 0.3 + h);
    g.quadraticCurveTo(x + w, y + h * 0.6, x + w, y + 0.3); g.fill();
  }
  // The chequered flag beside it says "finish" from afar.
  g.strokeStyle = '#eee'; g.lineWidth = 0.09; g.beginPath(); g.moveTo(x - 1.4, y); g.lineTo(x - 1.4, y + 3); g.stroke();
  for (let i = 0; i < 12; i++) { g.fillStyle = (i + (i >> 2)) % 2 ? '#fff' : '#222'; g.fillRect(x - 1.4 + (i % 4) * 0.28, y + 2.1 + (i >> 2) * 0.28, 0.29, 0.29); }
}

function limb(points, width, colour) {
  g.strokeStyle = colour; g.lineWidth = width; g.lineCap = g.lineJoin = 'round';
  g.beginPath(); points.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](p[0], p[1])); g.stroke();
}
// The bend (knee, elbow) between two ends of a limb of two equal bones.
function joint(a, b, bone, side) {
  const dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy) || 1, h = Math.sqrt(Math.max(0, bone * bone - d * d / 4));
  return [(a[0] + b[0]) / 2 - dy / d * h * side, (a[1] + b[1]) / 2 + dx / d * h * side];
}

function drawBike(b, pose) {
  for (const w of [b.rear, b.front]) {
    g.save(); g.translate(w.x, w.y); g.rotate(w.a % (2 * Math.PI));
    g.fillStyle = '#1d1d20'; g.beginPath(); g.arc(0, 0, BIKE.wheelR, 0, 7); g.fill();
    g.fillStyle = '#c9ced6'; g.beginPath(); g.arc(0, 0, 0.23, 0, 7); g.fill();
    g.strokeStyle = '#55585f'; g.lineWidth = 0.035; g.beginPath();
    for (let i = 0; i < 4; i++) { const q = i * Math.PI / 4; g.moveTo(-0.23 * Math.cos(q), -0.23 * Math.sin(q)); g.lineTo(0.23 * Math.cos(q), 0.23 * Math.sin(q)); }
    g.stroke(); g.restore();
  }
  g.save(); g.translate(b.x, b.y); g.rotate(b.a);
  const c = Math.cos(b.a), s = Math.sin(b.a), local = w => [(w.x - b.x) * c + (w.y - b.y) * s, -(w.x - b.x) * s + (w.y - b.y) * c];
  const R = local(b.rear), F = local(b.front), lean = pose.lean;
  limb([R, [-0.1, -0.2]], 0.09, '#8a8f98'); limb([F, [0.42, 0.34]], 0.08, '#b9bec7');
  g.fillStyle = '#3a3d44'; g.beginPath(); g.arc(0, -0.2, 0.2, 0, 7); g.fill();
  g.fillStyle = '#e8432e'; g.beginPath(); g.moveTo(-0.85, 0.24); g.lineTo(-0.25, 0.12); g.lineTo(0.1, 0.28); g.lineTo(0.42, 0.24); g.lineTo(0.3, -0.12); g.lineTo(-0.25, -0.1); g.closePath(); g.fill();
  g.fillStyle = '#26282d'; g.fillRect(-0.6, 0.18, 0.62, 0.09);
  g.fillStyle = '#e8432e'; g.beginPath(); g.ellipse(F[0] - 0.02, F[1] + 0.42, 0.36, 0.07, -0.1, 0, 7); g.fill();
  limb([[0.42, 0.34], [0.32, 0.46]], 0.06, '#26282d');
  // The rider: the hips and shoulders move with the lean, the head is where the physics has it.
  const hip = [-0.3 + 0.16 * lean, 0.36 + 0.05 * Math.abs(lean)], neck = [-0.02 + 0.1 * lean, 0.76], hand = [0.33, 0.45], foot = [-0.02, -0.24];
  limb([hip, joint(hip, foot, 0.36, 1), foot], 0.15, '#2d4a86'); limb([foot, [0.12, -0.25]], 0.12, '#1b1b1f');
  limb([hip, neck], 0.24, '#2f8f5b');
  limb([neck, joint(neck, hand, 0.27, -1), hand], 0.1, '#36a368');
  const [hx, hy] = BIKE.head;
  g.fillStyle = '#ffcf4a'; g.beginPath(); g.arc(hx, hy, 0.2, 0, 7); g.fill();
  g.fillStyle = '#20242c'; g.beginPath(); g.ellipse(hx + 0.1, hy - 0.01, 0.12, 0.09, 0, 0, 7); g.fill();
  limb([[hx + 0.05, hy + 0.15], [hx + 0.28, hy + 0.13]], 0.05, '#d99a1a');
  g.restore();
}

// S: { course, bike, got, check, time, lean, dust }
function draw(S) {
  const { course, bike } = S, L = LOOKS[course.look];
  drawSky(course.look);
  g.setTransform(view.dpr, 0, 0, view.dpr, 0, 0); g.clearRect(0, 0, view.w, view.h);
  ridge(0.12, view.h * 0.12, 90, L.far, false); ridge(0.3, view.h * 0.2, 70, L.near, L.trees);
  const z = view.zoom, half = view.w / 2 / z, x0 = view.x - half - 1, x1 = view.x + half + 1, deepY = view.y - (view.h - middle()) / z - 1;
  g.translate(view.w / 2, middle()); g.scale(z, -z); g.translate(-view.x, -view.y);
  const seen = x => x > x0 - 4 && x < x1 + 4;
  course.loops.forEach(o => { if (seen(o.x)) arc(o, Math.PI / 2, Math.PI * 1.5); });   // the way down, behind the bike
  if (seen(course.finish)) campfire(course.finish + 1, course.finishY, S.time);
  course.checks.forEach(([x, y], i) => {
    if (!seen(x)) return;
    const on = S.check > i;
    limb([[x, y], [x, y + 2.2]], 0.09, '#eee'); g.fillStyle = on ? '#59d27a' : '#ff8b3d';
    g.beginPath(); g.moveTo(x, y + 2.2); g.lineTo(x + 0.95, y + 1.85); g.lineTo(x, y + 1.5); g.fill();
  });
  drawGround(course, L, x0, x1, deepY);
  course.items.forEach(([x, y], i) => { if (!S.got[i] && seen(x)) sausage(x, y, S.time); });
  drawBike(bike, S);
  course.loops.forEach(o => { if (seen(o.x)) arc(o, -Math.PI / 2, Math.PI / 2); });     // the way up, in front
  for (const d of S.dust) { g.globalAlpha = Math.max(0, d.life) * 0.8; g.fillStyle = d.wet ? '#bfe6ff' : L.top; g.beginPath(); g.arc(d.x, d.y, 0.05 + 0.12 * (1 - d.life), 0, 7); g.fill(); }
  g.globalAlpha = 1;
}
