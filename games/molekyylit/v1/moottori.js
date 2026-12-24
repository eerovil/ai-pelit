'use strict';
// The one physics engine of every scene. A scene only says which particles there are and where it is
// warm; nothing in here knows about freezing or boiling. A particle is a whole water molecule, an
// ion or, in the fire, one atom. Between them act
//   1. a push when too close and a faint pull further out (Lennard-Jones),
//   2. water's hydrogen bonds: three arms, 120 degrees apart, that hold a neighbour's arm. This is
//      the flat "Mercedes-Benz" model of water; it freezes into an open six-sided pattern by itself,
//   3. electric charge, for salt; an ion also holds the arm of water that has the opposite charge,
//   4. springs, which keep the atoms of one molecule together.
// Heat is random knocks (a Langevin bath). Lengths inside are in hydrogen bonds (L units on the
// screen), energy in the strength of one bond, so a temperature of 0.2 is a fifth of a bond.
//
// The picture is one thin slice of the water, and a sheet has no way out for a molecule that others
// close in: in the real thing it slips past them in the third direction. So a particle has a depth z.
// One that ice has closed in from all sides (CROWD firmly held neighbours, a moment's average) while it
// hardly holds anybody is squeezed out towards the viewer (z 1). There it holds nobody, is pushed up
// by the weight of the water and away from the crowd below, and sinks back into the slice where few
// are near (ROOM) and nobody is in the way (CLEAR); if somebody comes there meanwhile, it rises again.
const W = 360, L = 25, EDGE = 14;
const RATE = 8, SUB = 0.02;          // engine time per second, and its step
const FAR = 2, SKIN = 0.45;          // reach of the forces, and the margin of the neighbour list
const ARM = 2 * Math.PI / 3;
const rnd = (a, b) => a + Math.random() * (b - a);
const gauss = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(6.2832 * Math.random());
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

// size: how close another comes; q: charge; pull: how much of the faint pull it has.
const KIND = {
  w: { size: 0.7, q: 0, pull: 1, water: true },
  na: { size: 0.62, q: 1, pull: 0 }, cl: { size: 1.12, q: -1, pull: 0 },
  H: { size: 0.5, q: 0, pull: 0 }, C: { size: 0.8, q: 0, pull: 0 }, O: { size: 0.75, q: 0, pull: 0 },
};
const FAINT = 0.13, CHARGE = 0.7, SCREEN = 0.7, HOLD = 1.1;
const WIDTH = 0.12, AIM = 0.35, SPIN = 0.06;
const CROWD = 3, FIRM = 1.7, LOOSE = 1, ROOM = 4, CLEAR = 0.75, CRYSTAL = 0.35, CALM = 0.001, SLIDE = 0.5, RISE = 0.3;

function particle(k, x, y, a = rnd(0, 6.28)) {
  return { k, kind: KIND[k], x, y, z: 0, up: false, iced: 0, a, vx: 0, vy: 0, w: 0, fx: 0, fy: 0, tq: 0, hb: 0, n: 0, held: 0, near: 9, s: 'l', group: null };
}

const nearestArm = d => d - ARM * Math.round(d / ARM);
// Sodium is plus and holds water by the oxygen (the arm at the back); chloride is minus and holds
// it by either hydrogen.
const ionArm = (ion, d) => { d -= 6.28319 * Math.round(d / 6.28319); return ion.q > 0 ? (d > 0 ? d - Math.PI : d + Math.PI) : d > 0 ? d - ARM / 2 : d + ARM / 2; };

function neighbours(S) {
  const M = S.mols, reach = ((FAR + SKIN) * L) ** 2, list = [];
  for (let i = 0; i < M.length; i++) for (let j = i + 1; j < M.length; j++) {
    const dx = M[j].x - M[i].x, dy = M[j].y - M[i].y;
    if (dx * dx + dy * dy < reach && !(M[i].group && M[i].group === M[j].group)) list.push(M[i], M[j]);
  }
  for (const m of M) { m.x0 = m.x; m.y0 = m.y; }
  S.list = list; S.bond = new Float32Array(list.length / 2); S.listed = M.length;
}

function forces(S) {
  const M = S.mols, slip = (SKIN * L / 2) ** 2;
  if (S.listed !== M.length || M.some(m => (m.x - m.x0) ** 2 + (m.y - m.y0) ** 2 > slip || m.x0 === undefined)) neighbours(S);
  for (const m of M) { m.fx = m.fy = m.tq = m.hb = m.n = m.under = m.cage = m.sx = m.sy = 0; m.gap = FAR; }
  const list = S.list; S.bond.fill(0);
  for (let e = 0; e < list.length; e += 2) {
    const p = list[e], q = list[e + 1], dx = (q.x - p.x) / L, dy = (q.y - p.y) / L, rr = dx * dx + dy * dy;
    if (rr > FAR * FAR) continue;
    const r = Math.sqrt(rr) || 0.01, ux = dx / r, uy = dy / r, P = p.kind, Q = q.kind, s = (P.size + Q.size) / 2;
    const deep = Math.abs(p.z - q.z);
    if (deep > 0.02) {                   // one is in front of the other
      const push = SLIDE * deep * (1 - r / FAR);
      if (p.z > q.z) { p.fx -= push * ux; p.fy -= push * uy; if (r < 1.3) p.under++; p.gap = Math.min(p.gap, r); } else { q.fx += push * ux; q.fy += push * uy; if (r < 1.3) q.under++; q.gap = Math.min(q.gap, r); }
    }
    const meet = (1 - deep) ** 2;        // how much of the forces is left between them
    if (r < 1.5) { p.n++; q.n++; p.cage += q.held > FIRM; q.cage += p.held > FIRM; p.sx += ux; p.sy += uy; q.sx -= ux; q.sy -= uy; }
    const c = s / Math.max(r, s * 0.8), c6 = c ** 6, pulls = P.pull * Q.pull;
    let f = pulls || c6 > 0.5 ? 24 * FAINT * (2 * c6 * c6 - c6) / Math.max(r, s * 0.8) : 0;      // + pushes them apart
    if (P.q * Q.q) f += P.q * Q.q * CHARGE * Math.exp((1 - r) / SCREEN) * (1 / r + 1 / SCREEN) / r;
    f *= meet;
    if (P.water || Q.water) {
      const both = P.water && Q.water, rest = both ? 1 : s + 0.24, d = r - rest;
      if (d < 3 * WIDTH && d > -3 * WIDTH) {
        const th = Math.atan2(dy, dx);
        // How far the best arm of each points past the other one. The arms are at 60, -60 and 180
        // degrees from the molecule's own direction, as the sprite is drawn.
        const ap = P.water ? (both ? nearestArm(p.a + ARM / 2 - th) : ionArm(Q, th - p.a) * -1) : 0;
        const aq = Q.water ? (both ? nearestArm(q.a + ARM / 2 - th - Math.PI) : ionArm(P, th + Math.PI - q.a) * -1) : 0;
        const E = (1 - p.z) * (1 - q.z) * (both ? 1 : HOLD) * Math.exp(-d * d / (2 * WIDTH * WIDTH) - (ap * ap + aq * aq) / (2 * AIM * AIM));
        const tp = -E * ap / (AIM * AIM), tq = -E * aq / (AIM * AIM), side = (tp + tq) / r;
        S.bond[e / 2] = E;
        f -= E * d / (WIDTH * WIDTH);
        p.hb += E; q.hb += E; p.tq += tp; q.tq += tq;
        p.fx -= uy * side; p.fy += ux * side; q.fx += uy * side; q.fy -= ux * side;
      }
    }
    p.fx -= f * ux; p.fy -= f * uy; q.fx += f * ux; q.fy += f * uy;
  }
  for (const b of S.springs) {
    const dx = (b.q.x - b.p.x) / L, dy = (b.q.y - b.p.y) / L, r = Math.hypot(dx, dy) || 0.01;
    const f = clamp((r - b.rest) * 150, -b.max, b.max) / r;
    b.p.fx += f * dx; b.p.fy += f * dy; b.q.fx -= f * dx; b.q.fy -= f * dy;
  }
}

// One step. A molecule flying alone hardly falls: the air it bumps into keeps it up. `S.bath(m)` gives a particle's surroundings: [temperature, how hard they knock].
function move(S) {
  forces(S);
  const right = (S.right ?? W - EDGE) - 10, left = EDGE + 10, floor = W - EDGE - 10;
  for (const m of S.mols) {
    const [T, knock] = S.bath(m), keep = Math.exp(-knock * SUB), kick = Math.sqrt(T * (1 - keep * keep));
    if (!S.open) {
      if (m.x < left) m.fx += (left - m.x) * 2.4;
      if (m.y > floor) m.fy -= (m.y - floor) * 2.4;
    }
    if (m.x > right && !S.free) m.fx -= (m.x - right) * 2.4;
    else if (S.glass && m.x > right - L) m.fx += S.glass;            // water clings to glass
    if (m.kind.q && m.y < 60) m.fy += (60 - m.y) / L;                // salt does not evaporate
    m.vx = clamp((m.vx + m.fx * SUB) * keep + kick * gauss(), -4, 4);
    m.vy = clamp((m.vy + (m.fy + (m.near < 1.2 ? 0.1 : 1) * S.g - (m.up ? RISE * m.z : 0)) * SUB) * keep + kick * gauss(), -4, 4);
    if (m.z > 0) { m.vx *= 1 - m.z * SUB; m.vy *= 1 - m.z * SUB; }
    m.z = clamp(m.z + (m.up ? SUB : -SUB) / 3, 0, 1);
    m.x += m.vx * SUB * L; m.y += m.vy * SUB * L;
    if (m.kind.water) {
      m.w = clamp((m.w + m.tq / SPIN * SUB) * keep + kick / Math.sqrt(SPIN) * gauss(), -15, 15);
      m.a += m.w * SUB;
    }
  }
}

// Runs the engine for dt seconds of the screen's time.
function run(S, dt) {
  S.left = (S.left || 0) + dt * RATE;
  while (S.left >= SUB) { S.left -= SUB; move(S); read(S); }
}

// What a molecule is doing right now, read from the forces and never told to it: held by three
// neighbours (i, ice), by its crystal (c), among others (l), or alone (g, gas).
function read(S) {
  // Liquid water has patches of the pattern too, but they soon open: so an average of some seconds.
  S.solid = (S.solid || 0) + (count(S, 'i') / S.mols.length - (S.solid || 0)) * CALM;
  const crystal = S.solid > CRYSTAL;
  for (const m of S.mols) {
    m.held += (m.hb - m.held) * 0.008; m.near += (m.n - m.near) * 0.02;
    if (!m.kind.water) continue;
    m.iced += (m.cage - m.iced) * 0.005;
    if (m.up) m.up = m.z < 1 || m.under >= ROOM || m.gap < CLEAR;
    else if (m.z > 0) m.up = m.gap < CLEAR * 0.9;
    else m.up = crystal && m.iced > CROWD && m.held < LOOSE && Math.hypot(m.sx, m.sy) < m.n * 0.4;
    m.s = m.near < 0.6 ? 'g' : m.held > 1.95 ? 'i' : 'l';
  }
}
const count = (S, s) => S.mols.reduce((n, m) => n + (m.s === s), 0);

// Runs `f` as often as `rate` per second says, over uneven steps too.
function every(S, name, rate, dt, f) {
  S.acc[name] = (S.acc[name] || 0) + rate * dt;
  while (S.acc[name] >= 1) { S.acc[name]--; f(); }
}
