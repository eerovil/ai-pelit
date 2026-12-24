'use strict';
// Kameleontti v2 (#713): the house in plain numbers, with no drawing. One floor of five rooms, open
// above like a doll's house, full of furniture made of boxes. The colour at any point of any surface
// comes from patColor() alone: draw3d.js paints its textures with it, a finger picks a colour with it
// and the computer judges with it how well a hider matches, so the three can never disagree.
//
// Space: x to the right, z towards the viewer, y up, metres; yaw 0 looks along -z and grows to the
// left (as in three.js). A prop's front is +z when its `rot` (quarter turns, the same way) is 0.
const TAU = Math.PI * 2;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const wrap = a => { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a; };
function rng(seed) {
  let a = (seed >>> 0) || 1;
  return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
const HX = 9, HZ = 6.5, WALL_H = 2.7, WALL_T = 0.1, DOOR_H = 2.15;

// ---- Patterns: a colour, or [type, colours..., size in metres]; `period` is where it repeats ----
const BOOKS = ['#c0392b', '#2c6fa6', '#e0a526', '#3f8f5b', '#7b4a9c', '#e6dccb', '#d9682e', '#35495e'];
const frac = v => v - Math.floor(v);
function patColor(p, u, v) {
  if (typeof p === 'string') return p;
  const [type, a, b, s] = p, i = Math.floor(u / s), j = Math.floor(v / s);
  switch (type) {
    case 'stripes': return i & 1 ? b : a;
    case 'checks': return i + j & 1 ? b : a;
    case 'tiles': return frac(u / s) < 0.07 || frac(v / s) < 0.07 ? b : a;
    case 'dots': return Math.hypot(frac(u / s + (j & 1) / 2) - 0.5, frac(v / s) - 0.5) < 0.25 ? b : a;
    case 'planks': return frac(v / s) < 0.05 || (frac(u / (s * 6) + (j & 1) / 2) < 0.012) ? b : (j & 1 ? p[4] : a);
    case 'bricks': return frac(v / s) < 0.1 || frac(u / (s * 2) + (j & 1) / 2) < 0.05 ? b : a;
    case 'half': return v < 1 ? (frac(u / s) < 0.07 || frac(v / s) < 0.07 ? p[4] : a) : v < 1.08 ? p[5] : b;   // tiles below, paint above
    case 'books': return BOOKS[(i * 7 + (i >> 2) * 3 & 63) % BOOKS.length];
  }
  return a;
}
const patPeriod = p => typeof p === 'string' ? [1, 1] : p[0] === 'planks' ? [p[3] * 6, p[3] * 2] : p[0] === 'bricks' ? [p[3] * 2, p[3] * 2] : p[0] === 'half' ? [p[3], WALL_H] : p[0] === 'books' ? [p[3] * 64, 1] : [p[3] * 2, p[3] * 2];

// ---- The rooms: [x0, z0, x1, z1], wallpaper and floor; doors: a gap in both rooms' walls ----
const ROOMS = [
  { name: 'Lastenhuone', at: [-9, -6.5, -3, 0], wall: ['stripes', '#8ccbe8', '#f6f1dc', 0.3], floor: ['planks', '#d9a867', '#b5834a', 0.2, '#cf9c5a'] },
  { name: 'Kylpyhuone', at: [-3, -6.5, 2, 0], wall: ['half', '#5fb8b0', '#eef4ee', 0.25, '#d8efe9', '#2f7f7a'], floor: ['checks', '#f2f2ee', '#3f5563', 0.4] },
  { name: 'Makuuhuone', at: [2, -6.5, 9, 0], wall: ['dots', '#b990cf', '#f3dff0', 0.4], floor: ['planks', '#8a5a3b', '#6b432a', 0.2, '#7f5133'] },
  { name: 'Olohuone', at: [-9, 0, 1, 6.5], wall: ['stripes', '#e8b04a', '#d1912f', 0.24], floor: ['planks', '#b97a45', '#935c30', 0.2, '#ad6f3c'] },
  { name: 'Keittiö', at: [1, 0, 9, 6.5], wall: ['bricks', '#c96a50', '#ecd9c4', 0.16], floor: ['checks', '#f0dfb4', '#b9543f', 0.4] },
];
// [x, z, along]: the middle of the gap, and the way the wall runs. Every room has two ways out.
const DOORS = [[-6, 0, 'x', 1.4], [-3, -4.6, 'z', 1.3], [-1.2, 0, 'x', 1.3], [2, -2, 'z', 1.3], [5.2, 0, 'x', 1.4], [1, 3.6, 'z', 2.4]];

// ---- The things: parts are [shape, x, y (bottom), z, w, h, d, pattern]; a round one is drawn round
// but stands, stops and shows its colour as its box. `hide`: a hider can turn into one (Prop hunt). ----
const box = (x, y, z, w, h, d, p) => ['box', x, y, z, w, h, d, p], cyl = (x, y, z, w, h, p) => ['cyl', x, y, z, w, h, w, p], ball = (x, y, z, w, h, p) => ['ball', x, y, z, w, h, w, p];
const legs = (w, d, h, t, p) => [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => box(a * (w - t) / 2, 0, b * (d - t) / 2, t, h, t, p));
const KINDS = {
  tuoli: { name: 'tuoli', hide: 1, w: 0.5, d: 0.5, h: 1, parts: [...legs(0.46, 0.46, 0.45, 0.06, '#7a4a2a'), box(0, 0.45, 0, 0.48, 0.07, 0.48, '#d94f43'), box(0, 0.52, -0.21, 0.46, 0.48, 0.06, '#7a4a2a')] },
  jakkara: { name: 'jakkara', hide: 1, w: 0.42, d: 0.42, h: 0.5, parts: [...legs(0.4, 0.4, 0.44, 0.06, '#e8d3a8'), box(0, 0.44, 0, 0.42, 0.07, 0.42, '#4fa3d1')] },
  nojatuoli: { name: 'nojatuoli', hide: 1, w: 0.95, d: 0.85, h: 1, parts: [box(0, 0.08, 0.04, 0.6, 0.36, 0.74, '#3f8a6b'), box(0, 0.1, -0.33, 0.95, 0.88, 0.2, '#347659'), box(-0.4, 0.08, 0.06, 0.18, 0.54, 0.7, '#347659'), box(0.4, 0.08, 0.06, 0.18, 0.54, 0.7, '#347659'), ...legs(0.85, 0.75, 0.08, 0.08, '#5b3a22')] },
  kukka: { name: 'kukkaruukku', hide: 1, w: 0.5, d: 0.5, h: 1.15, parts: [cyl(0, 0, 0, 0.36, 0.34, '#c8663c'), cyl(0, 0.3, 0, 0.4, 0.06, '#b2552e'), cyl(0, 0.36, 0, 0.05, 0.3, '#5b7a35'), ball(0, 0.55, 0, 0.5, 0.6, '#3f9a4b')] },
  lamppu: { name: 'lamppu', hide: 1, w: 0.44, d: 0.44, h: 1.6, parts: [cyl(0, 0, 0, 0.32, 0.05, '#40444d'), cyl(0, 0.05, 0, 0.05, 1.2, '#40444d'), cyl(0, 1.2, 0, 0.44, 0.38, '#f7e3a1')] },
  roskis: { name: 'roskis', hide: 1, w: 0.36, d: 0.36, h: 0.55, parts: [cyl(0, 0, 0, 0.34, 0.47, '#8d99a6'), cyl(0, 0.47, 0, 0.36, 0.07, '#5d6873')] },
  yopoyta: { name: 'yöpöytä', hide: 1, w: 0.5, d: 0.45, h: 0.55, parts: [box(0, 0, 0, 0.5, 0.55, 0.42, '#a8683c'), box(0, 0.3, 0.215, 0.42, 0.18, 0.02, '#8a5230'), box(0, 0.07, 0.215, 0.42, 0.18, 0.02, '#8a5230')] },
  lelulaatikko: { name: 'lelulaatikko', hide: 1, w: 0.8, d: 0.5, h: 0.5, parts: [box(0, 0, 0, 0.78, 0.42, 0.48, ['stripes', '#ef6f6c', '#ffd166', 0.13]), box(0, 0.42, 0, 0.8, 0.07, 0.5, '#4d7ea8')] },
  pallo: { name: 'pallo', hide: 1, w: 0.5, d: 0.5, h: 0.5, parts: [ball(0, 0, 0, 0.5, 0.5, '#e8483f')] },
  nalle: { name: 'nalle', hide: 1, w: 0.5, d: 0.45, h: 0.8, parts: [ball(0, 0, 0, 0.44, 0.46, '#b27a44'), ball(0, 0.38, 0, 0.36, 0.36, '#b27a44'), ball(-0.15, 0.66, 0, 0.14, 0.14, '#8d5c30'), ball(0.15, 0.66, 0, 0.14, 0.14, '#8d5c30'), ball(0, 0.44, 0.13, 0.16, 0.14, '#e8cfa4'), ball(-0.18, 0, 0.17, 0.17, 0.17, '#8d5c30'), ball(0.18, 0, 0.17, 0.17, 0.17, '#8d5c30')] },
  pesukone: { name: 'pesukone', hide: 1, w: 0.62, d: 0.6, h: 0.88, parts: [box(0, 0, 0, 0.62, 0.88, 0.58, '#eef1f4'), box(0, 0.72, 0.295, 0.56, 0.12, 0.01, '#aab6c2'), box(0, 0.2, 0.295, 0.4, 0.4, 0.015, '#4a5a6a')] },
  kori: { name: 'pyykkikori', hide: 1, w: 0.46, d: 0.46, h: 0.6, parts: [cyl(0, 0, 0, 0.44, 0.52, '#dcbf8a'), cyl(0, 0.5, 0, 0.46, 0.08, '#c4a26a')] },
  laatikko: { name: 'pahvilaatikko', hide: 1, w: 0.6, d: 0.6, h: 0.55, parts: [box(0, 0, 0, 0.6, 0.55, 0.6, '#c99b62'), box(0, 0.55, 0, 0.1, 0.006, 0.6, '#e8dcb8'), box(0, 0.38, 0.301, 0.1, 0.17, 0.004, '#e8dcb8')] },
  jaakaappi: { name: 'jääkaappi', hide: 1, w: 0.7, d: 0.68, h: 1.75, parts: [box(0, 0, 0, 0.7, 1.75, 0.64, '#e9eef0'), box(0, 1.13, 0.325, 0.68, 0.015, 0.01, '#9fb0b8'), box(0.26, 1.2, 0.335, 0.04, 0.3, 0.03, '#7d8c94'), box(0.26, 0.7, 0.335, 0.04, 0.35, 0.03, '#7d8c94')] },
  sohva: { w: 2.2, d: 0.9, h: 0.85, parts: [box(0, 0.08, 0.05, 1.8, 0.36, 0.8, '#4a7fb5'), box(0, 0.08, -0.35, 2.2, 0.78, 0.2, '#3c6a99'), box(-1, 0.08, 0.05, 0.2, 0.55, 0.8, '#3c6a99'), box(1, 0.08, 0.05, 0.2, 0.55, 0.8, '#3c6a99'), box(-0.55, 0.44, -0.16, 0.42, 0.34, 0.14, ['checks', '#f2c14e', '#e07a5f', 0.105])] },
  sohvapoyta: { w: 1.2, d: 0.6, h: 0.45, parts: [...legs(1.15, 0.55, 0.4, 0.07, '#6b432a'), box(0, 0.4, 0, 1.2, 0.05, 0.6, '#8a5a3b')] },
  tv: { w: 1.6, d: 0.42, h: 1.2, parts: [box(0, 0, 0, 1.6, 0.42, 0.42, '#5a3d2b'), box(0, 0.42, 0, 0.4, 0.05, 0.2, '#22262c'), box(0, 0.47, 0, 1.25, 0.72, 0.06, '#22262c'), box(0, 0.51, 0.032, 1.17, 0.64, 0.006, '#37506b')] },
  hylly: { w: 1.4, d: 0.34, h: 2, parts: [box(-0.68, 0, 0, 0.04, 2, 0.34, '#7a4f30'), box(0.68, 0, 0, 0.04, 2, 0.34, '#7a4f30'), box(0, 0, -0.155, 1.36, 2, 0.03, '#6b4327'), ...[0, 0.48, 0.96, 1.44, 1.96].map(y => box(0, y, 0, 1.36, 0.04, 0.34, '#7a4f30')), ...[0.04, 0.52, 1, 1.48].map((y, i) => box(i % 2 ? 0.1 : -0.08, y, -0.02, 1.12, 0.34, 0.22, ['books', '', '', 0.07]))] },
  poyta: { w: 1.8, d: 0.95, h: 0.76, parts: [...legs(1.7, 0.85, 0.7, 0.08, '#f1ead8'), box(0, 0.7, 0, 1.8, 0.06, 0.95, '#c08a52')] },
  kaapisto: { w: 2.4, d: 0.6, h: 0.92, parts: [box(0, 0, 0, 2.4, 0.86, 0.56, ['stripes', '#5b9279', '#528571', 0.6]), box(0, 0.86, 0, 2.4, 0.06, 0.6, '#e8e2d4')] },
  hella: { w: 0.62, d: 0.6, h: 0.93, parts: [box(0, 0, 0, 0.62, 0.9, 0.58, '#f1f1ee'), box(0, 0.15, 0.295, 0.5, 0.42, 0.012, '#2f343a'), box(0, 0.9, 0, 0.62, 0.02, 0.58, '#2f343a')] },
  sanky: { w: 1.7, d: 2.1, h: 1, parts: [box(0, 0, 0, 1.7, 0.3, 2.1, '#8d5a35'), box(0, 0.3, 0, 1.62, 0.2, 2, '#f4efe6'), box(0, 0.5, 0.3, 1.66, 0.05, 1.4, ['checks', '#6c8ebf', '#dbe6f4', 0.2]), box(0, 0, -1.02, 1.7, 1, 0.07, '#7a4b2a'), box(-0.4, 0.5, -0.72, 0.6, 0.12, 0.36, '#ffffff'), box(0.4, 0.5, -0.72, 0.6, 0.12, 0.36, '#ffffff')] },
  lastensanky: { w: 1, d: 1.9, h: 0.8, parts: [box(0, 0, 0, 1, 0.28, 1.9, '#f5f5f0'), box(0, 0.28, 0, 0.92, 0.16, 1.82, '#ffffff'), box(0, 0.44, 0.25, 0.96, 0.05, 1.3, ['dots', '#ff9aa2', '#fff1d6', 0.24]), box(0, 0, -0.92, 1, 0.8, 0.06, '#e76f51')] },
  kaappi: { w: 1.5, d: 0.6, h: 2.1, parts: [box(0, 0, 0, 1.5, 2.1, 0.58, ['stripes', '#d9c3a0', '#cfb68e', 0.75]), box(-0.08, 0.95, 0.3, 0.03, 0.2, 0.03, '#5d5145'), box(0.08, 0.95, 0.3, 0.03, 0.2, 0.03, '#5d5145')] },
  amme: { w: 1.7, d: 0.8, h: 0.6, parts: [box(0, 0, 0, 1.7, 0.15, 0.8, '#fafafa'), box(0, 0.15, -0.36, 1.7, 0.45, 0.08, '#fafafa'), box(0, 0.15, 0.36, 1.7, 0.45, 0.08, '#fafafa'), box(-0.81, 0.15, 0, 0.08, 0.45, 0.64, '#fafafa'), box(0.81, 0.15, 0, 0.08, 0.45, 0.64, '#fafafa')] },
  pontto: { w: 0.42, d: 0.68, h: 0.85, parts: [box(0, 0, 0.05, 0.28, 0.38, 0.42, '#f7f7f7'), box(0, 0.38, 0.08, 0.4, 0.06, 0.5, '#ffffff'), box(0, 0.35, -0.25, 0.42, 0.5, 0.18, '#f0f0f0')] },
  lavuaari: { w: 0.8, d: 0.45, h: 1.7, parts: [box(0, 0, 0, 0.7, 0.75, 0.4, '#87b5a8'), box(0, 0.75, 0, 0.8, 0.12, 0.45, '#ffffff'), box(0, 1.1, -0.2, 0.6, 0.6, 0.03, '#bcd9e6')] },
  matto: { w: 2.6, d: 1.7, h: 0.02, flat: 1, parts: [box(0, 0, 0, 2.6, 0.02, 1.7, ['stripes', '#a33b3b', '#e7cfa2', 0.2])] },
  leikkimatto: { w: 2, d: 2, h: 0.02, flat: 1, parts: [box(0, 0, 0, 2, 0.02, 2, ['checks', '#7bc86c', '#f7d154', 0.5])] },
};
const HIDE_KINDS = Object.keys(KINDS).filter(k => KINDS[k].hide);
// What always stands where it stands: [kind, x, z, rot].
const FURNITURE = [
  ['sohva', -6, 5.9, 2], ['matto', -5.8, 3.6, 0], ['sohvapoyta', -5.8, 3.9, 0], ['tv', -8.6, 2.6, 1], ['hylly', -3.2, 0.36, 0], ['hylly', -2.2, 6.2, 2], ['nojatuoli', -3.6, 4.2, 3], ['lamppu', -8.6, 6, 0], ['kukka', -8.5, 0.6, 0], ['kukka', 0.4, 5.9, 0],
  ['poyta', 5.2, 3.6, 0], ['tuoli', 4.7, 4.4, 2], ['tuoli', 5.7, 4.4, 2], ['tuoli', 4.7, 2.8, 0], ['tuoli', 5.7, 2.8, 0], ['kaapisto', 6.6, 6.1, 2], ['hella', 5.05, 6.1, 2], ['jaakaappi', 8.5, 6.05, 2], ['roskis', 8.6, 5.2, 0], ['kaapisto', 8.6, 2, 3], ['jakkara', 2, 6, 0], ['laatikko', 1.6, 0.6, 0],
  ['lastensanky', -8.3, -5.4, 0], ['leikkimatto', -5.6, -3, 0], ['lelulaatikko', -4, -6.1, 0], ['lelulaatikko', -8.6, -1.6, 1], ['nalle', -5.8, -6.1, 0], ['pallo', -4.8, -2.4, 0], ['yopoyta', -7.3, -6.15, 0], ['kaappi', -3.95, -0.45, 2], ['jakkara', -7.2, -2.6, 0],
  ['amme', -1.9, -6, 0], ['pontto', 0.3, -6.05, 0], ['lavuaari', 1.66, -4.6, 3], ['pesukone', 1.55, -5.95, 0], ['pesukone', 1.55, -0.45, 2], ['kori', 0.8, -0.45, 0], ['kori', -2.6, -2.6, 0],
  ['sanky', 5.6, -5.3, 0], ['yopoyta', 4.3, -6.15, 0], ['yopoyta', 6.9, -6.15, 0], ['kaappi', 8.6, -3.2, 3], ['nojatuoli', 8.2, -0.65, 2], ['lamppu', 8.6, -6.1, 0], ['kukka', 2.5, -6, 0], ['laatikko', 2.5, -0.5, 0], ['matto', 5.6, -2.6, 0],
];

// ---- The solids: every part as a box in the house's own axes ----
function addProp(out, kind, x, z, rot) {
  const c = [1, 0, -1, 0][rot & 3], s = [0, 1, 0, -1][rot & 3];
  for (const [shape, px, y, pz, w, h, d, pat] of KINDS[kind].parts)
    out.push({ shape, x: x + px * c + pz * s, z: z - px * s + pz * c, y, w: rot & 1 ? d : w, h, d: rot & 1 ? w : d, top: y + h, pat, ox: x, oz: z, rot: rot & 3, kind });
}
function addBox(out, x, y, z, w, h, d, pat, kind) { out.push({ shape: 'box', x, y, z, w, h, d, top: y + h, pat, ox: 0, oz: 0, rot: 0, kind }); }
const SHELL = (() => {
  const out = [];
  for (const r of ROOMS) {
    const [x0, z0, x1, z1] = r.at, mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, t = WALL_T;
    addBox(out, mx, -0.1, mz, x1 - x0, 0.1, z1 - z0, r.floor, 'floor');
    // Each side is its own thin wall, so the two rooms of one wall keep their own wallpaper.
    for (const [axis, at, a, b] of [['x', z0 + t / 2, x0, x1], ['x', z1 - t / 2, x0, x1], ['z', x0 + t / 2, z0, z1], ['z', x1 - t / 2, z0, z1]]) {
      const put = (p, q, y, h) => { if (q - p > 0.001) { if (axis === 'x') addBox(out, (p + q) / 2, y, at, q - p, h, t, r.wall, 'wall'); else addBox(out, at, y, (p + q) / 2, t, h, q - p, r.wall, 'wall'); } };
      let from = a;
      const gaps = DOORS.filter(d => d[2] === axis && Math.abs((axis === 'x' ? d[1] : d[0]) - at) < t && (axis === 'x' ? d[0] : d[1]) > a && (axis === 'x' ? d[0] : d[1]) < b)
        .map(d => [(axis === 'x' ? d[0] : d[1]) - d[3] / 2, (axis === 'x' ? d[0] : d[1]) + d[3] / 2]).sort((p, q) => p[0] - q[0]);
      for (const [p, q] of gaps) { put(from, p, 0, WALL_H); put(p, q, DOOR_H, WALL_H - DOOR_H); from = q; }
      put(from, b, 0, WALL_H);
    }
  }
  return out;
})();
const overlaps = (list, x, z, w, d, gap) => list.some(p => Math.abs(p[1] - x) < ((p[3] & 1 ? KINDS[p[0]].d : KINDS[p[0]].w) + w) / 2 + gap && Math.abs(p[2] - z) < ((p[3] & 1 ? KINDS[p[0]].w : KINDS[p[0]].d) + d) / 2 + gap);
const nearDoor = (x, z, r) => DOORS.some(d => Math.hypot(x - d[0], z - d[1]) < d[3] / 2 + r);
// The extra things of this round, from the seed: along the walls, so nobody knows the house by heart.
const EXTRAS = 14, START = [-0.9, 2.9];
function scatter(seed) {
  const r = rng(seed ^ 0x5ca7), out = [], all = FURNITURE.filter(p => !KINDS[p[0]].flat), kinds = HIDE_KINDS.filter(k => k !== 'jaakaappi');
  for (let n = 0; n < 600 && out.length < EXTRAS; n++) {
    const kind = kinds[Math.floor(r() * kinds.length)], K = KINDS[kind], room = ROOMS[Math.floor(r() * ROOMS.length)].at, side = Math.floor(r() * 4), f = r();
    const off = WALL_T + 0.04 + K.d / 2, x0 = room[0], z0 = room[1], x1 = room[2], z1 = room[3];
    const [x, z] = [[x0 + (x1 - x0) * f, z0 + off], [x0 + off, z0 + (z1 - z0) * f], [x0 + (x1 - x0) * f, z1 - off], [x1 - off, z0 + (z1 - z0) * f]][side], w = side & 1 ? K.d : K.w, d = side & 1 ? K.w : K.d;
    if (x - w / 2 < x0 + WALL_T || x + w / 2 > x1 - WALL_T || z - d / 2 < z0 + WALL_T || z + d / 2 > z1 - WALL_T) continue;
    // Room to walk between things, and never in a doorway or where the round starts.
    if (nearDoor(x, z, 0.75) || Math.hypot(x - START[0], z - START[1]) < 1.6 || overlaps(all, x, z, w, d, 0.12) || (all.length && !roomBeside(all, x, z, w, d))) continue;
    const p = [kind, x, z, side]; out.push(p); all.push(p);
  }
  return out;
}
// A gap beside a thing is either too narrow to enter or wide enough to walk: never a trap.
const roomBeside = (list, x, z, w, d) => !overlaps(list, x, z, w, d, 0.62) || overlaps(list, x, z, w, d, 0.3);
function newHouse(seed) {
  const props = FURNITURE.concat(scatter(seed)), solids = SHELL.slice();
  for (const [kind, x, z, rot] of props) addProp(solids, kind, x, z, rot);
  return { props, solids };
}

// ---- Rays ----
// The first solid a ray from o along d (a unit vector) meets within len: { t metres, s, ax the hit side's axis }, or null.
function rayHouse(solids, o, d, len) {
  let best = len, hit = null, ax = 0;
  for (const s of solids) {
    let t0 = 0, t1 = best, a = -1;
    const lo = [s.x - s.w / 2, s.y, s.z - s.d / 2], hi = [s.x + s.w / 2, s.top, s.z + s.d / 2];
    let ok = true;
    for (let i = 0; i < 3 && ok; i++) {
      if (Math.abs(d[i]) < 1e-9) { ok = o[i] >= lo[i] && o[i] <= hi[i]; continue; }
      let p = (lo[i] - o[i]) / d[i], q = (hi[i] - o[i]) / d[i];
      if (p > q) { const x = p; p = q; q = x; }
      if (p > t0) { t0 = p; a = i; }
      if (q < t1) t1 = q;
      ok = t0 <= t1;
    }
    if (ok && a >= 0 && t0 < best) { best = t0; hit = s; ax = a; }
  }
  return hit && { t: best, s: hit, ax };
}
// The colour of solid s at a point of its side `ax`, in the thing's own turned axes.
function colorAt(s, ax, p) {
  if (typeof s.pat === 'string') return s.pat;
  const c = [1, 0, -1, 0][s.rot], n = [0, 1, 0, -1][s.rot], dx = p[0] - s.ox, dz = p[2] - s.oz, x = dx * c - dz * n, z = dx * n + dz * c;
  if (ax === 1) return patColor(s.pat, x, z);
  return patColor(s.pat, (ax === 0) !== !!(s.rot & 1) ? z : x, p[1]);
}
const at = (o, d, t) => [o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t];
const SKY = '#cfe8f7';
// What colour one sees from o along d.
function seenColor(solids, o, d) { const h = rayHouse(solids, o, d, 40); return h ? colorAt(h.s, h.ax, at(o, d, h.t)) : SKY; }
const rgbOf = c => { const n = parseInt(c.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
// How alike two colours look, 1 the same, 0 plainly different.
function alike(a, b) { const p = rgbOf(a), q = rgbOf(b), r = (p[0] + q[0]) / 2; return clamp(1 - Math.sqrt((2 + r / 256) * (p[0] - q[0]) ** 2 + 4 * (p[1] - q[1]) ** 2 + (3 - r / 256) * (p[2] - q[2]) ** 2) / 260, 0, 1); }

// ---- Ways through the house for the computer's players: a grid, searched breadth first ----
const CELL = 0.3, GW = Math.round(HX * 2 / CELL), GH = Math.round(HZ * 2 / CELL);
const cellOf = (x, z) => clamp(Math.floor((x + HX) / CELL), 0, GW - 1) + clamp(Math.floor((z + HZ) / CELL), 0, GH - 1) * GW;
const cellAt = i => [(i % GW + 0.5) * CELL - HX, (Math.floor(i / GW) + 0.5) * CELL - HZ];
function newGrid(solids, r) {
  const free = new Uint8Array(GW * GH);
  for (let i = 0; i < free.length; i++) { const [x, z] = cellAt(i); free[i] = solids.some(s => s.top > 0.1 && s.y < 1.5 && Math.abs(x - s.x) < s.w / 2 + r && Math.abs(z - s.z) < s.d / 2 + r) ? 0 : 1; }
  return free;
}
// How many steps each cell is from (x, z); -1 where one cannot walk. Follow it downhill to get there.
function flood(free, x, z) {
  const dist = new Int16Array(GW * GH).fill(-1), q = [];
  let s = cellOf(x, z);
  if (!free[s]) { let bd = Infinity; for (let i = 0; i < free.length; i++) if (free[i]) { const c = cellAt(i), d = Math.hypot(c[0] - x, c[1] - z); if (d < bd) { bd = d; s = i; } } }
  dist[s] = 0; q.push(s);
  for (let h = 0; h < q.length; h++) {
    const i = q[h], c = i % GW;
    for (const [j, ok] of [[i - 1, c > 0], [i + 1, c < GW - 1], [i - GW, i >= GW], [i + GW, i < GW * (GH - 1)]]) if (ok && free[j] && dist[j] < 0) { dist[j] = dist[i] + 1; q.push(j); }
  }
  return dist;
}
