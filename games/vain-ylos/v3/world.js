'use strict';
// Vain ylös v2 (#701, #704): the rules in plain numbers, with no drawing. One long fixed route of floating
// Finnish odds and ends (tavarat.js) goes round and round upwards. Nothing hurts and nothing sends
// one back: a player who misses falls until something is under. Six wide resting places, one under
// each stretch, catch most of the falls.
//
// Space: x to the right, z towards the viewer, y up, metres. The player's yaw 0 looks along -z and
// grows to the left; a thing's `a` turns its own +z, the way the route goes, like rotation.y.
// Time: `t`, seconds of play; the things that move are a function of it alone.
const TAU = Math.PI * 2;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const wrap = a => { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a; };
const STEP = 1 / 60;
const RUN = 6, ACC = 45, AIR_ACC = 20, GRAV = 20, JUMP_V = 8.2, FALL_V = 42;   // a jump about 1.7 m high
const BODY_R = 0.32, BODY_H = 1.75, STEP_UP = 0.46, TOE = 0.14;                // TOE: how far past an edge one still stands
const CLIMB = 1.15, CLIMB_REACH = 0.28, CLIMB_T = 0.75;
const CALM_T = 1;             // this long after a pull-up one sets off gently and does not run over an edge
const COYOTE = 0.13, BUFFER = 0.15, BOUNCE_V = 12.5;
const FALL_M = 6, STUN = 0.8;       // a drop this long counts as a fall, and one sits a moment after it
const WORLD_R = 115, REST_R = 16;
function rng(seed) {
  let a = (seed >>> 0) || 1;
  return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

// ---- The route ----
// Each stretch names its things in order. `gap` and `rise` are the range of the empty space between
// two things and of how much higher the next one is; [kind, options] sets them for one thing:
// g gap, r rise, m movement [side, up, along, seconds a round].
const STRETCHES = [
  { name: 'Mökkipiha', top: '#6cbf5b', side: '#7a5236', gap: [0.9, 1.5], rise: [0.6, 1.1], list: ['halot', 'saavi', 'laituri', 'penkki', 'vene', 'karryt', 'grilli', 'makkara', 'saavi', 'huussi', 'halot', 'laituri', 'trampoliini', ['saavi', { r: 3 }], 'vene', 'penkki', 'grilli', 'halot', 'huussi', 'makkara', 'karryt', 'laituri'] },
  { name: 'Maatila', top: '#e0bd55', side: '#8a6a3c', gap: [1.2, 1.9], rise: [0.8, 1.3], list: ['heina', 'tonkka', 'karry', 'paali', 'traktori', 'aita', 'kurpitsa', 'lehma', 'heina', 'lato', 'tonkka', 'aita', 'paali', 'paali', ['karry', { m: [1.5, 0, 0, 7] }], 'lehma', 'kurpitsa', 'aita', 'traktori', 'heina', 'tonkka', 'karry'] },
  { name: 'Metsäjärvi', top: '#3f9b6b', side: '#5d4a3a', gap: [1.4, 2.2], rise: [0.9, 1.5], list: ['kanto', 'tukki', 'mustikka', 'kivi', 'sieni', ['hirvi', { r: 3 }], 'kapy', 'tukki', 'tukit', ['kanootti', { m: [0, 0, 1.2, 8] }], 'kanto', 'mustikka', 'sieni', ['kivi', { r: 3.2 }], 'tukki', 'kapy', 'kanto', 'hirvi', 'tukit', ['kanootti', { m: [1.8, 0, 0, 7] }], 'mustikka', 'kivi'] },
  { name: 'Kaupunki', top: '#7c8494', side: '#4a4e5a', gap: [1.6, 2.4], rise: [1, 1.7], list: ['roskis', 'merkki', 'bussi', 'koppi', 'suojatie', 'merkki', 'paku', 'kioski', ['ratikka', { m: [0, 0, 1.5, 9] }], 'koppi', 'merkki', 'roskis', ['suojatie', { m: [0, 1.4, 0, 6] }], 'koppi', 'merkki', 'merkki', 'bussi', 'kioski', 'paku'] },
  { name: 'Kahvipöytä', top: '#dccaa8', side: '#b98a55', gap: [1.8, 2.6], rise: [1.1, 1.8], list: ['sokeri', 'kuppi', 'lusikka', 'pulla', 'maito', 'juusto', 'sokeri', 'leipa', ['piirakka', { m: [2, 0, 0, 6.5] }], 'kuppi', 'sokeri', 'suklaa', 'lusikka', 'maito', 'pulla', ['leipa', { m: [0, 1.5, 0, 6] }], 'sokeri', 'juusto', 'kuppi', 'lusikka', 'sokeri', 'piirakka'] },
  { name: 'Avaruus', top: '#c3cfe8', side: '#a3b1d3', gap: [2, 2.8], rise: [1.2, 1.9], list: ['reki', 'jakkara', 'tahti', 'pilvi', ['kiuas', { r: 3.3 }], 'kauha', 'tahti', ['satelliitti', { m: [1.8, 0, 0, 8] }], 'jakkara', 'tahti', 'reki', ['tahti', { m: [0, 1.4, 0, 5] }], 'pilvi', ['kauha', { r: 3.3 }], 'kiuas', 'tahti', ['tahti', { m: [2, 0, 0, 6] }], 'satelliitti', 'jakkara', 'kiuas', 'tahti', 'kauha'] },
];
const GOAL = { name: 'Taivassauna', top: '#d9dce6', side: '#a9afc0' };
// The walk over a thing, in its own space: the first point is where one comes on, the last where one leaves.
function walkOf(kind) {
  const k = KINDS[kind];
  if (k.walk) return k.walk;
  const p = k.parts.find(q => q.solid), h = p.solid === 'round' ? p.s[2] : p.s[2] / 2;
  return [[p.p[0], p.p[1] + p.s[1] / 2, p.p[2] - h], [p.p[0], p.p[1] + p.s[1] / 2, p.p[2] + h]];
}
const spin = (a, x, z) => [x * Math.cos(a) + z * Math.sin(a), -x * Math.sin(a) + z * Math.cos(a)];
function solidsOf(parts) { return parts.filter(p => p.solid).map(p => ({ x: p.p[0], z: p.p[2], bot: p.p[1] - p.s[1] / 2, top: p.p[1] + p.s[1] / 2, r: p.solid === 'round' ? p.s[0] : 0, w: p.s[0] / 2, d: p.s[2] / 2 })); }
const restParts = (s, r) => [{ g: 'disc', c: s.top, p: [0, -0.6, 0], s: [r, 1.2, r], solid: 'round' }];

const WORLD = (() => {
  const things = [], rests = [], R = 8.8;
  const add = (kind, x, y, z, a, o) => {
    const parts = o && o.parts || KINDS[kind].parts, sol = solidsOf(parts), m = o && o.m;
    const reach = Math.max(...sol.map(s => Math.hypot(s.x, s.z) + (s.r || Math.hypot(s.w, s.d)))) + (m ? Math.max(m[0], m[2]) : 0);
    const up = m ? m[1] : 0, t = Object.assign({ id: things.length, kind, x, y, z, bx: x, by: y, bz: z, a, sol, reach, cos: Math.cos(a), sin: Math.sin(a), bounce: !!(KINDS[kind] && KINDS[kind].bounce), lo: y + Math.min(...sol.map(s => s.bot)) - up, hi: y + Math.max(...sol.map(s => s.top)) + up, step: -1 }, o);
    things.push(t); return t;
  };
  let cx = 0, cz = 0, y = 0, n = 0;
  rests.push({ x: 0, y: 0, z: 0, r: WORLD_R, name: STRETCHES[0].name, s: STRETCHES[0] });
  for (const [i, st] of STRETCHES.entries()) {
    st.from = n; st.y = y;
    const way = i % 2 ? -1 : 1, goal = i === STRETCHES.length - 1, r = goal ? 9 : REST_R, y0 = y;
    // One go round the middle from the angle b; put: really add the things. Says where the next resting place is.
    const lay = (b, put) => {
      const rand = rng(701 + i), pick = q => q[0] + (q[1] - q[0]) * rand();
      let px = cx + Math.sin(b) * R * 0.8, pz = cz + Math.cos(b) * R * 0.8; y = y0;
      // Round the middle, pulled back to the circle; the last two things leave it outwards.
      const course = out => {
        const rx = px - cx, rz = pz - cz, l = Math.hypot(rx, rz) || 1, ux = rx / l, uz = rz / l, k = out ? 1.3 : clamp((R - l) * 0.28, -0.8, 0.8);
        return Math.atan2(way * uz + ux * k, -way * ux + uz * k);
      };
      st.list.forEach((item, j) => {
        const [kind, o] = Array.isArray(item) ? item : [item, {}], out = j >= st.list.length - 2;
        const g = o.g || pick(st.gap), rise = o.r || pick(st.rise), h = course(out), walk = walkOf(kind);
        px += Math.sin(h) * g; pz += Math.cos(h) * g; y += rise;
        const a = course(out), e = walk[0], l = walk[walk.length - 1], [ex, ez] = spin(a, e[0], e[2]), [lx, lz] = spin(a, l[0], l[2]);
        const x = px - ex, z = pz - ez, by = y - e[1];
        if (put) add(kind, x, by, z, a, { step: n++, m: o.m });
        px = x + lx; pz = z + lz; y = by + l[1];
      });
      const h = course(true), g = st.gap[0] + r;
      y += st.rise[0];
      return [px + Math.sin(h) * g, pz + Math.cos(h) * g, h];
    };
    // A stretch looks the same from every angle, so turn it to send the next resting place where it
    // is wanted: the middles go round a triangle and the tower stays over the yard.
    const [tx, tz] = lay(0, false), [nx, nz, h] = lay(i * TAU / 3 + 0.5 - Math.atan2(tx - cx, tz - cz), true), next = goal ? GOAL : STRETCHES[i + 1];
    cx = nx; cz = nz;
    add('lepo', cx, y, cz, h, { parts: restParts(next, r), step: n++, rest: i + 1, r });
    rests.push({ x: cx, y, z: cz, r, name: next.name, s: next });
  }
  const route = things.slice();
  // What only stands about: the yard, and a few things and a flag on each resting place.
  add('mokki', 0, 0, 0, 0.5); add('sauna', -16, 0, 9, 1.9); add('lippu', 3, 0, 5, 0.4);
  for (let i = 0; i < 46; i++) { const b = i * 2.4, r = 24 + (i * 37 % 60); add('kuusi', Math.sin(b) * r, 0, Math.cos(b) * r, i); }
  const some = [null, ['heina', 'kurpitsa', 'paali'], ['kuusi', 'kuusi', 'kanto'], ['roskis', 'penkki', 'penkki'], ['pulla', 'sokeri', 'sokeri'], ['jakkara', 'kiuas', 'saavi']];
  rests.forEach((q, i) => { if (!i) return; if (some[i]) { add('lippu', q.x, q.y, q.z, i); some[i].forEach((k, j) => { const b = j * 2.1 + i; add(k, q.x + Math.sin(b) * 3, q.y, q.z + Math.cos(b) * 3, b); }); } else add('sauna', q.x, q.y, q.z, Math.atan2(route[route.length - 2].x - q.x, route[route.length - 2].z - q.z)); });
  return { things, route, rests, top: rests[rests.length - 1].y };
})();
const TOP = WORLD.top;
// Where a thing is at time t. One without movement stays.
function placeThing(o, t) {
  if (!o.m) return;
  const [s, u, l, T] = o.m, k = Math.sin((t / T + o.id * 0.37) * TAU);
  o.x = o.bx + (o.cos * s + o.sin * l) * k; o.y = o.by + u * k; o.z = o.bz + (-o.sin * s + o.cos * l) * k;
}

// Where on a thing one lands: the arrow stands over it, and the mark on the screen's edge points to it.
function aimOf(o) {
  const w = o.rest ? [[0, 0, -o.r + 1.5]] : walkOf(o.kind), a = w[0], b = w[1] || a, [x, z] = spin(o.a, (a[0] + b[0]) / 2, (a[2] + b[2]) / 2);
  return [o.x + x, o.y + a[1], o.z + z];
}

// ---- The climb ----
// One starts on the grass, looking at the first thing.
function newGame() {
  const f = WORLD.route[0];
  return { t: 0, x: f.x - f.sin * 7, y: 0, z: f.z - f.cos * 7, vx: 0, vy: 0, vz: 0, yaw: wrap(f.a + Math.PI), pitch: -0.12, ground: true, on: -1, air: 0, want: 0, held: false, from: 0, stun: 0, best: 0, step: -1, falls: 0, worst: 0, won: 0,   // won: the time at the top
    climbT: 0, calm: 0, cdx: 0, cdy: 0, cdz: 0, lost: 0, fx: [] };
}
// The point of a solid nearest (x, z), in the thing's own space, and how far it is.
function nearest(o, s, x, z) {
  const dx = x - o.x, dz = z - o.z, lx = dx * o.cos - dz * o.sin - s.x, lz = dx * o.sin + dz * o.cos - s.z;
  let qx, qz;
  if (s.r) { const d = Math.hypot(lx, lz), k = d > s.r ? s.r / d : 1; qx = lx * k; qz = lz * k; } else { qx = clamp(lx, -s.w, s.w); qz = clamp(lz, -s.d, s.d); }
  const ox = qx - lx, oz = qz - lz, [wx, wz] = spin(o.a, ox, oz);
  return { d: Math.hypot(ox, oz), wx, wz, lx, lz };   // wx, wz: from (x, z) to that point
}
const near = [];
function gather(x, y, z) {
  near.length = 0;
  for (const o of WORLD.things) if (o.lo < y + 5 && o.hi > y - 3 && Math.hypot(o.x - x, o.z - z) < o.reach + 2) near.push(o);
}
const blocked = (x, y, z, r) => near.some(o => o.sol.some(s => o.y + s.top > y + 0.02 && o.y + s.bot < y + BODY_H && nearest(o, s, x, z).d < r));
// The ledge grab: in the air, no longer rising fast, a side touched and steered at (or flown into),
// its top at most CLIMB above the feet and free to stand on.
function climb(g, ix, iz) {
  if (g.vy > 3) return false;
  let best = null;
  for (const o of near) for (const s of o.sol) {
    const top = o.y + s.top, rise = top - g.y;
    if (rise <= 0 || rise > CLIMB || (best && top <= best.top)) continue;
    const q = nearest(o, s, g.x, g.z);
    if (q.d > BODY_R + CLIMB_REACH || q.d < 1e-6) continue;
    if ((ix * q.wx + iz * q.wz) / q.d < 0.2 && (g.vx * q.wx + g.vz * q.wz) / q.d < 1) continue;
    const k = 1 + 0.22 / q.d, x = g.x + q.wx * k, z = g.z + q.wz * k;
    if (!blocked(x, top, z, 0.12)) best = { top, o, x, z };
  }
  if (!best) return false;
  g.cdx = g.x - best.x; g.cdy = g.y - best.top; g.cdz = g.z - best.z; g.climbT = CLIMB_T; g.calm = CALM_T;
  g.x = best.x; g.y = best.top; g.z = best.z; g.vx = g.vz = 0;
  land(g, best.o, 0); g.fx.push('climb');
  return true;
}
function land(g, o, speed) {
  const drop = g.from - g.y;
  g.vy = 0;
  if (o && o.bounce && speed > 1) { g.vy = BOUNCE_V; g.ground = false; g.on = -1; g.air = 1; g.fx.push('bounce'); }
  else { if (!g.ground) g.fx.push('land'); g.ground = true; g.air = 0; g.on = o ? o.id : -1; }
  if (drop > FALL_M) { g.falls++; g.lost = drop; g.worst = Math.max(g.worst, drop); g.stun = g.ground ? STUN : 0; g.fx.push('fall'); }
  g.from = g.y;
  if (o && o.step >= 0) g.step = o.step; else if (!o) g.step = -1;
  g.best = Math.max(g.best, g.y);
  if (o && o.rest === STRETCHES.length && !g.won) { g.won = g.t; g.fx.push('won'); }
}
// One step. (ix, iz): the way to run, length at most 1. `jump`: the button is down.
function movePlatform(g, time) {
  const t0 = g.t; g.t = time;
  const on = g.on >= 0 ? WORLD.things[g.on] : null;
  if (on && on.m) { placeThing(on, t0); const x = on.x, y = on.y, z = on.z; placeThing(on, g.t); g.x += on.x - x; g.y += on.y - y; g.z += on.z - z; }
}
function step(g, ix, iz, jump, dt) {
  movePlatform(g, g.t + dt);
  gather(g.x, g.y, g.z);
  for (const o of near) placeThing(o, g.t);
  if (g.stun > 0) { g.stun = Math.max(0, g.stun - dt); ix = iz = 0; jump = false; }
  // Pulling oneself up takes its time; then the legs start gently, whatever the thumb still says.
  if (g.climbT > 0) { g.climbT = Math.max(0, g.climbT - dt); ix = iz = 0; } else g.calm = Math.max(0, g.calm - dt);
  const run = RUN * (1 - 0.65 * g.calm / CALM_T);
  // Running: quick to answer on the ground, a little slower in the air.
  const acc = (g.ground ? ACC : AIR_ACC) * dt, ax = ix * run - g.vx, az = iz * run - g.vz, al = Math.hypot(ax, az), k = al > acc ? acc / al : 1;
  g.vx += ax * k; g.vz += az * k;
  // A press a little before landing, or a little after the edge, still jumps. Letting go early cuts it.
  g.want = jump && !g.held ? BUFFER : Math.max(0, g.want - dt);
  if (!g.ground) g.air += dt;
  if (g.want > 0 && g.air <= COYOTE && !g.climbT) { const b = g.on >= 0 && WORLD.things[g.on].bounce; g.vy = b ? BOUNCE_V : JUMP_V; g.calm = 0; g.ground = false; g.on = -1; g.air = 1; g.want = 0; g.cut = !b; g.fx.push(b ? 'bounce' : 'jump'); }   // a bouncy thing throws a jumper too
  if (g.cut && !jump && g.vy > 0) { g.vy *= 0.55; g.cut = false; }
  if (g.vy <= 0) g.cut = false;
  g.held = jump;
  // Sideways, then out of anything that stands in the way.
  const x0 = g.x, z0 = g.z; g.x += g.vx * dt; g.z += g.vz * dt;
  if (g.calm > 0 && g.ground && g.y > 0 && !near.some(o => o.sol.some(s => Math.abs(o.y + s.top - g.y) <= STEP_UP && nearest(o, s, g.x, g.z).d < TOE))) { g.x = x0; g.z = z0; g.vx = g.vz = 0; }
  for (let turn = 0; turn < 2; turn++) for (const o of near) for (const s of o.sol) {
    if (o.y + s.top <= g.y + (g.ground ? STEP_UP : 0.1) || o.y + s.bot >= g.y + BODY_H) continue;
    const q = nearest(o, s, g.x, g.z);
    if (q.d >= BODY_R) continue;
    let nx, nz, out;
    if (q.d > 1e-6) { nx = -q.wx / q.d; nz = -q.wz / q.d; out = BODY_R - q.d; }
    else if (s.r) { const l = Math.hypot(q.lx, q.lz) || 1; [nx, nz] = spin(o.a, q.lx / l, q.lz / l); out = s.r - l + BODY_R; }
    else { const ex = s.w - Math.abs(q.lx), ez = s.d - Math.abs(q.lz); [nx, nz] = ex < ez ? spin(o.a, Math.sign(q.lx) || 1, 0) : spin(o.a, 0, Math.sign(q.lz) || 1); out = Math.min(ex, ez) + BODY_R; }
    g.x += nx * out; g.z += nz * out;
    const v = g.vx * nx + g.vz * nz; if (v < 0) { g.vx -= v * nx; g.vz -= v * nz; }
  }
  const far = Math.hypot(g.x, g.z); if (far > WORLD_R) { g.x *= WORLD_R / far; g.z *= WORLD_R / far; }
  // Up and down: the highest top the feet pass or can step onto holds them.
  if (!g.ground) g.vy = Math.max(-FALL_V, g.vy - GRAV * dt);
  const y0 = g.y; g.y += g.vy * dt;
  let best = null, top = -Infinity;
  if (g.vy <= 0) for (const o of near) for (const s of o.sol) {
    const h = o.y + s.top;
    if (h > top && h <= y0 + (g.ground ? STEP_UP : 0.1) && h >= g.y - (g.ground ? STEP_UP : 0) && nearest(o, s, g.x, g.z).d < TOE) { best = o; top = h; }
  } else for (const o of near) for (const s of o.sol) {
    const b = o.y + s.bot;
    if (b >= y0 + BODY_H - 0.05 && b < g.y + BODY_H && nearest(o, s, g.x, g.z).d < BODY_R * 0.7) { g.y = b - BODY_H; g.vy = 0; }
  }
  if (!best && g.vy <= 0 && g.y <= 0) top = 0;
  if (top > -Infinity) { const v = -g.vy; g.y = top; land(g, best, v); }
  else {
    if (g.ground) { g.ground = false; g.on = -1; g.air = 0; g.from = y0; }
    if (g.vy > 0 || g.y > g.from) g.from = Math.max(g.from, g.y);
    climb(g, ix, iz);
  }
}
// The highest thing under a spot: where the round shadow goes.
function floorUnder(g) {
  let top = 0;
  for (const o of WORLD.things) if (o.lo < g.y + 0.1 && Math.hypot(o.x - g.x, o.z - g.z) < o.reach + 0.2) for (const s of o.sol) { const h = o.y + s.top; if (h > top && h <= g.y + 0.1 && nearest(o, s, g.x, g.z).d < TOE) top = h; }
  return top;
}
// How far the camera can be behind the point p along the unit vector d before something is in the way.
function openWay(p, d, far) {
  for (let r = 0.5; r < far; r += 0.25) {
    const x = p[0] + d[0] * r, y = p[1] + d[1] * r, z = p[2] + d[2] * r;
    if (y < 0.25 || near.some(o => o.sol.some(s => y > o.y + s.bot - 0.25 && y < o.y + s.top + 0.25 && nearest(o, s, x, z).d < 0.25))) return Math.max(0.6, r - 0.25);
  }
  return far;
}
// ---- What is saved ---- the whole climb, a fall in the air too, so leaving never undoes a fall.
const KEEP = ['t', 'x', 'y', 'z', 'vx', 'vy', 'vz', 'yaw', 'pitch', 'from', 'best', 'step', 'falls', 'worst', 'won'];
const packGame = g => Object.fromEntries(KEEP.map(k => [k, Math.round(g[k] * 1000) / 1000]));
function unpackGame(s) {
  if (!s || typeof s !== 'object' || KEEP.some(k => typeof s[k] !== 'number' || !isFinite(s[k]))) return null;
  if (s.y < 0 || s.y > TOP + 20 || s.t < 0) return null;
  const g = Object.assign(newGame(), { ground: false, air: 1 });
  for (const k of KEEP) g[k] = s[k];
  g.step = clamp(Math.round(g.step), -1, WORLD.route.length - 1);
  g.told = g.won > 0;   // the end was shown already
  return g;
}
