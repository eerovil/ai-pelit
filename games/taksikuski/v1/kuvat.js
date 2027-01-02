// Taksikuski v1: the pictures painted once at the start (signs, windows) and the builder that
// gathers boxes and flat shapes into one piece, so a phone draws a whole block at once.
'use strict';

function paint(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); return c; }
function texture(canvas, repeat) {
  const t = new THREE.CanvasTexture(canvas); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// Boxes and quads with a colour of their own each. uv runs in metres / 3: one window of the wall picture.
class Pile {
  constructor() { this.pos = []; this.nor = []; this.col = []; this.uv = []; this.turn = 0; this.ox = 0; this.oz = 0; }
  // Everything after this is turned by h and moved to x, z.
  at(x, z, h) { this.ox = x; this.oz = z; this.turn = h || 0; return this; }
  quad(a, b, c, d, colour, uv) {
    const k = new THREE.Color(colour), s = Math.sin(this.turn), q = Math.cos(this.turn), p = [a, b, c, d].map(([x, y, z]) => [this.ox + x * q - z * s, y, this.oz + x * s + z * q]);
    const u = p[1].map((v, i) => v - p[0][i]), w = p[3].map((v, i) => v - p[0][i]), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...n) || 1;
    for (const i of [0, 1, 2, 0, 2, 3]) { this.pos.push(...p[i]); this.nor.push(n[0] / l, n[1] / l, n[2] / l); this.col.push(k.r, k.g, k.b); this.uv.push(...(uv || [[0, 0], [1, 0], [1, 1], [0, 1]])[i]); }
    return this;
  }
  // A flat piece on the ground.
  flat(x0, z0, x1, z1, y, colour) { return this.quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], colour); }
  // A box standing at y, its middle at x, z. tx, tz: how much narrower its top is on each side.
  box(x, y, z, w, h, d, colour, top, tx = 0, tz = 0) {
    const X = w / 2, Z = d / 2, A = X - tx, B = Z - tz, t = y + h, a = [x - X, y, z - Z], b = [x + X, y, z - Z], c = [x + X, y, z + Z], e = [x - X, y, z + Z], A1 = [x - A, t, z - B], B1 = [x + A, t, z - B], C1 = [x + A, t, z + B], E1 = [x - A, t, z + B];
    const uw = Math.max(1, Math.round(w / 3)), ud = Math.max(1, Math.round(d / 3)), uh = Math.max(1, Math.round(h / 3)), wall = n => [[0, 0], [n, 0], [n, uh], [0, uh]];
    this.quad(e, c, C1, E1, colour, wall(uw)).quad(b, a, A1, B1, colour, wall(uw)).quad(c, b, B1, C1, colour, wall(ud)).quad(a, e, E1, A1, colour, wall(ud));
    return top === false ? this : this.quad(E1, C1, B1, A1, top || colour);
  }
  mesh(material, shadow) {
    const g = new THREE.BufferGeometry();
    for (const [name, list, n] of [['position', this.pos, 3], ['normal', this.nor, 3], ['color', this.col, 3], ['uv', this.uv, 2]]) g.setAttribute(name, new THREE.Float32BufferAttribute(list, n));
    const m = new THREE.Mesh(g, material); m.castShadow = !!shadow; m.receiveShadow = true; return m;
  }
}

// One window on a plain wall; the wall's own colour comes from the box.
const windowPicture = () => paint(64, 64, (g, w, h) => {
  g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.fillStyle = '#e8e4da'; g.fillRect(15, 13, 34, 38);
  const q = g.createLinearGradient(0, 16, 0, 48); q.addColorStop(0, '#7fa3bd'); q.addColorStop(1, '#31465a'); g.fillStyle = q; g.fillRect(18, 16, 28, 32);
  g.fillStyle = '#e8e4da'; g.fillRect(31, 16, 2, 32);
});

// Finnish signs: a yellow face and a red edge.
const YELLOW = '#ffd200', RED = '#d1121b';
const disc = (g, w, fill, edge) => { g.fillStyle = edge; g.beginPath(); g.arc(w / 2, w / 2, w / 2 - 1, 0, 7); g.fill(); g.fillStyle = fill; g.beginPath(); g.arc(w / 2, w / 2, w * 0.36, 0, 7); g.fill(); };
const word = (g, text, x, y, size, colour) => { g.fillStyle = colour; g.font = `900 ${size}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, x, y); };
const poly = (g, pts, colour) => { g.fillStyle = colour; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.fill(); };
const SIGNS = {
  nopeus: (g, w, v) => { disc(g, w, YELLOW, RED); word(g, v, w / 2, w * 0.53, w * 0.4, '#111'); },
  karki: (g, w) => { poly(g, [[2, 10], [w - 2, 10], [w / 2, w - 4]], RED); poly(g, [[w * 0.2, w * 0.18], [w * 0.8, w * 0.18], [w / 2, w * 0.75]], YELLOW); },
  stop: (g, w) => { const a = w * 0.3, b = w * 0.7, e = w - 2; poly(g, [[a, 2], [b, 2], [e, a], [e, b], [b, e], [a, e], [2, b], [2, a]], RED); word(g, 'STOP', w / 2, w * 0.53, w * 0.3, '#fff'); },
  etuajo: (g, w) => { poly(g, [[w / 2, 1], [w - 1, w / 2], [w / 2, w - 1], [1, w / 2]], '#fff'); poly(g, [[w / 2, w * 0.15], [w * 0.85, w / 2], [w / 2, w * 0.85], [w * 0.15, w / 2]], YELLOW); },
  kielletty: (g, w) => { disc(g, w, RED, RED); g.fillStyle = YELLOW; g.fillRect(w * 0.16, w * 0.41, w * 0.68, w * 0.18); },
  yksi: (g, w) => { g.fillStyle = '#1557a8'; g.fillRect(0, 0, w, w); poly(g, [[w / 2, w * 0.1], [w * 0.8, w * 0.45], [w * 0.6, w * 0.45], [w * 0.6, w * 0.9], [w * 0.4, w * 0.9], [w * 0.4, w * 0.45], [w * 0.2, w * 0.45]], '#fff'); },
  suojatie: (g, w) => {
    g.fillStyle = '#1557a8'; g.fillRect(0, 0, w, w); poly(g, [[w / 2, w * 0.1], [w * 0.92, w * 0.86], [w * 0.08, w * 0.86]], YELLOW);
    g.strokeStyle = g.fillStyle = '#111'; g.lineWidth = w * 0.06; g.lineCap = 'round'; g.beginPath(); g.arc(w * 0.51, w * 0.34, w * 0.05, 0, 7); g.fill();
    g.beginPath(); for (const [x0, y0, x1, y1] of [[0.5, 0.42, 0.49, 0.6], [0.49, 0.6, 0.4, 0.76], [0.49, 0.6, 0.6, 0.76], [0.5, 0.45, 0.4, 0.55], [0.5, 0.45, 0.61, 0.53]]) { g.moveTo(w * x0, w * y0); g.lineTo(w * x1, w * y1); } g.stroke();
  },
};
const signCanvas = (name, v) => paint(128, 128, (g, w) => SIGNS[name](g, w, v));
