'use strict';
// Tähtipaja v13: the world and its rules, without any drawing. Sizes, distances and pulls are true to each other (the
// owner's wish): 40 units is the Earth's distance from the Sun, mass 2000 the Sun, 2 the Earth and 4 Jupiter (see PULL).
const TAU = Math.PI * 2, G = 9, AU = 40, STEP = 0.01, MAX = 70, DUST = 2800, EDGE = 9000;
const edgeOf = w => w.edge || EDGE;   // how far from its middle a world goes: farther round the black hole of a galaxy
const YEAR = TAU * Math.sqrt(AU ** 3 / (G * 2000));
const DAY = YEAR / 365.25, spins = days => TAU / (DAY * days);   // how fast a body turns whose day (against the stars) is so long
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// Mass where a gas giant lights up, where a star explodes (leaving a black hole when it weighs HEAVY), and where a neutron star falls into one.
const IGNITE = 160, NOVA = 8000, HEAVY = 10000, COLLAPSE = 4000, PLANET = 0.25, little = b => b.m < PLANET && b.kind !== 'gas';   // little: a moon or a splinter; a light gas giant is a planet still
const SIZE = { rock: 0.3, comet: 0.45, gas: 0.72, star: 0.317, neutron: 0.06, hole: 0.0756 };
const massive = b => b.kind === 'star' || b.kind === 'neutron' || b.kind === 'hole';
// Years of life: when the land starts to turn green, when the cities light up, and the most that is counted.
const GREEN = 2, CITY = 12, OLD = 30;
// The bodies have their true sizes beside the Earth's distance from the Sun (the owner's wish); black holes and neutron stars
// are larger, to be seen at all. SIZE and plump are the sizes of versions 1-3: how far things reach, and how wide clouds are.
const TRUE = { rock: 0.00467, comet: 0.00467, gas: 0.0167, star: 0.0466, neutron: 0.0466, hole: 0.0466 }, plump = b => b.r / TRUE[b.kind];
const radius = (kind, m) => TRUE[kind] * SIZE[kind] * (kind === 'rock' ? m ** 0.28 : Math.cbrt(m));   // a small moon is drawn a little large, to be seen
// How much a body pulls for its mass: m is the scale of versions 1-3, where planets weighed far too much, so that moons had room far out.
// A heavy world is one of those: saved by them, or the birth of planets and the galaxies, which need the pull and the shorter steps.
const PULL = { rock: 0.003, comet: 0.003, gas: 0.477 }, weight = (w, b) => w.heavy ? b.m : b.m * (PULL[b.kind] || 1);
// What the player can add: mass from min to max, m to start with. warm: degrees the air adds.
const TYPES = {
  kuu: { name: 'Kuu', icon: '🌑', kind: 'rock', min: 0.002, max: 0.24, m: 0.006, warm: -20 },
  kivi: { name: 'Kiviplaneetta', icon: '🟤', kind: 'rock', min: 0.25, max: 12, m: 1, warm: -10 },
  vesi: { name: 'Vesiplaneetta', icon: '🌍', kind: 'rock', min: 0.25, max: 12, m: 2, water: 0.65, warm: 9 },
  kaasu: { name: 'Kaasujätti', icon: '🪐', kind: 'gas', min: 0.15, max: 400, m: 4, warm: -23 },
  tahti: { name: 'Tähti', icon: '⭐', kind: 'star', min: 160, max: 12000, m: 1000 },
  aukko: { name: 'Musta aukko', icon: '⚫', kind: 'hole', min: 500, max: 20000, m: 3000 },
  komeetta: { name: 'Komeetta', icon: '☄️', kind: 'comet', min: 0.002, max: 0.02, m: 0.005, water: 1, warm: -20 },
};
const NAMES = ['Tuike', 'Usva', 'Halla', 'Roihu', 'Kaiku', 'Sumu', 'Pouta', 'Routa', 'Louhi', 'Otso', 'Kajo', 'Hile', 'Utu', 'Loimu', 'Tyrsky', 'Kaste', 'Hohde', 'Marras', 'Vilja', 'Humu'];

function rng(seed) { let a = seed >>> 0; return () => { a = a + 0x6d2b79f5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

function newWorld(scene = 'tyhja') {
  return { scene, heavy: hazy(scene), view: SCENES[scene].view, t: 0, next: 1, touched: false, bodies: [], blasts: [], torn: [], fx: [], beat: 0,
    dust: { n: 0, at: new Float32Array(DUST * 3), v: new Float32Array(DUST * 3), age: new Float32Array(DUST), life: new Float32Array(DUST), heat: new Float32Array(DUST) } };
}
function makeBody(w, type, o = {}) {
  const k = TYPES[type], id = w.next++, m = o.m || k.m;
  return { id, name: k.kind === 'rock' && m < PLANET ? 'Kuu ' + id : NAMES[id % NAMES.length] + (id < NAMES.length ? '' : ' ' + (Math.floor(id / NAMES.length) + 1)), kind: k.kind, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, water: k.water || 0, warm: k.warm || 0, T: 0,
    seed: id * 0.618 % 1, hue: id * 0.381 % 1, ring: 0, spin: spins(k.kind === 'star' ? 25 : k.kind === 'gas' ? 0.4 + id * 0.37 % 0.3 : 0.5 + id * 0.37 % 1), way: (o.seed ?? id * 0.618 % 1) * TAU, lock: 0, tilt: 0.1 + id * 0.23 % 0.5, pits: [], parent: 0, turn: 0, turns: 0, mild: true, made: false, life: o.home ? OLD : 0, ...o, m, r: radius(k.kind, o.like || m) * (o.big || 1) };
}
const girth = b => radius(b.kind, b.kind === 'star' ? seems(b) : b.m) * (b.big || 1);
const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const byId = (w, id) => w.bodies.find(b => b.id === id);
const heaviest = w => w.bodies.reduce((a, b) => !a || b.m > a.m ? b : a, null);

// ---- Who rules whom ----
// The body whose pull decides at b's place (its sphere of influence: mass / distance^2.5).
function ruler(w, b, heavier = true) {
  let best = null, top = 0; const own = weight(w, b);
  for (const o of w.bodies) {
    const m = weight(w, o); if (o === b || (heavier ? m < own || m === own && o.id > b.id : m < own * 0.02)) continue;
    const q = (o.x - b.x) ** 2 + (o.y - b.y) ** 2 + (o.z - b.z) ** 2, s = m / (q * Math.sqrt(Math.sqrt(q))); if (s > top) { top = s; best = o; }
  }
  // Around twin stars the heavier one counts, so that the ruler does not change twice a round.
  for (let i = 0; best && i < 4; i++) { const up = byId(w, best.parent); if (!up || up === b || gap(best, up) > gap(b, best) / 2) break; best = up; }
  return best;
}
// The ruler together with what circles close to it: the point b really goes round.
function centre(w, b, p) {
  const d = gap(b, p) / 2, c = { m: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, all: [] };
  for (const o of w.bodies) if (o !== b && (o === p || gap(o, p) < d)) { const m = weight(w, o); c.m += m; c.all.push(o); for (const k of ['x', 'y', 'z', 'vx', 'vy', 'vz']) c[k] += o[k] * m; }
  for (const k of ['x', 'y', 'z', 'vx', 'vy', 'vz']) c[k] /= c.m;
  return c;
}
// The speed that makes a round orbit at b's place, and its direction (unit vector along the ground plane).
function round(w, b) {
  const p = ruler(w, b, false); if (!p) return null;
  const c = centre(w, b, p), dx = b.x - c.x, dz = b.z - c.z, d = Math.max(gap(b, c), 1e-3), f = Math.hypot(dx, dz) || 1;
  return { p, c, d, v: Math.sqrt(G * (c.m + weight(w, b)) / d), x: dz / f, z: -dx / f };
}
// Sends b off at (vx, vz) as seen from its ruler. What it pulls takes the recoil, so the pair stays where it is.
function launch(w, b, vx, vz, o = round(w, b)) {
  if (!o) { b.vx = vx; b.vy = 0; b.vz = vz; return; }
  const own = weight(w, b), all = o.c.m + own, mine = o.c.m / all, theirs = own / all;
  b.vx = o.c.vx + vx * mine; b.vy = o.c.vy; b.vz = o.c.vz + vz * mine;
  for (const q of o.c.all) { q.vx -= vx * theirs; q.vz -= vz * theirs; }
}
function orbit(w, b) { const o = round(w, b); if (o) launch(w, b, o.x * o.v, o.z * o.v, o); else launch(w, b, 0, 0, null); }
// How far b's own pull wins over its ruler's: a moon stays within a third of it.
const hillOf = (w, b, p = ruler(w, b)) => p ? gap(b, p) * Math.cbrt(weight(w, b) / (3 * weight(w, p))) : 0;
const moonsOf = (w, b) => massive(b) ? [] : w.bodies.filter(o => o.parent === b.id && weight(w, o) < weight(w, b) * 0.5 && gap(o, b) < plump(b) * 12);

// ---- Heat ----
// like: the mass of a star of its colour; lum: how much brighter it is than that one, big: how much wider.
const seems = b => b.like || b.m, light = b => b.kind === 'star' ? (seems(b) / 2000) ** 1.5 * (b.lum || 1) : 0;
const brightest = (w, b) => w.bodies.reduce((a, o) => light(o) > light(a) ? o : a, b);   // b itself when no star shines
function sunshine(w, b) { let f = 0; for (const s of w.bodies) if (s !== b && s.kind === 'star') f += light(s) * AU * AU / Math.max((s.x - b.x) ** 2 + (s.y - b.y) ** 2 + (s.z - b.z) ** 2, 0.01); return f; }
const warmth = (w, b) => b.kind === 'star' ? 5500 * Math.sqrt(seems(b) / 2000) : Math.max(-270, 279 * sunshine(w, b) ** 0.25 - 273 + b.warm);
function climate(w, b, h) {
  for (const p of b.pits) p.h *= Math.exp(-h * 0.22);
  if (massive(b)) { b.T = b.kind === 'star' ? warmth(w, b) : -270; return; }
  live(w, b, h / YEAR);
  b.T += (warmth(w, b) - b.T) * (1 - Math.exp(-h / 3));
  if (b.T < 1 || b.T > 75) b.mild = false;
  if (b.kind === 'rock' && b.water > 0 && b.T > 100) { b.water -= h * 0.1 * Math.min(1, (b.T - 80) / 100); if (b.water < 0.02) { b.water = 0; w.fx.push({ what: 'dry', a: b }); } }
  if (b.kind === 'comet' && sunshine(w, b) > 0.15) {   // the tail points away from the star
    b.gas = (b.gas || 0) + h * 55;
    const s = brightest(w, b), d = gap(s, b) || 1;
    for (; b.gas > 1; b.gas--) { const q = () => (Math.random() - 0.5) * 1.6, v = 9 + Math.random() * 5; puff(w, b.x, b.y, b.z, b.vx * 0.7 + (b.x - s.x) / d * v + q(), b.vy * 0.7 + (b.y - s.y) / d * v + q(), b.vz * 0.7 + (b.z - s.z) / d * v + q(), 0.5 + Math.random() * 0.7, -1); }
  }
}

// ---- Dust: pulled by the bodies, pulls nothing. heat 1 glows, -1 is ice, life Infinity stays. ----
function puff(w, x, y, z, vx, vy, vz, life, heat) {
  const d = w.dust; if (d.n >= DUST) return;
  const i = d.n++; d.at.set([x, y, z], i * 3); d.v.set([vx, vy, vz], i * 3); d.age[i] = 0; d.life[i] = life; d.heat[i] = heat;
}
function dropDust(d, i) { const j = --d.n; d.at.copyWithin(i * 3, j * 3, j * 3 + 3); d.v.copyWithin(i * 3, j * 3, j * 3 + 3); for (const k of ['age', 'life', 'heat']) d[k][i] = d[k][j]; }
function moveDust(w, h) {
  const d = w.dust, big = w.bodies.filter(b => b.m > 0.2).map(b => ({ x: b.x, y: b.y, z: b.z, r: b.r, m: weight(w, b) })).sort((a, b) => b.m - a.m).slice(0, 12);
  for (let i = d.n - 1; i >= 0; i--) {
    const k = i * 3; let ax = 0, ay = 0, az = 0, gone = (d.age[i] += h) > d.life[i];
    for (const b of big) { const x = b.x - d.at[k], y = b.y - d.at[k + 1], z = b.z - d.at[k + 2], q = x * x + y * y + z * z; if (q < b.r * b.r) { gone = true; break; } const f = G * b.m / (q * Math.sqrt(q)); ax += x * f; ay += y * f; az += z * f; }
    if (gone) { dropDust(d, i); continue; }
    d.at[k] += (d.v[k] += ax * h) * h; d.at[k + 1] += (d.v[k + 1] += ay * h) * h; d.at[k + 2] += (d.v[k + 2] += az * h) * h;
  }
}
function burst(w, b, n, speed, life, size = b.r) {
  for (let i = 0; i < n; i++) { const y = Math.random() * 2 - 1, a = Math.random() * TAU, s = Math.sqrt(1 - y * y), v = speed * (0.35 + Math.random()), x = Math.cos(a) * s, z = Math.sin(a) * s; puff(w, b.x + x * size * 1.05, b.y + y * size * 1.05, b.z + z * size * 1.05, b.vx + x * v, b.vy + y * v * 0.7, b.vz + z * v, life * (0.4 + Math.random()), 1); }
}

// ---- Crashes ----
// Young planets are wide clouds still, and a galaxy's middle is no point: in those scenes (hazy) bodies meet from that far, or the steps
// of time would be too long for two so heavy and so near, and fling them apart. wide: what a
// player throws or pushes hits what it was aimed at on the screen, though that is smaller than a dot there; until its first round.
const hazy = scene => scene === 'synty' || scene === 'galaksit';
const reachOf = (w, a, b) => Math.max(tearAt(w, a, b), Math.max(a.r + b.r, Math.min(plump(a) + plump(b), hazy(w.scene) ? 99 : Math.max(a.wide || 0, b.wide || 0))) * 0.92);
// Which pair met first during the last h. A body just made by a crash has no past to look back on.
function firstHit(w, h) {
  let best = null; const B = w.bodies;
  for (let i = 0; i < B.length; i++) for (let j = i + 1; j < B.length; j++) {
    const a = B[i], b = B[j], R = reachOf(w, a, b), x = b.x - a.x, y = b.y - a.y, z = b.z - a.z, u = b.vx - a.vx, v = b.vy - a.vy, s = b.vz - a.vz, q = u * u + v * v + s * s;
    const far = R + Math.sqrt(q) * h; if (x * x + y * y + z * z > far * far) continue;
    const back = a.fresh || b.fresh || !q ? 0 : clamp((x * u + y * v + z * s) / q, 0, h);   // how long ago they were nearest
    if (Math.hypot(x - u * back, y - v * back, z - s * back) < R && (!best || back > best.back)) best = { a, b, back, h };
  }
  return best;
}
function crash(w, { a, b, back, h }) {
  if (weight(w, b) > weight(w, a) || weight(w, b) === weight(w, a) && b.id < a.id) [a, b] = [b, a];
  if (b.kind === 'hole' && soft(a)) [a, b] = [b, a]; if (a.kind === 'hole' && soft(b)) { tear(w, a, b, h); return; }
  const A = weight(w, a), B = weight(w, b), all = A + B, M = a.m * all / A, was = { a: { ...a }, b: { ...b } }, at = {}, mix = {};
  for (const [k, v] of [['x', 'vx'], ['y', 'vy'], ['z', 'vz']]) { at[k] = (b[k] - b[v] * back) - (a[k] - a[v] * back); mix[k] = (a[k] * A + b[k] * B) / all; mix[v] = (a[v] * A + b[v] * B) / all; }
  const len = Math.hypot(at.x, at.y, at.z) || 1, speed = Math.hypot(a.vx - b.vx, a.vy - b.vy, a.vz - b.vz), flee = Math.sqrt(2 * G * all / (w.heavy ? plump(a) + plump(b) : a.r + b.r));
  const drop = o => w.bodies.splice(w.bodies.indexOf(o), 1), solid = a.kind === 'rock' && b.kind === 'rock';
  if (solid && !(a.shard && b.shard && a.m < PLANET) && b.m > a.m * 0.2 && speed > flee * 2 && w.bodies.length + 5 <= MAX) {   // both go to pieces, but two splinters only stick: else debris would grind itself for ever
    const share = [0.26, 0.2, 0.16, 0.13, 0.11, 0.08, 0.06], far = (plump(a) + plump(b)) * 1.5, mean = { x: 0, y: 0, z: 0 };
    const dirs = share.map((s, i) => { const y = 1 - (i + 0.5) * 2 / 7, t = i * 2.4 + a.seed * 6, q = Math.sqrt(1 - y * y), d = { x: Math.cos(t) * q, y: y * 0.5, z: Math.sin(t) * q }; for (const k in mean) mean[k] += d[k] * s; return d; });
    drop(a); drop(b); burst(w, { ...mix, r: a.r }, 150, speed * 0.45, 3);
    share.forEach((s, i) => {
      const o = makeBody(w, 'kivi', { m: M * s, T: 1500, water: (a.water * a.m + b.water * b.m) / M * 0.5, touched: a.touched || b.touched, fresh: true, shard: M * s < PLANET });
      for (const k of ['x', 'y', 'z']) { o[k] = mix[k] + (dirs[i][k] - mean[k]) * far; o['v' + k] = mix['v' + k] + (dirs[i][k] - mean[k]) * (speed * 0.3 + flee * 0.5); }
      if (o.m < PLANET) o.name = 'Sirpale ' + o.id;
      w.bodies.push(o);
    });
    w.fx.push({ what: 'shatter', ...was, x: mix.x, y: mix.y, z: mix.z, size: a.r + b.r }); return;
  }
  drop(b); Object.assign(a, mix); a.fresh = true;
  const small = a.kind === 'rock' || a.kind === 'comet';
  const wet = b.kind === 'comet' && a.kind === 'rock' ? a.water + 0.25 : (a.water * a.m + b.water * b.m) / M;
  if (a.like) a.like *= M / a.m; a.m = M; if (small && b.kind === 'gas') a.kind = 'gas'; else if (a.kind === 'comet' && b.kind === 'rock') a.kind = 'rock';
  a.water = a.kind === 'rock' || a.kind === 'comet' ? clamp(wet, 0, 1) : 0; a.touched = a.touched || b.touched;
  a.r = girth(a); shaken(w, a, was.b.r / a.r);
  const out = { x: a.x + at.x / len * a.r, y: a.y + at.y / len * a.r, z: a.z + at.z / len * a.r };
  if (a.kind === 'rock' || a.kind === 'gas') {
    a.T = Math.min(2200, a.T + 45 * B * speed * speed / all);
    a.pits.unshift({ ...toLocal(w, a, at.x / len, at.y / len, at.z / len), s: clamp(1.05 * was.b.r / a.r, 0.08, 0.7), h: 1 }); a.pits.length = Math.min(6, a.pits.length);
    burst(w, { ...a, ...out }, Math.round(clamp(260 * was.b.r / a.r, 14, 150)), flee * 0.8, 2.4, was.b.r);
  } else if (b.kind === 'star' || a.kind !== 'star' && plump(was.b) > 0.2) burst(w, { ...a, ...out }, 130, Math.min(flee * 0.5, 60), 2.5, was.b.r);
  w.fx.push({ what: massive(a) ? 'swallow' : 'hit', ...was, ...out, size: was.b.r, now: a });
  change(w, a);
}
// A body too heavy for its kind becomes the next one.
function change(w, b) {
  if (b.kind === 'gas' && b.m >= IGNITE) { b.kind = 'star'; b.ring = 0; b.pits = []; w.fx.push({ what: 'ignite', a: b, x: b.x, y: b.y, z: b.z, size: b.r * 2 }); }
  if (b.kind === 'star' && b.m >= NOVA) explode(w, b);
  if (b.kind === 'neutron' && b.m >= COLLAPSE) { b.kind = 'hole'; burst(w, b, 200, 55, 3); w.fx.push({ what: 'collapse', a: b, x: b.x, y: b.y, z: b.z, size: b.r * 2 }); }
  b.r = girth(b);
}
function resize(w, b, m) { if (b.like) b.like *= m / b.m; b.m = m; b.touched = w.touched = true; change(w, b); }

// ---- How a body is turned: a tilted axis and a day. Draw and craters must agree. ----
// way: how far it has turned. lock: the body it always shows the same side to, as moons do; then the spin is its round.
// w.calm: the most one may turn in a unit of time, or at a fast pace a globe would only flicker.
const turned = b => b.way;
function spinOn(w, b, h) {
  const p = b.lock && b.lock === b.parent && byId(w, b.lock); if (!p) { const s = w.calm || Infinity; b.way = (b.way + clamp(b.spin, -s, s) * h) % TAU; return; }
  const x = p.x - b.x, z = p.z - b.z; b.way = Math.atan2(-z, x); b.spin = (z * (b.vx - p.vx) - x * (b.vz - p.vz)) / -Math.max(x * x + z * z, 1e-9);
}
function toLocal(w, b, x, y, z) {   // world direction to the surface's own; undoes tilt (about z), then the day (about y)
  const c = Math.cos(b.tilt), s = Math.sin(b.tilt), x1 = x * c + y * s, y1 = -x * s + y * c, a = turned(b), ca = Math.cos(a), sa = Math.sin(a);
  return { x: x1 * ca - z * sa, y: y1, z: x1 * sa + z * ca };
}

// ---- Time ----
const X = new Float64Array(MAX + 1), Y = X.slice(), Z = X.slice(), M = X.slice(), AX = X.slice(), AY = X.slice(), AZ = X.slice(), SIZES = X.slice(), EATS = X.slice(), TORN = X.slice();
// ---- Life: grows while the seas are liquid, dies within two years when they are not, at once on lava; in between it waits ----
function live(w, b, years) {
  const was = b.life, wet = b.kind === 'rock' && b.water > 0.1;
  if (wet && b.T > 0 && b.T < 60) b.life = Math.min(OLD, was + years); else if (was && (!wet || b.T < -15 || b.T > 75)) b.life = b.T > 700 ? 0 : Math.max(0, was - years * 20);
  const what = !b.life && was ? 'dead' : was < GREEN && b.life >= GREEN ? 'life' : was < CITY && b.life >= CITY ? 'city' : ''; if (what) w.fx.push({ what, a: b });
}
// What a crash does to it: a big one ends it, a small one puts the lights out.
function shaken(w, a, size) { if (!a.life) return; const big = a.kind !== 'rock' || size > 0.35; if (big || a.life >= CITY) w.fx.push({ what: big ? 'dead' : 'dark', a }); a.life = big ? 0 : Math.min(a.life, CITY - 2); }

// ---- A star's explosion: its shell runs out, slower and slower, and reaches each body once ----
const shell = age => age <= 0 ? 0 : 260 * (1 - Math.exp(-age / 8)), CLOUD = 20 * YEAR;
function explode(w, b) {
  const m = b.m; w.blasts.push({ id: b.id, x: b.x, y: b.y, z: b.z, t: w.t, m, seen: Object.fromEntries(w.bodies.map(o => [o.id, 1])) }); w.blasts = w.blasts.slice(-3); burst(w, b, 500, 30, 14, b.r);
  b.kind = m >= HEAVY ? 'hole' : 'neutron'; b.m = m * (m >= HEAVY ? 0.4 : 0.2); delete b.like; delete b.big; delete b.lum;
  w.fx.push({ what: 'nova', a: b, x: b.x, y: b.y, z: b.z, size: girth(b) });
}
// seen: 1 for a body still outside the shell, 2 for one it has reached. Planets fly out along with it, so places alone would
// count one twice or never; a body made inside the shell is in neither and is left alone.
function shock(w) {
  for (const q of w.blasts) { const seen = q.seen ||= {}, to = shell(w.t - q.t); for (const b of [...w.bodies]) { const d = gap(b, q); if (b.id === q.id || massive(b) || seen[b.id] === 2) continue; if (d > to) seen[b.id] = 1; else if (seen[b.id]) { seen[b.id] = 2; scorch(w, b, q, d); } } }
  w.blasts = w.blasts.filter(q => w.t - q.t < CLOUD);
}
function scorch(w, b, q, d) {
  const s = q.m / NOVA * (60 / d) ** 2, v = Math.min(6, s * 1.2);
  if (little(b) && s > 1.5) { w.bodies.splice(w.bodies.indexOf(b), 1); burst(w, b, 40, 12, 4); w.fx.push({ what: 'gone', a: b }); return; }
  for (const k of ['x', 'y', 'z']) b['v' + k] += (b[k] - q[k]) / d * v;
  b.T = Math.min(2200, b.T + 900 * s);
  if (b.kind === 'gas') { b.m *= 1 - Math.min(0.5, s * 0.06); b.r = girth(b); burst(w, b, 60, 10, 4); }
  else if (b.water > 0) { b.water *= Math.exp(-s * 0.8); if (b.water < 0.02) { b.water = 0; w.fx.push({ what: 'dry', a: b }); } }
}

// Sets every body's acceleration. Returns how tight the closest pair is, for the length of the step, and whether
// any pair is within `reach` of touching. Plain number arrays: on a phone this is most of the work.
function pull(w, reach = 0) {
  const B = w.bodies, n = B.length, wide = hazy(w.scene) || B.some(b => b.wide); let tight = Infinity, near = false;
  for (let i = 0; i < n; i++) { const b = B[i]; X[i] = b.x; Y[i] = b.y; Z[i] = b.z; M[i] = weight(w, b); SIZES[i] = (wide ? plump(b) : b.r) + reach / 2; EATS[i] = b.kind === 'hole' ? Math.cbrt(M[i]) : 0; TORN[i] = soft(b) ? TEAR * bulk(w, b) / Math.cbrt(M[i]) : 0; AX[i] = AY[i] = AZ[i] = 0; }
  for (let i = 0; i < n; i++) {
    const xi = X[i], yi = Y[i], zi = Z[i], mi = M[i], ri = SIZES[i]; let ax = AX[i], ay = AY[i], az = AZ[i];
    for (let j = i + 1; j < n; j++) {
      const x = X[j] - xi, y = Y[j] - yi, z = Z[j] - zi, mj = M[j], d = x * x + y * y + z * z, q = Math.max(d, 1e-4), c = q * Math.sqrt(q), f = G / c, fi = f * mi, fj = f * mj, R = ri + SIZES[j] + EATS[i] * TORN[j] + EATS[j] * TORN[i], t = c / (mi + mj);
      ax += x * fj; ay += y * fj; az += z * fj; AX[j] -= x * fi; AY[j] -= y * fi; AZ[j] -= z * fi;
      if (t < tight) tight = t; if (d < R * R) near = true;
    }
    const b = B[i]; b.ax = ax; b.ay = ay; b.az = az;
  }
  return { tight, near };
}
function kick(w, h) { for (const b of w.bodies) { b.vx += b.ax * h; b.vy += b.ay * h; b.vz += b.az * h; } }
// A world whose bodies got a speed of their own (one star of a pair taken away, say) sails off for ever. It is moved back to the middle
// now and then, all of it at once: far off, numbers are too coarse for moons. The eye goes along, as its place is told from a body.
function recentre(w) {
  const top = heaviest(w); if (!top || Math.hypot(top.x, top.y, top.z) < edgeOf(w) / 2) return; const { x, y, z } = top, d = w.dust;
  for (const o of [...w.bodies, ...w.blasts, ...w.fx]) if (Number.isFinite(o.x)) { o.x -= x; o.y -= y; o.z -= z; }
  for (let i = 0; i < d.n * 3; i += 3) { d.at[i] -= x; d.at[i + 1] -= y; d.at[i + 2] -= z; }
}
// Moves the world on by dt. Close meetings are taken in shorter steps (45 a round or more), but never endlessly short.
function step(w, dt, longest = STEP) {
  if (!w.ghost) recentre(w);
  let left = dt, spent = 0, { tight } = pull(w);
  for (; left > 1e-9; spent++) {
    const h = Math.min(left, longest, Math.max((w.heavy ? 0.06 : 0.14) * Math.sqrt(tight / G), w.edge ? STEP / 60 : STEP / 12)); left -= h; let top = 0;
    kick(w, h / 2); for (const b of w.bodies) { b.x += b.vx * h; b.y += b.vy * h; b.z += b.vz * h; b.fresh = false; top = Math.max(top, b.vx * b.vx + b.vy * b.vy + b.vz * b.vz); }
    const now = pull(w, Math.sqrt(top) * 2.2 * h); tight = now.tight; kick(w, h / 2); w.t += h; let hit;
    if (now.near) { let n = 0; for (; n < MAX && (hit = firstHit(w, h)); n++) crash(w, hit); if (n) ({ tight } = pull(w)); }
  }
  if (w.scene === 'galaksit') drag(w, dt);
  if (!w.ghost) { moveDust(w, dt); if (w.blasts.length) shock(w); cool(w); const count = dt > 0.03 || (w.beat = (w.beat + 1) % 3) === 0; for (const b of w.bodies) { spinOn(w, b, dt); climate(w, b, dt); if (count) rounds(w, b); } const top = heaviest(w); if (top) w.bodies = w.bodies.filter(b => gap(b, top) < edgeOf(w) || w.bodies.some(o => o.far && gap(o, b) < EDGE)); }
  return spent;
}
// Two galaxies brake in each other's stars, which weigh nothing here, and so end as one.
function drag(w, h) {
  const [a, b] = w.bodies.filter(b => b.kind === 'hole' && !b.made); if (!b || gap(a, b) > 60) return;
  const k = 1 - Math.exp(-h * 0.35), M = a.m + b.m; for (const v of ['vx', 'vy', 'vz']) { const d = (a[v] - b[v]) * k; a[v] -= d * b.m / M; b[v] += d * a.m / M; }
}
// Counts each body's rounds about its ruler.
function rounds(w, b) {
  const p = ruler(w, b); if (!p) { b.parent = 0; return; }
  const c = centre(w, b, p), x = b.x - c.x, z = b.z - c.z, a = Math.atan2(x, z), past = w.t - (b.seen ?? w.t); b.seen = w.t;
  if (b.parent !== p.id) { if (b.lock !== p.id) b.lock = 0; b.parent = p.id; b.turn = 0; b.turns = 0; b.mild = true; b.angle = a; return; }
  const sure = (z * (b.vx - c.vx) - x * (b.vz - c.vz)) / Math.max(x * x + z * z, 1e-9) * past;   // a near moon goes round faster than one looks: then its speed tells
  b.turn += Math.abs(sure) > 1.5 ? sure : Math.atan2(Math.sin(a - b.angle), Math.cos(a - b.angle)); b.angle = a;
  const whole = Math.floor(Math.abs(b.turn) / TAU); if (whole) { b.turn %= TAU; b.turns += whole; b.wide = 0; w.fx.push({ what: 'turn', a: b, p, mild: b.mild }); b.mild = true; }
}
// The path b will take, as steps from the ruler's place: a copy of the world runs ahead. hit: what it meets.
// push: b is there already, and v is what a push adds to its speed.
function foresee(w, b, vx, vz, push, wide = 0) {
  const g = { ...newWorld(), scene: w.scene, heavy: w.heavy, edge: w.edge, ghost: true, t: w.t, next: 1e6, bodies: w.bodies.filter(o => !little(o) || gap(o, b) < 6).map(o => ({ ...o, pits: [] })) };
  const me = push ? byId(g, b.id) : { ...b, pits: [] }, o = round(g, me); me.wide = wide; if (push) shove(g, me, vx, vz); else { launch(g, me, vx, vz, o); g.bodies.push(me); }
  const home = o && o.p, whole = o ? TAU * o.d / o.v : 4, dt = clamp(whole / 120, 0.01, 0.5), at = []; let hit = null;
  for (let i = 0, spent = 0; i < 150 && spent < 1500; i++) {
    const p = home && g.bodies.includes(home) ? home : { x: 0, y: 0, z: 0 }; at.push(me.x - p.x, me.y - p.y, me.z - p.z);
    spent += step(g, dt, Math.max(STEP, whole / 600));
    const met = g.fx.find(f => f.a && f.b && (f.a.id === b.id || f.b.id === b.id)); if (met) { hit = met.a.id === b.id ? met.b.id : met.a.id; break; }
  }
  return { at, hit, home: home ? home.id : 0 };
}

// ---- What the player does to the world ----
// A new body at a place; v from a throw (as seen from the ruler), or none: a round orbit.
function add(w, type, m, x, y, z, v, wide = 0) {
  if (w.bodies.length >= MAX) return null;
  const b = makeBody(w, type, { m, x, y, z, made: true, touched: true, wide }); if (type === 'kaasu' && b.hue < 0.4) b.ring = 1;
  if (v) launch(w, b, v.x, v.z); else orbit(w, b);
  b.T = warmth(w, b); w.bodies.push(b); w.touched = true; change(w, b); const p = ruler(w, b); if (p && !massive(p)) b.lock = p.id; rounds(w, b); spinOn(w, b, 0); return b;
}
// A push adds to the speed of a body and of its moons, which come along.
function shove(w, b, vx, vz) { for (const o of [b, ...moonsOf(w, b)]) { o.vx += vx; o.vz += vz; } b.touched = w.touched = true; }
function carry(w, b, x, y, z, moons) { const d = [x - b.x, y - b.y, z - b.z]; for (const o of [b, ...moons]) { o.x += d[0]; o.y += d[1]; o.z += d[2]; } b.touched = w.touched = true; }
function settle(w, b, moons) { const v = [b.vx, b.vy, b.vz]; w.bodies = w.bodies.filter(o => !moons.includes(o)); orbit(w, b); w.bodies.push(...moons); for (const o of moons) { o.vx += b.vx - v[0]; o.vy += b.vy - v[1]; o.vz += b.vz - v[2]; } b.parent = 0; rounds(w, b); }

// Places that last beside the moons there are (tried round the Earth, Jupiter and Saturn).
// A tap on a body means "a moon for this one": a free spot near it, well inside its own pull.
function moonSpot(w, b) {
  const hill = hillOf(w, b) || plump(b) * 12, R = b.giant ? [9, 13, 18].map(k => k * b.r) : [0.34, 0.12, 0.05].map(k => clamp(hill * k, b.r * 1.4, plump(b) * 9));
  const free = d => Math.min(9, ...w.bodies.filter(o => o !== b && gap(o, b) < hill).map(o => Math.abs(gap(o, b) - d) / d)), d = R.reduce((a, c) => free(c) > free(a) ? c : a), a = w.t * 7 + b.seed * 9;
  return { x: b.x + Math.cos(a) * d, y: b.y, z: b.z + Math.sin(a) * d };
}

// ---- Saving: everything but the passing dust ----
function pack(w) {
  const d = w.dust, stars = []; for (let i = 0; i < d.n; i++) if (d.life[i] === Infinity) stars.push(...d.at.subarray(i * 3, i * 3 + 3), ...d.v.subarray(i * 3, i * 3 + 3));
  return JSON.stringify({ scene: w.scene, heavy: w.heavy, view: w.view, edge: w.edge, t: w.t, next: w.next, touched: w.touched, bodies: w.bodies, blasts: w.blasts, torn: w.torn, stars: stars.map(v => Math.round(v * 10) / 10) }, (k, v) => typeof v === 'number' ? +v.toPrecision(8) : v);
}
function unpack(text) {
  try {
    const s = JSON.parse(text), w = newWorld(s.scene), num = ['x', 'y', 'z', 'vx', 'vy', 'vz', 'm', 'r', 'T', 'water', 'warm', 'seed', 'hue', 'spin', 'tilt', 'id'];
    if (!SCENES[s.scene] || !isFinite(s.t) || !(s.next > 0) || s.bodies.length > MAX || s.bodies.some(b => !(b.kind in SIZE) || !(b.m > 0) || !Array.isArray(b.pits) || num.some(k => !Number.isFinite(b[k])))) return null;
    Object.assign(w, { heavy: s.heavy !== false, view: s.view > 0 ? +s.view : w.view, edge: s.edge > EDGE ? Math.min(+s.edge, 1e8) : undefined, t: s.t, next: s.next, touched: !!s.touched, bodies: s.bodies, blasts: (Array.isArray(s.blasts) ? s.blasts : []).filter(q => q && ['x', 'y', 'z', 't', 'm'].every(k => Number.isFinite(q[k]))),
      torn: (Array.isArray(s.torn) ? s.torn : []).filter(q => q && ['id', 't', 'R', 'M', 'seed', 'like', 'm', 'share'].every(k => Number.isFinite(q[k])) && [q.at, q.v].every(p => Array.isArray(p) && p.length === 3 && p.every(Number.isFinite))).slice(-4) });
    for (const b of w.bodies) b.r = girth(b);   // saved when bodies were larger
    for (const b of w.bodies) if (!Number.isFinite(b.life)) b.life = b.home && b.water > 0.1 && b.T > 0 && b.T < 60 ? OLD : 0;   // saved before there was life
    for (const b of w.bodies) if (!Number.isFinite(b.way)) { const p = byId(w, b.parent); b.way = b.seed * TAU; b.lock = p && !massive(p) ? p.id : 0; b.spin = spins(b.home ? 0.997 : b.kind === 'star' ? 25 : b.kind === 'gas' ? 0.45 : 0.5 + b.seed); }   // saved when days were months long
    for (let i = 0; i + 5 < s.stars.length; i += 6) puff(w, ...s.stars.slice(i, i + 6), Infinity, 0);
    recentre(w); return w;
  } catch (e) { return null; }
}

// ---- The starting scenes: view is how far the camera stands ----
const at = (w, type, a, turn, o) => { const b = makeBody(w, type, { x: Math.cos(turn) * a, z: Math.sin(turn) * a, ...o }); orbit(w, b); w.bodies.push(b); return b; };
const moon = (w, p, a, turn, o, type = 'kuu') => { const b = makeBody(w, type, { x: p.x + Math.cos(turn) * a, y: p.y, z: p.z + Math.sin(turn) * a, tilt: 0, lock: massive(p) ? 0 : p.id, ...o }), m = weight(w, p), v = Math.sqrt(G * (m + weight(w, b)) / a); launch(w, b, Math.sin(turn) * v, -Math.cos(turn) * v, { c: { ...p, m, all: [p] } }); w.bodies.push(b); };
const SCENES = {
  // True distances, sizes, masses and pulls; warm makes the warmth true as well.
  aurinko: { name: 'Aurinkokunta', icon: '☀️', view: 240, make(w) {
    w.bodies.push(makeBody(w, 'tahti', { m: 2000, name: 'Aurinko' }));
    at(w, 'kivi', 15.5, 0.5, { m: 0.3, big: 0.65, spin: spins(58.6), name: 'Merkurius', warm: -8, hue: 0.4, tilt: 0 });
    at(w, 'kivi', 28.9, 2.4, { m: 1.6, spin: spins(-243), name: 'Venus', warm: 409, hue: 0.2, seed: 0.3, air: 1 });
    const maa = at(w, 'vesi', 40, 4.1, { spin: spins(0.997), name: 'Maa', home: true, tilt: 0.41, seed: 0.37 });
    at(w, 'kivi', 61, 5.6, { m: 0.26, spin: spins(1.026), name: 'Mars', warm: -16, hue: 0.03, tilt: 0.44, seed: 0.62 });
    const jup = at(w, 'kaasu', 208, 1.2, { m: 4, spin: spins(0.414), name: 'Jupiter', warm: 43, hue: 0.05, tilt: 0.05 }), sat = at(w, 'kaasu', 383, 3.3, { m: 1.2, big: 1.26, spin: spins(0.444), name: 'Saturnus', warm: 44, hue: 0.2, ring: 1, tilt: 0.46 });
    at(w, 'kaasu', 769, 5.1, { m: 0.183, spin: spins(-0.718), name: 'Uranus', warm: 12, hue: 0.55, tilt: 1.6 }); at(w, 'kaasu', 1203, 0.1, { m: 0.216, big: 0.92, spin: spins(0.671), name: 'Neptunus', warm: 21, hue: 0.7, tilt: 0.49 });
    moon(w, maa, 0.1028, 1, { name: 'Kuu', m: 0.0194 }); for (const [name, a, turn, m, hue] of [['Io', 0.1128, 1, 0.023, 0.15], ['Europa', 0.1794, 3, 0.013, 0.6], ['Ganymedes', 0.2862, 5, 0.085, 0.1], ['Kallisto', 0.5034, 0, 0.062, 0.05]]) moon(w, jup, a, turn, { name, m, hue }); moon(w, sat, 0.3267, 0, { name: 'Titan', m: 0.079, hue: 0.1 });
  } },
  kaksoset: { name: 'Kaksoistähti', icon: '🌗', view: 150, make(w) {
    w.bodies.push(makeBody(w, 'tahti', { m: 1500 })); at(w, 'tahti', 12, 0, { m: 900 });
    for (const b of w.bodies) rounds(w, b);
    at(w, 'vesi', 42, 1); at(w, 'kivi', 62, 3.5); moon(w, at(w, 'kaasu', 95, 5, { m: 5, ring: 1 }), 2, 0);
  } },
  synty: { name: 'Planeettojen synty', icon: '🌪️', view: 170, make(w, R = rng(Math.random() * 1e9), o) {
    w.bodies.push(makeBody(w, 'tahti', { m: 2000, ...o }));
    for (let i = 0; i < 48; i++) { const b = at(w, 'kivi', 18 + 62 * Math.sqrt((i + R()) / 48), R() * TAU, { m: 0.25 + R() * 0.9, water: R() < 0.5 ? 0.5 : 0, T: 700 }), k = 0.9 + R() * 0.2; b.vx *= k; b.vz *= k; b.vx += (R() - 0.5) * 3; b.vz += (R() - 0.5) * 3; }
  } },
  galaksit: { name: 'Galaksien törmäys', icon: '🌌', view: 260, make(w) {
    for (const [x, z, vx, vz, m, lean] of [[-75, -24, 6, 0, 5000, 0.35], [75, 24, -8, 0, 4000, -0.9]]) {
      const b = makeBody(w, 'aukko', { m, x, z, vx, vz, name: x < 0 ? 'Linnunrata' : 'Andromeda' }), R = rng(m); w.bodies.push(b);
      for (let i = 0; i < 1300; i++) { const d = 4 + 48 * Math.pow(R(), 1.25), a = Math.floor(R() * 2) * Math.PI + d * 0.09 + (R() - 0.5) * 1.3, v = Math.sqrt(G * m / d), c = Math.cos(lean), s = Math.sin(lean), px = Math.cos(a) * d, pz = Math.sin(a) * d, ux = Math.sin(a) * v, uz = -Math.cos(a) * v, h = (R() - 0.5) * 2; puff(w, x + px * c - h * s, px * s + h * c, z + pz, vx + ux * c, ux * s, vz + uz, Infinity, 0); }
    }
  } },
  repeama: { name: 'Musta aukko repii tähden', icon: '🕳️', view: 70, make(w) {   // the star comes too near in a few seconds
    w.bodies.push(makeBody(w, 'aukko', { m: 20000 })); at(w, 'kivi', 48, 2); at(w, 'vesi', 66, 4); w.bodies.push(makeBody(w, 'tahti', { m: 2000, x: 6, z: -30, vz: 60 }));
  } },
  tyhja: { name: 'Tyhjä avaruus', icon: '✨', view: 120, make() {} },
  tahti: { view: 190 },   // a system of the star map (stars.js); not in the menu
};
function startScene(name) {
  const w = newWorld(name); SCENES[name].make(w); return start(w);
}
function start(w) {
  let m = 0; const v = { x: 0, z: 0 };
  for (const b of w.bodies) { const k = weight(w, b); m += k; v.x += b.vx * k; v.z += b.vz * k; }
  for (const b of w.bodies) { b.vx -= v.x / m; b.vz -= v.z / m; if (w.scene !== 'synty') b.T = warmth(w, b); rounds(w, b); spinOn(w, b, 0); }
  return w;
}
