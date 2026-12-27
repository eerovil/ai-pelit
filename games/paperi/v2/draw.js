// The picture: which strokes there are, their order, and drawing them for the view.
'use strict';
const { UNIT } = Geo;
const PALETTE = ['#1a1a1a', '#ffffff', '#8a8f98', '#7a4a21', '#e53935', '#fb8c00', '#fdd835', '#43a047', '#29b6f6', '#1e4fd8', '#8e24aa', '#f06fa8'];
const FAR = 40; // cells more than this many doublings larger than the view are looked at from inside
const BIG = 30000; // px: a cell wider than this is drawn by our own geometry, the canvas would round it

const canvas = document.getElementById('c'), cx = canvas.getContext('2d');
let W = 0, H = 0, dpr = 1; // the screen in CSS px
let least = 1; // px: the whole paper's height when it just fits
let cam = Geo.view(512);

// ---- The strokes
const strokes = new Map(); // idOf(stroke) -> stroke
// What the sheet knows a stroke by. The drawer `o` is set by the server, so nobody can send a stroke
// that passes for another's. One without it, waiting to be sent, is this phone's own.
const idOf = (s) => s.p + (s.o || me) + s.k;
let order = []; // the same ones, bottom first

// A stroke from the network or a finger, with what drawing needs.
function dress(s) {
  s.pts = Geo.unpack(s.d);
  s.cell = Geo.cell(s.p);
  if (s.cell.l <= 45) { const k = 2 ** s.cell.l; s.nx = Number(s.cell.x) / k; s.ny = Number(s.cell.y) / k; }
  const h = s.w / 2;
  s.x0 = s.y0 = Infinity; s.x1 = s.y1 = -Infinity;
  for (let i = 0; i < s.pts.length; i += 2) {
    s.x0 = Math.min(s.x0, s.pts[i] - h); s.x1 = Math.max(s.x1, s.pts[i] + h);
    s.y0 = Math.min(s.y0, s.pts[i + 1] - h); s.y1 = Math.max(s.y1, s.pts[i + 1] + h);
  }
  return s;
}
const under = (a, b) => a.y - b.y || a.i - b.i || (a.k < b.k ? -1 : 1);

function insert(s) {
  const id = idOf(s), old = strokes.get(id);
  if (old) {
    if (old.i === s.i && old.y === s.y) { old.gen = s.gen; return; }
    order.splice(order.indexOf(old), 1);
  }
  let a = 0, b = order.length;
  while (a < b) { const m = (a + b) >> 1; if (under(order[m], s) < 0) a = m + 1; else b = m; }
  order.splice(a, 0, s);
  strokes.set(id, s);
  dirty = true;
  // On top of everything and the picture still fits: only this one is drawn.
  if (!old && a === order.length - 1 && !stale && sameView(shot, cam)) onPaperOnly(shotCx, cam, () => paint(shotCx, s, cam));
  else stale = true;
}
function insertMany(list) {
  for (const s of list) strokes.set(idOf(s), s);
  order = [...strokes.values()].sort(under);
  stale = true;
}
function removeStroke(id) {
  const s = strokes.get(id);
  if (!s) return;
  strokes.delete(id);
  order.splice(order.indexOf(s), 1);
  stale = true;
}

// Where a stroke is for a view: its cell's corner in px from the middle of the screen and px per
// unit, or, for a cell far larger than the screen, the middle of the screen in the stroke's units.
function spot(s, v) {
  if (v.l - s.cell.l > FAR) { const [x, y] = Geo.within(v, s.cell); return { inside: true, x: x * UNIT, y: y * UNIT }; }
  if (v.l <= 36 && s.nx !== undefined) {
    if (v.nl !== v.l || v.nx0 !== v.x || v.ny0 !== v.y) { const k = 2 ** v.l; v.nl = v.l; v.nx0 = v.x; v.ny0 = v.y; v.nx = Number(v.x) / k; v.ny = Number(v.y) / k; }
    const k = 2 ** v.l;
    return { x: ((s.nx - v.nx) * k - v.fx) * v.s, y: ((s.ny - v.ny) * k - v.fy) * v.s, k: v.s * 2 ** (v.l - s.cell.l) / UNIT };
  }
  const p = Geo.place(v, s.cell);
  return { x: p.x, y: p.y, k: p.w / UNIT };
}

// Draws one stroke; the canvas is set so that 0, 0 is the middle of the screen and 1 is a CSS px.
function paint(g, s, v) {
  const t = spot(s, v), hw = W / 2, hh = H / 2;
  if (t.inside) {
    if (Geo.away(s.pts, t.x, t.y) >= (s.w / 2) ** 2) return;
    g.fillStyle = PALETTE[s.c];
    g.fillRect(-hw, -hh, W, H);
    return;
  }
  const { x, y, k } = t;
  if (x + s.x1 * k < -hw || x + s.x0 * k > hw || y + s.y1 * k < -hh || y + s.y0 * k > hh) return;
  const size = Math.max(s.x1 - s.x0, s.y1 - s.y0) * k;
  if (size < 0.6) return;
  g.fillStyle = g.strokeStyle = PALETTE[s.c];
  if (size < 2.5) { g.fillRect(x + s.x0 * k, y + s.y0 * k, (s.x1 - s.x0) * k, (s.y1 - s.y0) * k); return; }
  if (UNIT * k > BIG) return paintBig(g, s, t);
  line(g, s.pts, x, y, k, s.w * k);
}
function line(g, pts, x, y, k, w) {
  if (pts.length === 2) {
    g.beginPath();
    g.arc(x + pts[0] * k, y + pts[1] * k, Math.max(0.4, w / 2), 0, 7);
    g.fill();
    return;
  }
  g.lineWidth = Math.max(0.7, w);
  g.lineJoin = g.lineCap = 'round';
  g.beginPath();
  g.moveTo(x + pts[0] * k, y + pts[1] * k);
  let px = pts[0], py = pts[1];
  for (let i = 2; i < pts.length; i += 2) {
    const a = pts[i], b = pts[i + 1];
    if (i < pts.length - 2 && Math.abs(a - px) + Math.abs(b - py) < 0.6 / k) continue;
    g.lineTo(x + a * k, y + b * k);
    px = a; py = b;
  }
  g.stroke();
}

// A stroke far larger than the screen: only the parts of its edge that are near are drawn.
function paintBig(g, s, { x, y, k }) {
  const R = s.w * k / 2, r = Math.hypot(W, H) / 2 + 2, M = 2 * r, p = s.pts, n = p.length;
  const shapes = [];
  const round = (a, b) => { // the disc at the end of a segment; true if it covers the screen
    const d = Math.hypot(a, b);
    if (d > R + r) return false;
    if (d < R - r) return true;
    const to = Math.atan2(-b, -a), wide = Math.min(Math.PI, 3 * r / R), shape = [];
    for (let i = 0; i <= 48; i++) { const q = to + wide * (i / 24 - 1); shape.push([a + R * Math.cos(q), b + R * Math.sin(q)]); }
    if (wide < Math.PI) {
      const deep = Math.max(0, R - 8 * r);
      for (const q of [to + wide, to - wide]) shape.push([a + deep * Math.cos(q), b + deep * Math.sin(q)]);
    }
    shapes.push(shape);
    return false;
  };
  const all = () => g.fillRect(-W / 2, -H / 2, W, H);
  for (let i = 0; i < n; i += 2) {
    const ax = x + p[i] * k, ay = y + p[i + 1] * k;
    if (round(ax, ay)) return all();
    if (i + 2 >= n) break;
    const bx = x + p[i + 2] * k, by = y + p[i + 3] * k, len = Math.hypot(bx - ax, by - ay);
    if (!len) continue;
    const ux = (bx - ax) / len, uy = (by - ay) / len; // the band between the two ends
    const along = -(ax * ux + ay * uy), side = ay * ux - ax * uy;
    if (along < -r || along > len + r || Math.abs(side) > R + r) continue;
    if (along > r && along < len - r && Math.abs(side) < R - r) return all();
    let quad = [[ax - uy * R, ay + ux * R], [bx - uy * R, by + ux * R], [bx + uy * R, by - ux * R], [ax + uy * R, ay - ux * R]];
    for (const [axis, sign] of [[0, 1], [0, -1], [1, 1], [1, -1]]) quad = clip(quad, axis, sign, M);
    if (quad.length > 2) shapes.push(quad);
  }
  for (const shape of shapes) {
    g.beginPath();
    for (const [a, b] of shape) g.lineTo(a, b);
    g.fill();
  }
}
function clip(poly, axis, sign, M) {
  const out = [], far = (q) => sign * q[axis] - M;
  poly.forEach((q, i) => {
    const o = poly[(i + 1) % poly.length], a = far(q), b = far(o);
    if (a <= 0) out.push(q);
    if ((a < 0 && b > 0) || (a > 0 && b < 0)) { const f = a / (a - b); out.push([q[0] + (o[0] - q[0]) * f, q[1] + (o[1] - q[1]) * f]); }
  });
  return out;
}

// ---- The screen. `shot` is the picture of all finished strokes as the view was; while the view
// moves it is stretched into place, and drawn anew as often as the phone manages.
const shotCanvas = document.createElement('canvas'), shotCx = shotCanvas.getContext('2d');
const overCanvas = document.createElement('canvas'), overCx = overCanvas.getContext('2d');
let shot = null; // the view of the picture
let stale = true; // the picture no longer has the right strokes
let dirty = true; // the screen needs drawing
let cost = 0, drawnAt = 0;
let mine = null; // the stroke under the finger (ui.js)
let overAt = null; // the layer whose upper strokes are on `over`; null: a new picture was taken
const others = new Map(); // strokes others are drawing: drawer and key -> {p, cell, c, w, pts, at}

const sameView = (a, b) => !!a && a.l === b.l && a.s === b.s && a.fx === b.fx && a.fy === b.fy && a.x === b.x && a.y === b.y;
const centred = (g) => g.setTransform(dpr, 0, 0, dpr, W / 2 * dpr, H / 2 * dpr);

function fit() {
  W = innerWidth; H = innerHeight;
  dpr = Math.min(2.5, devicePixelRatio || 1);
  for (const c of [canvas, shotCanvas, overCanvas]) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
  const wasHome = atHome();
  least = Math.max(Geo.LEAST, Math.min((W - 16) / Geo.WIDE, H - 130));
  if (wasHome) cam = Geo.view(least);
  else if (!cam.l && cam.s < least) cam.s = least;
  shot = null;
  stale = dirty = true;
}
const atHome = () => !cam.l && cam.s <= least * 1.001;

function paper(g, v) {
  g.fillStyle = '#5b6b7a';
  g.fillRect(-W / 2, -H / 2, W, H);
  const [a, b, c, d] = Geo.edges(v, 20000);
  g.fillStyle = '#0003';
  g.fillRect(a + 3, b + 4, c - a, d - b);
  g.fillStyle = '#fff';
  g.fillRect(a, b, c - a, d - b);
}
function onPaperOnly(g, v, draw) {
  const [a, b, c, d] = Geo.edges(v, 20000);
  g.save();
  g.beginPath();
  g.rect(a, b, c - a, d - b);
  g.clip();
  draw();
  g.restore();
}
function takeShot() {
  const t = performance.now();
  centred(shotCx);
  paper(shotCx, cam);
  onPaperOnly(shotCx, cam, () => { for (const s of order) paint(shotCx, s, cam); });
  shot = { ...cam };
  stale = false;
  overAt = null;
  drawnAt = performance.now();
  cost = drawnAt - t;
}
// The strokes that lie above the one being drawn, so a much smaller drawing is never covered.
function takeOver(y) {
  if (overAt === y) return;
  overAt = y;
  overCx.setTransform(1, 0, 0, 1, 0, 0);
  overCx.clearRect(0, 0, overCanvas.width, overCanvas.height);
  centred(overCx);
  for (const s of order) if (s.y > y) paint(overCx, s, cam);
}

function frame(now) {
  requestAnimationFrame(frame);
  if (fly) flyOn();
  for (const [k, o] of others) if (now - o.at > 5000) { others.delete(k); dirty = true; }
  if (!dirty && !stale) return;
  const moved = !sameView(shot, cam);
  if (stale || moved) if (!shot || cost < 9 || now - drawnAt > cost * 5) takeShot();
  dirty = stale || !sameView(shot, cam);
  if (dirty) { // the old picture, stretched to where it belongs
    cx.setTransform(1, 0, 0, 1, 0, 0);
    cx.fillStyle = '#5b6b7a';
    cx.fillRect(0, 0, canvas.width, canvas.height);
    const p = Geo.place(cam, shot), k = p.w / shot.s;
    if (k > 1e-4 && k < 1e4) {
      centred(cx);
      const mx = p.x + shot.fx * p.w, my = p.y + shot.fy * p.w;
      cx.drawImage(shotCanvas, mx - W / 2 * k, my - H / 2 * k, W * k, H * k);
    }
  } else {
    cx.setTransform(1, 0, 0, 1, 0, 0);
    cx.drawImage(shotCanvas, 0, 0);
  }
  centred(cx);
  if (others.size || mine) {
    onPaperOnly(cx, cam, () => {
      for (const o of others.values()) drawLive(o);
      if (!mine) return;
      drawLive(mine);
      if (!dirty) { takeOver(mine.y); cx.setTransform(1, 0, 0, 1, 0, 0); cx.drawImage(overCanvas, 0, 0); }
    });
    centred(cx);
  }
  drawEyes(now);
}

function drawLive(o) {
  const p = Geo.place(cam, o.cell), k = p.w / UNIT;
  if (!(p.w > 0.5) || p.w > BIG * 4) return;
  cx.fillStyle = cx.strokeStyle = PALETTE[o.c];
  line(cx, o.pts, p.x, p.y, k, o.w * k);
}

// ---- Flying back to the whole paper.
let fly = false;
function flyOn() {
  dirty = true;
  const deep = cam.l + Math.log2(cam.s / least);
  if (deep < 0.02) { cam = Geo.view(least); fly = false; return moved(); }
  Geo.zoom(cam, 2 ** -Math.min(deep, Math.max(0.05, deep * 0.08)), 0, 0, least);
  const x = Geo.edges(cam, 1e6), near = Math.min(1, 0.25 / Math.max(0.25, deep));
  if (cam.l < 3) Geo.pan(cam, -(x[0] + x[2]) / 2 * near, -(x[1] + x[3]) / 2 * near);
  moved();
}
