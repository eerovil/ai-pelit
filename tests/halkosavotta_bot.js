// A player for the rules of Halkosavotta: works through a whole order with step() and the game's own actions.
// skill 1 works well; less is sloppier. Returns the seconds of play, or throws where it got stuck.
window.botOrder = (g, skill = 1, slow = true) => {
  let T = 0, spin = 7; const luck = () => { spin = (spin * 16807) % 2147483647; return spin / 2147483647 - 0.5; };
  const tick = (x, z) => { step(g, x, z); T += STEP; if (T > 3600) throw Error('stuck at ' + JSON.stringify([g.x, g.z, g.on, g.at, parts(g)])); };
  const walk = (x, z, near) => { for (let n = 0; Math.hypot(x - g.x, z - g.z) > near; n++) { if (n > 5400) throw Error('cannot walk to ' + [x, z, g.x, g.z]); const a = Math.atan2(x - g.x, z - g.z) + (n % 240 > 180 ? (n % 480 > 240 ? 1.3 : -1.3) : 0); tick(Math.sin(a), Math.cos(a)); } };
  const over = () => { const Y = JOBS[g.y]; if (Y.river) { const m = (Y.river[0] + Y.river[1]) / 2; return z => (z - m) * (g.z - m) < 0; } return () => false; };
  const go = (x, z, near) => { const Y = JOBS[g.y]; if (over()(z)) { const [a, b] = Y.river, up = z < g.z; walk(roadX(Y, a), up ? b + 1.2 : a - 1.2, 0.7); walk(roadX(Y, a), up ? a - 1.2 : b + 1.2, 0.7); } walk(x, z, near); };
  const steer = (x, z, near, stop) => {
    for (let n = 0; Math.hypot(x - g.tr.x, z - g.tr.z) > near; n++) {
      if (stop && stop()) return; if (n > 7200) throw Error('cannot drive to ' + [x, z, g.tr.x, g.tr.z]);
      let a = Math.atan2(x - g.tr.x, z - g.tr.z); const off = wrap(a - g.tr.a); if (Math.abs(off) > 1.6) a = g.tr.a + Math.sign(off || 1) * 1.5;
      if (n % 600 > 520) a = g.tr.a + Math.PI;
      const bump = slow && load(g).length && bumps(JOBS[g.y]).some(([bx, bz]) => Math.hypot(bx - g.tr.x, bz - g.tr.z) < 3.2 || Math.hypot(bx - g.tr.kx, bz - g.tr.kz) < 3.2), m = bump ? 0.5 : 1;
      tick(Math.sin(a) * m, Math.cos(a) * m);
    }
  };
  const halt = () => { for (let i = 0; i < 60 && !still(g); i++) tick(0, 0); };
  const along = (z1, stop) => { const Y = JOBS[g.y]; for (let k = 0; k < 60; k++) { const z = g.tr.z, dir = Math.sign(z1 - z); if (Math.abs(z1 - z) < 1.5 || (stop && stop())) return; const to = Math.abs(z1 - z) < 3 ? z1 : z + dir * 3; steer(roadX(Y, clamp(to, 3, 33)), clamp(to, 3, 33), 1.2, stop); } };
  const work = k => { const [s] = YARDJOBS[k]; go(...front(s), 0.8); const d = act(g); if (!d || d.k !== k) throw Error('no ' + k + ' here: ' + JSON.stringify(d)); };
  const saw = () => { const tool = best(g, 'saha'); for (let n = 0; g.at && cutting(g) && n < 9000; n++) { const o = cutting(g), was = o; if (g.at.k === 'saw' && g.horse.cut === 0) slide(g, T_ * (1 + luck() * (1 - skill) * 1.2) - g.horse.pos); if (tool.motor) press(g, 0.95, STEP); else stroke(g, 14, 120); T += STEP; if (g.at && g.at.k === 'fell' && g.at.ph === 'fall') return; if (!g.at) return; } };
  while (!g.over) {
    if (g.on) {
      const room = best(g, 'karry').cap - load(g).length, lying = g.trees.filter(t => t.s === 1);
      if (load(g).length && (!room || !lying.length)) { along(32.2); steer(9, 32.2, 1.5, () => canUnload(g) && g.tr.z > YARD); halt(); if (act(g).k !== 'unload') throw Error('no unloading'); getOff(g); continue; }
      if (!lying.length) { getOff(g); continue; }
      const t = lying.sort((a, b) => b.tz - a.tz)[0], there = () => trunkNear(g) >= 0; along(clamp(t.tz - 2, 3, 30), there); if (!there()) steer(t.tx, t.tz, 1.2, there); halt(); if (!there()) { along(clamp(t.tz - 4, 3, 30), there); halt(); } const d = act(g); if (!d) throw Error('no loading ' + JSON.stringify([t, g.tr])); continue;
    }
    if (g.trees.some(t => t.s === 1 || t.s === 2) && (wanted(g) <= 0 || count(g, 1, 2) >= best(g, 'karry').cap)) { const s = g.tr.x, z = g.tr.z; go(s, z, 2.1); if (!act(g)) throw Error('no tractor'); continue; }
    if (wanted(g) > 0) {
      const Y = JOBS[g.y], free = t => { for (let i = 0; i < 24; i++) if (!inWay(g, t, i * TAU / 24)) return i * TAU / 24; return null; };
      const t = g.trees.filter(t => !t.s).sort((a, b) => Math.abs(a.x - roadX(Y, a.z)) + (free(a) === null ? 50 : 0) - Math.abs(b.x - roadX(Y, b.z)) - (free(b) === null ? 50 : 0))[0], n = g.trees.indexOf(t);
      go(t.x, t.z + (t.z < g.z ? 0 : 0), t.r + 0.1 + 0.3 + 0.5); const d = act(g); if (!d) throw Error('no felling'); const u = g.trees[d.n]; let dir = free(u); if (dir === null) dir = 0; while (inWay(g, u, dir) === 'traktori') dir += 0.5; aim(g, dir); startCut(g); saw(); while (g.at) { if (g.at.ph === 'hung') shove(g); tick(0, 0); } continue;
    }
    if (g.horse || count(g, 3)) { work('saw'); saw(); continue; }
    if (g.block || g.logs.length) { work('split'); while (g.at) { const B = g.block; if (B) { if (best(g, 'kirves').wedge) { nudge(g, -B.ox + luck() * (1 - skill), -B.oy + luck() * (1 - skill)); wedge(g); } else { const a = B.crack + (B.P.length > 1 ? Math.PI / 2 : 0), o = luck() * (1 - skill) * 1.2, x = -Math.sin(a) * o, z = Math.cos(a) * o; chop(g, x - Math.cos(a) * 1.3, z - Math.sin(a) * 1.3, x + Math.cos(a) * 1.3, z + Math.sin(a) * 1.3, 0.5 + skill / 2); } T += 0.8; } tick(0, 0); } continue; }
    if (g.pool.length) { work('stack'); while (g.pool.length && !g.over) { let top = null; g.offer.forEach((s, i) => { if (s) for (let c = 0; c + s.length <= COLS; c++) { const h = g.h.map((v, k) => v + (k >= c && k < c + s.length ? s[k - c] : 0)), bad = Math.max(...h) - Math.min(...h) + h.reduce((n, v, k) => n + (k && Math.abs(v - h[k - 1]) > 2 ? 5 : 0), 0) + h.reduce((n, v) => n + v * v, 0) * 0.002 + luck() * (1 - skill) * 9; if (!top || bad < top[0]) top = [bad, i, c]; } }); drop(g, top[1], top[2]); T += 1.2; } if (!g.over) leave(g); continue; }
    throw Error('nothing to do ' + JSON.stringify(parts(g)));
  }
  return T;
};
