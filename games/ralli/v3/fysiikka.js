// Ralli v1 (#784): the car, in plain numbers. A four-wheel-drive rally car as two axles, each with
// tyres that hold up to a limit shared between turning and pulling, so gas, brake and handbrake
// all change how it slides. Runs in fixed steps of DT.
//
// The car's own directions: vx forward, vy to the right, r = turning speed (right is +).
'use strict';

const DT = 1 / 120, G = 9.81;
const CAR = {
  mass: 1350, inertia: 2100, front: 1.2, rear: 1.35, cg: 0.5,
  power: 164000, push: 8200, brake: 13500, hand: 7000, drag: 0.62, roll: 190,
  shift: [15, 24, 33, 42, 51, 60],   // m/s at full revs in each gear
  revs: 7400, idle: 1100, maxSteer: 0.6, cut: 0.11,
};
// Tyres: how hard they grip by slip angle. On loose ground the grip rises slowly and hardly falls
// after its peak, which is why a rally car can be driven sideways.
const tyre = a => Math.sin(1.45 * Math.atan(11 * a));

function makeCar(stage) {
  const c = { x: 0, y: 0, z: 0, h: 0, vx: 0, vy: 0, r: 0, up: 0, steer: 0, gear: 1, cutT: 0, rpm: CAR.idle, damage: 0, engine: 0, wheels: [0, 0, 0, 0], lost: -1, strain: {}, dents: [], fell: [],
    air: 0, load: 1, pitch: 0, roll: 0, ax: 0, ay: 0, at: null, spin: 0, slide: 0, hit: 0, landed: 0, ground: 'tie', wheel: 0, turnNo: 0, hands: 0 };
  putOnRoad(stage, c, stage.start);
  return c;
}
// Straight on the middle of the road at s, standing still.
function putOnRoad(stage, c, s) {
  const p = stage.pts[clamp(Math.round(s / STEP), 0, stage.pts.length - 1)];
  Object.assign(c, { x: p.x, z: p.z, h: p.h, vx: 0, vy: 0, r: 0, up: 0, steer: 0, gear: 1, cutT: 0, air: 0, load: 1, ax: 0, ay: 0, spin: 0, slide: 0, hit: 0, landed: 0, hands: 0 });
  c.at = stage.onRoad(c.x, c.z, Math.round(p.s / STEP)); c.y = stage.height(c.x, c.z, c.at);
  tilt(stage, c, 1);
}
// How the ground under the wheels leans the car, `f` of the way there.
function tilt(stage, c, f) {
  const sin = Math.sin(c.h), cos = Math.cos(c.h), y = (a, b) => { const x = c.x + sin * a + cos * b, z = c.z - cos * a + sin * b; return stage.height(x, z, stage.onRoad(x, z, c.at.i)); };
  const f0 = y(1.25, 0), b0 = y(-1.25, 0), l = y(0, -0.8), r = y(0, 0.8);
  c.pitch += (clamp((f0 - b0) / 2.5, -0.5, 0.5) - c.pitch) * f; c.roll += (clamp((l - r) / 1.6, -0.45, 0.45) - c.roll) * f;
}

// ---- Breaking up (#1172). Places are the car's own, as in auto.js: x right, z back ----
// The loose parts: a hit within `reach` metres strains a part, in m/s, until it hangs and then comes off.
const PARTS = [
  { id: 'etupuskuri', x: 0, z: -2.15, reach: 1.7, hang: 4, off: 11 }, { id: 'takapuskuri', x: 0, z: 2.05, reach: 1.7, hang: 4, off: 11 },
  { id: 'konepelti', x: 0, z: -1.5, reach: 1.7, hang: 7, off: 20 }, { id: 'siipi', x: 0, z: 1.7, reach: 1.5, hang: 6, off: 13 },
  ...[-1, 1].flatMap(s => [{ id: 'ovi' + s, x: s * 0.88, z: 0, reach: 1.3, hang: 6, off: 14 }, { id: 'peili' + s, x: s * 0.96, z: -0.72, reach: 1.2, hang: 1.5, off: 4 }]),
];
// 0 in its place, 1 hanging, 2 gone.
const partState = (c, p) => { const v = c.strain[p.id] || 0; return v >= p.off ? 2 : v >= p.hang ? 1 : 0; };
// A hit of `v` m/s at (x, z) that pushes the metal toward (nx, nz). Wheels: front left, front right, rear left, rear right.
function breakCar(c, v, x, z, nx, nz) {
  const hard = v - 2; if (hard <= 0) return;
  c.damage = Math.min(100, c.damage + hard * 2.6);
  if (z < -1.5) c.engine = Math.min(100, c.engine + hard * 2.6 * clamp(nz, 0, 1));
  if (c.dents.length < 40) c.dents.push({ v, x, z, nx, nz });
  for (const p of PARTS) {
    const was = partState(c, p); c.strain[p.id] = (c.strain[p.id] || 0) + hard * (1 - smooth(p.reach / 2, p.reach, Math.hypot(x - p.x, z - p.z)));
    if (was < 2 && partState(c, p) === 2) c.fell.push(p.id);
  }
  const i = (z > 0 ? 2 : 0) + (x > 0 ? 1 : 0);
  if (Math.abs(z) < 0.6 || i === c.lost) return;
  c.wheels[i] = Math.min(c.lost < 0 ? 1 : 0.9, c.wheels[i] + hard * 0.075 * smooth(0.25, 0.7, Math.abs(x)));
  if (c.wheels[i] >= 1) { c.lost = i; c.fell.push('pyora'); }   // one at most, so the finish can always be reached
}
// How much (rad/s at speed) bent wheels turn the car to their own side, a lost one the most.
const pullOf = c => c.wheels.reduce((sum, w, i) => sum + (i % 2 ? 1 : -1) * (i < 2 ? 1 : 0.5) * (i === c.lost ? 0.16 : Math.max(0, w - 0.25) * 0.14), 0);

// What the car is on: how much of the road's grip is left, and what holds it back (N, N per m/s).
function groundOf(stage, lat) {
  const d = Math.abs(lat) - stage.def.half;
  if (d < -0.5) return ['tie', 1, 0, 0];
  if (d < SHOULDER) return ['reuna', 0.88, 250, 12];
  if (stage.snow) return d < 2 ? ['penkka', 0.8, 2600, 170] : ['hanki', 0.7, 3000, 230];
  return d < BANK ? ['oja', 0.68, 1300, 75] : ['metsä', 0.62, 1500, 95];
}

// The help that keeps an ordinary thumb on the road. It never drives alone: it is there
// while the thumb steers, and fades in two seconds when the thumb does nothing. It never
// brakes or gives gas: only the player does that (the owner's choice, #784). One exception to a brake
// that does all the player asks: in a slide it is weakened, down to 15 %, so the tail does not swing round.
// The numbers come from ajaPeukalolla() in the tests.
const HELP = { bend: 0.6, along: 1.1, middle: 0.12, calm: 0.14, ease: 5, steady: 8, keep: 0.8 };
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
// How much (rad/s) the help turns the car: with the bend, along the road, and off its edges.
function helpRoad(stage, c, beta, speed) {
  const pts = stage.pts, p = pts[Math.min(pts.length - 1, c.at.i + Math.round(speed * 0.3 / STEP))];
  const astray = clamp(wrap(p.h - c.h - beta), -0.7, 0.7);
  return c.hands * (p.k * speed * HELP.bend + astray * HELP.along - clamp(c.at.lat, -5, 5) * HELP.middle);
}
// Too fast for a bend ahead, given a second and a half to get the thumb down on the brake? Only for the sign on
// the co-driver's note: nothing here slows the car.
function tooFast(stage, c) {
  const pts = stage.pts, grip = stage.def.grip * G;
  for (let j = c.at.i, end = Math.min(pts.length, j + 85); j < end; j++) {
    const way = Math.max(0, (j - c.at.i) * STEP - c.vx * 1.6);
    if (c.vx * c.vx > 0.65 * grip / Math.max(0.002, Math.abs(pts[j].k)) + 2 * 0.45 * grip * way) return true;
  }
  return false;
}

// input: { steer: -1..1, gas: 0..1, brake: 0..1, hand: boolean }
function stepCar(stage, c, input) {
  const L = CAR.front + CAR.rear, speed = Math.hypot(c.vx, c.vy), hurt = c.engine / 100, lame = c.lost >= 0;
  const [ground, share, hold, holdV] = groundOf(stage, c.at.lat), mu = stage.def.grip * share;
  c.ground = ground;

  // ---- Steering ----
  const beta = c.vx > 4 ? Math.atan2(c.vy, c.vx) : 0;
  const pull = pullOf(c) * clamp(c.vx / 12, 0, 1);
  let want, aim = null;
  if (input.hand || c.vx < 4) {
    // On the handbrake, or nearly still: the thumb turns the front wheels themselves.
    const most = Math.min(CAR.maxSteer, Math.atan(L * G * mu * 1.05 / Math.max(9, speed * speed)) + 0.13);
    want = input.steer * most + beta * 0.75 + pull * 0.3;
  } else {
    // Else the thumb asks how tightly the car turns, and the wheels take the angle that does it,
    // slides included, as a rally driver's hands would.
    aim = clamp(input.steer * Math.min(mu * G / speed, speed / 8) + helpRoad(stage, c, beta, speed) + pull, -mu * G / speed, mu * G / speed);
    const share = clamp(aim * speed / (mu * G), -0.97, 0.97), slip = Math.tan(Math.asin(share) / 1.45) / 11;
    want = Math.atan2(c.vy + CAR.front * c.r, c.vx) + slip + (aim - c.r) * HELP.calm;
  }
  want = clamp(want, -CAR.maxSteer, CAR.maxSteer);
  c.steer += clamp(want - c.steer, -5.5 * DT, 5.5 * DT);
  c.hands = clamp(c.hands + (Math.abs(input.steer) > 0.04 ? 3 : -0.5) * DT, 0, 1);

  // ---- Engine and gears ----
  const top = CAR.shift[c.gear - 1], fwd = Math.max(0, c.vx);
  if (c.cutT > 0) c.cutT -= DT;
  else if (c.air <= 0) {
    if (fwd > top * 0.97 && c.gear < 6) { c.gear++; c.cutT = CAR.cut; } else if (c.gear > 1 && fwd < CAR.shift[c.gear - 2] * 0.72) { c.gear--; c.cutT = CAR.cut * 0.6; }
  }
  const reverse = input.brake > 0.1 && c.vx < 0.6 && !input.gas;
  const turn = clamp(fwd / CAR.shift[c.gear - 1] + c.spin * 0.25, 0, 1.03);
  const revs = Math.max(CAR.idle, turn * CAR.revs, input.gas * (c.gear === 1 ? 4200 : 0));
  c.rpm += (revs - c.rpm) * Math.min(1, DT * 16);
  let drive = c.cutT > 0 || fwd > 59 ? 0 : input.gas * Math.min(CAR.push * (1.12 - 0.06 * c.gear), CAR.power / Math.max(8, fwd)) * (1 - 0.45 * hurt);
  if (reverse) drive = c.vx > -5 ? -4200 * input.brake : 0;

  // ---- Tyres ----
  const weight = CAR.mass * G * c.load, move = CAR.mass * c.ax * CAR.cg / L;   // braking leans the weight on the front
  const Nf = Math.max(0, weight * CAR.rear / L - move) * (lame && c.lost < 2 ? 0.7 : 1), Nr = Math.max(0, weight * CAR.front / L + move) * (c.lost > 1 ? 0.7 : 1);
  const slow = Math.max(3, Math.abs(c.vx)), sign = c.vx < -0.3 ? -1 : 1;
  const af = Math.atan2(c.vy + CAR.front * c.r, slow) - c.steer * sign, ar = Math.atan2(c.vy - CAR.rear * c.r, slow);
  
  // The player's own brake is weakened while the car slides, down to 15 % from about 11 degrees, or it would swing the tail round.
  const ease = c.vx > 6 && !input.hand ? clamp(1.15 - Math.abs(beta) * HELP.ease, 0.15, 1) : 1;
  const stop = reverse ? 0 : input.brake * CAR.brake * ease, rolling = clamp(c.vx * 4, -1, 1);
  const wantF = drive * 0.45 - rolling * stop * 0.68, wantR = drive * 0.55 - rolling * (stop * 0.32 + (input.hand ? CAR.hand : 0));
  // Each axle has mu * N to use. What pulling or braking takes is gone from turning.
  const axle = (N, wanted, slip) => {
    const all = mu * N; if (all < 1) return [0, 0, 1];
    const fx = clamp(wanted, -all * 0.96, all * 0.96), left = Math.sqrt(Math.max(0, 1 - (fx / all) ** 2));
    return [fx, -all * tyre(slip) * Math.max(input.hand ? 0.22 : HELP.keep, left) * Math.min(1, speed / 1.2), Math.abs(wanted) / all];
  };
  const [fxF, fyF, useF] = axle(Nf, wantF, af), [fxR, fyR, useR] = axle(Nr, wantR, ar);
  c.spin += ((drive > 0 ? clamp(Math.max(useF, useR) - 1, 0, 1) : 0) - c.spin) * DT * 10;
  const cs = Math.cos(c.steer), sn = Math.sin(c.steer);
  const slope = -CAR.mass * G * Math.sin(Math.atan(c.pitch)) * (c.air > 0 ? 0 : 1), side = CAR.mass * G * Math.sin(Math.atan(c.roll)) * (c.air > 0 ? 0 : 1);
  const held = c.air > 0 ? 0 : hold + holdV * speed + CAR.roll + (lame ? 1400 + 190 * speed : 0),   // the bare hub drags
     vs = Math.max(0.4, speed);
  const Fx = fxF * cs - fyF * sn + fxR + slope - CAR.drag * c.vx * Math.abs(c.vx) - held * c.vx / vs;
  const Fy = fyF * cs + fxF * sn + fyR + side - held * c.vy / vs;
  let turnF = CAR.front * (fyF * cs + fxF * sn) - CAR.rear * fyR;
  // The help catches a spin: turning much faster than the road could ask for is slowed down, except
  // on the handbrake, which is there to throw the tail round.
  const mostTurn = 1.5 * mu * G / Math.max(6, speed), tooFast = Math.abs(c.r) - mostTurn;
  if (!input.hand && c.air <= 0 && speed > 6 && tooFast > 0) turnF -= Math.sign(c.r) * tooFast * CAR.inertia * 5;
  // And it steadies the car: the turn the thumb asked for, not the one a slide would make of it.
  if (aim !== null && c.air <= 0) turnF += (aim - c.r) * CAR.inertia * HELP.steady;
  const ax = Fx / CAR.mass, ay = Fy / CAR.mass;
  c.vx += (ax + c.vy * c.r) * DT; c.vy += (ay - c.vx * c.r) * DT; c.r += turnF / CAR.inertia * DT;
  c.ax += (ax - c.ax) * DT * 9; c.ay += (ay - c.ay) * DT * 9;
  if (speed < 1.5 && !input.gas && !reverse) { const f = 1 - 4 * DT; c.vx *= f; c.vy *= f; }
  if (speed < 2.5) { c.vy *= 1 - 6 * DT; c.r *= 1 - 5 * DT; }
  if (c.air > 0.05) c.r *= 1 - 3 * DT;   // a jump does not turn into a spin
  c.slide = c.air > 0 ? 0 : clamp(Math.abs(Math.atan2(c.vy - CAR.rear * c.r, slow)) * 2.2, 0, 1) * clamp(speed / 8, 0, 1);

  // ---- Moving ----
  const sin = Math.sin(c.h), cos = Math.cos(c.h);
  c.x += (c.vx * sin + c.vy * cos) * DT; c.z += (-c.vx * cos + c.vy * sin) * DT; c.h += c.r * DT;
  c.wheel += c.vx / 0.32 * DT;
  c.at = stage.onRoad(c.x, c.z, c.at.i);
  bump(stage, c);

  // ---- Up and down: the car follows the ground until it falls away faster than the car does ----
  const y = stage.height(c.x, c.z, c.at), before = c.up;
  c.up -= G * DT; const fall = c.y + c.up * DT;
  if (fall > y + 0.0005) { c.y = fall; c.air += DT; c.load += (0 - c.load) * DT * 25; } else {
    if (c.air > 0.12) c.landed = Math.max(0, (y - c.y) / DT - c.up);
    c.up = clamp((y - c.y) / DT, -9, 9); c.y = y; c.air = 0;
    const g = clamp(1 + (c.up - before) / DT / G, 0.25, 1.9); c.load += (g - c.load) * DT * 14;
  }
  c.turnNo = (c.turnNo + 1) % 4;
  if (c.air <= 0 && !c.turnNo) tilt(stage, c, DT * 56);
}

// Trees and stones: the car is three circles in a row. A hit stops the speed into the trunk, turns
// the car by where it hit, and breaks it there.
function bump(stage, c) {
  const sin = Math.sin(c.h), cos = Math.cos(c.h);
  for (const t of stage.around(c.at.i)) {
    if (Math.abs(t.x - c.x) > 4 || Math.abs(t.z - c.z) > 4) continue;
    for (const along of [1.35, 0, -1.35]) {
      const dx = c.x + sin * along - t.x, dz = c.z - cos * along - t.z, d = Math.hypot(dx, dz), deep = t.r + 0.88 - d;
      if (deep <= 0 || d < 1e-6) continue;
      const nf = (dx * sin - dz * cos) / d, nr = (dx * cos + dz * sin) / d;   // away from the trunk, in the car's directions
      c.x += dx / d * deep; c.z += dz / d * deep;
      const into = c.vx * nf + (c.vy + c.r * along) * nr;
      if (into >= 0) continue;
      c.vx -= 1.2 * into * nf; c.vy -= 1.2 * into * nr; c.r = clamp(c.r - into * nr * along * 0.45, -2.5, 2.5);
      if (into < -0.8) c.hit = Math.max(c.hit, -into);
      breakCar(c, -into, -nr * 0.88, nf * 0.88 - along, nr, -nf);
    }
  }
}
