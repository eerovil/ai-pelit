'use strict';
// Myrskysaari v1: the island drawn in 3D on the WebGL canvas #g under the 2D canvas #c. It only
// reads the world each frame. A phone that cannot draw WebGL gets G3D.failed and a Finnish note.
window.G3D = { failed: false, eye: null, draw() {}, resize() {}, project() { return null; } };
window.THREE_LIB.then(T => {
  const el = document.getElementById('g');
  let rd;
  try { rd = new T.WebGLRenderer({ canvas: el, antialias: true, reversedDepthBuffer: true }); } catch (e) { G3D.failed = true; return; }
  let pr = Math.min(devicePixelRatio || 1, 1.5);
  rd.setPixelRatio(pr); rd.shadowMap.enabled = true; rd.shadowMap.type = T.PCFShadowMap;
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(70, 1, 0.3, 160);
  scene.background = new T.Color('#a9defa'); scene.fog = new T.Fog('#a9defa', 45, 130);
  scene.add(new T.HemisphereLight('#ffffff', '#7fa86a', 1.9));
  const sun = new T.DirectionalLight('#fff2d8', 2.1); sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -0.0008;
  Object.assign(sun.shadow.camera, { left: -20, right: 20, top: 20, bottom: -20, near: 1, far: 70 });
  scene.add(sun, sun.target);
  const gfx = window.AiPelitGrafiikka ? AiPelitGrafiikka.setup(T, rd, scene, { zenith: '#4c9be0', clouds: 1 }) : null;
  const layer = (m, n) => gfx ? gfx.layer(m, n) : m;

  // ---- The island ----
  const mat = (color, o) => new T.MeshLambertMaterial(Object.assign({ color }, o));
  const add = (geo, m, x, y, z, par) => { const o = new T.Mesh(geo, m); o.position.set(x, y, z); (par || scene).add(o); return o; };
  const sea = add(new T.CircleGeometry(150, 40), mat('#2f9bd6'), 0, -0.9, 0); sea.rotation.x = -Math.PI / 2;
  const grass = add(new T.CircleGeometry(29.5, 48), mat('#7ccb5e'), 0, 0, 0); grass.rotation.x = -Math.PI / 2; grass.receiveShadow = true;
  const sand = add(new T.RingGeometry(29.5, 33, 48), mat('#f3dc9a'), 0, 0, 0); sand.rotation.x = -Math.PI / 2; sand.receiveShadow = true;
  add(new T.CylinderGeometry(33, 38, 1.4, 48, 1, true), mat('#e6c983'), 0, -0.7, 0);
  function tex(paint) {
    const v = document.createElement('canvas'); v.width = v.height = 64; paint(v.getContext('2d'));
    const t = new T.CanvasTexture(v); t.colorSpace = T.SRGBColorSpace; return t;
  }
  const ribs = tex(g => { g.fillStyle = '#fff'; g.fillRect(0, 0, 64, 64); g.fillStyle = '#c4c4d0'; for (let i = 0; i < 64; i += 8) g.fillRect(i, 3, 3, 58); });
  const planks = tex(g => { g.fillStyle = '#fff'; g.fillRect(0, 0, 64, 64); g.strokeStyle = '#a89070'; g.lineWidth = 6; g.strokeRect(3, 3, 58, 58); g.beginPath(); g.moveTo(5, 5); g.lineTo(59, 59); g.stroke(); });
  const bricks = tex(g => { g.fillStyle = '#fff'; g.fillRect(0, 0, 64, 64); g.fillStyle = '#d8c8c0'; for (let y = 0; y < 64; y += 16) { g.fillRect(0, y, 64, 2); for (let x = y % 32 ? 0 : 16; x < 64; x += 32) g.fillRect(x, y, 2, 16); } });
  const box = new T.BoxGeometry(1, 1, 1), M = new T.Matrix4(), Q = new T.Quaternion(), V = new T.Vector3(), Sc = new T.Vector3(), C = new T.Color();
  function many(list, geo, m, at, colors) {
    const im = new T.InstancedMesh(geo, m, list.length);
    list.forEach((b, i) => { const [x, y, z, sx, sy, sz] = at(b, i); im.setMatrixAt(i, M.compose(V.set(x, y, z), Q, Sc.set(sx, sy, sz))); if (colors) im.setColorAt(i, C.set(colors[i % colors.length])); });
    im.castShadow = im.receiveShadow = true; im.frustumCulled = false; scene.add(im);
  }
  const of = kind => MAP.filter(b => b.kind === kind), whole = b => [b.x, b.h / 2, b.z, b.w, b.h, b.d];
  many(of('container'), box, mat('#ffffff', { map: ribs }), whole, ['#ff7a59', '#3fa7ff']);
  many(of('crate'), box, mat('#ffffff', { map: planks }), whole, ['#ffc55c', '#f2a65a']);
  many(of('wall'), box, mat('#ffffff', { map: bricks }), whole, ['#f6e3cf', '#f1d6bd']);
  many(of('low'), box, mat('#ffffff', { map: bricks }), whole, ['#c9b8e8', '#ffd1dc']);
  many(of('rock'), new T.DodecahedronGeometry(0.62), mat('#9aa3b5', { flatShading: true }), b => [b.x, b.h * 0.42, b.z, b.w, b.h, b.d]);
  many(of('tree'), new T.CylinderGeometry(0.22, 0.32, 1, 8), mat('#a0693d'), b => [b.x, 1.5, b.z, 1, 3, 1]);
  many(of('tree'), new T.IcosahedronGeometry(1, 1), mat('#ffffff', { flatShading: true }), (b, i) => [b.x, 4.1, b.z, 1.7 + i % 3 * 0.2, 1.5, 1.7 + i % 3 * 0.2], ['#3faa4e', '#58bd4a', '#2f9a58']);

  // ---- The storm: a purple wall, and a white ring where it stops next ----
  const wallTex = tex(g => {
    // Soft streaks, clear towards the top so the sky stays in view.
    for (let x = 0; x < 64; x++) { g.fillStyle = `rgba(${140 + Math.round(40 * Math.sin(x / 64 * TAU * 2))},80,235,${0.62 + 0.25 * Math.sin(x / 64 * TAU) + 0.1 * Math.sin(x / 64 * TAU * 3)})`; g.fillRect(x, 0, 1, 64); }
    const q = g.createLinearGradient(0, 0, 0, 64); q.addColorStop(0, 'rgba(0,0,0,0)'); q.addColorStop(1, '#000');
    g.globalCompositeOperation = 'destination-in'; g.fillStyle = q; g.fillRect(0, 0, 64, 64);
  });
  wallTex.wrapS = T.RepeatWrapping; wallTex.repeat.set(12, 1);
  const storm = add(new T.CylinderGeometry(1, 1, 18, 56, 1, true), new T.MeshBasicMaterial({ map: wallTex, transparent: true, opacity: 0.75, side: T.DoubleSide, depthWrite: false, fog: false }), 0, 8, 0);
  storm.renderOrder = 5;
  const ring = layer(add(new T.RingGeometry(0.98, 1, 64), new T.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.8, depthWrite: false }), 0, 0.02, 0), 1);
  ring.rotation.x = -Math.PI / 2;

  // ---- Balls in the air and the paint they leave ----
  const N_BALL = 64, N_SPLAT = 90, dot = new T.SphereGeometry(1, 8, 6);
  const mk = n => { const im = new T.InstancedMesh(dot, new T.MeshBasicMaterial({ color: '#ffffff' }), n); im.frustumCulled = false; for (let i = 0; i < n; i++) { im.setMatrixAt(i, M.makeScale(0, 0, 0)); im.setColorAt(i, C.set('#fff')); } scene.add(im); return im; };
  const balls = mk(N_BALL), splats = mk(N_SPLAT);
  let splatN = 0;
  function put(im, i, x, y, z, s, col) { im.setMatrixAt(i, M.compose(V.set(x, y, z), Q, Sc.setScalar(s))); if (col) im.setColorAt(i, C.set(col)); im.instanceMatrix.needsUpdate = true; im.instanceColor.needsUpdate = true; }

  // ---- The players ----
  function model(k) {
    const g = new T.Group(), o = window.AiPelitOutfits && k.o ? AiPelitOutfits.get(k.o) : null;
    let j = null;
    if (window.AiPelitAsut3d) { const f = AiPelitAsut3d.figure(T, o || AiPelitOutfits.get('haalari')); j = f.userData.joints; g.add(f); }
    else add(new T.CapsuleGeometry(0.35, 1.1, 4, 10), mat(COLORS[k.col]), 0, 0.9, 0, g);
    const gun = new T.Group(); gun.position.set(-0.34, 1.3, 0.42); gun.scale.setScalar(1.25); g.add(gun);
    const paint = mat(COLORS[k.col % COLORS.length]), white = mat('#ffffff');
    add(box, paint, 0, 0, 0.12, gun).scale.set(0.12, 0.16, 0.5);
    add(box, white, 0, -0.14, 0, gun).scale.set(0.08, 0.16, 0.1);
    add(new T.SphereGeometry(0.12, 10, 8), paint, 0, 0.15, 0, gun);
    const nose = add(new T.CylinderGeometry(0.07, 0.05, 0.12, 10), white, 0, 0.02, 0.42, gun); nose.rotation.x = Math.PI / 2;
    const beam = add(new T.CylinderGeometry(0.9, 0.9, 30, 20, 1, true), new T.MeshBasicMaterial({ color: COLORS[k.col % COLORS.length], transparent: true, opacity: 0, side: T.DoubleSide, depthWrite: false }), k.dx, 15, k.dz);
    beam.visible = false;
    g.traverse(m => { if (m.isMesh) m.castShadow = true; });
    scene.add(g);
    return { g, j, gun, beam, o: k.o, outAt: -1, ph: 0 };
  }
  function drop(u) { scene.remove(u.g, u.beam); u.beam.geometry.dispose(); u.beam.material.dispose(); }
  function pose(u, k, w, clock, dt, hide) {
    const sp = Math.hypot(k.vx, k.vz);
    let y = k.dy, spin = 0;
    // Before the start everyone comes down from the sky.
    if (w.ph === 'count' && w.rt < -0.6) y += (-0.6 - w.rt) ** 2 * 3;
    if (k.out) {
      if (u.outAt < 0) u.outAt = clock;
      const t = clock - u.outAt;
      y += t * t * 5; spin = t * 7;
      u.beam.visible = t < 1.6; u.beam.position.set(k.dx, 15, k.dz); u.beam.material.opacity = 0.55 * Math.max(0, 1 - t / 1.6);
      u.g.visible = t < 1.6;
    } else { u.outAt = -1; u.beam.visible = false; u.g.visible = !hide; }
    u.g.position.set(k.dx, y, k.dz); u.g.rotation.y = k.dyaw + Math.PI + spin;
    u.gun.rotation.x = -k.dpitch;
    if (!u.j) return;
    // Running back, the legs swing the other way.
    const f = fwd(k.dyaw, 0), along = k.vx * f[0] + k.vz * f[2] < -0.5 ? -1 : 1;
    u.ph += sp * dt * 2.3 * along;
    const J = u.j, a = Math.min(1, sp / RUN), s = Math.sin(u.ph) * 0.8 * a, air = !k.out && k.dy > 0.05 && Math.abs(k.vy) > 1;
    J.legL.rotation.x = air ? -0.7 : s; J.legR.rotation.x = air ? 0.3 : -s;
    J.kneeL.rotation.x = air ? 0.9 : Math.max(0, Math.cos(u.ph)) * a * 0.9; J.kneeR.rotation.x = air ? 0.7 : Math.max(0, -Math.cos(u.ph)) * a * 0.9;
    J.armR.rotation.x = -0.75 - k.dpitch; J.elbR.rotation.x = -0.75; J.armL.rotation.x = -1.05 - k.dpitch; J.elbL.rotation.x = -0.45; J.armL.rotation.z = -0.45;
    if (k.out) J.armL.rotation.x = J.armR.rotation.x = -2.8;
  }

  let built = null, back = 4.6, people = new Map(), prev = 0;
  function build(w) {
    built = w;
    for (const u of people.values()) drop(u);
    people = new Map();
    for (let i = 0; i < N_SPLAT; i++) put(splats, i, 0, 0, 0, 0);
  }
  // A slow phone: the graphics library steps itself down first; then fewer pixels, then no shadows.
  let tT = 0, tN = 0, tuned = 0, warm = false;
  function tune(dt) {
    if (tuned >= 2 || dt <= 0) return;
    if (gfx && gfx.tier() < 3) { tT = tN = 0; warm = false; return; }
    tT += dt; tN++;
    if (tT < 2.5) return;
    const fps = tN / tT; tT = tN = 0;
    if (!warm) { warm = true; return; }
    if (fps > 45) return;
    if (!tuned && pr > 1) { pr = 1; rd.setPixelRatio(pr); G3D.resize(); tuned = 1; return; }
    sun.castShadow = false; rd.shadowMap.enabled = false; tuned = 2;
    scene.traverse(o => { if (o.material) o.material.needsUpdate = true; });
  }
  G3D.resize = () => {
    const w = el.clientWidth || innerWidth, h = el.clientHeight || innerHeight;
    rd.setSize(w, h, false); cam.aspect = w / h; cam.fov = w > h ? 56 : 74; cam.updateProjectionMatrix();
  };
  G3D.project = (x, y, z) => { V.set(x, y, z).project(cam); return V.z > 1 || V.z < -1 || Math.abs(V.x) > 1 ? null : [(V.x + 1) / 2 * el.clientWidth, (1 - V.y) / 2 * el.clientHeight]; };
  G3D.resize();
  G3D.draw = (w, k, clock) => {
    if (built !== w) build(w);
    const dt = Math.min(0.1, clock - prev); prev = clock;
    if (k) tune(dt);
    let near = false;
    if (k) {
      const v = camOf(k, k.dyaw, k.dpitch), far = Math.hypot(v.eye[0] - v.piv[0], v.eye[1] - v.piv[1], v.eye[2] - v.piv[2]);
      // In at once when something is behind, back out gently; the sight's line stays the same.
      back = far < back ? far : Math.min(far, back + dt * 5);
      v.eye = v.piv.map((p, i) => p - v.f[i] * back);
      cam.position.set(...v.eye); cam.lookAt(v.eye[0] + v.f[0], v.eye[1] + v.f[1], v.eye[2] + v.f[2]);
      near = Math.hypot(v.eye[0] - k.dx, v.eye[2] - k.dz) < 0.9;
      G3D.eye = v.eye;
    } else { const a = clock * 0.08; cam.position.set(Math.sin(a) * 40, 17, Math.cos(a) * 40); cam.lookAt(0, 0, 0); G3D.eye = null; }
    cam.updateMatrixWorld();
    const fx = k ? k.dx : 0, fz = k ? k.dz : 0;
    sun.position.set(fx - 14, 28, fz + 12); sun.target.position.set(fx, 0, fz);
    for (const p of w.ps) {
      let u = people.get(p.id);
      if (u && u.o !== p.o) { drop(u); u = null; }
      if (!u) people.set(p.id, u = model(p));
      pose(u, p, w, clock, dt, p === k && near);
    }
    const st = stormAt(w, w.rt);
    storm.visible = st.r > 0.05; storm.position.x = st.x; storm.position.z = st.z; storm.scale.set(Math.max(0.05, st.r), 1, Math.max(0.05, st.r));
    wallTex.offset.x = clock * 0.05;
    ring.visible = !!k && st.next.r > 0; ring.position.x = st.next.x; ring.position.z = st.next.z; ring.scale.setScalar(Math.max(0.01, st.next.r));
    for (let i = 0; i < N_BALL; i++) { const b = w.balls[i]; if (b) put(balls, i, b.x, b.y, b.z, 0.14, b.col); else put(balls, i, 0, 0, 0, 0); }
    for (const f of w.fx) if (!f.who) put(splats, splatN++ % N_SPLAT, f.x, f.y, f.z, 0.13 + Math.random() * 0.08, f.col);
    w.fx.length = 0;
    rd.render(scene, cam);
  };
}).catch(() => { G3D.failed = true; });
