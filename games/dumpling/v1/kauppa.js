// The shop: the rules of whining (no drawing in them, so a test can play a thousand trips), then the picture.
'use strict';
const TUNE = {
  stops: 8, stopTime: 6.4, tillTime: 7, walk: 1, maxNo: 3, maxPacks: 6, goldHelp: 6,
  // How fast Mum's nerves go while you whine, by what she is doing.
  drain: { lukee: 0.36, puhelin: 0.1, tuttu: 0.06, hermo: 2.4 },
  rest: 0.1, helpNerve: 0.3, wrongNerve: 0.18,
  cost: n => 4.5 + n * 2.6,           // what pack number n takes
  worth: s => Math.pow(s, 1.6),       // what a whine of s seconds is worth: one long beats many short
  warn: lvl => Math.max(0.35, 0.65 - lvl * 0.05),
};
const TAVARAT = ['maito', 'leipa', 'banaani', 'juusto', 'mehu', 'munat', 'omena', 'paperi', 'kala', 'muro'];
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = list => list[Math.floor(Math.random() * list.length)];

function newTrip(lvl = 0) {
  const t = { lvl, time: 0, stop: -1, stopT: 0, mood: 'lukee', moodT: 0, next: null, warnT: 0, nerve: 1, yes: 0, packs: 0, no: 0,
    hold: 0, holding: false, stun: 0, helped: 0, items: [], want: null, got: false, over: false, events: [] };
  nextStop(t);
  return t;
}
const atTill = t => t.stop === TUNE.stops;
function nextStop(t) {
  t.stop++; t.stopT = 0; t.got = false;
  if (t.stop > TUNE.stops) { endTrip(t); return; }
  const list = [...TAVARAT].sort(() => Math.random() - 0.5);
  t.want = atTill(t) ? null : list.find(i => i !== t.want);
  t.items = atTill(t) ? [] : [t.want, ...list.filter(i => i !== t.want).slice(0, 3)].sort(() => Math.random() - 0.5);
  t.events.push('stop');
}
function endTrip(t) { if (t.over) return; letGoWhine(t); t.over = true; t.events.push('end'); }
function setMood(t, m) { t.mood = m; t.next = null; t.moodT = { lukee: rnd(1.3, 2.4), puhelin: rnd(1.9, 3.3), tuttu: rnd(2.6, 4), hermo: rnd(1.4, 2.3) }[m]; t.events.push(m); }
function nextMood(t) {
  if (t.mood !== 'lukee') return 'lukee';
  const cross = Math.min(0.5, 0.3 + t.lvl * 0.04), q = Math.random();
  return q < cross ? 'hermo' : t.lvl > 0 && q > 0.8 ? 'tuttu' : 'puhelin';
}
function startWhine(t) { if (t.over || t.stun > 0 || t.holding) return false; t.holding = true; t.hold = 0; return true; }
function letGoWhine(t) {
  if (!t.holding) return 0;
  t.holding = false;
  const w = TUNE.worth(t.hold) * (atTill(t) ? 1.5 : 1); t.hold = 0;
  let add = w;
  while (add > 0 && t.packs < TUNE.maxPacks) {
    const left = (1 - t.yes) * TUNE.cost(t.packs);
    if (add < left) { t.yes += add / TUNE.cost(t.packs); break; }
    add -= left; t.yes = 0; t.packs++; t.events.push('pack');
  }
  return w;
}
function fetchItem(t, name) {
  if (t.over || t.got || !t.want || t.stopT < TUNE.walk || !t.items.includes(name)) return false;
  if (name !== t.want) { t.nerve = Math.max(0.05, t.nerve - TUNE.wrongNerve); t.events.push('wrong'); return false; }
  t.got = true; t.helped++; t.nerve = Math.min(1, t.nerve + TUNE.helpNerve); t.events.push('help');
  return true;
}
function stepTrip(t, dt) {
  if (t.over) return;
  t.time += dt; t.stopT += dt; t.stun = Math.max(0, t.stun - dt);
  if (t.next) { t.warnT -= dt; if (t.warnT <= 0) setMood(t, t.next); }
  else { t.moodT -= dt; if (t.moodT <= 0) { t.next = nextMood(t); t.warnT = t.next === 'hermo' ? TUNE.warn(t.lvl) : 0.2; if (t.next === 'hermo') t.events.push('warn'); } }
  if (t.holding) {
    t.hold += dt; t.nerve -= TUNE.drain[t.mood] * (atTill(t) ? 1.4 : 1) * dt;
    if (t.nerve <= 0) {   // the whole whine is lost
      t.holding = false; t.hold = 0; t.nerve = 0.5; t.no++; t.stun = 1.3; t.events.push('no');
      if (t.no >= TUNE.maxNo) { endTrip(t); return; }
    }
  } else if (t.mood !== 'hermo') t.nerve = Math.min(1, t.nerve + TUNE.rest * dt);
  if (t.stopT >= (atTill(t) ? TUNE.tillTime : TUNE.stopTime)) nextStop(t);
}
// What the trolley holds: 0 a plain pack, 1 a golden one (for a helpful child).
const tripPacks = t => Array.from({ length: t.packs }, (_, i) => i === t.packs - 1 && t.helped >= TUNE.goldHelp ? 1 : 0);

// ---- The picture ----
function shopLayout(W, H) {
  if (W > H) { const s = Math.min(0.92, H / 400); return { s, floor: H - 24, mum: W * 0.6, kid: W * 0.42, shelf: { x: 12, y: 54, w: Math.min(W * 0.34, 260), cols: 2 }, need: [W * 0.45, 92], wide: true }; }
  const s = Math.min(1.15, H / 740, W / 330); return { s, floor: H - 128 * Math.min(1, H / 700), mum: W * 0.54, kid: W * 0.17, shelf: { x: 12, y: 72, w: W - 24, cols: 4 }, need: [W * 0.27, 0], wide: false };
}
function shelfCells(W, H) {
  const { shelf: q } = shopLayout(W, H), w = q.w / q.cols, h = q.cols === 4 ? Math.min(92, H * 0.13) : Math.min(92, (H - q.y - 90) / 2);
  return [0, 1, 2, 3].map(i => ({ x: q.x + (i % q.cols) * w, y: q.y + Math.floor(i / q.cols) * (h + 10), w, h }));
}
const box = (g, c, x, y, w, h, r = 4) => { g.fillStyle = c; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };
const dot = (g, c, x, y, rx, ry = rx, turn = 0) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, rx, ry, turn, 0, 7); g.fill(); };
const bar = (g, c, w, ...p) => { g.strokeStyle = c; g.lineWidth = w; g.lineCap = g.lineJoin = 'round'; g.beginPath(); p.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke(); };
const arc = (g, c, w, x, y, r, a, b) => { g.strokeStyle = c; g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); g.arc(x, y, r, a, b); g.stroke(); };
// Groceries, about 60 high, standing on 0,0.
const TAVARA = {
  maito(g) { box(g, '#fff', -17, -46, 34, 46, 3); g.fillStyle = '#dfe9f5'; g.beginPath(); g.moveTo(-17, -46); g.lineTo(-9, -60); g.lineTo(9, -60); g.lineTo(17, -46); g.fill(); box(g, '#3f8fe0', -17, -30, 34, 16, 0); },
  leipa(g) { box(g, '#b8732f', -28, -32, 56, 32, 14); box(g, '#d99a50', -25, -32, 50, 22, 11); for (const x of [-12, 2, 16]) bar(g, '#fbe2b5', 4, [x - 5, -27], [x, -16]); },
  banaani(g) { for (const r of [0, 0.35]) { g.save(); g.rotate(r); arc(g, '#e0ab1e', 15, 0, -44, 30, 0.5, 2.5); arc(g, '#ffdd4a', 11, 0, -44, 30, 0.5, 2.5); g.restore(); } dot(g, '#6b4a1a', 27, -30, 5); },
  juusto(g) { g.fillStyle = '#ffc93c'; g.beginPath(); g.moveTo(-28, 0); g.lineTo(28, 0); g.lineTo(28, -20); g.lineTo(-28, -38); g.fill(); for (const [x, y, r] of [[-14, -14, 6], [6, -9, 4], [16, -15, 4]]) dot(g, '#d99a14', x, y, r); },
  mehu(g) { box(g, '#ff8a2b', -15, -54, 30, 54, 5); dot(g, '#ffe0a0', 0, -24, 10); dot(g, '#ff8a2b', 0, -24, 6); bar(g, '#fff', 4, [6, -54], [10, -66]); },
  munat(g) { for (const x of [-18, 0, 18]) dot(g, '#fff3e0', x, -24, 10, 13); box(g, '#9aa6b8', -30, -20, 60, 20, 5); },
  omena(g) { dot(g, '#dc3b3b', -8, -20, 17, 20); dot(g, '#dc3b3b', 8, -20, 17, 20); dot(g, '#ff8a80', -13, -28, 5, 7); bar(g, '#6b4a1a', 4, [0, -36], [4, -50]); dot(g, '#5cae4a', 14, -46, 10, 5, -0.4); },
  paperi(g) { box(g, '#f4f6fa', -25, -44, 50, 44, 8); dot(g, '#dfe4ee', 0, -44, 25, 9); dot(g, '#a9825a', 0, -44, 9, 4); for (const y of [-28, -14]) bar(g, '#cfd8e8', 2, [-22, y], [22, y]); },
  kala(g) { dot(g, '#6fa8c9', -4, -20, 27, 14); g.fillStyle = '#6fa8c9'; g.beginPath(); g.moveTo(18, -20); g.lineTo(34, -36); g.lineTo(34, -4); g.fill(); dot(g, '#fff', -18, -24, 5); dot(g, '#223', -18, -24, 2.5); arc(g, '#4b7f9e', 3, -12, -20, 10, -1, 1); },
  muro(g) { box(g, '#7c55c7', -21, -58, 42, 58, 3); dot(g, '#fff', 0, -22, 15, 10); dot(g, '#f0b04a', -4, -25, 5); dot(g, '#f0b04a', 5, -22, 5); box(g, '#ffe066', -16, -52, 32, 12, 3); },
};
function thing(g, name, x, y, s) { g.save(); g.translate(x, y); g.scale(s, s); TAVARA[name](g); g.restore(); }
function bubble(g, x, y, w, h, tx, ty, fill = '#fff') {
  g.fillStyle = fill; g.beginPath(); g.roundRect(x - w / 2, y - h / 2, w, h, Math.min(18, h / 2)); g.fill();
  const bx = Math.max(x - w / 2 + 20, Math.min(x + w / 2 - 20, tx)), down = ty > y ? 1 : -1;
  g.beginPath(); g.moveTo(bx - 9, y + down * (h / 2 - 1)); g.lineTo(tx, ty); g.lineTo(bx + 9, y + down * (h / 2 - 1)); g.fill();
}
const SKIN = '#f8cfa8', HAIR = '#6b3f26';
function drawMum(g, t, T, walking) {
  const cross = t.mood === 'hermo' || t.stun > 0, warn = t.next === 'hermo', phone = t.mood === 'puhelin' && t.stun <= 0, chat = t.mood === 'tuttu' && t.stun <= 0;
  const step = walking ? Math.sin(T * 11) : 0, shake = cross ? Math.sin(T * 40) * 1.5 : 0, bob = Math.abs(step) * 4;
  bar(g, '#39507a', 27, [-15, -130], [-17 + step * 16, -8]); bar(g, '#466192', 27, [15, -130], [17 - step * 16, -8]);
  box(g, '#8a3b32', -37 + step * 16, -14, 34, 14, 6); box(g, '#8a3b32', 3 - step * 16, -14, 34, 14, 6);
  g.translate(shake, -bob);
  // The arm behind holds the trolley, or the phone at her ear (drawn last), where the whine's bubble never hides it.
  if (!phone) { bar(g, '#c98f1b', 21, [24, -206], [54, -160], [88, -150]); dot(g, SKIN, 90, -150, 11); }
  g.fillStyle = '#e6ab2e'; g.beginPath(); g.moveTo(-38, -214); g.quadraticCurveTo(0, -236, 38, -214); g.lineTo(46, -108); g.quadraticCurveTo(0, -96, -46, -108); g.fill();
  bar(g, '#b87f12', 3, [0, -220], [0, -102]); for (const y of [-190, -160, -130]) dot(g, '#8a5d08', 7, y, 3.5);
  box(g, SKIN, -10, -236, 20, 24, 8); bar(g, '#d9534f', 13, [-17, -222], [0, -214], [17, -222]);
  // Head
  g.save(); g.translate(0, -268); g.rotate(phone ? -0.12 : cross ? -0.06 : chat ? 0.06 : 0);
  dot(g, HAIR, 4, -46, 21, 18); dot(g, HAIR, 0, -7, 43, 42);
  const red = Math.max(cross ? 0.75 : 0, 1 - t.nerve);
  dot(g, SKIN, 0, 3, 36, 38); dot(g, `rgba(230,60,50,${red * 0.5})`, 0, 3, 36, 38);
  g.fillStyle = HAIR; g.beginPath(); g.moveTo(-37, 0); g.quadraticCurveTo(-32, -42, 4, -38); g.quadraticCurveTo(36, -38, 37, 0); g.quadraticCurveTo(22, -24, -6, -22); g.quadraticCurveTo(-28, -20, -37, 0); g.fill();
  const look = cross || warn ? [-5, 2] : phone ? [-3, 5] : chat ? [5, 0] : [0, -5];
  for (const s of [-1, 1]) {
    dot(g, '#fff', s * 14, 2, 9.5, phone ? 5 : 9); dot(g, '#2d1d16', s * 14 + look[0], 2 + look[1] * (phone ? 0.4 : 1), 4.5);
    arc(g, '#c0392b', 3, s * 14, 2, 12.5, 0, 7);
    bar(g, '#4a2a18', 4.5, [s * 24, cross ? -19 : -14], [s * 6, cross ? -8 : warn ? -20 : -15]);
  }
  bar(g, '#c0392b', 3, [-2, 1], [2, 1]);
  if (cross) dot(g, '#7a1f1f', 0, 25, 10, t.stun > 0.3 ? 9 : 3); else if (chat) dot(g, '#a03a3a', 0, 23, 8, 2 + 4 * Math.abs(Math.sin(T * 9))); else if (warn) bar(g, '#8a3a34', 4, [-7, 24], [7, 24]); else arc(g, '#a8453e', 4, 0, 15, 9, 0.5, 2.6);
  if (cross) for (const s of [-1, 1]) { const q = (T * 1.6 + (s > 0 ? 0.5 : 0)) % 1; dot(g, `rgba(255,255,255,${0.8 * (1 - q)})`, s * (46 + q * 18), -18 - q * 22, 6 + q * 9); }
  g.restore();
  // The near arm: the phone, a hand on the hip, or a package being read.
  if (phone) { bar(g, '#d99c22', 21, [-30, -202], [-46, -160], [-36, -134]); dot(g, SKIN, -36, -130, 11); bar(g, '#d99c22', 21, [32, -202], [66, -206], [50, -250]); box(g, '#1d2433', 32, -296, 17, 46, 5); dot(g, SKIN, 46, -262, 12); for (const q of [0, 1]) arc(g, '#4b9be0', 4, 50, -286, 14 + q * 11 + Math.sin(T * 8) * 2, -0.9, 0.5); }
  else if (cross) { bar(g, '#d99c22', 21, [-30, -202], [-62, -168], [-38, -136]); dot(g, SKIN, -38, -136, 11); }
  else if (chat) { const q = Math.sin(T * 6) * 8; bar(g, '#d99c22', 21, [-30, -202], [-46, -160], [-18, -176 + q]); dot(g, SKIN, -16, -177 + q, 11); }
  else { bar(g, '#d99c22', 21, [-30, -202], [-46, -164], [-20, -168]); box(g, '#ffffff', -32, -196, 28, 32, 3); for (const y of [-188, -181, -174]) bar(g, '#8fa0b8', 2, [-27, y], [-9, y]); dot(g, SKIN, -18, -166, 11); }
}
function drawKid(g, t, T, walking) {
  const h = t.holding ? Math.min(1, 0.35 + t.hold / 3) : 0, step = walking ? Math.sin(T * 14) : 0, sad = t.stun > 0;
  const jump = h ? Math.abs(Math.sin(T * 9)) * 7 * h : 0;
  bar(g, '#34465f', 17, [-9, -52], [-10 + step * 11, -6]); bar(g, '#3f5573', 17, [9, -52], [10 - step * 11, -6]);
  box(g, '#e5484d', -24 + step * 11, -11, 24, 11, 5); box(g, '#e5484d', 0 - step * 11, -11, 24, 11, 5);
  g.translate(0, -jump);
  if (h) { bar(g, '#159488', 14, [18, -88], [44, -104 - h * 14], [66, -120 - h * 16]); dot(g, SKIN, 68, -122 - h * 16, 8); }   // tugs at Mum's coat
  else { bar(g, '#159488', 14, [20, -88], [30, -58]); dot(g, SKIN, 31, -54, 8); }
  box(g, '#1fb3a3', -25, -102, 50, 58, 17); dot(g, '#fff', 0, -72, 11); dot(g, '#ffd7a6', 0, -71, 7, 5);
  if (h) { bar(g, '#1fb3a3', 14, [-18, -88], [-34, -112], [-26, -138]); dot(g, SKIN, -25, -140, 8); } else { bar(g, '#1fb3a3', 14, [-20, -88], [-30, -58]); dot(g, SKIN, -31, -54, 8); }
  g.save(); g.translate(0, -132); g.rotate(h ? -0.14 + Math.sin(T * 13) * 0.05 * h : sad ? 0.1 : 0.03);
  dot(g, '#e0a04a', 0, -7, 36, 35); dot(g, SKIN, 0, 2, 33, 32); dot(g, SKIN, -33, 4, 6, 8);
  g.fillStyle = '#e0a04a'; g.beginPath(); g.moveTo(-33, -4); g.quadraticCurveTo(-24, -38, 4, -35); g.quadraticCurveTo(32, -36, 33, -4); g.quadraticCurveTo(20, -18, 8, -15); g.quadraticCurveTo(-12, -24, -33, -4); g.fill();
  bar(g, '#e0a04a', 6, [0, -38], [-5, -49]); bar(g, '#e0a04a', 6, [4, -38], [9, -50]);
  for (const s of [-1, 1]) {
    if (sad) { bar(g, '#3b2418', 4, [s * 19, 4], [s * 7, 1]); dot(g, '#7ecbff', s * 17, 13, 4, 6); }
    else { dot(g, '#fff', s * 12, 1, 9 + h * 3, 10 + h * 4); dot(g, '#3b2418', s * 12 + 2, 0, 6 + h * 2, 7 + h * 3); dot(g, '#fff', s * 12, -4, 2.5 + h * 1.5); if (h) dot(g, '#8fd6ffcc', s * 13, 11 + h * 3, 6, 3); }
    dot(g, '#ff8a8066', s * 24, 13, 6, 4);
  }
  if (h) { dot(g, '#8f2f35', 2, 20, 8 + h * 5, 4 + h * 8); dot(g, '#ff8f9a', 2, 23 + h * 4, 5 + h * 3, 2 + h * 3); } else if (sad) arc(g, '#8f2f35', 4, 2, 25, 7, 3.6, 5.8); else arc(g, '#8f2f35', 4, 2, 13, 8, 0.5, 2.6);
  g.restore();
}
function drawTrolley(g, t) {
  const inside = [...Array(t.packs).keys()];
  for (const i of inside) drawKori(g, 22 + (i % 3) * 32, -114 - Math.floor(i / 3) * 26, 0.15, 0, 0, 1);
  for (let i = 0; i < t.helped; i++) thing(g, TAVARAT[i], 10 + (i % 4) * 24, -88, 0.5);
  bar(g, '#7d8aa0', 5, [-20, -152], [-4, -146], [8, -66], [92, -66], [104, -124], [-1, -124]);
  for (let i = 1; i < 5; i++) bar(g, '#9aa6b8', 2.5, [1 + i * 20, -124], [7 + i * 17, -66]);
  bar(g, '#9aa6b8', 2.5, [3, -95], [98, -95]); bar(g, '#7d8aa0', 5, [12, -66], [16, -24], [88, -24]); for (const x of [20, 84]) { dot(g, '#39465a', x, -11, 11); dot(g, '#c3ccda', x, -11, 4); }
}
const scroll = t => (t.stop + Math.min(1, t.stopT / TUNE.walk)) * 1;
function drawShop(g, W, H, t, T, say) {
  const L = shopLayout(W, H), walking = t.stopT < TUNE.walk && !t.over, till = atTill(t) || t.over, off = scroll(t) * 420;
  g.fillStyle = '#fdf0da'; g.fillRect(0, 0, W, L.floor - 34 * L.s);
  const tile = 70; g.fillStyle = '#d9c7ae'; g.fillRect(0, L.floor - 34 * L.s, W, H);
  g.fillStyle = '#cdb99d'; for (let x = -(off % (tile * 2)); x < W + tile; x += tile * 2) { g.beginPath(); g.moveTo(x, L.floor - 34 * L.s); g.lineTo(x + tile, L.floor - 34 * L.s); g.lineTo(x + tile - 50, H); g.lineTo(x - 50, H); g.fill(); }
  // Far shelves slide past; only their colours matter.
  const y0 = L.wide ? 54 : shelfCells(W, H)[0].y + shelfCells(W, H)[0].h + 26, rows = 3, rh = (L.floor - 34 * L.s - y0) / rows;
  for (let r = 0; r < rows; r++) {
    for (let i = Math.floor(off * 0.6 / 44) - 1, x; (x = i * 44 - off * 0.6) < W; i++) { const q = ((i * 7 + r * 5) % 11 + 11) % 11; box(g, ['#f0c9b0', '#cfe3d4', '#e9dcb0', '#c9d9ea', '#ead0de', '#dfe5c3'][q % 6], x + 4, y0 + (r + 1) * rh - 10 - rh * (0.42 + (q % 4) * 0.09), 36, rh * (0.42 + (q % 4) * 0.09), 5); }
    box(g, '#d8bd94', 0, y0 + (r + 1) * rh - 10, W, 8, 0);
  }
  // The shelf within reach
  const cells = shelfCells(W, H), slide = walking ? (1 - t.stopT / TUNE.walk) ** 2 * W : 0;
  if (!till) {
    const a = cells[0], b = cells[3];
    g.save(); g.translate(slide, 0);
    box(g, '#a5713c', a.x - 6, a.y - 8, b.x + b.w - a.x + 12, b.y + b.h - a.y + 22, 10); box(g, '#f8e3bd', a.x, a.y - 2, b.x + b.w - a.x, b.y + b.h - a.y + 4, 6);
    cells.forEach((c, i) => {
      box(g, '#c48c4f', c.x, c.y + c.h - 4, c.w, 8, 0);
      if (!t.lvl && !t.helped && t.items[i] === t.want) { g.strokeStyle = `rgba(255,92,138,${0.5 + 0.5 * Math.sin(T * 6)})`; g.lineWidth = 5; g.beginPath(); g.roundRect(c.x + 3, c.y + 1, c.w - 6, c.h - 6, 12); g.stroke(); }   // the very first one is shown
      if (!(t.got && t.items[i] === t.want)) thing(g, t.items[i], c.x + c.w / 2, c.y + c.h - 5, Math.min(c.w / 76, c.h / 76));
    });
    g.restore();
  } else {
    const c = cells[0], w = L.wide ? cells[1].x + cells[1].w - c.x : W - 24;   // the till, with a pile of steamers beside it
    box(g, '#e5484d', c.x, c.y, w, 34, 8); g.fillStyle = '#fff'; g.font = '900 20px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('KASSA', c.x + w / 2, c.y + 18);
    for (let i = 0; i < 5; i++) drawKori(g, c.x + w * (0.14 + i * 0.18), c.y + 82, w / 1300, 0, 0, 0);
  }
  const put = (x, draw, ...a) => { g.save(); g.translate(x, L.floor); g.scale(L.s, L.s); dot(g, '#00000022', 0, 0, 46, 9); draw(g, ...a); g.restore(); };
  if (t.mood === 'tuttu') put(Math.min(W - 24, L.mum + 190 * L.s), drawFriend, T);
  put(L.mum + 88 * L.s, drawTrolley, t);
  put(L.mum, drawMum, t, T, walking);
  put(L.kid, drawKid, t, T, walking);
  const head = L.floor - 268 * L.s;
  // What Mum needs
  if (!till && !walking && !t.got) { const x = L.mum - 92 * L.s, y = head - 34 * L.s; bubble(g, x, y, 76 * L.s, 72 * L.s, L.mum - 36 * L.s, head - 12 * L.s); thing(g, t.want, x, y + 27 * L.s, 0.86 * L.s); }
  if (t.next === 'hermo' && t.stun <= 0) { g.fillStyle = '#e5322d'; g.font = `900 ${52 * L.s}px system-ui,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('!', L.mum + 56 * L.s, head - 26 * L.s); }
  if (say) { g.font = `800 ${17 * Math.min(1, L.s * 1.1)}px system-ui,sans-serif`; const w = g.measureText(say).width + 26, x = Math.max(w / 2 + 8, Math.min(W - w / 2 - (L.wide ? 250 : 8), L.mum)), y = Math.max(24, head - 92 * L.s); bubble(g, x, y, w, 36, L.mum, head - 62 * L.s, t.stun > 0 ? '#ffd9d4' : '#fff'); g.fillStyle = '#3b2418'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(say, x, y + 1); }
  if (t.holding) {
    const text = whineText(t.hold), px = (19 + Math.min(13, t.hold * 4)) * Math.max(0.85, L.s); g.font = `900 ${px}px system-ui,sans-serif`;
    const full = g.measureText(text).width, room = (L.wide ? W * 0.44 : W - 20), k = Math.min(1, (room - 28) / full), w = full * k + 28, y = L.floor - 205 * L.s;
    const x = Math.max(w / 2 + 8, L.kid + (L.wide ? 0 : 30)); bubble(g, x + Math.sin(T * 30) * t.hold * 0.6, y, w, px + 18, L.kid + 12, L.floor - 166 * L.s, t.nerve < 0.3 ? '#ffc9c2' : '#fff6c9');
    g.fillStyle = '#c0265a'; g.font = `900 ${px * k}px system-ui,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, x + Math.sin(T * 30) * t.hold * 0.6, y + 1);
  }
}
const whineText = s => 'Äiti' + 'i'.repeat(Math.floor(s * 5)) + (s > 1.4 ? ' dumpling' : '') + (s > 1.4 ? 'i'.repeat(Math.floor((s - 1.4) * 4)) : '') + (s > 3 ? ' jooko' + 'o'.repeat(Math.floor((s - 3) * 4)) : '') + '!';
function drawFriend(g, T) {
  bar(g, '#5a4a6b', 26, [-13, -128], [-14, -8]); bar(g, '#6a587d', 26, [13, -128], [14, -8]);
  box(g, '#5f9ed1', -40, -222, 80, 118, 26); box(g, SKIN, -9, -236, 18, 22, 7);
  g.save(); g.translate(0, -262); dot(g, '#d8d2c8', 0, -6, 41, 40); dot(g, SKIN, -3, 4, 34, 35); dot(g, '#d8d2c8', 4, -26, 34, 15);
  for (const s of [-1, 1]) arc(g, '#2d1d16', 4, s * 13 - 5, 2, 6, 3.4, 6); dot(g, '#a03a3a', -4, 20, 8, 2 + 4 * Math.abs(Math.cos(T * 9))); g.restore();
  bar(g, '#4f8cbd', 20, [-32, -200], [-52, -170], [-46, -196 + Math.cos(T * 6) * 8]);
}
