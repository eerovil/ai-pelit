'use strict';
// The 3D look: three.js on the canvas #k3, which is made when the look is first chosen.
const Deep = {
  ready: false, failed: false,
  async start() {
    try {
      const T = await window.loadThree(), el = document.createElement('canvas');
      el.id = 'k3'; el.className = 'koko'; document.getElementById('c').before(el);
      const rd = new T.WebGLRenderer({ canvas: el, antialias: true, reversedDepthBuffer: true });
      rd.shadowMap.enabled = true; rd.shadowMap.type = T.PCFShadowMap;
      build3d(this, T, rd, el);
      this.ready = true;
    } catch (e) { console.warn(e); this.failed = true; }
  },
  hide(off) { document.getElementById('k3')?.classList.toggle('hidden', off); },
};
function build3d(D, T, rd, el) {
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(28, 1, 5, 160), SKY = '#dbe8f3';
  scene.background = new T.Color(SKY); scene.fog = new T.Fog(SKY, 70, 130);
  const sun = new T.DirectionalLight('#fff6ec', 2.0); sun.position.set(-14, 24, 9); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.normalBias = 0.05; sun.shadow.bias = -0.0005;
  Object.assign(sun.shadow.camera, { left: -21, right: 21, top: 21, bottom: -21, near: 1, far: 60 });
  scene.add(new T.HemisphereLight('#e6f1ff', '#b4cbe6', 1.9), sun);
  const gfx = window.AiPelitGrafiikka ? AiPelitGrafiikka.setup(T, rd, scene, { bloom: false, clouds: 0, ground: 0 }) : null;
  D.info = () => rd.info.render; D.gfx = gfx;
  const paint = new T.MeshLambertMaterial({ vertexColors: true }), plain = new T.MeshLambertMaterial();
  const ball = new T.SphereGeometry(1, 14, 10), box = new T.BoxGeometry(1, 1, 1), tube = new T.CylinderGeometry(1, 1, 1, 14), cone = new T.ConeGeometry(1, 1, 9);
  // One solid shape of many parts: [geometry, colour, place, size, turn].
  function model(parts) {
    const pos = [], nor = [], col = [], m = new T.Matrix4(), q = new T.Quaternion(), C = new T.Color();
    for (const [g, color, p, s, r = [0, 0, 0]] of parts) {
      const a = g.index ? g.toNonIndexed() : g.clone(); a.applyMatrix4(m.compose(new T.Vector3(...p), q.setFromEuler(new T.Euler(...r)), new T.Vector3(...s)));
      C.set(color); pos.push(...a.attributes.position.array); nor.push(...a.attributes.normal.array);
      for (let i = 0; i < a.attributes.position.count; i++) col.push(C.r, C.g, C.b);
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
    return g;
  }
  const add = (g, x, y) => { const m = new T.Mesh(g, paint); m.position.set(x - 10, 0, y - 16); m.castShadow = m.receiveShadow = true; scene.add(m); return m; };
  const spruce = model([[tube, '#6b4a30', [0, 0.4, 0], [0.16, 0.8, 0.16]], ...[[0.5, 1.15], [1.25, 0.9], [1.95, 0.62]].flatMap(([y, w]) => [[cone, '#3c7257', [0, y + 0.55, 0], [w, 1.3, w]], [cone, '#f4f9fd', [0, y + 0.85, 0], [w * 0.62, 0.8, w * 0.62]]])]);

  // ---- The ground, the forest round it ----
  const land = new T.PlaneGeometry(130, 130, 90, 90).rotateX(-Math.PI / 2), lp = land.attributes.position, lc = new Float32Array(lp.count * 3), C = new T.Color(), tint = [new T.Color('#bcd5f2'), new T.Color('#f2cfca')], white = new T.Color('#e4eef9');
  for (let i = 0; i < lp.count; i++) {
    const x = lp.getX(i), z = lp.getZ(i), out = Math.max(0, Math.abs(x) - 11, Math.abs(z) - 17.5);
    lp.setY(i, Math.min(out * 0.25, 2.5) + (out ? Math.sin(x * 1.3) * Math.cos(z) * 0.2 * Math.min(1, out) : 0));
    C.copy(white).lerp(tint[z > 0 ? 0 : 1], 0.6 * Math.max(0, 1 - Math.hypot(x / 10, (Math.abs(z) - 12) / 5))); C.toArray(lc, i * 3);
  }
  land.setAttribute('color', new T.BufferAttribute(lc, 3)); land.computeVertexNormals();
  const floor = new T.Mesh(land, paint); floor.receiveShadow = true; scene.add(floor);
  for (const t of trees) add(spruce, t.x, t.y).scale.setScalar(t.r);
  const M = new T.Matrix4(), B = new T.Matrix4(), L = new T.Matrix4(), Q = new T.Quaternion(), E = new T.Euler(), P = new T.Vector3(), Z = new T.Vector3(), big = new T.Vector3(1.2, 1.2, 1.2);
  const mat = (x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0) => L.compose(P.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)), Z.set(sx, sy, sz));
  const woods = []; let seed = 11; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  while (woods.length < 240) { const x = rnd() * 70 - 35, z = rnd() * 80 - 40, out = Math.max(Math.abs(x) - 11.3, Math.abs(z) - 17.8); if (out > 0) woods.push([x, Math.min(out * 0.25, 2.5), z, 0.8 + rnd() * 0.5]); }
  const wood = new T.InstancedMesh(spruce, paint, woods.length); wood.castShadow = true; woods.forEach(([x, y, z, r], i) => wood.setMatrixAt(i, mat(x, y - 0.1, z, r, r, r))); wood.frustumCulled = false; scene.add(wood);

  // ---- The kids: each part of them one draw for everybody ----
  const parts = {}, part = (name, geo, max = 90, m = plain) => { const i = new T.InstancedMesh(geo, m, max); i.castShadow = true; i.receiveShadow = true; i.frustumCulled = false; i.count = 0; if (m === plain) i.instanceColor = new T.InstancedBufferAttribute(new Float32Array(max * 3), 3); scene.add(i); parts[name] = i; };
  const dome = new T.SphereGeometry(1, 14, 7, 0, Math.PI * 2, 0, Math.PI / 2);
  part('ball', ball, 900); part('dome', dome); part('limb', new T.CapsuleGeometry(0.5, 1, 4, 8), 420); part('ring', new T.TorusGeometry(1, 0.3, 7, 14).rotateX(Math.PI / 2));
  part('lid', model([[tube, '#66737f', [0, 0, 0], [0.42, 0.06, 0.42]], [tube, '#b4c0ca', [0, 0.03, 0], [0.36, 0.06, 0.36]], [tube, '#66737f', [0, 0.08, 0], [0.09, 0.07, 0.09]]]).rotateZ(-Math.PI / 2), 90, paint);
  part('sled', model([[box, '#47b26b', [0, 0.14, 0], [1.15, 0.07, 0.5]], [box, '#47b26b', [0.62, 0.24, 0], [0.26, 0.07, 0.5], [0, 0, 0.9]], [box, '#e8e2d2', [0, 0.05, 0.2], [1.1, 0.06, 0.06]], [box, '#e8e2d2', [0, 0.05, -0.2], [1.1, 0.06, 0.06]]]), 90, paint);
  const colors = {}; const color = c => colors[c] ||= new T.Color(c);
  function put(name, c, ...at) { const i = parts[name]; if (i.count >= i.instanceMatrix.count) return; i.setMatrixAt(i.count, M.multiplyMatrices(B, mat(...at))); if (c) i.setColorAt(i.count, color(c)); i.count++; }
  function kid(k) {   // facing +x
    const s = k.walk ? Math.sin(k.walk) : 0, up = k.hit ? Math.sin(k.hit * Math.PI) : 0, team = TEAM[k.side], dark = DARK[k.side], hat = HAT[k.kind], sled = k.kind === 'pulkkailija', y = sled ? 0.02 : Math.abs(s) * 0.05;
    B.compose(P.set(k.x - 10, y, k.y - 16), Q.setFromEuler(E.set(0, -k.dir, 0)), big);
    if (sled) { put('sled', null, 0, 0, 0, 1, 1, 1); for (const z of [-0.12, 0.12]) put('limb', dark, 0.18, 0.27, z, 0.19, 0.3, 0.19, 0, 0, 1.57); }
    else for (const z of [-0.12, 0.12]) put('limb', dark, s * 0.13 * Math.sign(z), 0.22, z, 0.2, 0.22, 0.2, 0, 0, s * 0.7 * Math.sign(z));
    const d = sled ? -0.1 : 0, h = sled ? -0.08 : 0;
    put('ball', team, d, 0.62 + h, 0, 0.29, 0.35, 0.31); put('ring', hat, d, 0.9 + h, 0, 0.17, 0.2, 0.17);
    put('ball', SKIN, d + 0.02, 1.12 + h, 0, 0.26, 0.26, 0.26); put('dome', hat, d - 0.01, 1.16 + h, 0, 0.29, 0.3, 0.29, 0, 0, 0.12); put('ball', team, d - 0.05, 1.48 + h, 0, 0.09, 0.09, 0.09);
    for (const z of [-0.1, 0.1]) put('ball', '#2a2a33', d + 0.26, 1.13 + h, z, 0.03, 0.045, 0.03);
    const busy = k.load || k.roll, throws = k.kind === 'heittaja';
    put('limb', team, d + (busy ? 0.25 : -s * 0.1), 0.68 + h, -0.33, 0.14, 0.24, 0.14, 0, 0, busy ? 1.3 : -s * 0.6);
    put('limb', team, d + (busy ? 0.25 : throws ? 0.12 + up * 0.1 : s * 0.1), (throws ? 0.78 + up * 0.22 : 0.68) + h, 0.33, 0.14, 0.24, 0.14, 0, 0, busy ? 1.3 : throws ? 1.2 + up : s * 0.6);
    if (throws) put('ball', '#ffffff', d + 0.36, 0.86 + up * 0.5, 0.33, 0.12, 0.12, 0.12);
    if (k.kind === 'kilpi') put('lid', null, 0.4 + up * 0.15, 0.62, 0, 1, 1, 1);
    if (busy) { const r = k.load ? 0.38 : 0.12 + 0.26 * k.roll; put('ball', '#ffffff', 0.45 + r, r, 0, r, r, r); }
  }

  // ---- The houses and the piles ----
  function house(h) {
    const team = TEAM[h.side], W = '#f6fafd', G = '#d5e3ef', flagAt = (x, y, z, n) => [[tube, '#7a5636', [x, y + n / 2, z], [0.04, n, 0.04]], [box, team, [x + 0.36, y + n - 0.25, z], [0.7, 0.45, 0.04]]];
    if (h.kind === 'linna') {
      const p = [], ring = [[-1.5, 1.5, 1.5, 0], [-1.5, 1.5, -1.5, 0], [-1.5, 1.5, -1.5, 1], [-1.5, 1.5, 1.5, 1]];
      for (const [a, b, c, side] of ring) for (let r = 0; r < 4; r++) for (let i = 0; i < 6; i++) { if (r === 3 && i % 2) continue; const t = a + (b - a) * (i + 0.5) / 6; p.push([box, (r + i) % 2 ? W : G, side ? [c, 0.2 + r * 0.38, t] : [t, 0.2 + r * 0.38, c], side ? [0.42, 0.36, 0.48] : [0.48, 0.36, 0.42]]); }
      for (const x of [-1.5, 1.5]) for (const z of [-1.5, 1.5]) p.push([tube, W, [x, 0.95, z], [0.45, 1.9, 0.45]], [tube, team, [x, 1.75, z], [0.47, 0.16, 0.47]], [cone, G, [x, 2.15, z], [0.5, 0.55, 0.5]]);
      return [...p, [box, '#5f7f9e', [0, 0.4, 1.74], [0.7, 0.8, 0.06]], [box, G, [0, 0.9, 0], [1.5, 1.8, 1.5]], ...flagAt(0, 1.8, 0, 1.7)];
    }
    if (h.kind === 'paja') return [[dome, W, [-0.15, 0, 0], [1, 1.1, 1]], [box, '#5f7f9e', [0.35, 0.35, 0.85], [0.5, 0.7, 0.2]], ...[[0.75, 0.15, 0.7], [1.05, 0.15, 0.45], [0.85, 0.15, 0.2], [0.87, 0.4, 0.45]].map(q => [ball, '#ffffff', q, [0.2, 0.2, 0.2]]), ...flagAt(-0.15, 1, 0, 0.9)];
    if (h.kind === 'maki') return [...[...Array(7)].map((_, i) => [box, i % 2 ? W : G, [-1 + i * 0.33, (1.5 - i * 0.22) / 2, 0], [0.34, 1.5 - i * 0.22, 1.3]]), [box, '#47b26b', [-0.5, 1.5, 0], [0.9, 0.08, 0.45], [0, 0, -0.58]], ...flagAt(-1, 1.4, -0.4, 0.9)];
    if (h.kind === 'kaakao') return [[box, '#b9784a', [0, 0.55, 0], [1.7, 1.1, 1.3]], [box, '#ffdf8a', [0, 0.72, 0.66], [1.1, 0.45, 0.04]], [box, '#7a4526', [0, 0.45, 0.75], [1.4, 0.08, 0.3]], [box, team, [0, 1.3, 0.4], [2, 0.1, 1], [0.5, 0, 0]], [box, team, [0, 1.3, -0.4], [2, 0.1, 1], [-0.5, 0, 0]], [box, '#ffffff', [0, 1.42, 0.36], [1.9, 0.12, 0.8], [0.5, 0, 0]], [box, '#ffffff', [0, 1.42, -0.36], [1.9, 0.12, 0.8], [-0.5, 0, 0]], [tube, '#c4392b', [0.35, 0.62, 0.78], [0.1, 0.24, 0.1]]];
    return [[ball, W, [0, 0.5, 0], [0.62, 0.6, 0.62]], [ball, W, [0, 1.25, 0], [0.45, 0.43, 0.45]], [ball, W, [0, 1.85, 0], [0.33, 0.32, 0.33]], [tube, team, [0, 1.58, 0], [0.33, 0.13, 0.33]], [cone, '#f08a2c', [0, 1.85, 0.45], [0.07, 0.4, 0.07], [1.57, 0, 0]], [tube, LINE, [0, 2.12, 0], [0.38, 0.05, 0.38]], [tube, LINE, [0, 2.3, 0], [0.24, 0.35, 0.24]], [tube, '#7a5636', [0.6, 1.5, 0], [0.04, 0.7, 0.04], [0, 0, -0.9]], [tube, '#7a5636', [-0.6, 1.3, 0], [0.04, 0.7, 0.04], [0, 0, 1.2]]];
  }
  const standing = new Map(), heaps = [];
  const heap = model([[ball, '#f3f8fc', [0, 0, 0], [1.05, 0.75, 1]], [ball, '#ffffff', [0.5, 0, 0.35], [0.55, 0.42, 0.5]], [ball, '#e6eff7', [-0.5, 0, 0.3], [0.5, 0.4, 0.5]]]);

  // ---- The camera: as near as the field fits in the free part of the screen ----
  const V = new T.Vector3(), ray = new T.Raycaster(), level = new T.Plane(new T.Vector3(0, 1, 0), 0); let pr = 1, tT = 0, tN = 0;
  D.fit = dpr => {
    pr = Math.min(dpr, 2); rd.setPixelRatio(pr); rd.setSize(view.W, view.H, false);
    cam.aspect = view.W / view.H; cam.clearViewOffset();
    const a = view.area, tilt = 0.84, dir = view.turn ? [Math.cos(tilt), Math.sin(tilt), 0] : [0, Math.sin(tilt), Math.cos(tilt)];
    const span = d => {
      cam.position.set(dir[0] * d, dir[1] * d, dir[2] * d); cam.lookAt(0, 0, 0); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
      const xs = [], ys = []; for (const x of [-10, 10]) for (const z of [-16, 16]) for (const y of [0, 1.5]) { V.set(x, y, z).project(cam); xs.push((V.x + 1) / 2 * view.W); ys.push((1 - V.y) / 2 * view.H); }
      return [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    };
    let lo = 20, hi = 140; for (let i = 0; i < 24; i++) { const d = (lo + hi) / 2, [x0, x1, y0, y1] = span(d); if (x1 - x0 > a.w || y1 - y0 > a.h) lo = d; else hi = d; }
    const [x0, x1, y0, y1] = span(hi); cam.far = hi + 90; scene.fog.near = hi + 12; scene.fog.far = hi + 70;
    cam.setViewOffset(view.W, view.H, (x0 + x1) / 2 - a.x - a.w / 2, (y0 + y1) / 2 - a.y - a.h / 2, view.W, view.H);
  };
  D.to = (x, y, z = 0) => { V.set(x - 10, z, y - 16); const far = V.distanceTo(cam.position); V.project(cam); return { x: (V.x + 1) / 2 * view.W, y: (1 - V.y) / 2 * view.H, s: view.H / (2 * far * Math.tan(cam.fov * Math.PI / 360)) }; };
  D.from = (px, py) => { ray.setFromCamera({ x: px / view.W * 2 - 1, y: 1 - py / view.H * 2 }, cam); ray.ray.intersectPlane(level, V); return { x: V.x + 10, y: V.z + 16 }; };
  D.paint = (c, S, kids, now, dt) => {
    for (const n in parts) parts[n].count = 0;
    for (const k of kids) kid(k);
    B.identity(); for (const b of S.balls) put('ball', '#ffffff', b.x - 10, 0.9 + Math.sin(b.t / b.time * Math.PI) * 1.1, b.y - 16, 0.16, 0.16, 0.16);
    for (const n in parts) { parts[n].instanceMatrix.needsUpdate = true; if (parts[n].instanceColor) parts[n].instanceColor.needsUpdate = true; }
    for (const [h, m] of standing) if (!S.houses.includes(h)) { scene.remove(m); m.geometry.dispose(); standing.delete(h); }
    for (const h of S.houses) { if (!standing.has(h)) standing.set(h, add(model(house(h)), h.x, h.y)); const done = 1 - h.left / (HOUSES[h.kind].time || 1); standing.get(h).rotation.y = view.turn ? Math.PI / 2 : 0; standing.get(h).scale.y = (0.15 + 0.85 * done) * (0.7 + 0.3 * h.hp / h.max); }
    S.piles.forEach((p, i) => { heaps[i] ||= add(heap, p.x, p.y); heaps[i].position.set(p.x - 10, 0, p.y - 16); const k = p.left / p.full; heaps[i].scale.set(p.r, 0.1 + 0.9 * Math.sqrt(k) * p.r, p.r); });
    rd.render(scene, cam);
    // A slow phone: fewer pixels first, then no shadows.
    tT += dt; tN++; if (tT > 2) { const fps = tN / tT; tT = tN = 0; if (fps < 40 && (!gfx || gfx.tier() === 3)) { if (pr > 1) { pr = Math.max(1, pr - 0.5); rd.setPixelRatio(pr); } else sun.castShadow = false; } }
  };
}
