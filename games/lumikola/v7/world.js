'use strict';
// Lumikola: the rules. A yard is a grid of snow heights; a tool takes the snow in front of it, spills
// what it cannot hold over its two edges, and lets go of the rest off the paved area. Plain functions
// and numbers, no drawing. x goes right, z toward the camera; angle 0 looks along +z.
const CELL = 0.25, AREA = CELL * CELL, STEP = 1 / 60, TAU = Math.PI * 2;
const DONE = 0.9, CLEAN = 0.985, SWEPT = 0.92, SLOPE = 0.22, SEEN = 0.02;
// SWEPT: a road is clean at this share, as its truck cannot pick at crumbs.
// A bank beside the paving: over TALL metres above it for WARN seconds it slides back, down to REST.
// KEEP: what a tool leaves on the ground when it shoves a bank farther out.
// TOP: no tool shoves snow higher than this.
const TALL = 0.95, REST = 0.55, WARN = 0.7, KEEP = 0.3, TOP = 1.8;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

// Everything that sets the difficulty and the money is in TOOLS, YARDS and PAY.
// w: width, cap: how much it holds (m³), speed: m/s, turn: rad/s, weigh: how much a full load slows,
// reach: from the worker to the blade. toss: a blower holds nothing and throws this far, to where toward() says.
// bite: how fast it breaks hard packed snow; under 5 takes two passes.
const TOOLS = [
  { id: 'lapio', name: 'Lumilapio', price: 0, w: 0.55, cap: 0.16, speed: 2.3, turn: 9, weigh: 0.2, reach: 0.75, bite: 2, tell: 'Kapea ja kevyt. Mahtuu joka paikkaan.' },
  { id: 'kola', name: 'Lumikola', price: 45, w: 0.8, cap: 0.42, speed: 2.4, turn: 7.5, weigh: 0.3, reach: 0.85, bite: 2, tell: 'Vetää lähes kolme lapiollista.' },
  { id: 'levea', name: 'Leveä kola', price: 240, w: 1.2, cap: 0.95, speed: 2.5, turn: 6.5, weigh: 0.35, reach: 0.9, bite: 2, tell: 'Isoille pihoille. Ahtaissa väleissä hankala.' },
  { id: 'linko', name: 'Lumilinko', price: 650, w: 1.4, cap: 0, speed: 3, turn: 4.5, weigh: 0, reach: 0.95, bite: 3, toss: 10, tell: 'Lumi lentää, minne käännät putken.' },
  { id: 'traktori', name: 'Pikkutraktori', price: 1600, w: 1.9, cap: 2.6, speed: 4, turn: 2.6, weigh: 0.25, reach: 1.55, bite: 4, drive: true, tell: 'Leveä aura. Vedä sormi taakse, niin se peruuttaa.' },
  { id: 'kuormaaja', name: 'Pyöräkuormaaja', price: 2200, w: 2.6, cap: 7, speed: 5.4, turn: 3.2, weigh: 0.2, reach: 2.1, bite: 20, drive: true, tell: 'Valtava kauha. Murtaa polanteen kerralla.' },
  { id: 'linkokone', name: 'Linkokone', price: 4200, w: 3, cap: 0, speed: 5.8, turn: 3.4, weigh: 0, reach: 2, bite: 20, toss: 14, drive: true, tell: 'Ajettava jättilinko. Käännä putkea tatista.' },
  // Last, as a saved round knows its tool by number. road: for the roads, and for them only. It throws to one side, farther the faster it goes.
  { id: 'aura', name: 'Aura-auto', price: 1200, w: 4.4, cap: 0, speed: 12, turn: 2.4, weigh: 0, reach: 2.9, bite: 20, toss: 2.8, drive: true, road: true, tell: 'Teille! Auraa kaistan kerralla ja heittää lumen sivuun.' },
];
// The plough truck's blade is a lane wide, as a real one is: up one lane, back down the other.
const AURA = TOOLS.length - 1, FLING = 0.24;   // FLING: metres farther for each m/s
const PAY = { snow: 9, clean: 0.2, fast: 0.2 };   // euros for a cubic metre, and the shares on top

// paved and solid are boxes [x0, z0, x1, z1]; a solid has a kind, which only the picture reads.
// mouth: where the plough truck leaves its bank; roof: where snow slides down; falls: metres of new snow.
// No gap between two buildings by the paving is narrower than 3 m: a bank there could not be shoved farther.
// hard: packed snow; wind: where each gust drops a drift; cars: { box, at, visit }, always in a free lane down
// to the road: it leaves when the share cleared passes at, a visitor comes then, stops a while and goes.
const YARDS = [
  { name: 'Mummon polku', who: 'Mummo', news: 'Työnnä lumi polulta reunojen yli.', w: 14, d: 15, depth: 0.16, par: 120, start: [7, 13.6],
    paved: [[6, 3, 8, 15], [4.5, 3, 9.5, 5.5]], solid: [['talo', 2.5, 0, 11.5, 3]] },
  { name: 'Naapurin piha', who: 'Naapuri', news: 'Kun kasa kasvaa isoksi, se valuu takaisin. Työnnä se kauemmas! Ja varo auraa.', w: 18, d: 17, depth: 0.17, par: 180, start: [12, 15],
    paved: [[10, 4, 15.5, 17], [3.5, 4, 10, 6]], solid: [['talo', 1, 0, 10, 4], ['talli', 10, 0, 15.5, 4], ['auto', 13.5, 6, 15.5, 10]], mouth: [10, 15.7, 15.5, 17] },
  { name: 'Rivitalo', who: 'Taloyhtiö', news: 'Katolla on paljon lunta. Se tulee kohta alas.', w: 24, d: 16, depth: 0.18, par: 190, start: [12, 14],
    paved: [[3, 3.5, 4.75, 8.5], [8, 3.5, 9.75, 8.5], [14.25, 3.5, 16, 8.5], [19.25, 3.5, 21, 8.5], [2, 8.5, 22, 11], [10.5, 11, 13.5, 16]],
    solid: [['rivi', 1.5, 0, 22.5, 3.5], ['roskis', 20.5, 8.5, 22, 9.5]], roof: [0, 3.5, 24, 4.75], mouth: [10.5, 14.7, 13.5, 16] },
  { name: 'Lähikauppa', who: 'Kauppias', news: 'Iso piha. Leveä väline auttaa.', w: 24, d: 18, depth: 0.15, par: 290, start: [12, 16],
    paved: [[4, 4, 20, 14], [9, 14, 15, 18]], solid: [['kauppa', 3, 0, 21, 4], ['auto', 4, 8, 6, 12], ['karryt', 17, 4, 20, 5], ['valo', 11.75, 8.75, 12.25, 9.25]], mouth: [9, 16.6, 15, 18] },
  { name: 'Koulun piha', who: 'Vahtimestari', news: 'Lunta sataa koko ajan lisää.', w: 28, d: 20, depth: 0.11, par: 340, start: [14, 18], falls: 0.03,
    paved: [[4, 4, 24, 15], [11, 15, 17, 20]], solid: [['koulu', 3, 0, 25, 4], ['kiipeily', 7, 8, 9, 10], ['valo', 18.75, 9.75, 19.25, 10.25], ['roskis', 22.5, 4, 24, 5]], mouth: [11, 18.6, 17, 20] },
  { name: 'Joulutori', who: 'Kaupunki', news: 'Aura, kattolumet ja lumisade samana iltana!', w: 30, d: 22, depth: 0.14, par: 480, start: [15, 20], falls: 0.025, night: true,
    paved: [[4, 4, 26, 17], [12, 17, 18, 22]], solid: [['kirkko', 9, 0, 21, 4], ['kuusi', 14, 9, 16, 11], ['koju', 4, 7, 6, 10], ['koju', 24, 7, 26, 10], ['valo', 8.75, 12.75, 9.25, 13.25], ['valo', 20.75, 12.75, 21.25, 13.25]], roof: [9, 4, 21, 5.5], mouth: [12, 20.6, 18, 22] },
  { name: 'Huoltoasema', who: 'Huoltomies', news: 'Autoja tulee ja menee. Katoilta putoaa lunta!', w: 28, d: 20, depth: 0.15, par: 340, start: [14, 13],
    paved: [[4, 4, 24, 15], [5, 15, 10, 20], [18, 15, 23, 20]], solid: [['huolto', 6, 0, 22, 4], ['mittari', 11.5, 7.5, 12.5, 11], ['mittari', 15.5, 7.5, 16.5, 11], ['renkaat', 22, 4, 24, 5.5]],
    cars: [{ box: [6.5, 8, 8.5, 12], at: 0.3 }, { box: [19.5, 8, 21.5, 12], at: 0.55, visit: true }] },
  { name: 'Satama', who: 'Satamamestari', news: 'Merituuli puhaltaa lunta takaisin pihaan.', w: 32, d: 20, depth: 0.14, par: 450, start: [16, 18],
    paved: [[3, 4, 29, 15], [13, 15, 19, 20]], solid: [['varasto', 2, 0, 14, 4], ['kontti', 14, 1, 16, 4], ['laiva', 16, 0, 32, 4], ['kontti', 21, 8, 26, 10.4], ['kontti', 6, 9, 8.4, 14], ['valo', 13.75, 9.75, 14.25, 10.25]], mouth: [13, 18.6, 19, 20],
    wind: [[3, 4, 13, 8], [18, 11, 29, 15], [9, 9, 20, 13], [20, 4, 29, 8]] },
  { name: 'Hiihtokeskus', who: 'Rinnepäällikkö', news: 'Sininen polanne on kovaa: aja se kahdesti.', w: 30, d: 22, depth: 0.15, par: 360, start: [15, 20],
    paved: [[3, 4, 20, 11], [10, 11, 27, 17], [12, 17, 18, 22]], solid: [['maja', 3, 0, 17, 4], ['hissi', 22, 6, 26, 10.5], ['sukset', 6, 7, 10, 7.75], ['valo', 22.75, 13.75, 23.25, 14.25]], roof: [3, 4, 17, 5.5], mouth: [12, 20.6, 18, 22],
    hard: [[12, 11, 18, 20], [3, 8.5, 8, 11]] },
  { name: 'Maatila', who: 'Isäntä', news: 'Pihatie on ajettu polanteeksi, ja lunta sataa.', w: 34, d: 22, depth: 0.13, par: 450, start: [17, 20], falls: 0.03,
    paved: [[3, 5, 20, 12], [20, 5, 31, 15], [14, 12, 20, 22]], solid: [['navetta', 2, 0, 17, 5], ['paalit', 17, 3.5, 18, 5], ['siilo', 18, 2, 21, 5], ['paalit', 21, 3.5, 23, 5], ['aitta', 23, 0, 32, 5], ['paalit', 7, 8, 10, 10], ['paalit', 25, 9, 27, 12]], roof: [2, 5, 17, 6.5], mouth: [14, 20.6, 20, 22],
    hard: [[15, 8, 19, 20], [20, 6.5, 31, 8.5]] },
  { name: 'Rautatieasema', who: 'Asemapäällikkö', news: 'Juna odottaa laituria, ja takseja käy.', w: 36, d: 20, depth: 0.14, par: 500, start: [9, 18], night: true,
    paved: [[3, 3, 33, 11], [6, 11, 12, 20], [23, 11, 29, 20]], solid: [['juna', 1, 0, 35, 3], ['koju', 16, 8, 19, 11], ['penkki', 13.5, 10.25, 16, 11], ['penkki', 19, 10.25, 21.5, 11], ['valo', 12.75, 7.25, 13.25, 7.75], ['valo', 21.75, 7.25, 22.25, 7.75]], mouth: [6, 18.6, 12, 20],
    hard: [[3, 3, 33, 4.75]], cars: [{ box: [25, 12, 27, 16], at: 0.35 }, { box: [8, 12, 10, 16], at: 0.65, visit: true }] },
  { name: 'Lentokenttä', who: 'Lennonjohto', news: 'Kone lähtee, kun kenttä on puhdas. Tuulee ja sataa!', w: 38, d: 26, depth: 0.11, par: 600, start: [19, 24], falls: 0.02,
    paved: [[3, 4, 35, 20], [16, 20, 22, 26]], solid: [['terminaali', 2, 0, 18, 4], ['torni', 21, 1, 24, 4], ['kone', 23, 7, 32, 14], ['laukut', 6, 9, 8, 12], ['laukut', 12, 9, 14, 12]], mouth: [16, 24.6, 22, 26],
    hard: [[3, 15.5, 35, 18]], wind: [[3, 4, 14, 8], [24, 15, 35, 20], [10, 9, 21, 14]], cars: [{ box: [18, 14, 20, 18], at: 0.6, visit: true }] },
];
// The roads, after the yards in the same list: each is laid out by lay() from these numbers. d: length of the map; swing: how
// far it bends to both sides, and turn: metres from a bend to the next like it; every: metres between the things beside it, from
// kinds; homes: they have cleared driveways, which pay on the bill if they are open at the end; lamps: metres between them; half:
// half the road's width, under 3 for a single lane; cross: [how many roads cross it, half their width], to be ploughed as well;
// traffic: seconds between cars; gusts: how many blow over the truck's way; rate: euros for a cubic metre.
const PIHAT = YARDS.length;
YARDS.push(
  { name: 'Kylätie', who: 'Kunta', news: 'Yksi kaista: aja suoraan. Auraa risteävätkin tiet!', w: 112, d: 780, depth: 0.15, par: 190, swing: 3, turn: 70, every: 26, kinds: ['aitta', 'paalit', 'talo', 'siilo'], half: 2.3, cross: [2, 4], rate: 1, traffic: 5 },
  { name: 'Mummolan tie', who: 'Mummo', news: 'Älä tuki pihojen liittymiä! Nappi kääntää auran.', w: 112, d: 840, depth: 0.15, par: 400, swing: 2.5, turn: 60, every: 24, kinds: ['talo', 'aitta', 'talo'], homes: true, half: 4, cross: [2, 4], rate: 1, traffic: 12 },
  { name: 'Maantie', who: 'Tienhoitaja', news: 'Vilkas tie! Autot ajavat omaa kaistaansa, anna tilaa.', w: 112, d: 1000, depth: 0.19, par: 470, swing: 4.5, turn: 70, every: 34, kinds: ['paalit', 'kontti', 'aitta'], half: 4.2, cross: [2, 4], rate: 1, traffic: 3 },
  { name: 'Tunturitie', who: 'Poromies', news: 'Mutkat ovat jyrkkiä, ja tuuli tuo lunta takaisin.', w: 112, d: 840, depth: 0.14, par: 430, swing: 12, turn: 58, every: 29, kinds: ['aitta', 'sukset'], half: 4, cross: [2, 4], rate: 1, gusts: 6, traffic: 14 },
  { name: 'Kirkonkylä', who: 'Kaupunki', news: 'Yövuoro: lunta sataa, autoja tulee ja liittymät ovat auki.', w: 112, d: 960, depth: 0.14, par: 480, swing: 2.5, turn: 60, every: 24, kinds: ['talo', 'talo', 'kuusi', 'aitta', 'talo'], homes: true, lamps: 24, half: 4.2, cross: [2, 4], rate: 1, falls: 0.03, night: true, traffic: 5 });
const SIZE = { talo: [7, 4], aitta: [6, 4], paalit: [3, 3], siilo: [3, 3], kontti: [5, 2.4], sukset: [4, 0.75], kuusi: [2, 2], kirkko: [6, 5] };
// roads: the road itself and then those that cross it, each with the points of its middle, which go off the map at both ends;
// ends: where the snow to plough stops on each, two a road, clean road beyond; crossings: a little wider.
function lay(Y) {
  const mid = Y.w / 2, turn = []; Y.start = [mid, Y.d - 9]; Y.ends = [[mid, 9], [mid, Y.d - 9]]; Y.gates = []; Y.solid = []; Y.crossings = [];
  for (let z = 30; z < Y.d - 25; z += 10) turn.push([mid + Y.swing * Math.sin(z * TAU / Y.turn) * (0.8 + 0.2 * Math.sin(z * 0.023)), z]);
  Y.path = bend([[mid, -14], [mid, 9], ...turn, [mid, Y.d - 9], [mid, Y.d + 14]]); Y.roads = [{ pts: Y.path, half: Y.half }];
  const roadX = z => Y.path.reduce((m, p) => (Math.abs(p[1] - z) < Math.abs(m[1] - z) ? p : m))[0];
  for (let n = 1; n <= Y.cross[0]; n++) {   // where the road runs straight up the map: at the far side of a bend
    const z = (Math.round(Y.d * n / (Y.cross[0] + 1) / Y.turn) + 0.25) * Y.turn, x = roadX(z), half = Y.cross[1];
    Y.roads.push({ pts: bend([[-14, z + 6], [9, z + 6], [x - 25, z + 5], [x - 8, z], [x + 8, z], [x + 25, z - 5], [Y.w - 9, z - 6], [Y.w + 14, z - 6]]), half });
    Y.ends.push([9, z + 6], [Y.w - 9, z - 6]); Y.crossings.push([x, z, Math.max(half, Y.half) + 1.5]);
  }
  Y.discs = Y.roads.flatMap(({ pts, half }, n) => { const at = Y.ends.slice(n * 2, n * 2 + 2).map(c => pts.findIndex(p => Math.hypot(p[0] - c[0], p[1] - c[1]) < 1)); return pts.map((p, i) => [...p, half, i < at[0] === i < at[1]]); }).concat(Y.crossings);
  const quiet = (z, far) => Y.crossings.every(c => Math.abs(c[1] - z) > far);
  for (let z = Y.d - 30, n = 0; z > 18; z -= Y.every, n++) {
    const kind = Y.night && n === 2 ? 'kirkko' : Y.kinds[n % Y.kinds.length], [w, d] = SIZE[kind], c = roadX(z - d / 2), side = Y.half + 3 + n * 5 % 3;
    const x = [c + side, c - side - w].sort((p, q) => (n % 2 ? p - q : q - p)).find(x => [0, 0.5, 1].every(k => [0, 0.5, 1].every(q => verge(Y, x + w * k, z - d * q) > 1.2)));
    if (x === undefined) continue;
    Y.solid.push([kind, x, z - d, x + w, z]);
    if (Y.homes && w > 5 && quiet(z + 2.8, 13)) { const c = roadX(z + 2.8); Y.gates.push([Math.min(c, x + 2), z + 0.8, Math.max(c, x + w - 2), z + 4.8]); }
  }
  for (let z = Y.d - 22, q = 1; Y.lamps && z > 18; z -= Y.lamps, q = -q) { const x = roadX(z) + q * (Y.half + 1.4); if (quiet(z, 9)) Y.solid.push(['valo', x - 0.25, z, x + 0.25, z + 0.5]); }
}
// The road's middle about every metre.
function bend(way) {
  const out = [];
  for (let i = 0; i < way.length - 1; i++) {
    const q = [way[i - 1] || way[i], way[i], way[i + 1], way[i + 2] || way[i + 1]], n = Math.ceil(Math.hypot(q[2][0] - q[1][0], q[2][1] - q[1][1]));
    for (let k = 0; k < n; k++) { const t = k / n; out.push([0, 1].map(c => 0.5 * (2 * q[1][c] + (q[2][c] - q[0][c]) * t + (2 * q[0][c] - 5 * q[1][c] + 4 * q[2][c] - q[3][c]) * t * t + (3 * q[1][c] - q[0][c] - 3 * q[2][c] + q[3][c]) * t * t * t))); }
  }
  return out;
}
const isRoad = y => y >= PIHAT, enough = y => (isRoad(y) ? SWEPT : CLEAN), fits = (tool, y) => !!TOOLS[tool].road === isRoad(y);
// How far a spot is from the paving of a road; under 0 on it.
const verge = (Y, x, z) => Math.min(...Y.discs.map(q => Math.hypot(q[0] - x, q[1] - z) - q[2]));
for (const Y of YARDS) { Y.paved = Y.paved || []; if (Y.every) lay(Y); else Y.gates = []; }
// What each yard hides under the snow, besides coins: the collection.
const FINDS = [['🧤', 'Mummon lapanen'], ['🔑', 'Autotallin avain'], ['🛷', 'Kadonnut pulkka'], ['🛒', 'Ostoslista'], ['⚽', 'Välituntipallo'], ['🎁', 'Joululahja'],
  ['🧢', 'Kuskin lippis'], ['⚓', 'Pikkuankkuri'], ['🥽', 'Laskulasit'], ['🔔', 'Lehmänkello'], ['⌚', 'Taskukello'], ['🧸', 'Matkanalle'],
  ['📯', 'Postitorvi'], ['🧦', 'Mummon villasukka'], ['🔩', 'Traktorin pultti'], ['🧭', 'Kompassi'], ['🏮', 'Vanha lyhty']];
const worth = (y, own) => (own ? 15 + y * 10 : 3 + y * 2);

// ---- The cars' own snow, for the car brush ----
// Each car of a yard, those standing as things first, then the moving ones, carries ROOFX * ROOFZ squares of
// snow, 1 full, 0 clean. ROOF: m³ on one car, which falls beside it; WIPE: how much a metre of brushing takes off.
const ROOFX = 7, ROOFZ = 15, ROOF = 0.4, WIPE = 1.1, BRUSH = 0.34, NEAR = 1.5;
const parked = Y => Y.solid.filter(s => s[0] === 'auto').map(s => s.slice(1));
const autos = Y => parked(Y).concat((Y.cars || []).map(q => q.box));
const brushPay = y => 15 + y * 6;   // euros for a clean car, on the yard's bill
const snowOn = roof => roof.reduce((n, v) => n + v, 0) / roof.length;
const moving = (g, n) => g.cars[n - (g.roofs.length - g.cars.length)];   // undefined for a car that never moves
const dirty = (g, n) => snowOn(g.roofs[n]) > 0 && (!moving(g, n) || moving(g, n).ph === 2);
// The snowy car beside the worker or the tool; -1: none.
function carNear(g) {
  const me = points(g.tool, g.x, g.z, g.a); let best = NEAR, to = -1;
  autos(YARDS[g.y]).forEach((b, n) => { if (dirty(g, n)) for (const [x, z] of me) { const d = Math.hypot(Math.max(b[0] - x, 0, x - b[2]), Math.max(b[1] - z, 0, z - b[3])); if (d < best) { best = d; to = n; } } });
  return to;
}
// The brush goes from one spot to another over the car under it (g.brush). Tells how much snow came off (m³).
function wipe(g, x0, z0, x1, z1) {
  if (g.brush < 0) return 0;
  const roof = g.roofs[g.brush], b = autos(YARDS[g.y])[g.brush], mx = (b[0] + b[2]) / 2, mz = (b[1] + b[3]) / 2, way = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(way / 0.08), off = [0, 0];
  const take = (i, d) => { roof[i] -= d; off[i % ROOFX < ROOFX / 2 ? 0 : 1] += d * ROOF / roof.length; };
  for (let s = 1; s <= n; s++) for (let i = 0; i < roof.length; i++) {
    const x = mx + (i % ROOFX - (ROOFX - 1) / 2) * CELL, z = mz + (Math.floor(i / ROOFX) - (ROOFZ - 1) / 2) * CELL;
    if (roof[i] > 0 && Math.hypot(x - x0 - (x1 - x0) * s / n, z - z0 - (z1 - z0) * s / n) < BRUSH) take(i, Math.min(roof[i], WIPE * way / n));
  }
  // The last crumbs come off by themselves.
  const clean = off[0] + off[1] > 0 && snowOn(roof) < 0.05; if (clean) roof.forEach((v, i) => take(i, v));
  off.forEach((vol, side) => beside(g, vol, b, side));
  if (clean) { g.washed += brushPay(g.y); g.fx.push(['autopuhdas', g.brush]); g.brush = -1; }
  return off[0] + off[1];
}
// Snow off a car lands beside it, on the side it was on; on the paving it is new snow to clear, and pays.
function beside(g, vol, b, side) {
  if (!(vol > 0)) return;
  const wide = [b[0] - 0.75, b[1] - 0.25, b[2] + 0.75, b[3] + 0.25], mid = (b[0] + b[2]) / 2, all = [];
  cellsIn(g, wide, i => { const x = (i % g.nx + 0.5) * CELL, z = (Math.floor(i / g.nx) + 0.5) * CELL; if (g.kind[i] !== SOLID && !inBox(b, x, z)) all.push([i, x < mid ? 0 : 1]); });
  const near = all.filter(q => q[1] === side), to = near.length ? near : all;
  for (const [i] of to) { g.h[i] += vol / AREA / to.length; if (g.kind[i] === PAVED) g.tot += vol / to.length; }
  soil(g, ...wide);
}

const inBox = (b, x, z) => x >= b[0] && x < b[2] && z >= b[1] && z < b[3];
const SOLID = 1, PAVED = 2, GATE = 3;   // GATE: a driveway beside a road
function newRound(y, tool, seed) {
  const Y = YARDS[y], nx = Math.round(Y.w / CELL), nz = Math.round(Y.d / CELL);
  const g = { y, tool, seed: seed || 1, nx, nz, h: new Float32Array(nx * nz), kind: new Uint8Array(nx * nz), load: 0, side: Y.path ? -1 : 1,
    x: Y.start[0], z: Y.start[1], a: Math.PI, v: 0, back: false, t: 0, tot: 0, left: 0, best: 0, paid: 0, plough: -1, roof: -1, fallen: 0, snow: 0, over: null,
    fx: [], dirty: null, sunk: null, toss: 0, grind: 0, hard: null, gusts: 0, blow: 0, gale: null, rows: new Float64Array(nz), sum: 0, fresh: null, text: [], found: 0, extra: 0, slip: new Map(), shove: 0, row: 0,
    roofs: autos(Y).map(() => new Array(ROOFX * ROOFZ).fill(1)), brush: -1, washed: 0, told: false, riders: [], next: (Y.traffic || 0) / 2, rides: 0 };
  // Past the ends (Y.ends) the road is somebody else's and clear.
  for (const [x, z, r, far] of Y.discs || []) cells(g, x, z, 0, -r, r, -r, r, i => { if (Math.hypot((i % nx + 0.5) * CELL - x, (Math.floor(i / nx) + 0.5) * CELL - z) < r) g.kind[i] = far && g.kind[i] !== PAVED ? GATE : PAVED; });
  for (const b of Y.paved) cellsIn(g, b, i => { g.kind[i] = PAVED; });
  for (const b of Y.gates) cellsIn(g, b, i => { g.kind[i] = g.kind[i] || GATE; });
  for (const b of Y.solid) cellsIn(g, b.slice(1), i => { g.kind[i] = SOLID; });
  const wave = Float64Array.from({ length: nx }, (_, k) => 0.12 * Math.sin((k + 0.5) * CELL * 1.7 + seed));
  for (let j = 0, i = 0; j < nz; j++) { const q = Math.cos((j + 0.5) * CELL * 1.3 - seed); for (let k = 0; k < nx; k++, i++) if (g.kind[i] !== SOLID && g.kind[i] !== GATE) g.h[i] = Y.depth * (1 + wave[k] * q); }
  if (Y.path) g.fresh = g.h.slice();
  if (Y.hard) { g.hard = new Float32Array(nx * nz); for (const b of Y.hard) cellsIn(g, b, i => { if (g.kind[i] === PAVED) g.hard[i] = 1; }); }
  g.gates = Y.gates.map(b => { const all = []; cellsIn(g, b, i => { if (g.kind[i] === GATE) all.push(i); }); return all; }); g.shut = g.gates.map(() => false);
  // Cars: ph 0 on its way later, 1 coming, 2 standing, 3 leaving, 4 gone; s: metres from its place; t: the wait left.
  g.cars = (Y.cars || []).map(q => { if (!q.visit) cellsIn(g, q.box, i => { g.h[i] = 0; }); return { ph: q.visit ? 0 : 2, s: q.visit ? Y.d + 6 - q.box[1] : 0, t: -1 }; });
  solids(g); hide(g);
  measure(g); g.tot = g.left; soil(g, 0, 0, Y.w, Y.d);
  return g;
}
// The cells whose middle is in a box.
function cellsIn(g, b, f) {
  const from = v => Math.max(0, Math.ceil(v / CELL - 0.5)), k1 = Math.min(g.nx, from(b[2])), j1 = Math.min(g.nz, from(b[3]));
  for (let j = from(b[1]); j < j1; j++) for (let k = from(b[0]); k < k1; k++) f(j * g.nx + k);
}
// What stops the worker now: the yard's things, and the cars where they are.
function solids(g) {
  const Y = YARDS[g.y];
  g.solid = Y.solid.map(s => s.slice(1));
  g.cars.forEach((q, i) => { if (q.ph > 0 && q.ph < 4) { const b = Y.cars[i].box; g.solid.push([b[0], b[1] + q.s, b[2], b[3] + q.s]); } });
  for (const q of g.riders) g.solid.push(hull(lane(Y, q)));
}
const hull = ([x, z, a]) => { const [w, d] = Math.abs(Math.cos(a)) > 0.7 ? [1, 2] : [2, 1]; return [x - w, z - d, x + w, z + d]; };   // the room a car on a road takes
// Where the finds lie comes from the seed alone: the yard's own thing first, then two coins, or nine along a road.
function hide(g) {
  let r = g.seed * 7919 + 13; const Y = YARDS[g.y], rnd = () => (r = (r * 16807 + 11) % 2147483647) / 2147483647;
  g.finds = [];
  for (let n = 0; n < 4000 && g.finds.length < (Y.path ? 10 : 3); n++) {
    const x = rnd() * Y.w, z = rnd() * Y.d;
    if (kindAt(g, x, z) === PAVED && !(Y.cars || []).some(q => !q.visit && inBox(q.box, x, z)) && Math.hypot(x - Y.start[0], z - Y.start[1]) > 3 && g.finds.every(f => Math.hypot(x - f[0], z - f[1]) > 3)) g.finds.push([x, z]);
  }
}
const cellAt = (g, x, z) => x < 0 || z < 0 || x >= g.nx * CELL || z >= g.nz * CELL ? -1 : Math.floor(z / CELL) * g.nx + Math.floor(x / CELL);
const kindAt = (g, x, z) => { const i = cellAt(g, x, z); return i < 0 ? SOLID : g.kind[i]; };
const share = g => (g.tot > 0 ? clamp(1 - g.left / g.tot, 0, 1) : 1);
// The snow still to clear: what lies on the paved area and what the tool holds. It is added up by rows, so that on a long
// road a step needs to count only the rows near the truck, from z0 to z1.
const AROUND = 30;
function measure(g, z0 = 0, z1 = 1e9) {
  for (let j = Math.max(0, Math.floor(z0 / CELL)), j1 = Math.min(g.nz, Math.ceil(z1 / CELL)); j < j1; j++) { let s = 0; for (let i = j * g.nx, e = i + g.nx; i < e; i++) if (g.kind[i] === PAVED) s += g.h[i]; g.sum += s - g.rows[j]; g.rows[j] = s; }
  g.left = g.sum * AREA + g.load;
}
const allSnow = g => { let s = 0; for (const v of g.h) s += v; return s * AREA + g.load; };
// The part of the yard whose snow changed, for the picture; it clears the box when it has drawn it.
function soil(g, x0, z0, x1, z1) {
  const d = g.dirty;
  g.dirty = d ? [Math.min(d[0], x0), Math.min(d[1], z0), Math.max(d[2], x1), Math.max(d[3], z1)] : [x0, z0, x1, z1];
}
// The cells inside a turned box: u forward, v to the side of angle a.
function cells(g, x, z, a, u0, u1, v0, v1, f) {
  const s = Math.sin(a), c = Math.cos(a), r = Math.hypot(Math.max(-u0, u1), Math.max(-v0, v1)) + CELL;
  const k0 = Math.max(0, Math.floor((x - r) / CELL)), k1 = Math.min(g.nx - 1, Math.floor((x + r) / CELL));
  const j0 = Math.max(0, Math.floor((z - r) / CELL)), j1 = Math.min(g.nz - 1, Math.floor((z + r) / CELL));
  for (let j = j0; j <= j1; j++) for (let k = k0; k <= k1; k++) {
    const dx = (k + 0.5) * CELL - x, dz = (j + 0.5) * CELL - z, u = dx * s + dz * c, v = dx * c - dz * s;
    if (u >= u0 && u <= u1 && v >= v0 && v <= v1) f(j * g.nx + k);
  }
}
// Spreads snow evenly over the cells that may take it; false when there are none.
function put(g, vol, x, z, a, box, ok) {
  const to = []; cells(g, x, z, a, ...box, i => { if (g.kind[i] !== SOLID && (!ok || ok(i))) to.push(i); });
  for (const i of to) g.h[i] += vol / AREA / to.length;
  return to.length > 0;
}
// Spreads snow over the same kind of cells only up to TOP, the lowest get the most; tells what did not fit.
function fill(g, vol, x, z, a, box, ok) {
  const to = []; let room = 0;
  cells(g, x, z, a, ...box, i => { if (g.kind[i] !== SOLID && g.h[i] < TOP && (!ok || ok(i))) { to.push(i); room += (TOP - g.h[i]) * AREA; } });
  const part = room > 0 ? Math.min(1, vol / room) : 0;
  for (const i of to) g.h[i] += (TOP - g.h[i]) * part;
  return Math.max(0, vol - room * part);
}
// Steep snow slides to its neighbours. A bank beside the paving stands steeper, until it is too tall: see slide().
function slump(g, x, z, r) {
  const k0 = Math.max(0, Math.floor((x - r) / CELL)), k1 = Math.min(g.nx - 1, Math.floor((x + r) / CELL));
  const j0 = Math.max(0, Math.floor((z - r) / CELL)), j1 = Math.min(g.nz - 1, Math.floor((z + r) / CELL));
  ease(g, k0, k1, j0, j1); stale(g, j0, j1);
  soil(g, x - r - CELL, z - r - CELL, x + r + CELL, z + r + CELL);
}
function ease(g, k0, k1, j0, j1) {   // the most snow that moved from one cell
  let most = 0;
  for (let j = j0; j <= j1; j++) for (let k = k0; k <= k1; k++) {
    const i = j * g.nx + k;
    if (g.h[i] <= SLOPE) continue;
    for (const [dk, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (k + dk < 0 || k + dk >= g.nx || j + dj < 0 || j + dj >= g.nz) continue;
      const q = i + dk + dj * g.nx;
      if (g.kind[q] === SOLID) continue;
      if (g.kind[q] === PAVED && g.kind[i] !== PAVED) { if (g.h[i] - g.h[q] > TALL && !g.slip.has(i)) g.slip.set(i, 0); continue; }
      const d = (g.h[i] - g.h[q] - SLOPE) / 4;
      if (d > 0) { g.h[i] -= d; g.h[q] += d; if (d > most) most = d; }
    }
  }
  return most;
}
// Heaps go on settling after the tool has left: some rows each step, the whole yard, or the road near the truck, about three times a second.
// g.sunk: the rows to draw again, apart from g.dirty, so that the yard between them is left alone.
const ROWS = 5;
function settling(g) {
  const [a, b] = g.fresh ? [g.z - AROUND, g.z + AROUND].map(z => clamp(Math.floor(z / CELL), 0, g.nz)) : [0, g.nz], j = g.row < a || g.row >= b ? a : g.row, j1 = Math.min(b, j + ROWS), most = ease(g, 0, g.nx - 1, j, j1 - 1); g.row = j1;
  if (most > 0) stale(g, j - 1, j1);
  if (g.fresh) measure(g, (j - 1) * CELL, (j1 + 1) * CELL);   // what slid down farther off is counted here
  if (most > 0.002) g.sunk = [0, Math.min(g.sunk ? g.sunk[1] : 1e9, (j - 1) * CELL), g.nx * CELL, Math.max(g.sunk ? g.sunk[3] : 0, (j1 + 1) * CELL)];
}

// The banks that are too tall: each first stands a moment, and is saved if it is shoved away in time.
// Then it runs onto the paving, and the snow behind it follows.
function slide(g) {
  for (const [i, age] of g.slip) {
    const k = i % g.nx, to = [k + 1 < g.nx ? i + 1 : -1, k ? i - 1 : -1, i + g.nx, i - g.nx].filter(q => g.kind[q] === PAVED && g.h[i] - g.h[q] > (age < WARN ? TALL : SLOPE + 0.02));
    if (!to.length || g.h[i] <= REST + 0.02) { g.slip.delete(i); continue; }
    const x = (k + 0.5) * CELL, z = (Math.floor(i / g.nx) + 0.5) * CELL;
    g.slip.set(i, age + STEP);
    if (age < WARN) continue;
    if (age - STEP < WARN) { const q = to[0]; g.fx.push(['valuu', x, z, (q % g.nx + 0.5) * CELL - x, (Math.floor(q / g.nx) + 0.5) * CELL - z]); }
    for (const q of to) { const d = Math.min(g.h[i] - REST, g.h[i] - g.h[q] - SLOPE) * 0.12 / to.length; if (d > 0) { g.h[i] -= d; g.h[q] += d; } }
    slump(g, x, z, 0.8);
  }
}
// How far a place is from the paving.
const away = (g, x, z) => YARDS[g.y].path ? Math.max(0, verge(YARDS[g.y], x, z)) : Math.min(...YARDS[g.y].paved.map(b => Math.hypot(Math.max(b[0] - x, 0, x - b[2]), Math.max(b[1] - z, 0, z - b[3]))));

// ---- Where the worker and the tool fit ----
// The points that may not go into a thing: the body, and the tool's edge from end to end.
function points(tool, x, z, a) {
  const T = TOOLS[tool], s = Math.sin(a), c = Math.cos(a), r = T.road ? 0.9 : T.drive ? 0.5 : 0.28, out = [[x, z, r]];
  for (const d of T.road ? [1.2, -1.6, -3.3] : T.drive ? [-0.7] : []) out.push([x + s * d, z + c * d, r]);
  const n = Math.ceil(T.w / 0.4);
  for (let i = 0; i <= n; i++) { const v = (i / n - 0.5) * (T.w - 0.1); out.push([x + s * T.reach + c * v, z + c * T.reach - s * v, 0.05]); }
  return out;
}
function push(g, tool, x, z, a) {   // how far, and where to, the deepest point must move; null: it fits
  let far = 1e-6, out = null;
  const W = g.nx * CELL, D = g.nz * CELL;
  const take = (d, dx, dz) => { if (d > far) { far = d; out = [dx * d, dz * d]; } };
  for (const [px, pz, r] of points(tool, x, z, a)) {
    take(r - px, 1, 0); take(px + r - W, -1, 0); take(r - pz, 0, 1); take(pz + r - D, 0, -1);
    for (const b of g.solid) {
      if (px <= b[0] - r || px >= b[2] + r || pz <= b[1] - r || pz >= b[3] + r) continue;
      const w = [[px - b[0] + r, -1, 0], [b[2] + r - px, 1, 0], [pz - b[1] + r, 0, -1], [b[3] + r - pz, 0, 1]].sort((p, q) => p[0] - q[0])[0];
      take(...w);
    }
  }
  return out;
}
function settle(g, tool, x, z, a) {
  for (let i = 0; i < 6; i++) { const p = push(g, tool, x, z, a); if (!p) return [x, z]; x += p[0]; z += p[1]; }
  return push(g, tool, x, z, a) ? null : [x, z];
}

// ---- One step ----
function step(g, ix, iz) {
  if (g.over) return;
  const T = TOOLS[g.tool], m = Math.min(1, Math.hypot(ix, iz)), full = T.cap ? Math.min(1.3, g.load / T.cap) : 0;
  if (m > 0) g.t += STEP; else if (g.t > 0) g.t += STEP;   // the clock starts with the first move
  const s = Math.sin(g.a), c = Math.cos(g.a), under = kindAt(g, g.x, g.z);
  let want = 0, turn = 0;
  if (m > 0) {
    const off = wrap(Math.atan2(ix, iz) - g.a);
    if (T.drive) { if (Math.abs(off) > 2.1) g.back = true; else if (Math.abs(off) < 1.7) g.back = false; } else g.back = false;
    const o = g.back ? wrap(off + Math.PI) : off;
    want = T.speed * m * (g.back ? -0.7 : 1) * (T.drive ? Math.max(0.35, Math.cos(o)) : Math.max(0, Math.cos(o)));
    turn = clamp(o, -T.turn * STEP, T.turn * STEP) * (T.drive ? Math.min(1, Math.abs(g.v) / 1.2) : 1);
  }
  want *= (1 - T.weigh * full) * (under === PAVED ? 1 : 0.65);
  if (T.toss) want *= 1 - Math.min(T.drive ? 0.15 : 0.45, g.toss * 9);   // deep snow slows a blower
  if (g.grind) want *= 0.6;
  want *= 1 - 0.5 * Math.min(1, g.shove / T.w * 3);   // a bank is heavy to shove
  g.v += clamp(want - g.v, -14 * STEP, (T.drive ? 6 : 11) * STEP);
  const a = wrap(g.a + turn); let x = g.x + s * g.v * STEP, z = g.z + c * g.v * STEP;
  // Turned if it fits, else straight on; a place too far off is no place.
  if (g.fresh && kindAt(g, x, z) !== PAVED && verge(YARDS[g.y], x, z) > Math.max(5, verge(YARDS[g.y], g.x, g.z))) { [x, z] = [g.x, g.z]; g.v = clamp(g.v, -1.2, 1.2); }   // too far from the road: it only turns
  const fit = q => { const at = settle(g, g.tool, x, z, q), d = at ? Math.hypot(at[0] - g.x, at[1] - g.z) : 1; return d < 0.3 ? [...at, q, d] : null; }, to = fit(a) || fit(g.a);
  if (to) { [g.x, g.z, g.a] = to; g.v = clamp(g.v, -to[3] / STEP - 0.6, to[3] / STEP + 0.6); } else g.v = 0;
  dig(g, T);
  settling(g);
  slide(g);
  seek(g);
  events(g);
  if (g.fresh) measure(g, g.z - 10, g.z + 10); else measure(g);
  const got = g.tot - g.left;
  if (got > g.best) { g.best = got; const e = Math.floor(g.best * (YARDS[g.y].rate || PAY.snow)); if (e > g.paid) { g.fx.push(['raha', e - g.paid]); g.paid = e; } }
  if (g.brush < 0 && share(g) >= enough(g.y) && calm(g)) finish(g);
}
// Where a blower throws, as a direction on the ground. g.side: 1 the machine's left, 0 forward, -1 its right, and all between.
const toward = g => { const q = g.a + g.side * Math.PI / 2; return [Math.sin(q), Math.cos(q)]; };
// Turns the pipe toward a direction on the ground. It cannot throw backward: it stops at the nearer side, and
// straight behind it stays on the side it is on, so it does not jump to and fro.
function point(g, x, z) {
  const off = wrap(Math.atan2(x, z) - g.a), w = Math.abs(off);
  g.side = w > 2.6 && g.side ? Math.sign(g.side) : clamp(off / (Math.PI / 2), -1, 1);
}
function dig(g, T) {
  const s = Math.sin(g.a), c = Math.cos(g.a), bx = g.x + s * T.reach, bz = g.z + c * T.reach, half = T.w / 2 + 0.06;
  let got = 0; g.grind = 0;
  if (!g.back) cells(g, bx, bz, g.a, -0.22, 0.2, -half, half, i => {
    if (g.hard && g.hard[i] > 0) { g.hard[i] -= T.bite * STEP; g.grind++; return; }   // packed: break it first
    if (g.kind[i] >= PAVED && g.h[i] > 0) { got += g.h[i] * AREA; g.h[i] = 0; }
  });
  // Off the paving the tool shoves the bank along, or a blower throws it, but only farther from the paving.
  g.toss = g.shove = 0;
  const [tx, tz] = T.toss ? toward(g) : [s, c]; let far = (T.toss || 0.8) + (T.road ? Math.abs(g.v) * FLING : 0);
  if (T.toss) while (far > 0.5 && kindAt(g, bx + far * tx, bz + far * tz) === SOLID) far -= 0.5;
  const lx = bx + far * tx, lz = bz + far * tz;
  if (!g.back && g.v > 0.1 && kindAt(g, bx, bz) === 0 && away(g, lx, lz) > away(g, bx, bz) + 0.25) {
    const from = []; cells(g, bx, bz, g.a, -0.22, 0.2, -half, half, i => { if (g.kind[i] === 0 && g.h[i] > KEEP) from.push(i); });
    const sum = from.reduce((n, i) => n + g.h[i] - KEEP, 0) * AREA, off = i => g.kind[i] === 0;
    if (sum > 0) {   // what does not fit ahead stays where it was
      const stay = T.toss ? 0 : fill(g, sum, bx, bz, g.a, [0.2, 0.8, -half, half], i => off(i) && !from.includes(i)) / sum;
      for (const i of from) g.h[i] = KEEP + (g.h[i] - KEEP) * stay;
      if (T.toss) got += sum; else g.shove = sum * (1 - stay);
    }
  }
  if (T.toss) {
    g.toss = got;
    if (got > 0) { const over = fill(g, fill(g, got, lx, lz, 0, [-0.5, 0.5, -0.5, 0.5]), lx, lz, 0, [-1.5, 1.5, -1.5, 1.5]); if (over > 0 && !put(g, over, lx, lz, 0, [-0.5, 0.5, -0.5, 0.5])) g.load += over; slump(g, lx, lz, 1.5); g.land = [lx, lz]; }
    if (g.load > 0 && put(g, g.load, bx, bz, g.a, [0, 0.6, -half, half])) g.load = 0;   // left from a tight spot
  } else {
    g.load += got;
    if (g.load > T.cap) {   // over the edges, half to each side when both have room
      const more = g.load - T.cap, L = [-0.2, 0.25, half, half + 0.35], R = [-0.2, 0.25, -half - 0.35, -half], room = b => put(g, 0, bx, bz, g.a, b);
      const l = room(L), r = room(R);
      if (l || r) { if (l) put(g, more / (r ? 2 : 1), bx, bz, g.a, L); if (r) put(g, more / (l ? 2 : 1), bx, bz, g.a, R); g.load = T.cap; g.spill = more; }
    }
    if (g.load > 0 && kindAt(g, bx, bz) === 0) {
      const out = Math.min(g.load, T.cap * 5 * STEP), box = [0, 0.7 + T.cap * 0.25, -half, half], off = i => g.kind[i] === 0;
      // Low places first; a full tool always gets empty, so nobody is stuck with it.
      if (put(g, 0, bx, bz, g.a, box, off)) { put(g, fill(g, fill(g, out, bx, bz, g.a, box, off), bx, bz, g.a, [-0.5, 3, -half - 1, half + 1], off), bx, bz, g.a, box, off); g.load -= out; if (g.load < 1e-6) { g.h[cellAt(g, bx, bz)] += g.load / AREA; g.load = 0; g.fx.push(['kasa']); } }
    }
  }
  slump(g, bx, bz, half + 1);
}
// A find comes to light when the snow over it is gone and the worker is near.
function seek(g) {
  g.finds.forEach(([x, z], n) => {
    if (g.found >> n & 1 || Math.hypot(x - g.x, z - g.z) > 3 || g.h[cellAt(g, x, z)] > SEEN) return;
    g.found |= 1 << n; g.fx.push(['loyto', n, x, z]);
  });
}
// New snow for the yard: it counts as snow to clear, so it pays too.
function fall(g, box, deep, only) {
  let n = 0;
  if (g.fresh && !only) { const { h, kind } = g; for (let i = 0; i < h.length; i++) if (kind[i] !== SOLID) { h[i] += deep; if (kind[i] === PAVED) n++; } }   // a long road, all of it
  else cellsIn(g, box, i => { if (g.kind[i] === SOLID || (only && g.kind[i] !== only)) return; g.h[i] += deep; if (g.kind[i] === PAVED) n++; });
  g.tot += n * AREA * deep; if (!g.fresh || only) soil(g, ...box);   // all over a long road: drift() draws it bit by bit
  if (g.fresh) measure(g, box[1], box[3]);
}
const TRUCK = 5;   // seconds the plough truck takes to pass; the bank lands as it goes by
function events(g) {
  const Y = YARDS[g.y], p = share(g);
  if (Y.falls && g.fallen < Y.falls && p < 0.7 && g.t > 0) { const d = Y.falls / 100 * STEP; g.fallen += d; g.snow += d; if (g.snow >= d * (Y.path ? 300 : 1)) { fall(g, [0, 0, Y.w, Y.d], g.snow); g.snow = 0; } }   // a long road in bigger bits: it is much to add up
  if (Y.roof && g.roof < 0 && p > 0.35) { g.roof = 0; g.fx.push(['katto']); }
  if (Y.roof && g.roof >= 0 && g.roof < 3) { g.roof += STEP; if (g.roof >= 3) { fall(g, Y.roof, 0.3); g.fx.push(['kattolumi']); } }
  if (Y.mouth && g.plough < 0 && p > 0.6) { g.plough = 0; g.fx.push(['aura']); }
  if (Y.wind || Y.gusts) {
    if (g.blow <= 0 && g.gusts < (Y.gusts || Y.wind.length) && g.t > GUST * (g.gusts + 1) && p < 0.85) { g.blow = BLOW; g.fx.push(['tuuli']); }
    if (g.blow > 0) { g.blow -= STEP; if (Y.wind) fall(g, Y.wind[g.gusts], 0.13 * STEP / BLOW); else gust(g, Y); if (g.blow <= 0) { g.blow = 0; g.gusts++; } }
  }
  if (!g.told && p > 0.6 && (!Y.mouth || g.plough >= TRUCK) && g.roofs.some((q, n) => !moving(g, n) && dirty(g, n))) { g.told = true; g.fx.push(['autolumessa']); }
  if (g.cars.length) traffic(g, p);
  if (Y.traffic) ride(g, Y);
  g.shut.forEach((was, n) => { const now = !open(g, n); if (now !== was) { g.shut[n] = now; g.fx.push([now ? 'tukko' : 'auki']); } });
  if (g.plough >= 0 && g.plough < TRUCK) { const was = g.plough; g.plough += STEP; if (was < TRUCK / 2 && g.plough >= TRUCK / 2) { fall(g, Y.mouth, 0.34); g.fx.push(['valli']); } }
}
// On a road it blows over the stretch ahead of the truck, onto the road only.
function gust(g, Y) {
  if (!g.gale) { const z = g.z + (Math.cos(g.a) < 0 ? -40 : 8); g.gale = [0, clamp(z, 0, Y.d), Y.w, clamp(z + 32, 0, Y.d)]; }
  fall(g, g.gale, 0.13 * STEP / BLOW, PAVED); stale(g, g.gale[1] / CELL, g.gale[3] / CELL); if (g.blow <= 0) g.gale = null;
}
const GUST = 22, BLOW = 3, STAY = 8;   // seconds: between gusts, a gust, a visitor's stop
function traffic(g, p) {
  const Y = YARDS[g.y], me = points(g.tool, g.x, g.z, g.a);
  g.cars.forEach((q, i) => {
    const C = Y.cars[i], b = C.box, n = g.roofs.length - g.cars.length + i, roof = snowOn(g.roofs[n]);
    if (q.ph === 0 && p > C.at) { q.ph = 1; g.fx.push(['autotulee']); }
    if (q.ph === 2 && g.brush !== n) {   // under the brush it waits
      if (q.t < 0) { if (p > C.at) { q.t = 2; g.fx.push(['autolahtee', roof]); } }
      else if ((q.t -= STEP) <= 0) { q.ph = 3; if (!C.visit && roof > 0) { fall(g, b, 0.28 * roof); g.fx.push(['autolumi', i]); } }
    }
    if (q.ph !== 1 && q.ph !== 3) return;
    const to = q.ph === 1 ? Math.max(0, q.s - 5 * STEP) : q.s + 5 * STEP;
    // The worker is right ahead of it: it waits.
    const z0 = q.ph === 1 ? b[1] + to - 0.6 : b[3] + q.s, z1 = q.ph === 1 ? b[1] + q.s : b[3] + to + 0.6;
    if (me.some(([x, z, r]) => x > b[0] - r && x < b[2] + r && z > z0 - r && z < z1 + r)) { if (!q.hoot) { q.hoot = 1; g.fx.push(['tuut']); } return; }
    q.hoot = 0; q.s = to;
    if (q.ph === 1 && to === 0) { q.ph = 2; q.t = STAY; }
    if (q.ph === 3 && to > Y.d + 6 - b[1]) q.ph = 4;
  });
  solids(g);
}
const gatePay = y => 8 + (y - PIHAT) * 2;
// Is a driveway open? A little snow on it does no harm.
const open = (g, n) => g.gates[n].reduce((s, i) => s + g.h[i], 0) < (0.06 + g.fallen) * g.gates[n].length;
// The place and heading of a car on a road: q.road its number, q.s metres along it, q.dir 1 along its points and -1 against them.
// It keeps to the right side, or to the middle of a single lane.
function lane(Y, q, s = q.s) {
  const { pts, half } = Y.roads[q.road], i = clamp(Math.floor(s), 0, pts.length - 2), [x0, z0] = pts[i], [x1, z1] = pts[i + 1], l = Math.hypot(x1 - x0, z1 - z0), dx = (x1 - x0) / l * q.dir, dz = (z1 - z0) / l * q.dir, off = half < 3 ? 0 : half / 2;
  return [x0 + (x1 - x0) * (s - i) - dz * off, z0 + (z1 - z0) * (s - i) + dx * off, Math.atan2(dx, dz)];
}
// Cars, three at a time at most: toward the truck from out of sight, and every other one over a crossing that is near. On a
// single lane they only cross. A car stops for the truck and hoots, and when that does not help it backs off (go -1).
const RIDERS = 3, free = g => [0, 1, 2].find(n => g.riders.every(q => q.look !== n));   // look: which of the three cars it is
function ride(g, Y) {
  // Only where no other car stands.
  const come = (road, s, dir) => { const q = { look: free(g), road, s, dir, go: 1, wait: 0 }, [x, z] = lane(Y, q); if (g.riders.every(o => { const p = lane(Y, o); return Math.hypot(p[0] - x, p[1] - z) > 8; })) g.riders.push(q); };
  if (g.t > g.next && g.riders.length < RIDERS) {
    const near = Y.crossings.findIndex(c => Math.abs(c[1] - g.z) < 40), over = near >= 0 && (Y.half < 3 || g.rides % 2 === 0); g.next = g.t + (over || Y.half > 3 ? Y.traffic : 0.5);
    if (over) { const dir = g.rides % 4 < 2 ? 1 : -1, out = Math.abs(g.x - Y.w / 2) < 15 ? 35 : 0;   // from just out of sight, or from off the map when the truck is on a side road
      come(near + 1, dir > 0 ? out : Y.roads[near + 1].pts.length - 1 - out, dir); g.rides++; }
    else if (Y.half > 3) {
      const P = Y.path, far = p => Math.hypot(p[0] - g.x, p[1] - g.z), i = P.reduce((b, p, n) => (far(p) < far(P[b]) ? n : b), 0), dir = Math.cos(g.a) > 0 ? -1 : 1, s = i - dir * 65;
      g.rides++; if (s >= 0 && s < P.length) come(0, s, dir);
    }
  }
  const me = points(g.tool, g.x, g.z, g.a), at = g.riders.map(q => lane(Y, q));
  g.riders = g.riders.filter((q, n) => {
    const way = q.dir * q.go, end = Y.roads[q.road].pts.length - 1, [x, z] = lane(Y, q, clamp(q.s + way * 2.5, 0, end));
    // It stops for the truck ahead of it, and for one its next step would go into. Struck in its side it can brush past, if the truck has room to give way.
    const [cx, cz, a] = at[n], s = Math.sin(a) * q.go, c = Math.cos(a) * q.go, b = hull(lane(Y, q, clamp(q.s + way * 7 * STEP, 0, end)));
    const into = Math.max(...me.map(p => Math.min(p[0] - b[0], b[2] - p[0], p[1] - b[1], b[3] - p[1]) + p[2]));
    let stop = into > 0.05 || me.some(p => { const u = (p[0] - cx) * s + (p[1] - cz) * c, v = (p[0] - cx) * c - (p[1] - cz) * s; return u > 0 && u < 4.5 + p[2] && Math.abs(v) < 0.6 + p[2]; });
    if (!stop && into > 1e-6) { const was = g.solid; g.solid = was.concat([b]); stop = !settle(g, g.tool, g.x, g.z, g.a); g.solid = was; }
    if (stop) { if (!q.wait) g.fx.push(['tuut']); if ((q.wait += STEP) > 3) { q.wait = 0; q.go = -q.go; } return true; }
    // Never into another car; the one that came later backs off.
    q.wait = 0; const by = at.findIndex((p, m) => m !== n && Math.hypot(p[0] - x, p[1] - z) < 3.6);
    if (by >= 0) { if (by < n && (q.jam = (q.jam || 0) + STEP) > 1) { q.jam = 0; q.go = -q.go; } return true; }
    q.jam = 0;
    q.s += way * 7 * STEP; return q.s >= 0 && q.s <= end && (q.road || Math.abs(at[n][1] - g.z) < 80);
  });
  solids(g); [g.x, g.z] = settle(g, g.tool, g.x, g.z, g.a) || [g.x, g.z];   // a car that brushes past nudges the truck a few centimetres
}
// Nothing more is on its way: a round never ends under a truck, a sliding roof or bank, a gust or a car.
const calm = g => !g.slip.size && (!YARDS[g.y].mouth || g.plough >= TRUCK) && (!YARDS[g.y].roof || g.roof >= 3) && g.blow <= 0 && g.cars.every(q => q.ph === 4);
function finish(g) {
  if (g.over || share(g) < DONE || !calm(g)) return;
  const Y = YARDS[g.y], clean = share(g) >= enough(g.y), fast = clean && g.t <= Y.par, base = g.best * (Y.rate || PAY.snow);
  g.over = { base: g.paid, clean: clean ? Math.round(base * PAY.clean) : 0, fast: fast ? Math.round(base * PAY.fast) : 0, stars: 1 + clean + fast, cars: g.washed, gates: gatePay(g.y) * g.gates.filter((q, n) => open(g, n)).length };
  g.fx.push(['valmis']);
}
// Another tool in the hands: what the old one held falls on the spot. False when it does not fit here.
function swap(g, tool) {
  if (tool === g.tool) return true;
  if (!fits(tool, g.y)) return false;
  const at = settle(g, tool, g.x, g.z, g.a); if (!at || Math.hypot(at[0] - g.x, at[1] - g.z) > 1.5) return false;
  const T = TOOLS[g.tool];
  if (g.load > 0) { if (!put(g, g.load, g.x + Math.sin(g.a) * T.reach, g.z + Math.cos(g.a) * T.reach, g.a, [-0.4, 0.4, -0.5, 0.5])) return false; g.load = 0; soil(g, g.x - 3, g.z - 3, g.x + 3, g.z + 3); }
  g.tool = tool; g.x = at[0]; g.z = at[1]; g.v = 0; g.back = false;
  return true;
}
// The nearest snow left, for the arrow near the end.
function nearest(g) {
  let to = null, best = 1e9; const j0 = Math.floor(g.z / CELL);
  for (let n = 0; n < g.nz * 2 && (n >> 1) * CELL - 1 < best; n++) {   // the rows near the worker first
    const j = j0 + (n & 1 ? -(n + 1) / 2 : n / 2); if (j < 0 || j >= g.nz || !g.rows[j]) continue;
    for (let k = 0, i = j * g.nx; k < g.nx; k++, i++) if (g.kind[i] === PAVED && g.h[i] > SEEN) {
      const x = (k + 0.5) * CELL, z = (j + 0.5) * CELL, d = Math.hypot(x - g.x, z - g.z) - Math.min(1, g.h[i] * 4);
      if (d < best) { best = d; to = [x, z]; }
    }
  }
  return to;
}

// ---- A round under way, as text: heights in half millimetres, two bytes each ----
const SAVED = ['y', 'tool', 'seed', 'load', 'side', 'x', 'z', 'a', 't', 'tot', 'best', 'paid', 'plough', 'roof', 'fallen'];
const LATER = ['gusts', 'blow', 'found', 'extra', 'washed'];   // since v3 and v5; an older round has none of them
// A long road would be far too much that way. It is written in blocks of rows, and only the blocks that changed since the last
// time: '!' and a count for cells as they were at first, ' ' and a count for bare ones, two digits for millimetres, and one digit
// for some 2 cm off the road, where a cell in four stands for the others. First how much had snowed by then. Digits are 0–89, as
// characters that text in text leaves alone.
const BLOCK = 40, digit = n => String.fromCharCode(n + (n < 57 ? 35 : 36)), number = (s, i) => { const c = s.charCodeAt(i); return c - (c < 92 ? 35 : 36); }, two = n => digit(Math.floor(n / 90)) + digit(n % 90);
function stale(g, j0, j1) { for (let b = Math.max(0, Math.floor(j0 / BLOCK)); b <= j1 / BLOCK; b++) g.text[b] = null; }
const snowed = g => g.fallen - g.snow;
// The cells of a block in order: f gets a cell and the one that stands for it.
function blockCells(g, b, f) {
  for (let j = b * BLOCK; j < Math.min(g.nz, (b + 1) * BLOCK); j++) for (let k = 0; k < g.nx; k++) { const i = j * g.nx + k, q = (j & ~1) * g.nx + (k & ~1); f(i, g.kind[i] === 0 && g.kind[q] === 0 ? q : i); }
}
function write(g, b) {
  let s = two(Math.round(snowed(g) * 1e5)), run = '', n = 0;
  const flush = () => { if (n) s += run + two(n); n = 0; };
  blockCells(g, b, (i, q) => {
    if (q !== i) return;
    const h = g.h[i], mm = Math.round(h * 1000), as = g.kind[i] === SOLID || Math.abs(h - g.fresh[i] - snowed(g)) < 5e-4 ? '!' : mm ? '' : ' ';
    if (as !== run || n === 8000) { flush(); run = as; }
    if (as) n++; else s += g.kind[i] ? two(Math.min(mm, 8099)) : digit(Math.min(89, Math.round(h * 45)));
  });
  flush(); return s;
}
function read(g, b, s) {
  let at = 2, run = '', n = 0; const two_ = i => number(s, i) * 90 + number(s, i + 1), since = snowed(g) - two_(0) / 1e5, as = new Map();
  blockCells(g, b, (i, q) => {
    if (q === i) {
      if (!n && (s[at] === '!' || s[at] === ' ')) { run = s[at]; n = two_(at + 1); at += 3; }
      if (n) { n--; as.set(i, run === '!' ? -1 : 0); } else if (g.kind[i]) { as.set(i, two_(at) / 1000); at += 2; } else as.set(i, number(s, at++) / 45);
    }
    const v = as.get(q); if (g.kind[i] !== SOLID) g.h[i] = v < 0 ? g.fresh[i] + snowed(g) : v + since;
  });
  if (at !== s.length || n) throw new Error('not a road');
}
function pack(g) {
  if (g.over) return null;
  if (g.fresh) {
    const blocks = Array.from({ length: Math.ceil(g.nz / BLOCK) }, (_, b) => g.text[b] || (g.text[b] = write(g, b))), o = { blocks };
    for (const k of SAVED.concat(LATER)) o[k] = g[k]; o.fallen = snowed(g); return o;
  }
  let s = ''; for (const v of g.h) { const n = clamp(Math.round(v * 2000), 0, 65535); s += String.fromCharCode(n >> 8, n & 255); }
  const o = { h: btoa(s) }; for (const k of SAVED.concat(LATER)) o[k] = g[k];
  o.cars = g.cars.map(q => [q.ph, q.s, q.t]);
  o.roofs = g.roofs.map(q => q.map(v => Math.ceil(v * 9)).join(''));   // a digit for each square
  if (g.hard) o.hard = btoa(Array.from(g.hard, v => String.fromCharCode(clamp(Math.ceil(v * 200), 0, 200))).join(''));
  return o;
}
function unpack(o) {
  try {
    if (!o || !YARDS[o.y] || !TOOLS[o.tool] || !fits(o.tool, o.y) || SAVED.some(k => !Number.isFinite(o[k]))) return null;
    const g = newRound(o.y, o.tool, o.seed), s = g.fresh ? '' : atob(o.h);
    if (!g.fresh && s.length !== g.h.length * 2) return null;
    for (const k of SAVED) g[k] = o[k];
    for (const k of LATER) if (Number.isFinite(o[k])) g[k] = o[k];
    if (g.cars.length) { if (o.cars.length !== g.cars.length || o.cars.some(q => q.length !== 3 || !q.every(Number.isFinite))) return null; g.cars = o.cars.map(([ph, s, t]) => ({ ph, s, t })); solids(g); }
    g.roofs = g.roofs.map((q, n) => { const t = Array.isArray(o.roofs) ? String(o.roofs[n]) : ''; return t.length === q.length && /^\d+$/.test(t) ? Array.from(t, v => v / 9) : q; });
    if (g.hard) { const d = atob(o.hard); if (d.length !== g.hard.length) return null; for (let i = 0; i < d.length; i++) g.hard[i] = d.charCodeAt(i) / 200; }
    if (g.fresh) { if (o.blocks.length !== Math.ceil(g.nz / BLOCK)) return null; o.blocks.forEach((t, b) => read(g, b, t)); g.h.forEach(h => { if (!(h >= 0)) throw new Error('not a height'); }); }
    else for (let i = 0; i < g.h.length; i++) g.h[i] = g.kind[i] === SOLID ? 0 : (s.charCodeAt(i * 2) * 256 + s.charCodeAt(i * 2 + 1)) / 2000;
    if (push(g, g.tool, g.x, g.z, g.a)) return null;
    g.shut = g.gates.map((q, n) => !open(g, n));   // told already
    measure(g);
    return g;
  } catch (e) { return null; }
}
