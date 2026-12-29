'use strict';
// Halkosavotta: the shapes. models(T) gives everything draw3d.js puts in the scene, each built from a few plain parts.
// Many shapes in one, each with its own colour.
function fuse(T, parts) {
  const pos = [], nor = [], col = [], C = new T.Color(), v = new T.Vector3(), M = new T.Matrix4(), N = new T.Matrix3();
  for (const { geo, color, at, rot, size } of parts) {
    M.compose(new T.Vector3(...at), new T.Quaternion().setFromEuler(new T.Euler(...(rot || [0, 0, 0]))), new T.Vector3(...size));
    N.getNormalMatrix(M); C.set(color);
    const g = geo.index ? geo.toNonIndexed() : geo, P = g.attributes.position, Q = g.attributes.normal;
    for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(M); pos.push(v.x, v.y, v.z); v.fromBufferAttribute(Q, i).applyMatrix3(N).normalize(); nor.push(v.x, v.y, v.z); col.push(C.r, C.g, C.b); }
  }
  const out = new T.BufferGeometry();
  for (const [k, a] of [['position', pos], ['normal', nor], ['color', col]]) out.setAttribute(k, new T.Float32BufferAttribute(a, 3));
  return out;
}
const PLANK = '#a9794f', DARK = '#2b2f38', STEEL = '#b9c4ca', INNER = '#ecc98f', RING = '#d3a565', RED = '#c23b2e';
const BARK = { koivu: '#f1eee6', kuusi: '#7a5a45', manty: '#a8683f' };

function models(T) {
  const GEO = { box: new T.BoxGeometry(1, 1, 1), ball: new T.SphereGeometry(1, 12, 9), leaf: new T.SphereGeometry(1, 8, 5), cyl: new T.CylinderGeometry(1, 1, 1, 14), pipe: new T.CylinderGeometry(1, 1, 1, 12, 1, true), cone: new T.ConeGeometry(1, 1, 9), disc: new T.CircleGeometry(1, 14), rock: new T.IcosahedronGeometry(1, 1) };
  const paint = new T.MeshLambertMaterial({ vertexColors: true });
  const kit = () => { const k = { parts: [], p: (g, color, at, size, rot) => k.parts.push({ geo: GEO[g], color, at, size, rot }) }; k.b4 = (x0, z0, x1, z1, y0, h, color) => k.p('box', color, [(x0 + x1) / 2, y0 + h / 2, (z0 + z1) / 2], [x1 - x0, h, z1 - z0]); return k; };
  const shape = f => { const k = kit(); f(k); return fuse(T, k.parts); };
  const mesh = f => { const m = new T.Mesh(shape(f), paint); m.castShadow = m.receiveShadow = true; return m; };
  const HALF = Math.PI / 2;

  // A trunk, one long and one thick, standing on y 0: bark round it, pale ends with a ring.
  const trunk = k => shape(({ p }) => {
    p('pipe', BARK[k], [0, 0.5, 0], [1, 1, 1]);
    for (const [y, r] of [[1, -HALF], [0, HALF]]) { p('disc', INNER, [0, y, 0], [1, 1, 1], [r, 0, 0]); p('disc', RING, [0, y + (y ? 0.001 : -0.001), 0], [0.6, 0.6, 1], [r, 0, 0]); p('disc', INNER, [0, y + (y ? 0.002 : -0.002), 0], [0.45, 0.45, 1], [r, 0, 0]); }
    if (k === 'koivu') for (let i = 0; i < 16; i++) { const a = i * 2.4; p('box', '#38342f', [Math.sin(a) * 0.97, 0.05 + i * 0.059, Math.cos(a) * 0.97], [0.75, 0.012, 0.1], [0, a, 0]); }
    if (k !== 'koivu') for (let i = 0; i < 12; i++) { const a = i * 2.4; p('box', k === 'manty' ? '#8a5131' : '#5f4535', [Math.sin(a) * 0.96, 0.06 + i * 0.078, Math.cos(a) * 0.96], [0.3, 0.09, 0.1], [0, a, 0]); }
  });
  // The same for the woods around, where nobody comes close.
  const pole = k => shape(({ p }) => p('pipe', BARK[k], [0, 0.5, 0], [1, 1, 1]));
  // The leaves of a tree, in metres, from the ground up.
  const crown = {
    koivu: shape(({ p }) => { const c = ['#b9c94c', '#d8c13f', '#9dbb48', '#e2b53a']; for (let i = 0; i < 13; i++) { const a = i * 2.4, h = i / 13, r = 1.05 * Math.sin(Math.PI * (0.25 + h * 0.72)); p('leaf', c[i % 4], [Math.sin(a) * r * 0.75, 2.7 + h * 3.9, Math.cos(a) * r * 0.75], [0.8, 0.72, 0.8]); } for (let i = 0; i < 4; i++) p('cyl', '#dedacd', [Math.sin(i * 1.7) * 0.35, 2.5 + i * 0.5, Math.cos(i * 1.7) * 0.35], [0.03, 0.9, 0.03], [Math.cos(i * 1.7) * 0.8, 0, -Math.sin(i * 1.7) * 0.8]); }),
    kuusi: shape(({ p }) => { const c = ['#2f5d3f', '#376b48', '#2a5539']; for (let i = 0; i < 7; i++) p('cone', c[i % 3], [0, 1.7 + i * 0.92, 0], [1.45 - i * 0.18, 1.65, 1.45 - i * 0.18], [0, i * 0.7, 0]); }),
    manty: shape(({ p }) => { const c = ['#4f7a4a', '#5d8a52', '#456e44']; for (let i = 0; i < 9; i++) { const a = i * 2.4, r = i ? 0.85 : 0; p('leaf', c[i % 3], [Math.sin(a) * r, 5.6 + (i % 4) * 0.55, Math.cos(a) * r], [0.95, 0.5, 0.95]); } for (let i = 0; i < 4; i++) p('cyl', '#b8713f', [Math.sin(i * 1.6) * 0.45, 5.1 + i * 0.25, Math.cos(i * 1.6) * 0.45], [0.05, 1, 0.05], [Math.cos(i * 1.6) * 0.9, 0, -Math.sin(i * 1.6) * 0.9]); }),
  };
  // One piece of firewood: a quarter of a log, its corner at 0,0, half a metre deep along z.
  const quarter = k => { const s = new T.Shape(); s.moveTo(-0.5, -0.5); for (let i = 0; i <= 6; i++) s.lineTo(-0.5 + Math.cos(i / 6 * HALF), -0.5 + Math.sin(i / 6 * HALF)); const g = new T.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false }), N = g.attributes.normal, col = [], C = new T.Color(), split = new T.Color('#dcae6c'), end = new T.Color(INNER), bark = new T.Color(BARK[k]); for (let i = 0; i < N.count; i++) { const nx = N.getX(i), ny = N.getY(i); C.copy(Math.abs(N.getZ(i)) > 0.5 ? end : nx > 0.02 && ny > 0.02 ? bark : split); col.push(C.r, C.g, C.b); } g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.deleteAttribute('uv'); return g.translate(0, 0, -0.5); };

  const wheel = ({ p }, x, y, z, r, w) => { p('cyl', DARK, [x, y, z], [r, w, r], [0, 0, HALF]); p('cyl', '#f0c53c', [x, y, z], [r * 0.55, w + 0.02, r * 0.55], [0, 0, HALF]); };
  const tractor = mesh(k => {   // faces +z, its middle at 0
    const { p, b4 } = k; b4(-0.3, -0.2, 0.3, 1.15, 0.5, 0.5, RED); b4(-0.26, 1.13, 0.26, 1.18, 0.55, 0.38, DARK); for (const s of [-1, 1]) p('ball', '#fff3c4', [s * 0.2, 0.86, 1.18], [0.08, 0.08, 0.04]);
    p('cyl', DARK, [0.2, 1.2, 0.75], [0.04, 0.5, 0.04]); b4(-0.45, -0.95, 0.45, -0.2, 0.55, 0.12, DARK); b4(-0.25, -0.8, 0.25, -0.4, 0.67, 0.12, '#3b4250'); b4(-0.25, -0.88, 0.25, -0.78, 0.7, 0.45, '#3b4250'); p('cyl', DARK, [0, 1.02, 0], [0.025, 0.35, 0.025], [0.6, 0, 0]); p('cyl', DARK, [0, 1.16, -0.1], [0.17, 0.03, 0.17], [0.6, 0, 0]);
    for (const s of [-1, 1]) { wheel(k, s * 0.58, 0.52, -0.55, 0.52, 0.28); wheel(k, s * 0.48, 0.32, 0.8, 0.32, 0.18); b4(s * 0.58 - 0.18, -1.05, s * 0.58 + 0.18, -0.1, 1.05, 0.05, RED); }
    b4(-0.06, -1.4, 0.06, -0.9, 0.4, 0.08, DARK);
  });
  // The trailers: the wheels at 0, the hook at z = POLE.
  const trailer = {}; for (const id of ['peravaunu', 'tukkikarry', 'kuormain']) trailer[id] = mesh(k => {
    const { p, b4 } = k, n = ['peravaunu', 'tukkikarry', 'kuormain'].indexOf(id), w = 0.55 + n * 0.08, col = [PLANK, '#4f7f5c', '#d9a02f'][n];
    b4(-0.05, 1.3, 0.05, POLE, 0.42, 0.08, DARK); b4(-w, -1.1, w, 1.35, 0.52, 0.1, col); for (const z of n ? [-0.95, 0, 1.2] : [-0.95, 1.2]) for (const s of [-1, 1]) b4(s * w - 0.04, z - 0.04, s * w + 0.04, z + 0.04, 0.6, 0.62 + n * 0.12, n ? DARK : '#7c5636');
    for (const z of n ? [-0.42, 0.42] : [0]) for (const s of [-1, 1]) wheel(k, s * (w + 0.12), 0.36, z, 0.36, 0.2);
    if (n === 2) { p('cyl', '#d9a02f', [0, 1.15, 1.55], [0.09, 1.3, 0.09]); p('cyl', '#d9a02f', [0, 1.95, 0.9], [0.06, 1.5, 0.06], [1.2, 0, 0]); p('cyl', DARK, [0, 1.95, 0.2], [0.03, 0.6, 0.03]); for (const s of [-1, 1]) p('box', DARK, [s * 0.12, 1.6, 0.2], [0.05, 0.3, 0.16], [0, 0, s * 0.4]); }
  });

  // Saws: the blade runs along x, its middle and lowest edge at 0. Axes: the edge at 0, the handle up along +y and back.
  const handsaw = c => mesh(({ p, b4 }) => { b4(-0.62, -0.006, 0.62, 0.006, 0, 0.05, '#dfe6ea'); for (let i = 0; i < 24; i++) p('box', '#dfe6ea', [-0.6 + i * 0.052, 0, 0], [0.03, 0.03, 0.01], [0, 0, HALF / 2]); for (const s of [-1, 1]) p('box', c, [s * 0.62, 0.2, 0], [0.05, 0.46, 0.05]); p('cyl', c, [0, 0.24, 0], [0.022, 1.22, 0.022], [0, 0, HALF]); p('cyl', '#c9b184', [0, 0.41, 0], [0.012, 1.22, 0.012], [0, 0, HALF]); });
  const chainsaw = (c, big) => mesh(({ p, b4 }) => { b4(-0.42 - big * 0.1, -0.02, 0.2, 0.02, 0, 0.13, '#cfd8dc'); b4(-0.44 - big * 0.1, -0.012, 0.2, 0.012, -0.012, 0.154, DARK); b4(0.18, -0.13, 0.62, 0.13, -0.06, 0.28, c); b4(0.25, -0.135, 0.42, 0.135, 0, 0.12, '#f4f4f0'); p('cyl', DARK, [0.3, 0.3, 0], [0.022, 0.34, 0.022], [HALF, 0, 0]); b4(0.6, -0.03, 0.85, 0.03, -0.04, 0.05, DARK); b4(0.6, -0.03, 0.85, 0.03, 0.14, 0.05, DARK); b4(0.8, -0.03, 0.86, 0.03, -0.04, 0.23, DARK); });
  const axe = (c, s) => mesh(({ p }) => { p('box', '#dfe6ea', [0, 0.06 * s, 0], [0.24 * s, 0.13 * s, 0.03]); p('box', c, [0, 0.17 * s, 0], [0.18 * s, 0.14 * s, 0.09 * s]); p('cyl', '#c79255', [0, 0.17 * s, -0.42], [0.024, 0.85, 0.024], [HALF, 0, 0]); });
  const tools = {
    pokasaha: handsaw('#d9812f'), justeeri: handsaw('#3f7fb5'), moottorisaha: chainsaw('#e0632b', 0), ammattisaha: chainsaw('#c22f3a', 1.4), kirves: axe('#7b8288', 1), halkaisukirves: axe('#c23b2e', 1.35),
    klapikone: mesh(({ b4, p }) => { for (const [a, b] of [[1, 0.05], [0.05, 1]]) b4(-0.42 * a, -0.42 * b, 0.42 * a, 0.42 * b, 0, 0.16, '#dfe6ea'); b4(-0.3, -0.3, 0.3, 0.3, 0.16, 0.08, '#d9a02f'); p('cyl', STEEL, [0, 0.55, 0], [0.09, 0.7, 0.09]); }),
  };
  const frame = mesh(({ b4 }) => { b4(-0.75, -0.75, 0.75, -0.6, 0, 2.3, '#d9a02f'); b4(-0.2, -0.7, 0.2, 0.2, 2.1, 0.22, '#d9a02f'); b4(-0.6, -0.5, 0.6, 0.5, 0.3, 0.16, DARK); for (const s of [-1, 1]) b4(s * 0.6 - 0.08, -0.6, s * 0.6 + 0.08, 0.5, 0, 0.32, '#d9a02f'); });

  const X = (k, x, z, d) => { for (const s of [-1, 1]) k.p('box', '#8f6239', [x, 0.52, z], [0.08, 1.25, 0.09], [s * 0.62, 0, 0]); k.p('cyl', '#8f6239', [x + d / 2, 0.42, z], [0.03, d, 0.03], [0, 0, HALF]); };
  const horse = mesh(k => { X(k, -0.3, 0, 1.5); X(k, 1.2, 0, 0.1); });
  const block = mesh(({ p }) => { p('pipe', '#7a5a45', [0, 0.22, 0], [0.42, 0.44, 0.42]); p('disc', '#d9b27a', [0, 0.44, 0], [0.42, 0.42, 1], [-HALF, 0, 0]); p('disc', '#c39a60', [0, 0.442, 0], [0.26, 0.26, 1], [-HALF, 0, 0]); });
  const deck = mesh(({ p }) => { for (const x of [-1.1, 1.1]) p('cyl', '#7a5a45', [x, 0.1, 0], [0.11, 1.3, 0.11], [HALF, 0, 0]); });
  const shed = mesh(({ p, b4 }) => {   // the pile's place is x -1.05..1.05, z -0.3..0.3, from y 0.14 up
    b4(-1.25, -0.4, 1.25, 0.35, 0.02, 0.1, '#8f6239'); for (const x of [-1.2, 1.12]) for (const z of [-0.4, 0.27]) b4(x, z, x + 0.08, z + 0.08, 0, 2.35, '#8f6239'); for (let i = 0; i < 7; i++) b4(-1.2, -0.43, 1.2, -0.39, 0.2 + i * 0.29, 0.2, i % 2 ? '#a05a3c' : '#99553a');
    p('box', '#5b6b62', [0, 2.42, -0.02], [2.8, 0.07, 1.25], [-0.16, 0, 0]);
  });
  const house = mesh(({ p, b4 }) => {   // a red sauna, 5 x 3.8
    b4(0, 0, 5, 3.8, 0, 2.5, '#a8402f'); for (let x = 0.25; x < 5; x += 0.5) b4(x, 3.8, x + 0.03, 3.82, 0, 2.5, '#8f3325'); for (const x of [0, 4.86]) b4(x - 0.02, 3.7, x + 0.16, 3.84, 0, 2.5, '#fbf4e6');
    for (const s of [-1, 1]) p('box', '#4a4f55', [2.5 + s * 1.42, 3.2, 1.9], [3.2, 0.12, 4.5], [0, 0, -s * 0.5]); for (let i = 0; i < 8; i++) b4(i * 0.32, 0.02, 5 - i * 0.32, 3.78, 2.5 + i * 0.17, 0.17, '#a8402f');
    b4(1.9, 3.8, 2.9, 3.88, 0.1, 1.95, '#fbf4e6'); b4(2, 3.86, 2.8, 3.9, 0.12, 1.83, '#5f7f6a'); for (const x of [0.6, 3.5]) { b4(x, 3.8, x + 0.85, 3.87, 1, 0.85, '#fbf4e6'); b4(x + 0.08, 3.86, x + 0.77, 3.89, 1.08, 0.69, '#ffe39a'); b4(x + 0.4, 3.88, x + 0.45, 3.9, 1.08, 0.69, '#fbf4e6'); }
    b4(3.4, 1.4, 3.95, 1.95, 2.6, 1.9, '#9b8f86'); b4(1.7, 3.8, 3.1, 4.5, 0, 0.12, PLANK); b4(4.2, 3.9, 4.75, 4.35, 0, 0.45, '#8f6239');
  });
  const stone = shape(({ p }) => { p('rock', '#8f9492', [0, 0.35, 0], [1, 0.75, 0.9]); p('ball', '#7f9a5c', [-0.15, 0.85, 0], [0.55, 0.22, 0.5]); });
  const bridge = mesh(({ b4 }) => { for (let i = 0; i < 12; i++) b4(-1.75, i / 12 + 0.006, 1.75, (i + 1) / 12 - 0.006, 0, 0.06, i % 2 ? '#a9794f' : '#9c6e47'); for (const s of [-1, 1]) b4(s * 1.75 - 0.07, 0, s * 1.75 + 0.07, 1, 0.06, 0.16, '#7c5636'); });
  const arrow = new T.Mesh(shape(({ b4, p }) => { b4(-0.16, 0.1, 0.16, 0.86, 0, 0.03, '#ffffff'); p('cone', '#ffffff', [0, 0.015, 0.93], [0.5, 0.14, 0.02], [HALF, 0, 0]); }), new T.MeshBasicMaterial({ color: '#ffd23f', transparent: true, opacity: 0.9 }));
  const rod = mesh(({ b4 }) => { b4(0, -0.03, T_, 0.03, 0, 0.03, '#ffd23f'); for (let i = 1; i < 9; i += 2) b4(i * 0.1, -0.031, i * 0.1 + 0.1, 0.031, 0.001, 0.031, '#3a3a3a'); b4(T_ - 0.02, -0.04, T_ + 0.02, 0.04, -0.1, 0.34, '#e2402f'); });
  return { GEO, paint, kit, shape, mesh, trunk, pole, crown, quarter, tractor, trailer, tools, frame, horse, block, deck, shed, house, stone, bridge, arrow, rod };
}
