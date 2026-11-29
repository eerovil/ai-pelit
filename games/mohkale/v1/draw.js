'use strict';
// Möhkäle: drawing. The rock is kept on a canvas of its own (CS px a cell) and only the cells that
// change are drawn again; each frame copies the part on screen. Stars and Earth sit on #bg, drawn
// only when the size or the day changes.

const CS = 16;
const rockCv = document.createElement('canvas');
rockCv.width = GW * CS; rockCv.height = GH * CS;
const rockCx = rockCv.getContext('2d');
const miniCv = document.createElement('canvas');
miniCv.width = GW; miniCv.height = GH;
const miniCx = miniCv.getContext('2d');

const cv = document.getElementById('c'), cx = cv.getContext('2d');
const bgCv = document.getElementById('bg'), bgCx = bgCv.getContext('2d');
let VW = 360, VH = 640, DPR = 1, S = 18;   // the view in CSS px, and px per cell
const cam = { x: ROCK_CX, y: 20 };

function hash(x, y) { let h = (x * 374761393 + y * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }

function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const c = k => Math.max(0, Math.min(255, Math.round(((n >> k) & 255) * f)));
  return 'rgb(' + c(16) + ',' + c(8) + ',' + c(0) + ')';
}

function paintCell(x, y) {
  if (x < 0 || y < 0 || x >= GW || y >= GH) return;
  const t = cell(x, y), px = x * CS, py = y * CS;
  rockCx.clearRect(px, py, CS, CS);
  miniCx.clearRect(x, y, 1, 1);
  if (!t) return;
  const stone = BLOCKS[1], h = hash(x, y);
  // Darker towards the centre, a little noise per cell.
  const dq = Math.hypot((x - ROCK_CX) / ROCK_RX, (y - ROCK_CY) / ROCK_RY);
  const f = 0.72 + 0.28 * Math.min(1, dq) + (h - 0.5) * 0.12;
  rockCx.fillStyle = shade(stone.color, f);
  rockCx.fillRect(px, py, CS, CS);
  if (t >= 2) {
    // Ore shows as bright chunks in the stone.
    const b = BLOCKS[t];
    rockCx.fillStyle = b.dark;
    rockCx.fillRect(px + 2, py + 2, CS - 4, CS - 4);
    rockCx.fillStyle = b.color;
    rockCx.fillRect(px + 3 + Math.floor(h * 4), py + 3, 5, 5);
    rockCx.fillRect(px + 8, py + 8 - Math.floor(h * 3), 5, 4);
    if (t === 6) { rockCx.fillStyle = '#e8ffff'; rockCx.fillRect(px + 6, py + 5, 2, 2); }
  } else if (h > 0.7) {
    rockCx.fillStyle = shade(stone.color, f * 0.8);
    rockCx.fillRect(px + 3 + Math.floor(h * 8), py + 4 + Math.floor(h * 6), 3, 3);
  }
  // Edges: light where open space is above, dark where it is below or to the side.
  rockCx.fillStyle = 'rgba(255,240,220,.28)';
  if (!solid(x, y - 1)) rockCx.fillRect(px, py, CS, 3);
  rockCx.fillStyle = 'rgba(0,0,0,.35)';
  if (!solid(x, y + 1)) rockCx.fillRect(px, py + CS - 3, CS, 3);
  if (!solid(x - 1, y)) rockCx.fillRect(px, py, 2, CS);
  if (!solid(x + 1, y)) rockCx.fillRect(px + CS - 2, py, 2, CS);
  miniCx.fillStyle = t >= 2 ? BLOCKS[t].color : shade(stone.color, f * 1.1);
  miniCx.fillRect(x, y, 1, 1);
}
function paintAround(x, y) { for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) paintCell(x + dx, y + dy); }
function paintRock() { for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) paintCell(x, y); }

function resize() {
  const r = cv.getBoundingClientRect();
  VW = Math.max(1, Math.round(r.width)); VH = Math.max(1, Math.round(r.height));
  DPR = Math.min(2, window.devicePixelRatio || 1);
  for (const c of [cv, bgCv]) { c.width = Math.round(VW * DPR); c.height = Math.round(VH * DPR); }
  S = Math.max(14, Math.min(30, Math.round(Math.min(VW, VH) / 20)));
  drawBg();
}

function drawBg() {
  const c = bgCx;
  c.setTransform(DPR, 0, 0, DPR, 0, 0);
  c.fillStyle = '#04060d'; c.fillRect(0, 0, VW, VH);
  for (let i = 0; i < 160; i++) {
    const x = hash(i, 1) * VW, y = hash(i, 2) * VH, s = hash(i, 3);
    c.fillStyle = 'rgba(255,255,255,' + (0.25 + s * 0.6).toFixed(2) + ')';
    c.fillRect(x, y, s > 0.9 ? 2 : 1, s > 0.9 ? 2 : 1);
  }
  // Earth grows day by day in the lower left: the rock is on its way.
  const day = G ? G.day : 1, R = 18 + day * 2.2;
  const ex = 24 + R * 0.3, ey = VH - 30 - R * 0.2;
  const g = c.createRadialGradient(ex - R * 0.3, ey - R * 0.3, R * 0.1, ex, ey, R);
  g.addColorStop(0, '#6fb6ff'); g.addColorStop(1, '#174d8c');
  c.globalAlpha = 0.55;
  c.fillStyle = g; c.beginPath(); c.arc(ex, ey, R, 0, 7); c.fill();
  c.fillStyle = '#3f9b54';
  c.beginPath(); c.ellipse(ex - R * 0.2, ey - R * 0.1, R * 0.35, R * 0.22, 0.5, 0, 7); c.fill();
  c.beginPath(); c.ellipse(ex + R * 0.35, ey + R * 0.3, R * 0.2, R * 0.3, -0.3, 0, 7); c.fill();
  c.globalAlpha = 1;
}

// World cell -> screen px.
function sxOf(x) { return (x - cam.x) * S + VW / 2; }
function syOf(y) { return (y - cam.y) * S + VH / 2; }

function moveCamera(dt, snap) {
  const d = G && G.dive;
  if (!d) return;
  const tx = d.x, ty = d.y - 1;
  if (snap) { cam.x = tx; cam.y = ty; return; }
  const k = 1 - Math.exp(-dt * 6);
  cam.x += (tx - cam.x) * k; cam.y += (ty - cam.y) * k;
  if (Math.abs(tx - cam.x) < 0.002) cam.x = tx;
  if (Math.abs(ty - cam.y) < 0.002) cam.y = ty;
}

function drawLander(d) {
  const x = sxOf(d.lx), y = syOf(d.ly), w = LANDER_W * S, h = LANDER_H * S;
  cx.save();
  cx.translate(x, y);
  cx.strokeStyle = '#9aa7b3'; cx.lineWidth = Math.max(2, S * 0.12);
  cx.beginPath();
  cx.moveTo(-w * 0.32, -h * 0.35); cx.lineTo(-w * 0.5, 0);
  cx.moveTo(w * 0.32, -h * 0.35); cx.lineTo(w * 0.5, 0);
  cx.stroke();
  cx.fillStyle = '#d9dee3';
  cx.beginPath();
  cx.moveTo(-w * 0.36, -h * 0.3); cx.lineTo(w * 0.36, -h * 0.3); cx.lineTo(w * 0.26, -h * 0.85);
  cx.quadraticCurveTo(0, -h * 1.08, -w * 0.26, -h * 0.85); cx.closePath(); cx.fill();
  cx.fillStyle = '#e2574c'; cx.fillRect(-w * 0.36, -h * 0.36, w * 0.72, h * 0.08);
  cx.fillStyle = '#2b6f9e'; cx.beginPath(); cx.arc(0, -h * 0.66, S * 0.32, 0, 7); cx.fill();
  cx.fillStyle = '#8fd3ff'; cx.beginPath(); cx.arc(-S * 0.08, -h * 0.7, S * 0.1, 0, 7); cx.fill();
  cx.restore();
}

function drawMiner(d, now) {
  const x = sxOf(d.x), y = syOf(d.y + (d.climb || 0)), u = S;
  cx.save();
  cx.translate(x, y);
  cx.scale(d.face, 1);
  if (d.stun > 0) cx.rotate(Math.sin(now * 30) * 0.15);
  // Jetpack and its flame.
  cx.fillStyle = '#7d8790'; cx.fillRect(-u * 0.42, -u * 0.78, u * 0.2, u * 0.42);
  if (d.jet && d.stun <= 0) {
    const fl = u * (0.35 + Math.random() * 0.25);
    cx.fillStyle = '#ffb347';
    cx.beginPath(); cx.moveTo(-u * 0.41, -u * 0.36); cx.lineTo(-u * 0.23, -u * 0.36); cx.lineTo(-u * 0.32, -u * 0.36 + fl); cx.fill();
    cx.fillStyle = '#fff3a8';
    cx.beginPath(); cx.moveTo(-u * 0.37, -u * 0.36); cx.lineTo(-u * 0.27, -u * 0.36); cx.lineTo(-u * 0.32, -u * 0.36 + fl * 0.55); cx.fill();
  }
  // Legs, body, helmet.
  const walk = d.ground && Math.abs(d.vx) > 0.4 ? Math.sin(now * 14) * u * 0.08 : 0;
  cx.fillStyle = '#c95a1e';
  cx.fillRect(-u * 0.22, -u * 0.22 + walk, u * 0.16, u * 0.22 - walk);
  cx.fillRect(u * 0.04, -u * 0.22 - walk, u * 0.16, u * 0.22 + walk);
  cx.fillStyle = '#f07a2a';
  cx.fillRect(-u * 0.26, -u * 0.6, u * 0.5, u * 0.42);
  cx.fillStyle = '#f2f4f6';
  cx.beginPath(); cx.arc(0, -u * 0.7, u * 0.24, 0, 7); cx.fill();
  cx.fillStyle = '#243a52';
  cx.beginPath(); cx.ellipse(u * 0.08, -u * 0.7, u * 0.14, u * 0.11, 0, 0, 7); cx.fill();
  cx.fillStyle = 'rgba(160,220,255,.7)'; cx.fillRect(u * 0.06, -u * 0.76, u * 0.06, u * 0.04);
  // The tool, swinging while digging, pointed the dig way.
  const dir = d.dig ? d.dig.dir : null;
  let ang = 0.5;
  if (dir === 'down') ang = 1.4; else if (dir === 'up') ang = -1.3; else if (dir) ang = 0;
  if (d.dig && d.dig.x !== null) ang += Math.sin(now * 26) * 0.35;
  cx.save();
  cx.translate(u * 0.12, -u * 0.42);
  cx.rotate(ang);
  cx.fillStyle = '#7a5230'; cx.fillRect(0, -u * 0.04, u * 0.42, u * 0.08);
  const tl = G.up.tool;
  cx.fillStyle = tl >= 3 ? '#ff5d8f' : tl >= 2 ? '#c9d2d8' : '#9aa3aa';
  if (tl === 1) cx.fillRect(u * 0.34, -u * 0.12, u * 0.16, u * 0.24);
  else if (tl >= 2) cx.fillRect(u * 0.36, -u * 0.06, u * 0.2, u * 0.12);
  else { cx.beginPath(); cx.moveTo(u * 0.36, -u * 0.18); cx.lineTo(u * 0.48, 0); cx.lineTo(u * 0.36, u * 0.18); cx.lineTo(u * 0.42, 0); cx.fill(); }
  if (tl >= 3 && d.dig && d.dig.x !== null) {
    cx.strokeStyle = tl >= 4 ? '#c8a2ff' : '#ff8fb1'; cx.lineWidth = 2;
    cx.beginPath(); cx.moveTo(u * 0.56, 0); cx.lineTo(u * 0.9, 0); cx.stroke();
  }
  cx.restore();
  cx.restore();
}

function drawDig(d) {
  const g = d.dig;
  if (!g || g.x === null) return;
  const x = sxOf(g.x), y = syOf(g.y);
  cx.strokeStyle = 'rgba(255,255,255,.8)'; cx.lineWidth = 2;
  cx.strokeRect(x + 1, y + 1, S - 2, S - 2);
  // Cracks grow with the progress.
  cx.strokeStyle = 'rgba(20,10,5,.85)'; cx.lineWidth = 1.5;
  const n = Math.ceil(g.p * 5);
  cx.beginPath();
  for (let i = 0; i < n; i++) {
    const a = i * 2.4 + 0.6, l = S * 0.5 * Math.min(1, g.p * 1.5);
    cx.moveTo(x + S / 2, y + S / 2);
    cx.lineTo(x + S / 2 + Math.cos(a) * l, y + S / 2 + Math.sin(a) * l);
  }
  cx.stroke();
}

function drawDebris() {
  for (const p of debris) {
    const a = Math.max(0, 1 - p.age / 5);
    cx.save();
    cx.globalAlpha = a;
    cx.translate(sxOf(p.cx + p.ox), syOf(p.cy + p.oy));
    cx.rotate(p.rot);
    for (const c of p.cells) {
      cx.fillStyle = c.t >= 2 ? BLOCKS[c.t].color : '#6f655b';
      cx.fillRect((c.x + 0.5 - p.cx) * S - S / 2, (c.y + 0.5 - p.cy) * S - S / 2, S - 1, S - 1);
    }
    cx.restore();
  }
}

function drawSparks(dt) {
  for (const s of sparks) {
    s.age += dt; s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 6 * dt;
    cx.globalAlpha = Math.max(0, 1 - s.age / s.life);
    cx.fillStyle = s.c;
    cx.fillRect(sxOf(s.x) - S * s.r / 2, syOf(s.y) - S * s.r / 2, S * s.r, S * s.r);
  }
  cx.globalAlpha = 1;
  sparks = sparks.filter(s => s.age < s.life);
}

function drawShells() {
  for (const s of shells) {
    if (!s.done) {
      const k = s.t / s.fall, x = sxOf(s.x), y0 = syOf(s.y - 30), y = y0 + (syOf(s.y) - y0) * k;
      cx.strokeStyle = '#ffe08a'; cx.lineWidth = 3;
      cx.beginPath(); cx.moveTo(x, y - S * 2); cx.lineTo(x, y); cx.stroke();
    } else {
      const k = (s.t - s.fall) / 0.6;
      cx.fillStyle = 'rgba(255,190,90,' + (0.7 * (1 - k)).toFixed(2) + ')';
      cx.beginPath(); cx.arc(sxOf(s.x), syOf(s.y), S * (1 + k * 2.5), 0, 7); cx.fill();
    }
  }
}

function drawStick() {
  if (!stick.on) return;
  cx.strokeStyle = 'rgba(255,255,255,.35)'; cx.lineWidth = 3;
  cx.beginPath(); cx.arc(stick.ox, stick.oy, STICK_R, 0, 7); cx.stroke();
  cx.fillStyle = 'rgba(255,255,255,.4)';
  cx.beginPath(); cx.arc(stick.ox + ctl.sx * STICK_R, stick.oy + ctl.sy * STICK_R, 22, 0, 7); cx.fill();
}

// An arrow at the screen's edge pointing home when the lander is out of sight.
function drawHomeArrow(d) {
  const lx = sxOf(d.lx), ly = syOf(d.ly - LANDER_H / 2), m = 40;
  if (lx > m && lx < VW - m && ly > 70 && ly < VH - m) return;
  const a = Math.atan2(ly - VH / 2, lx - VW / 2);
  const r = Math.min((VW / 2 - m) / Math.abs(Math.cos(a) || 1e-6), (VH / 2 - 80) / Math.abs(Math.sin(a) || 1e-6));
  const x = VW / 2 + Math.cos(a) * r, y = VH / 2 + Math.sin(a) * r;
  cx.save(); cx.translate(x, y); cx.rotate(a);
  cx.fillStyle = d.air < airSecs() * 0.3 ? '#ff6a5a' : '#ffd65a';
  cx.beginPath(); cx.moveTo(16, 0); cx.lineTo(-8, -11); cx.lineTo(-3, 0); cx.lineTo(-8, 11); cx.fill();
  cx.restore();
  cx.font = '16px system-ui'; cx.textAlign = 'center'; cx.fillText('🚀', x - Math.cos(a) * 22, y - Math.sin(a) * 22 + 6);
}

function drawMini(d) {
  const w = GW, h = GH, x = VW - w - 10, y = MINI_TOP + (VH < 500 ? 0 : 36);
  cx.fillStyle = 'rgba(4,8,16,.6)'; cx.fillRect(x - 3, y - 3, w + 6, h + 6);
  cx.drawImage(miniCv, x, y);
  cx.fillStyle = '#fff'; cx.fillRect(x + d.x - 1, y + d.y - 2, 3, 3);
  cx.fillStyle = '#ff6a5a'; cx.fillRect(x + d.lx - 1.5, y + d.ly - 3, 3, 3);
}

function render(dt, now) {
  cx.setTransform(DPR, 0, 0, DPR, 0, 0);
  cx.clearRect(0, 0, VW, VH);
  const d = G && G.dive;
  if (!d) return;
  cx.imageSmoothingEnabled = false;
  // The part of the rock on screen.
  const x0 = cam.x - VW / 2 / S, y0 = cam.y - VH / 2 / S;
  cx.drawImage(rockCv, x0 * CS, y0 * CS, VW / S * CS, VH / S * CS, 0, 0, VW, VH);
  drawDig(d);
  drawShells();
  drawLander(d);
  drawDebris();
  drawMiner(d, now);
  drawSparks(dt);
  drawHomeArrow(d);
  drawMini(d);
  drawStick();
}
