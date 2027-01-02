'use strict';
// The drawn kids and houses, standing on (0, 0) with one step of the field as the unit and y up the screen negative.
// The flat look draws the war with them, and the buttons use them in both looks.
const TEAM = ['#2f6fd0', '#d3452f'], DARK = ['#1f4f9c', '#9c2c1c'], LINE = '#24405f';
const HAT = { keraaja: '#f4f6f8', heittaja: '#ffc93c', kilpi: '#8d9aa8', pulkkailija: '#47b26b' };
const SKIN = '#f6cfae';

function blob(c, x, y, rx, ry, fill, a = 0) { c.fillStyle = fill; c.beginPath(); c.ellipse(x, y, rx, ry, a, 0, 7); c.fill(); }
function line(c, pts, w, color) { c.strokeStyle = color; c.lineWidth = w; c.lineCap = c.lineJoin = 'round'; c.beginPath(); pts.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.stroke(); }
function shape(c, pts, fill) { c.fillStyle = fill; c.beginPath(); pts.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.closePath(); c.fill(); }

// k: { side, kind, a: which way on the screen, walk: steps taken or 0, hit: 0–1 through a blow, load, roll }
function drawKid(c, k) {
  const flip = Math.cos(k.a) < 0 ? -1 : 1, back = Math.sin(k.a) < -0.5, swing = k.walk ? Math.sin(k.walk) : 0, team = TEAM[k.side], dark = DARK[k.side];
  c.save(); blob(c, 0, 0, 0.42, 0.17, '#5d83a850'); c.scale(flip, 1);
  const sled = k.kind === 'pulkkailija', lift = sled ? 0.02 : Math.abs(swing) * 0.05;
  if (sled) {
    line(c, [[-0.55, -0.1], [0.45, -0.1], [0.62, -0.28]], 0.16, '#e8e2d2'); line(c, [[-0.55, -0.12], [0.45, -0.12], [0.6, -0.28]], 0.09, '#47b26b');
    line(c, [[-0.1, -0.32], [0.3, -0.28], [0.42, -0.2]], 0.2, dark);
  } else {
    line(c, [[-0.1, -0.35], [-0.12 - swing * 0.17, -0.07 - Math.max(0, swing) * 0.1]], 0.2, dark);
    line(c, [[0.1, -0.35], [0.12 + swing * 0.17, -0.07 - Math.max(0, -swing) * 0.1]], 0.2, dark);
  }
  c.translate(sled ? -0.1 : 0, -lift); if (sled) c.rotate(k.walk ? 0.16 : 0);
  if (k.kind === 'kilpi' && back) lid(c, 0.16);
  line(c, [[-0.24, -0.72], [-0.34 + swing * 0.1, -0.48]], 0.15, team);
  blob(c, 0, -0.57, 0.29, 0.34, team); line(c, [[0, -0.3], [0, -0.55]], 0.035, dark);
  const up = k.hit ? Math.sin(k.hit * Math.PI) : 0;   // the arm that throws, pushes or shovels
  const hand = k.kind === 'heittaja' ? [0.38 + up * 0.1, -0.6 - up * 0.55] : k.load || k.roll ? [0.42, -0.5] : [0.34 - swing * 0.1 + up * 0.15, -0.48];
  line(c, [[0.22, -0.72], hand], 0.15, team); blob(c, hand[0], hand[1], 0.09, 0.09, HAT[k.kind]);
  if (k.kind === 'heittaja') blob(c, hand[0] + 0.06, hand[1] - 0.1, 0.11, 0.11, '#fff');
  line(c, [[-0.16, -0.86], [0.16, -0.86]], 0.13, HAT[k.kind]);   // scarf
  blob(c, 0.02, -1.08, 0.26, 0.25, back ? HAT[k.kind] : SKIN);
  if (!back) { blob(c, 0.09, -1.06, 0.03, 0.04, '#2a2a33'); blob(c, 0.2, -1.06, 0.025, 0.04, '#2a2a33'); blob(c, 0.06, -0.98, 0.05, 0.03, '#ee9a86'); }
  c.fillStyle = HAT[k.kind]; c.beginPath(); c.arc(0.01, -1.13, 0.28, Math.PI, 0); c.closePath(); c.fill();
  line(c, [[-0.25, -1.13], [0.27, -1.13]], 0.09, team); blob(c, 0, -1.43, 0.09, 0.09, team);
  if (k.kind === 'kilpi' && !back) { c.translate(0.1 * up, 0); lid(c, 0.3); }
  if (k.load || k.roll) { const r = k.load ? 0.36 : 0.12 + 0.24 * k.roll; blob(c, 0.5 + r * 0.5, lift - r, r, r, '#fff'); blob(c, 0.5 + r * 0.5 + r * 0.15, lift - r * 0.8, r * 0.75, r * 0.7, '#e3edf6'); }
  c.restore();
}
function lid(c, x) { blob(c, x, -0.55, 0.3, 0.37, '#66737f'); blob(c, x, -0.57, 0.25, 0.32, '#aab7c2'); blob(c, x, -0.57, 0.08, 0.1, '#66737f'); }

function wall(c, x0, x1, y, h, fill, edge) {   // a wall of snow blocks with a tooth on every other block
  c.fillStyle = fill; c.fillRect(x0, y - h, x1 - x0, h);
  const n = Math.round((x1 - x0) / 0.42), w = (x1 - x0) / n;
  for (let i = 0; i < n; i += 2) c.fillRect(x0 + i * w, y - h - 0.24, w, 0.26);
  c.strokeStyle = edge; c.lineWidth = 0.035; c.beginPath();
  for (let r = 0, yy = y; yy > y - h; r++, yy -= 0.32) { c.moveTo(x0, yy); c.lineTo(x1, yy); for (let i = r % 2 ? 0.5 : 0; i < n; i++) if (i) { c.moveTo(x0 + i * w, yy); c.lineTo(x0 + i * w, Math.max(y - h, yy - 0.32)); } }
  c.stroke();
}
function flag(c, x, y, h, color, now) {
  line(c, [[x, y], [x, y - h]], 0.07, '#7a5636'); const w = Math.sin(now * 4) * 0.07;
  shape(c, [[x, y - h], [x + 0.75, y - h + 0.16 + w], [x, y - h + 0.5]], color);
}
// h: { side, kind, whole: 0–1 of its strength, done: 0–1 built }
function drawHouse(c, h, now = 0) {
  const r = HOUSES[h.kind].r, team = TEAM[h.side];
  blob(c, 0, 0, r * 1.15, r * 0.62, '#5d83a845');
  if (h.done < 1) { blob(c, 0, -0.1, r * 0.9, r * 0.5, '#f7fbff'); c.save(); c.globalAlpha = 0.35 + 0.5 * h.done; c.scale(1, 0.25 + 0.65 * h.done); }
  if (h.kind === 'linna') {
    wall(c, -1.35, 1.35, -0.75, 1.25, '#d5e3ef', '#b4c9dc');
    flag(c, 0, -1.7, 1.9, team, now);
    wall(c, -1.75, 1.75, 0.45, 1.05, '#f6fafd', '#c3d5e5');
    for (const x of [-1.8, 1.8]) { wall(c, x - 0.5, x + 0.5, 0.55, 1.75, '#eef5fa', '#bdd1e2'); c.fillStyle = team; c.fillRect(x - 0.5, -0.98, 1, 0.16); }
    c.fillStyle = '#5f7f9e'; c.beginPath(); c.arc(0, -0.05, 0.38, Math.PI, 0); c.lineTo(0.38, 0.45); c.lineTo(-0.38, 0.45); c.fill();
  } else if (h.kind === 'paja') {
    blob(c, 0, -0.15, 1.1, 0.45, '#dfeaf3'); c.fillStyle = '#f6fafd'; c.beginPath(); c.ellipse(0, -0.1, 1.05, 1.25, 0, Math.PI, 0); c.fill();
    c.strokeStyle = '#bdd1e2'; c.lineWidth = 0.04; for (const k of [0.35, 0.7]) { c.beginPath(); c.ellipse(0, -0.1, 1.05 * Math.sqrt(1 - k * k), 1.25 * k, 0, Math.PI, 0); c.stroke(); }
    c.fillStyle = '#5f7f9e'; c.beginPath(); c.ellipse(-0.25, 0.1, 0.33, 0.55, 0, Math.PI, 0); c.fill();
    for (const [x, y] of [[0.55, 0.2], [0.85, 0.2], [1.15, 0.2], [0.7, -0.03], [1, -0.03], [0.85, -0.26]]) { blob(c, x, y, 0.17, 0.17, '#c3d5e5'); blob(c, x - 0.02, y - 0.03, 0.14, 0.14, '#fff'); }
    flag(c, 0.1, -1.25, 0.8, team, now);
  } else if (h.kind === 'maki') {
    shape(c, [[-1.2, 0.25], [-1.1, -1.25], [-0.45, -1.3], [0.35, -0.35], [1.25, 0.1], [1.25, 0.3]], '#f6fafd'); shape(c, [[-1.2, 0.25], [-1.1, -1.25], [-0.85, -1.1], [-0.8, 0.28]], '#d5e3ef');
    line(c, [[-0.45, -1.15], [0.35, -0.2], [1.1, 0.15]], 0.07, '#bdd1e2');
    c.save(); c.translate(-0.1, -0.78); c.rotate(0.85); line(c, [[-0.35, 0], [0.3, 0], [0.42, -0.14]], 0.17, '#47b26b'); c.restore(); flag(c, -0.9, -1.2, 0.85, team, now);
  } else if (h.kind === 'kaakao') {
    shape(c, [[-0.95, 0.25], [-0.95, -0.95], [0.95, -0.95], [0.95, 0.25]], '#b9784a'); c.strokeStyle = '#96592f'; c.lineWidth = 0.04; c.beginPath(); for (let y = -0.75; y < 0.2; y += 0.2) { c.moveTo(-0.95, y); c.lineTo(0.95, y); } c.stroke();
    c.fillStyle = '#ffdf8a'; c.fillRect(-0.6, -0.68, 1.2, 0.45); line(c, [[-0.7, -0.2], [0.7, -0.2]], 0.1, '#7a4526');
    shape(c, [[-1.15, -0.85], [-0.75, -1.45], [0.75, -1.45], [1.15, -0.85]], team); shape(c, [[-1.02, -1.05], [-0.75, -1.55], [0.75, -1.55], [1.02, -1.05], [0.6, -1.15], [0.2, -1.03], [-0.3, -1.16]], '#fff');
    c.fillStyle = '#c4392b'; c.fillRect(0.12, -0.5, 0.26, 0.26);
    for (let i = 0; i < 3; i++) { const t = (now * 0.4 + i / 3) % 1; c.globalAlpha = (1 - t) * 0.6; blob(c, 0.25 + Math.sin(t * 6 + i) * 0.12, -1.6 - t, 0.1 + t * 0.12, 0.1 + t * 0.12, '#fff'); } c.globalAlpha = 1;
  } else {
    for (const [y, q] of [[-0.35, 0.62], [-1.05, 0.46], [-1.65, 0.33]]) { blob(c, 0, y, q, q, '#d5e3ef'); blob(c, -0.05, y - 0.05, q * 0.9, q * 0.88, '#fbfdff'); }
    line(c, [[0.4, -1.1], [0.95, -1.5]], 0.07, '#7a5636'); line(c, [[-0.4, -1.1], [-0.9, -0.85]], 0.07, '#7a5636'); line(c, [[-0.25, -1.38], [0.25, -1.38], [0.32, -1.05]], 0.14, team);
    blob(c, -0.1, -1.72, 0.04, 0.05, LINE); blob(c, 0.12, -1.72, 0.04, 0.05, LINE); shape(c, [[0, -1.66], [0.36, -1.58], [0, -1.55]], '#f08a2c');
    c.fillStyle = LINE; c.fillRect(-0.34, -1.98, 0.68, 0.08); c.fillRect(-0.22, -2.3, 0.44, 0.34);
  }
  if (h.done < 1) c.restore();
  else if (h.whole < 0.6) {   // cracks that grow
    const k = 1 - h.whole; line(c, [[-0.5, -0.9], [-0.3, -0.55], [-0.45, -0.3], [-0.2, 0]].slice(0, k > 0.7 ? 4 : 3), 0.06, '#7f9fbd');
    if (k > 0.55) line(c, [[0.6, -0.8], [0.45, -0.45], [0.65, -0.15]], 0.06, '#7f9fbd');
  }
}
function drawSpruce(c, r) {
  blob(c, 0, 0, r * 1.1, r * 0.5, '#5d83a850'); line(c, [[0, 0], [0, -r]], r * 0.25, '#6b4a30');
  for (const [y, w] of [[0.35, 1.15], [1.1, 0.9], [1.8, 0.62]]) { shape(c, [[-w * r, -y * r], [0, -(y + 1.4) * r], [w * r, -y * r]], '#3c7257'); shape(c, [[-w * r * 0.55, -(y + 0.62) * r], [0, -(y + 1.4) * r], [w * r * 0.55, -(y + 0.62) * r], [w * r * 0.15, -(y + 0.45) * r]], '#eef5fa'); }
}
function drawPile(c, p) {
  const k = 0.35 + 0.65 * Math.sqrt(p.left / p.full), r = p.r;
  blob(c, 0, 0, r * 1.2, r * 0.62, '#9dbbd6'); blob(c, 0, -r * 0.2 * k, r * 1.05, r * 0.72 * k, '#dbe8f3'); blob(c, -r * 0.15, -r * 0.34 * k, r * 0.85, r * 0.62 * k, '#fff'); blob(c, r * 0.5, 0, r * 0.45, r * 0.34, '#fff');
}
function drawStore(c, n) {   // the snow in store: a heap of ready snowballs, five in the bottom row
  blob(c, 0, 0.05, 0.95, 0.3, '#5d83a845');
  for (let i = 0, row = 0, k = 0; i < n; i++) { const x = (k - (4 - row) / 2) * 0.34, y = -0.12 - row * 0.29; blob(c, x, y, 0.19, 0.19, '#9dbbd6'); blob(c, x - 0.01, y - 0.03, 0.16, 0.16, '#fff'); if (++k > 4 - row) { k = 0; row++; } }
}
