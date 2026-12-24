'use strict';
// Palikkamaa (#755): the island. Made from a seed, lit, changed, and packed for saving. No drawing here.
// A save holds only the seed and the changed blocks, so makeWorld() must give the same island for
// the same seed for good: a later version that makes other islands keeps this one as gen 1.
const WX = 160, WY = 48, WZ = 160, LAYER = WX * WZ, SEA = 18, GEN = 1;
const at = (x, y, z) => x + z * WX + y * LAYER;
const inside = (x, y, z) => x >= 0 && y >= 0 && z >= 0 && x < WX && y < WY && z < WZ;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
const dist2 = (x, z) => Math.sqrt(x * x + z * z);   // not Math.hypot: browsers round it differently

// ---- Noise from whole numbers, so every phone makes the same island ----
function hash(seed, x, y, z) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1440662683) ^ Math.imul(seed, 1274126177);
  h = Math.imul(h ^ h >>> 13, 1103515245); h = Math.imul(h ^ h >>> 15, 1597334677); return ((h ^ h >>> 16) >>> 0) / 4294967296;
}
function noise2(seed, x, z) {
  const ix = Math.floor(x), iz = Math.floor(z), fx = smooth(0, 1, x - ix), fz = smooth(0, 1, z - iz);
  return mix(mix(hash(seed, ix, 0, iz), hash(seed, ix + 1, 0, iz), fx), mix(hash(seed, ix, 0, iz + 1), hash(seed, ix + 1, 0, iz + 1), fx), fz);
}
const hills = (seed, x, z) => (noise2(seed, x, z) * 4 + noise2(seed + 1, x * 2, z * 2) * 2 + noise2(seed + 2, x * 4, z * 4)) / 7;
// 3D noise with one random number every `cell` blocks.
function noise3(seed, cell) {
  const nx = Math.ceil(WX / cell) + 2, ny = Math.ceil(WY / cell) + 2, n = nx * nx, v = new Float32Array(n * ny), s = new Float32Array(cell);
  for (let y = 0; y < ny; y++) for (let z = 0; z < nx; z++) for (let x = 0; x < nx; x++) v[x + z * nx + y * n] = hash(seed, x, y + 1, z);
  for (let i = 0; i < cell; i++) s[i] = smooth(0, 1, i / cell);
  return (x, y, z) => {
    const i = (x / cell | 0) + (z / cell | 0) * nx + (y / cell | 0) * n, fx = s[x % cell], fz = s[z % cell];
    const a = mix(mix(v[i], v[i + 1], fx), mix(v[i + nx], v[i + nx + 1], fx), fz), b = mix(mix(v[i + n], v[i + n + 1], fx), mix(v[i + n + nx], v[i + n + nx + 1], fx), fz);
    return mix(a, b, s[y % cell]);
  };
}

function makeWorld(seed) {
  const b = new Uint8Array(LAYER * WY), hs = new Int16Array(LAYER), r = rng(seed);
  const caveA = noise3(seed + 11, 12), caveB = noise3(seed + 12, 12), hall = noise3(seed + 13, 16);
  for (let z = 0; z < WZ; z++) for (let x = 0; x < WX; x++) {
    const far = dist2(x - WX / 2, z - WZ / 2) / (WX / 2) + (noise2(seed + 3, x / 18, z / 18) - 0.5) * 0.3, land = 1 - smooth(0.7, 0.98, far);
    const peak = smooth(0.5, 0.75, noise2(seed + 4, x / 34, z / 34)) * (5 + 16 * hills(seed + 5, x / 16, z / 16));
    let h = SEA + 2 + 8 * hills(seed + 8, x / 26, z / 26) + peak;
    h = mix(h, SEA - 4, 1 - smooth(0.16, 0.26, noise2(seed + 14, x / 20, z / 20)));   // lakes
    h = Math.round(clamp(mix(8, h, land), 6, 38)); hs[x + z * WX] = h;
    const upper = h <= SEA + 1 ? B.SAND : h > 32 ? B.SNOW : B.GRASS, under = upper === B.SAND ? B.SAND : B.DIRT, roof = h <= SEA + 4 ? h - 6 : h;
    for (let y = 0; y <= Math.max(h, SEA); y++) {
      let id = y > h ? B.WATER : y === h ? upper : y > h - 4 ? under : B.STONE;
      if (y === 0) id = B.BEDROCK;
      else if (y <= roof && ((Math.abs(caveA(x, y, z) - 0.5) < 0.065 && Math.abs(caveB(x, y, z) - 0.5) < 0.085) || (y < 13 && y > 2 && hall(x, y, z) > 0.8))) id = B.AIR;
      b[at(x, y, z)] = id;
    }
  }
  // Water keeps its walls: a cave never opens into a lake by itself.
  for (let y = 1; y <= SEA; y++) for (let z = 1; z < WZ - 1; z++) for (let x = 1; x < WX - 1; x++) {
    const i = at(x, y, z);
    if (b[i] === B.AIR && (b[i + 1] === B.WATER || b[i - 1] === B.WATER || b[i + WX] === B.WATER || b[i - WX] === B.WATER || b[i + LAYER] === B.WATER)) b[i] = B.SAND;
  }
  const vein = (id, times, size, y0, y1) => {
    for (let n = 0; n < times; n++) {
      let x = 8 + Math.floor(r() * (WX - 16)), z = 8 + Math.floor(r() * (WZ - 16)), y = y0 + Math.floor(r() * (y1 - y0 + 1));
      for (let k = 0; k < size; k++) {
        if (inside(x, y, z) && b[at(x, y, z)] === B.STONE) b[at(x, y, z)] = id;
        const d = Math.floor(r() * 6); if (d < 2) x += d * 2 - 1; else if (d < 4) z += d * 2 - 5; else y += d * 2 - 9;
      }
    }
  };
  vein(B.COAL_ORE, 420, 9, 3, 36); vein(B.IRON_ORE, 330, 6, 2, 24); vein(B.DIAMOND_ORE, 90, 4, 1, 8);
  const w = { seed, b, hs, light: new Uint8Array(LAYER * WY), tops: new Int16Array(LAYER), touched: new Set(), dirty: new Set(), flow: [] };
  plantAll(w, r);
  w.spawn = findSpawn(w);
  lightAll(w);
  return w;
}
const isTrunk = id => id === B.LOG || id === B.BIRCH;
function plantAll(w, r) {
  const { b, hs, seed } = w;
  const soft = (x, y, z, id) => { if (inside(x, y, z) && !b[at(x, y, z)]) b[at(x, y, z)] = id; };
  for (let z = 3; z < WZ - 3; z++) for (let x = 3; x < WX - 3; x++) {
    const h = hs[x + z * WX], wood = noise2(seed + 20, x / 22, z / 22), p = r(), q = r();
    if (b[at(x, h, z)] !== B.GRASS || b[at(x, h + 1, z)]) continue;
    if (p < (wood > 0.55 ? 0.05 : 0.006)) {
      let free = true;
      for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) if (isTrunk(b[at(x + dx, h + 2, z + dz)])) free = false;
      const birch = noise2(seed + 21, x / 30, z / 30) > 0.5, tall = birch ? 4 + Math.floor(q * 3) : 5 + Math.floor(q * 4);
      if (!free || h + tall + 2 >= WY) continue;
      b[at(x, h, z)] = B.DIRT;
      for (let y = 1; y <= tall; y++) b[at(x, h + y, z)] = birch ? B.BIRCH : B.LOG;
      for (let y = 2; y <= tall + 1; y++) {
        const up = tall + 1 - y, rad = birch ? (up > 3 ? 0 : up === 0 ? 1 : 2) : up === 0 ? 0 : up % 2 ? 1 : 2;
        for (let dz = -rad; dz <= rad; dz++) for (let dx = -rad; dx <= rad; dx++) if ((rad || !up) && (Math.abs(dx) + Math.abs(dz) < rad * 2 || rad === 1 && up)) soft(x + dx, h + y, z + dz, birch ? B.BIRCH_LEAF : B.LEAF);
      }
    } else if (p < 0.14) b[at(x, h + 1, z)] = B.HAY;
    else if (p < 0.152) b[at(x, h + 1, z)] = q < 0.5 ? B.FLOWER : B.FLOWER_Y;
    else if (p < 0.162 && wood > 0.45) b[at(x, h + 1, z)] = B.BERRY;
  }
}
// Dry, open, rather flat ground near the middle, with trees not far.
function findSpawn(w) {
  const trees = (x, z) => { let n = 0; for (let Z = z - 14; Z <= z + 14; Z++) for (let X = x - 14; X <= x + 14; X++) if (isTrunk(w.b[at(X, w.hs[X + Z * WX] + 2, Z)])) n++; return n; };
  let best = null, score = Infinity;
  for (let z = 20; z < WZ - 20; z += 2) for (let x = 20; x < WX - 20; x += 2) {
    const h = w.hs[x + z * WX], d = dist2(x - WX / 2, z - WZ / 2);
    if (d >= score || h > 30 || w.b[at(x, h, z)] !== B.GRASS) continue;
    let open = true;
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) for (let y = 1; y < 4; y++) if (BLOCK[w.b[at(x + dx, h + y, z + dz)]].solid) open = false;
    let steep = 0; for (let dz = -6; dz <= 6; dz += 3) for (let dx = -6; dx <= 6; dx += 3) steep = Math.max(steep, Math.abs(w.hs[x + dx + (z + dz) * WX] - h));
    if (open && d + steep * 5 < score && trees(x, z) >= 5) { best = { x: x + 0.5, y: h + 1, z: z + 0.5 }; score = d + steep * 5; }
  }
  if (!best) { let i = 0; for (let k = 0; k < LAYER; k++) if (w.hs[k] > w.hs[i]) i = k; best = { x: i % WX + 0.5, y: w.hs[i] + 1, z: Math.floor(i / WX) + 0.5 }; }
  return best;
}
// Beyond the island there is sea.
function blockAt(w, x, y, z) { return inside(x, y, z) ? w.b[at(x, y, z)] : y <= 8 ? B.SAND : y <= SEA ? B.WATER : B.AIR; }

// ---- Light: 0-15 from the sky (high half of the byte) and from torches (low half) ----
const DIM = new Uint8Array(256), GLOW = new Uint8Array(256);
for (const b of BLOCK) if (b) { DIM[b.id] = b.dim; GLOW[b.id] = b.glow; }
const LQ = new Int32Array(1 << 20);   // the queue is a ring, far longer than light ever needs at once
function spread(w, tail, sh, x0, y0, z0, x1, y1, z1) {
  const { b, light } = w, keep = sh ? 15 : 240; let head = 0;
  const go = (i, v) => { const n = v - 1 - DIM[b[i]]; if (n > (light[i] >> sh & 15)) { light[i] = light[i] & keep | n << sh; LQ[tail++ & 1048575] = i; } };
  while (head < tail) {
    const i = LQ[head++ & 1048575], v = light[i] >> sh & 15; if (v < 2) continue;
    const x = i % WX, z = (i % LAYER - x) / WX, y = (i - i % LAYER) / LAYER, okX = x >= x0 && x <= x1, okY = y >= y0 && y <= y1, okZ = z >= z0 && z <= z1;
    if (okZ && okY) { if (x < x1 && x + 1 >= x0) go(i + 1, v); if (x > x0 && x - 1 <= x1) go(i - 1, v); }
    if (okX && okY) { if (z < z1 && z + 1 >= z0) go(i + WX, v); if (z > z0 && z - 1 <= z1) go(i - WX, v); }
    if (okX && okZ) { if (y < y1 && y + 1 >= y0) go(i + LAYER, v); if (y > y0 && y - 1 <= y1) go(i - LAYER, v); }
  }
}
// How high the columns beside this one reach (w.tops may be a little high, which is fine).
function skyline(w, x, z) { const t = w.tops, i = x + z * WX; return Math.max(x ? t[i - 1] : 0, x < WX - 1 ? t[i + 1] : 0, z ? t[i - WX] : 0, z < WZ - 1 ? t[i + WX] : 0) + 1; }
// Lights the box afresh; what is outside it is right already and shines in over its sides.
function lightBox(w, x0, y0, z0, x1, y1, z1) {
  const { b, light } = w, lamps = [], rim = []; let sky = 0;
  for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
    const line = skyline(w, x, z); let v = y1 === WY - 1 ? 15 : light[at(x, y1 + 1, z)] >> 4;
    for (let y = y1; y >= y0; y--) {
      const i = at(x, y, z), d = DIM[b[i]]; v = v === 15 && !d ? 15 : Math.max(0, v - 1 - d);
      light[i] = v << 4 | GLOW[b[i]]; if (GLOW[b[i]]) lamps.push(i);
      if (v > 1 && (v < 15 || y <= line)) LQ[sky++] = i;   // open sky among open sky has nobody to light
    }
  }
  const edge = (x, y, z) => { if (inside(x, y, z)) rim.push(at(x, y, z)); };
  if (x1 - x0 < WX - 1) {
    for (let y = y0; y <= y1; y++) { for (let z = z0; z <= z1; z++) { edge(x0 - 1, y, z); edge(x1 + 1, y, z); } for (let x = x0; x <= x1; x++) { edge(x, y, z0 - 1); edge(x, y, z1 + 1); } }
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) { edge(x, y0 - 1, z); edge(x, y1 + 1, z); }
  }
  for (const i of rim) LQ[sky++] = i;
  spread(w, sky, 4, x0, y0, z0, x1, y1, z1);
  let n = 0; for (const i of lamps) LQ[n++] = i; for (const i of rim) LQ[n++] = i;
  spread(w, n, 0, x0, y0, z0, x1, y1, z1);
}
function lightAll(w) {
  for (let i = 0; i < LAYER; i++) { let y = WY - 1; while (y > 0 && !w.b[i + y * LAYER]) y--; w.tops[i] = y; }
  lightBox(w, 0, 0, 0, WX - 1, WY - 1, WZ - 1);
}

// ---- Changing a block ----
const SX = WX / 16, SY = WY / 16;   // the world is drawn in cubes of 16 blocks
const secOf = (x, y, z) => (x >> 4) + (z >> 4) * SX + (y >> 4) * SX * SX;
function touchDirty(w, x, y, z) {
  for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) if (inside(x + dx, y + dy, z + dz)) w.dirty.add(secOf(x + dx, y + dy, z + dz));
}
function setBlock(w, x, y, z, id) {
  if (!inside(x, y, z)) return false;
  const i = at(x, y, z), old = w.b[i]; if (old === id) return false;
  w.b[i] = id; w.touched.add(i); if (w.changes) {
    w.changes.add(i);
    for (const a of party.actors.values()) if (a.dig?.i === i) a.dig = null;
  } if (id) w.tops[x + z * WX] = Math.max(w.tops[x + z * WX], y);
  touchDirty(w, x, y, z);
  if (DIM[old] !== DIM[id] || GLOW[old] !== GLOW[id]) relight(w, x, y, z);
  if (!id) for (const [dx, dy, dz] of [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0]]) if (blockAt(w, x + dx, y + dy, z + dz) === B.WATER) { w.flow.push([x, y, z, 1]); break; }
  return true;
}
// Light reaches 14 blocks, but open sky shines straight down: then the box goes to the bottom.
function relight(w, x, y, z) {
  const x0 = Math.max(0, x - 15), x1 = Math.min(WX - 1, x + 15), z0 = Math.max(0, z - 15), z1 = Math.min(WZ - 1, z + 15), y1 = Math.min(WY - 1, y + 15), m = x1 - x0 + 1;
  const y0 = y === WY - 1 || w.light[at(x, y + 1, z)] >> 4 === 15 ? 0 : Math.max(0, y - 15), old = new Uint8Array(m * (z1 - z0 + 1) * (y1 - y0 + 1));
  let k = 0;
  for (let Y = y0; Y <= y1; Y++) for (let Z = z0; Z <= z1; Z++) { const i = at(x0, Y, Z); old.set(w.light.subarray(i, i + m), k); k += m; }
  lightBox(w, x0, y0, z0, x1, y1, z1);
  k = 0;
  const rim = v => (v & 15) === 0 || (v & 15) === 15;
  for (let Y = y0; Y <= y1; Y++) for (let Z = z0; Z <= z1; Z++) for (let X = x0; X <= x1; X++) if (old[k++] !== w.light[at(X, Y, Z)]) {
    if (rim(X) || rim(Y) || rim(Z)) touchDirty(w, X, Y, Z); else w.dirty.add(secOf(X, Y, Z));
  }
}
// Water runs into a hole dug beside it: down, and at most four blocks to the sides.
function flowStep(w) {
  for (let n = Math.min(3, w.flow.length); n > 0; n--) {
    const [x, y, z, d] = w.flow.shift(), id = blockAt(w, x, y, z);
    if (!inside(x, y, z) || id === B.WATER || !BLOCK[id].soft) continue;
    setBlock(w, x, y, z, B.WATER);
    const under = BLOCK[blockAt(w, x, y - 1, z)];
    if (under.soft && under.id !== B.WATER) w.flow.push([x, y - 1, z, 1]);
    else if (d < 4 && under.id !== B.WATER) for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) w.flow.push([x + dx, y, z + dz, d + 1]);
  }
}

// ---- Bodies and rays ----
// How high the block in this cell stops a walker, 0 for not at all. The world ends in a wall.
function stands(w, x, y, z) {
  if (x < 0 || z < 0 || x >= WX || z >= WZ || y < 0) return 1;
  if (y >= WY) return 0;
  const b = BLOCK[w.b[at(x, y, z)]]; return b.solid ? b.tall || 1 : 0;
}
function bumps(w, x, y, z, hw, h) {
  for (let Y = Math.floor(y); Y < y + h; Y++) for (let Z = Math.floor(z - hw); Z < z + hw; Z++) for (let X = Math.floor(x - hw); X < x + hw; X++) { const t = stands(w, X, Y, Z); if (t && Y + t > y) return true; }
  return false;
}
// Moves a body (x, y, z at its feet) one axis at a time, never into a block; says what stopped it.
function moveBody(w, o, dx, dy, dz) {
  const hit = { side: false, down: false, up: false };
  const slide = (axis, d) => {
    while (d) {
      const s = clamp(d, -0.4, 0.4), was = o[axis]; d -= s; o[axis] = was + s;
      if (!bumps(w, o.x, o.y, o.z, o.hw, o.h)) continue;
      let lo = 0, hi = s; for (let i = 0; i < 10; i++) { const m = (lo + hi) / 2; o[axis] = was + m; if (bumps(w, o.x, o.y, o.z, o.hw, o.h)) hi = m; else lo = m; }
      o[axis] = was + lo; return true;
    }
    return false;
  };
  if (slide('x', dx)) hit.side = true;
  if (slide('z', dz)) hit.side = true;
  if (slide('y', dy)) hit[dy < 0 ? 'down' : 'up'] = true;
  return hit;
}
// The first block along a ray: its cell, the side it came in by, and how far. Water is looked through.
function castRay(w, o, d, max, solidOnly) {
  let x = Math.floor(o.x), y = Math.floor(o.y), z = Math.floor(o.z), t = 0, n = [0, 0, 0];
  const sx = Math.sign(d.x), sy = Math.sign(d.y), sz = Math.sign(d.z), ix = Math.abs(1 / d.x), iy = Math.abs(1 / d.y), iz = Math.abs(1 / d.z);
  const first = (p, c, s, i) => s ? (s > 0 ? c + 1 - p : p - c) * i : Infinity;
  let tx = first(o.x, x, sx, ix), ty = first(o.y, y, sy, iy), tz = first(o.z, z, sz, iz);
  while (t <= max) {
    const id = inside(x, y, z) ? w.b[at(x, y, z)] : 0;
    if (id && id !== B.WATER && (!solidOnly || BLOCK[id].solid)) return { x, y, z, id, n, t };
    if (tx <= ty && tx <= tz) { x += sx; t = tx; tx += ix; n = [-sx, 0, 0]; } else if (ty <= tz) { y += sy; t = ty; ty += iy; n = [0, -sy, 0]; } else { z += sz; t = tz; tz += iz; n = [0, 0, -sz]; }
  }
  return null;
}

// ---- The changed blocks as text: how far to the next one, and what it is ----
function packEdits(w) {
  const out = []; let last = 0, s = '';
  for (const i of [...w.touched].sort((a, b) => a - b)) { let d = i - last; last = i; while (d > 127) { out.push(d & 127 | 128); d >>>= 7; } out.push(d, w.b[i]); }
  for (let i = 0; i < out.length; i += 4096) s += String.fromCharCode(...out.slice(i, i + 4096));
  return btoa(s);
}
function unpackEdits(w, text) {
  const s = atob(text); let i = 0, p = 0;
  while (p < s.length) {
    let d = 0, sh = 0, c; do { c = s.charCodeAt(p++); d |= (c & 127) << sh; sh += 7; } while (c & 128);
    i += d; const id = s.charCodeAt(p++); if (!(i < w.b.length) || !BLOCK[id]) throw new Error('edits');
    w.b[i] = id; w.touched.add(i);
  }
  lightAll(w);
}
