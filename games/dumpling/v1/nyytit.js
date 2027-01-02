// The dumplings: what there is to find, how rare each is, and how a soft one is drawn under the fingers.
'use strict';
const RARITY = [
  { name: 'Tavallinen', color: '#7fb98a' }, { name: 'Harvinainen', color: '#4b9be0' },
  { name: 'Superharvinainen', color: '#a866e0' }, { name: 'Salainen', color: '#e8a21c' },
];
// c: light, middle and dark of the dough. shape: kuu (half-moon), pulla (bun), pussi (tied bag).
const NYYTIT = [
  { id: 'perus', name: 'Perusnyytti', r: 0, c: ['#fffdf4', '#f6e7c8', '#cfae7a'], shape: 'kuu' },
  { id: 'mansikka', name: 'Mansikkainen', r: 0, c: ['#ffeaf0', '#ffb3c8', '#d9708f'], shape: 'pulla' },
  { id: 'minttu', name: 'Minttumasu', r: 0, c: ['#effff6', '#a9ebcb', '#58b08a'], shape: 'kuu', face: 'wink' },
  { id: 'taivas', name: 'Taivaanpala', r: 0, c: ['#eff9ff', '#a8d8f8', '#5a9bcb'], shape: 'pussi' },
  { id: 'porkkana', name: 'Porkkanapylly', r: 0, c: ['#fff1e0', '#ffbf80', '#d98436'], shape: 'pussi', face: 'cat' },
  { id: 'banaani', name: 'Banaanivaahto', r: 0, c: ['#fffde0', '#ffe98a', '#d3ab36'], shape: 'pulla', face: 'wink' },
  { id: 'laventeli', name: 'Laventeliina', r: 0, c: ['#f8f2ff', '#d3b8f5', '#9272c4'], shape: 'kuu', face: 'cat' },
  { id: 'harmaa', name: 'Kiukkunyytti', r: 0, c: ['#f4f4f6', '#c3c6d0', '#80859a'], shape: 'pulla', face: 'angry' },
  { id: 'kaakao', name: 'Kaakaovatsa', r: 0, c: ['#f7e3d3', '#c9976f', '#855838'], shape: 'pussi', face: 'sleep' },
  { id: 'uni', name: 'Unikeko', r: 0, c: ['#eef0ff', '#b4bdf0', '#6d78bd'], shape: 'kuu', face: 'sleep' },
  { id: 'kissa', name: 'Mauku', r: 1, c: ['#fff6ec', '#ffd2a3', '#d08c4e'], shape: 'pulla', face: 'cat', extra: 'cat' },
  { id: 'pupu', name: 'Loikkaliina', r: 1, c: ['#ffffff', '#f9dfe8', '#cf9bb0'], shape: 'pulla', extra: 'bunny' },
  { id: 'panda', name: 'Pandanyytti', r: 1, c: ['#ffffff', '#f0f0ee', '#9a9a9a'], shape: 'pulla', extra: 'panda' },
  { id: 'sammakko', name: 'Kurnukka', r: 1, c: ['#efffd8', '#a5dc6a', '#5b9a2e'], shape: 'kuu', extra: 'frog' },
  { id: 'raita', name: 'Raitapaita', r: 1, c: ['#ffffff', '#ffe9ec', '#c96a7c'], shape: 'pulla', pattern: 'stripes' },
  { id: 'meloni', name: 'Vesimeloni', r: 1, c: ['#ffd9dc', '#ff7d8a', '#3f9a53'], shape: 'kuu', pattern: 'melon' },
  { id: 'sydan', name: 'Halipussi', r: 1, c: ['#fff0f6', '#ffc4dc', '#d8699b'], shape: 'pussi', pattern: 'hearts', extra: 'bow' },
  { id: 'sateenkaari', name: 'Sateenkaari', r: 2, c: ['#ffffff', '#ffffff', '#9a8ac0'], shape: 'kuu', pattern: 'rainbow', face: 'star' },
  { id: 'galaksi', name: 'Linnunrata', r: 2, c: ['#8f7be8', '#43308f', '#1a1147'], shape: 'pulla', pattern: 'stars', dark: true },
  { id: 'hehku', name: 'Yöhehku', r: 2, c: ['#fbffd6', '#b9ff8a', '#3fae6a'], shape: 'pussi', pattern: 'glow', face: 'star' },
  { id: 'hely', name: 'Helmiäinen', r: 2, c: ['#ffffff', '#dff3ff', '#a9a0d8'], shape: 'pulla', pattern: 'pearl', face: 'wink' },
  { id: 'kimalle', name: 'Kimallehile', r: 2, c: ['#ffe3f6', '#ff9bdc', '#b84a9a'], shape: 'kuu', pattern: 'glitter', extra: 'bow' },
  { id: 'kulta', name: 'Kultakuningas', r: 3, c: ['#fff8cf', '#ffd044', '#b57a08'], shape: 'pussi', pattern: 'glitter', extra: 'crown' },
  { id: 'aiti', name: 'Äitinyytti', r: 3, c: ['#fff1e2', '#f8cfa8', '#c48a5c'], shape: 'pulla', extra: 'mum', face: 'mum' },
];
const byId = id => NYYTIT.find(n => n.id === id);

// ---- Softness: each finger is a dent that drags the dough with it and pushes the rest aside ----
const soft = { dents: [], squash: 0, vs: 0 };
const REACH = 46;
function dentAt(id, x, y) {
  const d = { id, x, y, tx: 0, ty: 0, dx: 0, dy: 0, vx: 0, vy: 0, f: 0, vf: 0, held: true };
  soft.dents.push(d);
  if (soft.dents.length > 6) soft.dents.shift();
  return d;
}
function dragDent(d, x, y) {   // the dough gives less and less the further it is pulled
  const ox = x - d.x, oy = y - d.y, k = 105 / (105 + Math.hypot(ox, oy));
  d.tx = ox * k; d.ty = oy * k;
}
function softStep(dt) {
  for (const d of soft.dents) {
    const k = d.held ? 420 : 130, c = d.held ? 34 : 7.5;
    d.vx += ((d.held ? d.tx : 0) - d.dx) * k * dt - d.vx * c * dt; d.dx += d.vx * dt;
    d.vy += ((d.held ? d.ty : 0) - d.dy) * k * dt - d.vy * c * dt; d.dy += d.vy * dt;
    d.vf += ((d.held ? 1 : 0) - d.f) * k * dt - d.vf * c * dt; d.f += d.vf * dt;
  }
  soft.dents = soft.dents.filter(d => d.held || Math.abs(d.f) + Math.abs(d.vf) * 0.1 + Math.hypot(d.dx, d.dy) * 0.05 > 0.02);
  soft.vs += -soft.squash * 190 * dt - soft.vs * 7 * dt; soft.squash += soft.vs * dt;
  if (Math.abs(soft.squash) + Math.abs(soft.vs) * 0.1 < 0.002) soft.squash = soft.vs = 0;
}
const softMoves = () => soft.dents.length > 0 || soft.squash !== 0;
const calm = { dents: [], squash: 0 };
let S0 = calm;   // the softness the picture being drawn uses
function warp(x, y) {
  let ox = x, oy = y;
  for (const d of S0.dents) {
    const rx = x - d.x, ry = y - d.y, len = Math.hypot(rx, ry) || 0.01, g = Math.exp(-len * len / 5000);
    const push = 17 * d.f * (len / REACH) * Math.exp(1 - len / REACH) / len;
    ox += d.dx * (0.12 + 0.88 * g) + rx * push;
    oy += d.dy * (0.12 + 0.88 * g) + ry * push;
  }
  return [ox * (1 + S0.squash * 0.5), 70 + (oy - 70) * (1 - S0.squash)];
}

// ---- Drawing, in the dumpling's own units: the middle is 0,0 and it is about 220 wide ----
function trace(g, pts, close = true) {
  g.beginPath();
  pts.forEach(([x, y], i) => { const p = warp(x, y); i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]); });
  if (close) g.closePath();
}
const ring = (x, y, rx, ry, n = 20, turn = 0) => Array.from({ length: n }, (_, i) => {
  const a = i / n * Math.PI * 2, px = Math.cos(a) * rx, py = Math.sin(a) * ry;
  return [x + px * Math.cos(turn) - py * Math.sin(turn), y + px * Math.sin(turn) + py * Math.cos(turn)];
});
function blob(g, color, x, y, rx, ry, turn) { trace(g, ring(x, y, rx, ry, 20, turn)); g.fillStyle = color; g.fill(); }
function line(g, pts, color, w) { trace(g, pts, false); g.strokeStyle = color; g.lineWidth = w; g.lineCap = g.lineJoin = 'round'; g.stroke(); }
function curve(x0, y0, cx, cy, x1, y1) {
  return Array.from({ length: 11 }, (_, i) => { const t = i / 10, u = 1 - t; return [u * u * x0 + 2 * u * t * cx + t * t * x1, u * u * y0 + 2 * u * t * cy + t * t * y1]; });
}
function outline(shape) {
  return Array.from({ length: 84 }, (_, i) => {
    const a = i / 84 * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), up = -s;
    if (shape === 'kuu') return [c * 116, s > 0 ? 66 * Math.pow(s, 0.8) : s * (80 + 6 * Math.abs(Math.sin(a * 7)))];
    if (shape === 'pulla') return [c * 102, s > 0 ? 68 * Math.pow(s, 0.75) : s * 82];
    return [c * (100 - (up > 0 ? 62 * up * up * up : 0)), s > 0 ? 68 * Math.pow(s, 0.75) : s * 84];
  });
}
const OUTLINE = { kuu: outline('kuu'), pulla: outline('pulla'), pussi: outline('pussi') };
const star = (x, y, r) => Array.from({ length: 10 }, (_, i) => { const a = i * Math.PI / 5 - Math.PI / 2, q = i % 2 ? r * 0.45 : r; return [x + Math.cos(a) * q, y + Math.sin(a) * q]; });
const heart = (x, y, r) => Array.from({ length: 22 }, (_, i) => { const a = i / 22 * Math.PI * 2; return [x + r * Math.sin(a) ** 3, y - r * (0.81 * Math.cos(a) - 0.31 * Math.cos(2 * a) - 0.12 * Math.cos(3 * a))]; });
// The same scattered spots every time, so that a pattern belongs to the dough and moves with it.
const SPOTS = Array.from({ length: 90 }, (_, i) => { const a = i * 2.39996, q = Math.sqrt((i + 0.5) / 90); return [Math.cos(a) * q * 112, Math.sin(a) * q * 78 - 4, (i * 7919) % 100 / 100]; });

const PATTERNS = {
  stripes(g) { for (let x = -100; x <= 100; x += 40) { trace(g, [...curve(x - 9, -95, x * 1.25 - 9, 0, x - 9, 80), ...curve(x + 9, 80, x * 1.25 + 9, 0, x + 9, -95)]); g.fillStyle = '#ff8fa3'; g.fill(); } },
  melon(g) {
    line(g, curve(-122, 20, 0, 122, 122, 20), '#4fae62', 30); line(g, curve(-116, 8, 0, 100, 116, 8), '#f3ffe2', 7);
    for (const [x, y] of [[-70, -14], [-44, -44], [-8, -58], [32, -50], [66, -22], [-82, 14], [84, 12]]) blob(g, '#3b2226', x, y, 4, 6.5, x / 90);
  },
  hearts(g) { for (const [x, y] of SPOTS.filter((_, i) => i % 5 === 2)) { trace(g, heart(x, y, 8)); g.fillStyle = '#ff6fa5'; g.fill(); } },
  rainbow(g) { ['#ff8b8b', '#ffbd75', '#fff08a', '#9be8a2', '#8fd0ff', '#c2a2ff'].forEach((c, i) => { trace(g, [...curve(-130, -62 + i * 24, 0, -98 + i * 24, 130, -62 + i * 24), ...curve(130, -36 + i * 24, 0, -72 + i * 24, -130, -36 + i * 24)]); g.fillStyle = c; g.fill(); }); },
  stars(g, t) {
    blob(g, '#ff7bd555', -30, -10, 84, 24, -0.5); blob(g, '#6fd8ff44', 34, 18, 74, 20, -0.5);
    SPOTS.forEach(([x, y, q], i) => { if (i % 2) blob(g, '#ffffff', x, y, 0.8 + q * 1.8, 0.8 + q * 1.8); });
    for (const [x, y] of [[-66, -30], [58, -44], [74, 22]]) { trace(g, star(x, y, 9 + Math.sin(t * 2 + x))); g.fillStyle = '#fff3a8'; g.fill(); }
  },
  glow(g) { SPOTS.forEach(([x, y, q], i) => { if (i % 4 === 0) blob(g, '#f6ffc4cc', x, y, 4 + q * 5, 4 + q * 5); }); },
  pearl(g, t) {
    ['#ffb8e655', '#b8fff055', '#c4b8ff66', '#fff3b855'].forEach((c, i) => blob(g, c, Math.cos(t * 0.3 + i * 1.6) * 62, Math.sin(t * 0.3 + i * 1.6) * 42 - 6, 62, 30, i));
  },
  glitter(g, t) { SPOTS.forEach(([x, y, q], i) => { const s = 1.6 + 2.6 * Math.abs(Math.sin(q * 20 + t * 1.6)); trace(g, [[x, y - s * 1.5], [x + s, y], [x, y + s * 1.5], [x - s, y]]); g.fillStyle = ['#ffffff', '#fff6a8', '#ffd1f4', '#b9f3ff'][i % 4]; g.fill(); }); },
};

const HEAD_Y = { kuu: -80, pulla: -82, pussi: -84 };
function behind(g, n, ink) {   // ears and the like, drawn before the body
  const [, mid, dark] = n.c;
  for (const s of [-1, 1]) {
    if (n.extra === 'cat') {
      trace(g, [[s * 82, -30], [s * 78, -104], [s * 26, -74]]); g.fillStyle = mid; g.fill(); g.strokeStyle = ink; g.lineWidth = 4; g.lineJoin = 'round'; g.stroke();
      trace(g, [[s * 72, -52], [s * 71, -88], [s * 42, -72]]); g.fillStyle = '#ff9fae'; g.fill();
    } else if (n.extra === 'bunny') {
      const e = ring(s * 38, -112, 18, 50, 20, s * 0.18); trace(g, e); g.fillStyle = mid; g.fill(); g.strokeStyle = ink; g.lineWidth = 4; g.stroke();
      blob(g, '#ff9fbb', s * 38, -108, 8, 34, s * 0.18);
    } else if (n.extra === 'panda') blob(g, '#3a3a40', s * 68, -66, 25, 24);
    else if (n.extra === 'frog') { const e = ring(s * 44, -76, 25, 25); trace(g, e); g.fillStyle = mid; g.fill(); g.strokeStyle = dark; g.lineWidth = 4; g.stroke(); }
  }
  if (n.extra === 'mum') { blob(g, '#6b3f26', 0, -106, 33, 29); blob(g, '#85523a', -8, -113, 15, 11); }
}
function pleats(g, n, ink) {
  if (n.shape === 'kuu') for (let i = -4; i <= 4; i++) line(g, curve(i * 21, -76 + i * i * 2.6, i * 20 + 5, -58 + i * i * 2, i * 17, -42 + i * i * 1.7), ink, 4);
  else if (n.extra === 'mum') {
    trace(g, [...curve(-98, -22, -76, -92, 0, -88), ...curve(0, -88, 76, -92, 98, -22), ...curve(98, -22, 50, -62, -8, -58), ...curve(-8, -58, -62, -52, -98, -22)]); g.fillStyle = '#6b3f26'; g.fill();
  } else if (n.shape === 'pulla') {
    for (let i = 0; i < 7; i++) { const a = Math.PI * (0.06 + i * 0.147); line(g, curve(0, -70, Math.cos(a) * 30 + 10, -66 + Math.sin(a) * 7, Math.cos(a) * 58, -64 + Math.sin(a) * 30), ink, 4); }
    blob(g, ink, 0, -72, 9, 6);
  } else {
    for (let i = -2; i <= 2; i++) line(g, curve(i * 12, -74, i * 16, -58, i * 27, -40 + Math.abs(i) * 3), ink, 4);
    trace(g, Array.from({ length: 40 }, (_, i) => { const a = i / 40 * Math.PI * 2, q = 1 + 0.13 * Math.cos(a * 8); return [Math.cos(a) * 46 * q, -92 + Math.sin(a) * 17 * q]; }));
    g.fillStyle = n.c[1]; g.fill(); g.strokeStyle = ink; g.lineWidth = 4; g.stroke();
    line(g, curve(-37, -76, 0, -66, 37, -76), n.pattern === 'hearts' ? '#ff5c97' : n.c[2], 8);
  }
}
function face(g, n, squeezed) {
  const ink = n.dark ? '#ffffff' : '#3b2a2a', kind = squeezed ? 'squeezed' : n.face;
  for (const s of [-1, 1]) {
    const x = s * 33, y = 8;
    if (n.extra === 'panda') blob(g, '#3a3a40', x, y, 19, 22, s * 0.5);
    const e = n.extra === 'panda' ? '#ffffff' : ink;
    if (kind === 'squeezed') line(g, [[x - s * -9, y - 8], [x - s * 7, y], [x - s * -9, y + 8]], e, 5.5);
    else if (kind === 'sleep' || (kind === 'wink' && s > 0)) line(g, curve(x - 10, y, x, y + 10, x + 10, y), e, 5);
    else if (kind === 'star') { trace(g, star(x, y, 15)); g.fillStyle = ink; g.fill(); blob(g, '#fff', x - 3, y - 4, 2.6, 2.6); }
    else { blob(g, e, x, y, 8.5, 10.5); blob(g, e === '#ffffff' ? '#3a3a40' : n.dark ? '#43308f' : '#fff', x - 2.5, y - 4, 3.4, 3.8); }
    if (kind === 'angry') line(g, [[x + s * 13, y - 20], [x - s * 9, y - 12]], ink, 5.5);
    if (n.extra === 'mum') line(g, [...ring(x, y, 22, 20), [x + 22, y]], '#c0392b', 5);
    blob(g, '#ff7f9455', s * 62, 27, 14, 9);
  }
  if (n.extra === 'mum') line(g, [[-11, 5], [11, 5]], '#c0392b', 5);
  if (kind === 'squeezed') blob(g, n.dark ? '#ff9fd0' : '#a33a4a', 0, 33, 10, 12);
  else if (kind === 'angry') line(g, curve(-11, 34, 0, 22, 11, 34), ink, 5);
  else if (kind === 'cat') { line(g, curve(-15, 25, -8, 36, 0, 26), ink, 4.5); line(g, curve(0, 26, 8, 36, 15, 25), ink, 4.5); }
  else line(g, curve(-11, 25, 0, 38, 11, 25), ink, 5);
}
function front(g, n) {
  const y = HEAD_Y[n.shape];
  if (n.extra === 'bow') { const q = n.shape === 'pussi' ? [0, -72] : [62, -60]; for (const s of [-1, 1]) { trace(g, [q, [q[0] + s * 30, q[1] - 17], [q[0] + s * 30, q[1] + 17]]); g.fillStyle = '#ff4f8b'; g.fill(); } blob(g, '#d92f6c', q[0], q[1], 8, 9); }
  if (n.extra === 'crown') {
    trace(g, [[-36, y - 18], [-44, y - 62], [-19, y - 40], [0, y - 72], [19, y - 40], [44, y - 62], [36, y - 18]]); g.fillStyle = '#ffdf5a'; g.fill(); g.strokeStyle = '#a56a00'; g.lineWidth = 4; g.lineJoin = 'round'; g.stroke();
    blob(g, '#e0406a', 0, y - 33, 7, 8); blob(g, '#39b6e0', -22, y - 29, 5, 6); blob(g, '#39b6e0', 22, y - 29, 5, 6);
  }
  if (n.extra === 'frog') for (const s of [-1, 1]) { blob(g, '#fff', s * 44, -80, 15, 15); blob(g, '#26331a', s * 44, -78, 8, 9); }
}
// Draws dumpling n with its middle at x,y; `size` 1 is 220 px wide. `softness` is `soft` for the one in the hand.
function drawNyytti(g, n, x, y, size, t = 0, softness = calm) {
  S0 = softness;
  const ink = n.c[2], body = OUTLINE[n.shape], squeezed = softness.dents.some(d => d.held && d.f > 0.35);
  g.save(); g.translate(x, y); g.scale(size, size);
  g.fillStyle = '#00000026'; g.beginPath(); g.ellipse(0, 74, 104 * (1 + softness.squash * 0.5), 13, 0, 0, 7); g.fill();
  if (n.pattern === 'glow') { const q = g.createRadialGradient(0, 0, 40, 0, 0, 190); q.addColorStop(0, '#c8ff8aaa'); q.addColorStop(1, '#c8ff8a00'); g.fillStyle = q; g.fillRect(-190, -190, 380, 380); }
  behind(g, n, ink);
  const q = g.createRadialGradient(-34, -42, 8, 0, 0, 132);
  q.addColorStop(0, n.c[0]); q.addColorStop(0.6, n.c[1]); q.addColorStop(1, n.pattern === 'melon' ? n.c[1] : n.c[2]);
  trace(g, body); g.fillStyle = q; g.fill();
  g.save(); g.clip();
  PATTERNS[n.pattern]?.(g, t);
  for (const d of softness.dents) {   // the hollow under a finger
    const [px, py] = warp(d.x, d.y), r = 50, h = g.createRadialGradient(px, py, 4, px, py, r), a = Math.max(0, Math.min(1, d.f)) * 0.3;
    h.addColorStop(0, `rgba(110,40,50,${a})`); h.addColorStop(0.55, `rgba(110,40,50,${a * 0.35})`); h.addColorStop(0.8, `rgba(255,255,255,${a * 0.55})`); h.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = h; g.fillRect(px - r, py - r, 2 * r, 2 * r);
  }
  line(g, curve(-104, 34, 0, 96, 104, 34), '#00000014', 30);   // the shade at the bottom
  g.restore();
  trace(g, body); g.strokeStyle = ink; g.lineWidth = 4.5; g.lineJoin = 'round'; g.stroke();
  pleats(g, n, ink);
  blob(g, '#ffffffb8', -62, -34, 19, 9, -0.75); blob(g, '#ffffffb8', -82, -9, 5, 5);
  face(g, n, squeezed); front(g, n);
  g.restore(); S0 = calm;
}

// ---- The steamer: a bamboo basket. `lid` lifts it in px, `film` 0..1 is how much of the wrap is torn. ----
function drawKori(g, x, y, size, kind, lid = 0, film = 1, n = null, t = 0, pop = 1) {
  const gold = kind === 1, swap = kind === 2;
  const [a, b, c] = gold ? ['#fff0a0', '#f0bb35', '#a06c08'] : swap ? ['#d8f4ff', '#7cc4e8', '#33739a'] : ['#f3d9a4', '#d6a862', '#8f6530'];
  const basket = (y0, h) => { g.fillStyle = b; g.beginPath(); g.ellipse(0, y0, 110, 26, 0, Math.PI, 0, true); g.lineTo(110, y0 - h); g.ellipse(0, y0 - h, 110, 26, 0, 0, Math.PI); g.closePath(); g.fill(); g.strokeStyle = c; g.lineWidth = 4; g.stroke(); };
  g.save(); g.translate(x, y); g.scale(size, size);
  g.fillStyle = '#00000026'; g.beginPath(); g.ellipse(0, 62, 122, 28, 0, 0, 7); g.fill();
  g.fillStyle = c; g.beginPath(); g.ellipse(0, 0, 110, 26, 0, 0, 7); g.fill();
  if (n) { g.save(); g.beginPath(); g.rect(-200, -400, 400, 400); g.ellipse(0, 0, 108, 25, 0, 0, 7); g.clip(); drawNyytti(g, n, 0, 20 - 50 * pop, 0.72, t); g.restore(); }
  basket(54, 54);
  g.fillStyle = a; for (let i = -4; i <= 4; i++) g.fillRect(i * 22 - 1.5 + i, 28 + Math.sqrt(1 - (i / 5.2) ** 2) * 24 - 22, 3, 40);
  if (lid < 900) {
    g.save(); g.translate(lid * 0.12, -lid); g.rotate(lid * 0.0016);
    basket(0, 18);
    g.fillStyle = a; g.beginPath(); g.ellipse(0, -18, 110, 26, 0, 0, 7); g.fill(); g.strokeStyle = c; g.lineWidth = 4; g.stroke();
    g.lineWidth = 2; for (let i = -3; i <= 3; i++) { g.beginPath(); g.moveTo(i * 28 - 10, -18 - 22 * Math.sqrt(1 - (i / 4.2) ** 2)); g.lineTo(i * 28 + 10, -18 + 22 * Math.sqrt(1 - (i / 4.2) ** 2)); g.stroke(); }
    g.fillStyle = b; g.beginPath(); g.ellipse(0, -28, 20, 9, 0, 0, 7); g.fill(); g.lineWidth = 4; g.stroke();
    g.restore();
  }
  if (film < 1) {   // the wrap is torn from left to right
    const x0 = -124 + 248 * film;
    g.save(); g.beginPath(); g.moveTo(x0, -80);
    for (let i = 0; i <= 8; i++) g.lineTo(x0 + (i % 2 ? 9 : -3), -70 + i * 20);
    g.lineTo(140, 100); g.lineTo(140, -80); g.closePath(); g.clip();
    g.fillStyle = gold ? '#fff3b066' : '#e6f6ff77'; g.beginPath(); g.roundRect(-122, -56, 244, 144, 34); g.fill(); g.strokeStyle = '#ffffffcc'; g.lineWidth = 3; g.stroke();
    g.strokeStyle = '#ffffffd0'; g.lineWidth = 7; g.lineCap = 'round'; for (const q of [-84, -62, 50]) { g.beginPath(); g.moveTo(q, 64); g.lineTo(q + 34, -36); g.stroke(); }
    g.fillStyle = gold ? '#d98a00' : swap ? '#2f7fb0' : '#ff5c8a'; g.beginPath(); g.arc(70, 34, 30, 0, 7); g.fill();
    g.fillStyle = '#fff'; g.font = '900 38px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(gold ? '★' : '?', 70, 36);
    g.restore();
  }
  g.restore();
}
