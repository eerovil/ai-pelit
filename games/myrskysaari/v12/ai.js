'use strict';
// Myrskysaari v6: the computer's players. Each looks round, fights the nearest opponent it can
// see (a reaction time, a turning speed and a shaky hand), keeps ahead of the storm, and takes a
// better blaster lying near when nobody is in sight.
const SKILL = [   // `see` m: how far it notices an opponent
  { see: 13, react: 1.2, turn: 2.2, spread: 0.2, burst: 0.6, rest: 2 },   // before the first win
  { see: 16, react: 0.9, turn: 3, spread: 0.155, burst: 0.8, rest: 1.6 },     // 1-3 wins, and with friends
  { see: 20, react: 0.6, turn: 4.5, spread: 0.12, burst: 1.1, rest: 1.3 },
];
function cpuBrain(level, seed) {
  return { ...SKILL[clamp(level, 0, SKILL.length - 1)], r: rng(seed), t: 0, foe: '', seen: 0, gx: 0, gz: 0, goT: 0, side: 1, sideT: 0, stuck: 0, way: [0, 0], wayT: 0, land: null, phase: 0, falls: 0, keen: seed % 5 < 3, lane: seed % 5 };
}
// The way to run towards (dx, dz) with nothing solid in the first metres, nearest first.
function wayRound(k, dx, dz, side) {
  const a = Math.atan2(dx, dz), up = k.y > groundAt(k.x, k.z) + 0.5;   // up on something: look level, not down through it
  for (const off of [0, 0.6, -0.6, 1.2, -1.2, 1.9, -1.9, 2.6]) {
    const b = a + off * side, x = Math.sin(b), z = Math.cos(b);
    // Along the ground: a hill is no wall, only what stands on it is.
    const free = s => { const X = k.x + z * s + x * 2, Z = k.z - x * s + z * 2; return rayHit(k.x + z * s, k.y + 0.5, k.z - x * s, X, (up ? k.y : groundAt(X, Z)) + 0.5, Z, true) === Infinity; };
    if (free(0.4) && free(-0.4) && inField(k.x + x * 2, k.z + z * 2, FIELD ? -1.5 : -0.5)) return [x, z];
  }
  return [dx, dz];
}
// Everyone gets to look round first: until CALM s of the round only one that is hit fights back.
const CALM = 13;
// Under the parachute: of a few places (every other one a blaster) to the one farthest from where
// the others are or are going, a little hurried or not.
function glide(w, k, b, dt) {
  if (!b.land) {
    const others = w.ps.filter(o => o !== k && !o.out).map(o => o.chute && o.land || [o.x, o.z]), n = stormAt(w, w.rt).next, c = k.falls ? n : { x: 0, z: 0, r: ISLE_R - 8 };
    let far = -1;
    for (let i = 0; i < 6; i++) {
      const o = w.items[Math.floor(b.r() * w.items.length)], a = b.r() * TAU, r = Math.sqrt(b.r()) * (k.falls ? c.r * 0.8 : c.r);
      const at = i % 2 && itemOn(w, o) && Math.hypot(o.x - c.x, o.z - c.z) < c.r + 8 * !k.falls ? [o.x, o.z] : [c.x + Math.cos(a) * r, c.z + Math.sin(a) * r];
      const d = Math.min(...others.map(q => Math.hypot(q[0] - at[0], q[1] - at[1])));
      if (d > far) { far = d; b.land = at; }
    }
    k.land = b.land; b.dive = b.r() * 25;
  }
  const dx = b.land[0] - k.x, dz = b.land[1] - k.z, d = Math.hypot(dx, dz) || 1, go = Math.min(1, d / 4);
  k.ix = dx / d * go; k.iz = dz / d * go; k.jump = d < 3 && k.y > 36 - b.dive;
  if (d > 2) k.yaw = wrap(k.yaw + clamp(wrap(Math.atan2(-dx, -dz) - k.yaw), -b.turn * dt, b.turn * dt));
  k.pitch += clamp(-k.pitch, -2 * dt, 2 * dt);
  return null;
}
// One step of thinking: sets the stick, the jump and where it looks; returns whom to fire at.
function cpuThink(w, k, b, dt) {
  k.jump = k.sprint = false; k.ix = k.iz = 0;
  if (k.out || w.ph !== 'play') return null;
  if (b.falls !== k.falls) { b.falls = k.falls; b.land = null; b.foe = ''; b.seen = b.goT = 0; }   // back again
  if (k.chute) return glide(w, k, b, dt);
  const eye = [k.x, k.y + 1.5, k.z], st = stormAt(w, w.rt), cr = w.crown, king = cr && cr.by ? byId(w, cr.by) : null;
  b.t -= dt; b.sideT -= dt; b.goT -= dt; b.wayT -= dt; b.phase += dt;
  if (b.t <= 0) {
    b.t = 0.25 + b.r() * 0.2;
    let best = null, bd = Infinity;
    for (const o of w.ps) {
      if (o === k || mates(o, k) || o.out || o.chute || safe(w, o) || (w.rt < (w.flags ? 5 : CALM) && k.by !== o.id)) continue;
      const d = Math.hypot(o.dx - k.x, o.dz - k.z), behind = Math.abs(wrap(Math.atan2(k.x - o.dx, k.z - o.dz) - k.yaw)) > 1.6;
      // Not behind its back, unless near or the one that hit it.
      if (d > (k.by === o.id ? RANGE - 4 : b.see) || (behind && d > 7 && k.by !== o.id)) continue;
      const v = d - (o.id === b.foe ? 5 : 0) - (o.id === k.by ? 4 : 0) - (o === king || carries(w, o) ? 10 : 0);
      if (v < bd && openSpot(eye, o)) { best = o; bd = v; }
    }
    const id = best ? best.id : '';
    if (id !== b.foe) { b.foe = id; b.seen = 0; }
  }
  const foe = b.foe ? byId(w, b.foe) : null;
  if (foe && !foe.out) b.seen += dt; else b.foe = '';
  // Where to: out of the storm first, then the fight, then a stroll inside the next circle.
  const plan = w.flags ? flagPlan(w, k, b) : null, base = BASES[k.tm];
  const n = w.flags ? { x: base.x, z: base.z * 0.85, r: 10 } : st.next, far = !w.flags && Math.hypot(k.x - n.x, k.z - n.z) > (st.still ? n.r - 2 : Math.max(0.5, n.r * 0.8));
  let mx, mz;
  const flee = far && (st.closing || st.left < 7);
  if (flee) { mx = n.x - k.x; mz = n.z - k.z; }
  else if (cr && !king && b.keen && Math.hypot(cr.x - k.x, cr.z - k.z) < (b.foe ? 12 : 99)) { mx = cr.x - k.x; mz = cr.z - k.z; }
  else if (king && king !== k && b.keen && !b.foe) { mx = king.dx - k.x; mz = king.dz - k.z; }
  else if (plan && (plan.run || !b.foe)) { mx = plan.x - k.x; mz = plan.z - k.z; }
  else if (b.foe) {
    if (b.sideT <= 0) { b.sideT = 0.5 + b.r() * 1.1; b.side = b.r() < 0.5 ? -1 : 1; if (b.r() < 0.18) k.jump = true; }
    const dx = foe.dx - k.x, dz = foe.dz - k.z, d = Math.hypot(dx, dz) || 1, go = d > 15 ? 0.9 : d < 6 ? -0.7 : 0;
    mx = dx / d * go + dz / d * b.side * 0.8; mz = dz / d * go - dx / d * b.side * 0.8;
    // On the way to a flag: sideways, but onwards all the same.
    if (plan) { const l = Math.hypot(plan.x - k.x, plan.z - k.z) || 1; mx += (plan.x - k.x) / l * 0.9; mz += (plan.z - k.z) / l * 0.9; }
  } else {
    if (b.goT <= 0 || Math.hypot(b.gx - k.x, b.gz - k.z) < 0.9) {
      const a = b.r() * TAU, r = Math.sqrt(b.r()) * Math.min(n.r * 0.8, 26);
      b.gx = n.x + Math.cos(a) * r; b.gz = n.z + Math.sin(a) * r; b.goT = 5 + b.r() * 4;
      // One on the ground (not up on a rock) near enough, inside the next circle.
      const near = k.wpn ? [] : w.items.filter(o => itemOn(w, o) && o.y < groundAt(o.x, o.z) + 0.1 && Math.hypot(o.x - k.x, o.z - k.z) < 16 && Math.hypot(o.x - n.x, o.z - n.z) < Math.max(1, n.r));
      if (near.length) { const o = near.reduce((p, q) => Math.hypot(p.x - k.x, p.z - k.z) < Math.hypot(q.x - k.x, q.z - k.z) ? p : q); b.gx = o.x; b.gz = o.z; }
    }
    mx = b.gx - k.x; mz = b.gz - k.z;
  }
  const m = Math.hypot(mx, mz);
  if (m > 0.3) {
    // Not getting on (a corner): jump, and try round the other way for a while.
    b.stuck = Math.hypot(k.vx, k.vz) < 1 ? b.stuck + dt : 0;
    if (b.stuck > 0.5) { b.stuck = 0; b.side = -b.side; b.goT = 0; k.jump = true; }
    if (b.wayT <= 0) { b.wayT = 0.12; b.way = wayRound(k, mx / m, mz / m, b.side); }
    const sp = b.foe ? 0.75 : 0.9;
    k.sprint = flee && !b.foe;
    k.ix = b.way[0] * sp; k.iz = b.way[1] * sp;
  }
  // The look: at the opponent, with a hand that sways, or where it runs.
  let yaw = k.yaw, pitch = 0;
  if (b.foe) { const dx = foe.dx - k.x, dz = foe.dz - k.z; yaw = Math.atan2(-dx, -dz) + Math.sin(b.phase * 2.3) * b.spread; pitch = Math.atan2(foe.dy + 1.1 - eye[1], Math.hypot(dx, dz)); }
  else if (m > 0.3) yaw = Math.atan2(-k.ix, -k.iz);
  const dy = wrap(yaw - k.yaw);
  k.yaw = wrap(k.yaw + clamp(dy, -b.turn * dt, b.turn * dt)); k.pitch += clamp(pitch - k.pitch, -2 * dt, 2 * dt);
  return b.foe && b.seen > b.react && Math.abs(dy) < 0.15 && (b.seen - b.react) % (b.burst + b.rest) < b.burst ? foe : null;
}
