'use strict';
// Myrskysaari v6 (#696): the rules in plain numbers, with no drawing. A small island, a toy
// blaster that fires by itself when the sight is on an opponent, and a storm that closes in; the
// last player standing wins. v2 (eeron-omat-taskit#534): hills and ledges, a jump that reaches
// them, and better blasters to pick up. v4: a bigger island with a village and a harbour, pads that
// throw one up, and a start by parachute.
// v5: teams, and rounds where one comes back: Team battle and Crown hunt.
// v12: capture the flag, on a field of its own (flags.js).
// v6: hats earned by winning and a dance for the winner (hats.js); they change nothing in the rules.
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
const ISLE_R = 46;                         // where the beach ends and nobody goes further
const RUN = 5.6, ACC = 38, AIR_ACC = 14, GRAV = 20, JUMP_V = 10;   // a jump about 2.4 m high: onto a ledge or a container
// Sprinting: a full breath lasts SPRINT_T s and comes back in REST_T s. Run right out, one catches
// a third of it before sprinting again.
const SPRINT = 8.6, SPRINT_T = 3, REST_T = 5;
// The start: everyone hangs SKY m up in a ring, then glides down at FALL m/s (DIVE with the jump
// button held) and steers at GLIDE. In the parachute nobody shoots and no ball hurts.
const SKY = 36, RING = 22, FALL = 5.5, DIVE = 13, GLIDE = 11, GLIDE_ACC = 22;
const PAD_V = 17, PAD_R = 1.1;             // a pad throws one about 7 m up
const BODY_R = 0.4, BODY_H = 1.8, STEP_UP = 0.35;
const HP = 100, DMG = 8, MAG = 14, FIRE_DT = 0.17, RELOAD = 1.5;
const BALL_V = 45, BALL_LIFE = 1, RANGE = 32, HIT_R = 0.5;
// The blasters: 0 is everyone's own, the others are picked up and last one magazine. `dt` s between
// shots, `n` balls in a fan, `v` m/s, `hit` how near a ball counts, `size` of the drawn ball.
const WPN = [
  { name: '', dmg: DMG, mag: MAG, dt: FIRE_DT, n: 1, v: BALL_V, hit: HIT_R, size: 0.12, col: '#ffffff' },
  { name: 'Pikatykki', dmg: 7, mag: 40, dt: 0.083, n: 1, v: 50, hit: HIT_R, size: 0.1, col: '#ffd23f' },
  { name: 'Kolmikko', dmg: 8, mag: 18, dt: 0.3, n: 3, v: BALL_V, hit: HIT_R, size: 0.12, col: '#2ee6d6' },
  { name: 'Jättipallo', dmg: 34, mag: 9, dt: 0.6, n: 1, v: 34, hit: 0.85, size: 0.34, col: '#ff5a8a' },
];
const FAN = 0.03;   // radians between the balls of a fan: all three hit up to about 16 m
const COLORS = ['#ffd23f', '#ff5a5f', '#3fa7ff', '#4fd46b', '#c77dff', '#ff9f43', '#2ee6d6', '#ff7ac8'];
const CPU_NAMES = ['Pate', 'Sohvi', 'Ukko', 'Helmi', 'Roope', 'Tyyne', 'Vili'];
// The ways to play. `teams`: two of them; `back`: one comes back by parachute after a knockout, and
// the storm stops at its first circle.
const MODES = [
  { name: 'Viimeinen saarella', goal: 'Viimeinen saarella voittaa', teams: false, back: false },
  { name: 'Joukkueet', goal: 'Viimeinen joukkue saarella voittaa', teams: true, back: false },
  { name: 'Joukkuetaisto', goal: 'Ensin 20 pudotusta voittaa', teams: true, back: true },
  { name: 'Kruununryöstö', goal: 'Pidä kruunua 40 sekuntia', teams: false, back: true },
  { name: 'Lipunryöstö', goal: 'Hae vastustajien lippu!', teams: true, back: true, flag: true },
];
const TEAMS = [{ name: 'Siniset', col: 2 }, { name: 'Punaiset', col: 1 }], CROWN = 3;
const BACK_T = 3, BACK_Y = 22, POINTS = 20, HOLD_T = 40, END_T = 180, LAST_T = 240, ITEM_BACK = 20;
const mates = (a, b) => a.tm >= 0 && a.tm === b.tm;
// Friends (listed first) on one side, or `split` in turn; the computer's players even the teams out.
// More than four friends do not leave the computer a fair side, so they are split too.
function teamUp(players, split) {
  const n = [0, 0], friends = players.filter(p => p.kind !== 'cpu').length;
  players.forEach((p, i) => { p.tm = p.kind === 'cpu' ? (n[0] < n[1] ? 0 : n[1] < n[0] ? 1 : i % 2) : split || friends > 4 ? i % 2 : 0; n[p.tm]++; });
  return players;
}
function rng(seed) {
  let a = (seed >>> 0) || 1;
  return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

// ---- The field in use: the island, or the rectangle of flags.js. Everything below reads these ----
const FIELDS = [];
let FIELD = 0, HILLS, HILL_TOP, MAP, PADS, SPOTS;
function useField(n) {
  FIELD = n; ({ HILLS, MAP, PADS, SPOTS } = FIELDS[n]);
  HILL_TOP = Math.max(...HILLS.map(h => h.h));
}
const fieldOf = w => MODES[w.m].flag ? 1 : 0;
const inField = (x, z, pad) => FIELD ? Math.abs(x) < FX - pad && Math.abs(z) < FZ - pad : Math.hypot(x, z) < ISLE_R - pad;
// Nobody gets past the edge.
function keepIn(k) {
  if (FIELD) { k.x = clamp(k.x, BODY_R - FX, FX - BODY_R); k.z = clamp(k.z, BODY_R - FZ, FZ - BODY_R); return; }
  const r = Math.hypot(k.x, k.z);
  if (r > ISLE_R) { k.x *= ISLE_R / r; k.z *= ISLE_R / r; }
}

// ---- The ground: flat at 0, with round hills that can be run up from every side ----
const ISLE_HILLS = [   // flat to `top` metres from the middle, down to 0 at `foot`
  { x: -14, z: 11, h: 3, top: 5.4, foot: 11.5 },    // a hut stands on this one
  { x: 16, z: 15, h: 5, top: 2.6, foot: 11 },
  { x: -9, z: -18, h: 3.6, top: 2.6, foot: 9 },
  { x: 2, z: -32, h: 7, top: 3, foot: 12 },         // the highest: with a pad, or run up
  { x: -33, z: 9, h: 4, top: 4, foot: 10.5 },
];
function groundAt(x, z, hills) {
  let y = 0;
  for (const h of hills || HILLS) {
    const d = Math.hypot(x - h.x, z - h.z);
    if (d >= h.foot) continue;
    const t = d <= h.top ? 1 : (h.foot - d) / (h.foot - h.top);
    y = Math.max(y, h.h * t * t * (3 - 2 * t));
  }
  return y;
}

// ---- The island: every solid is a box, h tall, on the lowest ground under it (y); top = y + h ----
function mapOf(hills, fill) {
  const out = [];
  fill((kind, x, z, w, d, h) => {
    const y = Math.min(...[-1, 0, 1].flatMap(i => [-1, 0, 1].map(j => groundAt(x + i * w / 2, z + j * d / 2, hills))));
    out.push({ kind, x, z, w, d, h, y, top: y + h });
  });
  return out;
}
const ISLE_MAP = mapOf(ISLE_HILLS, add => {
  // The middle: two containers and the crates that lead up onto them.
  add('container', -2.6, 0, 2.6, 7, 2.4); add('container', 4, -2.2, 6, 2.6, 2.4);
  add('crate', -4.7, 2.4, 1.2, 1.2, 1.2); add('crate', 4.6, -0.2, 1.2, 1.2, 1.2); add('crate', 1.6, 4.4, 1.2, 1.2, 1.2);
  // Ruined huts with no roof: walls with two doorways each. The last three are the village.
  for (const [x, z] of [[-14, 11], [14, -11], [36, -10], [36, 5], [29, -3]]) {
    add('wall', x, z - 3, 7, 0.4, 2.7); add('wall', x - 2.3, z + 3, 2.4, 0.4, 2.7); add('wall', x + 2.3, z + 3, 2.4, 0.4, 2.7);
    add('wall', x - 3.3, z, 0.4, 5.6, 2.7); add('wall', x + 3.3, z + 1.6, 0.4, 2.4, 2.7); add('wall', x + 3.3, z - 2.2, 0.4, 1.2, 2.7);
    add('crate', x - 1.8, z - 1.6, 1.2, 1.2, 1.2);
  }
  // Rock ledges, one jump up and then another.
  add('ledge', -12, -3, 5, 4, 2); add('ledge', -15.9, -3.5, 2.8, 3, 3.9);
  add('ledge', 8.5, 3.5, 4.5, 3.5, 2); add('ledge', 12, 3.75, 2.5, 2.5, 3.9);
  // Round the outside: the harbour's containers in the south, and more ledges.
  add('container', -5, 36, 6, 2.6, 2.4); add('container', 3.5, 37, 2.6, 7, 2.4); add('container', 9.5, 34, 6, 2.6, 2.4);
  for (const [x, z] of [[-1, 35], [6, 31.5], [1.4, 38.5], [33, -16.5], [31, 9.5]]) add('crate', x, z, 1.2, 1.2, 1.2);
  add('ledge', -34, -16, 5, 4, 2); add('ledge', -37.9, -16.5, 2.8, 3, 3.9); add('ledge', 29, 25, 4.5, 3.5, 2); add('ledge', 32.5, 25.25, 2.5, 2.5, 3.9);
  // Low walls to take cover behind: a head still shows over them.
  for (const [x, z, w, d] of [[-13, 3, 4, 0.5], [13, -1, 4, 0.5], [0, 13, 5, 0.5], [0, -13, 5, 0.5], [-9, -9, 0.5, 4], [9, 9, 0.5, 4], [-20, -4, 0.5, 4], [20, 4, 0.5, 4], [-24, 27, 4, 0.5], [26, -26, 4, 0.5], [-14, 34, 0.5, 4], [18, -33, 0.5, 4], [-30, -6, 4, 0.5], [21, 30, 0.5, 4]]) add('low', x, z, w, d, 1.15);
  for (const [x, z, s] of [[-7, 18, 2.6], [8, -19, 2.4], [22, 12, 2.2], [-23, -12, 2.4], [-10, -19, 1.8], [17, 17, 1.8], [-22, -29, 2.6], [15, 38, 2.2], [39, -18, 2.2], [-41, -4, 2.4], [-30, 28, 2.4], [38, 15, 2]]) add('rock', x, z, s, s, s * 0.7);
  for (const [x, z] of [[-6, 8], [7, -8], [-18, -2], [18, 0], [4, 20], [-4, -21], [-24, 4], [25, -3], [10, 14], [-11, -14], [-15, 19], [20, -18], [2, 27], [-2, -28], [27, 8], [-28, -5], [-20, 24], [-27, -22], [-16, -34], [14, -26], [30, -22], [24, 22], [-36, 21], [-9, 29], [42, -3], [41, 11], [36, -25], [27, 34], [16, -40], [-14, -40], [-34, -26], [-42, 3], [-35, 27], [-17, 39], [10, 42]]) add('tree', x, z, 0.6, 0.6, 5);
});
// The pads that throw one up, on flat open ground.
const ISLE_PADS = [[3, -18], [-7, -6], [5, 8], [-26, -1], [29, 14.5], [30, 2.5], [-19, -23], [-1.5, 31], [24, -13], [-20, 30], [15, -28]];
const padAt = (x, z) => PADS.some(p => Math.hypot(x - p[0], z - p[1]) < PAD_R);
// Where a segment first goes under the ground: its share 0..1, or Infinity.
function groundHit(ax, ay, az, dx, dy, dz) {
  const by = ay + dy, low = Math.min(ay, by);
  if (low >= HILL_TOP) return Infinity;
  const lx = Math.min(ax, ax + dx), hx = Math.max(ax, ax + dx), lz = Math.min(az, az + dz), hz = Math.max(az, az + dz);
  if (HILLS.every(h => lx > h.x + h.foot || hx < h.x - h.foot || lz > h.z + h.foot || hz < h.z - h.foot)) return by < 0 && ay >= 0 ? ay / (ay - by) : Infinity;
  const over = t => ay + dy * t - groundAt(ax + dx * t, az + dz * t);
  if (over(0) < 0) return Infinity;   // from under the ground: like v1, only what stands stops it
  const n = Math.ceil(Math.hypot(dx, dy, dz) / 0.5) || 1;
  for (let i = 1; i <= n; i++) {
    if (over(i / n) >= 0) continue;
    let a = (i - 1) / n, b = i / n;
    for (let k = 0; k < 6; k++) { const m = (a + b) / 2; if (over(m) >= 0) a = m; else b = m; }
    return a;
  }
  return Infinity;
}
// Whether the line from a to b goes through the solid s.
function throughBox(s, a, b) {
  let t0 = 0, t1 = 1;
  for (const [p, q, lo, hi] of [[a[0], b[0], s.x - s.w / 2, s.x + s.w / 2], [a[2], b[2], s.z - s.d / 2, s.z + s.d / 2], [a[1], b[1], s.y, s.top]]) {
    const d = q - p;
    if (Math.abs(d) < 1e-9) { if (p < lo || p > hi) return false; continue; }
    t0 = Math.max(t0, Math.min((lo - p) / d, (hi - p) / d)); t1 = Math.min(t1, Math.max((lo - p) / d, (hi - p) / d));
  }
  return t0 <= t1;
}
// Where a segment first meets a solid or the ground (not with `bare`): its share 0..1, or Infinity.
function rayHit(ax, ay, az, bx, by, bz, bare) {
  const dx = bx - ax, dy = by - ay, dz = bz - az;
  let best = bare ? Infinity : groundHit(ax, ay, az, dx, dy, dz);
  const lx = Math.min(ax, bx), hx = Math.max(ax, bx), lz = Math.min(az, bz), hz = Math.max(az, bz);
  for (const s of MAP) {
    const x0 = s.x - s.w / 2, x1 = s.x + s.w / 2, z0 = s.z - s.d / 2, z1 = s.z + s.d / 2;
    if (hx < x0 || lx > x1 || hz < z0 || lz > z1) continue;
    let t0 = 0, t1 = 1, a, b;
    if (Math.abs(dx) > 1e-9) { a = (x0 - ax) / dx; b = (x1 - ax) / dx; t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b)); }
    if (Math.abs(dz) > 1e-9) { a = (z0 - az) / dz; b = (z1 - az) / dz; t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b)); }
    if (Math.abs(dy) > 1e-9) { a = (s.y - ay) / dy; b = (s.top - ay) / dy; t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b)); } else if (ay > s.top || ay < s.y) continue;
    if (t0 <= t1 && t0 < best) best = t0;
  }
  return best;
}
const clear = (a, b) => rayHit(a[0], a[1], a[2], b[0], b[1], b[2]) === Infinity;

// ---- The storm: four times it waits, then closes to the next circle inside the last ----
const STORM = [{ hold: 24, shrink: 18, r: 28, dmg: 4 }, { hold: 10, shrink: 15, r: 14, dmg: 6 }, { hold: 9, shrink: 12, r: 5.5, dmg: 9 }, { hold: 8, shrink: 13, r: 0, dmg: 14 }];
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
  if (MODES[w.m].flag) return { x: 0, z: 0, r: 999, next: { x: 0, z: 0, r: 999 }, closing: false, still: true, left: 0, dmg: 0 };   // no storm there
  let t = Math.max(0, rt);
  if (MODES[w.m].back && t >= STORM[0].hold + STORM[0].shrink) { const c = w.circles[1]; return { x: c.x, z: c.z, r: c.r, next: c, closing: false, still: true, left: 0, dmg: STORM[0].dmg }; }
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

// ---- Blasters to pick up: eleven from the start, mostly high up, and two later inside the storm's
// next circles. Where, which and when come from the seed, so every phone has the same ones; who got
// one is decided only by the phone that runs the round (takeItems). ----
const ISLE_SPOTS = [[-14, 11], [16, 14.4], [-7.8, -17], [-15.9, -3.5], [12, 3.75], [4, -2.2], [-2.6, -1.5], [14, -11], [0, 9.5], [1, -21], [2, -32], [-33, 9], [36, -10], [36, 5], [3.5, 37], [-37.9, -16.5], [32.5, 25.25], [-24, -37]];
FIELDS[0] = { HILLS: ISLE_HILLS, MAP: ISLE_MAP, PADS: ISLE_PADS, SPOTS: ISLE_SPOTS };
useField(0);
const LATE = [[38, 2], [64, 3]];   // s of the round, and the circle it lands in
function topAt(x, z) { return MAP.reduce((y, s) => Math.abs(x - s.x) < s.w / 2 && Math.abs(z - s.z) < s.d / 2 ? Math.max(y, s.top) : y, groundAt(x, z)); }
const roomAt = (x, z, r) => MAP.every(s => Math.hypot(x - clamp(x, s.x - s.w / 2, s.x + s.w / 2), z - clamp(z, s.z - s.d / 2, s.z + s.d / 2)) > r);
function newItems(seed, circles) {
  const r = rng(seed ^ 0x17e3), spots = SPOTS.slice(), first = Math.floor(r() * 3), out = [];
  const put = (x, z, at) => out.push({ x, z, y: topAt(x, z), g: 1 + (first + out.length) % 3, at, taken: false });
  // The rectangle has all of its places in use, the two of a pair alike.
  if (FIELD) return spots.map(([x, z], i) => ({ x, z, y: topAt(x, z), g: 1 + (first + Math.ceil(i / 2)) % 3, at: 0, taken: false }));
  while (out.length < 11) put(...spots.splice(Math.floor(r() * spots.length), 1)[0], 0);
  for (const [at, i] of LATE) {
    const c = circles[i];
    let x = c.x, z = c.z;
    for (let n = 0; n < 40; n++) { const a = r() * TAU, d = Math.sqrt(r()) * c.r * 0.7; x = c.x + Math.cos(a) * d; z = c.z + Math.sin(a) * d; if (roomAt(x, z, 0.9)) break; }
    put(x, z, at);
  }
  return out;
}
const itemOn = (w, o) => !o.taken && w.rt >= o.at - (o.at ? 0 : COUNT);
function equip(k, g) { k.wpn = g; k.mag = WPN[g].mag; k.reload = 0; k.fireT = 0; k.idle = 0; }
// Whoever touches one gets it, the first in the roster when two do in the same step.
function takeItems(w, onTake) {
  if (w.ph !== 'play') return;
  for (const o of w.items) {
    if (!itemOn(w, o)) continue;
    const k = w.ps.find(p => !p.out && Math.hypot(p.x - o.x, p.z - o.z) < 1.1 && Math.abs(p.y - o.y) < 1.3);
    if (!k) continue;
    o.taken = true; o.gone = w.rt; k.gn++; equip(k, o.g);
    if (onTake) onTake(k, o);
  }
}

// ---- A round ----
function newWorld(players, seed, m) {
  useField(MODES[m] && MODES[m].flag ? 1 : 0);
  const w = { seed, m: MODES[m] ? m : 0, wt: -1, crown: null, rt: -COUNT, ph: 'count', winner: null, circles: stormCircles(seed), balls: [], fx: [], feed: [] };
  w.items = newItems(seed, w.circles);
  const turn = Math.floor(rng(seed ^ 0x51)() * 8), n = players.length;
  const order = players.map((p, i) => i).sort((a, b) => (players[a].tm || 0) - (players[b].tm || 0) || a - b);   // a team side by side
  w.ps = players.map((p, i) => {
    // In a ring high over the middle, evenly, looking out over the island.
    const a = wrap((Math.floor(order.indexOf(i) * 8 / Math.max(1, n)) + turn) % 8 / 8 * TAU + TAU / 16), x = -Math.sin(a) * RING, z = -Math.cos(a) * RING, y = SKY;
    const tm = MODES[w.m].teams && p.tm >= 0 ? p.tm : -1;
    return { id: p.id, name: p.name, col: tm < 0 ? p.col : TEAMS[tm].col, tm, falls: 0, ct: 0, up: 0, kind: p.kind, o: p.o || '', x, y, z, vx: 0, vy: 0, vz: 0, yaw: a, pitch: -0.6, dx: x, dy: y, dz: z, dyaw: a, dpitch: -0.6,
      ix: 0, iz: 0, jump: false, sprint: false, breath: 1, tired: false, chute: true, ground: false, thrown: 0, jumps: 0, hp: HP, ko: 0, out: false, outRt: -1, place: 0, by: '', shotBy: '', shotN: 0,
      hat: p.hat || 0, dance: p.dance || 0, wpn: 0, gn: 0, mag: MAG, fireT: 0, reload: 0, idle: 0, shots: 0, dir: [0, 0, -1], own: 0, stamp: 0 };
  });
  if (fieldOf(w)) {
    w.flags = newFlags(); w.caps = [0, 0];
    for (const t of [0, 1]) w.ps.filter(k => k.tm === t).forEach((k, n) => { atBase(k, n); Object.assign(k, { dx: k.x, dy: k.y, dz: k.z, dyaw: k.yaw, dpitch: k.pitch }); });
  }
  if (w.m === CROWN) { w.crown = { by: '', x: 0, y: 0, z: 0, t: 0 }; layCrown(w, ...openPlace(w.circles[1], rng(seed ^ 0xc0))); }
  return w;
}
const alive = w => w.ps.filter(k => !k.out);
const byId = (w, id) => w.ps.find(k => k.id === id);
const fwd = (yaw, pitch) => [-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];

function move(k, dt) {
  const air = k.chute, fast = !air && k.sprint && !k.tired && Math.hypot(k.ix, k.iz) > 0.85, top = air ? GLIDE : fast ? SPRINT : RUN;
  k.breath = clamp(k.breath + (fast ? -dt / SPRINT_T : dt / REST_T), 0, 1);
  k.tired = k.breath <= 0 || (k.tired && k.breath < 1 / 3);
  const acc = (air ? GLIDE_ACC : k.ground ? ACC : AIR_ACC) * dt, tx = k.ix * top, tz = k.iz * top, ex = tx - k.vx, ez = tz - k.vz, e = Math.hypot(ex, ez);
  if (e <= acc) { k.vx = tx; k.vz = tz; } else { k.vx += ex / e * acc; k.vz += ez / e * acc; }
  if (k.ground && padAt(k.x, k.z) && k.y < groundAt(k.x, k.z) + 0.1) { k.vy = PAD_V; k.ground = false; k.thrown++; }
  else if (k.jump && k.ground) { k.vy = JUMP_V; k.ground = false; k.jumps++; }
  if (air) k.vy = k.jump ? -DIVE : -FALL; else k.vy -= GRAV * dt;
  k.x += k.vx * dt; k.z += k.vz * dt;
  // Out of the sides of what is too tall to step on (twice: a corner between two boxes).
  for (let n = 0; n < 2; n++) for (const s of MAP) {
    if (k.y >= s.top - STEP_UP) continue;
    const nx = clamp(k.x, s.x - s.w / 2, s.x + s.w / 2), nz = clamp(k.z, s.z - s.d / 2, s.z + s.d / 2), dx = k.x - nx, dz = k.z - nz, d = Math.hypot(dx, dz);
    if (d >= BODY_R) continue;
    if (d > 1e-6) { k.x = nx + dx / d * BODY_R; k.z = nz + dz / d * BODY_R; continue; }
    // The middle is inside: out through the nearest side.
    const gx = s.w / 2 + BODY_R - Math.abs(k.x - s.x), gz = s.d / 2 + BODY_R - Math.abs(k.z - s.z);
    if (gx < gz) k.x += (k.x < s.x ? -gx : gx); else k.z += (k.z < s.z ? -gz : gz);
  }
  keepIn(k);
  let floor = groundAt(k.x, k.z);
  for (const s of MAP) if (k.y >= s.top - STEP_UP && Math.abs(k.x - s.x) < s.w / 2 + 0.2 && Math.abs(k.z - s.z) < s.d / 2 + 0.2) floor = Math.max(floor, s.top);
  k.y += k.vy * dt;
  if (k.y <= floor || (k.ground && k.vy <= 0 && k.y < floor + STEP_UP)) { k.y = floor; k.vy = 0; k.ground = true; k.chute = false; } else k.ground = false;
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
    if (o === k || mates(o, k) || o.out || o.chute || safe(w, o) || Math.hypot(o.dx - k.dx, o.dz - k.dz) > RANGE) continue;
    let perp = Infinity;
    for (const h of [0.4, 0.95, 1.5]) {
      const v = [o.dx - eye[0], o.dy + h - eye[1], o.dz - eye[2]], al = v[0] * f[0] + v[1] * f[1] + v[2] * f[2];
      if (al > 0) perp = Math.min(perp, Math.hypot(v[0] - f[0] * al, v[1] - f[1] * al, v[2] - f[2] * al) - al * 0.014);
    }
    if (perp < (wide || 0.55) && perp < bp && openSpot(m, o) && openSpot(eye, o)) { best = o; bp = perp; }
  }
  return best;
}
// One step of a blaster: fires at `o` when it can. A picked-up one that runs empty gives the
// ordinary one back, which then reloads.
function blaster(w, k, o, spread, dt, rnd) {
  k.fireT = Math.max(0, k.fireT - dt);
  if (k.reload > 0) { k.reload -= dt; if (k.reload <= 0) { k.reload = 0; k.mag = MAG; } return null; }
  if (!o) { k.idle += dt; if (k.idle > 1.2 && !k.wpn && k.mag < MAG) k.reload = RELOAD; return null; }
  k.idle = 0;
  if (k.fireT > 0 || w.ph !== 'play' || k.out || k.chute || safe(w, k)) return null;
  const m = muzzle(k), p = openSpot(m, o);
  if (!p) return null;
  // Aimed at where a steady runner will be when the ball gets there: turning dodges it.
  const g = WPN[k.wpn], t = Math.hypot(p[0] - m[0], p[1] - m[1], p[2] - m[2]) / g.v, R = rnd || Math.random;
  // The same for one in the air: a jump lasts a second now, and the balls would pass under it.
  if (Math.abs(o.vy) > 0.5) p[1] = Math.max(groundAt(o.dx, o.dz) + 0.9, p[1] + o.vy * t - GRAV * t * t / 2);
  // And for one on a slope, whose feet follow the ground; never into the hill between.
  else if (o.dy < groundAt(o.dx, o.dz) + 0.1) {
    const x = p[0] + o.vx * t, z = p[2] + o.vz * t, y = p[1] + groundAt(x, z) - groundAt(o.dx, o.dz);
    p[1] = clear(m, [x, y, z]) ? y : Math.max(y, p[1]);
  }
  const d = [p[0] + o.vx * t - m[0], p[1] - m[1], p[2] + o.vz * t - m[2]], n = Math.hypot(d[0], d[1], d[2]) || 1;
  for (let i = 0; i < 3; i++) d[i] = d[i] / n + (R() + R() - 1) * spread;
  k.fireT = g.dt; k.shots++; k.dir = d;
  const b = newBall(w, k, true);
  if (--k.mag <= 0) { k.mag = 0; k.wpn = 0; k.reload = RELOAD; }
  return b;
}
function newBall(w, k, real) {
  const m = muzzle(k), n = WPN[k.wpn].n;
  for (let i = 0; i < n; i++) {
    const a = (i - (n - 1) / 2) * FAN, c = Math.cos(a), s = Math.sin(a), [x, y, z] = k.dir;
    w.balls.push({ by: k.id, tm: k.tm, col: k.col, g: k.wpn, x: m[0], y: m[1], z: m[2], d: [x * c + z * s, y, z * c - x * s], t: 0, real });
  }
  return w.balls[w.balls.length - 1];
}
// Flies the balls one step; onHit(ball, player) for a real one. A wall in front stops it first.
function stepBalls(w, dt, onHit) {
  w.balls = w.balls.filter(b => {
    b.t += dt;
    const g = WPN[b.g || 0], ax = b.x, ay = b.y, az = b.z, bx = ax + b.d[0] * g.v * dt, by = ay + b.d[1] * g.v * dt, bz = az + b.d[2] * g.v * dt;
    let t = rayHit(ax, ay, az, bx, by, bz), who = null;
    const ux = bx - ax, uz = bz - az, L = ux * ux + uz * uz || 1e-9;
    for (const o of w.ps) {
      if (o.out || o.chute || safe(w, o) || o.id === b.by || mates(o, b)) continue;   // a ball flies through a teammate
      const s = clamp(((o.dx - ax) * ux + (o.dz - az) * uz) / L, 0, 1), y = ay + (by - ay) * s;
      if (s < t && Math.hypot(ax + ux * s - o.dx, az + uz * s - o.dz) < g.hit && y > o.dy - 0.05 - (g.hit - HIT_R) && y < o.dy + BODY_H + 0.1 + (g.hit - HIT_R)) { t = s; who = o; }
    }
    if (t <= 1) {
      const x = ax + ux * t, z = az + uz * t;
      w.fx.push({ x, y: Math.max(groundAt(x, z) + 0.03, ay + (by - ay) * t), z, col: b.col, big: g.size / 0.12, who: who ? who.id : '' });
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
  if (w.ph !== 'play' || k.out || (by && (by.out || k.chute || by.chute || safe(w, k) || mates(by, k)))) return false;
  k.hp = Math.max(0, k.hp - amount); k.by = by ? by.id : ''; if (by) { k.shotBy = by.id; k.shotN++; }   // the storm clears `by`, not who shot last
  if (k.hp > 0) return true;
  knockOut(w, k, w.rt, alive(w).length);
  if (by) by.ko++;
  w.feed.push({ rt: w.rt, by: by ? by.name : '', who: k.name });
  const left = alive(w), M = MODES[w.m];
  if (M.back) { if (M.teams && !M.flag) for (const t of [0, 1]) if (points(w, t) >= POINTS) finish(w, t); }
  else if (M.teams) { if (left.every(o => o.tm === left[0].tm)) finish(w, left[0].tm); }
  else if (left.length === 1) { left[0].place = 1; w.winner = left[0].id; w.ph = 'over'; }
  return true;
}
function knockOut(w, k, rt, place) {
  k.out = true; k.outRt = rt; k.hp = 0; k.place = MODES[w.m].teams || MODES[w.m].back ? 0 : place; k.falls++;
  if (w.crown && w.crown.by === k.id) layCrown(w, k.x, k.z);
  dropFlag(w, k);
  w.balls = w.balls.filter(b => b.by !== k.id);
}
function stormHurt(w, dt, times) {
  const s = stormAt(w, w.rt);
  // The weakest first, so of two that would go in one step the one with more left wins.
  const outside = w.ps.filter(k => !k.out && Math.hypot(k.x - s.x, k.z - s.z) > s.r).sort((a, b) => a.hp - b.hp || a.ko - b.ko);
  for (const k of outside) hurt(w, k, s.dmg * dt * (times || 1), null);
}

// ---- Teams, coming back and the crown: like health, alone the phone, in a room only the host ----
// Points of a team: its flags, or how often the others were knocked out, by whomever or the storm.
const points = (w, t) => w.caps ? w.caps[t] : w.ps.reduce((n, k) => n + (k.tm >= 0 && k.tm !== t ? k.falls : 0), 0);
function finish(w, team) {
  const best = w.ps.slice().sort((a, b) => (team < 0 ? b.ct - a.ct : (b.tm === team) - (a.tm === team) || (w.flags ? b.ct - a.ct : 0)) || b.ko - a.ko || a.falls - b.falls);
  best.forEach((k, i) => { k.place = team < 0 ? i + 1 : k.tm === team ? 1 : 2; });
  w.wt = team; w.winner = best[0].id; w.ph = 'over';
}
// Open ground inside a circle, not on its edge.
function openPlace(c, r) {
  let x = 0, z = 0;
  for (let n = 0; n < 60; n++) {
    const a = r() * TAU, d = Math.sqrt(r()) * c.r * 0.7; x = c.x + Math.cos(a) * d; z = c.z + Math.sin(a) * d;
    if (Math.hypot(x, z) < ISLE_R - 5 && roomAt(x, z, 0.9)) break;
  }
  return [x, z];
}
function layCrown(w, x, z) {
  const s = stormAt(w, w.rt);
  if (Math.hypot(x - s.x, z - s.z) > s.r - 1) [x, z] = openPlace(s.next, Math.random);
  Object.assign(w.crown, { by: '', x, z, y: topAt(x, z), t: 0 });
}
// Back under a parachute, inside the storm's circle, where the nearest opponent is farthest.
function bringBack(w, k) {
  if (w.flags) { revive(k); atBase(k, Math.floor(Math.random() * 4), true); k.up = w.rt; k.own++; return; }
  const c = stormAt(w, w.rt).next, foes = w.ps.filter(o => o !== k && !o.out && !mates(o, k));
  let at = null, far = -1;
  for (let i = 0; i < 8; i++) {
    const p = openPlace(c, Math.random), d = Math.min(99, ...foes.map(o => Math.hypot(o.x - p[0], o.z - p[1])));
    if (d > far) { far = d; at = p; }
  }
  revive(k);
  Object.assign(k, { x: at[0], y: BACK_Y, z: at[1], vx: 0, vy: 0, vz: 0, yaw: Math.atan2(at[0] - c.x, at[1] - c.z), pitch: -0.6, chute: true, ground: false, up: w.rt });
  k.own++;   // net.js: what its phone sent before it knew counts no more
}
function revive(k) { Object.assign(k, { out: false, outRt: -1, place: 0, hp: HP, by: '', breath: 1, tired: false, land: null }); equip(k, 0); }
function modeStep(w, dt) {
  const M = MODES[w.m], c = w.crown;
  if (w.ph !== 'play' || !M.back) return;
  for (const k of w.ps) if (k.out && w.rt - k.outRt >= BACK_T) bringBack(w, k);
  for (const o of w.items) if (o.taken && w.rt - o.gone >= ITEM_BACK) o.taken = false;
  if (c && c.by) {
    const k = byId(w, c.by);
    k.ct += dt;
    if (k.ct >= HOLD_T) return finish(w, -1);
  } else if (c) {
    const s = stormAt(w, w.rt), d = k => Math.hypot(k.x - c.x, k.z - c.z);
    const k = w.ps.filter(o => !o.out && !o.chute && d(o) < 1.2 && Math.abs(o.y - c.y) < 1.5).sort((a, b) => d(a) - d(b))[0];
    c.t += dt;
    if (k) c.by = k.id;
    // Out in the storm, or where nobody gets to it: to a new place.
    else if (d(s) > s.r || c.t > 15) layCrown(w, ...openPlace(s.next, Math.random));
  }
  if (w.flags) { flagStep(w, dt); if (w.ph !== 'play') return; }
  const [end, last] = endOf(w);
  if (w.rt < end) return;
  if (!M.teams) return finish(w, -1);
  // Level at the end: the next knockout or flag decides, and at `last` the health left.
  const lead = points(w, 0) - points(w, 1) || (w.rt < last ? 0 : w.ps.reduce((n, k) => n + (k.tm ? -k.hp : k.hp), 0) || 1);
  if (lead) finish(w, lead > 0 ? 0 : 1);
}
// The clock, then the players this phone moves.
function stepWorld(w, dt, run) {
  if (w.ph === 'over') return;
  w.rt += dt;
  if (w.ph === 'count' && w.rt >= 0) w.ph = 'play';
  if (w.ph !== 'play') return;
  for (const k of run) if (!k.out) move(k, dt);
}
// Who dances when the round is over: the winner, or everyone of the winning team still here.
const dances = (w, k) => w.ph === 'over' && !k.out && (w.wt >= 0 ? k.tm === w.wt : k.id === w.winner);
const standings = w => w.ps.slice().sort((a, b) => (a.place || 99) - (b.place || 99) || b.ko - a.ko);

// ---- The camera: over the right shoulder, pulled in by what is behind ----
function camOf(k, yaw, pitch) {
  const f = fwd(yaw, pitch), head = [k.dx, k.dy + 1.6, k.dz], rx = Math.cos(yaw), rz = -Math.sin(yaw);
  const go = (a, d, len, pad) => { const b = [a[0] + d[0] * len, a[1] + d[1] * len, a[2] + d[2] * len], t = rayHit(a[0], a[1], a[2], b[0], b[1], b[2]), l = t <= 1 ? Math.max(0, len * t - pad) : len; return [a[0] + d[0] * l, a[1] + d[1] * l, a[2] + d[2] * l]; };
  // `eye` is where the sight is judged from; the picture is drawn from camBack() away, on the same line.
  const piv = go(head, [rx, 0, rz], 0.6, 0.35), eye = go(piv, [-f[0], -f[1], -f[2]], CAM, 0.35);
  return { eye, f, piv };
}
// How far behind `piv` the picture is drawn from: a wall pulls it in only to CAM_MIN, where my figure
// still fits in view, and what is then in between is drawn see-through (island.js); the ground always stops it.
const CAM = 4.6, CAM_MIN = 2.8;
function camBack(v) {
  const t = groundHit(v.piv[0], v.piv[1], v.piv[2], -v.f[0] * CAM, -v.f[1] * CAM, -v.f[2] * CAM), free = Math.hypot(v.eye[0] - v.piv[0], v.eye[1] - v.piv[1], v.eye[2] - v.piv[2]);
  const ground = t <= 1 ? Math.max(0, CAM * t - 0.35) : CAM;
  return { ground, far: Math.min(ground, Math.max(free, CAM_MIN)) };
}
