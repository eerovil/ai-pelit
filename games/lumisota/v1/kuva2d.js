'use strict';
// The picture. Three canvases lie on each other: the ground (#maa) and the snowfall haze (#sumu) are painted rarely and moved
// by CSS, which costs nothing, and only the war itself (#c) is drawn on every frame.
const view = { turn: false, W: 360, H: 640, dpr: 1, area: null, x: FORT[0], y: FORT[1], s: 20 };   // x, y: what the middle looks at; turn: sideways, own fort on the left
const place = (x, y) => view.turn ? [FIELD.h - y, x] : [x, y];
const onScreen = dir => view.turn ? Math.atan2(Math.cos(dir), -Math.sin(dir)) : dir;   // a direction on the field, as seen
const TILT = 0.88, EDGE = 9, FINE = 26;   // EDGE: the forest round the field; FINE: dots a step in the ready pictures
const size = () => view.turn ? [FIELD.h, FIELD.w] : [FIELD.w, FIELD.h];

function to(x, y, z = 0) {
  const a = view.area, [px, py] = place(x, y), [cx, cy] = place(view.x, view.y);
  return { x: a.x + a.w / 2 + (px - cx) * view.s, y: a.y + a.h / 2 + ((py - cy) * TILT - z) * view.s, s: view.s };
}
function from(sx, sy) {
  const a = view.area, [cx, cy] = place(view.x, view.y), px = (sx - a.x - a.w / 2) / view.s + cx, py = (sy - a.y - a.h / 2) / view.s / TILT + cy;
  return view.turn ? { x: py, y: FIELD.h - px } : { x: px, y: py };
}
// Looks at a place, as near the edge as leaves no more than a strip of forest in sight.
function lookAt(x, y, s = view.s) {
  const a = view.area, [w, h] = size();
  view.s = within(s, Math.min(a.w / (w + 2), a.h / (h + 2) / TILT), 38);
  const keep = (v, whole, seen) => whole + 3 <= seen ? whole / 2 : within(v, seen / 2 - 1.5, whole - seen / 2 + 1.5), [px, py] = place(x, y);
  const qx = keep(px, w, a.w / view.s), qy = keep(py, h, a.h / view.s / TILT);
  [view.x, view.y] = view.turn ? [qy, FIELD.h - qx] : [qx, qy];
  const c = to(view.turn ? 0 : 0, view.turn ? FIELD.h : 0);   // the field's corner at the top left of the screen
  for (const [id, dots] of [['maa', FINE], ['sumu', 1]]) document.getElementById(id).style.transform = `translate(${c.x - EDGE * view.s}px,${c.y - EDGE * TILT * view.s}px) scale(${view.s / dots},${view.s / dots * (id === 'sumu' ? TILT : 1)})`;
}

// ---- Each pose is drawn once into a small picture; drawing every kid line by line was several times slower on the Huawei. ----
const poses = new Map();
function stamp(c, o, name, half, up, draw) {
  let p = poses.get(name);
  if (!p) {
    const k = FINE * view.dpr; p = document.createElement('canvas'); p.width = Math.ceil(half * 2 * k); p.height = Math.ceil((up + 1) * k);
    const g = p.getContext('2d'); g.translate(half * k, up * k); g.scale(k, k); draw(g); poses.set(name, p);
  }
  c.drawImage(p, o.x - half * o.s, o.y - up * o.s, half * 2 * o.s, (up + 1) * o.s);
}
function stampKid(c, o, k) {
  const walk = k.walk ? 1 + Math.floor(k.walk / 6.283 * 8) % 8 : 0, hit = k.hit ? 1 + Math.floor(k.hit * 4) : 0, ball = k.load ? 5 : k.roll ? 1 + Math.floor(k.roll * 3.9) : 0;
  const left = Math.cos(k.a) < 0, back = Math.sin(k.a) < -0.5;
  stamp(c, o, `${k.side}${k.kind}${walk}.${hit}.${ball}${left}${back}`, 1.5, 1.7, g => drawKid(g, { side: k.side, kind: k.kind, a: (left ? Math.PI : 0) + (back ? (left ? 1 : -1) : 0), walk: walk && (walk - 0.5) / 8 * 6.283, hit: hit && (hit - 0.5) / 4, load: ball === 5, roll: ball === 5 ? 0 : ball / 4 }));
}
function stampHouse(c, o, h, now) {
  const wave = h.kind === 'ukko' ? 0 : Math.floor(now * 8) % 16, done = Math.floor((1 - h.left / (HOUSES[h.kind].time || 1)) * 10) / 10, part = h.hp / h.max, whole = part > 0.6 ? 1 : part > 0.45 ? 0.5 : part > 0.3 ? 0.4 : 0.2;
  stamp(c, o, `${h.side}${h.kind}${wave}.${done}.${whole}`, 2.6, 4, g => drawHouse(g, { side: h.side, kind: h.kind, whole, done }, wave / 8));
}
function stampBall(c, p, r) { const q = Math.ceil(r * 20) / 20; stamp(c, p, 'ball' + q, 0.5, 0.5, g => { blob(g, 0, 0, q, q, '#9dbbd6'); blob(g, 0, -0.03, q * 0.82, q * 0.82, '#fff'); }); }

function paintGround() {
  const el = document.getElementById('maa'), [w, h] = size(), k = view.dpr > 1 ? 1.4 : 1;   // 3 million dots at most
  el.width = (w + EDGE * 2) * FINE * k; el.height = (h + EDGE * 2) * TILT * FINE * k; el.style.width = (w + EDGE * 2) * FINE + 'px'; el.style.height = (h + EDGE * 2) * TILT * FINE + 'px';
  const c = el.getContext('2d'); let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  c.fillStyle = '#e9f1f8'; c.fillRect(0, 0, el.width, el.height);
  const at = (x, y, f) => { const [a, b] = place(x, y); c.save(); c.scale(FINE * k, FINE * k); c.translate(a + EDGE, (b + EDGE) * TILT); f(); c.restore(); };
  for (const [side, color] of [[0, '#cfe0f4'], [1, '#f3dedb']]) { const [x, y] = turned(side, [15, 42]); for (let i = 3; i; i--) at(x, y, () => { c.globalAlpha = 0.4; blob(c, 0, 0, view.turn ? 5 + i * 1.8 : 10 + i * 1.8, view.turn ? 9 + i * 1.5 : 4 + i * 1.6, color); }); }
  for (let i = 0; i < 420; i++) at(rnd() * 46 - 8, rnd() * 66 - 8, () => blob(c, 0, 0, 0.3 + rnd() * 1.1, 0.1 + rnd() * 0.2, i % 2 ? '#ffffff' : '#d9e5f0'));
  const edge = [];
  for (let i = 0; i < 620; i++) { const x = rnd() * 48 - 9, y = rnd() * 68 - 9, r = 0.6 + rnd() * 0.6; if (x < -0.8 || x > FIELD.w + 0.8 || y < -0.7 || y > FIELD.h + (view.turn ? 0.8 : 2)) edge.push([x, y, r]); }
  for (const [x, y, r] of edge.sort((a, b) => place(a[0], a[1])[1] - place(b[0], b[1])[1])) at(x, y, () => drawSpruce(c, r));
}
// One dot of the haze for each square of the field; the browser's own stretching makes its edges soft.
let haze = null;
function paintHaze(S, at_once) {
  const el = document.getElementById('sumu'), [w, h] = size(), W = w + EDGE * 2, H = h + EDGE * 2;
  if (el.width !== W || el.height !== H || at_once) { el.width = W; el.height = H; haze = new Float32Array(W * H).fill(-1); }
  const c = el.getContext('2d'), img = c.createImageData(W, H), raw = new Float32Array(W * H);
  for (let b = 0; b < H; b++) for (let a = 0; a < W; a++) {
    const x = a - EDGE + 0.5, y = b - EDGE + 0.5, o = view.turn ? { x: y, y: FIELD.h - x } : { x, y };
    raw[a + b * W] = sees(S, 0, o) ? 0 : knows(S, 0, o) ? 0.36 : 0.97;
  }
  for (let b = 0; b < H; b++) for (let a = 0; a < W; a++) {
    const i = a + b * W;
    let goal = 0; for (let n = 0; n < 9; n++) goal += raw[within(a + n % 3 - 1, 0, W - 1) + within(b + Math.floor(n / 3) - 1, 0, H - 1) * W] / 9;   // the mean of its neighbours
    haze[i] = haze[i] < 0 ? goal : haze[i] + (goal - haze[i]) * 0.5;
    img.data.set([126, 152, 184, haze[i] * 255], i * 4);
  }
  c.putImageData(img, 0, 0);
}

function paint(c, S, kids, now) {
  const list = [], add = (o, f) => { const p = to(o.x, o.y); if (p.x > -4 * p.s && p.x < view.W + 4 * p.s && p.y > -2 * p.s && p.y < view.H + 5 * p.s) list.push([p, f]); };
  for (const k of kids) add(k, p => stampKid(c, p, k));
  for (const h of [...S.houses.filter(h => !h.side), ...S.sides[0].houses]) {
    add(h, p => stampHouse(c, p, h, now));
    if (h.kind !== 'linna' || h.side && !sees(S, 0, h)) continue;   // the snow in store stands by the fort's corner
    const n = Math.min(15, Math.ceil(S.sides[h.side].snow / 15)); if (n > 0) add({ x: h.x + (view.turn ? 0.9 : 2.3), y: h.y + (view.turn ? -2.3 : 0.9) }, p => stamp(c, p, 'store' + n, 1.5, 2.4, g => drawStore(g, n)));
  }
  for (const p of S.piles) if (knows(S, 0, p)) add(p, o => stamp(c, o, `pile${p.full}.${Math.ceil(p.left / p.full * 12)}`, 2, 1.6, g => drawPile(g, { ...p, left: Math.ceil(p.left / p.full * 12) / 12 * p.full })));
  for (const t of trees) if (knows(S, 0, t)) add(t, p => stamp(c, p, 'spruce' + t.r, 2, 5.4, g => drawSpruce(g, t.r)));
  for (const [p, f] of list.sort((a, b) => a[0].y - b[0].y)) f(p);
  for (const b of S.balls) if (sees(S, 0, b)) { const k = b.t / b.time, g = to(b.x, b.y); blob(c, g.x, g.y, 2.5, 1.3, '#5d83a860'); stampBall(c, to(b.x, b.y, 0.9 + Math.sin(k * Math.PI) * 1.1), 0.17); }
}
