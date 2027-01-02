'use strict';
// Mäyräpappa kalassa (#1178): the rules and the physics. piirto.js draws what is here, peli.js plays it.
// World units: the screen is at least 360 x 400 of them, y grows downwards, view.sy is the water's surface.

// ---- Numbers that set the difficulty, all in one place ----
const TUNE = {
  round: 180,            // seconds from nine to noon
  rod: 92, minLine: 26, g: 700,
  stiff: 2,              // line tension per unit the rod bends
  limit: 100,            // tension the hook holds
  reel: 110,             // units/s
  sink: 46,              // how fast the lure sinks on a loose line
  swing: [1.5, 9.5],     // rod speed (rad/s) of the shortest and the longest cast
};
// kg; weight in the air, drag in water and pull (calm, burst) in units of tension; depth as a share of the
// pond; how far it sees, how often it takes interest (per second), how fast it swims and chases.
const KINDS = {
  ahven: { name: 'Ahven', kg: 0.5, weight: 12, drag: 0.25, pull: [5, 15], depth: [0.14, 0.42], sight: 60, keen: 0.6, swim: 26, chase: 130, size: 24, count: 5 },
  hauki: { name: 'Hauki', kg: 1.5, weight: 32, drag: 0.72, pull: [14, 52], depth: [0.4, 0.74], sight: 95, keen: 0.6, swim: 20, chase: 170, size: 46, count: 3 },
  monni: { name: 'Monni', kg: 4, weight: 58, drag: 0.9, pull: [18, 62], depth: [0.84, 0.92], sight: 85, keen: 0.45, swim: 11, chase: 85, size: 66, count: 2 },
  saapas: { name: 'Vanha saapas', kg: 0, weight: 24, drag: 0.6, pull: [0, 0], size: 26 },
};
// The dish by the catch in kilos, the biggest first.
const DISHES = [[24, 'pariloidun kalaherkun'], [14, 'padallisen kalakiusausta'], [6, 'pellillisen kalapuikkoja'], [0.5, 'kattilallisen kalalientä']];

// ---- The state of a round ----
const view = { W: 360, H: 740, sy: 340, edge: 255 };
let phase = 'menu';          // menu, play, end
let T = 0;                   // the round's clock, seconds
let caught = [];             // kinds, in order
let fish = [], boot = null;
const rod = { a: 0.9, w: 0, aim: 0.9, peak: 0 };   // angle from upright, to the left; its speed; where the finger wants it
const lure = { x: 0, y: 0, vx: 0, vy: 0, len: TUNE.minLine, free: false, wet: false, speed: 0 };
let hooked = null;           // { kind, t, burst, next }
let tension = 0, strain = 0, reeling = false;
const events = [];           // what happened, for the sounds and the texts

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const between = (a, b) => a + Math.random() * (b - a);
const depth = () => view.H - 16 - view.sy;
const bankX = y => view.edge - Math.max(0, y - view.sy) * 0.32;
const ground = x => x > view.edge ? view.sy - 20 * Math.min(1, (x - view.edge) / 30) : Math.min(view.H - 16, view.sy + (view.edge - x) / 0.32);
const hand = () => ({ x: view.W - 90, y: view.sy - 62 });
const tip = () => ({ x: hand().x - Math.sin(rod.a) * TUNE.rod, y: hand().y - Math.cos(rod.a) * TUNE.rod });
const kilos = () => caught.reduce((sum, k) => sum + KINDS[k].kg, 0);
const dish = kg => DISHES.find(d => kg >= d[0])?.[1];
const tell = (type, data) => events.push({ type, ...data });

function setView(W, H) {
  const old = { ...view }, d = depth();
  Object.assign(view, { W, H, sy: Math.round(H * 0.46), edge: W - 105 });
  // A turned phone keeps the round: everything in the pond stays at its share of the width and the depth.
  const x = v => v * view.edge / old.edge, y = v => view.sy + (v - old.sy) * (v > old.sy ? depth() / d : 1);
  for (const f of fish) { f.x = x(f.x); f.y = y(f.y); f.home = y(f.home); }
  if (boot) { boot.x = x(boot.x); boot.y = ground(boot.x); }
  lure.x = x(lure.x); lure.y = y(lure.y);
  if (!lure.free) lure.len = hooked || lure.wet ? Math.max(TUNE.minLine, reach() - tension / TUNE.stiff) : TUNE.minLine;
}
const reach = () => Math.hypot(lure.x - tip().x, lure.y - tip().y);

// ---- Fish ----
function newFish(kind, x) {
  const k = KINDS[kind], home = view.sy + depth() * between(...k.depth);
  return { kind, x, y: home, home, dir: x < 0 || Math.random() < 0.5 ? 1 : -1, seed: Math.random() * 9, shy: 0, chase: 0 };
}
function newBoot() { const x = between(30, bankX(view.H) - 10); return { x, y: ground(x) }; }
function stepFish(f, dt) {
  const k = KINDS[f.kind], dx = lure.x - f.x, dy = lure.y - f.y, d = Math.hypot(dx, dy);
  const open = lure.wet && !hooked;
  f.shy = Math.max(0, f.shy - dt);
  if (!open) f.chase = 0;
  if (f.chase > 0) {
    f.chase -= dt;
    if (d < 9) { bite(f); return; }
    if (f.chase <= 0) f.shy = 2.5;
    f.x += dx / d * Math.min(d, k.chase * dt); f.y += dy / d * Math.min(d, k.chase * dt);
    f.dir = dx < 0 ? -1 : 1;
  } else {
    f.x += f.dir * k.swim * (f.shy ? 2 : 1) * dt;
    f.y += (f.home + Math.sin(T * 1.3 + f.seed) * 4 - f.y) * Math.min(1, dt * 2);
    if (f.x < 20) f.dir = 1;
    if (f.x > bankX(f.y) - k.size / 2 - 6) f.dir = -1;
    const moving = !lure.free && lure.speed > 8;   // lying still or only sinking tempts nobody
    if (open && moving && !f.shy && d < k.sight && Math.random() < k.keen * dt * 2) { f.chase = 3; tell('notice'); }
  }
}
function bite(f) {
  fish = fish.filter(o => o !== f);
  hook(f.kind);
}
function hook(kind) {
  stopLine();
  hooked = { kind, t: 0, burst: 0, next: between(0.8, 1.8) };
  strain = 0;
  tell('bite', { kind });
}
// What leaves the hook has a place in the pond again, so the pond never empties.
function backToPond(kind, x, more) { if (kind === 'saapas') boot = newBoot(); else fish.push({ ...newFish(kind, x), ...more }); }

// ---- Rod and line ----
// The finger lets go: a lure hanging in the air flies as far as the swing was fast, or drops straight down.
function letGo() {
  if (hooked || lure.free || lure.wet || lure.len > 60) return;
  const from = tip(), p = clamp((rod.peak - TUNE.swing[0]) / (TUNE.swing[1] - TUNE.swing[0]), 0, 1);
  lure.free = true;
  if (p > 0) {
    const t = 0.55 + 0.5 * p;
    lure.x = from.x; lure.y = from.y;
    lure.vx = -p * (from.x - 24) / t; lure.vy = (view.sy - from.y) / t - TUNE.g * t / 2;
  }
  rod.aim = clamp(rod.a, 0.75, 1.25);
  tell('cast', { power: p });
}
// A thumb on the spool.
function stopLine() {
  if (!lure.free) return;
  lure.free = false; lure.len = Math.max(TUNE.minLine, reach());
}
function setReel(on) { reeling = on; if (on) stopLine(); }
function resetLure() {
  const at = tip();
  Object.assign(lure, { x: at.x, y: at.y + TUNE.minLine, vx: 0, vy: 0, len: TUNE.minLine, free: false, wet: false, speed: 0 });
  hooked = null; tension = strain = 0;
}

function stepRod(dt) {
  const was = rod.a;
  rod.w += ((rod.aim - rod.a) * 620 - rod.w * 46) * dt;
  rod.a += rod.w * dt;
  rod.peak = Math.max(rod.peak * Math.exp(-dt / 0.12), (rod.a - was) / dt);
}
function stepLine(dt) {
  const k = hooked && KINDS[hooked.kind], at = tip(), dx = at.x - lure.x, dy = at.y - lure.y, d = Math.hypot(dx, dy) || 1;
  if (reeling) lure.len = Math.max(TUNE.minLine, lure.len - TUNE.reel * dt);
  tension = lure.free ? 0 : Math.max(0, d - lure.len) * TUNE.stiff;
  const wet = lure.y > view.sy && lure.x < view.edge;
  if (wet !== lure.wet) { lure.wet = wet; if (wet || hooked) tell('splash', { big: !!hooked }); }
  let fx = dx / d * tension, fy = dy / d * tension, mass;
  if (wet) {
    const drag = k ? k.drag : 0.11;
    mass = drag * 0.22;
    if (k) {
      // It pulls away from the rod and down, in bursts, and tires little by little.
      hooked.t += dt; hooked.next -= dt; hooked.burst -= dt;
      if (hooked.next <= 0) { hooked.burst = between(0.6, 1.2); hooked.next = hooked.burst + between(1, 2.4); }
      const pull = k.pull[hooked.burst > 0 ? 1 : 0] * Math.max(0.6, 1 - hooked.t / 30), turn = Math.atan2(-dy + 40, -dx) + Math.sin(hooked.t * 5) * 0.5;
      fx += Math.cos(turn) * pull; fy += Math.sin(turn) * pull;
    } else fy += drag * TUNE.sink;
    fx -= lure.vx * drag; fy -= lure.vy * drag;
  } else {
    const weight = k ? k.weight : 4;
    mass = weight / TUNE.g;
    fy += weight;
    if (!lure.free) { const c = 1.2 * Math.sqrt(TUNE.stiff * mass) * 0.5; fx -= lure.vx * c; fy -= lure.vy * c; }
  }
  lure.vx += fx / mass * dt; lure.vy += fy / mass * dt;
  lure.x += lure.vx * dt; lure.y += lure.vy * dt;
  lure.speed += (Math.hypot(lure.vx, lure.vy) - lure.speed) * Math.min(1, dt * 8);

  if (lure.x < 12) { lure.x = 12; lure.vx = Math.max(0, lure.vx); }
  const floor = ground(lure.x);
  if (lure.y >= floor) {
    lure.y = floor; lure.vy = Math.min(0, lure.vy); lure.vx *= Math.exp(-dt * 4);
    stopLine();
    if (hooked && lure.x >= view.edge - 3) { land(); return; }
  }
  if (!hooked) { if (boot && lure.wet && Math.hypot(boot.x - lure.x, boot.y - lure.y) < 11) { boot = null; hook('saapas'); } return; }
  if (!lure.wet && lure.y < view.sy - 4 && lure.len < 48) { land(); return; }
  strain = tension > TUNE.limit ? strain + (0.9 + (tension - TUNE.limit) / 45) * dt : Math.max(0, strain - dt);
  if (strain >= 0.55) lose();
}
function land() {
  const { kind } = hooked;
  caught.push(kind);
  tell('catch', { kind });
  backToPond(kind, -between(40, 120), { shy: 2 });   // another one, from the far side
  resetLure();
}
function lose() {
  const { kind } = hooked;
  tell('lost', { kind });
  backToPond(kind, lure.x, { y: Math.max(view.sy + 8, lure.y), shy: 5 });
  hooked = null; strain = 0;
}

// ---- A round ----
function startRound() {
  T = 0; caught = []; events.length = 0; reeling = false;
  rod.a = rod.aim = 0.9; rod.w = rod.peak = 0;
  fish = [];
  for (const kind in KINDS) for (let i = 0; i < (KINDS[kind].count || 0); i++) fish.push(newFish(kind, between(30, bankX(view.H) - 20)));
  boot = newBoot();
  resetLure();
  phase = 'play';
}
function step(dt) {
  if (phase !== 'play') return;
  dt = Math.min(dt, TUNE.round - T);
  T += dt;
  stepRod(dt); stepLine(dt);
  for (const f of [...fish]) stepFish(f, dt);
  if (T >= TUNE.round - 1e-6) { phase = 'end'; reeling = false; tell('end'); }
}
