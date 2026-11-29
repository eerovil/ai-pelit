'use strict';
// Möhkäle (#605): the rules in plain numbers, no drawing. A voxel rock seen from the side, gravity
// pulling down; one cell is one unit, y grows downwards. ui.js drives it, draw.js draws it.

const GW = 96, GH = 84;            // the grid's columns and rows
const ROCK_CX = 48, ROCK_CY = 46;  // the rock's centre
const ROCK_RX = 40, ROCK_RY = 30;  // its half width and half height before the lumps
const DAYS = 30;                   // it hits Earth on the night after day 30
const BREAK_AT = 0.15;             // it breaks up once only this share of its mass is left
const STEP = 1 / 120;              // the physics step, seconds
const GRAV = 18;                   // cells / s²
const WALK = 4.6;                  // walking speed, cells / s
const JET = 32;                    // the jetpack's push at level 0, cells / s²
const MW = 0.76, MH = 0.9;         // the miner's box: one cell is enough for a tunnel
const LANDER_W = 2.6, LANDER_H = 2.4;
const LOST_BELOW = GH + 14;        // falling this far below the grid is falling into space
const BLAST_NIGHT = 2.6, BLAST_DAY = 2.1; // a gun crater's radius, cells

// Block types; 0 is empty. Harder blocks take longer, deeper ore is worth more.
const BLOCKS = [
  null,
  { id: 'kivi', name: 'Kivi', hard: 1, value: 0, color: '#6f655b', dark: '#4f4740' },
  { id: 'rauta', name: 'Rauta', hard: 1.4, value: 8, color: '#a65a3e', dark: '#6e3a28' },
  { id: 'kupari', name: 'Kupari', hard: 1.8, value: 14, color: '#d4803c', dark: '#8f5223' },
  { id: 'hopea', name: 'Hopea', hard: 2.4, value: 22, color: '#d5dee3', dark: '#8d999f' },
  { id: 'kulta', name: 'Kulta', hard: 3, value: 34, color: '#f4c84e', dark: '#a8811f' },
  { id: 'kide', name: 'Ydinkide', hard: 4.5, value: 60, color: '#72f3ff', dark: '#2b9fb0' },
];
// Ore veins: how many, how deep (0 = the centre, 1 = the surface) and how big.
const VEINS = [
  { type: 2, n: 90, q: [0.3, 0.97], size: [4, 9] },
  { type: 3, n: 65, q: [0.22, 0.8], size: [3, 7] },
  { type: 4, n: 45, q: [0.12, 0.6], size: [3, 6] },
  { type: 5, n: 30, q: [0.04, 0.42], size: [2, 5] },
  { type: 6, n: 16, q: [0, 0.2], size: [2, 4] },
];

// What the shop sells, level by level; level 0 is what a new run starts with.
const UPGRADES = [
  { id: 'tool', name: 'Työkalu', icon: '⛏', price: [0, 200, 650, 1700, 4000],
    levels: ['Hakku', 'Moukari', 'Pora', 'Laserpora', 'Plasmaleikkuri'], power: [2.2, 3.2, 4.6, 6.6, 9] },
  { id: 'air', name: 'Happi', icon: '🫧', price: [0, 150, 400, 900, 1900], secs: [50, 62, 75, 90, 110] },
  { id: 'bag', name: 'Lastitila', icon: '🎒', price: [0, 120, 330, 750, 1500], cap: [12, 20, 30, 44, 64] },
  { id: 'jet', name: 'Suihkureppu', icon: '🔥', price: [0, 160, 500, 1100], mult: [1, 1.3, 1.6, 2] },
  { id: 'ref', name: 'Jalostamo', icon: '⚗️', price: [0, 450, 1200, 2600], bonus: [0, 0.2, 0.4, 0.65] },
  { id: 'guns', name: 'Aluksen tykit', icon: '💥', price: [0, 300, 900, 2200, 4500, 8000], shots: [0, 3, 6, 10, 15, 22] },
];
const UP = {};
for (const u of UPGRADES) UP[u.id] = u;

function mulberry(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---- The grid ----

let grid = new Uint8Array(GW * GH);
function cell(x, y) { return x < 0 || y < 0 || x >= GW || y >= GH ? 0 : grid[y * GW + x]; }
function solid(x, y) { return cell(x, y) > 0; }

function makeRock(seed) {
  const r = mulberry(seed), g = new Uint8Array(GW * GH);
  const ph = [r() * 6.28, r() * 6.28, r() * 6.28, r() * 6.28];
  const edge = a => 1 + 0.07 * Math.sin(3 * a + ph[0]) + 0.05 * Math.sin(5 * a + ph[1]) +
    0.03 * Math.sin(9 * a + ph[2]) + 0.02 * Math.sin(14 * a + ph[3]);
  const depth = (x, y) => {
    const dx = (x + 0.5 - ROCK_CX) / ROCK_RX, dy = (y + 0.5 - ROCK_CY) / ROCK_RY;
    return Math.hypot(dx, dy) / edge(Math.atan2(dy, dx));
  };
  for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) if (depth(x, y) <= 1) g[y * GW + x] = 1;
  // A few old craters on the surface.
  for (let i = 0; i < 9; i++) {
    const a = r() * 6.28, cr = 2 + r() * 3.5;
    const ex = ROCK_CX + Math.cos(a) * ROCK_RX * edge(a), ey = ROCK_CY + Math.sin(a) * ROCK_RY * edge(a);
    for (let y = Math.floor(ey - cr); y <= ey + cr; y++) for (let x = Math.floor(ex - cr); x <= ex + cr; x++)
      if (x >= 0 && y >= 0 && x < GW && y < GH && Math.hypot(x + 0.5 - ex, y + 0.5 - ey) <= cr) g[y * GW + x] = 0;
  }
  for (const v of VEINS) {
    for (let i = 0, tries = 0; i < v.n && tries < v.n * 40; tries++) {
      const x0 = Math.floor(r() * GW), y0 = Math.floor(r() * GH);
      const q = depth(x0, y0);
      if (!g[y0 * GW + x0] || q < v.q[0] || q > v.q[1]) continue;
      i++;
      let x = x0, y = y0;
      const n = v.size[0] + Math.floor(r() * (v.size[1] - v.size[0] + 1));
      for (let k = 0; k < n; k++) {
        if (x >= 0 && y >= 0 && x < GW && y < GH && g[y * GW + x]) g[y * GW + x] = v.type;
        const d = Math.floor(r() * 4);
        x += d === 0 ? 1 : d === 1 ? -1 : 0; y += d === 2 ? 1 : d === 3 ? -1 : 0;
      }
    }
  }
  return g;
}

function countMass() { let n = 0; for (let i = 0; i < grid.length; i++) if (grid[i]) n++; return n; }

// ---- The run ----

// The whole run: everything a save needs. dive is the day in progress (null between days).
let G = null;
// What the thumbs do: the stick (-1..1, up is negative sy) and the dig button.
const ctl = { sx: 0, sy: 0, dig: false };
// Things that only draw (cleared and refilled by the game, never saved).
let debris = [], sparks = [], shells = [], events = [];

function newRun(seed) {
  seed = seed === undefined ? Math.floor(Math.random() * 2 ** 31) : seed;
  grid = makeRock(seed);
  G = { v: 1, seed, day: 1, phase: 'shop', massStart: countMass(), mass: 0, money: 0, earned: 0,
    up: { tool: 0, air: 0, bag: 0, jet: 0, ref: 0, guns: 0 }, dive: null, report: null, result: null };
  G.mass = G.massStart;
  debris = []; sparks = []; shells = [];
  return G;
}

// The day's ore price, 80-125 % of the base, the same for a run's seed every time.
function priceOf(day) { return Math.round((0.8 + 0.45 * mulberry(G.seed * 31 + day * 977)()) * 100) / 100; }
function airSecs() { return UP.air.secs[G.up.air]; }
function bagCap() { return UP.bag.cap[G.up.bag]; }
function toolPower() { return UP.tool.power[G.up.tool]; }
function jetMult() { return UP.jet.mult[G.up.jet]; }
function shareLeft() { return G.mass / G.massStart; }
function priceNext(id) { const u = UP[id], l = G.up[id] + 1; return l < u.price.length ? u.price[l] : null; }
function buy(id) {
  const p = priceNext(id);
  if (p === null || G.money < p || G.phase !== 'shop') return false;
  G.money -= p; G.up[id]++;
  return true;
}

// The column the lander comes down on: the top of the rock nearest above its centre.
function landingSpot() {
  for (let off = 0; off < GW / 2; off++) {
    for (const x of [ROCK_CX + off, ROCK_CX - 1 - off]) {
      for (let y = 0; y < GH; y++) {
        if (solid(x, y)) {
          // The lander's thrusters blow its pad clear: nothing is left above the miner's column
          // within the lander's width, so the miner stands on the rock inside it.
          for (let dx = -1; dx <= 1; dx++) for (let yy = Math.max(0, y - 4); yy < y; yy++) removeCell(x + dx, yy, 'pad');
          return { x: x + 0.5, y };
        }
      }
    }
  }
  return { x: ROCK_CX, y: ROCK_CY };
}

function startDay() {
  const l = landingSpot();
  G.phase = 'dive'; G.report = null;
  G.dive = { x: l.x, y: l.y, vx: 0, vy: 0, ground: true, face: 1, air: airSecs(), t: 0,
    cargo: [0, 0, 0, 0, 0, 0, 0], lx: l.x, ly: l.y, dig: null, stun: 0, shellIn: shellGap() * 0.6, warned: false };
  debris = []; shells = [];
}

function cargoCount(d) { let n = 0; for (let i = 2; i < d.cargo.length; i++) n += d.cargo[i]; return n; }
function cargoValue(cargo) { let v = 0; for (let i = 2; i < cargo.length; i++) v += cargo[i] * BLOCKS[i].value; return v; }
function inLander(d) { return Math.abs(d.x - d.lx) < LANDER_W / 2 && d.y > d.ly - LANDER_H - 0.2 && d.y <= d.ly + 0.3; }

// ---- Breaking blocks ----

function removeCell(x, y, why) {
  const t = cell(x, y);
  if (!t) return 0;
  grid[y * GW + x] = 0;
  G.mass--;
  events.push({ kind: 'cell', x, y, t, why });
  return t;
}

// Cutting a small piece loose from the rock sends it drifting off: it counts as destroyed and its
// ore is lost. Pieces are 4-connected; a big one (over LOOSE_MAX cells) stays where it is, so one
// shaft through the rock does not throw half of it away.
const LOOSE_MAX = 150;
const _lab = new Int32Array(GW * GH);
function detach() {
  _lab.fill(0);
  const comps = [];
  const stack = [];
  for (let i = 0; i < grid.length; i++) {
    if (!grid[i] || _lab[i]) continue;
    const id = comps.length + 1, cells = [];
    _lab[i] = id; stack.push(i);
    while (stack.length) {
      const j = stack.pop(); cells.push(j);
      const x = j % GW, y = (j - x) / GW;
      if (x > 0 && grid[j - 1] && !_lab[j - 1]) { _lab[j - 1] = id; stack.push(j - 1); }
      if (x < GW - 1 && grid[j + 1] && !_lab[j + 1]) { _lab[j + 1] = id; stack.push(j + 1); }
      if (y > 0 && grid[j - GW] && !_lab[j - GW]) { _lab[j - GW] = id; stack.push(j - GW); }
      if (y < GH - 1 && grid[j + GW] && !_lab[j + GW]) { _lab[j + GW] = id; stack.push(j + GW); }
    }
    comps.push(cells);
  }
  if (comps.length < 2) return 0;
  let big = 0;
  for (let k = 1; k < comps.length; k++) if (comps[k].length > comps[big].length) big = k;
  let n = 0;
  for (let k = 0; k < comps.length; k++) {
    if (k === big || comps[k].length > LOOSE_MAX) continue;
    const piece = [];
    let sx = 0, sy = 0;
    for (const j of comps[k]) {
      const x = j % GW, y = (j - x) / GW;
      piece.push({ x, y, t: grid[j] }); sx += x + 0.5; sy += y + 0.5;
      grid[j] = 0; G.mass--; n++;
    }
    sx /= piece.length; sy /= piece.length;
    const a = Math.atan2(sy - ROCK_CY, sx - ROCK_CX);
    debris.push({ cells: piece, cx: sx, cy: sy, ox: 0, oy: 0, vx: Math.cos(a) * 2.2, vy: Math.sin(a) * 2.2,
      rot: 0, vr: (Math.random() - 0.5) * 1.2, age: 0 });
    events.push({ kind: 'piece', n: piece.length, cells: piece });
  }
  return n;
}

// A gun's shell bursts on the rock's surface: everything inside the radius goes, ore with it.
function blast(cx, cy, rad, why) {
  let n = 0;
  for (let y = Math.floor(cy - rad); y <= cy + rad; y++) for (let x = Math.floor(cx - rad); x <= cx + rad; x++)
    if (solid(x, y) && Math.hypot(x + 0.5 - cx, y + 0.5 - cy) <= rad) { removeCell(x, y, why); n++; }
  return n;
}

// Where a shell coming in at angle a (from the rock's centre outwards) first meets the rock.
function surfaceAt(a) {
  const dx = Math.cos(a), dy = Math.sin(a);
  for (let s = 70; s > 0; s -= 0.5) {
    const x = ROCK_CX + dx * s, y = ROCK_CY + dy * s;
    if (solid(Math.floor(x), Math.floor(y))) return { x, y };
  }
  return null;
}

function shellGap() { const n = UP.guns.shots[G.up.guns]; return n ? 70 / n : Infinity; }

// ---- One physics step of the dive ----

function hits(px, py) {
  const x0 = Math.floor(px - MW / 2), x1 = Math.floor(px + MW / 2 - 1e-6);
  const y0 = Math.floor(py - MH), y1 = Math.floor(py - 1e-6);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (solid(x, y)) return true;
  return false;
}

// The cell the miner digs: the way the stick points, down when it is still.
function digDir() {
  const ax = Math.abs(ctl.sx), ay = Math.abs(ctl.sy);
  if (ax < 0.4 && ay < 0.4) return 'down';
  if (ax >= ay) return ctl.sx > 0 ? 'right' : 'left';
  return ctl.sy > 0 ? 'down' : 'up';
}
function digTarget(d, dir) {
  const cx = Math.floor(d.x);
  if (dir === 'down' || dir === 'up') {
    const y = dir === 'down' ? Math.floor(d.y + 0.05) : Math.floor(d.y - MH - 0.05);
    // Straddling two cells, take the one under (over) more of the miner first.
    const other = d.x - cx < 0.5 ? cx - 1 : cx + 1;
    for (const x of [cx, other]) if (solid(x, y) && Math.abs(x + 0.5 - d.x) < 0.5 + MW / 2) return { x, y };
    return null;
  }
  const x = dir === 'right' ? Math.floor(d.x + MW / 2 + 0.05) : Math.floor(d.x - MW / 2 - 0.05);
  for (const y of [Math.floor(d.y - MH / 2), Math.floor(d.y - 0.05), Math.floor(d.y - MH + 0.05)]) if (solid(x, y)) return { x, y };
  return null;
}

function dig(d, dt) {
  if (!ctl.dig || d.stun > 0) { d.dig = null; return; }
  const dir = digDir();
  if (dir === 'left') d.face = -1; else if (dir === 'right') d.face = 1;
  const tg = digTarget(d, dir);
  if (!tg) { d.dig = { dir, x: null, y: null, p: 0 }; return; }
  if (!d.dig || d.dig.x !== tg.x || d.dig.y !== tg.y) d.dig = { dir, x: tg.x, y: tg.y, p: 0 };
  d.dig.dir = dir;
  d.dig.p += toolPower() * dt / BLOCKS[cell(tg.x, tg.y)].hard;
  if (d.dig.p < 1) return;
  const wide = G.up.tool >= 4 ? (dir === 'left' || dir === 'right' ? [[0, -1], [0, 1]] : [[-1, 0], [1, 0]]) : [];
  for (const [ox, oy] of [[0, 0]].concat(wide)) {
    const x = tg.x + ox, y = tg.y + oy, t = cell(x, y);
    if (!t) continue;
    removeCell(x, y, 'dig');
    if (t >= 2) {
      if (cargoCount(d) < bagCap()) { d.cargo[t]++; events.push({ kind: 'ore', t }); }
      else events.push({ kind: 'full', t });
    }
  }
  d.dig = null;
}

function moveMiner(d, dt) {
  const stunned = d.stun > 0;
  const sx = stunned ? 0 : ctl.sx, sy = stunned ? 0 : ctl.sy;
  const target = sx * WALK;
  const acc = d.ground ? 34 : 14;
  if (Math.abs(sx) > 0.15) d.face = sx > 0 ? 1 : -1;
  d.vx += Math.max(-acc * dt, Math.min(acc * dt, target - d.vx));
  d.jet = sy < -0.3;
  let ay = GRAV;
  if (d.jet) ay -= JET * jetMult() * Math.min(1, (-sy - 0.3) / 0.5 + 0.4);
  d.vy = Math.max(-7.5 * jetMult(), Math.min(15, d.vy + ay * dt));
  // Across: stop at a wall, or climb a one-cell step when walking.
  let nx = d.x + d.vx * dt;
  if (hits(nx, d.y)) {
    if (d.ground && !hits(nx, d.y - 1) && !hits(d.x, d.y - 1)) { d.y -= 1; d.x = nx; d.climb = 1; }
    else {
      nx = d.vx > 0 ? Math.floor(nx + MW / 2) - MW / 2 - 1e-4 : Math.floor(nx - MW / 2) + 1 + MW / 2 + 1e-4;
      if (!hits(nx, d.y)) d.x = nx;
      d.vx = 0;
    }
  } else d.x = nx;
  // Up and down.
  let ny = d.y + d.vy * dt;
  d.ground = false;
  if (hits(d.x, ny)) {
    if (d.vy > 0) { ny = Math.floor(ny); if (!hits(d.x, ny)) d.y = ny; d.ground = true; }
    else { ny = Math.floor(ny - MH) + 1 + MH + 1e-4; if (!hits(d.x, ny)) d.y = ny; }
    d.vy = 0;
  } else d.y = ny;
  if (d.y < -24) { d.y = -24; d.vy = Math.max(0, d.vy); }
  if (d.climb) d.climb = Math.max(0, d.climb - dt * 8);
}

function shellStep(d, dt) {
  d.shellIn -= dt;
  if (d.shellIn <= 0) {
    d.shellIn = shellGap() * (0.6 + Math.random() * 0.8);
    // Shells come from the ship above: they land on the upper half of the rock.
    const s = surfaceAt(-Math.PI * (0.1 + Math.random() * 0.8));
    if (s) shells.push({ x: s.x, y: s.y, t: 0, fall: 0.7 });
  }
  for (const s of shells) {
    s.t += dt;
    if (s.t >= s.fall && !s.done) {
      s.done = true;
      blast(s.x, s.y, BLAST_DAY, 'gun');
      events.push({ kind: 'boom', x: s.x, y: s.y });
      const dist = Math.hypot(d.x - s.x, d.y - MH / 2 - s.y);
      if (dist < BLAST_DAY + 1.5) {
        // Too close: knocked back and dazed for a moment, never hurt.
        const a = Math.atan2(d.y - MH / 2 - s.y, d.x - s.x);
        d.vx += Math.cos(a) * 7; d.vy += Math.sin(a) * 7 - 3; d.stun = 0.8;
        events.push({ kind: 'dazed' });
      }
    }
  }
  shells = shells.filter(s => s.t < s.fall + 0.6);
}

// One step of the day: the miner moves and digs, the air runs down, the ship's guns fire, loose
// pieces drift off. Returns 'out' (air gone), 'space' (fell off), 'broken' (the rock broke up) or null.
function step(dt) {
  if (!G || G.phase !== 'dive') return null;
  const d = G.dive;
  d.t += dt;
  d.stun = Math.max(0, d.stun - dt);
  moveMiner(d, dt);
  const before = G.mass;
  dig(d, dt);
  if (UP.guns.shots[G.up.guns]) shellStep(d, dt);
  if (G.mass !== before) detach();
  for (const p of debris) { p.age += dt; p.vy += 1.2 * dt; p.ox += p.vx * dt; p.oy += p.vy * dt; p.rot += p.vr * dt; }
  debris = debris.filter(p => p.age < 5);
  // Air runs only outside the lander.
  if (!inLander(d)) d.air = Math.max(0, d.air - dt);
  if (shareLeft() <= BREAK_AT) return 'broken';
  if (d.air <= 0) return 'out';
  if (d.y > LOST_BELOW) return 'space';
  return null;
}

// The day ends: sell what came home, the guns fire through the night, and the run goes on to
// the shop, or ends. why: 'home' (flew off with the cargo), 'out', 'space' or 'broken'.
function endDay(why) {
  const d = G.dive, rep = { day: G.day, why, sold: 0, cargo: d.cargo.slice(), price: priceOf(G.day), night: 0, pieces: 0 };
  if (why === 'home' || why === 'broken') {
    rep.sold = Math.round(cargoValue(d.cargo) * rep.price * (1 + UP.ref.bonus[G.up.ref]));
    G.money += rep.sold; G.earned += rep.sold;
  }
  G.dive = null;
  if (why !== 'broken') {
    // The night: every gun fires its shells into the rock, from all sides.
    const n = UP.guns.shots[G.up.guns], m0 = G.mass;
    const r = mulberry(G.seed * 7 + G.day * 131);
    for (let i = 0; i < n; i++) {
      const s = surfaceAt(r() * Math.PI * 2);
      if (s) blast(s.x, s.y, BLAST_NIGHT, 'night');
      rep.pieces += detach() ? 1 : 0;
    }
    rep.night = m0 - G.mass;
  }
  G.report = rep;
  if (shareLeft() <= BREAK_AT) return finish(true);
  if (G.day >= DAYS) return finish(false);
  G.day++;
  G.phase = 'shop';
  return G.phase;
}

function scoreOf(won) { return G.earned + (won ? 1000 + (DAYS - G.day) * 400 : 0); }
function finish(won) {
  G.phase = 'end';
  G.result = { won, day: G.day, score: scoreOf(won), share: shareLeft() };
  return G.phase;
}

// ---- Saves ----

function encodeGrid() { let s = ''; for (let i = 0; i < grid.length; i++) s += grid[i]; return s; }
function decodeGrid(s) {
  const g = new Uint8Array(GW * GH);
  if (typeof s !== 'string' || s.length !== GW * GH) return null;
  for (let i = 0; i < s.length; i++) { const v = s.charCodeAt(i) - 48; if (v < 0 || v >= BLOCKS.length) return null; g[i] = v; }
  return g;
}
function snapshot() { return Object.assign({}, G, { grid: encodeGrid() }); }
function restore(o) {
  if (!o || o.v !== 1 || !o.up || !(o.day >= 1 && o.day <= DAYS)) return false;
  const g = decodeGrid(o.grid);
  if (!g || !['dive', 'shop'].includes(o.phase)) return false;
  grid = g;
  G = Object.assign({}, o);
  delete G.grid;
  G.mass = countMass();
  debris = []; sparks = []; shells = [];
  if (G.phase === 'dive' && !G.dive) startDay();
  return true;
}
