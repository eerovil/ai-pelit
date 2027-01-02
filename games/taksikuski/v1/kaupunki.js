// Taksikuski v1 (#1166): the town in plain numbers. Streets run on a grid, x to the east and z to
// the south. A direction d is 0 north, 1 east, 2 south, 3 west, and a heading is d * 90 degrees.
// A leg { n, d } is the right-hand lane that leaves crossing n in direction d.
'use strict';

const BLOCK = 80, BOX = 7, HALF = 4, LANE = 2, WALK = 3.5;   // metres: between crossings, a crossing's half, a street's half, the lane's middle, the pavement
const LEG = BLOCK - 2 * BOX, ZEBRA = LEG / 2;                 // a leg's length between two crossings, and where its pedestrian crossing is
const DX = [0, 1, 0, -1], DZ = [-1, 0, 1, 0];
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const turnOf = (d, e) => (e - d + 4) % 4;                     // 0 straight on, 1 right, 2 back, 3 left
const dice = seed => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

// plan: { cols, rows } and, when wanted, missing, zebras, slow: streets 'i,j,d' (d 1 east or 2 south of
// crossing i, j); oneway: { street: 1 that way | -1 the other }; lights, stops: crossings 'i,j' ('kaikki':
// every one); main: { rows, cols } with the right of way.
function makeTown(plan) {
  const nodes = [], roads = [], at = (i, j) => i < 0 || j < 0 || i >= plan.cols || j >= plan.rows ? null : nodes[j * plan.cols + i];
  for (let j = 0; j < plan.rows; j++) for (let i = 0; i < plan.cols; i++) nodes.push({ id: nodes.length, i, j, x: i * BLOCK, z: j * BLOCK, arms: [null, null, null, null] });
  const has = (list, key) => (list || []).includes(key), main = plan.main || {};
  for (const n of nodes) for (const d of [1, 2]) {
    const m = at(n.i + DX[d], n.j + DZ[d]), key = `${n.i},${n.j},${d}`;
    if (!m || has(plan.missing, key)) continue;
    const big = d === 1 ? has(main.rows, n.j) : has(main.cols, n.i);
    const r = { id: roads.length, a: n, b: m, d, main: big, limit: has(plan.slow, key) ? 30 : big ? 50 : 40, way: (plan.oneway || {})[key] || 0, zebra: has(plan.zebras, key) };
    roads.push(r); n.arms[d] = r; m.arms[d + 2 & 3] = r;
  }
  for (const n of nodes) {
    const count = n.arms.filter(Boolean).length, ns = [0, 2].some(d => n.arms[d] && n.arms[d].main), ew = [1, 3].some(d => n.arms[d] && n.arms[d].main);
    n.kind = count < 3 ? 'mutka' : plan.lights === 'kaikki' || has(plan.lights, `${n.i},${n.j}`) ? 'valot' : ns !== ew ? 'karki' : 'tasa';
    n.main = ew ? 1 : 0; n.stop = has(plan.stops, `${n.i},${n.j}`);
  }
  return { plan, nodes, roads };
}
const nextNode = (n, d) => { const r = n.arms[d]; return r && (r.a === n ? r.b : r.a); };
const allowed = (n, d) => { const r = n.arms[d]; return !!r && (!r.way || (r.way > 0) === (r.a === n)); };
const exits = (n, d) => [0, 1, 3].map(t => (d + t) % 4).filter(e => allowed(n, e));

// Where a car is s metres along a leg, and t metres along its way through a crossing from d to e.
const legPose = (n, d, s) => ({ x: n.x + DX[d] * (BOX + s) - DZ[d] * LANE, z: n.z + DZ[d] * (BOX + s) + DX[d] * LANE, h: d * Math.PI / 2 });
const MOVES = {};
function move(d, e) {
  const key = d * 4 + e; if (MOVES[key]) return MOVES[key];
  const ax = -DX[d] * BOX - DZ[d] * LANE, az = -DZ[d] * BOX + DX[d] * LANE, bx = DX[e] * BOX - DZ[e] * LANE, bz = DZ[e] * BOX + DX[e] * LANE;
  const k = (bx - ax) * DX[d] + (bz - az) * DZ[d], f = turnOf(d, e) ? 1 : 0.5, cx = ax + DX[d] * k * f, cz = az + DZ[d] * k * f, pts = []; let len = 0;
  for (let i = 0; i <= 16; i++) {
    const u = i / 16, v = 1 - u, x = v * v * ax + 2 * u * v * cx + u * u * bx, z = v * v * az + 2 * u * v * cz + u * u * bz, p = pts[i - 1];
    if (p) len += Math.hypot(x - p.x, z - p.z);
    pts.push({ x, z, s: len, h: Math.atan2(v * (cx - ax) + u * (bx - cx), -(v * (cz - az) + u * (bz - cz))) });
  }
  return MOVES[key] = { pts, len };
}
function movePose(n, d, e, s) {
  const m = move(d, e); let i = 1; while (i < 16 && m.pts[i].s < s) i++;
  const a = m.pts[i - 1], b = m.pts[i], f = clamp((s - a.s) / (b.s - a.s), 0, 1);
  return { x: n.x + a.x + (b.x - a.x) * f, z: n.z + a.z + (b.z - a.z) * f, h: a.h + wrap(b.h - a.h) * f };
}
// Do two ways through the same crossing touch each other?
const TOUCH = {};
function touches(d, e, od, oe) {
  if (d === od) return false;
  const key = `${d}${e}${od}${oe}`;
  if (!(key in TOUCH)) TOUCH[key] = move(d, e).pts.some(p => move(od, oe).pts.some(q => Math.hypot(p.x - q.x, p.z - q.z) < 2.4));
  return TOUCH[key];
}

// Must the one going d -> e let the other, going od -> oe, go first? Lights are judged on their own.
function mustYield(n, d, e, od, oe) {
  const facing = od === (d + 2) % 4 && turnOf(d, e) === 3 && turnOf(od, oe) !== 3, fromRight = od === (d + 3) % 4;
  if (n.kind === 'valot') return facing;
  if (n.kind === 'karki' && d % 2 !== od % 2) return od % 2 === n.main;
  return facing || (n.kind !== 'mutka' && fromRight);
}

// The lights: each axis gets green 7 s, yellow 3 s, and a second of red for everyone.
const ROUND = 22;
function lightOf(n, d, t) {
  const u = (t + n.id * 7 + (d % 2) * ROUND / 2) % ROUND;
  return u < 7 ? 'vihrea' : u < 10 ? 'kelta' : u > ROUND - 1 ? 'punakelta' : 'puna';
}

// Which street or crossing a point is on, seen by someone heading h. lat is metres to the right of
// the street's middle, s metres along the leg in the direction d.
function locate(town, x, z, h) {
  const { cols, rows } = town.plan, i = clamp(Math.round(x / BLOCK), 0, cols - 1), j = clamp(Math.round(z / BLOCK), 0, rows - 1);
  const n = town.nodes[j * cols + i], dx = x - n.x, dz = z - n.z;
  if (Math.max(Math.abs(dx), Math.abs(dz)) <= BOX) return { node: n, dx, dz };
  const ns = Math.abs(dz) >= Math.abs(dx), out = ns ? (dz < 0 ? 0 : 2) : dx < 0 ? 3 : 1, road = n.arms[out];
  if (!road) return { node: n, dx, dz, off: true };
  const fwd = ns ? (Math.cos(h) >= 0 ? 0 : 2) : Math.sin(h) >= 0 ? 1 : 3, far = Math.abs(ns ? dz : dx) - BOX;
  const from = fwd === out ? n : nextNode(n, out);
  return { road, n: from, d: fwd, to: nextNode(from, fwd), s: fwd === out ? far : LEG - far, lat: -dx * DZ[fwd] + dz * DX[fwd], legal: allowed(from, fwd) };
}
// Keeps a car's middle on the streets and pavements. Returns how deep into a wall it was.
function keepOut(town, c) {
  const lim = HALF + WALK - 1.3, { cols, rows } = town.plan, i = clamp(Math.round(c.x / BLOCK), 0, cols - 1), j = clamp(Math.round(c.z / BLOCK), 0, rows - 1), n = town.nodes[j * cols + i];
  let dx = c.x - n.x, dz = c.z - n.z; const ax = Math.abs(dx), az = Math.abs(dz);
  if (ax > lim && az > lim) { if (ax < az) dx = Math.sign(dx) * lim; else dz = Math.sign(dz) * lim; }
  if (Math.abs(dz) > lim && !n.arms[dz < 0 ? 0 : 2]) dz = Math.sign(dz) * lim;
  if (Math.abs(dx) > lim && !n.arms[dx < 0 ? 3 : 1]) dx = Math.sign(dx) * lim;
  const deep = Math.hypot(n.x + dx - c.x, n.z + dz - c.z); c.x = n.x + dx; c.z = n.z + dz; return deep;
}

// The quickest lawful way from s metres along one leg to a place on another: the list of turns
// [{ n, d, e }] on the way and its length. Never turns back on the spot.
function findRoute(town, from, goal) {
  const key = (n, d) => n.id * 4 + d;
  if (from.n === goal.n && from.d === goal.d && from.s <= goal.s) return { turns: [], len: goal.s - from.s };
  const best = new Map(), open = [{ n: from.n, d: from.d, cost: 0, len: LEG - from.s, turns: [] }];
  while (open.length) {
    let k = 0; for (let i = 1; i < open.length; i++) if (open[i].cost < open[k].cost) k = i;
    const o = open.splice(k, 1)[0];
    if (o.turns.length) { if (o.n === goal.n && o.d === goal.d) return { turns: o.turns, len: o.len - LEG + goal.s }; if (best.has(key(o.n, o.d))) continue; best.set(key(o.n, o.d), 1); }
    const to = nextNode(o.n, o.d);
    for (const e of exits(to, o.d)) if (!best.has(key(to, e))) open.push({ n: to, d: e, cost: o.cost + BLOCK + (turnOf(o.d, e) === 3 ? 25 : turnOf(o.d, e) ? 8 : 0), len: o.len + move(o.d, e).len + LEG, turns: [...o.turns, { n: to, d: o.d, e }] });
  }
  return null;
}
