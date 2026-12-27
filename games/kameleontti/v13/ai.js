'use strict';
// Kameleontti v13 (#713, #971, #1033, #1040, #1047): the computer's players. They walk, hide, paint, look and shoot through the same
// rules as people. A seeker does not know where anyone is: it grows suspicious of what it can see, faster
// the worse the hider's colours match, the closer it is and the more it moves.
// see and pow: how fast it grows sure of bad paint, and how much good paint slows it. prop: the same of a thing somebody
// is. look: from here it goes closer, for `patience` seconds at most. wrong: seconds between shots at mere things.
// warm: it starts less sharp and gets sharper, [at first, at most, seconds to grow by one], so nobody well hidden is out at once.
// keen: a busier place needs a sharper eye, [paint, things]. Tuned over rounds of five computer players (#1047).
const AI = { see: 13, pow: 2.6, prop: 0.22, move: 0.9, look: 0.3, patience: 7, warm: [0.3, 1.2, 60], wrong: 45,
  keen: { koti: [0.75, 1], koulu: [1.9, 1.1], kauppa: [2.2, 0.95], maatila: [2.4, 0.95], rotko: [2.4, 0.9], linna: [3.4, 1], satama: [2.7, 0.9] } };
function aiRound(w) {
  const r = rng(w.seed * 31 + w.round * 7 + 5), grid = newGrid(w.solids, 0.27), reach = flood(grid, START[0], START[1]), taken = [];
  const walk = i => grid[i] && reach[i] >= 0;
  w.ai = { r, grid, reach, m: {} };
  for (const k of w.ks) {
    const m = w.ai.m[k.id] = { sus: {}, done: {}, been: {}, wait: r() * 1.5, q: 0.45 + r() * 0.5, wrong: AI.wrong * (0.6 + r()), sweep: r() * TAU };
    if (k.cpu && k.role === 'piilo') { m.spot = (w.mode === 'maalaus' ? wallSpot : propSpot)(w, r, walk, taken); if (m.spot) taken.push(m.spot); }
  }
}
// How far behind (x, y, z) a wall or a rock side stands that covers a body h high, or null.
function backing(w, x, y, z, out, h) {
  const [a, b] = [0.12, h * 0.8].map(up => rayHouse(w.solids, [x, y + up, z], [-out[0], 0, -out[1]], 1));
  return a && b && Math.abs(a.t - b.t) < 0.1 ? Math.min(a.t, b.t) : null;
}
// A place against a wall: { x, y, z, yaw, pose, out: the way from the wall }.
function wallSpot(w, r, walk, taken) {
  for (let n = 0; n < 900; n++) {
    const room = w.map.rooms[Math.floor(r() * w.map.rooms.length)].at, side = Math.floor(r() * 4), pose = [0, 1, 2, 3, 4, 5][Math.floor(r() * 6)], f = r();
    const out = [[0, 1], [1, 0], [0, -1], [-1, 0]][side], turn = pose === 5 ? 1 : 0, yaw = wrap(Math.atan2(out[0], out[1]) + turn * Math.PI / 2 + (pose === 4 ? Math.PI : 0));
    const b = sizeOf({ pose, prop: null, yaw }), off = WALL_T + 0.005;
    let x = side === 1 ? room[0] + off + b.w / 2 : side === 3 ? room[2] - off - b.w / 2 : room[0] + (room[2] - room[0]) * f, z = side === 0 ? room[1] + off + b.d / 2 : side === 2 ? room[3] - off - b.d / 2 : room[1] + (room[3] - room[1]) * f;
    const y = evenGround(w.map, x, z, b.w, b.d);
    if (y === null) continue;
    if (w.map.soil.length) {   // outdoors a room's side may be open, or the rock of higher ground
      const t = backing(w, x, y, z, out, b.h), by = t === null ? 0 : t - (side & 1 ? b.w : b.d) / 2 - 0.005;
      if (t === null || by < 0) continue;
      x -= out[0] * by; z -= out[1] * by;
    } else if (x - b.w / 2 < room[0] + WALL_T || x + b.w / 2 > room[2] - WALL_T || z - b.d / 2 < room[1] + WALL_T || z + b.d / 2 > room[3] - WALL_T) continue;
    if (nearDoor(w.map, x, z, 0.5) || Math.hypot(x - START[0], z - START[1]) < 2 || taken.some(t => Math.hypot(t.x - x, t.z - z) < 2) || !fits(w, x, y, z, b)) continue;
    // The floor in front of it can be walked, so it can be reached, seen and hit.
    if (!walk(cellOf(x + out[0] * (b.w / 2 + 0.45), z + out[1] * (b.d / 2 + 0.45))) || !walk(cellOf(x + out[0] * 1.3, z + out[1] * 1.3))) continue;
    return { x, y, z, yaw, pose, out };
  }
  return null;
}
function propSpot(w, r, walk, taken) {
  const things = w.house.props.filter(p => KINDS[p[0]].hide);
  for (let n = 0; n < 900; n++) {
    const p = things[Math.floor(r() * things.length)], K = KINDS[p[0]], a = r() * TAU, far = 0.7 + r() * 1.6, side = Math.floor(r() * 4), b = side & 1 ? { w: K.d, d: K.w, h: K.h } : K;
    let x = p[1] + Math.sin(a) * far, z = p[2] + Math.cos(a) * far;
    const room = w.map.rooms.find(q => x > q.at[0] && x < q.at[2] && z > q.at[1] && z < q.at[3]);
    if (!room) continue;
    // Its back to the wall, as real furniture stands.
    const e = WALL_T + 0.04;
    if (side === 0) z = room.at[1] + e + b.d / 2; else if (side === 1) x = room.at[0] + e + b.w / 2; else if (side === 2) z = room.at[3] - e - b.d / 2; else x = room.at[2] - e - b.w / 2;
    const y = evenGround(w.map, x, z, b.w, b.d);
    if (y === null || Math.abs(y - p[4]) > 1.2 || Math.hypot(x - p[1], z - p[2]) > NEAR - 0.1 || nearDoor(w.map, x, z, 0.5) || Math.hypot(x - START[0], z - START[1]) < 1.8 || taken.some(t => Math.hypot(t.x - x, t.z - z) < 1.5) || !fits(w, x, y, z, b)) continue;
    const out = [[0, 1], [1, 0], [0, -1], [-1, 0]][side];
    if (!walk(cellOf(x + out[0] * (b.w / 2 + 0.45), z + out[1] * (b.d / 2 + 0.45)))) continue;
    return { x, y, z, yaw: wrap(side * Math.PI / 2), pose: 0, prop: p[0], out };
  }
  return null;
}
// The step towards (x, z) round the furniture: a unit vector, or null when there.
function wayTo(w, m, k, x, z, near, y) {
  const dx = x - k.x, dz = z - k.z, l = Math.hypot(dx, dz);
  if (l < near) return null;
  if (!m.goal || m.goal[0] !== x || m.goal[1] !== z) { m.goal = [x, z]; m.field = flood(w.ai.grid, x, z, y); }
  const c = cellOf(k.x, k.z), here = m.field[c];
  if (here >= 0 && here <= 1 || l < 0.4) return [dx / l, dz / l];
  const grid = w.ai.grid, up = 1 + Math.round(k.y / LEVEL);
  let best = -1, bd = here < 0 ? 1e9 : here;
  const cx = c % GW, cy = Math.floor(c / GW), span = here < 0 ? 3 : 1;
  for (let j = -span; j <= span; j++) for (let i = -span; i <= span; i++) {
    const X = cx + i, Y = cy + j, n = X + Y * GW;
    if (X < 0 || Y < 0 || X >= GW || Y >= GH || m.field[n] < 0) continue;
    // No cutting corners, and neither up a rock side nor over an edge.
    if (span === 1 ? !nextTo(grid, c, n) && n !== c : grid[n] - up > RISE / LEVEL) continue;
    if (i && j && span === 1 && [cx + i + cy * GW, cx + Y * GW].some(o => m.field[o] < 0 || !nextTo(grid, c, o) || !nextTo(grid, o, n))) continue;
    const v = m.field[n] + (here < 0 ? Math.hypot(i, j) * 50 : 0);
    if (v < bd) { bd = v; best = n; }
  }
  if (best < 0) return [dx / l, dz / l];
  const [tx, tz] = cellAt(best), q = Math.hypot(tx - k.x, tz - k.z) || 1;
  return [(tx - k.x) / q, (tz - k.z) / q];
}
// What a computer player does this step: { mx, mz, look, pitch, fire }.
function aiStep(w, k, dt) {
  if (!w.ai) aiRound(w);
  const m = w.ai.m[k.id] || (w.ai.m[k.id] = { sus: {}, done: {}, been: {}, wait: 1, q: 0.7, wrong: AI.wrong, sweep: 0 });
  return k.role === 'piilo' ? aiHide(w, k, m, dt) : aiSeek(w, k, m, dt);
}
const NOTHING = { mx: 0, mz: 0 };
function aiHide(w, k, m, dt) {
  if ((m.wait -= dt) > 0) return NOTHING;
  if (k.ready) return NOTHING;
  if (!m.spot) { m.spot = (w.mode === 'maalaus' ? wallSpot : propSpot)(w, w.ai.r, i => w.ai.grid[i] && w.ai.reach[i] >= 0, []); if (!m.spot) { k.ready = true; return NOTHING; } }
  const s = m.spot;
  if (!m.there) {
    // First to the floor in front of the place, then straight back into it.
    const b = sizeOf(k, s.pose, s.prop || null, s.yaw), fx = s.x + s.out[0] * (b.w / 2 + 0.45), fz = s.z + s.out[1] * (b.d / 2 + 0.45);
    if (!m.front && !wayTo(w, m, k, fx, fz, 0.12)) m.front = true;
    const go = m.front ? wayTo(w, m, k, s.x, s.z, 0.05, s.y) : wayTo(w, m, k, fx, fz, 0.12);
    m.stuck = k.moving < 0.2 ? (m.stuck || 0) + dt : 0; m.walk = (m.walk || 0) + dt;
    if (go && m.stuck < 1.5 && m.walk < 15) { const l = Math.hypot(s.x - k.x, s.z - k.z), v = Math.min(1, l * 6); return { mx: go[0] * v, mz: go[1] * v }; }
    m.there = true; m.i = 0;
    // A computer player only takes the last step it could have walked: stuck far away it hides where it stands.
    if (Math.hypot(s.x - k.x, s.z - k.z) < 1 && Math.abs(s.y - k.y) < 0.3 && fits(w, s.x, s.y, s.z, b)) { k.x = s.x; k.y = s.y; k.z = s.z; k.yaw = s.yaw; k.pose = s.pose; if (s.prop) k.prop = s.prop; }
    else if (s.prop) become(w, k, s.prop);
    m.eye = [k.x + s.out[0] * 3, k.y + 1.5, k.z + s.out[1] * 3];
    return NOTHING;
  }
  if (w.mode === 'esine') { k.ready = true; return NOTHING; }
  // Paint: a careful one copies the wall point by point, a hasty one fills a whole part with one colour.
  for (let n = 0; n < 30 && m.i < POINTS; n++, m.i++) {
    const g = groupOf(m.i);
    if (m.part !== g) { m.part = g; m.flat = w.ai.r() > m.q ? inkOf(k, behind(w, k, m.eye, m.i + 40)) : -1; }
    k.col[m.i] = m.flat >= 0 ? m.flat : inkOf(k, behind(w, k, m.eye, m.i));
  }
  k.pv++;
  if (m.i >= POINTS) k.ready = true;
  return NOTHING;
}
function behind(w, k, eye, i) { const p = pointOf(k, Math.min(i, POINTS - 1)), v = [p[0] - eye[0], p[1] - eye[1], p[2] - eye[2]], l = Math.hypot(...v), d = v.map(c => c / l); return seenColor(w.solids, p, d); }
function aiSeek(w, k, m, dt) {
  if (w.phase !== 'hunt' || k.freeze > 0) return { mx: 0, mz: 0, look: k.look, pitch: 0 };
  const r = w.ai.r, e = eyeOf(k), warm = Math.min(AI.warm[1], AI.warm[0] + (w.time - w.huntAt) / AI.warm[2]), keen = (AI.keen[w.map.id] || [1, 1]).map(v => v * warm);
  // Look around twice a second.
  if ((m.think = (m.think || 0) - dt) <= 0) {
    m.think = 0.5;
    let top = 0; m.target = null;
    for (const h of hiders(w)) {
      const dist = inView(k, h);
      let s = m.sus[h.id] || 0; const c = m.check, same = c && c.id === h.id;
      if (dist) {
        let odd, vis, aim;
        if (h.prop) { vis = thingSeen(w, h, e) ? 1 : 0; aim = propAim(h); odd = (dist < 4 ? AI.prop : AI.prop * 0.3) * keen[1] * (same ? c.luck : 1); }
        else { const b = blendFrom(w, h, e, 40); vis = b.vis; aim = b.at; odd = AI.see * keen[0] * Math.pow(1 - b.blend, AI.pow); }
        if (vis > WATCH.vis) { s += (odd * Math.min(1, vis * 1.5) * nearness(dist) + (h.moving > 0.3 ? AI.move : 0)) * 0.5 * (0.6 + r() * 0.8); m.sus[h.id] = s; if (s > top) { top = s; if (s >= 1) m.target = { id: h.id, aim }; }
          // Worth a closer look; how sharp it is this time is luck, so a thing that stands well is sometimes believed.
          if (s >= AI.look && !(m.done[h.id] > w.time) && (!c || c.id === h.id || s > c.s)) m.check = { t: 0, luck: 0.4 + r() * 1.6, ...(same ? c : {}), id: h.id, x: h.x, y: h.y, z: h.z, aim, s, seen: w.time }; }
      } else m.sus[h.id] = Math.max(0, s - 0.02);
    }
  }
  const turn = (yaw, pitch, v) => { const dy = wrap(yaw - k.look), step = v * dt; return { look: wrap(k.look + clamp(dy, -step, step)), pitch: k.pitch + clamp(pitch - k.pitch, -step, step), left: Math.abs(dy) + Math.abs(pitch - k.pitch) }; };
  const aimAt = p => { const x = p[0] - e[0], y = p[1] - e[1], z = p[2] - e[2]; return [Math.atan2(-x, -z), Math.atan2(y, Math.hypot(x, z))]; };
  let aim = m.target && byId(w, m.target.id).role === 'piilo' ? m.target.aim : null;
  // Now and then it is sure of a thing that is only a thing.
  if (!aim && (m.wrong -= dt) <= 0) {
    if (!m.fool) { const l = w.house.props.filter(p => KINDS[p[0]].hide && Math.hypot(p[1] - k.x, p[2] - k.z) < 4); m.fool = l.length ? l[Math.floor(r() * l.length)] : null; if (!m.fool) m.wrong = 2; }
    if (m.fool) aim = [m.fool[1], m.fool[4] + KINDS[m.fool[0]].h * 0.5, m.fool[2]];
  }
  if (aim) {
    const [y, p] = aimAt(aim), t = turn(y, p, 2.6);
    m.steady = t.left < 0.03 ? (m.steady || 0) + dt : 0;
    if (m.steady > 0.25 && k.cool <= 0) { m.steady = 0; if (m.fool) { m.fool = null; m.wrong = AI.wrong * (0.6 + r()); } const miss = r() < 0.25 ? 0.12 : 0; return { mx: 0, mz: 0, look: wrap(t.look + (r() - 0.5) * miss * 2), pitch: t.pitch + (r() - 0.5) * miss, fire: true }; }
    return { mx: 0, mz: 0, look: t.look, pitch: t.pitch };
  }
  // Something looks a little odd: go closer for a better look, and leave it alone for a while when it still seems right.
  const c = m.check;
  if (c) {
    c.t += dt;
    if (byId(w, c.id).role !== 'piilo' || c.t > AI.patience) { m.done[c.id] = w.time + 20; m.sus[c.id] = 0; m.check = null; }
    else {
      const go = wayTo(w, m, k, c.x, c.z, w.time - c.seen < 0.8 ? 1.7 : 0.5, c.y), [y, p] = aimAt(c.aim), t = turn(y, p, 2.6);
      if (!go) c.t += dt;   // there already: half the patience
      return { mx: go ? go[0] * 0.8 : 0, mz: go ? go[1] * 0.8 : 0, look: t.look, pitch: t.pitch };
    }
  }
  // Else walk the house room by room, the one not seen for longest and near first, and look from side to side.
  if (!m.to || (m.until -= dt) <= 0) {
    const cost = i => { const q = w.map.rooms[i].at; return (m.been[i] === undefined ? -200 : m.been[i]) + Math.hypot((q[0] + q[2]) / 2 - k.x, (q[1] + q[3]) / 2 - k.z) * 2 + r() * 6; };
    m.room = w.map.rooms.map((_, i) => [cost(i), i]).sort((a, b) => a[0] - b[0])[0][1]; m.been[m.room] = w.time;
    const at = w.map.rooms[m.room].at; m.to = null; m.until = 14; m.pause = 0;
    for (let n = 0; n < 60 && !m.to; n++) { const x = at[0] + 1 + r() * (at[2] - at[0] - 2), z = at[1] + 1 + r() * (at[3] - at[1] - 2), c = cellOf(x, z); if (w.ai.grid[c] && w.ai.reach[c] >= 0) m.to = [x, z]; }
    if (!m.to) m.to = [START[0], START[1]];
  }
  const go = wayTo(w, m, k, m.to[0], m.to[1], 0.4);
  m.sweep += dt;
  if (!go) { m.pause = (m.pause || 0) + dt; if (m.pause > 4.5) m.to = null; const t = turn(k.look + 1, -0.15, 1.5); return { mx: 0, mz: 0, look: t.look, pitch: t.pitch }; }
  const t = turn(Math.atan2(-go[0], -go[1]) + Math.sin(m.sweep * 1.3) * 0.6, -0.12, 2.8);
  return { mx: go[0] * 0.75, mz: go[1] * 0.75, look: t.look, pitch: t.pitch };
}
// The middle of the thing's biggest part, which a shot surely meets.
function propAim(h) { const l = []; addProp(l, h.prop, h.x, h.z, quarter(h.yaw)); const s = l.reduce((a, b) => b.w * b.h * b.d > a.w * a.h * a.d ? b : a); return [s.x, s.y + h.y + s.h / 2, s.z]; }
