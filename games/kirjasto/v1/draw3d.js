'use strict';
// Kirjastoapulainen: the picture, on the WebGL canvas #g under the 2D canvas #c. It only reads the
// round. The camera looks into the library from above, like into a doll's house, and never turns.
window.G3D = { failed: false, ready: false, draw() {}, resize() {}, dress() {} };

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

window.THREE_LIB.then(T => {
  const el = document.getElementById('g');
  let rd;
  try { rd = new T.WebGLRenderer({ canvas: el, antialias: true, reversedDepthBuffer: true }); } catch (e) { G3D.failed = true; return; }
  let pr = Math.min(devicePixelRatio || 1, 2);
  rd.setPixelRatio(pr); rd.shadowMap.enabled = true; rd.shadowMap.type = T.PCFShadowMap;
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(60, 1, 1, 120);
  scene.background = new T.Color('#bfe0ee');
  const hemi = new T.HemisphereLight('#fffaf0', '#b79a78', 2.3), sun = new T.DirectionalLight('#fff0d0', 2);
  sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.04;
  Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11, near: 1, far: 50 });
  scene.add(hemi, sun, sun.target);
  const gfx = window.AiPelitGrafiikka ? AiPelitGrafiikka.setup(T, rd, scene, { zenith: '#6fb0dc', clouds: 0 }) : null;
  const layer = (m, n) => (gfx ? gfx.layer(m, n) : m);

  const GEO = { box: new T.BoxGeometry(1, 1, 1), ball: new T.SphereGeometry(1, 16, 12), cyl: new T.CylinderGeometry(1, 1, 1, 18), cone: new T.ConeGeometry(1, 1, 18) };
  const paint = new T.MeshLambertMaterial({ vertexColors: true });
  const parts = [], p = (g, color, at, size, rot) => parts.push({ geo: GEO[g], color, at, size, rot });
  // A box from corner to corner, standing on y0.
  const b4 = (b, y0, h, color) => p('box', color, [(b[0] + b[2]) / 2, y0 + h / 2, (b[1] + b[3]) / 2], [b[2] - b[0], h, b[3] - b[1]]);
  const flat = (x0, z0, x1, z1, y, color, rank) => {
    const m = new T.Mesh(new T.PlaneGeometry(x1 - x0, z1 - z0), new T.MeshLambertMaterial({ color }));
    m.rotation.x = -Math.PI / 2; m.position.set((x0 + x1) / 2, y, (z0 + z1) / 2); m.receiveShadow = true; scene.add(m);
    return rank ? layer(m, rank) : m;
  };

  // ---- Outdoors and the floors ----
  flat(-40, -30, 60, 60, -0.06, '#86b865');
  flat(6.2, ROOM_D, 7.8, 24.2, -0.05, '#cdb894', 1); flat(6.2, 22.6, 20.8, 24.2, -0.05, '#cdb894', 1); flat(19.2, 21, 20.8, 22.7, -0.05, '#cdb894', 1);
  b4([-0.2, -0.2, ROOM_W + 0.2, ROOM_D + 0.2], -0.2, 0.2, '#c99a66');
  for (let i = 0; i < 14; i++) flat(i, 0, i + 0.5, ROOM_D, 0.002, '#c08f5b', 1);
  flat(0, 0, 4.95, 4.4, 0.004, '#a9cdb8', 2); flat(9.05, 0, ROOM_W, 4.4, 0.004, '#a8b9d8', 2);
  flat(9.3, 16.4, 13.6, 19.7, 0.004, '#b8574b', 2); flat(9.5, 16.6, 13.4, 19.5, 0.006, '#cf7462', 3);
  flat(6.2, 18.7, 7.8, 19.8, 0.004, '#6b5a4c', 2);

  // ---- Walls: high at the back, low where they would hide something ----
  b4([-0.2, -0.2, ROOM_W + 0.2, 0], 0, 2.7, '#f2dfb8');
  b4([-0.2, 0, 0, ROOM_D], 0, 1.5, '#ecd5a8'); b4([ROOM_W, 0, ROOM_W + 0.2, ROOM_D], 0, 1.5, '#ecd5a8');
  b4([-0.2, ROOM_D, 6.2, ROOM_D + 0.2], 0, 0.4, '#d9bc88'); b4([7.8, ROOM_D, ROOM_W + 0.2, ROOM_D + 0.2], 0, 0.4, '#d9bc88');
  for (const w of WALLS) { b4(w, 0, 0.75, '#f7ecd4'); b4([w[0] - 0.03, w[1] - 0.03, w[2] + 0.03, w[3] + 0.03], 0.75, 0.07, '#a87647'); }
  for (const x of [1.4, 3.1, 10.2, 12]) { b4([x, 0, x + 1.1, 0.03], 1.2, 1.05, '#ffffff'); b4([x + 0.07, 0.03, x + 1.03, 0.05], 1.27, 0.91, '#9fd3ee'); }
  for (const x of [6.15, 7.75]) b4([x, ROOM_D - 0.05, x + 0.1, ROOM_D + 0.25], 0, 1, '#8a5a34');

  // ---- The shelves and their books; the middle of the top row has gaps for the day's books ----
  const SLOT = 0.17, books = [], R = rng(5), slotX = k => SHELF_W / 2 + (k - 2) * SLOT * 1.25 + 0.1;
  SHELVES.forEach((s, i) => {
    const wood = '#a06a3c', x1 = s.x + SHELF_W, z1 = s.z + SHELF_D;
    b4([s.x, s.z, x1, s.z + 0.06], 0, SHELF_H, '#7d5230');
    for (const x of [s.x, x1 - 0.07]) b4([x, s.z, x + 0.07, z1], 0, SHELF_H, wood);
    for (const y of [0.06, 0.52, 0.98, SHELF_H]) b4([s.x, s.z, x1, z1], y - 0.05, 0.05, wood);
    for (const y of [0.06, 0.52, 0.98]) for (let x = 0.12; x < SHELF_W - 0.2;) {
      const w = 0.07 + R() * 0.07, h = 0.28 + R() * 0.12, free = y > 0.9 && Math.abs(x + w / 2 - SHELF_W / 2) < 0.58;
      if (!free) books.push([s.x + x + w / 2, y + h / 2, z1 - 0.2, w * 0.92, h, GENRES[i].color, R()]);
      x += w;
    }
  });
  const pile = new T.InstancedMesh(GEO.box, new T.MeshLambertMaterial({ color: '#ffffff' }), books.length);
  { const M = new T.Matrix4(), C = new T.Color(), W = new T.Color('#fff3d8'), K = new T.Color('#2b2230');
    books.forEach(([x, y, z, w, h, c, r], i) => { M.makeScale(w, h, 0.3); M.setPosition(x, y, z); pile.setMatrixAt(i, M); C.set(c).lerp(r < 0.5 ? W : K, r < 0.5 ? r : (r - 0.5) * 0.8); pile.setColorAt(i, C); });
    scene.add(pile); }

  // ---- Pictures drawn on a small canvas: the shelf signs, the emoji ----
  function picture(w, h, draw) {
    const q = document.createElement('canvas'); q.width = w; q.height = h; draw(q.getContext('2d'), w, h);
    const t = new T.CanvasTexture(q); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t;
  }
  const sign = (text, color) => picture(512, 128, (x, w, h) => {
    x.fillStyle = color; x.beginPath(); x.roundRect(3, 3, w - 6, h - 6, 26); x.fill(); x.lineWidth = 7; x.strokeStyle = '#fff'; x.stroke();
    x.fillStyle = '#fff'; x.font = '800 66px system-ui,sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, w / 2, h / 2 + 5, w - 40);
  });
  const board = (text, color, x, y, z, w) => { const m = new T.Mesh(new T.PlaneGeometry(w, w / 4), new T.MeshBasicMaterial({ map: sign(text, color), transparent: true, toneMapped: false })); m.position.set(x, y, z); m.rotation.x = -0.85; scene.add(m); return m; };
  GENRES.forEach((q, i) => board(q.icon + ' ' + q.name, q.color, SHELVES[i].x + SHELF_W / 2 + (i % 2 ? -0.55 : 0.55), SHELF_H + 0.32, SHELVES[i].z + 0.42, 2.9));
  board('☕ Taukohuone', '#3b7d63', 1.65, 1.05, 4.5, 2.4); board('💬 Kokoukset', '#47619a', 12.4, 1.05, 4.5, 2.4);
  const emoji = {}, face = e => emoji[e] || (emoji[e] = picture(128, 128, x => { x.font = '96px system-ui,sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#fff'; x.fillText(e, 64, 70); }));
  const sprite = (tex, s) => { const o = new T.Sprite(new T.SpriteMaterial({ map: tex, depthTest: false, transparent: true, toneMapped: false })); o.scale.setScalar(s); o.renderOrder = 20; scene.add(o); return o; };

  // ---- Furniture ----
  const box = id => PLACES.find(q => q.id === id).box, mid = b => [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
  { const b = box('sohva'); b4(b, 0.1, 0.35, '#3f7f8c'); b4([b[2] - 0.22, b[1], b[2], b[3]], 0.1, 0.85, '#356d79'); b4([b[0], b[1], b[2], b[1] + 0.2], 0.1, 0.55, '#356d79'); b4([b[0], b[3] - 0.2, b[2], b[3]], 0.1, 0.55, '#356d79'); p('box', '#f3c13a', [13.35, 0.6, 17.4], [0.16, 0.36, 0.38], [0, 0, -0.4]); }
  { const [x, z] = mid(box('teltta')); p('cone', '#f0b84a', [x, 0.8, z], [0.95, 1.6, 0.95]); p('cone', '#5b3b6e', [x - 0.1, 0.46, z - 0.45], [0.42, 0.95, 0.42]); p('ball', '#d8423a', [x, 1.62, z], [0.09, 0.09, 0.09]); }
  { const [x, z] = mid(box('kasvi')); p('cyl', '#c46a43', [x, 0.25, z], [0.28, 0.5, 0.28]); for (let i = 0; i < 9; i++) { const a = i * 2.4; p('ball', i % 2 ? '#3f9148' : '#57a94f', [x + Math.sin(a) * 0.24, 0.75 + i * 0.08, z + Math.cos(a) * 0.24], [0.17, 0.3, 0.17], [Math.cos(a) * 0.7, 0, -Math.sin(a) * 0.7]); } }
  { const b = box('akvaario'); b4(b, 0, 0.6, '#7d5230'); b4([b[0] + 0.05, b[1] + 0.05, b[2] - 0.05, b[3] - 0.05], 0.6, 0.08, '#e8d49a'); b4([b[0], b[1], b[2], b[1] + 0.05], 0.6, 0.75, '#2d6f96'); for (let i = 0; i < 4; i++) p('cone', '#3f9a4a', [b[0] + 0.3 + i * 0.42, 0.85, 0.45], [0.06, 0.4, 0.06]); }
  { const [x, z] = mid(box('pallo')); p('cyl', '#7d5230', [x, 0.03, z], [0.28, 0.06, 0.28]); p('cyl', '#7d5230', [x, 0.3, z], [0.05, 0.6, 0.05]); p('ball', '#3d8fd0', [x, 0.92, z], [0.36, 0.36, 0.36]); for (const [a, h, s] of [[0.3, 0.1, 0.2], [1.6, -0.08, 0.17], [-1, 0.12, 0.18], [3.2, 0.06, 0.22]]) p('ball', '#62b356', [x + Math.sin(a) * 0.24, 0.92 + h, z + Math.cos(a) * 0.24], [s * 0.75, s, s * 0.75]); }
  { const b = box('naulakko'); b4([0, b[1], 0.1, b[3]], 0.95, 0.12, '#7d5230'); ['#c8452f', '#3f6fb5', '#e3b23c', '#4e9a5a'].forEach((c, i) => { p('box', c, [0.3, 0.62, b[1] + 0.3 + i * 0.47], [0.34, 0.85, 0.36]); p('ball', c, [0.3, 1.05, b[1] + 0.3 + i * 0.47], [0.17, 0.1, 0.18]); }); }
  { const b = box('tulostin'); b4(b, 0, 0.65, '#8d949c'); b4([b[0], b[1], b[2], b[3] - 0.15], 0.65, 0.3, '#e9ecef'); b4([b[0] + 0.2, b[3] - 0.3, b[2] - 0.2, b[3] + 0.05], 0.68, 0.04, '#ffffff'); b4([b[0] + 0.1, b[1] + 0.05, b[0] + 0.35, b[1] + 0.2], 0.95, 0.03, '#3f9a4a'); }
  { const b = box('laatikot'); b4([b[0], b[1], b[2], b[1] + 0.7], 0, 0.55, '#c7965a'); b4([b[0] + 0.1, b[1] + 0.72, b[2] - 0.05, b[3]], 0, 0.45, '#b98549'); b4([b[0] + 0.15, b[1] + 0.05, b[2] - 0.15, b[1] + 0.6], 0.55, 0.4, '#d3a66c'); b4([b[0], b[1] + 0.3, b[2], b[1] + 0.38], 0.55, 0.01, '#efe0b8'); }
  { const b = box('jaakaappi'); b4(b, 0, 1.6, '#f2f5f7'); b4([b[0], b[3], b[2], b[3] + 0.02], 1.02, 0.03, '#b4bdc4'); b4([b[2] - 0.14, b[3], b[2] - 0.08, b[3] + 0.06], 0.65, 0.3, '#8d949c'); }
  { const [x, z] = mid(box('kori')); p('cyl', '#5d7f95', [x, 0.25, z], [0.2, 0.5, 0.2]); for (const [q, w] of [[-0.06, 0.05], [0.08, -0.05], [0, 0.1]]) p('ball', '#ffffff', [x + q, 0.52, z + w], [0.09, 0.08, 0.09]); }
  b4([1.2, 0.15, 3.2, 0.75], 0, 0.8, '#d7a86a'); b4([1.15, 0.1, 3.25, 0.8], 0.8, 0.05, '#f4f0e6'); p('box', '#3b3f45', [1.6, 1.02, 0.4], [0.32, 0.36, 0.3]); p('cyl', '#c8452f', [2.2, 0.93, 0.45], [0.07, 0.15, 0.07]); p('cyl', '#3f86f0', [2.45, 0.93, 0.5], [0.07, 0.15, 0.07]);
  for (const [t, c] of [[MEET.table, '#b98a55'], [LUNCH.table, '#f4ead4']]) { b4(t, 0.66, 0.07, c); for (const x of [t[0] + 0.1, t[2] - 0.2]) for (const z of [t[1] + 0.1, t[3] - 0.2]) b4([x, z, x + 0.1, z + 0.1], 0, 0.66, '#7d5230'); }
  const seat = (x, z) => { p('box', '#c8763f', [x, 0.42, z], [0.5, 0.07, 0.5]); p('cyl', '#5a4a3a', [x, 0.2, z], [0.05, 0.4, 0.05]); };
  seat(11.5, 1.05); seat(9.85, 2.15); seat(13.15, 2.15); seat(11.5, 3.3); seat(2.4, 3.3); seat(2.4, 1.15);
  b4([11.1, 1.9, 11.4, 2.2], 0.73, 0.02, '#ffffff'); b4([11.7, 2.1, 12, 2.4], 0.73, 0.02, '#ffffff');
  b4(DESK, 0, 0.85, '#a06a3c'); b4([DESK[0] - 0.06, DESK[1] - 0.06, DESK[2] + 0.06, DESK[3] + 0.06], 0.85, 0.06, '#e9c48c'); b4([3.7, 16.2, 4.3, 16.26], 0.95, 0.4, '#3b3f45'); b4([3.9, 16.1, 4.1, 16.3], 0.91, 0.06, '#3b3f45'); b4([2, 16.2, 2.35, 16.45], 0.91, 0.16, '#d8423a'); b4([2.02, 16.22, 2.3, 16.44], 1.07, 0.06, '#3566c9');
  b4([CART[0], CART[1], CART[2], CART[3]], 0.25, 0.05, '#4a7f9a'); b4([CART[0], CART[1], CART[2], CART[3]], 0.62, 0.05, '#4a7f9a');
  for (const x of [CART[0], CART[2] - 0.05]) for (const z of [CART[1], CART[3] - 0.05]) { b4([x, z, x + 0.05, z + 0.05], 0.1, 0.8, '#345b70'); p('ball', '#222222', [x + 0.025, 0.07, z + 0.025], [0.07, 0.07, 0.07]); }

  // ---- Home, down the path ----
  b4([17.6, 17.4, 22.4, 20.6], 0, 2.2, '#c8503a'); b4([19.5, 20.55, 20.5, 20.66], 0, 1.7, '#f4ead4'); b4([19.6, 20.6, 20.4, 20.7], 0, 1.6, '#3f6f52');
  p('box', '#4b3a3a', [20, 2.75, 19.9], [5.3, 0.14, 2.5], [0.55, 0, 0]); p('box', '#4b3a3a', [20, 2.75, 18.1], [5.3, 0.14, 2.5], [-0.55, 0, 0]); b4([21.3, 18.4, 21.8, 18.9], 2.6, 1.1, '#8e5a44');
  for (const [x, z, s] of [[2, 23.4, 1], [10.5, 26, 1.2], [15.4, 19.6, 1.1], [16.4, 26.4, 0.9], [24.4, 22.4, 1.2], [-2.5, 21.5, 1.1], [-2.6, 12, 1.2], [16.6, 9, 1.2], [4.5, 26.8, 0.9], [13, 21.6, 0.7]]) { p('cyl', '#80583a', [x, s * 0.5, z], [0.16 * s, s, 0.16 * s]); p('ball', '#4f9a48', [x, s * 1.7, z], [0.95 * s, 1.05 * s, 0.95 * s]); p('ball', '#63ad55', [x + 0.35 * s, s * 2.1, z + 0.3 * s], [0.6 * s, 0.6 * s, 0.6 * s]); }
  const solid = new T.Mesh(fuse(T, parts), paint); solid.castShadow = solid.receiveShadow = true; scene.add(solid);
  const pane = new T.MeshBasicMaterial({ color: '#4d6a86' }); for (const x of [18.1, 21]) { const m = new T.Mesh(new T.PlaneGeometry(0.9, 0.8), pane); m.position.set(x + 0.2, 1.3, 20.63); scene.add(m); }
  const tank = new T.Mesh(GEO.box, new T.MeshLambertMaterial({ color: '#7fd0ee', transparent: true, opacity: 0.35 })); tank.position.set(7.5, 0.98, 0.62); tank.scale.set(1.78, 0.74, 0.64); scene.add(tank);
  const fish = ['#ff8a2a', '#ffd23f', '#e8483f'].map((c, i) => { const m = new T.Mesh(GEO.ball, new T.MeshLambertMaterial({ color: c })); m.scale.set(0.11, 0.07, 0.04); m.userData.i = i; scene.add(m); return m; });

  // ---- People ----
  const body = (look, size) => { const f = AiPelitAsut3d.figure(T, look), o = new T.Group(); f.scale.setScalar(size); f.traverse(m => { if (m.isMesh) m.castShadow = true; }); o.add(f); o.userData.f = f; o.userData.J = f.userData.joints; o.userData.size = size; scene.add(o); return o; };
  const folk = Object.fromEntries(Object.entries(PEOPLE).map(([id, q]) => [id, body(q.look, q.size)]));
  { const foot = folk.aaro.userData.J.kneeL; folk.aaro.userData.shoe = foot.children[foot.children.length - 1]; }
  let hero = null;
  G3D.dress = look => { if (hero) scene.remove(hero); hero = body(look, 0.9); };
  G3D.dress(window.OUTFIT || PEOPLE.olli.look);
  function pose(o, sit, swing, carry, wave) {
    const J = o.userData.J, s = Math.sin(swing) * (sit ? 0 : 0.6);
    o.userData.f.position.y = sit ? -0.4 * o.userData.size : 0;
    J.legL.rotation.x = sit ? -1.5 : s; J.legR.rotation.x = sit ? -1.5 : -s;
    J.kneeL.rotation.x = sit ? 1.5 : Math.max(0, -s) * 0.9; J.kneeR.rotation.x = sit ? 1.5 : Math.max(0, s) * 0.9;
    J.armL.rotation.x = carry ? -0.75 : sit ? -0.7 : -s * 0.8; J.armR.rotation.x = carry ? -0.75 : sit ? -0.7 : s * 0.8;
    J.elbL.rotation.x = J.elbR.rotation.x = carry ? -0.8 : sit ? -0.6 : -0.15;
    J.armR.rotation.z = 0;
    if (wave) { J.armR.rotation.x = -0.2; J.armR.rotation.z = 2.5 + Math.sin(wave * 8) * 0.25; J.elbR.rotation.x = 0; }
  }
  const mats = GENRES.map(q => new T.MeshLambertMaterial({ color: q.color })), grey = new T.MeshLambertMaterial({ color: '#8b6f5a' });
  const loose = Array.from({ length: 10 }, () => { const m = new T.Mesh(GEO.box, grey); m.castShadow = true; scene.add(m); return m; });
  const arrow = new T.Mesh(GEO.cone, new T.MeshBasicMaterial({ color: '#ffd021', toneMapped: false })); arrow.scale.set(0.24, 0.5, 0.24); arrow.rotation.x = Math.PI; scene.add(arrow);
  const asks = PLACES.map(q => { const s = sprite(face('❓'), 0.7); s.position.set((q.box[0] + q.box[2]) / 2, 1.9, (q.box[1] + q.box[3]) / 2); return s; });
  const thing = sprite(face('🧦'), 0.85), sos = sprite(face('❗'), 0.6);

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
    rd.setSize(w, h, false); wide = w > h; cam.aspect = w / h; cam.fov = wide ? 44 : clamp(2 * Math.atan(0.315 / cam.aspect) * 57.3, 45, 72); cam.updateProjectionMatrix();
  };

  const DAY = { sky: new T.Color('#fff0d0'), hemi: 2.3, sun: 2 }, EVE = new T.Color('#ff9a4a'), LIT = new T.Color('#ffd873'), DIM = new T.Color('#4d6a86');
  let prev = 0, dusk = 0;
  const eye = { x: 7, z: 12 };
  // v: where the player is between two steps. menu: the camera glides slowly over the library.
  G3D.draw = (g, v, clock, menu) => {
    const dt = clamp(clock - prev, 0, 0.1); prev = clock;
    const home = g.phase === 'koti' || g.phase === 'valmis';
    let tx = v.x, tz = v.z;
    if (menu && !home) { tx = 7 + Math.sin(clock * 0.16) * 3; tz = 10.5 + Math.cos(clock * 0.11) * 5; }
    else { tune(dt); if (g.sit) tz += wide ? 1.2 : -0.8; if (!home) { const m = wide ? 5.5 : 3.1; tx = clamp(tx, m, ROOM_W - m); tz = clamp(tz, 3, ROOM_D - (wide ? 3 : 4.6)); } }
    // A jump (a new day, a loaded save) cuts; the menu, the seat and the door glide.
    const far = Math.hypot(tx - eye.x, tz - eye.z), k = far > 9 ? 1 : 1 - Math.exp(-dt * 7);
    eye.x += (tx - eye.x) * k; eye.z += (tz - eye.z) * k;
    cam.position.set(eye.x, wide ? 10.4 : 10, eye.z + (wide ? 7.6 : 7.6)); cam.lookAt(eye.x, 0.6, eye.z - 0.3);
    sun.target.position.set(eye.x, 0, eye.z - 1); sun.position.set(eye.x + 7, 17, eye.z + 6);
    dusk += ((home ? 1 : g.phase === 'lahto' ? 0.55 : 0) - dusk) * Math.min(1, dt * 1.5);
    sun.color.copy(DAY.sky).lerp(EVE, dusk); hemi.intensity = DAY.hemi - dusk * 1.1; sun.intensity = DAY.sun - dusk * 0.5; pane.color.copy(DIM).lerp(LIT, dusk);

    // The helper and what is carried.
    const c = g.sit ? (g.sit === 'kokous' ? MEET.chair : LUNCH.chair) : null, h = held(g), bring = g.phase === 'vie', go = Math.hypot(g.vx, g.vz);
    hero.position.set(c ? c[0] : v.x, 0, c ? c[1] : v.z);
    const turn = Math.atan2(Math.sin((c ? c[2] : g.a) - hero.rotation.y), Math.cos((c ? c[2] : g.a) - hero.rotation.y)); hero.rotation.y += turn * Math.min(1, dt * 14);
    hero.visible = g.phase !== 'valmis' || menu;
    hero.userData.swing = go > 0.3 ? (hero.userData.swing || 0) + go * dt * 3.4 : 0;
    pose(hero, !!c, hero.userData.swing, h.length > 0);
    if (g.phase === 'valmis') hero.visible = false;

    const D = DAYS[g.day], sinA = Math.sin(hero.rotation.y), cosA = Math.cos(hero.rotation.y), onShelf = {};
    const cart = onCart(g);
    loose.forEach((m, i) => {
      const b = g.books[i]; m.visible = !!b && b.at !== 'tulee'; if (!m.visible) return;
      m.material = D.plain && !b.missed && b.at !== 'hylly' ? grey : mats[b.genre];
      if (b.at === 'karry') { const n = cart.indexOf(b); m.position.set(6.7 + (n % 5) * 0.15, 0.85, 15.35); m.rotation.set(0, 0, 0); m.scale.set(0.12, 0.38, 0.32); }
      else if (b.at === 'kasi') { const n = h.indexOf(b); m.position.set(hero.position.x + sinA * 0.42, 0.98 + n * 0.12, hero.position.z + cosA * 0.42); m.rotation.set(0, hero.rotation.y, 0); m.scale.set(0.42, 0.11, 0.32); }
      else { const s = SHELVES[b.genre], n = onShelf[b.genre] = (onShelf[b.genre] || 0) + 1; m.position.set(s.x + slotX(n), 0.98 + 0.2, s.z + SHELF_D - 0.17); m.rotation.set(0, 0, 0); m.scale.set(SLOT, 0.4, 0.32); }
    });

    for (const id in folk) {
      const o = folk[id], [x, z, a, sits] = personAt(g, id), mine = id === D.owner, sad = mine && ['aamu', 'kokous', 'etsi', 'vie'].includes(g.phase);
      o.position.set(x, 0, z); o.rotation.y = a;
      pose(o, sits, 0, false, !sits && (g.phase === 'vie' && mine || g.phase === 'lahto') ? clock : 0);
      if (id === 'aaro') { o.userData.shoe.visible = !sad; if (sad && !sits) { o.userData.J.legL.rotation.x = -0.7; o.userData.J.kneeL.rotation.x = 1.3; o.position.y = Math.abs(Math.sin(clock * 5)) * 0.14; } }
      if (mine) { sos.visible = !menu && sad && g.phase !== 'aamu'; sos.position.set(x, PEOPLE[id].size * 1.8 + 0.55, z); }
    }
    const to = !menu && !g.sit && target(g); arrow.visible = !!to; if (to) arrow.position.set(to[0], 2.45 + Math.sin(clock * 4) * 0.15, to[1]);
    asks.forEach((s, i) => { s.visible = !menu && g.phase === 'etsi' && !g.tried.includes(i); s.position.y = 1.9 + Math.sin(clock * 3 + i) * 0.08; });
    thing.visible = !menu && bring; if (bring) { thing.material.map = face(D.icon); thing.position.set(v.x, 2.25, v.z); }
    fish.forEach((m, i) => { const w = clock * (0.5 + i * 0.13) + i * 2; m.position.set(7.5 + Math.sin(w) * 0.7, 0.9 + i * 0.13, 0.62 + Math.cos(w * 1.3) * 0.15); });
    rd.info.reset(); rd.render(scene, cam);
  };
  // Where a spot of the room is on the screen, in shares of it, for the arrow at the edge.
  const V = new T.Vector3();
  G3D.at = (x, y, z) => { V.set(x, y, z).project(cam); return [V.x / 2 + 0.5, 0.5 - V.y / 2]; };
  G3D.resize(); rd.info.autoReset = false; G3D.info = () => rd.info.render; G3D.gfx = gfx; G3D.ready = true;
}).catch(e => { console.warn(e); G3D.failed = true; });
