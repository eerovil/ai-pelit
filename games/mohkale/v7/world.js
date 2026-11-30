'use strict';
// Möhkäle (#605): the rules in plain numbers, no drawing. A voxel rock seen from the side, gravity
// pulling toward its centre (the owner's ask), so the miner walks all the way round it; y grows
// downwards. Positions are in units (a tunnel is one unit wide); the rock is
// made of small voxels, RES x RES to a unit. ui.js drives it, draw.js draws it.

const GW = 192, GH = 168;          // the world's size in units (twice as wide as at first, the owner's ask)
const RES = 4;                       // voxels per unit, each way (the owner wants small blocks)
const NX = GW * RES, NY = GH * RES;    // the voxel grid's columns and rows
const VOX = RES * RES;                 // voxels in one unit of ore
const ROCK_CX = 96, ROCK_CY = 92;  // the rock's centre
const ROCK_RX = 80, ROCK_RY = 60;  // its half width and half height before the lumps
const DAYS = 30;                   // it hits Earth on the night after day 30
const BREAK_AT = 0.15;             // it breaks up once only this share of its mass is left
const STEP = 1 / 120;              // the physics step, seconds
const GRAV = 18;                   // cells / s², toward the rock's centre
const WALK = 4.6;                  // walking speed, cells / s
const JET = 32;                    // the jetpack's push at level 0, cells / s²
const MW = 0.76, MH = 0.9;         // the miner's size when it is drawn and digs
const BR = 0.42;                   // the miner's body: a circle this big, its centre BR above the feet,
                                   // so one unit is enough for a tunnel at any angle
const LANDER_W = 2.6, LANDER_H = 2.4;
const LOST_R = 124;                // flying this far from the centre is being lost in space
const STILL_R = 2;                 // within this of the centre the view does not turn
const BLAST_NIGHT = 6, BLAST_DAY = 2.1; // a gun crater's radius, units

// Block types; 0 is empty. Harder blocks take longer, deeper ore is worth more. tool is the
// lowest tool level that cuts the block (the owner's ask: deeper ground needs a better tool); the
// guns and loose pieces take any block but the pad.
const BLOCKS = [
  null,
  { id: 'kivi', name: 'Kivi', hard: 1, value: 0, color: '#6f655b', dark: '#4f4740' },
  { id: 'rauta', name: 'Rauta', hard: 1.4, value: 8, color: '#a65a3e', dark: '#6e3a28' },
  { id: 'kupari', name: 'Kupari', hard: 1.8, value: 14, color: '#d4803c', dark: '#8f5223' },
  { id: 'hopea', name: 'Hopea', hard: 2.4, value: 22, color: '#d5dee3', dark: '#8d999f' },
  { id: 'kulta', name: 'Kulta', hard: 3, value: 34, color: '#f4c84e', dark: '#a8811f' },
  { id: 'kide', name: 'Ydinkide', hard: 4.5, value: 60, color: '#72f3ff', dark: '#2b9fb0' },
  // The landing pad (the owner's "tuhoutumaton alusta"): nothing removes it, and it is not rock.
  { id: 'alusta', name: 'Alusta', hard: 1e6, value: 0, color: '#8b97a3', dark: '#56616c' },
  // The deep layers: basalt under the crust, granite under it, obsidian round the core.
  { id: 'basaltti', name: 'Basaltti', hard: 2.2, value: 0, tool: 1, color: '#4a4d57', dark: '#33353d' },
  { id: 'graniitti', name: 'Graniitti', hard: 3, value: 0, tool: 2, color: '#9a7f86', dark: '#6c5960' },
  { id: 'obsidiaani', name: 'Obsidiaani', hard: 4, value: 0, tool: 3, color: '#2c2140', dark: '#17101f' },
  // The deep ores.
  { id: 'platina', name: 'Platina', hard: 3.5, value: 46, tool: 2, color: '#b8c9da', dark: '#77889a' },
  { id: 'iridium', name: 'Iridium', hard: 5, value: 85, tool: 3, color: '#c27bff', dark: '#7a3fb5' },
];
for (const b of BLOCKS) if (b && !b.tool) b.tool = 0;
function isOre(t) { return t > 0 && BLOCKS[t].value > 0; }
// The hard layers by depth (0 = the centre, 1 = the surface), each a little wavy.
const LAYERS = [{ t: 10, q: 0.28 }, { t: 9, q: 0.48 }, { t: 8, q: 0.68 }];
const PAD = 7;
// Ore veins: how many, how deep (0 = the centre, 1 = the surface) and how many unit steps long.
const VEINS = [
  { type: 2, n: 360, q: [0.3, 0.97], size: [4, 9] },
  { type: 3, n: 260, q: [0.22, 0.8], size: [3, 7] },
  { type: 4, n: 180, q: [0.12, 0.6], size: [3, 6] },
  { type: 5, n: 120, q: [0.04, 0.42], size: [2, 5] },
  { type: 11, n: 90, q: [0.1, 0.46], size: [3, 6] },
  { type: 6, n: 64, q: [0, 0.2], size: [2, 4] },
  { type: 12, n: 50, q: [0, 0.27], size: [2, 4] },
];

// What the shop sells, level by level; level 0 is what a new run starts with.
const UPGRADES = [
  { id: 'tool', name: 'Työkalu', icon: '⛏', price: [0, 200, 650, 1700, 4000],
    levels: ['Hakku', 'Moukari', 'Pora', 'Laserpora', 'Plasmaleikkuri'], power: [2.2, 3.2, 4.6, 6.6, 9] },
  { id: 'air', name: 'Happi', icon: '🫧', price: [0, 150, 400, 900, 1900], secs: [60, 75, 90, 110, 135] },
  { id: 'bag', name: 'Lastitila', icon: '🎒', price: [0, 120, 330, 750, 1500], cap: [12, 20, 30, 44, 64] },
  { id: 'jet', name: 'Suihkureppu', icon: '🔥', price: [0, 160, 500, 1100], mult: [1, 1.3, 1.6, 2] },
  { id: 'ref', name: 'Jalostamo', icon: '⚗️', price: [0, 450, 1200, 2600], bonus: [0, 0.2, 0.4, 0.65] },
  { id: 'guns', name: 'Aluksen tykit', icon: '💥', price: [0, 200, 700, 2000, 5000, 10000], shots: [0, 8, 16, 26, 38, 52] },
  // The owner's ask: a lander that can land on other sides. Each level opens one more pad.
  { id: 'lander', name: 'Laskeutuja', icon: '🚀', price: [0, 300, 800, 1600], pads: [1, 2, 3, 4] },
];
// The rock's sides in the order the lander upgrade opens them: the up angle a pad faces (the way
// out from the centre) and its Finnish name.
const SIDES = [{ up: -Math.PI / 2, name: 'Yläpinta' }, { up: 0, name: 'Oikea kylki' },
  { up: Math.PI, name: 'Vasen kylki' }, { up: Math.PI / 2, name: 'Alapinta' }];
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

// cell() and solid() take voxel coordinates.
let grid = new Uint8Array(NX * NY);
function cell(x, y) { return x < 0 || y < 0 || x >= NX || y >= NY ? 0 : grid[y * NX + x]; }
function solid(x, y) { return cell(x, y) > 0; }

function makeRock(seed) {
  const r = mulberry(seed), g = new Uint8Array(NX * NY);
  const ph = [r() * 6.28, r() * 6.28, r() * 6.28, r() * 6.28];
  const edge = a => 1 + 0.07 * Math.sin(3 * a + ph[0]) + 0.05 * Math.sin(5 * a + ph[1]) +
    0.03 * Math.sin(9 * a + ph[2]) + 0.02 * Math.sin(14 * a + ph[3]);
  // How deep a point (in units) is: 0 at the centre, 1 on the surface.
  const depth = (x, y) => {
    const dx = (x - ROCK_CX) / ROCK_RX, dy = (y - ROCK_CY) / ROCK_RY;
    return Math.hypot(dx, dy) / edge(Math.atan2(dy, dx));
  };
  const lp = [r() * 6.28, r() * 6.28, r() * 6.28];
  for (let y = 0; y < NY; y++) for (let x = 0; x < NX; x++) {
    const ux = (x + 0.5) / RES, uy = (y + 0.5) / RES, q = depth(ux, uy);
    if (q > 1) continue;
    // The layer lines wave a little, so a layer is not a perfect ring.
    const a = Math.atan2(uy - ROCK_CY, ux - ROCK_CX), w = q + 0.035 * Math.sin(4 * a + lp[0]) + 0.025 * Math.sin(7 * a + lp[1]) + 0.015 * Math.sin(13 * a + lp[2]);
    let t = 1;
    for (const l of LAYERS) if (w < l.q) { t = l.t; break; }
    g[y * NX + x] = t;
  }
  const disc = (cx, cy, rad, t) => {
    for (let y = Math.floor(cy - rad); y <= cy + rad; y++) for (let x = Math.floor(cx - rad); x <= cx + rad; x++)
      if (x >= 0 && y >= 0 && x < NX && y < NY && Math.hypot(x + 0.5 - cx, y + 0.5 - cy) <= rad && (t === 0 || g[y * NX + x])) g[y * NX + x] = t;
  };
  // A few old craters on the surface.
  for (let i = 0; i < 18; i++) {
    const a = r() * 6.28, cr = 3 + r() * 6;
    const ex = ROCK_CX + Math.cos(a) * ROCK_RX * edge(a), ey = ROCK_CY + Math.sin(a) * ROCK_RY * edge(a);
    disc(ex * RES, ey * RES, cr * RES, 0);
  }
  for (const v of VEINS) {
    for (let i = 0, tries = 0; i < v.n && tries < v.n * 40; tries++) {
      const x0 = Math.floor(r() * GW), y0 = Math.floor(r() * GH);
      const q = depth(x0 + 0.5, y0 + 0.5);
      if (!g[(y0 * RES + 1) * NX + x0 * RES + 1] || q < v.q[0] || q > v.q[1]) continue;
      i++;
      // A vein is a lumpy string of blobs, a unit or so each.
      let x = x0 + 0.5, y = y0 + 0.5;
      const n = v.size[0] + Math.floor(r() * (v.size[1] - v.size[0] + 1));
      for (let k = 0; k < n; k++) {
        disc(x * RES, y * RES, RES * (0.42 + r() * 0.3), v.type);
        const a = r() * 6.28;
        x += Math.cos(a) * 0.9; y += Math.sin(a) * 0.9;
      }
    }
  }
  return g;
}

// The rock's weight in voxels; the pad is not rock.
function countMass() { let n = 0; for (let i = 0; i < grid.length; i++) if (grid[i] && grid[i] !== PAD) n++; return n; }

// ---- The run ----

// The whole run: everything a save needs. dive is the day in progress (null between days).
let G = null;
// What the thumbs do: the left stick (-1..1, up is negative sy) walks and flies; the thumb on the
// dig button digs, and sliding it (ax, ay, the same scale) turns the way the miner looks. auto is
// the Autokaivu box under ⛏ (the owner's ask, v4): with it on the left thumb alone digs, see dig().
const ctl = { sx: 0, sy: 0, dig: false, ax: 0, ay: 0, auto: false };
// Things that only draw (cleared and refilled by the game, never saved).
let debris = [], sparks = [], shells = [], events = [];

function newRun(seed) {
  seed = seed === undefined ? Math.floor(Math.random() * 2 ** 31) : seed;
  grid = makeRock(seed);
  G = { v: 1, seed, day: 1, phase: 'shop', massStart: countMass(), mass: 0, money: 0, earned: 0, look: 0,
    up: { tool: 0, air: 0, bag: 0, jet: 0, ref: 0, guns: 0, lander: 0 }, dive: null, report: null, result: null };
  // The landing pads, one on each side, are laid once, before the rock is weighed: the player did
  // not dig their places. Only the ones the lander upgrade opened can be landed on.
  G.pads = SIDES.map((_, i) => layPad(i));
  G.padAt = 0; G.pad = G.pads[0];
  events.length = 0;
  G.mass = G.massStart = countMass();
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
function padsOpen() { return UP.lander.pads[G.up.lander]; }
// The hatch picks the next open pad, round and round.
function nextPad() {
  G.padAt = (G.padAt + 1) % padsOpen();
  G.pad = G.pads[G.padAt];
  return G.padAt;
}
function buy(id) {
  const p = priceNext(id);
  if (p === null || G.money < p || G.phase !== 'shop') return false;
  G.money -= p; G.up[id]++;
  return true;
}

// A landing pad, laid once on a new rock: on the outside of the centre line of side `side`, its
// place blown flat as wide as the lander, then a metal plate one unit thick. The lander comes down
// on it every day, so a shaft or crater dug later never catches the lander or the miner.
// The work is done in the side's own frame: `a` runs along the side, `k` is the depth in from the
// grid's edge; at() turns that into a grid index. The top side is the plain grid (a = x, k = y).
function layPad(side) {
  const at = [(a, k) => k * NX + a, (a, k) => a * NX + (NX - 1 - k), (a, k) => a * NX + k, (a, k) => (NY - 1 - k) * NX + a][side];
  const across = side === 0 || side === 3, LEN = across ? NX : NY, DEEP = across ? NY : NX;
  const mid = across ? ROCK_CX : ROCK_CY;
  const full = (a, k) => grid[at(a, k)] !== 0;
  for (let off = 0; off < LEN / RES / 2; off++) {
    for (const u of [mid + off, mid - 1 - off]) {
      const va = u * RES + RES / 2;
      let k = 0;
      while (k < DEEP && !full(va, k)) k++;
      if (k >= DEEP) continue;
      const aa = Math.floor((u + 0.5 - LANDER_W / 2) * RES), ab = Math.ceil((u + 0.5 + LANDER_W / 2) * RES);
      // The pad sits on the highest rock under it, never sunk in a pit: rock beside a sunk pad
      // would be a wall the miner cannot walk over. Stone fills any gap below it.
      for (let a = aa; a < ab; a++) { let top = 0; while (top < k && !full(a, top)) top++; k = Math.min(k, top); }
      for (let a = aa; a < ab; a++) {
        for (let kk = Math.max(0, k - 4 * RES); kk < k; kk++) grid[at(a, kk)] = 0;
        for (let kk = k; kk < Math.min(DEEP, k + RES); kk++) grid[at(a, kk)] = PAD;
        for (let kk = k + RES; kk < DEEP && !full(a, kk); kk++) grid[at(a, kk)] = 1;
      }
      // Where the lander stands, in units: the middle of the pad's outer face.
      const along = u + 0.5, depth = k / RES, up = SIDES[side].up;
      if (side === 0) return { x: along, y: depth, up };
      if (side === 3) return { x: along, y: GH - depth, up };
      if (side === 2) return { x: depth, y: along, up };
      return { x: GW - depth, y: along, up };
    }
  }
  return { x: ROCK_CX, y: ROCK_CY, up: SIDES[side].up };
}

function startDay() {
  const l = G.pad;
  G.phase = 'dive'; G.report = null;
  G.dive = { x: l.x, y: l.y, up: l.up, vx: 0, vy: 0, ground: true, face: 1, air: airSecs(), t: 0,
    cargo: BLOCKS.map(() => 0), lx: l.x, ly: l.y, lup: l.up, dig: null, stun: 0, shellIn: shellGap() * 0.6, warned: false };
  debris = []; shells = [];
}

// The cargo is kept in voxels; the bag and the prices count units of ore (VOX voxels).
function cargoCount(d) { let n = 0; for (let i = 1; i < d.cargo.length; i++) if (isOre(i)) n += d.cargo[i]; return n / VOX; }
function cargoValue(cargo) { let v = 0; for (let i = 1; i < cargo.length; i++) if (isOre(i)) v += cargo[i] * BLOCKS[i].value; return v / VOX; }
// In the lander: within its width along the pad, and from just under the pad's face to its roof.
function inLander(d) {
  const ux = Math.cos(d.lup), uy = Math.sin(d.lup), rx = d.x - d.lx, ry = d.y - d.ly;
  const h = rx * ux + ry * uy, w = -rx * uy + ry * ux;
  return Math.abs(w) < LANDER_W / 2 && h < LANDER_H + 0.2 && h >= -0.3;
}

// ---- Breaking blocks ----

// Nothing removes the pad: digging, the guns and loose pieces all stop at it.
function removeCell(x, y, why) {
  const t = cell(x, y);
  if (!t || t === PAD) return 0;
  grid[y * NX + x] = 0;
  G.mass--;
  events.push({ kind: 'cell', x, y, t, why });
  return t;
}

// Cutting a small piece loose from the rock sends it drifting off: it counts as destroyed and its
// ore is lost. Pieces are 4-connected; a big one (over LOOSE_MAX voxels) stays where it is, so one
// shaft through the rock does not throw half of it away, and so does any piece that holds the pad.
const LOOSE_MAX = 150 * VOX;
// The rule is checked only round the voxels removed since events[e0]: each rock voxel next to one
// is flooded until the flood holds a pad or more than LOOSE_MAX voxels (then it is still the rock),
// or ends (then it is a loose piece). A search of the whole grid is ~25 ms on a slow phone for this
// rock (the tests keep one, to check this against); this one costs a few thousand voxels a cut.
const _seen = new Int32Array(NX * NY);
let _flood = 0;
function detachNear(e0) {
  const starts = [];
  for (let k = e0; k < events.length; k++) if (events[k].kind === 'cell') starts.push(events[k].y * NX + events[k].x);
  if (!starts.length) return 0;
  // Each flood has its own id. Meeting a voxel of an earlier flood of this call means meeting the
  // rock: an earlier flood was either held, or dropped (and so is empty now).
  const first = _flood + 1, stack = [];
  let n = 0;
  for (const j0 of starts) {
    const x0 = j0 % NX, y0 = (j0 - x0) / NX;
    const nb = [x0 > 0 ? j0 - 1 : -1, x0 < NX - 1 ? j0 + 1 : -1, y0 > 0 ? j0 - NX : -1, y0 < NY - 1 ? j0 + NX : -1];
    for (const i of nb) {
      if (i < 0 || !grid[i] || _seen[i] >= first) continue;
      const id = ++_flood, cells = [i];
      let held = false;
      _seen[i] = id; stack.length = 0; stack.push(i);
      const visit = k => {
        if (!grid[k] || _seen[k] === id) return;
        if (_seen[k] >= first) { held = true; return; }
        _seen[k] = id; stack.push(k); cells.push(k);
      };
      while (stack.length && !held) {
        const j = stack.pop();
        if (grid[j] === PAD) { held = true; break; }
        const x = j % NX, y = (j - x) / NX;
        if (x > 0) visit(j - 1);
        if (x < NX - 1) visit(j + 1);
        if (y > 0) visit(j - NX);
        if (y < NY - 1) visit(j + NX);
        if (cells.length > LOOSE_MAX) held = true;
      }
      if (!held) n += dropPiece(cells);
    }
  }
  return n;
}
// A loose piece leaves the rock and drifts straight out from the centre.
function dropPiece(cells) {
  const piece = [];
  let sx = 0, sy = 0;
  for (const j of cells) {
    const x = j % NX, y = (j - x) / NX;
    piece.push({ x, y, t: grid[j] }); sx += (x + 0.5) / RES; sy += (y + 0.5) / RES;
    grid[j] = 0; G.mass--;
  }
  sx /= piece.length; sy /= piece.length;
  const a = Math.atan2(sy - ROCK_CY, sx - ROCK_CX);
  debris.push({ cells: piece, cx: sx, cy: sy, ox: 0, oy: 0, vx: Math.cos(a) * 2.2, vy: Math.sin(a) * 2.2,
    rot: 0, vr: (Math.random() - 0.5) * 1.2, age: 0 });
  events.push({ kind: 'piece', n: piece.length, cells: piece });
  return piece.length;
}

// A gun's shell bursts on the rock's surface: everything inside the radius goes, ore with it.
function blast(cx, cy, rad, why) {
  let n = 0;
  for (let y = Math.floor((cy - rad) * RES); y <= (cy + rad) * RES; y++) for (let x = Math.floor((cx - rad) * RES); x <= (cx + rad) * RES; x++)
    if (solid(x, y) && Math.hypot((x + 0.5) / RES - cx, (y + 0.5) / RES - cy) <= rad) { if (removeCell(x, y, why)) n++; }
  return n;
}

// Where a shell coming in at angle a (from the rock's centre outwards) first meets the rock.
function surfaceAt(a) {
  const dx = Math.cos(a), dy = Math.sin(a);
  for (let s = 140; s > 0; s -= 0.25) {
    const x = ROCK_CX + dx * s, y = ROCK_CY + dy * s;
    if (solid(Math.floor(x * RES), Math.floor(y * RES))) return { x, y };
  }
  return null;
}

function shellGap() { const n = UP.guns.shots[G.up.guns]; return n ? 160 / n : Infinity; } // the day shells: about as often as on the smaller rock

// ---- One physics step of the dive ----

// The miner's frame: d.up is the angle of the way that is up on the screen. The step turns it
// toward the way out from the centre, smoothly and at a limited rate, the shorter way round; near
// the centre it is held, so crossing the middle flips nothing. The view is drawn turned by exactly
// d.up, and both thumbs are read against it, so what the player sees and what the thumbs mean agree.
function upVec(d) { return [Math.cos(d.up), Math.sin(d.up)]; }
function wrapAngle(a) { a = (a + Math.PI) % (2 * Math.PI); if (a < 0) a += 2 * Math.PI; return a - Math.PI; }
function bodyAt(fx, fy, U) { return [fx + U[0] * BR, fy + U[1] * BR]; }
// Does a body circle centred at (cx, cy) overlap a solid voxel?
function hitsAt(cx, cy) {
  const x0 = Math.floor((cx - BR) * RES), x1 = Math.floor((cx + BR) * RES);
  const y0 = Math.floor((cy - BR) * RES), y1 = Math.floor((cy + BR) * RES), r2 = BR * BR - 1e-9;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    if (!solid(x, y)) continue;
    const nx = Math.max(x / RES, Math.min((x + 1) / RES, cx)) - cx, ny = Math.max(y / RES, Math.min((y + 1) / RES, cy)) - cy;
    if (nx * nx + ny * ny < r2) return true;
  }
  return false;
}
// The solid voxels a body circle centred at (cx, cy) overlaps, by hitsAt's rule, as [x, y, w]: w
// is how deep the voxel reaches in (BR² less its nearest point's distance², in units²).
function blockersAt(cx, cy) {
  const out = [], x0 = Math.floor((cx - BR) * RES), x1 = Math.floor((cx + BR) * RES);
  const y0 = Math.floor((cy - BR) * RES), y1 = Math.floor((cy + BR) * RES), r2 = BR * BR - 1e-9;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    if (!solid(x, y)) continue;
    const nx = Math.max(x / RES, Math.min((x + 1) / RES, cx)) - cx, ny = Math.max(y / RES, Math.min((y + 1) / RES, cy)) - cy;
    if (nx * nx + ny * ny < r2) out.push([x, y, r2 - nx * nx - ny * ny]);
  }
  return out;
}
// How deep the body at (fx, fy) is in rock: blockersAt's depths summed, 0 when it is free.
function depthAt(fx, fy, U) { const c = bodyAt(fx, fy, U); let s = 0; for (const v of blockersAt(c[0], c[1])) s += v[2]; return s; }
function hits(fx, fy, U) { const c = bodyAt(fx, fy, U); return hitsAt(c[0], c[1]); }
function turnFrame(d, dt) {
  const c = bodyAt(d.x, d.y, upVec(d)), dist = Math.hypot(c[0] - ROCK_CX, c[1] - ROCK_CY);
  if (dist < STILL_R) return;
  let diff = wrapAngle(Math.atan2(c[1] - ROCK_CY, c[0] - ROCK_CX) - d.up);
  if (diff <= -Math.PI + 1e-6) diff = Math.PI; // an exact half turn goes clockwise
  const turn = Math.max(-8 * dt, Math.min(8 * dt, diff * (1 - Math.exp(-dt / 0.2 * 3))));
  const was = d.up;
  d.up = wrapAngle(d.up + turn);
  // A turn that would push the body into the rock waits for room.
  if (hits(d.x, d.y, upVec(d))) d.up = was;
}

// Which way the miner looks, and so digs: G.look, an angle in 15 degree steps so a straight tunnel
// stays straight. Sliding the dig thumb turns it; a still thumb keeps it, also between presses and
// days. Walking alone never changes it, but walking into a wall with ⛏ held turns it to the very
// rock that blocks the walk (d.wallLook), whatever the thumb does (the owner's ask, v3; v2 turned a
// still thumb straight sideways): the pick digs the way the miner wants to go. In v4 the left stick
// also aims a still ⛏ thumb and Autokaivu: pulled down it turns the look down, pushed up (flying) up
// (the owner: ⛏ pressed without sliding is the same as Autokaivu). (ux, uy) is its unit vector.
const AIM_STEP = Math.PI / 12;
// G.look is in the miner's frame (0 = the screen's right, 90 degrees = toward the centre), so a
// look the player set stays the same while walking round the rock. digDir() gives it in the world
// too (w, wx, wy).
function digDir(d) {
  if (d && d.wall) G.look = d.wallLook;
  else if (Math.hypot(ctl.ax, ctl.ay) >= 0.4) G.look = Math.round(Math.atan2(ctl.ay, ctl.ax) / AIM_STEP) * AIM_STEP;
  // The left stick aims as Autokaivu digs, also for ⛏ held with a still thumb (the owner, v4):
  // pulled down, straight down; pushed up (flying), the ceiling straight above.
  else if (d && d.down) G.look = Math.PI / 2;
  else if (d && d.rise) G.look = -Math.PI / 2;
  const a = G.look, r = v => Math.abs(v) < 1e-9 ? 0 : v;
  const w = (d ? d.up : -Math.PI / 2) + Math.PI / 2 + a;
  return { a, ux: r(Math.cos(a)), uy: r(Math.sin(a)), w, wx: r(Math.cos(w)), wy: r(Math.sin(w)) };
}
function faceOf(a) { const c = Math.cos(a); return Math.abs(c) < 1e-9 ? 0 : c > 0 ? 1 : -1; }

// The tools feel different (the owner's ask), but all earn digging work by one rule: toolPower()
// x VOX x wide hardness-voxels a second, the same rule the balance planner counts with. A profile
// changes only the shape it cuts and when the earned work turns into removed voxels:
//   beat  0 spends it every step; otherwise a strike every beat seconds spends all of it at once
//   cut   'strip' (one voxel thick across the dig way, reach strips deep), 'chunk' (a round bite)
//   wide  the strip's width in tunnels (the plasma cutter cuts two)
const TOOLS = [
  { id: 'hakku', beat: 0.3, cut: 'strip', reach: 3, wide: 1 },
  { id: 'moukari', beat: 0.7, cut: 'chunk', reach: 3, wide: 1, r: 0.9 },
  { id: 'pora', beat: 0, cut: 'strip', reach: 3, wide: 1 },
  { id: 'laser', beat: 0, cut: 'strip', reach: 20, wide: 1 },
  { id: 'plasma', beat: 0, cut: 'strip', reach: 3, wide: 2 },
];
function toolOf() { return TOOLS[Math.min(TOOLS.length - 1, G.up.tool)]; }

// The strip the tool cuts next: one voxel thick across the dig way, as wide as a tunnel the miner
// fits through at that angle, right in front of the miner. Strip k holds the voxels whose centres
// lie k/RES to (k+1)/RES past the miner's edge; the first one with rock in it is cut. null when
// nothing is in reach. The pad is never in it.
const REACH = 3; // strips past the miner's edge, for most tools
function digStrip(d, dir, tool) {
  tool = tool || TOOLS[0];
  const { ux, uy, wx, wy } = dir, px = -wy, py = wx, reach = tool.reach;
  const w = tool.wide * Math.max(1, MW * Math.abs(uy) + MH * Math.abs(ux) + 0.1);
  // The tunnel's middle line: half a unit above the feet; a wider cut grows upwards.
  const U = upVec(d), ox = d.x + U[0] * 0.5, oy = d.y + U[1] * 0.5, sh = -(w - 1) / 2 * ux;
  const edge = MW / 2 * Math.abs(ux) + (uy > 0 ? 0.5 : MH - 0.5) * Math.abs(uy);
  const far = edge + reach / RES + w;
  const xa = Math.floor((ox - far) * RES), xb = Math.ceil((ox + far) * RES);
  const ya = Math.floor((oy - far) * RES), yb = Math.ceil((oy + far) * RES);
  const strips = [], lvl = G.up.tool;
  let tough = 0, toughK = Infinity;
  for (let y = ya; y <= yb; y++) for (let x = xa; x <= xb; x++) {
    const c = cell(x, y);
    if (!c || c === PAD) continue;
    const cx = (x + 0.5) / RES - ox, cy = (y + 0.5) / RES - oy;
    const t = cx * wx + cy * wy, p = cx * px + cy * py - sh;
    if (p < -w / 2 || p >= w / 2) continue;
    const k = Math.floor((t - edge) * RES);
    if (k < 0 || k >= reach) continue;
    // Too hard for this tool: it stays, and stops the cut there: nothing behind it is reached.
    if (BLOCKS[c].tool > lvl) { tough = Math.max(tough, BLOCKS[c].tool); toughK = Math.min(toughK, k); continue; }
    (strips[k] = strips[k] || []).push(x, y);
  }
  for (let k = 0; k < reach && k <= toughK; k++) {
    const out = strips[k];
    if (out) return boxed(out, w, k);
  }
  return tough ? { tough } : null;
}
function boxed(out, w, k) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let i = 0; i < out.length; i += 2) {
    x0 = Math.min(x0, out[i]); x1 = Math.max(x1, out[i]); y0 = Math.min(y0, out[i + 1]); y1 = Math.max(y1, out[i + 1]);
  }
  return { cells: out, x0, y0, x1, y1, wide: w, k };
}
// The sledgehammer's bite: the rock within r of a point a little ahead of the body, nearest first.
function digChunk(d, dir, tool) {
  const U = upVec(d), b = bodyAt(d.x, d.y, U);
  const qx = b[0] + dir.wx * (BR + tool.r - 0.25), qy = b[1] + dir.wy * (BR + tool.r - 0.25), out = [];
  let tough = 0, toughAt = Infinity;
  for (let y = Math.floor((qy - tool.r) * RES); y <= (qy + tool.r) * RES; y++) for (let x = Math.floor((qx - tool.r) * RES); x <= (qx + tool.r) * RES; x++) {
    const c = cell(x, y);
    if (!c || c === PAD || Math.hypot((x + 0.5) / RES - qx, (y + 0.5) / RES - qy) > tool.r) continue;
    const r = Math.hypot((x + 0.5) / RES - b[0], (y + 0.5) / RES - b[1]);
    // Too hard: it stays, and the bite stops there, as with the strips.
    if (BLOCKS[c].tool > G.up.tool) { tough = Math.max(tough, BLOCKS[c].tool); toughAt = Math.min(toughAt, r); continue; }
    out.push([r, x, y]);
  }
  out.sort((p, q) => p[0] - q[0]);
  const flat = [];
  for (const o of out) if (o[0] <= toughAt) flat.push(o[1], o[2]);
  if (!flat.length) return tough ? { tough } : null;
  return boxed(flat, 1, 0);
}
function digTarget(d, dir, tool) { return (tool.cut === 'chunk' ? digChunk(d, dir, tool) : digStrip(d, dir, tool)) || digSnag(d, dir); }
// Nothing left ahead, yet the body cannot move a voxel the dig way: a strip is cut by the voxels'
// centres, so at a lean a shaft's side voxels still reach into the round body and stop it (the
// owner was stuck flying up a shaft, v4). Then the pick cuts those voxels. null when the way is free.
function digSnag(d, dir) {
  // A fifth of a voxel at a time: a corner the body only grazes on the way still stops it.
  // Against a wall the walk's own way is tried too (the aim may pass by a grazing corner).
  // (Finer steps here cut a shaft's grazing side before its ceiling: flying up got slower.)
  const U = upVec(d), out = [], seen = new Set(), ways = [[dir.wx, dir.wy]];
  if (d.wall) ways.push([-U[1] * d.wall, U[0] * d.wall]);
  let tough = 0;
  for (const [vx, vy] of ways) for (const e of [1, 2, 3, 4, 5].map(k => k / 5 / RES)) {
    if (out.length || tough) break;
    const c = bodyAt(d.x + vx * e, d.y + vy * e, U);
    for (const [x, y] of blockersAt(c[0], c[1])) {
      const t = cell(x, y);
      if (t === PAD || seen.has(y * NX + x)) continue;
      seen.add(y * NX + x);
      if (BLOCKS[t].tool > G.up.tool) { tough = Math.max(tough, BLOCKS[t].tool); continue; }
      out.push(x, y);
    }
  }
  if (out.length) return boxed(out, 1, 0);
  return tough ? { tough } : null;
}
function costOf(cells, n) { let h = 0; for (let i = 0; i < n * 2; i += 2) h += BLOCKS[cell(cells[i], cells[i + 1])].hard; return h; }

// Earns work while there is rock in reach, and spends it as the tool's profile says. d.dig keeps
// the work (bank) while the thumb holds ⛏, also when it wobbles to a new target; p is how far the
// next cut is, for drawing; beat counts up to the next strike.
// With Autokaivu on (v4) the left thumb alone digs: walking into a wall digs the rock that blocks
// the walk, as ⛏ held does, the stick pulled down digs straight down, and pushed up (flying) it digs
// the ceiling straight above, when there is rock in reach. ⛏ still digs as before.
function digging(d) { return ctl.dig || (ctl.auto && !!(d.wall || d.down || d.rise)); }
// The left stick wobbles, and a cut strip opens a gap the walk steps into: the work earned so far
// is kept for AUTO_GRACE seconds without the stick in a dig way, as a held ⛏ keeps it.
const AUTO_GRACE = 0.3;
function dig(d, dt) {
  if (!digging(d) || d.stun > 0) {
    if (d.dig && ctl.auto && !(d.stun > 0) && (d.dig.idle = (d.dig.idle || 0) + dt) < AUTO_GRACE) return;
    d.dig = null; return;
  }
  const dir = digDir(d), tool = toolOf();
  let st = digTarget(d, dir, tool);
  const g = d.dig || { bank: 0, beat: 0 };
  d.dig = { a: dir.a, w: dir.w, x: null, y: null, p: 0, bank: g.bank || 0, beat: g.beat || 0, tool: tool.id };
  // Only rock too hard for the tool in reach: it clinks and earns nothing; said once a press.
  if (st && st.tough) {
    if (!g.tough) events.push({ kind: 'tough', need: st.tough });
    d.dig.tough = st.tough; d.dig.bank = 0;
    return;
  }
  if (!st) return;
  d.dig.bank += dt * toolPower() * VOX * st.wide;
  if (tool.beat) {
    d.dig.beat += dt;
    if (d.dig.beat < tool.beat) { showCut(d.dig, st, tool); return; }
    d.dig.beat -= tool.beat;
    events.push({ kind: 'strike', tool: tool.id, x: (st.x0 + st.x1 + 1) / 2 / RES, y: (st.y0 + st.y1 + 1) / 2 / RES });
  }
  // Spend the work: whole strips while it pays for them; a chunk voxel by voxel, nearest first.
  let ore = 0, full = false, cut = 0;
  for (let round = 0; st && round < 12; round++) {
    const n = tool.cut === 'chunk' ? Math.min(st.cells.length / 2, countPaid(st.cells, d.dig.bank)) : st.cells.length / 2;
    if (!n) break;
    const cost = costOf(st.cells, n);
    if (cost > d.dig.bank) break;
    d.dig.bank -= cost;
    for (let i = 0; i < n * 2; i += 2) {
      const t = removeCell(st.cells[i], st.cells[i + 1], 'dig');
      cut++;
      if (isOre(t)) {
        if (cargoCount(d) < bagCap()) { d.cargo[t]++; ore = ore || t; } else full = true;
      }
    }
    events.push({ kind: 'dug', x: (st.x0 + st.x1 + 1) / 2 / RES, y: (st.y0 + st.y1 + 1) / 2 / RES, ore, tool: tool.id });
    // The next target, after the cut: the hammer's bite is one per strike.
    st = digTarget(d, dir, tool);
    if (st && st.tough) st = null;
    if (tool.cut === 'chunk') break;
  }
  if (ore) events.push({ kind: 'ore', t: ore });
  if (full) events.push({ kind: 'full' });
  // What is left is less than the next cut costs; with no rock in reach nothing is kept.
  if (st) showCut(d.dig, st, tool);
  else d.dig.bank = 0;
}
function countPaid(cells, bank) {
  let h = 0, n = 0;
  for (let i = 0; i < cells.length; i += 2) { h += BLOCKS[cell(cells[i], cells[i + 1])].hard; if (h > bank) break; n++; }
  return n;
}
function showCut(g, st, tool) {
  g.x = st.x0; g.y = st.y0; g.x1 = st.x1; g.y1 = st.y1; g.cells = st.cells;
  const cost = tool.cut === 'chunk' ? BLOCKS[cell(st.cells[0], st.cells[1])].hard : costOf(st.cells, st.cells.length / 2);
  g.p = Math.min(1, g.bank / cost);
}

// Moves the miner one step: gravity toward the centre (fading out within a unit of it), the left
// stick's walk along the frame's right and the jetpack along its up, then the body circle against
// the voxels. Walking into a ledge of up to one unit steps up it.
function moveMiner(d, dt) {
  turnFrame(d, dt);
  const stunned = d.stun > 0;
  const sy = stunned ? 0 : ctl.sy;
  const sx = stunned ? 0 : ctl.sx;
  // d.down: the stick pulled mostly down (gravity's way), which Autokaivu and a still ⛏ dig.
  const down = sy >= 0.5 && sy > Math.abs(sx);
  // The stick aslant down while digging (⛏ held or Autokaivu on): the walk climbs no steps, not
  // even a voxel's (a dug slope is voxel steps), so a step is a wall and the pick digs into it
  // (the owner, v4: "ei kiipeä ylös rappusia"). Not digging, it climbs as before: it would stop.
  // Only where a blocked walk counts as a wall (|sx| ≥ 0.4), so the pick digs what it does not climb:
  // a stick nearly straight down climbs as before (a helper check found it stalling there).
  const lift = sy >= 0.3 && Math.abs(sx) >= 0.4 && (ctl.dig || ctl.auto) ? 0 : RES;
  const U = upVec(d), R = [-U[1], U[0]];
  if (faceOf(G.look)) d.face = faceOf(G.look);
  const c = bodyAt(d.x, d.y, U), gx = ROCK_CX - c[0], gy = ROCK_CY - c[1], gd = Math.hypot(gx, gy);
  if (gd > 1e-6) { const k = GRAV * Math.min(1, gd) / gd * dt; d.vx += gx * k; d.vy += gy * k; }
  let vr = d.vx * R[0] + d.vy * R[1], vu = d.vx * U[0] + d.vy * U[1];
  const acc = d.ground ? 34 : 14;
  vr += Math.max(-acc * dt, Math.min(acc * dt, sx * WALK - vr));
  d.jet = sy < -0.3;
  if (d.jet) vu += JET * jetMult() * Math.min(1, (-sy - 0.3) / 0.5 + 0.4) * dt;
  vu = Math.max(-15, Math.min(7.5 * jetMult(), vu));
  d.vx = R[0] * vr + U[0] * vu; d.vy = R[1] * vr + U[1] * vu;
  const nx = d.x + d.vx * dt, ny = d.y + d.vy * dt;
  // d.wall: the walk stick pushes along the frame (-1 left, 1 right) and rock stops that step.
  d.wall = 0;
  if (!hits(nx, ny, U)) { d.x = nx; d.y = ny; }
  else {
    let moved = false;
    // A step the pick cannot cut (the lander's pad, rock too hard for the tool) is climbed even
    // so: else the miner stood still with nothing to dig (v4).
    let climb = lift;
    if (!lift) { const c = bodyAt(nx, ny, U); if (blockersAt(c[0], c[1]).every(([x, y]) => cell(x, y) === PAD || BLOCKS[cell(x, y)].tool > G.up.tool)) climb = RES; }
    // A ledge: lift the step up along the frame, a voxel at a time, up to one unit.
    if (d.ground && Math.abs(vr) > 0.3) for (let k = 1; k <= climb && !moved; k++) {
      const lx = nx + U[0] * k / RES, ly = ny + U[1] * k / RES;
      if (!hits(lx, ly, U) && !hits(d.x + U[0] * k / RES, d.y + U[1] * k / RES, U)) { d.x = lx; d.y = ly; d.climb = (d.climb || 0) + k / RES; moved = true; }
    }
    if (!moved) {
      // Slide: keep each part of the move that fits, along the frame's right and then its up. (v3
      // kept only one, the walk first: a stick pushed up and into a wall's corner then never flew,
      // and the owner got stuck in a shaft, v4.)
      // A body already a hair into rock (the frame turned it in) may take a part that takes it
      // less deep: else every small step hit and the miner stood still with nothing to dig (v4).
      const fits = (x, y) => { const here = depthAt(d.x, d.y, U); return here ? depthAt(x, y, U) < here : !hits(x, y, U); };
      const ax = d.x + R[0] * vr * dt, ay = d.y + R[1] * vr * dt;
      if (Math.abs(vr) > 1e-6 && fits(ax, ay)) { d.x = ax; d.y = ay; } else vr = 0;
      const bx = d.x + U[0] * vu * dt, by = d.y + U[1] * vu * dt;
      if (Math.abs(vu) > 1e-6 && fits(bx, by)) { d.x = bx; d.y = by; } else vu = 0;
      d.vx = R[0] * vr + U[0] * vu; d.vy = R[1] * vr + U[1] * vu;
    }
  }
  // A wall: the walk stick pushes along the frame and the walk cannot take a voxel's step that
  // way, by the same rule as the ledge step above: a lift of up to a unit only on the ground, and
  // only with room to lift where the miner is. In the air only a single voxel's lift: the round
  // rock's ground is voxel steps, and a hop between them is no wall, but a higher ledge is.
  if (Math.abs(sx) >= 0.4) {
    const k = Math.sign(sx), wx = d.x + R[0] * k / RES, wy = d.y + R[1] * k / RES;
    let open = false, best = null, bw = 0, w0 = 0, bc = null;
    for (let j = 0; j <= (d.ground ? lift : Math.min(1, lift)) && !open; j++) {
      if (j > 0 && hits(d.x + U[0] * j / RES, d.y + U[1] * j / RES, U)) break; // no room to lift
      const c = bodyAt(wx + U[0] * j / RES, wy + U[1] * j / RES, U), b = blockersAt(c[0], c[1]);
      let w = 0;
      for (const v of b) w += v[2];
      open = !b.length;
      // The rock that blocks: the least in the way (by how deep it reaches in) at any lift the
      // walk could take, the lowest lift on a tie. Below, a lift's rock counts as a step's top
      // edge only when it is clearly under that lifted body's middle.
      if (!j) { best = b; bw = w0 = w; bc = c; } else if (w < bw) { best = b; bw = w; bc = c; }
    }
    // Climbing no steps, a voxel's corner can graze the round body part of the way and stop the
    // walk though a whole voxel on is free: that corner is the wall (else the miner stood still
    // with nothing to dig, the owner, v4). From the smallest step a frame takes, in units.
    if (open && !lift) for (const e of [0.004, 0.01, 0.02, 0.05, 0.1, 0.15, 0.2, 0.25]) {
      if (!open) break;
      const c = bodyAt(d.x + R[0] * k * e, d.y + R[1] * k * e, U), b = blockersAt(c[0], c[1]);
      if (b.length) { open = false; best = b; bc = c; bw = w0 = b.reduce((s, v) => s + v[2], 0); }
    }
    if (!open) {
      d.wall = k;
      // Aim at those voxels' middle, weighted by how deep each reaches in (so a
      // plain wall's edge voxels, barely touched, do not tip it), in the frame and the look's 15
      // degree steps, and always forward: at most 75 degrees off straight ahead. Under 20 degrees
      // off is straight ahead: on the round rock the frame leans a little against a plain wall,
      // and a tunnel into it stays level.
      // Measured from the tunnel's middle line, where digStrip cuts from. A lift's rock that is
      // not clearly under that lifted body's middle is a wall the lift does not clear: straight
      // ahead. (Where the frame leans against the voxel grid, a plain wall's lifts differ a
      // little in what is in the way, and a higher one may win; a helper check found it tipping
      // the aim up.)
      const c = [d.x + U[0] * 0.5, d.y + U[1] * 0.5];
      let mx = 0, my = 0, lu = 0;
      for (const [x, y, w] of best) {
        mx += ((x + 0.5) / RES - c[0]) * w; my += ((y + 0.5) / RES - c[1]) * w;
        lu += (((x + 0.5) / RES - bc[0]) * U[0] + ((y + 0.5) / RES - bc[1]) * U[1]) * w;
      }
      const edge = bw === w0 || -lu / bw > BR / 3; // bw === w0: no lift
      const fwd = mx * R[0] + my * R[1], down = edge ? -(mx * U[0] + my * U[1]) : 0;
      const a = Math.atan2(down, Math.max(Math.abs(fwd), 1e-9)), lim = 5 * AIM_STEP;
      const s = Math.abs(a) < Math.PI / 9 ? 0 : Math.round(Math.max(-lim, Math.min(lim, a)) / AIM_STEP) * AIM_STEP;
      d.wallLook = k > 0 ? s : Math.PI - s;
    }
  }
  d.down = down;
  // d.rise: the stick pushed mostly up and the jetpack on, which Autokaivu digs into the ceiling
  // (from the jetpack's own start, else a gentle climb stopped at a ceiling undug: a helper check).
  d.rise = d.jet && -sy > Math.abs(sx);
  // Standing: rock right under the feet, toward the centre.
  d.ground = hits(d.x - U[0] * 0.06, d.y - U[1] * 0.06, U);
  if (d.climb) d.climb = Math.max(0, Math.min(1, d.climb) - dt * 8);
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
      const b = bodyAt(d.x, d.y, upVec(d)), dist = Math.hypot(b[0] - s.x, b[1] - s.y);
      if (dist < BLAST_DAY + 1.5) {
        // Too close: knocked back and dazed for a moment, never hurt.
        const a = Math.atan2(b[1] - s.y, b[0] - s.x), U = upVec(d);
        d.vx += Math.cos(a) * 7 + U[0] * 3; d.vy += Math.sin(a) * 7 + U[1] * 3; d.stun = 0.8;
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
  const before = G.mass, e0 = events.length;
  dig(d, dt);
  if (UP.guns.shots[G.up.guns]) shellStep(d, dt);
  if (G.mass !== before) detachNear(e0);
  // Loose pieces drift straight out from the centre: there is no down out there.
  for (const p of debris) { p.age += dt; p.ox += p.vx * dt; p.oy += p.vy * dt; p.rot += p.vr * dt; }
  debris = debris.filter(p => p.age < 5);
  // Air runs only outside the lander.
  if (!inLander(d)) d.air = Math.max(0, d.air - dt);
  if (shareLeft() <= BREAK_AT) return 'broken';
  if (d.air <= 0) return 'out';
  // Too far out from the rock is space: the drone has to come.
  if (Math.hypot(d.x - ROCK_CX, d.y - ROCK_CY) > LOST_R) return 'space';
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
      const s = surfaceAt(r() * Math.PI * 2), e0 = events.length;
      if (s) blast(s.x, s.y, BLAST_NIGHT, 'night');
      rep.pieces += detachNear(e0) ? 1 : 0;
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

// The grid saved as runs: the type as one character ('0' + type), the run's length in base 36, a dot.
function encodeGrid() {
  const out = [];
  for (let i = 0; i < grid.length;) {
    const t = grid[i];
    let j = i + 1;
    while (j < grid.length && grid[j] === t) j++;
    out.push(String.fromCharCode(48 + t) + (j - i).toString(36));
    i = j;
  }
  return out.join('.');
}
function decodeGrid(s) {
  const g = new Uint8Array(NX * NY);
  if (typeof s !== 'string') return null;
  let i = 0;
  for (const run of s.split('.')) {
    const t = run.charCodeAt(0) - 48, n = parseInt(run.slice(1), 36);
    if (!(t >= 0 && t < BLOCKS.length) || !(n > 0) || i + n > g.length) return null;
    g.fill(t, i, i + n);
    i += n;
  }
  return i === g.length ? g : null;
}
function snapshot() { return Object.assign({}, G, { grid: encodeGrid() }); }
function restore(o) {
  if (!o || o.v !== 1 || !o.up || !(o.day >= 1 && o.day <= DAYS)) return false;
  if (!Array.isArray(o.pads) || o.pads.length !== SIDES.length || !(o.padAt >= 0 && o.padAt < SIDES.length)) return false;
  if (!(typeof o.look === 'number')) return false;
  const g = decodeGrid(o.grid);
  if (!g || !['dive', 'shop'].includes(o.phase)) return false;
  grid = g;
  G = Object.assign({}, o);
  delete G.grid;
  G.pad = G.pads[G.padAt];
  G.mass = countMass();
  debris = []; sparks = []; shells = [];
  if (G.phase === 'dive' && !G.dive) startDay();
  if (G.dive && typeof G.dive.up !== 'number') G.dive.up = G.pad.up;
  if (G.dive && typeof G.dive.lup !== 'number') G.dive.lup = G.pad.up;
  return true;
}
