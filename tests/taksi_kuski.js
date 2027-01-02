// A driver for Taksikuski's tests: follows the navigator's route by the rules. style: { over: km/h over
// the limit, blind: true looks at nothing but the road }.
function botStick(style = {}) {
  const c = G.taxi, at = c.at; let want = ((at.road ? at.road.limit : G.J.limit) / 3.6) * 0.95 + (style.over || 0) / 3.6, gap = 99;
  // Where to steer: a point of the route a little ahead.
  const r = G.route, look = 4 + c.v * 0.45; let aim = null;
  if (at.road) { const s = at.s + look, t = r && r.turns[0]; aim = s <= LEG || !t || (G.goal && !t) ? legPose(at.n, at.d, Math.min(s, LEG + 20)) : movePose(t.n, t.d, t.e, Math.min(s - LEG, move(t.d, t.e).len)); if (t) bot.t = t; }
  else if (bot.t) { const t = bot.t, m = move(t.d, t.e); let b = 0, far = 1e9; for (let s = 0; s <= m.len; s += 0.5) { const p = movePose(t.n, t.d, t.e, s), q = Math.hypot(p.x - c.x, p.z - c.z); if (q < far) { far = q; b = s; } } const s = b + look; aim = s <= m.len ? movePose(t.n, t.d, t.e, s) : legPose(t.n, t.e, s - m.len); if (turnOf(t.d, t.e)) want = Math.min(want, 5); }
  if (at.road && at.to) {
    const t = r && r.turns[0], far = LEG - at.s - NOSE - 1, turning = t && turnOf(t.d, t.e), e = t ? t.e : at.d;
    if (turning) want = Math.min(want, Math.sqrt(25 + 5 * Math.max(0, far)));
    if (!style.blind && far > -0.9) { const go = mayEnter(G.T, { d: at.d, e, v: c.v, wait: bot.wait, pace: 0.9, n: at.n }, at.to, far, null); bot.wait = far < 3 && c.v < 0.4 ? bot.wait + DT : 0; if (!go) gap = Math.min(gap, far); }
    const z = ZEBRA - 2 - at.s - NOSE; if (!style.blind && at.road.zebra && z > -1 && G.T.people.some(p => walkerAhead(p, at.road, at.d))) gap = Math.min(gap, z);
  }
  if (G.goal && at.road && at.n === G.goal.n && at.d === G.goal.d && at.s < G.goal.s + 5) gap = Math.min(gap, G.goal.s - at.s + 0.5);
  if (!G.goal) gap = 0;
  for (let k = 3; k < 8 + c.v * c.v / 5; k += 1.5) { const p = { x: c.x + Math.sin(c.h) * k, z: c.z - Math.cos(c.h) * k }; if (G.T.cars.some(o => near(p, o))) { gap = Math.min(gap, k - NOSE - 1.5); break; } }
  const v = Math.min(want, Math.sqrt(5 * Math.max(0, gap - 0.4)));
  const y = v < 0.2 ? -0.6 : v < c.v - 1 ? -0.35 : 0.1 + 0.85 * v / TOP;
  if (!aim) return { x: 0, y };
  const a = wrap(Math.atan2(aim.x - c.x, -(aim.z - c.z)) - c.h), turn = Math.atan(2 * AXLES * Math.sin(a) / look), most = Math.min(0.62, Math.atan(AXLES * 6 / Math.max(1, c.v * c.v)));
  const u = clamp(turn / most, -1, 1); return { x: Math.sign(u) * Math.abs(u) ** (1 / 1.4) * 0.75, y };
}
const bot = { t: null, wait: 0 };
// Drives a whole shift at once and tells how it went.
function driveShift(seed, style = {}) {
  newShift(seed); mode = 'ajo'; bot.t = null; bot.wait = 0; navigate(); const log = []; let still = 0, worst = 0, jam = 0; const waits = new Map();
  for (let i = 0; i < 60 * 420 && mode === 'ajo'; i++) {
    const n = G.fines.length, x = G.taxi; stepShift(botStick(style)); if (G.fines.length > n) log.push([G.fines[n], Math.round(G.time), Math.round(x.x), Math.round(x.z), x.at.node ? 'box' : `d${x.at.d} s${Math.round(x.at.s)} lat${x.at.lat.toFixed(1)}`]);
    still = Math.abs(x.v) < 0.3 ? still + DT : 0; worst = Math.max(worst, still);
    for (const c of G.T.cars) { const w = c.v < 0.2 ? (waits.get(c) || 0) + DT : 0; waits.set(c, w); jam = Math.max(jam, w); }
  }
  return { money: G.money, done: G.done, serious: G.serious, why: G.why, worst: Math.round(worst), jam: Math.round(jam), log };
}
