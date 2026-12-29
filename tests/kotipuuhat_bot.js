// The playing bot for Kotipuuhat's tests. It uses the same stick and the same chores as a player.
function botWalk(g, dirty, max) {
  const banned = new Set(), end = g.t + max;
  while (g.t < end && !g.over) {
    // The nearest place to stand from where the tool reaches something dirty.
    const f = field(g, [cellAt(g, g.x, g.z)]), order = [...g.free.keys()].filter(i => g.free[i] && f[i] < 1e8).sort((p, q) => f[p] - f[q]); let S = -1, D = -1, left = false;
    for (let i = 0; i < g.dust.length; i++) if (dirty(i)) { left = true; break; }
    if (!left) return true;
    for (const q of order) { near(g, cx_(g, q), cz_(g, q), 0.86, (i, d) => { if (D < 0 && d > 0.45 && dirty(i) && !banned.has(q * 1e5 + i) && sees(g, cx_(g, q), cz_(g, q), i)) { S = q; D = i; } }); if (D >= 0) break; }
    if (D < 0) return false;
    const to = field(g, [S]);
    for (let n = 0; n < 900 && !g.over && dirty(D) && Math.hypot(cx_(g, S) - g.x, cz_(g, S) - g.z) > 0.08; n++) { const p = to[cellAt(g, g.x, g.z)] === 0 ? [cx_(g, S), cz_(g, S)] : downhill(g, to, g.x, g.z), d = Math.hypot(p[0] - g.x, p[1] - g.z) || 1; step(g, (p[0] - g.x) / d, (p[1] - g.z) / d); }
    for (let n = 0; n < 45 && !g.over && dirty(D); n++) { const x = cx_(g, D) - g.x, z = cz_(g, D) - g.z, d = Math.hypot(x, z) || 1; step(g, x / d * 0.4, z / d * 0.4); }
    if (dirty(D)) banned.add(S * 1e5 + D);
  }
  return false;
}
function botGo(g, b, r) { const s = spot(g, b), f = field(g, [cellAt(g, ...s)]); for (let n = 0; n < 60 * 60 && away(b, g.x, g.z) > r && !g.over; n++) { const p = downhill(g, f, g.x, g.z), d = Math.hypot(p[0] - g.x, p[1] - g.z) || 1; step(g, (p[0] - g.x) / d, (p[1] - g.z) / d); } return away(b, g.x, g.z) <= r; }
function botTidy(g) {
  for (let n = 0; n < 200 && !g.over; n++) {
    const floor = g.things.filter(q => q.s === 0).sort((a, b) => Math.hypot(a.x - g.x, a.z - g.z) - Math.hypot(b.x - g.x, b.z - g.z)), mine = held(g);
    if (mine.length && (mine.length >= best(g, 'kori').cap || !floor.length)) { if (!botGo(g, placeOf(g, mine[0].k), 0.6)) return false; for (let k = 0; k < 40; k++) step(g, 0, 0); }
    else if (floor.length) { const q = floor[0]; botGo(g, [q.x, q.z, q.x, q.z], 0.4); step(g, 0, 0); } else return true;
  }
  return g.over || g.things.every(q => q.s === 3 || q.s === 2);
}
function botChores(g) {   // every close-up chore of the home; tells how many moves they took
  const Y = HOMES[g.y]; let moves = 0;
  const at = (s, b) => { if (g.over) return false; if (!botGo(g, b, 0.45)) throw new Error('no way to ' + s.k); enter(g, s); return true; };
  g.rugs.forEach((d, n) => { if (rugLeft(d) > 0 && at({ k: 'rug', n }, Y.rugs[n])) while (!g.over && rugLeft(d) > 0 && moves++ < 900) { const i = d.indexOf(Math.max(...d)); whack(g, (i % RX + 0.5) / RX, (Math.floor(i / RX) + 0.5) / RZ); } leave(g); });
  g.tops.forEach((t, n) => { if (topLeft(t) > 0 && at({ k: 'top', n }, t.b)) { const [x0, z0, x1, z1] = t.b; for (let k = 0; k < 6 && !g.over && topLeft(t) > 0; k++) for (let z = z0 + 0.06; z < z1 && !g.over; z += 0.12, moves++) wipe(g, x0, z, x1, z); } leave(g); });
  const box = kind => boxOf(Y.solid.find(s => s[0] === kind));
  if (g.dishes.some(q => !q.s) && at({ k: 'dishes', n: 0 }, box('tiskikone'))) { g.dishes.forEach((q, n) => { moves++; shelve(g, n, q.k); }); } leave(g);
  if (nextWash(g) && at({ k: 'wash', n: 0 }, box('pyykki'))) { let q; while ((q = nextWash(g)) && !g.over) { moves++; fold(g, [...folds(q)].find(f => mayFold(q, f))); } } leave(g);
  return moves;
}
// first: seconds of mopping over everything before the vacuum comes out.
function botHome(y, own, seed, first) {
  const g = newRound(y, own, seed), log = {}, mark = k => { log[k] = Math.round(g.t); };
  if (first) { g.mop = true; botWalk(g, i => g.dust[i] + g.dirt[i] > 0 && !g.cover[i], first); mark('first'); }
  for (let round = 0; round < 6 && !g.over; round++) {
    g.mop = false; botTidy(g); mark('things'); botWalk(g, i => g.dust[i] > 0 && !g.cover[i], 900); mark('dust');
    g.mop = true; botWalk(g, i => g.dirt[i] > 0 && !g.cover[i], 900); mark('dirt'); log.moves = botChores(g); mark('chores');
  }
  return { y, t: Math.round(g.t), log, over: g.over, share: +share(g).toFixed(3), paid: g.paid };
}
// The whole floor under the mop from every spot and side, everything else out of the way.
function mopAll(g, passes) {
  g.mop = true; if (g.child) g.child.left = 0; g.things.forEach(q => { q.s = 3; }); covers(g);
  for (let p = 0; p < passes; p++) g.free.forEach((f, i) => { if (!f || i % 2) return; for (let a = 0; a < 8; a++) { g.x = cx_(g, i); g.z = cz_(g, i); g.a = a * TAU / 8; g.v = 1; for (let n = 0; n < 4; n++) step(g, Math.sin(g.a), Math.cos(g.a)); } });
}
