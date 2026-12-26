'use strict';
// Kameleontti v11 (#713, #971, #1033, #1040, #1047): the rules, with no drawing. White hiders paint themselves like the wall behind
// them ("maalaus") or turn into a thing of the place ("esine", Prop hunt); then the seekers come with
// a paint blaster. A hit hider becomes a seeker (Eero's choice), a miss takes 5 seconds off the clock.
const STEP = 1 / 60;
const EYE = 1.6, WALK = 3, RUN = 3.5, SLOW = 1.4, GRAV = 13, JUMP = 4.7, STEP_UP = 0.26;
const STAND = { w: 0.46, d: 0.46, h: 1.72 }, STAND_HIDER = { w: POSES[0].w, d: POSES[0].d, h: STAND.h * SMALL };
const HIDE_T = { maalaus: 60, esine: 30 }, HUNT_T = 90, HUNT_EACH = 15, HUNT_MAX = 180;
// A hider gets points while a seeker looks towards it (#1047, Eero's wish): PTS a second at 2.5 m, more the closer it is.
const WATCH = { wide: 0.75, far: 11, high: 1, vis: 0.12, every: 0.25 }, PTS = 10;
const MISS = 5, RELOAD = 0.6, FREEZE = 3, SPOTS = 5, NEAR = 2.5, SHOT_SLACK = 0.035;
// Those who are to seek: whoever has done it longest ago, in the room's order. `done` remembers id -> turn.
function pickSeekers(ids, n, done) {
  const turn = Math.max(0, ...done.values()) + 1, out = ids.slice().sort((a, b) => (done.get(a) || 0) - (done.get(b) || 0)).slice(0, n);
  for (const id of out) done.set(id, turn);
  return out;
}
const seekersOf = n => n >= 6 ? 2 : 1;

// The way with the most open floor ahead: nobody starts with their nose against a wall.
function openYaw(solids, x, z, y = 0) {
  let far = 0, yaw = 0;
  for (let i = 0; i < 8; i++) { const a = wrap(i * TAU / 8), h = rayHouse(solids, [x, y + 0.6, z], [-Math.sin(a), 0, -Math.cos(a)], 40), t = h ? h.t : 0; if (t > far + 0.01) { far = t; yaw = a; } }
  return yaw;
}
// who: [{ id, name, cpu, fit }]; round picks whose turn it is to seek; seekers: a list of ids instead; place: a map's id.
function newWorld(seed, mode, who, round, seekers, place) {
  const map = mapOf(place), house = newHouse(map, seed), n = who.length, s = seekersOf(n);
  const w = { seed, mode, round, map, house, solids: house.solids, phase: 'hide', t: HIDE_T[mode], time: 0, ks: [], shots: [], shotN: 0, won: null, huntAt: 0 };
  who.forEach((p, i) => {
    const seek = seekers ? seekers.includes(p.id) : Array.from({ length: s }, (_, j) => (round * s + j) % n).includes(i), a = i / n * TAU;
    const k = { id: p.id, name: p.name, cpu: !!p.cpu, fit: p.fit, role: seek ? 'etsii' : 'piilo', first: seek, x: START[0] + Math.sin(a) * 0.6, y: 0, z: START[1] + Math.cos(a) * 0.6, vy: 0, yaw: 0, look: 0, pitch: 0, pose: 0, prop: null, ready: false, freeze: 0, cool: 0, moving: 0, ux: 0, uz: 0, foundAt: null, finds: 0, misses: 0, pts: 0, watch: 0 };
    k.y = groundY(map.soil, k.x, k.z); k.yaw = k.look = openYaw(w.solids, k.x, k.z, k.y); clearPaint(k); w.ks.push(k);
  });
  return w;
}
const mmss = s => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
const byId = (w, id) => w.ks.find(k => k.id === id);
const hiders = w => w.ks.filter(k => k.role === 'piilo');
const quarter = yaw => Math.round(yaw / (Math.PI / 2)) & 3;
const snapYaw = yaw => wrap(Math.round(yaw / (Math.PI / 2)) * Math.PI / 2);
// The upright box a player takes up; a pose or a thing stands square to the house, so its box fits it. A hider on its feet
// faces any way: its box is as wide as its trunk is there, so it gets right up against a wall (#1047).
function sizeOf(k, pose = k.pose, prop = k.prop, yaw = k.yaw) {
  const s = prop ? KINDS[prop] : pose ? POSES[pose] : k.role === 'etsii' ? STAND : STAND_HIDER;
  if (s === STAND_HIDER) { const c = Math.cos(yaw), n = Math.sin(yaw); return { w: Math.hypot(s.w * c, s.d * n), d: Math.hypot(s.d * c, s.w * n), h: s.h }; }
  return quarter(yaw) & 1 ? { w: s.d, d: s.w, h: s.h } : s;
}
// Half of what solid s takes along `ax` beside a box b whose middle is at c on the other axis; null where the box goes past it.
// It is below zero where a rounded corner reaches round the solid.
// A round solid is round here too, as wide all the way up as at its widest. No body fills the corners of its box, so against a
// round solid they are rounded off by CORNER; by a ball it is the narrow shins that stand, and BALL lets them that much under
// it. It is one shape from every side: what the x axis calls beside the solid, the z axis never calls inside it (#1047).
const CORNER = 0.06, BALL = 0.03;
function halfAt(s, ax, c, b, eps) {
  const x = ax === 'x', side = (x ? b.d : b.w) / 2, off = Math.abs(c - (x ? s.z : s.x)) + eps;
  if (s.shape === 'box') return off >= side + (x ? s.d : s.w) / 2 ? null : (x ? s.w : s.d) / 2;
  const q = Math.min(CORNER, b.w / 2, b.d / 2), r = s.w / 2 - (s.shape === 'ball' ? BALL : 0) + q, past = Math.max(0, off - side + q);
  return past >= r ? null : Math.sqrt(r * r - past * past) - q;
}
function covers(s, x, z, b, eps = 0.004) { const h = halfAt(s, 'x', z, b, eps); return h !== null && Math.abs(x - s.x) < h + b.w / 2 - eps; }
const inside = (s, x, y, z, b) => s.y < y + b.h - 0.004 && s.top > y + 0.03 && covers(s, x, z, b);
const fits = (w, x, y, z, b) => !w.solids.some(s => inside(s, x, y, z, b));
const onFloor = (w, k) => k.vy <= 0 && k.y <= groundAt(w, k, sizeOf(k)) + 0.01;
// No way out over the outer wall or fence; the host holds a guest to the same (#1047).
function keepIn(k, b) { k.x = clamp(k.x, b.w / 2 - HX, HX - b.w / 2); k.z = clamp(k.z, b.d / 2 - HZ, HZ - b.d / 2); }
function groundAt(w, k, b) { let g = 0; for (const s of w.solids) if (s.top > g && s.top <= k.y + STEP_UP && covers(s, k.x, k.z, b)) g = s.top; return g; }
function slide(w, k, b, ax, by) {
  if (!by) return;
  const o = ax === 'x' ? 'z' : 'x', half = (ax === 'x' ? b.w : b.d) / 2, dir = Math.sign(by);
  let to = k[ax] + by;
  for (const s of w.solids) {
    if (s.top <= k.y + STEP_UP || s.y >= k.y + b.h) continue;
    const sh = halfAt(s, ax, k[o], b, 0.002);
    if (sh === null) continue;
    const edge = s[ax] - dir * (sh + half);   // where our middle stops against it
    const past = (k[ax] - edge) * dir;
    if (past <= 0.01 && (to - edge) * dir > 0) to = edge - dir * 0.001;
    // Brushing a round one, a hair inside it is far past the edge along this axis: no further in, only out (#1047).
    else if (past > 0 && s.shape !== 'box' && (k[ax] - s[ax]) * dir < 0) to = k[ax];
  }
  k[ax] = to;
}
// The nearest place to [x, z] where box b fits, at most 0.45 away and with nothing between: [x, z], or null. It ends up
// touching what it had to move away from (#1047).
function roomFor(w, x, y, z, b) {
  for (const r of [0, 0.05, 0.1, 0.18, 0.25, 0.35, 0.45]) for (const [i, j] of r ? [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]] : [[0, 0]]) {
    const l = Math.hypot(i, j), to = [r * i, r * j];
    if (!fits(w, x + to[0], y, z + to[1], b) || r && rayHouse(w.solids, [x, y + 0.3, z], [i / l, 0, j / l], r * l)) continue;
    for (const a of [0, 1]) for (let n = 0, back = to[a]; n < 8 && back; n++) { back /= 2; to[a] -= back; if (!fits(w, x + to[0], y, z + to[1], b)) to[a] += back; }
    return [x + to[0], z + to[1]];
  }
  return null;
}
// A hider beside a wall turns: its side is wider than its chest, so the turn moves it off the wall, or is not made.
function turn(w, k, yaw) {
  const b = sizeOf(k, 0, null, yaw);
  if (!fits(w, k.x, k.y, k.z, b)) { const p = roomFor(w, k.x, k.y, k.z, b); if (p && Math.hypot(p[0] - k.x, p[1] - k.z) <= 0.05) [k.x, k.z] = p; else if (fits(w, k.x, k.y, k.z, sizeOf(k))) return; }
  k.yaw = yaw;
}
// inp: { mx, mz: the way to go in the house, at most 1 long; jump; look, pitch: where the eyes point }.
function movePlayer(w, k, inp, dt) {
  const still = k.freeze > 0 || (k.role === 'etsii' && w.phase === 'hide');
  if (inp.look !== undefined) { k.look = inp.look; k.pitch = inp.pitch; }
  let mx = still ? 0 : inp.mx || 0, mz = still ? 0 : inp.mz || 0;
  const m = Math.hypot(mx, mz), posed = k.pose > 0, oyaw = k.yaw;
  if (m > 1) { mx /= m; mz /= m; }
  if (m > 0.05) {
    const to = Math.atan2(-mx, -mz);
    if (k.role === 'etsii') k.yaw = k.look;
    else if (posed || k.prop) { const q = snapYaw(to); if (q !== k.yaw && fits(w, k.x, k.y, k.z, sizeOf(k, k.pose, k.prop, q))) k.yaw = q; }
    else turn(w, k, wrap(k.yaw + wrap(to - k.yaw) * Math.min(1, dt * 14)));
  } else if (k.role === 'etsii') k.yaw = k.look;
  const v = k.role === 'etsii' ? RUN : posed ? SLOW : k.prop ? 2.2 : WALK, ox = k.x, oz = k.z; let b = sizeOf(k);
  slide(w, k, b, 'x', mx * v * dt); slide(w, k, b, 'z', mz * v * dt);
  keepIn(k, b);
  // Sliding round a round thing backs one off it, and behind there may be a wall; a step up may lift one into something over
  // it. So the body goes only where it is clear of everything: along both axes, along one of them, or not at all (#1047).
  const clear = ([x, z]) => fits(w, x, Math.max(k.y, groundAt(w, { x, y: k.y, z }, b)), z, b);
  if (!clear([k.x, k.z])) {
    const to = [[k.x, oz], [ox, k.z], [ox, oz]].find(clear);
    if (to) [k.x, k.z] = to;
    else if (fits(w, ox, k.y, oz, sizeOf(k, k.pose, k.prop, oyaw))) { k.x = ox; k.z = oz; k.yaw = oyaw; b = sizeOf(k); }
  }
  const floor = groundAt(w, k, b);
  if (inp.jump && !still && k.y <= floor + 0.01 && k.vy <= 0) k.vy = JUMP;
  k.vy -= GRAV * dt;
  let y = k.y + k.vy * dt;
  if (k.vy > 0) for (const s of w.solids) if (s.y >= k.y + b.h - 0.01 && s.y < y + b.h && covers(s, k.x, k.z, b, 0)) { y = s.y - b.h; k.vy = 0; }
  // A step up is taken at once; `lift` is what the eye and the picture still lag behind it, so stairs do not jolt.
  k.lift = (k.lift || 0) * Math.max(0, 1 - dt * 12);
  if (y <= floor) { if (floor > k.y + 0.01) k.lift = Math.min(STEP_UP, k.lift + floor - k.y); y = floor; k.vy = 0; }
  k.y = y;
  k.ux = (k.x - ox) / dt; k.uz = (k.z - oz) / dt; k.moving = Math.hypot(k.ux, k.uz);
}

// ---- What a hider can do ----
function takePose(w, k, pose) {
  if (k.role !== 'piilo' || w.mode !== 'maalaus' || !POSES[pose]) return false;
  // A wide pose moves away from the wall; the next one starts from where the hider stood before that, so it is at the wall again.
  const yaw = pose ? snapYaw(k.yaw) : k.yaw, b = sizeOf(k, pose, null, yaw), m = k.from, from = m && m[2] === k.x && m[3] === k.z ? m : [k.x, k.z], p = roomFor(w, from[0], k.y, from[1], b) || roomFor(w, k.x, k.y, k.z, b);
  if (!p) return false;
  [k.x, k.z] = p; k.from = [from[0], from[1], k.x, k.z]; k.pose = pose; k.yaw = yaw;
  return true;
}
// The next pose that fits here, or with by = -1 the one before (#1047).
function nextPose(w, k, by = 1) { const n = POSES.length; for (let i = 1; i <= n; i++) if (takePose(w, k, (k.pose + by * i + n) % n)) return true; return false; }
// The thing nearest to k that one can turn into, within NEAR metres.
function nearThing(w, k) {
  let best = null, bd = NEAR;
  if (w.mode !== 'esine' || k.role !== 'piilo') return null;
  for (const p of w.house.props) { const d = Math.hypot(p[1] - k.x, p[2] - k.z); if (KINDS[p[0]].hide && p[0] !== k.prop && d < bd && Math.abs((p[4] || 0) - k.y) < 1.3) { bd = d; best = p; } }
  return best;
}
function become(w, k, kind = (nearThing(w, k) || [])[0]) {
  if (!kind || w.mode !== 'esine' || k.role !== 'piilo') return false;
  const yaw = snapYaw(k.yaw), p = roomFor(w, k.x, k.y, k.z, sizeOf(k, 0, kind, yaw));
  if (!p) return false;
  [k.x, k.z] = p; k.prop = kind; k.pose = 0; k.yaw = yaw;
  return true;
}

// ---- The blaster ----
const eyeOf = k => [k.x, k.y - (k.lift || 0) + EYE, k.z];
const aimOf = (yaw, pitch) => [-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];
function rayPlayer(k, o, d, len) {
  if (!k.prop) return hitBody(k, o, d, len, SHOT_SLACK);
  const l = []; addProp(l, k.prop, k.x, k.z, quarter(k.yaw)); for (const s of l) { s.y += k.y; s.top += k.y; }
  return rayHouse(l, o, d, len);
}
// k shoots from o along d. Returns the shot, or null when k may not shoot now.
function shoot(w, k, o, d) {
  if (w.phase !== 'hunt' || w.t <= 0 || k.role !== 'etsii' || k.freeze > 0 || k.cool > 0.05) return null;
  const wall = rayHouse(w.solids, o, d, 40);
  let t = wall ? wall.t : 40, hit = null, spared = false;
  for (const h of w.ks) {
    if (h === k) continue;
    const seeker = h.role === 'etsii', r = seeker ? (h.foundAt !== null && w.time - h.foundAt < 1 && Math.hypot(h.x - o[0], h.z - o[2]) < t + 1 && rayNear(h, o, d)) : rayPlayer(h, o, d, t);
    if (seeker) spared = spared || r; else if (r) { t = r.t; hit = h; }
  }
  k.cool = RELOAD;
  const shot = { n: ++w.shotN, by: k.id, o, p: at(o, d, t), hit: hit ? hit.id : null, miss: !hit && !spared, ax: wall ? wall.ax : 1 };
  if (hit) { k.finds++; found(w, hit); } else if (shot.miss) { k.misses++; w.t -= MISS; }   // two shots at one hider in the same moment: the later one is no miss
  w.shots.push(shot); if (w.shots.length > 8) w.shots.shift();
  return shot;
}
const rayNear = (h, o, d) => { const v = [h.x - o[0], h.y + 0.9 - o[1], h.z - o[2]], t = v[0] * d[0] + v[1] * d[1] + v[2] * d[2]; return t > 0 && Math.hypot(v[0] - d[0] * t, (v[1] - d[1] * t) * 0.4, v[2] - d[2] * t) < 0.5; };
function found(w, k) {
  k.role = 'etsii'; k.foundAt = w.time; k.freeze = FREEZE; k.prop = null; k.pose = 0; k.look = k.yaw; k.pitch = 0; k.cool = 0; k.watch = 0;
  unstick(w, k);
}
// A small hider that stands up as a seeker may not fit there: the nearest place that does.
function unstick(w, k) {
  if (fits(w, k.x, k.y, k.z, STAND)) return;
  let best = null, bd = Infinity;   // [x, z, y]
  for (let i = 0; i < GW * GH; i++) { const [x, z] = cellAt(i), y = groundY(w.map.soil, x, z), d = Math.hypot(x - k.x, y - k.y, z - k.z); if (d < bd && fits(w, x, y, z, STAND)) { bd = d; best = [x, z, y]; } }
  if (best) { [k.x, k.z, k.y] = best; }
}

// ---- The clock. Shots of a step are judged before this, so the last one still counts. ----
function tickClock(w, dt) {
  w.time += dt;
  for (const k of w.ks) { k.cool = Math.max(0, k.cool - dt); k.freeze = Math.max(0, k.freeze - dt); }
  if (w.phase === 'over') return;
  if (w.phase === 'hunt' && !hiders(w).length) { w.phase = 'over'; w.won = 'etsii'; w.t = Math.max(0, w.t); return; }
  if (w.phase === 'hunt') givePoints(w, Math.min(dt, Math.max(0, w.t)));
  w.t -= dt;
  if (w.phase === 'hide') { if (w.t <= 0 || hiders(w).every(k => k.ready)) { w.phase = 'hunt'; w.t = Math.min(HUNT_MAX, HUNT_T + HUNT_EACH * hiders(w).length); w.hunt = w.t; w.huntAt = w.time; } }
  else if (w.t <= 0) { w.t = 0; w.phase = 'over'; w.won = 'piilo'; }
}

// ---- Points for a hider a seeker looks towards ----
// How far hider h is from seeker s when it is in the seeker's view and near enough, else 0. Walls are not asked here.
function inView(s, h) {
  const x = h.x - s.x, z = h.z - s.z, dist = Math.hypot(x, z);
  return dist < WATCH.far && Math.abs(wrap(Math.atan2(-x, -z) - s.look)) < WATCH.wide ? Math.max(dist, 0.01) : 0;
}
// Whether nothing stands between the eye e and the middle of the thing h is.
function thingSeen(w, h, e) { const v = [h.x - e[0], h.y + KINDS[h.prop].h * 0.6 - e[1], h.z - e[2]], l = Math.hypot(...v); return !rayHouse(w.solids, e, v.map(c => c / l), l - 0.4); }
// Points a second for h from what seeker s sees now.
function watchOf(w, s, h) {
  const dist = s.freeze > 0 ? 0 : inView(s, h);
  if (!dist) return 0;
  const e = eyeOf(s);
  if (Math.abs(Math.atan2(h.y + sizeOf(h).h / 2 - e[1], dist) - s.pitch) > WATCH.high) return 0;   // it looks over me, or at its feet
  return (h.prop ? thingSeen(w, h, e) : blendFrom(w, h, e, 40).vis > WATCH.vis) ? PTS * nearness(dist) : 0;
}
const nearness = dist => clamp(3 / (dist + 0.5), 0.25, 1.6);
function givePoints(w, dt) {
  if ((w.watchT = (w.watchT || 0) - dt) <= 0) {
    w.watchT = WATCH.every;
    for (const h of hiders(w)) h.watch = w.ks.reduce((n, s) => n + (s.role === 'etsii' ? watchOf(w, s, h) : 0), 0);
  }
  for (const h of hiders(w)) h.pts += h.watch * dt;
}

// ---- How well a hider matches what is behind, seen from `eye`: { blend 0..1, vis: how much of it shows, at } ----
function blendFrom(w, k, eye, samples = 60) {
  let sum = 0, all = 0; const seen = [];
  const skip = Math.max(1, Math.floor(POINTS / samples / 2)) | 1;
  for (let i = 7; i < POINTS; i += skip) {
    const p = pointOf(k, i), n = normalOf(k, i), v = [p[0] - eye[0], p[1] - eye[1], p[2] - eye[2]], l = Math.hypot(...v), d = v.map(c => c / l);
    if (n[0] * d[0] + n[1] * d[1] + n[2] * d[2] > -0.1) continue;
    all++;
    if (rayHouse(w.solids, eye, d, l - 0.03)) continue;
    seen.push(p); sum += alike(k.pal[k.col[i]], seenColor(w.solids, p, d));
  }
  // Where to aim: the seen point nearest the middle of them all. The middle itself may be behind a thing that shows me on both its sides (#1047).
  const n = seen.length, mid = [0, 1, 2].map(j => seen.reduce((t, p) => t + p[j], 0) / n), off = p => Math.hypot(p[0] - mid[0], p[1] - mid[1], p[2] - mid[2]);
  return { blend: n ? sum / n : 1, vis: all ? n / all : 0, at: n ? seen.reduce((a, b) => off(b) < off(a) ? b : a) : pointOf(k, 0) };
}
// The camouflage as the player reads it: from the places around where a seeker could stand and see.
function camo(w, k) {
  let sum = 0, n = 0;
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * TAU, d = [Math.sin(a), 0, Math.cos(a)], o = [k.x, k.y + 1.2, k.z], h = rayHouse(w.solids, o, d, 2.8);
    if (h && h.t < 1.4) continue;
    const e = at(o, d, (h ? h.t : 2.8) - 0.2), b = blendFrom(w, k, [e[0], groundY(w.map.soil, e[0], e[2]) + EYE, e[2]], 50);
    if (b.vis > 0.1) { sum += b.blend * b.vis; n += b.vis; }
  }
  return n ? sum / n : 1;
}

// ---- The end: a hider wins by never being found, the first seekers by finding everyone ----
// What the end says to the player of row o (null: only watched): why it ended so for them, and how the round went (#1040).
function endWords(o, side, rows) {
  const left = rows.filter(q => !q.s && q.at < 0).length;
  return { why: !o || o.s ? '' : o.at < 0 ? 'Sinua ei löydetty!' : 'Sinut löydettiin ajassa ' + mmss(o.at),
    round: side === 'etsii' ? 'Etsijät löysivät kaikki' : 'Aika loppui – ' + (left === 1 ? '1 piiloutuja' : left + ' piiloutujaa') + ' jäi löytymättä' };
}
const wonOf = (w, k) => k.first ? w.won === 'etsii' : k.foundAt === null;
function resultOf(w) {
  const rank = k => k.first ? 1 : k.foundAt === null ? 0 : 2;
  return w.ks.slice().sort((a, b) => rank(a) - rank(b) || (b.foundAt || 0) - (a.foundAt || 0)).map(k => ({ id: k.id, n: k.name, b: k.cpu ? 1 : 0, w: wonOf(w, k) ? 1 : 0, s: k.first ? 1 : 0, at: k.foundAt === null ? -1 : Math.round(k.foundAt - w.huntAt), f: k.finds, p: Math.round(k.pts) }));
}
