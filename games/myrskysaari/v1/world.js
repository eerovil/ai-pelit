'use strict';
// Myrskysaari v1 (#696): the rules in plain numbers, with no drawing. A small island, one toy
// blaster that fires by itself when the sight is on an opponent, and a storm that closes in; the
// last player standing wins.
//
// Space: x to the right, z towards the viewer, y up, metres; yaw 0 looks along -z and grows to the
// left (as in three.js), pitch grows up. Time: `rt`, seconds, negative during the countdown. The
// storm is a function of `rt` and the seed alone, so every phone in a room has the same one.
//
// A paint ball is flown by every phone, but only the phone that moves its shooter flies it for
// `real`: that one says what it hit (net.js tells the host). Only hurt() takes health.
const TAU = Math.PI * 2;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const wrap = a => { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a; };
const STEP = 1 / 60, COUNT = 3;
const ISLE_R = 32;                         // where the beach ends and nobody goes further
const RUN = 5.6, ACC = 38, AIR_ACC = 14, GRAV = 20, JUMP_V = 7.4;   // a jump about 1.35 m high
const BODY_R = 0.4, BODY_H = 1.8, STEP_UP = 0.35;
const HP = 100, DMG = 8, MAG = 14, FIRE_DT = 0.17, RELOAD = 1.5;
const BALL_V = 45, BALL_LIFE = 1, RANGE = 32, HIT_R = 0.5;
const COLORS = ['#ffd23f', '#ff5a5f', '#3fa7ff', '#4fd46b', '#c77dff', '#ff9f43', '#2ee6d6', '#ff7ac8'];
const CPU_NAMES = ['Pate', 'Sohvi', 'Ukko', 'Helmi', 'Roope', 'Tyyne', 'Vili'];
function rng(seed) {
  let a = (seed >>> 0) || 1;
  return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

// ---- The island: every solid is a box standing on the ground (h its top) ----
const MAP = (() => {
  const out = [], add = (kind, x, z, w, d, h) => out.push({ kind, x, z, w, d, h });
  // The middle: two containers and the crates that lead up onto them.
  add('container', -2.6, 0, 2.6, 7, 2.4); add('container', 4, -2.2, 6, 2.6, 2.4);
  add('crate', -4.7, 2.4, 1.2, 1.2, 1.2); add('crate', 4.6, -0.2, 1.2, 1.2, 1.2); add('crate', 1.6, 4.4, 1.2, 1.2, 1.2);
  // Two ruined huts with no roof: walls with two doorways each.
  for (const s of [-1, 1]) {
    const x = 14 * s, z = -11 * s;
    add('wall', x, z - 3, 7, 0.4, 2.7); add('wall', x - 2.3, z + 3, 2.4, 0.4, 2.7); add('wall', x + 2.3, z + 3, 2.4, 0.4, 2.7);
    add('wall', x - 3.3, z, 0.4, 5.6, 2.7); add('wall', x + 3.3, z + 1.6, 0.4, 2.4, 2.7); add('wall', x + 3.3, z - 2.2, 0.4, 1.2, 2.7);
    add('crate', x - 1.8, z - 1.6, 1.2, 1.2, 1.2);
  }
  // Low walls to take cover behind: a head still shows over them.
  for (const [x, z, w, d] of [[-13, 3, 4, 0.5], [13, -1, 4, 0.5], [0, 13, 5, 0.5], [0, -13, 5, 0.5], [-9, -9, 0.5, 4], [9, 9, 0.5, 4], [-20, -4, 0.5, 4], [20, 4, 0.5, 4]]) add('low', x, z, w, d, 1.15);
  for (const [x, z, s] of [[-7, 18, 2.6], [8, -19, 2.4], [22, 12, 2.2], [-23, -12, 2.4], [-10, -19, 1.8], [17, 17, 1.8]]) add('rock', x, z, s, s, s * 0.7);
  for (const [x, z] of [[-6, 8], [7, -8], [-18, -2], [18, 0], [4, 20], [-4, -21], [-24, 4], [25, -3], [10, 14], [-11, -14], [-15, 19], [20, -18], [2, 27], [-2, -28], [27, 8], [-28, -5]]) add('tree', x, z, 0.6, 0.6, 5);
  return out;
})();
// Where a segment first meets a solid or the ground: its share 0..1, or Infinity.
function rayHit(ax, ay, az, bx, by, bz) {
  const dx = bx - ax, dy = by - ay, dz = bz - az;
  let best = by < 0 && ay >= 0 ? ay / (ay - by) : Infinity;
  const lx = Math.min(ax, bx), hx = Math.max(ax, bx), lz = Math.min(az, bz), hz = Math.max(az, bz);
  for (const s of MAP) {
    const x0 = s.x - s.w / 2, x1 = s.x + s.w / 2, z0 = s.z - s.d / 2, z1 = s.z + s.d / 2;
    if (hx < x0 || lx > x1 || hz < z0 || lz > z1) continue;
    let t0 = 0, t1 = 1, a, b;
    if (Math.abs(dx) > 1e-9) { a = (x0 - ax) / dx; b = (x1 - ax) / dx; t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b)); }
    if (Math.abs(dz) > 1e-9) { a = (z0 - az) / dz; b = (z1 - az) / dz; t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b)); }
    if (Math.abs(dy) > 1e-9) { a = -ay / dy; b = (s.h - ay) / dy; t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b)); } else if (ay > s.h) continue;
    if (t0 <= t1 && t0 < best) best = t0;
  }
  return best;
}
const clear = (a, b) => rayHit(a[0], a[1], a[2], b[0], b[1], b[2]) === Infinity;

// ---- The storm: four times it waits, then closes to the next circle inside the last ----
const STORM = [{ hold: 14, shrink: 15, r: 20, dmg: 4 }, { hold: 10, shrink: 13, r: 10, dmg: 6 }, { hold: 9, shrink: 11, r: 4.5, dmg: 9 }, { hold: 8, shrink: 12, r: 0, dmg: 14 }];
const STORM_R0 = ISLE_R + 4;
function stormCircles(seed) {
  const r = rng(seed ^ 0x5707), out = [{ x: 0, z: 0, r: STORM_R0 }];
  for (const p of STORM) {
    const c = out[out.length - 1], a = r() * TAU, d = Math.sqrt(r()) * Math.min(c.r - p.r, ISLE_R - 4 - p.r) * 0.8;
    const x = c.x + Math.cos(a) * d, z = c.z + Math.sin(a) * d;
    out.push({ x, z, r: p.r });
  }
  return out;
}
// At the end the whole island is storm (r -1), so a round always ends.
// { x, z, r } now, `next` circle, `closing`, `left` s of this wait or closing, `dmg` a second outside.
function stormAt(w, rt) {
  let t = Math.max(0, rt);
  for (let i = 0; i < STORM.length; i++) {
    const p = STORM[i], a = w.circles[i], b = w.circles[i + 1];
    if (t < p.hold) return { x: a.x, z: a.z, r: a.r, next: b, closing: false, left: p.hold - t, dmg: p.dmg };
    t -= p.hold;
    if (t < p.shrink) { const f = t / p.shrink; return { x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f, r: a.r + (b.r - a.r) * f, next: b, closing: true, left: p.shrink - t, dmg: p.dmg }; }
    t -= p.shrink;
  }
  const e = w.circles[STORM.length];
  return { x: e.x, z: e.z, r: -1, next: e, closing: true, left: 0, dmg: STORM[STORM.length - 1].dmg };
}

// ---- A round ----
function newWorld(players, seed) {
  const w = { seed, rt: -COUNT, ph: 'count', winner: null, circles: stormCircles(seed), balls: [], fx: [], feed: [] };
  const turn = Math.floor(rng(seed ^ 0x51)() * 8), n = players.length;
  w.ps = players.map((p, i) => {
    // Round the beach, evenly, looking at the middle.
    const a = (Math.floor(i * 8 / Math.max(1, n)) + turn) % 8 / 8 * TAU + TAU / 16, x = Math.sin(a) * 26, z = Math.cos(a) * 26;
    return { id: p.id, name: p.name, col: p.col, kind: p.kind, o: p.o || '', x, y: 0, z, vx: 0, vy: 0, vz: 0, yaw: a, pitch: -0.05, dx: x, dy: 0, dz: z, dyaw: a, dpitch: 0,
      ix: 0, iz: 0, jump: false, ground: true, jumps: 0, hp: HP, ko: 0, out: false, outRt: -1, place: 0, by: '',
      mag: MAG, fireT: 0, reload: 0, idle: 0, shots: 0, dir: [0, 0, -1], own: 0, stamp: 0 };
  });
  return w;
}
const alive = w => w.ps.filter(k => !k.out);
const byId = (w, id) => w.ps.find(k => k.id === id);
const fwd = (yaw, pitch) => [-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];

function move(k, dt) {
  const acc = (k.ground ? ACC : AIR_ACC) * dt, tx = k.ix * RUN, tz = k.iz * RUN, ex = tx - k.vx, ez = tz - k.vz, e = Math.hypot(ex, ez);
  if (e <= acc) { k.vx = tx; k.vz = tz; } else { k.vx += ex / e * acc; k.vz += ez / e * acc; }
  if (k.jump && k.ground) { k.vy = JUMP_V; k.ground = false; k.jumps++; }
  k.vy -= GRAV * dt;
  k.x += k.vx * dt; k.z += k.vz * dt;
  // Out of the sides of what is too tall to step on (twice: a corner between two boxes).
  for (let n = 0; n < 2; n++) for (const s of MAP) {
    if (k.y >= s.h - STEP_UP) continue;
    const nx = clamp(k.x, s.x - s.w / 2, s.x + s.w / 2), nz = clamp(k.z, s.z - s.d / 2, s.z + s.d / 2), dx = k.x - nx, dz = k.z - nz, d = Math.hypot(dx, dz);
    if (d >= BODY_R) continue;
    if (d > 1e-6) { k.x = nx + dx / d * BODY_R; k.z = nz + dz / d * BODY_R; continue; }
    // The middle is inside: out through the nearest side.
    const gx = s.w / 2 + BODY_R - Math.abs(k.x - s.x), gz = s.d / 2 + BODY_R - Math.abs(k.z - s.z);
    if (gx < gz) k.x += (k.x < s.x ? -gx : gx); else k.z += (k.z < s.z ? -gz : gz);
  }
  const r = Math.hypot(k.x, k.z);
  if (r > ISLE_R) { k.x *= ISLE_R / r; k.z *= ISLE_R / r; }
  let floor = 0;
  for (const s of MAP) if (k.y >= s.h - STEP_UP && Math.abs(k.x - s.x) < s.w / 2 + 0.2 && Math.abs(k.z - s.z) < s.d / 2 + 0.2) floor = Math.max(floor, s.h);
  k.y += k.vy * dt;
  if (k.y <= floor || (k.ground && k.vy <= 0 && k.y < floor + STEP_UP)) { k.y = floor; k.vy = 0; k.ground = true; } else k.ground = false;
  k.dx = k.x; k.dy = k.y; k.dz = k.z; k.dyaw = k.yaw; k.dpitch = k.pitch;
}

// ---- The blaster ----
function muzzle(k) {
  const f = fwd(k.dyaw, 0), y = k.dy + 1.25, a = [k.dx, y, k.dz];
  const m = [k.dx + f[0] * 0.6 - f[2] * 0.3, y, k.dz + f[2] * 0.6 + f[0] * 0.3];
  return clear(a, m) ? m : a;   // never through a wall it leans on
}
// What of `o` a ball from `from` could reach: its chest, or its head over a low wall; or null.
function openSpot(from, o) {
  for (const h of [1.0, 1.55]) { const p = [o.dx, o.dy + h, o.dz]; if (clear(from, p)) return p; }
  return null;
}
// The opponent a sight at `eye` looking along `f` is on, in range and in plain view, or null.
function inSight(w, k, eye, f, wide) {
  let best = null, bp = Infinity;
  const m = muzzle(k);
  for (const o of w.ps) {
    if (o === k || o.out || Math.hypot(o.dx - k.dx, o.dz - k.dz) > RANGE) continue;
    let perp = Infinity;
    for (const h of [0.4, 0.95, 1.5]) {
      const v = [o.dx - eye[0], o.dy + h - eye[1], o.dz - eye[2]], al = v[0] * f[0] + v[1] * f[1] + v[2] * f[2];
      if (al > 0) perp = Math.min(perp, Math.hypot(v[0] - f[0] * al, v[1] - f[1] * al, v[2] - f[2] * al) - al * 0.014);
    }
    if (perp < (wide || 0.55) && perp < bp && openSpot(m, o) && openSpot(eye, o)) { best = o; bp = perp; }
  }
  return best;
}
// One step of a blaster: fires at `o` when it can. Returns the ball, or null.
function blaster(w, k, o, spread, dt, rnd) {
  k.fireT = Math.max(0, k.fireT - dt);
  if (k.reload > 0) { k.reload -= dt; if (k.reload <= 0) { k.reload = 0; k.mag = MAG; } return null; }
  if (!o) { k.idle += dt; if (k.idle > 1.2 && k.mag < MAG) k.reload = RELOAD; return null; }
  k.idle = 0;
  if (k.fireT > 0 || w.ph !== 'play' || k.out) return null;
  const m = muzzle(k), p = openSpot(m, o);
  if (!p) return null;
  // Aimed at where a steady runner will be when the ball gets there: turning dodges it.
  const t = Math.hypot(p[0] - m[0], p[1] - m[1], p[2] - m[2]) / BALL_V, R = rnd || Math.random;
  const d = [p[0] + o.vx * t - m[0], p[1] - m[1], p[2] + o.vz * t - m[2]], n = Math.hypot(d[0], d[1], d[2]) || 1;
  for (let i = 0; i < 3; i++) d[i] = d[i] / n + (R() + R() - 1) * spread;
  k.fireT = FIRE_DT; k.shots++; k.dir = d;
  if (--k.mag <= 0) k.reload = RELOAD;
  return newBall(w, k, true);
}
function newBall(w, k, real) {
  const m = muzzle(k), b = { by: k.id, col: k.col, x: m[0], y: m[1], z: m[2], d: k.dir, t: 0, real };
  w.balls.push(b);
  return b;
}
// Flies the balls one step; onHit(ball, player) for a real one. A wall in front stops it first.
function stepBalls(w, dt, onHit) {
  w.balls = w.balls.filter(b => {
    b.t += dt;
    const ax = b.x, ay = b.y, az = b.z, bx = ax + b.d[0] * BALL_V * dt, by = ay + b.d[1] * BALL_V * dt, bz = az + b.d[2] * BALL_V * dt;
    let t = rayHit(ax, ay, az, bx, by, bz), who = null;
    const ux = bx - ax, uz = bz - az, L = ux * ux + uz * uz || 1e-9;
    for (const o of w.ps) {
      if (o.out || o.id === b.by) continue;
      const s = clamp(((o.dx - ax) * ux + (o.dz - az) * uz) / L, 0, 1), y = ay + (by - ay) * s;
      if (s < t && Math.hypot(ax + ux * s - o.dx, az + uz * s - o.dz) < HIT_R && y > o.dy - 0.05 && y < o.dy + BODY_H + 0.1) { t = s; who = o; }
    }
    if (t <= 1) {
      w.fx.push({ x: ax + ux * t, y: Math.max(0.03, ay + (by - ay) * t), z: az + uz * t, col: b.col, who: who ? who.id : '' });
      if (who && b.real) onHit(b, who);
      return false;
    }
    b.x = bx; b.y = by; b.z = bz;
    return b.t < BALL_LIFE;
  });
}

// ---- Health: alone the phone, in a room only the host, one at a time and in order ----
// The round is over the moment one is left, so whatever comes after in the same step takes nothing.
// A shooter who is already out takes nothing either: a ball in the air, or a late word from a phone.
function hurt(w, k, amount, by) {
  if (w.ph !== 'play' || k.out || (by && by.out)) return false;
  k.hp = Math.max(0, k.hp - amount); k.by = by ? by.id : '';
  if (k.hp > 0) return true;
  knockOut(w, k, w.rt, alive(w).length);
  if (by) by.ko++;
  w.feed.push({ rt: w.rt, by: by ? by.name : '', who: k.name });
  const left = alive(w);
  if (left.length === 1) { left[0].place = 1; w.winner = left[0].id; w.ph = 'over'; }
  return true;
}
function knockOut(w, k, rt, place) {
  k.out = true; k.outRt = rt; k.hp = 0; k.place = place;
  w.balls = w.balls.filter(b => b.by !== k.id);
}
function stormHurt(w, dt, times) {
  const s = stormAt(w, w.rt);
  // The weakest first, so of two that would go in one step the one with more left wins.
  const outside = w.ps.filter(k => !k.out && Math.hypot(k.x - s.x, k.z - s.z) > s.r).sort((a, b) => a.hp - b.hp || a.ko - b.ko);
  for (const k of outside) hurt(w, k, s.dmg * dt * (times || 1), null);
}
// The clock, then the players this phone moves.
function stepWorld(w, dt, run) {
  if (w.ph === 'over') return;
  w.rt += dt;
  if (w.ph === 'count' && w.rt >= 0) w.ph = 'play';
  if (w.ph !== 'play') return;
  for (const k of run) if (!k.out) move(k, dt);
}
const standings = w => w.ps.slice().sort((a, b) => (a.place || 99) - (b.place || 99));

// ---- The camera: over the right shoulder, pulled in by what is behind ----
function camOf(k, yaw, pitch) {
  const f = fwd(yaw, pitch), head = [k.dx, k.dy + 1.6, k.dz], rx = Math.cos(yaw), rz = -Math.sin(yaw);
  const go = (a, d, len, pad) => { const b = [a[0] + d[0] * len, a[1] + d[1] * len, a[2] + d[2] * len], t = rayHit(a[0], a[1], a[2], b[0], b[1], b[2]), l = t <= 1 ? Math.max(0, len * t - pad) : len; return [a[0] + d[0] * l, a[1] + d[1] * l, a[2] + d[2] * l]; };
  const piv = go(head, [rx, 0, rz], 0.6, 0.35), eye = go(piv, [-f[0], -f[1], -f[2]], 4.6, 0.35);
  return { eye, f, piv };
}
