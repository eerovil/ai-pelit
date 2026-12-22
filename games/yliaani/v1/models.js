'use strict';
// Yliääni v1: the shapes. Each is one geometry with its colours in the vertices, so every kind is a
// single instanced draw. Things that break are in metres, feet at y 0; solid ones fill a unit box
// (x and z -0.5..0.5, y 0..1) and are stretched to the size the rules use.
function fuse(T, parts) {
  const pos = [], nor = [], col = [], C = new T.Color(), v = new T.Vector3(), M = new T.Matrix4(), N = new T.Matrix3();
  for (const { geo, color, at, rot, size } of parts) {
    M.compose(new T.Vector3(...(at || [0, 0, 0])), new T.Quaternion().setFromEuler(new T.Euler(...(rot || [0, 0, 0]))), new T.Vector3(...(size || [1, 1, 1])));
    N.getNormalMatrix(M); C.set(color);
    const g = geo.index ? geo.toNonIndexed() : geo, P = g.attributes.position, Q = g.attributes.normal;
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i).applyMatrix4(M); pos.push(v.x, v.y, v.z);
      v.fromBufferAttribute(Q, i).applyMatrix3(N).normalize(); nor.push(v.x, v.y, v.z);
      col.push(C.r, C.g, C.b);
    }
  }
  const out = new T.BufferGeometry();
  for (const [k, a] of [['position', pos], ['normal', nor], ['color', col]]) out.setAttribute(k, new T.Float32BufferAttribute(a, 3));
  return out;
}

function makeShapes(T) {
  const box = new T.BoxGeometry(1, 1, 1), ball = new T.SphereGeometry(1, 10, 7), cyl = new T.CylinderGeometry(1, 1, 1, 10);
  const cone = new T.ConeGeometry(1, 1, 8), dome = new T.SphereGeometry(1, 12, 5, 0, TAU, 0, Math.PI / 2), roof = new T.CylinderGeometry(1, 1, 1, 3), rock = new T.DodecahedronGeometry(1, 0);
  const b = (color, at, size, rot) => ({ geo: box, color, at, size, rot }), c = (geo, color, at, size, rot) => ({ geo, color, at, size, rot });
  // An arrow head on the side the jet comes from, h high from y (downward when h is negative).
  const ROW = Array.from({ length: 9 }, (_, i) => (i - 4) / 9);
  const arrow = (x, y, h) => { const p = [[-0.032, 0], [0.032, 0], [0, h]]; if (h < 0) p.reverse(); return { geo: new T.ExtrudeGeometry(new T.Shape(p.map(q => new T.Vector2(...q))), { depth: 0.12, bevelEnabled: false }), color: '#ffd23f', at: [x, y, 0.5] }; };
  const S = {
    paali: [c(cyl, '#e9bf4b', [0, 1.2, 0], [1.2, 2.2, 1.2], [0, 0, Math.PI / 2]), c(cyl, '#c7962c', [0, 1.2, 0], [0.8, 2.26, 0.8], [0, 0, Math.PI / 2])],
    lato: [b('#c23b2e', [0, 2.2, 0], [7, 4.4, 8]), c(roof, '#5a4a48', [0, 4.9, 0], [4.2, 8.6, 2.6], [-Math.PI / 2, 0, 0]), b('#ffffff', [0, 1.6, 4.05], [2.6, 3.2, 0.1]), b('#c23b2e', [0, 1.6, 4.1], [2.1, 2.7, 0.1])],
    torni: [c(cyl, '#4d9be0', [0, 9, 0], [2.6, 4, 2.6]), c(cone, '#e9574a', [0, 11.7, 0], [2.9, 1.6, 2.9]), ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z]) => b('#8b98a8', [x * 1.6, 3.6, z * 1.6], [0.35, 7.2, 0.35])), b('#ffffff', [0, 9, 0], [5.3, 0.5, 5.3], [0, 0.4, 0])],
    auto: [b('#ffffff', [0, 0.75, 0], [2.1, 0.8, 4.2]), b('#8a94a8', [0, 1.45, -0.2], [1.8, 0.7, 2.1]), ...[[-1, -1.3], [1, -1.3], [-1, 1.3], [1, 1.3]].map(([x, z]) => c(cyl, '#22242c', [x, 0.42, z], [0.42, 0.35, 0.42], [0, 0, Math.PI / 2]))],
    lasi: [b('#8fe6f5', [0, 4.5, 0], [6, 9, 6]), ...[1.5, 3.7, 5.9, 8.1].map(y => b('#ffffff', [0, y, 0], [6.2, 0.3, 6.2])), b('#f7a531', [0, 9.1, 0], [6.6, 0.5, 6.6])],
    lumiukko: [c(ball, '#ffffff', [0, 0.95, 0], [1.1, 1.05, 1.1]), c(ball, '#f4f8ff', [0, 2.2, 0], [0.8, 0.75, 0.8]), c(ball, '#ffffff', [0, 3.1, 0], [0.55, 0.55, 0.55]), c(cone, '#ff8a2b', [0, 3.1, 0.75], [0.14, 0.7, 0.14], [Math.PI / 2, 0, 0]), c(cyl, '#33304a', [0, 3.75, 0], [0.42, 0.55, 0.42]), b('#e8364f', [0, 2.65, 0], [1.3, 0.28, 1.3])],
    iglu: [c(dome, '#e4f1ff', [0, 0, 0], [3.2, 3.2, 3.2]), c(cyl, '#cfe2f7', [0, 0.7, 2.9], [1.2, 1.8, 1.2], [Math.PI / 2, 0, 0]), c(cyl, '#33405e', [0, 0.7, 3.83], [0.8, 0.05, 0.8], [Math.PI / 2, 0, 0])],
    kaktus: [c(cyl, '#3f9b58', [0, 2.1, 0], [0.55, 4.2, 0.55]), c(ball, '#3f9b58', [0, 4.2, 0], [0.55, 0.5, 0.55]), ...[-1, 1].flatMap(s => [c(cyl, '#378a4d', [s * 0.85, 1.9 + s * 0.4, 0], [0.32, 1.3, 0.32], [0, 0, Math.PI / 2]), c(cyl, '#378a4d', [s * 1.35, 2.6 + s * 0.4, 0], [0.34, 1.6, 0.34])]), c(ball, '#ff7fb0', [0, 4.75, 0], [0.3, 0.25, 0.3])],
    // Solid ones.
    mylly: [c(cyl, '#f6f8fb', [0, 0.5, 0], [0.42, 1, 0.42]), c(cyl, '#e8364f', [0, 0.32, 0], [0.45, 0.03, 0.45]), c(cyl, '#e8364f', [0, 0.16, 0], [0.45, 0.03, 0.45])],
    masto: [...Array.from({ length: 8 }, (_, i) => c(cyl, i % 2 ? '#ffffff' : '#e8364f', [0, (i + 0.5) / 8, 0], [0.46, 1 / 8, 0.46])), b('#ff3b3b', [0, 0.99, 0], [1.1, 0.02, 1.1])],
    kuusi: [c(cyl, '#6b4a34', [0, 0.06, 0], [0.4, 0.12, 0.4]), c(cone, '#23694a', [0, 0.32, 0], [2.1, 0.5, 2.1]), c(cone, '#2b7a56', [0, 0.56, 0], [1.6, 0.44, 1.6]), c(cone, '#dff0f5', [0, 0.82, 0], [1.05, 0.38, 1.05])],
    paasi: [c(cyl, '#c4683c', [0, 0.25, 0], [0.55, 0.5, 0.55]), c(cyl, '#dd8850', [0, 0.6, 0], [0.47, 0.22, 0.47]), c(cyl, '#b75a33', [0, 0.86, 0], [0.55, 0.3, 0.55])],
    siilo: [c(cyl, '#d3dbe4', [0, 0.44, 0], [0.5, 0.88, 0.5]), c(dome, '#e8364f', [0, 0.86, 0], [0.52, 0.14, 0.52]), ...[0.2, 0.42, 0.64].map(y => c(cyl, '#9aa8b8', [0, y, 0], [0.515, 0.02, 0.515]))],
    talo: [b('#5d6b94', [0, 0.5, 0], [1, 1, 1]), ...Array.from({ length: 9 }, (_, i) => b(i % 3 ? '#ffd98a' : '#a9d4ff', [0, 0.1 + i * 0.1, 0], [i % 2 ? 0.8 : 0.9, 0.035, 1.02])), ...Array.from({ length: 9 }, (_, i) => b('#ffd98a', [0, 0.1 + i * 0.1, 0], [1.02, 0.035, 0.8])), b('#3d4870', [0, 0.995, 0], [1.05, 0.03, 1.05])],
    jaa: [c(rock, '#b9e2f7', [0, 0.36, 0], [0.55, 0.45, 0.55]), c(rock, '#e6f6ff', [0.06, 0.74, 0], [0.42, 0.3, 0.42], [0, 0.6, 0]), b('#a5d3ee', [0, 0.12, 0], [0.98, 0.26, 0.9])],
    kansi: [b('#aeb6c6', [0, 0.5, 0], [1, 1, 1]), b('#ffd23f', [0, 0.16, 0], [1.001, 0.16, 1.05]), b('#7c869b', [0, 1.1, 0.46], [1, 0.25, 0.06]), b('#7c869b', [0, 1.1, -0.46], [1, 0.25, 0.06])],
    // The wall to fly over points up, the gate to duck under points down. The gate is a see-through frame.
    muuri: [b('#33427a', [0, 0.5, 0], [1, 1, 1]), b('#ffd23f', [0, 0.95, 0], [1.002, 0.12, 1.15]), ...ROW.map(x => arrow(x, 0.2, 0.55))],
    portti: [b('#ffd23f', [0, 0.03, 0], [1.002, 0.06, 1.15]), ...[0.36, 0.68, 0.98].map(y => b('#33427a', [0, y, 0], [1, 0.035, 1])), ...Array.from({ length: 10 }, (_, i) => b('#33427a', [-0.5 + i / 9, 0.5, 0], [0.012, 1, 0.8])), ...ROW.map(x => arrow(x, 0.3, -0.2))],
    pilari: [b('#8f99ad', [0, 0.5, 0], [1, 1, 1]), b('#ffd23f', [0, 0.12, 0], [1.06, 0.1, 1.06])],
    lapa: [0, 1, 2].map(i => b('#ffffff', [Math.sin(i * TAU / 3) * 4.4, Math.cos(i * TAU / 3) * 4.4, 0], [0.9, 8.8, 0.18], [0, 0, -i * TAU / 3])).concat(c(ball, '#e8364f', [0, 0, 0.2], [0.8, 0.8, 0.8])),
    tolppa: [b('#ffffff', [0, 0.55, 0], [0.22, 1.1, 0.22]), b('#ff5a3c', [0, 0.95, 0], [0.26, 0.25, 0.26])],
    pala: [b('#ffffff', [0, 0, 0], [1, 1, 1])],
  };
  // The jet looks along -z.
  const wing = (color, pts, y, h) => { const s = new T.Shape(pts.map(p => new T.Vector2(...p))); const g = new T.ExtrudeGeometry(s, { depth: h, bevelEnabled: false }); g.rotateX(Math.PI / 2); g.translate(0, y, 0); return { geo: g, color }; };
  const fin = s => ({ geo: (() => { const g = new T.ExtrudeGeometry(new T.Shape([[0, 0], [1.5, 0], [1.7, 1.5], [1.1, 1.5]].map(p => new T.Vector2(...p))), { depth: 0.1, bevelEnabled: false }); g.rotateY(-Math.PI / 2); return g; })(), color: '#ff5a3c', at: [s * 0.6, 0.35, 1.5], rot: [0, 0, -s * 0.35] });
  S.kone = [
    c(cyl, '#f2f5fa', [0, 0, 0.3], [0.62, 4.6, 0.55], [Math.PI / 2, 0, 0]), c(cone, '#ff5a3c', [0, 0, -3.1], [0.62, 2.2, 0.55], [-Math.PI / 2, 0, 0]),
    c(ball, '#22345e', [0, 0.42, -1.1], [0.38, 0.4, 1.1]),
    wing('#d9e0ea', [[0, -1.2], [3.1, 1.7], [3.1, 2.3], [0, 2.1]], 0.05, 0.14), wing('#d9e0ea', [[0, -1.2], [-3.1, 1.7], [-3.1, 2.3], [0, 2.1]], 0.05, 0.14),
    wing('#ff5a3c', [[2.5, 1.14], [3.15, 1.75], [3.15, 2.35], [2.5, 2.25]], 0.09, 0.2), wing('#ff5a3c', [[-2.5, 1.14], [-3.15, 1.75], [-3.15, 2.35], [-2.5, 2.25]], 0.09, 0.2),
    fin(1), fin(-1), ...[-0.34, 0.34].map(x => c(cyl, '#3a4358', [x, 0, 2.8], [0.33, 0.7, 0.33], [Math.PI / 2, 0, 0])),
  ];
  return Object.fromEntries(Object.entries(S).map(([k, parts]) => [k, fuse(T, parts)]));
}
