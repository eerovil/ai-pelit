'use strict';
// The rules of Lumisota: plain numbers and functions, no drawing, so a test can play a whole war in Node.
// The field is 30 × 50 steps. Side 0 (the player) has its fort at the bottom, side 1 at the top,
// and everything on the field is the same seen from either fort.
const FIELD = { w: 30, h: 50 };
const DINNER = 540, WARN = 480;          // seconds: Mum calls everyone in, and the warning before it
const CAP = { start: 10, hut: 8, most: 36, collectors: 12 }   // troops, more for each cocoa hut; collectors have a limit of their own
const QUEUE = 5;
const START = { snow: 100, collectors: 4 }, DRIFT = 0.5, REGROW = 0.4;   // snow a second that falls into the yard, and onto each pile
const LOAD = 8, LOADING = 2.5;           // one snowball rolled home, and the time it takes to roll
const SIGHT = 7.5, VIEW = { kid: 8, house: 9 };   // how far one fights, and how far one sees through the snowfall
const YARD = 7, GAP = 1, AWAY = 10;      // how far from one's own houses one may build, the way left between two, the distance to the neighbour's

const KIDS = {
  keraaja:    { hp: 30, speed: 2.6, cost: 30, time: 6, from: 'linna' },
  heittaja:   { hp: 50, speed: 2.5, cost: 40, time: 7, from: 'paja', dmg: 7, every: 1.1, reach: 5.5, beats: 'pulkkailija', bonus: 2.2, wall: 0.6 },
  kilpi:      { hp: 105, speed: 2.1, cost: 45, time: 8, from: 'paja', dmg: 9, every: 1, reach: 0.9, beats: 'heittaja', bonus: 1.3, wall: 1.3, shield: 0.5 },
  pulkkailija:{ hp: 65, speed: 4.6, cost: 50, time: 8, from: 'maki', dmg: 9, every: 0.9, reach: 0.9, beats: 'kilpi', bonus: 2.4, wall: 0.7 },
};
const HOUSES = {
  linna:  { hp: 2400, r: 1.9, dmg: 11, every: 0.55, reach: 6.5 },
  paja:   { hp: 420, r: 1.2, cost: 50, time: 10 },
  maki:   { hp: 420, r: 1.2, cost: 70, time: 12 },
  kaakao: { hp: 360, r: 1.2, cost: 45, time: 10, heals: 3, reach: 5 },
  ukko:   { hp: 400, r: 1.0, cost: 55, time: 10, dmg: 9, every: 1, reach: 6.5 },
};
const TROOPS = ['heittaja', 'kilpi', 'pulkkailija'];
// Places for side 0; side 1 has the same ones turned half a circle.
const FORT = [15, 44.5], RALLY = [15, 38.5];
const PILES = [[5.5, 39, 500], [24.5, 39, 500], [7, 47, 300], [15, 30.5, 500], [3.5, 27.5, 700]];
const TREES = [[15, 25, 1.5], [9, 33, 0.9], [10.4, 32, 0.6], [21.5, 32.6, 1], [27.8, 33.4, 0.7], [1.6, 34, 0.7], [20, 27.2, 0.6], [1.4, 43.6, 0.8], [28.5, 44.6, 0.9], [22.5, 47.6, 0.6]];

const turned = (side, [x, y]) => side ? [FIELD.w - x, FIELD.h - y] : [x, y];
const far = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const within = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

function newWar(seed = 1) {
  const S = { t: 0, seed, id: 1, sides: [], kids: [], houses: [], piles: [], balls: [], events: [], over: null };
  for (const side of [0, 1]) {
    S.sides.push({ snow: START.snow, gathered: START.snow, trained: 0, sent: 0, sees: new Uint8Array(FIELD.w * FIELD.h), known: new Uint8Array(FIELD.w * FIELD.h), houses: [] });
    const [x, y] = turned(side, FORT);
    addHouse(S, side, 'linna', x, y, true);
    for (const p of PILES) { const [px, py] = turned(side, p); S.piles.push({ x: px, y: py, left: p[2], full: p[2], r: p[2] > 600 ? 1.3 : 1 }); }
    for (let i = 0; i < START.collectors; i++) addKid(S, side, 'keraaja', x + (i - 1.5) * 1.1, y + (side ? 2.5 : -2.5));
  }
  lookAround(S);
  return S;
}
function addHouse(S, side, kind, x, y, ready) {
  const k = HOUSES[kind], h = { id: S.id++, side, kind, x, y, r: k.r, hp: ready ? k.hp : k.hp * 0.3, max: k.hp, left: ready ? 0 : k.time, queue: [], wait: 0 };
  S.houses.push(h);
  for (const u of S.kids) pushOut(u, h, u.r);
  return h;
}
function addKid(S, side, kind, x, y) {
  const k = KIDS[kind], u = { id: S.id++, side, kind, x, y, r: 0.38, hp: k.hp, max: k.hp, wait: 0, load: 0, roll: 0, order: null, dir: side ? 1.57 : -1.57, moving: false };
  S.kids.push(u);
  return u;
}
function random(S) { S.seed = (S.seed * 1664525 + 1013904223) >>> 0; return S.seed / 4294967296; }

// ---- What a side may do. Each returns '' when it happened, or why it did not. ----
const ready = (S, side, kind) => S.houses.filter(h => h.side === side && h.kind === kind && !h.left);
const cap = (S, side) => Math.min(CAP.most, CAP.start + CAP.hut * ready(S, side, 'kaakao').length);
const queued = (S, side, kind) => S.houses.reduce((n, h) => n + (h.side === side ? h.queue.filter(q => !kind || q.kind === kind).length : 0), 0);
const count = (S, side, kind) => S.kids.filter(u => u.side === side && u.kind === kind).length + queued(S, side, kind);
const army = (S, side) => TROOPS.reduce((n, k) => n + count(S, side, k), 0);

function whyNotTrain(S, side, kind) {
  const houses = ready(S, side, KIDS[kind].from);
  return !houses.length ? 'talo' : (kind === 'keraaja' ? count(S, side, kind) >= CAP.collectors : army(S, side) >= cap(S, side)) ? 'katto'
    : S.sides[side].snow < KIDS[kind].cost ? 'lumi' : houses.every(h => h.queue.length >= QUEUE) ? 'jono' : '';
}
function train(S, side, kind) {
  const why = S.over ? 'ohi' : whyNotTrain(S, side, kind);
  if (why) return why;
  S.sides[side].snow -= KIDS[kind].cost;
  ready(S, side, KIDS[kind].from).sort((a, b) => a.queue.length - b.queue.length)[0].queue.push({ kind, left: KIDS[kind].time });
  return '';
}
function whyNotHere(S, side, kind, x, y) {
  const r = HOUSES[kind].r;
  if (x < r || y < r || x > FIELD.w - r || y > FIELD.h - r) return 'reuna';
  if (S.houses.some(h => h.side !== side && far(h, { x, y }) < AWAY)) return 'naapuri';
  if (!S.houses.some(h => h.side === side && !h.left && far(h, { x, y }) <= YARD)) return 'kaukana';
  return solids(S).some(o => far(o, { x, y }) < o.r + r + GAP) ? 'tiella' : '';
}
function build(S, side, kind, x, y) {
  const why = S.over ? 'ohi' : whyNotHere(S, side, kind, x, y) || (S.sides[side].snow < HOUSES[kind].cost ? 'lumi' : '');
  if (why) return why;
  S.sides[side].snow -= HOUSES[kind].cost;
  addHouse(S, side, kind, x, y);
  return '';
}

// Sends troops to a place, or at a target. Backwards means running home: nobody stops to fight.
function send(S, side, ids, x, y, target = 0, mayRun = true) {
  const group = S.kids.filter(u => u.side === side && u.kind !== 'keraaja' && ids.includes(u.id));
  const pace = Math.min(...group.map(u => KIDS[u.kind].speed));   // a group goes together, at the pace of its slowest
  group.forEach((u, i) => {
    const a = i * 2.4, d = 0.6 * Math.sqrt(i), spot = free(x + Math.cos(a) * d, y + Math.sin(a) * d, S);
    u.order = { ...spot, target, run: mayRun && !target && (side ? u.y - spot.y : spot.y - u.y) > 1.5, pace, still: 0, best: Infinity };
  });
  return group.length;
}
function free(x, y, S) {
  const p = { x: within(x, 0.5, FIELD.w - 0.5), y: within(y, 0.5, FIELD.h - 0.5) };
  for (const o of solids(S)) pushOut(p, o, 0.45);
  return p;
}

// ---- The fog of war, the same for both sides: what each sees now, has ever seen, and the neighbour's houses it remembers ----
function lookAround(S) {
  S.sides.forEach((me, side) => {
    me.sees.fill(0);
    for (const list of [S.kids, S.houses]) for (const o of list) {
      if (o.side !== side) continue;
      const r = o.queue ? VIEW.house : VIEW.kid;
      for (let y = Math.max(0, Math.floor(o.y - r)); y < Math.min(FIELD.h, o.y + r); y++) for (let x = Math.max(0, Math.floor(o.x - r)); x < Math.min(FIELD.w, o.x + r); x++)
        if ((x + 0.5 - o.x) ** 2 + (y + 0.5 - o.y) ** 2 < r * r) me.sees[x + y * FIELD.w] = me.known[x + y * FIELD.w] = 1;
    }
    // A house out of sight stays as it was last seen, also when it has fallen since.
    me.houses = [...me.houses.filter(h => !sees(S, side, h)), ...S.houses.filter(h => h.side !== side && sees(S, side, h)).map(h => ({ ...h }))];
  });
  S.looked = S.t;
}
const square = o => within(Math.floor(o.x), 0, FIELD.w - 1) + FIELD.w * within(Math.floor(o.y), 0, FIELD.h - 1);
const sees = (S, side, o) => S.sides[side].sees[square(o)] === 1, knows = (S, side, o) => S.sides[side].known[square(o)] === 1;

// ---- One step of the war ----
const trees = TREES.map(([x, y, r]) => ({ x, y, r }));
const solids = S => [...trees, ...S.houses, ...S.piles.filter(p => p.left >= LOAD)];
function pushOut(p, o, r) {
  const d = Math.hypot(p.x - o.x, p.y - o.y), min = o.r + r;
  if (d >= min) return false;
  const nx = d ? (p.x - o.x) / d : 1, ny = d ? (p.y - o.y) / d : 0;
  p.x = o.x + nx * min; p.y = o.y + ny * min;
  return true;
}
// The way round what stands between: steps to the goal from every square of the field, kept until a house or a pile comes or goes.
function steps(goal, blocks) {
  const key = Math.floor(goal.x) + FIELD.w * Math.floor(goal.y), now = blocks.map(o => o.x + ' ' + o.y).join();
  if (steps.blocks !== now || steps.kept.size > 80) { steps.blocks = now; steps.kept = new Map(); }
  if (steps.kept.has(key)) return steps.kept.get(key);
  const n = new Float32Array(FIELD.w * FIELD.h).fill(Infinity), line = [key]; n[key] = 0;
  const shut = (x, y) => far(goal, { x, y }) > (goal.r || 0) + 1 && blocks.some(o => Math.hypot(o.x - x, o.y - y) < o.r + 0.4);
  for (let i = 0; i < line.length; i++) {
    const x = line[i] % FIELD.w, y = Math.floor(line[i] / FIELD.w);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const a = x + dx, b = y + dy, k = a + b * FIELD.w;
      if (a < 0 || b < 0 || a >= FIELD.w || b >= FIELD.h || n[k] < Infinity || shut(a + 0.5, b + 0.5)) continue;
      n[k] = n[line[i]] + 1; line.push(k);
    }
  }
  steps.kept.set(key, n);
  return n;
}
steps.kept = new Map();
function inTheWay(u, goal, blocks) {   // does anything but the goal itself touch the straight line there?
  const dx = goal.x - u.x, dy = goal.y - u.y, l = dx * dx + dy * dy;
  return blocks.some(o => { if (o === goal) return false; const k = within(((o.x - u.x) * dx + (o.y - u.y) * dy) / l, 0, 1); return Math.hypot(u.x + dx * k - o.x, u.y + dy * k - o.y) < o.r + u.r - 0.05; });
}
function next(u, goal, blocks) {   // the best of the squares around
  const n = steps(goal, blocks), x = Math.floor(u.x), y = Math.floor(u.y); let best = goal, least = Infinity;
  for (let a = Math.max(0, x - 1); a <= Math.min(FIELD.w - 1, x + 1); a++) for (let b = Math.max(0, y - 1); b <= Math.min(FIELD.h - 1, y + 1); b++) {
    const c = { x: a + 0.5, y: b + 0.5 }, v = n[a + b * FIELD.w] + 0.3 * far(c, goal) / FIELD.h;
    if (v < least && !(a === x && b === y)) { least = v; best = c; }
  }
  return best;
}
function walk(u, to, dt, blocks) {
  if ((u.plan = (u.plan ?? 0) - dt) <= 0 || u.to !== to) { u.plan = 0.25; u.to = to; u.round = inTheWay(u, to, blocks); }
  const goal = u.round ? { ...next(u, to, blocks), pace: to.pace, run: to.run } : to;
  const d = far(u, goal), speed = (goal.pace && !goal.run ? goal.pace : KIDS[u.kind].speed) * (u.load ? 0.85 : 1) * dt;
  if (d < 0.02) return;
  const gx = (goal.x - u.x) / d, gy = (goal.y - u.y) / d, go = Math.min(speed, d);
  u.x += gx * go; u.y += gy * go; u.dir = Math.atan2(gy, gx); u.moving = true;
  for (const o of blocks) {
    if (o === to || !pushOut(u, o, u.r)) continue;
    // Something is in the way: slide round it on the shorter side (head on, each kid has its own side).
    const nx = (u.x - o.x) / (o.r + u.r), ny = (u.y - o.y) / (o.r + u.r), turn = gx * -ny + gy * nx;
    const s = Math.abs(turn) < 0.05 ? (u.id % 2 ? 1 : -1) : Math.sign(turn), into = -(gx * nx + gy * ny);
    if (into > 0) { u.x += -ny * s * speed * into; u.y += nx * s * speed * into; u.dir = Math.atan2(nx * s, -ny * s); }
  }
}
const edge = (u, o) => far(u, o) - (o.queue ? o.r : 0);   // to a house's wall, to a kid's middle
function damage(from, to) {
  const k = KIDS[from.kind] || HOUSES[from.kind];
  return k.dmg * (to.queue ? k.wall ?? 1 : k.beats === to.kind ? k.bonus : 1) * (k.reach > 2 ? KIDS[to.kind]?.shield ?? 1 : 1);
}
function pickTarget(S, u, sight) {
  let best = null, least = Infinity;
  for (const list of [S.kids, S.houses]) for (const o of list) {
    if (o.side === u.side) continue;
    const d = edge(u, o); if (d > sight) continue;
    const s = d + (o.queue ? (o.kind === 'ukko' ? 1 : 3) : o.kind === 'keraaja' ? 1.5 : 0) - (KIDS[u.kind]?.beats === o.kind ? 1.5 : 0);
    if (s < least) { least = s; best = o; }
  }
  return best;
}
function seek(S, u, sight, dt) {   // looks round four times a second, and at once when its foe is gone
  if ((u.glance = (u.glance ?? 0) - dt) <= 0 || !(u.foe?.hp > 0) && u.foe || u.foe && edge(u, u.foe) > sight) { u.foe = pickTarget(S, u, sight); u.glance = 0.25; }
  return u.foe;
}
function strike(S, u, o) {
  const k = KIDS[u.kind] || HOUSES[u.kind];
  u.dir = Math.atan2(o.y - u.y, o.x - u.x);
  if (u.wait > 0) return;
  u.wait = k.every * (0.9 + 0.2 * random(S)); u.hit = S.t;
  if (k.reach > 2) S.balls.push({ x: u.x, y: u.y, fx: u.x, fy: u.y, to: o.id, tx: o.x, ty: o.y, t: 0, time: 0.25 + far(u, o) * 0.06, dmg: damage(u, o), side: u.side });
  else { o.hurt = (o.hurt || 0) + damage(u, o); S.events.push({ type: 'osuma', x: o.x, y: o.y }); }
  if (k.reach > 2) S.events.push({ type: 'heitto', x: u.x, y: u.y });
}
function collect(S, u, dt, blocks) {
  const doors = S.houses.filter(h => h.side === u.side && !h.left && (h.kind === 'linna' || h.kind === 'kaakao')), nearest = p => doors.reduce((a, b) => far(a, p) <= far(b, p) ? a : b);
  if (!doors.length) return;
  if (u.load) {
    const door = nearest(u);
    if (edge(u, door) > u.r + 0.15) return walk(u, door, dt, blocks);
    S.sides[u.side].snow += u.load; S.sides[u.side].gathered += u.load; u.load = 0; u.pile = null;
    if (!u.side) S.events.push({ type: 'lunta', x: u.x, y: u.y, n: LOAD });
  }
  if (!u.pile || u.pile.left < LOAD) {
    u.roll = 0; u.pile = null;
    let least = Infinity;
    for (const p of S.piles) {
      const s = far(p, nearest(p)) + 0.3 * far(p, u) + 1.2 * S.kids.filter(o => o.side === u.side && o.pile === p).length;
      if (p.left >= LOAD && s < least) { least = s; u.pile = p; }
    }
    if (!u.pile) return;
  }
  if (far(u, u.pile) > u.pile.r + u.r + 0.15) return walk(u, u.pile, dt, blocks);
  u.dir = Math.atan2(u.pile.y - u.y, u.pile.x - u.x);
  if ((u.roll += dt) < LOADING) return;
  u.load = LOAD; u.pile.left -= u.load; u.roll = 0;
}
function fight(S, u, dt, blocks) {
  const k = KIDS[u.kind], o = u.order;
  let foe = null;
  if (o?.target) {
    foe = [...S.kids, ...S.houses].find(f => f.id === o.target);
    if (!foe) u.order = null;
  }
  if (!foe && !u.order?.run) foe = seek(S, u, SIGHT, dt);
  if (foe) {
    if (edge(u, foe) <= k.reach) strike(S, u, foe); else walk(u, foe, dt, blocks);
  } else if (u.order) {
    walk(u, u.order, dt, blocks);
    const d = far(u, u.order);
    // A crowded spot: whoever gets no nearer for a while stays where they are.
    if (d < u.order.best - 0.05) { u.order.best = d; u.order.still = 0; } else u.order.still += dt;
    if (d < 0.15 || (d < 3 && u.order.still > 1.2)) u.order = null;
  }
}
function work(S, h, dt) {
  const k = HOUSES[h.kind];
  if (h.left) {
    h.hp += k.hp * 0.7 * Math.min(dt, h.left) / k.time;
    h.left = Math.max(0, h.left - dt);
    if (!h.left) S.events.push({ type: 'valmis', side: h.side, kind: h.kind, x: h.x, y: h.y });
    return;
  }
  if (k.dmg) { const foe = seek(S, h, k.reach, dt); if (foe) strike(S, h, foe); }
  if (k.heals) for (const u of S.kids) if (u.side === h.side && far(u, h) < k.reach) u.hp = Math.min(u.max, u.hp + k.heals * dt);
  const q = h.queue[0];
  if (q && (q.left -= dt) <= 0) {
    h.queue.shift();
    const out = h.side ? 1 : -1, u = addKid(S, h.side, q.kind, h.x + random(S) - 0.5, h.y + out * (h.r + 0.5));
    S.sides[h.side].trained++;
    S.events.push({ type: 'uusi', side: h.side, kind: q.kind, x: u.x, y: u.y });
    if (q.kind !== 'keraaja') { send(S, h.side, [u.id], h.x + random(S) * 3 - 1.5, h.y + out * (h.r + 2)); }
  }
}
function step(S, dt) {
  if (S.over) return;
  S.t += dt;
  for (const u of S.kids) { u.px = u.x; u.py = u.y; }   // where it was, for drawing between two steps
  const blocks = solids(S);
  for (const s of S.sides) s.snow += DRIFT * dt;
  for (const p of S.piles) p.left = Math.min(p.full, p.left + REGROW * dt);
  for (const h of S.houses) { h.wait -= dt; work(S, h, dt); }
  for (const u of S.kids) {
    u.wait -= dt; u.moving = false;
    if (u.kind === 'keraaja') collect(S, u, dt, blocks); else fight(S, u, dt, blocks);
  }
  for (let i = 0; i < S.kids.length; i++) for (let j = i + 1; j < S.kids.length; j++) {
    const a = S.kids[i], b = S.kids[j], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
    if (d >= 0.7 || a.kind === 'keraaja' && b.kind === 'keraaja' && a.side === b.side) continue;   // collectors pass each other
    const p = (0.7 - d) * 0.25, nx = d ? dx / d : 1, ny = d ? dy / d : 0;
    a.x -= nx * p; a.y -= ny * p; b.x += nx * p; b.y += ny * p;
  }
  for (const u of S.kids) { u.x = within(u.x, 0.4, FIELD.w - 0.4); u.y = within(u.y, 0.4, FIELD.h - 0.4); }
  for (const b of S.balls) {
    const o = S.kids.find(f => f.id === b.to) || S.houses.find(f => f.id === b.to);
    if (o) { b.tx = o.x; b.ty = o.y; }
    const k = Math.min(1, (b.t += dt) / b.time);
    b.x = b.fx + (b.tx - b.fx) * k; b.y = b.fy + (b.ty - b.fy) * k;
    if (k === 1) { if (o) o.hurt = (o.hurt || 0) + b.dmg; S.events.push({ type: 'osuma', x: b.x, y: b.y }); }
  }
  S.balls = S.balls.filter(b => b.t < b.time);
  settle(S);
  if (S.t - S.looked > 0.2) lookAround(S);
}
// All blows of one step land together, so two forts can fall at once.
function settle(S) {
  for (const o of [...S.kids, ...S.houses]) if (o.hurt) { o.hp -= o.hurt; o.hurt = 0; o.hitAt = S.t; }
  for (const u of S.kids) if (u.hp <= 0) { S.sides[1 - u.side].sent++; S.events.push({ type: 'kotiin', side: u.side, kind: u.kind, x: u.x, y: u.y }); }
  for (const h of S.houses) if (h.hp <= 0) {
    for (const q of h.queue) S.sides[h.side].snow += KIDS[q.kind].cost;
    S.events.push({ type: 'sortui', side: h.side, kind: h.kind, x: h.x, y: h.y });
  }
  S.kids = S.kids.filter(u => u.hp > 0); S.houses = S.houses.filter(h => h.hp > 0);
  const fort = [0, 1].map(s => S.houses.find(h => h.side === s && h.kind === 'linna')?.hp || 0);
  if (fort[0] && fort[1] && S.t < DINNER) return;
  S.over = { winner: fort[0] === fort[1] ? -1 : fort[0] > fort[1] ? 0 : 1, why: fort[0] && fort[1] ? 'ruoka' : 'linna', t: S.t };
  S.events.push({ type: 'loppu' });
}
