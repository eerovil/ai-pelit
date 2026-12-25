'use strict';
// Koiran ulkoilutus v1: the computer's dogs, and the computer's walker (for a phone that is away).
// They set the same stick (ix, iy) and buttons a thumb would, and see only what is near.

function dogBrain(seed) { return { r: rng(seed), goal: null, t: 0, skip: [], bolt: 0, stuck: 0, wild: -1, run: null, lure: null, lureT: 0, calm: 0, car: null }; }
function toward(o, x, y, k) { const dx = x - o.x, dy = y - o.y, d = Math.hypot(dx, dy) || 1; const s = Math.min(1, d / 0.5) * k; o.ix = dx / d * s; o.iy = dy / d * s; return d; }
// Round a trunk that stands straight in the way.
function around(w, o, tx, ty) {
  for (const p of w.posts) {
    const dx = p.x - o.x, dy = p.y - o.y, d = Math.hypot(dx, dy), n = Math.hypot(o.ix, o.iy);
    if (d > 1.1 || n < 0.1 || Math.hypot(tx - p.x, ty - p.y) < p.r + 0.4) continue;
    const c = (dx * o.ix + dy * o.iy) / (d * n);
    if (c < 0.55) continue;
    const s = cross(dx, dy, o.ix, o.iy) >= 0 ? 1 : -1;
    o.ix = -dy / d * s * n; o.iy = dx / d * s * n;
    return;
  }
}
function dogThink(w, d, b, dt) {
  const k = w.walker, reach = LEASH + 1.2;
  b.t -= dt; b.bolt -= dt;
  d.ix = d.iy = 0;
  if (w.ph !== 'play') return;
  // Now and then it bolts for no reason, away from the walker and with the same warning as any dash.
  if (b.run !== null && d.dash > 0) { d.ix = Math.sin(b.run); d.iy = Math.cos(b.run); return; }
  b.run = null;
  if (d.hurt > 0.5) { b.lure = null; toward(d, k.x + 0.6, k.y - 0.4, 0.8); around(w, d, k.x, k.y); return; }   // frightened: by the walker's feet
  // The walker has stood a while: the dog sniffs what is near on this side of a road, or sits by the walker.
  if (resting(w)) {
    b.lure = null;
    const ok = s => !s.done && Math.hypot(s.x - k.x, s.y - k.y) < reach && !w.roads.some(q => (q.y - k.y) * (q.y - s.y) < 0 || Math.abs(q.y - s.y) < ROAD + 0.8)
      && !w.choc.concat(w.hogs).some(h => !h.done && Math.hypot(h.x - s.x, h.y - s.y) < 2);
    const s = d.wraps.length ? null : w.smells.find(ok), x = k.x + (d.i - (w.dogs.length - 1) / 2) * 0.9, y = k.y - 0.2;
    if (s) { toward(d, s.x, s.y, Math.hypot(s.x - d.x, s.y - d.y) < 0.45 ? 0 : 0.7); around(w, d, s.x, s.y); }
    else if (Math.hypot(x - d.x, y - d.y) > 0.4) { toward(d, x, y, 0.6); around(w, d, x, y); }
    return;
  }
  const every = LEVELS[w.level - 1].wild * (0.6 + 0.8 * b.r());
  b.wild = b.wild < 0 ? every : Math.max(0, b.wild - dt);
  if (b.wild === 0 && d.rest <= 0 && d.squat <= 0 && !d.wraps.length && k.down <= 0) {
    b.run = Math.atan2(d.x - k.x, d.y - k.y) + (b.r() - 0.5) * 1.6; b.wild = every;
    d.want = true; d.ix = Math.sin(b.run); d.iy = Math.cos(b.run);
    return;
  }
  // The dangers call: it stops to look for a moment (the mark shows), and then goes. After a while of
  // pulling in vain it forgets them for a time.
  b.calm = Math.max(0, b.calm - dt);
  if (!d.wraps.length && lure(w, d, b, dt)) return;
  // Caught round a post and at the end of the string: a while of pulling, then back the way it came.
  b.stuck = d.wraps.length && d.taut > 0 ? b.stuck + dt : Math.max(0, b.stuck - dt * 0.5);
  if (d.wraps.length && b.stuck > 1.6) {
    const q = d.wraps[d.wraps.length - 1], a = Math.atan2(d.y - q.p.y, d.x - q.p.x) - q.side * 0.9, R = q.p.r + 0.75;
    toward(d, q.p.x + Math.cos(a) * R, q.p.y + Math.sin(a) * R, 0.8);
    b.goal = null;
    return;
  }
  const s = w.squirrels.find(q => q.by < 0 && Math.hypot(q.x - d.x, q.y - d.y) < 7.5 && Math.hypot(q.x - k.x, q.y - k.y) < 10);
  if (s) {
    toward(d, s.x, s.y, 1);
    if (b.bolt <= 0 && Math.hypot(s.x - d.x, s.y - d.y) < 6) { d.want = true; b.bolt = DASH_REST + 1.5 + b.r() * 2; }
    around(w, d, s.x, s.y);
    return;
  }
  const p = w.passers.find(q => !q.met.includes(d.i) && Math.hypot(passerDog(w, q).x - k.x, passerDog(w, q).y - k.y) < reach);
  if (p) { const q = passerDog(w, p); toward(d, q.x, q.y, Math.hypot(q.x - d.x, q.y - d.y) < 1 ? 0.3 : 0.9); return; }
  if (b.goal && (b.goal.done || b.t <= 0)) { if (!b.goal.done) b.skip.push(b.goal); b.goal = null; }
  if (!b.goal) {
    let best = null, bd = 1e9;
    for (const q of w.smells) {
      if (q.done || b.skip.includes(q) || q.y < k.y - 2.5 || Math.hypot(q.x - k.x, q.y - k.y) > reach) continue;
      if (w.dogs.some(o => o !== d && Math.hypot(o.x - q.x, o.y - q.y) < 1)) continue;
      const n = Math.hypot(q.x - d.x, q.y - d.y) * (0.8 + b.r() * 0.5);
      if (n < bd) { bd = n; best = q; }
    }
    if (best) { b.goal = best; b.t = 4.5; }
  }
  if (b.goal) {
    const n = Math.hypot(b.goal.x - d.x, b.goal.y - d.y);
    toward(d, b.goal.x, b.goal.y, n < 0.45 ? 0 : 0.85);
    around(w, d, b.goal.x, b.goal.y);
    return;
  }
  // Nothing to smell: trots ahead of the walker, a little to its own side.
  const ay = k.y + 2.6, ax = pathX(w, ay) + (d.i - (w.dogs.length - 1) / 2) * 1.2;
  toward(d, ax, ay, 0.65); around(w, d, ax, ay);
}

const LOOK_T = 0.5;
function lure(w, d, b, dt) {
  const k = w.walker, reach = LEASH + 1.5;
  if (b.lure) {
    b.lureT += dt;
    const h = b.lure, p = h.road ? { x: d.x, y: carY(h.road, h.car) } : h.ph === undefined ? h : hogAt(w, h);
    const past = h.road ? carIn(w, h.car, d.x) > h.left + 0.5 : h.done || p.y < k.y - 3;
    if (h.road) h.left = carIn(w, h.car, d.x);
    if (past || b.lureT > 6) { b.lure = null; b.calm = past ? 0.5 : 5; return false; }
    if (b.lureT < LOOK_T) return true;
    toward(d, p.x, p.y, 0.85); around(w, d, p.x, p.y);
    return true;
  }
  // A car coming is worth a chase now and then: asked once for each car.
  for (const q of w.roads) if (Math.abs(q.y - d.y) < 6 && Math.abs(q.y - k.y) < reach + ROAD && Math.abs(q.y - k.y) > ROAD + 0.5) for (const c of q.cars) {
    const t = carIn(w, c, d.x), key = w.roads.indexOf(q) + ':' + c.dir + ':' + Math.round(w.t + t);
    if (t < 1 || t > 2.2 || b.car === key) continue;
    b.car = key;
    if (b.calm <= 0 && b.r() < 0.4) { b.lure = { road: q, car: c, left: t }; b.lureT = 0; return true; }
  }
  if (b.calm > 0) return false;
  let best = null, bd = 5;
  for (const h of w.choc.concat(w.hogs)) {
    if (h.done || Math.hypot(h.x - k.x, h.y - k.y) > reach) continue;
    const n = Math.hypot(h.x - d.x, h.y - d.y);
    if (n < bd) { bd = n; best = h; }
  }
  if (best) { b.lure = best; b.lureT = 0; }
  return !!best;
}

function walkerBrain(seed) { return { r: rng(seed), late: 0, see: 0, wait: 0, x: 0, y: 0, still: 0 }; }
function walkerThink(w, b, dt) {
  const k = w.walker;
  k.ix = k.iy = 0;
  if (w.ph !== 'play') { k.hold = false; return; }
  // Holds against a dash, a reaction late, and now and then too late.
  if (w.dogs.some(d => d.dash > 0)) { if (!b.see) b.late = 0.28 + b.r() * 0.45; b.see += dt; } else b.see = 0;
  // Reels in for a danger near a dog too, as late as for a dash.
  const near = w.dogs.map(d => threat(w, d)).find(Boolean);
  b.fear = near ? (b.fear || 0) + dt : 0;
  k.hold = b.see > b.late || b.fear > (b.care || (b.care = 0.25 + b.r() * 0.4));
  const caught = w.dogs.find(d => d.wraps.length && d.taut > 0);
  b.wait = caught ? b.wait + dt : Math.max(0, (b.wait || 0) - dt * 0.3);   // a stuck leash slackens now and then
  if (caught && b.wait > 2) b.free = caught;
  if (b.free && b.free.wraps.length) {
    const p = b.free.wraps[0].p;
    if (Math.hypot(p.x - k.x, p.y - k.y) < 1.2) k.hold = true; else { toward(k, p.x, p.y, 1); around(w, k, p.x, p.y); }
    return;
  }
  if (b.free) { b.free = null; b.wait = 0; }
  if (Object.values(w.twist).some(q => q.n > 0)) { k.hold = true; }
  const poop = w.poops.find(p => Math.hypot(p.x - k.x, p.y - k.y) < 7);
  if (poop) { toward(k, poop.x, poop.y, 1); around(w, k, poop.x, poop.y); return; }
  const y = k.y + 2.5;
  let x = pathX(w, y);
  // The road: waits a good way before it with a short leash, and crosses with it in one go right after a car.
  const road = w.roads.find(q => q.y + ROAD + 3 > k.y && q.y - ROAD - 8 < k.y);
  if (road) {
    const edge = road.y - ROAD - k.y, need = (Math.max(0, edge) + 2 * ROAD) / WALK_HOLD;
    if (edge > 0 && !b.go) {
      k.hold = true;
      if (edge < 2) {
        const together = w.dogs.every(d => d.leash < LEASH_SHORT + 0.6 && Math.hypot(d.x - k.x, d.y - k.y) < 2.6);
        b.go = together && road.cars.every(c => carIn(w, c, k.x) > need + 0.3);
        if (!b.go) { if (edge < 1.4) k.iy = -0.6; return; }
      }
    }
    k.hold = true;
    toward(k, x, y, 1); around(w, k, x, y);
    return;
  }
  b.go = false;
  if (w.bikes.some(q => { const at = bikeY(w, q); return at > k.y - 1 && at < k.y + 17; })) {
    k.hold = true;
    if (k.x < pathX(w, k.y) + 1.6) { toward(k, k.x + 2, k.y + 0.5, 1); around(w, k, k.x + 2, k.y + 0.5); }
    return;
  }
  // Waits a moment for a dog that sniffs at the leash's end or squats.
  if (w.dogs.some(d => (d.sniff > 0.05 || d.squat > 0) && Math.hypot(d.x - k.x, d.y - k.y) > LEASH - 1.4)) return;
  // Picks the chocolate up itself, keeps off a hedgehog's side.
  const c = w.choc.find(h => !h.done && h.y > k.y - 2 && Math.hypot(h.x - k.x, h.y - k.y) < 6);
  if (c) { k.hold = true; toward(k, c.x, c.y, 1); around(w, k, c.x, c.y); return; }
  const hog = w.hogs.find(h => !h.done && h.y > k.y - 1.5 && h.y < k.y + 6);
  if (hog) { k.hold = true; x += hog.x > pathX(w, hog.y) ? -1.4 : 1.4; }
  toward(k, x, y, 0.85); around(w, k, x, y);
}
