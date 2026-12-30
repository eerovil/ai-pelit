// Ralli v1 (#784): the pictures painted once at the start (no image files): gravel, snow, moss,
// trees, grass and signs. nakyma.js puts them on the stage's shapes.
'use strict';

function paint(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); return c; }
function texture(canvas, repeat) {
  const t = new THREE.CanvasTexture(canvas); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
const rgba = (r, g, b, a = 1) => `rgba(${r | 0},${g | 0},${b | 0},${a})`;

// Soft patches and speckles that carry on over the edges, so the picture repeats without a seam.
function speckle(g, w, h, roll, base, patches, dots) {
  g.fillStyle = rgba(...base); g.fillRect(0, 0, w, h);
  const wrap = (x, y, r, f) => { for (const a of [-w, 0, w]) for (const b of [-h, 0, h]) if (x + a > -r && x + a < w + r && y + b > -r && y + b < h + r) f(x + a, y + b); };
  for (let i = 0; i < patches; i++) {
    const v = (roll() - 0.5) * 34, r = 14 + roll() * 50;
    wrap(roll() * w, roll() * h, r, (x, y) => { const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, rgba(base[0] + v, base[1] + v, base[2] + v, 0.5)); q.addColorStop(1, rgba(base[0] + v, base[1] + v, base[2] + v, 0)); g.fillStyle = q; g.fillRect(x - r, y - r, 2 * r, 2 * r); });
  }
  for (let i = 0; i < dots; i++) { const v = (roll() - 0.5) * 80, s = 0.6 + roll() * 2; g.fillStyle = rgba(base[0] + v, base[1] + v, base[2] + v, 0.55); g.fillRect(roll() * w, roll() * h, s, s); }
}

// The road from edge to edge: two worn wheel tracks, loose stones between them and on the sides.
function roadPicture(kind) {
  const base = { sora: [158, 138, 112], yo: [84, 78, 72], lumi: [214, 222, 232] }[kind], roll = dice(5);
  return paint(512, 512, (g, w, h) => {
    speckle(g, w, h, roll, base, 90, kind === 'lumi' ? 2600 : 9000);
    for (const x of [0.29, 0.71]) {
      const q = g.createLinearGradient((x - 0.13) * w, 0, (x + 0.13) * w, 0), dark = kind === 'lumi' ? '150,172,200' : kind === 'yo' ? '34,32,32' : '112,94,74';
      q.addColorStop(0, `rgba(${dark},0)`); q.addColorStop(0.3, `rgba(${dark},.5)`); q.addColorStop(0.7, `rgba(${dark},.5)`); q.addColorStop(1, `rgba(${dark},0)`);
      g.fillStyle = q; g.fillRect((x - 0.13) * w, 0, 0.26 * w, h);
      // Thin streaks along the way the tyres went.
      for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(${dark},${0.08 + roll() * 0.14})`; g.fillRect((x - 0.1 + roll() * 0.2) * w, 0, 1 + roll() * 3, h); }
    }
    if (kind !== 'lumi') for (let i = 0; i < 1500; i++) {
      const side = roll(), x = side < 0.35 ? 0.5 + (roll() - 0.5) * 0.16 : side < 0.67 ? roll() * 0.13 : 1 - roll() * 0.13, s = 1 + roll() * 3.4, v = roll() * 60 - 25;
      g.fillStyle = rgba(0, 0, 0, 0.28); g.fillRect(x * w, i * 7919 % h + 1, s + 1, s); g.fillStyle = rgba(base[0] + v, base[1] + v, base[2] + v); g.fillRect(x * w, i * 7919 % h, s, s);
    }
    if (kind === 'yo') for (let i = 0; i < 12; i++) { g.fillStyle = 'rgba(20,24,30,.55)'; g.beginPath(); g.ellipse((roll() < 0.5 ? 0.29 : 0.71) * w + (roll() - 0.5) * 30, 40 + roll() * (h - 80), 8 + roll() * 16, 14 + roll() * 34, 0, 0, 7); g.fill(); }
  });
}
function groundPicture(kind) {
  const base = kind === 'lumi' ? [232, 238, 246] : [196, 200, 186], roll = dice(9);   // the colour itself comes from the shapes
  return paint(256, 256, (g, w, h) => {
    speckle(g, w, h, roll, base, 50, kind === 'lumi' ? 700 : 5000);
    if (kind !== 'lumi') for (let i = 0; i < 1700; i++) { const v = roll() * 90 - 45, x = roll() * w, y = roll() * h; g.strokeStyle = rgba(base[0] + v, base[1] + v, base[2] + v - 12, 0.6); g.beginPath(); g.moveTo(x, y); g.lineTo(x + roll() * 6 - 3, y - 3 - roll() * 7); g.stroke(); }
  });
}

// ---- Trees, painted branch by branch with a see-through background ----
function needleTree(snow, thin) {   // a spruce, or a pine with a bare trunk
  const roll = dice(thin ? 31 : 17);
  return paint(256, 512, (g, w, h) => {
    const x = w / 2, q = g.createLinearGradient(x - 9, 0, x + 9, 0);
    q.addColorStop(0, thin ? '#6d4a33' : '#3b2f26'); q.addColorStop(0.5, thin ? '#a56a43' : '#54443a'); q.addColorStop(1, '#2c221b');
    g.fillStyle = q; g.beginPath(); g.moveTo(x - (thin ? 8 : 7), h); g.lineTo(x + (thin ? 8 : 7), h); g.lineTo(x + 2, h * 0.05); g.lineTo(x - 2, h * 0.05); g.fill();
    const rows = thin ? 46 : 84, from = 0.02, to = thin ? 0.46 : 0.95;
    for (let i = 0; i < rows; i++) {
      const t = i / rows, y = h * (from + (to - from) * t) + roll() * 6;
      const wide = thin ? w * 0.4 * Math.sin(Math.PI * Math.min(1, 0.16 + t * 0.95)) * (0.65 + roll() * 0.45) : w * (0.035 + 0.43 * Math.pow(t, 0.85)) * (0.72 + roll() * 0.36);
      for (const side of [-1, 1]) {
        const drop = thin ? -8 + roll() * 16 : 10 + t * 34, steps = Math.max(4, Math.round(wide / 3));
        for (let k = 0; k <= steps; k++) {
          const u = k / steps, bx = x + side * wide * u, by = y + drop * u * u + (roll() - 0.5) * 3, light = 0.55 + 0.5 * u + roll() * 0.3 - (side < 0 ? 0.1 : 0);
          g.strokeStyle = thin ? rgba(48 * light + 14, 82 * light + 12, 44 * light + 10) : rgba(28 * light + 8, 62 * light + 10, 36 * light + 8);
          g.lineWidth = 1.5;
          for (let n = 0; n < 4; n++) { g.beginPath(); g.moveTo(bx, by); g.lineTo(bx + side * (2 + roll() * 7) , by + (roll() - 0.25) * 12); g.stroke(); }
          if (snow && roll() < 0.8) { g.fillStyle = `rgba(${225 + roll() * 25},${233 + roll() * 20},248,.95)`; g.beginPath(); g.ellipse(bx, by - 2.5, 4 + roll() * 3, 2 + roll() * 1.8, side * 0.3, 0, 7); g.fill(); }
        }
      }
    }
  });
}
function birchTree(snow) {
  const roll = dice(43);
  return paint(256, 512, (g, w, h) => {
    const x = w / 2;
    const limb = (x0, y0, a, len, wide, deep) => {
      const x1 = x0 + Math.sin(a) * len, y1 = y0 - Math.cos(a) * len;
      g.strokeStyle = deep > 2 ? (snow ? '#8d8a92' : '#5a4a40') : '#e4e2dc'; g.lineWidth = wide; g.lineCap = 'round';
      g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
      if (deep >= 5) {
        for (let i = 0; i < (snow ? 5 : 15); i++) {
          const lx = x1 + (roll() - 0.5) * 40, ly = y1 + (roll() - 0.3) * 40, v = roll();
          g.fillStyle = snow ? `rgba(236,241,250,${0.5 + v * 0.4})` : rgba(82 + v * 70, 120 + v * 62, 40 + v * 24);
          g.beginPath(); g.ellipse(lx, ly, snow ? 2.6 : 2.4 + v * 2.6, 1.6 + v * 1.6, v * 3, 0, 7); g.fill();
        }
        return;
      }
      for (let i = 0; i < (deep ? 3 : 1); i++) limb(x1, y1, a * 0.75 + (roll() - 0.5) * 1.15, len * (0.62 + roll() * 0.24), wide * 0.62, deep + 1);
      if (deep === 0) for (const side of [-1, 1]) limb(x1, y1, side * (0.4 + roll() * 0.3), len * 0.55, wide * 0.5, 2);
    };
    limb(x, h, 0, h * 0.34, 11, 0);
    for (let i = 0; i < 26; i++) { g.fillStyle = 'rgba(30,28,28,.8)'; g.fillRect(x - 5 + roll() * 5, h * (0.62 + roll() * 0.37), 3 + roll() * 5, 1.5 + roll() * 2); }
  });
}
function grassPicture(kind) {
  const roll = dice(3), dry = kind === 'lumi';
  return paint(128, 64, (g, w, h) => {
    for (let i = 0; i < 90; i++) {
      const x = 6 + roll() * (w - 12), up = h * (0.35 + roll() * 0.6), v = roll();
      g.strokeStyle = dry ? rgba(150 + v * 50, 130 + v * 40, 96 + v * 30) : v < 0.2 ? rgba(176, 164, 96) : rgba(62 + v * 62, 96 + v * 56, 36 + v * 24); g.lineWidth = 1.2 + roll();
      g.beginPath(); g.moveTo(x, h); g.quadraticCurveTo(x, h - up * 0.6, x + (roll() - 0.5) * 26, h - up); g.stroke();
      if (!dry && roll() < 0.09) { g.fillStyle = ['#e9e6f2', '#c05a9a', '#f0d24a'][Math.floor(roll() * 3)]; g.beginPath(); g.arc(x + (roll() - 0.5) * 20, h - up, 2.4, 0, 7); g.fill(); }
    }
  });
}
function signPicture(text, back, front) {
  return paint(512, 96, (g, w, h) => { g.fillStyle = back; g.fillRect(0, 0, w, h); g.fillStyle = front; g.font = '900 66px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2, h / 2 + 4); });
}
