'use strict';
// Labyrintti v1: the picture, on the WebGL canvas #g under the 2D canvas #c. It only reads the
// round. A phone that cannot draw WebGL gets G3D.failed and a Finnish note.
window.G3D = { failed: false, ready: false, draw() {}, resize() {} };

// Many shapes in one, each with its own colour.
function fuse(T, parts) {
  const pos = [], nor = [], col = [], C = new T.Color(), v = new T.Vector3(), M = new T.Matrix4(), N = new T.Matrix3();
  for (const { geo, color, at, rot, size } of parts) {
    M.compose(new T.Vector3(...at), new T.Quaternion().setFromEuler(new T.Euler(...(rot || [0, 0, 0]))), new T.Vector3(...(size || [1, 1, 1])));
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
// The same spot always moves the same way, so neighbouring pieces of hedge never come apart.
function ruffle(x, y, z) {
  const h = k => { const s = Math.sin(x * 12.9898 * k + y * 78.233 + z * 37.719 * k) * 43758.5453; return s - Math.floor(s) - 0.5; };
  return [h(1) * 0.16, y > 0.01 ? h(2) * 0.14 : 0, h(3) * 0.16];
}
// Leafy hedge blocks: [x0, z0, wide, deep, which of the four sides show].
function hedgeGeo(T, blocks) {
  const pos = [], nor = [], uv = [], col = [];
  const face = (ax, ay, az, ux, uy, uz, vx, vy, vz, n, nu, nv) => {
    const at = (i, j) => {
      const x = ax + ux * i / nu + vx * j / nv, y = ay + uy * i / nu + vy * j / nv, z = az + uz * i / nu + vz * j / nv, r = ruffle(x, y, z), a = ruffle(z + 3, y + 1, x);
      return [[x + r[0], y + r[1], z + r[2]], [n[0] + a[0] * 2.4, n[1] + a[1] * 2.4, n[2] + a[2] * 2.4], n[1] ? [x / 1.7, z / 1.7] : [(n[0] ? z : x) / 1.7, y / 1.7], (n[1] ? 1.12 : 0.62 + 0.42 * y / TALL) + r[0]];
    };
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) for (const [p, q] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) {
      const [P, N, U, k] = at(i + p, j + q); pos.push(...P); nor.push(...N); uv.push(...U); col.push(k, k, k);
    }
  };
  for (const [x, z, w, d, sides] of blocks) {
    const nx = Math.max(1, Math.round(w / 0.8)), nz = Math.max(1, Math.round(d / 0.8));
    if (sides[0]) face(x + w, 0, z + d, 0, 0, -d, 0, TALL, 0, [1, 0, 0], nz, 3);
    if (sides[1]) face(x, 0, z + d, w, 0, 0, 0, TALL, 0, [0, 0, 1], nx, 3);
    if (sides[2]) face(x, 0, z, 0, 0, d, 0, TALL, 0, [-1, 0, 0], nz, 3);
    if (sides[3]) face(x + w, 0, z, -w, 0, 0, 0, TALL, 0, [0, 0, -1], nx, 3);
    face(x, TALL, z + d, w, 0, 0, 0, 0, -d, [0, 1, 0], nx, nz);
  }
  const g = new T.BufferGeometry();
  for (const [k, a, n] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['color', col, 3]]) g.setAttribute(k, new T.Float32BufferAttribute(a, n));
  return g;
}
// A picture drawn once on a canvas and repeated.
function painted(T, size, base, dabs) {
  const el = document.createElement('canvas'), q = el.getContext('2d'), R = rng(5); el.width = el.height = size;
  q.fillStyle = base; q.fillRect(0, 0, size, size);
  for (const [n, r, stretch, cols] of dabs) for (let i = 0; i < n; i++) {
    const x = R() * size, y = R() * size, a = R() * TAU; q.fillStyle = cols[Math.floor(R() * cols.length)];
    for (const ox of [-size, 0, size]) for (const oy of [-size, 0, size]) { q.beginPath(); q.ellipse(x + ox, y + oy, r * (0.7 + R() * 0.01), r * stretch, a, 0, TAU); q.fill(); }
  }
  const t = new T.CanvasTexture(el); t.wrapS = t.wrapT = T.RepeatWrapping; t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

window.THREE_LIB.then(T => {
  const el = document.getElementById('g');
  let rd;
  try { rd = new T.WebGLRenderer({ canvas: el, antialias: true, reversedDepthBuffer: true }); } catch (e) { G3D.failed = true; return; }
  let pr = Math.min(devicePixelRatio || 1, 2);
  rd.setPixelRatio(pr); rd.shadowMap.enabled = true; rd.shadowMap.type = T.PCFShadowMap;
  // near 0.2: a body stays 0.42 m from the hedges, and the near plane's corners reach 0.37 m sideways.
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(70, 1, 0.2, 400);
  scene.background = new T.Color('#cfeaff'); scene.fog = new T.Fog('#cfeaff', 30, 150);
  const hemi = new T.HemisphereLight('#ffffff', '#93a872', 2.1), sun = new T.DirectionalLight('#fff0cf', 2.4);
  sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.04;
  Object.assign(sun.shadow.camera, { left: -17, right: 17, top: 17, bottom: -17, near: 1, far: 60 });
  scene.add(hemi, sun, sun.target);
  const gfx = window.AiPelitGrafiikka ? AiPelitGrafiikka.setup(T, rd, scene, { zenith: '#5aa2e6', clouds: 1 }) : null;
  const layer = (m, n) => gfx ? gfx.layer(m, n) : m;

  const GEO = { box: new T.BoxGeometry(1, 1, 1), ball: new T.SphereGeometry(1, 16, 12), cyl: new T.CylinderGeometry(1, 1, 1, 16), cone: new T.ConeGeometry(1, 1, 14), ring: new T.TorusGeometry(1, 0.32, 8, 20) };
  const p = (g, color, at, size, rot) => ({ geo: GEO[g], color, at, size, rot });
  const paint = new T.MeshLambertMaterial({ vertexColors: true });
  const leaves = painted(T, 256, '#3f8a3c', [[260, 11, 0.55, ['#2f7233', '#357c36', '#2a6830']], [320, 9, 0.5, ['#4c9c43', '#57a94a', '#43923f']], [120, 6, 0.5, ['#74c05a', '#69b653']]]);
  const sand = painted(T, 256, '#e2cd9c', [[500, 3, 0.8, ['#d3bb86', '#eedfb6', '#c9b07c', '#f3e8c8']], [60, 5, 0.7, ['#cdb27c', '#efe2bd']]]);
  const leafy = new T.MeshLambertMaterial({ vertexColors: true, map: leaves }), rising = new T.MeshLambertMaterial({ vertexColors: true, map: leaves, color: '#e6ff9a' });
  const grass = new T.MeshLambertMaterial({ color: '#86c85e' }), gravel = new T.MeshLambertMaterial({ map: sand });
  const COL = ['#e8483f', '#3f86f0', '#ffcc2e', '#a35be0'];

  // A gate: boards in its colour, a lighter frame, and a sign whose shape differs too (a round, a
  // square and a three-sided one), for those who tell colours apart poorly.
  function gateGeo(k) {
    const c = COL[k], dark = new T.Color(c).multiplyScalar(0.72).getStyle(), out = [];
    for (let i = 0; i < 5; i++) out.push(p('box', i % 2 ? c : dark, [-0.98 + i * 0.49, 1.12 + (i === 2 ? 0.12 : i % 4 ? 0.06 : 0), 0], [0.47, 2.24 + (i === 2 ? 0.24 : i % 4 ? 0.12 : 0), 0.16]));
    for (const y of [0.45, 1.85]) out.push(p('box', '#f4ead0', [0, y, 0], [2.46, 0.16, 0.26]));
    const sign = new T.CylinderGeometry(0.34, 0.34, 0.34, [28, 4, 3, 6][k]);
    out.push({ geo: sign, color: '#fff6dc', at: [0, 1.2, 0], rot: [Math.PI / 2, k === 1 ? Math.PI / 4 : 0, 0] }, p('cyl', '#3a2c1c', [0, 1.24, 0], [0.08, 0.38, 0.08], [Math.PI / 2, 0, 0]), p('box', '#3a2c1c', [0, 1.1, 0], [0.07, 0.2, 0.38]));
    return fuse(T, out);
  }
  const keyGeo = k => fuse(T, [p('ring', COL[k], [0, 0.32, 0], [0.2, 0.2, 0.2]), p('cyl', COL[k], [0, -0.1, 0], [0.055, 0.6, 0.055]), p('box', COL[k], [0.12, -0.33, 0], [0.2, 0.08, 0.08]), p('box', COL[k], [0.1, -0.18, 0], [0.16, 0.08, 0.08])]);
  // A balloon over each key, on a string so long that it shows over the hedges.
  const balloonGeo = k => fuse(T, [p('ball', COL[k], [0, 6.6, 0], [0.62, 0.76, 0.62]), p('cone', COL[k], [0, 5.8, 0], [0.13, 0.18, 0.13]), p('ball', '#ffffff', [0.3, 6.95, 0.38], [0.1, 0.15, 0.08]), p('cyl', '#ffffff', [0, 3.6, 0], [0.012, 4.3, 0.012])]);
  const appleGeo = fuse(T, [p('ball', '#e23b34', [0, 0, 0], [0.24, 0.22, 0.24]), p('cyl', '#6b4524', [0, 0.26, 0], [0.02, 0.14, 0.02]), p('ball', '#63b84a', [0.09, 0.29, 0], [0.1, 0.03, 0.05], [0, 0, 0.4])]);
  const flagGeo = fuse(T, [p('cyl', '#f7f3e8', [0, 5, 0], [0.09, 10, 0.09]), p('ball', '#ffcc2e', [0, 10.1, 0], [0.2, 0.2, 0.2]), p('cyl', '#d9d3c4', [0, 0.12, 0], [0.95, 0.24, 0.95]), p('cyl', '#f1ecdf', [0, 0.3, 0], [0.6, 0.16, 0.6])]);
  const clothGeo = fuse(T, [p('box', '#e8483f', [0.95, 9.2, 0], [1.8, 1.3, 0.05]), p('box', '#ffffff', [0.95, 9.2, 0], [1.8, 0.32, 0.08])]);
  const postGeo = fuse(T, [p('box', '#8a8f98', [0, 0.35, 0], [0.42, 0.7, 0.42]), p('box', COL[3], [0, 0.73, 0], [0.48, 0.1, 0.48])]);
  const armGeo = fuse(T, [p('cyl', '#5a5f69', [0, 0.38, 0], [0.045, 0.76, 0.045]), p('ball', COL[3], [0, 0.8, 0], [0.14, 0.14, 0.14])]);
  // Hundreds of these are drawn, so a flower is flat: five round petals and a middle, 36 triangles.
  const disc = new T.CircleGeometry(1, 6), flat = [-Math.PI / 2, 0, 0];
  const bloom = fuse(T, [...[0, 1, 2, 3, 4].map(i => ({ geo: disc, color: '#ffffff', at: [Math.sin(i * TAU / 5) * 0.062, 0.02 + i * 0.002, Math.cos(i * TAU / 5) * 0.062], size: [0.05, 0.05, 1], rot: flat })), { geo: disc, color: '#ffd23f', at: [0, 0.035, 0], size: [0.036, 0.036, 1], rot: flat }]);

  // ---- The goose: made of balls, with a neck that stretches and wings that open in a chase ----
  const body = fuse(T, [p('ball', '#ffffff', [0, 0.58, 0.05], [0.29, 0.27, 0.44]), p('cone', '#f1f1f1', [0, 0.72, 0.5], [0.15, 0.34, 0.1], [1.1, 0, 0])]);
  const neck = fuse(T, [p('cyl', '#ffffff', [0, 0.36, 0], [0.075, 0.8, 0.075]), p('ball', '#ffffff', [0, 0.8, -0.03], [0.12, 0.115, 0.16]), p('cone', '#ff9a2e', [0, 0.78, -0.28], [0.07, 0.28, 0.05], [-Math.PI / 2, 0, 0]),
    ...[-1, 1].flatMap(s => [p('ball', '#1c1c1c', [s * 0.098, 0.84, -0.1], [0.026, 0.03, 0.026]), p('box', '#8d8d8d', [s * 0.085, 0.89, -0.11], [0.085, 0.025, 0.03], [0, 0, s * 0.5])])]);
  const wing = fuse(T, [p('ball', '#e9ecf0', [0, -0.02, 0.05], [0.06, 0.2, 0.34])]), leg = fuse(T, [p('cyl', '#ff9a2e', [0, -0.16, 0], [0.028, 0.32, 0.028]), p('box', '#ff9a2e', [0, -0.32, -0.07], [0.16, 0.03, 0.22])]);
  const part = (geo, at, to) => { const o = new T.Mesh(geo, paint); o.position.set(...at); o.castShadow = true; to.add(o); return o; };
  function goose(to) {
    const o = new T.Group(); part(body, [0, 0, 0], o); o.scale.setScalar(1.15); to.add(o);
    return { o, neck: part(neck, [0, 0.66, -0.3], o), wings: [-1, 1].map(s => part(wing, [s * 0.27, 0.64, 0], o)), legs: [-1, 1].map(s => part(leg, [s * 0.12, 0.35, 0.02], o)), way: 0, x: 0, z: 0, reach: 0 };
  }

  // ---- The garden of one round, built again for every maze ----
  let set = null;
  function garden(g) {
    if (set) { scene.remove(set.all); set.own.forEach(o => o.dispose()); }
    const m = g.m, w = m.w, all = new T.Group(), own = [], span = tileFrom(w - 1) + HEDGE, blocks = [], tops = [];
    const add = (geo, mat, x, y, z, shade = true) => { const o = new T.Mesh(geo, mat); o.position.set(x, y, z); o.castShadow = shade; o.receiveShadow = true; all.add(o); return o; };
    const keep = geo => { own.push(geo); return geo; }, isWall = (i, j) => i >= 0 && j >= 0 && i < w && j < w && m.wall[tile(m, i, j)];
    for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) if (isWall(i, j)) {
      blocks.push([tileFrom(i), tileFrom(j), tileWide(i), tileWide(j), DIRS.map(([dx, dz]) => !isWall(i + dx, j + dz))]); tops.push([i, j]);
    }
    // In pieces of 5 x 5 tiles, so that the ones behind the player are not drawn.
    const bits = new Map(); blocks.forEach((b, k) => { const [i, j] = tops[k], id = Math.floor(i / 5) * 99 + Math.floor(j / 5); if (!bits.has(id)) bits.set(id, []); bits.get(id).push(b); });
    for (const b of bits.values()) add(keep(hedgeGeo(T, b)), leafy, 0, 0, 0);
    const lawn = add(keep(new T.PlaneGeometry(700, 700)), grass, span / 2, -0.04, span / 2, false); lawn.rotation.x = -Math.PI / 2;
    const floor = keep(new T.PlaneGeometry(span, span)), uv = floor.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * span / 2.2, uv.getY(i) * span / 2.2);
    const ground = layer(add(floor, gravel, span / 2, 0, span / 2, false), 1); ground.rotation.x = -Math.PI / 2;
    // Flowers on the hedges, and round trees outside to know the directions by.
    const R = rng(g.seed + 1), tints = ['#ffffff', '#ffd1e8', '#fff3a8', '#ffb3c7'], many = Math.min(500, blocks.length * 2), fl = new T.InstancedMesh(bloom, paint, many), M = new T.Matrix4(), Q = new T.Quaternion(), V = new T.Vector3(), up = new T.Vector3(0, 1, 0), C = new T.Color();
    for (let k = 0; k < many; k++) {
      const [i, j] = tops[Math.floor(R() * tops.length)], side = DIRS[Math.floor(R() * 4)], shows = !isWall(i + side[0], j + side[1]), a = R(), y = shows ? 0.5 + R() * 1.8 : TALL + 0.05;
      const cx = tileFrom(i) + tileWide(i) * (shows && side[0] ? (side[0] > 0 ? 1 : 0) : a) + (shows ? side[0] * 0.08 : 0), cz = tileFrom(j) + tileWide(j) * (shows && side[1] ? (side[1] > 0 ? 1 : 0) : a) + (shows ? side[1] * 0.08 : 0);
      Q.setFromUnitVectors(up, shows ? V.set(side[0], 0, side[1]) : up); M.compose(new T.Vector3(cx, y, cz), Q, new T.Vector3(1.3, 1.3, 1.3)); fl.setMatrixAt(k, M); fl.setColorAt(k, C.set(tints[Math.floor(R() * 4)]));
    }
    all.add(fl); own.push(fl);
    const trees = []; for (let k = 0; k < 26; k++) { const a = k / 26 * TAU, r = span * 0.75 + 9 + R() * 16, s = 2.6 + R() * 2.4, x = span / 2 + Math.sin(a) * r, z = span / 2 + Math.cos(a) * r; trees.push(p('cyl', '#80583a', [x, s * 0.6, z], [0.3, s * 1.3, 0.3]), p('ball', ['#5fae4c', '#4f9e4b', '#79bd52', '#e9a7c0'][k % 4], [x, s * 1.7, z], [s, s * 1.05, s])); }
    add(keep(fuse(T, trees)), paint, 0, 0, 0, false);
    const at = c => [midOf(c % m.n), midOf(Math.floor(c / m.n))];
    const doors = m.doors.map(d => {
      const across = d.i % 2 === 0;   // the way through runs along x
      if (d.kind === 'riser') { const wd = tileWide(d.i) - 0.04, dp = tileWide(d.j) - 0.04; return add(keep(hedgeGeo(T, [[-wd / 2, -dp / 2, wd, dp, [1, 1, 1, 1]]])), rising, d.x, 0, d.z); }
      const o = add(keep(gateGeo(d.colour)), paint, d.x, 0, d.z); o.rotation.y = across ? Math.PI / 2 : 0; return o;
    });
    const keys = m.keys.map(q => { const [x, z] = at(q.c), o = add(keep(keyGeo(q.colour)), paint, x, 1.05, z); return { o, b: add(keep(balloonGeo(q.colour)), paint, x, 0, z) }; });
    const apples = m.apples.map(q => { const [x, z] = at(q); return add(appleGeo, paint, x, 0.9, z); });
    const levers = m.doors.map((d, i) => { if (!d.lever) return null; add(postGeo, paint, d.lever.x, 0, d.lever.z); const o = add(armGeo, paint, d.lever.x, 0.72, d.lever.z); o.rotation.order = 'YXZ'; o.rotation.y = Math.atan2(d.lever.dx, d.lever.dz) + Math.PI / 2; return { o, i }; }).filter(Boolean);
    const [ex, ez] = at(m.exit); add(flagGeo, paint, ex, 0, ez); const cloth = add(clothGeo, paint, ex, 0, ez);
    scene.add(all);
    set = { m, all, own, span, doors, keys, apples, levers, cloth, geese: g.geese.map(() => goose(all)) };
  }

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
  G3D.resize = () => {
    const w = el.clientWidth || innerWidth, h = el.clientHeight || innerHeight;
    rd.setSize(w, h, false); cam.aspect = w / h; cam.fov = w > h ? 58 : 74; cam.updateProjectionMatrix();
  };
  let prev = 0, bob = 0;
  // v: where the player is between two steps. menu: the camera goes round over the garden.
  G3D.draw = (g, v, clock, menu) => {
    const dt = clamp(clock - prev, 0, 0.1); prev = clock;
    if (!set || set.m !== g.m) garden(g);
    const s = set;
    if (menu) {
      const a = clock * 0.1, r = s.span * 0.62 + 5, mid = s.span / 2;
      cam.position.set(mid + Math.sin(a) * r, 9 + s.span * 0.36, mid + Math.cos(a) * r); cam.lookAt(mid, 0, mid);
      sun.target.position.set(mid, 0, mid);
    } else {
      tune(dt);
      bob += Math.hypot(g.vx, g.vz) * dt;
      cam.position.set(v.x, EYE + Math.sin(bob * 3.7) * 0.025 * Math.min(1, Math.hypot(g.vx, g.vz) / 2), v.z);
      cam.rotation.set(v.pitch, v.yaw, g.stun > 0 ? Math.sin(g.stun * 16) * 0.05 * g.stun : 0, 'YXZ');
      sun.target.position.set(v.x - Math.sin(v.yaw) * 8, 0, v.z - Math.cos(v.yaw) * 8);
    }
    sun.position.copy(sun.target.position).add(new T.Vector3(-11, 27, 9));
    s.doors.forEach((o, i) => { o.position.y = -(TALL + 0.35) * g.doors[i].open; o.visible = g.doors[i].open < 1; });
    s.keys.forEach(({ o, b }, i) => { o.visible = b.visible = !g.keys[i]; o.rotation.y = clock * 1.6; o.position.y = 1.05 + Math.sin(clock * 2.2 + i) * 0.07; b.rotation.z = Math.sin(clock * 0.9 + i * 2) * 0.035; });
    s.apples.forEach((o, i) => { o.visible = !g.apples[i]; o.rotation.y = clock * 1.2; o.position.y = 0.9 + Math.sin(clock * 2 + i * 2) * 0.06; });
    s.levers.forEach(({ o, i }) => { const to = g.doors[i].on ? 0.65 : -0.65; o.rotation.x += (to - o.rotation.x) * Math.min(1, dt * 10); });
    s.cloth.rotation.y = 0.5 + Math.sin(clock * 0.8) * 0.3;
    s.geese.forEach((q, i) => {
      const o = g.geese[i], go = Math.hypot(o.x - q.x, o.z - q.z); q.x = o.x; q.z = o.z; if (go < 1) q.way += go;
      const angry = o.mode === 'chase' || o.mode === 'alert', sw = Math.sin(q.way * 7);
      q.reach += ((angry ? 1 : 0) - q.reach) * Math.min(1, dt * 6);
      q.o.position.set(o.x, Math.abs(sw) * 0.03, o.z); q.o.rotation.set(0, o.a, sw * 0.09);
      q.legs.forEach((l, k) => { l.rotation.x = (k ? -sw : sw) * 0.6; });
      q.neck.rotation.x = (o.mode === 'chase' ? -0.85 : 0.1) * q.reach + Math.sin(clock * 2 + i) * 0.06;
      q.wings.forEach((l, k) => { l.rotation.z = (k ? 1 : -1) * q.reach * (0.9 + Math.sin(clock * 22) * 0.35); });
    });
    rd.info.reset(); rd.render(scene, cam);
  };
  G3D.resize(); G3D.cam = cam; rd.info.autoReset = false; G3D.info = () => rd.info.render; G3D.gfx = gfx; G3D.ready = true;
}).catch(() => { G3D.failed = true; });
