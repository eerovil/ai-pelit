'use strict';
// Mahdoton talo v1: the rooms and the rules in plain numbers, with no drawing.
// Every room has coordinates of its own, in metres: x from left to right, z from 0 at the near wall
// (south) to -d at the far one (north), y up. Rooms touch only through ports: an opening in one
// room that leads to an opening in another, wherever that is. That is what makes the house impossible.
// Yaw 0 looks along -z and grows to the left. A port's yaw is the way one walks when leaving by it.
const TAU = Math.PI * 2, STEP = 1 / 60;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const wrap = a => { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a; };
const WALK = 3.4, SLOW = 1.8, EYE = 1.6, TALL = 1.75, WIDE = 0.28, STEP_UP = 0.35, GRAV = 16;
const COYOTE = 0.12;      // seconds one stays up after the floor is gone
const DEEP = -14;         // the bottom of a pit, lost in white
const TINY = 0.2;         // what the shrinking passage does to one's size
const COL = { white: '#f6f5f0', ink: '#16181d', blue: '#2f7bff', yellow: '#ffc400', red: '#ff4a3a', green: '#1fb562', stone: '#dcdad2', wood: '#d9a066', off: '#b9b8b2' };
const NORTH = 0, WEST = Math.PI / 2, SOUTH = Math.PI, EAST = -Math.PI / 2;
const YAW = { n: NORTH, w: WEST, s: SOUTH, e: EAST };

// ---- Building rooms ----
const ROOMS = {};
const box = (x0, z0, x1, z1, y0, y1, c, more) => Object.assign({ x0, z0, x1, z1, y0, y1, c }, more);
// A wall stands from one floor point to another. Its doors: [metres from the start to the door's middle, width, height].
const wall = (x0, z0, x1, z1, y0, y1, c, doors) => ({ x0, z0, x1, z1, y0, y1, c, doors: doors || [] });
function addPort(R, key, x, z, a, to, o) {
  R.ports[key] = Object.assign({ key, room: R.id, x, y: 0, z, a, w: 1.4, h: 2.4, k: 1, to }, o);
}
// A box of a room. doors: { side letter or any key: { side, at, to, w, h, y, k, c } }; `to` is
// 'room.port' or a function that tells it. k: how much bigger everything is on the other side.
function room(id, name, w, d, o) {
  const R = ROOMS[id] = Object.assign({ id, name, w, d, h: 3.6, c: COL.white, floorC: COL.white, walls: [], boxes: [], items: [], signs: [], ports: {}, start: [0, -0.9, NORTH] }, o);
  const X = w / 2, low = R.pit ? DEEP : 0, sides = { n: [-X, -d, X, -d], s: [-X, 0, X, 0], w: [-X, -d, -X, 0], e: [X, -d, X, 0] };
  for (const s of 'nswe') {
    const mine = Object.entries(R.doors || {}).filter(([k, q]) => (q.side || k) === s).map(([key, q]) => {
      const flat = s === 'n' || s === 's', { at = flat ? 0 : -d / 2, y = 0, w = 1.4, h = 2.4, k = 1 } = q;
      addPort(R, key, flat ? at : sides[s][0], flat ? sides[s][1] : at, YAW[s], q.to, { y, w, h, k });
      return { at: flat ? at + X : at + d, w, h, y, c: q.c };
    });
    R.walls.push(wall(...sides[s], low, R.h, R.c, mine));
  }
  // The floor: one sheet, or blocks that rise out of a pit ([from z, to z]).
  for (const [z0, z1] of R.pit || []) R.boxes.push(box(-X, z1, X, z0, DEEP, 0, R.floorC));
  return R;
}
// A door that hides in the floor, just inside a port. s: 0 shut ... 1 open.
const sinker = (x0, z0, x1, z1, h, c) => box(x0, z0, x1, z1, 0, h, c, { kind: 'sink', s: 0 });
const PLANKS = 9, GAP = 3;
const planks = () => Array.from({ length: PLANKS }, (_, i) => box(-0.7, -GAP - (i + 1) * 0.8, 0.7, -GAP - i * 0.8, -0.12, 0, COL.blue, { kind: 'gone', s: 1 }));
const sign = (t, x, y, z, a, w) => ({ t, x, y, z, a, w: w || 2.2 });
const over = (t, d) => sign(t, 0, 3.03, 0.02 - d, NORTH, 3);   // over the door of the far wall, in sight from the start

// The hall. Its front door leads to itself. The way out is the little house in the middle.
room('eteinen', 'Eteinen', 11, 11, {
  h: 4.4, start: [0, -1.6, NORTH],
  doors: { s: { to: 'eteinen.s' }, w: { to: 'ujo.s', c: COL.blue }, n: { to: 'rengas0.s', c: COL.yellow }, e: { to: 'koko.s', c: COL.red } },
  signs: [sign('Kolme valoa avaa pikkutalon. Ulos pääsee vain siitä.', 0, 3.35, -10.98, NORTH, 3.2), sign('ULOS', 0, 2.85, -0.02, SOUTH, 1.1)],
});
{
  const R = ROOMS.eteinen, z = -5, r = 0.8;
  R.walls.push(wall(-r, z + r, r, z + r, 0, 1, COL.white, [{ at: r, w: 1.4 * TINY, h: 2.4 * TINY, y: 0, c: COL.green }]), wall(-r, z - r, r, z - r, 0, 1, COL.white), wall(-r, z - r, -r, z + r, 0, 1, COL.white), wall(r, z - r, r, z + r, 0, 1, COL.white));
  addPort(R, 'talo', 0, z + r, NORTH, 'loppu.s', { w: 1.4 * TINY, h: 2.4 * TINY, k: 1 / TINY });
  for (let i = 0; i < 4; i++) R.boxes.push(box(-0.95 + i * 0.24, z - 0.95, 0.95 - i * 0.24, z + 0.95, 1 + i * 0.16, 1.16 + i * 0.16, COL.stone));
  R.items.push(box(-0.16, z + r, 0.16, z + r + 0.02, 0, 0.49, COL.ink, { kind: 'sink', s: 0 }));
  ['blue', 'yellow', 'red'].forEach((k, i) => { for (const on of [false, true]) R.items.push(box(-0.44 + i * 0.34, z + r - 0.05, -0.24 + i * 0.34, z + r + 0.16, 1.17, 1.37, on ? COL[k] : COL.off, { kind: 'show', show: g => !!g.lamps[k] === on })); });
  R.tick = g => { R.items[0].s = clamp(R.items[0].s + (lit(g) === 3 ? STEP : -1), 0, 1); };
}
const lit = g => Object.keys(g.lamps).length;

// ---- The blue wing: what one looks at ----
room('ujo', 'Ujo ovi', 5, 8, {
  doors: { s: { to: 'eteinen.w', c: COL.blue }, n: { to: 'silta.s', c: COL.blue } },
  items: [sinker(-0.75, -7.99, 0.75, -7.85, 2.45, COL.blue)],
  signs: [over('Tuijottamalla ei mikään aukea.', 8)],
  // Who comes in through the door finds it open: shut, it would push one straight back out.
  enter(g, key) { if (key === 'n') ROOMS.ujo.items[0].s = 1; },
  tick: shy,
});
// Shut in a blink when seen, open when not. It never shuts on someone standing in the doorway.
function shy(g) {
  const it = ROOMS[g.room].items.find(i => i.kind === 'sink'), seen = [0.1, 0.6, 1.2, EYE, 2.3].some(y => [-0.7, 0, 0.7].some(x => sees(g, x, y, it.z1)));
  const was = it.s, open = !seen || (was > 0.5 && Math.hypot(g.x, g.z - it.z1) < 0.75);
  it.s = clamp(it.s + (open ? 2.5 : -7) * STEP, 0, 1);
  if (was > 0.5 && it.s <= 0.5) g.fx.push('shut');
  if (was < 0.5 && it.s >= 0.5) g.fx.push('open');
}
room('silta', 'Silta', 6, 13, {
  pit: [[0, -GAP], [-GAP - PLANKS * 0.8, -13]],
  doors: { s: { to: 'ujo.n', c: COL.blue }, n: { to: 'kehys0.s', c: COL.blue } },
  items: planks(), signs: [over('Katso, mihin astut.', 13)],
  tick: bridge,
});
// A plank is there only while some of it is seen. It holds at once, and is seen and heard rising into place.
function bridge(g) {
  let click = false;
  for (const it of ROOMS[g.room].items) if (it.kind === 'gone') {
    const seen = [it.z0, (it.z0 + it.z1) / 2, it.z1].some(z => sees(g, 0, 0, z));
    if (seen && it.s === 1 && Math.abs(g.z - it.z1) < 3) click = true;
    it.s = seen ? Math.max(0, it.s - 4 * STEP) : 1;
  }
  if (click) g.fx.push('plank');
}
// Three rooms alike but for the bridge. A frame shows the next one, and walking through it is how one gets there.
['', 'L', 'R'].forEach((side, n) => {
  const x = side === 'L' ? -1.45 : 1.45, R = room('kehys' + n, 'Kehykset', 9, 13, {
    pit: [[0, -5], [-10, -13]],
    doors: { s: { to: 'silta.n', c: COL.blue }, n: { to: 'valo-blue.s', c: COL.blue } },
    signs: [over('Kaikki riippuu siitä, mistä katsoo.', 13)],
  });
  if (side) R.boxes.push(box(x - 0.7, side === 'L' ? -7.6 : -10, x + 0.7, -5, -0.14, 0, COL.blue));
  for (const [fx, to] of [[-1.45, 'kehys1'], [1.45, 'kehys2']]) {
    const key = fx < 0 ? 'vasen' : 'oikea';
    for (const s of [-1, 1]) R.boxes.push(box(fx + s * 0.78 - 0.06, -3.66, fx + s * 0.78 + 0.06, -3.54, 0, 2.5, COL.blue));
    R.boxes.push(box(fx - 0.84, -3.66, fx + 0.84, -3.54, 2.4, 2.52, COL.blue));
    if (to !== R.id) addPort(R, key, fx, -3.6, NORTH, to + '.' + key + 'T');
    addPort(R, key + 'T', fx, -3.6, SOUTH, 'kehys0.' + key);
  }
});

// ---- The yellow wing: where one goes ----
// A walk round a pillar. Each time over the line north of it, one is in the next ring or the one before.
for (let n = -3; n <= 3; n++) {
  const near = Math.abs(n), on = m => 'rengas' + clamp(m, -3, 3);
  const R = room('rengas' + n, 'Kierros', 9, 9, {
    start: [0, -0.6, NORTH], doors: near === 0 ? { s: { to: 'eteinen.n', c: COL.yellow } } : near === 3 ? { s: { to: 'laatikko0.s', c: COL.yellow } } : {},
    signs: near === 0 ? [sign('Kolmas kerta toden sanoo.', 0, 1.7, -2.48, NORTH, 1.3)] : near === 3 ? [] : [sign('I'.repeat(near), 0, 1.7, -0.02, SOUTH, 1.2)],
  });
  R.boxes.push(box(-2, -6.5, 2, -2.5, 0, R.h, near === 3 ? COL.yellow : COL.white));
  addPort(R, 'ita', 0, -7.75, EAST, on(n + 1) + '.lansi', { w: 2.5, h: R.h });
  addPort(R, 'lansi', 0, -7.75, WEST, on(n - 1) + '.ita', { w: 2.5, h: R.h });
}
// A box with four ways in, each to a long passage that cannot fit inside. The floor tells the right colour.
const SIDES = { s: [NORTH, 'red', 'n'], n: [SOUTH, 'green', 's'], w: [EAST, 'blue', 'e'], e: [WEST, 'yellow', 'w'] };
const ORDER = ['blue', 'green', 'red'];
for (let n = 0; n <= 3; n++) {
  const R = room('laatikko' + n, 'Laatikko', 11, 11, {
    floorC: n < 3 ? COL[ORDER[n]] : COL.white, signs: [sign(n < 3 ? 'Sama laatikko, monta sisusta.' : 'Perillä!', 0, 3.22, -4.05, NORTH, 2.4)],
    doors: Object.assign({ s: { to: 'rengas3.s', c: COL.yellow } }, n === 3 ? { e: { to: 'portaat0.s', c: COL.yellow } } : {}),
  });
  const z = -5.5, r = 1.3, at = { s: [0, z + r], n: [0, z - r], w: [-r, z], e: [r, z] };
  for (const [s, [a, c, far]] of Object.entries(SIDES)) {
    const [x, y] = at[s], flat = s === 's' || s === 'n';
    R.walls.push(wall(flat ? -r : x, flat ? y : z - r, flat ? r : x, flat ? y : z + r, 0, 2.7, COL[c], [{ at: r, w: 1.4, h: 2.4, y: 0, c: COL.ink }]));
    addPort(R, 'laa-' + s, x, y, a, `kaytava${n}${s}.s`);
    const to = c === ORDER[n] ? n + 1 : n === 3 ? 3 : 0;
    room(`kaytava${n}${s}`, 'Laatikko', 2, 7, { h: 2.7, c: COL[c], doors: { s: { to: `laatikko${n}.laa-${s}` }, n: { to: `laatikko${to}.laa-${far}` } } });
  }
  R.boxes.push(box(-r - 0.1, z - r - 0.1, r + 0.1, z + r + 0.1, 2.7, 2.85, COL.white));
}
// Up the left stairs or down the right ones, one comes back to the same landing. Turning round past the middle does not.
for (const n of [0, 1]) {
  room('portaat' + n, 'Portaat', 7, 5, {
    doors: Object.assign({ s: { to: 'laatikko3.e', c: COL.yellow }, ylos: { side: 'n', at: -1.8, to: 'askelmat.s' }, alas: { side: 'n', at: 1.8, to: 'askelmat.n' } }, n ? { e: { to: 'valo-yellow.s', c: COL.yellow } } : {}),
    signs: [sign('Joskus on viisasta kääntyä kesken matkan.', 0, 1.9, -4.98, NORTH, 1.8)],
  });
}
const FLIGHT = 14, RISE = 0.2, RUN = 0.34;
room('askelmat', 'Portaat', 2.4, 1.4 + FLIGHT * RUN + 1.4, {
  h: 6, doors: { s: { to: g => g.turn === 's' ? 'portaat1.ylos' : 'portaat0.ylos' }, n: { y: FLIGHT * RISE, to: g => g.turn === 'n' ? 'portaat1.alas' : 'portaat0.alas' } },
  enter(g, key) { g.side = key; g.turn = null; },
  tick(g) { if (g.side === 's' ? g.z < -3.9 : g.z > -3.7) g.turn = g.side; },
});
for (let i = 0; i < FLIGHT; i++) ROOMS.askelmat.boxes.push(box(-1.2, -ROOMS.askelmat.d, 1.2, -1.4 - i * RUN, i * RISE, (i + 1) * RISE, i % 2 ? COL.yellow : COL.white));

// ---- The red wing: size and pace ----
const HOLE = { w: 2.2 * TINY, h: 2.6 * TINY };
room('koko', 'Suppilo', 8, 8, {
  doors: {
    s: { to: 'eteinen.e', c: COL.red }, w: { at: -4, w: 2.2, h: 2.6, to: 'suppilo.s', c: COL.red }, e: { at: -4, w: HOLE.w, h: HOLE.h, to: 'suppilo.n', c: COL.red },
    n: { at: 2, w: 1.4 * TINY, h: 2.4 * TINY, k: 1 / TINY, to: 'hauras.s', c: COL.red },
  },
  signs: [sign('Pieni pääsee sinne, minne iso ei.', -0.5, 1.9, -7.98, NORTH, 2.4)],
});
{ // The passage narrows, and whoever walks it shrinks at the same rate, so it seems to go on as it was.
  const L = 7, R = room('suppilo', 'Suppilo', 2.2, L, { floorC: COL.red });
  const half = z => 1.1 * shrink(z), top = z => 2.6 * shrink(z), N = 7;
  R.walls = []; R.floor = false; R.quads = [];
  for (let i = 0; i < N; i++) {
    const a = -i * L / N, b = -(i + 1) * L / N, c = i % 2 ? COL.white : COL.stone;
    for (const s of [-1, 1]) {
      R.walls.push(Object.assign(wall(s * half(a), a, s * half(b), b, 0, 9, c), { hidden: true }));
      R.quads.push({ p: [[s * half(a), 0, a], [s * half(b), 0, b], [s * half(b), top(b), b], [s * half(a), top(a), a]], c });
    }
    for (const y of [() => 0, top]) R.quads.push({ p: [[-half(a), y(a), a], [half(a), y(a), a], [half(b), y(b), b], [-half(b), y(b), b]], c: y === top ? c : i % 2 ? COL.red : COL.white });
  }
  addPort(R, 's', 0, 0, SOUTH, 'koko.w', { w: 2.2, h: 2.6 });
  addPort(R, 'n', 0, -L, NORTH, 'koko.e', { w: HOLE.w, h: HOLE.h });
  R.enter = g => { g.base = g.size / shrink(g.z); };
  R.tick = g => { g.size = Math.max(0.03, g.base * shrink(g.z)); };
}
function shrink(z) { return 1 + (TINY - 1) * clamp(-z / 7, 0, 1); }
const TILE = 1.4;
room('hauras', 'Hauras lattia', 7, 14, {
  pit: [[0, -2.8], [-2.8 - 6 * TILE, -14]],
  doors: { s: { to: 'koko.n', k: TINY, c: COL.red }, n: { to: 'odotus.s', c: COL.red } },
  signs: [over('Hiljaa hyvä tulee.', 14)],
  items: Array.from({ length: 30 }, (_, i) => { const x = -3.5 + i % 5 * TILE, z = -2.8 - Math.floor(i / 5) * TILE; return box(x, z - TILE, x + TILE, z, -0.16, 0, (i + Math.floor(i / 5)) % 2 ? COL.red : COL.white, { kind: 'fall', s: 0 }); }),
  // A tile gives way under quick feet: a crack first, then it drops. A slow step lets it settle again.
  tick(g) {
    for (const it of ROOMS.hauras.items) {
      if (it.s >= 1) { it.s += STEP; if (it.s > 5) it.s = 0; continue; }
      const on = g.ground && g.x >= it.x0 && g.x <= it.x1 && g.z >= it.z0 && g.z <= it.z1, was = it.s;
      it.s = clamp(it.s + (on && g.pace > SLOW ? 7 : -1.5) * STEP, 0, 1);
      if (!was && it.s) g.fx.push('crack');
      if (it.s >= 1) g.fx.push('drop');
    }
  },
});
room('odotus', 'Odotus', 5, 9, {
  doors: { s: { to: 'hauras.n', c: COL.red }, n: { to: 'valo-red.s', c: COL.red } },
  items: [sinker(-2.5, -5.4, 2.5, -4.8, 3.6, COL.red)],
  signs: [sign('Malta hetki.', 0, 2.6, -4.6, NORTH, 1.8)],
  // The wall sinks for someone who stands still, and comes back up for anyone who does not. Once down it stays down.
  tick(g) {
    const it = ROOMS.odotus.items[0], was = it.s;
    if (was >= 1) return;
    it.s = clamp(it.s + (g.still > 0.4 ? 1 / 7 : g.still > 0 ? 0 : -0.7) * STEP, 0, 1);
    if (it.s >= 1) g.fx.push('solved');
  },
});

// ---- A light at the end of each wing ----
for (const [k, from, back] of [['blue', 'kehys0.n', 'eteinen.w'], ['yellow', 'portaat1.e', 'eteinen.n'], ['red', 'odotus.n', 'eteinen.e']]) {
  const R = room('valo-' + k, 'Valo', 5, 6, { c: COL.stone, doors: { s: { to: from, c: COL[k] }, n: { to: back } }, signs: [sign('Eteiseen', 0, 2.75, -5.98, NORTH, 1.2)] });
  R.boxes.push(box(-0.3, -3.3, 0.3, -2.7, 0, 0.8, COL.white));
  R.items.push(box(-0.2, -3.2, 0.2, -2.8, 0.95, 1.35, COL[k], { kind: 'show', show: g => !g.lamps[k], spin: true }));
  R.tick = g => { if (!g.lamps[k] && Math.hypot(g.x, g.z + 3) < 1.15) { g.lamps[k] = 1; g.fx.push('lamp'); } };
}

// ---- The way out ----
room('loppu', 'Viimeinen huone', 6, 12.2, {
  pit: [[0, -GAP], [-GAP - PLANKS * 0.8, -12.2]],
  doors: { s: { to: 'eteinen.talo', k: TINY, c: COL.green }, n: { to: 'piha.ovi', c: COL.green } },
  items: [...planks(), sinker(-0.75, -12.19, 0.75, -12.05, 2.45, COL.green)],
  signs: [over('Tiedät jo, miten.', 12.2)],
  enter(g, key) { if (key === 'n') ROOMS.loppu.items.find(i => i.kind === 'sink').s = 1; },
  tick(g) { bridge(g); shy(g); },
});
// Outside the whole house is a hut. The yard has no walls, only an edge one cannot pass.
{
  const green = '#8fd07a', R = room('piha', 'Piha', 40, 40, { h: 80, c: '#bfe3ff', floorC: green, sky: true, start: [0, -23, NORTH] });
  const z = -25, r = 1.6;
  R.walls.push(wall(-r, z, r, z, 0, 2.8, COL.white, [{ at: r, w: 1.4, h: 2.4, y: 0, c: COL.green }]), wall(-r, z + 2 * r, r, z + 2 * r, 0, 2.8, COL.white), wall(-r, z, -r, z + 2 * r, 0, 2.8, COL.white), wall(r, z, r, z + 2 * r, 0, 2.8, COL.white));
  for (let i = 0; i < 4; i++) R.boxes.push(box(-r - 0.3 + i * 0.45, z - 0.3, r + 0.3 - i * 0.45, z + 2 * r + 0.3, 2.8 + i * 0.35, 3.15 + i * 0.35, COL.red));
  addPort(R, 'ovi', 0, z, SOUTH, 'loppu.n');
  for (let i = 0; i < 7; i++) R.boxes.push(box(-0.6, z - 1.6 - i * 1.3, 0.6, z - 0.6 - i * 1.3, 0, 0.05, COL.stone));
  for (const [x, t, s] of [[-7, -30, 1], [6, -33, 1.3], [-11, -36, 1.5], [12, -28, 1.1], [-5, -38, 1.2], [9, -38, 1], [-13, -22, 1.3], [14, -18, 1.2], [-8, -12, 1]]) {
    R.boxes.push(box(x - 0.2 * s, t - 0.2 * s, x + 0.2 * s, t + 0.2 * s, 0, 1.2 * s, COL.wood));
    for (let i = 0; i < 3; i++) R.boxes.push(box(x - (1.3 - i * 0.4) * s, t - (1.3 - i * 0.4) * s, x + (1.3 - i * 0.4) * s, t + (1.3 - i * 0.4) * s, (1.2 + i) * s, (2.2 + i) * s, COL.green));
  }
  R.tick = g => { if (!g.won && g.z < -31) { g.won = true; g.fx.push('won'); } };
}
// Wherever one falls, one lands here, and its door leads back there.
room('kellari', 'Kellari', 4.5, 5, { h: 12, c: COL.stone, doors: { n: { to: g => (g.fell || 'eteinen') + '.s' } }, signs: [sign('Ei se mitään. Yritä toisin.', 0, 2.95, -4.98, NORTH)] });

// What the map shows: three wings, and the rooms without one. A room that has several forms goes by its first.
const MAP = [['eteinen', 'loppu', 'piha'], ['ujo', 'silta', 'kehys0', 'valo-blue'], ['rengas0', 'laatikko0', 'portaat0', 'valo-yellow'], ['koko', 'hauras', 'odotus', 'valo-red']];
const mapRoom = id => MAP.flat().find(m => m === id || ROOMS[m].name === ROOMS[id].name && !m.startsWith('valo'));

// ---- The player ----
const view = { hx: 0.5, hy: 0.77 };   // how wide and high the eye sees: tangents of the half angles
function newGame(saved) {
  // goTo sets the rest: the room, the place and the speed.
  const g = { pace: 0, still: 0, lastYaw: 0, lastPitch: 0, lamps: {}, found: {}, fell: null, falls: 0, won: false, fx: [] };
  for (const R of Object.values(ROOMS)) for (const it of R.items) it.s = it.kind === 'gone' ? 1 : 0;
  if (saved && typeof saved === 'object') {
    for (const k of ['blue', 'yellow', 'red']) if (saved.lamps && saved.lamps[k]) g.lamps[k] = 1;
    for (const k of MAP.flat()) if (saved.found && saved.found[k]) g.found[k] = 1;
    g.falls = saved.falls > 0 ? Math.floor(saved.falls) : 0; g.won = saved.won === true;
  }
  if (lit(g) === 3) ROOMS.eteinen.items[0].s = 1;   // the little house is open already when the last room is where one goes on
  return goTo(g, saved && MAP.flat().includes(saved.room) ? saved.room : 'eteinen');
}
const packGame = g => ({ room: mapRoom(g.room === 'kellari' ? g.fell : g.room) || 'eteinen', lamps: g.lamps, found: g.found, falls: g.falls, won: g.won });
// To the start of a room, full size, as from the map.
function goTo(g, id) {
  const [x, z, a] = ROOMS[id].start;
  Object.assign(g, { room: id, x, y: 0, z, yaw: a, pitch: 0, vx: 0, vz: 0, vy: 0, size: 1, ground: true, air: 0, turn: null });
  arrive(g, 's');
  return g;
}
function arrive(g, key) {
  const R = ROOMS[g.room], m = mapRoom(g.room);
  if (m && !g.found[m]) { g.found[m] = 1; g.fx.push('found'); }
  if (R.enter) R.enter(g, key);
  if (R.tick) R.tick(g);
}
// Is this spot of the player's own room inside the picture? Walls between do not matter.
function sees(g, x, y, z) {
  const dx = x - g.x, dz = z - g.z, u = y - g.y - EYE * g.size, sn = Math.sin(g.yaw), cs = Math.cos(g.yaw), cp = Math.cos(g.pitch), sp = Math.sin(g.pitch);
  const ahead = -dx * sn - dz * cs, f = ahead * cp + u * sp;
  return f > 0.02 && Math.abs(dx * cs - dz * sn) <= f * view.hx && Math.abs(u * cp - ahead * sp) <= f * view.hy;
}
// Where a port leads now, and what the way there does to a place and a yaw.
function target(g, p) { const [r, k] = (typeof p.to === 'function' ? p.to(g) : p.to).split('.'); return ROOMS[r].ports[k]; }
function through(p, q, v) {
  const rot = q.a + Math.PI - p.a, c = Math.cos(rot), s = Math.sin(rot), x = (v.x - p.x) * p.k, z = (v.z - p.z) * p.k;
  return { x: q.x + x * c + z * s, y: q.y + (v.y - p.y) * p.k, z: q.z - x * s + z * c, yaw: wrap(v.yaw + rot), size: v.size * p.k };
}
// How far past a port's plane a place is, and how far from its middle along it.
const past = (p, x, z) => -(x - p.x) * Math.sin(p.a) - (z - p.z) * Math.cos(p.a);
const along = (p, x, z) => (x - p.x) * Math.cos(p.a) - (z - p.z) * Math.sin(p.a);

const solid = (it, g) => it.kind === 'sink' ? it.s < 0.85 : it.kind !== 'show' && it.s < 1;
function pushOut(g, x0, z0, x1, z1, r) {
  const dx = x1 - x0, dz = z1 - z0, l = dx * dx + dz * dz, t = l ? clamp(((g.x - x0) * dx + (g.z - z0) * dz) / l, 0, 1) : 0;
  const ox = g.x - x0 - dx * t, oz = g.z - z0 - dz * t, d = Math.hypot(ox, oz);
  if (d < r && d > 1e-6) { g.x += ox / d * (r - d); g.z += oz / d * (r - d); }
}
function collide(g, R) {
  const r = WIDE * g.size, feet = g.y + STEP_UP * g.size, head = g.y + TALL * g.size;
  for (const w of R.walls) {
    const L = Math.hypot(w.x1 - w.x0, w.z1 - w.z0), ux = (w.x1 - w.x0) / L, uz = (w.z1 - w.z0) / L;
    let from = 0;
    const part = (a, b) => { if (b > a) pushOut(g, w.x0 + ux * a, w.z0 + uz * a, w.x0 + ux * b, w.z0 + uz * b, r); };
    if (w.y0 >= head || w.y1 <= feet) continue;
    for (const q of w.doors) if (q.y <= feet && q.y + q.h >= head) { part(from, q.at - q.w / 2); from = q.at + q.w / 2; }
    part(from, L);
  }
  for (const b of R.boxes.concat(R.items)) {
    if (b.y0 >= head || b.y1 <= feet || (b.kind && !solid(b, g))) continue;
    if (g.x > b.x0 && g.x < b.x1 && g.z > b.z0 && g.z < b.z1) {   // inside: out by the nearest side
      const d = [g.x - b.x0, b.x1 - g.x, g.z - b.z0, b.z1 - g.z], i = d.indexOf(Math.min(...d));
      if (i === 0) g.x = b.x0 - r; else if (i === 1) g.x = b.x1 + r; else if (i === 2) g.z = b.z0 - r; else g.z = b.z1 + r;
    } else pushOut(g, clamp(g.x, b.x0, b.x1), clamp(g.z, b.z0, b.z1), clamp(g.x, b.x0, b.x1), clamp(g.z, b.z0, b.z1), r);
  }
}
// The highest floor under the feet. Someone already falling no longer steps up on an edge.
function floorAt(g, R) {
  let top = R.pit ? -Infinity : 0; const reach = g.y + (g.ground ? STEP_UP * g.size : 0.02);
  for (const b of R.boxes.concat(R.items)) if (b.y1 <= reach && b.y1 > top && g.x >= b.x0 && g.x <= b.x1 && g.z >= b.z0 && g.z <= b.z1 && (!b.kind || solid(b, g))) top = b.y1;
  return top;
}
// One step of 1/60 s. ix, iz: where the thumb pushes, in the room's directions, at most 1 long.
function step(g, ix, iz) {
  let R = ROOMS[g.room];
  const turned = Math.abs(wrap(g.yaw - g.lastYaw)) + Math.abs(g.pitch - g.lastPitch) > 0.002;
  g.lastYaw = g.yaw; g.lastPitch = g.pitch;
  g.still = ix || iz || turned || !g.ground ? 0 : g.still + STEP;
  const k = Math.min(1, (g.ground ? 12 : 2) * STEP);
  g.vx += (ix * WALK - g.vx) * k; g.vz += (iz * WALK - g.vz) * k;
  g.pace = Math.hypot(g.vx, g.vz);
  if (g.pace < 0.01) g.vx = g.vz = 0;
  const x = g.x, z = g.z, fast = Math.pow(g.size, 0.6) * STEP;   // a small one runs quicker for its size
  g.x += g.vx * fast; g.z += g.vz * fast;
  collide(g, R);
  for (const p of Object.values(R.ports)) {
    if (!(past(p, x, z) <= 0 && past(p, g.x, g.z) > 0) || Math.abs(along(p, g.x, g.z)) > p.w / 2 || Math.abs(g.y - p.y) > p.h / 2) continue;
    const q = target(g, p), v = through(p, q, g), rot = v.yaw - g.yaw, c = Math.cos(rot), s = Math.sin(rot);
    const vx = g.vx * c + g.vz * s;
    g.vz = g.vz * c - g.vx * s; g.vx = vx;
    Object.assign(g, v, { room: q.room, lastYaw: wrap(g.lastYaw + rot) });
    if (Math.abs(g.size - 1) < 0.02) g.size = 1;
    R = ROOMS[g.room];
    g.fx.push('port');
    arrive(g, q.key);
    break;
  }
  const top = floorAt(g, R), was = g.ground;
  if (g.y > top + STEP_UP * g.size || g.vy < 0) {
    g.air += STEP;
    if (g.air > COYOTE) { g.ground = false; g.vy -= GRAV * STEP; g.y += g.vy * STEP; if (g.y <= top && g.y > top - 1) { g.y = top; g.vy = 0; g.air = 0; g.ground = true; if (!was) g.fx.push('land'); } }
  } else { g.y += (top - g.y) * Math.min(1, 18 * STEP); if (Math.abs(top - g.y) < 0.002) g.y = top; g.air = 0; g.ground = true; }
  if (g.y < -11) {
    g.fell = mapRoom(g.room) || 'eteinen'; g.falls++;
    for (const it of R.items) if (it.kind === 'fall') it.s = 0;
    Object.assign(g, { room: 'kellari', x: 0, y: 9, z: -1.6, vx: 0, vz: 0, vy: Math.max(g.vy, -6), yaw: NORTH, pitch: 0, size: 1, ground: false, air: 1 });
    g.fx.push('fell');
    return;
  }
  if (R.tick) R.tick(g);
}
