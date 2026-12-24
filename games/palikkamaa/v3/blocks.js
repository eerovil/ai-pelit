'use strict';
// Palikkamaa (#755): what there is. Blocks, things, recipes, and their pictures (drawn here, 16 x 16 px).
// The ids are written into saves: never change or reuse one, add new ones at the end.
const B = { AIR: 0, GRASS: 1, DIRT: 2, STONE: 3, SAND: 4, WATER: 5, LOG: 6, LEAF: 7, PLANK: 8, COBBLE: 9, COAL_ORE: 10, IRON_ORE: 11,
  DIAMOND_ORE: 12, GLASS: 13, TORCH: 14, TABLE: 15, OVEN: 16, BED: 17, WOOL: 18, WOOL_RED: 19, WOOL_YELLOW: 20, WOOL_BLUE: 21, WOOL_GREEN: 22,
  DOOR: 23, DOOR_UP: 24, OPEN: 25, OPEN_UP: 26, FLOWER: 27, FLOWER_Y: 28, BERRY: 29, HAY: 30, SNOW: 31, BEDROCK: 32, BRICK: 33, BIRCH: 34, BIRCH_LEAF: 35 };
const I = { STICK: 100, COAL: 101, IRON: 102, DIAMOND: 103, MEAT: 104, ROAST: 105, APPLE: 106, BERRIES: 107 };

const TILES = ['grassTop', 'grassSide', 'dirt', 'stone', 'sand', 'water', 'log', 'logTop', 'leaf', 'plank', 'cobble', 'coalOre', 'ironOre', 'diamondOre', 'glass',
  'torch', 'tableTop', 'tableSide', 'oven', 'bedTop', 'bedSide', 'wool', 'woolRed', 'woolYellow', 'woolBlue', 'woolGreen', 'door', 'flower', 'flowerY', 'berry', 'hay',
  'snow', 'snowSide', 'bedrock', 'brick', 'birch', 'birchLeaf', 'doorUp'];
const T = Object.fromEntries(TILES.map((n, i) => [n, i]));

// One block: name, tiles [top, side, bottom], hard (seconds by hand), tool that is quick, tier the tool
// needs before the block gives anything, drop. shape: cube, cross (a plant), torch, bed, door, water.
// solid: stops a walker. opaque: hides the faces behind it. dim: light lost on the way through (15 = all).
const BLOCK = [];
function def(id, name, tiles, hard, tool, more) {
  const t = tiles.map(n => T[n]);
  BLOCK[id] = Object.assign({ id, name, tiles: [t[0], t[1] ?? t[0], t[2] ?? t[0]], hard, tool, tier: 0, drop: id, shape: 'cube', solid: true, opaque: true, dim: 15, glow: 0, sound: 'osuma' }, more);
}
const PLANT = { shape: 'cross', solid: false, opaque: false, dim: 0, soft: true, sound: 'ruoho' };
const DOORS = { shape: 'door', opaque: false, dim: 0, drop: B.DOOR, sound: 'puu' };
BLOCK[0] = { id: 0, name: '', shape: 'none', solid: false, opaque: false, dim: 0, glow: 0, soft: true };
def(B.GRASS, 'Nurmi', ['grassTop', 'grassSide', 'dirt'], 0.6, 'lapio', { drop: B.DIRT, sound: 'ruoho' });
def(B.DIRT, 'Multa', ['dirt'], 0.5, 'lapio', { sound: 'hiekka' });
def(B.STONE, 'Kivi', ['stone'], 3, 'hakku', { tier: 1, drop: B.COBBLE });
def(B.SAND, 'Hiekka', ['sand'], 0.5, 'lapio', { sound: 'hiekka' });
def(B.WATER, 'Vesi', ['water'], 0, null, { shape: 'water', solid: false, opaque: false, dim: 2, soft: true });
def(B.LOG, 'Kuusirunko', ['logTop', 'log', 'logTop'], 1.5, 'kirves', { sound: 'puu' });
def(B.BIRCH, 'Koivurunko', ['logTop', 'birch', 'logTop'], 1.5, 'kirves', { sound: 'puu' });
def(B.LEAF, 'Havut', ['leaf'], 0.25, null, { dim: 1, sound: 'ruoho' });
def(B.BIRCH_LEAF, 'Lehdet', ['birchLeaf'], 0.25, null, { dim: 1, sound: 'ruoho' });
def(B.PLANK, 'Lankku', ['plank'], 1.1, 'kirves', { sound: 'puu' });
def(B.COBBLE, 'Mukulakivi', ['cobble'], 3, 'hakku', { tier: 1 });
def(B.COAL_ORE, 'Hiilikivi', ['coalOre'], 3.4, 'hakku', { tier: 1, drop: I.COAL });
def(B.IRON_ORE, 'Rautamalmi', ['ironOre'], 4, 'hakku', { tier: 2 });
def(B.DIAMOND_ORE, 'Timanttikivi', ['diamondOre'], 5, 'hakku', { tier: 3, drop: I.DIAMOND });
def(B.GLASS, 'Lasi', ['glass'], 0.4, null, { opaque: false, dim: 0, sound: 'naksu' });
def(B.TORCH, 'Soihtu', ['torch'], 0.1, null, { shape: 'torch', solid: false, opaque: false, dim: 0, glow: 14, sound: 'puu' });
def(B.TABLE, 'Työpöytä', ['tableTop', 'tableSide', 'plank'], 1.3, 'kirves', { sound: 'puu', use: true });
def(B.OVEN, 'Uuni', ['cobble', 'oven', 'cobble'], 3, 'hakku', { use: true });
def(B.BED, 'Sänky', ['bedTop', 'bedSide', 'plank'], 0.5, null, { shape: 'bed', opaque: false, dim: 0, tall: 0.55, sound: 'puu', use: true });
def(B.WOOL, 'Villa', ['wool'], 0.6, null, { sound: 'ruoho' });
def(B.WOOL_RED, 'Punainen villa', ['woolRed'], 0.6, null, { sound: 'ruoho' });
def(B.WOOL_YELLOW, 'Keltainen villa', ['woolYellow'], 0.6, null, { sound: 'ruoho' });
def(B.WOOL_BLUE, 'Sininen villa', ['woolBlue'], 0.6, null, { sound: 'ruoho' });
def(B.WOOL_GREEN, 'Vihreä villa', ['woolGreen'], 0.6, null, { sound: 'ruoho' });
def(B.DOOR, 'Ovi', ['door'], 1, 'kirves', { ...DOORS, use: true });
def(B.DOOR_UP, 'Ovi', ['doorUp'], 1, 'kirves', { ...DOORS, use: true });
def(B.OPEN, 'Ovi', ['door'], 1, 'kirves', { ...DOORS, use: true, solid: false });
def(B.OPEN_UP, 'Ovi', ['doorUp'], 1, 'kirves', { ...DOORS, use: true, solid: false });
def(B.FLOWER, 'Unikko', ['flower'], 0.05, null, { ...PLANT, soft: false });
def(B.FLOWER_Y, 'Voikukka', ['flowerY'], 0.05, null, { ...PLANT, soft: false });
def(B.BERRY, 'Mustikka', ['berry'], 0.15, null, { ...PLANT, soft: false, drop: I.BERRIES });
def(B.HAY, 'Heinä', ['hay'], 0.05, null, { ...PLANT, drop: 0 });
def(B.SNOW, 'Lumi', ['snow', 'snowSide', 'dirt'], 0.5, 'lapio', { sound: 'lumi' });
def(B.BEDROCK, 'Pohjakivi', ['bedrock'], Infinity, null, { drop: 0 });
def(B.BRICK, 'Kivitiili', ['brick'], 3, 'hakku', { tier: 1 });
const isDoor = id => id >= B.DOOR && id <= B.OPEN_UP;

// ---- Things that are not blocks ----
const ITEM = [];
for (const b of BLOCK) if (b && b.id) ITEM[b.id] = { id: b.id, name: b.name, block: b.id };
const thing = (id, name, more) => { ITEM[id] = { id, name, ...more }; };
thing(I.STICK, 'Keppi'); thing(I.COAL, 'Hiili'); thing(I.IRON, 'Rauta'); thing(I.DIAMOND, 'Timantti');
thing(I.MEAT, 'Raaka liha', { food: 3 }); thing(I.ROAST, 'Paisti', { food: 9 }); thing(I.APPLE, 'Omena', { food: 4 }); thing(I.BERRIES, 'Mustikat', { food: 3 });
// Tools: 110 + 10 * kind + tier (1 wood, 2 stone, 3 iron, 4 diamond).
const KINDS = ['hakku', 'kirves', 'lapio', 'miekka'], TIER = ['', 'Puu', 'Kivi', 'Rauta', 'Timantti'];
const USES = [0, 70, 160, 350, 1500], SPEED = [1, 2.6, 4.2, 6.5, 9.5], HURT = [2, 4, 5, 6, 8];
const toolId = (kind, tier) => 110 + 10 * KINDS.indexOf(kind) + tier;
for (const k of KINDS) for (let t = 1; t <= 4; t++) thing(toolId(k, t), TIER[t] + k, { tool: k, tier: t });

// ---- Recipes: out, how many, what it takes, where (a table or an oven near) ----
const RECIPES = [];
const recipe = (out, n, need, at) => RECIPES.push({ out, n, need, at });
recipe(B.PLANK, 4, [[B.LOG, 1]]); recipe(B.PLANK, 4, [[B.BIRCH, 1]]); recipe(I.STICK, 4, [[B.PLANK, 2]]);
recipe(B.TABLE, 1, [[B.PLANK, 4]]); recipe(B.TORCH, 4, [[I.COAL, 1], [I.STICK, 1]]);
[[1, B.PLANK], [2, B.COBBLE], [3, I.IRON], [4, I.DIAMOND]].forEach(([t, m]) => {
  recipe(toolId('hakku', t), 1, [[m, 3], [I.STICK, 2]], B.TABLE); recipe(toolId('miekka', t), 1, [[m, 2], [I.STICK, 1]], B.TABLE);
  recipe(toolId('kirves', t), 1, [[m, 3], [I.STICK, 2]], B.TABLE); recipe(toolId('lapio', t), 1, [[m, 1], [I.STICK, 2]], B.TABLE);
});
recipe(B.OVEN, 1, [[B.COBBLE, 8]], B.TABLE); recipe(B.DOOR, 1, [[B.PLANK, 6]], B.TABLE); recipe(B.BED, 1, [[B.WOOL, 3], [B.PLANK, 3]], B.TABLE);
recipe(B.BRICK, 4, [[B.STONE, 4]], B.TABLE);
recipe(I.IRON, 2, [[B.IRON_ORE, 2], [I.COAL, 1]], B.OVEN); recipe(I.ROAST, 2, [[I.MEAT, 2], [I.COAL, 1]], B.OVEN);
recipe(B.GLASS, 4, [[B.SAND, 4], [I.COAL, 1]], B.OVEN); recipe(B.STONE, 4, [[B.COBBLE, 4], [I.COAL, 1]], B.OVEN);
recipe(B.WOOL_RED, 2, [[B.WOOL, 2], [B.FLOWER, 1]]); recipe(B.WOOL_YELLOW, 2, [[B.WOOL, 2], [B.FLOWER_Y, 1]]);
recipe(B.WOOL_BLUE, 2, [[B.WOOL, 2], [I.BERRIES, 1]]); recipe(B.WOOL_GREEN, 2, [[B.WOOL, 2], [B.BIRCH_LEAF, 2]]);
// What free building offers.
const PALETTE = [B.GRASS, B.DIRT, B.STONE, B.COBBLE, B.BRICK, B.SAND, B.SNOW, B.LOG, B.BIRCH, B.PLANK, B.LEAF, B.BIRCH_LEAF, B.GLASS, B.WOOL, B.WOOL_RED, B.WOOL_YELLOW,
  B.WOOL_BLUE, B.WOOL_GREEN, B.TORCH, B.DOOR, B.BED, B.TABLE, B.OVEN, B.FLOWER, B.FLOWER_Y, B.BERRY, B.HAY, B.WATER, B.COAL_ORE, B.IRON_ORE, B.DIAMOND_ORE];

// ---- Pictures ----
function rng(seed) {
  let a = seed | 0;
  return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
const hexRgb = h => { const n = parseInt(h.slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255]; };
function tilePixels(which) {
  const d = new Uint8Array(1024), r = rng(which.length * 977 + which.charCodeAt(0) * 31 + which.charCodeAt(which.length - 1));
  const put = (x, y, hex, f = 1, a = 255) => { if (x < 0 || y < 0 || x > 15 || y > 15) return; const c = hexRgb(hex), i = (y * 16 + x) * 4; for (let k = 0; k < 3; k++) d[i + k] = Math.max(0, Math.min(255, c[k] * f)); d[i + 3] = a; };
  const fill = (hexes, rough = 0.08, y0 = 0, y1 = 15) => { for (let y = y0; y <= y1; y++) for (let x = 0; x < 16; x++) put(x, y, hexes[Math.floor(r() * hexes.length)], 1 - rough + r() * rough * 2); };
  const rect = (x0, y0, x1, y1, hex, f = 1) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) put(x, y, hex, f * (0.96 + r() * 0.08)); };
  const spots = (hex, light, n) => { for (let i = 0; i < n; i++) { const x = 1 + Math.floor(r() * 12), y = 1 + Math.floor(r() * 12); rect(x, y, x + 2, y + 1, hex); put(x + 1, y + 2, hex); put(x, y, light); } };
  const planks = () => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) put(x, y, '#b98a52', (y % 4 === 3 ? 0.7 : 1) * (x === (y >> 2) * 5 % 16 ? 0.76 : 1) * (0.94 + r() * 0.1)); };
  const stone = () => { fill(['#8b8d92', '#84868b', '#929499'], 0.04); for (let i = 0; i < 5; i++) { const x = Math.floor(r() * 12), y = Math.floor(r() * 16); rect(x, y, x + 3, y, '#75777c'); } };
  const cobble = () => { fill(['#6b6d72'], 0.05); [[0, 0, 5, 4], [7, 0, 11, 3], [13, 0, 15, 5], [0, 6, 3, 10], [5, 5, 11, 9], [13, 7, 15, 11], [0, 12, 6, 15], [8, 11, 12, 15], [14, 13, 15, 15]].forEach(([a, b, c, e]) => { rect(a, b, c, e, '#96989d', 0.92 + r() * 0.12); rect(a, e, c, e, '#7d7f84'); }); };
  const fringe = hex => { for (let x = 0; x < 16; x++) for (let y = 0, n = 3 + Math.floor(r() * 3); y < n; y++) put(x, y, hex, 0.9 + r() * 0.2); };
  const leaves = (a, b, hole) => { fill([a, b], 0.1); for (let i = 0; i < 34; i++) put(Math.floor(r() * 16), Math.floor(r() * 16), hole); };
  const wool = hex => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) put(x, y, hex, ((x + y * 3) % 5 === 0 ? 0.88 : 1) * (0.95 + r() * 0.08)); };
  const plant = (n, a, b) => { for (let i = 0; i < n; i++) { let x = 3 + Math.floor(r() * 10); const h = 5 + Math.floor(r() * 8); for (let y = 15; y > 15 - h; y--) { put(x, y, r() < 0.5 ? a : b); if (r() < 0.25) x += r() < 0.5 ? -1 : 1; } } };
  const bloom = (hex, mid) => { for (let y = 8; y < 16; y++) put(8, y, '#4d8a32'); put(7, 12, '#5fa33e'); put(9, 11, '#5fa33e'); rect(6, 4, 10, 8, hex); put(6, 4, hex, 1, 0); put(10, 4, hex, 1, 0); put(6, 8, hex, 1, 0); put(10, 8, hex, 1, 0); rect(7, 5, 9, 7, mid); };
  ({
    grassTop: () => fill(['#6fb04a', '#67a644', '#78ba52'], 0.06),
    grassSide: () => { fill(['#8a6140', '#7e5838', '#94694a'], 0.05); fringe('#6cac48'); },
    dirt: () => fill(['#8a6140', '#7e5838', '#94694a'], 0.05),
    stone, cobble,
    sand: () => fill(['#e6d49a', '#dfcb8e', '#ecdca8'], 0.03),
    water: () => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) put(x, y, (x + y * 5) % 16 < 3 && y % 4 === 1 ? '#6fb1e6' : '#3f86cf', 0.97 + r() * 0.06); },
    log: () => { for (let x = 0; x < 16; x++) for (let y = 0; y < 16; y++) put(x, y, '#6b4a2e', (x % 4 === 0 ? 0.72 : 1) * (0.88 + r() * 0.2)); },
    birch: () => { fill(['#ecebe4', '#e2e0d8'], 0.03); for (let i = 0; i < 9; i++) { const x = Math.floor(r() * 13), y = Math.floor(r() * 16); rect(x, y, x + 1 + Math.floor(r() * 3), y, '#3a3632'); } },
    logTop: () => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const e = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5)); put(x, y, e > 6.6 ? '#6b4a2e' : '#c39a62', e > 6.6 ? 1 : (Math.floor(e) % 2 ? 0.86 : 1)); } },
    leaf: () => leaves('#2f6b3c', '#28603a', '#1c4a2c'),
    birchLeaf: () => leaves('#69a83f', '#5c9a38', '#417a2a'),
    plank: planks,
    coalOre: () => { stone(); spots('#2a2b30', '#4a4b52', 4); }, ironOre: () => { stone(); spots('#d59a6c', '#f0c39c', 4); }, diamondOre: () => { stone(); spots('#4fe0dc', '#d4fffb', 4); },
    glass: () => { for (let i = 0; i < 16; i++) for (const [x, y] of [[i, 0], [i, 15], [0, i], [15, i]]) put(x, y, '#d8eef6'); for (let i = 0; i < 4; i++) { put(3 + i, 6 - i, '#ffffff'); put(9 + i, 13 - i, '#ffffff'); } },
    torch: () => { rect(7, 6, 8, 15, '#8a6238'); rect(7, 4, 8, 6, '#ffb52e'); put(7, 4, '#fff3b0'); put(8, 5, '#fff3b0'); },
    tableTop: () => { planks(); for (let i = 0; i < 16; i++) for (const [x, y] of [[i, 0], [i, 15], [0, i], [15, i], [i, 5], [i, 10], [5, i], [10, i]]) put(x, y, '#7a5530'); },
    tableSide: () => { planks(); rect(0, 0, 15, 2, '#8a6238'); rect(3, 5, 4, 12, '#6b4a2e'); rect(2, 5, 6, 6, '#a9adb3'); rect(10, 5, 11, 12, '#6b4a2e'); rect(9, 5, 12, 8, '#a9adb3'); },
    oven: () => { cobble(); rect(3, 6, 12, 13, '#2b2523'); rect(4, 10, 11, 13, '#f08a24'); rect(6, 9, 9, 12, '#ffd34d'); rect(3, 2, 12, 3, '#4c4d52'); },
    bedTop: () => { wool('#c94a45'); rect(0, 0, 15, 4, '#f3f1ea'); rect(0, 5, 15, 5, '#a43733'); }, bedSide: () => { rect(0, 7, 15, 11, '#c94a45'); rect(0, 12, 15, 15, '#a97a45'); },
    wool: () => wool('#eceae2'), woolRed: () => wool('#c9403c'), woolYellow: () => wool('#f0c535'), woolBlue: () => wool('#3d68c4'), woolGreen: () => wool('#5b9c3c'),
    door: () => { planks(); rect(0, 0, 0, 15, '#7a5530'); rect(15, 0, 15, 15, '#7a5530'); rect(0, 14, 15, 15, '#7a5530'); rect(12, 1, 13, 3, '#e8d9a0'); },
    doorUp: () => { planks(); rect(0, 0, 0, 15, '#7a5530'); rect(15, 0, 15, 15, '#7a5530'); rect(0, 0, 15, 1, '#7a5530'); rect(4, 4, 11, 10, '#a8d4e8'); rect(7, 4, 8, 10, '#7a5530'); },
    flower: () => bloom('#e2453c', '#40222a'), flowerY: () => bloom('#ffd83b', '#f0a51e'),
    berry: () => { plant(13, '#3f8238', '#4f9645'); for (let i = 0; i < 9; i++) { const x = 3 + Math.floor(r() * 9), y = 6 + Math.floor(r() * 8); rect(x, y, x + 1, y + 1, '#3f4fae'); put(x, y, '#8fa0ee'); } },
    hay: () => plant(12, '#6dab48', '#83bd58'),
    snow: () => fill(['#f4f8fb', '#eaf1f6'], 0.02), snowSide: () => { fill(['#8a6140', '#7e5838', '#94694a'], 0.05); fringe('#f0f5f9'); },
    bedrock: () => fill(['#3a3b40', '#55565c', '#26272b'], 0.1),
    brick: () => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) put(x, y, '#94969b', (y % 8 === 7 || (x + (y >> 3) * 4) % 8 === 7 ? 0.68 : 1) * (0.95 + r() * 0.08)); },
  })[which]();
  return d;
}

// The picture of a thing, for the bag and the hand: a block as a little cube, the rest flat.
const ICONS = {};
function flatPixels(id) {
  const g = document.createElement('canvas'); g.width = g.height = 16;
  const c = g.getContext('2d'), it = ITEM[id], dot = (hex, ...ps) => { c.fillStyle = hex; for (const [x, y, w = 1, h = 1] of ps) c.fillRect(x, y, w, h); };
  if (it.tool) {
    const col = ['', '#b98a52', '#96989d', '#e4e2de', '#4fe0dc'][it.tier], dark = ['', '#8a6238', '#6b6d72', '#aaa7a2', '#28a8b0'][it.tier];
    if (it.tool === 'miekka') { for (let i = 0; i < 9; i++) { dot(col, [5 + i, 9 - i, 2, 2]); dot(dark, [6 + i, 10 - i]); } dot('#6b4a2e', [1, 13, 2, 2], [3, 11, 2, 2]); dot(dark, [3, 9, 2, 2], [5, 11, 2, 2]); return g; }
    for (let i = 0; i < 10; i++) dot('#7a5530', [2 + i, 12 - i, 2, 2]);
    if (it.tool === 'hakku') { dot(col, [5, 1, 6, 2], [10, 2, 3, 3], [12, 5, 2, 6]); dot(dark, [5, 3, 4, 1], [11, 6, 1, 4]); }
    if (it.tool === 'kirves') { dot(col, [6, 1, 5, 3], [5, 3, 5, 4], [10, 2, 3, 2]); dot(dark, [5, 6, 4, 1], [5, 3, 1, 3]); }
    if (it.tool === 'lapio') { dot(col, [9, 1, 5, 5], [8, 3, 4, 4]); dot(dark, [8, 6, 4, 1], [13, 2, 1, 4]); }
    return g;
  }
  if (id === I.STICK) for (let i = 0; i < 10; i++) dot(i % 3 ? '#8a6238' : '#a97a45', [3 + i, 12 - i, 2, 2]);
  if (id === I.COAL) { dot('#26272b', [4, 5, 8, 7], [6, 3, 5, 10], [3, 7, 10, 3]); dot('#55565c', [6, 5, 2, 1], [5, 7], [9, 8, 2, 1]); }
  if (id === I.IRON) { dot('#e4e2de', [3, 6, 10, 5], [4, 5, 10, 5]); dot('#aaa7a2', [3, 11, 10, 1], [13, 6, 1, 5]); dot('#ffffff', [5, 6, 6, 1]); }
  if (id === I.DIAMOND) { dot('#4fe0dc', [5, 3, 6, 2], [3, 5, 10, 3], [4, 8, 8, 2], [6, 10, 4, 2], [7, 12, 2, 1]); dot('#d4fffb', [5, 4, 3, 1], [4, 5, 2, 2]); dot('#28a8b0', [10, 7, 2, 2], [8, 10, 2, 1]); }
  if (id === I.MEAT || id === I.ROAST) { const m = id === I.MEAT; dot(m ? '#e8807a' : '#9c5a2c', [3, 4, 9, 7], [5, 3, 7, 9]); dot(m ? '#f7c3bd' : '#c98245', [4, 5, 5, 2], [6, 8, 3, 1]); dot('#f3ede0', [11, 11, 2, 2], [13, 12, 1, 2], [12, 13, 1, 1]); }
  if (id === I.APPLE) { dot('#d8392f', [4, 5, 8, 7], [3, 6, 10, 5], [5, 12, 6, 1]); dot('#ff8c7a', [5, 6, 2, 2]); dot('#6b4a2e', [8, 2, 1, 3]); dot('#5fa33e', [9, 3, 3, 1]); }
  if (id === I.BERRIES) { dot('#3f4fae', [3, 7, 4, 4], [8, 5, 4, 4], [7, 10, 4, 4]); dot('#8fa0ee', [4, 8], [9, 6], [8, 11]); dot('#5fa33e', [6, 3, 4, 2], [4, 5, 3, 1]); }
  return g;
}
function tileCanvas(t) {
  const g = document.createElement('canvas'); g.width = g.height = 16;
  const c = g.getContext('2d'), im = c.createImageData(16, 16); im.data.set(tilePixels(TILES[t])); c.putImageData(im, 0, 0); return g;
}
function icon(id) {
  if (ICONS[id]) return ICONS[id];
  const g = document.createElement('canvas'); g.width = g.height = 48;
  const c = g.getContext('2d'), b = BLOCK[id]; c.imageSmoothingEnabled = false;
  if (!b) c.drawImage(flatPixels(id), 0, 0, 48, 48);
  else if (isDoor(id)) { c.drawImage(tileCanvas(T.doorUp), 12, 0, 24, 24); c.drawImage(tileCanvas(T.door), 12, 24, 24, 24); }
  else if (b.shape === 'cross' || b.shape === 'torch') c.drawImage(tileCanvas(b.tiles[0]), 0, 0, 48, 48);
  else {
    // The three faces seen from a corner; a bed is lower than a block, its side tile has the gap.
    const low = b.shape === 'bed' ? 9 : 0, face = (t, m, shade) => { c.setTransform(...m); c.drawImage(tileCanvas(t), 0, 0); if (shade) { c.globalCompositeOperation = 'source-atop'; c.fillStyle = `rgba(0,0,0,${shade})`; c.fillRect(0, 0, 16, 16); c.globalCompositeOperation = 'source-over'; } };
    c.setTransform(1, 0, 0, 1, 0, 0);
    const k = 21 / 16, h = 10.5 / 16, v = 24 / 16;
    const side = (dx, sy) => { const s = document.createElement('canvas'); s.width = s.height = 16; const q = s.getContext('2d'); q.drawImage(tileCanvas(b.tiles[1]), 0, 0); q.fillStyle = `rgba(0,0,0,${dx})`; q.globalCompositeOperation = 'source-atop'; q.fillRect(0, 0, 16, 16); c.setTransform(k, sy * h, 0, v, sy > 0 ? 3 : 24, sy > 0 ? 12.5 : 23); c.drawImage(s, 0, 0); };
    side(0.18, 1); side(0.38, -1); face(b.tiles[0], [k, h, -k, h, 24, 2 + low], 0);
  }
  return ICONS[id] = g.toDataURL();
}
