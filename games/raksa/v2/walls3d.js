'use strict';
// Raksa v1 (#691): what the cottage and the house have and the shed does not: the footing, the
// frost boards, the floor's layers, warm walls in layers, windows, the attic's wool, and how cold,
// mould, ice and a crack look. A wall's layers are measured from the studs' outer face, outwards
// plus, inwards minus. Which walls are drawn depends on the mode (warmMode).
const WALLS = ['front', 'back', 'left', 'right'];
const WOOL = () => mat('wool', '#ecc95a'), BREAK = () => mat('break', '#8d9a86'), PLASTIC = () => mat('plastic', '#4aa3d8', { transparent: true, opacity: 0.42, side: T3.DoubleSide });
const GLASS = () => mat('glass', '#8fc1de', { transparent: true, opacity: 0.55 }), INNER = () => mat('inner', '#efe7d8'), FROSTB = () => mat('frostb', '#9fd0ea');
const floorColor = def => def.own === TALO ? '#d9c7ad' : '#dcb57c';
const WFLOOR = def => mat('floor-' + def.title, floorColor(def));

// 'closed' is the whole house; 'open' the bare work in hand; 'inside' leaves the front wall out;
// 'attic' looks at the attic from above; 'peel' shows the outer boards' layers side by side.
function warmMode(b, job, open, peel) {
  const def = BUILDINGS[b.id]; if (!def.warm) return '';
  const kind = job ? job.kind : '', last = def.stages[b.at - 1];
  if (kind === 'villa' || kind === 'teippi') return 'inside';
  if (kind === 'puhallus') return 'attic';
  if (peel && (last === 'seina' || last === 'hoyry' || last === 'lattia')) return 'inside';
  if (peel && last === 'ylapohja') return 'attic';
  if (peel && last === 'ulkovuori') return 'peel';
  return open === 'front' ? 'inside' : open ? 'open' : 'closed';
}
// A box on a wall: u0..u1 along it, y0..y1 up, o0..o1 outwards from the studs' face.
function wallBox(g, def, wall, u0, u1, y0, y1, o0, o1, m) {
  if (u1 - u0 < 0.005 || y1 - y0 < 0.005) return null;
  const u = (u0 + u1) / 2, y = (y0 + y1) / 2, o = (o0 + o1) / 2, s = wall === 'front' || wall === 'right' ? 1 : -1;
  return wall === 'front' || wall === 'back' ? box(g, u1 - u0, y1 - y0, o1 - o0, m, u, y, s * (def.d / 2 + o)) : box(g, o1 - o0, y1 - y0, u1 - u0, m, s * (def.w / 2 + o), y, u);
}
// The door and the two windows, all on the front: { u0, u1, y0, y1, door }.
function openings(def, wall) {
  if (wall !== 'front') return [];
  const c = def.w / 4 + 0.3, win = s => ({ u0: s * c - 0.5, u1: s * c + 0.5, y0: FLOOR + 0.9, y1: FLOOR + 1.85 });
  return [win(-1), { u0: -doorW / 2, u1: doorW / 2, y0: FLOOR, y1: FLOOR + 1.8, door: true }, win(1)];
}
// A sheet over a wall, cut round its openings.
function wallSheet(g, def, wall, y0, y1, o0, o1, m, reach = 0, u0, u1) {
  const half = (wall === 'front' || wall === 'back' ? def.w : def.d) / 2 + reach; let u = u0 == null ? -half : u0; const end = u1 == null ? half : u1;
  for (const h of openings(def, wall)) {
    if (h.u1 <= u || h.u0 >= end) continue;
    const a = Math.max(u, h.u0), z = Math.min(end, h.u1);
    wallBox(g, def, wall, u, a, y0, y1, o0, o1, m); wallBox(g, def, wall, a, z, y0, Math.max(y0, h.y0), o0, o1, m); wallBox(g, def, wall, a, z, h.y1, y1, o0, o1, m); u = z;
  }
  wallBox(g, def, wall, u, end, y0, y1, o0, o1, m);
}
// Horizontal boards up a wall, and up the gable on the sides.
function boardWall(g, def, wall, o0, m, u0, u1) {
  const top = wallTop(def), long = wall === 'front' || wall === 'back', half = (long ? def.w : def.d) / 2 + o0, hole = openings(def, wall);
  for (let i = 0; ; i++) {
    const a = FLOOR - 0.1 + i * BOARD, z = a + BOARD - 0.01, mid = (a + z) / 2; let h = half;
    if (z > top) { if (long) { if (a < top) wallBox(g, def, wall, u0 == null ? -half : u0, u1 == null ? half : u1, a, top, o0, o0 + 0.022, m); return; } h = half * (1 - (mid - top) / def.rise); if (h < 0.08) return; }
    let u = u0 == null ? -h : u0; const end = u1 == null ? h : u1;
    for (const q of hole) { if (mid < q.y0 || mid > q.y1 || q.u1 <= u || q.u0 >= end) continue; wallBox(g, def, wall, u, q.u0, a, z, o0, o0 + 0.022, m); u = q.u1; }
    wallBox(g, def, wall, u, end, a, z, o0, o0 + 0.022, m);
  }
}
const wallDepth = b => Math.max(0.1, b.stages.seina ? picked(b, 'seina', 'villa').size : 0);
const cladOut = b => b.stages.ulkovuori && b.stages.ulkovuori.pick.rako ? 0.056 : 0.026;
const CLAD = b => mat('clad' + b.stages.ulkovuori.pick.vari, picked(b, 'ulkovuori', 'vari').color);

function drawWarm(H, b, job, mode) {
  const def = BUILDINGS[b.id], hw = def.w / 2, hd = def.d / 2, top = wallTop(def), doing = job ? job.kind : '', done = id => b.stages[id] && b.stages[id].q != null;
  const floor = done('lattia') || doing === 'kerrokset', frame = done('runko') || doing === 'naulaus', whole = b.at >= def.stages.length && mode !== 'peel';
  const shown = WALLS.filter(w => w !== 'front' || mode !== 'inside'), peelFloor = mode === 'inside' && def.stages[b.at - 1] === 'lattia' && !frame;
  if (floor || frame) for (const w of shown) wallSheetBeam(H, def, w);
  if (done('lattia')) floorLayers(H, b, peelFloor);
  else if (doing === 'kerrokset') floorBed(H, b);
  if (!frame) return;
  // The frame: studs as deep as the wool needs, cut where a window comes.
  const deep = wallDepth(b), step = picked(b, 'runko', 'tolpat').size;
  for (const w of shown) {
    const half = (w === 'front' || w === 'back' ? def.w : def.d) / 2, holes = openings(def, w);
    wallBox(H, def, w, -half, half, top - 0.07, top, -0.1, 0, WOOD());
    const at = w === 'front' ? studSpots(def, step).filter(s => s[1] > hd - 0.1).map(s => s[0]) : spacedSpots(half * 2 - 0.1, step);
    for (const u of at) {
      const h = holes.find(q => !q.door && u > q.u0 && u < q.u1), put = (a, z) => wallBox(H, def, w, u - 0.025, u + 0.025, a, z, -deep, 0, WOOD());
      if (h) { put(FLOOR, h.y0); put(h.y1, top - 0.07); } else put(FLOOR, top - 0.07);
    }
    for (const h of holes) { wallBox(H, def, w, h.u0 - 0.05, h.u1 + 0.05, h.y1, h.y1 + 0.09, -0.1, 0, WOOD()); if (!h.door) wallBox(H, def, w, h.u0 - 0.05, h.u1 + 0.05, h.y0 - 0.06, h.y0, -0.1, 0, WOOD()); }
  }
  const brace = picked(b, 'runko', 'tuki').name, ply = mat('ply', '#e6c893');
  if (brace === 'Vinolaudat') {
    for (const s of [-1, 1]) {
      beam(H, [s * (hw + 0.006), FLOOR, -hd + 0.1], [s * (hw + 0.006), top, hd - 0.1], 0.012, 0.1, WOOD2());
      beam(H, [s * hw, FLOOR, -hd - 0.006], [s * hw * 0.1, top, -hd - 0.006], 0.1, 0.012, WOOD2());
    }
  } else if (brace === 'Levytys') for (const w of shown) wallSheet(H, def, w, FLOOR - 0.14, top, 0, 0.012, ply);
  const insul = done('seina'), clad = done('ulkovuori'), w0 = b.stages.seina;
  if (w0 && picked(b, 'seina', 'tuuli').v === 1 && !(job && job.out)) for (const w of shown) wallSheet(H, def, w, FLOOR - 0.14, top, 0.012, 0.024, BREAK(), 0.012);
  if (insul) for (const w of shown) wallSheet(H, def, w, FLOOR, top - 0.07, -picked(b, 'seina', 'villa').size + 0.004, -0.001, WOOL());
  if (done('hoyry') || doing === 'teippi') {
    const kind = picked(b, 'hoyry', 'puoli').kind, o = kind === 'sisa' ? [-deep - 0.014, -deep - 0.004] : [0.002, 0.011];
    if (kind !== 'ei') for (const w of shown) wallSheet(H, def, w, FLOOR, top, ...o, kind === 'sisa' ? PLASTIC() : mat('plasticOut', '#4aa3d8'));
  }
  if (whole) for (const w of shown) wallSheet(H, def, w, FLOOR, top, -deep - 0.032, -deep - 0.016, INNER());
  if (whole || done('ylapohja')) box(H, def.w - 0.1, 0.02, def.d - 0.1, INNER(), 0, top - 0.011, 0);
  if (done('ylapohja')) {
    // It thins under the eaves, where the roof comes down.
    const t = picked(b, 'ylapohja', 'villa').size, cut = mode === 'attic' ? 0.62 : 1, w = (def.w - 0.12) * cut, z = hd - 0.06, zt = hd * (1 - t / def.rise) - 0.06, s = new T3.Shape();
    s.moveTo(-z, 0); s.lineTo(z, 0); s.lineTo(zt, t); s.lineTo(-zt, t);
    const m = add(H, new T3.ExtrudeGeometry(s, { depth: w, bevelEnabled: false }), WOOL(), -(def.w - 0.12) / 2, top + 0.005, 0); m.rotation.y = Math.PI / 2;
  }
  if (clad) outerBoards(H, b, def, mode, shown, step);
  if (insul || doing === 'villa' || clad) windowsAndDoor(H, def, shown, clad ? cladOut(b) + 0.022 : 0.024);
  if (done('katto') && clad && whole) {           // the chimney, behind the ridge
    const x = hw * 0.4, y = top + def.rise;
    box(H, 0.42, 1.1, 0.42, mat('brick', '#a65a45'), x, y + 0.15, -0.34); box(H, 0.5, 0.07, 0.5, mat('ridge', '#4a575e', { side: T3.DoubleSide }), x, y + 0.72, -0.34);
  }
  if (clad && mode === 'closed') { box(W3.base, 1.3, 0.14, 0.7, WOOD2(), 0, 0.28, hd + 0.5); box(W3.base, 1.0, 0.14, 0.35, WOOD2(), 0, 0.09, hd + 1.0); }
}
function wallSheetBeam(H, def, w) { const half = (w === 'front' || w === 'back' ? def.w : def.d) / 2; wallBox(H, def, w, -half, half, FLOOR - 0.14, FLOOR, -0.1, 0, WOOD2()); }
// Battens and boards. Peeled, the front's layers end one after the other from the right.
function outerBoards(H, b, def, mode, shown, step) {
  const top = wallTop(def), o = cladOut(b), gap = b.stages.ulkovuori.pick.rako > 0, red = CLAD(b), hw = def.w / 2;
  for (const w of shown) {
    const front = w === 'front' && mode === 'peel', half = (w === 'front' || w === 'back' ? def.w : def.d) / 2, holes = openings(def, w);
    if (gap) for (const u of spacedSpots(half * 2 - 0.06, step)) {
      if (front && u > -0.6) continue;
      const h = holes.find(q => u > q.u0 - 0.02 && u < q.u1 + 0.02), put = (a, z) => wallBox(H, def, w, u - 0.025, u + 0.025, a, z, 0.024, 0.055, WOOD());
      if (h) { put(FLOOR - 0.1, h.y0); put(h.y1, top); } else put(FLOOR - 0.1, top);
    }
    if (front) boardWall(H, def, w, o, red, -hw - o, -hw + 0.55); else boardWall(H, def, w, o, red);
  }
  for (const i of [-1, 1]) for (const j of [-1, 1]) {
    if (j > 0 && mode === 'inside') continue;
    box(H, 0.1, def.h + 0.1, 0.1, WHITE(), i * (hw + o - 0.015), FLOOR - 0.1 + (def.h + 0.1) / 2, j * (def.d / 2 + o - 0.015));
  }
}
function windowsAndDoor(H, def, shown, o) {
  for (const w of shown) for (const h of openings(def, w)) {
    const t = 0.08, u = (h.u0 + h.u1) / 2, y = (h.y0 + h.y1) / 2;
    if (h.door) { wallBox(H, def, w, h.u0, h.u1, h.y0, h.y1, 0, 0.04, mat('door', '#3f5f4a')); for (const k of [0.25, 0.65]) wallBox(H, def, w, h.u0 + 0.14, h.u1 - 0.14, h.y0 + 1.8 * k - 0.18, h.y0 + 1.8 * k + 0.28, 0.04, 0.052, mat('door2', '#35513f')); wallBox(H, def, w, h.u1 - 0.16, h.u1 - 0.1, y - 0.02, y + 0.02, 0.04, 0.1, STEEL()); }
    else { wallBox(H, def, w, h.u0, h.u1, h.y0, h.y1, -0.03, -0.015, GLASS()); wallBox(H, def, w, u - 0.02, u + 0.02, h.y0, h.y1, -0.03, 0.02, WHITE()); wallBox(H, def, w, h.u0, h.u1, y - 0.02, y + 0.02, -0.03, 0.02, WHITE()); }
    for (const [a, z, c, e] of [[h.u0 - t, h.u0, h.y0 - (h.door ? 0 : t), h.y1 + t], [h.u1, h.u1 + t, h.y0 - (h.door ? 0 : t), h.y1 + t], [h.u0, h.u1, h.y1, h.y1 + t], ...(h.door ? [] : [[h.u0, h.u1, h.y0 - t, h.y0]])]) wallBox(H, def, w, a, z, c, e, -0.05, o + 0.02, WHITE());
  }
}

// --- The floor -----------------------------------------------------------------------------------
// Each layer's bottom and top, the lowest first.
function floorLevels(b) {
  const def = BUILDINGS[b.id], t = picked(b, 'lattia', 'eriste').size, h = def.own === TALO ? [t, 0.02, 0.1, 0.02] : [0.018, t, 0.01, 0.03];
  let y = FLOOR; const out = [];
  for (let i = 3; i >= 0; i--) { out.unshift([y - h[i], y]); y -= h[i]; }
  return out;
}
// What is under the layers: gravel up to the slab, or the joists the wool lies between.
function floorBed(g, b, cut = 0) {
  const def = BUILDINGS[b.id], lv = floorLevels(b), w = def.w - 0.2, d = def.d - 0.1;
  if (def.own === TALO) { if (lv[0][0] > 0.01) box(g, w, lv[0][0] - 0.004, d, mat('gravel', '#a9a8a2'), 0, lv[0][0] / 2 - 0.002, 0); return; }
  for (const x of spacedSpots(def.w - 0.1, 0.6)) box(g, 0.05, lv[1][1] - lv[1][0] - 0.002, d - 0.06, WOOD(), x, (lv[1][0] + lv[1][1]) / 2, -0.03);
}
const LAYERMAT = (def, i) => i === 3 ? WFLOOR(def) : mat('layer' + def.title + i, stageDef(def, 'lattia').layers[i].color);
function floorLayers(g, b, stepped) {
  const def = BUILDINGS[b.id], lv = floorLevels(b), W = def.w - 0.2, d = def.d - 0.1; floorBed(g, b);
  lv.forEach(([y0, y1], i) => {
    const w = stepped ? W * (1 - i * 0.22) : W, x = -(W - w) / 2, m = LAYERMAT(def, i);
    if (def.own === TALO && i === 1) { for (let u = -W / 2 + 0.1; u < w - W / 2; u += 0.2) box(g, 0.016, 0.016, d, m, u, y0 + 0.01, 0); for (let z = -d / 2 + 0.1; z < d / 2; z += 0.2) box(g, w, 0.016, 0.016, m, x, y0 + 0.014, z); return; }
    const z = stepped ? -0.02 * i : 0; box(g, w, y1 - y0 - 0.001, d, m, x, (y0 + y1) / 2, z);
  });
}

// --- Under the ground ----------------------------------------------------------------------------
function drawFooting(b, pouring, peel) {
  const def = BUILDINGS[b.id], B = W3.base, f = footingOf(def, b.stages.perustus.pick), hw = def.w / 2, hd = def.d / 2, c = 0.125, y = -f.deep + FOOT / 2, block = mat('block', '#a3a39c');
  const only = peel && b.at === def.stages.indexOf('perustus') + 1, slab = peel && b.at === def.stages.indexOf('lattia') + 1, z1 = hd - c, x1 = hw - c, long = only ? hw * 0.95 : slab ? hw * 0.8 : def.w;   // the choice shows the sawn ends
  const bars = (x0, x9, z0, z9) => { for (let k = 0; k < f.bars; k++) {
    const side = (k % 2 ? 1 : -1) * Math.min(0.13, f.wide * 0.3), up = y + (f.bars > 2 ? (k < 2 ? -0.08 : 0.08) : -0.05), r = only ? 0.034 : 0.018;
    if (z0 === z9) { const m = add(B, new T3.CylinderGeometry(r, r, x9 - x0, 8), mat('rebar', '#b4532a'), (x0 + x9) / 2, up, z0 + side); m.rotation.z = Math.PI / 2; } else { const m = add(B, new T3.CylinderGeometry(r, r, z9 - z0, 8), mat('rebar', '#b4532a'), x0 + side, up, (z0 + z9) / 2); m.rotation.x = Math.PI / 2; }
  } };
  box(B, def.w, FOOT, f.wide, CONCRETE(), 0, y, -z1); for (const s of [-1, 1]) box(B, f.wide, FOOT, def.d - 0.25, CONCRETE(), s * x1, y, 0);
  if (!pouring) {
    box(B, long, FOOT, f.wide, CONCRETE(), -(def.w - long) / 2, y, z1);
    const h = SILL + f.deep - FOOT, at = SILL - h / 2;
    box(B, def.w, h, 0.25, block, 0, at, -z1); for (const s of [-1, 1]) box(B, 0.25, h, def.d - 0.25, block, s * x1, at, 0); box(B, long, h, 0.25, block, -(def.w - long) / 2, at, z1);
    if (only) { bars(-hw, -hw + long + 0.5, z1, z1); bars(x1, x1, 0, z1 + 0.5); }
  } else if (f.bars) bars(-1.3, 1.3, z1, z1);
}
// The frost boards lie buried round the house; just chosen, they lie on top to be seen.
function drawFrostBoards(b, show) {
  const def = BUILDINGS[b.id], t = picked(b, 'routa', 'paksuus').size, w = picked(b, 'routa', 'leveys').size, y = show ? t / 2 + 0.004 : -0.06 - t / 2, x = def.w / 2 + 0.14, z = def.d / 2 + 0.14, m = FROSTB();
  const strip = (n, len, fn) => { for (let i = 0; i < n; i++) fn(-len / 2 + len * (i + 0.5) / n, len / n - 0.015); };
  for (const s of [-1, 1]) { strip(5, 2 * (x + w), (u, l) => box(W3.base, l, t, w, m, u, y, s * (z + w / 2))); strip(3, 2 * z, (u, l) => box(W3.base, w, t, l, m, s * (x + w / 2), y, u)); }
}

// --- Labels, and what the year leaves behind ------------------------------------------------------
const LABELS = {};
// A name tag in the picture, `size` metres high, always on top.
function label(g, text, x, y, z, size = 0.13) {
  if (!LABELS[text]) {
    const c = document.createElement('canvas'), q = c.getContext('2d'), font = 'bold 44px system-ui,sans-serif'; q.font = font; c.width = Math.ceil(q.measureText(text).width) + 40; c.height = 68;
    q.font = font; q.fillStyle = 'rgba(32,38,44,.82)'; q.beginPath(); q.roundRect(0, 0, c.width, 68, 20); q.fill(); q.fillStyle = '#fff'; q.textBaseline = 'middle'; q.fillText(text, 20, 36);
    const t = new T3.CanvasTexture(c); t.colorSpace = T3.SRGBColorSpace; LABELS[text] = { t, k: c.width / 68 };
  }
  const { t, k } = LABELS[text], s = new T3.Sprite(new T3.SpriteMaterial({ map: t, depthTest: false, depthWrite: false, fog: false })); s.userData.own = true;
  s.scale.set(size * k, size, 1); s.position.set(x, y, z); s.renderOrder = 20; g.add(s); return s;
}
function drawLive(H, b, mode) {
  const def = BUILDINGS[b.id], hw = def.w / 2, hd = def.d / 2, top = wallTop(def), last = def.stages[b.at - 1], deep = wallDepth(b), rnd = seeded(31), L = new T3.Group(); H.add(L);
  const peeled = G.screen === 'choose';
  if (peeled && last === 'lattia') { const lv = floorLevels(b), W = def.w - 0.2, Z = hd * 0.2; stageDef(def, 'lattia').layers.forEach((l, i) => label(L, l.short, -W / 2 + W * (1 - i * 0.22) - W * 0.11 - (i === 3 ? W * 0.1 : 0), lv[i][1] + 0.12, Z, 0.13 * bigness(def))); label(L, stageDef(def, 'lattia').groups.eriste.title.split(' ')[0] + ' ' + picked(b, 'lattia', 'eriste').name, hw * 0.45, (lv[def.own === TALO ? 0 : 1][0] + lv[def.own === TALO ? 0 : 1][1]) / 2, hd + 0.1, 0.13 * bigness(def)); }
  if (peeled && (last === 'seina' || last === 'hoyry')) {
    const tag = (text, o, y) => { const u = hw + o; box(L, u - hw + 0.75, 0.008, 0.008, mat('lead', '#20262c'), (u + hw - 0.75) / 2, y, hd + 0.03); label(L, text, hw - 0.95, y, hd + 0.04, 0.115); };
    if (picked(b, 'seina', 'tuuli').v === 1) tag('tuulensuoja', 0.018, FLOOR + 1.75); tag('villa ' + picked(b, 'seina', 'villa').name, -picked(b, 'seina', 'villa').size / 2, FLOOR + 1.45);
    const k = last === 'hoyry' ? picked(b, 'hoyry', 'puoli').kind : ''; if (k === 'sisa') tag('muovi', -deep - 0.01, FLOOR + 1.15); if (k === 'ulko') tag('muovi', 0.006, FLOOR + 1.15);
    label(L, 'ulkona', hw + 0.55, FLOOR + 0.5, hd, 0.11); label(L, 'sisällä', hw - 0.95, FLOOR + 0.5, hd, 0.11);
  }
  if (peeled && last === 'ulkovuori') { label(L, 'laudat', -hw + 0.3, FLOOR + 0.35, hd + 0.2, 0.15 * bigness(def)); if (b.stages.ulkovuori.pick.rako) label(L, 'rimat ja rako', -hw * 0.42, FLOOR + 0.35, hd + 0.2, 0.15 * bigness(def)); }
  if (peeled && last === 'ylapohja') label(L, 'villaa ' + picked(b, 'ylapohja', 'villa').name, -hw * 0.45, top + picked(b, 'ylapohja', 'villa').size + 0.15, hd * 0.35, 0.15 * bigness(def));
  if (G.screen === 'choose' || G.screen === 'job') { W3.ice = W3.mould = W3.crack = null; return; }
  W3.ice = new T3.Group(); W3.mould = new T3.Group(); W3.crack = new T3.Group(); L.add(W3.ice, W3.mould, W3.crack);
  for (const s of [-1, 1]) for (let i = 0; i < 26; i++) { const a = roofAt(def, s, (rnd() - 0.5) * (def.w + 0.4), 0.02, 0, []), h = 0.12 + rnd() * 0.3, m = add(W3.ice, new T3.ConeGeometry(0.025 + h * 0.05, h, 7), mat('ice', '#d8f0fb', { emissive: '#7fb4d0', emissiveIntensity: 0.3 }), a[0], a[1] + 0.08 - h / 2, a[2], false); m.rotation.x = Math.PI; }
  for (let i = 0; i < 46; i++) { const a = rnd() * 6.3, r = Math.sqrt(rnd()), k = i % 2 ? -1 : 1, m = add(W3.mould, new T3.CircleGeometry(0.04 + rnd() * 0.1, 9), mat(i % 3 ? 'mould' : 'mould2', i % 3 ? '#4c5a3c' : '#2f3a2c'), k * (hw - deep - 0.65) + Math.cos(a) * r * 0.55, FLOOR + (k > 0 ? 0.5 : def.h - 0.5) + Math.sin(a) * r * 0.42, -hd + deep + 0.034 + i * 0.0004, false); m.material.side = T3.DoubleSide; }
  if (b.stages.perustus && isFooting(def, b.stages.perustus.pick)) {
    const f = footingOf(def, b.stages.perustus.pick); let x = hw * 0.35, y = SILL;
    while (y > -f.deep) { const x1 = x + (rnd() - 0.5) * 0.22, y1 = y - 0.11, z = y1 < -f.deep + FOOT ? hd - 0.125 + f.wide / 2 + 0.006 : hd + 0.006; beam(W3.crack, [x, y, z], [x1, y1, z], 0.05, 0.004, mat('crack', '#1d1c1a')); x = x1; y = y1; }
  }
  poseWarm();
}
function poseWarm() {
  const l = W3.look; if (!W3.ice) return;
  W3.ice.visible = l.ice > 0.02; for (const m of W3.ice.children) m.scale.y = Math.max(0.02, l.ice);
  W3.mould.visible = l.mould > 0.02; W3.mould.children.forEach((m, i) => { m.visible = i / 46 < l.mould * 1.2; });
  W3.crack.visible = l.crack > 0.02; W3.crack.children.forEach((m, i) => { m.visible = i / W3.crack.children.length < l.crack * 1.3; });
}
const warmKey = () => '|' + ['coldFloor', 'coldWall', 'rot'].map(k => Math.round((W3.look[k] || 0) * 12)).join();
function warmTones(mix) {
  const l = W3.look, tint = (name, base, to, k) => { if (W3.mats[name]) W3.mats[name].color.copy(mix(base, to, k)); };
  for (const id of ['mokki', 'talo']) { const def = BUILDINGS[id], k = Math.max(l.damp, l.coldFloor || 0); tint('floor-' + def.title, floorColor(def), l.damp > (l.coldFloor || 0) ? '#5d4630' : '#8fc6ea', k); }
  tint('inner', '#efe7d8', '#8fc6ea', (l.coldWall || 0) * 0.9);
  STAGES.ulkovuori.groups.vari.options.forEach((o, i) => tint('clad' + i, o.color, '#2f2a22', (l.rot || 0) * 0.65));
}
// The camera for the bigger buildings' own views; false leaves it to aimCamera().
function aimCamera2(b, def, kind, J, top, size) {
  const hw = def.w / 2, hd = def.d / 2, big = bigness(def), see = (yaw, pitch, r, x, y, z) => { W3.goal = { yaw, pitch, r, x, y, z }; return true; };
  if (kind === 'antura') return see(0, 0.16, 1.5, 0, -J.foot.deep + FOOT / 2 + 0.2, hd - 0.15);
  if (kind === 'routa') return see(0, 1.05, Math.max(COLS * CELL / 2 + 0.15, (J.deep - J.z0) / 2 + 0.1), 0, 0, (J.z0 + J.deep) / 2);
  if (kind === 'kerrokset') return see(0, 0.95, hw + 0.45, 0, FLOOR, 0.45 * big);
  if (kind === 'villa') return see(0, 0.06, Math.max(J.reach + 0.12, def.h / 2 + 0.1), J.cx, FLOOR + def.h / 2 - 0.05, -hd + J.thick);
  if (kind === 'teippi' && J.out) return see(Math.PI, 0.06, 1.4, J.cx, FLOOR + def.h / 2, -hd);
  if (kind === 'teippi') return see(0, 0.06, 1.4, J.cx, FLOOR + def.h / 2, -hd + 0.2);
  if (kind === 'puhallus') return see(0, 0.95, hw + 0.15, 0, top + 0.2, 0);
  if (kind === 'laudat') return see(0.12, 0.1, (J.x1 - J.x0) / 2 + 0.16, J.cx, FLOOR + 0.4, hd);
  if (!def.warm) return false;
  if (kind === 'valitse-perustus') return isFooting(def, G.pick) ? see(0.5, 0.14, hw * 0.62, hw * 0.42, -0.2, hd) : false;
  if (kind === 'valitse-routa') return see(0.4, 0.26, hw * 0.75, hw * 0.45, 0, hd);
  if (kind === 'valitse-lattia') return see(0.42, 0.24, hw * 0.78, hw * 0.28, 0.3, hd * 0.6);
  if (kind === 'valitse-seina' || kind === 'valitse-hoyry') return see(-0.3, 0.12, 1.15, hw - 0.4, FLOOR + 1.15, hd);
  if (kind === 'valitse-ylapohja') return see(0.35, 0.55, hw + 0.35, 0, top + 0.2, 0);
  if (kind === 'valitse-ulkovuori') return see(-0.55, 0.16, hw * 0.72, -hw * 0.55, FLOOR + def.h * 0.5, hd);
  return false;
}
