'use strict';
// Drawing: the atoms once as pictures, then the enlarged world, and the everyday thing above it.
const ATOMS = {
  O: [10, '#ff8d86', '#d8322f'], H: [6, '#ffffff', '#b9c6de'], C: [11, '#7c8596', '#2a303c'],
  Na: [9, '#d3a6ff', '#7a3fd0'], Cl: [15, '#a8f0a0', '#2f9a45'],
};
const LOOK = { na: [['Na', 0, 0]], cl: [['Cl', 0, 0]], H: [['H', 0, 0]], C: [['C', 0, 0]], O: [['O', 0, 0]] };
const WATER = 0.76, LAYER = { H: 0, O: 1, C: 2 };
const SPRITE = 4, sprites = {};      // sprites are drawn 4 times their size, for sharp screens

function drawAtom(c, el, x, y, k = 1) {
  const [r, light, dark] = ATOMS[el], g = c.createRadialGradient(x - r * 0.35 * k, y - r * 0.4 * k, r * 0.1 * k, x, y, r * k);
  g.addColorStop(0, '#fff'); g.addColorStop(0.35, light); g.addColorStop(1, dark);
  c.fillStyle = g; c.beginPath(); c.arc(x, y, r * k, 0, 7); c.fill();
}

function sprite(k) {
  if (sprites[k]) return sprites[k];
  const c = document.createElement('canvas'); c.width = c.height = 56 * SPRITE;
  const x = c.getContext('2d'); x.scale(SPRITE, SPRITE); x.translate(28, 28);
  for (const [el, ax, ay] of SHAPES[k] || LOOK[k]) drawAtom(x, el, ax, ay);
  return sprites[k] = c;
}

function drawMolecule(c, k, x, y, a, size = 1) {
  c.save(); c.translate(x, y); c.rotate(a); c.scale(size, size); c.drawImage(sprite(k), -28, -28, 56, 56); c.restore();
}

function fit(canvas, w, h) {
  const d = Math.min(3, window.devicePixelRatio || 1), W2 = Math.round(w * d), H2 = Math.round(h * d);
  if (canvas.width !== W2 || canvas.height !== H2) { canvas.width = W2; canvas.height = H2; }
  const c = canvas.getContext('2d'); c.setTransform(d, 0, 0, d, 0, 0);
  return c;
}

// --- The enlarged world ---------------------------------------------------------------------------
function drawWorld(canvas, side, S, trail) {
  const c = fit(canvas, side, side), k = side / W;
  c.scale(k, k);
  c.fillStyle = '#0a1730'; c.fillRect(0, 0, W, W);
  if (S.id === 'palaa') drawFire(c, S);
  else {
    const wall = S.id === 'tiivistyy';
    if (wall) {
      c.fillStyle = S.T < DEW ? '#8fd0ff' : '#c9b9a0'; c.globalAlpha = 0.55; c.fillRect(W - 44, 0, 44, W); c.globalAlpha = 1;
      c.save(); c.translate(W - 17, W / 2); c.rotate(-Math.PI / 2); c.textAlign = 'center'; c.fillStyle = '#fff'; c.font = '600 15px system-ui'; c.fillText(S.T < DEW ? 'kylmä lasi' : 'lasi', 0, 0); c.restore();
    } else {
      c.strokeStyle = '#7fa6dc'; c.lineWidth = 5; c.lineJoin = 'round';
      c.beginPath(); c.moveTo(EDGE - 4, 0); c.lineTo(EDGE - 4, W - EDGE + 4); c.lineTo(W - EDGE + 4, W - EDGE + 4); c.lineTo(W - EDGE + 4, 0); c.stroke();
    }
    drawTogether(c, S);
  }
  if (trail && trail.m) {
    c.strokeStyle = '#ffe14d'; c.lineWidth = 2; c.globalAlpha = 0.7; c.beginPath();
    trail.path.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.stroke(); c.globalAlpha = 1;
    c.fillStyle = '#ffe14d66'; c.beginPath(); c.arc(trail.m.x, trail.m.y, 19, 0, 7); c.fill();
  }
  // While atoms change places the rest fade back, and return as gently.
  const busy = S.react ? Math.max(0, ...S.react.map(r => Math.min(1, r.t / 0.3, (REACT - r.t) / 0.3))) : 0;
  const mols = S.react ? [...S.mols].sort((p, q) => LAYER[p.k] - LAYER[q.k]) : [...S.mols].sort((p, q) => p.z - q.z);
  for (const m of mols) {
    if (busy) c.globalAlpha = m.loose ? 1 : 1 - 0.45 * busy;
    const age = S.t - m.launch;
    if ((S.id === 'haihtuu' || S.id === 'kiehuu') && m.s === 'g' && age < 1.1) {
      c.strokeStyle = '#79f4ff'; c.lineWidth = 2; c.globalAlpha = 1 - age / 1.1;
      c.beginPath(); c.arc(m.x, m.y, 18, 0, 7); c.stroke(); c.globalAlpha = 1;
    }
    if (m.z > 0) {                       // nearer the viewer: those behind dim, and it has a rim and a shadow
      c.globalAlpha = 0.5 * m.z; c.fillStyle = '#0a1730'; c.beginPath(); c.arc(m.x, m.y, 21, 0, 7); c.fill();
      c.fillStyle = '#000'; c.beginPath(); c.arc(m.x + 6 * m.z, m.y + 9 * m.z, 13, 0, 7); c.fill();
      c.globalAlpha = m.z; c.strokeStyle = '#fff'; c.lineWidth = 2; c.beginPath(); c.arc(m.x, m.y, 15, 0, 7); c.stroke(); c.globalAlpha = 1;
    }
    drawMolecule(c, m.k, m.x, m.y, m.a, (m.k === 'w' ? WATER : 1) * (1 + 0.25 * m.z));
    if (m.kind.q) {
      c.strokeStyle = m.k === 'na' ? '#fff' : '#0d3a18'; c.lineWidth = 2; c.beginPath(); c.moveTo(m.x - 4, m.y); c.lineTo(m.x + 4, m.y);
      if (m.k === 'na') { c.moveTo(m.x, m.y - 4); c.lineTo(m.x, m.y + 4); }
      c.stroke();
    }
  }
  c.globalAlpha = 1;
  if (S.react) for (const r of S.react) {
    const flash = Math.max(0, 1 - Math.abs(r.t / REACT - 0.45) * 3);
    if (flash) glow(c, r.x, r.y, 80, '255,214,90', flash * 0.55);
  }
}

// Water as one body: a soft patch round every molecule that has company. Where there is none, as
// in a bubble or in the middle of ice's hexagon, the dark shows through: nothing is there. The lines
// are the hydrogen bonds holding right now; in ice they stay, in water they come and go.
function drawTogether(c, S) {
  const wet = m => m.n > 0 && m.z < 0.5 || S.glass && m.x > S.right - 1.2 * L;
  c.fillStyle = '#164680'; c.beginPath();
  for (const m of S.mols) if (wet(m)) { c.moveTo(m.x, m.y); c.arc(m.x, m.y, 18.5, 0, 7); }
  c.fill();
  for (const ice of [false, true]) {
    c.strokeStyle = ice ? '#c9ecff' : '#6fa9e6'; c.lineWidth = ice ? 4 : 2; c.setLineDash(ice ? [] : [3, 3]); c.beginPath();
    for (let e = 0; e < S.list.length; e += 2) {
      const p = S.list[e], q = S.list[e + 1];
      if (S.bond[e / 2] > 0.4 && p.kind.water && q.kind.water && (S.T < 10 && S.id === 'jaa' && (p.s === 'i' || q.s === 'i')) === ice) { c.moveTo(p.x, p.y); c.lineTo(q.x, q.y); }
    }
    c.stroke();
  }
  c.setLineDash([]);
}

function glow(c, x, y, r, rgb, a) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(${rgb},${a})`); g.addColorStop(1, `rgba(${rgb},0)`);
  c.fillStyle = g; c.fillRect(x - r, y - r, 2 * r, 2 * r);
}

function drawFire(c, S) {
  if (S.heat > LIT) { glow(c, W / 2, W * 0.62, 220, '255,120,30', 0.55 * S.heat); glow(c, W / 2, W * 0.8, 110, '90,150,255', 0.5 * S.heat); }
  c.fillStyle = '#7a8aa6'; c.fillRect(W / 2 - 62, W - 10, 18, 10); c.fillRect(W / 2 + 44, W - 10, 18, 10);
}

// --- The everyday thing, and a magnifying glass on the spot that is enlarged ------------------------
function drawReal(canvas, S, t) {
  const w = canvas.clientWidth, h = canvas.clientHeight, c = fit(canvas, w, h), H = 84, k = Math.min(h / H, w / 280);
  c.clearRect(0, 0, w, h);
  c.translate(w / 2, h / 2); c.scale(k, k); c.translate(-35, -H / 2);
  c.lineJoin = c.lineCap = 'round';
  const [x, y] = REAL[S.id](c, S, t);
  c.strokeStyle = '#ffe14d'; c.lineWidth = 2.5; c.beginPath(); c.arc(x, y, 7, 0, 7); c.stroke();
  c.lineWidth = 1.5; c.setLineDash([4, 4]); c.beginPath(); c.moveTo(x + 7, y); c.lineTo(66, 42); c.stroke(); c.setLineDash([]);
  c.fillStyle = '#ffe14d'; c.font = '600 12px system-ui'; c.textAlign = 'left';
  c.fillText('Tämä kohta', 70, 39); c.fillText('suurennettuna', 70, 54);
}

function glass(c, x, level, fill) {
  const top = 12, bot = 76, y = bot - (bot - top - 6) * level;
  if (level > 0) { c.fillStyle = fill; c.beginPath(); c.moveTo(x - 25, y); c.lineTo(x + 25, y); c.lineTo(x + 21, bot - 2); c.lineTo(x - 21, bot - 2); c.fill(); }
  c.strokeStyle = '#d5e6ff'; c.lineWidth = 3; c.beginPath(); c.moveTo(x - 28, top); c.lineTo(x - 23, bot); c.lineTo(x + 23, bot); c.lineTo(x + 28, top); c.stroke();
  return y;
}

function steam(c, x, y, much, t) {
  c.strokeStyle = '#e8f1ff'; c.lineWidth = 3; c.globalAlpha = clamp(much, 0, 0.6);
  for (let i = -1; i < 2; i++) { c.beginPath(); for (let j = 0; j < 6; j++) c.lineTo(x + i * 13 + Math.sin(t * 2 + j + i) * 3, y - j * 4); c.stroke(); }
  c.globalAlpha = 1;
}

const REAL = {
  jaa(c, S) {
    const ice = iced(S);
    const y = glass(c, -40, 0.7 + 0.08 * ice, '#3f8fe0');
    c.globalAlpha = ice; c.fillStyle = '#dff3ff'; c.fillRect(-63, y, 46, 74 - y);
    c.strokeStyle = '#9fcdf0'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(-58, y + 8); c.lineTo(-44, y + 22); c.lineTo(-50, y + 34); c.moveTo(-24, y + 6); c.lineTo(-34, y + 28); c.stroke(); c.globalAlpha = 1;
    return [-40, 52];
  },
  haihtuu(c, S, t) {
    const y = glass(c, -40, 0.75 * (S.mols.length - count(S, 'g')) / 80, '#3f8fe0');
    if (S.mols.length) steam(c, -40, y - 4, (S.T - 45) / 60, t);
    return [-40, y];
  },
  kiehuu(c, S, t) {
    const level = 40 * (S.mols.length - count(S, 'g')) / 100;
    c.fillStyle = '#33415e'; c.fillRect(-92, 74, 104, 8);
    c.fillStyle = `rgba(255,80,40,${S.knob / 100})`; c.fillRect(-78, 71, 76, 4);
    c.fillStyle = '#3f8fe0'; c.fillRect(-72, 69 - level, 64, level);
    if (S.excess > 0 && level > 0) { c.fillStyle = '#dcefff'; for (let i = 0; i < 7; i++) { const u = (t * 0.9 + i * 0.37) % 1; c.beginPath(); c.arc(-66 + i * 9, 67 - u * level, 1.5 + 2 * u, 0, 7); c.fill(); } }
    c.strokeStyle = '#c3cfe6'; c.lineWidth = 4; c.strokeRect(-74, 24, 68, 46); c.beginPath(); c.moveTo(-6, 32); c.lineTo(18, 32); c.stroke();
    if (level > 0) steam(c, -40, 20, (S.T - 60) / 60, t);
    return [-52, 58];
  },
  tiivistyy(c, S) {
    const wet = clamp((onGlass(S) - 2) / 16, 0, 1);
    glass(c, -40, 0.8, S.T < DEW ? '#f59a3c' : '#d9823a');
    c.fillStyle = '#e2f4ff'; c.globalAlpha = wet;
    for (let i = 0; i < 16; i++) { c.beginPath(); c.ellipse(-58 + (i * 0.618 % 1) * 37, 19 + i * 3.2, 1.8, 2.8, 0, 0, 7); c.fill(); }
    c.globalAlpha = 1;
    return [-65, 40];
  },
  palaa(c, S, t) {
    c.fillStyle = '#4a5a7a'; c.fillRect(-68, 66, 56, 12); c.fillStyle = '#7a8aa6'; c.fillRect(-60, 60, 40, 7);
    if (S.heat > LIT) for (let i = 0; i < 5; i++) {
      const x = -58 + i * 9, hh = (22 + 6 * Math.sin(t * 9 + i * 2)) * (0.4 + 0.6 * S.heat);
      c.fillStyle = '#4a90ff'; c.beginPath(); c.moveTo(x - 5, 60); c.quadraticCurveTo(x - 4, 60 - hh * 0.6, x, 60 - hh); c.quadraticCurveTo(x + 4, 60 - hh * 0.6, x + 5, 60); c.fill();
      c.fillStyle = '#ffc04a'; c.beginPath(); c.ellipse(x, 57 - hh * 0.3, 2, hh * 0.25, 0, 0, 7); c.fill();
    }
    return [-40, 50];
  },
  suola(c, S) {
    glass(c, -40, 0.75, '#3f8fe0');
    const left = count(S, 'c') / 16;
    c.fillStyle = '#fff';
    for (let i = 0; i < 24; i++) if (i / 24 < left) c.fillRect(-56 + (i % 9) * 3.6 + (i / 9 | 0) * 2, 70 - (i / 9 | 0) * 3.4, 3.4, 3.4);
    return [-40, 70];
  },
};
