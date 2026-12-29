'use strict';
// Halkosavotta: the picture, on the WebGL canvas #g under the 2D canvas #c. It only reads the round.
// The camera never turns while walking, so "up" on the stick is always toward the forest's far end. For each job it
// comes down beside the work, and what stands between it and the work is taken out of the way.
window.G3D = { failed: false, ready: false, draw() {}, resize() {}, dress() {}, puff() {}, swing() {}, burst() {}, spill() {}, thud() {}, cutOff() {}, shake() {}, at() { return [0.5, 0.5]; }, sawX: 0, carry: null };
const TALL_ = { koivu: 6.9, kuusi: 7.6, manty: 7.4 }, LOGR = 0.34, TOP = 0.92;   // LOGR, TOP: a log on the block as drawn: its radius, and where its end is
const CELLW = 0.172, CELLH = 0.158, PILE0 = 0.14;   // a piece of firewood in the pile

window.THREE_LIB.then(T => {
  const el = document.getElementById('g'); let rd;
  try { rd = new T.WebGLRenderer({ canvas: el, antialias: true, reversedDepthBuffer: true }); } catch (e) { G3D.failed = true; return; }
  let pr = Math.min(devicePixelRatio || 1, 2);
  rd.setPixelRatio(pr); rd.shadowMap.enabled = true; rd.shadowMap.type = T.PCFShadowMap;
  // The nearest thing to any of the cameras is a tool about 1 m away, so the near distance can be 0.4 m (sharp depth).
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(55, 1, 0.4, 120), SKY = '#f0d9b5';
  scene.background = new T.Color(SKY); scene.fog = new T.Fog(SKY, 26, 74);
  const sun = new T.DirectionalLight('#ffe2b0', 2.3); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.05;
  Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, near: 1, far: 50 });
  scene.add(new T.HemisphereLight('#fff4e2', '#8f8a62', 1.5), sun, sun.target);
  const gfx = window.AiPelitGrafiikka ? AiPelitGrafiikka.setup(T, rd, scene, { zenith: '#7fa9c9', clouds: 0.5, bloom: false }) : null;
  const M = models(T), { GEO, paint, mesh } = M, put = (m, x, y, z, a) => { m.position.set(x, y, z); if (a !== undefined) m.rotation.y = a; return m; };

  // ---- Many of the same thing in one draw: filled afresh every frame ----
  const crowds = [], MM = new T.Matrix4(), Q = new T.Quaternion(), E3 = new T.Euler(), P3 = new T.Vector3(), S3 = new T.Vector3(), UP = new T.Vector3(0, 1, 0), AX = new T.Vector3();
  function crowd(geo, max, shadow = true) { const m = new T.InstancedMesh(geo, paint, max); m.castShadow = shadow; m.receiveShadow = true; m.frustumCulled = false; m.count = 0; scene.add(m); const c = { m, max, n: 0, add(x, y, z, q, sx, sy, sz) { if (c.n < max) m.setMatrixAt(c.n++, MM.compose(P3.set(x, y, z), q, S3.set(sx, sy, sz))); } }; crowds.push(c); return c; }
  const each = f => Object.fromEntries(Object.keys(KINDS).map(k => [k, f(k)]));
  const trunks = each(k => crowd(M.trunk(k), 260)), crowns = each(k => crowd(M.crown[k], 60)), firewood = each(k => crowd(M.quarter(k), 420)), stones = crowd(M.stone, 12), far = each(k => crowd(M.crown[k], 90, false)), poles = each(k => crowd(M.pole(k), 90, false));
  const upright = new T.Quaternion(), tip = (dir, a) => Q.setFromAxisAngle(AX.set(Math.cos(dir), 0, -Math.sin(dir)), a), flat = a => tip(a, Math.PI / 2);
  // A trunk lying on its side: its middle at x, y, z, its top toward a.
  const lying = (k, x, y, z, a, r, len) => trunks[k].add(x - Math.sin(a) * len / 2, y, z - Math.cos(a) * len / 2, flat(a), r, len, r);

  // ---- The yard and the tools ----
  scene.add(put(M.deck, DECK[0], 0, DECK[1]), put(M.horse, HORSE[0], 0, HORSE[1]), put(M.block, BLOCK[0], 0, BLOCK[1]), put(M.frame, BLOCK[0], 0, BLOCK[1]), put(M.shed, SHED[0], 0, SHED[1]), put(M.house, 26, 0, 31.6), M.tractor, M.bridge, M.arrow, M.rod);
  for (const k in M.trailer) scene.add(M.trailer[k]); for (const k in M.tools) { M.tools[k].visible = false; scene.add(M.tools[k]); }
  M.arrow.castShadow = false; M.arrow.renderOrder = 9; M.arrow.material.depthTest = false;   // the arrow shows through the leaves
  const groove = mesh(({ p }) => p('box', '#3b2a1c', [0, 0, 0], [1, 1, 1])); scene.add(groove);
  const water = new T.Mesh(new T.PlaneGeometry(90, 1), new T.MeshLambertMaterial({ color: '#5f9fb4', transparent: true, opacity: 0.88 })); water.rotation.x = -Math.PI / 2; scene.add(water);

  // ---- The ground: one sheet, its road, yard, river and holes in its own colours ----
  const G0 = [-16, -14, 64, 62], CELLG = 0.5, gn = [(G0[2]) / CELLG, (G0[3]) / CELLG], sheet = new T.PlaneGeometry(G0[2], G0[3], gn[0], gn[1]).rotateX(-Math.PI / 2).translate(G0[0] + G0[2] / 2, 0, G0[1] + G0[3] / 2);
  sheet.setAttribute('color', new T.BufferAttribute(new Float32Array(sheet.attributes.position.count * 3), 3));
  const ground = new T.Mesh(sheet, new T.MeshLambertMaterial({ vertexColors: true })); ground.receiveShadow = true; ground.frustumCulled = false; scene.add(ground);
  let land = null, forest = [];
  function build(g) {
    const Y = JOBS[g.y], R = dice(g.y + 40), P = sheet.attributes.position, C = sheet.attributes.color, c = new T.Color(), road = new T.Color('#b08a5c'), rut = new T.Color('#94703f'), yard = new T.Color('#c4a777'), mud = new T.Color('#5a4028'), bank = new T.Color('#8c7a4f'), grass = ['#7f9447', '#8b9a4b', '#74893f', '#97994d'].map(q => new T.Color(q)), B = bumps(Y);
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i), z = P.getZ(i), n = Math.sin(x * 0.9 + Math.sin(z * 0.6) * 2) + Math.cos(z * 1.1 + x * 0.3), dx = Math.abs(x - roadX(Y, z)), inYard = z > YARD - 0.6 + Math.sin(x * 1.3) * 0.4 && z < D_ - 0.4 && x > 1.5 && x < 25.5; let y = 0;
      c.copy(grass[Math.floor((n + 2) * 0.99) % 4]).offsetHSL(0, 0, (R() - 0.5) * 0.035);
      if (z > 0.5 && z < YARD + 2 && dx < 1.75) c.lerp(dx > 0.4 && dx < 0.95 ? rut : road, dx < 1.3 ? 0.9 : 0.5); if (inYard) c.lerp(yard, 0.75);
      for (const [bx, bz] of B) { const d = Math.hypot(x - bx, z - bz); if (d < 1.25) { c.lerp(mud, clamp(1.5 - d, 0, 0.9)); y = -0.1 * clamp(1.25 - d, 0, 1); } }
      if (Y.river && z > Y.river[0] - 0.6 && z < Y.river[1] + 0.6) { const d = Math.min(z - Y.river[0], Y.river[1] - z); c.lerp(bank, 0.8); y = -clamp((d + 0.6) * 0.6, 0, 0.7); }
      P.setY(i, y); C.setXYZ(i, c.r, c.g, c.b);
    }
    P.needsUpdate = C.needsUpdate = true; sheet.computeVertexNormals();
    water.visible = M.bridge.visible = !!Y.river; if (Y.river) { const [a, b] = Y.river; water.position.set(16, -0.22, (a + b) / 2); water.scale.y = b - a + 1; M.bridge.position.set(roadX(Y, (a + b) / 2), 0.0, a - 0.5); M.bridge.scale.z = b - a + 1; }
    // The woods around the map, which nobody can enter.
    forest = []; const kinds = [...Y.kinds, 'kuusi']; for (let i = 0; i < 400 && forest.length < 86; i++) { const x = -14 + R() * 60, z = -12 + R() * 50; if ((x > -1.4 && x < W_ + 1.4 && z > -0.2) || (z > YARD && x > -3 && x < W_ + 3) || (Y.river && z > Y.river[0] - 1.5 && z < Y.river[1] + 1.5)) continue; forest.push([kinds[forest.length % kinds.length], x, z, 0.85 + R() * 0.4, R() * 6]); }
    land = { of: g, y: g.y, seen: g.trees.map(() => 1), drops: new Map(), ride: new Map(), off: new Map() };
  }

  // ---- The feller ----
  let hero = null; G3D.dress = look => { if (hero) scene.remove(hero); hero = AiPelitAsut3d.figure(T, look); hero.scale.setScalar(0.9); hero.traverse(m => { if (m.isMesh) m.castShadow = true; }); scene.add(hero); };
  G3D.dress(window.OUTFIT || { top: '#c23b2e', bottom: '#26324a' }); let strideA = 0;
  function pose(kind, v, dt, k) {
    const J = hero.userData.joints; if (kind === 'cheer') { J.body.rotation.x = J.kneeL.rotation.x = J.kneeR.rotation.x = J.legL.rotation.x = J.legR.rotation.x = 0; J.armL.rotation.x = -2.7 + k * 0.35; J.armR.rotation.x = -2.7 - k * 0.35; J.elbL.rotation.x = J.elbR.rotation.x = -0.3; return; }
    strideA = v > 0.15 ? strideA + v * dt * 3.7 : 0; const s = Math.sin(strideA) * 0.55, sit = kind === 'sit';
    J.body.rotation.x = kind === 'saw' ? 0.45 : kind === 'axe' ? 0.35 - k * 0.45 : 0; J.legL.rotation.x = sit ? -1.4 : s - J.body.rotation.x; J.legR.rotation.x = sit ? -1.4 : -s - J.body.rotation.x; J.kneeL.rotation.x = sit ? 1.2 : Math.max(0, -s) * 0.9; J.kneeR.rotation.x = sit ? 1.2 : Math.max(0, s) * 0.9;
    const arm = sit ? -1.05 : kind === 'saw' ? -1.2 + k * 0.3 : kind === 'axe' ? -0.9 - k * 2 : 0; J.armL.rotation.x = arm || -s; J.armR.rotation.x = arm || s; J.elbL.rotation.x = J.elbR.rotation.x = arm ? -0.3 : -0.15;
  }

  // ---- Chips, leaves, dust and smoke ----
  const BITS = 300, chips = new T.InstancedMesh(new T.TetrahedronGeometry(0.06), new T.MeshLambertMaterial({ color: '#ffffff' }), BITS), bit = Array.from({ length: BITS }, () => ({ t: 9 })), CC = new T.Color(); let next = 0;
  for (let i = 0; i < BITS; i++) chips.setColorAt(i, CC); chips.frustumCulled = false; scene.add(chips);
  G3D.puff = (n, x, y, z, o) => { for (let i = 0; i < n; i++) { const w = o.wild || 1, r = () => (Math.random() - 0.5) * w, W = o.wide || 0.2; next = (next + 1) % BITS; bit[next] = { t: 0, life: (o.life || 0.8) * (0.7 + Math.random() * 0.6), x: x + (Math.random() - 0.5) * W, y: y + (Math.random() - 0.5) * (o.tall || 0.1), z: z + (Math.random() - 0.5) * W, vx: (o.vx || 0) + r(), vy: (o.vy || 0) + r() * 0.6, vz: (o.vz || 0) + r(), s: (o.size || 1) * (0.6 + Math.random()), float: o.float }; const c = o.colors; chips.setColorAt(next, CC.set(c[i % c.length])); } chips.instanceColor.needsUpdate = true; };
  function fly(dt) { bit.forEach((b, n) => { let s = 0; if (b.t < b.life) { b.t += dt; b.vy -= (b.float ? 0.4 : 8) * dt; b.x += b.vx * dt; b.y = Math.max(0.03, b.y + b.vy * dt); b.z += b.vz * dt; s = b.s * (b.float ? 1 + b.t * 1.5 : 1) * Math.min(1, Math.max(0, b.life - b.t) * 4); } MM.compose(P3.set(b.x || 0, b.y || 0, b.z || 0), Q.setFromEuler(E3.set(b.t * 5, n, b.t * 3)), S3.set(s, s, s)); chips.setMatrixAt(n, MM); }); chips.instanceMatrix.needsUpdate = true; }

  // ---- The log on the block: its pieces as they are now, a little apart ----
  let cut = null; const cutG = new T.Group(); scene.add(cutG);
  // One piece as a shape: its outline p on the log's end, 1 high.
  function split1(p, kd) {
    const bark = new T.Color(BARK[kd]), wood = new T.Color('#dcae6c'), end = new T.Color(INNER), c = p.reduce((a, q) => [a[0] + q[0] / p.length, a[1] + q[1] / p.length], [0, 0]), pos = [], col = [], tri = (a, b, d, k) => { pos.push(...a, ...b, ...d); for (let i = 0; i < 3; i++) col.push(k.r, k.g, k.b); }, v = (q, y) => [q[0], y, q[1]];
    p.forEach((a, i) => { const b = p[(i + 1) % p.length], outer = Math.hypot(...a) > 0.95 && Math.hypot(...b) > 0.95 && Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.4, k = outer ? bark : wood; tri(v(a, 1), v(b, 0), v(a, 0), k); tri(v(a, 1), v(b, 1), v(b, 0), k); tri(v(c, 1), v(b, 1), v(a, 1), end); tri(v(c, 0), v(a, 0), v(b, 0), end); });
    const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new T.Float32BufferAttribute(col, 3)); geo.computeVertexNormals();
    const m = new T.Mesh(geo, splitMat); m.castShadow = m.receiveShadow = true; m.userData.c = c; return m;
  }
  const splitMat = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide });
  // Loose wood in the air: it flies, tumbles, bounces and comes to rest on its side, lies a while and is gone. Only a picture: the wood is already counted.
  const loose = G3D.loose = [], TURN = new T.Quaternion();
  function toss(m, x, y, z, vx, vy, vz, tall, thick, own) {
    while (loose.length > 15) drop1(0); scene.add(m); const l = Math.hypot(vx, vz) || 1;
    loose.push({ m, x, y, z, vx, vy, vz, tall, thick, own, a: 0, w: (4 + Math.random() * 5) * (Math.random() < 0.5 ? 1 : 1.4), ax: vz / l, az: -vx / l, q0: m.quaternion.clone(), size: m.scale.clone(), t: 0, down: 0 });
  }
  const drop1 = i => { const [o] = loose.splice(i, 1); scene.remove(o.m); if (o.own) o.m.geometry.dispose(); };
  function tumble(dt) {
    for (let i = loose.length - 1; i >= 0; i--) {
      const o = loose[i]; o.t += dt; if (o.t > 7) { drop1(i); continue; }
      o.vy -= 9.5 * dt; o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt; o.a += o.w * dt;
      // How high its middle is when it touches the ground, by how it is tilted.
      const low = Math.abs(Math.cos(o.a)) * o.tall / 2 + Math.abs(Math.sin(o.a)) * o.thick;
      if (o.y < low) { o.y = low; if (o.vy < -1.2 && o.down < 3) { if (!o.down) G3D.puff(3, o.x, 0.05, o.z, { wild: 1, vy: 0.8, life: 0.5, size: 0.6, colors: ['#c4a777'] }); o.down++; o.vy *= -0.38; o.vx *= 0.55; o.vz *= 0.55; o.w *= 0.5; } else { o.down = 9; o.vy = 0; const k = Math.exp(-dt * 7), flat = (Math.round(o.a / Math.PI - 0.5) + 0.5) * Math.PI; o.vx *= k; o.vz *= k; o.w = 0; o.a = flat + (o.a - flat) * Math.exp(-dt * 12); } }
      o.m.position.set(o.x, o.y, o.z); o.m.quaternion.copy(TURN.setFromAxisAngle(AX.set(o.ax, 0, o.az), o.a)).multiply(o.q0); o.m.scale.copy(o.size).multiplyScalar(clamp((7 - o.t) * 3, 0.001, 1));
    }
  }
  // The last blow: the log's pieces fly out of it, those of the very last log the highest, and the feller cheers.
  let cheerT = 9;
  G3D.burst = (B, last) => {
    const H = TOP - 0.45, at = [BLOCK[0] + (cutG.position.x - BLOCK[0]), BLOCK[1] + (cutG.position.z - BLOCK[1])]; if (last) cheerT = 0; G3D.shake(last ? 0.07 : 0.045);
    for (const { p } of B.P) {
      const m = split1(p, B.k), [cx_, cz_] = m.userData.c, a = Math.atan2(cx_, cz_) + (Math.random() - 0.5) * 0.5, v = (last ? 1.15 : 0.95) + Math.random() * (last ? 0.5 : 0.3); m.geometry.translate(-cx_, -0.5, -cz_); m.scale.set(LOGR, H, LOGR);
      const u = v * 0.5; let vx = Math.sin(a) * u, vz = Math.cos(a) * u; if (vz > 0) vz *= 0.8;   // slow sideways, so it comes to rest in the picture
      if (vz < -0.4) { vx += Math.sign(vx || 1) * (-0.4 - vz); vz = -0.4; }   // not at the feller
      toss(m, at[0] + cx_ * LOGR, 0.45 + H / 2, at[1] + cz_ * LOGR, vx, (last ? 4.4 : 3) + Math.random() * 0.8, vz, H, 0.11, true);
    }
    G3D.puff(last ? 26 : 12, at[0], TOP, at[1], { wild: 3, vy: 2.4, life: 0.9, size: 0.8, colors: ['#ecc98f', '#dcae6c', '#c79255'] });
  };
  // Pieces rolling down from a pile that got too steep: [column, row, kind].
  G3D.spill = list => { for (const [c, row, kd] of list) { const m = new T.Mesh(firewood[kd].m.geometry, paint); m.castShadow = true; m.scale.set(CELLW, CELLH, 0.5); m.rotation.x = HALF_; toss(m, SHED[0] + (c - (COLS - 1) / 2) * CELLW, PILE0 + (row + 0.5) * CELLH, SHED[1] + 0.35, (Math.random() - 0.5) * 0.8, 1, 1.3 + Math.random() * 0.5, 0.5, 0.08); } };
  // Heavy things shake the picture a little; the camera itself stays.
  const HALF_ = Math.PI / 2; let quake = 0, thudT = 9, thudded = null, offT = 9; G3D.shake = a => { quake = Math.max(quake, a); }; G3D.thud = t => { thudded = t; thudT = 0; G3D.shake(0.14); }; G3D.cutOff = () => { offT = 0; };
  function pieces(g) {
    const B = g.block, key = B ? B.P.map(q => q.p.length + ':' + q.p[0].map(v => v.toFixed(2))).join() + g.roll : ''; if (cut && cut.key === key) return;
    cutG.children.slice().forEach(m => { cutG.remove(m); m.geometry.dispose(); }); cut = { key, t: 0 }; if (!B) return;
    const ring = new T.Color(RING); for (const { p } of B.P) cutG.add(split1(p, B.k));
    // The rings, the crack and the knots lie on the end, each a hair above the last.
    const mark = (geo, color, x, z, y, sx, sz, a) => { const m = new T.Mesh(geo, new T.MeshLambertMaterial({ color })); m.scale.set(sx, sz, 1); m.rotation.set(-Math.PI / 2, 0, a || 0); m.position.set(x, 1 + y, z); m.userData.mark = true; cutG.add(m); };
    if (B.P.length === 1) { for (const r of [0.82, 0.6, 0.38, 0.17]) mark(new T.RingGeometry(r - 0.035, r, 26), ring, 0, 0, 0.012, 1, 1); mark(new T.PlaneGeometry(1, 1), '#5a3c20', 0, 0, 0.024, 1.45, 0.075, -B.crack); mark(new T.PlaneGeometry(1, 1), '#5a3c20', Math.cos(B.crack) * 0.3, Math.sin(B.crack) * 0.3, 0.025, 0.7, 0.12, -B.crack + 0.05); }
    for (const k of B.knots) mark(new T.CircleGeometry(0.13, 12), '#7a4a26', k[0], k[1], 0.034, 1.2, 1);
  }

  // ---- The camera ----
  const eye = { x: 12, y: 9, z: 50, fx: 12, fy: 1, fz: 38, on: false }; let wide = false;
  G3D.resize = () => { const w = el.clientWidth || innerWidth, h = el.clientHeight || innerHeight; rd.setSize(w, h, false); cam.aspect = w / h; wide = w > h; cam.fov = wide ? 46 : 62; cam.updateProjectionMatrix(); };
  // How far the camera must be to see w x h metres.
  const distance = (w, h) => { const t = Math.tan(cam.fov * Math.PI / 360); return Math.max(h / 2 / t, w / 2 / t / cam.aspect); };
  // Where the camera wants to be: [its place, what it looks at].
  function view(g, v) {
    const q = g.at;
    if (!q) { const r = g.on ? 1.35 : 1, up = (wide ? 8.2 : 9.6) * r, x = clamp(v.x, wide ? 5 : 2.6, W_ - (wide ? 5 : 2.6)), lead = g.on ? -Math.cos(v.a) * 1.6 : 0.6; return [[x, up, v.z + (wide ? 8.6 : 8.2) * r], [x, 0.6, v.z - lead]]; }
    if (q.k === 'fell') {
      const t = g.trees[q.n], s = Math.sin(t.dir), c = Math.cos(t.dir), side = s > 0 || (s === 0 && c > 0) ? 1 : -1, px = -c * side, pz = s * side;   // from the side, always the one nearer to the south
      if (q.ph === 'aim') return [[t.x, 12.5, t.z + 7.5], [t.x, 0, t.z - 0.4]];
      if (q.ph === 'saw') { const d = distance(2.2, 2.4); return [[t.x - s * d * 0.92 + c * 0.3, 0.6 + d * 0.4, t.z - c * d * 0.92 - s * 0.3], [t.x + c * 0.3, 0.6, t.z - s * 0.3]]; }   // from behind, so the blade runs across the picture
      const d = wide ? 9 : 10.5; return [[t.x + s * 1.4 + px * d, 4.2, t.z + c * 1.4 + pz * d], [t.x + s * 1.6, 2.4, t.z + c * 1.6]];
    }
    if (q.k === 'saw') { const d = distance(2.3, 2.5); return [[HORSE[0] + 0.12 + d * 0.38, 1.15 + d * 0.42, HORSE[1] + d * 0.84], [HORSE[0] + 0.12, 0.85, HORSE[1]]]; }
    if (q.k === 'split') { const d = distance(1.75, 1.9) * (g.block || g.logs.length ? 1 : 1.75);   // farther off for the last log's flight
      return [[BLOCK[0], TOP + d * 0.83, BLOCK[1] + d * 0.56], [BLOCK[0], TOP - 0.1, BLOCK[1]]]; }
    const d = distance(2.75, wide ? 3.1 : 3.5); return [[SHED[0], wide ? 1.3 : 1.15, SHED[1] + d + 0.3], [SHED[0], 0.45, SHED[1]]];
  }
  // A tree whose leaves would be round the camera itself, when it comes down beside the work.
  const atEye = (x, z, r) => eye.y < 8 && Math.hypot(x - eye.x, z - eye.z) < r;
  const between = (x, z) => { const dx = eye.x - eye.fx, dz = eye.z - eye.fz, l = dx * dx + dz * dz || 1, k = ((x - eye.fx) * dx + (z - eye.fz) * dz) / l; return atEye(x, z, 3.2) || k > 0.03 && k < 1.25 && Math.hypot(x - eye.fx - dx * k, z - eye.fz - dz * k) < 2.7; };

  // ---- A picture ----
  let prev = 0, swingT = 9, swingA = 0, smoke = 0, pressT = 9; G3D.swing = a => { swingT = 0; swingA = a; }; G3D.press = () => { pressT = 0; };
  const heap = (n, per) => { let row = 0; while (n >= per - row && row < per - 1) { n -= per - row; row++; } return [n + row / 2, row]; };
  // v: where the player is between two steps, and which way. menu: the camera glides over the yard.
  G3D.draw = (g, v, clock, menu) => {
    const dt = clamp(clock - prev, 0, 0.1), q = menu ? null : g.at, r = g.tr; prev = clock; swingT += dt; pressT += dt;
    if (!land || land.of !== g) { if (!land || land.y !== g.y) build(g); land.of = g; land.seen = g.trees.map(() => 1); land.drops.clear(); land.ride.clear(); land.off.clear(); while (loose.length) drop1(0); eye.on = false; }
    const [P, F] = menu ? [[14 + Math.sin(clock * 0.12) * 5, 7, 47], [15 + Math.sin(clock * 0.12) * 4, 1.2, 33]] : view(g, v), jump = !eye.on || Math.hypot(P[0] - eye.x, P[2] - eye.z) > 26, k = jump ? 1 : 1 - Math.exp(-dt * (q ? 5 : 5.5)); eye.on = true;
    for (const [n, to] of [['x', P[0]], ['y', P[1]], ['z', P[2]], ['fx', F[0]], ['fy', F[1]], ['fz', F[2]]]) eye[n] += (to - eye[n]) * k;
    quake *= Math.exp(-dt * 9); cheerT += dt; thudT += dt; offT += dt; cam.position.set(eye.x, eye.y + Math.sin(clock * 55) * quake, eye.z); cam.lookAt(eye.fx, eye.fy, eye.fz); cam.updateMatrixWorld(); if (!menu) tune(dt);
    sun.target.position.set(eye.fx, 0, eye.fz - 1); sun.position.set(eye.fx - 9, 15, eye.fz + 8);

    for (const c of crowds) c.n = 0;
    // A tree well outside the picture, or behind the camera, is not drawn: a mid-range phone has no time for it.
    const lx = eye.fx - eye.x, lz = eye.fz - eye.z, ll = Math.hypot(lx, lz) || 1, span = Math.tan(cam.fov * Math.PI / 360) * Math.max(1, cam.aspect) * 1.15, seen = (x, z) => { const dx = x - eye.x, dz = z - eye.z, on = (dx * lx + dz * lz) / ll, off = Math.abs(dx * lz - dz * lx) / ll; return on > -4 && on < 74 && off < Math.max(0, on) * span + 4 + eye.y * 0.4; };
    // The forest: standing, falling and lying trees, stumps and stones.
    g.trees.forEach((t, i) => {
      const mine = q && q.k === 'fell' && q.n === i, hide = !mine && t.s === 0 && between(t.x, t.z); if (t.s === 0 && !mine && !seen(t.x, t.z)) return; land.seen[i] += ((hide ? 0 : 1) - land.seen[i]) * Math.min(1, dt * 7); const s = land.seen[i];
      if (t.s === 0) {
        let a = t.cut * t.cut * 0.03; if (mine && q.ph === 'fall') { const e = clamp(q.t / FALL, 0, 1); a = Math.max(a, e * e * e * 1.5); } if (t.hung) a = 0.36 + (mine && q.ph === 'hung' ? Math.sin(q.t * 9) * 0.05 * Math.exp(-q.t * 3) + q.push * 0.02 : 0); if (mine && q.ph === 'fall' && q.last) a = Math.max(a, 0.46 * (1 - (q.t - 0.55) / 1.15) + a);
        const rot = tip(t.dir, Math.min(a, 1.5)), tall = TALL_[t.k]; if (mine || !atEye(t.x, t.z, 1.1)) trunks[t.k].add(t.x, 0, t.z, rot, t.r, 2.6 + (tall - 2.6) * s, t.r); // The lowest branches of a spruce are cleared before it is sawn: they would hide the work.
        const bare = t.k === 'kuusi' && (t.cut > 0 || t.hung || (mine && q.ph !== 'aim')) ? 1.5 : 0, lean = Math.sin(Math.min(a, 1.5)) * bare;
        if (mine && q.ph === 'saw' && eye.y > 2.4) return;   // the camera comes down through these leaves
        if (s > 0.03) crowns[t.k].add(t.x + Math.sin(t.dir) * lean, Math.cos(Math.min(a, 1.5)) * bare, t.z + Math.cos(t.dir) * lean, rot, 0.9 * s, s * (bare ? 0.8 : 1), 0.9 * s); return;
      }
      if (t.x !== t.tx || t.s > 1) trunks[t.k].add(t.x, 0, t.z, upright, t.r, 0.32, t.r);
      if (t.s === 1) lying(t.k, t.tx, t.r + (t === thudded && thudT < 0.8 ? Math.abs(Math.sin(thudT * 8)) * 0.3 * Math.exp(-thudT * 5) : 0), t.tz, t.a, t.r, long(t));
    });
    for (const [x, z, s] of g.stones) stones.add(x, 0, z, upright, s * 1.15, s * 1.15, s * 1.15);
    for (const [kind, x, z, s, a] of forest) if (seen(x, z) && !atEye(x, z, 3.2)) { far[kind].add(x, 0, z, Q.setFromAxisAngle(UP, a), s, s, s); poles[kind].add(x, 0, z, upright, 0.17, 4.5 * s, 0.17); }

    // The tractor, its trailer and the load.
    put(M.tractor, r.x, 0, r.z, r.a); const [hx, hz] = hook(r), ta = Math.atan2(hx - r.kx, hz - r.kz), kind = best(g, 'karry').id; for (const id in M.trailer) M.trailer[id].visible = id === kind; put(M.trailer[kind], r.kx, 0, r.kz, ta);
    if (g.on && Math.abs(r.v) > 0.5) M.tractor.position.y = Math.abs(Math.sin(clock * 22)) * 0.012;
    load(g).forEach((t, n) => { const [a, row] = heap(n, 3), w = kind === 'peravaunu' ? 0.44 : 0.42, off = (a - 1) * w, y = 0.62 + t.r + row * 0.34, to = [r.kx + Math.cos(ta) * off + Math.sin(ta) * 0.15, y, r.kz - Math.sin(ta) * off + Math.cos(ta) * 0.15]; let e = land.ride.get(t); if (e === undefined) land.ride.set(t, e = t.tx ? 0 : 1); e = Math.min(1, e + dt * 1.7); land.ride.set(t, e); const f = 1 - e; lying(t.k, to[0] * e + t.tx * f, to[1] * e + t.r * f + Math.sin(e * Math.PI) * 1.1, to[2] * e + t.tz * f, ta + wrap(t.a - ta) * f, t.r, long(t)); });
    for (const t of land.ride.keys()) if (t.s !== 2) { if (t.s === 3) land.off.set(t, { e: -0.18 * [...land.off.keys()].filter(o => o.s === 3).length, x: r.kx, z: r.kz, a: ta }); land.ride.delete(t); }

    // The yard: trunks on the deck, the one on the horse, logs, the block, the wood waiting and the pile.
    const saw = best(g, 'saha'), axe = best(g, 'kirves'), side = Math.PI / 2; for (const id in M.tools) M.tools[id].visible = false; groove.visible = M.rod.visible = M.arrow.visible = false;
    g.trees.filter(t => t.s === 3).forEach((t, n) => { const [a, row] = heap(n, 3); const x = DECK[0] + 0.2, y = 0.22 + t.r + row * 0.36, z = DECK[1] + (a - 1) * 0.44, o = land.off.get(t); if (!o) { lying(t.k, x, y, z, side, t.r, long(t)); return; }   // rolled off the trailer, one after another
      const e = clamp(o.e += dt * 1.9, 0, 1), f = 1 - e, turn = Math.atan(Math.tan(o.a - side)); lying(t.k, x * e + o.x * f, y * e + 0.8 * f + Math.sin(e * Math.PI) * 0.5, z * e + o.z * f, side + turn * f, t.r, long(t)); if (e >= 1) land.off.delete(t); });
    const H = g.horse, sawing = q && ((q.k === 'fell' && q.ph === 'saw') || q.k === 'saw'), S = M.tools[saw.id], jolt = saw.motor && G3D.sawX ? Math.sin(clock * 90) * 0.006 : 0;
    if (H) {
      const t = g.trees[H.n], x0 = HORSE[0] - 0.72, y = 0.86, slip = H.last ? H.last * (1 - clamp((offT - 0.2) / 0.35, 0, 1)) : 0; if (land.horse !== H.n) { land.horse = H.n; land.lift = q && q.k === 'saw' ? 1 : 0; } land.lift = Math.max(0, land.lift - dt * 2);   // lifted over from the deck, and pushed forward after each log
      lying(t.k, x0 + H.rem / 2 + slip, y + Math.sin(land.lift * Math.PI) * 0.35, HORSE[1] + (DECK[1] - HORSE[1]) * land.lift, side, t.r, H.rem);
      if (H.last) { const e = clamp(offT / 0.4, 0, 1), hop = offT > 0.4 ? Math.abs(Math.sin((offT - 0.4) * 11)) * 0.14 * Math.exp(-(offT - 0.4) * 7) : 0; lying(t.k, x0 + H.last / 2 + (HORSE[0] - 0.1 - x0 - H.last / 2) * e, y + (t.r - y) * e * e + hop, HORSE[1] + 0.75 * e, side, t.r, H.last); }   // the log just sawn, to compare with
      M.rod.visible = q && q.k === 'saw' && (!H.last || !!saw.tape); put(M.rod, x0, y + t.r + 0.01, HORSE[1]);
      if (q && q.k === 'saw') { const d = H.cut * t.r * 2; S.visible = true; S.rotation.set(0, side, 0); S.position.set(x0 + H.pos, y + t.r - d + 0.01, HORSE[1] + (saw.motor ? 0.12 : G3D.sawX * 0.26) + jolt); if (d > 0.004) { groove.visible = true; groove.position.set(x0 + H.pos, y + t.r - d / 2, HORSE[1]); groove.scale.set(0.022, d, t.r * 2.02); } }
    }
    if (q && q.k === 'fell') {
      const t = g.trees[q.n], s = Math.sin(t.dir), c = Math.cos(t.dir);
      if (q.ph === 'aim') { const bad = inWay(g, t, t.dir); M.arrow.visible = true; put(M.arrow, t.x, 0.07, t.z, t.dir); M.arrow.scale.set(1.5, 1, long(t) + 0.6); M.arrow.material.color.set(bad === 'traktori' ? '#e2402f' : bad ? '#ff9a3a' : '#ffd23f'); }
      if (sawing) { const d = t.cut * t.r * 2, x = t.x - s * (t.r - d), z = t.z - c * (t.r - d); S.visible = true; S.quaternion.setFromRotationMatrix(MM.makeBasis(P3.set(c, 0, -s), S3.set(-s, 0, -c), UP)); const o = saw.motor ? 0 : G3D.sawX * 0.26; S.position.set(x + c * o, 0.42 + jolt, z - s * o); if (d > 0.004) { groove.visible = true; groove.rotation.y = t.dir; groove.position.set(t.x - s * (t.r - d / 2), 0.42, t.z - c * (t.r - d / 2)); groove.scale.set(t.r * 1.98, 0.022, d); } }
    }
    if (!(q && q.k === 'fell')) groove.rotation.y = 0;
    g.logs.forEach((l, n) => { const [a, row] = heap(n, 6); lying(l.k, 13.75, l.r + row * 0.3, 35.2 + a * 0.36, side, l.r, l.len); });
    const machine = !!axe.wedge, near = q && q.k === 'split'; M.frame.visible = machine; M.block.visible = !machine; pieces(g); cut.t += dt; cutG.visible = !!g.block;
    if (g.block) { const B = g.block, open = B.P.length > 1 ? 0.3 * (1 - Math.exp(-cut.t * 13) * Math.cos(cut.t * 22)) : 0, born = B.P.length === 1 && near ? Math.max(0, 1 - cut.t / 0.3) : 0; cutG.position.set(BLOCK[0] + (machine ? B.ox * LOGR : 0), 0.45 + born * born * 1.1 + (born || B.P.length > 1 ? 0 : Math.abs(Math.sin((cut.t - 0.3) * 14)) * 0.05 * Math.exp(-(cut.t - 0.3) * 9)), BLOCK[1] + (machine ? B.oy * LOGR : 0)); cutG.scale.set(LOGR, TOP - 0.45, LOGR); for (const m of cutG.children) if (m.userData.c) { m.position.x = m.userData.c[0] * open; m.position.z = m.userData.c[1] * open; m.rotation.set(m.userData.c[1] * open * 0.35, 0, -m.userData.c[0] * open * 0.35); } }
    if (machine) { const A = M.tools.klapikone, down = pressT < 0.55 ? Math.sin(Math.PI * clamp(pressT / 0.55, 0, 1)) : 0; A.visible = true; A.rotation.set(0, 0, 0); A.position.set(BLOCK[0], TOP + (near ? 0.62 : 0.5) - down * (near ? 0.94 : 0.62), BLOCK[1]); }
    else { const A = M.tools[axe.id]; A.visible = true; const lift = near ? (swingT < 0.09 ? 1 - swingT / 0.09 : swingT < 0.3 ? 0 : Math.min(1, (swingT - 0.3) * 4)) : 0; A.rotation.set(0, near ? -swingA * (1 - lift) : 0.5, 0); if (near) { A.rotation.set(-lift * 0.9, -swingA * (1 - lift), 0, 'YXZ'); A.position.set(BLOCK[0] + lift * 0.1, TOP - 0.12 + lift * 1.25, BLOCK[1] - lift * 0.95); } else { A.rotation.set(0.5, 0.3, 0); A.position.set(BLOCK[0] + 0.12, 0.42, BLOCK[1]); A.visible = !g.block; } }
    // Firewood: waiting beside the shed, and in it. Each new piece drops into its place.
    const pieceAt = (kd, x, y, z, turn) => firewood[kd].add(x, y, z, Q.setFromEuler(E3.set(0, 0, turn * Math.PI / 2)), CELLW * 0.97, CELLH * 0.99, 0.5), stacking = q && q.k === 'stack';
    if (!stacking) g.pool.forEach((kd, n) => { const [a, row] = heap(n, 9); pieceAt(kd, SHED[0] - 3.3 + a * CELLW, 0.08 + row * CELLH * 0.9, SHED[1] + 0.45, (n * 7) % 4); });
    for (const key of land.drops.keys()) if (!g.pile.some(p => p[0] + ':' + p[1] === key)) land.drops.delete(key);
    g.pile.forEach(([c, row, kd]) => { const key = c + ':' + row; let e = land.drops.get(key); if (e === undefined) e = stacking && land.ready ? 0.7 : 0; e = Math.max(0, e - dt * 4); land.drops.set(key, e); pieceAt(kd, SHED[0] + (c - (COLS - 1) / 2) * CELLW, PILE0 + CELLH / 2 + row * CELLH + e * e + (g.over ? Math.sin(clamp((land.done || 0) * 7 - c * 0.4, 0, Math.PI)) * 0.16 : 0), SHED[1] + 0.05, (c * 3 + row * 5) % 4); }); land.ready = stacking; land.done = g.over ? (land.done || 0) + dt : 0;   // a wave runs over the finished pile
    if (stacking && G3D.carry) { const { s, x, y } = G3D.carry; let n = 0; s.forEach((m, c) => { for (let j = 0; j < m; j++) pieceAt(g.pool[n++] || 'koivu', x + (c - (s.length - 1) / 2) * CELLW, y + (j + 0.5) * CELLH, SHED[1] + 0.12, (c + j * 3) % 4); }); }
    for (const c of crowds) { c.m.count = c.n; c.m.visible = c.n > 0; c.m.instanceMatrix.needsUpdate = true; }

    // The feller: on foot, at the wheel, or at the work.
    const beat = sawing ? (saw.motor ? 0.4 : G3D.sawX) : 0; hero.visible = !menu && !stacking; let hp = [v.x, v.z, v.a, 0], how = 'walk', amount = 0;
    if (g.on) { hp = [...ahead(r.x, r.z, r.a, -0.52), r.a, 0.1]; how = 'sit'; } else if (sawing) { how = 'saw'; amount = beat; if (q.k === 'saw') hp = [HORSE[0] + H_(g), HORSE[1] - 0.75, 0, 0]; } else if (near) { hp = [BLOCK[0] + 0.1, BLOCK[1] - 1.15, 0, 0]; how = cheerT < 1.5 && !g.block ? 'cheer' : machine ? 'walk' : 'axe'; amount = swingT < 0.09 ? 1 - swingT / 0.09 : swingT < 0.3 ? 0 : Math.min(1, (swingT - 0.3) * 4); } else if (q && q.ph === 'hung') { how = 'saw'; amount = Math.max(0, 1 - q.t * 4); }
    if (how === 'cheer') { amount = Math.sin(clock * 16); hp[3] = Math.abs(Math.sin(cheerT * 8)) * 0.16; } else if (how === 'walk') hp[3] += Math.abs(Math.sin(strideA)) * 0.05;
    hero.position.set(hp[0], hp[3], hp[1]); hero.rotation.y = hp[2]; pose(how, q || g.on ? 0 : v.v, dt, amount);
    if ((smoke += dt) > 0.35) { smoke = 0; G3D.puff(1, 29.7, 4.7, 33.3, { wild: 0.25, vy: 0.9, vx: 0.25, life: 2.4, size: 2.2, float: true, colors: ['#f4efe8'] }); }
    fly(dt); tumble(dt); rd.info.reset(); rd.render(scene, cam);
  };
  const H_ = g => (g.horse ? g.horse.pos - 0.72 : 0);

  // ---- Between the screen and the world ----
  const V = new T.Vector3();
  const ray = (u, v) => { V.set(u * 2 - 1, 1 - v * 2, 0.5).unproject(cam).sub(cam.position); return cam.position; };
  G3D.onFloor = (u, v, y) => { const P = ray(u, v), k = (y - P.y) / V.y; return [P.x + V.x * k, P.z + V.z * k]; };
  G3D.onPile = (u, v) => { const P = ray(u, v), k = (SHED[1] + 0.3 - P.z) / V.z; return [P.x + V.x * k, P.y + V.y * k]; };
  G3D.at = (x, y, z) => { V.set(x, y, z).project(cam); return [V.x / 2 + 0.5, 0.5 - V.y / 2]; };
  G3D.settled = g => { const [P] = view(g, g); return Math.hypot(P[0] - eye.x, P[1] - eye.y, P[2] - eye.z) < 0.05; };

  // A slow phone: the graphics library steps itself down first; then fewer pixels, then no shadows.
  let tT = 0, tN = 0, tuned = false, warm = false;
  function tune(dt) {
    if (tuned || dt <= 0) return; if (gfx && gfx.tier() < 3) { tT = tN = 0; warm = false; return; }
    tT += dt; tN++; if (tT < 2.5) return; const fps = tN / tT; tT = tN = 0; if (!warm) { warm = true; return; } if (fps > 45) return; warm = false;
    if (pr > 1) { pr = pr > 1.5 ? 1.5 : pr > 1.25 ? 1.25 : 1; rd.setPixelRatio(pr); G3D.resize(); return; }
    tuned = true; sun.castShadow = false; rd.shadowMap.enabled = false; scene.traverse(o => { if (o.material) o.material.needsUpdate = true; });
  }
  // Pictures of the tools for the shop, drawn once with the same models.
  G3D.shots = () => {
    const S = new T.Scene(), C = new T.PerspectiveCamera(30, 1.5, 0.3, 30), sunny = new T.DirectionalLight('#fff4e0', 2.4), out = {}; sunny.position.set(-3, 6, 5); S.add(new T.HemisphereLight('#ffffff', '#c8b09f', 2), sunny);
    const old = rd.shadowMap.enabled; rd.shadowMap.enabled = false; rd.setPixelRatio(1); rd.setSize(180, 120, false); rd.setClearColor('#000000', 0);
    for (const t of SHOP) {
      const m = (M.tools[t.id] || M.trailer[t.id]).clone(); m.visible = true; m.position.set(0, 0, 0); m.rotation.set(0, 0, 0); if (t.line === 'kirves' && !t.wedge) m.rotation.set(-1.2, 0.7, 0); S.add(m);
      if (t.line === 'karry') { C.position.set(5, 3.4, 5.4); C.lookAt(0, 0.8, 0.5); } else if (t.line === 'saha') { C.position.set(0.5, 0.6, 2.8); C.lookAt(t.motor ? 0.12 : 0, 0.17, 0); } else if (t.wedge) { C.position.set(1.1, 1.3, 2); C.lookAt(0, 0.35, 0); } else { const b = new T.Box3().setFromObject(m).getCenter(new T.Vector3()); C.position.set(b.x, b.y + 0.3, b.z + 2.1); C.lookAt(b.x, b.y, b.z); }
      rd.render(S, C); const c = document.createElement('canvas'); c.width = 180; c.height = 120; c.getContext('2d').drawImage(el, 0, 0); out[t.id] = c.toDataURL(); S.remove(m);
    }
    rd.shadowMap.enabled = old; rd.setPixelRatio(pr); G3D.resize(); return out;
  };
  G3D.resize(); rd.info.autoReset = false; G3D.info = () => rd.info.render; G3D.gfx = gfx; G3D.ready = true;
}).catch(e => { console.warn(e); G3D.failed = true; });
