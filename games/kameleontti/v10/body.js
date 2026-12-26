'use strict';
// Kameleontti v10 (#713, #971, #1033, #1040, #1047): the white hider's body in plain numbers: its points, its poses and the paint
// on it. Its front is -z. draw3d.js draws exactly these points, and a finger or a shot meets them too.
// Paint is one colour per point (a number into the hider's own palette), so a painted body is a short
// text that fits in a room message.
const PARTS = [];   // { name, group, from, n }: the points of each part follow each other
const REST = [], RESTN = [], TRIS = [], PART_OF = [];
const GROUPS = ['pää', 'vartalo', 'vasen käsi', 'oikea käsi', 'vasen jalka', 'oikea jalka'];
// A rounded capsule from y0 up to y1 in the part's own axes, rx wide and rz deep.
function capsule(bone, group, x, y0, y1, z, rx, rz, segs, rings) {
  const from = REST.length / 3, cap = Math.min(rx, (y1 - y0) / 2), len = y1 - y0 - 2 * cap, total = Math.PI * cap + len;
  for (let i = 0; i <= rings; i++) {
    const s = i / rings * total, q = Math.PI / 2 * cap;
    let a, y;
    if (s < q) { a = -Math.PI / 2 + s / cap; y = y0 + cap + Math.sin(a) * cap; } else if (s < q + len) { a = 0; y = y0 + cap + s - q; } else { a = (s - q - len) / cap; y = y1 - cap + Math.sin(a) * cap; }
    for (let j = 0; j < segs; j++) {
      const b = j / segs * TAU, c = Math.cos(a), nx = Math.cos(b) * c / rx, ny = Math.sin(a) / cap, nz = Math.sin(b) * c / rz, l = Math.hypot(nx, ny, nz) || 1;
      REST.push(x + Math.cos(b) * c * rx, y, z + Math.sin(b) * c * rz); RESTN.push(nx / l, ny / l, nz / l); PART_OF.push(PARTS.length);
      if (i < rings) { const p = from + i * segs + j, r = from + i * segs + (j + 1) % segs; TRIS.push(p, p + segs, r, r, p + segs, r + segs); }
    }
  }
  PARTS.push({ bone, group, from, n: REST.length / 3 - from });
}
const BONES = ['hip', 'head', 'armL', 'elbL', 'armR', 'elbR', 'legL', 'kneeL', 'legR', 'kneeR'];
capsule('hip', 1, 0, -0.1, 0.54, 0, 0.185, 0.125, 44, 34);
capsule('head', 0, 0, 0, 0.33, 0, 0.14, 0.145, 38, 22);
for (const [i, s] of [[0, 'L'], [1, 'R']]) {
  capsule('arm' + s, 2 + i, 0, -0.31, 0.05, 0, 0.055, 0.055, 16, 18);
  capsule('elb' + s, 2 + i, 0, -0.33, 0.045, 0, 0.05, 0.05, 15, 18);
  capsule('leg' + s, 4 + i, 0, -0.45, 0.06, 0, 0.082, 0.082, 23, 23);
  capsule('knee' + s, 4 + i, 0, -0.43, 0.06, 0, 0.062, 0.062, 18, 22);
  capsule('knee' + s, 4 + i, 0, -0.44, -0.35, -0.06, 0.055, 0.12, 20, 8); PARTS[PARTS.length - 1].foot = 1;
}
const POINTS = REST.length / 3;

// A place and a turn: nine numbers of rotation by rows, then x, y, z.
function joint(m, x, y, z, rx, ry, rz) {
  const a = Math.cos(rx), b = Math.sin(rx), c = Math.cos(ry), d = Math.sin(ry), e = Math.cos(rz), f = Math.sin(rz);
  const r = [c * e, -c * f, d, a * f + b * e * d, a * e - b * f * d, -b * c, b * f - a * e * d, b * e + a * f * d, a * c];
  if (!m) return [...r, x, y, z];
  const o = [];
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) o.push(m[i * 3] * r[j] + m[i * 3 + 1] * r[3 + j] + m[i * 3 + 2] * r[6 + j]);
  for (let i = 0; i < 3; i++) o.push(m[i * 3] * x + m[i * 3 + 1] * y + m[i * 3 + 2] * z + m[9 + i]);
  return o;
}
// `at` moves a joint [y, z] in the hips' own axes, so that a thinner limb lies on the floor beside the body (#1047).
// Turns [x, y, z] per bone. A limb swings forward with a plus x, and outwards with z (right plus, left minus).
const both = (arm, elb, leg, knee) => ({ armL: [arm[0], 0, -arm[1]], armR: [arm[0], 0, arm[1]], elbL: [elb[0], 0, elb[1]], elbR: [elb[0], 0, -elb[1]], legL: [leg[0], 0, -leg[1]], legR: [leg[0], 0, leg[1]], kneeL: [knee, 0, 0], kneeR: [knee, 0, 0] });
const POSES = [
  { name: 'Seisoo', hip: [0, 0, 0], head: [0, 0, 0], ...both([0, 0.1], [0.1, 0], [0, 0.03], 0) },
  { name: 'Tähti', hip: [0, 0, 0], head: [0, 0, 0], ...both([0, 1.5], [0, 0], [0, 0.45], 0) },
  { name: 'Kyykky', hip: [-0.45, 0, 0], head: [0.3, 0, 0], ...both([0.9, 0.05], [0.9, 0.2], [2.35, 0.12], -1.9) },
  { name: 'Kerällä', hip: [-1.25, 0, 0], head: [-0.55, 0, 0], ...both([1.25, 0.1], [1.57, 0.1], [2.5, 0.06], -2.82), at: { arm: [0, -0.012] }, toes: 1 },
  { name: 'Istuu', hip: [0.12, 0, 0], head: [-0.1, 0, 0], ...both([0.15, 0.16], [0.35, 0], [1.45, 0.1], -0.05), at: { arm: [0.024, 0], leg: [0.02, 0] } },
  { name: 'Makaa', hip: [Math.PI / 2, 0, 0], head: [0, 0, 0], ...both([0, 0.1], [0, 0], [0, 0.04], -0.05), at: { head: [0, -0.02], arm: [0, 0.07], leg: [0, 0.043] } },
  { name: 'Kädet ylös', hip: [0, 0, 0], head: [0, 0, 0], ...both([0, 3], [0, 0], [0, 0.03], 0) },
];
const NECK = [0, 0.53], SHOULDER = [0.225, 0.42], HIPS = [0.095, -0.04], ELBOW = -0.28, KNEE = -0.4;
// The hiders are small (Eero's choice, as in MECCHA CHAMELEON): the numbers above are a full-size person's, and this is
// how much of it a hider is. About 86 cm: it squats under a table and stands on a chair.
const SMALL = 0.5;
// The points of a pose, written into pos and nor: feet on y = 0, the middle of its box at x = z = 0. Returns the box. On a side
// where a limb or the head reaches at most SINK past the trunk, the box ends at the trunk, so the trunk touches the wall and the
// rest goes a little into it: the owner's choice over a gap (#1047). A pose with `toes` stands on its knees, the toes in the floor.
const SINK = 0.15;
function setPose(p, pos, nor) {
  const by = b => p.at && p.at[b] || [0, 0], part = (b, x, y, r) => joint(hip, x, y + by(b)[0], by(b)[1], ...r);
  const hip = joint(null, 0, 0, 0, ...p.hip), M = { hip, head: part('head', 0, NECK[1], p.head) };
  for (const [s, k] of [['L', -1], ['R', 1]]) {
    M['arm' + s] = part('arm', SHOULDER[0] * k, SHOULDER[1], p['arm' + s]); M['elb' + s] = joint(M['arm' + s], 0, ELBOW, 0, ...p['elb' + s]);
    M['leg' + s] = part('leg', HIPS[0] * k, HIPS[1], p['leg' + s]); M['knee' + s] = joint(M['leg' + s], 0, KNEE, 0, ...p['knee' + s]);
  }
  const lo = [9, 9, 9], hi = [-9, -9, -9], core = [];
  for (const { bone, from, n, foot } of PARTS) {
    const m = M[bone];
    for (let i = from * 3, e = i + n * 3; i < e; i += 3) for (let a = 0; a < 3; a++) {
      const v = m[a * 3] * REST[i] + m[a * 3 + 1] * REST[i + 1] + m[a * 3 + 2] * REST[i + 2] + m[9 + a];
      pos[i + a] = v; if (v < lo[a] && !(p.toes && foot && a === 1)) lo[a] = v; if (v > hi[a]) hi[a] = v;
      nor[i + a] = m[a * 3] * RESTN[i] + m[a * 3 + 1] * RESTN[i + 1] + m[a * 3 + 2] * RESTN[i + 2];
    }
    if (bone === 'hip') core.push([...lo], [...hi]);   // the trunk is the first part
  }
  for (const a of [0, 2]) { if (core[0][a] - lo[a] <= SINK) lo[a] = core[0][a]; if (hi[a] - core[1][a] <= SINK) hi[a] = core[1][a]; }
  const cx = p.walk ? 0 : (lo[0] + hi[0]) / 2, cz = p.walk ? 0 : (lo[2] + hi[2]) / 2;
  for (let i = 0; i < pos.length; i += 3) { pos[i] = (pos[i] - cx) * SMALL; pos[i + 1] = (pos[i + 1] - lo[1]) * SMALL; pos[i + 2] = (pos[i + 2] - cz) * SMALL; }
  return { w: (hi[0] - lo[0]) * SMALL, h: (hi[1] - lo[1]) * SMALL, d: (hi[2] - lo[2]) * SMALL };
}
for (const p of POSES) { p.pos = new Float32Array(POINTS * 3); p.nor = new Float32Array(POINTS * 3); Object.assign(p, setPose(p, p.pos, p.nor)); }

// ---- Where the points are in the house, and what a ray meets ----
function pointOf(k, i) { const p = POSES[k.pose].pos, c = Math.cos(k.yaw), s = Math.sin(k.yaw), x = p[i * 3], z = p[i * 3 + 2]; return [k.x + x * c + z * s, k.y + p[i * 3 + 1], k.z - x * s + z * c]; }
function normalOf(k, i) { const p = POSES[k.pose].nor, c = Math.cos(k.yaw), s = Math.sin(k.yaw), x = p[i * 3], z = p[i * 3 + 2]; return [x * c + z * s, p[i * 3 + 1], -x * s + z * c]; }
// The first point of k's body within `slack` metres of the ray: { i, t }, or null.
function hitBody(k, o, d, len, slack) {
  const p = POSES[k.pose].pos, n = POSES[k.pose].nor, c = Math.cos(k.yaw), s = Math.sin(k.yaw), ox = o[0] - k.x, oy = o[1] - k.y, oz = o[2] - k.z;
  const X = ox * c - oz * s, Z = ox * s + oz * c, dx = d[0] * c - d[2] * s, dz = d[0] * s + d[2] * c, dy = d[1], q = slack * slack;
  let best = len, hit = -1;
  for (let i = 0; i < p.length; i += 3) {
    const ax = p[i] - X, ay = p[i + 1] - oy, az = p[i + 2] - Z, t = ax * dx + ay * dy + az * dz;
    if (t <= 0 || t >= best || n[i] * dx + n[i + 1] * dy + n[i + 2] * dz > 0) continue;
    if (ax * ax + ay * ay + az * az - t * t < q) { best = t; hit = i / 3; }
  }
  return hit < 0 ? null : { i: hit, t: best };
}

// ---- Paint ----
const WHITE = '#ffffff', PALETTE = 64;
function clearPaint(k) { k.pal = [WHITE]; k.col = new Uint8Array(POINTS); k.pv = 0; }
// The colour's number in k's palette. A full palette first drops what is no longer on the body, then takes the closest.
function inkOf(k, hex) {
  let i = k.pal.indexOf(hex);
  if (i >= 0) return i;
  if (k.pal.length >= PALETTE) {
    const used = [...new Set(k.col)], pal = used.map(j => k.pal[j]), to = new Map(used.map((j, n) => [j, n]));
    k.col = k.col.map(j => to.get(j)); k.pal = pal;
    if (pal.length >= PALETTE) { let b = -1; pal.forEach((c, j) => { const a = alike(c, hex); if (a > b) { b = a; i = j; } }); return i; }
  }
  return k.pal.push(hex) - 1;
}
// A round dab on the skin around point i: only points that face the same way, so the far side stays clean.
function dab(k, i, r, hex) {
  const ink = inkOf(k, hex), p = POSES[k.pose].pos, n = POSES[k.pose].nor, a = i * 3;
  for (let j = 0; j < p.length; j += 3)
    if ((p[j] - p[a]) ** 2 + (p[j + 1] - p[a + 1]) ** 2 + (p[j + 2] - p[a + 2]) ** 2 <= r * r && n[j] * n[a] + n[j + 1] * n[a + 1] + n[j + 2] * n[a + 2] > 0.1) k.col[j / 3] = ink;
  k.pv++;
}
function fillGroup(k, group, hex) { const ink = inkOf(k, hex); for (const p of PARTS) if (p.group === group) k.col.fill(ink, p.from, p.from + p.n); k.pv++; }
const groupOf = i => PARTS[PART_OF[i]].group;
// The whole picture as text: the palette, then runs of "ink.length" in base 36.
function packPaint(k) {
  const runs = [];
  for (let i = 0; i < POINTS;) { let j = i; while (j < POINTS && k.col[j] === k.col[i]) j++; runs.push(k.col[i].toString(36) + (j - i > 1 ? '.' + (j - i).toString(36) : '')); i = j; }
  return { pal: k.pal.map(c => c.slice(1)).join(''), runs: runs.join(' ') };
}
// Another phone's picture; a broken one changes nothing.
function unpackPaint(k, m) {
  if (!m || typeof m.pal !== 'string' || typeof m.runs !== 'string' || !/^([0-9a-f]{6}){1,64}$/.test(m.pal)) return false;
  const pal = m.pal.match(/.{6}/g).map(c => '#' + c), col = new Uint8Array(POINTS);
  let at = 0;
  for (const run of m.runs.split(' ')) { const [ink, n] = run.split('.').map(v => parseInt(v, 36)), len = n === undefined ? 1 : n; if (!(ink < pal.length) || !(len > 0) || at + len > POINTS) return false; col.fill(ink, at, at + len); at += len; }
  if (at !== POINTS) return false;
  k.pal = pal; k.col = col; return true;
}
