'use strict';
// Tähtipaja v12: what each world looks like to one who stands on it, and how hard it pulls. Made from the body alone, so worlds of
// old saves get it too. a, b: the soil's dark and light colour (the globe has the same); air 0..1; low, top: the sky's colour by
// the horizon and overhead; dusk: where the sun sets; fog: metres; thick: only a sun is seen through the air; mnt: how high the
// mountains are; craters, dunes, ice: how much of each; fire: a volcano; g: what the pull is multiplied by to be the true one.
const WORLDS = {
  Merkurius: { a: [0.2, 0.18, 0.16], b: [0.56, 0.5, 0.45], craters: 1, g: 0.367 },
  Venus: { air: 1, low: [0.66, 0.54, 0.26], top: [0.36, 0.3, 0.12], fog: 900, thick: true, mnt: 0.6 },
  Mars: { a: [0.34, 0.13, 0.06], b: [0.8, 0.4, 0.22], air: 0.75, low: [0.8, 0.56, 0.36], top: [0.46, 0.29, 0.17], dusk: [0.22, 0.42, 0.75], dunes: 1, craters: 0.3, g: 0.93 },
  Kuu: { craters: 1, mnt: 0.7, g: 1.27 },
  Io: { a: [0.5, 0.32, 0.07], b: [0.92, 0.8, 0.38], fire: true, mnt: 0.5, g: 1.31 },
  Europa: { a: [0.6, 0.66, 0.72], b: [0.92, 0.95, 0.98], ice: 1, mnt: 0.15, g: 1.23 },
  Ganymedes: { a: [0.26, 0.23, 0.2], b: [0.68, 0.65, 0.61], ice: 0.35, craters: 0.7, mnt: 0.5, g: 0.586 },
  Kallisto: { a: [0.13, 0.11, 0.1], b: [0.44, 0.38, 0.32], craters: 1.4, mnt: 0.3, g: 0.58 },
  Titan: { a: [0.24, 0.13, 0.05], b: [0.6, 0.39, 0.16], air: 1, low: [0.8, 0.44, 0.11], top: [0.5, 0.25, 0.05], fog: 320, thick: true, dunes: 1, mnt: 0.4, g: 0.572 },
};
const EARTHLY = 2 / 0.001701 ** 2;   // the Earth's mass by its radius squared, in the game's own units
const gravityOf = b => clamp(9.81 * b.m / b.r ** 2 / EARTHLY * (WORLDS[b.name]?.g || 1), 0.3, 60);
// How warm it is at a spot, dir in the body's own directions: as the globe is painted, warm at the equator and cold by the poles.
const warmAt = (b, dir) => b.water > 0.015 ? b.T + 12 - 58 * dir.y ** 2 : b.T;
function scapeOf(b) {
  if (b.kind === 'gas') { const [a, c] = shades(b); return { air: 1, low: c.map(v => v * 0.8), top: a.map((v, i) => v * 0.45 + [0.02, 0.06, 0.14][i]), dusk: [1, 0.42, 0.14], fog: 2400, mnt: 0, craters: 0, dunes: 0, ice: 0 }; }
  const own = WORLDS[b.name] || (b.air ? WORLDS.Venus : null), wet = b.water > 0.1, R = rng(Math.floor(b.seed * 1e6) + 7), d = [R(), R(), R(), R()];
  const s = { air: clamp(b.water * 3, 0, 1) * clamp((b.T + 120) / 80, 0.3, 1), low: [0.42, 0.6, 0.85], top: [0.05, 0.16, 0.5], dusk: [1.1, 0.36, 0.08], fog: 1500, mnt: 0.5 + 1.3 * d[0], craters: 0, dunes: 0, ice: 0 };
  if (wet) return own ? { ...s, mnt: own.mnt ?? 1, fire: own.fire } : s;   // a sea makes the sky blue, whatever the world was
  if (own) return { ...s, mnt: 1, ...own };
  if (gravityOf(b) > 3) {   // it can hold some air, which carries the colour of its dust
    const c = shades(b)[1], top = Math.max(...c); Object.assign(s, { air: Math.max(s.air, (0.35 + 0.5 * d[1]) * clamp((b.T + 190) / 60, 0, 1) * clamp((500 - b.T) / 80, 0, 1)), low: c.map(v => 0.25 + 0.5 * v / top), top: c.map(v => 0.4 * v / top), dunes: d[2], craters: d[2] < 0.3 ? 0.4 : 0 });
  } else Object.assign(s, { craters: 0.4 + d[2], ice: b.T < -120 && d[1] > 0.5 ? d[1] : 0 });
  s.fire = d[3] > 0.75; return s;
}
// The planet a moon has in its sky; none when the air hides it.
const hostOf = (w, b) => { const p = byId(w, b.parent); return p && !massive(p) && !scapeOf(b).thick ? p : null; };
