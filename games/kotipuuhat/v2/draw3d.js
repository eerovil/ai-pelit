'use strict';
// Kotipuuhat: the picture, on the WebGL canvas #g under the 2D canvas #c. It only reads the round.
// The home is a dollhouse: a tall wall at the back, low ones elsewhere. The camera never turns, so "up" on the
// stick is always away. The close-up chores have small stages of their own, far to the right in the same scene.
window.G3D = { failed: false, ready: false, draw() {}, resize() {}, dress() {}, puff() {}, hit() {}, drag: null, flap: null, cloth: null };

// Many shapes in one, each with its own colour, each in its own frame (a turned piece of furniture).
function fuse(T, parts) {
  const pos = [], nor = [], col = [], C = new T.Color(), v = new T.Vector3(), M = new T.Matrix4(), N = new T.Matrix3();
  for (const { geo, color, at, rot, size, frame } of parts) {
    M.compose(new T.Vector3(...at), new T.Quaternion().setFromEuler(new T.Euler(...(rot || [0, 0, 0]))), new T.Vector3(...size)); if (frame) M.premultiply(frame);
    N.getNormalMatrix(M); C.set(color);
    const g = geo.index ? geo.toNonIndexed() : geo, P = g.attributes.position, Q = g.attributes.normal;
    for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(M); pos.push(v.x, v.y, v.z); v.fromBufferAttribute(Q, i).applyMatrix3(N).normalize(); nor.push(v.x, v.y, v.z); col.push(C.r, C.g, C.b); }
  }
  const out = new T.BufferGeometry();
  for (const [k, a] of [['position', pos], ['normal', nor], ['color', col]]) out.setAttribute(k, new T.Float32BufferAttribute(a, 3));
  return out;
}
const TINTS = ['#d8574a', '#3f8fb5', '#e8b53a', '#5fa86a', '#a56bb5'], WOOD = '#9a6b45', PALE = '#f6efe2', DARK = '#2b2f38';
// How far to the side a piece lies so that all of it, open flaps too, is in the middle of the picture.
const middle = (q, now) => (WASH[q.k].l * (1 - (now ? now.L : q.f.includes('L') ? 1 : 0)) - WASH[q.k].r * (1 - (now ? now.R : q.f.includes('R') ? 1 : 0))) / 2;
const STAGE = 60;   // where the close-ups stand
// The cupboard's four shelves, one for each kind of dish: the middle of each, on the stage.
const SHELF = { lautanen: [-0.52, 2.12], muki: [0.52, 2.12], lasi: [-0.52, 1.5], lusikka: [0.52, 1.5] };
const rackAt = n => [-0.72 + (n % 6) * 0.29, n < 6 ? 0.62 : 0.8, n < 6 ? 0.62 : 0.3];

window.THREE_LIB.then(T => {
  const el = document.getElementById('g');
  let rd;
  try { rd = new T.WebGLRenderer({ canvas: el, antialias: true, reversedDepthBuffer: true }); } catch (e) { G3D.failed = true; return; }
  let pr = Math.min(devicePixelRatio || 1, 2);
  rd.setPixelRatio(pr); rd.shadowMap.enabled = true; rd.shadowMap.type = T.PCFShadowMap;
  // Nothing comes nearer to the camera than about 2 m, so the near distance can be 1 m (sharp depth).
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(55, 1, 1, 90);
  scene.background = new T.Color('#f4dcc0'); scene.fog = new T.Fog('#f4dcc0', 24, 60);
  const sun = new T.DirectionalLight('#fff0dc', 1.8); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.04;
  Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 1, far: 40 });
  scene.add(new T.HemisphereLight('#fff8f0', '#b9a898', 1.6), sun, sun.target);
  const gfx = window.AiPelitGrafiikka ? AiPelitGrafiikka.setup(T, rd, scene, { zenith: '#8fc0dc', clouds: 0.3, ground: 0, bloom: false }) : null;

  const GEO = { box: new T.BoxGeometry(1, 1, 1), ball: new T.SphereGeometry(1, 14, 10), cyl: new T.CylinderGeometry(1, 1, 1, 16), cone: new T.ConeGeometry(1, 1, 12), cup: new T.CylinderGeometry(1, 0.8, 1, 14) };
  const paint = new T.MeshLambertMaterial({ vertexColors: true });
  const model = parts => { const m = new T.Mesh(fuse(T, parts), paint); m.castShadow = m.receiveShadow = true; return m; };
  const kit = () => {
    const k = { parts: [], frame: null, p: (g, color, at, size, rot) => k.parts.push({ geo: GEO[g], color, at, size, rot, frame: k.frame }) };
    k.b4 = (x0, z0, x1, z1, y0, h, color) => k.p('box', color, [(x0 + x1) / 2, y0 + h / 2, (z0 + z1) / 2], [x1 - x0, h, z1 - z0]);   // from corner to corner, standing on y0
    return k;
  };
  const picture = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t; };

  // ---- Floors: one drawn square of planks or tiles, repeated ----
  const FLOORS = {
    puu: ['#d8b48c', '#cfa97f', '#dfbe98', '#b8926a'], lauta: ['#b99070', '#b08767', '#c29a7a', '#957055'], laatta: ['#e6e0d4', '#dcd5c7', '#ece7dc', '#bdb5a6'], sini: ['#bcd3da', '#b0c9d1', '#c6dbe1', '#93adb6'],
  };
  const floors = {};
  for (const k in FLOORS) floors[k] = picture(256, 256, (c, w) => {
    const [a, b, d, line] = FLOORS[k], tiles = k === 'laatta' || k === 'sini'; c.fillStyle = line; c.fillRect(0, 0, w, w);
    for (let j = 0; j < (tiles ? 4 : 8); j++) for (let i = -1; i < (tiles ? 4 : 2); i++) { const s = tiles ? 64 : 32, x = tiles ? i * 64 : i * 128 + (j * 52) % 128; c.fillStyle = [a, b, d][(i * 5 + j * 7 + 9) % 3]; c.fillRect(x + 1, j * s + 1, (tiles ? 64 : 128) - 2, s - 2); }
  });

  // ---- Furniture: w along its front, d deep, its back at z = 0 and its front toward +z ----
  const BUILD = {
    keittio: ({ b4, p }, w, d) => { b4(0, 0, w, d, 0.08, 0.8, '#7fa38c'); b4(0, 0, w, d + 0.03, 0.88, 0.06, '#efe6d6'); for (let x = 0.05; x < w - 0.3; x += 0.62) { b4(x, d, Math.min(w - 0.04, x + 0.57), d + 0.03, 0.14, 0.68, '#8fb39c'); b4(x + 0.2, d + 0.03, x + 0.38, d + 0.06, 0.72, 0.03, '#e8c98a'); } b4(w * 0.5, 0.12, w * 0.5 + 0.6, d - 0.1, 0.93, 0.02, '#aeb8bd'); p('cyl', '#aeb8bd', [w * 0.5 + 0.3, 1.1, 0.14], [0.025, 0.34, 0.025]); b4(0.15, 0.1, 0.75, d - 0.08, 0.93, 0.02, DARK); p('cyl', '#d8574a', [0.32, 1.02, 0.35], [0.13, 0.16, 0.13]); b4(0, 0, w, 0.32, 1.55, 0.6, '#8fb39c'); },
    tiskikone: ({ b4, p }, w, d) => { b4(0, 0, w, d, 0.05, 0.83, '#e9edef'); b4(0, 0, w, d + 0.03, 0.88, 0.06, '#efe6d6'); b4(0.05, d, w - 0.05, d + 0.03, 0.72, 0.12, '#59636b'); b4(0.12, d + 0.03, w - 0.12, d + 0.07, 0.64, 0.03, '#aeb8bd'); p('ball', '#7fe08a', [w - 0.12, 0.78, d + 0.04], [0.03, 0.03, 0.02]); },
    hylly: ({ b4 }, w, d) => { b4(0, 0, w, 0.04, 0, 1.6, '#7c5234'); for (const x of [0, w - 0.05]) b4(x, 0, x + 0.05, d, 0, 1.6, WOOD); for (const y of [0.02, 0.52, 1.02, 1.55]) b4(0, 0, w, d, y, 0.05, WOOD); for (let r = 0; r < 3; r++) for (let x = 0.1, i = r; x < w * [0.55, 0.8, 0.65][r]; i++) { const t = 0.06 + (i * 7 % 4) * 0.015; b4(x, 0.06, x + t, d - 0.08, 0.07 + r * 0.5, 0.3 + (i * 5 % 4) * 0.03, TINTS[i * 3 % 5]); x += t + 0.008; } },
    sanky: ({ b4, p }, w, d) => { b4(0, 0, w, 0.1, 0, 0.95, WOOD); b4(0, 0.1, w, d, 0.12, 0.22, WOOD); b4(0.05, 0.1, w - 0.05, d - 0.03, 0.34, 0.18, PALE); b4(0.02, 0.72, w - 0.02, d, 0.36, 0.22, '#6f93b8'); b4(0.02, 0.72, w - 0.02, 0.98, 0.4, 0.21, '#dfe8f0'); for (const x of [w * 0.27, w * 0.73]) p('ball', '#ffffff', [x, 0.58, 0.4], [w * 0.19, 0.1, 0.2]); },
    sohva: ({ b4, p }, w, d) => { b4(0, 0, w, 0.24, 0.1, 0.78, '#c9785a'); b4(0, 0.2, w, d, 0.1, 0.3, '#b96a4e'); for (const x of [0, w - 0.2]) b4(x, 0, x + 0.2, d, 0.1, 0.5, '#c9785a'); for (let i = 0; i < 2; i++) b4(0.22 + i * (w - 0.42) / 2, 0.24, 0.2 + (i + 1) * (w - 0.42) / 2, d + 0.02, 0.4, 0.13, '#d68a6b'); p('box', '#e8b53a', [0.45, 0.72, 0.36], [0.38, 0.36, 0.12], [-0.25, 0, 0.1]); },
    kori: ({ b4, p }, w, d) => { p('cup', '#d9b57f', [w / 2, 0.28, d / 2], [w * 0.48, 0.56, w * 0.48]); p('cyl', '#b98f58', [w / 2, 0.55, d / 2], [w * 0.5, 0.05, w * 0.5]); p('ball', '#f2f2f2', [w / 2 - 0.08, 0.57, d / 2], [0.17, 0.09, 0.15]); p('ball', '#6f93b8', [w / 2 + 0.09, 0.57, d / 2 + 0.05], [0.14, 0.08, 0.13]); },
    laatikko: ({ b4, p }, w, d) => { b4(0, 0, w, d, 0, 0.42, '#e8b53a'); b4(0.05, 0.05, w - 0.05, d - 0.05, 0.36, 0.07, '#8f6a1e'); b4(0, 0, w, 0.06, 0.42, 0.42, '#f2c95a'); p('ball', '#d8574a', [w * 0.3, 0.46, d * 0.5], [0.14, 0.14, 0.14]); p('box', '#3f8fb5', [w * 0.62, 0.46, d * 0.55], [0.18, 0.18, 0.18], [0.3, 0.5, 0]); b4(w * 0.35, d, w * 0.65, d + 0.02, 0.12, 0.18, '#ffffff'); },
    tv: ({ b4 }, w, d) => { b4(0, 0, w, d, 0, 0.42, WOOD); b4(0.03, d, w - 0.03, d + 0.02, 0.06, 0.3, '#b07c52'); b4(w * 0.14, d * 0.3, w * 0.86, d * 0.45, 0.48, 0.62, DARK); b4(w * 0.17, d * 0.45, w * 0.83, d * 0.47, 0.51, 0.56, '#5c7f98'); b4(w * 0.42, d * 0.25, w * 0.58, d * 0.55, 0.42, 0.06, DARK); },
    kasvi: ({ p }, w, d) => { p('cup', '#c0663f', [w / 2, 0.17, d / 2], [0.19, 0.34, 0.19]); for (let i = 0; i < 11; i++) { const a = i * 2.4, r = 0.1 + (i % 4) * 0.06; p('ball', i % 2 ? '#4f8f52' : '#6bab5f', [w / 2 + Math.sin(a) * r, 0.55 + i * 0.055, d / 2 + Math.cos(a) * r], [0.09, 0.2, 0.06], [Math.cos(a) * 0.7, a, Math.sin(a) * -0.7]); } },
    takka: ({ b4, p }, w, d) => { b4(0, 0, w, d, 0, 1.15, '#e8e0d2'); b4(-0.06, 0, w + 0.06, d + 0.06, 1.15, 0.09, WOOD); b4(w * 0.2, 0, w * 0.8, d - 0.2, 1.24, 0.95, '#e8e0d2'); b4(w * 0.24, d - 0.02, w * 0.76, d + 0.02, 0.16, 0.66, '#3a2c28'); for (const [x, s] of [[0.4, 0.14], [0.5, 0.2], [0.6, 0.15]]) { p('cone', '#ff9a3a', [w * x, 0.24 + s * 0.9, d + 0.03], [s * 0.5, s * 1.9, 0.03]); p('cone', '#ffe07a', [w * x, 0.2 + s * 0.6, d + 0.05], [s * 0.28, s * 1.1, 0.03]); } p('cyl', '#7c5234', [w / 2, 0.21, d + 0.04], [0.06, w * 0.38, 0.06], [0, 0, Math.PI / 2]); },
    poyta: ({ b4, p }, w, d) => { b4(0, 0, w, d, 0.68, 0.07, '#c08a5a'); for (const x of [0.06, w - 0.14]) for (const z of [0.06, d - 0.14]) b4(x, z, x + 0.08, z + 0.08, 0, 0.68, WOOD); b4(w * 0.3, 0.02, w * 0.7, d - 0.02, 0.75, 0.012, '#e9d3cf'); p('cup', '#5fa3b5', [w / 2, 0.85, d / 2], [0.09, 0.2, 0.09]); for (let i = 0; i < 5; i++) p('ball', ['#ff9fb0', '#ffe07a', '#ffffff'][i % 3], [w / 2 + Math.sin(i * 1.3) * 0.11, 1.06 + (i % 2) * 0.05, d / 2 + Math.cos(i * 1.3) * 0.11], [0.05, 0.05, 0.05]); },
    pyykki: ({ b4, p }, w, d) => { b4(0, 0, w, d, 0.74, 0.07, '#efe6d6'); b4(0, 0.02, 0.66, d - 0.04, 0, 0.74, '#e9edef'); p('cyl', '#59636b', [0.33, 0.38, d - 0.03], [0.21, 0.04, 0.21], [Math.PI / 2, 0, 0]); p('cyl', '#9fd0e0', [0.33, 0.38, d - 0.015], [0.16, 0.04, 0.16], [Math.PI / 2, 0, 0]); for (const z of [0.03, d - 0.1]) b4(w - 0.1, z, w - 0.03, z + 0.07, 0, 0.74, WOOD); b4(w * 0.6, 0.12, w * 0.88, d - 0.12, 0.81, 0.08, '#6f93b8'); b4(w * 0.61, 0.13, w * 0.87, d - 0.13, 0.89, 0.07, '#e8b53a'); },
    amme: ({ b4, p }, w, d) => { b4(0, 0, w, d, 0.02, 0.52, '#ffffff'); b4(0.09, 0.09, w - 0.09, d - 0.09, 0.5, 0.05, '#a9d8e6'); for (let i = 0; i < 6; i++) p('ball', '#ffffff', [0.25 + i * w * 0.07, 0.57, d * (0.35 + (i % 3) * 0.15)], [0.09, 0.06, 0.09]); p('cyl', '#aeb8bd', [w - 0.2, 0.72, 0.1], [0.03, 0.34, 0.03]); },
  };
  const turned = (k, [, x0, z0, x1, z1, t]) => { const w = t % 2 ? z1 - z0 : x1 - x0, d = t % 2 ? x1 - x0 : z1 - z0; k.frame = new T.Matrix4().makeRotationY(t * Math.PI / 2).setPosition((x0 + x1) / 2, 0, (z0 + z1) / 2).multiply(new T.Matrix4().makeTranslation(-w / 2, 0, -d / 2)); return [w, d]; };

  // ---- The things that lie about, and the dishes ----
  const cache = {}, shape = (key, f) => { if (!cache[key]) { const k = kit(); f(k); cache[key] = fuse(T, k.parts); } const m = new T.Mesh(cache[key], paint); m.castShadow = true; return m; };
  const thing = (k, c) => shape(k + c, ({ p, b4 }) => {
    const t = TINTS[c];
    if (k === 'muki') { p('cup', t, [0, 0.1, 0], [0.09, 0.2, 0.09]); p('cyl', '#5a3a28', [0, 0.195, 0], [0.075, 0.015, 0.075]); b4(0.08, -0.02, 0.15, 0.02, 0.06, 0.09, t); }
    if (k === 'kirja') { b4(-0.14, -0.19, 0.14, 0.19, 0, 0.09, t); b4(-0.12, -0.18, 0.15, 0.18, 0.018, 0.055, '#fffaf0'); b4(-0.07, -0.1, 0.07, 0.02, 0.09, 0.006, '#ffe9b8'); }
    if (k === 'vaate') { p('ball', t, [0, 0.07, 0], [0.23, 0.09, 0.18]); p('ball', t, [0.13, 0.08, 0.1], [0.14, 0.08, 0.11]); p('ball', '#ffffff', [-0.11, 0.11, -0.05], [0.1, 0.06, 0.08]); b4(-0.3, -0.02, -0.12, 0.1, 0.01, 0.05, t); }
    if (k === 'tyyny') { p('ball', t, [0, 0.1, 0], [0.24, 0.11, 0.24]); p('box', t, [0, 0.1, 0], [0.38, 0.1, 0.38], [0, 0.4, 0]); p('ball', '#ffffff', [0, 0.205, 0], [0.035, 0.02, 0.035]); }
    if (k === 'lelu') [
      () => { p('ball', t, [0, 0.15, 0], [0.15, 0.15, 0.15]); p('cyl', '#ffffff', [0, 0.15, 0], [0.153, 0.05, 0.153]); },
      () => { b4(-0.2, -0.1, 0.2, 0.1, 0.06, 0.1, t); b4(-0.1, -0.09, 0.1, 0.09, 0.16, 0.09, '#dff0f8'); for (const x of [-0.12, 0.12]) for (const z of [-0.1, 0.1]) p('cyl', DARK, [x, 0.06, z], [0.06, 0.04, 0.06], [Math.PI / 2, 0, 0]); },
      () => { p('box', t, [-0.08, 0.09, 0], [0.18, 0.18, 0.18], [0, 0.3, 0]); p('box', '#3f8fb5', [0.12, 0.09, 0.04], [0.18, 0.18, 0.18], [0, -0.4, 0]); p('box', '#5fa86a', [0.02, 0.27, 0.02], [0.17, 0.17, 0.17], [0, 0.8, 0]); },
      () => { p('ball', '#b9804f', [0, 0.13, 0], [0.13, 0.14, 0.11]); p('ball', '#b9804f', [0, 0.33, 0], [0.11, 0.1, 0.1]); for (const x of [-0.08, 0.08]) { p('ball', '#b9804f', [x, 0.42, 0], [0.045, 0.045, 0.03]); p('ball', '#d9a877', [x * 1.2, 0.05, 0.11], [0.05, 0.05, 0.07]); } p('ball', '#ecd3b0', [0, 0.31, 0.09], [0.05, 0.04, 0.03]); },
      () => { for (let i = 0; i < 4; i++) p('cyl', TINTS[i], [0, 0.05 + i * 0.08, 0], [0.17 - i * 0.03, 0.075, 0.17 - i * 0.03]); p('ball', t, [0, 0.38, 0], [0.06, 0.06, 0.06]); }][c]();
  });
  const dish = k => shape('astia' + k, ({ p, b4 }) => {   // each stands in the middle of its own height
    if (k === 'lautanen') { p('cyl', '#ffffff', [0, 0, 0], [0.19, 0.03, 0.19], [Math.PI / 2, 0, 0]); p('cyl', '#7fb0cc', [0, 0, 0.012], [0.15, 0.015, 0.15], [Math.PI / 2, 0, 0]); p('cyl', '#ffffff', [0, 0, 0.018], [0.125, 0.015, 0.125], [Math.PI / 2, 0, 0]); }
    if (k === 'muki') { p('cup', '#d8574a', [0, 0, 0], [0.105, 0.22, 0.105]); p('cyl', '#8f2f28', [0, 0.106, 0], [0.085, 0.015, 0.085]); b4(0.1, -0.02, 0.17, 0.02, -0.05, 0.1, '#d8574a'); }
    if (k === 'lasi') { p('cup', '#a9dcea', [0, 0, 0], [0.085, 0.28, 0.085]); p('cyl', '#e8fbff', [0, 0.136, 0], [0.072, 0.015, 0.072]); }
    if (k === 'lusikka') { p('box', '#b9c4ca', [0, -0.05, 0], [0.035, 0.26, 0.02]); p('ball', '#cfd9de', [0, 0.12, 0], [0.06, 0.085, 0.025]); }
  });

  // ---- A home ----
  const FINE = 3;   // points of the floor's dirt picture to a cell
  const rugPicture = color => picture(192, 128, (c, w, h) => { c.fillStyle = color; c.fillRect(0, 0, w, h); c.strokeStyle = PALE; c.lineWidth = 5; c.strokeRect(10, 10, w - 20, h - 20); c.lineWidth = 2; c.strokeRect(20, 20, w - 40, h - 40); c.fillStyle = '#f2cf7a'; for (let i = 0; i < 5; i++) { const x = 40 + i * 28, y = h / 2; c.beginPath(); c.moveTo(x, y - 24); c.lineTo(x + 12, y); c.lineTo(x, y + 24); c.lineTo(x - 12, y); c.fill(); } c.fillStyle = color; for (let i = 0; i < 5; i++) c.fillRect(37 + i * 28, h / 2 - 4, 6, 8); });
  let home = null;
  function build(g) {
    if (home) { scene.remove(home.group); home.group.traverse(o => { if (o.geometry && !Object.values(GEO).includes(o.geometry) && !Object.values(cache).includes(o.geometry)) o.geometry.dispose(); if (o.material && o.material !== paint) { const own = o.material.map; if (own && !Object.values(floors).includes(own)) own.dispose(); o.material.dispose(); } }); }
    const Y = HOMES[g.y], G = new T.Group(), k = kit(), { b4, p } = k;
    const flat = (b, y, material) => { const m = new T.Mesh(new T.PlaneGeometry(b[2] - b[0], b[3] - b[1]), material); m.rotation.x = -Math.PI / 2; m.position.set((b[0] + b[2]) / 2, y, (b[1] + b[3]) / 2); m.receiveShadow = true; G.add(m); return m; };
    flat([-30, -20, Y.w + 30, Y.d + 25], -0.25, new T.MeshLambertMaterial({ color: '#9dbb7d' }));
    for (const [x0, z0, x1, z1, kind] of Y.rooms) { const m = flat([x0, z0, x1, z1], 0, new T.MeshLambertMaterial({ map: floors[kind] })), U = m.geometry.attributes.uv; for (let i = 0; i < 4; i++) U.setXY(i, U.getX(i) * (x1 - x0) / 2, U.getY(i) * (z1 - z0) / 2); }
    // Walls: tall at the back, cut low elsewhere, white where they are cut.
    const w = Y.w, d = Y.d, low = (x0, z0, x1, z1, h) => { b4(x0, z0, x1, z1, -0.25, 0.25 + h, Y.wall); b4(x0 - 0.01, z0 - 0.01, x1 + 0.01, z1 + 0.01, h, 0.03, '#fffaf2'); };
    b4(-0.16, -0.16, w + 0.16, 0, -0.25, 2.65, Y.wall); b4(-0.18, -0.18, w + 0.18, 0.01, 2.4, 0.05, '#fffaf2'); b4(0, 0, w, 0.03, 0, 0.1, '#fffaf2');
    low(-0.16, 0, 0, d + 0.12, 0.55); low(w, 0, w + 0.16, d + 0.12, 0.55); low(0, d, w, d + 0.12, 0.1);
    for (const b of Y.walls) low(...b, 0.5);
    for (let x = 1.3, i = 0; x < w - 0.6; x += 2.3, i++) {   // windows and pictures by turns along the back wall
      if (Y.solid.some(s => s[0] === 'takka' && x > s[1] - 0.7 && x < s[3] + 0.7) || Y.walls.some(b => Math.abs(b[0] - x) < 0.7)) continue;
      if (Y.solid.some(s => s[0] === 'keittio' && x < s[3] + 0.5)) continue;
      if (i % 2) { b4(x - 0.32, 0, x + 0.32, 0.04, 1.35, 0.5, WOOD); b4(x - 0.27, 0.04, x + 0.27, 0.05, 1.4, 0.4, ['#f2cf7a', '#a9d0c0', '#e9b0a0'][i % 3]); p('ball', TINTS[i % 5], [x, 1.58, 0.05], [0.13, 0.1, 0.01]); }
      else { b4(x - 0.55, 0, x + 0.55, 0.05, 1.05, 1.05, '#fffaf2'); b4(x - 0.48, 0.05, x + 0.48, 0.06, 1.12, 0.91, '#bfe3f2'); b4(x - 0.48, 0.06, x + 0.48, 0.065, 1.12, 0.26, '#a5cf8c'); b4(x - 0.02, 0.05, x + 0.02, 0.08, 1.12, 0.91, '#fffaf2'); for (const s of [-1, 1]) b4(x + s * 0.62 - 0.12, 0, x + s * 0.62 + 0.12, 0.1, 0.95, 1.25, '#e9b0a0'); }
    }
    for (const s of Y.solid) { const [a, b] = turned(k, s); BUILD[s[0]](k, a, b); } k.frame = null;
    G.add(model(k.parts));
    const rugs = Y.rugs.map(b => { const m = flat(b, 0.02, new T.MeshLambertMaterial({ map: rugPicture(b[4]) })); if (b[3] - b[1] > b[2] - b[0]) { m.geometry.dispose(); m.geometry = new T.PlaneGeometry(b[3] - b[1], b[2] - b[0]); m.rotation.z = Math.PI / 2; } return m; });
    // The tops to wipe: a see-through sheet of dust or spots on each.
    const films = g.tops.map(t => { const W = t.nx * 4, H = t.nz * 4, data = new Uint8Array(W * H * 4), map = new T.DataTexture(data, W, H, T.RGBAFormat); map.colorSpace = T.SRGBColorSpace; map.magFilter = map.minFilter = T.LinearFilter; const m = flat(t.b, t.y + 0.012, new T.MeshLambertMaterial({ map, transparent: true, depthWrite: false })), U = m.geometry.attributes.uv; for (let i = 0; i < 4; i++) U.setY(i, 1 - U.getY(i)); return { data, map, W, H, seen: -1 }; });
    // Crumbs, stains and wet shine: one see-through picture over the whole floor, and loose crumbs on top.
    const nx = g.nx * FINE, nz = g.nz * FINE, data = new Uint8Array(nx * nz * 4), R = dice(77), grain = new Float32Array(nx * nz).map((_, i) => R() * 0.5 + 0.25 + 0.25 * Math.sin((i % nx) * 0.7 + Math.sin(Math.floor(i / nx) * 0.45) * 2) * Math.cos(Math.floor(i / nx) * 0.6));
    const map = new T.DataTexture(data, nx, nz, T.RGBAFormat); map.colorSpace = T.SRGBColorSpace; map.magFilter = map.minFilter = T.LinearFilter;
    const film = flat([0, 0, w, d], 0.008, new T.MeshLambertMaterial({ map, transparent: true, depthWrite: false })), U = film.geometry.attributes.uv; for (let i = 0; i < 4; i++) U.setY(i, 1 - U.getY(i));
    const bits = [], S = dice(5); for (let i = 0; i < g.kind.length; i++) if (g.kind[i] === FLOOR) for (let n = 0; n < 2; n++) if (S() < 0.45) bits.push([i, cx_(g, i) + (S() - 0.5) * CELL, cz_(g, i) + (S() - 0.5) * CELL, 0.5 + S() * 0.8, S() * 6]);
    const crumbs = new T.InstancedMesh(new T.TetrahedronGeometry(0.035), new T.MeshLambertMaterial({ color: '#ffffff' }), Math.max(1, bits.length)), of = Array.from(g.kind, () => null), C = new T.Color();
    bits.forEach((b, n) => { (of[b[0]] = of[b[0]] || []).push(n); crumbs.setColorAt(n, C.set(['#7a5a3c', '#a5865f', '#5f5148', '#c2a578'][n % 4])); crumbs.setMatrixAt(n, new T.Matrix4().makeScale(0, 0, 0)); });
    crumbs.frustumCulled = false; G.add(crumbs);
    scene.add(G); home = { of: g, group: G, rugs, films, map, data, grain, nx, bits, on: of, crumbs, seen: new Int32Array(g.kind.length).fill(-1), things: [] }; g.dirty = true;
  }
  const M = new T.Matrix4(), QQ = new T.Quaternion(), EU = new T.Euler(), VA = new T.Vector3(), VB = new T.Vector3();
  function soil(g) {
    if (!g.dirty) return; g.dirty = false;
    const { data, grain, nx, seen, on, bits, crumbs } = home, todo = new Set();
    for (let i = 0; i < seen.length; i++) { if (g.kind[i] !== FLOOR) continue; const k = Math.ceil(g.dust[i] * 20) * 1024 + Math.ceil(g.dirt[i] * 20) * 32 + Math.ceil(g.wet[i] * 6); if (k !== seen[i]) { seen[i] = k; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const q = i + a + b * g.nx; if (q >= 0 && q < seen.length) todo.add(q); } } }
    if (!todo.size) return;
    const val = (A, i, k, j) => { const a = i % g.nx + k, b = Math.floor(i / g.nx) + j, q = b * g.nx + a; return a < 0 || b < 0 || a >= g.nx || b >= g.nz || g.kind[q] !== FLOOR ? A[i] : A[q]; };
    for (const i of todo) {
      const cx = i % g.nx * FINE, cz = Math.floor(i / g.nx) * FINE;
      for (let b = 0; b < FINE; b++) for (let a = 0; a < FINE; a++) {
        const q = (cz + b) * nx + cx + a, mix = A => (A[i] * 2 + val(A, i, a - 1, 0) + val(A, i, 0, b - 1)) / 4, G = grain[q], floor = g.kind[i] === FLOOR;
        const mud = floor ? clamp((mix(g.dirt) * 1.7 - G) * 1.6, 0, 1) * 0.78 : 0, dust = floor ? clamp(mix(g.dust) * 1.5 - G * 0.7, 0, 1) * 0.5 : 0, wet = floor ? mix(g.wet) * 0.3 : 0, all = mud + dust + wet;
        const alpha = Math.min(0.85, 1 - (1 - mud) * (1 - dust) * (1 - wet)), e = q * 4;
        if (all > 0) { data[e] = (92 * mud + 128 * dust + 225 * wet) / all; data[e + 1] = (58 * mud + 112 * dust + 243 * wet) / all; data[e + 2] = (34 * mud + 96 * dust + 255 * wet) / all; } data[e + 3] = alpha * 255;
      }
      if (on[i]) for (const n of on[i]) { const [, x, z, s, r] = bits[n], k = g.dust[i] > 0.12 ? s * (0.5 + g.dust[i]) : 0; M.compose(VA.set(x, 0.022, z), QQ.setFromEuler(EU.set(r, r * 2, 0)), VB.set(k, k, k)); crumbs.setMatrixAt(n, M); }
    }
    home.map.needsUpdate = true; crumbs.instanceMatrix.needsUpdate = true;
  }

  function smudge(g) {
    g.tops.forEach((t, n) => {
      const f = home.films[n], sum = t.d.reduce((a, v) => a + v, 0); if (f.seen === sum) return; f.seen = sum; const dust = t.k === 'tops';
      const at = (a, b) => t.d[clamp(b, 0, t.nz - 1) * t.nx + clamp(a, 0, t.nx - 1)];
      for (let j = 0; j < f.H; j++) for (let i = 0; i < f.W; i++) {
        const u = (i + 0.5) / 4 - 0.5, v = (j + 0.5) / 4 - 0.5, a = Math.floor(u), b = Math.floor(v), p = u - a, q = v - b, s = (at(a, b) * (1 - p) + at(a + 1, b) * p) * (1 - q) + (at(a, b + 1) * (1 - p) + at(a + 1, b + 1) * p) * q;
        const grain = 0.5 + 0.5 * Math.sin(i * 2.3 + j * 1.1) * Math.cos(j * 1.9 - i * 0.6), e = (j * f.W + i) * 4;
        f.data.set(dust ? [205, 198, 188] : (n + g.seed) % 2 ? [140, 44, 58] : [112, 74, 42], e); f.data[e + 3] = 255 * clamp(dust ? s * (0.6 + 0.32 * grain) : (s * 1.5 - 0.35 - grain * 0.15) * 1.3, 0, 0.92);
      }
      f.map.needsUpdate = true;
    });
  }

  // ---- The tools ----
  const toolShape = t => shape('väline' + t.id, ({ p, b4 }) => {
    const w = t.w || 0.4, r = REACH, i = SHOP.filter(q => q.line === t.line).indexOf(t), c = ['#5fa86a', '#d8574a', '#3f6fb5'][i];
    if (t.line === 'imuri') { b4(-w / 2, r - 0.13, w / 2, r + 0.13, 0.015, 0.09, c); b4(-w / 2 + 0.03, r + 0.1, w / 2 - 0.03, r + 0.14, 0.03, 0.05, '#ffe9a0'); p('cyl', '#aeb8bd', [0, 0.52, r - 0.24], [0.025, 1, 0.025], [-0.5, 0, 0]); p('cyl', c, [0, 0.72, r - 0.38], [0.09 + i * 0.025, 0.42, 0.09 + i * 0.025], [-0.5, 0, 0]); p('cyl', DARK, [0, 0.99, r - 0.5], [0.035, 0.2, 0.035], [-1.2, 0, 0]); }
    if (t.line === 'moppi') { b4(-w / 2, r - 0.12, w / 2, r + 0.12, 0.05, 0.05, c); b4(-w / 2 - 0.02, r - 0.14, w / 2 + 0.02, r + 0.14, 0.01, 0.05, t.clean ? '#dff0f8' : '#f3f3ee'); p('cyl', t.clean ? '#dfe4e8' : '#e0b27c', [0, 0.55, r - 0.25], [0.022, 1.1, 0.022], [-0.5, 0, 0]); if (t.clean) p('box', c, [0, 0.45, r - 0.2], [0.18, 0.34, 0.14], [-0.5, 0, 0]); }
    if (t.id === 'kori') { p('cup', '#d9b57f', [0, 0.2, 0], [0.3, 0.3, 0.22]); p('cyl', '#b98f58', [0, 0.35, 0], [0.31, 0.04, 0.23]); }
    if (t.id === 'kadet') for (const s of [-1, 1]) { p('ball', '#f0c8a0', [s * 0.17, 0.2, 0], [0.11, 0.13, 0.06]); for (let q = -1; q < 3; q++) p('ball', '#f0c8a0', [s * 0.17 + q * 0.055 - 0.025, 0.36, 0], [0.028, 0.1, 0.03]); }
    if (t.line === 'piiska') { const s = i ? 1.35 : 1; p('cyl', '#c08a4a', [0, -0.3, 0], [0.025, 0.7, 0.025]); for (const [x, y] of [[0, 0.32], [-0.13, 0.2], [0.13, 0.2]]) for (let a = 0; a < 10; a++) p('ball', '#d9a55f', [(x + Math.sin(a * TAU / 10) * 0.13) * s, (y + Math.cos(a * TAU / 10) * 0.13) * s, 0], [0.045, 0.045, 0.022]); }
    if (t.line === 'robotti') { p('cyl', '#f2f4f6', [0, 0.06, 0], [0.2, 0.08, 0.2]); p('cyl', DARK, [0, 0.035, 0], [0.205, 0.04, 0.205]); p('cyl', '#3f8fb5', [0, 0.105, 0.05], [0.07, 0.02, 0.07]); for (const x of [-0.06, 0.06]) p('ball', DARK, [x, 0.1, 0.15], [0.02, 0.02, 0.02]); }
  });
  const tools = {}; for (const t of SHOP) { tools[t.id] = toolShape(t); tools[t.id].visible = false; scene.add(tools[t.id]); }

  const cloths = { tops: model((k => { k.p('cyl', '#c08a4a', [0.1, 0.3, 0.16], [0.018, 0.5, 0.018], [0.6, 0, -0.4]); for (let i = 0; i < 9; i++) k.p('ball', TINTS[i % 2 ? 1 : 4], [Math.sin(i * 0.7) * 0.1, 0.05, Math.cos(i * 0.7) * 0.08], [0.09, 0.07, 0.09]); return k.parts; })(kit())), table: model((k => { k.b4(-0.15, -0.11, 0.15, 0.11, 0.01, 0.05, '#f2cf5a'); k.b4(-0.15, -0.11, 0.15, 0.11, 0.06, 0.02, '#5fa86a'); return k.parts; })(kit())) };
  for (const k in cloths) { cloths[k].visible = false; scene.add(cloths[k]); }

  // ---- The people ----
  let hero = null, kid = null;
  const person = (look, size) => { const f = AiPelitAsut3d.figure(T, look); f.scale.setScalar(size); f.traverse(m => { if (m.isMesh) m.castShadow = true; }); f.userData.swing = 0; scene.add(f); return f; };
  G3D.dress = look => { if (hero) scene.remove(hero); hero = person(look, 0.86); };
  G3D.dress(window.OUTFIT || { top: '#d8574a', bottom: '#26324a' });
  kid = person({ top: '#f2b632', bottom: '#3f6fb5', shoe: '#d8574a', hair: '#8a5a34' }, 0.5); kid.userData.joints.head.scale.setScalar(0.3);
  function walkPose(f, v, dt, arms, lean) {
    f.userData.swing = v > 0.15 ? f.userData.swing + v * dt * 4.2 / f.scale.y : 0; const J = f.userData.joints, s = Math.sin(f.userData.swing) * 0.5;
    J.body.rotation.x = lean; J.legL.rotation.x = s - lean; J.legR.rotation.x = -s - lean; J.kneeL.rotation.x = Math.max(0, -s) * 0.9; J.kneeR.rotation.x = Math.max(0, s) * 0.9;
    J.armL.rotation.x = arms ? arms : -s; J.armR.rotation.x = arms ? arms : s; J.elbL.rotation.x = J.elbR.rotation.x = arms ? -0.45 : -0.15;
  }

  // ---- Dust in the air ----
  const BITS = 260, puffs = new T.InstancedMesh(new T.IcosahedronGeometry(0.05, 0), new T.MeshLambertMaterial({ color: '#ffffff', transparent: true, opacity: 0.8 }), BITS), bit = Array.from({ length: BITS }, () => ({ t: 9 })), CC = new T.Color(); let next = 0;
  for (let i = 0; i < BITS; i++) puffs.setColorAt(i, CC); puffs.frustumCulled = false; scene.add(puffs);
  // to: a spot the bits fly into (the nozzle); without it they fall or, with float, drift off.
  G3D.puff = (n, x, y, z, o) => { for (let i = 0; i < n; i++) { const w = o.wild || 1, r = () => (Math.random() - 0.5) * w; next = (next + 1) % BITS; bit[next] = { t: 0, life: o.life || 0.8, x: x + r() * (o.wide || 0.3), y: y + r() * (o.tall || 0.1), z: z + r() * (o.wide || 0.3), vx: (o.vx || 0) + r(), vy: (o.vy || 0) + r() * 0.6, vz: (o.vz || 0) + r(), s: (o.size || 1) * (0.6 + Math.random()), to: o.to, float: o.float }; puffs.setColorAt(next, CC.set(o.color || '#a5865f')); } puffs.instanceColor.needsUpdate = true; };
  function fly(dt) {
    let shown = 0;
    bit.forEach((b, n) => { let s = 0; if (b.t < b.life) { b.t += dt; if (b.to) { const k = Math.min(1, dt * 12); b.x += (b.to[0] - b.x) * k; b.y += (b.to[1] - b.y) * k; b.z += (b.to[2] - b.z) * k; } else { b.vy -= (b.float ? 0.6 : 8) * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; } if (b.t < b.life) { shown++; s = b.s * (b.float ? 1 + b.t * 2.5 : 1) * Math.min(1, (b.life - b.t) * 4); } } M.makeScale(s, s, s).setPosition(b.x || 0, b.y || 0, b.z || 0); puffs.setMatrixAt(n, M); });
    puffs.visible = shown > 0; puffs.instanceMatrix.needsUpdate = true;
  }

  // ---- The close-ups ----
  const stages = {}, stage = f => { const G = new T.Group(), k = kit(); G.position.x = STAGE; f(k, G); G.add(model(k.parts)); G.visible = false; scene.add(G); return G; };
  const ground = (G, color, y) => { const m = new T.Mesh(new T.PlaneGeometry(40, 40), new T.MeshLambertMaterial({ color })); m.rotation.x = -Math.PI / 2; m.position.y = y; m.receiveShadow = true; G.add(m); };
  // The rug hangs over a rack in the yard. RUGW x RUGH metres; its top edge is on the bar.
  const RUGW = 2.1, RUGH = 1.4, BAR = 2.05;
  const hang = new T.Mesh(new T.PlaneGeometry(RUGW, RUGH, RX * 2, RZ * 2).translate(0, -RUGH / 2, 0), new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })); hang.castShadow = hang.receiveShadow = true;
  hang.geometry.setAttribute('color', new T.BufferAttribute(new Float32Array(hang.geometry.attributes.position.count * 3).fill(1), 3));
  let sway = 0, swayV = 0, hitT = 9, hitAt = [0.5, 0.5];
  stages.rug = stage((k, G) => {
    ground(G, '#8fb56d', 0); const { p, b4 } = k;
    for (const x of [-1.25, 1.25]) { p('cyl', WOOD, [x, 1.05, 0], [0.06, 2.1, 0.06]); p('cyl', WOOD, [x, 0.5, 0.25], [0.05, 1.15, 0.05], [-0.5, 0, 0]); p('cyl', WOOD, [x, 0.5, -0.25], [0.05, 1.15, 0.05], [0.5, 0, 0]); } p('cyl', '#7c5234', [0, BAR + 0.03, 0], [0.05, 2.8, 0.05], [0, 0, Math.PI / 2]);
    b4(-7, -7, 7, -6.8, 0, 2.6, '#a8513f'); b4(-7.2, -7.2, 7.2, -6.6, 2.6, 0.2, '#fffaf2'); for (const x of [-4, -1.3, 1.4, 4.1]) { b4(x - 0.5, -6.8, x + 0.5, -6.75, 0.9, 1.1, '#fffaf2'); b4(x - 0.42, -6.75, x + 0.42, -6.72, 0.98, 0.94, '#ffe3a0'); }
    for (let i = 0; i < 16; i++) { const x = -5 + i * 0.68, z = -2.6 - (i * 7 % 5) * 0.6; p('ball', '#6d9a52', [x, 0.1, z], [0.2, 0.22, 0.2]); p('ball', ['#ffe07a', '#ff9fb0', '#ffffff'][i % 3], [x, 0.34, z + 0.1], [0.07, 0.07, 0.07]); }
    for (const x of [-3.6, 3.4]) { p('cyl', WOOD, [x, 1, -4], [0.16, 2, 0.16]); p('ball', '#6d9a52', [x, 2.7, -4], [1.2, 1.1, 1]); p('ball', '#7dab5f', [x + 0.5, 3.2, -3.8], [0.8, 0.7, 0.7]); }
    G.add(hang);
  });
  stages.dishes = stage((k, G) => {
    ground(G, '#d9a870', 0); const { p, b4 } = k;
    b4(-6, -0.6, 6, -0.4, 0, 5, '#f0dcc8'); b4(-6, -0.4, 6, -0.02, 0.9, 0.08, '#efe6d6'); for (let x = -6; x < 6; x += 0.62) if (Math.abs(x + 0.3) > 1) b4(x + 0.02, -0.4, x + 0.6, -0.04, 0.06, 0.82, '#8fb39c');
    for (let y = 1; y < 1.2; y += 0.1) b4(-6, -0.4, 6, -0.385, y, 0.095, y > 1.05 ? '#dfe9e4' : '#cfe0d8');
    b4(-1.06, -0.4, 1.06, -0.34, 1.2, 1.26, '#6d8f7a'); for (const x of [-1.08, -0.02, 1.04]) b4(x, -0.4, x + 0.04, 0.02, 1.2, 1.26, '#8fb39c'); for (const y of [1.2, 1.82, 2.43]) b4(-1.08, -0.4, 1.08, 0.02, y, 0.04, '#8fb39c');
    // The machine: its walls, and the rack pulled out.
    b4(-0.98, -0.4, 0.98, -0.3, 0.05, 0.85, '#7f8a92'); for (const x of [-0.98, 0.93]) b4(x, -0.4, x + 0.05, 0.05, 0.05, 0.85, '#e9edef'); b4(-0.98, 0.05, 0.98, 1, 0.02, 0.05, '#cfd6da');
    for (const z of [0.12, 0.45, 0.78]) b4(-0.92, z, 0.92, z + 0.025, 0.42, 0.025, '#6f93b8'); for (let x = -0.92; x < 0.95; x += 0.145) b4(x, 0.1, x + 0.018, 0.82, 0.42, 0.018, '#6f93b8'); for (const z of [0.1, 0.8]) b4(-0.94, z, 0.94, z + 0.02, 0.62, 0.025, '#6f93b8'); for (const x of [-0.94, 0.92]) b4(x, 0.1, x + 0.02, 0.82, 0.42, 0.22, '#6f93b8');
    // One of its kind waits on each shelf and tells what belongs there.
    for (const d in SHELF) { const m = dish(d); m.position.set(SHELF[d][0] - 0.38, SHELF[d][1] - 0.02, -0.22); G.add(m); }
  });
  stages.wash = stage((k, G) => {
    ground(G, '#bcd3da', 0); const { p, b4 } = k;
    b4(-1.7, -1.25, 1.7, 1.35, 0.74, 0.08, '#d9ad7a'); for (let z = -1.25; z < 1.3; z += 0.43) b4(-1.7, z, 1.7, z + 0.012, 0.815, 0.007, '#c0925f'); for (const x of [-1.6, 1.5]) for (const z of [-1.15, 1.2]) b4(x, z, x + 0.1, z + 0.1, 0, 0.74, WOOD);
    b4(-6, -3.2, 6, -3, 0, 4, '#e6eef0');
  });
  let wash = null, plates = null, stack = null;
  // A piece of laundry on the table: pieces hinged to each other, so a fold takes with it what is already folded.
  function garment(q) {
    const c = WASH[q.k], G = new T.Group(), low = new T.Group(), col = TINTS[q.c], lite = '#' + new T.Color(col).lerp(new T.Color('#ffffff'), 0.45).getHexString(), flaps = { L: [], R: [], B: [low] };
    const cloth = (par, x0, z0, x1, z1, y, extra) => { const k = kit(); k.b4(x0, z0, x1, z1, y, 0.022, col); if (extra) extra(k); const m = model(k.parts); par.add(m); };
    const stripe = (x0, x1, z) => k => k.b4(x0, z, x1, z + 0.05, -0.003, 0.028, lite);
    low.position.y = 0.055; G.add(low);
    cloth(G, -c.w, -c.h, c.w, 0, 0, k => { if (c.sleeves) { k.p('cyl', lite, [0, 0.014, -c.h + 0.04], [0.15, 0.03, 0.1]); for (let i = 0; i < 2; i++) k.p('cyl', '#ffffff', [0, 0.026, -c.h + 0.24 + i * 0.16], [0.022, 0.01, 0.022]); } else k.b4(-c.w, -c.h, c.w, -c.h + 0.07, -0.003, 0.028, lite); });
    cloth(low, -c.w, 0, c.w, c.h, -0.055, stripe(-c.w, c.w, c.h - 0.1));
    for (const [f, side, n] of [['L', -1, c.l], ['R', 1, c.r]]) if (n) for (const [par, z0, z1, y] of [[G, -c.h, 0, 0], [low, 0, c.h, -0.055]]) {
      const hinge = new T.Group(); hinge.position.set(side * c.w, y + (f === 'L' ? 0.024 : 0.036), 0); par.add(hinge); flaps[f].push(hinge);
      const w = c.sleeves ? n * 0.42 : n, box = (a, b) => (side < 0 ? [-b, -a] : [a, b]), [x0, x1] = box(0, w);
      const extra = k => { if (c.sleeves && z0 < 0) { const [a, b] = box(w - 0.02, n + 0.12); k.b4(a, z0, b, z0 + 0.34, -(f === 'L' ? 0.024 : 0.036), 0.022, col); const [e, g] = box(n + 0.06, n + 0.125); k.b4(e, z0 - 0.003, g, z0 + 0.343, -(f === 'L' ? 0.025 : 0.037), 0.025, lite); } if (z0 === 0) stripe(x0, x1, c.h - 0.1)(k); else if (!c.sleeves) k.b4(x0, -c.h, x1, -c.h + 0.07, -0.003, 0.028, lite); };
      const k = kit(); k.b4(x0, z0, x1, z1, -(f === 'L' ? 0.024 : 0.036), 0.022, col); k.parts.push(); const e = kit(); extra(e); e.parts.forEach(q => { if (z0 === 0 || !c.sleeves) q.at[1] -= f === 'L' ? 0.024 : 0.036; }); hinge.add(model(k.parts.concat(e.parts)));
    }
    return { of: q, G, flaps, now: { L: q.f.includes('L') ? 1 : 0, R: q.f.includes('R') ? 1 : 0, B: 0 }, gone: 0 };
  }
  const setFlaps = w => { for (const h of w.flaps.L) h.rotation.z = -w.now.L * Math.PI; for (const h of w.flaps.R) h.rotation.z = w.now.R * Math.PI; for (const h of w.flaps.B) h.rotation.x = -w.now.B * Math.PI; };
  // How far from the middle of its stage the camera must be to see w x h metres.
  const distance = (w, h) => { const t = Math.tan(cam.fov * Math.PI / 360); return Math.max(h / 2 / t, w / 2 / t / cam.aspect); };
  function close(g, dt) {
    const at = g.at;
    // The furniture is wiped where it stands: the camera comes down to it, and the sun stays.
    if (at.k === 'top') {
      const { b, y, k } = g.tops[at.n], x = (b[0] + b[2]) / 2, z = (b[1] + b[3]) / 2, far = Math.max(2.4, distance(b[2] - b[0] + 0.5, (b[3] - b[1]) * 0.9 + 1.2)), c = cloths[k];
      cam.position.set(x, y + far * 0.86, z + far * 0.51); cam.lookAt(x, y, z); sun.target.position.set(x, y, z); sun.position.set(x - 4, y + 9, z + 5);
      c.visible = !!G3D.cloth; if (c.visible) c.position.set(G3D.cloth[0], y + 0.015, G3D.cloth[1]); return;
    }
    if (at.k === 'rug') {
      const d = g.rugs[at.n], C = hang.geometry.attributes.color, U = hang.geometry.attributes.uv, m = home.rugs[at.n].material.map; if (hang.material.map !== m) { hang.material.map = m; hang.material.needsUpdate = true; }
      for (let i = 0; i < C.count; i++) { const u = U.getX(i) * RX - 0.5, v = (1 - U.getY(i)) * RZ - 0.5, a = clamp(Math.floor(u), 0, RX - 1), b = clamp(Math.floor(v), 0, RZ - 1), e = clamp(a + 1, 0, RX - 1), f = clamp(b + 1, 0, RZ - 1), p = clamp(u - a, 0, 1), q = clamp(v - b, 0, 1), s = (d[b * RX + a] * (1 - p) + d[b * RX + e] * p) * (1 - q) + (d[f * RX + a] * (1 - p) + d[f * RX + e] * p) * q; C.setXYZ(i, 1 - 0.62 * s, 1 - 0.68 * s, 1 - 0.72 * s); } C.needsUpdate = true;
      swayV += (-sway * 60 - swayV * 3.2) * dt; sway += swayV * dt; hang.rotation.x = sway; hang.position.y = BAR;
      const b = tools[best(g, 'piiska').id]; hitT += dt; b.visible = hitT < 0.5; if (b.visible) { const k = Math.min(1, hitT / 0.09), out = Math.max(0, hitT - 0.12) * 2; b.position.set(STAGE + (hitAt[0] - 0.5) * RUGW + 0.1, BAR - hitAt[1] * RUGH - 0.2, 0.75 - k * 0.6 + out); b.rotation.set(0.9 - k * 0.8 + out, 0, -0.4); b.scale.setScalar(1.15); }
      const far = distance(2.9, 3.1); cam.position.set(STAGE, 1.6, far + 0.2); cam.lookAt(STAGE, 1.35, 0);
    }
    if (at.k === 'dishes') {
      if (!plates || plates.of !== g) { if (plates) plates.list.forEach(m => stages.dishes.remove(m)); plates = { of: g, list: g.dishes.map((q, n) => { const m = dish(q.k); m.position.set(...rackAt(n)); stages.dishes.add(m); return m; }) }; }
      const count = {}; plates.list.forEach((m, n) => { const q = g.dishes[n], s = SHELF[q.k]; let to = rackAt(n), tip = -0.25; if (q.s) { const i = count[q.k] = (count[q.k] || 0) + 1; to = [s[0] - 0.38 + i * 0.2, s[1] - 0.02, -0.2 + i * 0.012]; tip = 0; } else if (G3D.drag && G3D.drag.n === n) { to = [G3D.drag.x - STAGE, G3D.drag.y + 0.1, 0.95]; tip = 0; } const k = Math.min(1, dt * 16); m.position.set(m.position.x + (to[0] - m.position.x) * k, m.position.y + (to[1] - m.position.y) * k, m.position.z + (to[2] - m.position.z) * k); m.rotation.x += (tip - m.rotation.x) * k; m.scale.setScalar(G3D.drag && G3D.drag.n === n ? 1.2 : 1); });
      const far = distance(2.35, 2.9); cam.position.set(STAGE, 1.75, far + 0.4); cam.lookAt(STAGE, 1.38, 0.2);
    }
    if (at.k === 'wash') {
      const q = nextWash(g);
      if (wash && wash.of !== q) { wash.now.B += (1 - wash.now.B) * Math.min(1, dt * 14); setFlaps(wash); wash.gone += dt * 2; if (wash.gone > 0.4) { const k = clamp((wash.gone - 0.4) / 0.6, 0, 1); wash.G.position.set(k * 1.05, 0.84 + Math.sin(k * Math.PI) * 0.4, 0.2 - k * 1.05); wash.G.scale.setScalar(1 - 0.35 * k); } if (wash.gone >= 1 || !g.wash.includes(wash.of)) { stages.wash.remove(wash.G); wash = null; } }
      if (!wash && q) { wash = garment(q); wash.G.position.set(0, 0.84, 0.2); stages.wash.add(wash.G); }
      if (wash && wash.of === q) { for (const f of 'LRB') { const drag = G3D.flap && G3D.flap.f === f ? G3D.flap.k : 0, to = q.f.includes(f) ? 1 : drag; wash.now[f] += (to - wash.now[f]) * Math.min(1, dt * (drag ? 30 : 14)); } setFlaps(wash); wash.G.position.x = middle(q, wash.now); }
      const done = g.wash.filter(w => w.f.length >= folds(w).length && !(wash && wash.of === w)), key = done.length + ':' + g.seed + ':' + g.y;
      if (!stack || stack.key !== key) { if (stack) stages.wash.remove(stack.m); const k = kit(); k.b4(0.72, -1.2, 1.38, -0.6, 0.822, 0.01, '#efe6d6'); done.forEach((w, i) => { const c = WASH[w.k]; k.b4(1.05 - c.w * 0.65, -0.85 - c.h * 0.33, 1.05 + c.w * 0.65, -0.85 + c.h * 0.33, 0.835 + i * 0.075, 0.068, TINTS[w.c]); }); stack = { key, m: model(k.parts) }; stages.wash.add(stack.m); }
      const far = distance(2.6, 3); cam.position.set(STAGE, 0.84 + far * 0.92, 0.1 + far * 0.42); cam.lookAt(STAGE, 0.84, -0.02);
    }
    sun.target.position.set(STAGE, 1, 0); sun.position.set(STAGE - 4, 9, 7);
  }
  G3D.hit = (u, v) => { hitAt = [u, v]; hitT = 0; swayV -= 2.6; };
  // The spot of a close-up under a point of the screen: on the rug 0..1 both ways, on the dishes' plane, on the table.
  const V = new T.Vector3();
  G3D.pick = (u, v, what) => {
    V.set(u * 2 - 1, 1 - v * 2, 0.5).unproject(cam).sub(cam.position); const P = cam.position, at = (k) => [P.x + V.x * k, P.y + V.y * k, P.z + V.z * k];
    if (what === 'rug') { const q = at(-P.z / V.z); return [(q[0] - STAGE) / RUGW + 0.5, (BAR - q[1]) / RUGH]; }
    if (what === 'top') { const y = G3D.topY, q = at((y - P.y) / V.y); return [q[0], q[2]]; }
    if (what === 'wash') { const q = at((0.84 - P.y) / V.y); return [q[0] - STAGE, q[2] - 0.2]; }
    return at(((what === 'shelf' ? 0 : 0.95) - P.z) / V.z);
  };

  // A slow phone: the graphics library steps itself down first; then fewer pixels, then no shadows.
  let tT = 0, tN = 0, tuned = false, warm = false;
  function tune(dt) {
    if (tuned || dt <= 0) return;
    if (gfx && gfx.tier() < 3) { tT = tN = 0; warm = false; return; }
    tT += dt; tN++; if (tT < 2.5) return;
    const fps = tN / tT; tT = tN = 0;
    if (!warm) { warm = true; return; }
    if (fps > 45) return;
    warm = false;
    if (pr > 1) { pr = pr > 1.5 ? 1.5 : pr > 1.25 ? 1.25 : 1; rd.setPixelRatio(pr); G3D.resize(); return; }
    tuned = true; sun.castShadow = false; rd.shadowMap.enabled = false; scene.traverse(o => { if (o.material) o.material.needsUpdate = true; });
  }
  let wide = false;
  G3D.resize = () => { const w = el.clientWidth || innerWidth, h = el.clientHeight || innerHeight; rd.setSize(w, h, false); wide = w > h; cam.aspect = w / h; cam.fov = wide ? 40 : clamp(2 * Math.atan(0.34 / cam.aspect) * 57.3, 45, 72); cam.updateProjectionMatrix(); };

  let prev = 0; const eye = { x: 0, z: 0 }, puffT = { t: 0 };
  // v: where the player is between two steps. menu: the camera glides over the home.
  G3D.draw = (g, v, clock, menu) => {
    const dt = clamp(clock - prev, 0, 0.1), Y = HOMES[g.y]; prev = clock;
    if (!home || home.of !== g) { build(g); eye.x = v.x; eye.z = v.z; }
    soil(g); smudge(g); for (const k in cloths) cloths[k].visible = false; if (g.at && g.at.k === 'top') G3D.topY = g.tops[g.at.n].y;
    let tx = v.x, tz = v.z; if (menu) { tx = Y.w / 2 + Math.sin(clock * 0.2) * Y.w * 0.16; tz = Y.d * 0.5 + Math.cos(clock * 0.15); } else tune(dt);
    const m = wide ? 5.5 : 2.4; tx = clamp(tx, Math.min(m, Y.w / 2), Math.max(Y.w - m, Y.w / 2)); tz = clamp(tz, 2.6, Y.d - (wide ? 1.6 : 2.4));
    const k = Math.hypot(tx - eye.x, tz - eye.z) > 12 ? 1 : 1 - Math.exp(-dt * 6); eye.x += (tx - eye.x) * k; eye.z += (tz - eye.z) * k;
    cam.position.set(eye.x, 7.9, eye.z + 5.3); cam.lookAt(eye.x, 0.3, eye.z - 0.5); sun.target.position.set(eye.x, 0, eye.z - 1); sun.position.set(eye.x - 5, 11, eye.z + 6);

    const T1 = best(g, g.mop ? 'moppi' : 'imuri'); for (const id in tools) tools[id].visible = false;
    hero.position.set(v.x, 0, v.z); hero.rotation.y = v.a; walkPose(hero, g.v, dt, -0.62, 0.1);
    const t = tools[T1.id]; t.visible = true; t.position.set(v.x, 0, v.z); t.rotation.set(0, v.a, 0); t.scale.setScalar(1);
    if (g.robot) { const r = tools.robotti; r.visible = true; r.position.set(g.robot.x, 0, g.robot.z); r.rotation.y = g.robot.a; r.scale.setScalar(1); }
    kid.visible = !!g.child; if (g.child) { kid.position.set(g.child.x, 0, g.child.z); kid.rotation.y = g.child.a; walkPose(kid, g.child.v, dt, g.child.has >= 0 ? -1.2 : 0, 0); }
    // The things: on the floor, on the arm, with the child, or on their way to their place.
    const side = [Math.cos(v.a), -Math.sin(v.a)]; let n1 = 0; const basket = tools.kori, own = g.own.includes('kori'), arm = [v.x - side[0] * 0.5, v.z - side[1] * 0.5];
    basket.visible = own && held(g).length > 0; basket.position.set(arm[0], 0.62, arm[1]); basket.rotation.y = v.a; basket.scale.setScalar(1);
    while (home.things.length > g.things.length) home.group.remove(home.things.pop().m);
    g.things.forEach((q, n) => {
      let h = home.things[n]; if (!h || h.k !== q.k + q.c) { if (h) home.group.remove(h.m); h = home.things[n] = { k: q.k + q.c, m: thing(q.k, q.c), s: q.s, fly: 9, from: null }; home.group.add(h.m); h.m.rotation.y = n * 1.7; h.m.position.set(q.x, 0, q.z); }
      if (h.s !== q.s) { h.s = q.s; h.fly = 0; h.from = h.m.position.clone(); }
      h.fly += dt; const e = clamp(h.fly / 0.35, 0, 1), to = VA.set(q.x, 0.015, q.z);
      if (q.s === 1) { to.set(arm[0], (own ? 0.84 : 0.8) + Math.floor(n1 / (own ? 3 : 1)) * 0.17, arm[1]); if (own) { to.x += (n1 % 3 - 1) * 0.15 * side[0]; to.z += (n1 % 3 - 1) * 0.15 * side[1]; } n1++; }
      if (q.s === 2) to.set(g.child.x + Math.sin(g.child.a) * 0.28, 0.42, g.child.z + Math.cos(g.child.a) * 0.28);
      if (q.s === 3) to.y = 0.55;
      if (h.from && e < 1) { h.m.position.lerpVectors(h.from, to, e); h.m.position.y += Math.sin(e * Math.PI) * 0.6; } else h.m.position.copy(to);
      h.m.visible = q.s !== 3 || h.fly < 0.4; h.m.scale.setScalar(q.s === 1 ? 0.85 : q.s === 3 ? 1 - e * 0.5 : 1.15);
    });
    home.rugs.forEach((r, n) => { const d = rugLeft(g.rugs[n]); r.material.color.setRGB(1 - 0.6 * d, 1 - 0.66 * d, 1 - 0.7 * d); });
    if (g.suck > 0.004 && (puffT.t += dt) > 0.05) { puffT.t = 0; const x = v.x + Math.sin(v.a) * REACH, z = v.z + Math.cos(v.a) * REACH; G3D.puff(3, x + Math.sin(v.a) * 0.2, 0.06, z + Math.cos(v.a) * 0.2, { wide: T1.w * 1.4, life: 0.28, size: 0.6, to: [x, 0.08, z] }); }
    if (g.rub > 0.004 && (puffT.t += dt) > 0.12) { puffT.t = 0; G3D.puff(2, v.x + Math.sin(v.a) * 0.9, 0.05, v.z + Math.cos(v.a) * 0.9, { wide: T1.w, life: 0.6, size: 0.8, float: true, vy: 0.5, wild: 0.4, color: '#e6f6ff' }); }

    for (const s in stages) stages[s].visible = !menu && !!g.at && g.at.k === s;
    if (g.at && !menu) { hero.visible = false; close(g, dt); } else hero.visible = !menu;
    if (menu) { t.visible = false; }
    fly(dt); rd.info.reset(); rd.render(scene, cam);
  };
  // Pictures of the tools for the shop, drawn once with the same models.
  G3D.shots = () => {
    const S = new T.Scene(), C = new T.PerspectiveCamera(30, 1.5, 0.5, 30), sunny = new T.DirectionalLight('#fff4e0', 2.4), out = {}; sunny.position.set(-3, 6, 5); S.add(new T.HemisphereLight('#ffffff', '#c8b09f', 2), sunny);
    const old = rd.shadowMap.enabled; rd.shadowMap.enabled = false; rd.setPixelRatio(1); rd.setSize(180, 120, false); rd.setClearColor('#000000', 0);
    for (const t of SHOP) {
      const q = tools[t.id].clone(), long = t.line === 'imuri' || t.line === 'moppi', flat = t.line === 'robotti'; q.visible = true; q.position.set(0, 0, 0); q.rotation.set(0, 0, 0); q.scale.setScalar(1); S.add(q);
      if (long) { C.position.set(1.9, 1.6, 2.6); C.lookAt(0, 0.47, 0.45); } else if (flat) { C.position.set(0.4, 0.75, 1); C.lookAt(0, 0.05, 0); } else if (t.line === 'piiska') { C.position.set(0.5, 0.2, 2.6); C.lookAt(0, 0, 0); } else { C.position.set(0.4, 0.8, 1.4); C.lookAt(0, 0.24, 0); }
      rd.render(S, C); const c = document.createElement('canvas'); c.width = 180; c.height = 120; c.getContext('2d').drawImage(el, 0, 0); out[t.id] = c.toDataURL(); S.remove(q);
    }
    rd.shadowMap.enabled = old; rd.setPixelRatio(pr); G3D.resize(); return out;
  };
  // Where a spot is on the screen, in shares of it.
  G3D.at = (x, y, z) => { V.set(x, y, z).project(cam); return [V.x / 2 + 0.5, 0.5 - V.y / 2]; };
  G3D.resize(); rd.info.autoReset = false; G3D.info = () => rd.info.render; G3D.gfx = gfx; G3D.ready = true;
}).catch(e => { console.warn(e); G3D.failed = true; });
