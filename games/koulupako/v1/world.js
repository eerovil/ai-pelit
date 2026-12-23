'use strict';
// Koulupako v1: the rules in plain numbers, with no drawing. The player's yaw 0 looks along -z and
// grows to the left. Running, jumping and climbing an edge come from Vain ylös v2.
const TAU = Math.PI * 2;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const wrap = a => { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a; };
const STEP = 1 / 60;
const RUN = 6, ACC = 45, AIR_ACC = 20, GRAV = 20, JUMP_V = 8.2;     // a jump about 1.7 m high, 4.9 m long
const BODY_R = 0.32, BODY_H = 1.75, STEP_UP = 0.46, TOE = 0.14;     // TOE: how far past an edge one still stands
const CLIMB = 1.15, CLIMB_REACH = 0.28, CLIMB_T = 0.6, COYOTE = 0.13, BUFFER = 0.15;
const CAUGHT_T = 1.9;                                                // from being caught to the next try
const GUARD = { walk: 2.2, run: 4.9, pipe: 7.5, chase: 5.3, reach: 0.95, see: 8.5, cone: 0.62, notice: 0.35, lose: 2.5 };
const SINK = { wait: 0.5, down: 0.95, up: 1.6 };
let P = null;   // the place being played, from buildPlace()

function newGame(seed) {
  return enter({ seed: seed || 1 + Math.floor(Math.random() * 1e6), t: 0, caught: 0, max: 0, whole: true, won: 0 }, 0);
}
// To the start of a place. What was opened or found there is forgotten; the time runs on.
function enter(g, n) {
  P = buildPlace(n, g.seed);
  const [x, y, z] = P.start;
  Object.assign(g, { place: n, max: Math.max(g.max, n), x, y, z, vx: 0, vy: 0, vz: 0, yaw: 0, pitch: -0.15, ground: true, on: null, air: 0, want: 0, held: false, used: false,
    climbT: 0, cdx: 0, cdy: 0, cdz: 0, lt: 0, dead: null, key: false, opened: {}, near: null, fork: -1, gate: null, fx: g.fx || [] });
  const w = P.guard;
  g.guard = !w ? null : w.chase ? { x: 0, y: 0, z: 9, a: Math.PI, mode: 'chase', wait: 1.1, v: 0 }
    : { x: w.way[w.at][0], y: 0, z: w.way[w.at][1], a: 0, mode: 'walk', at: w.at, seen: 0, lost: 0, path: [], think: 0, v: 0 };
  return g;
}
function caught(g, why) {
  if (g.dead) return;
  g.dead = { why, t: CAUGHT_T }; g.caught++; g.vx = g.vz = 0; g.fx.push(why === 'vartija' ? 'caught' : why === 'laava' ? 'burn' : 'pit');
}

// ---- Boxes ----
// The point of a solid nearest (x, z): how far it is and which way.
function nearest(s, x, z) {
  const lx = x - s.x, lz = z - s.z;
  let qx, qz;
  if (s.r) { const d = Math.hypot(lx, lz), k = d > s.r ? s.r / d : 1; qx = lx * k; qz = lz * k; } else { qx = clamp(lx, -s.w, s.w); qz = clamp(lz, -s.d, s.d); }
  return { d: Math.hypot(qx - lx, qz - lz), wx: qx - lx, wz: qz - lz, lx, lz };
}
let near = [];
function gather(x, z) { near = P.solids.filter(s => !s.gone && Math.abs(s.x - x) < s.w + 7 && Math.abs(s.z - z) < s.d + 7); }
const blocked = (x, y, z, r) => near.some(s => s.y1 > y + 0.02 && s.y0 < y + BODY_H && nearest(s, x, z).d < r);
// Pushes a body out of what stands in its way. Bodies step over what is lower than `over`.
function pushOut(b, r, over) {
  for (let turn = 0; turn < 2; turn++) for (const s of near) {
    if (s.y1 <= b.y + over || s.y0 >= b.y + BODY_H) continue;
    const q = nearest(s, b.x, b.z);
    if (q.d >= r) continue;
    let nx, nz, out;
    if (q.d > 1e-6) { nx = -q.wx / q.d; nz = -q.wz / q.d; out = r - q.d; }
    else if (s.r) { const l = Math.hypot(q.lx, q.lz) || 1; nx = q.lx / l; nz = q.lz / l; out = s.r - l + r; }
    else { const ex = s.w - Math.abs(q.lx), ez = s.d - Math.abs(q.lz); nx = ex < ez ? Math.sign(q.lx) || 1 : 0; nz = ex < ez ? 0 : Math.sign(q.lz) || 1; out = Math.min(ex, ez) + r; }
    b.x += nx * out; b.z += nz * out;
    const v = b.vx * nx + b.vz * nz; if (v < 0) { b.vx -= v * nx; b.vz -= v * nz; }
  }
}
// What moves by itself: the raft follows the clock, a sinking stone goes down under the player.
function moveSolids(g, dt) {
  for (const s of P.solids) {
    if (!s.m && !s.sink) continue;
    const x = s.x, y = s.y1, z = s.z;
    if (s.m) { const k = Math.sin(g.lt / s.m[3] * TAU); s.x = s.bx + s.m[0] * k; s.z = s.bz + s.m[2] * k; }
    else {
      if (g.on === s) { s.stood = (s.stood || 0) + dt; if (s.stood > SINK.wait) s.y1 -= SINK.down * dt; }
      else { s.stood = 0; s.y1 = Math.min(s.b1, s.y1 + SINK.up * dt); }
      s.y1 = Math.max(-0.5, s.y1); s.y0 = s.y1 - (s.b1 - s.b0);
    }
    if (g.on === s) { g.x += s.x - x; g.y += s.y1 - y; g.z += s.z - z; }
  }
}
// The ledge grab: falling past an edge one steers at, its top at most CLIMB above the feet.
function climb(g, ix, iz) {
  if (g.vy > 3) return false;
  let best = null;
  for (const s of near) {
    const rise = s.y1 - g.y;
    if (!s.grab || rise <= 0 || rise > CLIMB || (best && s.y1 <= best.s.y1)) continue;
    const q = nearest(s, g.x, g.z);
    if (q.d > BODY_R + CLIMB_REACH || q.d < 1e-6) continue;
    if ((ix * q.wx + iz * q.wz) / q.d < 0.2 && (g.vx * q.wx + g.vz * q.wz) / q.d < 1) continue;
    const k = 1 + 0.22 / q.d, x = g.x + q.wx * k, z = g.z + q.wz * k;
    if (!blocked(x, s.y1, z, 0.12)) best = { s, x, z };
  }
  if (!best) return false;
  g.cdx = g.x - best.x; g.cdy = g.y - best.s.y1; g.cdz = g.z - best.z; g.climbT = CLIMB_T;
  g.x = best.x; g.y = best.s.y1; g.z = best.z; g.vx = g.vy = g.vz = 0; g.ground = true; g.air = 0; g.on = best.s;
  g.fx.push('climb');
  return true;
}

// ---- One step ---- (ix, iz): the way to run, at most 1 long. jump, act: the buttons are down.
function step(g, ix, iz, jump, act, dt) {
  if (g.won) return;
  g.t += dt; g.lt += dt;
  if (g.dead) { if ((g.dead.t -= dt) <= 0) enter(g, g.place); return; }
  moveSolids(g, dt); gather(g.x, g.z);
  if (g.climbT > 0) { g.climbT = Math.max(0, g.climbT - dt); ix = iz = 0; }
  const acc = (g.ground ? ACC : AIR_ACC) * dt, ax = ix * RUN - g.vx, az = iz * RUN - g.vz, al = Math.hypot(ax, az), k = al > acc ? acc / al : 1;
  g.vx += ax * k; g.vz += az * k;
  // A press a little before landing, or a little after the edge, still jumps. Letting go early cuts it.
  g.want = jump && !g.held ? BUFFER : Math.max(0, g.want - dt);
  if (!g.ground) g.air += dt;
  if (g.want > 0 && g.air <= COYOTE && !g.climbT) { g.vy = JUMP_V; g.ground = false; g.on = null; g.air = 1; g.want = 0; g.cut = true; g.fx.push('jump'); }
  if (g.cut && !jump && g.vy > 0) { g.vy *= 0.55; g.cut = false; }
  if (g.vy <= 0) g.cut = false;
  g.held = jump;
  g.x += g.vx * dt; g.z += g.vz * dt;
  pushOut(g, BODY_R, g.ground ? STEP_UP : 0.1);
  if (!g.ground) g.vy = Math.max(-30, g.vy - GRAV * dt);
  const y0 = g.y; g.y += g.vy * dt;
  let best = null, top = -Infinity;
  for (const s of near) {
    if (g.vy <= 0) { if (s.y1 > top && s.y1 <= y0 + (g.ground ? STEP_UP : 0.1) && s.y1 >= g.y - (g.ground ? STEP_UP : 0) && nearest(s, g.x, g.z).d < TOE) { best = s; top = s.y1; } }
    else if (s.y0 >= y0 + BODY_H - 0.05 && s.y0 < g.y + BODY_H && nearest(s, g.x, g.z).d < BODY_R * 0.7) { g.y = s.y0 - BODY_H; g.vy = 0; }
  }
  if (best) { g.y = top; g.vy = 0; if (!g.ground) g.fx.push('land'); g.ground = true; g.air = 0; g.on = best; }
  else { if (g.ground) { g.ground = false; g.on = null; g.air = 0; } climb(g, ix, iz); }
  if (g.y < P.kill) return caught(g, P.lava ? 'laava' : 'kuoppa');
  g.near = nearUse(g);
  if (act && !g.used && g.near) { const n = g.place; useIt(g, g.near); if (g.place !== n) { g.used = true; return; } }
  g.used = act;
  // The way on comes first: a player through the door is no longer caught.
  if (rulesOf[g.place](g, dt)) return;
  if (g.guard && !g.dead) moveGuard(g, dt);
}
function nextPlace(g) { g.fx.push('next'); enter(g, g.place + 1); return true; }

// ---- Doors, cabinets and the hatch ----
function nearUse(g) {
  let best = null, bd = 9;
  for (const u of P.uses) {
    if (g.opened[u.id] || (u.needs && !g.opened[u.needs]) || Math.abs(u.y - g.y) > 1) continue;
    const d = Math.hypot(u.x - g.x, u.z - g.z);
    if (d < u.r && d < bd) { best = u; bd = d; }
  }
  return best;
}
const say = (g, big, small) => g.fx.push({ big, small: small || '' });
function openDoor(g, id) { g.opened[id] = g.lt; const s = P.solids.find(q => q.id === id); if (s) s.gone = true; g.fx.push('door'); }
function useIt(g, u) {
  if (u.id === 'ulko') { g.fx.push('locked'); return say(g, 'Lukossa!', 'Koulu loppuu vasta kolmelta.'); }
  if (u.id === 'luukku') return nextPlace(g);
  if (u.id.startsWith('koppi')) {
    const i = +u.id.slice(5);
    if (i === P.taken) { g.fx.push('locked'); return say(g, 'Varattu!', '"Hei, täällä on joku!"'); }
    openDoor(g, u.id);
    return i === P.hatch ? say(g, 'Mikä tuo luukku on?') : say(g, 'Tavallinen vessa', 'Paperikin on loppu.');
  }
  if (u.id.startsWith('kaappi')) {
    const i = +u.id.slice(6);
    g.opened[u.id] = g.lt; g.fx.push('door');
    if (i === P.key) { g.key = true; g.fx.push('key'); return say(g, 'Avain löytyi!', 'Nyt punaiselle ovelle.'); }
    return say(g, 'Ei avainta', JUNK[i % JUNK.length]);
  }
  if (u.id === 'ovi') { if (!g.key) { g.fx.push('locked'); return say(g, 'Lukossa!', 'Avain on jossain kaapissa.'); } openDoor(g, 'ovi'); }
}

// ---- What each place asks ---- true when the player went on to the next one.
const rulesOf = [
  () => false,
  function pipes(g) {
    const f = P.forks.find(q => g.z < q.z0 && g.z > q.z0 - FORK.step) || P.forks[0];
    if (f.j !== g.fork) { g.fork = f.j; g.fx.push({ clue: f.clue.t }); }
    const deep = f.zw - g.z;
    if (deep < FORK.curtain + 0.6) return false;
    const k = f.x.findIndex(x => Math.abs(x - g.x) < 1.6);
    if (k === f.right) return f.j === 3 && deep > FORK.curtain + 3 ? nextPlace(g) : false;
    // The wrong one: a grate drops behind and the guard comes from the dark end.
    if (!g.gate) {
      const x = f.x[k], z = f.zw - FORK.curtain;
      g.gate = { x, z, w: 1.6, d: 0.08, y0: 0, y1: 3.4, r: 0, see: 1, hide: 1 }; P.solids.push(g.gate);
      g.guard = { x, y: 0, z: f.zw - FORK.end + 0.5, a: 0, mode: 'pipe', wait: 0.35, v: 0 }; g.fx.push('gate');
    }
    return false;
  },
  function lava(g) {
    if (g.z < -72.6 && g.ground) return nextPlace(g);
    for (const j of P.jets) if (jetPhase(j, g.lt) === 2 && g.y < 6 && Math.hypot(j.x - g.x, j.z - g.z) < JET.r + BODY_R * 0.6) { caught(g, 'laava'); break; }
    return false;
  },
  function store(g) { return g.z < -24.4 ? nextPlace(g) : false; },
  function lastRun(g) {
    if (g.z > P.end) return false;
    g.won = g.t; g.vx = g.vz = 0; g.fx.push('won'); return true;
  },
];

// ---- The guard ----
const CELL = 1, cellOf = (x, z) => [Math.round(x / CELL), Math.round(z / CELL)];
const wallAt = (x, z) => Math.abs(x) > 11.4 || z > 1.6 || z < -23.4 || P.solids.some(s => !s.gone && s.y1 > 0.5 && s.y0 < 1.7 && nearest(s, x, z).d < 0.45);
// The way round the crates: breadth first over one-metre squares.
function findWay(x0, z0, x1, z1) {
  const key = (a, b) => a + ',' + b, goal = cellOf(x1, z1), start = cellOf(x0, z0), from = new Map([[key(...start), null]]), q = [start];
  let best = start, bd = Infinity;
  for (let i = 0; i < q.length && i < 900; i++) {
    const [a, b] = q[i], d = Math.hypot(a - goal[0], b - goal[1]);
    if (d < bd) { bd = d; best = q[i]; if (!d) break; }
    for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = key(a + u, b + v); if (!from.has(k) && !wallAt((a + u) * CELL, (b + v) * CELL)) { from.set(k, q[i]); q.push([a + u, b + v]); } }
  }
  const way = []; for (let c = best; c && c !== start; c = from.get(key(...c))) way.unshift([c[0] * CELL, c[1] * CELL]);
  return way;
}
const clearLine = (x0, y0, z0, x1, y1, z1) => {
  const n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 0.2) || 1;
  for (let i = 1; i < n; i++) { const k = i / n, x = x0 + (x1 - x0) * k, y = y0 + (y1 - y0) * k, z = z0 + (z1 - z0) * k; if (P.solids.some(s => !s.gone && y > s.y0 && y < s.y1 && Math.abs(x - s.x) < s.w && Math.abs(z - s.z) < s.d)) return false; }
  return true;
};
function guardSees(g) {
  const w = g.guard, dx = g.x - w.x, dz = g.z - w.z, d = Math.hypot(dx, dz);
  if (d > GUARD.see || (d > 1.6 && Math.abs(wrap(Math.atan2(dx, dz) - w.a)) > GUARD.cone)) return false;
  return clearLine(w.x, 1.6, w.z, g.x, g.y + 1.2, g.z);
}
function goTo(w, x, z, v, dt) {
  const dx = x - w.x, dz = z - w.z, d = Math.hypot(dx, dz), k = Math.min(1, v * dt / (d || 1));
  w.x += dx * k; w.z += dz * k; w.v = v;
  if (d > 0.05) w.a = wrap(w.a + clamp(wrap(Math.atan2(dx, dz) - w.a), -7 * dt, 7 * dt));
  return d < 0.15;
}
function moveGuard(g, dt) {
  const w = g.guard;
  if (w.wait > 0) { w.wait -= dt; return; }
  if (w.mode === 'pipe') goTo(w, g.x, g.z, GUARD.pipe, dt);
  else if (w.mode === 'chase') {
    // He keeps his own pace in the tunnel, and hops over what is in the way.
    w.z = Math.max(w.z - GUARD.chase * dt, g.z); w.x += clamp(g.x - w.x, -4 * dt, 4 * dt); w.a = Math.PI; w.v = GUARD.chase;
    const over = Math.max(0, ...P.bars.map(b => 1 - Math.abs(w.z - b) / 1.5), ...P.pits.map(([a, b]) => 1 - Math.abs(w.z - (a + b) / 2) / 2.4));
    w.y = Math.max(over > 0 ? 1.4 * Math.sin(Math.min(1, over) * Math.PI / 2) : 0, clamp((-76 - w.z) / 8.1, 0, 1) * 3.6);
  } else {
    const sees = guardSees(g);
    if (w.mode === 'walk') {
      w.seen = clamp(w.seen + (sees ? dt : -dt), 0, 1);
      if (w.seen > GUARD.notice) { w.mode = 'hunt'; w.lost = 0; w.think = 0; g.fx.push('seen'); }
    } else { w.lost = sees ? 0 : w.lost + dt; if (w.lost > GUARD.lose) { w.mode = 'walk'; w.seen = 0; w.think = 0; g.fx.push('lost'); } }
    const way = P.guard.way, aim = w.mode === 'hunt' ? [g.x, g.z] : way[w.at], v = w.mode === 'hunt' ? GUARD.run : GUARD.walk;
    if ((w.think -= dt) <= 0) { w.think = w.mode === 'hunt' ? 0.25 : 1.5; w.path = findWay(w.x, w.z, ...aim); if (w.path.length > 1) w.path.shift(); }
    const straight = w.mode === 'hunt' && Math.hypot(aim[0] - w.x, aim[1] - w.z) < 2 && g.y < 1;
    w.v = 0;
    if (straight) goTo(w, ...aim, v, dt);
    else if (w.path.length) { if (goTo(w, ...w.path[0], v, dt)) w.path.shift(); }
    else if (w.mode === 'walk') { w.at = (w.at + 1) % way.length; w.think = 0; }
  }
  if (Math.hypot(w.x - g.x, w.z - g.z) < GUARD.reach && Math.abs(w.y - g.y) < 1.5) caught(g, 'vartija');
}

// ---- For the picture ----
function floorUnder(x, y, z) {
  let top = P.lava ? 0 : -9;
  for (const s of near) if (s.y1 > top && s.y1 <= y + 0.1 && nearest(s, x, z).d < TOE) top = s.y1;
  return top;
}
// How far the camera can be from p along the unit vector d before a wall is in the way.
function openWay(p, d, far) {
  for (let r = 0.3; r < far; r += 0.15) {
    const x = p[0] + d[0] * r, y = p[1] + d[1] * r, z = p[2] + d[2] * r;
    if (near.some(s => !s.see && y > s.y0 - 0.2 && y < s.y1 + 0.2 && nearest(s, x, z).d < 0.22)) return Math.max(0.4, r - 0.15);
  }
  return far;
}
// ---- What is saved ---- the place, not the spot in it: a new visit starts the place again.
const KEEP = ['seed', 't', 'caught', 'max', 'place'];
const packGame = g => Object.assign(Object.fromEntries(KEEP.map(k => [k, Math.round(g[k] * 100) / 100])), { whole: g.whole });
function unpackGame(s) {
  if (!s || typeof s !== 'object' || KEEP.some(k => typeof s[k] !== 'number' || !isFinite(s[k]) || s[k] < 0)) return null;
  const last = PLACES.length - 1;
  return enter({ seed: Math.max(1, Math.round(s.seed)), t: s.t, caught: Math.round(s.caught), max: clamp(Math.round(s.max), 0, last), whole: s.whole === true, won: 0 }, clamp(Math.round(s.place), 0, last));
}
