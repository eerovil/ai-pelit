'use strict';
// The water scenes: about eighty molecules in a square world of W x W units, y down. What a child
// sees is meant to be true in kind, not to scale: hotter is faster, a liquid holds together and
// flows, ice is an open six-sided pattern, a gas flies free. So a molecule has a state, and the
// change between states follows the temperature:
//   l liquid, i in the ice, c in the salt crystal, g gas (steam), b gas inside a bubble.
const W = 360, R0 = 26, EDGE = 14, SUB = 1 / 240;
const FREE_G = 105;              // how fast a gas molecule flies
const DEW = 15;                  // a glass colder than this gets wet
const rnd = (a, b) => a + Math.random() * (b - a);
const gauss = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(6.2832 * Math.random());
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
// Typical speed at a temperature. The real difference between ice and boiling water is small
// (a sixth), so it is stretched until the eye sees it.
const speedAt = T => Math.max(8, 24 + 0.55 * T);

function molecule(k, s, x, y) {
  // Slightly unequal sizes keep the liquid from settling into rows, as real water does not.
  return { k, s, x, y, vx: 0, vy: 0, a: rnd(0, 6.28), w: 0, size: rnd(0.94, 1.06), n: 0 };
}

function pool(n) {
  const out = [], step = R0 * 1.02, cols = Math.floor((W - 2 * EDGE - 10) / step);
  for (let i = 0; i < n; i++) {
    const row = Math.floor(i / cols);
    out.push(molecule('w', 'l', EDGE + 15 + (i % cols + (row % 2) / 2) * step, W - EDGE - 12 - row * step * 0.9));
  }
  return out;
}

// The places of the ice: a honeycomb, filled from the bottom row up. Each knows its neighbours,
// where its hydrogens point, and nothing else.
function iceSites(n) {
  const d = R0 * 0.95, dx = d * Math.sqrt(3) / 2, cols = Math.floor((W - 2 * EDGE - 18) / dx) + 1;
  const left = (W - (cols - 1) * dx) / 2, sites = [];
  for (let i = 0; i < n; i++) {
    const row = Math.floor(i / cols), col = i % cols, up = (row + col) % 2;
    sites.push({ x: left + col * dx, y: W - EDGE - 11 - row * 1.5 * d - (up ? d / 2 : 0), m: null, near: [],
      a: Math.PI / 2 + (up ? 0 : Math.random() < 0.5 ? 0.91 : -0.91) });
  }
  for (const s of sites) s.near = sites.filter(o => o !== s && Math.hypot(o.x - s.x, o.y - s.y) < d * 1.1);
  return sites;
}

function newWater(id) {
  const S = { id, T: 20, mols: [], sites: [], bubbles: [], gone: 0, acc: {}, t: 0, wet: 0 };
  if (id === 'jaa') { S.T = 10; S.mols = pool(80); S.sites = iceSites(80); }
  if (id === 'haihtuu') { S.T = 30; S.mols = pool(80); }
  if (id === 'kiehuu') S.mols = pool(96);
  if (id === 'tiivistyy') {
    S.T = 25;
    for (let i = 0; i < 34; i++) S.mols.push(freed(molecule('w', 'g', rnd(20, 280), rnd(20, W - 20)), rnd(0, 6.28)));
  }
  if (id === 'suola') {
    const step = R0 * 0.98, x0 = W / 2 - 2 * step;
    const ions = [];
    for (let r = 0; r < 4; r++) for (let c = 0; c < 5; c++) {
      const m = molecule((r + c) % 2 ? 'na' : 'cl', 'c', x0 + c * step, W - EDGE - 12 - r * step);
      m.size = 1; m.hx = m.x; m.hy = m.y; m.r = r; m.c = c;
      ions.push(m);
    }
    S.mols = pool(98).filter(m => !ions.some(i => Math.hypot(i.x - m.x, i.y - m.y) < R0 * 0.8)).concat(ions);
  }
  // Let the liquid find its own shape before anyone looks.
  if (id !== 'tiivistyy') for (let i = 0; i < 360; i++) moveWater(S, SUB);
  return S;
}

function freed(m, dir) {
  m.s = 'g'; m.site = null; m.b = null;
  m.vx = Math.cos(dir) * FREE_G; m.vy = Math.sin(dir) * FREE_G; m.w = rnd(-3, 3);
  return m;
}

// Runs `f` as often as `rate` per second says, over uneven steps too.
function every(S, name, rate, dt, f) {
  S.acc[name] = (S.acc[name] || 0) + rate * dt;
  while (S.acc[name] >= 1) { S.acc[name]--; f(); }
}
const count = (S, s) => S.mols.reduce((n, m) => n + (m.s === s), 0);
const glassX = S => S.id === 'tiivistyy' ? W - 44 : W - EDGE;

// The height of the water: near the top of what is liquid, a stray molecule left out.
function surface(S) {
  const ys = S.mols.filter(m => m.s !== 'g' && m.s !== 'b').map(m => m.y).sort((a, b) => a - b);
  return ys.length ? ys[Math.floor(ys.length * 0.06)] - 10 : W - EDGE;
}

function onSurface(S, m) {
  return !S.mols.some(o => o !== m && o.s === 'l' && o.y < m.y - 6 && o.y > m.y - 60 && Math.abs(o.x - m.x) < R0 * 0.62);
}

// --- What changes, once per step -----------------------------------------------------------------
function stepWater(S, ctl, dt) {
  S.t += dt;
  if (S.id === 'kiehuu') {
    // The knob is the stove. The water warms up to 100 degrees and no further.
    const net = ctl * 0.13 - (S.T - 20) * 0.03;
    S.T = clamp(S.T + net * dt, 20, 100);
    S.excess = S.T >= 100 ? Math.max(0, net) : 0;
    if (S.excess > 0) S.acc.kupla ??= 1;  // First bubble as soon as the water boils.
    if (S.excess > 0) every(S, 'kupla', 0.1 + S.excess * 0.05, dt, () => bubble(S));
    moveBubbles(S, dt);
  } else S.T = ctl;
  if (S.id === 'jaa') freeze(S, dt);
  if (S.id === 'haihtuu' || S.id === 'kiehuu') every(S, 'haihtuu', 0.12 + 2.1 * Math.pow(S.T / 90, 2) * (S.id === 'kiehuu' ? 0.3 : 1), dt, () => evaporate(S));
  if (S.id === 'tiivistyy' && S.T > DEW) every(S, 'irti', (S.T - DEW) * 0.35, dt, () => {
    const m = S.mols.filter(o => o.s === 'l').sort((a, b) => a.x - b.x)[0];
    if (m) freed(m, rnd(2.4, 3.9));
  });
  if (S.id === 'suola') every(S, 'liukenee', 0.15 + S.T / 55, dt, () => dissolve(S));
  for (let left = dt; left > 1e-9; left -= SUB) moveWater(S, Math.min(SUB, left));
  // What flew out of the open glass is in the room; what ran down the cold glass is on the table,
  // and new damp air comes in from the left.
  S.mols = S.mols.filter(m => {
    if (S.id === 'tiivistyy') {
      if (m.y > W + 14) { m.x = 12; m.y = rnd(30, W - 30); freed(m, rnd(-1, 1)); S.wet++; }
      return true;
    }
    if (m.s === 'g' && m.y < -16) { S.gone++; return false; }
    return true;
  });
}

function freeze(S, dt) {
  if (S.T < 0) every(S, 'jaatyy', 1.5 - S.T * 0.5, dt, () => {
    // Ice grows from ice: the free place with the most frozen neighbours, first at the corner.
    let best = null, score = -1;
    S.sites.forEach((s, i) => {
      if (s.m) return;
      const n = s.near.filter(o => o.m).length;
      const v = i === 0 ? 0.5 : n ? s.y + n * 5 : -1;
      if (v > score) { score = v; best = s; }
    });
    if (!best) return;
    let m = null, near = 1e9;
    for (const o of S.mols) {
      if (o.s !== 'l') continue;
      const r = Math.hypot(o.x - best.x, o.y - best.y);
      if (r < near) { near = r; m = o; }
    }
    if (m) { m.s = 'i'; m.site = best; best.m = m; }
  });
  if (S.T > 0) every(S, 'sulaa', 1.5 + S.T * 0.5, dt, () => {
    // The loosest one lets go first: fewest neighbours, then highest up.
    let best = null, score = 1e9;
    for (const s of S.sites) if (s.m) {
      const v = s.near.filter(o => o.m).length * 1000 + s.y;
      if (v < score) { score = v; best = s; }
    }
    if (best) { best.m.s = 'l'; best.m.site = null; best.m = null; }
  });
}

function evaporate(S) {
  // The fastest one on the surface gets away.
  let best = null, v = -1;
  for (const m of S.mols) if (m.s === 'l' && m.vx * m.vx + m.vy * m.vy > v && onSurface(S, m)) { v = m.vx * m.vx + m.vy * m.vy; best = m; }
  if (best) {
    freed(best, -Math.PI / 2 + rnd(-0.55, 0.55));
    best.launch = S.t;
  }
}

function bubble(S) {
  if (S.bubbles.length >= 2) return;
  const x = rnd(70, W - 70), y = W - EDGE - 14;
  const near = S.mols.filter(m => m.s === 'l').sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y)).slice(0, 4);
  if (near.length < 4 || S.bubbles.some(b => Math.abs(b.x - x) < 100)) return;
  const b = { x, y, r: 23, full: 49 };
  for (const m of near) { m.s = 'b'; m.b = b; m.w = rnd(-4, 4); }
  S.bubbles.push(b);
}

function moveBubbles(S, dt) {
  const top = surface(S);
  S.bubbles = S.bubbles.filter(b => {
    b.r = Math.min(b.full, b.r + 23 * dt);
    b.y = Math.min(b.y, W - EDGE - b.r - 2) - (b.r >= b.full ? 56 * dt : 0);
    if (b.y - b.r * 0.6 > top) return true;
    for (const m of S.mols) if (m.b === b) freed(m, -Math.PI / 2 + rnd(-0.9, 0.9));
    S.popped = (S.popped || 0) + 1;
    return false;
  });
}

function dissolve(S) {
  // Water pulls a corner of the crystal loose: the ion with the fewest neighbours, highest first,
  // and only one that water touches.
  const held = S.mols.filter(m => m.s === 'c');
  let best = null, score = 1e9;
  for (const m of held) {
    const n = held.filter(o => Math.abs(o.r - m.r) + Math.abs(o.c - m.c) === 1).length;
    const wet = S.mols.some(o => o.k === 'w' && Math.hypot(o.x - m.x, o.y - m.y) < R0 * 1.5);
    if (wet && n * 1000 + m.hy < score) { score = n * 1000 + m.hy; best = m; }
  }
  if (best) {
    best.s = 'l';
    // Follow the pull out of the crystal, then diffuse with the water.
    best.vx = (best.c - 2) * 0.7 * speedAt(S.T);
    best.vy = -1.6 * speedAt(S.T);
  }
}

// --- How they move -------------------------------------------------------------------------------
function moveWater(S, dt) {
  const v = speedAt(S.T), kT = v * v, eps = kT / 0.5, M = S.mols, right = glassX(S), wall = S.id === 'tiivistyy';
  for (const m of M) { m.fx = 0; m.fy = 0; m.n = 0; }
  for (let i = 0; i < M.length; i++) {
    const p = M[i];
    for (let j = i + 1; j < M.length; j++) {
      const q = M[j], dx = q.x - p.x, dy = q.y - p.y;
      if (dx > 58 || dx < -58 || dy > 58 || dy < -58) continue;
      if ((p.s === 'b' || q.s === 'b') && p.b !== q.b) continue;         // a bubble's wall keeps them apart
      if (p.s === q.s && (p.s === 'i' || p.s === 'c')) continue;       // the lattice holds these
      const rr = Math.max(dx * dx + dy * dy, 1), r = Math.sqrt(rr), gas = p.s === 'g' || q.s === 'g' || p.s === 'b';
      if (gas && wall && r < R0 * 1.15 && S.T < DEW && p.s !== q.s) {   // lands on a drop
        const m = p.s === 'g' ? p : q; m.s = 'l'; m.vx *= 0.2; m.vy *= 0.2; continue;
      }
      const s = R0 * (p.size + q.size) / 2, x = Math.max(0.78, r / s), c = 1 / (x * x * x * x * x * x);
      const ions = p.k !== 'w' && q.k !== 'w';
      if (r > s && (gas || ions)) continue;                             // these only bump
      // Lennard-Jones, resting at distance s: pulls from further away, pushes when too close.
      const e = gas ? kT + 2000 : p.k !== q.k ? eps * 1.5 : eps;
      const f = 12 * e * c * (c - 1) / (x * s) / r;
      p.fx -= f * dx; p.fy -= f * dy; q.fx += f * dx; q.fy += f * dy;
      if (r < s * 1.45) { p.n++; q.n++; }
      if (p.k !== q.k) { if (p.k === 'w') turnTo(p, q, dt); else if (q.k === 'w') turnTo(q, p, dt); }
    }
  }
  const g = 0.5 * kT / R0, noise = Math.sqrt(2 * 1.5 * kT * dt), top = 3.5 * v;
  for (const m of M) {
    if (m.s === 'g') {
      // The air's own molecules, not drawn, knock it about; its speed stays.
      m.vx += m.fx * dt + gauss() * 90 * Math.sqrt(dt); m.vy += m.fy * dt + gauss() * 90 * Math.sqrt(dt) - (wall ? 0 : 12 * dt);
      const f = 1 + (FREE_G / Math.max(20, Math.hypot(m.vx, m.vy)) - 1) * 3 * dt;
      m.vx *= f; m.vy *= f;
    } else if (m.s === 'b') {
      m.vx += m.fx * dt; m.vy += m.fy * dt;
      const sp = Math.hypot(m.vx, m.vy);
      if (sp > FREE_G) { m.vx *= FREE_G / sp; m.vy *= FREE_G / sp; }
      const b = m.b, dx = m.x - b.x, dy = m.y - b.y, r = Math.hypot(dx, dy), max = Math.max(4, b.r - 11);
      if (Math.hypot(m.vx, m.vy) < 60) { m.vx += gauss() * 30; m.vy += gauss() * 30; }
      if (r > max) {
        const nx = dx / r, ny = dy / r, out = m.vx * nx + m.vy * ny;
        m.x = b.x + nx * max; m.y = b.y + ny * max;
        if (out > 0) { m.vx -= 2 * out * nx; m.vy -= 2 * out * ny; }
      }
    } else if (m.s === 'i' || m.s === 'c') {
      const hx = m.site ? m.site.x : m.hx, hy = m.site ? m.site.y : m.hy;
      // Damp the approach so the new ice doesn't fling liquid neighbours away.
      const jitter = Math.sqrt(10 * kT * dt) * 0.45;
      m.vx += clamp(hx - m.x, -40, 40) * 90 * dt - m.vx * 14 * dt + gauss() * jitter;
      m.vy += clamp(hy - m.y, -40, 40) * 90 * dt - m.vy * 14 * dt + gauss() * jitter;
    } else {
      let drag = 1.5;
      m.vx += m.fx * dt; m.vy += (m.fy + g * (wall ? 3.2 : m.n < 2 ? 4 : 1)) * dt;
      if (wall) { m.vx += g * 3 * dt; if (m.x > right - R0) drag = 5; }
      m.vx += gauss() * noise - m.vx * drag * dt; m.vy += gauss() * noise - m.vy * drag * dt;
      const sp = Math.hypot(m.vx, m.vy);
      if (sp > top) { m.vx *= top / sp; m.vy *= top / sp; }
      for (const b of S.bubbles) {
        const dx = m.x - b.x, dy = m.y - b.y, r = Math.hypot(dx, dy) || 1, min = b.r + 11;
        if (r < min) { const push = Math.min(min - r, 160 * dt); m.x += dx / r * push; m.y += dy / r * push; }
      }
    }
    m.x += m.vx * dt; m.y += m.vy * dt;
    // Turning: still in the ice, slow in the liquid, free in the gas.
    if (m.site) { m.w += (Math.sin(m.site.a - m.a) * 60 - m.w * 6) * dt + gauss() * v * 0.12 * Math.sqrt(dt); }
    else if (m.s === 'l') m.w += gauss() * v * 0.14 * Math.sqrt(dt) - m.w * 2 * dt;
    m.a += m.w * dt;
    if (m.x < EDGE + 10 && m.vx < 0) { m.x = Math.max(m.x, EDGE + 8); m.vx = -m.vx; }
    if (m.x > right - 10 && m.vx > 0) {
      m.x = Math.min(m.x, right - 8);
      if (wall && m.s === 'g' && S.T < DEW && Math.random() < 0.35 + (DEW - S.T) / 15) { m.s = 'l'; m.vx = 0; m.vy *= 0.1; }
      else m.vx = -m.vx * (m.s === 'l' ? 0.5 : 1);
    }
    const floor = wall && m.s === 'l' ? 1e9 : W - EDGE;
    if (m.y > floor - 10 && m.vy > 0) { m.y = Math.min(m.y, floor - 8); m.vy = -m.vy; }
    if (wall && m.y < 12 && m.vy < 0) m.vy = -m.vy;
    // Steam that falls back on cool water is water again.
    if (m.s === 'g' && !wall && m.vy > 0 && m.n > 1) m.s = 'l';
  }
}

// Water turns its oxygen towards sodium and its hydrogens towards chloride.
function turnTo(w, ion, dt) {
  const away = Math.atan2(w.y - ion.y, w.x - ion.x) + (ion.k === 'na' ? 0 : Math.PI);
  w.w += Math.sin(away - w.a) * 40 * dt;
}
