'use strict';
// Koiran ulkoilutus v1 (#886): the walk itself, in plain numbers (metres and seconds). No drawing,
// no screen: ai.js plays the computer's figures, ui.js and net.js run it, draw3d.js draws it.
//
// The park is a strip: x to the right (-HALF..HALF), y from the gate (0) to the front door (len).
// Everything still (path, posts, smells, squirrels' trees) comes from the level and a seed, so each
// phone in a room builds the same park.
//
// A leash is a string from the walker's hand to the dog. It bends round posts (lamp posts, trunks):
// `wraps` lists them from the hand to the dog. Two dogs circling each other twist their leashes.
//
// There is no clock. What ends a walk early is the dogs getting hurt: by a car, a bicycle, a hedgehog
// or chocolate they eat. Cars, bicycles and hedgehogs stand where the walk's time (w.t) puts them,
// so every phone sees them in the same place without a message.

const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function rng(seed) {
  let s = (seed >>> 0) || 1;
  return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const wrapPi = a => { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a; };

const HALF = 11, PATH_W = 1.7;
const LEASH = 5, LEASH_SHORT = 1.5, LEASH_DROPPED = 9;
const WALK = 2.7, WALK_HOLD = 1.8, GRASS = 0.8,   // the walker is slower off the path
   RUN = 4.3, DASH = 7.6;
const DASH_WARN = 0.3, DASH_T = 0.8, DASH_REST = 3.5;   // the warning, the dash, and the wait before the next
const STRAIN_FALL = 0.26, DOWN_T = 1.8;                  // s of hard pulling that fells the walker, s on the ground
const SNIFF_T = 1.3, SNIFF_R = 0.9, GREET_T = 0.8, POOP_EVERY = 3, POOP_T = 1.5;
const FREE_T = 0.9;                                     // s of holding that frees a leash
const COUNT_T = 3;
const P_SNIFF = 1, P_SQUIRREL = 2, P_GREET = 2, P_HOME = 5, P_BAG = 1, P_FALL = 1, P_LEFT = 1, P_HEART = 2, P_NAUGHTY = 3;
const HEARTS = 3, HURT_T = 3;                           // hearts of a walk; s all the dogs are left alone after a hurt
const ROAD = 2.6, LANE = 1, CAR_V = 7, CAR_L = 1.9;   // half a road, a lane's middle, m/s, half a car
const BIKE_V = 3.4, BIKE_X = -0.8, BIKE_R = 0.7;        // a bicycle comes towards the walker on the left side of the path
const REST_T = 8;                                       // s without a step, and the walk is at rest: time alone hurts nobody
const HOG_R = 0.75, CHOC_R = 0.65, EAT_T = 1.3;

// `cpu` of a figure: 0 a phone moves it, 1 the computer, 2 the computer for a phone that is away.
// dogs: the computer's dogs alone. joy: the dogs' points that earn the second star.
// wild: about how many seconds a computer's dog goes between bolting for no reason at all.
// roads: where on the walk (0-1); lanes and gap: cars' lanes and the seconds between two cars.
const LEVELS = [
  { name: 'Lähipuisto', note: 'yksi koira, yksi tie', len: 80, dogs: 1, squirrels: 2, passers: 0, joy: 14, wild: 16, roads: [0.55], lanes: 1, gap: 6, bikes: 0, hogs: 2, choc: 2 },
  { name: 'Oravametsä', note: 'oravia, pyöriä ja kaksi tietä', len: 100, dogs: 1, squirrels: 5, passers: 1, joy: 17, wild: 14, roads: [0.3, 0.7], lanes: 2, gap: 6, bikes: 2, hogs: 3, choc: 2 },
  { name: 'Koirapuisto', note: 'kaksi koiraa', len: 115, dogs: 2, squirrels: 4, passers: 3, joy: 32, wild: 18, roads: [0.33, 0.7], lanes: 2, gap: 7, bikes: 1, hogs: 2, choc: 3 },
  { name: 'Koko lauma', note: 'kolme koiraa', len: 130, dogs: 3, squirrels: 5, passers: 3, joy: 38, wild: 22, roads: [0.3, 0.68], lanes: 2, gap: 6.5, bikes: 1, hogs: 3, choc: 4 },
];
const DOG_NAMES = ['Rekku', 'Musti', 'Turre', 'Peni', 'Halli'];

function pathX(w, y) { return Math.sin(y * 0.055 + w.bend) * 3.6 + Math.sin(y * 0.021 + w.bend * 2) * 1.8; }

function newWalk(level, seed, people) {
  const L = LEVELS[level - 1], r = rng(seed);
  const more = Math.max(0, people.filter(p => p.role === 'dog').length - L.dogs);   // friends beyond the walk's own dogs
  const w = { level, seed, len: L.len, hearts: HEARTS + more, t: 0, cd: COUNT_T, ph: 'count', home: false, bend: r() * TAU, posts: [], smells: [], squirrels: [], passers: [], poops: [], poopN: 0, dogs: [], walker: null, twist: {}, roads: [], bikes: [], hogs: [], choc: [] };
  w.max = w.hearts;
  // Both lanes' cars pass the path at about the same time, so every road leaves time for a slow crossing.
  w.roads = L.roads.map(f => ({ y: w.len * f, cars: Array.from({ length: L.lanes }, (_, i) => ({ dir: i ? -1 : 1, gap: L.gap, ph: (i ? -1 : 1) * pathX(w, w.len * f) / CAR_V + r() * 0.6 + L.gap })) }));
  const offRoad = (y, m) => w.roads.every(q => Math.abs(q.y - y) > ROAD + m);
  for (let k = 0; k < L.bikes; k++) w.bikes.push({ ph: (w.len + 30) * (k + 0.5) / L.bikes });
  const offBike = (x, y) => !w.bikes.length || y < w.len - 14 || Math.abs(x - bikeX(w, y)) > 1.2;
  // Lamp posts on alternate sides of the path, then trees that keep off it and off each other.
  for (let y = 9, k = 0; y < w.len - 5; y += 13, k++) if (offRoad(y, 0.4)) w.posts.push({ x: pathX(w, y) + (k % 2 ? 1 : -1) * (PATH_W + 0.6), y, r: 0.14, lamp: true });
  for (let k = 0; k < 900 && w.posts.length < w.len * 0.42; k++) {
    const p = { x: (r() * 2 - 1) * (HALF - 0.5), y: 3 + r() * (w.len - 9), r: 0.3, lamp: false, kind: r() < 0.5 ? 0 : 1, s: 0.85 + r() * 0.5 };
    if (Math.abs(p.x - pathX(w, p.y)) < 3.1 || !offRoad(p.y, 0.9) || !offBike(p.x, p.y) || w.posts.some(q => Math.hypot(p.x - q.x, p.y - q.y) < 3)) continue;
    w.posts.push(p);
  }
  const trees = w.posts.filter(p => !p.lamp);
  for (let y = 5; y < w.len - 4; y += 3.4) {
    for (let k = 0; k < 30; k++) {
      const s = { x: pathX(w, y) + (r() < 0.5 ? -1 : 1) * (1.2 + r() * 4.8), y: y + r() * 2, done: false };
      if (Math.abs(s.x) > HALF - 0.8 || !offRoad(s.y, 0.5) || w.posts.some(q => Math.hypot(s.x - q.x, s.y - q.y) < q.r + 0.55)) continue;
      w.smells.push(s); break;
    }
  }
  // A squirrel sits near its own tree, evenly along the walk, and runs up it when a dog comes.
  for (let k = 0; k < L.squirrels; k++) {
    const y = w.len * (k + 0.8) / (L.squirrels + 0.6);
    const near = trees.filter(t => Math.abs(t.x - pathX(w, t.y)) < 6.5 && !w.squirrels.some(s => s.tree === t)).sort((a, b) => Math.abs(a.y - y) - Math.abs(b.y - y))[0];
    if (!near) continue;
    const a = Math.atan2(0, pathX(w, near.y) - near.x) + (r() - 0.5);
    w.squirrels.push({ tree: near, x: near.x + Math.cos(a) * 1.7, y: near.y + Math.sin(a) * 1.7, up: 0, by: -1 });
  }
  // Hedgehogs beside the path and chocolate on or by it, each in its own stretch of the walk.
  const n = L.hogs + L.choc;
  for (let k = 0; k < n; k++) for (let t = 0; t < 60; t++) {
    const hog = k % 2 === 1 && w.hogs.length < L.hogs || w.choc.length >= L.choc, y = 12 + (w.len - 22) * (k + r()) / n;
    const x = pathX(w, y) + (r() < 0.5 ? -1 : 1) * (hog ? 1.8 + r() * 1.6 : 0.6 + r() * 1.8);
    if (!offRoad(y, 1.6) || w.posts.some(q => Math.hypot(x - q.x, y - q.y) < q.r + (hog ? 1.5 : 0.7))) continue;
    if (hog) w.hogs.push({ x, y, ph: r() * TAU, done: 0 }); else w.choc.push({ x, y, done: 0 });
    break;
  }
  for (let k = 0; k < L.passers; k++) w.passers.push({ y: w.len * (0.45 + 0.75 * k / Math.max(1, L.passers)) + 8, met: [], coat: k });
  const wk = people.find(p => p.role === 'walker');
  w.walker = { id: wk.id, name: wk.name, cpu: wk.cpu || 0, x: pathX(w, 1.5), y: 1.5, vx: 0, vy: 0, face: 0, ix: 0, iy: 0, hold: false, still: 0, down: 0, strain: 0, pull: 0, falls: 0, bags: 0, freeT: 0, freed: 0 };
  people.filter(p => p.role === 'dog').forEach((p, i, all) => {
    const x = w.walker.x + (i - (all.length - 1) / 2) * 1.1;
    w.dogs.push({ i, id: p.id, name: p.name, cpu: p.cpu || 0, x, y: 3 - Math.abs(i - (all.length - 1) / 2) * 0.3, vx: 0, vy: 0, face: 0, ix: 0, iy: 0, dash: 0, rest: 0, want: false, hurt: 0, eat: 0, bad: 0, sniff: 0, greet: 0, belly: 0, squat: 0, pts: 0, evN: 0, ev: '', leash: LEASH, wraps: [], taut: 0 });
  });
  for (const a of w.dogs) for (const b of w.dogs) if (a.i < b.i) w.twist[a.i + '-' + b.i] = { ang: 0, last: Math.atan2(b.y - a.y, b.x - a.x), n: 0 };
  return w;
}

// ---- The dangers ----
// Cars drive the road's whole width and far past both sides of the park, one every `gap` seconds.
function carX(w, c) { const span = CAR_V * c.gap, a = (CAR_V * (w.t + c.ph)) % span - span / 2; return c.dir * a; }
const carY = (q, c) => q.y + c.dir * -LANE;
// Seconds until a car is at x (a car that is there now, or just leaving: 0).
function carIn(w, c, x) {
  const span = CAR_V * c.gap, m = CAR_L + 0.4;
  const a = (((x - carX(w, c)) * c.dir + m) % span + span) % span;   // how far it still has to come, plus m
  return a < 2 * m ? 0 : (a - 2 * m) / CAR_V;
}
// Bicycles join from the right just before the door and ride the path down to the gate, over and over.
function bikeX(w, y) { return pathX(w, y) + BIKE_X + Math.max(0, y - (w.len - 14)) ** 2 * 0.16; }
function bikeY(w, b) { const span = w.len + 30; return w.len - 2 - (BIKE_V * w.t + b.ph) % span; }
const resting = w => w.walker.still >= REST_T;
// How far the riders go round the walker, 0-1: all the way when every leash is short, or at rest.
function room(w) {
  const long = Math.max(...w.dogs.map(d => d.leash));
  return Math.max(clamp((LEASH_SHORT + 1.8 - long) / 1.5, 0, 1), clamp(w.walker.still - REST_T + 1, 0, 1));
}
function bikeAt(w, b) {
  const y = bikeY(w, b), x = bikeX(w, y), k = w.walker, near = clamp((6 - Math.abs(y - k.y)) / 3.5, 0, 1);
  return { x: x + Math.min(0, k.x - 2.6 - x) * near * room(w), y };
}
const hogAt = (w, h) => h.done ? h : { x: h.x + Math.sin(w.t * 0.45 + h.ph) * 0.7, y: h.y + Math.cos(w.t * 0.3 + h.ph) * 0.4 };
// The danger a dog is about to get into, as { what, x, y, n: metres }; null when all is well. The mark on
// the screen, the red button and the computer's walker go by it.
function threat(w, d) {
  if (spared(w)) return null;
  let best = null;
  const see = (what, x, y, n) => { if (!best || n < best.n) best = { what, x, y, n }; };
  for (const q of w.roads) if (Math.abs(q.y - d.y) < ROAD + 1.2) for (const c of q.cars) if (carIn(w, c, d.x) < 2) see('auto', carX(w, c), carY(q, c), Math.abs(carY(q, c) - d.y));
  if (room(w) < 1) for (const b of w.bikes) { const p = bikeAt(w, b); if (p.y > d.y - 0.5 && p.y < d.y + 9 && Math.abs(d.x - bikeX(w, d.y)) < 1.6) see('pyora', p.x, p.y, (p.y - d.y) / 3); }
  for (const h of w.hogs) if (!h.done) { const p = hogAt(w, h), n = Math.hypot(p.x - d.x, p.y - d.y); if (n < 3.4) see('siili', p.x, p.y, n); }
  for (const h of w.choc) if (!h.done) { const n = Math.hypot(h.x - d.x, h.y - d.y); if (n < 3.4) see('suklaa', h.x, h.y, n); }
  return best;
}
// One accident at a time: no bicycle takes three hearts from three dogs.
const spared = w => w.dogs.some(d => d.hurt > 0);
const mishap = d => d.hurt > HURT_T - 0.6;   // just hurt: runs to the walker, whoever steers it
function hurt(w, d, what) {
  if (spared(w) || w.hearts <= 0) return;
  w.hearts--; d.hurt = HURT_T; d.dash = d.sniff = d.eat = 0;
  if (what === 'siili' || what === 'suklaa') d.bad++;
  gain(d, 0, what);
}
function fall(k) { if (k.down > 0) return; k.strain = 0; k.down = DOWN_T; k.falls++; k.pull = 0; }
function dangers(w, dt) {
  const k = w.walker;
  for (const d of w.dogs) d.hurt = Math.max(0, d.hurt - dt);
  for (const q of w.roads) for (const c of q.cars) {
    const x = carX(w, c), y = carY(q, c), hit = (o, r) => Math.abs(o.x - x) < CAR_L + r && Math.abs(o.y - y) < 0.85 + r;
    for (const d of w.dogs) if (hit(d, 0.15)) hurt(w, d, 'auto');
    if (hit(k, 0.1)) fall(k);
  }
  for (const b of w.bikes) {
    const p = bikeAt(w, b);
    if (!resting(w)) for (const d of w.dogs) if (Math.hypot(d.x - p.x, d.y - p.y) < BIKE_R) hurt(w, d, 'pyora');
    if (Math.hypot(k.x - p.x, k.y - p.y) < BIKE_R) fall(k);
  }
  for (const h of w.hogs) if (!h.done) {
    const p = hogAt(w, h), d = !spared(w) && w.dogs.find(d => Math.hypot(d.x - p.x, d.y - p.y) < HOG_R);
    if (d) { Object.assign(h, p); h.done = 1; hurt(w, d, 'siili'); }   // curled up from then on
  }
  // Chocolate takes a moment to eat; the walker picks it up by walking over it.
  for (const d of w.dogs) {
    const h = !spared(w) && !dashing(d) && w.choc.find(h => !h.done && Math.hypot(d.x - h.x, d.y - h.y) < CHOC_R);
    if (!h) { d.eat = Math.max(0, d.eat - dt * 2); continue; }
    d.sniff = 0; d.eat += dt / EAT_T;
    if (d.eat >= 1) { h.done = 1; hurt(w, d, 'suklaa'); }
  }
  if (k.down <= 0) for (const h of w.choc) if (!h.done && Math.hypot(k.x - h.x, k.y - h.y) < 0.75) h.done = 2;
}

// ---- Moving ----
function slide(o, r, posts, len) {
  for (const p of posts) {
    const dx = o.x - p.x, dy = o.y - p.y, d = Math.hypot(dx, dy), m = r + p.r;
    if (d < m) { const k = d > 1e-6 ? m / d : 0; if (k) { o.x = p.x + dx * k; o.y = p.y + dy * k; } else o.x += m; }
  }
  o.x = clamp(o.x, -HALF, HALF); o.y = clamp(o.y, 0.3, len + 2.5);
}
function steer(o, max, acc, dt) {
  const n = Math.max(1, Math.hypot(o.ix, o.iy)), tx = o.ix / n * max, ty = o.iy / n * max;
  const dx = tx - o.vx, dy = ty - o.vy, d = Math.hypot(dx, dy), k = d > acc * dt ? acc * dt / d : 1;
  o.vx += dx * k; o.vy += dy * k;
  o.x += o.vx * dt; o.y += o.vy * dt;
  if (Math.hypot(o.vx, o.vy) > 0.3) o.face += wrapPi(Math.atan2(o.vx, o.vy) - o.face) * Math.min(1, dt * 12);
}
const dashing = d => d.dash > 0 && d.dash <= DASH_T;
// Shared with a guest's own figure (net.js), so it moves there as it will on the host.
function moveWalker(w, o, dt) {
  if (o.down > 0) {
    // Nobody is left lying on a road: the fallen walker slides to its nearer edge.
    const q = w.roads.find(q => Math.abs(q.y - o.y) < ROAD + 0.4);
    if (q) o.y += (o.y > q.y ? 3 : -3) * dt;
    o.vx = o.vy = 0; return;
  }
  steer(o, (o.hold ? WALK_HOLD : WALK) * (Math.abs(o.x - pathX(w, o.y)) > PATH_W ? GRASS : 1), 14, dt);
  slide(o, 0.3, w.posts, w.len);
}
function dashClock(d, dt) {
  d.rest = Math.max(0, d.rest - dt);
  if (d.want && d.rest <= 0 && d.dash <= 0 && d.squat <= 0) { d.dash = DASH_T + DASH_WARN; d.rest = DASH_REST; }
  d.want = false;
  d.dash = Math.max(0, d.dash - dt);
}
function moveDog(w, d, dt) {
  if (d.squat > 0) { d.vx = d.vy = 0; return; }
  if (mishap(d)) {
    const keep = [d.ix, d.iy], k = w.walker, n = Math.hypot(k.x - d.x, k.y - d.y) || 1;
    d.ix = (k.x - d.x) / n; d.iy = (k.y - d.y) / n;
    steer(d, n > 1 ? RUN : 0, 40, dt);
    [d.ix, d.iy] = keep;
  } else if (dashing(d)) {
    // A dash goes where the stick points, or where the dog looks.
    const n = Math.hypot(d.ix, d.iy), a = n > 0.2 ? Math.atan2(d.ix, d.iy) : d.face;
    const keep = [d.ix, d.iy];
    d.ix = Math.sin(a); d.iy = Math.cos(a);
    steer(d, DASH, 60, dt);
    [d.ix, d.iy] = keep;
  } else steer(d, RUN, 26, dt);
  slide(d, 0.28, w.posts, w.len);
}

// ---- The leash ----
const cross = (ax, ay, bx, by) => ax * by - ay * bx;
const turnAt = (a, p, b) => wrapPi(Math.atan2(b.y - p.y, b.x - p.x) - Math.atan2(p.y - a.y, p.x - a.x));
// One end of the string moved from `from` to where `end` is now, the other end `fix` stood still.
// A post swept over by the segment takes hold of the string; `front` is the hand's end.
function sweep(w, d, fix, end, from, front) {
  const list = d.wraps;
  for (const p of w.posts) {
    if (Math.abs(p.y - end.y) > 12 || p === fix || list.some(q => q.p === p)) continue;
    const ax = p.x - fix.x, ay = p.y - fix.y;
    const c0 = cross(from.x - fix.x, from.y - fix.y, ax, ay), c1 = cross(end.x - fix.x, end.y - fix.y, ax, ay);
    if (c0 === 0 || c0 * c1 > 0) continue;
    const L2 = (end.x - fix.x) ** 2 + (end.y - fix.y) ** 2, t = (ax * (end.x - fix.x) + ay * (end.y - fix.y)) / (L2 || 1);
    if (t <= 0.02 || t >= 1) continue;
    // `side` is the way the string turns at the post, read from the hand to the dog.
    const turn = front ? turnAt(end, p, fix) : turnAt(fix, p, end);
    const wrap = { p, side: Math.sign(turn) || 1, bend: turn, last: turn };
    if (front) list.unshift(wrap); else list.push(wrap);
    return;
  }
}
const ends = (w, d, k) => [k > 0 ? d.wraps[k - 1].p : w.walker, k < d.wraps.length - 1 ? d.wraps[k + 1].p : d];
// A post lets go when the string has turned back straight there. The turn is counted through whole
// rounds, so a dog that ran twice round a tree has to come back twice.
function unwind(w, d) {
  for (let k = d.wraps.length - 1; k >= 0; k--) {
    const q = d.wraps[k], [a, b] = ends(w, d, k), now = turnAt(a, q.p, b);
    q.bend += wrapPi(now - q.last); q.last = now;
    if (q.bend * q.side <= 0) { d.wraps.splice(k, 1); relast(w, d); }
  }
}
function relast(w, d) { d.wraps.forEach((q, k) => { const [a, b] = ends(w, d, k); q.last = turnAt(a, q.p, b); }); }
function leashPath(w, d) {
  let n = 0, a = w.walker;
  for (const q of d.wraps) { n += Math.hypot(q.p.x - a.x, q.p.y - a.y) + Math.max(0, Math.abs(q.bend) - 0.5) * q.p.r; a = q.p; }
  return n + Math.hypot(d.x - a.x, d.y - a.y);
}
function twists(w, i) { let n = 0; for (const k in w.twist) { const [a, b] = k.split('-'); if (+a === i || +b === i) n += w.twist[k].n; } return Math.min(3, n); }

// `only`: a guest's own figure (net.js); it alone is moved, by the same rules.
function leashes(w, dt, only) {
  const k = w.walker;
  let px = 0, py = 0;
  for (const d of w.dogs) {
    if (only && only !== k && only !== d) continue;
    // Reeled in while the walker holds, out again when not; dropped slack while the walker is down.
    const want = k.down > 0 ? LEASH_DROPPED : k.hold ? LEASH_SHORT : LEASH;
    d.leash += clamp(want - d.leash, -3.2 * dt, 6 * dt);
    const max = Math.max(LEASH_SHORT, d.leash - twists(w, d.i) * 0.8), over = leashPath(w, d) - max;
    d.taut = Math.max(0, d.taut - dt * 4);
    if (over <= 0) continue;
    d.taut = 1;
    const last = d.wraps.length ? d.wraps[d.wraps.length - 1].p : k, first = d.wraps.length ? d.wraps[0].p : d;
    const dx = last.x - d.x, dy = last.y - d.y, dl = Math.hypot(dx, dy) || 1;
    // A dog that wants away pulls the walker along; one that only trails behind is brought along.
    const away = -(d.ix * dx + d.iy * dy) / dl;
    const share = k.hold || k.down > 0 ? 0 : dashing(d) ? 0.62 : away > 0.3 ? 0.3 : 0;
    const back = Math.min(over * (1 - share), Math.max(0, dl - 0.35), 8 * dt);   // no faster than it can be dragged
    if (only !== k) { d.x += dx / dl * back; d.y += dy / dl * back; }
    const fx = first.x - k.x, fy = first.y - k.y, fl = Math.hypot(fx, fy) || 1;
    px += fx / fl * over * share; py += fy / fl * over * share;
    // Its run dies at the end of the string.
    const vout = -(d.vx * dx + d.vy * dy) / dl;
    if (vout > 0 && !dashing(d)) { d.vx += dx / dl * vout * 0.5; d.vy += dy / dl * vout * 0.5; }
  }
  // All the dogs' pulling together, at most a run.
  const p = Math.hypot(px, py), top = 4.6 * dt, s = p > top ? top / p : 1;
  if (only && only !== k) return;
  k.x += px * s; k.y += py * s;
  k.pull += ((dt > 0 ? p * s / dt : 0) - k.pull) * Math.min(1, dt * 14);
}

// ---- One step ----
function gain(d, n, what) { d.pts += n; d.ev = what; d.evN++; }
function step(w, dt) {
  // Bounded steps, so a slow frame plays the same as several quick ones.
  while (dt > 1e-9 && w.ph !== 'over') { const h = Math.min(dt, 1 / 60); tick(w, h); dt -= h; }
}
function tick(w, dt) {
  const k = w.walker;
  if (w.ph === 'count') { w.cd -= dt; if (w.cd <= 0) { w.cd = 0; w.ph = 'play'; } return; }
  w.t += dt;
  const was = { x: k.x, y: k.y }, dogWas = w.dogs.map(d => ({ x: d.x, y: d.y }));
  k.down = Math.max(0, k.down - dt);
  k.still = Math.hypot(k.ix, k.iy) > 0.1 ? Math.max(0, Math.min(k.still, REST_T) - REST_T * dt) : k.still + dt;
  moveWalker(w, k, dt);
  for (const d of w.dogs) {
    dashClock(d, dt);
    moveDog(w, d, dt);
  }
  apart(w, dt);
  leashes(w, dt);
  slide(k, 0.3, w.posts, w.len);
  w.dogs.forEach((d, i) => {
    slide(d, 0.28, w.posts, w.len);
    // The hand's end moves first with the dog still, then the dog's: each sweep has one moving end.
    sweep(w, d, d.wraps.length ? d.wraps[0].p : dogWas[i], k, was, true);
    sweep(w, d, d.wraps.length ? d.wraps[d.wraps.length - 1].p : k, d, dogWas[i], false);
    unwind(w, d);
  });
  for (const id in w.twist) {
    const q = w.twist[id], [a, b] = id.split('-').map(i => w.dogs[i]), now = Math.atan2(b.y - a.y, b.x - a.x);
    q.ang += wrapPi(now - q.last); q.last = now;
    q.n = Math.min(3, Math.floor(Math.abs(q.ang) / TAU + 0.2));
  }
  // Hard pulling with no hold fells the walker.
  if (k.down <= 0 && !k.hold && k.pull > 2.9) {
    k.strain += dt;
    if (k.strain >= STRAIN_FALL) fall(k);
  } else k.strain = Math.max(0, k.strain - dt * 1.5);
  // Holding frees: a leash round a post the walker stands by, and tangles with the dogs close.
  const stuck = w.dogs.filter(d => d.wraps.some(q => Math.hypot(q.p.x - k.x, q.p.y - k.y) < 1.5));
  const knots = w.dogs.every(d => d.leash < LEASH_SHORT + 0.3) && Object.values(w.twist).some(q => q.n > 0);
  if (k.hold && k.down <= 0 && (stuck.length || knots)) {
    k.freeT += dt;
    if (k.freeT >= FREE_T) {
      k.freeT = 0; k.freed++;
      for (const d of stuck) { d.wraps = d.wraps.filter(q => Math.hypot(q.p.x - k.x, q.p.y - k.y) >= 1.5); relast(w, d); }
      if (knots) for (const id in w.twist) { w.twist[id].ang = 0; w.twist[id].n = 0; }
    }
  } else k.freeT = 0;

  dangers(w, dt);
  for (const d of w.dogs) nose(w, d, dt);
  for (const s of w.squirrels) if (s.by >= 0) s.up = Math.min(1, s.up + dt / 0.9);
  for (const p of w.passers) { p.y -= 1.1 * dt; }
  w.poops = w.poops.filter(p => {
    if (k.down > 0 || Math.hypot(p.x - k.x, p.y - k.y) > 0.75) return true;
    k.bags++; return false;
  });
  // The door and the last heart in one step: the door counts.
  if (k.y >= w.len) { w.home = true; w.ph = 'over'; } else if (w.hearts <= 0) w.ph = 'over';
}
// Dogs are soft, but do not stand inside each other: two too close ease apart, sideways if in line.
const DOG_ROOM = 0.75;
function apart(w, dt) {
  for (const a of w.dogs) for (const b of w.dogs) {
    if (a.i >= b.i || dashing(a) || dashing(b)) continue;
    const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
    if (d >= DOG_ROOM) continue;
    const m = Math.min((DOG_ROOM - d) / 2, 2.5 * dt), nx = d > 0.02 ? dx / d : 1, ny = d > 0.02 ? dy / d : 0;
    if (a.squat <= 0) { a.x -= nx * m; a.y -= ny * m; }
    if (b.squat <= 0) { b.x += nx * m; b.y += ny * m; }
  }
}
const passerDog = (w, p) => ({ x: pathX(w, p.y) + 1.4, y: p.y - 0.9 });
function nose(w, d, dt) {
  if (d.squat > 0) {
    d.squat -= dt;
    if (d.squat <= 0) { d.squat = 0; w.poops.push({ x: d.x - Math.sin(d.face) * 0.5, y: d.y - Math.cos(d.face) * 0.5, n: ++w.poopN }); }
    return;
  }
  for (const s of w.squirrels) if (s.by < 0 && Math.hypot(s.x - d.x, s.y - d.y) < 1.9) { s.by = d.i; gain(d, P_SQUIRREL, 'orava'); }
  let greet = false;
  for (const p of w.passers) {
    const q = passerDog(w, p);
    if (p.met.includes(d.i) || Math.hypot(q.x - d.x, q.y - d.y) > 1.5) continue;
    greet = true; d.greet += dt;
    if (d.greet >= GREET_T) { d.greet = 0; p.met.push(d.i); gain(d, P_GREET, 'kaveri'); }
    break;
  }
  if (!greet) d.greet = 0;
  // The nearest smell in reach; a fast pass gives nothing, and leaving loses what was sniffed.
  let best = null, bd = SNIFF_R;
  if (!dashing(d) && !mishap(d) && d.eat <= 0) for (const s of w.smells) { const n = s.done ? 9 : Math.hypot(s.x - d.x, s.y - d.y); if (n < bd) { bd = n; best = s; } }
  if (!best) { d.sniff = Math.max(0, d.sniff - dt * 2); return; }
  d.sniff += dt / SNIFF_T;
  if (d.sniff >= 1) {
    d.sniff = 0; best.done = true; gain(d, P_SNIFF, 'haju');
    if (++d.belly >= POOP_EVERY) { d.belly = 0; d.squat = POOP_T; d.dash = 0; }
  }
}

// ---- The whole changing state, for the room's guests and for a walk a reload cut ----
// Posts never change, so a wrap names its post by number.
const r2 = n => Math.round(n * 100) / 100;
function packWalk(w) {
  const k = w.walker;
  return {
    lv: w.level, sd: w.seed, ph: w.ph, cd: r2(w.cd), tt: r2(w.t), hm: w.home ? 1 : 0, pn: w.poopN, he: w.hearts, hg: w.hogs.map(h => h.done ? [r2(h.x), r2(h.y)] : 0), ch: w.choc.map(h => h.done),
    who: [k].concat(w.dogs).map(o => [o.id, o.name, o.cpu]),
    k: [k.x, k.y, k.vx, k.vy, k.face, k.down, k.strain, k.pull, k.falls, k.bags, k.freeT, k.freed, k.hold ? 1 : 0, Math.min(k.still, REST_T)].map(r2),
    d: w.dogs.map(d => [d.x, d.y, d.vx, d.vy, d.face, d.dash, d.rest, d.sniff, d.greet, d.belly, d.squat, d.pts, d.evN, d.leash, d.taut, d.hurt, d.eat, d.bad].map(r2).concat([d.ev, d.wraps.map(q => [w.posts.indexOf(q.p), q.side, r2(q.bend)])])),
    sm: w.smells.map(s => s.done ? 1 : 0).join(''), sq: w.squirrels.map(s => [s.by, r2(s.up)]),
    pa: w.passers.map(p => [r2(p.y), p.met]), po: w.poops.map(p => [r2(p.x), r2(p.y), p.n]),
    tw: Object.values(w.twist).map(q => [r2(q.ang), q.n]),
  };
}
const peopleOf = m => m.who.map((a, i) => ({ id: a[0], name: a[1], role: i ? 'dog' : 'walker', cpu: a[2] }));
// `keep`: a figure this phone moves itself, whose place and speed stay (net.js corrects them).
function unpackWalk(w, m, keep) {
  w.ph = m.ph; w.cd = m.cd; w.t = m.tt; w.home = !!m.hm; w.poopN = m.pn; w.hearts = m.he;
  w.hogs.forEach((h, i) => { const a = m.hg[i]; h.done = a ? 1 : 0; if (a) [h.x, h.y] = a; });
  w.choc.forEach((h, i) => { h.done = m.ch[i] || 0; });
  const k = w.walker, a = m.k, place = (o, a) => { if (o !== keep) [o.x, o.y, o.vx, o.vy, o.face] = a; };
  place(k, a);
  [k.down, k.strain, k.pull, k.falls, k.bags, k.freeT, k.freed] = a.slice(5);
  if (k !== keep) k.hold = !!a[12];
  k.still = a[13];
  k.cpu = m.who[0][2];
  w.dogs.forEach((d, i) => {
    const b = m.d[i]; place(d, b);
    if (d !== keep) { d.dash = b[5]; d.rest = b[6]; }
    [d.sniff, d.greet, d.belly, d.squat, d.pts, d.evN, d.leash, d.taut, d.hurt, d.eat, d.bad, d.ev] = b.slice(7);
    d.cpu = m.who[i + 1][2];
    d.wraps = b[19].map(q => ({ p: w.posts[q[0]], side: q[1], bend: q[2], last: 0 }));
    relast(w, d);
  });
  w.smells.forEach((s, i) => { s.done = m.sm[i] === '1'; });
  w.squirrels.forEach((s, i) => { [s.by, s.up] = m.sq[i]; });
  w.passers.forEach((p, i) => { [p.y, p.met] = [m.pa[i][0], m.pa[i][1].slice()]; });
  w.poops = m.po.map(p => ({ x: p[0], y: p[1], n: p[2] }));
  Object.keys(w.twist).forEach((id, i) => { const [x, y] = id.split('-').map(n => w.dogs[n]); Object.assign(w.twist[id], { ang: m.tw[i][0], n: m.tw[i][1], last: Math.atan2(y.y - x.y, y.x - x.x) }); });
}

// ---- The result ----
function walkerPoints(w) { return Math.max(0, (w.home ? P_HOME + w.hearts * P_HEART : 0) + w.walker.bags * P_BAG - w.walker.falls * P_FALL - w.poops.length * P_LEFT); }
const dogPoints = d => d.pts + d.bad * P_NAUGHTY;   // with friends mischief pays; alone it is no joy
const joyOf = w => w.dogs.reduce((n, d) => n + d.pts, 0);
function soloResult(w) {
  const joy = joyOf(w), left = w.poops.length, falls = w.walker.falls, L = LEVELS[w.level - 1], lost = w.max - w.hearts;
  const s = [w.home && !lost, w.home && joy >= L.joy, w.home && !left && !falls];
  const score = w.home ? Math.max(0, w.hearts * 50 + joy * 10 + w.walker.bags * 10 - left * 10 - falls * 10) : 0;
  return { home: w.home, lost, joy, want: L.joy, left, falls, bags: w.walker.bags, star: s, stars: s.filter(Boolean).length, score };
}
