// Ralli v1 (#784): the three special stages, in plain numbers. Nothing here draws or moves.
//
// A stage is a list of road pieces [length m, turn in degrees (right is +)], hills as points
// [s, height], and crests [s, height, half length]. buildStage() turns it into samples every
// STEP metres, the ground's height anywhere, the trees, and the co-driver's notes.
// Directions: h = 0 drives toward -z, and h grows when turning right.
'use strict';

const STEP = 2, RAD = Math.PI / 180;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
function dice(seed) {   // the same numbers on every phone
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function lattice(ix, iz) { const n = Math.sin(ix * 127.1 + iz * 311.7) * 43758.5453; return n - Math.floor(n); }
function noise(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z), u = smooth(0, 1, x - ix), v = smooth(0, 1, z - iz);
  return mix(mix(lattice(ix, iz), lattice(ix + 1, iz), u), mix(lattice(ix, iz + 1), lattice(ix + 1, iz + 1), u), v) * 2 - 1;
}

// grip: how much of its weight the car can push sideways with on the road. par: the computer
// drivers' middle time in seconds (tests/ralli_kuski.js drives each stage to check it).
const STAGES = [
  {
    id: 'sora', name: 'Hirvilampi', kind: 'Kesäinen soratie', grip: 0.86, half: 3.3, par: 132, seed: 11, hill: 5,
    road: [[90, 0], [70, 38], [60, 0], [55, -62], [90, 0], [110, 55], [40, -20], [130, 0], [34, 96], [70, 0], [60, -45], [50, 30],
      [150, 0], [120, -80], [40, -50], [60, 0], [70, 60], [110, 0], [32, -118], [80, 0], [90, 42], [70, -36], [180, 0], [60, 70],
      [50, -55], [90, 0], [140, 60], [80, 0], [44, -90], [100, 0], [80, 35], [120, 0]],
    hills: [[0, 6], [180, 9], [420, 3], [640, 12], [900, 16], [1150, 8], [1400, 14], [1700, 5], [1950, 10], [2250, 4], [2600, 7], [3200, 7]],
    crests: [[560, 1.0, 13], [985, 1.3, 15], [1790, 1.35, 16], [2290, 0.9, 13]],
    open: [[0, 90], [860, 1040], [1690, 1880]],
  },
  {
    id: 'yo', name: 'Korpivaara', kind: 'Yö ja vesisade', grip: 0.72, half: 3.1, par: 135, seed: 23, hill: 6,
    road: [[80, 0], [60, -40], [60, 35], [80, 0], [50, 65], [70, 0], [36, -105], [90, 0], [90, 50], [60, -55], [110, 0], [60, 45], [50, -30],
      [70, 0], [34, 112], [60, 0], [100, -70], [120, 0], [70, 40], [50, -60], [80, 0], [130, 66], [60, 0], [38, -92], [90, 0], [60, 32],
      [60, -48], [140, 0], [60, 58], [90, 0], [60, -34], [110, 0]],
    hills: [[0, 4], [200, 8], [430, 15], [700, 20], [960, 12], [1200, 17], [1450, 9], [1700, 13], [1980, 5], [2250, 9], [2500, 4], [3200, 4]],
    crests: [[600, 0.8, 13], [1330, 0.9, 14], [2060, 0.9, 14]],
    open: [[0, 70], [1310, 1430]],
  },
  {
    id: 'lumi', name: 'Kaamosjärvi', kind: 'Luminen pakkasaamu', grip: 0.56, half: 3.6, par: 156, seed: 37, hill: 4,
    road: [[90, 0], [90, 35], [70, 0], [80, -60], [110, 0], [70, 45], [70, -40], [140, 0], [44, 100], [80, 0], [130, -65], [100, 0], [70, 50],
      [60, -35], [160, 0], [48, -108], [70, 0], [100, 45], [120, 0], [80, -52], [60, 48], [90, 0], [150, 75], [90, 0], [50, -95], [90, 0],
      [80, 40], [170, 0], [80, -30], [110, 0]],
    hills: [[0, 3], [240, 5], [520, 9], [800, 4], [1050, 7], [1350, 11], [1600, 5], [1900, 2], [2200, 6], [2500, 3], [3200, 3]],
    crests: [[490, 0.9, 15], [1290, 1.0, 16], [2370, 1.0, 16]],
    open: [[0, 90], [440, 600], [1210, 1400], [2300, 2480]],
  },
];

const NEAR = 16, SHOULDER = 0.45, DITCH = 1.7, BANK = 3.2;
const START = 12;                     // the start line's metres from the first sample
const GRADES = [18, 30, 48, 78, 125]; // a corner's smallest radius under these is grade 1, 2...

function buildStage(index) {
  const def = STAGES[index], pts = [], corners = [];
  let x = 0, z = 0, h = 0, s = 0;
  for (const [len, deg] of def.road) {
    // The turn fades in and out over a third of the piece at each end, as a real road's does.
    const n = Math.round(len / STEP), k0 = deg * RAD / (n * STEP) * 1.5, from = s;
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n, k = k0 * Math.min(1, t * 3, (1 - t) * 3);
      pts.push({ s, x, z, h, k });
      h += k * STEP / 2; x += Math.sin(h) * STEP; z -= Math.cos(h) * STEP; h += k * STEP / 2; s += STEP;
    }
    if (deg) corners.push({ from, to: s, deg, radius: 1 / Math.abs(k0) });
  }
  const length = s, finish = length - 70;
  for (const p of pts) {
    let y = def.hills[def.hills.length - 1][1];
    for (let i = 1; i < def.hills.length; i++) {
      const [a, ya] = def.hills[i - 1], [b, yb] = def.hills[i];
      if (p.s >= a && p.s < b) { y = mix(ya, yb, (1 - Math.cos(Math.PI * (p.s - a) / (b - a))) / 2); break; }
    }
    for (const [at, up, half] of def.crests) { const d = Math.abs(p.s - at) / half; if (d < 1) y += up * (1 + Math.cos(Math.PI * d)) / 2; }
    p.y = y; p.up = 0; p.rx = Math.cos(p.h); p.rz = Math.sin(p.h);
    p.open = def.open.some(([a, b]) => p.s >= a && p.s < b);
  }

  pts.forEach((p, i) => { p.up = ((pts[i + 1] || p).y - (pts[i - 1] || p).y) / 2; });

  // ---- Where is a spot from the road? ----
  const cells = new Map(), key = (a, b) => a * 4096 + b;
  pts.forEach((p, i) => { const k = key(Math.floor(p.x / NEAR), Math.floor(p.z / NEAR)); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(i); });
  // The nearest road sample within `reach` cells, or -1.
  function nearest(px, pz, reach = 4) {
    const cx = Math.floor(px / NEAR), cz = Math.floor(pz / NEAR);
    let best = -1, far = Infinity;
    for (let r = 0; r <= reach; r++) {
      if (best >= 0 && far < ((r - 1) * NEAR) ** 2) break;
      for (let a = cx - r; a <= cx + r; a++) for (let b = cz - r; b <= cz + r; b++) {
        if (Math.max(Math.abs(a - cx), Math.abs(b - cz)) !== r) continue;
        for (const i of cells.get(key(a, b)) || []) { const d = (pts[i].x - px) ** 2 + (pts[i].z - pz) ** 2; if (d < far) { far = d; best = i; } }
      }
    }
    return best;
  }
  // The spot on the road beside (px, pz), looked for near sample `hint`: { i, s, lat (right is +), y }.
  function onRoad(px, pz, hint) {
    let i = hint, far = Infinity;
    for (let j = Math.max(0, hint - 14); j <= Math.min(pts.length - 1, hint + 14); j++) {
      const d = (pts[j].x - px) ** 2 + (pts[j].z - pz) ** 2; if (d < far) { far = d; i = j; }
    }
    const p = pts[i], dx = px - p.x, dz = pz - p.z, along = clamp(dx * Math.sin(p.h) - dz * Math.cos(p.h), -STEP, STEP);
    // Between two samples the height bends smoothly, so the wheels feel no corners in the road.
    const a = along < 0 ? pts[Math.max(0, i - 1)] : p, b = along < 0 ? p : pts[Math.min(pts.length - 1, i + 1)], t = (along < 0 ? along + STEP : along) / STEP, u = 1 - t;
    const y = a.y * (1 + 2 * t) * u * u + a.up * t * u * u + b.y * t * t * (3 - 2 * t) - b.up * t * t * u;
    return { i, s: p.s + along, lat: dx * p.rx + dz * p.rz, y, h: p.h + p.k * along, k: p.k };
  }
  // A smooth height far from any road: the road's own heights, the near ones counting most.
  const coarse = pts.filter((p, i) => i % 12 === 0);
  function far(px, pz) {
    let sum = 0, w = 0;
    for (const p of coarse) { const d = (p.x - px) ** 2 + (p.z - pz) ** 2, q = 1 / (d * d + 9e5); sum += p.y * q; w += q; }
    return sum / w;
  }
  const snow = def.id === 'lumi';
  // The ground across the road: a crowned road, a ditch, a bank; in winter a ploughed snowbank.
  function across(lat) {
    const d = Math.abs(lat) - def.half;
    if (d <= 0) return 0.05 * (1 - (lat / def.half) ** 2);
    if (snow) return d < 0.3 ? d * 0.4 : d < 1.4 ? mix(0.12, 0.72, smooth(0.3, 1.4, d)) : mix(0.72, 0.5, smooth(1.4, BANK, d));
    if (d < SHOULDER) return -0.12 * d;
    return d < DITCH ? mix(-0.05, -0.5, smooth(SHOULDER, DITCH, d)) : mix(-0.5, 0.25, smooth(DITCH, BANK, d));
  }
  function wild(px, pz, lat) {
    const d = Math.abs(lat) - def.half;
    if (d <= BANK) return 0;
    const rough = (noise(px / 9, pz / 9) * 0.35 + noise(px / 31, pz / 31) * def.hill * 0.55 + noise(px / 83, pz / 83) * def.hill);
    return rough * smooth(BANK, 45, d);
  }
  function height(px, pz, at) {
    const d = Math.abs(at.lat) - def.half;
    const base = d <= BANK ? at.y : mix(at.y, far(px, pz), smooth(BANK, 40, d));
    return base + across(at.lat) + wild(px, pz, at.lat);
  }
  // The same anywhere, for the picture: `at` is looked up, and is null far from every road.
  function ground(px, pz) {
    const i = nearest(px, pz, 6);
    if (i < 0) return { at: null, y: far(px, pz) + across(60) + wild(px, pz, 60) };
    const at = onRoad(px, pz, i); at.lat = Math.sign(at.lat || 1) * Math.max(Math.abs(at.lat), Math.hypot(px - pts[i].x, pz - pts[i].z) - STEP);
    return { at, y: height(px, pz, at) };
  }

  // ---- Trees and stones, the same on every phone ----
  const roll = dice(def.seed), solids = [], NEEDLE = 0, BIRCH = 1, PINE = 2, STONE = 3;
  for (let i = 0; i < pts.length; i += 2) for (const side of [-1, 1]) for (let row = 0; row < 7; row++) {
    const p = pts[i], out = def.half + 4 + row * row * 1.35 + roll() * (2 + row * 2.2), size = roll(), what = roll(), jog = roll() * 4, keepIt = roll();
    if (keepIt > (p.open ? (row > 4 ? 0.35 : 0.05) : 0.78)) continue;
    const tx = p.x + p.rx * side * out + Math.sin(p.h) * jog, tz = p.z + p.rz * side * out - Math.cos(p.h) * jog, j = nearest(tx, tz, 2);
    if (j >= 0 && Math.hypot(pts[j].x - tx, pts[j].z - tz) < def.half + 3.6) continue;
    const type = row < 2 && what > 0.95 && !snow ? STONE : what < 0.52 ? NEEDLE : what < 0.74 ? PINE : BIRCH;
    solids.push({ x: tx, z: tz, i: j < 0 ? i : j, type, r: type === STONE ? 0.5 : 0.2, size: type === STONE ? 0.5 + size * 0.5 : (type === NEEDLE ? 7 : 9) + size * 8, turn: size * 40 });
  }
  const byPart = new Map();
  for (const t of solids) { const k = Math.floor(t.i / 8); if (!byPart.has(k)) byPart.set(k, []); byPart.get(k).push(t); }
  // What the car could touch beside sample i.
  function around(i) { const k = Math.floor(i / 8); return [k - 1, k, k + 1].flatMap(j => byPart.get(j) || []); }

  const stage = { index, def, pts, length, start: START, finish, corners, solids, snow, nearest, onRoad, height, ground, around };
  stage.notes = notesOf(stage);
  return stage;
}

// ---- The co-driver's notes ----
// One for each corner and jump, in order: grade 1 (a hairpin) to 6 (nearly flat out), as in a
// Finnish pace-note book, and the metres of straight to the next one.
const NUMBERS = ['', 'yksi', 'kaksi', 'kolme', 'neljä', 'viisi', 'kuusi'];
const FAR = { 50: 'viisikymmentä', 100: 'sata', 150: 'sataviisikymmentä', 200: 'kaksisataa' };
function notesOf(stage) {
  const list = stage.corners.map((c, i) => {
    const grade = GRADES.findIndex(r => c.radius < r) + 1 || 6, next = stage.corners[i + 1], deg = Math.abs(c.deg);
    const tail = next && next.from - c.to < 5 && Math.sign(next.deg) === Math.sign(c.deg) && next.radius < c.radius * 0.8 ? 'kiristyy' : c.to - c.from > 95 ? 'pitkä' : '';
    return { s: c.from, to: c.to, dir: Math.sign(c.deg), grade, tail, deg };
  });
  for (const [at, up, half] of stage.def.crests) list.push({ s: at - half, to: at + half, dir: 0, grade: 0, tail: up >= 1.2 ? 'hyppy' : 'nyppylä', deg: 0 });
  list.push({ s: stage.finish, to: stage.finish + 1, dir: 0, grade: 0, tail: 'maali', deg: 0 });
  list.sort((a, b) => a.s - b.s);
  list.forEach((n, i) => {
    const gap = i + 1 < list.length ? list[i + 1].s - n.to : 0;
    n.dist = gap < 40 ? 0 : clamp(Math.round(gap / 50) * 50, 50, 200);
    n.say = (n.dir ? `${n.dir < 0 ? 'Vasen' : 'Oikea'} ${n.grade === 1 ? 'neula' : NUMBERS[n.grade]}${n.tail ? ' ' + n.tail : ''}` : n.tail[0].toUpperCase() + n.tail.slice(1)) + (n.dist ? `, ${FAR[n.dist]}` : '');
  });
  return list;
}
