// Taksikuski v1: the others on the streets, who all follow the rules. Cars drive from leg to leg,
// people walk over the pedestrian crossings. T is the traffic of one shift:
// { t, cars, people, roll }. The player's car is `me` { x, z, h, v }.
'use strict';

const NOSE = 2.2, COLOURS = [0xb8322a, 0x2f5fa8, 0xe9e9e4, 0x2c2f33, 0x8d9499, 0x3d7a4a, 0x7fb0d0];

function makeTraffic(town, cars, seed) {
  const T = { t: 0, cars: [], people: [], roll: dice(seed) }, legs = [];
  for (const n of town.nodes) for (let d = 0; d < 4; d++) if (allowed(n, d)) legs.push({ n, d });
  for (let i = 0; i < cars; i++) {
    const { n, d } = legs.splice(Math.floor(T.roll() * legs.length), 1)[0];
    const c = { n, d, e: 0, in: false, s: 8 + T.roll() * (LEG - 24), v: 6, go: false, wait: 0, pace: 0.86 + T.roll() * 0.1, colour: COLOURS[i % COLOURS.length], brake: false };
    choose(T, c); place(c); T.cars.push(c);
  }
  for (const road of town.roads) if (road.zebra) T.people.push({ road, state: 'poissa', t: 1 + T.roll() * 6 });
  return T;
}
function choose(T, c) { const list = exits(nextNode(c.n, c.d), c.d); c.e = list[Math.floor(T.roll() * list.length)]; }
// c.in: inside the crossing c.n -> c.d leads to. Otherwise on the leg itself.
const poseAt = (c, s) => {
  if (!c.in && s <= LEG) return legPose(c.n, c.d, s);
  const to = nextNode(c.n, c.d), k = c.in ? s : s - LEG, len = move(c.d, c.e).len;
  return k <= len ? movePose(to, c.d, c.e, k) : legPose(to, c.e, k - len);
};
function place(c) { const p = poseAt(c, c.s); c.x = p.x; c.z = p.z; c.h = p.h; }
const near = (p, c) => [-1.2, 1.2].some(k => Math.hypot(c.x + Math.sin(c.h) * k - p.x, c.z - Math.cos(c.h) * k - p.z) < 1.9);

// Does the car `me` stand on c's way through the crossing ahead of it?
function inWay(c, me) { const end = (c.in ? 0 : LEG) + move(c.d, c.e).len + 2; for (let s = c.s; s < end; s++) if (near(poseAt(c, s), me)) return true; return false; }

// Cars on their way into a crossing, the player too: { car, d, e, far, v }.
function comers(T, n, me) {
  const list = [];
  for (const c of T.cars) if (!c.in && nextNode(c.n, c.d) === n) list.push({ car: c, d: c.d, e: c.e, far: LEG - c.s - NOSE, v: c.v });
  if (me && me.at.road && me.at.to === n) list.push({ car: me, d: me.at.d, e: me.plan, far: LEG - me.at.s - NOSE, v: me.v });
  return list;
}
function mayEnter(T, c, n, far, me) {
  if (n.kind === 'valot' && lightOf(n, c.d, T.t) !== 'vihrea') return false;
  if (n.stop && n.kind === 'karki' && c.d % 2 !== n.main && c.wait < 1) return false;
  for (const o of T.cars) {
    if (o === c) continue;
    if (o.go && nextNode(o.n, o.d) === n && touches(c.d, c.e, o.d, o.e)) return false;
    if (!o.in && o.n === n && o.d === c.e && o.s < 9 && o.v < 3) return false;       // no room on the other side
  }
  // The player's car in the crossing keeps the others out, but while it stands and waits, those it must let go drive past.
  if (me && me.at.node === n && !me.at.off && (Math.abs(me.v) > 0.5 || !mustYield(n, me.came, (me.came + 3) % 4, c.d, c.e) || inWay(c, me))) return false;
  // The player's car close by goes first unless the rules say the opposite: nobody cuts in.
  const mine = me && comers(T, n, me).find(o => o.car === me); if (mine && mine.far < mine.v * 2.5 && touches(c.d, c.e, mine.d, mine.e) && !mustYield(n, mine.d, mine.e, c.d, c.e) && !(n.kind === 'valot' && lightOf(n, mine.d, T.t) !== 'vihrea')) return false;
  // Everyone may be waiting for everyone: after a while a car goes before those that stand.
  return !comers(T, n, me).some(o => o.car !== c && mustYield(n, c.d, c.e, o.d, o.e) && touches(c.d, c.e, o.d, o.e) && (o.far < o.v * 3 || o.far < 5 && c.wait < 5 + c.pace * 3) && !(n.kind === 'valot' && lightOf(n, o.d, T.t) === 'puna'));
}
// True once, when the light a car c is coming to turns yellow: then it decides whether it can still stop.
function amber(T, c, n, d) { const was = c.amber; c.amber = n.kind === 'valot' && lightOf(n, d, T.t) === 'kelta'; return c.amber && !was; }
// Must someone heading d on the road stop for this walker?
function walkerAhead(p, road, d) {
  if (p.road !== road || p.state === 'poissa' || p.state === 'tulee' || p.state === 'menee') return false;
  if (p.state === 'odottaa') return true;
  const right = d === 1 || d === 2 ? -1 : 1, u = p.u * right, way = p.side * right;   // u: metres to the driver's right
  return way > 0 ? u < HALF : u > -0.5;
}

function stepTraffic(T, me, dt) {
  T.t += dt;
  const all = [...T.cars, me];
  for (const c of T.cars) {
    const road = c.n.arms[c.d], to = nextNode(c.n, c.d), turn = turnOf(c.d, c.e), slow = turn ? (turn === 1 ? 4.5 : 6) : 99;
    let want = (c.in ? to.arms[c.e] : road).limit / 3.6 * c.pace, gap = 99;
    if (c.in) want = Math.min(want, slow);
    else {
      const far = LEG - c.s - NOSE - 0.8, need = c.v * c.v / 5;
      if (amber(T, c, to, c.d) && far > c.v * c.v / 7) c.go = false;
      if (!c.go && far < need + 5) c.go = mayEnter(T, c, to, far, me);
      if (!c.go) gap = Math.max(0, far); else want = Math.min(want, Math.sqrt(slow * slow + 5 * Math.max(0, far)));
      c.wait = !c.go && c.v < 0.4 && far < 3 ? c.wait + dt : 0;
      const zebra = ZEBRA - 2 - c.s - NOSE;
      if (zebra > -1 && T.people.some(p => walkerAhead(p, road, c.d))) gap = Math.min(gap, Math.max(0, zebra));
    }
    for (let k = 3; k < 6 + c.v * c.v / 5 + c.v; k += 1.5) { const p = poseAt(c, c.s + k); if (all.some(o => o !== c && near(p, o))) { gap = Math.min(gap, Math.max(0, k - NOSE - 1.5)); break; } }
    const v = Math.min(want, Math.sqrt(5 * Math.max(0, gap - 0.5)));
    c.brake = v < c.v - 0.3 || v < 0.3; c.v += clamp(v - c.v, -8 * dt, 2.4 * dt); c.s += c.v * dt;
    if (!c.in && c.s >= LEG) { c.in = true; c.s -= LEG; }
    if (c.in && c.s >= move(c.d, c.e).len) { c.s -= move(c.d, c.e).len; c.n = to; c.d = c.e; c.in = c.go = false; choose(T, c); }
    place(c);
  }
  for (const p of T.people) stepWalker(T, p, me, dt);
}

// A walker comes along the pavement, waits at the kerb, crosses when the cars let, and walks on.
// u is metres across from the street's middle, along metres from the crossing.
const KERB = HALF + 0.7, PACE = 1.5;
function carsNear(T, p, me) {
  const list = [];
  for (const c of T.cars) if (!c.in && c.n.arms[c.d] === p.road) list.push({ d: c.d, far: ZEBRA - 1.5 - c.s - NOSE, v: c.v });
  if (me.at.road === p.road) list.push({ d: me.at.d, far: ZEBRA - 1.5 - me.at.s - NOSE, v: me.v });
  return list;
}
function stepWalker(T, p, me, dt) {
  p.t -= dt; p.moving = false;
  if (p.hurt) {   // leaps to the nearer kerb, sits a while and walks off unharmed
    p.hurt = Math.max(0, p.hurt - dt); p.u += clamp((Math.sign(p.u) || 1) * KERB - p.u, -9 * dt, 9 * dt); p.along = Math.max(p.along, 0);
    if (!p.hurt) p.state = 'menee';
    return;
  }
  if (p.state === 'poissa') { if (p.t <= 0) Object.assign(p, { state: 'tulee', side: T.roll() < 0.5 ? 1 : -1, way: T.roll() < 0.5 ? 1 : -1, along: 14, look: Math.floor(T.roll() * 1e6) }), p.u = -p.side * KERB; }
  else if (p.state === 'tulee') { p.moving = true; p.along -= PACE * dt; if (p.along <= 0) { p.along = 0; p.state = 'odottaa'; p.t = 0; } }
  else if (p.state === 'odottaa') { if (p.t < -0.7 && !carsNear(T, p, me).some(c => c.v > 0.8 && c.far > -5 && c.far < c.v * c.v / 7 + 2)) p.state = 'ylittaa'; }
  else if (p.state === 'ylittaa') {
    // Stops short of a lane where a car is not going to stop.
    const danger = carsNear(T, p, me).some(c => { const lane = (c.d === 1 || c.d === 2 ? -1 : 1) * LANE, left = (lane - p.side * LANE - p.u) * p.side; return left > -0.3 && left < 0.8 && c.v > 2 && c.far > -5 && c.far < c.v * 0.9 + 1; });
    if (!danger) { p.moving = true; p.u += p.side * PACE * dt; }
    if (p.u * p.side >= KERB) { p.state = 'menee'; p.way = -p.way; }
  } else if (p.state === 'menee') { p.moving = true; p.along += PACE * dt; if (p.along > 14) { p.state = 'poissa'; p.t = 3 + T.roll() * 8; } }
}
// A walker's place and heading in the town.
function walkerPose(p) {
  const r = p.road, ew = r.d === 1, mid = BLOCK / 2 + p.along * p.way, along = p.state === 'tulee' ? -p.way : p.way;
  const h = p.state === 'tulee' || p.state === 'menee' ? (ew ? (along > 0 ? 1 : 3) : along > 0 ? 2 : 0) : ew ? (p.side > 0 ? 0 : 2) : p.side > 0 ? 1 : 3;
  return ew ? { x: r.a.x + mid, z: r.a.z - p.u, h: h * Math.PI / 2 } : { x: r.a.x + p.u, z: r.a.z + mid, h: h * Math.PI / 2 };
}
