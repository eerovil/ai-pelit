'use strict';
// The flat look: the ground on #maa, painted once for each screen size, and the war on #c above it.
// Both looks answer the same calls: fit(), to() (field to screen), from() (screen to field), paint() and hide().
const view = { turn: false, W: 360, H: 640, area: null };   // turn: sideways, with the player's fort on the left
const place = (x, y) => view.turn ? [FIELD.h - y, x] : [x, y];
const onScreen = dir => view.turn ? Math.atan2(Math.cos(dir), -Math.sin(dir)) : dir;   // a direction on the field, as seen
const TILT = 0.88;
// Each pose is drawn once into a small picture; drawing 50 kids line by line gave the Huawei 7 frames a second.
const poses = new Map();
function stamp(c, o, name, half, up, draw) {
  let p = poses.get(name);
  if (!p) {
    const k = o.s * view.dpr; p = document.createElement('canvas'); p.width = Math.ceil(half * 2 * k); p.height = Math.ceil((up + 1) * k);
    const g = p.getContext('2d'); g.translate(half * k, up * k); g.scale(k, k); draw(g); poses.set(name, p);
  }
  c.drawImage(p, o.x - half * o.s, o.y - up * o.s, p.width / view.dpr, p.height / view.dpr);
}
function stampKid(c, o, k) {
  const walk = k.walk ? 1 + Math.floor(k.walk / 6.283 * 8) % 8 : 0, hit = k.hit ? 1 + Math.floor(k.hit * 4) : 0, ball = k.load ? 5 : k.roll ? 1 + Math.floor(k.roll * 3.9) : 0;
  const left = Math.cos(k.a) < 0, back = Math.sin(k.a) < -0.5;
  stamp(c, o, `${k.side}${k.kind}${walk}.${hit}.${ball}${left}${back}`, 1.5, 1.7, g => drawKid(g, { side: k.side, kind: k.kind, a: (left ? Math.PI : 0) + (back ? (left ? 1 : -1) : 0), walk: walk && (walk - 0.5) / 8 * 6.283, hit: hit && (hit - 0.5) / 4, load: ball === 5, roll: ball === 5 ? 0 : ball / 4 }));
}

const stampBall = (c, p, r) => { const q = Math.ceil(r * 20) / 20; stamp(c, p, 'ball' + q, 0.5, 0.5, g => { blob(g, 0, 0, q, q, '#9dbbd6'); blob(g, 0, -0.03, q * 0.82, q * 0.82, '#fff'); }); };

const Flat = {
  s: 16, ox: 0, oy: 0,
  fit(dpr) {
    const a = view.area, w = view.turn ? FIELD.h : FIELD.w, h = (view.turn ? FIELD.w : FIELD.h) * TILT;
    this.s = Math.min(a.w / w, a.h / (h + 0.8));
    this.ox = a.x + (a.w - w * this.s) / 2; this.oy = a.y + (a.h - (h - 0.8) * this.s) / 2;
    poses.clear();
    const el = document.getElementById('maa'); el.width = view.W * dpr; el.height = view.H * dpr;
    this.ground(el.getContext('2d'), dpr);
  },
  to(x, y, z = 0) { const [a, b] = place(x, y); return { x: this.ox + a * this.s, y: this.oy + (b * TILT - z) * this.s, s: this.s }; },
  from(px, py) { const a = (px - this.ox) / this.s, b = (py - this.oy) / this.s / TILT; return view.turn ? { x: b, y: FIELD.h - a } : { x: a, y: b }; },
  ground(c, dpr) {
    let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    c.setTransform(dpr, 0, 0, dpr, 0, 0); c.fillStyle = '#e9f1f8'; c.fillRect(0, 0, view.W, view.H);
    const at = (x, y, f) => { const p = this.to(x, y); c.save(); c.translate(p.x, p.y); c.scale(this.s, this.s); f(); c.restore(); };
    for (const [side, color] of [[0, '#cfe0f4'], [1, '#f3dedb']]) { const [x, y] = turned(side, [10, 27.5]); for (let i = 3; i; i--) at(x, y, () => { c.globalAlpha = 0.4; blob(c, 0, 0, view.turn ? 3 + i * 1.5 : 7 + i * 1.3, view.turn ? 7 + i : 3 + i * 1.3, color); }); }
    for (let i = 0; i < 150; i++) at(rnd() * 24 - 2, rnd() * 36 - 2, () => blob(c, 0, 0, 0.3 + rnd() * 1.1, 0.1 + rnd() * 0.2, i % 2 ? '#ffffff' : '#d9e5f0'));
    for (const side of [0, 1]) for (const p of [...PILES, MIDDLE[side]]) {   // the collectors' trodden ways
      const [x0, y0] = turned(side, PLACES.fort), [x1, y1] = p === MIDDLE[side] ? p : turned(side, p), n = Math.hypot(x1 - x0, y1 - y0) * 2.2;
      for (let i = 3; i < n - 2; i++) at(x0 + (x1 - x0) * i / n + rnd() * 0.5, y0 + (y1 - y0) * i / n + rnd() * 0.5, () => blob(c, 0, 0, 0.11, 0.07, '#bdd0e2'));
    }
    const edge = [];
    for (let i = 0; i < 260; i++) { const x = rnd() * 60 - 20, y = rnd() * 70 - 19, r = 0.6 + rnd() * 0.5; if (x < -0.7 || x > FIELD.w + 0.7 || y < -0.6 || y > FIELD.h + 1.6) edge.push([x, y, r]); }
    for (const [x, y, r] of edge.sort((a, b) => this.to(a[0], a[1]).y - this.to(b[0], b[1]).y)) at(x, y, () => drawSpruce(c, r));
  },
  hide(off) { document.getElementById('maa').classList.toggle('hidden', off); },
  paint(c, S, kids, now) {
    const list = [];
    for (const k of kids) list.push([k, o => stampKid(c, o, k)]);
    for (const h of S.houses) {
      const wave = Math.floor(now * 8) % 16, done = Math.floor((1 - h.left / (HOUSES[h.kind].time || 1)) * 10) / 10, part = h.hp / h.max, whole = part > 0.6 ? 1 : part > 0.45 ? 0.5 : part > 0.3 ? 0.4 : 0.2;
      list.push([h, o => stamp(c, o, `${h.side}${h.kind}${h.kind === 'ukko' ? 0 : wave}.${done}.${whole}`, 2.6, 4, g => drawHouse(g, { side: h.side, kind: h.kind, whole, done }, wave / 8))]);
    }
    for (const p of S.piles) list.push([p, o => stamp(c, o, `pile${p.full}.${Math.ceil(p.left / p.full * 12)}`, 2, 1.6, g => drawPile(g, { ...p, left: Math.ceil(p.left / p.full * 12) / 12 * p.full }))]);
    for (const t of trees) list.push([t, o => stamp(c, o, 'spruce' + t.r, 1.6, 4.4, g => drawSpruce(g, t.r))]);
    for (const [o, f] of list.map(e => [this.to(e[0].x, e[0].y), e[1]]).sort((a, b) => a[0].y - b[0].y)) f(o);
    for (const b of S.balls) { const k = b.t / b.time, p = this.to(b.x, b.y, 0.9 + Math.sin(k * Math.PI) * 1.1), g = this.to(b.x, b.y); blob(c, g.x, g.y, 2.5, 1.3, '#5d83a860'); stampBall(c, p, 0.17); }
  },
};
