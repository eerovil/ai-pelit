'use strict';
// Möhkäle: drawing. The rock is kept on a canvas of its own (CS px a unit, VC px a voxel) and only
// the voxels that change are drawn again, straight into pixels; each frame copies the part on screen. Stars and Earth sit
// on #bg, drawn only when the size or the day changes.

// The rock canvas is 3 px a voxel: the rock is big (GW x GH units), and a phone keeps it in memory.
const CS = 12, VC = CS / RES;
const rockCv = document.createElement('canvas');
rockCv.width = GW * CS; rockCv.height = GH * CS;
const rockCx = rockCv.getContext('2d');
// The map: one pixel a unit, drawn small in the corner and for the flights.
const miniCv = document.createElement('canvas');
miniCv.width = GW; miniCv.height = GH;
const miniCx = miniCv.getContext('2d');

const cv = document.getElementById('c'), cx = cv.getContext('2d');
const bgCv = document.getElementById('bg'), bgCx = bgCv.getContext('2d');
let VW = 360, VH = 640, DPR = 1, S = 18;   // the view in CSS px, and px per cell
const cam = { x: ROCK_CX, y: 20, shake: 0 };

function hash(x, y) { let h = (x * 374761393 + y * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }

function rgbOf(hex) { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
function shade(hex, f) {
  const c = rgbOf(hex).map(v => Math.max(0, Math.min(255, Math.round(v * f))));
  return 'rgb(' + c[0] + ',' + c[1] + ',' + c[2] + ')';
}
const RGB = BLOCKS.map(b => b && { c: rgbOf(b.color), d: rgbOf(b.dark) });
const PAD_LINE = rgbOf('#c5ced6');

// One voxel's colour: stone darker towards the centre with a little noise, the hard layers the
// same in their own colours (obsidian with a glint), ore in its own colours with a glint now and
// then. Written into out[0..2].
function voxelColor(x, y, t, out) {
  // v7: rock not yet seen is painted dark into the rock picture itself (a second layer over it
  // halved the frame rate on a slow phone: measured).
  if (!seen[y * NX + x]) {
    const n = (hash(x >> 1, y >> 1) - 0.5) * 6;
    out[0] = 34 + n; out[1] = 30 + n; out[2] = 28 + n; return;
  }
  const h = hash(x, y), b = RGB[t];
  if (t === PAD) {
    const c = (x + (y >> 1)) % 6 === 0 ? b.d : y % RES === 0 ? PAD_LINE : b.c;
    out[0] = c[0]; out[1] = c[1]; out[2] = c[2]; return;
  }
  if (isOre(t)) {
    if (h > 0.85) { const k = t < 4 ? 1.35 : 0; for (let i = 0; i < 3; i++) out[i] = k ? Math.min(255, b.c[i] * k) : 255; }
    else { const c = h > 0.35 ? b.c : b.d; out[0] = c[0]; out[1] = c[1]; out[2] = c[2]; }
    return;
  }
  const dq = Math.hypot((x / RES - ROCK_CX) / ROCK_RX, (y / RES - ROCK_CY) / ROCK_RY);
  let f = 0.72 + 0.28 * Math.min(1, dq) + (h - 0.5) * 0.14 + (hash(x >> 2, y >> 2) - 0.5) * 0.08;
  if (t !== 1) f = 0.85 + (f - 0.72) * 0.6;
  if (t === 10 && h > 0.93) f = 2.2;
  for (let i = 0; i < 3; i++) out[i] = Math.max(0, Math.min(255, b.c[i] * f));
}

// Paints voxels x0..x1, y0..y1 (inclusive) into the rock canvas in one go: each voxel VC x VC px,
// with a light rim where open space is above it and a dark one below and at the sides. Done in
// bands, so the buffer stays small.
const _col = [0, 0, 0];
function paintRegion(x0, y0, x1, y1) {
  x0 = Math.max(0, x0); y0 = Math.max(0, y0); x1 = Math.min(NX - 1, x1); y1 = Math.min(NY - 1, y1);
  if (x0 > x1 || y0 > y1) return;
  const w = (x1 - x0 + 1) * VC, band = Math.max(1, Math.min(y1 - y0 + 1, Math.floor(200000 / w)));
  let img = null;
  for (let by = y0; by <= y1; by += band) {
    const rows = Math.min(band, y1 - by + 1);
    if (!img || img.height !== rows * VC) img = rockCx.createImageData(w, rows * VC);
    const px = img.data;
    px.fill(0);
    for (let y = by; y < by + rows; y++) for (let x = x0; x <= x1; x++) {
      const t = grid[y * NX + x];
      if (!t) continue;
      voxelColor(x, y, t, _col);
      const top = !solid(x, y - 1), bot = !solid(x, y + 1), lf = !solid(x - 1, y), rt = !solid(x + 1, y);
      const ox = (x - x0) * VC, oy = (y - by) * VC;
      for (let j = 0; j < VC; j++) for (let i = 0; i < VC; i++) {
        let r = _col[0], g = _col[1], bl = _col[2];
        if (j === 0 && top) { r += (255 - r) * 0.35; g += (240 - g) * 0.35; bl += (220 - bl) * 0.35; }
        let k = 1;
        if (j === VC - 1 && bot) k *= 0.6;
        if (i === 0 && lf) k *= 0.6;
        if (i === VC - 1 && rt) k *= 0.6;
        const o = ((oy + j) * w + ox + i) * 4;
        px[o] = r * k; px[o + 1] = g * k; px[o + 2] = bl * k; px[o + 3] = 255;
      }
    }
    rockCx.putImageData(img, x0 * VC, by * VC);
  }
}

// The map's pixel for one unit: the best ore seen in it, the pad, or the stone most of it is.
// v7: ore and layers not yet seen do not show (the map would give the dark away); a unit with
// none of its rock seen is dark stone.
const _mini = new ImageData(1, 1), UNSEEN_MINI = [52, 46, 42];
function unitColor(ux, uy, out) {
  let best = 0, rock = 0, pad = false, stone = 1, lit = 0;
  for (let y = uy * RES; y < (uy + 1) * RES; y++) for (let x = ux * RES; x < (ux + 1) * RES; x++) {
    const i = y * NX + x, t = grid[i];
    if (!t) continue;
    rock++;
    if (!seen[i]) continue;
    lit++;
    if (t === PAD) pad = true;
    else if (isOre(t)) { if (BLOCKS[t].value > (best ? BLOCKS[best].value : 0)) best = t; }
    else stone = t;
  }
  if (rock < VOX / 3) { out[3] = 0; return; }
  const c = pad ? [232, 238, 244] : best ? RGB[best].c : !lit ? UNSEEN_MINI : RGB[stone].c.map(v => v * (stone === 1 ? 1.05 : 1.2));
  out[0] = c[0]; out[1] = c[1]; out[2] = c[2]; out[3] = 255;
}
function paintMiniUnit(ux, uy) {
  const p = _mini.data;
  unitColor(ux, uy, p);
  miniCx.putImageData(_mini, ux, uy);
}
function paintMini() {
  const img = miniCx.createImageData(GW, GH), p = img.data, c = [0, 0, 0, 0];
  for (let uy = 0; uy < GH; uy++) for (let ux = 0; ux < GW; ux++) {
    unitColor(ux, uy, c);
    const o = (uy * GW + ux) * 4;
    p[o] = c[0]; p[o + 1] = c[1]; p[o + 2] = c[2]; p[o + 3] = c[3];
  }
  miniCx.putImageData(img, 0, 0);
}

function paintAround(x, y) {
  paintRegion(x - 1, y - 1, x + 1, y + 1);
  if (x >= 0 && y >= 0 && x < NX && y < NY) paintMiniUnit((x / RES) | 0, (y / RES) | 0);
}
// Many removed voxels at once (a shell, a loose piece): one box round them all, and their units.
function paintCells(list) {
  if (!list.length) return;
  if (list.length < 12) { for (const c of list) paintAround(c.x, c.y); return; }
  let x0 = NX, y0 = NY, x1 = -1, y1 = -1;
  for (const c of list) { x0 = Math.min(x0, c.x); y0 = Math.min(y0, c.y); x1 = Math.max(x1, c.x); y1 = Math.max(y1, c.y); }
  paintRegion(x0 - 1, y0 - 1, x1 + 1, y1 + 1);
  for (let uy = Math.max(0, (y0 / RES) | 0); uy <= Math.min(GH - 1, (y1 / RES) | 0); uy++)
    for (let ux = Math.max(0, (x0 / RES) | 0); ux <= Math.min(GW - 1, (x1 / RES) | 0); ux++) paintMiniUnit(ux, uy);
}
// v7: the voxels the lamp or the scanner lit since the last frame, painted again in one box, with
// their map units in one put. Done before the frame draws the rock picture: a put into a picture
// the frame has already drawn from makes the browser finish that draw first (50 ms a frame on a
// slow phone: measured).
function fogFlush() {
  if (!fogDirty) return;
  const x0 = Math.max(0, fogDirty[0]), y0 = Math.max(0, fogDirty[1]), x1 = Math.min(NX - 1, fogDirty[2]), y1 = Math.min(NY - 1, fogDirty[3]);
  fogDirty = null;
  paintRegion(x0, y0, x1, y1);
  const ux0 = (x0 / RES) | 0, uy0 = (y0 / RES) | 0, ux1 = (x1 / RES) | 0, uy1 = (y1 / RES) | 0;
  const img = miniCx.createImageData(ux1 - ux0 + 1, uy1 - uy0 + 1), p = img.data, c = [0, 0, 0, 0];
  for (let uy = uy0; uy <= uy1; uy++) for (let ux = ux0; ux <= ux1; ux++) {
    unitColor(ux, uy, c);
    const o = ((uy - uy0) * img.width + ux - ux0) * 4;
    p[o] = c[0]; p[o + 1] = c[1]; p[o + 2] = c[2]; p[o + 3] = c[3];
  }
  miniCx.putImageData(img, ux0, uy0);
}
function paintRock() {
  fogDirty = null; // all of it is painted now
  rockCx.clearRect(0, 0, rockCv.width, rockCv.height);
  paintRegion(0, 0, NX - 1, NY - 1);
  paintMini();
}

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
  const day = G ? G.day : 1, er = 18 + day * 2.2;
  const ex = 24 + er * 0.3, ey = VH - 30 - er * 0.2;
  const g = c.createRadialGradient(ex - er * 0.3, ey - er * 0.3, er * 0.1, ex, ey, er);
  g.addColorStop(0, '#6fb6ff'); g.addColorStop(1, '#174d8c');
  c.globalAlpha = 0.55;
  c.fillStyle = g; c.beginPath(); c.arc(ex, ey, er, 0, 7); c.fill();
  c.fillStyle = '#3f9b54';
  c.beginPath(); c.ellipse(ex - er * 0.2, ey - er * 0.1, er * 0.35, er * 0.22, 0.5, 0, 7); c.fill();
  c.beginPath(); c.ellipse(ex + er * 0.35, ey + er * 0.3, er * 0.2, er * 0.3, -0.3, 0, 7); c.fill();
  c.globalAlpha = 1;
}

// World cell -> screen px.
function sxOf(x) { return (x - cam.x) * S + VW / 2; }
function syOf(y) { return (y - cam.y) * S + VH / 2; }

function moveCamera(dt, snap) {
  const d = G && G.dive;
  if (!d) return;
  // The camera looks a unit above the feet, along the miner's frame.
  const U = upVec(d), tx = d.x + U[0], ty = d.y + U[1];
  cam.shake = Math.max(0, cam.shake - dt);
  if (snap) { cam.x = tx; cam.y = ty; return; }
  const k = 1 - Math.exp(-dt * 6);
  cam.x += (tx - cam.x) * k; cam.y += (ty - cam.y) * k;
  if (Math.abs(tx - cam.x) < 0.002) cam.x = tx;
  if (Math.abs(ty - cam.y) < 0.002) cam.y = ty;
}

function drawLander(d) {
  const x = sxOf(d.lx), y = syOf(d.ly), w = LANDER_W * S, h = LANDER_H * S;
  cx.save();
  // Stood on its pad: turned so its feet face the rock on any side.
  cx.translate(x, y); cx.rotate(d.lup + Math.PI / 2);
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
  const U = upVec(d), cl = d.climb || 0;
  let x = sxOf(d.x - U[0] * cl), y = syOf(d.y - U[1] * cl);
  // The drill shakes the miner a little while it bites.
  if (d.dig && (d.dig.x !== null || d.dig.air) && d.dig.tool === 'pora') { x += (Math.random() - 0.5) * S * 0.06; y += (Math.random() - 0.5) * S * 0.06; }
  drawFigure(x, y, d.up + Math.PI / 2, d, now);
}
// The miner drawn standing at screen point (x, y), turned by rot; d says what it does.
function drawFigure(x, y, rot, d, now) {
  const u = S;
  cx.save();
  cx.translate(x, y);
  cx.rotate(rot);
  cx.scale(d.face || 1, 1);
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
  // The tool, pointed the dig way and moving as its kind does: the pick chops at each strike, the
  // sledgehammer swings far back and down, the cutters hold still.
  const a = d.dig && typeof d.dig.a === 'number' ? d.dig.a : null;
  let ang = 0.5;
  if (a !== null) ang = Math.atan2(Math.sin(a), Math.cos(a) * (d.face || 1));
  if (d.dig && (d.dig.x !== null || d.dig.air)) {
    const t = toolOf();
    if (t.beat) { const k = d.dig.beat / t.beat; ang -= (t.id === 'moukari' ? 1.6 : 0.7) * (k < 0.8 ? k / 0.8 : (1 - k) / 0.2); }
    else if (t.id === 'pora') ang += Math.sin(now * 90) * 0.04;
  }
  cx.save();
  cx.translate(u * 0.12, -u * 0.42);
  cx.rotate(ang);
  cx.fillStyle = '#7a5230'; cx.fillRect(0, -u * 0.04, u * 0.42, u * 0.08);
  const tl = Math.min(5, d.tl !== undefined ? d.tl : G.up.tool); // d.tl: a friend's tool (v6)
  cx.fillStyle = tl === 4 ? '#7d8f5a' : tl >= 3 ? '#ff5d8f' : tl >= 2 ? '#c9d2d8' : '#9aa3aa';
  if (tl === 1) cx.fillRect(u * 0.32, -u * 0.17, u * 0.22, u * 0.34);
  else if (tl >= 2) cx.fillRect(u * 0.36, -u * 0.06, u * 0.2, u * 0.12);
  else { cx.beginPath(); cx.moveTo(u * 0.36, -u * 0.18); cx.lineTo(u * 0.48, 0); cx.lineTo(u * 0.36, u * 0.18); cx.lineTo(u * 0.42, 0); cx.fill(); }
  if (tl === 4) { cx.fillRect(u * 0.3, -u * 0.09, u * 0.34, u * 0.18); }
  if (tl === 5 && d.dig && (d.dig.x !== null || d.dig.air)) {
    cx.fillStyle = 'rgba(200,162,255,' + (0.5 + Math.random() * 0.4).toFixed(2) + ')';
    cx.beginPath(); cx.arc(u * 0.62, 0, u * (0.1 + Math.random() * 0.08), 0, 7); cx.fill();
  }
  cx.restore();
  cx.restore();
}

// The strip being cut: outlined, and brighter as it gives way.
function drawDig(d) {
  // v7: the scanner's ring, growing out from where it started.
  if (scanRing) {
    const k = scanRing.t / SCAN_GROW;
    cx.strokeStyle = 'rgba(120,230,255,' + (0.5 * (1 - k)).toFixed(2) + ')'; cx.lineWidth = 2;
    cx.beginPath(); cx.arc(sxOf(scanRing.x), syOf(scanRing.y), scanRing.r * S * k, 0, 7); cx.stroke();
  }
  const g = d.dig;
  if (g && g.air && TOOLS.find(t => t.id === g.tool).reach > 3) {
    // A laser with nothing in reach: the beam its full length, fading out.
    const U = upVec(d), b0x = d.x + U[0] * 0.42 + Math.cos(g.w) * 0.6, b0y = d.y + U[1] * 0.42 + Math.sin(g.w) * 0.6;
    const L = TOOLS.find(t => t.id === g.tool).reach / RES, ex = b0x + Math.cos(g.w) * L, ey = b0y + Math.sin(g.w) * L;
    const gr = cx.createLinearGradient(sxOf(b0x), syOf(b0y), sxOf(ex), syOf(ey));
    const col = g.tool === 'plasma' ? '200,150,255' : '255,70,110';
    gr.addColorStop(0, 'rgba(' + col + ',.85)'); gr.addColorStop(1, 'rgba(' + col + ',0)');
    cx.strokeStyle = gr; cx.lineWidth = Math.max(2, S * (g.tool === 'plasma' ? 0.22 : 0.12));
    cx.beginPath(); cx.moveTo(sxOf(b0x), syOf(b0y)); cx.lineTo(sxOf(ex), syOf(ey)); cx.stroke();
  }
  if (!g || g.x === null) return;
  // The laser's beam from the tool to the rock it cuts.
  if (TOOLS.find(t => t.id === g.tool).reach > 3) {
    const U = upVec(d), b0x = d.x + U[0] * 0.42 + Math.cos(g.w) * 0.6, b0y = d.y + U[1] * 0.42 + Math.sin(g.w) * 0.6;
    const ex = (g.x + g.x1 + 1) / 2 / RES, ey = (g.y + g.y1 + 1) / 2 / RES;
    cx.strokeStyle = 'rgba(255,70,110,.85)'; cx.lineWidth = Math.max(2, S * 0.12);
    cx.beginPath(); cx.moveTo(sxOf(b0x), syOf(b0y)); cx.lineTo(sxOf(ex), syOf(ey)); cx.stroke();
    cx.strokeStyle = 'rgba(255,220,230,.9)'; cx.lineWidth = 1;
    cx.beginPath(); cx.moveTo(sxOf(b0x), syOf(b0y)); cx.lineTo(sxOf(ex), syOf(ey)); cx.stroke();
  }
  cx.fillStyle = g.tool === 'plasma' ? 'rgba(200,150,255,' + (0.35 + 0.5 * g.p).toFixed(2) + ')'
    : g.tool === 'laser' ? 'rgba(255,90,120,' + (0.3 + 0.6 * g.p).toFixed(2) + ')'
    : 'rgba(255,230,180,' + (0.25 + 0.6 * g.p).toFixed(2) + ')';
  const v = S / RES;
  if (g.cells) for (let i = 0; i < g.cells.length; i += 2) cx.fillRect(sxOf(g.cells[i] / RES), syOf(g.cells[i + 1] / RES), v + 0.5, v + 0.5);
  else cx.fillRect(sxOf(g.x / RES), syOf(g.y / RES), (g.x1 - g.x + 1) * v, (g.y1 - g.y + 1) * v);
}

function drawDebris() {
  for (const p of debris) {
    const a = Math.max(0, 1 - p.age / 5);
    cx.save();
    cx.globalAlpha = a;
    cx.translate(sxOf(p.cx + p.ox), syOf(p.cy + p.oy));
    cx.rotate(p.rot);
    for (const c of p.cells) {
      cx.fillStyle = BLOCKS[c.t].color;
      cx.fillRect(((c.x + 0.5) / RES - p.cx) * S - S / RES / 2, ((c.y + 0.5) / RES - p.cy) * S - S / RES / 2, S / RES + 0.5, S / RES + 0.5);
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
  drawOreNames(G && G.dive);
}
// v7: the ore just picked up, by name, stacked over the head, rising and fading: drawn last, over
// the lander and the miner, upright on the screen.
function drawOreNames(d) {
  if (!d || !orenames.length) return;
  const U = upVec(d);
  const hx = sxOf(d.x + U[0] * 1.5), hy = syOf(d.y + U[1] * 1.5);
  cx.font = '600 ' + Math.round(Math.max(12, S * 0.7)) + 'px system-ui, sans-serif';
  cx.textAlign = 'center';
  cx.save(); cx.translate(hx, hy); cx.rotate(-viewRot(d));
  orenames.forEach((n, i) => {
    const k = n.t / ORENAME_T, y = -(orenames.length - 1 - i) * Math.max(14, S * 0.8) - k * S * 0.8;
    cx.globalAlpha = Math.min(1, (1 - k) * 2);
    const txt = n.full ? BLOCKS[n.ore].name + ' – ei mahdu' : '+ ' + BLOCKS[n.ore].name;
    cx.lineWidth = 3; cx.strokeStyle = 'rgba(0,0,0,.7)'; cx.strokeText(txt, 0, y);
    cx.fillStyle = n.full ? '#a9b2ba' : BLOCKS[n.ore].color; cx.fillText(txt, 0, y);
  });
  cx.restore();
  cx.globalAlpha = 1; cx.textAlign = 'left';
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
  // v7: the rockets in flight, a bright streak with a flame behind, and their bursts.
  for (const r of rockets) {
    const X = sxOf(r.x), Y = syOf(r.y), tx = sxOf(r.x - r.wx * 0.9) - X, ty = syOf(r.y - r.wy * 0.9) - Y;
    cx.strokeStyle = 'rgba(255,170,60,.8)'; cx.lineWidth = Math.max(3, S * 0.3);
    cx.beginPath(); cx.moveTo(X, Y); cx.lineTo(X + tx * (1.2 + Math.random()), Y + ty * (1.2 + Math.random())); cx.stroke();
    cx.strokeStyle = '#e8eef4'; cx.lineWidth = Math.max(3, S * 0.35);
    cx.beginPath(); cx.moveTo(X, Y); cx.lineTo(X + tx * 0.6, Y + ty * 0.6); cx.stroke();
  }
  for (const b of booms) {
    const k = b.t / 0.6;
    cx.fillStyle = 'rgba(255,170,70,' + (0.75 * (1 - k)).toFixed(2) + ')';
    cx.beginPath(); cx.arc(sxOf(b.x), syOf(b.y), S * ROCKET_R * (0.7 + k * 0.8), 0, 7); cx.fill();
  }
  drawOreBits(G && G.dive);
}
// v7: each ore voxel picked up flies in a little arc into the backpack (on the miner's back, half a
// unit up), or drifts off into space, fading, when the bag is full.
function drawOreBits(d) {
  if (!d || !orebits.length) return;
  const U = upVec(d), R = [-U[1], U[0]], f = d.face || 1;
  const px = d.x + U[0] * 0.5 - R[0] * f * 0.25, py = d.y + U[1] * 0.5 - R[1] * f * 0.25;
  const v = Math.max(3, S / RES);
  for (const b of orebits) {
    let x = b.x, y = b.y, a = 1, sz = v;
    if (b.full) a = Math.max(0, 1 - b.t / 1.6);
    else {
      const k = Math.max(0, Math.min(1, (b.t - b.wait) / 0.45)), e = k * k * (3 - 2 * k);
      x = b.x + (px - b.x) * e + U[0] * Math.sin(k * Math.PI) * 0.6;
      y = b.y + (py - b.y) * e + U[1] * Math.sin(k * Math.PI) * 0.6;
      sz = v * (1 - 0.5 * k);
    }
    cx.globalAlpha = a;
    cx.fillStyle = BLOCKS[b.ore].color;
    cx.fillRect(sxOf(x) - sz / 2, syOf(y) - sz / 2, sz, sz);
  }
  cx.globalAlpha = 1;
}

function drawStick() {
  if (!stick.on) return;
  cx.strokeStyle = 'rgba(255,255,255,.35)'; cx.lineWidth = 3;
  cx.beginPath(); cx.arc(stick.ox, stick.oy, STICK_R, 0, 7); cx.stroke();
  cx.fillStyle = 'rgba(255,255,255,.4)';
  cx.beginPath(); cx.arc(stick.ox + ctl.sx * STICK_R, stick.oy + ctl.sy * STICK_R, 22, 0, 7); cx.fill();
}

// An arrow at the screen's edge pointing home when the lander is out of sight.
function viewRot(d) { return -Math.PI / 2 - d.up; }
// A world point on the turned screen.
function onScreen(d, x, y) {
  const r = viewRot(d), px = sxOf(x) - VW / 2, py = syOf(y) - VH / 2;
  return [VW / 2 + px * Math.cos(r) - py * Math.sin(r), VH / 2 + px * Math.sin(r) + py * Math.cos(r)];
}
function drawHomeArrow(d) {
  const [lx, ly] = onScreen(d, d.lx + Math.cos(d.lup) * LANDER_H / 2, d.ly + Math.sin(d.lup) * LANDER_H / 2), m = 40;
  if (lx > m && lx < VW - m && ly > 70 && ly < VH - m) return;
  const a = Math.atan2(ly - VH / 2, lx - VW / 2);
  const r = Math.min((VW / 2 - m) / Math.abs(Math.cos(a) || 1e-6), (VH / 2 - 80) / Math.abs(Math.sin(a) || 1e-6));
  const x = VW / 2 + Math.cos(a) * r, y = VH / 2 + Math.sin(a) * r;
  cx.save(); cx.translate(x, y); cx.rotate(a);
  cx.fillStyle = d.air < 30 ? '#ff6a5a' : '#ffd65a';
  cx.beginPath(); cx.moveTo(16, 0); cx.lineTo(-8, -11); cx.lineTo(-3, 0); cx.lineTo(-8, 11); cx.fill();
  cx.restore();
  cx.font = '16px system-ui'; cx.textAlign = 'center'; cx.fillText('🚀', x - Math.cos(a) * 22, y - Math.sin(a) * 22 + 6);
}

function drawMini(d) {
  // The map is 96 px wide whatever the rock's size.
  const m = 96 / GW, w = GW * m, h = GH * m, x = VW - w - 10, y = MINI_TOP + (VH < 500 ? 0 : 36);
  cx.fillStyle = 'rgba(4,8,16,.6)'; cx.fillRect(x - 3, y - 3, w + 6, h + 6);
  cx.imageSmoothingEnabled = true;
  cx.drawImage(miniCv, x, y, w, h);
  cx.imageSmoothingEnabled = false;
  // The map stays north up; the miner's dot has a tick toward its up.
  const mx = x + Math.max(0, Math.min(w, d.x * m)), my = y + Math.max(0, Math.min(h, d.y * m)), U = upVec(d);
  cx.strokeStyle = '#fff'; cx.lineWidth = 1;
  cx.beginPath(); cx.moveTo(mx, my); cx.lineTo(mx + U[0] * 5, my + U[1] * 5); cx.stroke();
  cx.fillStyle = '#fff'; cx.fillRect(mx - 1.5, my - 1.5, 3, 3);
  cx.fillStyle = '#ff6a5a'; cx.fillRect(x + d.lx * m - 1.5, y + d.ly * m - 1.5, 3, 3);
  if (typeof miniOthers === 'function') miniOthers(x, y, m);
}

function render(dt, now) {
  fogFlush();
  cx.setTransform(DPR, 0, 0, DPR, 0, 0);
  cx.clearRect(0, 0, VW, VH);
  const d = G && G.dive;
  if (!d) return;
  cx.imageSmoothingEnabled = false;
  // The world turned so the miner's up is up on the screen (and shaken by the sledgehammer).
  cx.save();
  const sh = cam.shake > 0 ? cam.shake * S * 0.8 : 0;
  cx.translate(VW / 2 + (Math.random() - 0.5) * sh, VH / 2 + (Math.random() - 0.5) * sh);
  cx.rotate(viewRot(d));
  cx.translate(-VW / 2, -VH / 2);
  // The part of the rock on screen: a square round the camera, big enough for any turn.
  const half = Math.hypot(VW, VH) / 2 / S + 1, x0 = cam.x - half, y0 = cam.y - half;
  cx.drawImage(rockCv, x0 * CS, y0 * CS, half * 2 * CS, half * 2 * CS, sxOf(x0), syOf(y0), half * 2 * S, half * 2 * S);
  drawDig(d);
  drawShells();
  drawLander(d);
  drawDebris();
  // v6: the friends in a room, and this miner only while its day goes on (done: in the ship's care).
  if (typeof drawOthers === 'function') drawOthers(now);
  if (!d.done) drawMiner(d, now);
  drawSparks(dt);
  cx.restore();
  if (!d.done) drawHomeArrow(d);
  drawMini(d);
  drawStick();
}
