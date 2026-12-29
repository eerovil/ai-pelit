'use strict';
// Kanttori: the picture, on the WebGL canvas #g under the 2D canvas #c. It only reads the job.
// The church lies along z: the altar near +6, the door near -17, the people face +z. Everyone is a painted wooden doll.
// The wedding is seen from the organ loft, a set of its own at x = LOFT, whose mirror shows the aisle.
window.G3D = { failed: false, ready: false, draw() {}, resize() {}, at: () => [0.5, 0.5], heads: [], hit() {} };
const LOFT = 60, ROWS = 10;
// Where the choir stands: two rows of four, the low voices behind.
const choirAt = i => [(i % 4 - 1.5) * 0.78 + (i > 3 ? 0.12 : -0.12), i > 3 ? 0.62 : 0.3, i > 3 ? 4.5 : 3.6];

window.THREE_LIB.then(T => {
  const el = document.getElementById('g');
  let rd; try { rd = new T.WebGLRenderer({ canvas: el, antialias: true, reversedDepthBuffer: true }); } catch (e) { G3D.failed = true; return; }
  let pr = Math.min(devicePixelRatio || 1, 2), wide = false;
  rd.setPixelRatio(pr); rd.shadowMap.enabled = true; rd.shadowMap.type = T.PCFShadowMap; rd.shadowMap.autoUpdate = false;
  // The nearest thing is the cantor's back, about 1.5 m off.
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(55, 1, 0.4, 90), glass = new T.PerspectiveCamera(30, 1.5, 0.5, 60);
  scene.background = new T.Color('#d9ccb4'); scene.fog = new T.Fog('#d9ccb4', 22, 60);
  const hemi = new T.HemisphereLight('#fffaf2', '#c0ab94', 1.5), sun = new T.DirectionalLight('#ffe2b0', 1.6);
  sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.05; sun.position.set(-9, 13, 3); sun.target.position.set(0, 0, -4);
  Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 11, bottom: -11, near: 1, far: 40 }); scene.add(hemi, sun, sun.target);
  const gfx = window.AiPelitGrafiikka ? AiPelitGrafiikka.setup(T, rd, scene, { ground: 0, clouds: 0, bloom: false }) : null;

  // ---- Building out of simple shapes ----
  const GEO = { box: new T.BoxGeometry(1, 1, 1), ball: new T.SphereGeometry(1, 14, 10), bead: new T.SphereGeometry(1, 6, 4), knob: new T.SphereGeometry(1, 8, 6), cyl: new T.CylinderGeometry(1, 1, 1, 14), cone: new T.ConeGeometry(1, 1, 12), dome: new T.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.56) };
  function fuse(parts) {
    const pos = [], nor = [], col = [], C = new T.Color(), v = new T.Vector3(), M = new T.Matrix4(), N = new T.Matrix3();
    for (const [name, color, at, size, rot] of parts) {
      M.compose(new T.Vector3(...at), new T.Quaternion().setFromEuler(new T.Euler(...(rot || [0, 0, 0]))), new T.Vector3(...size)); N.getNormalMatrix(M); C.set(color);
      const g = GEO[name].toNonIndexed(), P = g.attributes.position, Q = g.attributes.normal;
      for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(M); pos.push(v.x, v.y, v.z); v.fromBufferAttribute(Q, i).applyMatrix3(N).normalize(); nor.push(v.x, v.y, v.z); col.push(C.r, C.g, C.b); }
    }
    const out = new T.BufferGeometry(); for (const [k, a] of [['position', pos], ['normal', nor], ['color', col]]) out.setAttribute(k, new T.Float32BufferAttribute(a, 3)); return out;
  }
  const paint = new T.MeshLambertMaterial({ vertexColors: true }), white = new T.MeshLambertMaterial({ color: '#ffffff' });
  const model = (parts, to) => { const m = new T.Mesh(fuse(parts), paint); m.castShadow = m.receiveShadow = true; (to || scene).add(m); return m; };
  const picture = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t; };
  const slab = (x0, x1, y0, y1, z0, z1, color) => ['box', color, [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], [x1 - x0, y1 - y0, z1 - z0]];

  // ---- The church ----
  const WALL = '#efe7d8', OAK = '#8a6040', PEW = '#7f95a0', GOLD = '#d9ab4a', W2 = 5.2, seatX = [1.25, 2.1, 2.95, 3.8], rowZ = r => -1.2 - r * 1.35;
  const church = [slab(-W2, W2, -0.2, 0, -17, 7, '#b99a78'), slab(-0.75, 0.75, 0, 0.012, -17, 3, '#9c3b35'), slab(-W2, W2, 0, 0.3, 3, 7, '#c8ab88'), slab(-W2, W2, 0, 0.15, 2.7, 3, '#b8987a')];
  for (const s of [-1, 1]) {
    church.push(slab(s > 0 ? W2 : -W2 - 0.4, s > 0 ? W2 + 0.4 : -W2, 0, 7, -17, 7, WALL), slab(s > 0 ? W2 - 0.08 : -W2, s > 0 ? W2 : -W2 + 0.08, 0, 1.1, -17, 7, '#c9b795'));
    for (let r = 0; r < ROWS; r++) { const z = rowZ(r); church.push(slab(s > 0 ? 0.85 : -4.3, s > 0 ? 4.3 : -0.85, 0.4, 0.46, z - 0.28, z + 0.2, PEW), slab(s > 0 ? 0.85 : -4.3, s > 0 ? 4.3 : -0.85, 0.12, 0.95, z - 0.36, z - 0.29, PEW), slab(s * 0.85 - 0.04, s * 0.85 + 0.04, 0, 1.06, z - 0.4, z + 0.22, '#93a8b1'), ['bead', GOLD, [s * 0.85, 1.1, z - 0.36], [0.05, 0.05, 0.05]]); }
    // The roof: two slopes of boards and the beams.
    church.push(['box', '#a97c55', [s * 2.75, 7.9, -5], [6.2, 0.15, 24.4], [0, 0, -s * 0.42]]);
  }
  for (let z = -15; z < 7; z += 3.2) church.push(slab(-W2, W2, 6.55, 6.8, z - 0.1, z + 0.1, OAK), slab(-0.1, 0.1, 6.8, 9, z - 0.08, z + 0.08, OAK));
  church.push(slab(-W2, W2, 0, 9.4, 7, 7.3, WALL), slab(-W2, W2, 0, 9.4, -17.3, -17, WALL));
  // The door and the round window over it.
  church.push(slab(-1.15, 1.15, 0, 3.1, -17, -16.9, '#c9b795'), slab(-1, -0.03, 0, 2.9, -16.95, -16.8, '#6d4a31'), slab(0.03, 1, 0, 2.9, -16.95, -16.8, '#6d4a31'), ['ball', GOLD, [-0.15, 1.4, -16.75], [0.05, 0.05, 0.05]], ['ball', GOLD, [0.15, 1.4, -16.75], [0.05, 0.05, 0.05]]);
  // The altar with its cloth, cross and candles.
  church.push(slab(-1.3, 1.3, 0.3, 1.25, 5.9, 6.6, '#f7f2e8'), slab(-1.4, 1.4, 1.25, 1.31, 5.82, 6.68, '#ffffff'), slab(-0.3, 0.3, 0.55, 1.31, 5.8, 5.84, '#5b8a5e'), slab(-0.05, 0.05, 1.31, 2.3, 6.3, 6.4, GOLD), slab(-0.3, 0.3, 1.88, 1.98, 6.3, 6.4, GOLD));
  for (const x of [-1, -0.75, 0.75, 1]) church.push(['cyl', '#fffdf2', [x, 1.5, 6.3], [0.04, 0.38, 0.04]], ['cyl', GOLD, [x, 1.33, 6.3], [0.09, 0.05, 0.09]]);
  // The pulpit, and a votive ship hanging from the roof, as in churches by the sea.
  church.push(['cyl', '#d8c39c', [-3.7, 1.5, 3.4], [0.62, 1.1, 0.62]], ['cyl', OAK, [-3.7, 2.07, 3.4], [0.7, 0.08, 0.7]], ['cyl', OAK, [-3.7, 0.5, 3.4], [0.14, 1, 0.14]]);
  church.push(['cyl', '#6b5a48', [0, 5.6, -7], [0.012, 2.2, 0.012]], ['ball', '#7a4a30', [0, 4.35, -7], [0.2, 0.18, 0.75]], slab(-0.02, 0.02, 4.4, 5.3, -7.02, -6.98, OAK), slab(-0.34, 0.34, 4.6, 5.1, -7, -6.98, '#fff8e8'), slab(-0.02, 0.02, 4.4, 5, -6.62, -6.58, OAK), slab(-0.24, 0.24, 4.6, 4.95, -6.6, -6.58, '#fff8e8'));
  model(church);
  const flame = new T.MeshBasicMaterial({ color: '#ffd77a' }), flames = new T.Group(); for (const x of [-1, -0.75, 0.75, 1]) { const f = new T.Mesh(GEO.cone, flame); f.scale.set(0.03, 0.1, 0.03); f.position.set(x, 1.76, 6.3); flames.add(f); } scene.add(flames);
  // The windows: tall arches of coloured glass. They glow with the singing, and shafts of light fall in from the left.
  const pane = picture(128, 384, (c, w, h) => {
    c.fillStyle = '#8f8069'; c.fillRect(0, 0, w, h); c.beginPath(); c.moveTo(8, h - 8); c.lineTo(8, 64); c.arc(w / 2, 64, w / 2 - 8, Math.PI, 0); c.lineTo(w - 8, h - 8); c.closePath(); c.clip();
    const P = ['#f7dc94', '#f3c86d', '#cfe3ea', '#a9cfdf', '#f2b98c', '#d7e4b4']; for (let y = 0, r = 0; y < h; y += 32, r++) for (let x = 0; x < 4; x++) { c.fillStyle = P[(x * 3 + r * 5 + x * r) % 6]; c.fillRect(x * 32 + 1, y + 1, 30, 30); }
    c.strokeStyle = '#6f6250'; c.lineWidth = 6; c.beginPath(); c.moveTo(w / 2, 0); c.lineTo(w / 2, h); c.moveTo(0, h * 0.4); c.lineTo(w, h * 0.4); c.moveTo(0, h * 0.7); c.lineTo(w, h * 0.7); c.stroke();
  });
  const rose = picture(256, 256, (c, w) => { const m = w / 2, P = ['#c8553d', '#e8b04a', '#3f7f9f', '#6f9f5f']; c.translate(m, m); c.fillStyle = '#6f6250'; c.beginPath(); c.arc(0, 0, m, 0, 7); c.fill(); for (const [r0, r1, n] of [[84, 122, 16], [44, 80, 12], [0, 40, 8]]) for (let i = 0; i < n; i++) { c.fillStyle = P[(i + n) % 4]; c.beginPath(); c.arc(0, 0, r1, i * 2 * Math.PI / n + 0.03, (i + 1) * 2 * Math.PI / n - 0.03); c.arc(0, 0, r0, (i + 1) * 2 * Math.PI / n - 0.03, i * 2 * Math.PI / n + 0.03, true); c.fill(); } });
  const lit = map => new T.MeshBasicMaterial({ map, transparent: true }), panes = lit(pane), roses = lit(rose);
  const shaft = new T.MeshBasicMaterial({ color: '#ffe9b8', transparent: true, opacity: 0.08, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, map: picture(64, 128, (c, w, h) => { const a = c.createLinearGradient(0, 0, 0, h); a.addColorStop(0, '#fff'); a.addColorStop(1, '#000'); c.fillStyle = a; c.fillRect(0, 0, w, h); }) });
  for (let z = -14.2; z < 5; z += 3.2) for (const s of [-1, 1]) {
    const w = new T.Mesh(new T.PlaneGeometry(1.15, 3.4), panes); w.position.set(s * (W2 - 0.03), 3.7, z); w.rotation.y = -s * Math.PI / 2; scene.add(w);
    if (s < 0) { const b = new T.Mesh(new T.PlaneGeometry(1.1, 7.5), shaft); b.position.set(-2.9, 2.2, z); b.rotation.set(0, Math.PI / 2, 0); b.rotation.order = 'YXZ'; b.rotation.x = 0.72; scene.add(b); }
  }
  for (const z of [6.97, -16.85]) { const r = new T.Mesh(new T.CircleGeometry(1.25, 32), roses); r.position.set(0, 5, z); r.rotation.y = z > 0 ? Math.PI : 0; scene.add(r); }

  // ---- The organ the cantor plays, in the church and in the loft ----
  function consoleAt(x, z, to) {
    const g = new T.Group(), p = [slab(-0.85, 0.85, 0, 0.92, -0.35, 0.05, '#7a5236'), slab(-0.9, 0.9, 0.92, 0.98, -0.4, 0.42, '#8f6444'), slab(-0.9, 0.9, 0.98, 1.24, -0.4, -0.2, '#7a5236'), slab(-0.72, 0.72, 0.98, 1.03, 0.08, 0.36, '#fffaf0'), slab(-0.72, 0.72, 1.08, 1.13, -0.17, 0.06, '#fffaf0'), slab(-0.4, 0.4, 1.24, 1.55, -0.36, -0.32, '#fdf7e6'), slab(-0.6, 0.6, 0.5, 0.56, 0.6, 0.95, OAK), slab(-0.55, -0.48, 0, 0.5, 0.65, 0.9, OAK), slab(0.48, 0.55, 0, 0.5, 0.65, 0.9, OAK)];
    for (let i = 0; i < 14; i++) if (![2, 6, 9, 13].includes(i)) p.push(slab(-0.66 + i * 0.1, -0.61 + i * 0.1, 1.03, 1.05, 0.08, 0.24, '#33291f'), slab(-0.66 + i * 0.1, -0.61 + i * 0.1, 1.13, 1.15, -0.17, -0.03, '#33291f'));
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) p.push(['cyl', '#f4ead2', [s * 0.8, 1.05, 0.32 - i * 0.12], [0.025, 0.08, 0.025]]);
    model(p, g); g.position.set(x, 0, z); (to || scene).add(g); return g;
  }
  const desk = consoleAt(0, 1.7), loft = new T.Group(); loft.position.x = LOFT; scene.add(loft);
  const pipes = [slab(-6, 6, -0.2, 0, -3, 6, '#b08d6a'), slab(-6, 6, 0, 9, -3.2, -3, WALL), slab(-2.6, 2.6, 0, 2.05, -2.3, -1.7, '#7a5236'), slab(-2.7, 2.7, 2.05, 2.2, -2.4, -1.6, GOLD)];
  for (let i = -9; i <= 9; i++) { const a = Math.abs(i), h = 2.1 + (a > 5 ? (a - 5) * 0.45 : (5 - a) * 0.14), x = i * 0.27; pipes.push(['cyl', '#cfd3d2', [x, 2.45 + h / 2, -2], [0.115, h, 0.115]], ['cone', '#b9bdbc', [x, 2.32, -2], [0.115, 0.28, 0.115], [Math.PI, 0, 0]], slab(x - 0.05, x + 0.05, 2.62, 2.7, -1.9, -1.87, '#4c4a45')); }
  model(pipes, loft); consoleAt(0, -0.6, loft);
  const reflection = new T.WebGLRenderTarget(512, 340, { samples: 2 }), mirror = new T.Mesh(new T.PlaneGeometry(2.1, 1.4), new T.MeshBasicMaterial({ map: reflection.texture, toneMapped: false }));
  mirror.position.set(0, 2.45, -0.85); loft.add(mirror); mirror.scale.x = -1; mirror.material.side = T.DoubleSide;
  model([slab(-1.13, 1.13, 1.67, 1.75, -0.95, -0.82, GOLD), slab(-1.13, 1.13, 3.15, 3.23, -0.95, -0.82, GOLD), slab(-1.13, -1.05, 1.7, 3.2, -0.95, -0.82, GOLD), slab(1.05, 1.13, 1.7, 3.2, -0.95, -0.82, GOLD), slab(-1.1, 1.1, 1.7, 3.2, -0.97, -0.9, OAK), slab(-0.04, 0.04, 1.2, 1.7, -0.95, -0.88, GOLD)], loft);

  // ---- The dolls: one shape for each part, drawn for everybody at once ----
  const MAX = 72, put = (geo, material) => { const m = new T.InstancedMesh(geo, material, MAX); m.castShadow = true; m.frustumCulled = false; scene.add(m); return m; };
  const lathe = pts => new T.LatheGeometry(pts.map(p => new T.Vector2(...p)), 12);
  const one = fuse, lam = () => new T.MeshLambertMaterial({ color: '#ffffff' });
  const D = {
    body: put(lathe([[0, 0], [0.26, 0], [0.27, 0.05], [0.22, 0.5], [0.2, 0.85], [0.17, 1.0], [0.08, 1.07], [0, 1.08]]), lam()),
    arms: put(one([['knob', '#ffffff', [-0.2, 0.78, 0.08], [0.065, 0.2, 0.07], [-0.6, 0, 0.12]], ['knob', '#ffffff', [0.2, 0.78, 0.08], [0.065, 0.2, 0.07], [-0.6, 0, -0.12]]]), lam()),
    head: put(one([['ball', '#ffffff', [0, 0.16, 0], [0.165, 0.18, 0.165]], ['bead', '#ffffff', [0, 0.14, 0.165], [0.026, 0.026, 0.03]]]), lam()),
    hair: put(one([['dome', '#ffffff', [0, 0.175, -0.012], [0.182, 0.19, 0.178], [-0.32, 0, 0]]]), lam()),
    bun: put(one([['knob', '#ffffff', [0, 0.08, -0.1], [0.165, 0.2, 0.11]]]), lam()),
    face: put(one([['bead', '#2c2520', [-0.06, 0.185, 0.148], [0.017, 0.022, 0.012]], ['bead', '#2c2520', [0.06, 0.185, 0.148], [0.017, 0.022, 0.012]], ['bead', '#e39a86', [-0.095, 0.125, 0.128], [0.026, 0.018, 0.012]], ['bead', '#e39a86', [0.095, 0.125, 0.128], [0.026, 0.018, 0.012]]]), paint),
    mouth: put(new T.SphereGeometry(1, 7, 5), new T.MeshLambertMaterial({ color: '#6e2a26' })),
    book: put(one([['box', '#ffffff', [0, 0, 0], [0.2, 0.02, 0.15]]]), lam()),
  };
  const B = new T.Matrix4(), Hd = new T.Matrix4(), X = new T.Matrix4(), NIL = new T.Matrix4().makeScale(0, 0, 0), E = new T.Euler(0, 0, 0, 'YXZ'), Q = new T.Quaternion(), S1 = new T.Vector3(1, 1, 1), V = new T.Vector3(), C = new T.Color();
  let people = [];
  // p: x, y, z, yaw, size, open (mouth), bow (head down), turn (head to the side), lean, book (how high), bun
  function doll(i, p) {
    const s = p.size || 1; B.compose(V.set(p.x, p.y, p.z), Q.setFromEuler(E.set(p.tip || 0, p.yaw || 0, p.lean || 0)), S1.set(s, s, s)); S1.set(1, 1, 1);
    D.body.setMatrixAt(i, B); D.arms.setMatrixAt(i, B);
    Hd.multiplyMatrices(B, X.compose(V.set(0, 1.04, 0), Q.setFromEuler(E.set(p.bow || 0, p.turn || 0, 0)), S1));
    D.head.setMatrixAt(i, Hd); D.hair.setMatrixAt(i, Hd); D.face.setMatrixAt(i, Hd); D.bun.setMatrixAt(i, p.bun ? Hd : NIL);
    const o = p.open || 0; X.compose(V.set(0, 0.075, 0.147), Q.identity(), S1.set(0.022 + 0.012 * o, 0.006 + 0.034 * o, 0.012)); S1.set(1, 1, 1); D.mouth.setMatrixAt(i, X.premultiply(Hd));
    if (p.book === undefined) D.book.setMatrixAt(i, NIL); else D.book.setMatrixAt(i, X.compose(V.set(0, 0.7 + p.book * 0.12, 0.27), Q.setFromEuler(E.set(0.9 - 0.5 * p.book, 0, 0)), S1).premultiply(B));
  }
  function dress(i, p) { D.body.setColorAt(i, C.set(p.coat)); D.arms.setColorAt(i, C); D.head.setColorAt(i, C.set(p.skin)); D.hair.setColorAt(i, C.set(p.hair)); D.bun.setColorAt(i, C); D.book.setColorAt(i, C.set(p.cover || '#7d2e2a')); }
  const COATS = ['#a34a3e', '#3f6f8a', '#5f7f56', '#c9963f', '#7a5a86', '#40566e', '#b06a4a', '#8a8f6a', '#d2b48a', '#54807c'], DARKS = ['#2c2f36', '#3a3338', '#30363c', '#41393a'], SKINS = ['#f2c9a8', '#e8b48e', '#f6d6bb', '#c98d64', '#8f5f42'], HAIRS = ['#5b3c26', '#2d2420', '#a87b45', '#d9b877', '#cfcac2', '#f0ece4', '#8a4a2a'];

  // ---- One day's people ----
  const extra = new T.Group(); scene.add(extra); let of = null, look = null;
  function flowers(p, x, y, z, n) { const F = ['#f4efe6', '#e9b7b0', '#d8574a', '#f0d27a']; for (let i = 0; i < n; i++) { const a = i * 2.4, r = 0.05 + 0.03 * Math.sqrt(i) * 1.4; p.push(['bead', F[i % 4], [x + Math.cos(a) * r, y + 0.05 + (i % 3) * 0.03, z + Math.sin(a) * r], [0.055, 0.05, 0.055]]); } p.push(['knob', '#5f7f56', [x, y, z], [0.2, 0.09, 0.2]]); }
  function gather(g) {
    const R = dice(g.week * 4 + g.day + 3), any = a => a[Math.floor(R() * a.length)], sad = g.kind === 'hautajaiset', wed = g.kind === 'haat'; people = [];
    while (extra.children.length) { const o = extra.children[0]; extra.remove(o); o.geometry.dispose(); }
    const one = (x, y, z, more) => people.push(Object.assign({ x, y, z, yaw: 0, size: 0.93 + R() * 0.14, skin: any(SKINS), hair: any(HAIRS), coat: sad ? any(DARKS) : any(COATS), bun: R() < 0.5, beat: R(), rank: 0, sings: 1 }, more));
    one(0, 0, 2.62, { yaw: Math.PI, size: 1.05, coat: '#24262c', hair: '#5b3c26', bun: false, who: 'kanttori' });
    if (g.kind === 'kuoro') for (let i = 0; i < 8; i++) { const [x, y, z] = choirAt(i); one(x, y, z, { yaw: Math.PI, coat: '#8d3b46', who: 'kuoro', bun: i < 4, size: i < 4 ? 0.97 : 1.05, book: 0.4 }); }
    else {
      const n = wed ? 26 : g.crowd, seats = []; for (let r = 0; r < ROWS; r++) for (const s of [-1, 1]) for (const x of seatX) seats.push([s * x, rowZ(r)]);
      // Finns leave the front row empty, and sit a little here and there.
      const take = seats.slice(8).map((s, i) => [s, i / 8 + R() * (n > 40 ? 1.6 : 3)]).sort((a, b) => a[1] - b[1]).slice(0, n), ranks = take.map((_, i) => (i + 0.5) / n).sort(() => R() - 0.5);
      take.forEach(([s], i) => one(s[0] + (R() - 0.5) * 0.12, 0.02, s[1] + 0.12, { rank: ranks[i], size: R() < 0.13 ? 0.7 : 0.93 + R() * 0.14, book: 1, cover: '#5a2a2a' }));
    }
    if (wed) {
      one(-0.33, 0, -16, { who: 'morsian', coat: '#fdfaf4', hair: '#a87b45', bun: true, skin: '#f2c9a8' }); one(0.33, 0, -16, { who: 'sulhanen', coat: '#262a35', hair: '#2d2420', bun: false, size: 1.08, skin: '#e8b48e' });
      one(0, 0.3, 4.9, { who: 'pappi', yaw: Math.PI, coat: '#f4f0e6', hair: '#cfcac2', bun: false });
      const p = [], q = []; for (let r = 0; r < ROWS; r++) for (const s of [-1, 1]) flowers(p, s * 0.85, 1.12, rowZ(r) - 0.36, 5); extra.add(new T.Mesh(fuse(p), paint));
      q.push(['cone', '#fdfaf4', [0, 0.36, -0.05], [0.4, 0.75, 0.42]], ['cone', '#ffffff', [0, 0.85, -0.17], [0.23, 1.05, 0.12], [0.12, 0, 0]], ['ball', '#ffffff', [0, 1.33, -0.07], [0.15, 0.05, 0.13]]); flowers(q, 0, 0.72, 0.3, 7); const gown = new T.Mesh(fuse(q), paint); gown.name = 'puku'; extra.add(gown);
    }
    if (sad) {
      const p = [slab(-0.36, 0.36, 0.5, 0.95, -0.95, 0.75, '#f6f2ea'), slab(-0.4, 0.4, 0.95, 1.02, -1, 0.8, '#ffffff'), slab(-0.3, 0.3, 0.1, 0.5, -0.8, 0.6, '#5a4636')]; for (const z of [-0.6, -0.1, 0.4]) flowers(p, 0, 1.06, z, 9);
      for (const s of [-1, 1]) { p.push(['cyl', GOLD, [s * 0.68, 0.55, 0.75], [0.03, 1.1, 0.03]], ['cyl', '#fffdf2', [s * 0.68, 1.25, 0.75], [0.04, 0.3, 0.04]], ['cone', '#ffcf70', [s * 0.68, 1.46, 0.75], [0.03, 0.11, 0.03]]); flowers(p, s * 0.62, 0.1, 0.2, 8); } extra.add(new T.Mesh(fuse(p), paint));
    }
    for (const m of extra.children) m.castShadow = true;
    people.forEach((p, i) => dress(i, p)); for (const k in D) { D[k].count = people.length; if (D[k].instanceColor) D[k].instanceColor.needsUpdate = true; }
    desk.visible = g.kind !== 'kuoro' && !wed; look = null; turnT = 0; rd.shadowMap.needsUpdate = true;
  }

  // ---- The camera: each job has its place, and the view glides there ----
  const eye = new T.Vector3(0, 3, -6), to = new T.Vector3(0, 2, 6), eye2 = new T.Vector3(), to2 = new T.Vector3();
  function aim(g, menu, t) {
    if (menu) { eye2.set(Math.sin(t * 0.12) * 1.6, 3.3, -8.5 + Math.cos(t * 0.09)); to2.set(0, wide ? 2.4 : 1.4, 5); }
    else if (g.kind === 'kuoro') { eye2.set(0, wide ? 2.1 : 2.5, wide ? -0.7 : -1.9); to2.set(0, wide ? 1.4 : 1.35, 4); }
    else if (g.kind === 'haat') { eye2.set(LOFT, wide ? 2.35 : 2.5, wide ? 3.4 : 4.9); to2.set(LOFT, wide ? 2.0 : 1.95, -0.8); }
    else { eye2.set(0, wide ? 2.95 : 3.75, wide ? 5.2 : 6.1); to2.set(0, wide ? 1.0 : 0.95, wide ? -4 : -3); }
    const far = look === null || Math.abs(eye.x - eye2.x) > 20, k = far ? 1 : 0.05; look = 1; eye.lerp(eye2, k); to.lerp(to2, k); cam.position.copy(eye); cam.lookAt(to);
  }
  // A slow phone: fewer pixels first, then no shadows.
  let tT = 0, tN = 0, tuned = false, warm = false;
  function tune(dt) {
    if (tuned || dt <= 0) return;
    if (gfx && gfx.tier() < 3) { tT = tN = 0; warm = false; return; }   // the shared graphics step down first
    tT += dt; tN++; if (tT < 2.5) return; const fps = tN / tT; tT = tN = 0;
    if (!warm) { warm = true; return; } if (fps > 45) return; warm = false;
    if (pr > 1) { pr = pr > 1.5 ? 1.5 : pr > 1.25 ? 1.25 : 1; rd.setPixelRatio(pr); G3D.resize(); return; }
    tuned = true; sun.castShadow = false; rd.shadowMap.enabled = false; scene.traverse(o => { if (o.material) o.material.needsUpdate = true; });
  }
  G3D.resize = () => { const w = el.clientWidth || innerWidth, h = el.clientHeight || innerHeight; rd.setSize(w, h, false); wide = w > h; cam.aspect = w / h; cam.fov = wide ? 44 : clamp(2 * Math.atan(0.34 / cam.aspect) * 57.3, 45, 74); cam.updateProjectionMatrix(); };
  G3D.at = (x, y, z) => { V.set(x, y, z).project(cam); return [V.x / 2 + 0.5, 0.5 - V.y / 2]; };
  let hitT = 9; G3D.hit = () => { hitT = 0; };
  let glow = 1, light = 1, clock = 0, turnT = 0;

  G3D.draw = (g, dt, menu, held) => {
    clock += dt; hitT += dt; if (of !== g) { of = g; gather(g); }
    if (!menu) tune(dt);
    const hymn = g.kind === 'jumalanpalvelus' || g.kind === 'hautajaiset', voice = menu ? 0.8 : hymn ? g.voice : g.kind === 'kuoro' ? g.singers.filter(s => !s.off).length / 8 : 0.85, sad = g.kind === 'hautajaiset';
    // The church itself answers to the singing: a full voice brings the sun in.
    glow += (voice - glow) * Math.min(1, dt * 1.5); const L = (sad ? 0.62 : 1) * (0.55 + 0.45 * glow); light += (L - light) * Math.min(1, dt * 3);
    hemi.intensity = 1.1 + 1.6 * light; sun.intensity = 3.2 * light * (0.4 + 0.6 * glow); panes.color.setScalar(0.55 + 0.75 * light); roses.color.setScalar(0.6 + 0.7 * light); shaft.opacity = 0.17 * glow * light;
    aim(g, menu, clock); G3D.heads.length = 0;
    const since = g.sung === undefined || g.sung < 0 ? 9 : (g.t - g.sung) / g.beat;
    let mouthful = hymn && since < 1.3 && g.phase !== 'sammui' ? 0.45 + 0.55 * Math.max(0, 1 - since * 0.7) : 0; if (g.kind === 'kuoro' && g.phase === 'soi' && !g.over) mouthful = g.rest ? 0 : 0.6 + 0.3 * Math.sin(g.t * 4); if (menu) mouthful = 0.4 + 0.35 * Math.sin(clock * 3);
    people.forEach((p, i) => {
      if (p.who === 'kanttori') {
        const loftNow = g.kind === 'haat' && !menu; p.x = loftNow ? LOFT : 0; p.z = loftNow ? 0.32 : 2.62; p.y = g.kind === 'kuoro' ? -9 : 0; p.lean = Math.sin(clock * 1.1) * 0.02; p.bow = 0.25 * Math.exp(-hitT * 7); p.tip = -0.05 - 0.05 * Math.exp(-hitT * 7);
      } else if (p.who === 'kuoro') {
        const n = i - 1, s = g.singers[n], off = g.singers.find(q => q.off && q.i !== n && Math.abs(q.i % 4 - n % 4) <= 1 && Math.abs(q.i - n) !== 0);
        p.sings += (1 - p.sings) * 0.1; p.open = mouthful * (held === null || held === n ? 1 : 0.35); p.lean = Math.sin(clock * 1.5 + p.beat * 2) * 0.03; p.turn = (p.turn || 0) + ((off && g.phase === 'soi' && !s.off ? Math.sign(G3D_x(off.i) - G3D_x(n)) * -0.65 : 0) - (p.turn || 0)) * 0.12; p.tip = held === n ? -0.08 : 0;
        G3D.heads.push(G3D.at(p.x, p.y + 1.35 * p.size, p.z));
      } else if (p.who === 'morsian' || p.who === 'sulhanen') {
        const bride = p.who === 'morsian', step = g.stop || g.arriveT !== null ? 0 : Math.sin(g.walked * Math.PI); p.z = -15.2 + g.x * 1.38; p.y = p.z > 2.7 ? 0.3 : 0; p.lean = step * 0.05; p.y += Math.abs(step) * 0.03;
        const s = g.stop; p.yaw = s ? (s.why === 'halaus' ? (bride ? -1.3 : -0.6) : s.why === 'vilkutus' ? (bride ? -0.7 : 0.9) : bride ? 1.4 : -1.4) : 0; p.open = 0.25;
        if (bride) { const gown = extra.getObjectByName('puku'); if (gown) { gown.position.set(p.x, p.y, p.z); gown.rotation.set(0, p.yaw, p.lean); } }
      } else if (p.who !== 'pappi') {
        const on = p.rank < voice || menu, k = Math.min(1, dt * 4); p.sings += ((on ? 1 : 0) - p.sings) * k;
        const wait = g.kind === 'haat' && !menu; p.open = wait ? 0.1 : mouthful * p.sings * (0.75 + 0.25 * Math.sin(clock * 5 + p.beat * 9)); p.bow = (1 - p.sings) * 0.55; p.book = wait ? undefined : p.sings; p.lean = Math.sin(clock * 1.3 + p.beat * 1.5) * 0.045 * p.sings;
        if (wait) { const cz = -15.2 + g.x * 1.38; p.turn = clamp(Math.atan2(-p.x, cz - p.z), -1.5, 1.5); if (cz < p.z) p.turn = -Math.sign(p.x) * 1.5; } else p.turn = 0;
        if (p.z > -9 && p.sings > 0.6 && hymn) G3D.heads.push(G3D.at(p.x, p.y + 1.5 * p.size, p.z));
      }
      doll(i, p);
    });
    for (const k in D) D[k].instanceMatrix.needsUpdate = true;
    flames.children.forEach((f, i) => { f.scale.y = 0.1 + 0.015 * Math.sin(clock * 9 + i * 2); });
    const loftNow = g.kind === 'haat' && !menu; loft.visible = false;
    // The mirror is a second picture of the whole church, so it is drawn every other frame, every third on a slow phone.
    if (loftNow && turnT-- <= 0) {
      turnT = tuned || (gfx && gfx.tier() > 2) ? 2 : 1; const z = -15.2 + g.x * 1.38, gap = 4.5 - z;
      glass.position.set(0.3, 1.9 + gap * 0.035, 4.5); glass.lookAt(0, 0.95, z); glass.fov = clamp(2 * Math.atan(1.75 / gap) * 57.3, 12, 50); glass.updateProjectionMatrix();
      rd.setRenderTarget(reflection); rd.render(scene, glass); rd.setRenderTarget(null);
    }
    loft.visible = loftNow;
    // From the loft only the cantor, the first doll, is in sight.
    for (const k in D) D[k].count = loftNow ? 1 : people.length;
    rd.render(scene, cam); for (const k in D) D[k].count = people.length;
  };
  const G3D_x = i => choirAt(i)[0];
  G3D.resize(); G3D.gfx = gfx; G3D.info = () => rd.info.render; G3D.ready = true;
});
