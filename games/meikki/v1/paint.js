// The make-up: a list of strokes that can always be painted again from the start (undo, reload).
// A stroke is { t: tool, c: colour, m: both sides, z: size, p: points }, its points in half face units.

// kind: soft = a puff that builds up, line = an even line. r is the brush's radius in face units.
const TOOLS = [
  { id: 'pohja', name: 'Meikkivoide', kind: 'soft', r: 30, a: 0.2, view: 'face', colors: ['#fbe3d0', '#f3cba6', '#e0a67c', '#c07f55', '#8f5a3a', '#5f3826', '#bfe3c0', '#d9c6f2'] },
  { id: 'puna', name: 'Poskipuna', kind: 'soft', r: 25, a: 0.07, view: 'face', colors: ['#ff8fa3', '#f0567a', '#e0483e', '#ff8a5c', '#c2437e', '#a8402c', '#d98a5a', '#a85fd0'] },
  { id: 'luomi', name: 'Luomiväri', kind: 'soft', r: 11, a: 0.14, view: 'eyes', colors: ['#8a5a44', '#c9973f', '#e87ba8', '#8b4fc4', '#3b6fd4', '#1fa39a', '#3f9a45', '#3a3540'] },
  { id: 'rajaus', name: 'Rajaus', kind: 'line', r: 1.7, view: 'eyes', colors: ['#17120f', '#5a3320', '#7c7c88', '#ffffff', '#1f4fc0', '#0f8a7a', '#7a2fb0', '#d9a520'] },
  { id: 'ripsi', name: 'Ripsiväri', kind: 'lash', r: 13, view: 'eyes', colors: ['#100c0b', '#4a2a1a', '#1f3fae', '#0f7d6b', '#7a2fb0', '#d0358a', '#d33a2c', '#f2c230'] },
  { id: 'huuli', name: 'Huulipuna', kind: 'soft', r: 9, a: 0.3, view: 'lips', colors: ['#d3202f', '#8e1330', '#f0507f', '#d4719a', '#e8643c', '#9a5a48', '#7a2fb0', '#1d1a22'] },
  { id: 'kimalle', name: 'Kimalle', kind: 'glitter', r: 15, view: 'face', colors: ['#ffd24a', '#e6ecf5', '#ff9ccb', '#c79bff', '#7fd0ff', '#74e6b4', '#ff8a6b', '#fff6c9'] },
  { id: 'maali', name: 'Kasvomaali', kind: 'line', r: 4.5, view: 'face', colors: ['#ffffff', '#17120f', '#e02b2b', '#ff8c1a', '#ffd91f', '#2f9e44', '#2b6fe0', '#ec5fa8'] },
  { id: 'pyyhi', name: 'Pyyhi', kind: 'soft', r: 22, a: 0.55, view: 'face', colors: [] },
];
const toolOf = id => TOOLS.find(t => t.id === id);

// Where the stroke goes across the face: at x, and at its mirror spot too.
const spotsOf = (s, x) => s.m ? [x, FACE_W - x] : [x];
const KEPT = 12; // strokes painted again by an undo; the older ones are ready in Paint.base
const Paint = {
  strokes: [], skin: null, lips: null, lashes: null, glitter: [], base: null,

  start(face, strokes) {
    // drawFace() cuts these to the skin and the lips: clipping every dab took a phone to 6 frames a second.
    const layer = () => {
      const c = document.createElement('canvas'); c.width = FACE_W * LAYER; c.height = FACE_H * LAYER; c.touched = 0;
      const x = c.getContext('2d', IN_MEMORY); x.scale(LAYER, LAYER); return x;
    };
    if (!this.skin) { this.skin = layer(); this.lips = layer(); this.base = { n: 0, skin: layer(), lips: layer() }; }
    this.path = skinPath(face);
    this.strokes = strokes; this.base.n = Infinity; this.redo();
  },
  clear() {
    for (const c of [this.skin, this.lips]) c.clearRect(0, 0, FACE_W, FACE_H);
    this.lashes = [0, 1].map(() => Array.from({ length: LASHES }, () => ({ g: 0, c: '' })));
    this.glitter = []; this.skin.canvas.touched++;
  },
  // Paints all strokes again, the older ones from the base.
  redo() {
    if (this.base.n > this.strokes.length) this.onBase(() => { this.clear(); this.base.n = 0; });
    this.settle(); this.clear();
    for (const k of ['skin', 'lips']) this[k].drawImage(this.base[k].canvas, 0, 0, FACE_W, FACE_H);
    this.lashes = this.base.lashes.map(eye => eye.map(l => ({ ...l }))); this.glitter = [...this.base.glitter];
    for (const s of this.strokes.slice(this.base.n)) this.stroke(s);
  },
  // Moves the strokes that are no longer among the latest onto the base.
  settle() { this.onBase(() => { while (this.base.n < this.strokes.length - KEPT) this.stroke(this.strokes[this.base.n++]); }); },
  onBase(work) {
    const { skin, lips, lashes, glitter, base } = this;
    Object.assign(this, { skin: base.skin, lips: base.lips, lashes: base.lashes, glitter: base.glitter });
    work();
    Object.assign(base, { lashes: this.lashes, glitter: this.glitter }); Object.assign(this, { skin, lips, lashes, glitter });
  },
  stroke(s) {
    if (s.t === 'pese') return this.clear();
    for (let i = 0; i < s.p.length; i += 2) this.point(s, i);
    this.end(s);
  },
  undo() { const s = this.strokes.pop(); if (s) this.redo(); return !!s; },
  get bare() { return !this.strokes.length || this.strokes[this.strokes.length - 1].t === 'pese'; },

  // How far the finger moves before the next point counts, in face units.
  step(s) { const t = toolOf(s.t); return Math.max(1.5, t.kind === 'line' ? 0 : t.r * s.z * 0.28); },

  // Paints the stroke's point i (and the way to it from the point before).
  point(s, i) {
    const t = toolOf(s.t), r = t.r * s.z, x = s.p[i] / 2, y = s.p[i + 1] / 2;
    const px = i ? s.p[i - 2] / 2 : x, py = i ? s.p[i - 1] / 2 : y;
    if (y > 170 && y < 310) this.skin.canvas.touched++; // near the eyes: their lids are folded anew
    const layers = s.t === 'pyyhi' ? [this.skin, this.lips] : [s.t === 'huuli' ? this.lips : this.skin];
    if (t.kind === 'line') {
      // Curves through the middles of the finger's steps: the line is round, and ends at end().
      const qx = i > 2 ? s.p[i - 4] / 2 : px, qy = i > 2 ? s.p[i - 3] / 2 : py;
      return this.both(s, layers, c => line(c, s.c, 2 * r, () => { c.moveTo((qx + px) / 2, (qy + py) / 2); c.quadraticCurveTo(px, py, (px + x) / 2, (py + y) / 2); }));
    }
    const n = Math.max(1, Math.ceil(Math.hypot(x - px, y - py) / (r * 0.3)));
    for (let k = 1; k <= n; k++) {
      const ax = px + (x - px) * k / n, ay = py + (y - py) * k / n, spots = spotsOf(s, ax);
      if (t.kind === 'lash' || s.t === 'pyyhi') for (const mx of spots) this.lash(s, mx, ay, r);
      if (s.t === 'pyyhi') this.glitter = this.glitter.filter(([gx, gy]) => spots.every(mx => Math.hypot(gx - mx, gy - ay) > r * 0.7));
      if (t.kind === 'soft') {
        const puff = this.puff(s.c || '#000000');
        this.both(s, layers, c => {
          c.globalAlpha = t.a; c.globalCompositeOperation = s.t === 'pyyhi' ? 'destination-out' : 'source-over';
          c.drawImage(puff, ax - r, ay - r, 2 * r, 2 * r);
        });
      }
      if (t.kind === 'glitter') this.sprinkle(s, i * 50 + k, ax, ay, r);
    }
  },
  end(s) {
    const t = toolOf(s.t), i = s.p.length - 2, h = Math.max(0, i - 2);
    if (t.kind !== 'line') return;
    this.skin.canvas.touched++;
    this.both(s, [this.skin], c => line(c, s.c, 2 * t.r * s.z, () => { c.moveTo((s.p[h] + s.p[i]) / 4, (s.p[h + 1] + s.p[i + 1]) / 4); c.lineTo(s.p[i] / 2, s.p[i + 1] / 2); }));
  },
  both(s, layers, draw) {
    for (const c of layers) for (const mirror of s.m ? [false, true] : [false]) {
      c.save(); if (mirror) { c.translate(FACE_W, 0); c.scale(-1, 1); } draw(c); c.restore();
    }
  },

  puffs: {},
  puff(color) {
    if (this.puffs[color]) return this.puffs[color];
    const c = document.createElement('canvas'); c.width = c.height = 96;
    const x = c.getContext('2d', IN_MEMORY), g = x.createRadialGradient(48, 48, 0, 48, 48, 48);
    g.addColorStop(0, color); g.addColorStop(0.45, color + 'cc'); g.addColorStop(1, color + '00');
    x.fillStyle = g; x.fillRect(0, 0, 96, 96);
    return this.puffs[color] = c;
  },
  lash(s, x, y, r) {
    for (const e of [0, 1]) for (let i = 0; i < LASHES; i++) {
      const [lx, ly] = lashRoot(e ? 1 : -1, i), l = this.lashes[e][i];
      if (Math.hypot(lx - x, ly - y) > r) continue;
      if (s.t === 'pyyhi') l.g = Math.max(0, l.g - 0.5); else { l.g = Math.min(1, l.g + 0.12); l.c = s.c; }
    }
  },
  // The same stroke always sprinkles the same specks, so undo does not shuffle them.
  sprinkle(s, seed, x, y, r) {
    let h = (seed * 7919 + Math.round(x * 31) * 104729 + Math.round(y * 17) * 1299709) >>> 0;
    const rnd = () => (h = (Math.imul(h ^ (h >>> 15), 2246822519) + 374761393) >>> 0) / 4294967296;
    for (let k = 0; k < 3; k++) {
      const a = rnd() * 6.3, d = Math.sqrt(rnd()) * r, gx = x + Math.cos(a) * d, gy = y + Math.sin(a) * d, size = 0.8 + rnd() * 1.9, white = rnd() < 0.3;
      this.both(s, [this.skin], c => { c.fillStyle = white ? '#ffffff' : s.c; c.translate(gx, gy); c.rotate(a); c.beginPath(); c.moveTo(size * 1.5, 0); c.lineTo(0, size); c.lineTo(-size * 1.5, 0); c.lineTo(0, -size); c.fill(); });
      for (const mx of spotsOf(s, gx)) if (size > 2 && this.skin.isPointInPath(this.path, mx * LAYER, gy * LAYER)) this.glitter.push([mx, gy]);
    }
  },
};

// --- saving: points as steps from the one before, two characters each ---
function packPoints(p) {
  let out = p[0] + ',' + p[1] + ';';
  for (let i = 2; i < p.length; i++) out += String.fromCharCode(83 + p[i] - p[i - 2]);
  return out;
}
function unpackPoints(text) {
  const cut = text.indexOf(';'), p = text.slice(0, cut).split(',').map(Number);
  for (let i = cut + 1; i < text.length; i++) p.push(p[p.length - 2] + text.charCodeAt(i) - 83);
  return p;
}
const MAX_STEP = 40; // half units: what one character of packPoints holds
