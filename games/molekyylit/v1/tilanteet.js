'use strict';
// The six scenes: which particles there are, and where it is warm. How they then move, stick,
// freeze or fly off comes from moottori.js, the same for all of them.
// The thermometer of the engine: water freezes a little under heat(0) and boils a little over
// heat(100). Below zero it is stretched, so that ice forms while one watches.
const heat = c => c < 0 ? 0.145 + 0.0012 * c : 0.15 + 0.0007 * c;
const DEW = 15;                      // the air of the kitchen wets a glass colder than this

function scene(id, more) {
  return { id, T: 20, mols: [], springs: [], acc: {}, t: 0, g: 0.04, gone: 0, melt: 0, share: 0.2, cold: 0, ice: false, ...more };
}

function pool(S, n, ok = () => true) {
  for (let i = 0; i < n; i++) {
    const row = i / 12 | 0, x = EDGE + 18 + (i % 12 + row % 2 / 2) * 26, y = W - EDGE - 12 - row * 23;
    if (ok(x, y)) S.mols.push(particle('w', x, y));
  }
}

const SCENES = {
  jaa() { const S = scene('jaa', { T: 10 }); pool(S, 80); return S; },
  haihtuu() { const S = scene('haihtuu', { T: 30 }); pool(S, 80); return S; },
  kiehuu() { const S = scene('kiehuu', { excess: 0, spot: W / 2 }); pool(S, 100); return S; },
  tiivistyy() {
    const S = scene('tiivistyy', { T: 25, open: true, right: W - 44, glass: 0.95 });
    for (let i = 0; i < 12; i++) S.mols.push(particle('w', rnd(20, 280), rnd(20, W - 20)));
    return S;
  },
  suola() {
    const S = scene('suola', { T: -20 }), x0 = W / 2 - 1.5 * L, y0 = W - EDGE - 14;
    pool(S, 96, (x, y) => Math.abs(x - W / 2) > 2.3 * L || y < y0 - 3.8 * L);
    for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) S.mols.push(particle((r + c) % 2 ? 'na' : 'cl', x0 + c * L, y0 - r * L));
    return S;
  },
};

function newScene(id) {
  if (id === 'palaa') return newFire();
  const S = SCENES[id]();
  // The surroundings knock a molecule that has company; one flying alone keeps its speed.
  S.bath = m => {
    if (id === 'kiehuu' && S.excess > 0 && m.y > W - EDGE - 36 && Math.abs(m.x - S.spot) < 52) return [1.3 + S.excess * 0.07, 4];
    if (id === 'tiivistyy') return m.x > S.right - 1.8 * L ? [heat(S.T) + Math.max(0, S.T - DEW) * 0.03, 1] : [0.4, 0.3];
    return [heat(S.T) + S.melt, m.near < 1.2 ? 0.02 : 0.3];
  };
  // Let the water find its own shape before anyone looks.
  if (id !== 'tiivistyy') for (let i = 0; i < (id === 'suola' ? 40 : 90); i++) run(S, 1 / 60);
  forces(S); notice(S, 1);
  return S;
}

function stepScene(S, ctl, dt) {
  S.t += dt;
  if (S.id === 'palaa') return stepFire(S, ctl, dt);
  if (S.id === 'kiehuu') {
    // The knob is the stove. The water warms up to 100 degrees and no further: the heat left over
    // goes into the bottom of the pan, first at one spot, then at another.
    const net = ctl * 0.13 - (S.T - 20) * 0.03;
    S.T = clamp(S.T + net * dt, 20, 100);
    S.excess = S.T >= 100 ? Math.max(0, net) : 0;
    every(S, 'paikka', 0.28, dt, () => { S.spot = S.spot > W / 2 ? rnd(80, 150) : rnd(210, 280); });
  } else S.T = ctl;
  if (S.id === 'jaa') freeze(S, dt);
  if (S.id === 'tiivistyy') every(S, 'ilma', 6, dt, () => {      // damp air drifts past
    const m = particle('w', 4, rnd(20, W - 20)); m.vx = rnd(0.3, 0.6); m.near = 0; m.s = 'g'; S.mols.push(m);
  });
  run(S, dt);
  const before = S.mols.length;
  S.mols = S.mols.filter(m => m.y > -14 && m.y < W + 14 && m.x > -2);
  S.gone += before - S.mols.length;
  notice(S, dt);
}

// Melting takes up heat and freezing gives it off. At exactly 0 degrees that is all the heat there
// is, so ice and water both stay as they were: melting cools the water a little, freezing warms it.
function freeze(S, dt) {
  S.share += (count(S, 'i') / S.mols.length - S.share) * Math.min(1, dt);
  S.cold = S.T < 0 ? S.cold + dt : 0;                          // how long it has been freezing
  if (S.T === 0) S.kept ??= S.share; else S.kept = null;
  S.melt = S.T === 0 ? clamp((S.share - S.kept) * 0.3, -0.03, 0.03) : 0;
  // Liquid water has passing patches of the pattern too: ice is there only once it has frozen.
  if (S.T < 0 && S.share > 0.38) S.ice = true;
  else if (S.T !== 0 && S.share < 0.28) S.ice = false;
}

// What the pictures and the texts need to know: who just flew off, and which ions are in the crystal.
function notice(S, dt) {
  for (const m of S.mols) {
    if (m.s === 'g' && m.was !== 'g') {
      m.launch = S.t;
      if (S.excess > 0 && S.t - (S.poppedAt || 0) > 0.6) { S.poppedAt = S.t; S.popped = (S.popped || 0) + 1; }
    }
    m.was = m.s;
    // An ion is in the crystal while at least two of the other kind hold it.
    if (m.kind.q) {
      const n = S.mols.filter(o => o.kind.q * m.kind.q < 0 && Math.hypot(o.x - m.x, o.y - m.y) < 1.35 * L).length;
      m.grip = (m.grip ?? n) + (n - (m.grip ?? n)) * Math.min(1, dt * 3);
      m.s = m.grip > 1.5 ? 'c' : 'l';
    }
  }
  // Loose ions may meet again in passing; the crystal is still gone.
  if (S.id === 'suola') S.dissolved = S.dissolved || count(S, 'c') < 3;
}

// How frozen the water is, 0 to 1. The outermost molecules lack neighbours, so all is about half.
const frozen = S => clamp((count(S, 'i') / S.mols.length - 0.1) / 0.35, 0, 1);
const iced = S => S.ice ? frozen(S) : frozen(S) * Math.min(1, S.cold / 8);

// The molecules that the glass holds.
const onGlass = S => S.mols.filter(m => m.x > S.right - 1.5 * L && Math.abs(m.vx) < 0.8).length;

// --- Burning --------------------------------------------------------------------------------------
// Methane, the gas of a gas stove, meets oxygen: CH4 + 2 O2 -> CO2 + 2 H2O. Here the particles are
// atoms and springs hold a molecule together. The one rule of its own: when it is hot and the three
// meet, the springs change partners. The atoms are the same ones before and after.
const SHAPES = {
  ch4: [['H', -9, -9], ['H', 9, -9], ['H', -9, 9], ['H', 9, 9], ['C', 0, 0]],
  o2: [['O', -7, 0], ['O', 7, 0]],
  co2: [['O', -15, 0], ['O', 15, 0], ['C', 0, 0]],
  w: [['H', 4.1, -9], ['H', 4.1, 9], ['O', -3, 0]],
};
const REACT = 1.7, LIT = 0.2;

function newFire() {
  const S = scene('palaa', { T: 100, g: 0, open: true, free: true, groups: [], react: [], heat: 0, burned: 0, everLit: false });
  S.bath = m => m.loose ? [0.01, 2.5] : [0.05 + 0.1 * S.heat, 0.03];
  for (let i = 0; i < 600; i++) stepFire(S, 100, 1 / 60);
  return S;
}

function spark(S) { S.heat = 0.8; S.everLit = true; }

// Ties atoms, given in the order of the shape, into one molecule.
function tie(S, k, parts) {
  const g = { k, parts }, at = SHAPES[k];
  for (const m of parts) m.group = g;
  for (let i = 0; i < parts.length; i++) for (let j = i + 1; j < parts.length; j++)
    S.springs.push({ p: parts[i], q: parts[j], g, rest: Math.hypot(at[i][1] - at[j][1], at[i][2] - at[j][2]) / L, max: 25 });
  S.groups.push(g); S.listed = -1;
  return g;
}

function untie(S, groups) {
  S.groups = S.groups.filter(g => !groups.includes(g)); S.springs = S.springs.filter(b => !groups.includes(b.g)); S.listed = -1;
}

function arrive(S, k, x, y, vx, vy) {
  const a = rnd(0, 6.28), c = Math.cos(a), s = Math.sin(a), spin = rnd(-0.4, 0.4);
  const parts = SHAPES[k].map(([el, px, py]) => {
    const rx = px * c - py * s, ry = px * s + py * c, m = particle(el, x + rx, y + ry);
    m.vx = vx - ry / L * spin; m.vy = vy + rx / L * spin; return m;
  });
  S.mols.push(...parts); tie(S, k, parts);
}

const middle = g => [g.parts.reduce((s, m) => s + m.x, 0) / g.parts.length, g.parts.reduce((s, m) => s + m.y, 0) / g.parts.length];

function stepFire(S, air, dt) {
  S.T = air; S.heat = Math.max(0, S.heat - 0.12 * dt);
  const n = k => S.groups.filter(g => g.k === k).length;
  every(S, 'kaasu', 1.1, dt, () => { if (n('ch4') < 5) arrive(S, 'ch4', W / 2 + rnd(-30, 30), W + 18, rnd(-0.05, 0.05), -0.24); });
  every(S, 'happi', (air < 35 ? air / 2 : air) * 0.032, dt, () => {
    const side = Math.random() < 0.5 ? -1 : 1;
    if (n('o2') < 14) arrive(S, 'o2', W / 2 - side * (W / 2 + 18), rnd(90, W - 40), side * rnd(0.2, 0.32), rnd(-0.07, 0.03));
  });
  if (S.heat > LIT && S.react.length < 2) for (const c of S.groups.filter(g => g.k === 'ch4')) {
    const [x, y] = middle(c);
    if (y > W - 50 || y < 70 || S.react.length > 1) continue;
    const ox = S.groups.filter(g => g.k === 'o2').map(g => [Math.hypot(middle(g)[0] - x, middle(g)[1] - y), g]).sort((a, b) => a[0] - b[0]);
    if (ox.length > 1 && ox[1][0] < 125) burn(S, c, ox[0][1], ox[1][1]);
  }
  S.react = S.react.filter(r => {
    r.t += dt; [r.x, r.y] = middle(r);
    if (r.t < REACT) return true;
    // The new bonds are stronger than the old: what is left over is the fire's heat.
    for (const g of r.made) { const [x, y] = middle(g), d = Math.hypot(x - r.x, y - r.y) || 1; for (const m of g.parts) { m.loose = false; m.vx += (x - r.x) / d * 0.4; m.vy += (y - r.y) / d * 0.3 - 0.25; } }
    S.heat = Math.min(1, S.heat + 0.55); S.burned++; S.listed = -1;
    return false;
  });
  run(S, dt);
  const out = S.groups.filter(g => { const [x, y] = middle(g); return x < -30 || x > W + 30 || y < -30 || y > W + 30; });
  if (out.length) { untie(S, out); S.mols = S.mols.filter(m => !out.includes(m.group)); }
}

function burn(S, c, a, b) {
  const carbon = c.parts[4], [x] = middle(c), near = o => Math.hypot(o.x - carbon.x, o.y - carbon.y);
  // Of each oxygen molecule the closer atom goes to the carbon, the other one takes two hydrogens.
  const pairs = [a, b].map(g => [...g.parts].sort((p, q) => near(p) - near(q)));
  const hs = c.parts.slice(0, 4), [o1, o2] = [pairs[0][1], pairs[1][1]];
  hs.sort((p, q) => Math.hypot(p.x - o1.x, p.y - o1.y) - Math.hypot(p.x - o2.x, p.y - o2.y) - Math.hypot(q.x - o1.x, q.y - o1.y) + Math.hypot(q.x - o2.x, q.y - o2.y));
  untie(S, [c, a, b]);
  const parts = [...c.parts, ...a.parts, ...b.parts];
  const made = [tie(S, 'co2', [pairs[0][0], pairs[1][0], carbon]), tie(S, 'w', [hs[0], hs[1], o1]), tie(S, 'w', [hs[2], hs[3], o2])];
  for (const m of parts) m.loose = true;
  for (const s of S.springs) if (made.includes(s.g)) s.max = 3;
  S.react.push({ t: 0, x, y: carbon.y, parts, made });
}
