'use strict';
// Mäyräpappa kalassa (#1178): the rules and the physics. piirto.js draws what is here, peli.js plays it.
// World units: the screen is at least 360 x 400 of them, y grows downwards, view.sy is the water's surface.

// The mechanics are those of the 2001 game (#1178): the line is loose whenever the reel is not held, a cast is the
// reel let go in the middle of a swing, a fish bites when its mouth meets the lure, and one long pull loses it.

// ---- Numbers that set the difficulty, all in one place ----
const TUNE = {
  round: 180,            // seconds from nine to noon, from the first touch
  late: 6,               // seconds after noon in which a fish can still be landed
  rod: 92, minLine: 26, g: 700,
  stiff: 2,              // line tension per unit the rod bends
  reel: 110, strong: 70, // units/s, and the tension at which the reel gives no more
  unbroken: 5,           // seconds of pulling without a pause that tear the hook loose
  sink: 46,              // how fast the lure sinks
  swing: [1.5, 9.5],     // rod speed (rad/s) of the shortest and the longest cast
};
// kg; weight in the air and drag in water, in units of tension; pull when fresh and the seconds it takes to tire;
// depth as a share of the pond; how fast it swims; how many there are.
const KINDS = {
  ahven: { name: 'Ahven', kg: 0.5, weight: 12, drag: 0.7, pull: 26, tires: 12, depth: [0.14, 0.5], swim: 34, size: 24, count: 5 },
  hauki: { name: 'Hauki', kg: 1.5, weight: 32, drag: 1.2, pull: 40, tires: 18, depth: [0.35, 0.78], swim: 22, size: 46, count: 2 },
  monni: { name: 'Monni', kg: 4, weight: 58, drag: 1.7, pull: 44, tires: 30, depth: [0.8, 0.93], swim: 12, size: 66, count: 1 },
};
// One step for every two kilos, as in the original.
const DISHES = ['', 'kupillisen kalalientä', 'kattilallisen kalakeittoa', 'pellillisen kalapuikkoja', 'vadillisen kalapullia', 'pinon kalapihvejä',
  'padallisen kalakiusausta', 'kolme kalakukkoa', 'kalavuoan koko kylälle', 'pariloidun kalaherkun'];

// ---- The state of a round ----
const view = { W: 360, H: 740, sy: 340, edge: 255, top: 0, right: 0 };   // top, right: what the phone's cutout covers
let phase = 'menu';          // menu, play, end
let T = 0, started = false;  // the round's clock in seconds, which starts at the first touch
let caught = [];             // kinds, in order
let fish = [];
const rod = { a: 0.9, w: 0, aim: 0.9, peak: 0 };   // angle from upright, to the left; its speed; where the finger wants it
const lure = { x: 0, y: 0, vx: 0, vy: 0, len: TUNE.minLine, wet: false, speed: 0 };
let hooked = null;           // { kind, left, to }: its strength left, 1 when fresh, and where it pulls
let tension = 0, strain = 0, reeling = false;   // strain: seconds pulled without a pause
const events = [];           // what happened, for the sounds and the texts

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const between = (a, b) => a + Math.random() * (b - a);
const depth = () => view.H - 16 - view.sy;
const bankX = y => view.edge - Math.max(0, y - view.sy) * 0.32;
const ground = x => x > view.edge ? view.sy - 20 * Math.min(1, (x - view.edge) / 30) : Math.min(view.H - 16, view.sy + (view.edge - x) / 0.32);
const hand = () => ({ x: view.W - 90, y: view.sy - 62 });
const tip = () => ({ x: hand().x - Math.sin(rod.a) * TUNE.rod, y: hand().y - Math.cos(rod.a) * TUNE.rod });
const kilos = () => Math.ceil(caught.reduce((sum, k) => sum + KINDS[k].kg, 0));   // whole kilos, rounded up
const dish = kg => DISHES[Math.min(DISHES.length - 1, Math.round(kg / 2))];
const maxLine = () => Math.hypot(view.edge, depth()) + TUNE.rod;
const tell = (type, data) => events.push({ type, ...data });

function setView(W, H) {
  const old = { ...view }, d = depth();
  Object.assign(view, { W, H, sy: Math.round(H * 0.46), edge: W - 105 });
  // A turned phone keeps the round: everything in the pond stays at its share of the width and the depth.
  const x = v => v * view.edge / old.edge, y = v => view.sy + (v - old.sy) * (v > old.sy ? depth() / d : 1);
  for (const f of fish) { f.x = x(f.x); f.y = y(f.y); f.to = null; }
  if (hooked) hooked.to = null;
  lure.x = x(lure.x); lure.y = y(lure.y);
  lure.len = lure.wet || lure.len > 60 ? Math.max(TUNE.minLine, reach() - tension / TUNE.stiff) : TUNE.minLine;
}
const reach = () => Math.hypot(lure.x - tip().x, lure.y - tip().y);

// ---- Fish ----
const spot = k => { const y = view.sy + depth() * between(...k.depth); return { x: between(20 + k.size / 2, bankX(y) - k.size / 2 - 6), y }; };
function newFish(kind) {   // every one swims in from the far side
  return { kind, x: -between(20, 140), y: spot(KINDS[kind]).y, to: null, dir: 1, seed: Math.random() * 9, shy: 0 };
}
function stepFish(f, dt) {
  const k = KINDS[f.kind], to = f.to ??= spot(k), dx = to.x - f.x, dy = to.y - f.y, d = Math.hypot(dx, dy);
  f.shy = Math.max(0, f.shy - dt);
  if (d < 4) { f.to = null; return; }
  const go = Math.min(d, k.swim * (f.shy ? 2 : 1) * dt);
  f.x += dx / d * go; f.y += dy / d * go; f.dir = dx < 0 ? -1 : 1;
  if (!hooked && !f.shy && lure.wet && lure.len > 30 && Math.hypot(f.x + f.dir * k.size / 2 - lure.x, f.y - lure.y) < 10) {
    fish = fish.filter(o => o !== f);
    hook(f.kind);
  }
}
function hook(kind) { hooked = { kind, left: 1, to: null }; tell('bite', { kind }); }

// ---- Rod and line ----
// The reel is let go: a lure hanging from the rod flies as far as the swing was fast, or drops straight down.
function letGo() {
  if (hooked || lure.wet || lure.len > 60) return;
  const from = tip(), p = clamp((rod.peak - TUNE.swing[0]) / (TUNE.swing[1] - TUNE.swing[0]), 0, 1);
  if (!p) return;
  const t = 0.55 + 0.5 * p;
  lure.x = from.x; lure.y = from.y;
  lure.vx = -p * (from.x - 24) / t; lure.vy = (view.sy - from.y) / t - TUNE.g * t / 2;
  tell('cast');
}
function setReel(on) { if (on) started = true; else if (reeling) letGo(); reeling = on; }
function resetLure() {
  const at = tip();
  Object.assign(lure, { x: at.x, y: at.y + TUNE.minLine, vx: 0, vy: 0, len: TUNE.minLine, wet: false, speed: 0 });
  hooked = null; tension = strain = 0;
}

function stepRod(dt) {
  const was = rod.a;
  rod.w += ((rod.aim - rod.a) * 620 - rod.w * 46) * dt;
  rod.a += rod.w * dt;
  rod.peak = Math.max(rod.peak * Math.exp(-dt / 0.2), (rod.a - was) / dt);
}
function stepLine(dt) {
  const k = hooked && KINDS[hooked.kind], at = tip(), dx = at.x - lure.x, dy = at.y - lure.y, d = Math.hypot(dx, dy) || 1;
  if (reeling) { if (tension < TUNE.strong) lure.len = Math.max(TUNE.minLine, lure.len - TUNE.reel * dt); }
  else if (started) lure.len = clamp(d, lure.len, maxLine());   // loose: it runs out as it is pulled
  tension = Math.max(0, d - lure.len) * TUNE.stiff;
  const wet = lure.y > view.sy && lure.x < view.edge;
  if (wet !== lure.wet) { lure.wet = wet; if (wet || hooked) tell('splash', { big: !!hooked }); }
  let fx = dx / d * tension, fy = dy / d * tension, mass;
  if (wet) {
    const drag = k ? k.drag : 0.11;
    mass = drag * 0.22;
    if (k) {
      // It pulls towards one point after another, and tires little by little.
      const to = hooked.to ??= spot(k), tx = to.x - lure.x, ty = to.y - lure.y, far = Math.hypot(tx, ty) || 1;
      if (far < 12) hooked.to = null;
      hooked.left = Math.max(0, hooked.left - dt / k.tires);
      fx += tx / far * k.pull * hooked.left; fy += ty / far * k.pull * hooked.left;
    } else fy += drag * TUNE.sink;
    fx -= lure.vx * drag; fy -= lure.vy * drag;
  } else {
    const weight = k ? k.weight : 4;
    mass = weight / TUNE.g;
    fy += weight;
    if (tension) { const c = 1.2 * Math.sqrt(TUNE.stiff * mass) * 0.5; fx -= lure.vx * c; fy -= lure.vy * c; }
  }
  lure.vx += fx / mass * dt; lure.vy += fy / mass * dt;
  lure.x += lure.vx * dt; lure.y += lure.vy * dt;
  lure.speed += (Math.hypot(lure.vx, lure.vy) - lure.speed) * Math.min(1, dt * 8);

  if (lure.x < 12) { lure.x = 12; lure.vx = Math.max(0, lure.vx); }
  const floor = ground(lure.x);
  if (lure.y >= floor) {
    lure.y = floor; lure.vy = Math.min(0, lure.vy); lure.vx *= Math.exp(-dt * 4);
    if (hooked && lure.x >= view.edge - 3) { land(); return; }
  }
  if (!hooked) return;
  if (!lure.wet && lure.y < view.sy - 4 && lure.len < 48) { land(); return; }
  strain = reeling && lure.wet && tension > 4 ? strain + dt : 0;
  if (strain >= TUNE.unbroken) lose();
}
function land() {
  const { kind } = hooked;
  caught.push(kind);
  tell('catch', { kind });
  fish.push(newFish(kind));   // another one
  resetLure();
}
function lose() {
  const { kind } = hooked;
  tell('lost', { kind });
  fish.push({ ...newFish(kind), x: lure.x, y: lure.y, shy: 3 });
  hooked = null; strain = 0;
}

// ---- A round ----
function startRound() {
  T = 0; started = false; caught = []; events.length = 0; reeling = false;
  rod.a = rod.aim = 0.9; rod.w = rod.peak = 0;
  fish = [];
  for (const kind in KINDS) for (let i = 0; i < KINDS[kind].count; i++) fish.push(newFish(kind));
  resetLure();
  phase = 'play';
}
function step(dt) {
  if (phase !== 'play') return;
  const end = TUNE.round + TUNE.late, was = T;
  if (started) T += dt = Math.min(dt, end - T);
  if (was < TUNE.round && T >= TUNE.round) tell('noon');
  stepRod(dt); stepLine(dt);
  for (const f of fish) stepFish(f, dt);
  if (T >= end - 1e-6) { phase = 'end'; reeling = false; tell('end'); }
}
