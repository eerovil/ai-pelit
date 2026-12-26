'use strict';
// Kameleontti v12 (#713, #971, #1033, #1040, #1047): the house and the players in 3D on the WebGL canvas #g, under the 2D canvas #c.
// It only reads the world. Everything is lit by the same plain light and no edge glow or sky light is
// added (tier 3 of lib/grafiikka): a body painted like the wall must look like the wall.
window.G3D = { failed: false, draw() {}, resize() {}, ray() { return null; }, project() { return null; }, puff() {}, tracer() {}, eye() { return [0, 2, 0]; } };
window.THREE_LIB.then(T => {
  const el = document.getElementById('g');
  let rd;
  try { rd = new T.WebGLRenderer({ canvas: el, antialias: true, reversedDepthBuffer: true }); } catch (e) { G3D.failed = true; return; }
  let pr = Math.min(devicePixelRatio || 1, 2);
  rd.setPixelRatio(pr); rd.shadowMap.enabled = true; rd.shadowMap.type = T.PCFShadowMap; rd.shadowMap.autoUpdate = false;
  // near: a camera pulled in beside a wall must not see through it, and the depth stays sharp from 15 cm out.
  // NEAR: how close it may see when a shoulder is that near, in the paint view only.
  // LENS: how small the lens may make the paint view when a wall stops the eye; below this the edges only stretch.
  const LENS = 0.25, NEAR = 0.05, scene = new T.Scene(), cam = new T.PerspectiveCamera(70, 1, 0.15, 90);
  scene.background = new T.Color(SKY);
  scene.add(new T.HemisphereLight('#ffffff', '#d8d2c8', 2.5));
  const sun = new T.DirectionalLight('#fff4e0', 0.9); sun.castShadow = true; sun.position.set(-7, 20, 9);
  sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.02;
  Object.assign(sun.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12, near: 1, far: 45 });
  scene.add(sun, sun.target);
  const gfx = window.AiPelitGrafiikka ? AiPelitGrafiikka.setup(T, rd, scene, { sky: false, bloom: false, auto: false, ground: 0 }) : null;
  if (gfx) gfx.tier(3);
  const layer = (m, n) => gfx ? gfx.layer(m, n) : m;
  const add = (geo, m, x, y, z, par) => { const o = new T.Mesh(geo, m); o.position.set(x, y, z); (par || scene).add(o); return o; };

  // ---- Solids into few meshes: the plain ones share one, each pattern has its own ----
  const plain = new T.MeshLambertMaterial({ vertexColors: true }), mats = new Map(), C = new T.Color(), V = new T.Vector3();
  function patMat(pat) {
    const key = JSON.stringify(pat);
    if (mats.has(key)) return mats.get(key);
    const [pw, ph] = patPeriod(pat), px = m => clamp(2 ** Math.round(Math.log2(m * 160)), 8, 512), w = px(pw), h = px(ph);
    const g = Object.assign(document.createElement('canvas'), { width: w, height: h }).getContext('2d'), d = g.createImageData(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const c = rgbOf(patColor(pat, (x + 0.5) / w * pw, (1 - (y + 0.5) / h) * ph)), i = (y * w + x) * 4; d.data[i] = c[0]; d.data[i + 1] = c[1]; d.data[i + 2] = c[2]; d.data[i + 3] = 255; }
    g.putImageData(d, 0, 0);
    const t = new T.CanvasTexture(g.canvas); t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8;
    const m = new T.MeshLambertMaterial({ map: t }); mats.set(key, m); return m;
  }
  const unit = { cyl: new T.CylinderGeometry(0.5, 0.5, 1, 28).toNonIndexed(), ball: new T.SphereGeometry(0.5, 28, 18).toNonIndexed(), box: new T.BoxGeometry(1, 1, 1).toNonIndexed() };
  function solidMeshes(list, par) {
    const by = new Map();
    for (const s of list) {
      const key = typeof s.pat === 'string' ? '' : JSON.stringify(s.pat);
      if (!by.has(key)) by.set(key, { pat: s.pat, p: [], n: [], c: [], u: [] });
      const b = by.get(key), g = unit[s.shape], gp = g.attributes.position, gn = g.attributes.normal, co = [1, 0, -1, 0][s.rot], si = [0, 1, 0, -1][s.rot], [pw, ph] = patPeriod(s.pat);
      if (!key) C.set(s.pat);
      for (let i = 0; i < gp.count; i++) {
        const x = s.x + gp.getX(i) * s.w, y = s.y + (gp.getY(i) + 0.5) * s.h, z = s.z + gp.getZ(i) * s.d, nx = gn.getX(i), ny = gn.getY(i), nz = gn.getZ(i);
        V.set(nx / s.w, ny / s.h, nz / s.d).normalize(); b.p.push(x, y, z); b.n.push(V.x, V.y, V.z);
        if (!key) { b.c.push(C.r, C.g, C.b); continue; }
        // The same coordinates as colorAt() in house.js.
        const dx = x - s.ox, dz = z - s.oz, lx = dx * co - dz * si, lz = dx * si + dz * co;
        if (Math.abs(ny) > 0.5) b.u.push(lx / pw, lz / ph); else b.u.push(((Math.abs(nx) > 0.5) !== !!(s.rot & 1) ? lz : lx) / pw, (y - s.oy) / ph);
      }
    }
    for (const b of by.values()) {
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(b.p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(b.n, 3));
      if (b.c.length) g.setAttribute('color', new T.Float32BufferAttribute(b.c, 3)); else g.setAttribute('uv', new T.Float32BufferAttribute(b.u, 2));
      const m = add(g, b.c.length ? plain : patMat(b.pat), 0, 0, 0, par); m.castShadow = m.receiveShadow = true;
    }
  }

  // ---- The players: a white body of body.js's points, a thing of the house, or a dressed seeker ----
  const things = {}, PINK = '#ff3d8b';
  function thing(kind) {
    if (!things[kind]) { const l = []; addProp(l, kind, 0, 0, 0); things[kind] = new T.Group(); solidMeshes(l, things[kind]); }
    return things[kind].clone();
  }
  const toy = c => new T.MeshLambertMaterial({ color: c });
  const gunMats = [toy(PINK), toy('#ffffff'), toy('#3a3550')];
  function blaster(par, x, y, z) {
    const g = new T.Group(); g.position.set(x, y, z); par.add(g);
    add(new T.CapsuleGeometry(0.06, 0.26, 4, 12).rotateX(Math.PI / 2), gunMats[0], 0, 0, 0.1, g); add(new T.CylinderGeometry(0.035, 0.05, 0.2, 14).rotateX(Math.PI / 2), gunMats[1], 0, 0, 0.36, g);
    add(new T.BoxGeometry(0.06, 0.17, 0.08), gunMats[2], 0, -0.12, -0.02, g); add(new T.SphereGeometry(0.085, 16, 12), gunMats[1], 0, 0.12, 0.04, g);
    return g;
  }
  function bodyMesh() {
    const g = new T.BufferGeometry(), at = n => { const a = new T.BufferAttribute(new Float32Array(POINTS * 3), n); a.setUsage(T.DynamicDrawUsage); return a; };
    g.setAttribute('position', at(3)); g.setAttribute('normal', at(3)); g.setAttribute('color', at(3)); g.setIndex(TRIS);
    const m = new T.Mesh(g, plain); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; return m;
  }
  const lookOf = k => k.role === 'etsii' ? 'e' + (k.fit || '') : k.prop ? 'p' + k.prop : 'b';
  function model(k) {
    const g = new T.Group(), u = { g, look: lookOf(k), ph: 0, x: k.dx, z: k.dz, pv: -1, pose: -1, kick: 0 };
    if (k.role === 'etsii') {
      const f = window.AiPelitAsut3d && AiPelitAsut3d.figure(T, k.fit && AiPelitOutfits.get(k.fit) || AiPelitOutfits.get('haalari'));
      if (f) { g.add(f); u.j = f.userData.joints; u.gun = blaster(u.j.body, -0.3, 1.25, 0.42); } else add(new T.CapsuleGeometry(0.3, 1.1, 4, 12), gunMats[0], 0, 0.85, 0, g);
      g.traverse(m => { if (m.isMesh) m.castShadow = true; });
    } else if (k.prop) g.add(thing(k.prop));
    else { u.body = bodyMesh(); g.add(u.body); }
    scene.add(g);
    return u;
  }
  const drop = u => { scene.remove(u.g); if (u.body) u.body.geometry.dispose(); };
  const walkPose = { walk: 1, hip: [0, 0, 0], head: [0, 0, 0] };
  const inks = new Map(), ink = hex => { let c = inks.get(hex); if (!c) { C.set(hex); inks.set(hex, c = [C.r, C.g, C.b]); } return c; };
  function dress(u, k, dt) {
    const sp = dt > 0 ? Math.hypot(k.dx - u.x, k.dz - u.z) / dt : 0, on = Math.min(1, sp / 2);
    if (sp > 0.02 || k.dy !== u.y || k.dyaw !== u.yaw) shade = true;
    u.x = k.dx; u.z = k.dz; u.y = k.dy; u.yaw = k.dyaw;
    u.g.position.set(k.dx, k.dy, k.dz); u.g.rotation.y = k.dyaw + (u.j ? Math.PI : 0);
    u.ph += Math.min(sp, 6) * dt * (u.j ? 2.6 : 4.2);   // short legs step faster
    const s = Math.sin(u.ph) * on, c = Math.cos(u.ph) * on;
    if (u.j) {
      const J = u.j; u.kick = Math.max(0, u.kick - dt * 8);
      J.legL.rotation.x = s * 0.8; J.legR.rotation.x = -s * 0.8; J.kneeL.rotation.x = Math.max(0, c) * 0.9; J.kneeR.rotation.x = Math.max(0, -c) * 0.9;
      J.armR.rotation.x = -0.75 - k.dpitch; J.elbR.rotation.x = -0.75; J.armL.rotation.x = -1.05 - k.dpitch; J.elbL.rotation.x = -0.45; J.armL.rotation.z = -0.45; J.head.rotation.x = -k.dpitch * 0.6;
      if (u.gun) { u.gun.rotation.x = -k.dpitch - u.kick * 0.15; u.gun.position.z = 0.42 - u.kick * 0.08; }
      u.g.position.y += k.freeze > 0 ? Math.abs(Math.sin(k.freeze * 5)) * 0.12 : 0;
    }
    if (!u.body) return;
    const a = u.body.geometry.attributes, walking = !k.pose && on > 0.05;
    if (walking || u.pose !== k.pose) {
      if (walking) { Object.assign(walkPose, both([0, 0.1], [0.3, 0], [0, 0.03], 0)); walkPose.legL[0] = s * 0.7; walkPose.legR[0] = -s * 0.7; walkPose.kneeL = [-Math.max(0, -c) * 0.9, 0, 0]; walkPose.kneeR = [-Math.max(0, c) * 0.9, 0, 0]; walkPose.armL[0] = -s * 0.6; walkPose.armR[0] = s * 0.6; setPose(walkPose, a.position.array, a.normal.array); }
      else { a.position.array.set(POSES[k.pose].pos); a.normal.array.set(POSES[k.pose].nor); }
      a.position.needsUpdate = a.normal.needsUpdate = true; u.pose = walking ? -1 : k.pose; shade = true;
    }
    if (u.pv !== k.pv || u.pal !== k.pal) {
      const o = a.color.array, pal = k.pal.map(ink);
      for (let i = 0; i < POINTS; i++) { const q = pal[k.col[i]] || pal[0]; o[i * 3] = q[0]; o[i * 3 + 1] = q[1]; o[i * 3 + 2] = q[2]; }
      a.color.needsUpdate = true; u.pv = k.pv; u.pal = k.pal;
    }
  }

  // ---- Paint in the air and on the walls ----
  const N_SPLAT = 60, N_DROP = 90, blobShape = new T.Shape();
  for (let i = 0; i <= 40; i++) { const a = i / 40 * TAU, r = 0.13 * (1 + 0.28 * Math.sin(a * 5) + 0.12 * Math.sin(a * 9 + 1)); blobShape[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
  const splats = layer(new T.InstancedMesh(new T.ShapeGeometry(blobShape), new T.MeshLambertMaterial({ color: PINK, side: T.DoubleSide }), N_SPLAT), 1), drops = new T.InstancedMesh(new T.SphereGeometry(1, 8, 6), new T.MeshLambertMaterial({ color: PINK }), N_DROP);
  splats.frustumCulled = drops.frustumCulled = false; splats.count = drops.count = 0; scene.add(splats, drops);
  let splatN = 0, flying = [];
  const M = new T.Matrix4(), Q = new T.Quaternion(), Sc = new T.Vector3(), P = new T.Vector3(), Z1 = new T.Vector3(0, 0, 1), Nn = new T.Vector3();
  // A ball from the blaster to where it met something; there a splat stays on a thing, or a hider bursts out in paint.
  G3D.tracer = (o, p, ax, hit) => flying.push({ o, p, t: 0, len: Math.max(0.04, Math.hypot(p[0] - o[0], p[1] - o[1], p[2] - o[2]) / 38), ax, hit });
  function land(f) {
    const d = f.p.map((v, i) => v - f.o[i]);
    if (!f.hit) {
      Nn.set(0, 0, 0).setComponent(f.ax, -Math.sign(d[f.ax]) || 1); Q.setFromUnitVectors(Z1, Nn);
      M.compose(P.set(...f.p).addScaledVector(Nn, 0.006), Q, Sc.setScalar(0.8 + Math.random() * 0.5)); splats.setMatrixAt(splatN++ % N_SPLAT, M); splats.count = Math.min(N_SPLAT, splatN); splats.instanceMatrix.needsUpdate = true;
    }
    for (let i = 0; i < (f.hit ? 30 : 7); i++) { const v = f.hit ? 3.2 : 1.6; flying.push({ drop: 1, x: f.p[0] - d[0] * 0.02, y: f.p[1], z: f.p[2] - d[2] * 0.02, vx: (Math.random() - 0.5) * v, vy: Math.random() * v, vz: (Math.random() - 0.5) * v, t: 0, len: 0.7 }); }
  }
  function fly(dt) {
    let n = 0;
    for (const f of flying.slice()) {
      f.t += dt;
      let s = 0.05;
      if (f.drop) { f.vy -= 9 * dt; P.set(f.x += f.vx * dt, Math.max(0.02, f.y += f.vy * dt), f.z += f.vz * dt); s = 0.045 * (1 - f.t / f.len); }
      else { const q = Math.min(1, f.t / f.len); P.set(...f.o.map((v, i) => v + (f.p[i] - v) * q)); if (q === 1) land(f); }
      if (f.t < f.len && n < N_DROP) drops.setMatrixAt(n++, M.compose(P, Q.identity(), Sc.setScalar(s)));
    }
    flying = flying.filter(f => f.t < f.len); drops.count = n; drops.instanceMatrix.needsUpdate = true;
  }

  // My own blaster, at the edge of a seeker's view.
  const hand = new T.Group(), mine = blaster(hand, 0.2, -0.2, -0.42); mine.rotation.y = Math.PI + 0.12; mine.scale.setScalar(0.8); cam.add(hand); scene.add(cam);
  let kick = 0;
  G3D.puff = id => { const u = people.get(id); if (u) u.kick = 1; if (id === null) kick = 1; };

  let built = null, house = null, people = new Map(), prev = 0, shade = true, back = 2.8, tT = 0, tN = 0, warm = false, tuned = false, lift = 0, nearest = 1;
  function build(w) {
    built = w; splatN = splats.count = 0; flying = [];
    for (const u of people.values()) drop(u);
    people = new Map();
    if (house) { scene.remove(house); house.traverse(m => { if (m.isMesh) m.geometry.dispose(); }); }
    house = new T.Group(); solidMeshes(w.solids, house); scene.add(house); shade = true;
  }
  // A slow phone: first fewer pixels, then no shadows.
  function tune(dt) {
    if (tuned || dt <= 0) return;
    tT += dt; tN++;
    if (tT < 2.5) return;
    const fps = tN / tT; tT = tN = 0;
    if (!warm) { warm = true; return; }
    if (fps > 45) return;
    warm = false;
    if (pr > 1.25) { pr = pr > 1.5 ? 1.5 : 1.25; rd.setPixelRatio(pr); G3D.resize(); return; }
    if (sun.castShadow) { sun.castShadow = false; scene.traverse(o => { if (o.material) o.material.needsUpdate = true; }); return; }
    pr = 1; tuned = true; rd.setPixelRatio(pr); G3D.resize();
  }
  G3D.resize = () => { const w = el.clientWidth || innerWidth, h = el.clientHeight || innerHeight; rd.setSize(w, h, false); cam.aspect = w / h; cam.fov = w > h ? 52 : 72; cam.updateProjectionMatrix(); };
  G3D.eye = () => cam.position.toArray();
  // The ray under a finger: { o, d }. It starts where the picture does: a wall the eye stands in (a hider's back against it) is not drawn, so it stops no finger either.
  G3D.ray = (x, y) => {
    cam.updateMatrixWorld(); V.set(x / el.clientWidth * 2 - 1, 1 - y / el.clientHeight * 2, 0.5).unproject(cam).sub(P.setFromMatrixPosition(cam.matrixWorld)).normalize();
    const e = P.toArray(), d = V.toArray(), inside = o => !!built && built.solids.some(s => s.shape === 'box' && Math.abs(o[0] - s.x) <= s.w / 2 && Math.abs(o[2] - s.z) <= s.d / 2 && o[1] >= s.y && o[1] <= s.top);
    let t = cam.near / Math.max(0.1, V.dot(cam.getWorldDirection(new T.Vector3())));
    if (inside(e)) while (t < 0.5 && inside(at(e, d, t))) t += 0.01;
    return { o: at(e, d, t), d };
  };
  G3D.project = (x, y, z) => { V.set(x, y, z).applyMatrix4(cam.matrixWorldInverse); if (V.z > -cam.near) return null; V.applyMatrix4(cam.projectionMatrix); return Math.abs(V.x) > 1 ? null : [(V.x + 1) / 2 * el.clientWidth, (1 - V.y) / 2 * el.clientHeight]; };
  G3D.resize();
  const REACH = 1.3, GHOST = 0.3;
  // While everyone hides, somebody at the camera, in front of the hider or close by is see-through, and the hider is painted over them:
  // players walk through each other, and a seeker is twice as big with arms that reach far (#1040).
  function inWay(k, p) {
    const x = p.dx - cam.position.x, z = p.dz - cam.position.z, kx = k.dx - cam.position.x, kz = k.dz - cam.position.z, l = Math.hypot(kx, kz) || 1, on = (x * kx + z * kz) / l;
    return on > -REACH && on < l + REACH && Math.abs(x * kz - z * kx) / l < REACH;
  }
  // A player's own materials, or copies of them: 'top' is drawn after every see-through one, a number is how solid a see-through one is.
  function wear(u, how) {
    if (u.how === how) return;
    const kind = how === 1 ? 'own' : how === 'top' ? 'top' : 'ghost'; u.how = how;
    u.g.traverse(m => {
      if (!m.isMesh) return;
      const w = m.userData.wear || (m.userData.wear = { own: m.material });
      if (!w[kind]) { w[kind] = w.own.clone(); w[kind].transparent = true; w[kind].depthWrite = kind === 'top'; }
      if (kind === 'ghost') w.ghost.opacity = how;
      m.material = w[kind]; m.renderOrder = kind === 'top' ? 1 : 0;
    });
  }
  // How far the eye lies from the middle of the body in direction b: `want`, or as far as a wall lets it.
  const roomAlong = (solids, piv, b, want) => { const r = rayHouse(solids, piv, b, want + 0.3); return r ? Math.max(0.35, r.t - 0.25) : want; };
  // How much higher than the thumb asks the paint view's eye must be for the whole body to fit the widest picture. With a wall
  // right behind the eye there is no room beside a body that lies or sits towards it, but there is above it.
  const liftFor = (w, k, view, piv, want) => {
    const c = Math.cos(k.yaw), n = Math.sin(k.yaw), pos = POSES[k.pose].pos, tan = Math.tan(cam.fov * Math.PI / 360) / LENS, high = tan * (LAND ? 0.92 : 0.75), low = tan * (LAND ? 0.92 : 0.5), wide = tan * cam.aspect * (LAND ? 0.7 : 0.92);   // the picture is moved off the tools, so one side of it is shorter, and upright the feet stay above them
    const u = [Math.cos(view.yaw), 0, -Math.sin(view.yaw)];
    for (let up = 0; ; up += 0.1) {
      const f = aimOf(view.yaw, view.pitch - up), v = [f[1] * u[2], f[2] * u[0] - f[0] * u[2], -f[1] * u[0]], far = roomAlong(w.solids, piv, f.map(v => -v), want), top = Math.sign(v[1]);
      let ok = true; nearest = 1;
      for (let i = 0; i < POINTS * 3 && ok; i += 21) {
        const x = pos[i] * c + pos[i + 2] * n + k.dx - piv[0], y = pos[i + 1] + k.dy - piv[1], z = pos[i + 2] * c - pos[i] * n + k.dz - piv[2], t = far + x * f[0] + y * f[1] + z * f[2], h = (x * v[0] + y * v[1] + z * v[2]) * top;
        nearest = Math.min(nearest, t);
        ok = t > NEAR + 0.02 && Math.abs(x * u[0] + z * u[2]) < t * wide && h < t * high && h > -t * low;
      }
      if (ok || view.pitch - up < -1.45) return up;
    }
  };
  // view: { k: who looks, yaw, pitch, near: the paint view, zoom: how close in it, fly: where a watching hider's eye is }, or null for the menu's turning map.
  G3D.draw = (w, view, clock) => {
    if (built !== w) build(w);
    const dt = Math.min(0.1, Math.max(0, clock - prev)); prev = clock;
    if (view) tune(dt);
    const k = view && view.k, first = k && k.role === 'etsii', eye = k && !first ? view.fly : null;
    if (first) { cam.position.set(k.dx, k.dy + EYE, k.dz); const f = aimOf(view.yaw, view.pitch); cam.lookAt(k.dx + f[0], k.dy + EYE + f[1], k.dz + f[2]); }
    else if (eye) { const f = aimOf(view.yaw, view.pitch); cam.position.set(eye.x, eye.y, eye.z); cam.lookAt(eye.x + f[0], eye.y + f[1], eye.z + f[2]); }
    else if (k) {
      const h = sizeOf(k).h, piv = [k.dx, k.dy + (view.near ? h * 0.5 : Math.max(0.5, h * 0.75)), k.dz], want = view.near ? clamp(h * 1.35, 1.6 * SMALL, (LAND ? 2 : 2.3) * SMALL) : 2.1;
      const to = view.near ? liftFor(w, k, view, piv, want) : 0; lift = view.near ? lift + clamp(to - lift, -dt * 5, dt * 5) : 0;
      // The picture starts just before the body, so the wall the eye stands in or behind is never drawn over it.
      const near = view.near ? clamp(nearest - 0.02, NEAR, 0.15) : 0.15; if (near !== cam.near) { cam.near = near; cam.updateProjectionMatrix(); }
      // Zooming out moves the eye back as far as the walls let it; what is left of it widens the lens, so it works in a tight corner too.
      const out = view.near ? Math.min(1, view.zoom.s) : 1, b = aimOf(view.yaw, view.pitch - lift).map(v => -v), room = roomAlong(w.solids, piv, b, want / out);
      const base = Math.min(want, room), far = Math.min(base / out, room);
      back = far < back ? far : Math.min(far, back + dt * 5);
      const e = at(piv, b, back); e[1] = Math.max(view.near ? 0.12 : 0.2, e[1]);
      cam.position.set(...e); cam.lookAt(...piv);
      // The tools cover one side, so the picture is moved off it; a pinch cuts a smaller piece of the same picture (G3D.ray follows).
      if (view.near) {
        const vw = el.clientWidth, vh = el.clientHeight, z = view.zoom, s = out < 1 ? clamp(out * back / base, LENS, 1) : z.s, side = Math.max(1, 1 / s);
        cam.setViewOffset(vw * s, vh * s, vw * (((LAND ? 0.12 : 0) * side + z.x) * s - 0.5), vh * (((LAND ? 0 : 0.085) * side + z.y) * s - 0.5), vw, vh);
      }
    } else { const a = 0.5 + Math.sin(clock * 0.1) * 0.7; cam.position.set(Math.sin(a) * 14, 14, Math.cos(a) * 14 + 1); cam.lookAt(0, -1.5, 0); }
    if (!(k && !first && !eye && view.near) && cam.view && cam.view.enabled) cam.clearViewOffset();
    let ghosts = false;
    for (const p of w.ks) {
      let u = people.get(p.id);
      if (u && u.look !== lookOf(p)) { drop(u); people.delete(p.id); u = null; }
      if (!u) { people.set(p.id, u = model(p)); shade = true; }
      dress(u, p, dt);
      const behind = k && !first && !eye && p !== k;   // the camera is behind a hider, and this is somebody else
      u.g.visible = p === k ? !first : !behind || w.phase === 'hide' || Math.hypot(p.dx - cam.position.x, p.dz - cam.position.z) >= 0.8;
      if (p === k) continue;
      const to = behind && w.phase === 'hide' && inWay(k, p) ? GHOST : 1;
      u.solid = u.solid === undefined ? to : to < u.solid ? Math.max(to, u.solid - dt * 4) : Math.min(to, u.solid + dt * 4);
      wear(u, u.solid); if (u.solid < 1) ghosts = true;
    }
    if (k) wear(people.get(k.id), ghosts ? 'top' : 1);
    hand.visible = !!first; kick = Math.max(0, kick - dt * 7); mine.position.z = -0.42 + kick * 0.07; mine.rotation.x = -kick * 0.12;
    fly(dt);
    if (shade && sun.castShadow) { rd.shadowMap.needsUpdate = true; shade = false; }
    rd.render(scene, cam);
  };
}).catch(e => { console.error(e); G3D.failed = true; });
