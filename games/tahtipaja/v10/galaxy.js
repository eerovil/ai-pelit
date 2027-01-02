'use strict';
// Tähtipaja v10: the stars that nobody has listed, in the Milky Way and in every galaxy with a name. The galaxies are real; these stars
// are made up after what is known of stars, and the game says so. Nothing is stored: space is cut into cells, and a cell's stars come
// from a seed made of the galaxy and the cell. So the same place always has the same stars, whichever way one comes.
// A made-up star's number is a text: 'm' + galaxy.level.x.y.z.which. Each level is a class of stars: the rarer and brighter, the larger its cells.
// [cell's width and stars in a cubic light year, as round the Sun; the lightest and heaviest (Suns)]
const LEVELS = [[9, 4e-3, 0.1, 0.5], [17, 6e-4, 0.5, 1.2], [40, 5e-5, 1.2, 2.5], [60, 1.4e-5, 1, 3.5], [180, 5e-7, 2, 7], [850, 5e-9, 12, 25]], REACH = 4;   // REACH: so many cells are drawn each way
const WIDE0 = 105000, SUN_R = 26000;   // the galaxies' shapes are told in the Milky Way's measures, as in cosmos.js
// A galaxy's own axes: z out of its disc, x in the Milky Way towards its middle as seen from the Sun.
function axesOf(g) {
  if (g.axes) return g.axes; const z = g.axis, x = g === GALAXIES[0] ? toward(266.4, -28.94) : { x: z.y, y: -z.x, z: 0 }, l = long(x) || 1; for (const k in x) x[k] /= l;
  return g.axes = { x, y: { x: z.y * x.z - z.z * x.y, y: z.z * x.x - z.x * x.z, z: z.x * x.y - z.y * x.x }, z };
}
const fromGalaxy = (g, p) => { const a = axesOf(g), o = {}; for (const k of ['x', 'y', 'z']) o[k] = a.x[k] * p.x + a.y[k] * p.y + a.z[k] * p.z; return o; };
const inGalaxy = (g, v) => { const a = axesOf(g), dot = q => q.x * v.x + q.y * v.y + q.z * v.z; return { x: dot(a.x), y: dot(a.y), z: dot(a.z) }; };
// How thick the stars are at p (from the middle, along those axes) beside the Sun's neighbourhood.
function crowd(g, p) {
  const s = WIDE0 / g.wide, x = p.x * s, y = p.y * s, z = p.z * s, r = Math.hypot(x, y); if (Math.hypot(r, z) > WIDE0 / 2) return 0;
  if (g.kind === 'e') return Math.min(3, 60 * Math.exp(-7 * Math.sqrt(Math.hypot(r, z / 0.75) / WIDE0 * 2)));
  if (g.kind === 'i') return Math.exp(-((Math.hypot(r, z * 2.2) / 26000) ** 2)) * (1.1 + 0.8 * Math.sin(x / 7000 + g.tone * 20) * Math.sin(y / 6000 + g.tone * 9));
  const turn = TAU / 4, t = Math.atan2(y, x) - Math.log(Math.max(r, 1) / 10000) / 0.23 + 0.21, off = (t / turn - Math.round(t / turn)) * turn * r * 0.224;   // how far to the nearest arm, straight across it
  const arm = r > 8000 ? 0.7 + 1.3 * Math.exp(-((off / 1700) ** 2)) : 1, c = Math.cos(0.5), d = Math.sin(0.5), bar = Math.exp(-0.5 * (((x * c + y * d) / 4750) ** 2 + ((y * c - x * d) / 1700) ** 2 + (z / 950) ** 2));
  return Math.min(3, arm * Math.exp((SUN_R - r) / 20000 - Math.abs(z) / 1000) + 12 * bar);
}
const mix2 = (h, v) => { h = Math.imul(h ^ v, 0x9e3779b1); return (h ^ h >>> 15) >>> 0; };
// The stars of one cell: [{ id, x, y, z (along the galaxy's axes), m (Suns), like, abs, R, seed }], see starInfo.
function starsIn(gi, l, X, Y, Z) {
  const g = GALAXIES[gi], [c, thick, low, high] = LEVELS[l], k = crowd(g, { x: (X + 0.5) * c, y: (Y + 0.5) * c, z: (Z + 0.5) * c }) * (g.kind === 'e' ? [1, 1, 0.1, 1, 0.5, 0][l] : 1); if (!k) return [];
  const R = rng([l, X, Y, Z].reduce(mix2, mix2(7, gi))), many = c ** 3 * thick * k, out = []; for (let i = 0, n = Math.floor(many) + (R() < many % 1 ? 1 : 0); i < n; i++) {
    const o = { id: 'm' + [gi, l, X, Y, Z, i].join('.'), x: (X + R()) * c, y: (Y + R()) * c, z: (Z + R()) * c, seed: Math.floor(R() * 4294967296) }, u = R(), v = R();
    o.m = low * (high / low) ** (u ** 1.4); let L, heat;
    if (l === 5) { L = 10 ** (4.2 + v); heat = R() < 0.3 ? 3600 : 8000 + 16000 * R(); }   // supergiants
    else if (l > 2 && (g.kind === 'e' || R() < 0.7)) { o.m = Math.min(o.m, 2.5); L = 10 ** (l === 3 ? 1.3 + v : 2.2 + v * 0.9); heat = 5100 - 430 * Math.log10(L); }   // red giants
    else { if (l > 2) o.m = l === 3 ? 2.5 + u : 3.5 + 3.5 * u; L = o.m < 0.43 ? 0.23 * o.m ** 2.3 : o.m ** 4; heat = 5770 * (L / o.m ** 1.6) ** 0.25; }
    o.abs = 4.8 - 2.5 * Math.log10(L); o.R = Math.sqrt(L) * (5770 / heat) ** 2; o.like = clamp(2000 * (heat / 5600) ** 2, 300, 7000);
    if (gi || !known(g, o)) out.push(o);
  }
  return out;
}
// Near the Sun every star is known, and so is every star that the eye can see from the Earth: none is made up there.
function known(g, o) { const d = Math.hypot(o.x + long(g), o.y, o.z); return d < 100 || o.abs + 5 * Math.log10(d / 32.616) < 6.6; }

// ---- The black hole in a galaxy's middle ----
// What it weighs (Suns), as measured; 0: none has been found. The others have an estimate by the galaxy's size, and the small and the shapeless none.
const HOLES = { 'Linnunrata': 4.3e6, 'Andromedan galaksi': 1.4e8, 'Kolmion galaksi': 0, 'M32': 2.5e6, 'M110': 0, 'NGC 300': 0, 'M81': 7e7, 'M82': 3e7, 'Centaurus A': 5.5e7, 'M94': 6.8e6, 'M64': 1.6e6, 'M106': 3.9e7, 'M104': 6.6e8,
  'M66': 8.5e6, 'M96': 7.7e6, 'NGC 1300': 7.6e7, 'M77': 8.4e6, 'M49': 2.5e9, 'M87': 6.5e9, 'NGC 1275': 8e8, 'NGC 4889': 2.1e10, 'IC 1101': 4e10, '3C 273': 3e8, 'M84': 9.3e8, 'M60': 4.7e9, 'M59': 3.9e8, 'M105': 4.2e8, 'NGC 3115': 9e8 }, GUESSED = ['M82', 'IC 1101'];
const HOLE_NAMES = { 'Linnunrata': 'Sagittarius A*', 'M87': 'M87*' }, sunsOf = m => { const [v, word] = m < 1e9 ? [m / 1e6, 'miljoonaa'] : [m / 1e9, 'miljardia']; return NUMBERS.format(+v.toPrecision(2)) + ' ' + word; };
const holeOf = g => HOLES[g.name] ?? (g.kind === 'i' || g.wide < 3e4 ? 0 : g.kind === 'e' ? 4e8 * (g.wide / 1e5) ** 2 : 1.5e7 * (g.wide / 1e5) ** 1.5), holeR = m => m * 1.58e-6;   // the radius it is drawn with (two Schwarzschild radii), which is its true one
// The middle as a place to go to. Its number is 'm' + galaxy + '.c'.
function centreOf(g) {
  if (g?.centre !== undefined || !g) return g?.centre || null; const hole = holeOf(g); if (!hole) return g.centre = null;
  const gi = GALAXIES.indexOf(g), n = 'm' + gi + '.c', wide = holeR(hole) / AU, sure = HOLES[g.name] && !GUESSED.includes(g.name), times = v => NUMBERS.format(+v.toPrecision(2)) + ' kertaa ';
  return g.centre = MADE[n] = { n, id: n, x: g.x, y: g.y, z: g.z, name: HOLE_NAMES[g.name] || 'Musta aukko', made: true, galaxy: g, hole, kind: 'aukko', seed: gi + 1, like: 7000, abs: -7, mag: 9, R: 5, known: false, planets: [], worlds: true, away: distance(long(g)),
    about: 'Jättimäinen musta aukko galaksin keskellä. Se painaa ' + (sure ? '' : 'arviolta ') + 'yhtä paljon kuin ' + sunsOf(hole) + ' Aurinkoa ja on ' + (wide < 1 ? times(wide * 107.5) + 'Auringon' : times(wide / 2) + 'Maan radan') + ' levyinen. ' + (gi ? 'Tähdet sen ympärillä on arvottu.' : 'Oikeat tähdet kiertävät sitä mitatuilla radoillaan.') };
}
// The stars nearest to the Milky Way's: [name, half the long axis (Earth's distances), eccentricity, inclination, node, pericentre (degrees), year when nearest], Gillessen and others 2017.
const NEAREST = [['S2', 1034, 0.884, 134.2, 226.9, 65.5, 2018.38], ['S55', 892, 0.721, 150.1, 325.5, 331.5, 2009.34], ['S38', 1172, 0.82, 171.1, 101.1, 18, 2003.19], ['S13', 2186, 0.425, 24.7, 74.5, 245.2, 2004.86], ['S12', 2472, 0.888, 33.6, 230.1, 317.9, 1995.59]];
// Puts the hole and its stars into w. They go round it as their elements say, seen from the Sun as from the Earth's sky: north, east and away.
function fillCentre(w, s, R, shine) {
  const M = s.hole * 2000, hole = makeBody(w, 'aukko', { m: M, big: holeR(s.hole) / radius('hole', M), name: s.name, giant: true }), g = s.galaxy, far = long(g), ra = Math.atan2(-g.z, g.x) * 360 / TAU, dec = Math.asin(g.y / far) * 360 / TAU;
  const axes = [toward(ra, dec + 90), toward(ra + 90, 0), toward(ra, dec)], real = g === GALAXIES[0], least = Math.max(14 * hole.r, AU * Math.cbrt(9 * s.hole)) / AU; w.bodies.push(hole); let most = 0;
  for (const [name, a, e, i, node, peri, near] of real ? NEAREST : [1, 1.5, 2.2, 3.2].map((k, j) => ['Tähti ' + (j + 1), least * k, R() * 0.35, Math.acos(R() * 2 - 1) * 360 / TAU, R() * 360, R() * 360, 2027 - R() * 1e3])) {
    const year = Math.sqrt(a ** 3 / s.hole), mean = (2027 - near) / year % 1 * TAU, [I, O, P] = [i, node, peri].map(v => v * TAU / 360); let E = mean; for (let k = 0; k < 60; k++) E -= (E - e * Math.sin(E) - mean) / (1 - e * Math.cos(E));
    const r = a * AU * (1 - e * Math.cos(E)), t = 2 * Math.atan2(Math.sqrt(1 + e) * Math.sin(E / 2), Math.sqrt(1 - e) * Math.cos(E / 2)), k = Math.sqrt(G * M / (a * AU * (1 - e * e)));
    const way = (c, d) => { const q = [Math.cos(O) * c - Math.sin(O) * d * Math.cos(I), Math.sin(O) * c + Math.cos(O) * d * Math.cos(I), d * Math.sin(I)], o = {}; for (const x of ['x', 'y', 'z']) o[x] = axes.reduce((sum, v, j) => sum + v[x] * q[j], 0); return o; };
    const at = way(r * Math.cos(t + P), r * Math.sin(t + P)), v = way(-k * (Math.sin(t + P) + e * Math.sin(P)), k * (Math.cos(t + P) + e * Math.cos(P)));
    w.bodies.push(makeBody(w, 'tahti', { ...at, vx: v.x, vy: v.y, vz: v.z, name, ...shine(name === 'S2' ? { m: 6500, like: 7000, R: 5.5, L: 2e4 } : { m: 6000, like: 6500, R: 4, L: 4000 }) })); most = Math.max(most, a * AU * (1 + e));
  }
  w.view = hole.r * 14; w.edge = Math.max(EDGE * 1.01, most * 4);
}

// ---- One star ----
const MADE = {}, CLASSES = ['Punainen kääpiötähti', 'Auringon kaltainen tähti', 'Aurinkoa kirkkaampi tähti', 'Jättiläistähti', 'Kirkas jättiläistähti', 'Ylijättiläinen'];
function madeStar(id) {
  if (MADE[id]) return MADE[id]; const middle = /^m(\d+)\.c$/.exec(id); if (middle) return centreOf(GALAXIES[+middle[1]]); const m = /^m(\d+)\.(\d)\.(-?\d+)\.(-?\d+)\.(-?\d+)\.(\d+)$/.exec(id); if (!m) return null; const [gi, l, X, Y, Z] = m.slice(1).map(Number), g = GALAXIES[gi];
  const o = g && LEVELS[l] && starsIn(gi, l, X, Y, Z).find(o => o.id === id); if (!o) return null;
  const v = fromGalaxy(g, o), R = rng(o.seed), ABC = 'ABCDEFGHJKLMNPRSTUVXYZ', letter = () => ABC[Math.floor(R() * ABC.length)], name = letter() + letter() + '‑' + (1000 + Math.floor(R() * 9000)), planets = planetsOf(o, l, R), at = { x: g.x + v.x, y: g.y + v.y, z: g.z + v.z };
  return MADE[id] = { ...o, ...at, n: id, name, made: true, galaxy: g, m: clamp(o.m * 2000, 160, 6500), away: distance(long(at)), known: false, mag: 9, planets, worlds: planets.length > 0,
    about: CLASSES[l] + '. ' + (gi ? 'Galaksi on oikea' : 'Täällä on oikeasti satoja miljardeja tähtiä') + ', mutta tämä tähti' + (planets.length ? ' ja sen ' + (planets.length > 1 ? planets.length + ' planeettaa' : 'planeetta') : '') + ' on arvottu oikean näköisesti.' + (planets.length ? '' : ' Planeettoja ei ole, mutta voit tehdä sille omia.') };
}
// Planets as they have been found round such stars: small ones close in, in rows of much the same size, most often round red dwarfs; a gas giant
// farther out round one star in ten, more often round a heavy one; a hot one right beside one in a hundred. [name, type, distance, mass, more] as in REAL.
function planetsOf(o, l, R) {
  if (l > 2) return []; const out = [], L = 10 ** (0.4 * (4.8 - o.abs)), jupiter = () => 4 * 0.3 * 16 ** R(), log = (a, b) => a * (b / a) ** R();
  if (R() < 0.01) return [['b', 'kaasu', 40 * log(0.03, 0.07) * Math.sqrt(o.m), jupiter(), { ring: 0 }]];
  const giant = R() < [0.03, 0.1, 0.2][l] ? log(1.2, 9) * Math.sqrt(o.m) : 0, count = [[0, 1, 1, 2, 2, 3, 3, 4, 5, 6], [0, 0, 1, 1, 2, 2, 3, 3, 4, 6], [0, 0, 0, 0, 0, 1, 1, 2, 2, 3]][l][Math.floor(R() * 10)];
  let a = l ? log(0.05, 0.4) * Math.sqrt(o.m) : log(0.02, 0.09); const usual = log(0.5, 9);   // the Earth's masses
  for (let i = 0; i < count && (!giant || a < giant / 2); i++) {
    const m = usual * log(0.6, 1.6), cold = 279 * L ** 0.25 / Math.sqrt(a);   // kelvins, without air
    if (m > 6) out.push(['', 'kaasu', a * 40, m / 79, { ring: 0 }]); else out.push(['', cold > 225 && cold < 290 && R() < 0.5 ? 'vesi' : 'kivi', a * 40, m * 2, {}]); if (out.at(-1)[1] === 'vesi') out.at(-1)[4].water = 0.3 + 0.5 * R();
    a *= log(1.4, 2.1);
  }
  if (giant) out.push(['', 'kaasu', giant * 40, jupiter(), { ring: R() < 0.3 ? 1 : 0 }]); out.forEach((p, i) => { p[0] = 'bcdefghi'[i]; }); return out;
}
const isStar = n => Number.isInteger(n) ? n > 0 && n < STARS : typeof n === 'string' && !!madeStar(n);
const starAt = n => typeof n === 'string' ? madeStar(n) : charted()[n];

// ---- Where one is ----
const galaxyOf = n => starAt(n).galaxy || GALAXIES[0], hostNow = () => map?.at || galaxyOf(place);
const apart = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
// How far the eye is from the star it belongs to: a made-up one where one is, else the Sun. It tells how the sky is drawn, and so goes evenly,
// by powers of ten, from the one to the other on a flight.
function outside(e = G3D.eye) {
  const f = map?.fly, from = s => s.made ? Math.min(long(e), apart(s, e)) : long(e), a = from(starAt(place)); if (!f || f.s.axis) return a;
  const k = clamp(f.t, 0, 1); return (1 + a) ** (1 - k) * (1 + from(f.s)) ** k - 1;
}
// The stars round a place, as they are drawn: thinner towards the edge, so that no edge is seen.
function starsRound(s) {
  const g = s.galaxy || GALAXIES[0], gi = GALAXIES.indexOf(g), p = inGalaxy(g, { x: s.x - g.x, y: s.y - g.y, z: s.z - g.z }), out = [];
  LEVELS.forEach(([c], l) => {
    const [X, Y, Z] = [p.x, p.y, p.z].map(v => Math.floor(v / c)), end = REACH * c;
    for (let i = -REACH; i <= REACH; i++) for (let j = -REACH; j <= REACH; j++) for (let k = -REACH; k <= REACH; k++) if (Math.hypot(i, j, k) < REACH + 1)
      for (const o of starsIn(gi, l, X + i, Y + j, Z + k)) { const d = Math.hypot(o.x - p.x, o.y - p.y, o.z - p.z) / end; if (d < 1 && o.seed / 4294967296 > d * 1.33 - 0.33) { const v = fromGalaxy(g, { x: o.x - p.x, y: o.y - p.y, z: o.z - p.z }); out.push({ id: o.id, abs: o.abs, like: o.like, dx: v.x, dy: v.y, dz: v.z, x: s.x + v.x, y: s.y + v.y, z: s.z + v.z }); } }
  });
  return out;
}
// The star that a finger on a galaxy means: where the way the finger points meets its disc (a round one: the level through its middle).
function starUnder(g, x, y) {
  const e = inGalaxy(g, { x: G3D.eye.x - g.x, y: G3D.eye.y - g.y, z: G3D.eye.z - g.z }), w = inGalaxy(g, G3D.way(x, y)), l = long(e) || 1, n = g.kind === 's' && Math.abs(w.z) > 0.15 ? { x: 0, y: 0, z: 1 } : { x: e.x / l, y: e.y / l, z: e.z / l };
  const k = -(e.x * n.x + e.y * n.y + e.z * n.z) / (w.x * n.x + w.y * n.y + w.z * n.z); if (!(k > 0)) return null; const p = { x: e.x + w.x * k, y: e.y + w.y * k, z: e.z + w.z * k }, gi = GALAXIES.indexOf(g); if (!crowd(g, p)) return null;
  for (const l of [1, 2, 4, 5]) {   // one like the Sun where there are any
    const c = LEVELS[l][0], [X, Y, Z] = [p.x, p.y, p.z].map(v => Math.floor(v / c)); let best = null, top = Infinity;
    for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) for (let h = -2; h <= 2; h++) for (const o of starsIn(gi, l, X + i, Y + j, Z + h)) { const d = apart(o, p); if (d < top) { top = d; best = o; } }
    if (best) return best.id;
  }
  return null;
}
