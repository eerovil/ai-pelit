'use strict';
// Vain ylös v1: the picture, on the WebGL canvas #g under the 2D canvas #c. It only reads the rules'
// world. A phone that cannot draw WebGL gets G3D.failed and a Finnish note.
window.G3D = { failed: false, ready: false, draw() {}, resize() {}, project() { return null; } };
// softBox: a box with rounded edges. fuse: many shapes in one, each with its own colour.
function softBox(T, w, h, d, r) {
  const g = new T.BoxGeometry(1, 1, 1, 3, 3, 3), p = g.attributes.position, n = g.attributes.normal, half = [w / 2, h / 2, d / 2];
  r = Math.min(r, ...half);
  for (let i = 0; i < p.count; i++) {
    const v = [p.getX(i), p.getY(i), p.getZ(i)], q = v.map((c, a) => Math.sign(c) * (Math.abs(c) > 0.4 ? half[a] : half[a] - r));
    const e = q.map((c, a) => clamp(c, r - half[a], half[a] - r)), o = q.map((c, a) => c - e[a]), L = Math.hypot(...o) || 1;
    p.setXYZ(i, ...e.map((c, a) => c + o[a] / L * r)); n.setXYZ(i, ...o.map(c => c / L));
  }
  return g;
}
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
  out.computeBoundingSphere();
  return out;
}
// The sky by height: [metres, horizon, overhead]. It turns from a summer day to space.
const SKY = [[0, '#c4e9ff', '#4c9be0'], [75, '#b4dcff', '#3b82d6'], [115, '#ffd6bd', '#5a6fd0'], [142, '#8d78c9', '#33307f'], [165, '#2b2a66', '#0e0f33'], [400, '#1c1b4a', '#070820']];

window.THREE_LIB.then(T => {
  const el = document.getElementById('g');
  let rd;
  try { rd = new T.WebGLRenderer({ canvas: el, antialias: true, reversedDepthBuffer: true }); } catch (e) { G3D.failed = true; return; }
  let pr = Math.min(devicePixelRatio || 1, 2);
  rd.setPixelRatio(pr); rd.shadowMap.enabled = true; rd.shadowMap.type = T.PCFShadowMap;
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(66, 1, 0.3, 700);
  scene.background = new T.Color(SKY[0][1]); scene.fog = new T.Fog(SKY[0][1], 45, 190);
  const hemi = new T.HemisphereLight('#ffffff', '#8fa87a', 1.9), sun = new T.DirectionalLight('#fff2d8', 2.1);
  sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -0.0008;
  Object.assign(sun.shadow.camera, { left: -15, right: 15, top: 15, bottom: -15, near: 1, far: 70 });
  scene.add(hemi, sun, sun.target);
  const gfx = window.AiPelitGrafiikka ? AiPelitGrafiikka.setup(T, rd, scene, { zenith: SKY[0][2], clouds: 1 }) : null;
  const layer = (m, n) => gfx ? gfx.layer(m, n) : m;
  const add = (geo, m, x, y, z) => { const o = new T.Mesh(geo, m); o.position.set(x, y, z); scene.add(o); return o; };

  // ---- The things: one shape for each kind, coloured in its corners ----
  const paint = new T.MeshLambertMaterial({ vertexColors: true }), shapes = {};
  const GEO = { box: new T.BoxGeometry(1, 1, 1), ball: new T.SphereGeometry(1, 12, 8), cyl: new T.CylinderGeometry(1, 1, 1, 18), cone: new T.ConeGeometry(1, 1, 12), disc: new T.CylinderGeometry(1, 0.94, 1, 44) };
  const shapeOf = parts => fuse(T, parts.filter(p => p.g !== 'none').map(p => p.g === 'soft'
    ? { geo: softBox(T, ...p.s, Math.min(0.14, Math.min(...p.s) * 0.3)), color: p.c, at: p.p, rot: p.r } : { geo: GEO[p.g], color: p.c, at: p.p, rot: p.r, size: p.s }));
  // The land under a stretch, and the round one at the top, with earth hanging under it.
  function landOf(o) {
    const s = STRETCHES[o.rest] || GOAL, r = o.r, moon = s === GOAL, deco = [];
    if (!moon) {
      const w = LAND_W, l = o.long, z = l / 2 - r;
      for (let i = 0; i < 26; i++) { const q = 0.7 + i % 4 * 0.4; deco.push({ geo: GEO.cyl, color: s.side, at: [((i * 7 % 17) / 16 - 0.5) * (w - 4), 0.005, 2 - r + (l - 4) * i / 25], size: [q, 0.02, q] }); }
      return fuse(T, [{ geo: GEO.box, color: s.top, at: [0, -0.2, z], size: [w, 0.4, l] }, { geo: GEO.box, color: s.side, at: [0, -0.8, z], size: [w - 0.4, 0.8, l - 0.4] }, { geo: GEO.box, color: s.side, at: [0, -1.7, z], size: [w * 0.7, 1, l * 0.9] }, ...deco]);
    }
    for (let i = 0; i < 9; i++) { const b = i * 2.4 + o.rest, q = r * (0.35 + 0.55 * ((i * 7 % 9) / 9)); deco.push({ geo: GEO.cyl, color: moon ? '#bcc1d0' : s.top, at: [Math.sin(b) * q, 0.005, Math.cos(b) * q], size: [0.6 + i % 3 * 0.35, moon ? 0.03 : 0.02, 0.6 + i % 3 * 0.35] }); }
    return fuse(T, [{ geo: GEO.cyl, color: s.top, at: [0, -0.2, 0], size: [r, 0.4, r] }, { geo: GEO.disc, color: s.side, at: [0, -0.8, 0], size: [r * 0.985, 0.8, r * 0.985] },
      { geo: GEO.cone, color: s.side, at: [0, -3.4, 0], rot: [Math.PI, 0, 0], size: [r * 0.9, 4.4, r * 0.9] }, ...deco]);
  }
  const meshes = WORLD.things.map(o => {
    const m = add(o.rest ? landOf(o) : shapes[o.kind] || (shapes[o.kind] = shapeOf(KINDS[o.kind].parts)), paint, o.x, o.y, o.z);
    m.rotation.y = o.a; m.castShadow = m.receiveShadow = true;
    return m;
  });
  // ---- The ground, the lake, the paths and what is far away ----
  const flat = (r, col, x, z, rank) => { const m = add(new T.CircleGeometry(r, 48), new T.MeshLambertMaterial({ color: col }), x, 0, z); m.rotation.x = -Math.PI / 2; m.receiveShadow = true; return rank ? layer(m, rank) : m; };
  const grass = flat(520, '#78c462', 0, 0); flat(17, '#d9c58c', 42, -30, 1); flat(15.5, '#4aa8de', 42, -30, 2); flat(10, '#a9d47c', 0, 4, 1);
  const hill = [], far = rng(9);
  for (let i = 0; i < 26; i++) { const b = i / 26 * TAU, r = 150 + far() * 60, s = 18 + far() * 22; hill.push({ geo: GEO.ball, color: ['#5fae58', '#4f9d5c', '#6cb862'][i % 3], at: [Math.sin(b) * r, -s * 0.35, Math.cos(b) * r], size: [s * 1.7, s, s * 1.7] }); }
  const hills = add(fuse(T, hill), paint, 0, 0, 0);
  // Clouds on both sides of the way where the coffee table ends, and stars over them.
  const puff = [];
  for (let i = 0; i < 30; i++) { const b = i * 2.4, r = 38 + far() * 70, y = 112 + far() * 28; for (let j = 0; j < 4; j++) { const s = 3 + far() * 4; puff.push({ geo: GEO.ball, color: j % 2 ? '#ffffff' : '#f3f1ff', at: [(i % 2 ? 1 : -1) * (20 + r * 0.6) + (j - 1.5) * 4.5, y + far() * 1.5, Math.cos(b) * r + far() * 5], size: [s * 1.25, s * 0.55, s] }); } }
  const clouds = add(fuse(T, puff), new T.MeshLambertMaterial({ vertexColors: true }), 0, 0, WORLD.rests[5].z + 20);
  const dots = []; for (let i = 0; i < 700; i++) { const b = far() * TAU, e = far() * 2 - 0.9, q = Math.sqrt(Math.max(0, 1 - e * e)); dots.push(Math.sin(b) * q * 480, e * 480, Math.cos(b) * q * 480); }
  const starGeo = new T.BufferGeometry(); starGeo.setAttribute('position', new T.Float32BufferAttribute(dots, 3));
  const stars = new T.Points(starGeo, new T.PointsMaterial({ color: '#ffffff', size: 2.4, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false }));
  scene.add(stars);

  // ---- What helps the player: where one would land, and which thing comes next ----
  const blob = layer(add(new T.CircleGeometry(0.42, 20), new T.MeshBasicMaterial({ color: '#101428', transparent: true, opacity: 0.4, depthWrite: false }), 0, 0, 0), 2); blob.rotation.x = -Math.PI / 2;
  const ring = layer(add(new T.RingGeometry(0.46, 0.58, 28), new T.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.85, depthWrite: false }), 0, 0, 0), 2); ring.rotation.x = -Math.PI / 2;
  const arrow = add(fuse(T, [{ geo: GEO.cone, color: '#ffd23f', at: [0, 0.35, 0], rot: [Math.PI, 0, 0], size: [0.42, 0.7, 0.42] }, { geo: GEO.cyl, color: '#ffd23f', at: [0, 0.95, 0], size: [0.17, 0.55, 0.17] }]), new T.MeshBasicMaterial({ vertexColors: true, fog: false }), 0, 0, 0);

  // ---- The climber ----
  const roundBox = softBox(T, 1, 1, 1, 0.24);
  let man = null, J = null, worn = null, phase = 0, face = 0;
  function dress(o) {
    if (man) scene.remove(man);
    worn = o; man = new T.Group(); J = null;
    if (window.AiPelitAsut3d && o) {
      const f = AiPelitAsut3d.figure(T, o); J = f.userData.joints; man.add(f);
      f.traverse(m => { if (m.isMesh && m.geometry.type === 'BoxGeometry') m.geometry = roundBox; });
      J.head.scale.setScalar(0.25); J.head.position.y = 1.64; J.handL.scale.setScalar(0.105); J.handR.scale.setScalar(0.105);
    } else { const m = new T.Mesh(new T.CapsuleGeometry(0.32, 1.1, 4, 10), new T.MeshLambertMaterial({ color: '#e8483f' })); m.position.y = 0.88; man.add(m); }
    man.traverse(m => { if (m.isMesh) m.castShadow = true; });
    scene.add(man);
  }
  // Pulling oneself over an edge, 1 at its start: how much of the way up, and of the way in, is left.
  const ease = q => { q = clamp(q, 0, 1); return q * q * (3 - 2 * q); };
  const upLeft = k => k > 0 ? 1 - ease((1 - k - 0.12) / 0.6) : 0, inLeft = k => k > 0 ? 1 - ease((1 - k - 0.55) / 0.45) : 0;
  function pose(g, v, dt, clock) {
    const sp = Math.hypot(g.vx, g.vz), k = g.climbT / CLIMB_T;
    if (sp > 0.6 && !g.stun) face += wrap(Math.atan2(g.vx, g.vz) - face) * Math.min(1, dt * 14);
    if (k > 0) face += wrap(Math.atan2(-g.cdx, -g.cdz) - face) * Math.min(1, dt * 14);
    const up = upLeft(k), into = inLeft(k);
    man.position.set(v.x + g.cdx * into, v.y + g.cdy * up, v.z + g.cdz * into);
    man.rotation.y = face;
    if (!J) return;
    phase += sp * dt * 2.1;
    const a = Math.min(1, sp / RUN), s = Math.sin(phase) * 0.85 * a, air = !g.ground && k <= 0, drop = air && g.vy < -13, wave = Math.sin(clock * 17);
    let L = [s, -s, Math.max(0, Math.cos(phase)) * a, Math.max(0, -Math.cos(phase)) * a], A = [-s * 0.9, s * 0.9, 0.12, -0.5 * a - 0.1], lean = 0.12 * a, dy = Math.abs(Math.cos(phase)) * 0.06 * a;
    if (air) { L = [-0.8, 0.35, 1, 0.7]; A = [-1.1, -0.7, 0.7, -0.4]; lean = 0.08; dy = 0; }
    if (drop) { L = [-0.5 + wave * 0.5, -0.5 - wave * 0.5, 0.9, 0.9]; A = [-2.6 + wave * 0.5, -2.6 - wave * 0.5, 0.5, -0.3]; lean = -0.15; }
    if (k > 0) { const m = 4 * up * (1 - up); L = [-1.3 * m - 0.3 * into, 0.2 * into, 1.5 * m, 0.4 * into]; A = [-2.7 * up - 0.3 * into, -2.7 * up - 0.3 * into, 0.1, -0.3]; lean = 0.35 * into * (1 - up) + 0.1 * m; dy = 0; }
    if (g.stun > 0) { L = [-1.45, -1.45, 0.15, 0.15]; A = [0.5, 0.5, 0.35, 0]; lean = -0.12; dy = -0.72 * Math.min(1, g.stun * 5); }
    J.legL.rotation.x = L[0]; J.legR.rotation.x = L[1]; J.kneeL.rotation.x = L[2]; J.kneeR.rotation.x = L[3];
    J.armL.rotation.x = A[0]; J.armR.rotation.x = A[1]; J.armL.rotation.z = -A[2]; J.armR.rotation.z = A[2]; J.elbL.rotation.x = J.elbR.rotation.x = A[3];
    J.body.rotation.x = lean; man.position.y += dy; J.head.rotation.z = g.stun > 0 ? wave * 0.12 : 0;
  }

  // A slow phone: the graphics library steps itself down first; then fewer pixels, then no shadows.
  let tT = 0, tN = 0, tuned = false, warm = false, see = 230;
  function tune(dt) {
    if (tuned || dt <= 0) return;
    if (gfx && gfx.tier() < 3) { tT = tN = 0; warm = false; return; }
    tT += dt; tN++;
    if (tT < 2.5) return;
    const fps = tN / tT; tT = tN = 0;
    if (!warm) { warm = true; return; }
    if (fps > 45) return;
    warm = false; see = 85;
    if (pr > 1.25 || !rd.shadowMap.enabled) { pr = pr > 1.5 ? 1.5 : pr > 1.25 ? 1.25 : 1; tuned = pr === 1; rd.setPixelRatio(pr); G3D.resize(); return; }
    sun.castShadow = false; rd.shadowMap.enabled = false;
    scene.traverse(o => { if (o.material) o.material.needsUpdate = true; });
  }
  G3D.resize = () => {
    const w = el.clientWidth || innerWidth, h = el.clientHeight || innerHeight;
    rd.setSize(w, h, false); cam.aspect = w / h; cam.fov = w > h ? 54 : 70; cam.updateProjectionMatrix();
  };
  const V = new T.Vector3(), C = new T.Color(), Z = new T.Color();
  G3D.project = (x, y, z) => {
    V.set(x, y, z).applyMatrix4(cam.matrixWorldInverse);
    if (V.z > -cam.near) return null;
    V.applyMatrix4(cam.projectionMatrix);
    return [(V.x + 1) / 2 * el.clientWidth, (1 - V.y) / 2 * el.clientHeight];
  };
  function skyAt(y) {
    let i = 1; while (i < SKY.length - 1 && y > SKY[i][0]) i++;
    const a = SKY[i - 1], b = SKY[i], k = clamp((y - a[0]) / (b[0] - a[0]), 0, 1), up = clamp((y - 100) / 65, 0, 1);
    scene.background.set(a[1]).lerp(C.set(b[1]), k); scene.fog.color.copy(scene.background);
    scene.fog.near = 45 + y * 0.5; scene.fog.far = 190 + y * 1.1;
    Z.set(a[2]).lerp(C.set(b[2]), k);
    if (gfx) gfx.set({ zenith: Z.getStyle(), clouds: 1 - up });
    stars.material.opacity = up; stars.visible = up > 0; hemi.intensity = 1.9 - 0.4 * up;
    hemi.groundColor.set('#8fa87a').lerp(C.set('#c4bfe6'), clamp((y - 60) / 40, 0, 1));
  }
  let back = 5, prev = 0, skyY = -99, seen = null;
  G3D.resize();
  // v: where the player is between two steps, and the time there. menu: the camera goes round the first things.
  G3D.draw = (g, v, clock, menu, fit) => {
    const dt = clamp(clock - prev, 0, 0.1); prev = clock;
    if (!man || worn !== fit) dress(fit);
    if (!menu) tune(dt);
    if (g && seen !== g) { seen = g; face = g.yaw + Math.PI; back = 5; }   // a new climb starts with its back to us
    for (const o of WORLD.things) if (o.m) { placeThing(o, menu ? clock : v.t); meshes[o.id].position.set(o.x, o.y, o.z); }
    if (menu) {
      const y = 17 + 6 * Math.sin(clock * 0.11), a = clock * 0.12;
      cam.position.set(Math.sin(a) * 25, y, Math.cos(a) * 25 - 18); cam.lookAt(0, y * 0.4 + 2, -18);
    } else {
      const f = [-Math.sin(v.yaw) * Math.cos(v.pitch), Math.sin(v.pitch), -Math.cos(v.yaw) * Math.cos(v.pitch)], k = g.climbT / CLIMB_T, p = [v.x + g.cdx * inLeft(k), v.y + 2 + g.cdy * upLeft(k), v.z + g.cdz * inLeft(k)];
      gather(v.x, v.y, v.z);
      // In at once when something is behind, back out gently; the line of sight stays the same.
      const far = openWay(p, f.map(q => -q), 5.4); back = far < back ? far : Math.min(far, back + dt * 6);
      cam.position.set(p[0] - f[0] * back, p[1] - f[1] * back, p[2] - f[2] * back); cam.lookAt(p[0], p[1], p[2]);
    }
    cam.updateMatrixWorld();
    const c = cam.position;
    if (Math.abs(c.y - skyY) > 0.4) { skyY = c.y; skyAt(Math.max(0, c.y)); }
    stars.position.copy(c); grass.position.z = hills.position.z = Math.min(0, c.z);   // far away, wherever one is
    WORLD.things.forEach((o, i) => { meshes[i].visible = Math.hypot(o.y - c.y, o.z - c.z) < see + o.reach && (o.step >= 0 || Math.abs(o.y - c.y) < 130); });
    clouds.visible = c.y > 20;
    const fy = menu ? 8 : v.y; sun.position.set((menu ? 0 : v.x) - 13, fy + 30, (menu ? 0 : v.z) + 11); sun.target.position.set(menu ? 0 : v.x, fy, menu ? 0 : v.z);
    man.visible = !menu && back > 1.1; blob.visible = !menu; ring.visible = !menu && !g.ground;
    const next = menu ? null : WORLD.route[g.step + 1];
    arrow.visible = !!next;
    if (next) { const [ax, ay, az] = aimOf(next); arrow.position.set(ax, ay + 1.3 + Math.sin(clock * 4) * 0.15, az); arrow.rotation.y = clock * 2; arrow.scale.setScalar(Math.min(1, arrow.position.distanceTo(cam.position) / 8)); }
    if (!menu) {
      pose(g, v, dt, clock);
      const h = floorUnder(v), gap = Math.max(0, v.y - h);
      blob.position.set(v.x, h + 0.02, v.z); ring.position.set(v.x, h + 0.025, v.z);
      blob.material.opacity = 0.42 * Math.max(0.35, 1 - gap / 12); ring.scale.setScalar(1 + Math.min(1.6, gap * 0.1));
    }
    rd.render(scene, cam);
  };
  G3D.cam = cam; G3D.info = () => rd.info.render; G3D.ready = true;
}).catch(() => { G3D.failed = true; });
