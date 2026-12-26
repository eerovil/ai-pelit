'use strict';
// Myrskysaari v6: the island drawn in 3D on the WebGL canvas #g under the 2D canvas #c. It only
// reads the world each frame. A phone that cannot draw WebGL gets G3D.failed and a Finnish note.
window.G3D = { failed: false, eye: null, draw() {}, resize() {}, project() { return null; } };
window.THREE_LIB.then(T => {
  const el = document.getElementById('g');
  let rd;
  try { rd = new T.WebGLRenderer({ canvas: el, antialias: true, reversedDepthBuffer: true }); } catch (e) { G3D.failed = true; return; }
  let pr = Math.min(devicePixelRatio || 1, 2);
  rd.setPixelRatio(pr); rd.shadowMap.enabled = true; rd.shadowMap.type = T.PCFShadowMap;
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(70, 1, 0.3, 220);
  scene.background = new T.Color('#a9defa'); scene.fog = new T.Fog('#a9defa', 60, 185);
  scene.add(new T.HemisphereLight('#ffffff', '#7fa86a', 1.9));
  const sun = new T.DirectionalLight('#fff2d8', 2.1); sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -0.0008;
  Object.assign(sun.shadow.camera, { left: -20, right: 20, top: 20, bottom: -20, near: 1, far: 70 });
  scene.add(sun, sun.target);
  const gfx = window.AiPelitGrafiikka ? AiPelitGrafiikka.setup(T, rd, scene, { zenith: '#4c9be0', clouds: 1 }) : null;
  const layer = (m, n) => gfx ? gfx.layer(m, n) : m;

  // ---- The island (island.js) ----
  const mat = (color, o) => new T.MeshLambertMaterial(Object.assign({ color }, o));
  const add = (geo, m, x, y, z, par) => { const o = new T.Mesh(geo, m); o.position.set(x, y, z); (par || scene).add(o); return o; };
  const M = new T.Matrix4(), Q = new T.Quaternion(), Q0 = new T.Quaternion(), V = new T.Vector3(), Sc = new T.Vector3(), C = new T.Color(), Z1 = new T.Vector3(0, 0, 1);
  const paintOf = col => COLORS[col % COLORS.length];

  // ---- The storm: a purple wall, and a white ring where it stops next ----
  const wallTex = (g => {
    // Soft streaks, clear towards the top so the sky stays in view.
    for (let x = 0; x < 64; x++) { g.fillStyle = `rgba(${140 + Math.round(40 * Math.sin(x / 64 * TAU * 2))},80,235,${0.62 + 0.25 * Math.sin(x / 64 * TAU) + 0.1 * Math.sin(x / 64 * TAU * 3)})`; g.fillRect(x, 0, 1, 64); }
    const q = g.createLinearGradient(0, 0, 0, 64); q.addColorStop(0, 'rgba(0,0,0,0)'); q.addColorStop(1, '#000');
    g.globalCompositeOperation = 'destination-in'; g.fillStyle = q; g.fillRect(0, 0, 64, 64);
    const t = new T.CanvasTexture(g.canvas); t.colorSpace = T.SRGBColorSpace; return t;
  })(Object.assign(document.createElement('canvas'), { width: 64, height: 64 }).getContext('2d'));
  wallTex.wrapS = T.RepeatWrapping; wallTex.repeat.set(12, 1);
  const storm = add(new T.CylinderGeometry(1, 1, 18, 56, 1, true), new T.MeshBasicMaterial({ map: wallTex, transparent: true, opacity: 0.75, side: T.DoubleSide, depthWrite: false, fog: false }), 0, 8, 0);
  storm.renderOrder = 5;
  const RING = 180, ringGeo = new T.RingGeometry(0.98, 1, RING), ring = layer(add(ringGeo, new T.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.8, depthWrite: false, side: T.DoubleSide }), 0, 0, 0), 1);
  ring.frustumCulled = false;
  let ringOf = null;
  // Laid along the ground, over the hills; again only when the next circle is another one.
  function layRing(n) {
    if (ringOf === n) return;
    ringOf = n;
    const p = ringGeo.attributes.position;
    for (let i = 0; i < p.count; i++) { const a = i % (RING + 1) / RING * TAU, r = n.r * (i > RING ? 1 : 0.98), x = n.x + Math.cos(a) * r, z = n.z + Math.sin(a) * r; p.setXYZ(i, x, groundAt(x, z) + 0.07, z); }
    p.needsUpdate = true;
  }

  // ---- Balls in the air, the drops of a hit and the paint it leaves ----
  const N_BALL = 64, N_SPLAT = 90, N_DROP = 60;
  const mk = (n, geo, m) => { const im = new T.InstancedMesh(geo, m, n); im.frustumCulled = false; for (let i = 0; i < n; i++) { im.setMatrixAt(i, M.makeScale(0, 0, 0)); im.setColorAt(i, C.set('#fff')); } scene.add(im); return im; };
  const dot = new T.SphereGeometry(1, 8, 6), wet = new T.MeshPhongMaterial({ shininess: 90, specular: '#777777' });
  // A splat lies flat along z: a blot and the drops round it.
  const blot = fuse(T, [[0, 0, 1], [0.95, 0.3, 0.42], [-0.8, 0.65, 0.5], [-0.6, -0.85, 0.36], [0.5, -0.95, 0.46], [0.35, 1.15, 0.28], [1.4, -0.4, 0.2], [-1.4, -0.1, 0.24]].map(([x, y, r]) => ({ geo: new T.CircleGeometry(r, 9), at: [x, y, 0] })));
  const balls = mk(N_BALL, dot, wet), drops = mk(N_DROP, dot, wet), splats = mk(N_SPLAT, blot, wet), flying = [];
  let splatN = 0, dropN = 0;
  function put(im, i, x, y, z, sx, sy, sz, col, q) { im.setMatrixAt(i, M.compose(V.set(x, y, z), q || Q0, Sc.set(sx, sy, sz))); if (col) im.setColorAt(i, C.set(col)); im.instanceMatrix.needsUpdate = true; if (col) im.instanceColor.needsUpdate = true; }
  // Which way the surface at a hit looks: the ground, or the nearest side of a solid.
  function faceAt(f) {
    const e = 0.2, n0 = V.set(groundAt(f.x - e, f.z) - groundAt(f.x + e, f.z), 2 * e, groundAt(f.x, f.z - e) - groundAt(f.x, f.z + e)).normalize().toArray();
    let best = Math.abs(f.y - groundAt(f.x, f.z)), n = n0;
    for (const b of MAP) for (const [a, s, d] of [[0, b.w / 2, f.x - b.x], [2, b.d / 2, f.z - b.z], [1, b.top, f.y]]) {
      if (Math.abs(f.x - b.x) > b.w / 2 + 0.05 || Math.abs(f.z - b.z) > b.d / 2 + 0.05 || f.y > b.top + 0.05 || f.y < b.y) break;
      const e = Math.abs(Math.abs(d) - s); if (e < best) { best = e; n = [0, 0, 0]; n[a] = Math.sign(d) || 1; }
    }
    return n;
  }
  function splash(f) {
    const col = paintOf(f.col), n = faceAt(f), r = (0.13 + Math.random() * 0.07) * (f.big > 1 ? 2.4 : 1);
    if (!f.who) { Q.setFromUnitVectors(Z1, V.set(...n)); put(splats, splatN++ % N_SPLAT, f.x + n[0] * 0.02, f.y + n[1] * 0.02, f.z + n[2] * 0.02, r, r, r, col, Q); }
    for (let i = 0; i < 6; i++) flying[dropN++ % N_DROP] = { x: f.x, y: f.y, z: f.z, vx: n[0] * 2 + Math.random() * 4 - 2, vy: 1.5 + Math.random() * 2.5, vz: n[2] * 2 + Math.random() * 4 - 2, t: 0.45, col };
  }

  // ---- The better blasters: what each adds to the toy, so it is told apart from afar ----
  const pipe = (r, l, x, y, z, color, ry) => ({ geo: new T.CylinderGeometry(r, r, l, 12), at: [x, y, z], rot: [Math.PI / 2, 0, ry || 0], color });
  const toyMat = new T.MeshPhongMaterial({ vertexColors: true, shininess: 60, specular: '#444444' });
  const extras = [null,
    [pipe(0.042, 0.5, -0.075, 0.05, 0.5, WPN[1].col), pipe(0.042, 0.5, 0.075, 0.05, 0.5, WPN[1].col), { geo: new T.CylinderGeometry(0.15, 0.15, 0.13, 16), at: [0, -0.16, 0.16], rot: [Math.PI / 2, 0, 0], color: WPN[1].col }],
    [-1, 0, 1].flatMap(s => [pipe(0.05, 0.42, s * 0.12, 0.03, 0.46, '#ffffff', -s * 0.3), pipe(0.072, 0.09, s * 0.19, 0.03, 0.68, WPN[2].col, -s * 0.3)]),
    [pipe(0.15, 0.5, 0, 0.05, 0.44, WPN[3].col), pipe(0.19, 0.1, 0, 0.05, 0.7, '#ffffff'), { geo: new T.SphereGeometry(0.17, 14, 10), at: [0, 0.27, 0], color: WPN[3].col }],
  ].map(p => p && fuse(T, p));
  // Lying on the island: the toy turns in a bubble over a ring, with a light that shows over walls.
  const body0 = fuse(T, [{ geo: softBox(T, 0.13, 0.17, 0.46, 0.05), at: [0, 0, 0.1], color: '#f4f0ff' }, { geo: softBox(T, 0.08, 0.2, 0.1, 0.03), at: [0, -0.15, -0.04], rot: [0.25, 0, 0], color: '#3a3550' }, { geo: softBox(T, 0.09, 0.12, 0.2, 0.04), at: [0, -0.02, -0.2], color: '#3a3550' }]);
  const shine = (col, opacity, o) => new T.MeshBasicMaterial(Object.assign({ color: col, transparent: true, opacity, depthWrite: false }, o));
  const looks = WPN.map((g, i) => i && { bubble: shine(g.col, 0.26), ray: shine(g.col, 0.2, { side: T.DoubleSide }), ring: shine(g.col, 0.85, { side: T.DoubleSide }) });
  const bubbleGeo = new T.SphereGeometry(0.72, 20, 14), rayGeo = new T.CylinderGeometry(0.1, 0.34, 9, 14, 1, true), hoopGeo = new T.TorusGeometry(0.75, 0.045, 6, 28).rotateX(Math.PI / 2);
  function itemModel(o) {
    const g = new T.Group(), L = looks[o.g], gun = new T.Group();
    gun.scale.setScalar(1.35); gun.rotation.x = -0.25; add(body0, toyMat, 0, 0, -0.15, gun); add(extras[o.g], toyMat, 0, 0, -0.15, gun);
    const turn = new T.Group(); turn.add(gun); g.add(turn);
    add(bubbleGeo, L.bubble, 0, 0, 0, turn); add(rayGeo, L.ray, 0, 4.2, 0, g).renderOrder = 4; add(hoopGeo, L.ring, 0, -0.85, 0, g);
    g.position.set(o.x, o.y + 0.95, o.z); scene.add(g);
    return { g, turn };
  }

  // ---- The crown, on the ground or on a head, under a beam that shows over the hills ----
  const crown = new T.Group(), gold = '#ffc21f';
  add(fuse(T, [{ geo: new T.CylinderGeometry(0.25, 0.22, 0.14, 20), at: [0, 0, 0], color: gold },
    ...[0, 1, 2, 3, 4, 5].flatMap(i => { const a = i / 6 * TAU, x = Math.sin(a) * 0.21, z = Math.cos(a) * 0.21; return [{ geo: new T.ConeGeometry(0.075, 0.2, 8), at: [x, 0.15, z], color: gold }, { geo: new T.SphereGeometry(0.04, 8, 6), at: [x, 0.26, z], color: '#ff5a8a' }]; })]), toyMat, 0, 0, 0, crown);
  const crownBeam = add(new T.CylinderGeometry(0.35, 0.35, 40, 14, 1, true), shine(gold, 0.35, { side: T.DoubleSide }), 0, 20, 0, crown);
  scene.add(crown);

  // ---- The two flags: a pole with a waving cloth, on its base, on the ground or on a back ----
  const cloth = new T.PlaneGeometry(1.25, 0.8, 10, 1).translate(0.66, 0, 0), clothP = cloth.attributes.position;
  const flags = TEAMS.map(m => {
    const g = new T.Group(), col = COLORS[m.col], lean = new T.Group(); g.add(lean);
    add(fuse(T, [{ geo: new T.CylinderGeometry(0.045, 0.045, 2.5, 10), at: [0, 1.25, 0], color: '#ffffff' }, { geo: new T.SphereGeometry(0.1, 12, 9), at: [0, 2.55, 0], color: '#ffe14a' }]), toyMat, 0, 0, 0, lean);
    add(cloth, mat(col, { side: T.DoubleSide, emissive: col, emissiveIntensity: 0.25 }), 0, 2.05, 0, lean).castShadow = true;
    const ray = add(new T.CylinderGeometry(0.3, 0.3, 34, 14, 1, true), shine(col, 0.3, { side: T.DoubleSide }), 0, 17, 0, g); ray.renderOrder = 4;
    g.visible = false; scene.add(g);
    return { g, lean, ray };
  });
  function drawFlags(w, k, clock, near) {
    if (w.flags) { for (let i = 0; i < clothP.count; i++) { const x = clothP.getX(i); clothP.setZ(i, Math.sin(x * 5 - clock * 7) * 0.13 * x); } clothP.needsUpdate = true; }
    flags.forEach((u, t) => {
      u.g.visible = !!w.flags;
      if (!w.flags) return;
      const q = flagAt(w, t), f = q.k ? fwd(q.k.dyaw, 0) : [0, 0, 0], mine = !!k && q.k === k;
      u.g.position.set(q.x - f[0] * 0.36, q.y + (mine ? 0.95 : q.k ? 0.75 : 0), q.z - f[2] * 0.36);
      u.g.rotation.y = q.k ? q.k.dyaw : 0.5; u.g.scale.setScalar(mine ? 0.55 : q.k ? 0.8 : 1);
      u.lean.rotation.x = q.k ? 0.3 : w.flags[t].home ? 0 : 0.5;
      u.ray.visible = !mine; u.lean.visible = !(mine && near);
    });
  }

  // ---- The pads: a striped cushion in a ring, that springs up when it throws someone ----
  const padGeo = fuse(T, [{ geo: new T.TorusGeometry(PAD_R, 0.13, 8, 32).rotateX(Math.PI / 2), at: [0, 0.12, 0], color: '#5b2fb0' },
    ...[[1.02, '#ff5a8a'], [0.72, '#ffffff'], [0.42, '#ff5a8a']].map(([r, color], i) => ({ geo: new T.CylinderGeometry(r, r, 0.06, 28), at: [0, 0.15 + i * 0.03, 0], color }))]);
  // The island and the rectangle, each built when it is first seen; only the one in use is drawn.
  const lands = [];
  let land = null;
  function showLand(n) {
    useField(n);
    if (land && land === lands[n]) return;
    if (land) land.g.visible = false;
    if (!lands[n]) {
      const g = new T.Group(); scene.add(g);
      lands[n] = { g, ...buildIsland(T, g, layer), pads: PADS.map(([x, z]) => ({ x, z, t: 0, m: add(padGeo, toyMat, x, groundAt(x, z), z, g) })) };
    }
    land = lands[n]; land.g.visible = true;
  }
  showLand(0);
  function springPads(w, dt) {
    for (const p of land.pads) {
      if (w.ps.some(k => !k.out && k.vy > PAD_V * 0.8 && Math.hypot(k.dx - p.x, k.dz - p.z) < 2)) p.t = 1;
      p.t = Math.max(0, p.t - dt * 2.5); p.m.scale.y = 1 + Math.abs(Math.sin(p.t * 14)) * 2.2 * p.t;
    }
  }
  // ---- The parachute: a striped canopy and its lines; under mine a ring where it comes down ----
  const canopies = {}, white = new T.Color('#ffffff');
  function canopy(col) {
    if (canopies[col]) return canopies[col];
    const tint = new T.Color(col), up = new T.Vector3(0, 1, 0);
    const parts = [{ geo: new T.SphereGeometry(1.5, 24, 7, 0, TAU, 0, Math.PI * 0.42), at: [0, 3.7, 0], size: [1, 0.75, 1], paint: (C, x, y, z) => C.copy(Math.floor((Math.atan2(z, x) / TAU + 1) * 8) % 2 ? white : tint) }];
    for (const x of [-1, 1]) for (const z of [-1, 1]) {
      const a = new T.Vector3(x * 0.25, 1.75, 0), b = new T.Vector3(x * 1.02, 4.0, z * 1.02), d = b.clone().sub(a), l = d.length();
      const e = new T.Euler().setFromQuaternion(new T.Quaternion().setFromUnitVectors(up, d.normalize()));
      parts.push({ geo: new T.CylinderGeometry(0.018, 0.018, l, 5), at: a.add(b).multiplyScalar(0.5).toArray(), rot: [e.x, e.y, e.z], color: '#fff6e0' });
    }
    return canopies[col] = fuse(T, parts);
  }
  const silk = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide });
  const spot = layer(add(new T.RingGeometry(0.8, 1.05, 32).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: '#ffe14a', transparent: true, opacity: 0.9, depthWrite: false }), 0, 0, 0), 2);

  // ---- The players ----
  const roundBox = softBox(T, 1, 1, 1, 0.24), toy = toyMat, packs = {};
  const hatGeo = {}, glow = new T.MeshBasicMaterial({ vertexColors: true });
  function hatModel(n, o) {
    const h = new T.Group(), p = hatGeo[n] || (hatGeo[n] = (q => ({ still: q.still.length && fuse(T, q.still), spin: q.spin && fuse(T, q.spin), m: q.glow ? glow : toyMat }))(hatParts(T, n)));
    if (p.still) add(p.still, p.m, 0, 0, 0, h);
    if (p.spin) h.userData.spin = add(p.spin, p.m, 0, 0, 0, h);
    h.scale.setScalar(headSize(o));
    return h;
  }
  const shield1 = shine('#bfe9ff', 0.35);   // round one just back at the base
  function model(k) {
    const g = new T.Group(), all = window.AiPelitOutfits, was = all && (all.get(k.o || 'haalari') || all.get('haalari')), o = was && k.hat ? underHat(was) : was;
    let j = null;
    if (window.AiPelitAsut3d) { const f = AiPelitAsut3d.figure(T, o); j = f.userData.joints; g.add(f); }
    else add(new T.CapsuleGeometry(0.35, 1.1, 4, 10), mat(COLORS[k.col]), 0, 0.9, 0, g);
    // The shared figure is made of boxes: here each gets round edges, and the head is a toy's.
    if (j) {
      g.traverse(m => { if (m.isMesh && m.geometry.type === 'BoxGeometry') m.geometry = roundBox; });
      j.head.scale.setScalar(0.25); j.head.position.y = 1.64; j.handL.scale.setScalar(0.105); j.handR.scale.setScalar(0.105);
    }
    const hat = j && k.hat ? hatModel(k.hat, o) : null;
    if (hat) j.head.add(hat);
    const col = paintOf(k.col), body = j ? j.body : g;
    if (!packs[col]) packs[col] = {
      pack: new T.Mesh(fuse(T, [
        { geo: new T.CapsuleGeometry(0.105, 0.26, 4, 12), at: [-0.12, 1.16, -0.26], color: col }, { geo: new T.CapsuleGeometry(0.105, 0.26, 4, 12), at: [0.12, 1.16, -0.26], color: col },
        { geo: softBox(T, 0.42, 0.1, 0.16, 0.04), at: [0, 1.16, -0.23], color: '#3a3550' }, { geo: new T.CylinderGeometry(0.04, 0.04, 0.09, 8), at: [-0.12, 1.42, -0.26], color: '#ffffff' }, { geo: new T.CylinderGeometry(0.04, 0.04, 0.09, 8), at: [0.12, 1.42, -0.26], color: '#ffffff' }]), toy),
      gun: new T.Mesh(fuse(T, [
        { geo: softBox(T, 0.13, 0.17, 0.46, 0.05), at: [0, 0, 0.1], color: col }, { geo: softBox(T, 0.145, 0.06, 0.34, 0.03), at: [0, -0.045, 0.1], color: '#ffffff' },
        { geo: softBox(T, 0.08, 0.2, 0.1, 0.03), at: [0, -0.15, -0.04], rot: [0.25, 0, 0], color: '#3a3550' }, { geo: softBox(T, 0.09, 0.12, 0.2, 0.04), at: [0, -0.02, -0.2], color: '#3a3550' },
        { geo: new T.CylinderGeometry(0.05, 0.05, 0.24, 12), at: [0, 0.02, 0.42], rot: [Math.PI / 2, 0, 0], color: '#ffffff' }, { geo: new T.CylinderGeometry(0.075, 0.075, 0.08, 12), at: [0, 0.02, 0.53], rot: [Math.PI / 2, 0, 0], color: '#ff9d2e' },
        { geo: new T.SphereGeometry(0.1, 12, 9), at: [0, 0.17, 0.02], color: col }, { geo: new T.CylinderGeometry(0.06, 0.06, 0.05, 12), at: [0, 0.27, 0.02], color: '#ffffff' }]), toy) };
    if (!(j && j.cape)) body.add(packs[col].pack.clone());
    const gun = new T.Group(); gun.position.set(-0.34, 1.3, 0.42); gun.scale.setScalar(1.25); body.add(gun); gun.add(packs[col].gun.clone());
    const more = extras.map(x => { if (!x) return null; const m = add(x, toy, 0, 0, 0, gun); m.visible = false; return m; });
    const flash = add(dot, new T.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.8 }), 0, 0.02, 0.62, gun); flash.visible = false;
    const beam = add(new T.CylinderGeometry(0.9, 0.9, 30, 20, 1, true), new T.MeshBasicMaterial({ color: paintOf(k.col), transparent: true, opacity: 0, side: T.DoubleSide, depthWrite: false }), k.dx, 15, k.dz);
    beam.visible = false;
    const chute = add(canopy(col), silk, 0, 0, 0, g);
    g.traverse(m => { if (m.isMesh) m.castShadow = true; });
    const shield = add(bubbleGeo, shield1, 0, 0.95, 0, g); shield.scale.setScalar(1.55); shield.visible = false;
    scene.add(g);
    return { g, j, gun, more, flash, beam, chute, shield, hat, o: k.o, hatN: k.hat, outAt: -1, ph: 0, shots: k.shots, kick: 0 };
  }
  function drop(u) { scene.remove(u.g, u.beam); u.beam.geometry.dispose(); u.beam.material.dispose(); }
  function pose(u, k, w, clock, dt, hide) {
    const sp = Math.hypot(k.vx, k.vz);
    let y = k.dy, spin = 0;
    u.shield.visible = !k.out && safe(w, k);
    u.chute.visible = k.chute && !k.out; u.chute.rotation.z = Math.sin(clock * 1.7 + k.col) * 0.05;
    if (k.out) {
      if (u.outAt < 0) u.outAt = clock;
      const t = clock - u.outAt;
      y += t * t * 5; spin = t * 7;
      u.beam.visible = t < 1.6; u.beam.position.set(k.dx, 15, k.dz); u.beam.material.opacity = 0.55 * Math.max(0, 1 - t / 1.6);
      u.g.visible = t < 1.6;
    } else { u.outAt = -1; u.beam.visible = false; u.g.visible = !hide; }
    u.g.position.set(k.dx, y, k.dz); u.g.rotation.y = k.dyaw + Math.PI + spin;
    // Each shot kicks the blaster back a little, with a puff of paint at its mouth.
    if (k.shots !== u.shots) { u.shots = k.shots; u.kick = 1; }
    u.more.forEach((m, i) => { if (m) m.visible = k.wpn === i; });
    u.kick = Math.max(0, u.kick - dt * 9);
    u.gun.rotation.x = -k.dpitch - u.kick * 0.1; u.gun.position.z = 0.42 - u.kick * 0.07;
    u.flash.visible = u.kick > 0.4; u.flash.scale.setScalar(0.06 + 0.07 * u.kick);
    if (u.hat) { u.hat.visible = !(w.crown && w.crown.by === k.id); if (u.hat.userData.spin) u.hat.userData.spin.rotation.y = clock * 7; }
    const dancing = dances(w, k);
    u.gun.visible = !dancing;
    if (!u.j) return;
    if (dancing) {
      // Down to the ground first, if the round ended in the air.
      if (!u.danceAt) u.danceAt = clock;
      const t = clock - u.danceAt, [up, turn] = dancePose(u.j, k.dance, t);
      u.chute.visible = false;
      u.g.position.y = Math.max(topAt(k.dx, k.dz), k.dy - t * 12) + up;
      u.g.rotation.y = (starOf ? starTurn : k.dyaw) + Math.PI + turn;   // towards the camera, wherever it had to go
      return;
    }
    if (u.danceAt) { u.danceAt = 0; dancePose(u.j, 0, 0); }
    // Running back, the legs swing the other way.
    const f = fwd(k.dyaw, 0), along = k.vx * f[0] + k.vz * f[2] < -0.5 ? -1 : 1;
    u.ph += sp * dt * 2.3 * along;
    const J = u.j, a = Math.min(1, sp / RUN), s = Math.sin(u.ph) * 0.8 * a, air = !k.out && k.dy > groundAt(k.dx, k.dz) + 0.05 && Math.abs(k.vy) > 1;
    J.legL.rotation.x = air ? -0.7 : s; J.legR.rotation.x = air ? 0.3 : -s;
    J.kneeL.rotation.x = air ? 0.9 : Math.max(0, Math.cos(u.ph)) * a * 0.9; J.kneeR.rotation.x = air ? 0.7 : Math.max(0, -Math.cos(u.ph)) * a * 0.9;
    J.armR.rotation.x = -0.75 - k.dpitch; J.elbR.rotation.x = -0.75; J.armL.rotation.x = -1.05 - k.dpitch; J.elbL.rotation.x = -0.45; J.armL.rotation.z = -0.45;
    J.body.position.y = air ? 0 : Math.abs(Math.cos(u.ph)) * 0.06 * a; J.body.rotation.x = (0.1 + 0.25 * clamp((sp - RUN) / (SPRINT - RUN), 0, 1)) * a * along; J.head.rotation.x = -k.dpitch * 0.6;
    if (k.out || k.chute) J.armL.rotation.x = J.armR.rotation.x = -2.8;
    if (k.chute) { J.legL.rotation.x = -0.25 + Math.sin(clock * 2 + k.col) * 0.12; J.legR.rotation.x = -0.1 - Math.sin(clock * 2 + k.col) * 0.12; J.kneeL.rotation.x = J.kneeR.rotation.x = 0.35; }
  }

  let built = null, back = 4.6, wide = 0, people = new Map(), items = [], prev = 0;
  function build(w) {
    built = w;
    for (const u of people.values()) drop(u);
    people = new Map();
    for (const u of items) scene.remove(u.g);
    items = w.items.map(itemModel);
    splatN = 0; flying.length = 0;
  }
  // A slow phone: the graphics library steps itself down first; then fewer pixels, no shadows,
  // and last the coarsest picture.
  let tT = 0, tN = 0, tuned = 0, warm = false;
  function tune(dt) {
    if (tuned || dt <= 0) return;
    if (gfx && gfx.tier() < 3) { tT = tN = 0; warm = false; return; }
    tT += dt; tN++;
    if (tT < 2.5) return;
    const fps = tN / tT; tT = tN = 0;
    if (!warm) { warm = true; return; }
    if (fps > 45) return;
    // Sharp edges matter most to the look, so the coarsest picture is the last step.
    if (pr > 1.25 || !rd.shadowMap.enabled) { pr = pr > 1.5 ? 1.5 : pr > 1.25 ? 1.25 : 1; tuned = pr === 1 ? 1 : 0; warm = false; rd.setPixelRatio(pr); G3D.resize(); return; }
    sun.castShadow = false; rd.shadowMap.enabled = false; warm = false;
    scene.traverse(o => { for (const m of [].concat(o.material || [])) m.needsUpdate = true; });
  }
  G3D.resize = () => {
    const w = el.clientWidth || innerWidth, h = el.clientHeight || innerHeight;
    rd.setSize(w, h, false); cam.aspect = w / h; cam.fov = (w > h ? 56 : 74) + wide * 8; cam.updateProjectionMatrix();
  };
  // "Behind" is judged in the camera's own space: with reversed depth the projected z does not tell.
  G3D.project = (x, y, z) => {
    V.set(x, y, z).applyMatrix4(cam.matrixWorldInverse);
    if (V.z > -cam.near) return null;
    V.applyMatrix4(cam.projectionMatrix);
    return Math.abs(V.x) > 1 ? null : [(V.x + 1) / 2 * el.clientWidth, (1 - V.y) / 2 * el.clientHeight];
  };
  G3D.resize();
  // The dancer from the front: the first way round, from straight ahead on, with nothing between.
  let starOf = null, starTurn = 0;
  function lookAtStar(p, clock, shift) {
    const y = topAt(p.dx, p.dz);
    if (starOf !== p) {
      starOf = p;
      const free = a => Math.min(1, rayHit(p.dx, y + 1.2, p.dz, p.dx - Math.sin(a) * 5, y + 1.9, p.dz - Math.cos(a) * 5));
      starTurn = [0, 0.7, -0.7, 1.4, -1.4, 2.1, -2.1, Math.PI].map(a => p.dyaw + a).reduce((best, a) => free(a) > free(best) ? a : best);
    }
    const a = starTurn + Math.sin(clock * 0.6) * 0.25, t = rayHit(p.dx, y + 1.2, p.dz, p.dx - Math.sin(a) * 5, y + 1.9, p.dz - Math.cos(a) * 5), l = t <= 1 ? Math.max(1.2, 5 * t - 0.4) : 5;
    cam.position.set(p.dx - Math.sin(a) * l, y + 1.2 + 0.14 * l, p.dz - Math.cos(a) * l); cam.lookAt(p.dx, y + 1.1, p.dz);
    const W = el.clientWidth || innerWidth, H = el.clientHeight || innerHeight;
    if (shift) cam.setViewOffset(W, H, shift[0] * W, shift[1] * H, W, H);
  }
  // `star`: the one who dances, seen from the front instead of k's own view; `shift` moves the picture aside.
  G3D.draw = (w, k, clock, star, shift) => {
    if (cam.view && cam.view.enabled) cam.clearViewOffset();
    if (star) k = null; else starOf = null;
    showLand(fieldOf(w));
    if (built !== w) build(w);
    const dt = Math.min(0.1, clock - prev); prev = clock;
    if (k) tune(dt);
    let near = false;
    if (k) {
      const v = camOf(k, k.dyaw, k.dpitch), { ground, far } = camBack(v);
      // In and out gently, only the ground stops it at once; the sight's line stays the same.
      back = Math.min(ground, far < back ? Math.max(far, back - dt * 14) : Math.min(far, back + dt * 5));
      const eye = v.piv.map((p, i) => p - v.f[i] * back);
      cam.position.set(...eye); cam.lookAt(eye[0] + v.f[0], eye[1] + v.f[1], eye[2] + v.f[2]);
      land.see(eye, [v.piv, [k.dx, k.dy + 1.6, k.dz], [k.dx, k.dy + 0.9, k.dz]], dt);
      // Sprinting opens the view a little.
      const to = clamp((Math.hypot(k.vx, k.vz) - RUN) / (SPRINT - RUN), 0, 1), was = wide;
      wide += clamp(to - wide, -4 * dt, 4 * dt);
      if (wide !== was) { cam.fov += (wide - was) * 8; cam.updateProjectionMatrix(); }
      near = Math.hypot(eye[0] - k.dx, eye[2] - k.dz) < 0.9;
      G3D.eye = v.eye;
    } else if (star) { lookAtStar(star, clock, shift); G3D.eye = null; }
    else { const a = clock * 0.08; cam.position.set(Math.sin(a) * 54, 24, Math.cos(a) * 54); cam.lookAt(0, 0, 0); G3D.eye = null; }
    if (!k) land.see(null, [], dt);
    cam.updateMatrixWorld();
    const at = k || star, fx = at ? at.dx : 0, fz = at ? at.dz : 0;
    const fy = at ? groundAt(fx, fz) : 0;
    sun.position.set(fx - 14, fy + 28, fz + 12); sun.target.position.set(fx, fy, fz);
    for (const p of w.ps) {
      let u = people.get(p.id);
      if (u && (u.o !== p.o || u.hatN !== p.hat)) { drop(u); u = null; }
      if (!u) people.set(p.id, u = model(p));
      pose(u, p, w, clock, dt, p === k && near);
    }
    springPads(w, dt);
    drawFlags(w, k, clock, near);
    crown.visible = !!w.crown;
    if (w.crown) {
      const q = crownAt(w), mine = !!k && q.k === k, u = q.k && dances(w, q.k) ? people.get(q.k.id) : null;
      if (u) q.y += u.g.position.y - q.k.dy;   // it goes up and down with the dancer
      crown.position.set(q.x, q.y + (q.k ? 0 : Math.sin(clock * 2.2) * 0.1), q.z); crown.rotation.y = u ? u.g.rotation.y - Math.PI : q.k ? q.k.dyaw : clock * 1.6; crown.scale.setScalar(q.k ? 1 : 1.8);
      // Up close the beam would stand over the whole view: it thins out on the way there.
      const thin = clamp((Math.hypot(cam.position.x - q.x, cam.position.z - q.z) - 6) / 10, 0, 1);
      crownBeam.visible = !mine && !star && thin > 0; crownBeam.material.opacity = 0.35 * thin; crown.visible = !(mine && near);
    }
    spot.visible = !!k && k.chute && !k.out; if (spot.visible) spot.position.set(k.dx, topAt(k.dx, k.dz) + 0.12, k.dz);
    const st = stormAt(w, w.rt);
    storm.visible = st.r > 0.05 && !w.flags; storm.position.x = st.x; storm.position.z = st.z; storm.scale.set(Math.max(0.05, st.r), 1, Math.max(0.05, st.r));
    wallTex.offset.x = clock * 0.05;
    ring.visible = !!k && st.next.r > 0 && !w.flags; if (ring.visible) layRing(st.next);
    items.forEach((u, i) => { u.g.visible = itemOn(w, w.items[i]); u.turn.rotation.y = clock * 1.6 + i; u.turn.position.y = Math.sin(clock * 2.2 + i) * 0.12; });
    balls.count = Math.min(N_BALL, w.balls.length);   // only what is there is drawn
    for (let i = 0; i < balls.count; i++) { const b = w.balls[i]; Q.setFromUnitVectors(Z1, V.set(...b.d).normalize()); put(balls, i, b.x, b.y, b.z, WPN[b.g].size, WPN[b.g].size, Math.max(0.3, WPN[b.g].size), paintOf(b.col), Q); }
    for (const f of w.fx) splash(f);
    splats.count = Math.min(N_SPLAT, splatN); drops.count = 0;
    for (const p of flying) if (p && (p.t -= dt) > 0) {
      p.vy -= 14 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      const s = 0.13 * p.t; put(drops, drops.count++, p.x, Math.max(groundAt(p.x, p.z), p.y), p.z, s, s, s, p.col);
    }
    land.tide(clock);
    w.fx.length = 0;
    rd.render(scene, cam);
  };
}).catch(() => { G3D.failed = true; });
