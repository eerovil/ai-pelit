'use strict';
// Kameleontti v11 (#713, #971, #1033, #1040, #1047): a place in plain numbers, with no drawing: rooms side by side, open above
// like a doll's house, full of things made of boxes. A room outdoors may lie higher than the next one:
// its ground is then a block ('maa') with stairs up to it, and nobody's ground lies over somebody
// else's. maps.js lists the places. The colour at any point of any surface comes from patColor()
// alone: draw3d.js paints its textures with it, a finger picks a colour with it and the computer
// judges with it how well a hider matches, so the three can never disagree.
//
// Space: x to the right, z towards the viewer, y up, metres; yaw 0 looks along -z and grows to the
// left (as in three.js). A prop's front is +z when its `rot` (quarter turns, the same way) is 0.
const TAU = Math.PI * 2;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const wrap = a => { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a; };
function rng(seed) {
  let a = (seed >>> 0) || 1;
  return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
// Every map fills the same floor, so the rules, the ways and the messages know one size only.
const HX = 9, HZ = 6.5, WALL_H = 2.7, WALL_T = 0.1, DOOR_H = 2.15;

// ---- Patterns: a colour, or [type, colours..., size in metres]; `period` is where it repeats ----
const BOOKS = ['#c0392b', '#2c6fa6', '#e0a526', '#3f8f5b', '#7b4a9c', '#e6dccb', '#d9682e', '#35495e'];
const frac = v => v - Math.floor(v);
function patColor(p, u, v) {
  if (typeof p === 'string') return p;
  const [type, a, b, s] = p, i = Math.floor(u / s), j = Math.floor(v / s);
  switch (type) {
    case 'stripes': return i & 1 ? b : a;
    case 'checks': return i + j & 1 ? b : a;
    case 'tiles': return frac(u / s) < 0.07 || frac(v / s) < 0.07 ? b : a;
    case 'dots': return Math.hypot(frac(u / s + (j & 1) / 2) - 0.5, frac(v / s) - 0.5) < 0.25 ? b : a;
    case 'planks': return frac(v / s) < 0.05 || (frac(u / (s * 6) + (j & 1) / 2) < 0.012) ? b : (j & 1 ? p[4] : a);
    case 'bricks': return frac(v / s) < 0.1 || frac(u / (s * 2) + (j & 1) / 2) < 0.05 ? b : a;
    case 'half': return v < 1 ? (frac(u / s) < 0.07 || frac(v / s) < 0.07 ? p[4] : a) : v < 1.08 ? p[5] : b;   // tiles below, paint above
    case 'speckle': return [a, b, p[4]][(Math.imul((i & 7) * 8 + (j & 7) + 11, 0x9E3779B1) >>> 13) % 3];   // grass, hay, hedges, fruit
    case 'books': return BOOKS[(i * 7 + (i >> 2) * 3 & 63) % BOOKS.length];
  }
  return a;
}
const patPeriod = p => typeof p === 'string' ? [1, 1] : p[0] === 'planks' ? [p[3] * 6, p[3] * 2] : p[0] === 'bricks' ? [p[3] * 2, p[3] * 2] : p[0] === 'half' ? [p[3], WALL_H] : p[0] === 'books' ? [p[3] * 64, 1] : p[0] === 'speckle' ? [p[3] * 8, p[3] * 8] : [p[3] * 2, p[3] * 2];

// ---- The solids: every part as a box in the house's own axes ----
function addProp(out, kind, x, z, rot, up = 0) {
  const c = [1, 0, -1, 0][rot & 3], s = [0, 1, 0, -1][rot & 3];
  for (const [shape, px, y, pz, w, h, d, pat] of KINDS[kind].parts)
    out.push({ shape, x: x + px * c + pz * s, z: z - px * s + pz * c, y: up + y, w: rot & 1 ? d : w, h, d: rot & 1 ? w : d, top: up + y + h, pat, ox: x, oy: up, oz: z, rot: rot & 3, kind });
}
function addBox(out, x, y, z, w, h, d, pat, kind, up = 0) { out.push({ shape: 'box', x, y, z, w, h, d, top: y + h, pat, ox: 0, oy: up, oz: 0, rot: 0, kind }); }
// The height of the ground at a point: the highest block of ground there, 0 where there is none.
const LEVEL = 0.05;   // every height of the ground is a whole number of these
function groundY(soil, x, z) { let g = 0; for (const s of soil) if (s.top > g && Math.abs(x - s.x) < s.w / 2 && Math.abs(z - s.z) < s.d / 2) g = s.top; return g; }
// The ground under a w x d thing when it is even there, else null: nothing stands half over an edge or on stairs.
function evenGround(map, x, z, w, d) {
  const y = groundY(map.soil, x, z);
  return !map.soil.length || [[-1, -1], [1, -1], [-1, 1], [1, 1]].every(([a, b]) => groundY(map.soil, x + a * w / 2, z + b * d / 2) === y) ? y : null;
}
// Stairs over the floor x0..x1, z0..z1 from height y0 to y1, rising towards `up` (n, s, w or e): the last step is the ground above.
const RISE = 0.25;
function stairs(x0, z0, x1, z1, up, y0, y1, pat) {
  const n = Math.round((y1 - y0) / RISE) - 1, along = up === 'n' || up === 's' ? z1 - z0 : x1 - x0, t = along / n;
  return Array.from({ length: n }, (_, i) => {
    const a = (i + 0.5) * t, h = (i + 1) * RISE;
    return up === 'n' || up === 's' ? [(x0 + x1) / 2, y0, up === 'n' ? z1 - a : z0 + a, x1 - x0, h, t, pat, 'maa'] : [up === 'w' ? x1 - a : x0 + a, y0, (z0 + z1) / 2, t, h, z1 - z0, pat, 'maa'];
  });
}
// The floors and walls of a map; a fence or a hedge is lower than a wall.
function buildShell(rooms, doors) {
  const out = [];
  for (const r of rooms) {
    const [x0, z0, x1, z1] = r.at, mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, t = WALL_T;
    const up = r.y || 0;
    if (up) { addBox(out, mx, -0.1, mz, x1 - x0, up, z1 - z0, r.rock, 'maa'); addBox(out, mx, up - 0.1, mz, x1 - x0, 0.1, z1 - z0, r.floor, 'maa'); }
    else addBox(out, mx, -0.1, mz, x1 - x0, 0.1, z1 - z0, r.floor, 'floor');
    // Each side is its own thin wall, so the two rooms of one wall keep their own wallpaper.
    for (const [side, axis, at, a, b] of [['n', 'x', z0 + t / 2, x0, x1], ['s', 'x', z1 - t / 2, x0, x1], ['w', 'z', x0 + t / 2, z0, z1], ['e', 'z', x1 - t / 2, z0, z1]]) {
      if (r.sides && r.sides[side] === 0) continue;   // open, or the side of the higher ground beside it
      const [wall, top] = r.sides && r.sides[side] || [r.wall, r.h || WALL_H];
      const put = (p, q, y, h) => { if (q - p > 0.001) { if (axis === 'x') addBox(out, (p + q) / 2, up + y, at, q - p, h, t, wall, 'wall', up); else addBox(out, at, up + y, (p + q) / 2, t, h, q - p, wall, 'wall', up); } };
      let from = a;
      const gaps = doors.filter(d => d[2] === axis && Math.abs((axis === 'x' ? d[1] : d[0]) - at) < t && (axis === 'x' ? d[0] : d[1]) > a && (axis === 'x' ? d[0] : d[1]) < b)
        .map(d => [(axis === 'x' ? d[0] : d[1]) - d[3] / 2, (axis === 'x' ? d[0] : d[1]) + d[3] / 2]).sort((p, q) => p[0] - q[0]);
      for (const [p, q] of gaps) { put(from, p, 0, top); if (top > DOOR_H) put(p, q, DOOR_H, top - DOOR_H); from = q; }
      put(from, b, 0, top);
    }
  }
  return out;
}
const overlaps = (list, x, z, w, d, gap) => list.some(p => Math.abs(p[1] - x) < ((p[3] & 1 ? KINDS[p[0]].d : KINDS[p[0]].w) + w) / 2 + gap && Math.abs(p[2] - z) < ((p[3] & 1 ? KINDS[p[0]].w : KINDS[p[0]].d) + d) / 2 + gap);
const nearDoor = (map, x, z, r) => map.doors.some(d => Math.hypot(x - d[0], z - d[1]) < d[3] / 2 + r);
// The extra things of this round, from the seed: along the walls, so nobody knows the place by heart.
const EXTRAS = 14, START = [-0.9, 2.9];
function scatter(map, seed) {
  const r = rng(seed ^ 0x5ca7), out = [], all = map.furniture.filter(p => !KINDS[p[0]].flat), kinds = map.kinds.filter(k => KINDS[k].h < 1.7);
  for (let n = 0; n < 600 && out.length < EXTRAS; n++) {
    const kind = kinds[Math.floor(r() * kinds.length)], K = KINDS[kind], room = map.rooms[Math.floor(r() * map.rooms.length)].at, side = Math.floor(r() * 4), f = r();
    const off = WALL_T + 0.04 + K.d / 2, x0 = room[0], z0 = room[1], x1 = room[2], z1 = room[3];
    const [x, z] = [[x0 + (x1 - x0) * f, z0 + off], [x0 + off, z0 + (z1 - z0) * f], [x0 + (x1 - x0) * f, z1 - off], [x1 - off, z0 + (z1 - z0) * f]][side], w = side & 1 ? K.d : K.w, d = side & 1 ? K.w : K.d;
    if (x - w / 2 < x0 + WALL_T || x + w / 2 > x1 - WALL_T || z - d / 2 < z0 + WALL_T || z + d / 2 > z1 - WALL_T) continue;
    // Room to walk between things and past its front, and never in a doorway or where the round starts.
    const [ox, oz] = [[0, 1], [1, 0], [0, -1], [-1, 0]][side];
    if (overlaps(all, x + ox * (w / 2 + 0.33), z + oz * (d / 2 + 0.33), ox ? 0.66 : w, oz ? 0.66 : d, 0) || nearDoor(map, x, z, 0.75) || Math.hypot(x - START[0], z - START[1]) < 1.6 || overlaps(all, x, z, w, d, 0.12) || (all.length && !roomBeside(all, x, z, w, d))) continue;
    const y = evenGround(map, x, z, w, d);
    if (y === null) continue;
    const p = [kind, x, z, side, y]; out.push(p); all.push(p);
  }
  return out;
}
// A gap beside a thing is either too narrow to enter or wide enough to walk: never a trap.
const roomBeside = (list, x, z, w, d) => !overlaps(list, x, z, w, d, 0.62) || overlaps(list, x, z, w, d, 0.3);
function newHouse(map, seed) {
  // Extras that shut a corner off, or one of a room's two ways out, are scattered again.
  for (let n = 0; ; n++) {
    const props = map.furniture.concat(scatter(map, seed + n * 7919)), solids = map.shell.slice();
    for (const [kind, x, z, rot, y] of props) addProp(solids, kind, x, z, rot, y);
    if (n > 7 || allOpen(map, solids)) return { props, solids };
  }
}
// Whether one can walk everywhere from the start, also with any one doorway blocked; a nook of a few cells does not count.
const SHUT = 9;
function allOpen(map, solids) {
  const free = newGrid(solids, 0.27);
  return [null, ...map.doors].every(d => {
    const f = d ? free.map((v, i) => { const c = cellAt(i), x = c[0] - d[0], z = c[1] - d[1]; return v && (Math.abs(d[2] === 'x' ? z : x) > 0.35 || Math.abs(d[2] === 'x' ? x : z) > d[3] / 2) ? v : 0; }) : free, reach = flood(f, ...START);
    return f.reduce((n, v, i) => n + (v && reach[i] < 0 ? 1 : 0), 0) < SHUT;
  });
}

// ---- Rays ----
// Where the ray meets a round solid as it is drawn, a ball or an upright cylinder (#1047): [t, axis], or null.
// The axis is the one draw3d.js lays the pattern by there: 1 on top, else 0 or 2 by which way the side faces.
function meetRound(s, o, d) {
  const x = (o[0] - s.x) / s.w * 2, z = (o[2] - s.z) / s.d * 2, dx = d[0] / s.w * 2, dz = d[2] / s.d * 2, ball = s.shape === 'ball';
  const y = (o[1] - s.y) / s.h * 2 - 1, dy = d[1] / s.h * 2, side = v => Math.abs(v) > 0.5 ? 0 : 2;   // the solid is now 1 in radius, y from -1 to 1
  if (!ball && Math.abs(y) > 1 && y * dy < 0) { const t = (Math.sign(y) - y) / dy; if (Math.hypot(x + dx * t, z + dz * t) <= 1) return [t, 1]; }
  const a = dx * dx + dz * dz + (ball ? dy * dy : 0), b = x * dx + z * dz + (ball ? y * dy : 0), c = x * x + z * z + (ball ? y * y : 0) - 1, q = b * b - a * c;
  if (c <= 0 || a < 1e-12 || q < 0) return null;   // c <= 0: from inside it one sees out, as from inside a box
  const t = (-b - Math.sqrt(q)) / a, up = y + dy * t;
  return t < 0 || !ball && Math.abs(up) > 1 ? null : [t, ball && Math.abs(up) > 0.5 ? 1 : side(x + dx * t)];
}
// The first solid a ray from o along d (a unit vector) meets within len: { t metres, s, ax the hit side's axis }, or null.
function rayHouse(solids, o, d, len) {
  let best = len, hit = null, ax = 0;
  for (const s of solids) {
    let t0 = 0, t1 = best, a = -1;
    const lo = [s.x - s.w / 2, s.y, s.z - s.d / 2], hi = [s.x + s.w / 2, s.top, s.z + s.d / 2];
    let ok = true;
    for (let i = 0; i < 3 && ok; i++) {
      if (Math.abs(d[i]) < 1e-9) { ok = o[i] >= lo[i] && o[i] <= hi[i]; continue; }
      let p = (lo[i] - o[i]) / d[i], q = (hi[i] - o[i]) / d[i];
      if (p > q) { const x = p; p = q; q = x; }
      if (p > t0) { t0 = p; a = i; }
      if (q < t1) t1 = q;
      ok = t0 <= t1;
    }
    if (ok && s.shape !== 'box') { const m = meetRound(s, o, d); if (m && m[0] < best) { best = m[0]; hit = s; ax = m[1]; } }
    else if (ok && a >= 0 && t0 < best) { best = t0; hit = s; ax = a; }
  }
  return hit && { t: best, s: hit, ax };
}
// The colour of solid s at a point of its side `ax`, in the thing's own turned axes.
function colorAt(s, ax, p) {
  if (typeof s.pat === 'string') return s.pat;
  const c = [1, 0, -1, 0][s.rot], n = [0, 1, 0, -1][s.rot], dx = p[0] - s.ox, dz = p[2] - s.oz, x = dx * c - dz * n, z = dx * n + dz * c;
  if (ax === 1) return patColor(s.pat, x, z);
  return patColor(s.pat, (ax === 0) !== !!(s.rot & 1) ? z : x, p[1] - s.oy);
}
const at = (o, d, t) => [o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t];
const SKY = '#cfe8f7';
// What colour one sees from o along d.
function seenColor(solids, o, d) { const h = rayHouse(solids, o, d, 40); return h ? colorAt(h.s, h.ax, at(o, d, h.t)) : SKY; }
const rgbOf = c => { const n = parseInt(c.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
// How alike two colours look, 1 the same, 0 plainly different.
function alike(a, b) { const p = rgbOf(a), q = rgbOf(b), r = (p[0] + q[0]) / 2; return clamp(1 - Math.sqrt((2 + r / 256) * (p[0] - q[0]) ** 2 + 4 * (p[1] - q[1]) ** 2 + (3 - r / 256) * (p[2] - q[2]) ** 2) / 260, 0, 1); }

// ---- Ways through the house for the computer's players: a grid, searched breadth first ----
const CELL = 0.3, GW = Math.round(HX * 2 / CELL), GH = Math.round(HZ * 2 / CELL);
const cellOf = (x, z) => clamp(Math.floor((x + HX) / CELL), 0, GW - 1) + clamp(Math.floor((z + HZ) / CELL), 0, GH - 1) * GW;
const cellAt = i => [(i % GW + 0.5) * CELL - HX, (Math.floor(i / GW) + 0.5) * CELL - HZ];
// A cell one can stand in tells how high its ground is: 1 + the height in LEVELs. 0: something is in the way.
function newGrid(solids, r) {
  const free = new Uint8Array(GW * GH), soil = solids.filter(s => s.kind === 'maa');
  for (let i = 0; i < free.length; i++) { const [x, z] = cellAt(i); const g = groundY(soil, x, z); free[i] = solids.some(s => s.top > g + (s.kind === 'maa' ? STEP_UP : 0.1) && s.y < g + 1.5 && Math.abs(x - s.x) < s.w / 2 + r && Math.abs(z - s.z) < s.d / 2 + r) ? 0 : 1 + Math.round(g / LEVEL); }
  return free;
}
// From one cell to the next one walks at most a stair up or down.
const nextTo = (free, i, j) => free[j] && Math.abs(free[j] - free[i]) <= RISE / LEVEL + 0.01;
// How many steps each cell is from (x, z); -1 where one cannot walk. Follow it downhill to get there.
// A place against a wall has no cell of its own: its way ends in the nearest one, at the height y when given, not up on the wall.
function flood(free, x, z, y) {
  const dist = new Int16Array(GW * GH).fill(-1), q = [];
  const ok = i => free[i] && (y === undefined || Math.abs(free[i] - 1 - y / LEVEL) <= RISE / LEVEL + 0.01);
  let s = cellOf(x, z);
  if (!ok(s)) { let bd = Infinity; for (let i = 0; i < free.length; i++) if (ok(i)) { const c = cellAt(i), d = Math.hypot(c[0] - x, c[1] - z); if (d < bd) { bd = d; s = i; } } }
  dist[s] = 0; q.push(s);
  for (let h = 0; h < q.length; h++) {
    const i = q[h], c = i % GW;
    for (const [j, inside] of [[i - 1, c > 0], [i + 1, c < GW - 1], [i - GW, i >= GW], [i + GW, i < GW * (GH - 1)]]) if (inside && dist[j] < 0 && nextTo(free, i, j)) { dist[j] = dist[i] + 1; q.push(j); }
  }
  return dist;
}
