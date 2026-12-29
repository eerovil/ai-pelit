// Where the others' screens are: a dashed frame on the paper for each of them. A screen that would
// be a speck is a ring, one that is off this screen an arrow at the edge, and one that goes round
// this screen a border along the edges.
'use strict';
const eyes = new Map(); // connection -> {hue, cell, to, at, seen}; to and at: [x, y, w, h], the middle and size in the cell's widths
const HUES = ['#e53935', '#1e4fd8', '#2e8b34', '#8e24aa', '#e07000', '#0089c4', '#d6357f'];
const TINY = 13; // px: half of the smallest frame

// ---- This phone's own screen, told to the others when it moves or somebody comes.
let eyeTimer = 0, eyeTold = '';
function tellEye(again) {
  if (again) eyeTold = '';
  if (eyeTimer) return;
  eyeTimer = setTimeout(() => {
    eyeTimer = 0;
    if (!online || here < 2 || document.hidden) { eyeTold = ''; return; }
    const m = { t: 'eye', p: Geo.path(cam.l, cam.x, cam.y), f: [cam.fx, cam.fy, W / cam.s, H / cam.s].map((n) => Math.round(n * 1e5) / 1e5) };
    const text = JSON.stringify(m);
    if (text !== eyeTold) { eyeTold = text; post(m); }
  }, 150 * Math.max(1, here / 4)); // everyone's goes to everyone, so a crowd sends more seldom
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) post({ t: 'eye', off: 1 }); else tellEye(true);
});

function hearEye(m) {
  dirty = true;
  if (m.off) return eyes.delete(m.e);
  const cell = Geo.cell(m.p), old = eyes.get(m.e);
  let at = m.f;
  if (old) { // glides on from where it is shown, unless that is far beyond the new cell's measure
    const q = Geo.place({ ...cell, fx: 0, fy: 0, s: 1 }, old.cell), [x, y, w, h] = old.at;
    const was = [q.x + x * q.w, q.y + y * q.w, w * q.w, h * q.w];
    if (was.every((n) => Math.abs(n) < 1e4) && was[2] > 1e-3) at = was;
  }
  eyes.set(m.e, { hue: old ? old.hue : freeHue(m.o), cell, to: m.f, at: at.slice(), seen: old ? old.seen : 0 });
}
function freeHue(o) { // the same player gets the same colour, unless somebody here has it
  const from = parseInt(o.slice(0, 6), 16), used = new Set([...eyes.values()].map((e) => e.hue));
  for (let i = 0; i < HUES.length; i++) { const c = HUES[(from + i) % HUES.length]; if (!used.has(c)) return c; }
  return HUES[from % HUES.length];
}

// What to draw for one: {kind, x, y, hw, hh}, px from the middle of the screen.
function eyeSpot(e) {
  let x, y, k;
  if (cam.l - e.cell.l > FAR) { // far larger than this screen: only the direction matters
    const [a, b] = Geo.within(cam, e.cell);
    k = 1e9; x = (e.at[0] - a) * k; y = (e.at[1] - b) * k;
  } else {
    const q = Geo.place(cam, e.cell);
    k = q.w; x = q.x + e.at[0] * k; y = q.y + e.at[1] * k;
  }
  const hw = e.at[2] * k / 2, hh = e.at[3] * k / 2;
  const off = Math.abs(x) - hw > W / 2 || Math.abs(y) - hh > H / 2;
  return { kind: off ? 'arrow' : Math.max(hw, hh) < TINY ? 'ring' : 'frame', x, y, hw, hh };
}
function drawEyes(now) {
  let round = 0;
  for (const e of eyes.values()) {
    const part = 1 - Math.exp(-Math.min(100, now - e.seen) / 90);
    e.seen = now;
    if (e.to.some((n, i) => Math.abs(n - e.at[i]) > 1e-3 * e.to[2])) { e.at = e.at.map((n, i) => n + (e.to[i] - n) * part); dirty = true; } else e.at = e.to.slice();
    const { kind, x, y, hw, hh } = eyeSpot(e);
    cx.save();
    cx.lineJoin = 'round';
    cx.beginPath();
    if (kind === 'frame') {
      const a = W / 2 - 3 - 5 * (round % 4), b = H / 2 - 3 - 5 * (round % 4); // borders lie inside each other
      if (hw > W / 2 || hh > H / 2) round++;
      const l = Math.max(-a, x - hw), t = Math.max(-b, y - hh);
      cx.rect(l, t, Math.max(1, Math.min(a, x + hw) - l), Math.max(1, Math.min(b, y + hh) - t));
    } else if (kind === 'ring') cx.arc(x, y, 9, 0, 7);
    else { // clear of the buttons on every side
      const s = Math.min((x > 0 ? W / 2 - 70 : W / 2 - 20) / Math.abs(x || 1e-9), (y > 0 ? H / 2 - 90 : H / 2 - 64) / Math.abs(y || 1e-9));
      cx.translate(x * s, y * s);
      cx.rotate(Math.atan2(y, x));
      cx.moveTo(12, 0); cx.lineTo(-8, -10); cx.lineTo(-3, 0); cx.lineTo(-8, 10); cx.closePath();
    }
    cx.strokeStyle = '#fffc';
    cx.lineWidth = 6;
    cx.stroke();
    cx.strokeStyle = cx.fillStyle = e.hue;
    cx.lineWidth = 2.5;
    if (kind === 'arrow') cx.fill(); else { if (kind === 'frame') cx.setLineDash([9, 6]); cx.stroke(); }
    cx.restore();
  }
}
