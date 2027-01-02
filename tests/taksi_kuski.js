// A driver for Taksikuski's tests: follows the navigator's route by the rules. style: { over: km/h over
// the limit, blind: true looks at nothing but the road }.
function botStick(style = {}) {
  const c = G.taxi, at = c.at; let want = ((at.road ? at.road.limit : G.J.limit) / 3.6) * 0.95 + (style.over || 0) / 3.6, gap = 99;
  // Where to steer: a point of the route a little ahead.
  const r = G.route, look = 4 + c.v * 0.45; let aim = null;
  if (at.road) { const s = at.s + look, t = r && r.turns[0]; aim = s <= LEG || !t ? legPose(at.n, at.d, Math.min(s, LEG + 20)) : movePose(t.n, t.d, t.e, Math.min(s - LEG, move(t.d, t.e).len)); if (t) bot.t = t; }
  else if (bot.t) { const t = bot.t, m = move(t.d, t.e); let b = 0, far = 1e9; for (let s = 0; s <= m.len; s += 0.5) { const p = movePose(t.n, t.d, t.e, s), q = Math.hypot(p.x - c.x, p.z - c.z); if (q < far) { far = q; b = s; } } const s = b + look; aim = s <= m.len ? movePose(t.n, t.d, t.e, s) : legPose(t.n, t.e, s - m.len); if (turnOf(t.d, t.e)) want = Math.min(want, 5); }
  if (at.node) bot.go = null;
  if (at.road && at.to) {
    const t = r && r.turns[0], far = LEG - at.s - NOSE - 1, turning = t && turnOf(t.d, t.e), e = t ? t.e : at.d;
    if (turning) want = Math.min(want, Math.sqrt(25 + 5 * Math.max(0, far)));
    if (!style.blind && far > -0.9) { if (amber(G.T, bot, at.to, at.d) && far > c.v * c.v / 7) bot.go = null;
      if (bot.go !== at.road || !bot.amber && far > c.v * c.v / 8 + (c.v < 0.5 ? -1 : 0.3)) bot.go = far < c.v * c.v / 6 + 5 && mayEnter(G.T, { d: at.d, e, v: c.v, wait: bot.wait, pace: 0.9, n: at.n }, at.to, far, null) ? at.road : null; bot.wait = far < 3 && c.v < 0.4 ? bot.wait + DT : 0; if (bot.go !== at.road) gap = Math.min(gap, far); }
    const z = ZEBRA - 2 - at.s - NOSE; if (!style.blind && at.road.zebra && z > -1 && G.T.people.some(p => walkerAhead(p, at.road, at.d))) gap = Math.min(gap, z);
  }
  if (G.goal && at.road && at.n === G.goal.n && at.d === G.goal.d && at.s < G.goal.s + 5) gap = Math.min(gap, G.goal.s - at.s + 0.5);
  if (!G.goal) gap = 0;
  for (let k = 3; k < 8 + c.v * c.v / 5; k += 1.5) { const p = { x: c.x + Math.sin(c.h) * k, z: c.z - Math.cos(c.h) * k }; if (G.T.cars.some(o => near(p, o))) { gap = Math.min(gap, k - NOSE - 1.5); break; } }
  const v = Math.min(want, Math.sqrt(5 * Math.max(0, gap - 0.4)));
  const y = v < 0.2 ? (c.v > 0.15 ? -0.6 : 0) : v < c.v - 1 ? -0.35 : 0.1 + 0.85 * v / TOP;
  if (!aim) return { x: 0, y };
  const a = wrap(Math.atan2(aim.x - c.x, -(aim.z - c.z)) - c.h), turn = Math.atan(2 * AXLES * Math.sin(a) / look), most = Math.min(0.62, Math.atan(AXLES * 6 / Math.max(1, c.v * c.v)));
  const u = clamp(turn / most, -1, 1); return { x: Math.sign(u) * Math.abs(u) ** (1 / 1.4) * 0.75, y };
}
const bot = { t: null, wait: 0, go: null };
// Drives a whole shift at once and tells how it went.
function driveShift(n, seed, style = {}) {
  newShift(n, seed); mode = 'ajo'; bot.t = null; bot.wait = 0; bot.go = null; navigate(); const log = []; let still = 0, worst = 0, jam = 0; const waits = new Map();
  for (let i = 0; i < 60 * 420 && mode === 'ajo'; i++) {
    const n = G.fines.length, x = G.taxi; stepShift(botStick(style)); if (G.fines.length > n) log.push([G.fines[n], Math.round(G.time), Math.round(x.x), Math.round(x.z), x.at.node ? 'box' : `d${x.at.d} s${Math.round(x.at.s)} lat${x.at.lat.toFixed(1)}`]);
    still = Math.abs(x.v) < 0.3 ? still + DT : 0; worst = Math.max(worst, still);
    for (const c of G.T.cars) { const w = c.v < 0.2 ? (waits.get(c) || 0) + DT : 0; waits.set(c, w); jam = Math.max(jam, w); }
  }
  return { stars: G.stars, money: G.money, done: G.done, serious: G.serious, worst: Math.round(worst), jam: Math.round(jam), log };
}
// An empty shift n whose clock shows t, for the judge's cases.
function empty(n, t = 0) { newShift(n, 1); mode = 'ajo'; G.T.cars = []; G.T.people = []; G.T.t = t; G.time = 999; G.taxi.h = 0; }
// The first leg whose crossing and street suit: f(node, d, road).
function find(f) { for (const a of G.town.nodes) for (let d = 0; d < 4; d++) if (a.arms[d] && f(nextNode(a, d), d, a.arms[d])) return { a, d, n: nextNode(a, d) }; return null; }
// Moves the taxi by hand over the crossing from leg (a, d) to e at v m/s and returns the judge's findings.
// The clock stands still. stop: seconds it first stands at the line.
function cross(leg, e, v = 6, stop = 0) {
  const { a, d, n } = leg, c = G.taxi, m = move(d, e).len, out = [], put = (p, v) => { Object.assign(c, p, { v }); c.at = locate(G.town, c.x, c.z, c.h); out.push(...judge(G.J, G.T, c, DT)); };
  for (let s = LEG - 14; s < LEG + m + 12; s += v * DT) {
    put(s <= LEG ? legPose(a, d, s) : s <= LEG + m ? movePose(n, d, e, s - LEG) : legPose(n, e, s - LEG - m), v);
    if (stop && s > LEG - NOSE - 2) { for (let k = 0; k < stop * 60; k++) put(legPose(a, d, s), 0); stop = 0; }
  }
  return out;
}
// Another car `far` metres from the crossing n, heading d and going on to e.
function other(n, d, e, far, v = 9) { const a = n.arms[(d + 2) % 4], from = a.a === n ? a.b : a.a, c = { n: from, d, e, in: false, s: LEG - far - NOSE, v, go: false, wait: 0, pace: 0.9 }; place(c); G.T.cars.push(c); return c; }
// Drives straight on the leg from s at v, lat metres right of the middle, for sec seconds; the traffic stands still.
function straight(leg, s, v, sec, lat = LANE) {
  const c = G.taxi, out = []; for (let k = 0; k < sec * 60; k++, s += v * DT) { const p = legPose(leg.a, leg.d, s), q = lat - LANE; Object.assign(c, { x: p.x + Math.cos(p.h) * q, z: p.z + Math.sin(p.h) * q, h: p.h, v }); c.at = locate(G.town, c.x, c.z, c.h); out.push(...judge(G.J, G.T, c, DT)); } return out;
}
// Drives to the crossing at v m/s, stops with the nose `over` metres past the line, waits while the traffic moves
// (until the car is through, or sec seconds) and goes on to e. Returns the findings, whom it had to mind, and if the car got through.
function giveWay(leg, e, car, over, sec = 0, v = 3) {
  const { a, d, n } = leg, c = G.taxi, m = move(d, e).len, out = []; let minded = false, t = 0;
  const step = (s, v) => { Object.assign(c, s <= LEG ? legPose(a, d, s) : s <= LEG + m ? movePose(n, d, e, s - LEG) : legPose(n, e, s - LEG - m), { v }); c.at = locate(G.town, c.x, c.z, c.h); stepTraffic(G.T, c, DT); out.push(...judge(G.J, G.T, c, DT)); minded = minded || !!(G.J.entry && G.J.entry.others.length); };
  const stop = LEG - NOSE + over, through = () => car.n === n; let s = stop - over - 2;
  for (; s < stop; s += v * DT) step(s, v);
  for (; sec ? t < sec : t < 12 && !through(); t += DT) step(s, 0);
  const passed = through(); for (; s < LEG + m + 12; s += 6 * DT) step(s, 6);
  return [out, minded, passed];
}
