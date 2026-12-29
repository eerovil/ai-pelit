'use strict';
// Kotipuuhat: the rules. A home is a grid of crumbs and stains, with things, rugs, dishes and laundry on top.
// Plain functions and numbers, no drawing. Angle 0 looks toward the camera (+z).
const CELL = 0.2, STEP = 1 / 60, TAU = Math.PI * 2, FLOOR = 0, SOLID = 1, RUG = 2;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const inBox = (b, x, z) => x >= b[0] && x < b[2] && z >= b[1] && z < b[3];
const away = (b, x, z) => Math.hypot(Math.max(b[0] - x, 0, x - b[2]), Math.max(b[1] - z, 0, z - b[3]));
const boxOf = s => s.slice(1, 5);
// How far a piece of furniture is for the hands: never through a wall.
const reachOf = (g, b) => (sees(g, g.x, g.z, cellAt(g, clamp(g.x, b[0] + 0.01, b[2] - 0.01), clamp(g.z, b[1] + 0.01, b[3] - 0.01))) ? away(b, g.x, g.z) : 9);
const placeOf = (g, k) => boxOf(HOMES[g.y].solid.find(s => s[0] === THINGS[k].place));
// The best tool owned of a line; undefined when none is.
const best = (g, line) => SHOP.filter(t => t.line === line && g.own.includes(t.id)).pop();
const START = SHOP.filter(t => !t.price).map(t => t.id);

function dice(seed) { let r = (seed * 7919 + 13) % 2147483647 || 1; return () => (r = (r * 16807) % 2147483647) / 2147483647; }
const cx_ = (g, i) => (i % g.nx + 0.5) * CELL, cz_ = (g, i) => (Math.floor(i / g.nx) + 0.5) * CELL;
function cellAt(g, x, z) { const k = Math.floor(x / CELL), j = Math.floor(z / CELL); return k < 0 || j < 0 || k >= g.nx || j >= g.nz ? -1 : j * g.nx + k; }

function newRound(y, own, seed) {
  const Y = HOMES[y], nx = Math.round(Y.w / CELL), nz = Math.round(Y.d / CELL), n = nx * nz, R = dice(seed || 1);
  const g = { y, seed: seed || 1, own: START.concat(own || []), nx, nz, kind: new Uint8Array(n), dust: new Float32Array(n), dirt: new Float32Array(n), wet: new Float32Array(n), cover: new Uint8Array(n),
    x: Y.start[0], z: Y.start[1], a: Math.PI, v: 0, mop: false, t: 0, things: [], rugs: [], tops: [], dishes: [], wash: [], at: null, crumbT: -99, toldT: -99, best: 0, paid: 0, extra: 0, over: null, fx: [], dirty: true, dropT: 0, child: null, robot: null };
  g.solid = Y.solid.map(boxOf).concat(Y.walls); g.free = room(g, BODY + 0.02);
  const open = field(g, [cellAt(g, g.x, g.z)]);
  g.free = g.free.map((f, i) => (f && open[i] < 1e8 ? 1 : 0));   // no pockets nobody can walk to
  // A crack no tool gets into (between a bath and a wall) is clean from the start.
  const reach = i => { let ok = false; near(g, cx_(g, i), cz_(g, i), REACH + 0.16, q => { ok = ok || (open[q] < 1e8 && sees(g, cx_(g, q), cz_(g, q), i)); }); return ok; };
  for (let i = 0; i < n; i++) {
    const x = cx_(g, i), z = cz_(g, i);
    g.kind[i] = g.solid.some(b => inBox(b, x, z)) ? SOLID : Y.rugs.some(b => inBox(b, x, z)) ? RUG : FLOOR;
    if (g.kind[i] === FLOOR && reach(i)) g.dust[i] = clamp(0.5 + 0.3 * Math.sin(x * 1.9 + g.seed) * Math.cos(z * 1.6 - g.seed) + 0.25 * (R() - 0.5), 0.2, 0.95);
  }
  for (let s = 0, tries = 0; s < Y.stains && tries < 400; tries++) {
    const x = R() * Y.w, z = R() * Y.d, r = 0.28 + R() * 0.32, i = cellAt(g, x, z);
    if (g.kind[i] !== FLOOR) continue;
    s++; near(g, x, z, r, (q, d) => { if (g.dust[q] > 0 && sees(g, x, z, q)) g.dirt[q] = Math.max(g.dirt[q], clamp(1.3 - d / r, 0, 1)); });
  }
  for (const k in Y.things) for (let s = 0, tries = 0; s < Y.things[k] && tries < 600; tries++) {
    const x = 0.3 + R() * (Y.w - 0.6), z = 0.3 + R() * (Y.d - 0.6);
    if (open[cellAt(g, x, z)] > 1e8 || away(placeOf(g, k), x, z) < 1.8 || Math.hypot(x - g.x, z - g.z) < 1 || g.things.some(q => Math.hypot(q.x - x, q.z - z) < 0.55)) continue;
    s++; g.things.push({ k, x, z, c: Math.floor(R() * 5), s: 0 });
  }
  g.rugs = Y.rugs.map(() => Array.from({ length: RX * RZ }, () => 0.55 + R() * 0.45));
  Y.solid.forEach((q, n) => { if (TOPS[q[0]]) g.tops.push(topOf(q, n, R)); });
  // A round's own order of dishes and laundry, every kind in turn.
  g.dishes = Array.from({ length: Y.dishes || 0 }, (_, i) => ({ k: DISHES[(i + g.seed) % 4], s: 0 }));
  g.wash = Array.from({ length: Y.wash || 0 }, (_, i) => ({ k: Object.keys(WASH)[(i + g.seed) % 4], c: Math.floor(R() * 5), f: '' }));
  if (Y.child) { const b = boxOf(Y.solid.find(s => s[0] === 'laatikko')), s = spot(g, b); g.child = { x: s[0], z: s[1], a: 0, v: 0, left: Y.child, t: CHILD.first, help: 0, to: null, has: -1, rest: 1 }; }
  g.sum0 = sums(g); robotIn(g); covers(g);
  return g;
}
// The top of a piece of furniture: squares of dust or of spots, in the home's own directions.
const TOP = 0.12;
function topOf(q, n, R) {
  const [y, k] = TOPS[q[0]], b = boxOf(q), nx = Math.round((b[2] - b[0]) / TOP), nz = Math.round((b[3] - b[1]) / TOP), t = { n, k, y, b, nx, nz, d: [] }, spots = [0, 1, 2, 3, 4, 5, 6].map(() => [b[0] + 0.15 + R() * (b[2] - b[0] - 0.3), b[1] + 0.15 + R() * (b[3] - b[1] - 0.3), 0.13 + R() * 0.09]);
  for (let i = 0; i < nx * nz; i++) {
    const [x, z] = topAt(t, i), flue = q[0] === 'takka' && z < b[3] - 0.24 && x > b[0] + (b[2] - b[0]) * 0.2 && x < b[2] - (b[2] - b[0]) * 0.2;   // the chimney stands there
    t.d.push(flue ? 0 : k === 'tops' ? 0.6 + R() * 0.4 : spots.reduce((m, p) => Math.max(m, clamp(1.5 - Math.hypot(p[0] - x, p[1] - z) / p[2], 0, 1)), 0));
  }
  t.sum = t.d.reduce((a, v) => a + v, 0); return t;
}
const topAt = (t, i) => [t.b[0] + (i % t.nx + 0.5) * (t.b[2] - t.b[0]) / t.nx, t.b[1] + (Math.floor(i / t.nx) + 0.5) * (t.b[3] - t.b[1]) / t.nz];
const topLeft = t => t.d.reduce((a, v) => a + v, 0) / t.sum;
function near(g, x, z, r, f) {
  const k0 = Math.max(0, Math.floor((x - r) / CELL)), k1 = Math.min(g.nx - 1, Math.floor((x + r) / CELL)), j0 = Math.max(0, Math.floor((z - r) / CELL)), j1 = Math.min(g.nz - 1, Math.floor((z + r) / CELL));
  for (let j = j0; j <= j1; j++) for (let k = k0; k <= k1; k++) { const d = Math.hypot((k + 0.5) * CELL - x, (j + 0.5) * CELL - z); if (d < r) f(j * g.nx + k, d); }
}
// No tool cleans through a wall: is there one between a spot and a cell?
function sees(g, x, z, i) {
  const X = cx_(g, i), Z = cz_(g, i);
  return !HOMES[g.y].walls.some(b => { for (let k = 1; k < 8; k++) if (inBox(b, x + (X - x) * k / 8, z + (Z - z) * k / 8)) return true; return false; });
}
function sums(g) { let dust = 0, dirt = 0; for (let i = 0; i < g.dust.length; i++) { dust += g.dust[i]; dirt += g.dirt[i]; } return { dust, dirt }; }

// ---- Ways through the home, for the child and the bot ----
// Where a body of radius r fits.
function room(g, r) { const Y = HOMES[g.y], f = new Uint8Array(g.dust.length); for (let i = 0; i < f.length; i++) { const x = cx_(g, i), z = cz_(g, i); f[i] = x > r && z > r && x < Y.w - r && z < Y.d - r && !g.solid.some(b => away(b, x, z) < r) ? 1 : 0; } return f; }
// Steps to the nearest goal cell from everywhere; 1e9 where there is no way.
function field(g, goals) {
  const d = new Float32Array(g.dust.length).fill(1e9), q = [];
  for (const i of goals) if (i >= 0 && d[i] > 0) { d[i] = 0; q.push(i); }
  for (let p = 0; p < q.length; p++) { const i = q[p], k = i % g.nx; for (const [e, ok] of [[1, k < g.nx - 1], [-1, k > 0], [g.nx, 1], [-g.nx, 1]]) { const j = i + e; if (ok && g.free[j] && d[j] > 1e8) { d[j] = d[i] + 1; q.push(j); } } }
  return d;
}
// The free spot nearest to a box.
function spot(g, b) { let to = null, far = 1e9; for (let i = 0; i < g.free.length; i++) if (g.free[i]) { const x = cx_(g, i), z = cz_(g, i), d = away(b, x, z) + 0.01 * Math.hypot(x - (b[0] + b[2]) / 2, z - (b[1] + b[3]) / 2); if (d < far) { far = d; to = [x, z]; } } return to; }
// The next bit of the way from x, z down a field.
function downhill(g, d, x, z) {
  let to = null, low = 1e9; const i = cellAt(g, x, z), R = g.free[i] ? 1 : 2;   // pressed against something, look a little farther
  for (let b = -R; b <= R; b++) for (let a = -R; a <= R; a++) { const k = i % g.nx + a, j = Math.floor(i / g.nx) + b, q = j * g.nx + k; if (k < 0 || j < 0 || k >= g.nx || j >= g.nz || !g.free[q]) continue; if (R === 1 && a && b && !(g.free[i + a] && g.free[i + b * g.nx])) continue; const v = d[q] + 0.4 * Math.hypot(a, b); if (v < low) { low = v; to = [cx_(g, q), cz_(g, q)]; } }
  return low > 1e8 ? null : to;
}

// ---- How much is done ----
const RX = 9, RZ = 6;
const rugLeft = d => d.reduce((s, v) => s + v, 0) / d.length;
function parts(g) {
  const s = sums(g), o = { dust: 1 - Math.min(1, s.dust / g.sum0.dust), dirt: 1 - Math.min(1, s.dirt / g.sum0.dirt) };
  if (g.things.length) o.things = g.things.filter(q => q.s === 3).length / g.things.length;
  if (g.rugs.length) o.rugs = g.rugs.reduce((n, d) => n + 1 - Math.min(1, rugLeft(d) / 0.75), 0) / g.rugs.length;
  for (const k of ['tops', 'table']) { const all = g.tops.filter(t => t.k === k); if (all.length) o[k] = all.reduce((n, t) => n + 1 - Math.min(1, topLeft(t)), 0) / all.length; }
  if (g.dishes.length) o.dishes = g.dishes.filter(q => q.s).length / g.dishes.length;
  if (g.wash.length) o.wash = g.wash.reduce((n, q) => n + q.f.length / folds(q).length, 0) / g.wash.length;
  return o;
}
function share(g) { const p = parts(g); let a = 0, b = 0; for (const k in p) { a += p[k] * WEIGHT[k]; b += WEIGHT[k]; } return a / b > 0.9999 ? 1 : a / b; }
// Money comes by the best share reached so far, so the child's messes never pay twice.
function earn(g) {
  const s = share(g); if (s <= g.best) return s;
  g.best = s; const e = Math.floor(HOMES[g.y].pay * s + 1e-6); if (e > g.paid) { g.fx.push(['raha', e - g.paid]); g.paid = e; }
  return s;
}

// ---- One step ----
function fit(g, x, z, r) {
  const Y = HOMES[g.y];
  for (let n = 0; n < 4; n++) {
    x = clamp(x, r, Y.w - r); z = clamp(z, r, Y.d - r);
    for (const b of g.solid) {
      const px = clamp(x, b[0], b[2]), pz = clamp(z, b[1], b[3]), dx = x - px, dz = z - pz, d = Math.hypot(dx, dz);
      if (d >= r) continue;
      if (d > 1e-6) { x = px + dx / d * r; z = pz + dz / d * r; continue; }
      const w = [[x - b[0] + r, -1, 0], [b[2] + r - x, 1, 0], [z - b[1] + r, 0, -1], [b[3] + r - z, 0, 1]].sort((p, q) => p[0] - q[0])[0]; x += w[0] * w[1]; z += w[0] * w[2];
    }
  }
  return [x, z];
}
// The cells under a tool of width w whose middle is at reach from x, z.
function under(g, x, z, a, w, f) {
  const s = Math.sin(a), c = Math.cos(a), r = REACH + 0.25;
  near(g, x + s * 0.3, z + c * 0.3, Math.max(w, r) + 0.2, i => { const X = cx_(g, i) - x, Z = cz_(g, i) - z, v = X * s + Z * c, u = X * c - Z * s; if (v > REACH - 0.25 && v < r && Math.abs(u) < w / 2 + 0.02 && g.kind[i] !== SOLID && sees(g, x, z, i)) f(i); });
}
function step(g, ix, iz) {
  if (g.over || g.at) return;
  const m = Math.min(1, Math.hypot(ix, iz)); g.t += STEP; g.suck = 0; g.rub = 0;
  if (m > 0) { const off = wrap(Math.atan2(ix, iz) - g.a); g.a = wrap(g.a + clamp(off, -11 * STEP, 11 * STEP)); g.v += clamp(WALK * m * Math.max(0, Math.cos(off)) - g.v, -14 * STEP, 11 * STEP); } else g.v = Math.max(0, g.v - 14 * STEP);
  const at = fit(g, g.x + Math.sin(g.a) * g.v * STEP, g.z + Math.cos(g.a) * g.v * STEP, BODY); [g.x, g.z] = at;
  if (g.mop) mopUp(g); else vacuum(g, g.x, g.z, g.a, best(g, 'imuri'));
  for (let i = 0; i < g.wet.length; i++) if (g.wet[i] > 0) { g.wet[i] = Math.max(0, g.wet[i] - STEP / 9); g.dirty = true; }
  carry(g); if (g.robot) roll(g); if (g.child) toddle(g);
  sweepLast(g);
  if (earn(g) >= 1) finish(g);
}
function vacuum(g, x, z, a, T) {
  const suck = i => { if (g.dust[i] <= 0 || g.cover[i]) return; const d = Math.min(g.dust[i], T.pull * STEP); g.dust[i] -= d; g.suck += d; g.dirty = true; };
  if (T.line === 'robotti') near(g, x, z, 0.3, i => { if (g.kind[i] === FLOOR && sees(g, x, z, i)) suck(i); }); else under(g, x, z, a, T.w, suck);
}
// A mop takes stains off and never a crumb: those are the vacuum's. Stains under crumbs one can see wait for
// the vacuum, except for the steam mop.
const blocked = (g, i, T) => g.dust[i] > SEEN && !T.clean;
function mopUp(g) {
  const T = best(g, 'moppi');
  under(g, g.x, g.z, g.a, T.w, i => {
    if (g.kind[i] !== FLOOR || g.cover[i]) return;
    if (g.dust[i] > SEEN && g.v > 0.3) { g.crumbT = g.t; if (g.t - g.toldT > 20) { g.toldT = g.t; g.fx.push(['murut', !!T.clean]); } }
    if (blocked(g, i, T)) return;
    if (g.dirt[i] > 0) { const d = Math.min(g.dirt[i], T.pull * STEP); g.dirt[i] -= d; g.rub += d; g.dirty = true; }
    if (g.v > 0.3 && g.dirt[i] <= 0) { g.wet[i] = 1; g.dirty = true; }
  });
}
// The very last crumbs and stains go by themselves while a tool works on them, so nobody hunts for one
// speck; what the child just dropped stays until then.
function sweepLast(g) {
  const s = sums(g);
  for (const k of ['dust', 'dirt']) if (s[k] > 0 && (k === 'dust' ? g.suck : g.rub) > 0 && s[k] < g.sum0[k] * 0.012 && !(k === 'dust' && g.things.some(q => q.s === 0))) { g[k].fill(0); g.dirty = true; g.fx.push(['lattia', k]); }
}
// Crumbs under a thing on the floor stay there until the thing is picked up.
function covers(g) { g.cover.fill(0); for (const q of g.things) if (q.s === 0) near(g, q.x, q.z, 0.27, i => { g.cover[i] = 1; }); }
const held = g => g.things.filter(q => q.s === 1);
function carry(g) {
  if (g.dropT > 0) g.dropT -= STEP;
  const mine = held(g);
  if (mine.length && g.dropT <= 0) { const q = mine.find(t => reachOf(g, placeOf(g, t.k)) < 0.75); if (q) { put(g, q, g.x, g.z); g.dropT = 0.16; } }
  if (mine.length >= best(g, 'kori').cap) return;
  const q = g.things.find(t => t.s === 0 && Math.hypot(t.x - g.x, t.z - g.z) < 0.6 && sees(g, g.x, g.z, cellAt(g, t.x, t.z)));
  if (q) { q.s = 1; covers(g); g.fx.push(['nosto', q]); }
}
function put(g, q, x, z) { const b = placeOf(g, q.k); q.s = 3; q.x = (b[0] + b[2]) / 2; q.z = (b[1] + b[3]) / 2; g.fx.push(['paikalleen', q, x, z]); }

// ---- The robot vacuum: straight on until something is in the way ----
function robotIn(g) { if (best(g, 'robotti') && !g.robot) { const s = spot(g, [HOMES[g.y].w / 2, HOMES[g.y].d / 2, HOMES[g.y].w / 2, HOMES[g.y].d / 2]); g.robot = { x: s[0], z: s[1], a: 0.7 }; } }
function roll(g) {
  const r = g.robot, x = r.x + Math.sin(r.a) * 0.55 * STEP, z = r.z + Math.cos(r.a) * 0.55 * STEP, p = fit(g, x, z, 0.2);
  if (Math.hypot(p[0] - x, p[1] - z) > 1e-4) r.a = wrap(r.a + 1.9 + (g.t * 7.3 % 1) * 1.4);
  [r.x, r.z] = p; vacuum(g, r.x, r.z, r.a, best(g, 'robotti'));
}

// ---- The child ----
// It wanders and makes a small mess now and then, a set number in all. Asked, it carries things to their places for a while.
function askHelp(g) { const c = g.child; if (!c || c.help > 0 || !g.things.some(q => q.s === 0)) return false; c.help = CHILD.help; c.to = null; c.rest = 0; g.fx.push(['apu']); return true; }
const childNear = g => !!g.child && g.child.help <= 0 && g.things.some(q => q.s === 0) && Math.hypot(g.child.x - g.x, g.child.z - g.z) < 1.5;
function toddle(g) {
  const c = g.child; c.v = 0;
  if (c.help > 0 && (c.help -= STEP) <= 0 && c.has < 0) c.to = null;
  if (c.help <= 0 && c.has < 0 && c.left > 0 && (c.t -= STEP) <= 0) mess(g, c);
  if (c.rest > 0) { c.rest -= STEP; return; }
  if (!c.to) {
    let goals = [];
    if (c.has >= 0) { const s = spot(g, placeOf(g, g.things[c.has].k)); goals = [cellAt(g, ...s)]; }
    else if (c.help > 0) { const all = g.things.filter(q => q.s === 0); if (!all.length) c.help = 0; goals = all.map(q => cellAt(g, ...spot(g, [q.x, q.z, q.x, q.z]))); }
    if (!goals.length) { const all = []; g.free.forEach((f, i) => { if (f) all.push(i); }); goals = [all[Math.floor((Math.sin(g.t * 91.7 + g.seed) * 0.5 + 0.5) * (all.length - 1))]]; }
    c.to = field(g, goals); c.wait = 0;
  }
  const i = cellAt(g, c.x, c.z), p = downhill(g, c.to, c.x, c.z);
  if (!p || c.to[i] === 0 || (c.wait += STEP) > 25) {
    c.to = null;
    if (c.has >= 0) { put(g, g.things[c.has], c.x, c.z); c.has = -1; return; }
    if (c.help > 0) { const n = g.things.findIndex(q => q.s === 0 && Math.hypot(q.x - c.x, q.z - c.z) < 0.7); if (n >= 0) { g.things[n].s = 2; c.has = n; covers(g); return; } }
    c.rest = c.help > 0 ? 0.2 : 1.5 + (g.t * 3.7 % 2.5); return;
  }
  const dx = p[0] - c.x, dz = p[1] - c.z, d = Math.hypot(dx, dz) || 1; c.v = CHILD.speed * (c.help > 0 ? 1.3 : 1); c.a = wrap(c.a + clamp(wrap(Math.atan2(dx, dz) - c.a), -8 * STEP, 8 * STEP));
  c.x += dx / d * Math.min(d, c.v * STEP); c.z += dz / d * Math.min(d, c.v * STEP);
}
// Three kinds in turn: crumbs of a bun, a toy left behind, a few footprints.
function mess(g, c) {
  const kind = ['muruja', 'lelu', 'jalkia'][(HOMES[g.y].child - c.left) % 3]; c.t = CHILD.every;
  let did = false;
  if (kind === 'lelu') { g.things.push({ k: 'lelu', x: c.x, z: c.z, c: c.left % 5, s: 0 }); covers(g); did = true; }
  else { const k = kind === 'muruja' ? 'dust' : 'dirt'; near(g, c.x, c.z, 0.5, i => { if (g.kind[i] === FLOOR && sees(g, c.x, c.z, i) && (kind === 'muruja' || i % 2)) { g[k][i] = Math.max(g[k][i], 0.6); did = true; } }); }
  if (did) { c.left--; c.rest = 1.2; g.dirty = true; g.fx.push(['sotku', kind, c.x, c.z]); } else c.t = 2;
}

// ---- The close-up chores: rugs, furniture tops, the dishwasher, the laundry ----
// What the player stands beside and could do: { k, n }.
function station(g) {
  const Y = HOMES[g.y]; let to = null, far = 0.95;
  Y.rugs.forEach((b, n) => { const d = reachOf(g, b) + 0.3; if (rugLeft(g.rugs[n]) > 0 && d < far) { far = d; to = { k: 'rug', n }; } });
  g.tops.forEach((t, n) => { const d = reachOf(g, t.b); if (topLeft(t) > 0 && d < far) { far = d; to = { k: 'top', n }; } });
  for (const [k, kind, left] of [['dishes', 'tiskikone', g.dishes.some(q => !q.s)], ['wash', 'pyykki', !!nextWash(g)]]) { const s = Y.solid.find(q => q[0] === kind), d = s && left ? reachOf(g, boxOf(s)) : 9; if (d < far) { far = d; to = { k, n: 0 }; } }
  return to;
}
const enter = (g, s) => { g.at = s; g.v = 0; };
const leave = g => { g.at = null; };
const after = g => { if (earn(g) >= 1) { g.at = null; finish(g); } };
// One whack at u, v, both 0..1 over the hanging rug. Tells how much dust flew off.
function whack(g, u, v) {
  const d = g.rugs[g.at.n], r = best(g, 'piiska').r; let off = 0;
  for (let i = 0; i < d.length; i++) { const x = (i % RX + 0.5) / RX - u, y = ((Math.floor(i / RX) + 0.5) / RZ - v) * RZ / RX, q = Math.hypot(x, y); if (q < r * 1.3) { const n = Math.min(d[i], clamp(1.35 - q / r, 0, 1) * 0.75); d[i] -= n; off += n; } }
  if (rugLeft(d) > 0 && rugLeft(d) < 0.035) { d.fill(0); g.fx.push(['matto', g.at.n]); }
  after(g); return off;
}
// The cloth goes from one spot to another over the furniture. Tells how much came off.
function wipe(g, x0, z0, x1, z1) {
  const t = g.tops[g.at.n], way = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(way / 0.05), pull = t.k === 'tops' ? 5 : 3.2; let off = 0;
  for (let s = 1; s <= n; s++) for (let i = 0; i < t.d.length; i++) if (t.d[i] > 0) { const [x, z] = topAt(t, i); if (Math.hypot(x - x0 - (x1 - x0) * s / n, z - z0 - (z1 - z0) * s / n) < 0.17) { const d = Math.min(t.d[i], pull * way / n); t.d[i] -= d; off += d; } }
  if (off > 0 && topLeft(t) < 0.04) { t.d.fill(0); g.fx.push(['pinta', g.at.n]); }
  if (off > 0) after(g); return off;
}
// A dish goes into the cupboard of its own kind only.
function shelve(g, n, k) { const q = g.dishes[n]; if (!q || q.s || q.k !== k) return false; q.s = 1; g.fx.push(['astia', n]); if (g.dishes.every(d => d.s)) g.fx.push(['tiskit']); after(g); return true; }
// The folds a piece needs: its side flaps in any order, then the bottom up.
const folds = q => (WASH[q.k].l ? 'L' : '') + (WASH[q.k].r ? 'R' : '') + 'B';
const nextWash = g => g.wash.find(q => q.f.length < folds(q).length);
const mayFold = (q, f) => folds(q).includes(f) && !q.f.includes(f) && (f !== 'B' || q.f.length === folds(q).length - 1);
function fold(g, f) { const q = nextWash(g); if (!q || !mayFold(q, f)) return false; q.f += f; g.fx.push(['taitos', f]); if (f === 'B') g.fx.push(['viikattu', g.wash.indexOf(q)]); if (!nextWash(g)) g.fx.push(['pyykit']); after(g); return true; }

// ---- The end ----
function finish(g) {
  if (g.over || share(g) < DONE) return;
  const p = HOMES[g.y].pay, s = share(g), clean = s >= 1;
  g.over = { stars: clean ? 3 : s >= NEARLY ? 2 : 1, base: g.paid, clean: clean ? Math.round(p * BONUS) : 0 };
  g.fx.push(['valmis']);
}
// Where there is work left for the tool in hand, else anything left: [x, z].
function nearest(g) {
  let to = null, far = 1e9; const see = (x, z, more) => { const d = Math.hypot(x - g.x, z - g.z) + (more || 0); if (d < far) { far = d; to = [x, z]; } };
  const mine = held(g); if (mine.length >= best(g, 'kori').cap) { const b = placeOf(g, mine[0].k); return [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]; }
  const A = g.mop ? g.dirt : g.dust, T = best(g, 'moppi'); for (let i = 0; i < A.length; i++) if (A[i] > 0.03 && !g.cover[i] && !(g.mop && blocked(g, i, T))) see(cx_(g, i), cz_(g, i));
  for (const q of g.things) if (q.s === 0) see(q.x, q.z); else if (q.s === 1) { const b = placeOf(g, q.k); see((b[0] + b[2]) / 2, (b[1] + b[3]) / 2); }
  if (to) return to;
  const Y = HOMES[g.y], mid = b => see((b[0] + b[2]) / 2, (b[1] + b[3]) / 2);
  Y.rugs.forEach((b, n) => { if (rugLeft(g.rugs[n]) > 0) mid(b); });
  g.tops.forEach(t => { if (topLeft(t) > 0) mid(t.b); });
  if (g.dishes.some(q => !q.s)) mid(boxOf(Y.solid.find(s => s[0] === 'tiskikone'))); if (nextWash(g)) mid(boxOf(Y.solid.find(s => s[0] === 'pyykki')));
  if (!to) { const B = g.mop ? g.dust : g.dirt; for (let i = 0; i < B.length; i++) if (B[i] > 0) see(cx_(g, i), cz_(g, i)); }   // the other tool's work
  return to;
}

// ---- Saving the round ----
const SAVED = ['y', 'seed', 'x', 'z', 'a', 't', 'best', 'paid'];
// One letter a square, 0..z; what is left of a square never rounds to nothing.
const digits = A => Array.from(A, v => (v > 0 ? Math.max(1, Math.min(35, Math.round(v * 35))) : 0).toString(36)).join('');
function pack(g) {
  if (g.over) return null;
  const o = { mop: g.mop, dust: digits(g.dust), dirt: digits(g.dirt), rugs: g.rugs.map(digits), tops: g.tops.map(t => digits(t.d)), things: g.things.map(q => [q.k, +q.x.toFixed(2), +q.z.toFixed(2), q.c, q.s]), dishes: g.dishes.map(q => q.s), wash: g.wash.map(q => q.f), at: g.at, smear: 0 };   // smear: v1 on a joined phone reads no round without it
  for (const k of SAVED) o[k] = g[k];
  if (g.child) o.child = [g.child.x, g.child.z, g.child.left, g.child.t, g.child.help, g.child.has];
  return o;
}
function unpack(o, own) {
  try {
    if (!o || !HOMES[o.y] || SAVED.some(k => !Number.isFinite(o[k]))) return null;
    const g = newRound(o.y, own, o.seed), read = (s, n) => { if (typeof s !== 'string' || s.length !== n || !/^[0-9a-z]*$/.test(s)) throw 0; return Array.from(s, v => parseInt(v, 36) / 35); };
    for (const k of SAVED) g[k] = o[k];
    g.mop = o.mop === true;
    g.dust.set(read(o.dust, g.dust.length)); g.dirt.set(read(o.dirt, g.dirt.length));
    for (let i = 0; i < g.dust.length; i++) if (g.kind[i] !== FLOOR) g.dust[i] = g.dirt[i] = 0;
    if (o.rugs.length !== g.rugs.length || o.tops.length !== g.tops.length || o.dishes.length !== g.dishes.length || o.wash.length !== g.wash.length) return null;
    g.rugs = o.rugs.map(s => read(s, RX * RZ));
    g.tops.forEach((t, i) => { t.d = read(o.tops[i], t.d.length); });
    g.things = o.things.map(([k, x, z, c, s]) => { if (!THINGS[k] || ![x, z, c, s].every(Number.isFinite)) throw 0; return { k, x, z, c, s }; });
    g.dishes.forEach((q, i) => { q.s = o.dishes[i] ? 1 : 0; });
    g.wash.forEach((q, i) => { for (const f of String(o.wash[i])) if (mayFold(q, f)) q.f += f; });
    if (g.child) { const c = g.child; if (!o.child.slice(0, 5).every(Number.isFinite)) return null; [c.x, c.z, c.left, c.t, c.help, c.has] = o.child; if (!g.things[c.has] || g.things[c.has].s !== 2) { c.has = -1; for (const q of g.things) if (q.s === 2) q.s = 0; } }
    const a = o.at; g.at = a && (a.k === 'rug' ? g.rugs[a.n] && rugLeft(g.rugs[a.n]) > 0 : a.k === 'top' ? g.tops[a.n] && topLeft(g.tops[a.n]) > 0 : a.k === 'dishes' ? g.dishes.some(q => !q.s) : a.k === 'wash' && nextWash(g)) ? { k: a.k, n: a.n } : null;
    [g.x, g.z] = fit(g, g.x, g.z, BODY); covers(g); g.dirty = true;
    return g;
  } catch (e) { return null; }
}
