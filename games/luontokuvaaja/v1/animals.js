'use strict';
// Luontokuvaaja v1: the animals' bodies. Four builders (four legs, bird, swimmer, seal) make every
// animal from the numbers in LOOKS, and pose() moves the joints by what the rules say it does.
// A body faces +z, its feet at y 0. Lengths in metres.
const LOOKS = {
  // len: half the trunk. h: the trunk's height. w, d: its half width and depth. neck: [length, angle up, radius]. head: [length, radius, muzzle radius].
  hirvi: { len: 1, h: 1.5, w: 0.33, d: 0.43, hump: 0.14, neck: [0.62, 0.5, 0.23], head: [0.66, 0.16, 0.13], leg: 0.085, col: '#4b3525', low: '#5e4531', legs: '#b5a592', ears: [0.2, 0.07], horns: 'lapio', tail: [0.12, 0.05] },
  karhu: { len: 0.72, h: 0.76, w: 0.38, d: 0.4, hump: 0.12, neck: [0.34, 0.3, 0.3], head: [0.44, 0.23, 0.1], leg: 0.14, col: '#5f4029', low: '#4d3321', legs: '#3c281a', muzzle: '#9a7a58', ears: [0.1, 0.09], tail: [0.1, 0.07] },
  kettu: { len: 0.28, h: 0.35, w: 0.1, d: 0.115, neck: [0.15, 0.6, 0.085], head: [0.25, 0.088, 0.028], leg: 0.03, col: '#d4702a', low: '#f3e6d6', legs: '#2c211c', muzzle: '#f3e6d6', ears: [0.12, 0.05], tail: [0.44, 0.085, '#ffffff'] },
  leijona: { len: 0.62, h: 0.84, w: 0.23, d: 0.28, neck: [0.32, 0.5, 0.2], head: [0.38, 0.18, 0.11], leg: 0.085, col: '#cf9c56', low: '#e6c48c', ears: [0.09, 0.07], mane: '#7a4520', tail: [0.75, 0.03, '#5a3418'] },
  norsu: { len: 1.05, h: 1.95, w: 0.76, d: 0.84, neck: [0.4, 0.3, 0.55], head: [0.55, 0.5, 0.3], leg: 0.25, col: '#8d8a8c', low: '#7d7a7c', ears: null, trunk: true, tail: [0.7, 0.04, '#3a3638'] },
  kirahvi: { len: 0.72, h: 2.35, w: 0.32, d: 0.4, slope: 0.16, neck: [2, 1.1, 0.2], head: [0.52, 0.14, 0.09], leg: 0.095, col: '#e6c184', low: '#f0dcb4', legs: '#ead2a4', spots: ['#9a5c2a', 5, 0.02], ears: [0.17, 0.05], horns: 'nupit', tail: [0.8, 0.025, '#2c1c10'] },
  seepra: { len: 0.66, h: 1.08, w: 0.28, d: 0.32, neck: [0.56, 0.72, 0.17], head: [0.5, 0.13, 0.085], leg: 0.065, col: '#f6f3ec', low: '#f6f3ec', stripes: '#1e1b1b', muzzle: '#2b2626', ears: [0.16, 0.05], crest: '#1e1b1b', tail: [0.5, 0.03, '#1e1b1b'] },
  jaguaari: { len: 0.58, h: 0.62, w: 0.19, d: 0.21, neck: [0.26, 0.35, 0.16], head: [0.32, 0.15, 0.095], leg: 0.075, col: '#dc9c3c', low: '#f2e2c0', spots: ['#33200f', 15, 0.28], ears: [0.07, 0.06], tail: [0.65, 0.04, '#2a1a0c'] },
  kaimaani: { len: 0.5, h: 0.19, w: 0.22, d: 0.13, neck: [0.2, 0, 0.16], head: [0.5, 0.14, 0.085], leg: 0.05, col: '#4f5a35', low: '#c9c48e', ears: null, flat: true, ridge: '#3a4427', tail: [1.05, 0.14] },
  muurahaiskarhu: { len: 0.5, h: 0.6, w: 0.19, d: 0.24, neck: [0.26, 0, 0.15], head: [0.66, 0.1, 0.025], leg: 0.085, col: '#6a5f55', low: '#2b2522', band: '#1d1917', ears: [0.05, 0.04], tail: [0.9, 0.2] },
  kameli: { len: 0.82, h: 1.55, w: 0.33, d: 0.4, hump: 0.62, neck: [1, 0.72, 0.16], head: [0.48, 0.125, 0.09], leg: 0.08, col: '#c89a62', low: '#d8b07c', ears: [0.1, 0.04], tail: [0.5, 0.03, '#6a4826'] },
  fennekki: { len: 0.18, h: 0.23, w: 0.072, d: 0.08, neck: [0.1, 0.7, 0.058], head: [0.17, 0.068, 0.018], leg: 0.02, col: '#ecc890', low: '#fff3dc', ears: [0.19, 0.06], tail: [0.28, 0.05, '#3a2a1c'] },
  gaselli: { len: 0.4, h: 0.7, w: 0.14, d: 0.17, neck: [0.4, 0.9, 0.075], head: [0.27, 0.07, 0.035], leg: 0.028, col: '#c98d4e', low: '#fbf3e6', band: '#5a3a20', ears: [0.14, 0.035], horns: 'sarvet', tail: [0.14, 0.025, '#2a1a0c'] },
  // leg: how long. body: [half length, radius]. up: how upright. neck: [length, radius]. bill: [length, radius, colour]. wing: [length, width, colour, tip].
  kurki: { leg: 0.64, body: [0.3, 0.14], up: 0.2, neck: [0.5, 0.04], skull: 0.055, bill: [0.15, 0.02, '#8a8f80'], wing: [0.85, 0.3, '#a9b0b8', '#2c2f36'], col: '#b4bac1', low: '#a3a9b0', neckCol: '#2c2f36', cap: '#c8342c', legCol: '#2f2f33' },
  tukaani: { leg: 0.07, body: [0.17, 0.085], up: 0.85, neck: [0.06, 0.07], skull: 0.078, bill: [0.21, 0.045, '#ff9a22'], wing: [0.32, 0.15, '#17171c', '#17171c'], col: '#1a1a20', low: '#1a1a20', neckCol: '#fdf6e4', legCol: '#4c7ab0', ring: '#3fa0e0', tailFeathers: 0.2 },
  strutsi: { leg: 1.2, body: [0.5, 0.36], up: 0.08, neck: [1, 0.055], skull: 0.09, bill: [0.13, 0.035, '#c79a76'], wing: [0.62, 0.45, '#1c1a1c', '#ffffff'], col: '#1f1d1f', low: '#2b282a', neckCol: '#d3a58c', legCol: '#d3a58c', thick: 0.05, tailFeathers: 0.3 },
  pingviini: { leg: 0.06, body: [0.46, 0.2], up: 1.45, neck: [0.06, 0.1], skull: 0.105, bill: [0.12, 0.018, '#3a3030'], wing: [0.42, 0.12, '#20242e', '#20242e'], col: '#232833', low: '#fbfaf4', neckCol: '#f2b632', legCol: '#25222a', hood: '#16181f' },
  liitaja: { leg: 0.24, body: [0.38, 0.18], up: 0.22, neck: [0.2, 0.08], skull: 0.1, bill: [0.18, 0.035, '#f2b8a0'], wing: [1.6, 0.26, '#f4f4f2', '#23252b'], col: '#ffffff', low: '#ffffff', neckCol: '#ffffff', legCol: '#e0a898', tailFeathers: 0.14 },
};

function makeZoo(T) {
  const mat = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide });
  const BALL = new T.SphereGeometry(1, 10, 8), CONE = new T.ConeGeometry(1, 1, 8), BOX = new T.BoxGeometry(1, 1, 1), C = new T.Color();
  // Many shapes in one. A shape may have colours of its own.
  function fuse(parts) {
    const pos = [], nor = [], col = [], v = new T.Vector3(), M = new T.Matrix4(), N = new T.Matrix3();
    for (const { geo, color, at, rot, size } of parts) {
      M.compose(new T.Vector3(...(at || [0, 0, 0])), new T.Quaternion().setFromEuler(new T.Euler(...(rot || [0, 0, 0]))), new T.Vector3(...(size || [1, 1, 1])));
      N.getNormalMatrix(M); C.set(color || '#ffffff');
      const g = geo.index ? geo.toNonIndexed() : geo, P = g.attributes.position, Q = g.attributes.normal, K = g.attributes.color;
      for (let i = 0; i < P.count; i++) {
        v.fromBufferAttribute(P, i).applyMatrix4(M); pos.push(v.x, v.y, v.z);
        v.fromBufferAttribute(Q, i).applyMatrix3(N).normalize(); nor.push(v.x, v.y, v.z);
        if (K) col.push(K.getX(i), K.getY(i), K.getZ(i)); else col.push(C.r, C.g, C.b);
      }
    }
    const out = new T.BufferGeometry();
    for (const [k, a] of [['position', pos], ['normal', nor], ['color', col]]) out.setAttribute(k, new T.Float32BufferAttribute(a, 3));
    return out;
  }
  // A smooth tube along z through [z, y, half width, half height]. paint(k along, down -1..1, x, y, z) gives its colour.
  function loft(spine, paint, rings = 22, seg = 14) {
    const pos = [], col = [], idx = [], n = spine.length - 1;
    const cat = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
    for (let i = 0; i <= rings; i++) {
      const k = i / rings, f = Math.min(n - 1e-6, k * n), j = Math.floor(f), t = f - j;
      const at = m => cat(spine[Math.max(0, j - 1)][m], spine[j][m], spine[j + 1][m], spine[Math.min(n, j + 2)][m], t);
      const z = at(0), y = at(1), rx = Math.max(0.001, at(2)), ry = Math.max(0.001, at(3));
      for (let s = 0; s <= seg; s++) {
        const a = Math.PI + s / seg * TAU, px = Math.sin(a) * rx, py = y + Math.cos(a) * ry;
        pos.push(px, py, z); C.set(typeof paint === 'string' ? paint : paint(k, -Math.cos(a), px, py, z)); col.push(C.r, C.g, C.b);
        if (i < rings && s < seg) { const q = i * (seg + 1) + s; idx.push(q, q + 1, q + seg + 1, q + 1, q + seg + 2, q + seg + 1); }
      }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
    // The seam under the belly is two rows of points: give both the same normal.
    const N = g.attributes.normal;
    for (let i = 0; i <= rings; i++) { const p = i * (seg + 1), q = p + seg, x = N.getX(p) + N.getX(q), y = N.getY(p) + N.getY(q), z = N.getZ(p) + N.getZ(q), l = Math.hypot(x, y, z) || 1; for (const w of [p, q]) N.setXYZ(w, x / l, y / l, z / l); }
    return g;
  }
  // A thin blade (a wing, a fin, a fluke) out along x: [length, width at the root, width at the tip, sweep back, thickness].
  function blade([len, w0, w1, sweep, thick], paint) {
    const g = loft([[0, 0, w0 / 2, thick], [len * 0.5, 0, lerp(w0, w1, 0.35) / 2, thick * 0.8], [len * 0.9, 0, w1 / 2, thick * 0.5], [len, 0, w1 / 5, thick * 0.3]], paint, 10, 8);
    const P = g.attributes.position; for (let i = 0; i < P.count; i++) P.setXYZ(i, P.getZ(i), P.getY(i), P.getX(i) - sweep * (P.getZ(i) / len) ** 1.5);
    g.index.array.reverse(); g.computeVertexNormals();
    return g;
  }
  const ball = (color, at, size, rot) => ({ geo: BALL, color, at, size: typeof size === 'number' ? [size, size, size] : size, rot });
  const cone = (color, at, size, rot) => ({ geo: CONE, color, at, size, rot });
  const eyes = (x, y, z, r) => [-1, 1].flatMap(s => [ball('#15110f', [s * x, y, z], r), ball('#ffffff', [s * (x + r * 0.55), y + r * 0.45, z + r * 0.5], r * 0.3)]);
  const noise = (x, y, z) => Math.sin(x * 1.7 + y * 2.3) + Math.sin(y * 1.9 - z * 2.1 + 1.3) + Math.sin(z * 2.7 + x * 1.3 + 4);
  const part = (to, geo, at = [0, 0, 0]) => { const o = new T.Group(); o.position.set(...at); if (geo) { const m = new T.Mesh(geo, mat); m.castShadow = true; o.add(m); } to.add(o); return o; };

  // ---- Four legs ----
  function quad(L, root) {
    const J = { legs: [] }, { len, h, w, d, low, col } = L, [nl, na, nr] = L.neck, [hl, hr, hm] = L.head, hump = L.hump || 0, slope = L.slope || 0;
    const coat = (big = 1) => (k, down, x, y, z) => {
      if (L.stripes && Math.sin((z + Math.abs(y) * 0.15 * big) * 30 / big) > 0.05) return L.stripes;
      if (L.spots && down < 0.75 && noise(x * L.spots[1], y * L.spots[1], z * L.spots[1]) > L.spots[2]) return L.spots[0];
      if (L.band && down > 0.1 && down < 0.5) return L.band;
      if (L.ridge && down < -0.7 && Math.sin(z * 60) > 0) return L.ridge;
      return down > 0.55 ? low : col;
    };
    J.body = part(root, null, [0, h, -len * 0.7]);   // it rears about the hind hips
    const trunk = loft([[-len, 0.02, 0.01, 0.01], [-len * 0.93, 0, w * 0.6, d * 0.62], [-len * 0.6, 0, w * 0.96, d * 0.92], [-len * 0.15, hump * (L.hump > 0.4 ? 0.8 : 0.1), w, d * 0.95 + hump * (L.hump > 0.4 ? 0.55 : 0)], [len * 0.3, hump * 0.4 + slope * 0.5, w, d + hump * 0.15], [len * 0.7, hump * 0.35 + slope, w * 0.9, d * 0.94], [len * 0.98, slope, w * 0.45, d * 0.55], [len * 1.06, slope, 0.01, 0.01]], coat(), 34, 16);
    const shape = part(J.body, trunk, [0, 0, len * 0.7]);
    J.neck = part(shape, loft([[-nr * 0.5, -nr * 0.25, nr * 0.85, nr * 1.15], [nl * 0.3, 0, nr * 0.8, nr], [nl * 0.75, 0, nr * 0.62, nr * 0.72], [nl, 0, nr * 0.55, nr * 0.6], [nl + nr * 0.45, 0, 0.01, 0.01]], coat(0.8), L.neck[0] > 1.5 ? 30 : 20, 12), [0, d * 0.3 + slope, len * 0.84]);
    if (L.crest) part(J.neck, fuse([{ geo: BOX, color: L.crest, at: [0, nr * 0.95, nl * 0.5], size: [0.035, nr * 0.7, nl * 1.05] }]));
    if (L.mane) part(J.neck, fuse([...Array(11)].map((_, i) => { const a = i / 11 * TAU; return ball(i % 2 ? L.mane : '#8f5526', [Math.sin(a) * nr * 1.05, Math.cos(a) * nr * 1.15, nl * 0.62], [nr * 0.72, nr * 0.78, nr * 1.05]); })));
    // The head: the skull and the upper jaw, and the lower jaw that opens.
    const top = L.muzzle || col, head = [{ geo: loft([[-hr * 0.9, 0, 0.01, 0.01], [-hr * 0.5, 0.01, hr * 0.78, hr * 0.8], [hr * 0.35, 0, hr * 0.86, hr * 0.84], [hl * 0.55, -hr * 0.16, lerp(hr, hm, 0.65), lerp(hr, hm, 0.75) * 0.8], [hl * 0.92, -hr * 0.3, hm, hm * 0.8], [hl, -hr * 0.3, 0.01, 0.01]], (k, down, x, y, z) => k > 0.72 ? top : coat(0.45)(k, down, x, y, z), 16, 12) }];
    head.push(ball(L.flat ? col : '#1d1614', [0, -hr * 0.2, hl * 0.97], [hm * 0.5, hm * 0.38, hm * 0.3]), ...eyes(hr * 0.72, hr * 0.32, hr * (L.flat ? 0.3 : 0.55), Math.max(0.011, hr * 0.13)));
    if (L.ears) for (const s of [-1, 1]) head.push(cone(col, [s * hr * 0.62, hr * 0.75 + L.ears[0] * 0.4, -hr * 0.25], [L.ears[1], L.ears[0], L.ears[1] * 0.45], [0, 0, -s * 0.35]), cone('#d9a58c', [s * hr * 0.64, hr * 0.72 + L.ears[0] * 0.38, -hr * 0.25 + L.ears[1] * 0.28], [L.ears[1] * 0.6, L.ears[0] * 0.75, L.ears[1] * 0.3], [0, 0, -s * 0.35]));
    if (L.horns === 'lapio') for (const s of [-1, 1]) {
      const palm = fuse([{ geo: blade([0.55, 0.12, 0.4, 0.05, 0.03], '#b99a6c') }, ...[0, 1, 2, 3].map(i => cone('#d6bd92', [0.16 + i * 0.12, 0, 0.13 + i * 0.03], [0.026, 0.24, 0.026], [Math.PI / 2, 0, -0.25 - i * 0.12]))]);
      head.push({ geo: palm, at: [s * 0.07, 0.15, -0.05], rot: [-1, 0, s * 0.4], size: [s, 1, 1] });
    }
    if (L.horns === 'nupit') for (const s of [-1, 1]) head.push({ geo: BOX, color: '#8a5a2c', at: [s * 0.055, 0.19, -0.05], size: [0.035, 0.16, 0.035] }, ball('#2c1c10', [s * 0.055, 0.28, -0.05], 0.032));
    if (L.horns === 'sarvet') for (const s of [-1, 1]) head.push(cone('#2f261f', [s * 0.035, 0.18, -0.06], [0.016, 0.28, 0.016], [-0.35, 0, -s * 0.14]));
    if (L.trunk) for (const s of [-1, 1]) head.push({ geo: loft([[0, 0, 0.055, 0.055], [0.35, -0.06, 0.05, 0.05], [0.75, 0.06, 0.012, 0.012]], '#f4ead2', 8, 8), at: [s * 0.22, -0.34, 0.28], rot: [0.35, s * 0.15, 0] }, { geo: loft([[0, 0, 0.03, 0.35], [0.25, 0.02, 0.035, 0.52], [0.55, -0.05, 0.03, 0.44], [0.72, -0.1, 0.01, 0.1]], '#7f7b7d', 10, 10), at: [s * 0.4, 0.02, -0.02], rot: [0, s * 1.95, 0] });
    J.head = part(J.neck, fuse(head), [0, 0, nl]);
    if (!L.trunk) J.jaw = part(J.head, fuse([{ geo: loft([[0, 0, hr * 0.5, hr * 0.28], [hl * 0.45, 0, hm * 0.85, hm * 0.36], [hl * 0.68, 0, hm * 0.6, hm * 0.26], [hl * 0.74, 0, 0.005, 0.005]], low === '#2b2522' ? col : low, 8, 8) }, ball('#b5343a', [0, hm * 0.28, hl * 0.35], [hm * 0.55, hm * 0.14, hl * 0.3]), ...[-1, 1].map(s => cone('#ffffff', [s * hm * 0.42, hm * 0.5, hl * 0.6], [hm * 0.13, hm * 0.5, hm * 0.13]))]), [0, -hr * 0.52, hl * 0.16]);
    if (L.trunk) { J.trunk = []; let at = J.head; for (let i = 0; i < 7; i++) { const r = 0.17 - i * 0.017; at = part(at, loft([[-r * 0.5, 0, r * 0.7, r * 0.7], [0, 0, r, r], [0.27, 0, r * 0.9, r * 0.9], [0.31, 0, r * 0.3, r * 0.3]], '#87848a', 6, 10), i ? [0, 0, 0.26] : [0, -0.18, 0.4]); J.trunk.push(at); } }
    // Legs of two pieces: [front or hind, side].
    for (const [f, s] of [[1, -1], [1, 1], [-1, -1], [-1, 1]]) {
      const y = -d * 0.25, full = h + y + (f > 0 ? slope : 0), r = L.leg, leg = part(f > 0 ? shape : root, loft([[-full * 0.1, 0, r * 1.5, r * (f > 0 ? 1.7 : 2.3)], [full * 0.15, 0, r * 1.4, r * (f > 0 ? 1.5 : 2)], [full * 0.42, 0, r, r * 1.05], [full * 0.53, 0, r * 0.9, r * 0.9]], L.stripes || L.spots ? coat(0.6) : col, 12, 10), f > 0 ? [s * w * 0.62, y + slope, len * 0.68] : [s * w * 0.62, h + y, -len * 0.72]);
      const shin = part(leg, fuse([{ geo: loft([[-r * 0.4, 0, r * 0.9, r * 0.9], [full * 0.2, 0, r * 0.72, r * 0.72], [full * 0.42, 0, r * 0.7, r * 0.72], [full * 0.47, 0, r * 0.9, r]], L.stripes ? coat(0.5) : L.legs || col, 10, 8) }, { geo: BALL, color: L.hoof || '#2a211c', at: [0, r * 0.35, full * 0.49 - r * 0.15], size: [r * 1.05, r * 1.45, r * 0.55] }]), [0, 0, full * 0.5]);
      J.legs.push({ hip: leg, shin, f, s, splay: L.flat ? 0.9 : 0 });
    }
    const [tl, tr, tip] = L.tail, fat = tr > 0.1 || tl < 0.5;
    J.tail = part(J.body, fuse([{ geo: loft(fat ? [[0, 0, tr * 0.7, tr * 0.7], [tl * 0.35, 0, tr, tr * (L.flat ? 0.8 : 1.25)], [tl * 0.75, 0, tr * 0.6, tr * 0.7], [tl, 0, 0.005, 0.005]] : [[0, 0, tr, tr], [tl * 0.6, 0, tr * 0.7, tr * 0.7], [tl, 0, tr * 0.5, tr * 0.5]], k => tip && k > 0.72 ? tip : col, 12, 8) }, ...(fat ? [] : [ball(tip || col, [0, 0, tl], [tr * 1.7, tr * 1.7, tl * 0.14])])]), [0, d * (L.flat ? 0 : 0.3), -len * 0.22]);
    return J;
  }

  // ---- Birds ----
  function bird(L, root) {
    const J = { legs: [], wings: [] }, [bl, br] = L.body, [nl, nr] = L.neck, [wl, ww, wc, wt] = L.wing, tall = L.up > 1, y = L.leg + (tall ? bl * 0.95 : br * 0.9);
    J.body = part(root, null, [0, y, 0]);
    const shape = part(J.body, loft([[-bl, tall ? 0 : 0.02, 0.01, 0.01], [-bl * 0.7, 0, br * 0.55, br * 0.5], [-bl * 0.1, 0, br, br], [bl * 0.5, 0, br * 0.85, br * 0.88], [bl * 0.9, br * 0.2, nr * 1.15, nr * 1.15], [bl, br * 0.25, 0.01, 0.01]], (k, down) => down > (tall ? -0.25 : 0.45) ? L.low : k > 0.9 ? L.neckCol : L.col, 20, 14));
    if (L.tailFeathers) part(shape, fuse([-1, 0, 1].map(i => ({ geo: BOX, color: i ? L.col : wt, at: [i * br * 0.3, 0, -bl - L.tailFeathers * 0.35], size: [br * 0.45, 0.012, L.tailFeathers], rot: [0, -i * 0.25, 0] }))));
    shape.rotation.x = -L.up; J.up = L.up;
    J.neck = part(shape, loft([[-nr, 0, nr, nr], [nl * 0.5, 0, nr * 0.85, nr * 0.85], [nl, 0, nr * 0.8, nr * 0.8]], L.neckCol, 10, 10), [0, br * 0.2, bl * 0.9]);
    const s0 = L.skull, [il, ir, ic] = L.bill;
    const head = [ball(L.hood || (L.cap ? '#e8eaea' : L.ring ? '#17171c' : L.neckCol), [0, 0, 0], [s0 * 0.86, s0 * 0.9, s0 * 1.1]), ...eyes(s0 * 0.74, s0 * 0.2, s0 * 0.45, s0 * 0.17), { geo: loft([[0, 0, ir, ir], [il * 0.5, L.ring ? 0.012 : 0, ir * 0.85, ir * (L.ring ? 1.1 : 0.8)], [il * 0.95, L.ring ? -0.02 : 0, ir * 0.35, ir * 0.35], [il, L.ring ? -0.035 : 0, 0.002, 0.002]], k => L.ring && k > 0.8 ? '#241a18' : ic, 8, 8), at: [0, -s0 * 0.1, s0 * 0.75] }];
    if (L.cap) head.push(ball(L.cap, [0, s0 * 0.6, 0.01], [s0 * 0.5, s0 * 0.4, s0 * 0.6]));
    if (L.ring) for (const s of [-1, 1]) head.splice(1, 0, ball(L.ring, [s * s0 * 0.66, s0 * 0.2, s0 * 0.43], [s0 * 0.2, s0 * 0.34, s0 * 0.34]));
    J.head = part(J.neck, fuse(head), [0, 0, nl]);
    for (const s of [-1, 1]) {
      const wing = part(shape, null, [s * br * 0.72, br * 0.45, bl * 0.35]), m = part(wing, blade([wl, ww, ww * 0.4, wl * 0.18, 0.018 + br * 0.05], k => k > 0.68 ? wt : wc)); m.scale.x = s;
      J.wings.push({ o: wing, m, s });
      const t = L.thick || Math.max(0.012, br * 0.1), leg = part(root, loft([[-br * 0.3, 0, t * 2, t * 2], [L.leg * 0.35, 0, t * 1.1, t * 1.1], [L.leg * 0.55, 0, t, t]], L.leg > 0.5 && L.thick ? L.legCol : L.leg > 0.5 ? L.col : L.legCol, 8, 8), [s * br * 0.42, L.leg, 0]);
      const shin = part(leg, fuse([{ geo: loft([[0, 0, t, t], [L.leg * 0.48, 0, t * 0.8, t * 0.8]], L.legCol, 4, 6) }, { geo: BOX, color: L.legCol, at: [0, br * 0.22, L.leg * 0.48], size: [br * 0.35, br * 0.75, t] }]), [0, 0, L.leg * 0.5]);
      J.legs.push({ hip: leg, shin, f: 1, s, splay: 0 });
    }
    J.fold = Math.min(1, (bl * 1.9) / wl);
    return J;
  }

  // ---- Swimmers, and the seal on the ice ----
  function fish(id, root) {
    const J = { legs: [], fins: [] }, B = J.body = part(root), fin = (geo, at, s, flap = 1) => { const o = part(B, null, at), m = part(o, geo); m.scale.x = s; J.fins.push({ o, s, flap }); return o; };
    const upright = (geo, at, rot = 0) => { const o = part(B, geo, at); o.rotation.set(0, rot, Math.PI / 2); return o; };
    if (id === 'vuokkokala') {
      B.position.y = 0.1;
      part(B, loft([[-0.13, 0, 0.008, 0.02], [-0.08, 0, 0.02, 0.045], [0, 0, 0.038, 0.075], [0.08, 0, 0.034, 0.06], [0.14, 0, 0.004, 0.01]], k => (k > 0.66 && k < 0.78) || (k > 0.4 && k < 0.53) || k < 0.14 ? '#ffffff' : '#ff7a1c', 24, 12));
      part(B, fuse(eyes(0.03, 0.018, 0.1, 0.011)));
      upright(blade([0.055, 0.12, 0.05, 0.02, 0.004], '#ff8f3a'), [0, 0.06, 0.02]);
      J.tail = part(B, null, [0, 0, -0.12]); for (const s of [-1, 1]) { const o = part(J.tail, blade([0.07, 0.03, 0.06, 0.06, 0.004], k => k > 0.7 ? '#201a1a' : '#ff8f3a')); o.rotation.z = s * Math.PI / 2; }
      for (const s of [-1, 1]) fin(blade([0.07, 0.05, 0.05, 0.02, 0.004], '#ff8f3a'), [s * 0.033, -0.015, 0.04], s, 3);
    } else if (id === 'kilpikonna') {
      B.position.y = 0.2; const skin = '#7f9a62';
      part(B, loft([[-0.6, 0, 0.02, 0.02], [-0.45, 0, 0.26, 0.1], [-0.05, 0.02, 0.45, 0.2], [0.3, 0.02, 0.4, 0.17], [0.5, 0, 0.14, 0.08], [0.54, 0, 0.01, 0.01]], (k, down, x, y, z) => down > 0.2 ? '#e8dca4' : Math.abs(Math.sin(z * 9)) < 0.17 || Math.abs(Math.abs(x) - 0.17) < 0.03 ? '#d8b868' : '#6b4a24', 30, 22));
      J.neck = part(B, loft([[-0.1, 0, 0.09, 0.08], [0.1, 0, 0.08, 0.07], [0.2, 0.02, 0.1, 0.09], [0.32, 0, 0.05, 0.05], [0.35, 0, 0.005, 0.005]], (k, down, x, y, z) => noise(x * 30, y * 30, z * 30) > 0.3 ? '#4f6a3c' : skin, 14, 10), [0, 0.01, 0.48]);
      part(J.neck, fuse(eyes(0.075, 0.045, 0.24, 0.02)));
      for (const s of [-1, 1]) { const spot = (k, down, x, y, z) => noise(x * 22, y * 22, z * 22) > 0.4 ? '#4f6a3c' : skin; fin(blade([0.62, 0.22, 0.12, 0.3, 0.022], spot), [s * 0.3, -0.02, 0.28], s); fin(blade([0.28, 0.16, 0.12, 0.16, 0.018], spot), [s * 0.24, -0.02, -0.4], s, 0.5); }
    } else if (id === 'rausku') {
      B.position.y = 0.3;
      part(B, loft([[-0.75, 0, 0.03, 0.03], [-0.3, 0, 0.3, 0.13], [0.3, 0, 0.42, 0.17], [0.62, 0, 0.36, 0.1], [0.68, 0, 0.3, 0.04]], (k, down) => down > 0.15 ? '#f2f6f8' : '#27313f', 18, 14));
      part(B, fuse(eyes(0.42, 0, 0.5, 0.035)));
      for (const s of [-1, 1]) { fin(blade([1.35, 1.05, 0.14, 0.55, 0.05], (k, down) => down > 0.1 ? '#eef3f6' : k > 0.35 && k < 0.5 ? '#5b6a7c' : '#27313f'), [s * 0.28, 0, 0.1], s, 1.4); const horn = part(B, loft([[0, 0, 0.03, 0.08], [0.3, -0.04, 0.02, 0.05]], '#27313f', 4, 8), [s * 0.3, -0.02, 0.6]); horn.rotation.y = -s * 0.15; }
      J.tail = part(B, null, [0, 0, -0.7]); part(J.tail, loft([[-1, 0, 0.005, 0.005], [0, 0, 0.025, 0.025]], '#27313f', 4, 6));
    } else {
      const whale = id === 'valas', k0 = whale ? 4.3 : 1, top = whale ? '#2c3542' : '#7d8f9c', under = whale ? '#dfe7ec' : '#f4f8f8';
      B.position.y = whale ? 0.8 : 0.3; J.pitchFin = whale;
      const r = whale ? 0.24 : 0.155, mouth = (k, down, x, y, z) => down > (whale ? 0.3 : 0.25) ? (whale && k > 0.5 && Math.sin(Math.atan2(x, -y) * 26) > 0.5 ? '#9fb0bc' : under) : top;
      part(B, loft([[-1, 0, 0.025, 0.03], [-0.7, 0, 0.07, 0.08], [-0.2, 0, r * 0.95, r], [0.3, 0, r, r * 1.05], [0.7, 0.01, r * 0.82, r * 0.72], [0.95, 0.03, r * 0.4, r * 0.28], [1.02, 0.03, 0.005, 0.005]].map(p => p.map(v => v * k0)), mouth, 30, 18));
      part(B, fuse(eyes(r * (whale ? 0.86 : 0.66) * k0, (whale ? -0.02 : 0.05) * k0, 0.72 * k0, (whale ? 0.022 : 0.02) * k0)));
      J.jaw = part(B, fuse([{ geo: loft([[0, 0, r * 0.66, r * 0.4], [0.2, 0, r * 0.52, r * 0.3], [0.34, 0.015, 0.01, 0.01]].map(p => p.map(v => v * k0)), whale ? '#9fb0bc' : under, 8, 12) }, ...(whale ? [] : [ball('#8a2430', [0, 0.03, 0.12], [0.08, 0.02, 0.14]), ...[-3, -2, -1, 1, 2, 3].map(i => cone('#ffffff', [i * 0.022, 0.05, 0.27 - Math.abs(i) * 0.028], [0.012, 0.05, 0.012]))])]), [0, -r * 0.5 * k0, 0.58 * k0]);
      upright(blade([0.26, 0.24, 0.05, 0.16, 0.014].map(v => v * k0 * (whale ? 0.4 : 1)), whale ? top : k => k > 0.75 ? '#2c343c' : top), [0, r * 0.9 * k0, (whale ? -0.35 : 0.12) * k0]);
      for (const s of [-1, 1]) fin(blade([whale ? 0.62 : 0.42, 0.2, 0.05, 0.2, 0.016].map(v => v * k0), whale ? (k, down) => noise(k * 9, 0, 0) > 0.8 ? top : under : k => k > 0.8 ? '#2c343c' : top), [s * r * 0.75 * k0, -r * 0.45 * k0, 0.3 * k0], s, whale ? 0.8 : 0.35);
      J.tail = part(B, null, [0, 0, -0.96 * k0]);
      for (const s of [-1, 1]) { const o = part(J.tail, blade([s > 0 || whale ? 0.34 : 0.2, 0.14, 0.06, 0.22, 0.014].map(v => v * k0), whale ? top : k => k > 0.8 ? '#2c343c' : top)); if (whale) o.scale.x = s; else o.rotation.z = s * Math.PI / 2; }
    }
    return J;
  }
  function seal(root) {
    const J = { legs: [], fins: [] }, B = J.body = part(root, null, [0, 0.28, 0]), fur = (k, down, x, y, z) => down > 0.45 ? '#cfd3d4' : noise(x * 9, y * 9, z * 9) > 0.9 ? '#d3d6d6' : '#6f7780';
    part(B, loft([[-1.05, -0.17, 0.05, 0.04], [-0.8, -0.14, 0.14, 0.12], [-0.3, -0.02, 0.34, 0.27], [0.2, 0.01, 0.38, 0.3], [0.6, 0, 0.26, 0.23], [0.8, 0, 0.05, 0.05]], fur, 28, 16));
    J.neck = part(B, loft([[-0.15, 0, 0.24, 0.22], [0.15, 0.02, 0.17, 0.16], [0.35, 0.02, 0.15, 0.14], [0.47, 0, 0.09, 0.075], [0.52, 0, 0.01, 0.01]], fur, 14, 12), [0, 0.02, 0.6]);
    J.head = part(J.neck, fuse([...eyes(0.1, 0.07, 0.07, 0.032), ball('#1d1a1c', [0, 0.01, 0.2], [0.035, 0.025, 0.02])]), [0, 0, 0.32]);
    J.jaw = part(J.head, fuse([{ geo: loft([[-0.02, 0, 0.09, 0.04], [0.12, 0, 0.06, 0.03], [0.17, 0, 0.005, 0.005]], '#b8bec2', 6, 8) }, ball('#c8606a', [0, 0.02, 0.07], [0.05, 0.014, 0.07])]), [0, -0.07, 0.02]);
    for (const s of [-1, 1]) { const o = part(B, null, [s * 0.3, -0.16, 0.3]), m = part(o, blade([0.32, 0.17, 0.1, 0.12, 0.02], '#5b636c')); m.scale.x = s; J.fins.push({ o, s, flap: 0.3 }); }
    J.tail = part(B, null, [0, -0.17, -1]); for (const s of [-1, 1]) { const o = part(J.tail, blade([0.3, 0.1, 0.12, 0.05, 0.016], '#5b636c')); o.rotation.y = s > 0 ? 1.25 : Math.PI - 1.25; }
    return J;
  }

  const cache = {};
  function make(id) {
    const kind = ANIMALS[id].body, build = () => { const root = new T.Group(), J = kind === 'quad' ? quad(LOOKS[id], root) : kind === 'bird' ? bird(LOOKS[id], root) : kind === 'seal' ? seal(root) : fish(id, root); J.root = root; J.id = id; J.kind = kind; J.now = {}; return J; };
    // The same geometry serves every animal of its kind: a second one only takes new joints.
    const first = cache[id], J = build();
    if (first) { const mine = [], old = []; J.root.traverse(o => o.isMesh && mine.push(o)); first.root.traverse(o => o.isMesh && old.push(o)); mine.forEach((m, i) => { m.geometry.dispose(); m.geometry = old[i].geometry; }); } else cache[id] = J;
    return J;
  }

  // ---- Movement: every joint eases toward where the act wants it ----
  function pose(J, q, clock, dt, watcher) {
    const A = q.A, L = LOOKS[J.id], n = J.now, moving = q.go > 0, run = q.act === 'flee', on = q.act === 'special', k = on ? smooth(0, 0.45, q.t) * (1 - smooth(MOMENT - 0.45, MOMENT, q.t)) : 0;
    const ease = (key, to, speed = 6) => n[key] = key in n ? n[key] + (to - n[key]) * Math.min(1, dt * speed) : to;
    const alert = q.alarm > 0.3 && !run && !on, sp = A.special, is = name => on && sp === name ? k : 0, roar = is('karjaisu'), rear = is('pystyyn'), bow = is('kumarrus'), dance = is('tanssi'), trunk = is('karsa'), leap = is('loikka');
    const beat = q.way * (J.kind === 'bird' ? 3.2 / (L.leg + 0.25) : L ? (run ? 2.6 : 3.4) / (L.h + 0.1) : 2.4), stride = ease('stride', moving ? (run ? 0.75 : 0.42) : 0, 8), air = ease('air', q.air && moving ? 1 : 0, 7);
    J.root.position.set(q.x, q.y + rise(q) * (sp === 'pystyyn' ? 0 : 1) + Math.abs(Math.sin(clock * 6)) * dance * A.tall * 0.1, q.z); J.root.rotation.set(0, q.yaw, 0);
    const see = watcher && alert ? clamp(wrap(Math.atan2(watcher.x - q.x, watcher.z - q.z) - q.yaw), -1.3, 1.3) : 0, turn = ease('turn', see + (q.act === 'idle' && !alert && !q.eat ? Math.sin(clock * 0.5 + q.way + q.home[0]) * 0.5 : 0), 5);
    if (J.kind === 'quad') {
      const [nl, na] = L.neck, grazing = ease('graze', q.act === 'idle' && q.eat && !alert && !L.flat ? 1 : 0, 3), down = Math.max(grazing, bow);
      // The neck hangs low enough for the muzzle to meet the ground.
      const reachDown = -Math.asin(clamp((L.h + L.d * 0.3 - L.head[0] * 0.5) / (nl + 0.15), 0.1, 1)) * (L.neck[0] > 0.5 ? 1 : 0.75), up = lerp(na, reachDown, down) + roar * 0.3 + rear * 0.25 - run * 0.25 + (alert ? 0.12 : 0);
      J.neck.rotation.set(-ease('neck', up, 7), turn * 0.45, 0, 'YXZ');
      J.head.rotation.set(up + (L.flat ? 0 : 0.28) + down * 0.75 - roar * 0.55, turn * 0.55, roar * Math.sin(clock * 9) * 0.06, 'YXZ');
      if (J.jaw) J.jaw.rotation.x = 0.06 + roar * 0.75 + rear * 0.3 + grazing * (0.1 + Math.sin(clock * 9) * 0.08);
      if (L.flat) J.head.rotation.x -= roar * 0.35;
      J.body.rotation.x = -rear * 1.05 + leap * Math.cos(q.t / MOMENT * Math.PI * 8) * -0.35 + (run ? Math.sin(beat) * 0.07 : 0);
      J.body.position.y = L.h + Math.sin(clock * 1.7 + q.home[1]) * L.d * 0.012 + Math.abs(Math.sin(beat)) * stride * L.h * 0.06 - bow * 0.1;
      for (const g of J.legs) {
        const ph = beat + (run ? (g.f > 0 ? 0 : 2.2) + g.s * 0.3 : (g.f * g.s > 0 ? 0 : Math.PI)), sw = Math.sin(ph) * stride, tuck = Math.max(0, Math.cos(ph)) * stride * 1.1;
        let hip = sw, knee = g.f > 0 ? tuck : -tuck * 0.4 + tuck, side = g.splay * g.s;
        if (g.f > 0) { hip = lerp(hip, -0.5 + Math.sin(clock * 7 + g.s) * 0.18, rear); knee += rear * 0.9; side += g.s * (rear * (J.id === 'muurahaiskarhu' ? 0.9 : 0.12) + bow * 0.34); }
        else if (rear) hip = lerp(hip, 0.12, rear);
        if (leap) { hip = g.f * -0.35 * leap; knee = J.id === 'gaselli' ? 0 : 0.7 * leap; }
        g.hip.rotation.set(Math.PI / 2 + hip, side, 0); g.shin.rotation.set(knee, L.flat ? -side : 0, 0);
      }
      if (J.tail) J.tail.rotation.set(L.flat ? 0.1 : L.tail[1] > 0.1 ? 0.2 : L.tail[0] < 0.5 && L.tail[1] > 0.04 ? 0.35 - run * 0.4 : 1.15 - run * 0.9, Math.PI + Math.sin(clock * 1.8 + q.home[0]) * (L.flat ? 0.14 : 0.25), 0, 'YXZ');
      if (J.trunk) J.trunk.forEach((t, i) => { t.rotation.x = lerp(i ? 0.06 - grazing * 0.02 + Math.sin(clock * 1.1 + i * 0.5) * 0.05 : 1.25 - down * 0.5, i ? -0.34 : 0.35, trunk); });
    } else if (J.kind === 'bird') {
      const open = ease('open', Math.max(dance, air), 9), eat = ease('graze', q.act === 'idle' && q.eat && !alert && L.neck[0] > 0.3 ? 1 : 0, 3), flap = air ? Math.sin(clock * (L.wing[0] > 1 ? 7 : 13)) * 0.6 * air : Math.sin(clock * 8) * 0.4 * dance, tall = L.up > 1;
      J.body.rotation.set(lerp(eat * 0.5, L.up, air) - dance * 0.12, 0, tall ? Math.sin(beat) * stride * 0.28 : 0);
      J.body.position.y = L.leg + (tall ? L.body[0] * 0.95 : L.body[1] * 0.9) + Math.abs(Math.sin(beat)) * stride * 0.04;
      const na = lerp(tall ? 0.1 : 1.35 - L.up - eat * 2.1 + dance * 0.1, 0.05, air); J.neck.rotation.set(-ease('neck', na, 8), 0, 0);
      J.head.rotation.set(L.up + n.neck + eat * 0.6 - dance * (tall ? 0.7 : 0.4), turn, 0, 'YXZ');
      for (const { o, m, s } of J.wings) { o.rotation.set(tall ? open * -0.2 : 0, s * lerp(1.42, 0.05, open), s * (lerp(-0.25, 0.25, open) + flap), 'ZYX'); m.scale.set(s * lerp(J.fold, 1, open), 1, 1); }
      for (const g of J.legs) { const ph = beat + (g.s > 0 ? Math.PI : 0), st = stride * (1 - air); g.hip.rotation.set(Math.PI / 2 - Math.sin(ph) * st * (tall ? 0.5 : 1) + air * 1.25, 0, 0); g.shin.rotation.x = Math.max(0, Math.cos(ph)) * st * 1.3; }
    } else {
      const wave = clock * (run ? 7 : 2.6) * (J.pitchFin ? 0.45 : A.r < 0.3 ? 3 : 1) + q.home[0], spin = on && sp === 'voltti' ? smooth(0.1, MOMENT - 0.1, q.t) * TAU : 0, jump = is('hyppy'), land = J.kind === 'seal', amp = land ? stride * 0.3 : 0.12 + (moving ? 0.1 : 0);
      J.root.rotation.order = 'YXZ'; J.root.rotation.x = J.id === 'kilpikonna' ? 0 : -spin; J.root.rotation.z = J.id === 'kilpikonna' ? spin : 0;
      if (jump) { const p = q.t / MOMENT; J.root.rotation.x = lerp(-1.15, 1.05, smooth(0.05, 0.95, p)); J.root.rotation.z = p * 1.4; }
      if (J.tail) { if (J.pitchFin || land) J.tail.rotation.x = Math.sin(wave) * (land ? 0.1 + amp : 0.3); else J.tail.rotation.y = Math.sin(wave) * 0.45; }
      if (!J.pitchFin && !land && J.id !== 'rausku' && J.id !== 'kilpikonna') J.body.rotation.y = Math.sin(wave + 1.2) * amp * 0.6;
      if (land) { J.body.position.y = 0.28 + Math.abs(Math.sin(q.way * 5)) * stride * 0.14; J.body.rotation.x = Math.sin(q.way * 5) * stride * 0.1; J.neck.rotation.set(-ease('neck', alert ? 0.7 : 0.15 + roar * 0.95 + stride * 0.5, 5), turn * 0.7, 0, 'YXZ'); J.head.rotation.x = n.neck * 0.5 - roar * 0.4; }
      if (J.jaw) J.jaw.rotation.x = roar * 0.6 + jump * 0.12;
      for (const { o, s, flap } of J.fins) { o.rotation.z = s * (Math.sin(wave) * 0.42 * flap - 0.1 + (land ? 0.1 : 0)); if (jump) o.rotation.z = s * (0.5 + Math.sin(clock * 3) * 0.3); }
    }
  }
  return { make, pose, fuse, loft, ball, cone, mat, BALL, BOX, CONE };
}
