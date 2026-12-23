'use strict';
// Koulupako v1 (#708): the five places, in plain numbers. x to the right, y up, metres; every place
// starts near z = 0 and goes on towards -z. A place is made from its number and the game's seed
// alone, so a saved game finds the same pipes, hatch and key again.
//
// A solid is a box standing along the axes: middle x, z, half sizes w, d, bottom y0, top y1; with
// `r` it is a round stone. Options: hide (not drawn), grab (its edge can be climbed), see (does not
// block the camera), m [side, up, along, seconds a round], sink (goes down under the player).
const PLACES = ['Koulu', 'Putket', 'Laavaluola', 'Varasto', 'Loppukiri'];
function rng(seed) {
  let a = (seed >>> 0) || 1;
  return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
function buildPlace(n, seed) {
  const P = { n, name: PLACES[n], solids: [], deco: [], signs: [], uses: [], guard: null, kill: -4, start: [0, 0, 0] };
  // box: whole sizes. A box with movement or a name of its own (id) is drawn by itself.
  const box = (x, z, w, d, y0, y1, c, o) => { const s = Object.assign({ x, z, w: w / 2, d: d / 2, y0, y1, c, r: 0 }, o); s.bx = x; s.bz = z; s.b0 = y0; s.b1 = y1; P.solids.push(s); return s; };
  const deco = (g, c, x, y, z, sx, sy, sz, rot) => P.deco.push({ g, c, p: [x, y, z], s: [sx, sy, sz], r: rot });
  // A sign faces +z; ry turns it.
  const sign = (t, x, y, z, w, h, ry, bg, fg) => P.signs.push({ t, x, y, z, w, h, ry: ry || 0, bg: bg || '#fff8dc', fg: fg || '#22304a' });
  const use = (id, label, x, y, z, r) => { const u = { id, label, x, y, z, r: r || 1.7 }; P.uses.push(u); return u; };
  [koulu, putket, laava, varasto, loppu][n](P, rng(seed * 7 + n * 101 + 3), { box, deco, sign, use });
  return P;
}

// ---- 1. The school: a corridor, and the toilet with three stalls behind a door on the right ----
function koulu(P, rand, { box, deco, sign, use }) {
  Object.assign(P, { goal: 'Etsi vessasta salainen luukku', sky: '#cfe3ee', light: 1, start: [0, 0, -2.4] });
  const WALL = '#e9dfc6', LOW = '#7fb3a6';
  const wall = (x, z, w, d) => { box(x, z, w, d, 0, 3.4, WALL); box(x, z, w + 0.06, d + 0.06, 0, 1.1, LOW, { see: 1 }); };
  box(4, -12, 16, 31, -0.4, 0, '#b9a07a'); box(4, -12, 16, 31, 3.4, 3.7, '#f4f1e6');
  for (let i = 0; i < 14; i++) for (let j = 0; j < 3; j++) if ((i + j) % 2) deco('box', '#a98d64', -2 + j * 2, 0.004, 1 - i * 2, 2, 0.008, 2);
  wall(-3.15, -12, 0.3, 30); wall(0, 2.15, 6.6, 0.3); wall(0, -26.15, 6.6, 0.3);
  wall(3.15, -5.45, 0.3, 14.9); wall(3.15, -20.65, 0.3, 11.1); box(3.15, -14, 0.3, 2.2, 2.6, 3.4, WALL);
  sign('WC', 3.15 - 0.2, 2.95, -14, 1.3, 0.55, -Math.PI / 2, '#2f6fb5', '#ffffff');
  sign('WC', 2.2, 2.75, -12.6, 1.1, 0.5, 0, '#2f6fb5', '#ffffff'); deco('box', '#59636f', 2.2, 3.2, -12.64, 0.06, 0.5, 0.04);
  for (let i = 0; i < 7; i++) {
    box(-2.75, -3 - i * 0.92, 0.5, 0.88, 0, 1.9, ['#d9694f', '#e8b04a', '#4f8fc0'][i % 3]);
    deco('box', '#333b48', -2.49, 1.05, -2.75 - i * 0.92, 0.03, 0.16, 0.05);
  }
  const door = (x, z, t) => { const s = Math.sign(x); deco('box', '#8a5a34', x, 1.1, z, 0.1, 2.2, 1.2); deco('box', '#cfe9f5', x - s * 0.03, 1.55, z, 0.1, 0.6, 0.5); deco('ball', '#e8c860', x - s * 0.09, 1, z + 0.45, 0.05, 0.05, 0.05); sign(t, x - s * 0.07, 2.5, z, 0.9, 0.36, -s * Math.PI / 2, '#22304a', '#ffffff'); };
  door(-2.95, -13, '3 B'); door(-2.95, -21, '4 A'); door(2.95, -4, '2 A'); door(2.95, -20.5, '5 C');
  sign('Muista läksyt!', -2.95, 1.9, -17, 2.4, 1.1, Math.PI / 2, '#c99a5b', '#3a2412');
  box(2.55, -8.5, 0.6, 2.6, 0, 0.5, '#a9683a');
  for (const x of [-0.75, 0.75]) deco('box', '#4d6f86', x, 1.2, -25.96, 1.4, 2.4, 0.08), deco('box', '#d5ecf7', x, 1.5, -25.93, 1, 1.2, 0.08);
  sign('ULOS', 0, 2.75, -25.95, 1.2, 0.4, 0, '#2f9a55', '#ffffff');
  use('ulko', 'Kokeile ovea', 0, 0, -25.6, 1.9);
  for (const z of [-3, -10, -17, -23]) deco('box', '#ffffff', 0, 3.37, z, 0.5, 0.06, 2.4);
  // The toilet: x 3.3 to 11.3, z -9.5 to -18.5.
  const TILE = '#d8ecef';
  const tiled = (x, z, w, d) => { box(x, z, w, d, 0, 3.4, TILE); box(x, z, w + 0.05, d + 0.05, 1.3, 1.45, '#4aa0b0', { see: 1 }); };
  tiled(7.3, -9.35, 8, 0.3); tiled(7.3, -18.65, 8, 0.3); tiled(11.45, -14, 0.3, 9);
  box(7.3, -14, 8, 9, -0.1, 0.01, '#9fc4cc');
  box(10.2, -9.95, 2.2, 0.9, 0, 3.4, TILE); box(10.2, -18.05, 2.2, 0.9, 0, 3.4, TILE);
  for (let i = 0; i < 3; i++) { const x = 4.6 + i * 1.5; box(x, -9.8, 0.8, 0.6, 0.7, 0.95, '#ffffff'); deco('box', '#bfe3f2', x, 1.8, -9.49, 0.8, 0.9, 0.04); deco('cyl', '#9aa6b0', x, 1.05, -9.6, 0.04, 0.25, 0.04); }
  deco('box', '#ffffff', 6.5, 3.37, -14, 2.4, 0.06, 0.5);
  P.hatch = Math.floor(rand() * 3); P.taken = (P.hatch + 1 + Math.floor(rand() * 2)) % 3;
  for (let i = 0; i < 4; i++) box(10.2, -10.4 - i * 2.4, 2.2, 0.1, 0.1, 2.2, '#5f8fae');
  for (let i = 0; i < 3; i++) {
    const z = -11.6 - i * 2.4;
    box(10.9, z + 0.6, 0.7, 0.55, 0, 0.5, '#ffffff'); box(11.2, z + 0.6, 0.25, 0.6, 0.5, 1.1, '#f2f6f8');
    box(9.1, z, 0.1, 2.3, 0.12, 2.1, '#e8a23f', { id: 'koppi' + i, swing: 1 });
    use('koppi' + i, 'Avaa ovi', 9.1, 0, z, 1.35);
  }
  const hz = -11.6 - P.hatch * 2.4 - 0.5;
  deco('box', '#4a525c', 11.28, 0.75, hz, 0.08, 1.24, 1.14); deco('box', '#8b97a3', 11.24, 0.75, hz, 0.08, 1.04, 0.94); deco('cyl', '#e8c23f', 11.18, 0.75, hz + 0.3, 0.06, 0.3, 0.06);
  for (let k = 0; k < 3; k++) deco('box', '#4a525c', 11.19, 0.5 + k * 0.2, hz - 0.1, 0.03, 0.06, 0.5);
  use('luukku', 'Avaa luukku', 11.1, 0, hz, 1.5).needs = 'koppi' + P.hatch;
}

// ---- 2. The pipes: four rooms with three pipes each, one of them right ----
const FORK = { step: 21, gap: 4.6, deep: 7, curtain: 6, end: 12.5 };
const CLUES = [
  { t: 'Seuraa tuulta', kind: 'tuuli' }, { t: 'Vartijalla on kuraiset kengät', kind: 'jaljet' },
  { t: 'Vartijalla on taskulamppu', kind: 'valo' }, { t: 'Maan alla on kuuma', kind: 'kuuma' },
];
function putket(P, rand, { box, sign }) {
  Object.assign(P, { goal: 'Valitse oikea putki, tai vartija nappaa', sky: '#1c2730', light: 0.62, forks: [], start: [0, 0, -3] });
  let cx = 0;
  const C = '#6d7f86', C2 = '#54646b';
  for (let j = 0; j < 4; j++) {
    const z0 = -j * FORK.step, zw = z0 - FORK.deep, right = Math.floor(rand() * 3), f = { j, cx, z0, zw, right, clue: CLUES[j], x: [-1, 0, 1].map(k => cx + k * FORK.gap) };
    P.forks.push(f);
    box(cx, z0 - 3.5, 14.6, 7.3, -0.4, 0, C2); box(cx, z0 - 3.5, 14.6, 7.6, 5, 5.3, C2);
    for (const s of [-1, 1]) box(cx + s * 7.15, z0 - 3.5, 0.3, 7.6, 0, 5, C);
    // The way in, or a plain wall behind the first room.
    if (j) { for (const s of [-1, 1]) box(cx + s * 4.25, z0 + 0.15, 5.5, 0.3, 0, 5, C); box(cx, z0 + 0.15, 3, 0.3, 3.4, 5, C); } else box(cx, z0 + 0.15, 14, 0.3, 0, 5, C);
    // The front wall: drawn with round holes, solid between them.
    for (const [a, b] of [[-7, -6.1], [-3.1, -1.5], [1.5, 3.1], [6.1, 7]]) box(cx + (a + b) / 2, zw - 0.15, b - a, 0.3, 0, 5, C, { hide: 1 });
    box(cx, zw - 0.15, 14, 0.3, 3.4, 5, C, { hide: 1 });
    f.x.forEach((x, k) => {
      const len = k === right ? FORK.step - FORK.deep : FORK.end, zm = zw - len / 2;
      box(x, zm, 3, len, -0.4, 0, '#3f4c52'); box(x, zm, 3.2, len, 3.4, 3.6, C, { hide: 1 });
      for (const s of [-1, 1]) box(x + s * 1.6, zm, 0.2, len, 0, 3.4, C, { hide: 1 });
      if (k !== right) box(x, zw - len - 0.1, 3.2, 0.2, 0, 3.4, '#20282c');
    });
    sign(f.clue.t, cx, 4.3, zw + 0.03, 6.4, 0.85, 0, '#e8d9a8', '#5a2a18');
    cx = f.x[right];
  }
}

// ---- 3. The lava cave: over the stones to the opening at the back ----
function laava(P, rand, { box, deco }) {
  Object.assign(P, { goal: 'Hypi kiviä pitkin, älä putoa laavaan', sky: '#2a100c', light: 0.8, kill: 0.1, lava: 1, jets: [], route: [], start: [0, 2, 0] });
  const go = s => { P.route.push(s); return s; }, ROCK = '#8a6a5c';
  const stone = (x, z, r, y, o) => go(box(x, z, r * 2, r * 2, y - 3, y, ROCK, Object.assign({ r, grab: 1 }, o)));
  const slab = (x, z, w, d, y, o) => go(box(x, z, w, d, y - 3, y, '#7a5c50', Object.assign({ grab: 1 }, o)));
  slab(0, -0.5, 18, 7, 2);
  stone(0, -7.3, 1.5, 2); stone(2.2, -11.2, 1.4, 2.1); stone(-0.5, -14.6, 1.3, 2.4);
  for (const [x, z] of [[-3.4, -17.8], [-1.2, -21.6], [2, -24.8]]) stone(x, z, 1.35, 2.4, { sink: 1, c: '#c98f5a', id: 'uppo' + z });
  slab(0, -30, 8, 4, 2.4);
  slab(0, -36, 3, 3, 2.4, { m: [3.2, 0, 0, 7], id: 'lautta', y0: 1.9, c: '#a87b4a' }).b0 = 1.9;
  stone(0, -41, 1.4, 2.4); slab(0, -47.7, 1, 7.4, 2.4);
  stone(0, -55.4, 1.4, 2.4); stone(0, -60.2, 1.4, 2.4); slab(0, -68, 18, 8, 2.4);
  P.jets.push({ x: 0, z: -53, at: 0 }, { x: 0, z: -57.8, at: 1.6 });
  for (const s of [-1, 1]) box(s * 9.6, -34, 1.2, 78, -1, 12, '#4a322c');
  box(0, 3.6, 20, 1.2, -1, 12, '#4a322c'); box(0, -34, 20, 78, 12, 13, '#33211d');
  for (const s of [-1, 1]) box(s * 5.6, -72.6, 8.2, 1.2, -1, 12, '#4a322c'); box(0, -72.6, 3.2, 1.2, 5.8, 12, '#4a322c');
  box(0, -74.05, 4, 4.2, -1, 2.4, '#3a2a26'); box(0, -76.5, 4, 1, 2, 6, '#120a08');
  for (let i = 0; i < 46; i++) { const s = i % 2 ? 1 : -1, z = 1 - i * 1.6, q = rand(); deco('rock', ['#5a3d35', '#4a322c', '#6a4a3e'][i % 3], s * (8.6 + q * 0.5), 1 + rand() * 8, z, 1 + q, 1.2 + rand() * 1.6, 1.4); }
  for (let i = 0; i < 26; i++) { const h = 1.2 + rand() * 2.6; deco('cone', '#4a322c', -7.5 + rand() * 15, 12 - h / 2, -2 - rand() * 66, 0.35 + rand() * 0.4, h, 0.4, [Math.PI, 0, 0]); }
}
const JET = { T: 3.2, warn: 0.8, on: 1.1, r: 0.6 };   // each round: quiet, then bubbles, then fire
const jetPhase = (j, t) => { const p = (t + j.at) % JET.T, a = JET.T - JET.on; return p >= a ? 2 : p >= a - JET.warn ? 1 : 0; };

// ---- 4. The key room: the key is in one of the cabinets, the guard walks round ----
const JUNK = ['Vanha eväsleipä. Yök!', 'Yksi yksinäinen sukka.', 'Rehtorin varaperuukki!'];
function varasto(P, rand, { box, deco, sign, use }) {
  Object.assign(P, { goal: 'Etsi avain kaapeista, varo vartijaa', sky: '#26303c', light: 0.85, start: [0, 0, -1.4] });
  box(0, -11, 24, 27, -0.4, 0, '#7c8088'); box(0, -11, 24, 27, 6, 6.3, '#4d5560');
  const W = '#97a3ad';
  for (const s of [-1, 1]) box(s * 12.15, -11, 0.3, 27, 0, 6, W);
  box(0, 2.35, 24, 0.3, 0, 6, W); for (const s of [-1, 1]) box(s * 6.7, -24.15, 10.6, 0.3, 0, 6, W); box(0, -24.15, 2.8, 0.3, 3, 6, W);
  box(0, -24.15, 2.8, 0.24, 0, 3, '#b03a2e', { id: 'ovi', swing: 1 });
  sign('ULOS', 0, 3.5, -23.95, 1.8, 0.6, 0, '#2f9a55', '#ffffff');
  use('ovi', 'Avaa ovi', 0, 0, -23.8, 2);
  const crate = (x, z, w, d, h) => box(x, z, w, d, 0, h, '#b5813f', { grab: 1, crate: 1 });
  crate(0, -12.5, 6, 3.6, 2.4); crate(-3.6, -4.4, 2.2, 1.8, 1.7); crate(4.2, -4.2, 3, 1.6, 1.7);
  crate(-10.4, -12.4, 1.8, 2.6, 1.8); crate(10.6, -8, 1.8, 2, 1.8); crate(-1, -20.2, 4, 1.6, 1.7);
  crate(6.7, -21.6, 1.8, 1.8, 1.3); crate(9.8, -21.6, 4, 4, 2.6);
  P.cabinets = [[-11.6, -5, 0, 1], [11.6, -13, 0, -1], [-11.6, -19.5, 0, 1], [11.2, -21.6, 2.6, -1]];
  P.key = 1 + Math.floor(rand() * 3);   // never in the one by the way in
  P.cabinets.forEach(([x, z, y, s], i) => {
    box(x, z, 0.8, 1.4, y, y + 2, '#3f6f8f'); deco('box', '#5b93b8', x + s * 0.41, y + 1, z, 0.04, 1.8, 1.24); deco('box', '#22303c', x + s * 0.44, y + 1, z, 0.03, 1.8, 0.04);
    use('kaappi' + i, 'Avaa kaappi', x + s * 0.4, y, z, 1.7);
  });
  for (let i = 0; i < 6; i++) deco('box', '#e8c23f', -7 + (i % 3) * 7, 0.004, i < 3 ? -8 : -17, 1.6, 0.008, 0.16);
  for (const x of [-6, 0, 6]) deco('box', '#ffffff', x, 5.96, -11, 0.4, 0.06, 6);
  P.guard = { way: [[-7, -8], [7, -8], [7, -17], [-7, -17]], at: 2 };
}

// ---- 5. The last run: the guard behind, daylight ahead ----
function loppu(P, rand, { box, deco, sign }) {
  Object.assign(P, { goal: 'Juokse!', sky: '#bfe6ff', light: 1, start: [0, 0, 0], kill: -2.5, end: -94, pits: [[-17, -19.6], [-47, -49.8]], bars: [-10, -40, -55, -58.5] });
  const F = '#8b8f98', W = '#c98a5a', tunnel = [3.3, -17, -19.6, -47, -49.8, -76];
  for (let i = 0; i < tunnel.length; i += 2) box(0, (tunnel[i] + tunnel[i + 1]) / 2, 5.6, tunnel[i] - tunnel[i + 1], -3.6, 0, F);
  for (const s of [-1, 1]) box(s * 2.75, -40.5, 0.3, 88, -4, 8, W); box(0, 3.15, 5.6, 0.3, 0, 8, W);
  box(0, -36.4, 5.6, 79.4, 4, 4.3, '#e6ddca'); box(0, -80.2, 5.6, 8.6, 7.6, 7.9, '#e6ddca'); box(0, -76.1, 5.6, 0.2, 4, 7.7, W);
  for (const [a, b] of P.pits) { deco('box', '#ffd23f', 0, 0.004, a + 0.25, 5.2, 0.01, 0.3); box(0, (a + b) / 2, 5.6, a - b, -4, -3.9, '#1a1c22'); }
  for (const z of P.bars) { box(0, z, 5.2, 0.45, 0, 0.75, '#d9694f', { grab: 1 }); deco('box', '#ffffff', 0, 0.45, z + 0.23, 5.2, 0.16, 0.02); }
  // Stacked lockers that leave one side open.
  for (const [s, z] of [[-1, -26.5], [1, -33], [-1, -64], [1, -70]]) box(s * 1.15, z, 2.9, 0.8, 0, 2.6, '#4f8fc0');
  for (let i = 0; i < 9; i++) box(0, -76.5 - i * 0.9, 5.6, 0.95, -0.4, 0.4 * (i + 1), '#a8adb8');   // the stairs, up to 3.6
  for (let i = 0; i < 9; i++) deco('box', '#ffffff', 0, 3.96, -4 - i * 8.4, 0.5, 0.06, 2.2);
  box(0, -114.3875, 90, 60.425, 0, 3.6, '#74c15c');   // starts where the last stair ends: no gap to land in
  for (const s of [-1, 1]) box(s * 14, -84.2, 22.2, 0.6, 3.6, 12, '#b8553f'); box(0, -84.2, 6, 0.6, 7.6, 12, '#b8553f');
  sign('KOULU', 0, 9.6, -84.55, 5, 1.5, Math.PI, '#fff8dc', '#b8553f');
  for (let i = 0; i < 4; i++) for (const s of [-1, 1]) deco('box', '#cfeaf7', s * (6 + i * 4.6), 8, -84.55, 2.2, 2.4, 0.1);
  deco('box', '#d9c58c', 0, 3.605, -96, 4, 0.01, 23);
  for (let i = 0; i < 24; i++) { const s = i % 2 ? 1 : -1, x = s * (6 + rand() * 26), z = -92 - rand() * 46, h = 3 + rand() * 3; deco('cyl', '#7a5236', x, 4.2, z, 0.2, 1.4, 0.2); deco('ball', i % 3 ? '#4f9d4a' : '#66b155', x, 4.4 + h / 2, z, h * 0.42, h * 0.5, h * 0.42); }
  deco('ball', '#fff3b0', -30, 62, -200, 9, 9, 9);
  P.guard = { chase: 1 };
}
