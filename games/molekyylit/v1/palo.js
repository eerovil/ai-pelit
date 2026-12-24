'use strict';
// Burning: methane, the gas of a gas stove, meets oxygen. CH4 + 2 O2 -> CO2 + 2 H2O. A molecule
// here is a stiff body; in a reaction its atoms are let go one by one and find their new places,
// so none can vanish or appear.
const SHAPES = {
  ch4: [['H', -9, -9], ['H', 9, -9], ['H', -9, 9], ['H', 9, 9], ['C', 0, 0]],
  o2: [['O', -7, 0], ['O', 7, 0]],
  co2: [['O', -15, 0], ['O', 15, 0], ['C', 0, 0]],
  w: [['H', 6, -8], ['H', 6, 8], ['O', -2, 0]],
};
const REACT = 1.95, LIT = 0.2;

function newFire() {
  const S = { id: 'palaa', T: 100, mols: [], react: [], heat: 0, burned: 0, acc: {}, t: 0, everLit: false };
  for (let i = 0; i < 240; i++) stepFire(S, 100, 1 / 30);
  return S;
}

function spark(S) { S.heat = 0.8; S.everLit = true; }

function body(k, x, y, vx, vy) { return { k, x, y, vx, vy, a: rnd(0, 6.28), w: rnd(-1.5, 1.5) }; }

function atomsOf(m) {
  const c = Math.cos(m.a), s = Math.sin(m.a);
  return SHAPES[m.k].map(([el, x, y]) => ({ el, x: m.x + x * c - y * s, y: m.y + x * s + y * c }));
}

function stepFire(S, air, dt) {
  S.t += dt; S.T = air;
  S.heat = Math.max(0, S.heat - 0.22 * dt);
  const n = k => S.mols.filter(m => m.k === k).length;
  every(S, 'kaasu', 0.85, dt, () => { if (n('ch4') < 5) S.mols.push(body('ch4', W / 2 + rnd(-30, 30), W + 18, rnd(-8, 8), -48)); });
  every(S, 'happi', air * 0.03, dt, () => {
    const side = Math.random() < 0.5 ? -1 : 1;
    if (n('o2') < 13) S.mols.push(body('o2', W / 2 - side * (W / 2 + 18), rnd(110, W - 40), side * rnd(38, 60), rnd(-14, 6)));
  });
  if (S.heat > LIT) for (const c of S.mols.filter(m => m.k === 'ch4' && m.y < W - 60 && m.y > 90)) {
    const ox = S.mols.filter(m => m.k === 'o2').map(m => [Math.hypot(m.x - c.x, m.y - c.y), m]).sort((a, b) => a[0] - b[0]);
    if (S.react.length < 2 && ox.length > 1 && ox[1][0] < 125) react(S, c, ox[0][1], ox[1][1]);
  }
  S.react = S.react.filter(r => {
    r.t += dt;
    if (r.t < REACT) return true;
    S.mols.push(...r.out);
    S.heat = Math.min(1, S.heat + 0.55); S.burned++;
    return false;
  });
  const speed = 1 + 0.8 * S.heat;
  for (const m of S.mols) {
    for (const o of S.mols) {
      const dx = m.x - o.x, dy = m.y - o.y, r = Math.hypot(dx, dy);
      if (o !== m && r < 34 && r > 0.1) { m.vx += dx / r * (34 - r) * 14 * dt; m.vy += dy / r * (34 - r) * 14 * dt; }
    }
    if (m.k === 'co2' || m.k === 'w') m.vy -= 60 * dt;              // hot gas rises
    const v = Math.hypot(m.vx, m.vy);
    if (v > 130) { m.vx *= 130 / v; m.vy *= 130 / v; }
    m.x += m.vx * speed * dt; m.y += m.vy * speed * dt; m.a += m.w * speed * dt;
  }
  S.mols = S.mols.filter(m => m.x > -30 && m.x < W + 30 && m.y > -30 && m.y < W + 30);
}

function react(S, c, o1, o2) {
  S.mols = S.mols.filter(m => m !== c && m !== o1 && m !== o2);
  const x = clamp((c.x * 2 + o1.x + o2.x) / 4, 70, W - 70), y = clamp((c.y * 2 + o1.y + o2.y) / 4, 90, W - 70);
  const out = [body('co2', x, y - 30, rnd(-20, 20), -95), body('w', x - 47, y + 14, -75, -50), body('w', x + 47, y + 14, 75, -50)];
  out[0].a = rnd(-0.4, 0.4);
  const goal = out.flatMap(atomsOf);
  // Each atom goes to the nearest free place of its own kind.
  const atoms = [c, o1, o2].flatMap(atomsOf).map(a => {
    let best = null;
    for (const g of goal) if (!g.used && g.el === a.el && (!best || Math.hypot(g.x - a.x, g.y - a.y) < Math.hypot(best.x - a.x, best.y - a.y))) best = g;
    best.used = true;
    return { el: a.el, x0: a.x, y0: a.y, x1: best.x, y1: best.y, mx: (x + best.x) / 2, my: (y + best.y) / 2 };
  });
  S.react.push({ t: 0, x, y, atoms, out });
}

function atomAt(a, t) {
  const u = clamp(t / (REACT - 0.45), 0, 1), k = u * u * (3 - 2 * u), q = 1 - k;
  return [q * q * a.x0 + 2 * q * k * a.mx + k * k * a.x1, q * q * a.y0 + 2 * q * k * a.my + k * k * a.y1];
}
