'use strict';
// Halkosavotta: the rules. Plain functions and numbers, no drawing. Angle 0 looks along +z, toward the camera.
const STEP = 1 / 60, TAU = Math.PI * 2, COLS = 12, FALL = 1.7;   // COLS: the pile's columns; FALL: seconds a tree takes to fall
const WALK = 3.5, DRIVE = 4.8, ROUGH = 0.62, JOLT = 2.7;   // m/s; ROUGH: the tractor's share off the road; JOLT: a load stays on over a bump under this
const HITCH = 1.35, POLE = 2.5;   // from the tractor's middle to the hook, and from the hook to the trailer's wheels
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const dice = seed => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const best = (g, line) => SHOP.filter(t => t.line === line && g.own.includes(t.id)).pop();
// Where the road runs at this z, and whether a spot is on it (the yard counts as road).
function roadX(Y, z) { const R = Y.road; for (let i = 1; i < R.length; i++) if (z >= R[i][1]) { const k = clamp((z - R[i][1]) / (R[i - 1][1] - R[i][1]), 0, 1); return R[i][0] + (R[i - 1][0] - R[i][0]) * k; } return R[R.length - 1][0]; }
const onRoad = (Y, x, z) => z > YARD || (z > 2 && Math.abs(x - roadX(Y, z)) < 1.9);
const bumps = Y => Y.bumps.map(z => [roadX(Y, z), z]);
const ahead = (x, z, a, d) => [x + Math.sin(a) * d, z + Math.cos(a) * d];

// ---- A round ----
// A tree's s: 0 standing, 1 lying in the forest, 2 on the trailer, 3 on the yard's deck, 4 on the horse, 5 sawn up. cut: how far it is sawn, 0..1.
// x, z: the stump, tx, tz, a: the middle of the lying trunk and the way its top points.
function newRound(y, own, seed) {
  const Y = JOBS[y], R = dice(y * 101 + 7), S = dice((seed || 1) * 31 + y);   // the forest of an order is always the same, its wood is not
  const g = { y, own: START.concat(own), seed: seed || 1, x: 12, z: 39, a: Math.PI, t: 0, on: false, at: null, trees: [], stones: [], tr: { x: 6, z: 32.2, a: Math.PI, v: 0, back: false, kx: 6, kz: 32.2 + HITCH + POLE, wait: 0 },
    horse: null, logs: [], block: null, pool: [], offer: [null, null, null], pile: [], h: new Array(COLS).fill(0), qLog: [0, 0], qHalko: [0, 0], rolled: 0, roll: seed || 1, over: null, fx: [] };
  const grow = (x, z, s) => { const k = Y.kinds[g.trees.length % Y.kinds.length], K = KINDS[k], n = K.n[0] + Math.floor(R() * (K.n[1] - K.n[0] + 1)); g.trees.push({ k, x, z, r: K.r[0] + R() * (K.r[1] - K.r[0]), n, s, cut: 0, dir: 0, hung: false, tx: x, tz: z, a: 0 }); };
  const free = (x, z, gap) => Math.abs(x - roadX(Y, z)) > 2.3 && !(Y.river && z > Y.river[0] - 1 && z < Y.river[1] + 1) && g.trees.every(t => Math.hypot(t.x - x, t.z - z) > gap) && g.stones.every(t => Math.hypot(t[0] - x, t[1] - z) > 2);
  for (let i = 0; i < 4000 && g.trees.length < Y.trees; i++) { const x = 2 + R() * (W_ - 4), z = 4.5 + R() * (YARD - 8); if (free(x, z, Y.gap) && Math.abs(x - roadX(Y, z)) < 13) grow(x, z, 0); }
  for (let i = 0; i < 400 && g.stones.length < Y.stones; i++) { const x = 2 + R() * (W_ - 4), z = 4 + R() * (YARD - 7); if (free(x, z, 1.6)) g.stones.push([x, z, 0.45 + R() * 0.3]); }
  // The storm took the trees nearest to the road.
  g.trees.map((t, i) => [Math.abs(t.x - roadX(Y, t.z)), i]).sort((a, b) => a[0] - b[0]).slice(0, Y.storm || 0).forEach(([, i], n) => lay(g.trees[i], 0.7 + n * 2.1));
  g.roll = Math.floor(S() * 1e6);
  return g;
}
const long = t => t.n * T_;
// Puts a tree down along dir.
function lay(t, dir) { t.s = 1; t.hung = false; t.a = dir; [t.tx, t.tz] = ahead(t.x, t.z, dir, long(t) / 2 + 0.35); t.tx = clamp(t.tx, 0.8, W_ - 0.8); t.tz = clamp(t.tz, 1.5, YARD + 1); }
const count = (g, ...s) => g.trees.reduce((n, t) => n + (s.includes(t.s) ? 1 : 0), 0);
const felled = g => g.trees.length - count(g, 0), wanted = g => JOBS[g.y].need - felled(g);
const load = g => g.trees.filter(t => t.s === 2);

// ---- Felling ----
// What a tree falling along dir would hit: the tractor, or another standing tree (it stays leaning on that).
function inWay(g, t, dir) {
  const s = Math.sin(dir), c = Math.cos(dir), far = long(t) + 0.6;
  const hit = (x, z, r) => { const dx = x - t.x, dz = z - t.z, k = dx * s + dz * c; return k > 0.4 && k < far && Math.abs(dx * c - dz * s) < r; };
  if (hit(g.tr.x, g.tr.z, 1.1) || hit(g.tr.kx, g.tr.kz, 1)) return 'traktori';
  return g.trees.some(o => o !== t && o.s === 0 && hit(o.x, o.z, 0.42)) ? 'puu' : '';
}
function treeNear(g) { let far = 1.7, n = -1; if (g.on) return n; g.trees.forEach((t, i) => { if (t.s) return; const d = Math.hypot(t.x - g.x, t.z - g.z); if (d < far && (wanted(g) > 0 || t.cut > 0)) { far = d; n = i; } }); return n; }
function aim(g, dir) { if (g.at && g.at.k === 'fell' && g.at.ph === 'aim') g.trees[g.at.n].dir = wrap(dir); }
function startCut(g) { const t = g.trees[g.at.n]; if (g.at.ph !== 'aim' || inWay(g, t, t.dir) === 'traktori') return false; g.at.ph = 'saw'; stand(g); return true; }
// The feller kneels beside the trunk, at the saw's end, out of the way of the fall.
function stand(g) { const t = g.trees[g.at.n]; [g.x, g.z] = ahead(t.x, t.z, t.dir + Math.PI / 2, 1.02); g.a = wrap(t.dir - Math.PI / 2); }
// A push at a leaning tree; five good ones bring it down.
function shove(g) { const q = g.at; if (!q || q.ph !== 'hung' || q.t < 0.15) return false; q.t = 0; q.push++; g.fx.push(['tönäisy']); if (q.push >= 5) { q.ph = 'fall'; q.t = 0.55; q.last = true; } return true; }

// ---- Sawing: the same for a standing tree and a trunk on the horse ----
function cutting(g) { const q = g.at; return !q ? null : q.k === 'fell' && q.ph === 'saw' ? g.trees[q.n] : q.k === 'saw' && g.horse ? g.horse : null; }
const work = (g, o) => (g.at.k === 'fell' ? 1 : 0.7) * (o.r || g.trees[g.horse.n].r) / 0.16;
// A stroke of the hand saw: px of finger, of them run since the last turn. Long strokes bite, a scribble hardly does.
function stroke(g, px, run) { const o = cutting(g), T = best(g, 'saha'); if (!o || T.motor || !(px > 0)) return 0; return bite(g, o, Math.min(px, 60) * T.rate * clamp(run / 80, 0.2, 1) / 950); }
// The chainsaw is held down: p is how hard, 1 full. Over 1.2 it jams for a moment.
function press(g, p, dt) {
  const o = cutting(g), T = best(g, 'saha'), q = g.at; if (!o || !T.motor) return 0;
  if (q.jam > 0) { q.jam -= dt; return 0; }
  if (p > 1.2) { q.jam = 0.8; g.fx.push(['jumi']); return 0; }
  return bite(g, o, T.rate * clamp(p, 0, 1) * dt);
}
function bite(g, o, much) {
  const was = o.cut; o.cut = Math.min(1, o.cut + much / work(g, o)); if (o.cut < 1) return o.cut - was;
  if (g.at.k === 'saw') part(g); else { g.at.ph = 'fall'; g.at.t = 0; g.fx.push(['kaatuu', g.at.n]); }
  return 1 - was;
}
// Runs the falling of a tree. A tree in the way stops it halfway, until it is shoved.
function falling(g, dt) {
  const q = g.at, t = g.trees[q.n]; q.t += dt;
  if (q.ph !== 'fall') return;
  if (!q.last && q.t > FALL * 0.62 && inWay(g, t, t.dir) === 'puu') { q.ph = 'hung'; q.t = 0; q.push = 0; t.hung = true; g.fx.push(['konkelo']); return; }
  if (q.t >= FALL) { lay(t, t.dir); g.at = null; g.fx.push(['kaatui', q.n]); }
}

// ---- The horse: a trunk into logs ----
// g.horse: { n: which trunk, rem: what is left of it, pos: where the saw is, from the free end, cut }
function range(H) { return [0.5 * T_, Math.min(1.35 * T_, H.rem - 0.5 * T_)]; }
function takeTrunk(g) { const n = g.trees.findIndex(t => t.s === 3); if (g.horse || n < 0) return !!g.horse; g.trees[n].s = 4; g.horse = { n, rem: long(g.trees[n]), pos: 0.62 * T_, cut: 0, last: 0 }; return true; }
function slide(g, d) { const H = g.horse; if (!H || H.cut > 0) return; const [a, b] = range(H); H.pos = clamp(H.pos + d, a, b); }
const evenness = len => 1 - clamp((Math.abs(len / T_ - 1) - 0.06) / 0.3, 0, 1);
function part(g) {
  const H = g.horse, t = g.trees[H.n], add = len => { const q = evenness(len); g.logs.push({ k: t.k, r: t.r, len, q }); g.qLog[0] += q; g.qLog[1]++; return q; };
  const len = H.pos, q = add(len); H.rem -= len; H.cut = 0; H.last = len; g.fx.push(['pölkky', q]);
  if (H.rem < 1.36 * T_) { add(H.rem); t.s = 5; g.horse = null; g.fx.push(['pätkitty']); if (!takeTrunk(g)) g.at = null; } else H.pos = clamp(H.pos, ...range(H));
}

// ---- The block: a log into firewood ----
// The log's end is the unit circle; pieces are its polygons. A blow is a line across it.
const area = p => { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1]; } return Math.abs(s / 2); };
const FULL = area(Array.from({ length: 20 }, (_, i) => [Math.cos(i * TAU / 20), Math.sin(i * TAU / 20)]));
const BIG = 0.36, SMALL = 0.2;   // a piece's share of the log: over BIG it still has to be split, under SMALL it is only kindling
function cleave(p, x, y, dx, dy) {   // a polygon cut by the line through x, y along dx, dy
  const A = [], B = [], side = q => (q[0] - x) * dy - (q[1] - y) * dx;
  p.forEach((a, i) => { const b = p[(i + 1) % p.length], u = side(a), v = side(b); if (u >= 0) A.push(a); if (u <= 0) B.push(a); if (u * v < 0) { const k = u / (u - v), m = [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]; A.push(m); B.push(m); } });
  return [A, B];
}
// How long the line runs inside a polygon.
function chord(p, x, y, dx, dy) { const on = []; p.forEach((a, i) => { const b = p[(i + 1) % p.length], u = (a[0] - x) * dy - (a[1] - y) * dx, v = (b[0] - x) * dy - (b[1] - y) * dx; if (u * v <= 0 && u !== v) { const k = u / (u - v); on.push((a[0] + (b[0] - a[0]) * k - x) * dx + (a[1] + (b[1] - a[1]) * k - y) * dy); } }); return on.length > 1 ? Math.max(...on) - Math.min(...on) : 0; }
function takeLog(g) {
  if (g.block || !g.logs.length) return !!g.block;
  const L = g.logs.shift(), S = dice(g.roll++), off = () => (S() - 0.5) * 1.1;
  g.block = { k: L.k, r: L.r, crack: S() * Math.PI, knots: Array.from({ length: Math.floor(S() * (KINDS[L.k].knots + 1)) }, () => [off(), off()]), P: [{ p: Array.from({ length: 20 }, (_, i) => [Math.cos(i * TAU / 20), Math.sin(i * TAU / 20)]), w: 0 }], ox: off() * 0.9, oy: off() * 0.9 };
  return true;
}
const share1 = p => area(p) / FULL;
const goodness = s => (s > BIG ? clamp(1 - (s - BIG) / 0.3, 0, 1) : clamp(s / SMALL, 0, 1));
// One blow from a to b (on the log's end) with power 0..1.2. Tells what it did: '' past the log, 'jäi' stuck, 'halki' split.
function chop(g, x0, y0, x1, y1, pow) {
  const B = g.block, T = best(g, 'kirves'), l = Math.hypot(x1 - x0, y1 - y0); if (!B || T.wedge || l < 0.5) return '';
  const dx = (x1 - x0) / l, dy = (y1 - y0) / l, off = Math.abs(x0 * dy - y0 * dx), mid = -(x0 * dx + y0 * dy); if (off > 0.85 || mid < 0 || mid > l) return '';
  const knot = B.knots.some(k => Math.abs((k[0] - x0) * dy - (k[1] - y0) * dx) < 0.16), first = B.P.length === 1, along = Math.abs(Math.sin(Math.atan2(dy, dx) - B.crack)) < 0.42;
  const tough = KINDS[B.k].tough * (first ? along ? 0.6 : 1 : 0.5) * (knot ? 1.6 : 1), out = []; let did = '';
  for (const q of B.P) {
    // A blow into a crack that is already there shaves nothing off its sides.
    const cut = cleave(q.p, x0, y0, dx, dy); if (share1(q.p) <= BIG || chord(q.p, x0, y0, dx, dy) < 0.4 || Math.min(...cut.map(share1)) < 0.03) { out.push(q); continue; }
    q.w += clamp(pow, 0.25, 1.2) * T.power / tough;
    if (q.w < 1) { if (!did) did = 'jäi'; out.push(q); continue; }
    did = 'halki'; for (const p of cut) out.push({ p, w: 0 });
  }
  B.P = out; if (did) g.fx.push([did, { knot, along }]); chopped(g); return did;
}
// The machine: a cross-shaped wedge goes through the log where it was set.
function nudge(g, dx, dy) { const B = g.block; if (B) { B.ox = clamp(B.ox + dx, -0.8, 0.8); B.oy = clamp(B.oy + dy, -0.8, 0.8); } }
function wedge(g) { const B = g.block; if (!B || !best(g, 'kirves').wedge) return false; let P = B.P.map(q => q.p); for (const [dx, dy] of [[1, 0], [0, 1]]) P = P.flatMap(p => (chord(p, -B.ox, -B.oy, dx, dy) > 0.05 ? cleave(p, -B.ox, -B.oy, dx, dy) : [p])); B.P = P.map(p => ({ p, w: 0 })); g.fx.push(['halki', {}]); chopped(g, true); return true; }
function chopped(g, all) {
  const B = g.block; if (!all && B.P.some(q => share1(q.p) > BIG)) return;
  for (const q of B.P) { const v = goodness(share1(q.p)); g.qHalko[0] += v; g.qHalko[1]++; g.pool.push(B.k); }
  g.block = null; g.fx.push(['pilkottu', B.P.reduce((n, q) => n + goodness(share1(q.p)), 0) / B.P.length, B]); refill(g); if (g.at) g.at.wait = g.logs.length ? 0.55 : 1.7;   // the last one's flight is watched to its end
}

// ---- The shed: armfuls onto the pile ----
const SHAPES = [[1, 1, 1, 1], [2, 2], [1, 1, 1], [3], [2, 1], [1, 2], [1, 1], [2], [1]], sum = a => a.reduce((n, v) => n + v, 0);
// Three armfuls to choose from, made of the wood split so far.
function refill(g) { for (let i = 0; i < 3; i++) { if (g.offer[i]) continue; const left = g.pool.length - g.offer.reduce((n, s) => n + (s ? sum(s) : 0), 0); if (left < 1) return; const S = dice(g.roll++), max = Math.min(4, left), fit = SHAPES.filter(s => sum(s) <= max && sum(s) >= Math.min(3, max)); g.offer[i] = fit[Math.floor(S() * fit.length)]; } }
function drop(g, i, c) {
  const s = g.offer[i]; if (!s || c < 0 || c + s.length > COLS) return false;
  s.forEach((n, k) => { for (let j = 0; j < n; j++) { g.pile.push([c + k, g.h[c + k]++, g.pool.shift()]); } }); g.offer[i] = null; g.fx.push(['pinoon', c]);
  // A column three higher than its neighbour lets its top piece roll down; it goes back to the wood waiting.
  const n = []; for (let moved = true; moved;) { moved = false; for (let k = 0; k < COLS; k++) if ((k && g.h[k] - g.h[k - 1] > 2) || (k < COLS - 1 && g.h[k] - g.h[k + 1] > 2)) { g.h[k]--; const at = g.pile.findIndex(p => p[0] === k && p[1] === g.h[k]); const kd = g.pile.splice(at, 1)[0][2]; g.pool.push(kd); n.push([k, g.h[k], kd]); moved = true; } }
  if (n.length) { g.rolled += n.length; g.fx.push(['valui', n]); } refill(g); ready(g); return true;
}
const straight = g => clamp(1 - Math.max(0, Math.max(...g.h) - Math.min(...g.h) - 1) * 0.2 - g.rolled * 0.04, 0, 1);

// ---- The order done ----
const mean = q => (q[1] ? q[0] / q[1] : 0);
function ready(g) {
  if (g.over || count(g, 5) < JOBS[g.y].need || count(g, 1, 2, 3, 4) || g.logs.length || g.block || g.pool.length) return false;
  const a = mean(g.qLog), b = mean(g.qHalko), c = straight(g), q = 0.4 * a + 0.3 * b + 0.3 * c;
  g.over = { log: a, halko: b, pile: c, q, base: Math.round(JOBS[g.y].pay * 0.6), good: Math.round(JOBS[g.y].pay * 0.6 * q), stars: q >= 0.86 ? 3 : q >= 0.62 ? 2 : 1 };
  g.fx.push(['valmis']); return true;
}
// How much of the order is done, 0..1, and each job's own share.
function parts(g) {
  const N = JOBS[g.y].need, up = n => Math.min(1, n / N), whole = g.trees.filter(t => t.s < 5).length, gone = count(g, 5), H = g.horse ? 1 - g.horse.rem / long(g.trees[g.horse.n]) : 0;
  const saw = up(gone + H), logs = g.qLog[1], split = logs ? saw * (logs - g.logs.length - (g.block ? 1 : 0)) / logs : 0, wood = g.pile.length + g.pool.length;
  return { kaato: up(felled(g)), ajo: up(count(g, 3, 4, 5)), saha: whole < 0 ? 1 : saw, halko: split, pino: wood ? split * g.pile.length / wood : 0 };
}
function share(g) { const p = parts(g); return 0.15 * p.kaato + 0.15 * p.ajo + 0.2 * p.saha + 0.25 * p.halko + 0.25 * p.pino; }

// ---- What the player can do here ----
const YARDJOBS = { saw: [HORSE, g => !!g.horse || count(g, 3) > 0], split: [BLOCK, g => !!g.block || g.logs.length > 0], stack: [SHED, g => g.pool.length > 0] };
const front = s => [s[0], s[1] + 1.35];
const hook = r => ahead(r.x, r.z, r.a + Math.PI, HITCH);
// The trailer's bed: its middle is a bit ahead of the wheels.
const bed = r => { const [hx, hz] = hook(r); return [r.kx + (hx - r.kx) * 0.25, r.kz + (hz - r.kz) * 0.25]; };
function trunkNear(g) { const T = best(g, 'karry'), [x, z] = bed(g.tr); if (load(g).length >= T.cap) return -1; let far = T.reach, n = -1; g.trees.forEach((t, i) => { if (t.s !== 1) return; const d = Math.hypot(t.tx - x, t.tz - z); if (d < far) { far = d; n = i; } }); return n; }
const still = g => Math.abs(g.tr.v) < 0.9;
const canUnload = g => { const [x, z] = bed(g.tr); return load(g).length > 0 && Math.hypot(x - DECK[0], z - DECK[1]) < 6; };
// The one thing the big button does now: { k, n } or null.
function deed(g) {
  if (g.at || g.over) return null;
  if (g.on) return !still(g) ? null : canUnload(g) ? { k: 'unload' } : trunkNear(g) >= 0 ? { k: 'load', n: trunkNear(g) } : null;
  for (const k in YARDJOBS) { const [s, open] = YARDJOBS[k], f = front(s); if (open(g) && Math.min(Math.hypot(g.x - f[0], g.z - f[1]), Math.hypot(g.x - s[0], g.z - s[1])) < 1.9) return { k }; }   // from either side
  const n = treeNear(g); if (n >= 0) return { k: 'fell', n };
  return Math.hypot(g.x - g.tr.x, g.z - g.tr.z) < 2.3 ? { k: 'drive' } : null;
}
function act(g) {
  const d = deed(g); if (!d) return null;
  if (d.k === 'drive') { g.on = true; g.tr.v = 0; }
  if (d.k === 'load') { g.trees[d.n].s = 2; g.fx.push(['kyytiin', d.n]); }
  if (d.k === 'unload') { for (const t of load(g)) t.s = 3; g.fx.push(['purku']); }
  if (d.k === 'fell') { const t = g.trees[d.n], ph = t.hung ? 'hung' : t.cut > 0 ? 'saw' : 'aim'; if (ph === 'aim') t.dir = Math.atan2(t.x - g.x, t.z - g.z); g.at = { k: 'fell', n: d.n, ph, t: 0, push: 0, jam: 0 }; if (ph === 'saw') stand(g); }
  if (d.k === 'saw') { takeTrunk(g); g.at = { k: 'saw', jam: 0 }; } if (d.k === 'split') { takeLog(g); g.at = { k: 'split', wait: 0 }; } if (d.k === 'stack') { refill(g); g.at = { k: 'stack' }; }
  if (YARDJOBS[d.k]) { [g.x, g.z] = front(YARDJOBS[d.k][0]); g.a = Math.PI; }
  return d;
}
function leave(g) { if (g.at && !(g.at.k === 'fell' && g.at.ph === 'fall')) { g.at = null; return true; } return false; }
function getOff(g) {
  if (!g.on) return; g.on = false; g.tr.v = 0;
  for (const s of [1.4, 2, 2.7]) for (const a of [Math.PI / 2, -Math.PI / 2, 0, 2.4]) { const [x, z] = ahead(g.tr.x, g.tr.z, g.tr.a + a, s), p = push(g, x, z, 0.3); if (Math.hypot(p[0] - x, p[1] - z) < 0.01) { g.x = x; g.z = z; return; } }
  g.x = g.tr.x; g.z = g.tr.z;
}
// Where to go next, and why: [x, z, words].
function todo(g) {
  if (g.at || g.over) return null;
  const near = (list, x, z) => list.reduce((m, q) => { const d = Math.hypot(q[0] - x, q[1] - z); return !m || d < m[0] ? [d, q] : m; }, null);
  const lying = g.trees.filter(t => t.s === 1).map(t => [t.tx, t.tz]), full = load(g).length >= best(g, 'karry').cap, want = wanted(g);
  if (g.on) {
    if (load(g).length && (full || !lying.length)) return [DECK[0], DECK[1] - 2.2, 'Aja kuorma pihaan'];
    if (lying.length) { const q = near(lying, g.tr.x, g.tr.z)[1]; return [q[0], q[1], 'Aja kärry rungon viereen']; }
    const k = Object.keys(YARDJOBS).find(k => YARDJOBS[k][1](g)); if (k) return [...YARDJOBS[k][0], 'Nouse kyydistä']; }
  const jobs = Object.keys(YARDJOBS).filter(k => YARDJOBS[k][1](g)); if (jobs.length && (g.z > YARD - 1 || (!lying.length && !load(g).length && want <= 0))) return [...(jobs[0] === 'saw' && g.z < DECK[1] + 0.9 && Math.abs(g.x - DECK[0]) < 2.4 ? [DECK[0] + (g.x < DECK[0] ? -2.8 : 2.8), DECK[1] + 1.4] : front(YARDJOBS[jobs[0]][0])),   // round the end of the trunks' rack
     { saw: 'Pätki rungot pölkyiksi', split: 'Pilko pölkyt', stack: 'Pinoa halot' }[jobs[0]]];
  const room = best(g, 'karry').cap - load(g).length;
  if (want > 0 && lying.length < room) { const q = near(g.trees.filter(t => t.s === 0).map(t => [t.x, t.z, t.k]), g.x, g.z)[1]; return [q[0], q[1], 'Kaada ' + KINDS[q[2]].it]; }
  if (lying.length || load(g).length) return g.on ? null : [g.tr.x, g.tr.z, 'Nouse traktoriin'];
  return want > 0 ? [g.tr.x, g.tr.z, 'Nouse traktoriin'] : null;
}

// ---- Moving about ----
function solids(g) { const Y = JOBS[g.y], out = YARD_SOLID.slice(); if (Y.river) { const x = roadX(Y, (Y.river[0] + Y.river[1]) / 2); out.push([-5, Y.river[0], x - 1.75, Y.river[1]], [x + 1.75, Y.river[0], W_ + 5, Y.river[1]]); } return out; }
// Pushes a round body of radius r out of what is solid.
function push(g, x, z, r, tractor) {
  for (let i = 0; i < 2; i++) {
    const round = (cx, cz, cr) => { const dx = x - cx, dz = z - cz, d = Math.hypot(dx, dz), m = cr + r; if (d < m) { if (d > 1e-6) { x = cx + dx / d * m; z = cz + dz / d * m; } else x += m; } };
    for (const t of g.trees) if (t.s === 0) round(t.x, t.z, t.r + 0.1);
    for (const s of g.stones) round(s[0], s[1], s[2]);
    round(...BLOCK, 0.5);
    if (!tractor && !g.on) { round(g.tr.x, g.tr.z, 0.95); round(...bed(g.tr), 0.85); }
    for (const [x0, z0, x1, z1] of solids(g)) { const px = clamp(x, x0, x1), pz = clamp(z, z0, z1), d = Math.hypot(x - px, z - pz); if (d >= r) continue; if (d > 1e-6) { x = px + (x - px) / d * r; z = pz + (z - pz) / d * r; } else { const o = [[x - x0, -1, 0], [x1 - x, 1, 0], [z - z0, 0, -1], [z1 - z, 0, 1]].sort((a, b) => a[0] - b[0])[0]; x += o[1] * (o[0] + r); z += o[2] * (o[0] + r); } }
    x = clamp(x, r + 0.3, W_ - r - 0.3); z = clamp(z, r + 1.2, D_ - r - 0.6);
  }
  return [x, z];
}
function drive(g, ix, iy) {
  const r = g.tr, Y = JOBS[g.y], m = Math.min(1, Math.hypot(ix, iy)); let want = 0;
  if (m > 0) {
    const off = wrap(Math.atan2(ix, iy) - r.a), a = Math.abs(off); if (a > 2.2) r.back = true; else if (a < 1.75) r.back = false;
    want = DRIVE * m * (onRoad(Y, r.x, r.z) ? 1 : ROUGH) * (r.back ? -0.5 : Math.max(0.35, Math.cos(off)));
    // Backing up, the tractor lines itself up with the trailer, so the two never fold.
    const o = r.back ? wrap(Math.atan2(hook(r)[0] - r.kx, hook(r)[1] - r.kz) - r.a) + clamp(wrap(off + Math.PI) * 0.25, -0.3, 0.3) : off; r.a = wrap(r.a + clamp(o, -2.1 * STEP, 2.1 * STEP) * Math.min(1, Math.abs(r.v) / 1.2));
  }
  r.v += clamp(want - r.v, -9 * STEP, 4.5 * STEP);
  const [nx, nz] = ahead(r.x, r.z, r.a, r.v * STEP), p = push(g, nx, nz, 0.9, true); if (Math.hypot(p[0] - nx, p[1] - nz) > 0.03) r.v *= 0.9; [r.x, r.z] = p;
  // The trailer follows the hook, and is nudged past what it would scrape.
  for (let i = 0; i < 2; i++) { const [hx, hz] = hook(r), d = Math.hypot(hx - r.kx, hz - r.kz) || 1; r.kx = hx - (hx - r.kx) / d * POLE; r.kz = hz - (hz - r.kz) / d * POLE; if (!i) [r.kx, r.kz] = push(g, r.kx, r.kz, 0.6, true); }
  g.x = r.x; g.z = r.z; g.a = r.a; r.wait = Math.max(0, r.wait - STEP);
  if (r.wait > 0 || !bumps(Y).some(([x, z]) => Math.hypot(x - r.x, z - r.z) < 0.9 || Math.hypot(x - r.kx, z - r.kz) < 0.9)) return;
  r.wait = 1.4; const on = load(g); g.fx.push(['kuoppa', Math.abs(r.v)]); if (Math.abs(r.v) <= JOLT || !on.length) return;
  const t = on[on.length - 1], side = wrap(Math.atan2(hook(r)[0] - r.kx, hook(r)[1] - r.kz)); t.s = 1; t.a = side + 0.4; [t.tx, t.tz] = ahead(r.kx, r.kz, side + Math.PI / 2, 1.5); t.tx = clamp(t.tx, 1, W_ - 1); t.tz = clamp(t.tz, 2, D_ - 2); g.fx.push(['putosi', g.trees.indexOf(t)]);
}
function step(g, ix, iy) {
  g.t += STEP; if (g.over) return;
  if (g.at) { if (g.at.k === 'fell') falling(g, STEP); if (g.at && g.at.k === 'split' && !g.block && (g.at.wait -= STEP) <= 0 && !takeLog(g)) g.at = null; return; }
  if (g.on) { drive(g, ix, iy); return; }
  const m = Math.min(1, Math.hypot(ix, iy)); if (!m) return;
  const a = Math.atan2(ix, iy); g.a = wrap(g.a + clamp(wrap(a - g.a), -11 * STEP, 11 * STEP)); [g.x, g.z] = push(g, g.x + Math.sin(a) * WALK * m * STEP, g.z + Math.cos(a) * WALK * m * STEP, 0.3);
}

// ---- Saving a round: all of it is plain numbers and words ----
const pack = g => ({ ...g, fx: [], own: [] });
function unpack(q, own) {
  try {
    if (!q || !JOBS[q.y] || q.over) return null;
    const f = newRound(q.y, own, q.seed), same = (a, b) => (Array.isArray(b) ? Array.isArray(a) : b === null || typeof a === typeof b && (typeof a !== 'number' || Number.isFinite(a)) && (typeof a !== 'object' || a !== null && Object.keys(b).every(k => same(a[k], b[k]))));
    if (!Object.keys(f).every(k => k in q && same(q[k], f[k])) || q.trees.length !== f.trees.length || !q.trees.every((t, i) => same(t, f.trees[i]) && KINDS[t.k]) || q.h.length !== COLS || q.h.some(v => !Number.isFinite(v)) || q.offer.length !== 3) return null;
    const g = { ...f, ...q, own: START.concat(own), fx: [] }; g.pool.forEach(k => KINDS[k].name); if (g.horse) range(g.horse); if (g.at && !['fell', 'saw', 'split', 'stack'].includes(g.at.k)) return null;
    const t = JSON.parse(JSON.stringify(g)); t.fx = []; step(t, 0, 0); todo(t); return Number.isFinite(share(g)) ? g : null;
  } catch (e) { return null; }
}
