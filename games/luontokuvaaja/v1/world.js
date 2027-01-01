'use strict';
// Luontokuvaaja v1: the rules of a trip, without any drawing. x and z lie on the ground, y is up.
// The photographer's yaw 0 looks toward -z; an animal's yaw 0 faces +z.
const TAU = Math.PI * 2, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, k) => a + (b - a) * k;
const smooth = (a, b, v) => { const k = clamp((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
const wrap = a => a - TAU * Math.round(a / TAU);
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// ---- The numbers that set the difficulty ----
const SHOTS = 12, TRIP = 240, OPEN_AT = 6;              // stars that open the next place
const WALK = 3.4, SNEAK = 1.3, EYE = 1.6, BOUND = 48;
const ZOOM = [1, 2.5], FOCAL = 1.5;                     // the lens: a thing as long as FOCAL x zoom is far fills the frame
const STILL_K = 0.65, WALK_K = 2;                       // how far one is noticed, times `shy`, which is for sneaking
const GRASS_K = 0.6, HIDDEN_K = 0.35;                   // in tall grass, and behind something solid
const CUE = 1.1, MOMENT = 3.6;                          // the sign before the special moment, and the moment
const STARS = [30, 72, 86];                             // points for one, two and three stars; 86 needs the moment

// solid: what one bumps into. see: what hides things behind it, up to `tall`.
const PLANTS = {
  kuusi: { solid: 0.35, see: 0.9, tall: 7 }, koivu: { solid: 0.2, see: 0.16, tall: 6 }, kivi: { solid: 0.75, see: 0.7, tall: 0.8 }, pensas: { solid: 0, see: 0.5, tall: 0.8 },
  akaasia: { solid: 0.3, see: 0.22, tall: 5 }, keko: { solid: 0.7, see: 0.6, tall: 2 }, jattipuu: { solid: 0.8, see: 0.7, tall: 14 }, saniainen: { solid: 0, see: 0.35, tall: 0.7 }, palmu: { solid: 0.25, see: 0.2, tall: 5 },
  risu: { solid: 0, see: 0, tall: 0 }, aivokoralli: { solid: 0.7, see: 0.65, tall: 0.8 }, sarvikoralli: { solid: 0.3, see: 0.3, tall: 1 }, viuhka: { solid: 0.2, see: 0.4, tall: 1.3 }, putki: { solid: 0.4, see: 0.35, tall: 1.2 },
  jaa: { solid: 0.8, see: 0.75, tall: 1.1 }, jaavuori: { solid: 0, see: 5, tall: 9 }, vuokko: { solid: 0.3, see: 0, tall: 0 }, kelo: { solid: 0.2, see: 0, tall: 0 },
};

// ---- A trip: the land, what grows there and who lives there, new every time ----
function newTrip(placeNo, seed) {
  const place = PLACES[placeNo], R = rng(seed), a = R() * TAU, b = R() * TAU, c = R() * TAU;
  const g = { place, placeNo, seed, R, x: 0, y: 0, z: 34, yaw: 0, pitch: 0, speed: 0, inGrass: false, time: TRIP, film: SHOTS, t: 0, over: false, best: {}, fx: [], plants: [], grass: [], beasts: [] };
  g.h = (x, z) => {
    const d = Math.hypot(x, z), roll = 0.5 + 0.28 * Math.sin(x * 0.085 + a) * Math.cos(z * 0.075 + b) + 0.22 * Math.sin(x * 0.037 - z * 0.05 + c);
    let y = 0.5 + place.hills * roll;
    const sea = place.sea ? smooth(place.sea + 7, place.sea - 9, z) : 0;
    y += smooth(54, 120, d) * 11 * (1 - sea);
    if (sea) y = lerp(y, -4, sea);
    if (place.pond) y = lerp(y, -1.5, smooth(place.pond[2] + 6, place.pond[2] - 4, Math.hypot(x - place.pond[0], z - place.pond[1])));
    return y;
  };
  const spot = (far, ok) => { for (let i = 0; i < 400; i++) { const q = R() * TAU, r = Math.sqrt(R()) * far, x = Math.cos(q) * r, z = Math.sin(q) * r; if (ok(x, z)) return [x, z]; } return [0, 0]; };
  const dry = (x, z) => g.h(x, z) > 0.3, apart = (x, z, list, gap) => list.every(q => Math.hypot(q.x - x, q.z - z) > gap);

  // The animals. The first kind is always in sight of the start, so a trip begins with something to do.
  const homes = [];
  for (const [no, id] of place.animals.entries()) for (let i = 0; i < ANIMALS[id].n; i++) {
    const A = ANIMALS[id], mates = g.beasts.filter(q => q.id === id), herd = i && (A.n > 2 || R() < 0.5) ? mates[0].home : null;
    let x, z;
    if (A.move === 'whale') [x, z] = [R() * 30 - 15, place.sea - 26];
    else if (!no && !i) [x, z] = [R() * 6 - 3, 34 - Math.max(8, A.shy * 1.35)];
    else if (herd) [x, z] = spot(44, (px, pz) => { const d = Math.hypot(px - herd[0], pz - herd[1]); return dry(px, pz) && d < 2.5 + A.r * 5 && d > A.r * 2.2; });
    else [x, z] = spot(42, (px, pz) => dry(px, pz) && Math.hypot(px, pz - 34) > 20 && apart(px, pz, homes, 11) && (id !== 'kaimaani' || g.h(px, pz) < 0.9));
    homes.push({ x, z });
    const q = { id, A, home: [x, z], x, z, y: 0, yaw: R() * TAU, act: 'idle', t: 0, len: 1 + R() * 3, eat: R() < 0.5, next: 5 + R() * 8, alarm: 0, goal: null, go: 0, way: 0, callT: 2 + R() * 6, spots: null };
    if (A.perch) {
      q.spots = [[x, z], ...[1, 2].map(() => spot(44, (px, pz) => { const d = Math.hypot(px - x, pz - z); return dry(px, pz) && d > 5 && d < 15; }))];
      for (const [px, pz] of q.spots) g.plants.push({ kind: 'kelo', x: px, z: pz, s: 1, yaw: R() * TAU });
    }
    if (id === 'vuokkokala' && !i) g.plants.push({ kind: 'vuokko', x, z, s: 1.5, yaw: 0 });
    q.y = restY(g, q, x, z); g.beasts.push(q);
  }
  // Plants keep off the animals' homes and the first view, so nothing begins inside a tree.
  const clear = (x, z) => apart(x, z, homes, 2.2) && Math.hypot(x, z - 34) > 4 && !(Math.abs(x) < 5 && z < 34 && z > 6);
  for (const [kind, many, lo, hi] of place.plants) for (let i = 0; i < many; i++) {
    const P = PLANTS[kind], s = lerp(lo, hi, R());
    const [x, z] = kind === 'jaavuori' ? [R() * 150 - 75, place.sea - 50 - R() * 55] : spot(i % 4 ? 52 : 80, (px, pz) => dry(px, pz) && clear(px, pz) && apart(px, pz, g.plants, 0.6 + P.solid * s * 2));
    g.plants.push({ kind, x, z, s, yaw: R() * TAU });
  }
  for (let i = 0; place.grass && i < place.grass[1]; i++) { const [x, z] = spot(42, (px, pz) => dry(px, pz) && Math.hypot(px, pz - 34) > 7); g.grass.push({ x, z, r: 2.2 + R() * 1.6 }); }
  for (const p of g.plants) { const P = PLANTS[p.kind]; p.solid = P.solid * p.s; p.see = P.see * p.s; p.top = g.h(p.x, p.z) + P.tall * p.s; }
  g.solids = g.plants.filter(p => p.solid); g.screens = g.plants.filter(p => p.see);
  g.y = g.h(0, 34) + (place.under ? 2 : EYE);
  return g;
}

// Where an animal's feet (or a swimmer's belly) are when it has stopped at x, z.
function restY(g, q, x, z) {
  const A = q.A, ground = g.h(x, z);
  if (A.move === 'whale') return -1.7;
  if (A.move === 'swim') return clamp(ground + (A.low || 1.2 + A.r + g.R() * 3.5), ground + 0.3, g.place.under - 1.5);
  return ground + (A.perch || 0);
}

// ---- Seeing: shared by the photo and by an animal that looks for the photographer ----
// The share of an animal that shows from (x, y, z): five points of it, each free or behind something.
function shows(g, x, y, z, q) {
  const A = q.A, dx = q.x - x, dz = q.z - z, d = Math.hypot(dx, dz) || 1, sx = -dz / d, sz = dx / d;
  let free = 0;
  for (const [side, up] of [[0, 0.5], [0.55, 0.5], [-0.55, 0.5], [0, 0.9], [0, 0.2]]) {
    const tx = q.x + sx * side * A.r, tz = q.z + sz * side * A.r, ty = q.y + up * A.tall, ex = tx - x, ez = tz - z, e2 = ex * ex + ez * ez;
    let hit = false;
    for (const p of g.screens) {
      const k = ((p.x - x) * ex + (p.z - z) * ez) / e2;
      if (k > 0.03 && k < 0.97 && Math.hypot(x + ex * k - p.x, z + ez * k - p.z) < p.see && lerp(y, ty, k) < p.top) { hit = true; break; }
    }
    for (let k = 0.1; k < 0.95 && !hit; k += 0.1) hit = lerp(y, ty, k) < g.h(x + ex * k, z + ez * k);
    if (!hit) free++;
  }
  return free / 5;
}
// Where a point is in the picture: u to the right and v up, the frame's edges at 0.5. null: behind.
function project(view, x, y, z) {
  const dx = x - view.x, dy = y - view.y, dz = z - view.z, sy = Math.sin(view.yaw), cy = Math.cos(view.yaw), sp = Math.sin(view.pitch), cp = Math.cos(view.pitch);
  const flat = -sy * dx - cy * dz, deep = flat * cp + dy * sp, k = FOCAL * view.zoom / deep;
  return deep < 0.2 ? null : { u: (cy * dx - sy * dz) * k, v: (dy * cp - flat * sp) * k, deep };
}

// How high the special moment lifts an animal off its place.
function rise(q) {
  const k = q.act === 'special' ? clamp(q.t / MOMENT, 0, 1) : 0, s = q.A.special;
  return !k ? 0 : s === 'hyppy' ? Math.sin(k * Math.PI) * 7.5 : s === 'loikka' ? Math.abs(Math.sin(k * Math.PI * 4)) * q.A.r * 1.5 : s === 'pystyyn' ? Math.sin(k * Math.PI) ** 0.4 * q.A.r * 0.5 : 0;
}
const atMoment = q => q.act === 'special' && q.t > 0.35 && q.t < MOMENT - 0.35;
// The points of a photo of one animal, and the one thing that would make it better.
function judge(g, view, q) {
  const A = q.A, p = project(view, q.x, q.y + A.tall * 0.5 + rise(q), q.z);
  if (!p) return null;
  const half = A.r / Math.hypot(q.x - view.x, q.y - view.y, q.z - view.z) * FOCAL * view.zoom, high = Math.min(half, half * A.tall / A.r * 0.5);
  if (half * 2 < 0.08 || Math.abs(p.u) > 0.5 + half * 0.4 || Math.abs(p.v) > 0.5 + high * 0.4) return null;
  const seen = shows(g, view.x, view.y, view.z, q);
  if (!seen) return null;
  const size = clamp((half * 2 - 0.12) / 0.5, 0, 1) * clamp(1 - (half * 2 - 1.2) / 0.8, 0.2, 1);
  const cut = Math.max(0, Math.abs(p.u) + half * 0.75 - 0.5, Math.abs(p.v) + high * 0.9 - 0.5) / half, frame = clamp(1 - cut * 1.6, 0, 1);
  const face = smooth(-0.9, -0.1, Math.cos(Math.atan2(view.x - q.x, view.z - q.z) - q.yaw));
  const moment = atMoment(q) ? 1 : q.act === 'flee' ? 0 : 0.35;
  const points = Math.round(seen * (35 * size + 25 * frame + 15 * face + 25 * moment)), stars = STARS.filter(s => points >= s).length;
  const why = stars === 3 ? A.moment + '!' : seen < 0.7 ? 'Jotain on edessä' : half * 2 > 1.5 ? 'Liian lähellä' : frame < 0.6 ? 'Ei mahtunut kuvaan' : size < 0.75 ? 'Liian kaukana'
    : q.act === 'flee' ? 'Se pakeni' : face < 0.5 ? 'Kuvassa on vain selkä' : moment < 1 ? 'Hyvä! Odota vielä erikoista hetkeä' : 'Hieno hetki! Mene vähän lähemmäs';
  return { q, id: q.id, points, stars, why };
}
// Presses the shutter: uses a shot, startles whoever is near, and returns the best animal in the picture, if any.
function shoot(g, view) {
  if (g.over || g.film <= 0) return null;
  g.film--;
  const shot = g.beasts.map(q => judge(g, view, q)).filter(Boolean).sort((a, b) => b.points - a.points)[0] || { id: null, points: 0, stars: 0, why: 'Kuvassa ei ole eläintä' };
  if (shot.id && shot.points > (g.best[shot.id]?.points || 0)) g.best[shot.id] = { points: shot.points, stars: shot.stars };
  for (const q of g.beasts) if (Math.hypot(q.x - g.x, q.z - g.z) < q.A.shy * 1.2) q.alarm += 0.1;
  if (!g.film) g.over = true;
  return shot;
}

// ---- One step ----
// mx, mz: the stick, right and back, at most 1 long. slow: the camera is up, so one only sneaks.
function step(g, dt, mx, mz, slow) {
  if (g.over) return;
  g.t += dt; g.time -= dt;
  walk(g, dt, mx, mz, slow);
  for (const q of g.beasts) { notice(g, q, dt); live(g, q, dt); }
  if (g.time <= 0) { g.time = 0; g.over = true; }
}

function walk(g, dt, mx, mz, slow) {
  const m = Math.min(1, Math.hypot(mx, mz)), under = g.place.under;
  // Up to half a push sneaks; the rest grows to a walk.
  const v = m ? (slow || m < 0.55 ? SNEAK * Math.min(1, m / 0.5) : lerp(SNEAK, WALK, (m - 0.55) / 0.45)) * (under ? 0.85 : 1) : 0;
  const ox = g.x, oz = g.z, oy = g.y;
  if (m) {
    const ux = mx / m, uz = mz / m, s = Math.sin(g.yaw), c = Math.cos(g.yaw), flat = under ? Math.cos(g.pitch) : 1;
    let x = g.x + (c * ux + s * uz * flat) * v * dt, z = g.z + (-s * ux + c * uz * flat) * v * dt;
    if (under) g.y -= uz * Math.sin(g.pitch) * v * dt;
    const d = Math.hypot(x, z); if (d > BOUND) { x *= BOUND / d; z *= BOUND / d; }
    for (const p of g.solids) if (!under || g.y < p.top + 0.3) { const e = Math.hypot(x - p.x, z - p.z), r = p.solid + 0.35; if (e < r) { x = p.x + (e ? (x - p.x) / e : 1) * r; z = p.z + (e ? (z - p.z) / e : 0) * r; } }
    const wet = (px, pz) => !under && g.h(px, pz) < -0.35;   // wading is as far as it goes; along the shore one slides
    if (!wet(x, z)) { g.x = x; g.z = z; } else if (!wet(x, g.z)) g.x = x; else if (!wet(g.x, z)) g.z = z;
  }
  const ground = g.h(g.x, g.z);
  g.y = under ? clamp(g.y, ground + 0.6, under - 0.6) : ground + EYE;
  g.speed = Math.hypot(g.x - ox, g.z - oz, under ? g.y - oy : 0) / dt;
  g.inGrass = g.grass.some(p => Math.hypot(p.x - g.x, p.z - g.z) < p.r) && (!under || g.y < ground + 2.2);
}

// How far this animal notices the photographer just now.
function reach(g, q) {
  const k = g.speed <= SNEAK ? lerp(STILL_K, 1, g.speed / SNEAK) : lerp(1, WALK_K, clamp((g.speed - SNEAK) / (WALK - SNEAK), 0, 1));
  return q.A.shy * k * (g.inGrass ? GRASS_K : 1) * (q.hidden ? HIDDEN_K : 1);
}
function notice(g, q, dt) {
  const d = Math.hypot(q.x - g.x, q.z - g.z, g.place.under ? q.y - g.y : 0);
  q.far = d; q.seeT = (q.seeT || 0) - dt;
  if (q.seeT <= 0) { q.seeT = 0.25; q.hidden = d < q.A.shy * WALK_K && shows(g, g.x, g.y, g.z, q) < 0.3; }
  if (q.act === 'flee') return;
  const near = 1 - d / (reach(g, q) || 1e-9);
  q.alarm = near > 0 ? q.alarm + (0.12 + near * 2) * dt : Math.max(0, q.alarm - 0.22 * dt);
  if (q.alarm >= 1) for (const o of g.beasts) if (o === q || (o.id === q.id && Math.hypot(o.x - q.x, o.z - q.z) < 7)) flee(g, o);
}

function setAct(q, act, len) { q.act = act; q.t = 0; q.len = len; }
const canStand = (g, q, x, z) => q.A.move === 'whale' ? z < g.place.sea - 20 : g.h(x, z) > (q.id === 'kaimaani' ? -0.5 : 0.1) && Math.hypot(x, z) < BOUND;
function flee(g, q) {
  if (q.act === 'flee') return;
  const away = Math.atan2(q.x - g.x, q.z - g.z), dist = Math.min(24, q.A.shy * 1.3 + 4);
  let to = null, top = -1;
  if (q.spots) { for (const s of q.spots) { const e = Math.hypot(s[0] - g.x, s[1] - g.z); if (e > top && Math.hypot(s[0] - q.x, s[1] - q.z) > 1) { top = e; to = s; } } }
  else for (let i = -4; i <= 4; i++) {   // the way that ends up farthest from the photographer
    const a = away + i * 0.45, x = q.x + Math.sin(a) * dist, z = q.z + Math.cos(a) * dist, e = Math.hypot(x - g.x, z - g.z) - Math.abs(i) * 0.5;
    if (e > top && canStand(g, q, x, z) && (q.A.move || canStand(g, q, (x + q.x) / 2, (z + q.z) / 2))) { top = e; to = [x, z]; }
  }
  to = to || q.home; if (!q.spots && q.id !== 'vuokkokala') q.home = to;
  q.alarm = 1; setAct(q, 'flee', 9); depart(g, q, to); g.fx.push(['flee', q]);
}
function depart(g, q, [x, z]) { q.goal = [x, restY(g, q, x, z), z]; q.from = [q.x, q.y, q.z]; }

function live(g, q, dt) {
  const A = q.A; q.t += dt; q.go = 0;
  const calm = q.alarm < 0.35;
  if (calm && q.act !== 'flee' && q.act !== 'special' && q.far < 50) q.next -= dt;
  q.callT -= dt; if (q.callT <= 0) { q.callT = 9 + g.R() * 9; if (calm && q.far < 40) g.fx.push(['call', q]); }
  if (q.act === 'walk' || q.act === 'flee') {
    if (travel(g, q, dt)) { if (q.act === 'flee') { q.alarm = 0.45; q.next = Math.max(q.next, 4); } setAct(q, 'idle', 3 + g.R() * 4); }
    return;
  }
  if (q.act === 'special') { if (q.t >= MOMENT) { q.next = 11 + g.R() * 9; setAct(q, 'idle', 2 + g.R() * 3); } return; }
  if (q.act === 'cue') { if (!calm) setAct(q, 'idle', 3); else if (q.t >= CUE) setAct(q, 'special', MOMENT); return; }
  if (q.next <= 0 && calm) { q.next = 0; setAct(q, 'cue', CUE); g.fx.push(['cue', q]); return; }
  if (!calm) { q.t = 0; return; }   // it has noticed something: it stops and looks
  if (q.t < q.len) return;
  q.eat = g.R() < 0.55;
  if (q.spots) { depart(g, q, q.spots[Math.floor(g.R() * 3)]); setAct(q, 'walk', 0); return; }
  for (let i = 0; i < 8; i++) {
    const a = g.R() * TAU, r = (A.range || 4 + A.r * 3) * (0.3 + g.R() * 0.7), x = q.home[0] + Math.sin(a) * r, z = q.home[1] + Math.cos(a) * r;
    if (canStand(g, q, x, z)) { depart(g, q, [x, z]); setAct(q, 'walk', 0); return; }
  }
  setAct(q, 'idle', 2);
}

// Moves toward the goal, turning as it goes. True once there, or once it can get no farther.
function travel(g, q, dt) {
  const A = q.A, [gx, gy, gz] = q.goal, dx = gx - q.x, dz = gz - q.z, d = Math.hypot(dx, dz), run = q.act === 'flee', air = A.move === 'fly' && (run || A.perch);
  const turn = wrap(Math.atan2(dx, dz) - q.yaw), v = (run ? A.run : air ? A.run * 0.6 : A.speed) * (air || run ? 1 : Math.max(0.15, Math.cos(clamp(turn, -1.5, 1.5))));
  if (d < 0.25 || q.t > 30) { q.y = A.move ? gy : g.h(q.x, q.z); return true; }
  q.yaw = wrap(q.yaw + clamp(turn, -1, 1) * Math.min(1, dt * (run ? 7 : 2.5)) * 1.6);
  const s = Math.min(v * dt, d); let x = q.x + dx / d * s, z = q.z + dz / d * s;
  if (!A.move) for (const p of g.solids) { const e = Math.hypot(x - p.x, z - p.z), r = p.solid + A.r * 0.4; if (e < r && e) { x = p.x + (x - p.x) / e * r; z = p.z + (z - p.z) / e * r; } }
  if (!A.move && !canStand(g, q, x, z)) return true;
  // Stuck behind something: after a second without getting nearer it settles for where it is.
  q.stuck = Math.hypot(gx - x, gz - z) > d - s * 0.2 ? (q.stuck || 0) + dt : 0; if (q.stuck > 1) { q.stuck = 0; if (!air) return true; }
  q.x = x; q.z = z; q.go = v; q.way += s;
  const whole = Math.hypot(gx - q.from[0], gz - q.from[2]) || 1, k = clamp(1 - Math.hypot(gx - x, gz - z) / whole, 0, 1);
  if (air) q.y = Math.max(lerp(q.from[1], gy, k) + Math.sin(k * Math.PI) * Math.min(5, whole * 0.3), g.h(x, z) + 0.1);
  else if (A.move === 'swim') q.y = Math.max(lerp(q.from[1], gy, smooth(0, 1, k)), g.h(x, z) + 0.25);
  else q.y = A.move === 'whale' ? -1.7 : g.h(x, z);
  q.air = air;
  return false;
}
