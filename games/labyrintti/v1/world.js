'use strict';
// Labyrintti v1: the rules as plain functions and numbers, no drawing. A maze is a grid of
// cells with hedge lines between them, stored as tiles: even tile numbers are hedge lines (HEDGE
// metres wide), odd ones are the paths (WAY metres wide). x grows right, z grows down on the map.
const HEDGE = 0.9, WAY = 2.5, PITCH = HEDGE + WAY, TALL = 2.5, EYE = 1.55;
const STEP = 1 / 60, RUN = 3.6, BODY = 0.42, TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const wrap = a => { a = (a + Math.PI) % TAU; return (a < 0 ? a + TAU : a) - Math.PI; };
const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
const tileOf = v => { const c = Math.floor(v / PITCH); return 2 * c + (v - c * PITCH >= HEDGE ? 1 : 0); };
const tileFrom = i => Math.floor(i / 2) * PITCH + (i % 2 ? HEDGE : 0);
const tileWide = i => i % 2 ? WAY : HEDGE;
const midOf = c => c * PITCH + HEDGE + WAY / 2;
function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// What a level has. New things come one at a time; from level 12 on only the mazes change.
function levelOf(n) {
  return {
    size: Math.min(13, n + 4),
    keys: n < 2 ? 1 : n < 7 ? 2 : 3,
    levers: n < 4 ? 0 : n < 9 ? 1 : 2,
    risers: n < 6 ? 0 : Math.min(4, n - 5),
    geese: n < 3 ? 0 : n < 10 ? 1 : 2,
    chase: Math.min(3.15, 2.6 + n * 0.05),
  };
}

// ---- Making a maze ----
// Steps from a cell to every other one (-1: no way), along open edges that pass() allows.
function spread(m, from, pass) {
  const d = new Int16Array(m.n * m.n).fill(-1), prev = new Int16Array(m.n * m.n).fill(-1), q = [from];
  d[from] = 0;
  for (let h = 0; h < q.length; h++) for (const [dx, dz] of DIRS) {
    const c = q[h], x = c % m.n + dx, z = Math.floor(c / m.n) + dz, k = z * m.n + x;
    if (x < 0 || z < 0 || x >= m.n || z >= m.n || d[k] >= 0) continue;
    const e = edge(m, c, k);
    if (m.wall[e] || (pass && !pass(e))) continue;
    d[k] = d[c] + 1; prev[k] = c; q.push(k);
  }
  return { d, prev };
}
const tile = (m, i, j) => j * m.w + i;
const edge = (m, a, b) => tile(m, a % m.n + b % m.n + 1, Math.floor(a / m.n) + Math.floor(b / m.n) + 1);
function wayTo(s, to) { const p = [to]; while (s.prev[p[0]] >= 0) p.unshift(s.prev[p[0]]); return p; }

function makeMaze(level, seed) {
  for (let i = 0; ; i++) { const m = tryMaze(level, (seed + i * 7919) >>> 0); if (m) return m; }
}
function tryMaze(level, seed) {
  const R = rng(seed), L = levelOf(level), n = L.size, w = 2 * n + 1, pick = a => a[Math.floor(R() * a.length)];
  const m = { n, w, level, seed, wall: new Uint8Array(w * w).fill(1), doors: [], keys: [], apples: [], geese: [], start: (n - 1) * n };
  const cells = [...Array(n * n).keys()];
  for (const c of cells) m.wall[tile(m, 2 * (c % n) + 1, 2 * Math.floor(c / n) + 1)] = 0;
  // One way between any two cells: a walk that turns at random and backs out of dead ends.
  const been = new Set([m.start]), stack = [m.start];
  while (stack.length) {
    const c = stack[stack.length - 1], next = DIRS.map(([dx, dz]) => [c % n + dx, Math.floor(c / n) + dz]).filter(([x, z]) => x >= 0 && z >= 0 && x < n && z < n && !been.has(z * n + x));
    if (!next.length) { stack.pop(); continue; }
    const [x, z] = pick(next), k = z * n + x;
    m.wall[edge(m, c, k)] = 0; been.add(k); stack.push(k);
  }
  const all = spread(m, m.start);
  m.exit = cells.reduce((a, c) => all.d[c] > all.d[a] ? c : a, m.start);
  // Doors cut the one way to the exit into stretches; door i is the only way from stretch i to i + 1.
  const way = wayTo(all, m.exit), count = L.keys + L.levers;
  if (way.length < (count + 1) * 3) return null;
  const kinds = [...Array(count).keys()].map(i => i < L.keys ? 'key' : 'lever');
  for (let i = count - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [kinds[i], kinds[j]] = [kinds[j], kinds[i]]; }
  let colour = 0;
  kinds.forEach((kind, i) => {
    const at = Math.round(way.length * (i + 1) / (count + 1)) - 1;
    m.doors.push({ kind, e: edge(m, way[at], way[at + 1]), a: way[at], b: way[at + 1], colour: kind === 'key' ? colour++ : 3 });
  });
  const shut = new Set(m.doors.map(d => d.e));
  m.zone = new Int8Array(n * n).fill(-1);
  for (let i = 0; i <= count; i++) { const s = spread(m, i ? m.doors[i - 1].b : m.start, e => !shut.has(e)); for (const c of cells) if (s.d[c] >= 0) m.zone[c] = i; }
  // A few rounds inside a stretch, so there is a way out from in front of the goose.
  for (let k = Math.round(n * n * 0.09); k > 0; k--) {
    const c = pick(cells), [dx, dz] = pick(DIRS), x = c % n + dx, z = Math.floor(c / n) + dz, o = z * n + x;
    if (x >= 0 && z >= 0 && x < n && z < n && m.zone[c] === m.zone[o]) m.wall[edge(m, c, o)] = 0;
  }
  const used = new Set([m.start, m.exit]), open = e => !shut.has(e);
  const free = (z, from, least) => { const s = spread(m, from, open); return cells.filter(c => m.zone[c] === z && !used.has(c) && s.d[c] >= least).sort((a, b) => s.d[b] - s.d[a]); };
  const busy = new Set();   // edges on the way from a lever to its door: nothing may block them
  for (let i = 0; i < count; i++) {
    const d = m.doors[i], from = i ? m.doors[i - 1].b : m.start;
    if (d.kind === 'key') {
      const f = free(i, from, 1); if (!f.length) return null;
      const c = f[Math.floor(R() * Math.min(3, f.length))]; used.add(c); m.keys.push({ c, door: i, colour: d.colour });
    } else {
      const s = spread(m, d.a, open), f = cells.filter(c => m.zone[c] === i && !used.has(c) && s.d[c] >= 2 && s.d[c] <= 7 && sideOf(m, c));
      if (!f.length) return null;
      const c = pick(f), p = wayTo(s, c), [dx, dz] = sideOf(m, c); used.add(c);
      for (let k = 1; k < p.length; k++) busy.add(edge(m, p[k - 1], p[k]));
      d.lever = { c, x: midOf(c % n) + dx * 0.85, z: midOf(Math.floor(c / n)) + dz * 0.85, dx, dz };
      d.time = Math.round((s.d[c] + 1) * PITCH / RUN * 1.6 + 4);
    }
  }
  m.keys.sort((a, b) => a.colour - b.colour);
  // Hedges that sink and rise by themselves, on the way to the exit.
  const spots = way.slice(1, -1).map((c, i) => edge(m, c, way[i])).filter(e => !shut.has(e) && !busy.has(e));
  for (let k = 0; k < L.risers && spots.length; k++) { const [e] = spots.splice(Math.floor(R() * spots.length), 1); m.doors.push({ kind: 'riser', e, colour: 4, phase: R() * 7 }); }
  // Three apples off the way, and the geese past the first door.
  const onWay = new Set(way), rest = cells.filter(c => !used.has(c)).sort((a, b) => onWay.has(a) - onWay.has(b) || a - b), off = rest.filter(c => !onWay.has(c));
  while (m.apples.length < 3) { const from = off.length ? off : rest; if (!from.length) return null; m.apples.push(from.splice(Math.floor(R() * from.length), 1)[0]); }
  for (let k = 0; k < L.geese; k++) {
    const z = count - k * 2 > 0 ? count - k * 2 : 1, f = cells.filter(c => m.zone[c] === z && all.d[c] >= 6 && c !== m.exit);
    if (f.length < 4) return null;
    m.geese.push(pick(f));
  }
  for (const d of m.doors) { d.i = d.e % w; d.j = Math.floor(d.e / w); d.x = tileFrom(d.i) + tileWide(d.i) / 2; d.z = tileFrom(d.j) + tileWide(d.j) / 2; }
  m.doorAt = new Map(m.doors.map((d, i) => [d.e, i]));
  return m;
}
// A side of a cell that has a hedge, for a lever to stand against.
function sideOf(m, c) { return DIRS.find(([dx, dz]) => m.wall[tile(m, 2 * (c % m.n) + 1 + dx, 2 * Math.floor(c / m.n) + 1 + dz)]); }

// ---- A round ----
function newGame(level, seed) {
  const m = makeMaze(level, seed), n = m.n, first = DIRS.find(([dx, dz]) => { const x = dx, z = n - 1 + dz; return x >= 0 && z >= 0 && x < n && z < n && !m.wall[edge(m, m.start, z * n + x)]; });
  const g = {
    level, seed, m, x: midOf(0), z: midOf(n - 1), vx: 0, vz: 0, yaw: Math.atan2(-first[0], -first[1]), pitch: 0, t: 0, stun: 0, nabs: 0, won: false, fx: [],
    keys: m.keys.map(() => 0), held: [],                       // 0 lies there, 1 carried, 2 used; held: in the order picked
    doors: m.doors.map(d => ({ open: 0, on: d.kind === 'riser', left: 0, done: false, armed: true })),
    apples: m.apples.map(() => false), seen: new Uint8Array(n * n),
    geese: m.geese.map(c => gooseAt(m, c)),
  };
  look(g);
  return g;
}
const gooseAt = (m, c) => ({ x: midOf(c % m.n), z: midOf(Math.floor(c / m.n)), a: 0, mode: 'walk', t: 0, to: -1, goal: -1, home: m.zone[c] });
const cellOf = (m, x, z) => clamp(Math.floor((z - HEDGE / 2) / PITCH), 0, m.n - 1) * m.n + clamp(Math.floor((x - HEDGE / 2) / PITCH), 0, m.n - 1);
const LOW = 0.9;   // a door sunk this far can be walked over
function solid(g, e) {
  if (g.m.wall[e]) return true;
  const d = g.m.doorAt.get(e);
  return d !== undefined && g.doors[d].open < LOW;
}
function solidAt(g, x, z) {
  const i = tileOf(x), j = tileOf(z);
  return i < 0 || j < 0 || i >= g.m.w || j >= g.m.w || solid(g, tile(g.m, i, j));
}
// Can one go straight from a to b? Two lines, a goose's width apart.
function clear(g, ax, az, bx, bz) {
  const l = Math.hypot(bx - ax, bz - az); if (l < 0.01) return true;
  const ux = (bx - ax) / l, uz = (bz - az) / l;
  for (let s = 0; s <= l; s += 0.15) for (const o of [-0.3, 0.3]) if (solidAt(g, ax + ux * s - uz * o, az + uz * s + ux * o)) return false;
  return true;
}
// Pushes a round body out of the hedges and doors it touches.
function pushOut(g, o, r) {
  for (let k = 0; k < 2; k++) for (let j = tileOf(o.z - r); j <= tileOf(o.z + r); j++) for (let i = tileOf(o.x - r); i <= tileOf(o.x + r); i++) {
    if (i >= 0 && j >= 0 && i < g.m.w && j < g.m.w && !solid(g, tile(g.m, i, j))) continue;
    const x0 = tileFrom(i), z0 = tileFrom(j), dx = o.x - clamp(o.x, x0, x0 + tileWide(i)), dz = o.z - clamp(o.z, z0, z0 + tileWide(j)), d = Math.hypot(dx, dz);
    if (d > 0 && d < r) { o.x += dx / d * (r - d); o.z += dz / d * (r - d); }
  }
}
const inDoor = (d, o, r) => { const x0 = tileFrom(d.i), z0 = tileFrom(d.j); return Math.hypot(o.x - clamp(o.x, x0, x0 + tileWide(d.i)), o.z - clamp(o.z, z0, z0 + tileWide(d.j))) < r; };
// The map fills in with what one sees: the own cell and straight on until something is in the way.
function look(g) {
  const m = g.m, c = cellOf(m, g.x, g.z); g.seen[c] = 1;
  for (const [dx, dz] of DIRS) for (let k = 1, x = c % m.n, z = Math.floor(c / m.n); k <= 4; k++) {
    if (solid(g, tile(m, 2 * x + 1 + dx, 2 * z + 1 + dz))) break;
    x += dx; z += dz; g.seen[z * m.n + x] = 1;
  }
}

// One step of the round: mx, mz the way one walks (at most 1 long).
function step(g, mx, mz) {
  if (g.won) return;
  const m = g.m, k = g.stun > 0 ? 0.35 : 1, ease = 1 - Math.exp(-12 * STEP);
  g.t += STEP; g.stun = Math.max(0, g.stun - STEP);
  g.vx += (mx * RUN * k - g.vx) * ease; g.vz += (mz * RUN * k - g.vz) * ease;
  const ox = g.x, oz = g.z;
  g.x += g.vx * STEP; g.z += g.vz * STEP; pushOut(g, g, BODY);
  g.vx = (g.x - ox) / STEP; g.vz = (g.z - oz) / STEP;
  const c = cellOf(m, g.x, g.z); look(g);
  m.keys.forEach((q, i) => { if (!g.keys[i] && near(g, q.c, 0.95)) { g.keys[i] = 1; g.held.push(i); g.fx.push(['key', i]); } });
  m.apples.forEach((q, i) => { if (!g.apples[i] && near(g, q, 0.95)) { g.apples[i] = true; g.fx.push(['apple', i]); } });
  m.doors.forEach((d, i) => stepDoor(g, d, g.doors[i], c));
  for (const o of g.geese) stepGoose(g, o);
  if (near(g, m.exit, 1.1)) { g.won = true; g.vx = g.vz = 0; g.fx.push(['won']); }
}
const near = (g, c, r) => Math.hypot(g.x - midOf(c % g.m.n), g.z - midOf(Math.floor(c / g.m.n))) < r;
function stepDoor(g, d, s, c) {
  const at = c === d.a || c === d.b, close = Math.hypot(g.x - d.x, g.z - d.z);
  if (d.kind === 'key' && !s.on && at && close < 2.3) {
    const k = g.m.keys.findIndex(q => q.colour === d.colour);
    if (g.keys[k] === 1) { s.on = true; g.keys[k] = 2; g.held = g.held.filter(q => q !== k); g.fx.push(['open', d]); }
    else if (s.armed) { s.armed = false; g.fx.push(['locked', d]); }
  }
  if (d.kind === 'key' && close > 4) s.armed = true;
  if (d.kind === 'lever' && !s.done) {
    const r = Math.hypot(g.x - d.lever.x, g.z - d.lever.z);
    if (r < 1.15 && s.armed) { s.armed = false; s.on = true; s.left = d.time; g.fx.push(['lever', d]); }
    if (r > 1.6) s.armed = true;
    if (c === d.b) s.done = true;   // walked through: it stays open
    else if (s.on && (s.left -= STEP) <= 0) { s.on = false; s.left = 0; g.fx.push(['shut', d]); }
  }
  if (d.kind === 'riser') s.on = (g.t + d.phase) % 7 < 4.2;
  const want = s.on ? 1 : 0;
  if (want > s.open) s.open = Math.min(1, s.open + STEP / 0.8);
  // It rises only when nobody stands on it.
  else if (want < s.open) s.open = inDoor(d, g, BODY + 0.05) || g.geese.some(o => inDoor(d, o, 0.4)) ? 1 : Math.max(0, s.open - STEP / 0.8);
}

// ---- The goose: walks about, honks when it sees the player, runs, nabs the latest key, calms down ----
const SIGHT = 12, NAB = 0.85;
function sees(g, o) {
  const dx = g.x - o.x, dz = g.z - o.z, d = Math.hypot(dx, dz);
  if (d > SIGHT || (d > 3.5 && Math.abs(wrap(Math.atan2(-dx, -dz) - o.a)) > 1.1)) return false;
  return clear(g, o.x, o.z, g.x, g.z);
}
function walkTo(o, x, z, v) {
  const dx = x - o.x, dz = z - o.z, d = Math.hypot(dx, dz), s = v * STEP;
  if (d > 0.02) o.a = wrap(o.a + clamp(wrap(Math.atan2(-dx, -dz) - o.a), -7 * STEP, 7 * STEP));
  if (d <= s) { o.x = x; o.z = z; return true; }
  o.x += dx / d * s; o.z += dz / d * s; return false;
}
function stepGoose(g, o) {
  const m = g.m, L = levelOf(g.level), saw = o.mode !== 'calm' && sees(g, o), here = cellOf(m, g.x, g.z);
  o.t = Math.max(0, o.t - STEP);
  if (o.mode === 'walk' && saw) { o.mode = 'alert'; o.t = 0.9; g.fx.push(['honk', o]); }
  if (o.mode === 'alert') { o.a = wrap(o.a + clamp(wrap(Math.atan2(o.x - g.x, o.z - g.z) - o.a), -5 * STEP, 5 * STEP)); if (o.t > 0) return; o.mode = 'chase'; o.t = 3; o.goal = here; }
  if (o.mode === 'calm' && o.t <= 0) o.mode = 'walk';
  if (o.mode === 'chase') {
    if (saw) { o.t = 3; o.goal = here; }
    else if (o.t <= 0) { o.mode = 'walk'; o.goal = -1; g.fx.push(['lost', o]); }
  }
  const v = o.mode === 'chase' ? L.chase : 1.5;
  if (o.mode === 'chase' && Math.hypot(g.x - o.x, g.z - o.z) < NAB) {
    const k = g.held.pop(); if (k !== undefined) g.keys[k] = 0;
    g.stun = 1; g.nabs++; o.mode = 'calm'; o.t = 15; o.goal = -1; o.to = -1; g.fx.push(['nab', k]);
    return;
  }
  if (o.mode === 'chase' && saw) { o.to = -1; walkTo(o, g.x, g.z, v); return; }
  const c = cellOf(m, o.x, o.z);
  if (o.to < 0) {
    if (o.goal < 0 || o.goal === c) {
      if (o.mode === 'chase') { o.to = c; } else {
        const s = spread(m, c, e => !solid(g, e)), f = [...s.d.keys()].filter(q => s.d[q] > 0), h = f.filter(q => m.zone[q] === o.home), from = h.length ? h : f;
        if (!from.length) return;
        o.goal = from[Math.floor(Math.random() * from.length)];
      }
    }
    if (o.to < 0) {
      const s = spread(m, c, e => !solid(g, e));
      if (s.d[o.goal] < 0) { o.goal = -1; o.to = c; } else o.to = wayTo(s, o.goal)[1];
    }
  }
  // First to the middle of its own cell when it left it, then on; a door that shut turns it back.
  if (o.to !== c && solid(g, edge(m, c, o.to))) o.to = c;
  const tx = midOf(o.to % m.n), tz = midOf(Math.floor(o.to / m.n));
  const along = Math.abs(tx - o.x) < 0.05 || Math.abs(tz - o.z) < 0.05;
  if (!along) { walkTo(o, midOf(c % m.n), midOf(Math.floor(c / m.n)), v); return; }
  if (walkTo(o, tx, tz, v)) o.to = -1;
}

// ---- The save: the maze comes back from its seed. A change to makeMaze needs a new save key ----
function packGame(g) {
  const r = v => Math.round(v * 100) / 100;
  return { level: g.level, seed: g.seed, at: [g.x, g.z, g.yaw, g.pitch, g.t].map(r), keys: g.keys, held: g.held, apples: g.apples, seen: g.seen.join(''), nabs: g.nabs,
    doors: g.doors.map(d => [r(d.open), d.on, r(d.left), d.done]), geese: g.geese.map(o => [r(o.x), r(o.z), o.mode === 'calm' ? r(o.t) : 0]) };
}
function unpackGame(p) {
  try {
    if (!p || !(p.level >= 1) || p.at.some(v => typeof v !== 'number' || !isFinite(v))) return null;
    const g = newGame(p.level, p.seed);
    if (p.seen.length !== g.seen.length || p.keys.length !== g.keys.length || p.doors.length !== g.doors.length || p.geese.length !== g.geese.length) return null;
    [g.x, g.z, g.yaw, g.pitch, g.t] = p.at; g.keys = p.keys.slice(); g.held = p.held.slice(); g.apples = p.apples.slice(); g.nabs = p.nabs || 0;
    g.seen = Uint8Array.from(p.seen, Number);
    p.doors.forEach(([open, on, left, done], i) => Object.assign(g.doors[i], { open, on, left, done, armed: false }));
    p.geese.forEach(([x, z, calm], i) => Object.assign(g.geese[i], { x, z }, calm ? { mode: 'calm', t: calm } : {}));
    return g;
  } catch (e) { return null; }
}
