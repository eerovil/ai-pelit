'use strict';
// Lumikola: the picture, on the WebGL canvas #g under the 2D canvas #c. It only reads the round.
// The camera follows from behind and above and never turns, so "up" on the stick is always away.
window.G3D = { failed: false, ready: false, draw() {}, resize() {}, dress() {}, puff() {} };

// Many shapes in one, each with its own colour.
function fuse(T, parts) {
  const pos = [], nor = [], col = [], C = new T.Color(), v = new T.Vector3(), M = new T.Matrix4(), N = new T.Matrix3();
  for (const { geo, color, at, rot, size } of parts) {
    M.compose(new T.Vector3(...at), new T.Quaternion().setFromEuler(new T.Euler(...(rot || [0, 0, 0]))), new T.Vector3(...size));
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
// How high a bank is drawn: true up to the height where it slides, lower above it, so the tallest do not hide the yard.
const high = h => (h < TALL ? h : TALL + (h - TALL) * 0.45);
// A bank beside the paving gets a blue shade as it nears the height where it slides.
const heavy = h => clamp((h - 0.45) / (TALL - 0.45), 0, 1);

window.THREE_LIB.then(T => {
  const el = document.getElementById('g');
  let rd;
  try { rd = new T.WebGLRenderer({ canvas: el, antialias: true, reversedDepthBuffer: true }); } catch (e) { G3D.failed = true; return; }
  let pr = Math.min(devicePixelRatio || 1, 2);
  rd.setPixelRatio(pr); rd.shadowMap.enabled = true; rd.shadowMap.type = T.PCFShadowMap;
  // Nothing comes nearer to the camera than some 3 m, so the near distance can be 1 m (sharp depth).
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(55, 1, 1, 140);
  scene.background = new T.Color('#c4dcec'); scene.fog = new T.Fog('#c4dcec', 26, 70);
  const hemi = new T.HemisphereLight('#eef5ff', '#8fa3bd', 1.7), sun = new T.DirectionalLight('#ffe6c0', 2);
  sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.05;
  Object.assign(sun.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12, near: 1, far: 50 });
  scene.add(hemi, sun, sun.target);
  const lamps = [0, 1].map(() => { const l = new T.PointLight('#ffca7a', 0, 13, 1.4); scene.add(l); return l; });
  const gfx = window.AiPelitGrafiikka ? AiPelitGrafiikka.setup(T, rd, scene, { zenith: '#6fa6d8', clouds: 0.4 }) : null;

  const GEO = { box: new T.BoxGeometry(1, 1, 1), ball: new T.SphereGeometry(1, 14, 10), cyl: new T.CylinderGeometry(1, 1, 1, 14), cone: new T.ConeGeometry(1, 1, 12) };
  const paint = new T.MeshLambertMaterial({ vertexColors: true }), white = new T.MeshLambertMaterial({ color: '#eaf4ff' }), sheet = new T.MeshLambertMaterial({ vertexColors: true });
  const model = parts => { const m = new T.Mesh(fuse(T, parts), paint); m.castShadow = m.receiveShadow = true; return m; };
  const kit = () => {
    const parts = [], p = (g, color, at, size, rot) => parts.push({ geo: GEO[g], color, at, size, rot });
    // A box from corner to corner, standing on y0.
    const b4 = (b, y0, h, color) => p('box', color, [(b[0] + b[2]) / 2, y0 + h / 2, (b[1] + b[3]) / 2], [b[2] - b[0], h, b[3] - b[1]]);
    return { parts, p, b4 };
  };

  // ---- A yard ----
  const SNOW = '#eaf4ff', RED = '#a8412f', WOOD = '#6e4a32', LIT = '#ffd873';
  function house({ p, b4 }, b, wall, tall, roof, night, doors) {
    const [x0, z0, x1, z1] = b, w = x1 - x0, mid = (x0 + x1) / 2;
    b4([x0, z1 - 2, x1, z1], 0, tall, wall); b4([x0 - 0.02, z1 - 2, x1 + 0.02, z1 + 0.02], 0, 0.3, '#8d8f96');
    for (const x of [x0, x1 - 0.14]) b4([x, z1 - 0.1, x + 0.14, z1 + 0.04], 0.3, tall - 0.3, '#f5f0e6');
    // The roof's snow leans toward the yard, over a dark edge.
    p('box', roof, [mid, tall + 0.2, z1 - 0.75], [w + 0.7, 0.16, 2.6], [0.3, 0, 0]); p('box', SNOW, [mid, tall + 0.38, z1 - 0.8], [w + 0.6, 0.24, 2.4], [0.3, 0, 0]); p('box', roof, [mid, tall + 0.2, z1 - 3], [w + 0.7, 0.16, 2.4], [-0.3, 0, 0]);
    b4([x1 - 2.2, z1 - 2.1, x1 - 1.6, z1 - 1.5], tall, 1.5, '#8e5a44'); b4([x1 - 2.25, z1 - 2.15, x1 - 1.55, z1 - 1.45], tall + 1.5, 0.12, SNOW);
    for (let x = x0 + 1.1; x < x1 - 0.8; x += 2.1) if ((doors || [mid]).every(q => Math.abs(x - q) > 1.05)) { b4([x - 0.42, z1, x + 0.42, z1 + 0.05], 1, 0.95, '#f5f0e6'); b4([x - 0.34, z1, x + 0.34, z1 + 0.07], 1.08, 0.79, night || Math.round(x * 3) % 3 ? LIT : '#58708c'); }
  }
  const door = ({ b4 }, x, z, color) => { b4([x - 0.55, z, x + 0.55, z + 0.06], 0, 2.05, '#f5f0e6'); b4([x - 0.45, z, x + 0.45, z + 0.1], 0, 1.95, color); b4([x + 0.25, z + 0.1, x + 0.33, z + 0.14], 0.95, 0.08, '#e9c44a'); };
  function car({ p, b4 }, b, color) {
    const [x0, z0, x1, z1] = b, x = (x0 + x1) / 2, z = (z0 + z1) / 2;
    b4([x0 + 0.1, z0 + 0.1, x1 - 0.1, z1 - 0.1], 0.3, 0.55, color); b4([x0 + 0.25, z0 + 1, x1 - 0.25, z1 - 1.1], 0.85, 0.5, '#35465a'); b4([x0 + 0.22, z0 + 1.1, x1 - 0.22, z1 - 1.2], 1.33, 0.1, color);
    for (const q of [x0 + 0.15, x1 - 0.15]) for (const r of [z0 + 0.85, z1 - 0.85]) p('cyl', '#22252b', [q, 0.32, r], [0.32, 0.22, 0.32], [0, 0, Math.PI / 2]);
    for (const q of [x - 0.55, x + 0.55]) p('box', '#fff2c0', [q, 0.62, z1 - 0.1], [0.3, 0.16, 0.06]);
  }
  // The snow on a car: a sheet over its hood, cabin and boot, one point for each square; a clean point hides inside the car.
  function roofSheet() {
    const m = new T.Mesh(new T.PlaneGeometry((ROOFX - 1) * CELL + 0.3, (ROOFZ - 1) * CELL + 0.24, ROOFX - 1, ROOFZ - 1).rotateX(-Math.PI / 2), white); m.receiveShadow = true; m.userData.seen = -1; return m;
  }
  const carTop = (x, z) => (Math.abs(x) < 0.7 && z > -0.95 && z < 0.85 ? 1.43 : 0.85);
  function snowCar(m, roof) {
    const sum = snowOn(roof); if (m.userData.seen === sum) return; m.userData.seen = sum;
    const P = m.geometry.attributes.position;
    roof.forEach((v, i) => { const k = i % ROOFX, j = Math.floor(i / ROOFX), edge = k === 0 || k === ROOFX - 1 || j === 0 || j === ROOFZ - 1; P.setY(i, v > 0 ? carTop(P.getX(i), P.getZ(i)) + (edge ? 0.02 : 0.05 + 0.2 * v + 0.025 * Math.sin(i * 2.3)) : 0.5); });
    P.needsUpdate = true; m.geometry.computeVertexNormals();
  }
  const spruce = ({ p }, x, z, s, lights) => {
    p('cyl', WOOD, [x, s * 0.3, z], [0.14 * s, s * 0.6, 0.14 * s]);
    for (const [y, r] of [[0.95, 0.95], [1.65, 0.72], [2.3, 0.48]]) { p('cone', '#2f5d46', [x, y * s, z], [r * s, 1.05 * s, r * s]); p('cone', SNOW, [x, (y + 0.2) * s, z], [r * 0.7 * s, 0.72 * s, r * 0.7 * s]); }
    if (lights) { for (let i = 0; i < 26; i++) { const a = i * 2.4, y = 0.6 + i * 0.075, r = (1 - (y - 0.4) / 2.9) * 0.98; p('ball', ['#ffd873', '#ff6a4a', '#8fd4ff'][i % 3], [x + Math.sin(a) * r * s, y * s, z + Math.cos(a) * r * s], [0.09, 0.09, 0.09]); } p('ball', '#ffe14a', [x, 2.95 * s, z], [0.22, 0.22, 0.22]); }
  };
  const BUILD = {
    talo: (k, b, Y) => { const x = Y.path ? (b[0] + b[2]) / 2 : (Y.paved[1][0] + Y.paved[1][2]) / 2; house(k, b, YARDS.indexOf(Y) % PIHAT ? '#d8b45a' : RED, 2.7, '#3b3f4a', !!Y.night, [x]); door(k, x, b[3], '#3f6f8f'); },
    talli: (k, b) => { house(k, b, '#c79f4c', 2.4, '#3b3f4a', false, [11, 12, 13, 14, 15]); k.b4([b[0] + 0.8, b[3], b[2] - 0.8, b[3] + 0.1], 0, 2, '#e9e4d8'); for (let y = 0.4; y < 2; y += 0.4) k.b4([b[0] + 0.8, b[3], b[2] - 0.8, b[3] + 0.12], y, 0.03, '#b9b4a8'); },
    rivi: (k, b, Y) => { house(k, b, '#b9674a', 2.7, '#4a3a3a', false, Y.paved.slice(0, 4).map(q => (q[0] + q[2]) / 2)); Y.paved.slice(0, 4).forEach((q, i) => door(k, (q[0] + q[2]) / 2, b[3], ['#3f6f8f', '#4e8a5a', '#d9a53a', '#8f4a7a'][i])); },
    kauppa: (k, b) => { house(k, b, '#e6e2d8', 3, '#8f2f2a', false, [7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17]); k.b4([b[0] + 5, b[3], b[2] - 5, b[3] + 0.1], 0, 2.1, '#a9d4e6'); k.b4([b[0] + 4, b[3], b[2] - 4, b[3] + 0.25], 2.2, 0.6, '#d8432f'); for (let x = b[0] + 5; x < b[2] - 4.9; x += 1.6) k.b4([x - 0.04, b[3], x + 0.04, b[3] + 0.13], 0, 2.1, '#5b6670'); },
    koulu: (k, b) => { house(k, b, '#d9c08a', 3.4, '#5a3a34'); door(k, (b[0] + b[2]) / 2, b[3], '#8f3a2f'); },
    kirkko: (k, b) => { house(k, b, '#efe9dc', 3.2, '#54616e', true); door(k, (b[0] + b[2]) / 2, b[3], '#7a4a2a'); const x = b[0] + 1.8; k.b4([x - 1.3, b[3] - 2.8, x + 1.3, b[3] - 0.2], 3, 2.6, '#efe9dc'); k.p('cone', '#54616e', [x, 7, b[3] - 1.5], [1.9, 2.8, 1.9]); },
    koju: (k, b) => { k.b4([b[0], b[1], b[2], b[3]], 0, 0.95, '#a8412f'); k.b4([b[0] + 0.1, b[1] + 0.1, b[0] + 0.25, b[1] + 0.25], 0.9, 1.3, WOOD); k.b4([b[2] - 0.25, b[1] + 0.1, b[2] - 0.1, b[1] + 0.25], 0.9, 1.3, WOOD); k.b4([b[0] + 0.1, b[3] - 0.25, b[0] + 0.25, b[3] - 0.1], 0.9, 1.3, WOOD); k.b4([b[2] - 0.25, b[3] - 0.25, b[2] - 0.1, b[3] - 0.1], 0.9, 1.3, WOOD); k.p('box', SNOW, [(b[0] + b[2]) / 2, 2.35, (b[1] + b[3]) / 2], [b[2] - b[0] + 0.3, 0.3, b[3] - b[1] + 0.3]); for (let i = 0; i < 6; i++) k.p('ball', LIT, [b[0] + 0.2 + i * 0.32, 2.1, b[3] + 0.12], [0.08, 0.08, 0.08]); },
    kuusi: (k, b) => spruce(k, (b[0] + b[2]) / 2, (b[1] + b[3]) / 2, 1.6, true),
    auto: (k, b, Y) => car(k, b, YARDS.indexOf(Y) === 1 ? '#3f79b5' : '#b5483f'),
    roskis: (k, b) => { const n = Math.floor((b[2] - b[0]) / 0.72); for (let i = 0; i < n; i++) { const x = b[0] + 0.38 + i * 0.72; k.b4([x - 0.3, b[1] + 0.15, x + 0.3, b[3] - 0.1], 0.05, 0.95, i % 2 ? '#4e7f52' : '#4c5560'); k.b4([x - 0.32, b[1] + 0.12, x + 0.32, b[3] - 0.06], 1, 0.16, SNOW); } },
    karryt: (k, b) => { for (let x = b[0] + 0.3; x < b[2] - 0.3; x += 0.42) { k.b4([x, b[1] + 0.15, x + 0.05, b[3] - 0.1], 0.35, 0.6, '#aeb8c0'); k.b4([x, b[1] + 0.12, x + 0.32, b[3] - 0.06], 0.35, 0.05, '#8d98a2'); k.b4([x, b[3] - 0.16, x + 0.32, b[3] - 0.08], 0.95, 0.08, '#d8432f'); } },
    valo: (k, b) => { const x = (b[0] + b[2]) / 2, z = (b[1] + b[3]) / 2; k.p('cyl', '#4c5560', [x, 1.6, z], [0.09, 3.2, 0.09]); k.p('ball', '#ffeec0', [x, 3.3, z], [0.26, 0.26, 0.26]); k.p('ball', SNOW, [x, 3.46, z], [0.25, 0.14, 0.25]); },
    kiipeily: (k, b) => { for (const x of [b[0] + 0.1, b[2] - 0.1]) for (const z of [b[1] + 0.1, b[3] - 0.1]) k.p('cyl', '#d8a02f', [x, 0.9, z], [0.07, 1.8, 0.07]); for (const y of [0.6, 1.2, 1.8]) { for (const z of [b[1] + 0.1, b[3] - 0.1]) k.b4([b[0], z - 0.05, b[2], z + 0.05], y, 0.09, '#3f79b5'); for (const x of [b[0] + 0.1, b[2] - 0.1]) k.b4([x - 0.05, b[1], x + 0.05, b[3]], y, 0.09, '#d8432f'); } },
  };
  // The far yards' things.
  Object.assign(BUILD, {
    huolto: (k, b) => { house(k, b, '#f2f0ea', 3, '#2f6fb0', false, [10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20]); k.b4([b[0], b[3], b[2], b[3] + 0.2], 2.3, 0.6, '#2f6fb0'); k.b4([9.2, b[3], 13, b[3] + 0.1], 0, 2.2, '#c9d2da'); for (let y = 0.4; y < 2.2; y += 0.4) k.b4([9.2, b[3], 13, b[3] + 0.12], y, 0.03, '#98a4ae'); k.b4([15, b[3], 20, b[3] + 0.1], 0.5, 1.6, '#a9d4e6'); door(k, 14, b[3], '#d8432f'); },
    mittari: (k, b) => { k.b4(b, 0, 0.18, '#c9ccd2'); for (const z of [b[1] + 0.9, b[3] - 0.9]) { const x = (b[0] + b[2]) / 2; k.b4([x - 0.35, z - 0.3, x + 0.35, z + 0.3], 0.18, 1.45, '#d8432f'); k.b4([x - 0.26, z + 0.3, x + 0.26, z + 0.33], 1.05, 0.4, '#dff0f8'); k.b4([x - 0.38, z - 0.33, x + 0.38, z + 0.33], 1.63, 0.14, SNOW); k.p('cyl', '#22252b', [x + 0.4, 0.85, z], [0.04, 0.9, 0.04]); } },
    renkaat: (k, b) => { for (const z of [b[1] + 0.4, b[3] - 0.4]) for (let y = 0; y < 4; y++) k.p('cyl', y % 2 ? '#33383f' : '#22252b', [(b[0] + b[2]) / 2, 0.13 + y * 0.25, z], [0.36, 0.24, 0.36]); },
    varasto: (k, b) => { house(k, b, '#7d8f9c', 3.4, '#3b4650', false, [4, 5, 6, 7, 8, 9, 10, 11, 12]); for (const x of [4, 8, 12]) { k.b4([x - 1.3, b[3], x + 1.3, b[3] + 0.1], 0, 2.5, '#e0a02f'); for (let y = 0.5; y < 2.5; y += 0.5) k.b4([x - 1.3, b[3], x + 1.3, b[3] + 0.12], y, 0.04, '#b57d1c'); } },
    laiva: (k, b) => { const [x0, z0, x1, z1] = b; k.b4([x0 - 1, z0 - 6, x1 + 8, z1 - 0.3], -0.28, 0.32, '#3f7396'); k.b4([x0 + 1, z0 + 0.6, x1 - 1, z1 - 0.5], 0, 1.5, '#a8332a'); k.b4([x0 + 0.6, z0 + 0.5, x1 - 0.4, z1 - 0.4], 1.5, 0.5, '#22303c'); k.b4([x1 - 5.5, z0 + 0.8, x1 - 1.6, z1 - 0.9], 2, 1.7, '#f2f0ea'); k.b4([x1 - 5.2, z1 - 0.95, x1 - 1.9, z1 - 0.85], 2.7, 0.55, '#35465a'); k.b4([x1 - 5.6, z0 + 0.7, x1 - 1.5, z1 - 0.8], 3.7, 0.2, SNOW); k.p('cyl', '#e0a02f', [x1 - 3.4, 4.3, z0 + 1.7], [0.45, 1.3, 0.45]); for (let x = x0 + 1.6; x < x1 - 7; x += 2.2) k.b4([x, z0 + 0.9, x + 2, z1 - 0.9], 2, 1, ['#3f79b5', '#4e8a5a', '#d9a53a'][Math.round(x) % 3]); for (let x = x0 + 1; x < x1; x += 3) k.p('cyl', '#22252b', [x, 0.3, z1 - 0.2], [0.16, 0.6, 0.16]); },
    kontti: (k, b, Y) => { const long = b[2] - b[0] > b[3] - b[1], col = long ? '#3f79b5' : '#4e8a5a'; k.b4(b, 0, 1.9, col); k.b4(b, 1.9, 0.16, SNOW); for (let q = (long ? b[0] : b[1]) + 0.4; q < (long ? b[2] : b[3]) - 0.2; q += 0.5) k.b4(long ? [q, b[3], q + 0.12, b[3] + 0.05] : [b[2], q, b[2] + 0.05, q + 0.12], 0.1, 1.7, long ? '#2f6090' : '#3c6f47'); },
    maja: (k, b) => { house(k, b, '#8a5a38', 3, '#4a2f22', true, [10]); door(k, 10, b[3], '#d9a53a'); for (let y = 0.5; y < 3; y += 0.45) k.b4([b[0] - 0.03, b[3] - 2, b[2] + 0.03, b[3] + 0.03], y, 0.05, '#6e4329'); },
    hissi: (k, b) => { const x = (b[0] + b[2]) / 2; k.b4([b[0], b[1], b[2], b[3] - 1.4], 0, 1.2, '#4c5560'); k.b4([b[0] + 0.3, b[1] + 0.3, b[2] - 0.3, b[3] - 1.7], 1.2, 1.1, '#d8432f'); k.b4([b[0], b[1], b[2], b[3] - 1.4], 2.3, 0.25, SNOW); for (const z of [b[1] + 1, -4, -10]) { k.p('cyl', '#8d98a2', [x, 2.2, z], [0.16, 4.4, 0.16]); k.b4([x - 1.3, z - 0.08, x + 1.3, z + 0.08], 4.2, 0.16, '#8d98a2'); } for (const q of [x - 1.2, x + 1.2]) { k.b4([q - 0.03, -12, q + 0.03, b[1] + 1], 4.35, 0.05, '#22252b'); for (const z of [-7, -1.5, 3.5]) { k.b4([q - 0.03, z, q + 0.03, z + 0.06], 3.1, 1.25, '#22252b'); k.b4([q - 0.45, z - 0.2, q + 0.45, z + 0.2], 2.9, 0.12, '#e0a02f'); k.b4([q - 0.45, z - 0.25, q + 0.45, z - 0.15], 2.95, 0.5, '#e0a02f'); } } },
    sukset: (k, b) => { k.b4([b[0], b[1] + 0.3, b[2], b[1] + 0.4], 0.75, 0.1, WOOD); for (const x of [b[0] + 0.05, b[2] - 0.15]) k.b4([x, b[1] + 0.25, x + 0.1, b[1] + 0.45], 0, 0.85, WOOD); for (let i = 0, x = b[0] + 0.4; x < b[2] - 0.3; x += 0.36, i++) k.p('box', ['#d8432f', '#3f79b5', '#e0a02f', '#4e8a5a'][i % 4], [x, 0.8, b[1] + 0.45], [0.09, 1.6, 0.04], [-0.16, 0, 0]); },
    navetta: (k, b) => { house(k, b, RED, 3.3, '#3b3f4a', false, [8, 9, 10, 11]); k.b4([8, b[3], 11, b[3] + 0.1], 0, 2.4, '#f5f0e6'); k.b4([8.12, b[3], 9.44, b[3] + 0.13], 0.12, 2.16, RED); k.b4([9.56, b[3], 10.88, b[3] + 0.13], 0.12, 2.16, RED); },
    siilo: (k, b) => { const x = (b[0] + b[2]) / 2, z = (b[1] + b[3]) / 2; k.p('cyl', '#b9c2ca', [x, 2.4, z], [1.4, 4.8, 1.4]); for (const y of [1, 2.2, 3.4]) k.p('cyl', '#98a4ae', [x, y, z], [1.43, 0.08, 1.43]); k.p('ball', SNOW, [x, 4.75, z], [1.42, 0.8, 1.42]); },
    aitta: (k, b) => { house(k, b, '#d8b45a', 2.7, '#3b3f4a'); door(k, (b[0] + b[2]) / 2, b[3], '#4e8a5a'); },
    paalit: (k, b) => { const w = (b[2] - b[0]) / Math.max(1, Math.round((b[2] - b[0]) / 1.5)), d = (b[3] - b[1]) / Math.max(1, Math.round((b[3] - b[1]) / 1.5)); for (let x = b[0] + w / 2; x < b[2]; x += w) for (let z = b[1] + d / 2; z < b[3]; z += d) { k.p('cyl', '#eef0ea', [x, 0.62, z], [0.62, d * 0.94, 0.62], [Math.PI / 2, 0, 0]); k.p('cyl', '#cfd6c4', [x, 0.62, z], [0.4, d * 0.96, 0.4], [Math.PI / 2, 0, 0]); k.p('ball', SNOW, [x, 1.16, z], [0.5, 0.14, d * 0.45]); } },
    juna: (k, b) => { const z0 = b[1] + 0.7, z1 = b[3] - 0.35; k.b4([-30, b[1], 70, b[3] - 0.1], -0.2, 0.25, '#6d6258'); for (let x = b[0]; x < b[2] - 3; x += 11.4) { const e = Math.min(x + 11, b[2]); k.b4([x, z0, e, z1], 0.45, 2.1, '#3f8f5a'); k.b4([x, z0 - 0.02, e, z1 + 0.02], 0.45, 0.4, '#f2f0ea'); k.b4([x + 0.1, z0 + 0.1, e - 0.1, z1 - 0.1], 2.55, 0.28, SNOW); for (let q = x + 0.8; q < e - 1; q += 1.5) k.b4([q, z1, q + 1, z1 + 0.05], 1.45, 0.7, LIT); for (const q of [x + 1.4, e - 1.4]) k.b4([q - 0.7, z0 + 0.1, q + 0.7, z1 - 0.1], 0.05, 0.42, '#22252b'); } },
    penkki: (k, b) => { k.b4([b[0], b[1] + 0.2, b[2], b[3]], 0.42, 0.09, WOOD); k.b4([b[0], b[1] + 0.12, b[2], b[1] + 0.2], 0.5, 0.5, WOOD); for (const x of [b[0] + 0.2, b[2] - 0.3]) k.b4([x, b[1] + 0.2, x + 0.1, b[3] - 0.05], 0, 0.42, '#22252b'); k.b4([b[0], b[1] + 0.2, b[2], b[3]], 0.51, 0.1, SNOW); },
    terminaali: (k, b) => { house(k, b, '#e3e8ec', 3.2, '#3f5f7a', false, [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17]); k.b4([3.5, b[3], b[2] - 1.5, b[3] + 0.1], 0.3, 1.9, '#8fc0da'); for (let x = 3.5; x < b[2] - 1.4; x += 1.3) k.b4([x - 0.05, b[3], x + 0.05, b[3] + 0.14], 0, 2.3, '#5b6670'); door(k, 10, b[3], '#3f79b5'); },
    torni: (k, b) => { const x = (b[0] + b[2]) / 2, z = (b[1] + b[3]) / 2; k.p('cyl', '#dfe4e8', [x, 2, z], [0.85, 4, 0.85]); k.p('cyl', '#58a0c4', [x, 4.4, z], [1.5, 0.9, 1.5]); k.p('cyl', '#3f5f7a', [x, 3.9, z], [1.55, 0.16, 1.55]); k.p('cyl', SNOW, [x, 4.95, z], [1.6, 0.22, 1.6]); },
    // The plane points at the runway's side: its body lies along x, its wings along z.
    kone: (k, b) => { const z = (b[1] + b[3]) / 2, x0 = b[0] + 0.3, x1 = b[2] - 0.3; k.p('cyl', '#f2f4f6', [(x0 + x1) / 2, 1.15, z], [0.75, x1 - x0 - 1.6, 0.75], [0, 0, Math.PI / 2]); k.p('ball', '#f2f4f6', [x0 + 0.85, 1.15, z], [0.95, 0.75, 0.75]); k.p('cone', '#f2f4f6', [x1 - 0.3, 1.25, z], [0.7, 1.4, 0.7], [0, 0, -Math.PI / 2]); k.b4([x0 + 0.55, z - 0.5, x0 + 1.05, z + 0.5], 1.4, 0.35, '#35465a'); k.b4([x0 + 3, b[1] + 0.1, x0 + 4.7, b[3] - 0.1], 0.95, 0.14, '#c9d2da'); k.b4([x0 + 3.1, b[1] + 0.2, x0 + 4.6, b[3] - 0.2], 1.09, 0.08, SNOW); k.b4([x1 - 1.3, z - 0.07, x1 - 0.2, z + 0.07], 1.5, 1.5, '#d8432f'); k.b4([x1 - 1.2, z - 1.4, x1 - 0.4, z + 1.4], 1.5, 0.1, '#c9d2da'); for (const q of [z - 1.8, z + 1.8]) { k.p('cyl', '#4c5560', [x0 + 3.2, 0.75, q], [0.36, 1.5, 0.36], [0, 0, Math.PI / 2]); } for (const [x, q] of [[x0 + 1.4, z], [x0 + 4.4, z - 0.9], [x0 + 4.4, z + 0.9]]) k.p('cyl', '#22252b', [x, 0.28, q], [0.28, 0.2, 0.28], [Math.PI / 2, 0, 0]); for (let x = x0 + 1.9; x < x1 - 2; x += 0.55) k.b4([x, z + 0.68, x + 0.26, z + 0.77], 1.25, 0.26, '#35465a'); },
    laukut: (k, b) => { k.b4([b[0], b[1], b[2], b[3]], 0.3, 0.1, '#4c5560'); for (let z = b[1] + 0.1, i = 0; z < b[3] - 0.6; z += 0.72, i++) for (let x = b[0] + 0.12; x < b[2] - 0.6; x += 0.9, i++) k.b4([x, z, x + 0.75, z + 0.6], 0.4, 0.4 + (i % 3) * 0.16, ['#a8412f', '#3f79b5', '#6e4a32', '#4e8a5a', '#d9a53a'][i % 5]); for (const x of [b[0] + 0.1, b[2] - 0.1]) for (const z of [b[1] + 0.4, b[3] - 0.4]) k.p('cyl', '#22252b', [x, 0.2, z], [0.2, 0.12, 0.2], [0, 0, Math.PI / 2]); },
  });
  // A road's flat band between two distances from its middle, out of its points; ok tells which points it is drawn at.
  function band(pts, from, to, y, color, ok = () => true) {
    const pos = [], edge = pts.map(([x, z], i) => { const [x0, z0] = pts[Math.max(0, i - 1)], [x1, z1] = pts[Math.min(pts.length - 1, i + 1)], l = Math.hypot(x1 - x0, z1 - z0), nx = (z1 - z0) / l, nz = (x0 - x1) / l; return [x + nx * from, y, z + nz * from, x + nx * to, y, z + nz * to]; });
    for (let i = 0; i < pts.length - 1; i++) if (ok(pts[i], i)) { const [a, b] = [edge[i], edge[i + 1]]; pos.push(...a.slice(0, 3), ...b.slice(0, 3), ...a.slice(3), ...a.slice(3), ...b.slice(0, 3), ...b.slice(3)); }
    const m = new T.Mesh(new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(pos, 3)), new T.MeshLambertMaterial({ color, side: T.DoubleSide })); m.geometry.computeVertexNormals(); m.receiveShadow = true; return m;
  }
  function road(G, Y, flat) {
    for (const b of Y.gates) flat(b, -0.021, '#8d8474');
    for (const [x, z, r] of Y.crossings) { const m = new T.Mesh(new T.CircleGeometry(r, 40).rotateX(-Math.PI / 2), new T.MeshLambertMaterial({ color: '#5b5f68' })); m.position.set(x, -0.012, z); m.receiveShadow = true; G.add(m); }
    for (const { pts, half: h } of Y.roads) {
      const on = ([x, z]) => x >= 0 && z >= 0 && x <= Y.w && z <= Y.d, i0 = pts.findIndex(on), i1 = pts.length - [...pts].reverse().findIndex(on), mid = pts.slice(Math.max(0, i0 - 1), i1 + 1), clear = ([x, z]) => Y.crossings.every(c => Math.hypot(c[0] - x, c[1] - z) > c[2] + 1);
      G.add(band(mid, -h, h, -0.012, '#5b5f68')); for (const q of [h - 0.35, 0.23 - h]) G.add(band(mid, q, q + 0.12, 0, '#dfe3e8', clear));
      if (h > 3) G.add(band(mid, -0.07, 0.07, 0, '#e8c95a', (p, i) => i % 6 < 2 && clear(p)));
      // Off the map it goes on over the deep snow.
      for (const out of [pts.slice(0, i0 + 1), pts.slice(i1 - 1)]) G.add(band(out, -h, h, Y.depth + 0.03, '#5b5f68'));
    }
  }
  let yard = null;   // { key, group, snow }
  function build(g) {
    if (yard) { scene.remove(yard.group); yard.group.traverse(o => { if (o.geometry && !Object.values(GEO).includes(o.geometry)) o.geometry.dispose(); }); }
    const Y = YARDS[g.y], G = new T.Group(), k = kit(), { p, b4 } = k;
    // The flat grounds lie a centimetre or so apart. No gfx.layer here: its pull toward the camera is some
    // 5 cm, and it drew the stones over thin snow. The top of the stones is 0, where the snow begins.
    const flat = (b, y, color) => { const m = new T.Mesh(new T.PlaneGeometry(b[2] - b[0], b[3] - b[1]), new T.MeshLambertMaterial({ color })); m.rotation.x = -Math.PI / 2; m.position.set((b[0] + b[2]) / 2, y, (b[1] + b[3]) / 2); m.receiveShadow = true; G.add(m); };
    flat([-50, -40, Y.w + 50, Y.d], -0.3, '#e6eef8');
    flat([0, 0, Y.w, Y.d], -0.03, '#93a07c');
    for (const b of Y.paved) { flat(b, -0.012, '#6d7078'); for (let x = b[0]; x < b[2]; x += 1) for (let z = b[1] + ((x | 0) % 2) * 0.5; z < b[3] - 0.4; z += 1) if ((x * 7 + z * 13 | 0) % 3) flat([x + 0.04, z + 0.04, Math.min(b[2], x + 0.96), Math.min(b[3], z + 0.96)], 0, (x + z | 0) % 2 ? '#777b84' : '#73767e'); }
    if (Y.path) road(G, Y, flat);
    // The road the plough truck drives, and the far side of it.
    flat([-50, Y.d, Y.w + 50, Y.d + 5], -0.012, '#aab2bd'); flat([-50, Y.d + 1.1, Y.w + 50, Y.d + 3.7], 0, '#878e99'); flat([-50, Y.d + 5, Y.w + 50, Y.d + 40], 0.02, '#eaf1fa');
    // The deep snow round the yard.
    b4([-30, -30, 0, Y.d], -0.3, 0.3 + Y.depth, SNOW); b4([Y.w, -30, Y.w + 30, Y.d], -0.3, 0.3 + Y.depth, SNOW); b4([0, -30, Y.w, 0], -0.3, 0.3 + Y.depth, SNOW);
    for (const [kind, ...b] of Y.solid) { const own = Y.path ? kit() : k; BUILD[kind](own, b, Y); if (Y.path) G.add(model(own.parts)); }   // a long road: each by itself, so those out of sight are not drawn
    const trees = [], tree = (x, z, s) => { if (!Y.path) spruce(k, x, z, s); else if (verge(Y, x, z) > 8.5 && !Y.solid.some(b => x > b[1] - 2 && x < b[3] + 2 && z > b[2] - 2 && z < b[4] + 2)) trees.push([x, z, s]); };
    // Points beside a road, so far from its edge.
    const beside = (each, far, f) => { for (const { pts, half } of Y.roads) pts.forEach(([x, z], i) => { const q = pts[i + 1]; if (i % each || !q) return; const l = Math.hypot(q[0] - x, q[1] - z); for (const s of [-1, 1]) { const d = (half + far(i + s)) / l * s; f(x + (q[1] - z) * d, z - (q[0] - x) * d, i); } }); };
    if (Y.path) beside(3, i => 9 + (i * 5 % 4) * 1.6, (x, z, i) => tree(x, z, 1.1 + (i * 7 % 5) * 0.18));
    else for (let i = 0; i < 9; i++) { const s = 1.1 + (i * 7 % 5) * 0.18; tree(-2.2 - (i * 5 % 4), 1 + i * 2.6, s); tree(Y.w + 2.2 + (i * 3 % 4), 2 + i * 2.5, s * 1.05); }
    for (let i = 0; i < 12; i++) tree(-4 + i * (Y.w + 8) / 11, -5.5 - (i * 5 % 3), 1.5 + (i * 3 % 4) * 0.15);
    // Orange plough markers along the edges tell where the yard is under the snow.
    const poles = [], pole = (k, x, z) => { k.p('cyl', '#ff7a1f', [x, 0.75, z], [0.045, 1.5, 0.045]); k.p('cyl', '#ffffff', [x, 1.25, z], [0.05, 0.16, 0.05]); };
    if (Y.path) {
      const at = (x, z) => { if (verge(Y, x, z) > 0.15 && !Y.gates.some(b => inBox(b, x, z))) poles.push([x, z, 1]); };
      beside(3, () => 0.25, (x, z) => { if (x > 0 && x < Y.w && z > 0 && z < Y.d) at(x, z); });
      for (const [x, z, r] of Y.crossings) for (let a = 0; a < TAU; a += TAU / 15) at(x + Math.sin(a) * (r + 0.25), z + Math.cos(a) * (r + 0.25));
    } else for (let i = 0; i < g.h.length; i++) if (g.kind[i] === 0) {
      const x = (i % g.nx + 0.5) * CELL, z = (Math.floor(i / g.nx) + 0.5) * CELL;
      if (![[CELL, 0], [-CELL, 0], [0, CELL], [0, -CELL]].some(([a, c]) => kindAt(g, x + a, z + c) === PAVED) || poles.some(q => Math.hypot(q[0] - x, q[1] - z) < 2.2)) continue;
      poles.push([x, z]); pole(k, x, z);
    }
    G.add(model(k.parts));
    const crowds = Y.path ? [crowd(k => spruce(k, 0, 0, 1), trees), crowd(k => pole(k, 0, 0), poles)] : []; if (crowds.length) G.add(...crowds);
    // The snow: sheets of PART rows of cells each, whose points sit on the corners of the cells. On a long road they are
    // moved along with the camera, so that there are only as many as it sees.
    const nx = g.nx + 1, nz = g.nz + 1, all = Math.ceil(g.nz / PART);
    const grid = n => { const idx = []; for (let i = 0; i < g.nx; i += n) for (let j = 0; j < PART; j += n) { const a = j * nx + i, b = a + nx * n; idx.push(a, b, a + n, a + n, b, b + n); } return new T.BufferAttribute(new Uint32Array(idx), 1); };
    const index = grid(1), far = Y.path && grid(2), sheets = Array.from({ length: Math.min(all, 9) }, () => {
      const geo = new T.BufferGeometry(); for (const A of ['position', 'normal', 'color']) geo.setAttribute(A, new T.BufferAttribute(new Float32Array(nx * (PART + 1) * 3), 3).setUsage(T.DynamicDrawUsage));
      geo.setIndex(index); geo.boundingSphere = new T.Sphere(new T.Vector3(), Math.hypot(Y.w / 2, PART * CELL / 2) + 2);
      const m = new T.Mesh(geo, sheet); m.receiveShadow = true; m.userData.part = -1; G.add(m); return m;
    });
    // The cars stand in the middle of their own group, their front toward the road; a visitor comes in front first.
    const cars = Y.cars ? Y.cars.map((q, i) => { const c = kit(); car(c, [-1, -2, 1, 2], ['#3f79b5', '#e8c22a'][i % 2]); const m = model(c.parts); m.position.set((q.box[0] + q.box[2]) / 2, 0, 0); if (q.visit) m.rotation.y = Math.PI; G.add(m); return m; }) : [];
    const riders = Y.path ? ['#3f79b5', '#b5483f', '#e8c22a'].map(color => { const r = kit(); car(r, [-1, -2, 1, 2], color); const m = model(r.parts); G.add(m); return m; }) : [];
    const roofs = autos(Y).map(b => { const m = roofSheet(); m.position.set((b[0] + b[2]) / 2, 0, (b[1] + b[3]) / 2); G.add(m); return m; });
    scene.add(G); yard = { of: g, riders, roofs, group: G, sheets, index, far, all, crowds, nx, nz, cars };
    g.dirty = g.sunk = null;
  }
  // Many of one thing along a road: only those near the camera are drawn.
  const CROWD = 240;
  function crowd(shape, list) {
    const k = kit(); shape(k); const m = new T.InstancedMesh(fuse(T, k.parts), paint, CROWD); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.userData = { list, z: 1e9 }; return m;
  }
  function gather(m, z) {
    if (Math.abs(m.userData.z - z) < 4) return; m.userData.z = z; m.count = 0;
    for (const [x, at, s] of m.userData.list) if (at > z - 62 && at < z + 20 && m.count < CROWD) m.setMatrixAt(m.count++, M.makeScale(s, s, s).setPosition(x, 0, at));
    m.instanceMatrix.needsUpdate = true;
  }
  // Moves the points of the snow that changed, and gives the sheets the parts in sight.
  const PART = 40;
  function drift(g) {
    const boxes = [g.dirty, g.sunk].filter(Boolean), n = yard.sheets.length, from = clamp(Math.floor((eye.z - 62) / CELL / PART), 0, yard.all - n); g.dirty = g.sunk = null; let late = true;
    for (const m of yard.sheets) for (const A of Object.values(m.geometry.attributes)) A.clearUpdateRanges();
    for (let p = from; p < from + n; p++) {
      const m = yard.sheets[p % n], old = m.userData.part === p, j0 = p * PART; if (yard.far) {   // far off, every other point will do, and only the columns in sight are drawn
        const c = (j0 + PART) * CELL < eye.z - 22 ? 2 : 1, wide = Math.hypot(cam.position.z - j0 * CELL, cam.position.y) * Math.tan(cam.fov * Math.PI / 360) * cam.aspect + 4, col = x => clamp(Math.floor(x / CELL / c), 0, g.nx / c), a = col(cam.position.x - wide), of = PART / c * 6;
        m.geometry.setIndex(c > 1 ? yard.far : yard.index); m.geometry.setDrawRange(a * of, (col(cam.position.x + wide) + 1 - a) * of);
      }
      const fell = old && late && snowed(g) - m.userData.snow > 1e-5; if (fell) late = false;   // new snow all over: one sheet a frame
      if (!old || fell) { m.userData.part = p; m.userData.snow = snowed(g); m.geometry.boundingSphere.center.set(g.nx * CELL / 2, 0, (j0 + PART / 2) * CELL); redraw(g, m, j0, 0, g.nx, j0, j0 + PART); continue; }
      for (const d of boxes) redraw(g, m, j0, Math.floor(d[0] / CELL) - 1, Math.ceil(d[2] / CELL) + 1, Math.floor(d[1] / CELL) - 1, Math.ceil(d[3] / CELL) + 1);
    }
  }
  // How high the sheet lies on a corner of the cells. Bare ground: it dips under it.
  function lie(g, i, j) {
    i = clamp(i, 0, g.nx); j = clamp(j, 0, g.nz); let s = 0, n = 0;
    for (let b = Math.max(0, j - 1); b <= j && b < g.nz; b++) for (let a = Math.max(0, i - 1); a <= i && a < g.nx; a++) { const q = b * g.nx + a; if (g.kind[q] !== SOLID) { s += g.h[q]; n++; } }
    const h = n ? s / n : 0; return [h < 0.006 ? -0.06 : high(h) + (h > 0.05 ? Math.sin(i * 1.9 + j * 0.7) * Math.cos(j * 1.3) * 0.012 : 0), h];
  }
  // The points of a sheet, whose first row is top, from corner i0 to i1 and from row j0 to j1.
  function redraw(g, m, top, i0, i1, j0, j1) {
    i0 = Math.max(0, i0); i1 = Math.min(g.nx, i1); j0 = Math.max(top, j0); j1 = Math.min(top + PART, j1); if (j0 > j1 || i0 > i1) return;
    const { position: P, normal: N, color: C } = m.geometry.attributes, nx = yard.nx, w = i1 - i0 + 3, ys = [], hs = [];
    for (let j = j0 - 1; j <= j1 + 1; j++) for (let i = i0 - 1; i <= i1 + 1; i++) { const [y, h] = lie(g, i, j); ys.push(y); hs.push(h); }
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const at = (j - j0 + 1) * w + i - i0 + 1, a = ys[at - 1] - ys[at + 1], c = ys[at - w] - ys[at + w], b = 2 * CELL, l = Math.hypot(a, b, c), q = (j - top) * nx + i;
      P.setXYZ(q, i * CELL, ys[at], Math.min(j, g.nz) * CELL); N.setXYZ(q, a / l, b / l, c / l);
      const cell = j * g.nx + i, stone = i > 0 && j > 0 && i < g.nx && j < g.nz && g.kind[cell] === PAVED && g.kind[cell - g.nx - 1] === PAVED, dark = stone ? 0 : heavy(hs[at]);
      let firm = 0; if (g.hard) for (const e of [cell, cell - 1, cell - g.nx, cell - g.nx - 1]) if (g.hard[e] > 0) firm++;
      if (stone || firm) C.setXYZ(q, 0.72 - firm * 0.09, 0.84 - firm * 0.05, 1); else C.setXYZ(q, 0.94 - dark * 0.42, 0.97 - dark * 0.32, 1 - dark * 0.1);
    }
    for (const A of [P, N, C]) { A.addUpdateRange((j0 - top) * nx * 3, (j1 - j0 + 1) * nx * 3); A.needsUpdate = true; }
  }

  // The plough truck without its blade, its front toward +x. One drives past the yards, another is the player's.
  const lorry = ({ p, b4 }) => { b4([-3.2, -1.1, 1, 1.1], 0.9, 1.3, '#e8862a'); b4([1.1, -1.05, 2.9, 1.05], 0.7, 2, '#e8862a'); b4([2.2, -0.95, 2.95, 0.95], 1.7, 0.75, '#35465a'); b4([-3.2, -1, 2.8, 1], 0.55, 0.3, '#33383f'); for (const x of [-2.4, -1.2, 2]) for (const z of [-1, 1]) p('cyl', '#22252b', [x, 0.5, z], [0.5, 0.35, 0.5], [Math.PI / 2, 0, 0]); for (const z of [-0.7, 0.7]) p('box', '#fff2c0', [2.93, 1.15, z], [0.05, 0.22, 0.32]); };
  // ---- The worker and the tools ----
  const tools = TOOLS.map(t => {
    const G = new T.Group(), k = kit(), { p, b4 } = k, w = t.w, r = t.reach;
    if (t.id === 'lapio') { p('cyl', '#b98a55', [0, 0.62, r - 0.42], [0.025, 1.1, 0.025], [-0.72, 0, 0]); p('box', '#3f79b5', [0, 0.18, r], [w, 0.36, 0.04], [0.35, 0, 0]); p('box', '#22252b', [0, 1.02, r - 0.8], [0.22, 0.05, 0.05]); }
    if (t.id === 'kola' || t.id === 'levea') { const c = t.id === 'kola' ? '#d8432f' : '#e0a02f'; for (const x of [-w * 0.32, w * 0.32]) p('cyl', '#8d98a2', [x, 0.62, r - 0.4], [0.022, 1.05, 0.022], [-0.85, 0, 0]); p('cyl', '#22252b', [0, 0.97, r - 0.8], [0.03, w * 0.7, 0.03], [0, 0, Math.PI / 2]); p('box', c, [0, 0.27, r - 0.02], [w, 0.5, 0.05], [0.25, 0, 0]); p('box', c, [0, 0.03, r + 0.1], [w, 0.04, 0.3]); for (const s of [-1, 1]) p('box', c, [s * w / 2, 0.2, r + 0.08], [0.04, 0.4, 0.3]); }
    if (t.id === 'linko') { p('box', '#d8432f', [0, 0.32, r - 0.05], [w, 0.55, 0.42]); p('box', '#22252b', [0, 0.25, r + 0.17], [w - 0.12, 0.36, 0.04]); p('box', '#d8432f', [0, 0.6, r - 0.45], [0.5, 0.42, 0.5]); for (const x of [-0.3, 0.3]) { p('cyl', '#22252b', [x, 0.22, r - 0.42], [0.22, 0.14, 0.22], [0, 0, Math.PI / 2]); p('cyl', '#8d98a2', [x, 0.92, r - 0.75], [0.02, 0.5, 0.02], [-1.1, 0, 0]); } }
    if (t.id === 'traktori') { p('box', '#3f8f4a', [0, 0.85, 0.42], [0.72, 0.5, 1]); p('box', '#3f8f4a', [0, 0.62, -0.35], [0.8, 0.3, 0.9]); p('box', '#22252b', [0, 0.92, -0.42], [0.5, 0.1, 0.45]); p('box', '#22252b', [0, 1.15, -0.68], [0.5, 0.45, 0.08]); p('cyl', '#22252b', [0.24, 1.35, 0.7], [0.04, 0.55, 0.04]); p('cyl', '#22252b', [0, 1.2, 0.02], [0.2, 0.03, 0.2], [0.9, 0, 0]); for (const s of [-1, 1]) { p('cyl', '#22252b', [s * 0.52, 0.48, -0.5], [0.48, 0.24, 0.48], [0, 0, Math.PI / 2]); p('cyl', '#f0c93a', [s * 0.56, 0.48, -0.5], [0.22, 0.24, 0.22], [0, 0, Math.PI / 2]); p('cyl', '#22252b', [s * 0.46, 0.3, 0.62], [0.3, 0.2, 0.3], [0, 0, Math.PI / 2]); p('box', '#fff2c0', [s * 0.24, 0.95, 0.94], [0.14, 0.12, 0.04]); } b4([-0.08, 0.8, 0.08, r], 0.3, 0.12, '#4c5560'); p('box', '#f0c93a', [0, 0.36, r], [w, 0.66, 0.07], [0.2, 0, 0]); }
    if (t.id === 'kuormaaja') { p('box', '#f0b41a', [0, 1.05, -0.75], [1.3, 0.75, 1.3]); p('box', '#f0b41a', [0, 0.8, 0.55], [0.9, 0.5, 1.2]); p('box', '#22252b', [0, 0.72, -0.3], [0.7, 0.12, 0.5]); for (const x of [-0.5, 0.5]) for (const z of [-0.75, 0.05]) p('cyl', '#22252b', [x, 1.6, z], [0.04, 1, 0.04]); p('box', '#f0b41a', [0, 2.12, -0.35], [1.2, 0.1, 1]); for (const s of [-1, 1]) { for (const z of [-0.85, 0.85]) { p('cyl', '#22252b', [s * 0.78, 0.55, z], [0.55, 0.34, 0.55], [0, 0, Math.PI / 2]); p('cyl', '#f0b41a', [s * 0.82, 0.55, z], [0.24, 0.34, 0.24], [0, 0, Math.PI / 2]); } p('box', '#4c5560', [s * 0.36, 0.78, 1.45], [0.12, 0.16, 1.3], [0.35, 0, 0]); p('box', '#33383f', [s * w / 2, 0.45, r + 0.12], [0.06, 0.8, 0.6]); } p('box', '#33383f', [0, 0.48, r - 0.12], [w, 0.92, 0.08], [0.18, 0, 0]); p('box', '#4c5560', [0, 0.06, r + 0.12], [w, 0.07, 0.6]); }
    if (t.id === 'linkokone') { p('box', '#e8862a', [0, 1.05, -0.4], [1.3, 0.85, 1.9]); p('box', '#22252b', [0, 0.72, -0.35], [0.7, 0.12, 0.5]); for (const x of [-0.5, 0.5]) for (const z of [-0.85, 0.05]) p('cyl', '#22252b', [x, 1.75, z], [0.04, 0.8, 0.04]); p('box', '#e8862a', [0, 2.16, -0.4], [1.2, 0.1, 1.1]); p('box', '#33383f', [0, 0.6, 0.9], [0.9, 0.5, 1]); for (const s of [-1, 1]) { for (const z of [-0.95, 0.75]) { p('cyl', '#22252b', [s * 0.74, 0.5, z], [0.5, 0.32, 0.5], [0, 0, Math.PI / 2]); p('cyl', '#c9d2da', [s * 0.78, 0.5, z], [0.22, 0.32, 0.22], [0, 0, Math.PI / 2]); } p('box', '#d8432f', [s * w / 2, 0.55, r], [0.08, 1.05, 0.75]); } p('box', '#d8432f', [0, 0.95, r - 0.05], [w, 0.24, 0.7]); p('box', '#d8432f', [0, 0.5, r - 0.3], [w, 0.9, 0.08]); p('cyl', '#c9d2da', [0, 0.42, r + 0.05], [0.32, w - 0.15, 0.32], [0, 0, Math.PI / 2]); for (let x = -1.1; x <= 1.1; x += 0.44) p('cyl', '#8d98a2', [x, 0.42, r + 0.05], [0.4, 0.06, 0.4], [0, 0, Math.PI / 2 + 0.25]); }
    if (t.road) {
      lorry(k); p('box', '#c9a66b', [-1.1, 2.2, 0], [3.7, 0.12, 1.8]); p('ball', '#d8b67c', [-1, 2.2, 0], [1.5, 0.35, 0.8]); p('ball', '#ffb020', [1.6, 2.8, 0], [0.2, 0.2, 0.2]); const body = model(k.parts), c = kit(); body.rotation.y = -Math.PI / 2; body.position.z = -1.1; G.add(body);
      c.p('box', '#4c5560', [0, 0.4, -0.55], [0.9, 0.25, 1]);
      c.p('box', '#f0b41a', [0, 0.62, 0], [w + 0.15, 1.1, 0.1], [0.22, 0, 0]); c.p('box', '#33383f', [0, 0.08, 0.1], [w + 0.15, 0.16, 0.12]); for (let x = -1.2; x <= 1.2; x += 0.8) c.p('box', '#d8432f', [x, 0.95, 0.03], [0.4, 0.3, 0.1], [0.22, 0, 0]);
      const blade = G.userData.blade = model(c.parts); blade.position.z = r; G.add(blade); G.visible = false; scene.add(G); return G;
    }
    G.add(model(k.parts));
    if (t.toss) { const c = kit(); c.p('cyl', '#22252b', [0, 0, 0], [0.09, 0.6, 0.09]); c.p('box', '#22252b', [0.16, 0.33, 0], [0.34, 0.16, 0.18], [0, 0, 0.35]); G.userData.pipe = model(c.parts); G.userData.pipe.position.set(0, t.drive ? 1.35 : 0.85, r - 0.05); if (t.drive) G.userData.pipe.scale.setScalar(1.7); G.add(G.userData.pipe); }
    G.visible = false; scene.add(G); return G;
  });
  const heap = new T.Mesh(GEO.ball, white); heap.castShadow = true; scene.add(heap);
  let hero = null;
  G3D.dress = look => {
    if (hero) scene.remove(hero);
    const f = AiPelitAsut3d.figure(T, look); f.scale.setScalar(0.95); f.traverse(m => { if (m.isMesh) m.castShadow = true; });
    hero = new T.Group(); hero.add(f); hero.userData = { f, J: f.userData.joints, swing: 0 }; scene.add(hero);
  };
  G3D.dress(window.OUTFIT || { top: '#d8432f', bottom: '#26324a' });
  function pose(tool, swing, push) {
    const { f, J } = hero.userData, sit = !!TOOLS[tool].drive, s = Math.sin(swing) * (sit ? 0 : 0.55);
    f.position.set(0, sit ? (tool > 4 ? 0.02 : 0.2) : 0, sit ? -0.42 : 0);
    J.body.rotation.x = sit ? 0 : 0.12 + push * 0.16;
    J.legL.rotation.x = sit ? -1.45 : s - J.body.rotation.x; J.legR.rotation.x = sit ? -1.45 : -s - J.body.rotation.x;
    J.kneeL.rotation.x = sit ? 1.3 : Math.max(0, -s) * 0.9; J.kneeR.rotation.x = sit ? 1.3 : Math.max(0, s) * 0.9;
    J.armL.rotation.x = J.armR.rotation.x = sit ? -1 : -0.62; J.elbL.rotation.x = J.elbR.rotation.x = sit ? -0.35 : -0.5;
  }

  // ---- The car brush, under the finger ----
  const broom = (() => { const { parts, p } = kit(); p('box', '#2f6fb0', [0, 0.1, 0], [0.62, 0.1, 0.12]); p('box', '#22252b', [0, 0.01, 0], [0.58, 0.12, 0.09]); p('cyl', '#e0a02f', [0.3, 0.36, 0.5], [0.028, 1.2, 0.028], [1.15, 0, -0.5]); const m = model(parts); m.visible = false; scene.add(m); return m; })();

  // ---- The plough truck ----
  const truck = new T.Group();
  { const k = kit(), { parts, p } = k; lorry(k); p('box', '#d8432f', [3.7, 0.6, -0.1], [0.14, 1.15, 3.1], [0, 0.42, 0.15]); p('box', SNOW, [3.95, 0.35, -0.6], [0.7, 0.6, 1.9], [0, 0.42, 0]); truck.add(model(parts)); }
  const beacon = new T.Mesh(GEO.ball, new T.MeshBasicMaterial({ color: '#ffb020', toneMapped: false })); beacon.scale.set(0.2, 0.2, 0.2); beacon.position.set(1.6, 2.85, 0); truck.add(beacon); scene.add(truck);

  // ---- Loose snow in the air, and the snowfall ----
  const BITS = 400, bits = new T.InstancedMesh(new T.IcosahedronGeometry(0.07, 0), white, BITS), bit = Array.from({ length: BITS }, () => ({ t: 9, life: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, s: 1 })), M = new T.Matrix4();
  bits.frustumCulled = false; scene.add(bits); let next = 0;
  G3D.puff = (n, x, y, z, vx, vy, vz, wild, size) => { for (let i = 0; i < n; i++) { const b = bit[next = (next + 1) % BITS], r = () => (Math.random() - 0.5) * wild; Object.assign(b, { t: 0, x: x + r() * 0.3, y, z: z + r() * 0.3, vx: vx + r(), vy: vy + r() * 0.6, vz: vz + r(), s: (size || 1) * (0.6 + Math.random()) }); } };
  const FLAKES = 260, flakeAt = new Float32Array(FLAKES * 3).map(() => Math.random()), flakes = new T.Points(new T.BufferGeometry().setAttribute('position', new T.BufferAttribute(new Float32Array(FLAKES * 3), 3)), new T.PointsMaterial({ color: '#ffffff', size: 0.11, transparent: true, opacity: 0.9 }));
  flakes.frustumCulled = false; scene.add(flakes);
  const arrow = new T.Mesh(GEO.cone, new T.MeshBasicMaterial({ color: '#ff9a1f', toneMapped: false })); arrow.scale.set(0.24, 0.5, 0.24); arrow.rotation.x = Math.PI; scene.add(arrow);

  // A slow phone: the graphics library steps itself down first; then fewer pixels, then no shadows.
  let tT = 0, tN = 0, tuned = false, warm = false;
  function tune(dt) {
    if (tuned || dt <= 0) return;
    if (gfx && gfx.tier() < 3) { tT = tN = 0; warm = false; return; }
    tT += dt; tN++;
    if (tT < 2.5) return;
    const fps = tN / tT; tT = tN = 0;
    if (!warm) { warm = true; return; }
    if (fps > 45) return;
    warm = false;
    if (pr > 1.25 || !rd.shadowMap.enabled) { pr = pr > 1.5 ? 1.5 : pr > 1.25 ? 1.25 : 1; tuned = pr === 1; rd.setPixelRatio(pr); G3D.resize(); return; }
    sun.castShadow = false; rd.shadowMap.enabled = false;
    scene.traverse(o => { if (o.material) o.material.needsUpdate = true; });
  }
  let wide = false;
  G3D.resize = () => {
    const w = el.clientWidth || innerWidth, h = el.clientHeight || innerHeight;
    rd.setSize(w, h, false); wide = w > h; cam.aspect = w / h; cam.fov = wide ? 42 : clamp(2 * Math.atan(0.36 / cam.aspect) * 57.3, 45, 74); cam.updateProjectionMatrix();
  };

  const DAY = ['#c4dcec', '#fff1dc', 1.6, 1.75], NIGHT = ['#26345c', '#9db4ff', 1.25, 0.8];
  let prev = 0, lit = null, gale = 0, close = 0, spot = [0, 0]; const eye = { x: 0, z: 0 };
  // v: where the worker is between two steps. menu: the camera glides over the yard.
  G3D.draw = (g, v, clock, menu, snows, find) => {
    const dt = clamp(clock - prev, 0, 0.1), Y = YARDS[g.y], t = TOOLS[g.tool]; prev = clock;
    if (!yard || yard.of !== g) { build(g); eye.x = v.x; eye.z = v.z; }
    drift(g); for (const m of yard.crowds) gather(m, eye.z);
    if (lit !== !!Y.night) { lit = !!Y.night; const [sky, ray, h, s] = lit ? NIGHT : DAY; scene.background.set(sky); scene.fog.color.set(sky); sun.color.set(ray); hemi.intensity = h; sun.intensity = s; if (gfx) gfx.set({ zenith: lit ? '#0d1636' : '#6fa6d8', clouds: lit ? 0 : 0.4 }); }
    const posts = Y.night ? Y.solid.filter(b => b[0] === 'valo').sort((a, b) => Math.hypot(a[1] - v.x, a[2] - v.z) - Math.hypot(b[1] - v.x, b[2] - v.z)) : [];
    lamps.forEach((l, i) => { const b = posts[i]; l.intensity = b ? 26 : 0; if (b) l.position.set((b[1] + b[3]) / 2, 3.2, (b[2] + b[4]) / 2 + 0.3); });

    let tx = v.x, tz = v.z;
    if (menu) { tx = Y.w / 2 + Math.sin(clock * 0.2) * Y.w * 0.18; tz = Y.d * 0.55 + Math.cos(clock * 0.15) * 1.5; } else tune(dt);
    if (t.road && !menu) { tx += Math.sin(v.a) * g.v * 0.35; tz += Math.cos(v.a) * g.v * 0.45; }   // sees ahead
    const m = wide ? 7 : 4; tx = clamp(tx, Math.min(m, Y.w / 2), Math.max(Y.w - m, Y.w / 2)); tz = clamp(tz, 4, Y.d - (wide ? 3 : 2));
    const far = Math.hypot(tx - eye.x, tz - eye.z), k = far > 14 ? 1 : 1 - Math.exp(-dt * 6);
    eye.x += (tx - eye.x) * k; eye.z += (tz - eye.z) * k;
    const lift = t.road ? 1.75 : t.w > 2 ? 1.35 : t.drive || t.toss ? 1.18 : 1;
    cam.position.set(eye.x, 9.6 * lift, eye.z + 7.4 * lift);
    // While a car is brushed the camera comes down to it.
    const car = !menu && g.brush >= 0 ? autos(Y)[g.brush] : null; if (car) spot = [(car[0] + car[2]) / 2, (car[1] + car[3]) / 2];
    close = menu ? 0 : clamp(close + (car ? dt : -dt) * 2.5, 0, 1); const e = close * close * (3 - 2 * close), mix = (a, b) => a + (b - a) * e, d = wide ? 7 : 5.8;
    cam.position.set(mix(cam.position.x, spot[0]), mix(cam.position.y, 0.9 + d * 0.88), mix(cam.position.z, spot[1] + d * 0.47)); cam.lookAt(mix(eye.x, spot[0]), mix(0.4, 0.9), mix(eye.z - 0.7, spot[1]));
    sun.target.position.set(eye.x, 0, eye.z - 1); sun.position.set(eye.x - 8, 14, eye.z + 7);

    // The worker, sinking a little into the bank it stands on.
    const i = cellAt(g, v.x, v.z), up = i >= 0 && !t.drive ? Math.min(0.35, high(g.h[i]) * 0.5) : 0, go = Math.abs(g.v), full = t.cap ? clamp(g.load / t.cap, 0, 1) : 0;
    hero.position.set(v.x, hero.position.y + (up - hero.position.y) * Math.min(1, dt * 10), v.z); hero.rotation.y = v.a;
    hero.userData.swing = go > 0.25 ? hero.userData.swing + go * dt * 3.6 : 0;
    pose(g.tool, hero.userData.swing, full);
    tools.forEach((q, n) => { q.visible = n === g.tool; }); hero.visible = !t.road;
    const q = tools[g.tool], bx = v.x + Math.sin(v.a) * t.reach, bz = v.z + Math.cos(v.a) * t.reach;
    q.position.copy(hero.position); q.rotation.y = v.a;
    if (q.userData.pipe) q.userData.pipe.rotation.y += ((g.side - 1) * Math.PI / 2 - q.userData.pipe.rotation.y) * Math.min(1, dt * 12);
    if (q.userData.blade) q.userData.blade.rotation.y += (g.side * 0.45 - q.userData.blade.rotation.y) * Math.min(1, dt * 12);
    yard.riders.forEach((m, n) => { const q = g.riders.find(q => q.look === n); m.visible = !!q; if (q) { const [x, z, a] = lane(Y, q); m.position.set(x, 0, z); m.rotation.y = a; } });
    yard.cars.forEach((m, n) => { const c = g.cars[n]; m.visible = c.ph > 0 && c.ph < 4; m.position.z = (Y.cars[n].box[1] + Y.cars[n].box[3]) / 2 + c.s; m.position.y = c.ph === 2 && c.t > 0 ? Math.sin(clock * 60) * 0.012 : 0; });
    yard.roofs.forEach((m, n) => { const q = moving(g, n), c = q && yard.cars[n - (yard.roofs.length - yard.cars.length)]; snowCar(m, g.roofs[n]); if (c) { m.visible = c.visible; m.position.y = c.position.y; m.position.z = c.position.z; } });
    broom.visible = !!G3D.brush; if (broom.visible) broom.position.set(G3D.brush[0], carTop(G3D.brush[0] - spot[0], G3D.brush[1] - spot[1]) + 0.12, G3D.brush[1]);
    heap.visible = full > 0.02; heap.position.set(bx + Math.sin(v.a) * 0.18, hero.position.y, bz + Math.cos(v.a) * 0.18); heap.rotation.y = v.a;
    heap.scale.set(t.w * (0.3 + full * 0.22), 0.12 + full * (t.drive ? 0.7 : 0.45), 0.16 + full * (t.drive ? 0.55 : 0.3));

    truck.visible = !menu && g.plough >= 0 && g.plough < TRUCK;
    if (truck.visible) { truck.position.set((Y.mouth[0] + Y.mouth[2]) / 2 + (g.plough - TRUCK / 2) * 9, 0, Y.d + 2.2); beacon.scale.setScalar(Math.sin(clock * 14) > 0 ? 0.24 : 0.1); }

    let shown = 0;
    bit.forEach((b, n) => { if (b.t < 2.5) { b.t += dt; b.vy -= 9 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; if (b.y < 0) b.t = 9; } const s = b.t < 2.5 ? b.s : 0; if (s) shown++; M.makeScale(s, s, s).setPosition(b.x, b.y, b.z); bits.setMatrixAt(n, M); });
    bits.visible = shown > 0; bits.instanceMatrix.needsUpdate = true;
    if (g.blow > 0) gale = (gale + dt * 16) % 22;
    flakes.visible = snows || g.blow > 0; snows = flakes.visible;
    if (snows) { const P = flakes.geometry.attributes.position; for (let n = 0; n < FLAKES; n++) { P.array[n * 3] = eye.x - 11 + ((flakeAt[n * 3] * 22 + Math.sin(clock + n) * 0.5 + gale + 22) % 22); P.array[n * 3 + 1] = 9 - (flakeAt[n * 3 + 1] * 9 + clock * (1.3 + n % 5 * 0.15)) % 9; P.array[n * 3 + 2] = eye.z - 13 + flakeAt[n * 3 + 2] * 20; } P.needsUpdate = true; }
    arrow.visible = !!find; if (find) arrow.position.set(find[0], 1.3 + Math.sin(clock * 5) * 0.14, find[1]);
    rd.info.reset(); rd.render(scene, cam);
  };
  // Pictures of the tools for the shop, drawn once with the same models.
  G3D.shots = () => {
    const S = new T.Scene(), C = new T.PerspectiveCamera(30, 1.5, 0.5, 30), sunny = new T.DirectionalLight('#fff4e0', 2.4), out = [];
    sunny.position.set(-3, 6, 5); S.add(new T.HemisphereLight('#ffffff', '#9fb0c8', 2), sunny);
    const old = rd.shadowMap.enabled; rd.shadowMap.enabled = false; rd.setPixelRatio(1); rd.setSize(180, 120, false); rd.setClearColor('#000000', 0);
    TOOLS.forEach((t, n) => {
      const q = tools[n].clone(); q.visible = true; q.position.set(0, 0, 0); q.rotation.set(0, 0, 0); S.add(q);
      const mid = t.drive ? 0.45 : t.reach - 0.35, far = t.road ? 11 : t.w > 2 ? 7.6 : t.drive ? 5.6 : 3.3; C.position.set(far * 0.75, far * 0.55, mid + far * 0.7); C.lookAt(0, t.drive ? 0.6 : 0.42, mid);
      rd.render(S, C);
      const c = document.createElement('canvas'); c.width = 180; c.height = 120; c.getContext('2d').drawImage(el, 0, 0); out.push(c.toDataURL()); S.remove(q);
    });
    rd.shadowMap.enabled = old; rd.setPixelRatio(pr); G3D.resize();
    return out;
  };
  // Where a spot of the yard is on the screen, in shares of it.
  const V = new T.Vector3();
  G3D.at = (x, y, z) => { V.set(x, y, z).project(cam); return [V.x / 2 + 0.5, 0.5 - V.y / 2]; };
  // The spot of the car being brushed that lies under a point of the screen: on its cabin, else on its hood.
  G3D.pick = (u, v) => {
    V.set(u * 2 - 1, 1 - v * 2, 0.5).unproject(cam).sub(cam.position);
    const on = y => { const k = (y - cam.position.y) / V.y; return [cam.position.x + V.x * k, cam.position.z + V.z * k]; }, top = on(1.55);
    return carTop(top[0] - spot[0], top[1] - spot[1]) > 1 ? top : on(0.95);
  };
  G3D.resize(); rd.info.autoReset = false; G3D.info = () => rd.info.render; G3D.gfx = gfx; G3D.ready = true;
}).catch(e => { console.warn(e); G3D.failed = true; });
