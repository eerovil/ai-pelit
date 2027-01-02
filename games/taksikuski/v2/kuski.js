// Taksikuski v1: the player's taxi and the judge who watches how it is driven.
// The car: x, z, h heading, v metres a second forward, turn = how far the wheels are turned.
'use strict';

const TOP = 72 / 3.6, AXLES = 2.7;

// stick: x -1..1 to the right, y -1..1 up. Up asks for a speed, and the car goes to it and keeps it;
// let go and it rolls to a stop, down brakes, and held down at a standstill it backs up.
function makeTaxi(town) { const p = legPose(town.nodes[0], 1, 12); return { ...p, came: 1, v: 0, turn: 0, yaw: 0, acc: 0, back: 0, brake: false, hit: 0, at: locate(town, p.x, p.z, p.h), plan: 1 }; }
function stepTaxi(town, c, stick, dt) {
  const up = clamp((stick.y - 0.1) / 0.85, 0, 1), down = clamp((-stick.y - 0.15) / 0.75, 0, 1), was = c.v;
  c.back = down > 0.3 && c.v < 0.1 ? c.back + dt : down > 0.3 && c.v < 0 ? 1 : 0;
  if (down) c.v = c.back > 0.35 ? Math.max(-2.5, c.v - 2 * dt) : c.v > 0 ? Math.max(0, c.v - (3 + 6 * down) * dt) : Math.min(0, c.v + 4 * dt);
  else if (c.v < 0) c.v = Math.min(0, c.v + 5 * dt);
  else { const want = TOP * up; c.v = want > c.v ? Math.min(want, c.v + 4.2 * (1 - c.v / 34) * dt) : Math.max(want, c.v - (up ? 2.6 : 3.2) * dt); }
  c.brake = down > 0 && c.back <= 0.35 || !up;
  // The faster it goes the less the wheels turn: 6 m/s2 to the side at most.
  const most = Math.min(0.62, Math.atan(AXLES * 6 / Math.max(1, c.v * c.v))), x = clamp(stick.x / 0.75, -1, 1);
  c.turn += clamp(Math.sign(x) * Math.abs(x) ** 1.4 * most - c.turn, -3.2 * dt, 3.2 * dt);
  c.yaw = c.v / AXLES * Math.tan(c.turn);
  const at = c.at;
  // With the thumb in the middle the car settles straight along its lane.
  if (Math.abs(stick.x) < 0.12 && at.road && c.v > 1) {
    const off = at.lat > -0.4 ? clamp((LANE - at.lat) * 0.09, -0.12, 0.12) : 0, d = wrap(at.d * Math.PI / 2 + off - c.h);
    if (Math.abs(d) < 0.5) c.yaw += clamp(d * 2.2, -0.5, 0.5);
  }
  c.h = wrap(c.h + c.yaw * dt); c.x += Math.sin(c.h) * c.v * dt; c.z -= Math.cos(c.h) * c.v * dt;
  if (keepOut(town, c) > 0.005) { const into = Math.abs(Math.sin(2 * c.h)); if (Math.abs(c.v) > 3 && into > 0.3) c.hit = Math.abs(c.v) * into; c.v *= 1 - Math.min(1, dt * (1 + 6 * into)); }
  c.acc = (c.v - was) / dt; c.at = locate(town, c.x, c.z, c.h);
}

// ---- The judge ----
// Every breach has its name, its fine in euros, and three serious ones take the licence.
const RULES = {
  puna: ['Ajoit päin punaista', 40, true], ihminen: ['Osuit jalankulkijaan', 60, true], hurja: ['Törkeä ylinopeus', 40, true],
  nopeus: ['Ylinopeus', 10], suojatie: ['Et antanut jalankulkijan mennä', 20], oikea: ['Et väistänyt oikealta tulevaa', 20], vastaan: ['Et väistänyt vastaantulijaa', 20], etuajo: ['Et väistänyt etuajo-oikeutettua', 20], stop: ['Et pysähtynyt STOP-merkille', 15],
  puoli: ['Ajoit väärällä puolella', 10], yksi: ['Ajoit kiellettyyn suuntaan', 20], kavely: ['Ajoit jalkakäytävällä', 10], kolari: ['Kolari', 20],
};
const OVER = 5, FAR_OVER = 20;   // km/h over the limit before it is noticed, and before it is serious
const red = light => light === 'puna' || light === 'punakelta';
const makeJudge = () => ({ entry: null, still: 0, limit: 40, stood: false, fast: 0, hurja: 0, told: false, toldFar: false, oneway: 0, wrong: 0, kerb: 0, calm: 0, zebra: 9 });

// The cars coming to the crossing n so close that one going in from d may have to let them go first.
const coming = (T, n, d) => comers(T, n).filter(o => o.d !== d && o.v > 1.5 && o.far < o.v * 1.5 && !(n.kind === 'valot' && lightOf(n, o.d, T.t) !== 'vihrea'));
// Is a car the taxi should have let go still waiting for it? Not once it is past the middle, has a red light,
// or stands for some other reason; one that the taxi itself stands in the way of is.
function unserved(T, n, c, o, still) {
  const car = o.car; if (car.d !== o.d || nextNode(car.n, car.d) !== n) return false;
  if (car.in) return car.s < move(car.d, car.e).len / 2 || inWay(car, c);
  return !(n.kind === 'valot' && lightOf(n, car.d, T.t) !== 'vihrea') && (still < 1.5 || inWay(car, c));
}

// Looks at the last step and returns the breaches in it, in the order they happened.
function judge(J, T, c, dt) {
  const found = [], at = c.at, kmh = Math.abs(c.v) * 3.6, t = T.t;
  // Coming out of a crossing tells which way the car went, and so whom it should have let go first.
  if (at.road && J.entry && at.n === J.entry.n && at.s > 0.5 && at.s < 9) {
    const { n, d, others } = J.entry, e = at.d; J.entry = null;
    const o = e !== (d + 2) % 4 && others.find(o => mustYield(n, d, e, o.d, o.e) && touches(d, e, o.d, o.e));
    if (o) found.push(n.kind === 'karki' && d % 2 !== o.d % 2 ? 'etuajo' : o.d === (d + 3) % 4 ? 'oikea' : 'vastaan');
  }
  // Who stops over the line and lets the others go has given way: what counts is who is coming when it sets off again.
  J.still = Math.abs(c.v) < 0.5 ? J.still + dt : 0;
  if (J.entry && J.still) { const { n, d, others } = J.entry, now = coming(T, n, d); J.entry.others = [...now, ...others.filter(o => !now.some(q => q.car === o.car) && unserved(T, n, c, o, J.still))]; }
  // Going into a crossing: the car's nose passes the line.
  if (at.road) {
    J.limit = at.road.limit;
    const nose = LEG - at.s - NOSE;
    if (nose < 7 && nose > -1 && c.v < 0.5) J.stood = true;
    if (nose > 8) J.stood = false; if (nose > 1 && at.s > 0.5) J.entry = null;
    if (nose <= 0 && c.v > 0 && !J.entry && at.lat > -HALF) {
      const n = at.to, l = lightOf(n, at.d, t);
      J.entry = { n, d: at.d, red: n.kind === 'valot' && red(l), others: coming(T, n, at.d) }; c.came = at.d;
      if (n.kind === 'karki' && n.stop && at.d % 2 !== n.main && !J.stood) found.push('stop');
    }
    // Stopping a little over the line is forgiven.
    if (J.entry && J.entry.red && nose < -1.2 && red(lightOf(J.entry.n, J.entry.d, t))) { J.entry.red = false; found.push('puna'); }
  }
  // A pedestrian crossing: whoever is on it or has waited a moment goes first.
  const gap = at.road && at.road.zebra ? ZEBRA - 1.5 - at.s - NOSE : 99;
  if (gap <= 0 && J.zebra > 0 && J.zebra < 3 && c.v > 1 && T.people.some(p => walkerAhead(p, at.road, at.d) && !(p.state === 'odottaa' && p.t > -2))) found.push('suojatie');
  J.zebra = gap;
  for (const p of T.people) if (p.state !== 'poissa' && !p.hurt) {
    const q = walkerPose(p), dx = q.x - c.x, dz = q.z - c.z, f = dx * Math.sin(c.h) - dz * Math.cos(c.h), r = dx * Math.cos(c.h) + dz * Math.sin(c.h);
    if (Math.abs(f) < NOSE + 0.3 && Math.abs(r) < 1.2) { if (Math.abs(c.v) > 1) { found.push('ihminen'); p.hurt = 2.5; } c.v = 0; }
  }
  // Speed: a moment over is forgiven.
  const over = kmh - J.limit;
  J.fast = over > OVER ? J.fast + dt : 0; J.hurja = over > FAR_OVER ? J.hurja + dt : 0;
  if (J.hurja > 0.8 && !J.toldFar) { J.toldFar = J.told = true; found.push('hurja'); } else if (J.fast > 1.5 && !J.told) { J.told = true; found.push('nopeus'); }
  if (over < 1) J.told = J.toldFar = false;
  // The side of the street, a one-way street the wrong way, the pavement.
  const moving = c.v > 1.5, bad = at.road && moving && at.s > 4 && at.s < LEG - 4;
  J.oneway = bad && !at.legal ? J.oneway + dt : 0; if (J.oneway > 0.8) { J.oneway = -6; found.push('yksi'); }
  J.wrong = bad && at.legal && !at.road.way && at.lat < -0.7 ? J.wrong + dt : 0; if (J.wrong > 1.3) { J.wrong = -5; found.push('puoli'); }
  J.kerb = bad && Math.abs(at.lat) > HALF + 0.3 ? J.kerb + dt : 0; if (J.kerb > 0.7) { J.kerb = -5; found.push('kavely'); }
  // Another car.
  J.calm = Math.max(0, J.calm - dt);
  for (const o of T.cars) {
    const dx = o.x - c.x, dz = o.z - c.z; if (dx * dx + dz * dz > 30) continue;
    for (const a of [-1.2, 1.2]) for (const b of [-1.2, 1.2]) {
      const x = o.x + Math.sin(o.h) * b - c.x - Math.sin(c.h) * a, z = o.z - Math.cos(o.h) * b - c.z + Math.cos(c.h) * a, far = Math.hypot(x, z) || 1;
      if (far >= 1.8) continue;
      const mine = (x * Math.sin(c.h) - z * Math.cos(c.h)) / far * c.v;
      c.x -= x / far * (1.8 - far); c.z -= z / far * (1.8 - far);
      if (mine > 1.2 && !J.calm) { found.push('kolari'); c.hit = mine; J.calm = 3; }
      if (mine > 0) c.v *= 0.3; if (o.v > 1) o.v *= 0.3;
    }
  }
  return found;
}
