'use strict';
// Palikkamaa (#755): the rules. One G is one game going on; step(dt) moves it. It draws nothing and
// touches no page, so a test can play it by hand. ui.js fills `input`, draw3d.js reads G.
const SLOTS = 36, HOT = 6, STACK = 99, REACH = 5, DAY = 600, HP = 20, FOOD = 20, AIR = 10;
let input = { mx: 0, my: 0, jump: false, down: false, aim: null };   // aim: the ray under a finger held down to dig
let G = null;
const say = (kind, data) => { if (G.on) G.on(kind, data); };   // sounds, messages and flashes, for ui.js

function character(mode, w) {
  const s = w.spawn;
  const state = { mode, w, p: { x: s.x, y: s.y, z: s.z, vx: 0, vy: 0, vz: 0, hw: 0.3, h: 1.75, yaw: 0, pitch: -0.15, hp: HP, food: FOOD, air: AIR, ground: false, fell: 0, tired: 0, heal: 0, hurt: 0, wait: 0 },
    bag: Array(SLOTS).fill(null), sel: 0, time: 0.04, day: 1, mobs: [], shots: [], bits: [], dig: null, bed: null, graves: [], done: {}, dead: false, clock: 0, spawnIn: 2, herdIn: 0, flowIn: 0, swing: 0, on: null };
  if (mode === 'vapaa') [B.PLANK, B.BRICK, B.GLASS, B.WOOL_RED, B.TORCH, B.DOOR].forEach((id, i) => { state.bag[i] = { id, n: 1 }; });
  return state;
}
function newGame(mode, seed) {
  G = character(mode, makeWorld(seed));
  if (!free()) herd(14);
  return G;
}
const free = () => G.mode === 'vapaa';

// ---- The bag: 36 places, the first 6 on the screen ----
const room = id => ITEM[id].tool ? 1 : STACK;
const count = id => G.bag.reduce((n, s) => n + (s && s.id === id ? s.n : 0), 0);
function fits(id, n) { return G.bag.reduce((k, s) => k + (!s ? room(id) : s.id === id ? room(id) - s.n : 0), 0) >= n; }
function give(id, n, left) {
  if (free()) return true;
  const ok = fits(id, n), order = [...G.bag.keys()];
  if (ITEM[id].tool) order.push(...order.splice(0, HOT));   // tools work from anywhere, so they leave the hot places free
  for (const same of [true, false]) for (const i of order) {
    const s = G.bag[i]; if (!n || (same ? !s || s.id !== id : s)) continue;
    const k = Math.min(n, room(id) - (s ? s.n : 0)); if (k <= 0) continue;
    if (s) s.n += k; else { G.bag[i] = { id, n: k }; if (ITEM[id].tool) G.bag[i].left = left || USES[ITEM[id].tier]; } n -= k;
  }
  say('bag'); return ok;
}
function take(id, n) { for (let i = SLOTS - 1; i >= 0 && n; i--) { const s = G.bag[i]; if (s && s.id === id) { const k = Math.min(n, s.n); s.n -= k; n -= k; if (!s.n) G.bag[i] = null; } } say('bag'); }
function swapSlots(a, b) {
  const A = G.bag[a], Z = G.bag[b];
  if (a !== b && A && Z && A.id === Z.id && !ITEM[A.id].tool) { const k = Math.min(A.n, STACK - Z.n); Z.n += k; A.n -= k; if (!A.n) G.bag[a] = null; } else { G.bag[a] = Z; G.bag[b] = A; }
  say('bag');
}
const held = () => G.bag[G.sel];
// The best tool of a kind in the bag: the game takes it by itself, so nobody swaps tools with a thumb.
function bestTool(kind) { let best = null; for (const s of G.bag) if (s && ITEM[s.id].tool === kind && (!best || ITEM[s.id].tier > ITEM[best.id].tier)) best = s; return best; }
function wear(s) { if (s && --s.left <= 0) { G.bag[G.bag.indexOf(s)] = null; say('msg', ITEM[s.id].name + ' hajosi'); say('sound', ['naksu', 0.5, 0.7]); say('bag'); } }

function stationNear(id) {
  const p = G.p, X = Math.floor(p.x), Y = Math.floor(p.y), Z = Math.floor(p.z);
  for (let y = Y - 3; y <= Y + 4; y++) for (let z = Z - 5; z <= Z + 5; z++) for (let x = X - 5; x <= X + 5; x++) if (blockAt(G.w, x, y, z) === id) return true;
  return false;
}
// Why a recipe cannot be made now, or '' when it can.
function lacks(rc) {
  if (rc.at && !stationNear(rc.at)) return 'Lähellä pitää olla ' + BLOCK[rc.at].name.toLowerCase();
  return rc.need.some(([id, n]) => count(id) < n) ? 'Tarvikkeita puuttuu' : '';
}
function craft(rc) {
  if (lacks(rc)) return false;
  const was = G.bag.map(s => s && { ...s });
  for (const [id, n] of rc.need) take(id, n);
  if (!fits(rc.out, rc.n)) { G.bag = was; say('msg', 'Reppu on täynnä'); say('bag'); return false; }
  give(rc.out, rc.n); mark('tee' + rc.out); say('sound', ['naksu', 0.6]); return true;
}

// ---- What to do next: a line on the screen that teaches the game; each step counts whenever it is done ----
const GOALS = [
  ['puu', 'Kaada puu: pidä sormea rungolla'], ['tee' + B.PLANK, 'Avaa 🎒 ja valmista lankkuja'], ['pöytä', 'Tee työpöytä ja napauta se maahan'],
  ['tee' + toolId('hakku', 1), 'Tee keppejä ja puuhakku työpöydän vieressä'], ['kivi', 'Louhi kiveä: kaiva maahan tai rinteeseen'], ['tee' + toolId('hakku', 2), 'Tee kivihakku'],
  ['tee' + B.TORCH, 'Louhi hiiltä ja tee soihtuja: möröt karttavat valoa'], ['uni', 'Tee sänky (3 villaa lampaista) ja nuku yön yli'], ['tee' + I.IRON, 'Tee uuni ja sulata siinä rautamalmia'],
  ['tee' + toolId('hakku', 3), 'Tee rautahakku'], ['tee-timantti', 'Etsi timantti: ne ovat aivan syvimmällä'], ['tee' + toolId('hakku', 4), 'Tee timanttihakku'],
];
const goal = () => free() ? null : GOALS.find(g => !G.done[g[0]]) || null;
function mark(what) { if (G.done[what]) return; const now = goal(); G.done[what] = 1; if (now && now[0] === what) say('goal'); }

// ---- Day and night ----
// 1 by day, 0.16 at night, between them at dusk and dawn.
function daylight(t = G.time) { return 0.16 + 0.84 * (t < 0.5 ? smooth(-0.06, 0.02, t) : Math.max(1 - smooth(0.62, 0.7, t), smooth(0.94, 1.02, t))); }
const night = () => G.time > 0.68 && G.time < 0.95;
function lightAt(x, y, z) { x = Math.floor(x); y = Math.floor(y); z = Math.floor(z); const l = inside(x, y, z) ? G.w.light[at(x, y, z)] : 240; return { sky: l >> 4, lamp: l & 15 }; }
function bright(x, y, z) { const l = lightAt(x, y, z); return Math.max(l.sky * daylight(), l.lamp); }

// ---- The player ----
const eye = (p = G.p) => ({ x: p.x, y: p.y + 1.6, z: p.z });
const wet = (o, up) => blockAt(G.w, Math.floor(o.x), Math.floor(o.y + up), Math.floor(o.z)) === B.WATER;
// Can a body step up onto the block that stopped it on its way (dx, dz)?
function climbable(o, dx, dz) {
  const l = dist2(dx, dz); if (!l) return false;
  const x = o.x + dx / l * 0.35, z = o.z + dz / l * 0.35;
  return !bumps(G.w, o.x, o.y + 1.05, o.z, o.hw, o.h) && !bumps(G.w, x, o.y + 1.05, z, o.hw, o.h);
}
function movePlayer(dt) {
  const p = G.p, w = G.w, m = Math.min(1, dist2(input.mx, input.my)), a = Math.atan2(input.mx, -input.my), sn = Math.sin(p.yaw), cs = Math.cos(p.yaw);
  const swim = wet(p, 0.5), speed = (G.fly ? 9 : swim ? 2.8 : 4.4) * m, f = Math.cos(a) * speed, s = Math.sin(a) * speed, k = Math.min(1, dt * (p.ground || G.fly ? 14 : 7));
  p.vx += (-sn * f + cs * s - p.vx) * k; p.vz += (-cs * f - sn * s - p.vz) * k;
  if (G.fly) p.vy += ((input.jump ? 7 : input.down ? -7 : 0) - p.vy) * Math.min(1, dt * 10);
  else if (swim) p.vy += ((input.jump ? 3.4 : -1.1) - p.vy) * Math.min(1, dt * 5);
  else { p.vy = Math.max(-40, p.vy - 26 * dt); if (input.jump && p.ground) { p.vy = 8.4; p.ground = false; } }
  const y0 = p.y, x0 = p.x, z0 = p.z, hit = moveBody(w, p, p.vx * dt, p.vy * dt, p.vz * dt);
  if (hit.up) p.vy = Math.min(0, p.vy);
  const was = p.ground; p.ground = hit.down;
  if (hit.down) { if (!was && p.fell > 1.2) say('sound', ['tomahdys', 0.25]); if (!free() && p.fell > 3.4) hurt(Math.floor(p.fell - 2.6), 'Putosit liian korkealta'); p.fell = 0; p.vy = 0; if (G.fly && input.down) G.fly = false; }
  else p.fell = swim || G.fly ? 0 : Math.max(0, p.fell + y0 - p.y);
  // One block up is walked, without a button; out of water onto the shore too.
  if (hit.side && m > 0.3 && !G.fly && climbable(p, p.vx, p.vz)) { if (p.ground) { p.vy = 8.4; p.ground = false; } else if (swim) p.vy = 6.5; }
  if (hit.side) { if (Math.abs(p.x - x0) < 1e-4) p.vx = 0; if (Math.abs(p.z - z0) < 1e-4) p.vz = 0; }
  if (p.ground && !swim) { G.clock += dist2(p.x - x0, p.z - z0); if (G.clock > 2.1) { G.clock = 0; const g = BLOCK[blockAt(w, Math.floor(p.x), Math.floor(p.y - 0.1), Math.floor(p.z))]; say('sound', [{ ruoho: 'ruoho', hiekka: 'hiekka', lumi: 'lumi' }[g.sound] || 'askel', 0.14]); } }
  if (swim !== p.swim) { if (swim && y0 - p.y > 0.05) say('sound', ['loiskis', 0.35]); p.swim = swim; }
  p.under = wet(p, 1.6);
  if (free()) return;
  if (p.under) { p.air -= dt; if (p.air <= 0) { p.air = 1; hurt(2, 'Happi loppui veden alla'); } } else p.air = Math.min(AIR, p.air + dt * 4);
  p.tired += dt * (m > 0.2 || G.dig ? 1 : 0.4);
  if (p.tired > 28) { p.tired = 0; if (p.food > 0) p.food--; if (p.food === 6) say('msg', 'Tulee nälkä: syö jotain'); }
  p.heal += dt;
  if (p.heal > (p.food >= 14 ? 3 : 9)) { p.heal = 0; if (p.food > 5 && p.hp < HP) { p.hp++; p.tired += 5; } else if (!p.food && p.hp > 4) hurt(1, 'Nälkä vei voimat'); }
}
function hurt(n, why) {
  const p = G.p; if (G.dead || free()) return;
  p.hp = Math.max(0, p.hp - n); p.hurt = 0.4; p.heal = -3; say('hurt'); say('sound', ['potku', 0.35, 0.8]);
  if (!p.hp) die(why);
}
// The goods stay where you fell; tools come along, so getting back is never hopeless.
function die(why) {
  const p = G.p, left = G.bag.filter(s => s && !ITEM[s.id].tool); G.dead = true; G.rest = false; G.why = why; G.dig = null;
  G.bag = G.bag.map(s => s && ITEM[s.id].tool ? s : null);
  if (left.length) { let y = Math.max(1, Math.floor(p.y)); while (y > 1 && !stands(G.w, Math.floor(p.x), y - 1, Math.floor(p.z)) && !wet({ x: p.x, y: y - 1, z: p.z }, 0.5)) y--; G.graves.push({ x: Math.floor(p.x) + 0.5, y, z: Math.floor(p.z) + 0.5, items: left }); }
  say('bag'); say('dead');
}
function wakeUp() {
  const p = G.p, b = G.bed && blockAt(G.w, ...G.bed) === B.BED ? G.bed : null;
  let s = G.w.spawn; if (b) s = { x: b[0] + 0.5, y: b[1] + 0.56, z: b[2] + 0.5 };
  // Under a low ceiling there is no room on top of the bed: wake on the floor beside it.
  if (b && bumps(G.w, s.x, s.y, s.z, p.hw, p.h)) for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]])
    if (stands(G.w, b[0] + dx, b[1] - 1, b[2] + dz) && !bumps(G.w, s.x + dx, b[1], s.z + dz, p.hw, p.h)) { s = { x: s.x + dx, y: b[1], z: s.z + dz }; break; }
  Object.assign(p, { x: s.x, y: s.y, z: s.z, vx: 0, vy: 0, vz: 0, hp: HP, food: Math.max(12, p.food), air: AIR, fell: 0, hurt: 0 });
  while (p.y < WY && bumps(G.w, p.x, p.y, p.z, p.hw, p.h)) p.y++;   // built over meanwhile
  if (!G.party) { G.mobs = G.mobs.filter(m => !m.bad); G.shots = []; G.spawnIn = 12; }
  G.dead = false; G.warp = (G.warp || 0) + 1;
}
function pickGraves() {
  const p = G.p;
  G.graves = G.graves.filter(g => {
    if (dist2(g.x - p.x, g.z - p.z) > 1.5 || Math.abs(g.y - p.y) > 2) return true;
    g.items = g.items.filter(s => { let n = s.n; while (n && fits(s.id, 1)) { give(s.id, 1, s.left); n--; } s.n = n; return n; });
    if (!g.items.length) { say('msg', 'Sait tavarasi takaisin!'); say('sound', ['onnistui', 0.3]); } return g.items.length;
  });
}

// ---- Digging, placing, using ----
function digTime(id) { const b = BLOCK[id], t = b.tool && bestTool(b.tool), tier = t ? ITEM[t.id].tier : 0; return b.hard * (tier < b.tier ? 1.7 : 1) / SPEED[tier]; }
function digStep(dt) {
  const p = G.p; p.wait = Math.max(0, p.wait - dt); G.swing = Math.max(0, G.swing - dt);
  if (!input.aim) { G.dig = null; return; }
  const m = mobAt(input.aim); if (m) { G.dig = null; strike(m); return; }
  const h = castRay(G.w, eye(), input.aim, REACH); if (!h) { G.dig = null; return; }
  const i = at(h.x, h.y, h.z), b = BLOCK[h.id];
  if (!G.dig || G.dig.i !== i) G.dig = { i, x: h.x, y: h.y, z: h.z, t: 0, need: free() ? 0.12 : digTime(h.id), beat: 0 };
  if (p.wait || b.hard === Infinity) return;
  const d = G.dig; d.t += dt; d.beat -= dt; if (d.beat <= 0) { d.beat = 0.26; G.swing = 0.24; say('sound', [b.sound, 0.3, 0.8 + (h.x + h.y) % 3 * 0.1, true]); }
  if (d.t >= d.need) { breakBlock(h.x, h.y, h.z); G.dig = null; p.wait = free() ? 0.14 : 0.08; }
}
function breakBlock(x, y, z) {
  const id = blockAt(G.w, x, y, z), b = BLOCK[id], t = b.tool && bestTool(b.tool), tier = t ? ITEM[t.id].tier : 0;
  if (b.hard === Infinity || !id) return;
  setBlock(G.w, x, y, z, B.AIR);
  if (isDoor(id)) { const y2 = id === B.DOOR || id === B.OPEN ? y + 1 : y - 1; if (isDoor(blockAt(G.w, x, y2, z))) setBlock(G.w, x, y2, z, B.AIR); }
  const over = BLOCK[blockAt(G.w, x, y + 1, z)]; if (over.shape === 'cross') breakBlock(x, y + 1, z);   // a plant needs its ground
  puff(x + 0.5, y + 0.5, z + 0.5, id); say('sound', [b.sound, 0.5, 0.65, true]);
  if (free()) return;
  if (b.tool && b.hard > 0.3) wear(t);
  if (tier < b.tier) return say('msg', 'Tähän tarvitaan ' + ['', 'hakku', 'kivihakku', 'rautahakku'][b.tier]);
  if (isTrunk(id)) mark('puu'); if (id === B.STONE || id === B.COBBLE) mark('kivi'); if (id === B.DIAMOND_ORE) mark('tee-timantti');
  if (b.drop) gain(b.drop, 1);
  if (id === B.BIRCH_LEAF && Math.random() < 0.12) gain(I.APPLE, 1);
}
function gain(id, n) { if (give(id, n)) say('got', [id, n]); else say('msg', 'Reppu on täynnä'); }
function placeBlock(h, id) {
  let { x, y, z } = h; if (!BLOCK[h.id].soft) { x += h.n[0]; y += h.n[1]; z += h.n[2]; }
  const b = BLOCK[id], can = (Y, tall) => inside(x, Y, z) && Y < WY - 1 && BLOCK[blockAt(G.w, x, Y, z)].soft && !(b.solid && blocked(x, Y, z, tall));
  if (!can(y, b.tall || 1) || (id === B.DOOR && !can(y + 1, 1))) return false;
  if (b.shape === 'cross' && !BLOCK[blockAt(G.w, x, y - 1, z)].opaque) return false;
  setBlock(G.w, x, y, z, id); if (id === B.DOOR) setBlock(G.w, x, y + 1, z, B.DOOR_UP);
  if (id === B.TABLE) mark('pöytä');
  say('sound', [b.sound, 0.45, 1.1, true]); G.swing = 0.24; return true;
}
// Somebody stands in the cell.
function blocked(x, y, z, tall) { return [...(G.party ? living().map(a => a.p) : [G.p]), ...G.mobs].some(o => o.x + o.hw > x && o.x - o.hw < x + 1 && o.z + o.hw > z && o.z - o.hw < z + 1 && o.y + o.h > y && o.y < y + tall - 0.001); }
// A tap: hit a creature, use a thing, eat, or place the chosen block.
function tapAt(d) {
  if (G.dead) return;
  const m = mobAt(d); if (m) return strike(m);
  const h = castRay(G.w, eye(), d, REACH), s = held();
  if (h && BLOCK[h.id].use) return useBlock(h);
  if (s && ITEM[s.id].food) return eat();
  if (!s || !ITEM[s.id].block) { if (h) say('msg', 'Pidä sormea pohjassa, niin kaivat'); return; }
  if (h && placeBlock(h, s.id) && !free()) { if (!--s.n) G.bag[G.sel] = null; say('bag'); }
}
function eat() {
  const s = held(), p = G.p; if (!s || !ITEM[s.id].food || G.dead) return;
  if (p.food >= FOOD) return say('msg', 'Et ole nälkäinen');
  p.food = Math.min(FOOD, p.food + ITEM[s.id].food); if (!--s.n) G.bag[G.sel] = null; say('bag'); say('sound', ['rouske', 0.4]);
}
function useBlock(h) {
  if (h.id === B.TABLE || h.id === B.OVEN) return say('craft');
  if (h.id === B.BED) return sleep(h);
  const low = h.id === B.DOOR || h.id === B.OPEN ? h.y : h.y - 1, open = h.id === B.OPEN || h.id === B.OPEN_UP;
  if (open && (blocked(h.x, low, h.z, 1) || blocked(h.x, low + 1, h.z, 1))) return;   // somebody stands in the doorway
  setBlock(G.w, h.x, low, h.z, open ? B.DOOR : B.OPEN); setBlock(G.w, h.x, low + 1, h.z, open ? B.DOOR_UP : B.OPEN_UP); say('sound', ['narina', 0.25, 1.3]);
}
function sleep(h) {
  G.bed = [h.x, h.y, h.z];
  if (G.party && free() && night()) return restTogether();
  if (free()) { G.time = night() ? 0.02 : 0.72; return say('msg', night() ? 'Yö tuli' : 'Huomenta!'); }
  if (!night()) return say('msg', 'Yöllä voit nukkua tässä. Tästä myös heräät, jos käy huonosti.');
  if (G.mobs.some(m => m.bad && dist2(m.x - G.p.x, m.z - G.p.z) < 8 && Math.abs(m.y - G.p.y) < 4)) return say('msg', 'Et voi nukkua: mörkö on liian lähellä!');
  if (G.party) return restTogether();
  G.time = 0.02; G.day++; G.p.hp = Math.min(HP, G.p.hp + 8); G.p.food = Math.max(2, G.p.food - 3); G.mobs = G.mobs.filter(m => !m.bad); G.shots = []; mark('uni'); say('morning');
}

// ---- Creatures ----
const MOBS = {
  possu: { hp: 8, hw: 0.4, h: 0.9, speed: 1.1, drop: () => [[I.MEAT, 2]] }, lammas: { hp: 8, hw: 0.4, h: 1.1, speed: 1, drop: () => [[B.WOOL, 1 + (Math.random() < 0.6)], [I.MEAT, 1]] },
  morko: { hp: 12, hw: 0.35, h: 1.8, speed: 2.7, bad: true, drop: () => Math.random() < 0.5 ? [[I.COAL, 1]] : [] },
  peikko: { hp: 9, hw: 0.35, h: 1.3, speed: 2.1, bad: true, throws: true, drop: () => [[B.COBBLE, 2]] },   // throws stones
};
function addMob(kind, x, y, z) {
  const k = MOBS[kind], m = { serial: G.w.serial = (G.w.serial || 0)+1, kind, x, y, z, vx: 0, vy: 0, vz: 0, hw: k.hw, h: k.h, hp: k.hp, bad: !!k.bad, yaw: Math.random() * 6.28, think: 0, go: 0, hit: 0, act: 1, walk: 0, scared: 0, turn: 0 };
  G.mobs.push(m); return m;
}
// Animals on grass around the player; the first ones near enough to find.
function herd(n) {
  for (let tries = n * 12; n > 0 && tries > 0; tries--) {
    const a = Math.random() * 6.283, d = 9 + Math.random() * 26, x = Math.floor(G.p.x + Math.sin(a) * d), z = Math.floor(G.p.z + Math.cos(a) * d); if (!inside(x, 1, z)) continue;
    const y = G.w.tops[x + z * WX]; let top = y; while (top > 1 && BLOCK[blockAt(G.w, x, top, z)].soft) top--;
    if (blockAt(G.w, x, top, z) !== B.GRASS || bumps(G.w, x + 0.5, top + 1, z + 0.5, 0.4, 1.1)) continue;
    addMob(n % 2 ? 'possu' : 'lammas', x + 0.5, top + 1, z + 0.5); n--;
  }
}
// Something bad appears in the dark, out of reach: at night anywhere, by day in dark caves.
function lurk() {
  const p = G.p, most = Math.min(6, 2 + Math.ceil(G.day / 2)); if (G.mobs.filter(m => m.bad).length >= most) return;
  const a = Math.random() * 6.283, d = 14 + Math.random() * 16, x = Math.floor(p.x + Math.sin(a) * d), z = Math.floor(p.z + Math.cos(a) * d), y0 = Math.floor(p.y - 8 + Math.random() * 16);
  for (let y = y0; y > y0 - 8; y--) {
    if (!inside(x, y, z) || y < 2 || !BLOCK[blockAt(G.w, x, y - 1, z)].opaque || bumps(G.w, x + 0.5, y, z + 0.5, 0.35, 1.8) || blockAt(G.w, x, y, z) === B.WATER) continue;
    if (bright(x, y, z) > 4) return;
    if (G.party && living().some(a => dist2(x+.5-a.p.x,z+.5-a.p.z) < 12)) return;
    return addMob(G.day > 1 && Math.random() < 0.35 ? 'peikko' : 'morko', x + 0.5, y, z + 0.5);
  }
}
function mobAt(d, o = eye(), mobs = G.mobs) {
  const h = castRay(G.w, o, d, REACH, true); let best = null, near = h ? h.t + 0.3 : 4.2;
  for (const m of mobs) {
    let a = 0, b = Math.min(near, 4.2); const g = 0.22;   // a finger is wider than a leg
    for (const [p, v, lo, hi] of [[o.x, d.x, m.x - m.hw - g, m.x + m.hw + g], [o.y, d.y, m.y - g, m.y + m.h + g], [o.z, d.z, m.z - m.hw - g, m.z + m.hw + g]]) {
      if (Math.abs(v) < 1e-9) { if (p < lo || p > hi) b = -1; continue; }
      const t1 = (lo - p) / v, t2 = (hi - p) / v; a = Math.max(a, Math.min(t1, t2)); b = Math.min(b, Math.max(t1, t2));
    }
    if (a <= b) { near = a; best = m; }
  }
  return best;
}
function strike(m) {
  const p = G.p; if (p.wait) return; p.wait = 0.38; G.swing = 0.24;
  const s = bestTool('miekka'), l = dist2(m.x - p.x, m.z - p.z) || 1; m.hp -= HURT[s ? ITEM[s.id].tier : 0]; wear(s);
  m.hit = 0.25; m.scared = 4; m.vx = (m.x - p.x) / l * 6; m.vz = (m.z - p.z) / l * 6; m.vy = 4; m.act = Math.max(m.act, 0.5); say('sound', ['osuma', 0.45]);
  if (m.hp > 0) return;
  G.mobs.splice(G.mobs.indexOf(m), 1); puff(m.x, m.y + m.h / 2, m.z, B.WOOL); say('sound', ['pop', 0.4]);
  for (const [id, n] of MOBS[m.kind].drop()) gain(id, n);
}
function sees(m) { const p = G.p, o = { x: m.x, y: m.y + m.h * 0.85, z: m.z }, d = { x: p.x - o.x, y: p.y + 1.3 - o.y, z: p.z - o.z }, l = Math.sqrt(d.x * d.x + d.y * d.y + d.z * d.z) || 1; d.x /= l; d.y /= l; d.z /= l; return !castRay(G.w, o, d, l, true); }
function mobStep(m, dt) {
  const k = MOBS[m.kind], p = G.p, dx = p.x - m.x, dz = p.z - m.z, far = dist2(dx, dz), swim = wet(m, 0.4);
  m.hit = Math.max(0, m.hit - dt); m.think -= dt; m.act -= dt; m.scared = Math.max(0, m.scared - dt); m.turn = Math.max(0, m.turn - dt);
  let speed = 0;
  if (m.bad) {
    if (far < 20 && Math.abs(p.y - m.y) < 12 && !G.dead) {
      if (!m.seen && far < 14) { m.seen = true; say('sound', ['karhu', 0.12, m.kind === 'morko' ? 0.8 : 1.4]); }
      if (!m.turn) m.yaw = Math.atan2(dx, dz);
      const close = far < 1.5 && Math.abs(p.y - m.y) < 1.7; speed = k.speed * (k.throws && far < 8 && sees(m) ? 0 : close ? 0 : 1);
      // The blow comes a moment after the arms go up, so stepping back saves you.
      if (m.wind > 0) { m.wind -= dt; speed *= 0.3; if (m.wind <= 0) { m.act = k.throws ? 2.6 : 1.1; if (k.throws) throwStone(m); else if (far < 1.9 && Math.abs(p.y - m.y) < 1.9 && sees(m)) hurt(3, 'Mörkö sai sinut kiinni'); } }
      else if (m.act <= 0 && (k.throws ? far < 11 : close) && sees(m)) m.wind = 0.4;
    } else { m.wind = 0; if (m.think <= 0) { m.think = 2 + Math.random() * 3; m.yaw += Math.random() * 3 - 1.5; m.go = Math.random() < 0.6; } speed = m.go ? 0.8 : 0; }
    // Daylight ends it.
    if (lightAt(m.x, m.y + 1, m.z).sky * daylight() > 10) { m.burn = (m.burn || 0) + dt; if (m.burn > 2.5) { m.hp = 0; puff(m.x, m.y + 1, m.z, B.COAL_ORE); } }
  } else if (m.scared) { if (!m.turn) m.yaw = Math.atan2(-dx, -dz); speed = 3.4; }
  else { if (m.think <= 0) { m.think = 2 + Math.random() * 4; m.go = Math.random() < 0.5; m.yaw += Math.random() * 4 - 2; } speed = m.go ? k.speed : 0; }
  // An animal stays off water and high edges.
  if (speed && !m.bad && !swim) { const x = Math.floor(m.x + Math.sin(m.yaw) * 0.9), z = Math.floor(m.z + Math.cos(m.yaw) * 0.9), y = Math.floor(m.y); if (!stands(G.w, x, y, z) && !stands(G.w, x, y - 1, z) && !stands(G.w, x, y - 2, z)) { m.yaw += 1.8; m.turn = 0.7; speed = 0; } }
  const g = Math.min(1, dt * (m.hit ? 2 : 8)); m.vx += (Math.sin(m.yaw) * speed - m.vx) * g; m.vz += (Math.cos(m.yaw) * speed - m.vz) * g;
  m.vy = swim ? Math.min(2, m.vy + 14 * dt) : Math.max(-30, m.vy - 26 * dt);
  const x0 = m.x, z0 = m.z, hit = moveBody(G.w, m, m.vx * dt, m.vy * dt, m.vz * dt);
  if (hit.down) m.vy = 0;
  if (hit.side && speed) { if ((hit.down || swim) && climbable(m, m.vx, m.vz)) m.vy = 8.4; else if (hit.down && !m.turn && dist2(m.x - x0, m.z - z0) < speed * dt * 0.4) { m.yaw += (Math.random() < 0.5 ? 1 : -1) * (1.2 + Math.random()); m.turn = 0.8; } }
  m.walk += dist2(m.x - x0, m.z - z0);
}
function throwStone(m) {
  const p = G.p, o = { x: m.x, y: m.y + 1.2, z: m.z }, dx = p.x - o.x, dz = p.z - o.z, l = dist2(dx, dz) || 1, t = l / 11, off = () => (Math.random() - 0.5) * 1.1;
  G.shots.push({ serial: G.w.serial = (G.w.serial || 0)+1, ...o, vx: (dx + off()) / t, vy: (p.y + 1 - o.y) / t + 6 * t, vz: (dz + off()) / t, life: 3 }); say('sound', ['suhahdus', 0.25]);
}
function shotStep(s, dt) {
  // Small steps, so a stone never passes through a wall or a player; the wall comes first.
  for (let i = 0; i < 4; i++) {
    const h = dt / 4; s.vy -= 12 * h; s.x += s.vx * h; s.y += s.vy * h; s.z += s.vz * h;
    if (bumps(G.w, s.x, s.y, s.z, 0.05, 0.1)) { puff(s.x, s.y, s.z, B.COBBLE, 4); s.life = 0; return; }
    for (const victim of G.party ? living() : [G]) {
      const p = victim.p;
      if (!victim.dead && Math.abs(s.x - p.x) < 0.45 && Math.abs(s.z - p.z) < 0.45 && s.y > p.y && s.y < p.y + 1.8) { s.life = 0; if (G.party) asPlayer(victim, () => hurt(2, 'Peikon kivi osui')); else hurt(2, 'Peikon kivi osui'); return; }
    }
  }
  s.life -= dt;
}
// Crumbs that fly from a broken block: pictures only.
function puff(x, y, z, id, n = 9) { for (let i = 0; i < n && G.bits.length < 80; i++) G.bits.push({ x: x + Math.random() * 0.6 - 0.3, y: y + Math.random() * 0.6 - 0.3, z: z + Math.random() * 0.6 - 0.3, vx: Math.random() * 3 - 1.5, vy: 1 + Math.random() * 3, vz: Math.random() * 3 - 1.5, id, life: 0.5 + Math.random() * 0.4 }); }

// ---- One step of the game ----
function step(dt) {
  if (G.dead && !G.party) return;
  const was = night(); G.time += dt / DAY; if (G.time >= 1) { G.time -= 1; G.day++; }
  if (!was && night() && !free()) {
    if (G.party) for (const a of living()) a.on('night');
    else say('night');
  }
  if (G.party) moveParty(dt);
  else {
    G.p.hurt = Math.max(0, G.p.hurt - dt);
    movePlayer(dt); if (G.dead) return;
    digStep(dt);
  }
  G.flowIn -= dt; if (G.flowIn <= 0) { G.flowIn = 0.2; if (G.w.flow.length) flowStep(G.w); }
  for (const b of G.bits) { b.life -= dt; b.vy -= 14 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; } G.bits = G.bits.filter(b => b.life > 0);
  if (free()) return;
  if (G.party) return creaturesTogether(dt);
  for (const m of [...G.mobs]) { mobStep(m, dt); if (G.dead) return; }
  for (const s of G.shots) { shotStep(s, dt); if (G.dead) return; } G.shots = G.shots.filter(s => s.life > 0);
  G.mobs = G.mobs.filter(m => m.hp > 0 && dist2(m.x - G.p.x, m.z - G.p.z) < (m.bad ? 44 : 64));
  G.spawnIn -= dt; if (G.spawnIn <= 0) { G.spawnIn = 1.6; lurk(); }
  G.herdIn -= dt; if (G.herdIn <= 0) { G.herdIn = 12; if (!night() && G.mobs.filter(m => !m.bad).length < 8) herd(2); }
  pickGraves();
}

// ---- Saving: one world for each mode, under its own key ----
const KEY = 'ai-pelit:palikkamaa:';
let privateWriter;
function saved(mode) { try { const t = localStorage.getItem(KEY + mode); if (t === null) return null; const s = JSON.parse(t); if (s.gen !== GEN || !Number.isInteger(s.seed) || !s.p) throw 0; return s; } catch (e) { return { broken: true }; } }
// False when the phone has no room left (the old save is still there then).
function saveGame(key = G.mode, graves = G.graves, writer = privateWriter) {
  const p = G.p, r = v => Math.round(v * 100) / 100;
  try {
    return writer.write(KEY + key, JSON.stringify({ v: 1, ...(G.party ? {mode:G.mode,flow:G.w.flow} : {}), gen: GEN, seed: G.w.seed, edits: packEdits(G.w), p: { x: r(p.x), y: Math.ceil(p.y * 1000) / 1000, z: r(p.z), yaw: r(p.yaw), pitch: r(p.pitch), hp: p.hp, food: p.food, air: r(p.air) },
      bag: G.bag, sel: G.sel, time: G.time, day: G.day, bed: G.bed, graves, done: G.done, dead: G.dead, fly: !!G.fly }));
  } catch (e) { return false; }
}
// Throws when the save makes no sense; the save itself is not touched.
function loadGame(mode, key = mode) {
  const s = saved(key); if (!s || s.broken) throw new Error('save');
  newGame(mode, s.seed); unpackEdits(G.w, s.edits);
  if (![s.p.x, s.p.y, s.p.z, s.p.hp, s.time].every(Number.isFinite) || !Array.isArray(s.bag)) throw new Error('save');
  Object.assign(G.p, s.p); G.bag = Array.from({ length: SLOTS }, (_, i) => s.bag[i] && ITEM[s.bag[i].id] ? s.bag[i] : null);
  Object.assign(G, { sel: s.sel || 0, time: s.time, day: s.day || 1, bed: s.bed || null, graves: s.graves || [], done: s.done || {}, fly: !!s.fly });
  if (!free()) { G.mobs = []; herd(10); }
  if (s.dead) wakeUp();
  while (G.p.y < WY && bumps(G.w, G.p.x, G.p.y, G.p.z, G.p.hw, G.p.h)) G.p.y += 0.25;
  return G;
}
