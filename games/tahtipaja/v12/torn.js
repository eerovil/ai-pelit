'use strict';
// Tähtipaja v12: a black hole tears what comes too near. The gas is not moved step by step: each bit is on a path of its own (Kepler's),
// so where it is follows from the time alone, whatever the pace, and a save needs only how the star came in.
// w.torn: [{ id (of the hole), t (when), at, v (the star's place and speed as seen from the hole), R (its size then), M (the pull of both: the two fell towards each other),
// seed, like (the mass of a star of its colour), m, share (how much of it falls in) }].
const TEAR = 1.5, BITS = 420, GLOWS = YEAR * 0.3, EMBERS = YEAR * 4;
const soft = b => b.kind !== 'hole' && b.kind !== 'neutron', bulk = (w, b) => hazy(w.scene) ? plump(b) : b.r;
// How near to hole a may b come: where the hole pulls its near side off. 0 for a pair where nothing is torn.
const tearAt = (w, a, b) => a.kind === 'hole' && soft(b) ? TEAR * bulk(w, b) * Math.cbrt(weight(w, a) / weight(w, b)) : b.kind === 'hole' && soft(a) ? tearAt(w, b, a) : 0;

// The bits of the gas: where each was, and when it falls into the hole (Infinity: it gets away). They all had the star's speed, but not its
// place: those on the near side are bound to the hole, those on the far side are flung out.
const clouds = new WeakMap();
function bitsOf(q, size) {
  let c = clouds.get(q); if (c) return c; const R = rng(q.seed), mu = G * q.M, v2 = q.v[0] ** 2 + q.v[1] ** 2 + q.v[2] ** 2; c = [];
  const low = (r, out) => { const h2 = Math.max(r * r * v2 - out * out, 0); return h2 / mu / (1 + Math.sqrt(Math.max(1 - (2 / r - v2 / mu) * h2 / mu, 0))); }, whole = low(Math.hypot(...q.at), q.at[0] * q.v[0] + q.at[1] * q.v[1] + q.at[2] * q.v[2]) < size;   // a star coming straight at the hole falls in whole
  for (let i = 0; i < BITS; i++) {
    const y = R() * 2 - 1, a = R() * TAU, s = Math.sqrt(1 - y * y), d = q.R * Math.cbrt(R()), at = [q.at[0] + Math.cos(a) * s * d, q.at[1] + y * d, q.at[2] + Math.sin(a) * s * d], r = Math.hypot(...at), out = at[0] * q.v[0] + at[1] * q.v[1] + at[2] * q.v[2];
    const k = 2 / r - v2 / mu, h2 = Math.max(r * r * v2 - out * out, 0), e = Math.sqrt(Math.max(1 - k * h2 / mu, 0)), falls = whole || low(r, out) < size; let end = Infinity;
    if (r <= size) end = 0;
    else if (k > 1e-9) { const n = Math.sqrt(mu * k ** 3), E = Math.atan2(out * Math.sqrt(k / mu), 1 - r * k), M = E - out * Math.sqrt(k / mu); end = (M < 0 ? -M : TAU - M) / n + (M < 0 && !falls ? TAU / n : 0); }   // to its nearest place, or once round and back there
    else if (falls && out < 0) { const F = Math.asinh(out * Math.sqrt(Math.max(-k, 1e-9) / mu) / Math.max(e, 1e-9)); end = Math.max((F - e * Math.sinh(F)) / Math.sqrt(mu * Math.max(-k, 1e-9) ** 3), 0); }
    c.push({ at, r, k, out: out / Math.sqrt(mu), end, x: 0 });
  }
  clouds.set(q, c); return c;
}
// Where a bit is after t, as seen from the hole: Kepler's equation for any kind of path, solved from where the last answer was.
function bitAt(q, b, t, to) {
  const mu = Math.sqrt(G * q.M); let x = b.x || mu * t / b.r, c = 0.5, s = 1 / 6;
  for (let i = 0; i < 25; i++) {
    const z = b.k * x * x, y = Math.sqrt(Math.abs(z)); if (y < 1e-2) { c = 0.5 - z / 24; s = 1 / 6 - z / 120; } else if (z > 0) { c = (1 - Math.cos(y)) / z; s = (y - Math.sin(y)) / (y * z); } else { c = (1 - Math.cosh(y)) / z; s = (y - Math.sinh(y)) / (y * z); }
    const f = b.out * x * x * c + (1 - b.k * b.r) * x ** 3 * s + b.r * x - mu * t, f1 = b.out * x * (1 - z * s) + (1 - b.k * b.r) * x * x * c + b.r, f2 = b.out * (1 - z * c) + (1 - b.k * b.r) * x * (1 - z * s);
    const step = 5 * f / (f1 + Math.sqrt(Math.abs(16 * f1 * f1 - 20 * f * f2))); x -= step; if (Math.abs(step) < 1e-7 * (1 + Math.abs(x))) break;   // Laguerre's way: it finds the answer from anywhere
  }
  b.x = x; const f = 1 - x * x * c / b.r, g = t - x ** 3 * s / mu; for (let i = 0; i < 3; i++) to[i] = b.at[i] * f + q.v[i] * g;
}

// b came too near to hole a during the last h. What falls in adds to the hole; the rest flies off and is out of the world.
function tear(w, a, b, h) {
  const at = ['x', 'y', 'z'].map(k => b[k] - a[k]), v = ['x', 'y', 'z'].map(k => b['v' + k] - a['v' + k]), dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2], q = dot(v, v), near = dot(at, v), R = reachOf(w, a, b);
  const r1 = Math.hypot(...at), ago = b.fresh || !q ? 0 : clamp((near + Math.sqrt(Math.max(near * near - q * (dot(at, at) - R * R), 0))) / q, 0, h); at.forEach((p, i) => { at[i] = p - v[i] * ago; });   // where it was when it came within reach
  const A = weight(w, a), B = weight(w, b), d = Math.hypot(...at), was = { a: { ...a }, b: { ...b } }, slower = Math.sqrt(Math.max(1 + 2 * G * (A + B) * (1 / d - 1 / r1) / (q || 1), 0.01)); v.forEach((p, i) => { v[i] = p * slower; });   // and as fast as it was there
  const gas = { id: a.id, t: w.t - ago, at, v, R: Math.max(bulk(w, b), Math.min(d / (TEAR * Math.cbrt(A / B)), d * 0.6)), M: A + B, seed: Math.floor(b.seed * 1e6) + b.id, like: b.kind === 'star' ? seems(b) : 0, m: b.m, share: 1 };
  if (!w.ghost) { gas.share = bitsOf(gas, a.r).filter(k => k.end < Infinity).length / BITS; w.torn = [...w.torn, gas].slice(-4); }
  const more = B * gas.share / (A + B * gas.share); for (const k of ['x', 'y', 'z', 'vx', 'vy', 'vz']) a[k] += (b[k] - a[k]) * more;
  a.m /= 1 - more; a.r = girth(a); a.touched = a.touched || b.touched; w.bodies.splice(w.bodies.indexOf(b), 1);
  w.fx.push({ what: 'swallow', ...was, x: a.x + at[0], y: a.y + at[1], z: a.z + at[2], size: was.b.r, now: a, torn: true });
}

// How brightly the ring of a hole shines, 0 to 1.4: gas that has just fallen in, a star so near that it loses some, or the gas that the
// middle of a galaxy always has. A hole with nothing falling in is dark.
function shineOf(w, a) {
  let k = a.giant ? (a.name === 'M87*' ? 1 : 0.4) : w.scene === 'galaksit' && !a.made ? 0.7 : 0;
  for (const b of w.bodies) if (b.kind === 'star') k = Math.max(k, clamp((2 - gap(a, b) / tearAt(w, a, b)) / 0.6, 0, 1));
  for (const q of w.torn) { const t = w.t - q.t; if (q.id === a.id && t >= 0) k += (q.like ? 1.3 : 0.6) * Math.min(1, q.share * 3) * (1 - Math.exp(-t / 0.006)) * (1 + t / GLOWS) ** (-5 / 3); }
  return k < 0.02 ? 0 : Math.min(k, 1.4);
}
const cool = w => { if (w.torn.length) w.torn = w.torn.filter(q => w.t - q.t < EMBERS && byId(w, q.id)); };
