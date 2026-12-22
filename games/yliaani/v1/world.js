'use strict';
// Yliääni v1: the rules in plain numbers, no drawing. The jet flies along a winding valley: `s` is
// metres flown, `x` metres off the valley's centre line and `y` metres above the ground.
const TAU = Math.PI * 2;
const HALF = 22, YMIN = 1.6, YMAX = 26;          // where the jet may be
const MACH = 122.5, VMAX = 210, V0 = 95;         // speeds in m/s; the HUD shows ten times that as km/h
const T0 = 30, TMAX = 40;                        // the clock at the start, and the most it holds
const CHUNK = 70, AHEAD = 480, BEHIND = 40;      // the course is made a chunk at a time
const ZONE = 3500, ZONES = ['Pellot', 'Kaupunki', 'Talvikylä', 'Kanjoni'];
const LEAD = 28;                                 // the shock breaks things this far ahead, where the player sees it
const PUSH = 13;                                 // how hard a bend pushes outward: about 7 m/s in a sharp one
const JET = 1.2, NEAR = 4.5;                     // the jet's own radius; how close a squeeze must be
// What breaks: height, half width, points.
const SOFT = {
  paali: { h: 2.4, r: 1.3, p: 10 }, lato: { h: 7, r: 4, p: 40 }, torni: { h: 12, r: 2.6, p: 50 },
  auto: { h: 1.9, r: 1.6, p: 15 }, lasi: { h: 9, r: 3.4, p: 40 }, lumiukko: { h: 3.4, r: 1.2, p: 10 },
  iglu: { h: 3.2, r: 3.2, p: 30 }, kaktus: { h: 4.4, r: 1, p: 10 },
};
const SOFT_IN = [['paali', 'lato', 'torni'], ['auto', 'lasi', 'lasi'], ['lumiukko', 'iglu', 'lato'], ['kaktus', 'torni', 'auto']];
const HANGS = { kansi: true, portti: true };     // these leave the ground free
const POST_IN = ['mylly', 'masto', 'kuusi', 'paasi'], WIDE_IN = ['siilo', 'talo', 'jaa', 'paasi'];

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rng = a => () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
// The valley's centre line, one bend after another, how sharply it bends (right is plus), and the
// ground's height along it.
const centre = s => 55 * Math.sin(s / 110) + 70 * Math.sin(s / 430) + 10 * Math.sin(s / 53);
const bend = s => (centre(s + 20) - 2 * centre(s) + centre(s - 20)) / 400;
const ground = s => 5 * Math.sin(s / 260) + 2 * Math.sin(s / 115);
const zoneAt = s => Math.floor(Math.max(0, s) / ZONE) % ZONES.length;

function newGame(seed) {
  const g = { seed, s: 0, x: 0, y: 9, tx: 0, ty: 9, vx: 0, vy: 0, v: V0, left: T0, t: 0, phase: 'fly', score: 0,
    combo: 0, comboT: 0, best: 0, smashed: 0, nears: 0, booms: 0, crashes: 0, safe: 0, sonic: false, top: V0,
    lane: 0, made: 0, objs: [], fx: [] };
  build(g);
  return g;
}

// ---- The course ----
function soft(k, s, x) { return Object.assign({ k, s, x, gone: false, soft: true }, SOFT[k]); }
function solid(k, s, x, w, y0, y1, d) { return { k, s, x, w, y0, y1, d, soft: false, hit: false, done: false }; }
// Now and then the way goes over or under: a wall right across to fly over, and often a gate two chunks
// later that is open only near the ground.
const RISE = 7;
function hurdle(seed, i) {
  const n = Math.floor(i / RISE), r = rng(seed * 6151 + n * 92821), at = Math.floor(r() * 4), both = r() < 0.6;
  return n < 1 ? '' : i % RISE === at ? 'over' : i % RISE === at + 2 && both ? 'under' : '';
}
// Every chunk leaves a lane open at ground level, round g.lane, at least 10 m wide. In a bend it pulls
// to the inside, so the way through cuts the corner.
function chunk(g, i) {
  const r = rng(g.seed * 7919 + i * 104729), s0 = i * CHUNK, z = zoneAt(s0), hard = clamp(s0 / 9000, 0, 1), out = [];
  const lane = g.lane = clamp(g.lane + (r() - 0.5) * (10 + 8 * hard) + 0.7 * (14 * clamp(bend(s0 + 40) / 0.004, -1, 1) - g.lane), -14, 14);
  const small = SOFT_IN[z][0], big = () => SOFT_IN[z][1 + Math.floor(r() * 2)];
  let kind = i < 4 ? 'free' : ['posts', 'wide', 'bridge', 'free'][Math.floor(r() * (4 - 0.8 * hard))], at = s0 + 40;
  const gap = 9 - 2.5 * hard;                     // half the open lane
  // No bridge right before or after a wall, so there is room to climb and to come down.
  if (kind === 'bridge' && (hurdle(g.seed, i - 1) === 'over' || hurdle(g.seed, i + 1) === 'over')) kind = 'free';
  kind = hurdle(g.seed, i) || kind;
  if (kind === 'over') out.push(solid('muuri', at, 0, HALF + 14, 0, 6 + 2 * hard + r() * 2, 1.2));
  else if (kind === 'under') out.push(solid('portti', at, 0, HALF + 14, 9 - 1.5 * hard, YMAX + 5, 1.2));
  else if (kind === 'posts') {
    // Slim ones: one on each edge of the lane, so the way between them is the tempting one.
    for (const sd of [-1, 1]) {
      const x = lane + sd * (gap + 1.5 + r() * 2);
      out.push(solid(POST_IN[z], at + r() * 12, x, 1.4, 0, 24 + r() * 10, 1.4));
      const x2 = x + sd * (12 + r() * 6);
      if (Math.abs(x2) < HALF + 4) out.push(solid(POST_IN[z], at + r() * 16, x2, 1.4, 0, 22 + r() * 10, 1.4));
    }
  } else if (kind === 'wide') {
    for (const sd of [-1, 1]) {
      const w = 5 + r() * 3.5, x = lane + sd * (gap + w);
      if (Math.abs(x) - w < HALF + 3) out.push(solid(WIDE_IN[z], at + sd * r() * 6, x, w, 0, 12 + r() * 22, 5));
    }
  } else if (kind === 'bridge') {
    const y0 = 9.5 - 2 * hard, x0 = lane;
    out.push(solid('kansi', at, 0, HALF + 14, y0, y0 + 2.4, 3));
    for (const sd of [-1, 1]) for (let x = x0 + sd * (gap + 1.2); Math.abs(x) < HALF + 8; x += sd * 14) out.push(solid('pilari', at, x, 1.2, 0, y0, 1.8));
  }
  // Things to break: a row of small ones that draws a way, and big ones out to the sides.
  const n = 4 + Math.floor(r() * 4), dx = (r() - 0.5) * 2.4, sx = clamp(lane + (r() - 0.5) * 8, -18, 18);
  for (let k = 0; k < n; k++) out.push(soft(small, s0 + 4 + k * 8, sx + k * dx));
  for (let k = 0; k < 3; k++) out.push(soft(r() < 0.45 ? big() : small, s0 + r() * CHUNK, (r() < 0.5 ? -1 : 1) * (6 + r() * 22)));
  // Nothing breakable stands inside something solid.
  return out.filter(o => !o.soft || !out.some(b => !b.soft && !HANGS[b.k] && Math.abs(b.x - o.x) < b.w + o.r && Math.abs(b.s - o.s) < b.d + o.r)
    && !((kind === 'bridge' || kind === 'under') && o.h > 7 && Math.abs(o.s - at) < 8));
}
function build(g) {
  while (g.made * CHUNK < g.s + AHEAD) g.objs.push(...chunk(g, g.made++));
  g.objs = g.objs.filter(o => o.s > g.s - BEHIND);
}

// ---- Flying ----
const boomR = v => 10 + Math.max(0, v - MACH) * 0.25;                // the shock wave's reach
const lowness = y => clamp(1 - (y - 3) / 14, 0, 1);
const cruise = y => 88 + 28 * lowness(y);                                 // what the engine alone keeps up
const timeFor = s => 0.42 / (1 + (s / 7000) ** 2);                        // seconds one smash gives: less and less
const multOf = combo => Math.min(5, 1 + Math.floor(combo / 12));
// How far the point is from the solid's face, 0 inside it.
const faceGap = (o, x, y) => Math.hypot(Math.max(0, Math.abs(x - o.x) - o.w), Math.max(0, o.y0 - y, y - o.y1));

function smash(g, o, how) {
  o.gone = true; g.smashed++; g.combo++; g.comboT = 1.6; g.best = Math.max(g.best, g.combo);
  g.score += o.p * multOf(g.combo); g.v = Math.min(VMAX, g.v + 0.45);
  g.fx.push({ t: 'smash', o, how });
  return timeFor(g.s);
}
// One step of at most 1/60 s. What it meets is taken in the order the jet reaches it, against the
// clock at that very moment: a smash exactly at the end still counts, one after it does not.
function step(g, dt) {
  if (g.phase !== 'fly') return;
  const s0 = g.s, x0 = g.x, y0 = g.y, ds = g.v * dt;
  g.t += dt; g.safe = Math.max(0, g.safe - dt);
  if (g.comboT > 0 && (g.comboT -= dt) <= 0) g.combo = 0;
  // A bend pushes the jet toward its outer side, harder the faster it goes: the thumb holds it in.
  g.tx = clamp(g.tx - bend(g.s) * PUSH * g.v * dt, -HALF, HALF);
  // The jet chases the finger's spot.
  g.vx = clamp((g.tx - g.x) * 9, -62, 62); g.vy = clamp((g.ty - g.y) * 8, -40, 40);
  g.x += g.vx * dt; g.y += g.vy * dt; g.s += ds;
  const want = cruise(g.y);
  g.v += g.v < want ? Math.min(want - g.v, 24 * dt) : -Math.min(g.v - want, (2.2 + (g.v - want) * 0.11) * dt);
  const events = [];
  for (const o of g.objs) {
    if (o.soft) { const at = g.sonic ? Math.max(s0, o.s - LEAD) : o.s; if (!o.gone && o.s > s0 && at <= g.s) events.push([at, o]); }
    else if (!o.done && o.s - o.d <= g.s && o.s + o.d >= s0) events.push([Math.max(s0, o.s - o.d), o]);
  }
  events.sort((a, b) => a[0] - b[0]);
  let left = g.left;
  for (const [at, o] of events) {
    const f = (at - s0) / ds, x = x0 + (g.x - x0) * f, y = y0 + (g.y - y0) * f;
    if (f * dt > left + 1e-9) break;
    if (o.soft) {
      const far = Math.hypot(Math.max(0, Math.abs(x - o.x) - o.r), Math.max(0, y - o.h));
      if (g.sonic && far <= boomR(g.v)) left += smash(g, o, 'boom');
      else if (far < JET && o.s <= g.s) { left += smash(g, o, 'hit'); g.v -= 2; }
      continue;
    }
    o.gap = Math.min(o.gap ?? 99, faceGap(o, x, y), faceGap(o, g.x, g.y));
    if (o.gap < JET && !o.hit && !g.safe) {
      o.hit = true; g.crashes++; g.v = Math.min(g.v * 0.5, 75); g.combo = 0; g.comboT = 0; g.safe = 1.3;
      g.fx.push({ t: 'crash', o });
    }
    if (g.s > o.s + o.d) {
      o.done = true;
      // Grazed while still shaken from a crash pays nothing.
      if (!o.hit && !g.safe && o.gap >= JET && o.gap < NEAR) {
        g.nears++; g.v = Math.min(VMAX, g.v + 5 + 4 * (NEAR - o.gap) / (NEAR - JET)); g.score += 25 * multOf(g.combo);
        g.comboT = Math.max(g.comboT, 1.6);
        g.fx.push({ t: 'near', o, side: Math.sign(o.x - g.x) || 1 });
      }
    }
  }
  // Through the sound barrier: one big blast ahead and to the sides.
  if (!g.sonic && g.v >= MACH && left >= dt) {
    g.sonic = true; g.booms++; g.fx.push({ t: 'boom' });
    for (const o of g.objs) if (o.soft && !o.gone && o.s > g.s && o.s < g.s + 110 && Math.abs(o.x - g.x) < 34) left += smash(g, o, 'boom');
  } else if (g.sonic && g.v < MACH - 4) g.sonic = false;
  g.top = Math.max(g.top, g.v);
  g.left = Math.min(TMAX, left - dt);
  if (g.left <= 1e-9) { g.left = 0; g.phase = 'over'; }
  if (zoneAt(g.s) !== zoneAt(s0)) g.fx.push({ t: 'zone', name: ZONES[zoneAt(g.s)] });
  build(g);
}
function advance(g, dt) { const n = Math.max(1, Math.ceil(dt * 90)); for (let i = 0; i < n; i++) step(g, dt / n); }
function steer(g, dx, dy) { g.tx = clamp(g.tx + dx, -HALF, HALF); g.ty = clamp(g.ty + dy, YMIN, YMAX); }

// A pilot for the menu's backdrop and the tests: keeps to the open way and squeezes past.
// `err` metres of shaky hand, `eye` metres it looks ahead.
function autopilot(g, dt, err = 0, eye = 130) {
  const next = g.objs.filter(o => !o.soft && !HANGS[o.k] && o.k !== 'muuri' && o.s + o.d > g.s && o.s < g.s + eye).sort((a, b) => a.s - b.s);
  const across = g.objs.filter(o => (HANGS[o.k] || o.k === 'muuri') && o.s + o.d > g.s && o.s < g.s + eye * 0.7).sort((a, b) => a.s - b.s)[0];
  const row = next.filter(o => o.s < next[0].s + 24);
  let bestX = clamp(g.x, -HALF, HALF), bestC = 1e9;
  for (let x = -HALF; x <= HALF; x += 1) {
    const gap = Math.min(20, ...row.map(o => faceGap(o, x, 4)));
    let c = Math.abs(x - g.x) * 0.25 + (gap < 2.4 ? 100 - gap : gap < NEAR - 0.8 ? -6 : 0);
    for (const o of g.objs) if (o.soft && !o.gone && o.s > g.s && o.s < g.s + 60) c -= Math.abs(o.x - x) < 5 ? 0.5 : 0;
    if (c < bestC) { bestC = c; bestX = x; }
  }
  const n = Math.sin(g.t * 1.7) + Math.sin(g.t * 2.9 + 1);
  g.tx = clamp(bestX + err * n, -HALF, HALF); g.ty = clamp((!across ? 4.5 : HANGS[across.k] ? 4 : across.y1 + 2.6) + err * 0.4 * n, YMIN, YMAX);
}
