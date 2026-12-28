'use strict';
// Lumikola: the rules. A yard is a grid of snow heights; a tool takes the snow in front of it, spills
// what it cannot hold over its two edges, and lets go of the rest off the paved area. Plain functions
// and numbers, no drawing. x goes right, z toward the camera; angle 0 looks along +z.
const CELL = 0.25, AREA = CELL * CELL, STEP = 1 / 60, TAU = Math.PI * 2;
const DONE = 0.9, CLEAN = 0.985, SLOPE = 0.22, SEEN = 0.02;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

// Everything that sets the difficulty and the money is in TOOLS, YARDS and PAY.
// w: width, cap: how much it holds (m³), speed: m/s, turn: rad/s, weigh: how much a full load slows,
// reach: from the worker to the blade. toss: a blower holds nothing and throws this far, to where toward() says.
const TOOLS = [
  { id: 'lapio', name: 'Lumilapio', price: 0, w: 0.55, cap: 0.16, speed: 2.3, turn: 9, weigh: 0.2, reach: 0.75, tell: 'Kapea ja kevyt. Mahtuu joka paikkaan.' },
  { id: 'kola', name: 'Lumikola', price: 45, w: 0.8, cap: 0.42, speed: 2.4, turn: 7.5, weigh: 0.3, reach: 0.85, tell: 'Vetää lähes kolme lapiollista.' },
  { id: 'levea', name: 'Leveä kola', price: 240, w: 1.2, cap: 0.95, speed: 2.5, turn: 6.5, weigh: 0.35, reach: 0.9, tell: 'Isoille pihoille. Ahtaissa väleissä hankala.' },
  { id: 'linko', name: 'Lumilinko', price: 650, w: 1.4, cap: 0, speed: 3, turn: 4.5, weigh: 0, reach: 0.95, toss: 10, tell: 'Heittää lumen sivulle tai eteen.' },
  { id: 'traktori', name: 'Pikkutraktori', price: 1600, w: 1.9, cap: 2.6, speed: 4, turn: 2.6, weigh: 0.25, reach: 1.55, drive: true, tell: 'Leveä aura. Vedä sormi taakse, niin se peruuttaa.' },
];
const PAY = { snow: 9, clean: 0.2, fast: 0.2 };   // euros for a cubic metre, and the shares on top

// paved and solid are boxes [x0, z0, x1, z1]; a solid has a kind, which only the picture reads.
// mouth: where the plough truck leaves its bank; roof: where snow slides down; falls: metres of new snow.
const YARDS = [
  { name: 'Mummon polku', who: 'Mummo', news: 'Työnnä lumi polulta reunojen yli.', w: 14, d: 15, depth: 0.16, par: 120, start: [7, 13.6],
    paved: [[6, 3, 8, 15], [4.5, 3, 9.5, 5.5]], solid: [['talo', 2.5, 0, 11.5, 3]] },
  { name: 'Naapurin piha', who: 'Naapuri', news: 'Varo auraa: se jättää vallin pihan suulle!', w: 18, d: 17, depth: 0.17, par: 180, start: [12, 15],
    paved: [[10, 4, 15.5, 17], [3.5, 4, 10, 6]], solid: [['talo', 1, 0, 9.5, 4], ['talli', 10, 0, 15.5, 4], ['auto', 13.5, 6, 15.5, 10]], mouth: [10, 15.7, 15.5, 17] },
  { name: 'Rivitalo', who: 'Taloyhtiö', news: 'Katolla on paljon lunta. Se tulee kohta alas.', w: 24, d: 16, depth: 0.18, par: 190, start: [12, 14],
    paved: [[3, 3.5, 4.75, 8.5], [8, 3.5, 9.75, 8.5], [14.25, 3.5, 16, 8.5], [19.25, 3.5, 21, 8.5], [2, 8.5, 22, 11], [10.5, 11, 13.5, 16]],
    solid: [['rivi', 1.5, 0, 22.5, 3.5], ['roskis', 20.5, 8.5, 22, 9.5]], roof: [0, 3.5, 24, 4.75], mouth: [10.5, 14.7, 13.5, 16] },
  { name: 'Lähikauppa', who: 'Kauppias', news: 'Iso piha. Leveä väline auttaa.', w: 24, d: 18, depth: 0.15, par: 260, start: [12, 16],
    paved: [[4, 4, 20, 14], [9, 14, 15, 18]], solid: [['kauppa', 3, 0, 21, 4], ['auto', 4, 8, 6, 12], ['karryt', 17, 4, 20, 5], ['valo', 11.75, 8.75, 12.25, 9.25]], mouth: [9, 16.6, 15, 18] },
  { name: 'Koulun piha', who: 'Vahtimestari', news: 'Lunta sataa koko ajan lisää.', w: 28, d: 20, depth: 0.11, par: 300, start: [14, 18], falls: 0.03,
    paved: [[4, 4, 24, 15], [11, 15, 17, 20]], solid: [['koulu', 3, 0, 25, 4], ['kiipeily', 7, 8, 9, 10], ['valo', 18.75, 9.75, 19.25, 10.25], ['roskis', 22.5, 4, 24, 5]], mouth: [11, 18.6, 17, 20] },
  { name: 'Joulutori', who: 'Kaupunki', news: 'Aura, kattolumet ja lumisade samana iltana!', w: 30, d: 22, depth: 0.14, par: 420, start: [15, 20], falls: 0.025, night: true,
    paved: [[4, 4, 26, 17], [12, 17, 18, 22]], solid: [['kirkko', 9, 0, 21, 4], ['kuusi', 14, 9, 16, 11], ['koju', 4, 7, 6, 10], ['koju', 24, 7, 26, 10], ['valo', 8.75, 12.75, 9.25, 13.25], ['valo', 20.75, 12.75, 21.25, 13.25]], roof: [9, 4, 21, 5.5], mouth: [12, 20.6, 18, 22] },
];

const inBox = (b, x, z) => x >= b[0] && x < b[2] && z >= b[1] && z < b[3];
const SOLID = 1, PAVED = 2;
function newRound(y, tool, seed) {
  const Y = YARDS[y], nx = Math.round(Y.w / CELL), nz = Math.round(Y.d / CELL);
  const g = { y, tool, seed: seed || 1, nx, nz, h: new Float32Array(nx * nz), kind: new Uint8Array(nx * nz), load: 0, side: 1,
    x: Y.start[0], z: Y.start[1], a: Math.PI, v: 0, back: false, t: 0, tot: 0, left: 0, best: 0, paid: 0, plough: -1, roof: -1, fallen: 0, over: null,
    fx: [], dirty: null, toss: 0 };
  for (let j = 0, i = 0; j < nz; j++) for (let k = 0; k < nx; k++, i++) {
    const x = (k + 0.5) * CELL, z = (j + 0.5) * CELL;
    g.kind[i] = Y.solid.some(s => inBox(s.slice(1), x, z)) ? SOLID : Y.paved.some(b => inBox(b, x, z)) ? PAVED : 0;
    if (g.kind[i] !== SOLID) g.h[i] = Y.depth * (1 + 0.12 * Math.sin(x * 1.7 + seed) * Math.cos(z * 1.3 - seed));
  }
  g.solid = Y.solid.map(s => s.slice(1));
  measure(g); g.tot = g.left; soil(g, 0, 0, Y.w, Y.d);
  return g;
}
const cellAt = (g, x, z) => x < 0 || z < 0 || x >= g.nx * CELL || z >= g.nz * CELL ? -1 : Math.floor(z / CELL) * g.nx + Math.floor(x / CELL);
const kindAt = (g, x, z) => { const i = cellAt(g, x, z); return i < 0 ? SOLID : g.kind[i]; };
const share = g => (g.tot > 0 ? clamp(1 - g.left / g.tot, 0, 1) : 1);
// The snow still to clear: what lies on the paved area and what the tool holds.
function measure(g) { let s = 0; for (let i = 0; i < g.h.length; i++) if (g.kind[i] === PAVED) s += g.h[i]; g.left = s * AREA + g.load; }
const allSnow = g => { let s = 0; for (const v of g.h) s += v; return s * AREA + g.load; };
// The part of the yard whose snow changed, for the picture; it clears the box when it has drawn it.
function soil(g, x0, z0, x1, z1) {
  const d = g.dirty;
  g.dirty = d ? [Math.min(d[0], x0), Math.min(d[1], z0), Math.max(d[2], x1), Math.max(d[3], z1)] : [x0, z0, x1, z1];
}
// The cells inside a turned box: u forward, v to the side of angle a.
function cells(g, x, z, a, u0, u1, v0, v1, f) {
  const s = Math.sin(a), c = Math.cos(a), r = Math.hypot(Math.max(-u0, u1), Math.max(-v0, v1)) + CELL;
  const k0 = Math.max(0, Math.floor((x - r) / CELL)), k1 = Math.min(g.nx - 1, Math.floor((x + r) / CELL));
  const j0 = Math.max(0, Math.floor((z - r) / CELL)), j1 = Math.min(g.nz - 1, Math.floor((z + r) / CELL));
  for (let j = j0; j <= j1; j++) for (let k = k0; k <= k1; k++) {
    const dx = (k + 0.5) * CELL - x, dz = (j + 0.5) * CELL - z, u = dx * s + dz * c, v = dx * c - dz * s;
    if (u >= u0 && u <= u1 && v >= v0 && v <= v1) f(j * g.nx + k);
  }
}
// Spreads snow evenly over the cells that may take it; false when there are none.
function put(g, vol, x, z, a, box, ok) {
  const to = []; cells(g, x, z, a, ...box, i => { if (g.kind[i] !== SOLID && (!ok || ok(i))) to.push(i); });
  for (const i of to) g.h[i] += vol / AREA / to.length;
  return to.length > 0;
}
// Steep snow slides to its neighbours, but a bank beside the yard never falls back onto the yard.
function slump(g, x, z, r) {
  const k0 = Math.max(0, Math.floor((x - r) / CELL)), k1 = Math.min(g.nx - 1, Math.floor((x + r) / CELL));
  const j0 = Math.max(0, Math.floor((z - r) / CELL)), j1 = Math.min(g.nz - 1, Math.floor((z + r) / CELL));
  for (let j = j0; j <= j1; j++) for (let k = k0; k <= k1; k++) {
    const i = j * g.nx + k;
    if (g.h[i] <= SLOPE) continue;
    for (const [dk, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (k + dk < 0 || k + dk >= g.nx || j + dj < 0 || j + dj >= g.nz) continue;
      const q = i + dk + dj * g.nx;
      if (g.kind[q] === SOLID || (g.kind[q] === PAVED && g.kind[i] !== PAVED)) continue;
      const d = (g.h[i] - g.h[q] - SLOPE) / 4;
      if (d > 0) { g.h[i] -= d; g.h[q] += d; }
    }
  }
  soil(g, x - r - CELL, z - r - CELL, x + r + CELL, z + r + CELL);
}

// ---- Where the worker and the tool fit ----
// The points that may not go into a thing: the body, and the tool's edge from end to end.
function points(tool, x, z, a) {
  const T = TOOLS[tool], s = Math.sin(a), c = Math.cos(a), r = T.drive ? 0.5 : 0.28, out = [[x, z, r]];
  if (T.drive) out.push([x - s * 0.7, z - c * 0.7, r]);
  const n = Math.ceil(T.w / 0.4);
  for (let i = 0; i <= n; i++) { const v = (i / n - 0.5) * (T.w - 0.1); out.push([x + s * T.reach + c * v, z + c * T.reach - s * v, 0.05]); }
  return out;
}
function push(g, tool, x, z, a) {   // how far, and where to, the deepest point must move; null: it fits
  let far = 1e-6, out = null;
  const W = g.nx * CELL, D = g.nz * CELL;
  const take = (d, dx, dz) => { if (d > far) { far = d; out = [dx * d, dz * d]; } };
  for (const [px, pz, r] of points(tool, x, z, a)) {
    take(r - px, 1, 0); take(px + r - W, -1, 0); take(r - pz, 0, 1); take(pz + r - D, 0, -1);
    for (const b of g.solid) {
      if (px <= b[0] - r || px >= b[2] + r || pz <= b[1] - r || pz >= b[3] + r) continue;
      const w = [[px - b[0] + r, -1, 0], [b[2] + r - px, 1, 0], [pz - b[1] + r, 0, -1], [b[3] + r - pz, 0, 1]].sort((p, q) => p[0] - q[0])[0];
      take(...w);
    }
  }
  return out;
}
function settle(g, tool, x, z, a) {
  for (let i = 0; i < 6; i++) { const p = push(g, tool, x, z, a); if (!p) return [x, z]; x += p[0]; z += p[1]; }
  return push(g, tool, x, z, a) ? null : [x, z];
}

// ---- One step ----
function step(g, ix, iz) {
  if (g.over) return;
  const T = TOOLS[g.tool], m = Math.min(1, Math.hypot(ix, iz)), full = T.cap ? Math.min(1.3, g.load / T.cap) : 0;
  if (m > 0) g.t += STEP; else if (g.t > 0) g.t += STEP;   // the clock starts with the first move
  const s = Math.sin(g.a), c = Math.cos(g.a), under = kindAt(g, g.x, g.z);
  let want = 0, turn = 0;
  if (m > 0) {
    const off = wrap(Math.atan2(ix, iz) - g.a);
    if (T.drive) { if (Math.abs(off) > 2.1) g.back = true; else if (Math.abs(off) < 1.7) g.back = false; } else g.back = false;
    const o = g.back ? wrap(off + Math.PI) : off;
    want = T.speed * m * (g.back ? -0.7 : 1) * (T.drive ? Math.max(0.35, Math.cos(o)) : Math.max(0, Math.cos(o)));
    turn = clamp(o, -T.turn * STEP, T.turn * STEP) * (T.drive ? Math.min(1, Math.abs(g.v) / 1.2) : 1);
  }
  want *= (1 - T.weigh * full) * (under === PAVED ? 1 : 0.65);
  if (T.toss) want *= 1 - Math.min(0.45, g.toss * 9);   // deep snow slows a blower
  g.v += clamp(want - g.v, -14 * STEP, (T.drive ? 6 : 11) * STEP);
  const a = wrap(g.a + turn), x = g.x + s * g.v * STEP, z = g.z + c * g.v * STEP;
  const at = settle(g, g.tool, x, z, a) || settle(g, g.tool, x, z, g.a);
  if (at) { if (settle(g, g.tool, at[0], at[1], a)) g.a = a; const d = Math.hypot(at[0] - g.x, at[1] - g.z); if (d < 0.3) { g.x = at[0]; g.z = at[1]; } g.v = clamp(g.v, -d / STEP - 0.6, d / STEP + 0.6); } else g.v = 0;
  dig(g, T);
  events(g);
  measure(g);
  const got = g.tot - g.left;
  if (got > g.best) { g.best = got; const e = Math.floor(g.best * PAY.snow); if (e > g.paid) { g.fx.push(['raha', e - g.paid]); g.paid = e; } }
  if (share(g) >= CLEAN && calm(g)) finish(g);
}
// Where a blower throws, as a direction on the ground. g.side: 1 the machine's left, 0 forward, -1 its right.
const toward = g => { const s = Math.sin(g.a), c = Math.cos(g.a); return g.side ? [c * g.side, -s * g.side] : [s, c]; };
function dig(g, T) {
  const s = Math.sin(g.a), c = Math.cos(g.a), bx = g.x + s * T.reach, bz = g.z + c * T.reach, half = T.w / 2 + 0.06;
  let got = 0;
  if (!g.back) cells(g, bx, bz, g.a, -0.22, 0.2, -half, half, i => { if (g.kind[i] === PAVED && g.h[i] > 0) { got += g.h[i] * AREA; g.h[i] = 0; } });
  g.toss = 0;
  if (T.toss) {
    g.toss = got;
    if (got > 0) {
      const [tx, tz] = toward(g);
      for (let d = T.toss; ; d -= 0.5) {
        const x = bx + d * tx, z = bz + d * tz;
        if (d <= 0.5 || kindAt(g, x, z) !== SOLID) { if (!put(g, got, x, z, 0, [-0.5, 0.5, -0.5, 0.5])) g.load += got; slump(g, x, z, 1.5); g.land = [x, z]; break; }
      }
    }
    if (g.load > 0 && put(g, g.load, bx, bz, g.a, [0, 0.6, -half, half])) g.load = 0;   // left from a tight spot
  } else {
    g.load += got;
    if (g.load > T.cap) {   // over the edges, half to each side when both have room
      const more = g.load - T.cap, L = [-0.2, 0.25, half, half + 0.35], R = [-0.2, 0.25, -half - 0.35, -half], room = b => put(g, 0, bx, bz, g.a, b);
      const l = room(L), r = room(R);
      if (l || r) { if (l) put(g, more / (r ? 2 : 1), bx, bz, g.a, L); if (r) put(g, more / (l ? 2 : 1), bx, bz, g.a, R); g.load = T.cap; g.spill = more; }
    }
    if (g.load > 0 && kindAt(g, bx, bz) === 0) {
      const out = Math.min(g.load, T.cap * 5 * STEP);
      if (put(g, out, bx, bz, g.a, [0, 0.7, -half, half], i => g.kind[i] === 0)) { g.load -= out; if (g.load < 1e-6) { g.h[cellAt(g, bx, bz)] += g.load / AREA; g.load = 0; g.fx.push(['kasa']); } }
    }
  }
  slump(g, bx, bz, half + 1);
}
// New snow for the yard: it counts as snow to clear, so it pays too.
function fall(g, box, deep) {
  let n = 0;
  for (let i = 0; i < g.h.length; i++) {
    if (g.kind[i] === SOLID || !inBox(box, (i % g.nx + 0.5) * CELL, (Math.floor(i / g.nx) + 0.5) * CELL)) continue;
    g.h[i] += deep; if (g.kind[i] === PAVED) n++;
  }
  g.tot += n * AREA * deep; soil(g, ...box);
}
const TRUCK = 5;   // seconds the plough truck takes to pass; the bank lands as it goes by
function events(g) {
  const Y = YARDS[g.y], p = share(g);
  if (Y.falls && g.fallen < Y.falls && p < 0.7 && g.t > 0) { const d = Y.falls / 100 * STEP; g.fallen += d; fall(g, [0, 0, Y.w, Y.d], d); }
  if (Y.roof && g.roof < 0 && p > 0.35) { g.roof = 0; g.fx.push(['katto']); }
  if (Y.roof && g.roof >= 0 && g.roof < 3) { g.roof += STEP; if (g.roof >= 3) { fall(g, Y.roof, 0.3); g.fx.push(['kattolumi']); } }
  if (Y.mouth && g.plough < 0 && p > 0.6) { g.plough = 0; g.fx.push(['aura']); }
  if (g.plough >= 0 && g.plough < TRUCK) { const was = g.plough; g.plough += STEP; if (was < TRUCK / 2 && g.plough >= TRUCK / 2) { fall(g, Y.mouth, 0.34); g.fx.push(['valli']); } }
}
// Nothing more is on its way: a round never ends under a truck or a sliding roof.
const calm = g => (!YARDS[g.y].mouth || g.plough >= TRUCK) && (!YARDS[g.y].roof || g.roof >= 3);
function finish(g) {
  if (g.over || share(g) < DONE || !calm(g)) return;
  const Y = YARDS[g.y], clean = share(g) >= CLEAN, fast = clean && g.t <= Y.par, base = g.best * PAY.snow;
  g.over = { base: g.paid, clean: clean ? Math.round(base * PAY.clean) : 0, fast: fast ? Math.round(base * PAY.fast) : 0, stars: 1 + clean + fast };
  g.fx.push(['valmis']);
}
// Another tool in the hands: what the old one held falls on the spot. False when it does not fit here.
function swap(g, tool) {
  if (tool === g.tool) return true;
  const at = settle(g, tool, g.x, g.z, g.a); if (!at || Math.hypot(at[0] - g.x, at[1] - g.z) > 1.5) return false;
  const T = TOOLS[g.tool];
  if (g.load > 0) { if (!put(g, g.load, g.x + Math.sin(g.a) * T.reach, g.z + Math.cos(g.a) * T.reach, g.a, [-0.4, 0.4, -0.5, 0.5])) return false; g.load = 0; soil(g, g.x - 3, g.z - 3, g.x + 3, g.z + 3); }
  g.tool = tool; g.x = at[0]; g.z = at[1]; g.v = 0; g.back = false;
  return true;
}
// The nearest snow left, for the arrow near the end.
function nearest(g) {
  let to = null, best = 1e9;
  for (let i = 0; i < g.h.length; i++) if (g.kind[i] === PAVED && g.h[i] > SEEN) {
    const x = (i % g.nx + 0.5) * CELL, z = (Math.floor(i / g.nx) + 0.5) * CELL, d = Math.hypot(x - g.x, z - g.z) - Math.min(1, g.h[i] * 4);
    if (d < best) { best = d; to = [x, z]; }
  }
  return to;
}

// ---- A round under way, as text: heights in half millimetres, two bytes each ----
const SAVED = ['y', 'tool', 'seed', 'load', 'side', 'x', 'z', 'a', 't', 'tot', 'best', 'paid', 'plough', 'roof', 'fallen'];
function pack(g) {
  if (g.over) return null;
  let s = ''; for (const v of g.h) { const n = clamp(Math.round(v * 2000), 0, 65535); s += String.fromCharCode(n >> 8, n & 255); }
  const o = { h: btoa(s) }; for (const k of SAVED) o[k] = g[k];
  return o;
}
function unpack(o) {
  try {
    if (!o || !YARDS[o.y] || !TOOLS[o.tool] || SAVED.some(k => !Number.isFinite(o[k]))) return null;
    const g = newRound(o.y, o.tool, o.seed), s = atob(o.h);
    if (s.length !== g.h.length * 2) return null;
    for (const k of SAVED) g[k] = o[k];
    for (let i = 0; i < g.h.length; i++) g.h[i] = g.kind[i] === SOLID ? 0 : (s.charCodeAt(i * 2) * 256 + s.charCodeAt(i * 2 + 1)) / 2000;
    if (push(g, g.tool, g.x, g.z, g.a)) return null;
    measure(g);
    return g;
  } catch (e) { return null; }
}
