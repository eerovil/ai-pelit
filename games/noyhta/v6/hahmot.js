// The cast: Nöyhtä the dust bunny, the mouse and the bun. Drawn by hand each frame, with a small
// line wobble eight times a second so that even a still picture looks alive.
'use strict';
let g = null;         // the canvas context being drawn on
let boil = 0;         // the wobble's step, set by the clock
const hash = n => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const wob = (i, a = 0.8) => (hash(i + boil * 17) - 0.5) * 2 * a;

function ink(w = 3, c = INK) { g.strokeStyle = c; g.lineWidth = w; g.lineCap = g.lineJoin = 'round'; }
function oval(x, y, rx, ry, fill, line = 3, rot = 0) {
  g.beginPath(); g.ellipse(x, y, Math.max(rx, 0.1), Math.max(ry, 0.1), rot, 0, 7);
  if (fill) { g.fillStyle = fill; g.fill(); }
  if (line) { ink(line); g.stroke(); }
}
// A closed or open shape through points; smooth = rounded corners through their middles.
function shape(p, fill, line = 3, smooth = false, open = false) {
  g.beginPath();
  if (smooth) {
    const n = p.length, mid = i => [(p[i % n][0] + p[(i + 1) % n][0]) / 2, (p[i % n][1] + p[(i + 1) % n][1]) / 2];
    g.moveTo(...mid(0));
    for (let i = 1; i <= n; i++) g.quadraticCurveTo(...p[i % n], ...mid(i));
  } else { p.forEach((q, i) => (i ? g.lineTo(...q) : g.moveTo(...q))); if (!open) g.closePath(); }
  if (fill) { g.fillStyle = fill; g.fill(); }
  if (line) { ink(line); g.stroke(); }
}
function box(x, y, w, h, r, fill, line = 3) {
  g.beginPath(); r = Math.min(r, w / 2, h / 2);
  g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
  if (fill) { g.fillStyle = fill; g.fill(); }
  if (line) { ink(line); g.stroke(); }
}
function curve(x1, y1, cx, cy, x2, y2, w = 3, c = INK) { g.beginPath(); g.moveTo(x1, y1); g.quadraticCurveTo(cx, cy, x2, y2); ink(w, c); g.stroke(); }
function at(x, y, f, rot = 0, sx = 1, sy = sx) { g.save(); g.translate(x, y); if (rot) g.rotate(rot); if (sx !== 1 || sy !== 1) g.scale(sx, sy); f(); g.restore(); }

// ---- The cast's state. x, y is where the feet stand.
const R0 = 36;
function newHero(x = 80, y = FLOOR) {
  return { x, y, dir: 1, sx: 1, sy: 1, rot: 0, mood: 'viha', mouth: 0, talk: 0, walk: 0, armL: 0.4, armR: 0.4, hat: 1, hatY: 0, hatRot: 0,
    fat: 1, bald: 0, tint: null, tintK: 0, puff: 0, tongue: 0, look: [0.6, 0], blink: 0, hold: null, show: true, long: 0, on: null };
}
function newMouse(x = 300, y = FLOOR) { return { x, y, dir: -1, sx: 1, sy: 1, rot: 0, walk: 0, talk: 0, mouth: 0, hold: null, show: true, mood: 'virne', arm: 0 }; }

function mix(a, b, k) {
  const p = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)), x = p(a), y = p(b);
  return 'rgb(' + x.map((v, i) => Math.round(lerp(v, y[i], k))).join(',') + ')';
}

function drawHero(n) {
  if (!n.show) return;
  const r = R0 * n.fat, base = n.tint ? mix('#9d93b8', n.tint, n.tintK) : '#9d93b8', dark = n.tint ? mix('#6f6588', n.tint, n.tintK * 0.6) : '#6f6588';
  const step = Math.sin(n.walk), leg = 15, cy = -leg - r * 0.92;
  g.save();
  if (n.stuck) { g.beginPath(); g.rect(view.L, view.T, 270 - view.L, view.B - view.T); g.clip(); } // head first in the mouse hole
  if (n.sunk) { g.beginPath(); g.rect(view.L, view.T, view.R - view.L, FLOOR + 6 - view.T); g.clip(); } // through the floor
  at(n.x, n.y, () => {
    // legs
    ink(4.5);
    for (const s of [-1, 1]) {
      const lift = Math.max(0, s * step) * 8, fx = s * 13 + s * step * 5;
      curve(s * 11, -leg - 6, s * 13, -leg + 2, fx, -lift - 2, 4.5);
      oval(fx + 4, -lift - 2.5, 8, 4.5, INK, 0);
    }
    if (n.hide) { at(0, -20, drawHat, 0, 2.1, 2); return; } // only a big hat on two feet
    at(0, cy, () => {
      const rx = r * (1 + n.long), ry = r * (1 - n.long * 0.45);
      arm(-1, n.armL, rx, ry); // the far arm, behind the fur
      fur(rx, ry, n, base, dark);
      face(n, rx, ry, dark);
      if (n.hat) hat(n, rx, ry);
      arm(1, n.armR, rx, ry, n.hold);
    }, Math.sin(n.walk) * 0.05);
  }, n.rot, n.sx * n.dir, n.sy);
  g.restore();
}
function fur(rx, ry, n, base, dark) {
  oval(0, 0, rx * 0.97, ry * 0.97, base, 0);
  if (n.bald > 0.5) { // no fur: a bare pink body with goose bumps
    oval(0, 0, rx * 0.9, ry * 0.9, '#f2b9a8', 3);
    g.fillStyle = '#d9917f';
    for (let i = 0; i < 12; i++) { g.beginPath(); g.arc((hash(i) - 0.5) * rx * 1.4, (0.25 + hash(i + 50) * 0.5) * ry, 1.5, 0, 7); g.fill(); }
    return;
  }
  for (const [c, count, inner, w] of [[dark, 84, 0.86, 3.2], [base, 84, 0.72, 3.4]]) {
    g.beginPath();
    for (let i = 0; i < count; i++) {
      const a = i / count * 6.283 + (c === dark ? 0 : 0.03), l = (c === dark ? 6 : 2.5) + hash(i) * 6 + n.puff * (8 + hash(i + 9) * 14) + wob(i, 1), b = a + 0.16 * (hash(i + 5) - 0.3);
      g.moveTo(Math.cos(a) * rx * inner, Math.sin(a) * ry * inner);
      g.lineTo(Math.cos(b) * (rx + l), Math.sin(b) * (ry + l));
    }
    ink(w, c); g.stroke();
  }
  // a few tufts and a bit of lint on the belly
  g.beginPath();
  for (let i = 0; i < 11; i++) { const x = (hash(i + 20) - 0.5) * rx * 1.3, y = (0.3 + hash(i + 30) * 0.5) * ry; g.moveTo(x, y); g.lineTo(x + 3 + wob(i), y + 7); }
  ink(2, dark); g.stroke();
}
function arm(s, a, rx, ry, hold) {
  const x0 = s * rx * 0.86, y0 = ry * 0.12, l = 27, hx = x0 + s * Math.cos(a) * l, hy = y0 - Math.sin(a) * l + 5;
  curve(x0, y0, x0 + s * 14, y0 + 10 - Math.sin(a) * 6, hx, hy, 4.5);
  for (const f of [-0.7, 0, 0.7]) { g.beginPath(); g.moveTo(hx, hy); g.lineTo(hx + s * Math.cos(a + f) * 8, hy - Math.sin(a + f) * 8); ink(3.2); g.stroke(); }
  if (hold) at(hx + s * 7, hy - 5, hold);
}
function eye(x, y, r, n, s) {
  const m = n.mood;
  if (m === 'uni' || n.blink > 0) { curve(x - r, y, x, y + r * 0.7, x + r, y, 3); return; }
  if (m === 'ilo') { curve(x - r, y + 3, x, y - r * 1.4, x + r, y + 3, 3.5); return; }
  oval(x, y, r, r * (m === 'pelko' ? 1.25 : 1.08), '#fff', 3);
  if (m === 'pyorys') { // dizzy: a turning spiral
    g.beginPath();
    for (let i = 0; i < 22; i++) { const a = i * 0.6 + boil * 0.8 * s, q = i / 22 * r * 0.85; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); }
    ink(2); g.stroke(); return;
  }
  const p = m === 'pelko' ? r * 0.24 : r * 0.42;
  oval(x + n.look[0] * r * 0.45, y + n.look[1] * r * 0.45, p, p * 1.1, INK, 0);
  if (m === 'viha') { g.beginPath(); g.moveTo(x - r * 1.15, y - r * (s > 0 ? 0.35 : 1.25)); g.lineTo(x + r * 1.15, y - r * (s > 0 ? 1.25 : 0.35)); ink(6); g.stroke(); }
  if (m === 'tylsa') { g.fillStyle = '#6f6588'; g.beginPath(); g.ellipse(x, y, r, r * 1.08, 0, Math.PI, 0); g.fill(); ink(3); g.beginPath(); g.moveTo(x - r, y); g.lineTo(x + r, y); g.stroke(); }
  if (m === 'suru') { g.beginPath(); g.moveTo(x - r, y - r * (s > 0 ? 1.5 : 1)); g.lineTo(x + r, y - r * (s > 0 ? 1 : 1.5)); ink(4); g.stroke(); }
}
function face(n, rx, ry) {
  const q = Math.min(rx, ry) / R0, ex = rx * 0.33;
  eye(-ex + 5, -ry * 0.22, 11 * q, n, 1.0 * -1);
  eye(ex + 6, -ry * 0.26, 13.5 * q, n, 1);
  // mouth
  const my = ry * 0.36, mx = 6, open = Math.max(n.mouth, n.talk > 0 ? 0.25 + 0.5 * Math.abs(Math.sin(n.talk * 23)) : 0), w = 13 * q;
  if (open > 0.05) {
    oval(mx, my + 2, w, 3 + open * 14 * q, '#5a2038', 3);
    g.save(); g.beginPath(); g.ellipse(mx, my + 2, w - 1, 2 + open * 14 * q, 0, 0, 7); g.clip();
    oval(mx + 2, my + 6 + open * 14 * q, w * 0.7, 8, '#e8788a', 0);
    g.fillStyle = '#fff'; g.fillRect(mx - 5, my - open * 14 * q - 2, 7, 7); g.restore();
  } else {
    const b = { viha: -7, suru: -7, tylsa: 0, pelko: -3, ilo: 9, uni: 3, pyorys: 3 }[n.mood] || 0;
    curve(mx - w * 0.8, my + 3, mx, my + 3 + b, mx + w * 0.8, my + 3, 3.2);
    if (n.mood === 'viha') { g.fillStyle = '#fff'; g.fillRect(mx + 2, my - 1, 5, 6); ink(1.6); g.strokeRect(mx + 2, my - 1, 5, 6); }
  }
  if (n.tongue > 0) { // stretched to where it is stuck
    const l = n.tongue;
    curve(mx + 4, my + 3, mx + 4 + l * 0.5, my + 3 + 7 * (1 - Math.min(l / 90, 1)), mx + 4 + l, my + 1, 10, INK);
    curve(mx + 4, my + 3, mx + 4 + l * 0.5, my + 3 + 7 * (1 - Math.min(l / 90, 1)), mx + 4 + l, my + 1, 6, '#e8788a');
  }
}
function drawHat() { // a knitted hat, its rim at 0, 0
  shape([[-21, 2], [-20, -14], [-10, -26], [4, -28], [17, -19], [21, 2]], '#2f9c95', 3, false);
  g.beginPath(); for (const x of [-10, 0, 10]) { g.moveTo(x, -6); g.lineTo(x * 0.6, -22); } ink(2, '#1f726d'); g.stroke();
  box(-24, -5, 48, 11, 5, '#46bdb4', 3);
  oval(-1 + wob(3, 0.6), -33, 8, 8, '#ffd36b', 3);
}
function hat(n, rx, ry) { at(2, -ry * 0.86 - n.hatY, () => drawHat(), -0.08 + n.hatRot, Math.min(rx, ry) / R0); }

function drawMouse(m) {
  if (!m.show) return;
  const st = Math.sin(m.walk);
  at(m.x, m.y, () => {
    curve(-16, -10, -44, -4 + st * 6, -50, -26 + wob(1, 1.5), 3.5, '#c98a8a'); // tail
    for (const s of [-1, 1]) oval(s * 8 + s * st * 6, -3 - Math.max(0, s * st) * 5, 8, 4, '#e0a3a3', 2.5);
    shape([[-20, -4], [-24, -30], [-6, -50], [16, -42], [20, -18], [14, -2]], '#c9b49a', 3, true);
    oval(5, -18, 10, 13, '#eadcc4', 0);
    shape([[-14, -42], [16, -38], [18, -30], [-14, -33]], '#d8483e', 2.5);            // scarf
    shape([[-12, -36], [-25, -28 + wob(4)], [-21, -21 + wob(5)], [-8, -32]], '#d8483e', 2.5);
    at(4, -54, () => { // head
      oval(-17, -15, 12, 13, '#c9b49a', 3); oval(-17, -14, 6.5, 7.5, '#e8a9a4', 0);
      oval(8, -19, 11, 12, '#c9b49a', 3); oval(8, -18, 6, 7, '#e8a9a4', 0);
      shape([[-22, 2], [-14, -17], [8, -17], [26, -2], [38, 5], [22, 13], [-10, 15]], '#c9b49a', 3, true);
      oval(29, 4, 4.5, 4, '#d8483e', 2);
      for (const [x, r] of [[-3, 6.5], [11, 7]]) {
        if (m.mood === 'pelko') { oval(x, -6, r, r * 1.3, '#fff', 2.5); oval(x + 1, -6, 1.8, 2, INK, 0); continue; }
        if (m.mood === 'ilo') { curve(x - r, -4, x, -14, x + r, -4, 3); continue; }
        oval(x, -5, r, r, '#fff', 2.5); oval(x + 2.5, -3.5, 2.6, 2.8, INK, 0);
        g.fillStyle = '#a8927a'; g.beginPath(); g.ellipse(x, -5, r, r, 0, Math.PI, 0); g.fill(); g.beginPath(); g.moveTo(x - r, -5); g.lineTo(x + r, -5); ink(2.5); g.stroke();
      }
      const o = Math.max(m.mouth, m.talk > 0 ? Math.abs(Math.sin(m.talk * 25)) * 0.6 : 0);
      if (o > 0.05) oval(14, 9, 7, 1 + o * 6, '#5a2038', 2.5); else if (m.mood === 'pelko') curve(6, 10, 13, 5, 20, 9, 2.5); else curve(3, 8, 14, 14, 24, 5, 2.5);
      curve(26, 7, 34, 11, 40, 14, 1.4); curve(26, 6, 36, 6, 43, 5, 1.4);
    });
    const a = m.arm, hx = 17 + Math.cos(a) * 15, hy = -30 - Math.sin(a) * 18;
    if (m.hold) at(hx + 7, hy - 6, m.hold);
    curve(9, -28, 18, -22, hx, hy, 6); curve(9, -28, 18, -22, hx, hy, 2.6, '#c9b49a'); oval(hx, hy, 4.5, 4.5, '#e0a3a3', 2);
  }, m.rot, m.sx * m.dir, m.sy);
}

function drawBun(s = 1, half = 0) { // a cinnamon bun around 0, 0; half: -1 or 1 draws that half
  g.save(); g.scale(s, s);
  if (half) { g.beginPath(); g.rect(half < 0 ? -40 : 0, -40, 40, 80); g.clip(); }
  oval(0, 0, 22, 17, '#d98e43', 3);
  g.beginPath();
  for (let i = 0; i <= 40; i++) { const a = i * 0.36, q = 1 - i / 44; g.lineTo(Math.cos(a) * 17 * q, Math.sin(a) * 12.5 * q); }
  ink(3.2, '#8a4a1f'); g.stroke();
  g.fillStyle = '#fff';
  for (let i = 0; i < 9; i++) g.fillRect((hash(i + 2) - 0.5) * 32 - 1.5, (hash(i + 70) - 0.5) * 20 - 1.5, 3.6, 3.6);
  g.restore();
  if (half) { g.beginPath(); for (let i = 0; i < 7; i++) g.lineTo((i % 2 ? 3 : -2) * s, (-15 + i * 5) * s); ink(3); g.stroke(); }
}
const bun = s => () => drawBun(s);
