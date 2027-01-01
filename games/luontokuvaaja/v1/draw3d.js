'use strict';
// Luontokuvaaja v1: the picture, on the WebGL canvas #g under the 2D canvas #c. It only reads the
// trip. A phone that cannot draw WebGL gets G3D.failed and a Finnish note.
window.G3D = { failed: false, ready: false, draw() {}, resize() {} };

// One shape for each kind of plant, rock and coral, about life size, standing at y 0.
function plantShapes(T, Z) {
  const { fuse, loft, ball, cone, BALL, CONE } = Z, CYL = new T.CylinderGeometry(0.7, 1, 1, 7), ICO = new T.IcosahedronGeometry(1, 1);
  const stem = (color, x, y, z, r, h, rot) => ({ geo: CYL, color, at: [x, y, z], size: [r, h, r], rot }), lump = (color, at, size, rot) => ({ geo: ICO, color, at, size, rot });
  // Leaves that bend outward from one point.
  const fan = (n, color, at, long, wide, droop) => [...Array(n)].map((_, i) => ({ geo: new T.ConeGeometry(wide, long, 4).translate(0, long / 2, 0).scale(1, 1, 0.25), color: i % 2 ? color : new T.Color(color).multiplyScalar(0.82).getStyle(), at, rot: [droop, i / n * TAU, 0, 'YXZ'] }));
  for (const f of [BALL, CONE]) f.computeBoundingSphere();
  // A tuft is nine flat blades, a triangle for each side: thousands are drawn. Their light comes from above, as the ground's does.
  const BLADE = new T.BufferGeometry(); BLADE.setAttribute('position', new T.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 0, 1, 0, 1, 0, 0, -1, 0, 0, 0, 1, 0], 3)); BLADE.setAttribute('normal', new T.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
  const blades = color => [...Array(9)].map((_, i) => ({ geo: BLADE, color: new T.Color(color).multiplyScalar(0.8 + (i % 3) * 0.13).getStyle(), at: [Math.sin(i * 2.4) * 0.11 * Math.sqrt(i), 0, Math.cos(i * 2.4) * 0.11 * Math.sqrt(i)], size: [0.04, 0.85 + (i % 3) * 0.2, 1], rot: [Math.cos(i * 2.4) * 0.28, i * 1.3, -Math.sin(i * 2.4) * 0.28] }));
  return {
    kuusi: fuse([stem('#5d4430', 0, 0.6, 0, 0.17, 1.4), ...[0, 1, 2, 3, 4].map(i => cone(['#2c5234', '#315c39', '#36653d', '#3c6e42', '#437847'][i], [0, 1.5 + i * 1.12, 0], [1.35 - i * 0.23, 1.9, 1.35 - i * 0.23], [0, i, 0]))]),
    koivu: fuse([stem('#f0ece2', 0, 2, 0, 0.13, 4.2), ...[0.7, 1.3, 2.1, 2.9].map((y, i) => stem('#3a3632', 0.02, y, 0.02, 0.128 - i * 0.008, 0.09)), lump('#8db04a', [0, 4.3, 0], [1.15, 1.4, 1.1]), lump('#a3c058', [0.5, 3.5, 0.3], [0.8, 0.8, 0.8]), lump('#7ca242', [-0.5, 3.7, -0.3], [0.8, 0.9, 0.8])]),
    kivi: fuse([lump('#8d8b86', [0, 0.25, 0], [0.8, 0.58, 0.7], [0.2, 0.4, 0.1]), lump('#7d7b77', [0.42, 0.12, 0.3], [0.42, 0.32, 0.4], [0.5, 1, 0])]),
    pensas: fuse([lump('#5c8a3e', [0, 0.32, 0], [0.55, 0.45, 0.5]), lump('#6b9a48', [0.3, 0.25, 0.2], [0.36, 0.34, 0.36]), lump('#527c38', [-0.3, 0.24, 0.12], [0.36, 0.3, 0.36])]),
    akaasia: fuse([stem('#6e523a', 0, 1.3, 0, 0.19, 2.8, [0, 0, 0.1]), stem('#6e523a', 0.5, 3, 0, 0.11, 1.7, [0, 0, -0.75]), stem('#6e523a', -0.6, 3, 0.1, 0.11, 1.7, [0, 0, 0.75]), lump('#7f9440', [0.2, 4, 0], [2.3, 0.42, 1.9]), lump('#90a54c', [-1, 3.75, 0.3], [1.5, 0.34, 1.3]), lump('#728838', [1.3, 3.72, -0.3], [1.3, 0.3, 1.2])]),
    keko: fuse([cone('#a8683c', [0, 0.95, 0], [0.62, 2.1, 0.58]), cone('#96592f', [0.35, 0.55, 0.15], [0.4, 1.3, 0.4]), cone('#b47444', [-0.32, 0.5, 0.1], [0.36, 1.1, 0.36])]),
    jattipuu: fuse([stem('#5f4a36', 0, 6, 0, 0.55, 13), ...[0, 1, 2, 3].map(i => ({ geo: CONE, color: '#6a543d', at: [Math.sin(i * 1.6) * 0.5, 0.8, Math.cos(i * 1.6) * 0.5], size: [0.35, 2.4, 0.35], rot: [Math.cos(i * 1.6) * -0.3, 0, Math.sin(i * 1.6) * 0.3] })), lump('#2f6a34', [0, 12, 0], [3.6, 1.7, 3.4]), lump('#3c7c3c', [1.8, 10.8, 0.9], [2.2, 1.1, 2.1]), lump('#286030', [-1.9, 10.9, -0.8], [2.2, 1.1, 2.2]), stem('#4f7c3a', 0.75, 7, 0.5, 0.045, 8, [0.05, 0, 0.05])]),
    saniainen: fuse(fan(9, '#4f9a3e', [0, 0.05, 0], 0.95, 0.15, 0.95)),
    palmu: fuse([stem('#8d6b48', 0.06, 1.9, 0, 0.15, 3.9, [0, 0, -0.06]), ...fan(9, '#5a9a42', [0.2, 3.8, 0], 1.9, 0.26, 1.45), ...fan(5, '#6cae4e', [0.2, 3.85, 0], 1.4, 0.22, 0.8), ball('#6b4526', [0.3, 3.65, 0.15], 0.14), ball('#6b4526', [0.08, 3.65, -0.14], 0.14)]),
    risu: fuse([0, 1, 2, 3, 4, 5].map(i => ({ geo: CONE, color: i % 2 ? '#8a6c48' : '#a3835a', at: [Math.sin(i) * 0.2, 0.32, Math.cos(i) * 0.2], size: [0.025, 0.8, 0.025], rot: [Math.cos(i) * 0.65, 0, -Math.sin(i) * 0.65] }))),
    aivokoralli: fuse([lump('#e08a9a', [0, 0.2, 0], [0.7, 0.52, 0.66]), lump('#c86f9a', [0.5, 0.1, 0.3], [0.36, 0.3, 0.36])]),
    sarvikoralli: fuse([...Array(9)].map((_, i) => ({ geo: CONE, color: i % 2 ? '#ffb347' : '#ffd07a', at: [Math.sin(i * 2.4) * 0.2, 0.42, Math.cos(i * 2.4) * 0.2], size: [0.09, 1, 0.09], rot: [Math.cos(i * 2.4) * 0.55, 0, -Math.sin(i * 2.4) * 0.55] }))),
    viuhka: fuse([stem('#8a3a8c', 0, 0.15, 0, 0.06, 0.4), { geo: new T.CylinderGeometry(0.62, 0.62, 0.05, 14), color: '#b04ac0', at: [0, 0.82, 0], rot: [Math.PI / 2, 0, 0] }, ...[-1, 0, 1].map(i => stem('#7a2f86', i * 0.16, 0.7, 0, 0.035, 1.1, [0, 0, -i * 0.35]))]),
    putki: fuse([[0, 0, 1.1], [0.24, 0.1, 0.8], [-0.2, 0.14, 0.65], [0.04, -0.24, 0.9]].flatMap(([x, z, h]) => [{ geo: new T.CylinderGeometry(1.15, 0.85, 1, 9), color: '#4fb0c8', at: [x, h / 2, z], size: [0.12, h, 0.12] }, { geo: new T.CylinderGeometry(1, 1, 0.02, 9), color: '#1d4f66', at: [x, h + 0.005, z], size: [0.1, 1, 0.1] }])),
    jaa: fuse([lump('#dff1fb', [0, 0.35, 0], [0.8, 0.75, 0.65], [0.3, 0.5, 0.2]), lump('#bfe0f2', [0.5, 0.2, 0.25], [0.45, 0.5, 0.4], [0.9, 0.2, 0])]),
    jaavuori: fuse([lump('#eaf7ff', [0, 2, 0], [6, 7, 5], [0.2, 0.6, 0.3]), lump('#cfeafa', [5, 0.5, 1], [4, 4.5, 3.6], [0.7, 0.2, 0.1]), lump('#d9f0fd', [-4.5, 0.4, -1], [3.6, 3.4, 3.4], [0.3, 1.2, 0])]),
    vuokko: fuse([...Array(26)].map((_, i) => { const r = 0.06 * Math.sqrt(i), a = i * 2.4; return { geo: CONE, color: i % 3 ? '#c77fd0' : '#f2b6e6', at: [Math.sin(a) * r, 0.17, Math.cos(a) * r], size: [0.026, 0.36, 0.026], rot: [Math.cos(a) * r * 2.4, 0, -Math.sin(a) * r * 2.4] }; })),
    kelo: fuse([stem('#8a7458', 0, 1.1, 0, 0.13, 2.2), stem('#8a7458', 0.45, 1.75, 0, 0.05, 1, [0, 0, -1])]),
    heina: c => fuse(blades(c)),
  };
}

window.THREE_LIB.then(T => {
  const el = document.getElementById('g');
  let rd;
  try { rd = new T.WebGLRenderer({ canvas: el, antialias: true, reversedDepthBuffer: true }); } catch (e) { G3D.failed = true; return; }
  let pr = Math.min(devicePixelRatio || 1, 2);
  rd.setPixelRatio(pr); rd.shadowMap.enabled = true; rd.shadowMap.type = T.PCFShadowMap;
  // near 0.2: a clownfish is photographed from under half a metre.
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(70, 1, 0.2, 420);
  scene.background = new T.Color('#cfeaff'); scene.fog = new T.Fog('#cfeaff', 30, 150);
  const hemi = new T.HemisphereLight('#ffffff', '#93a872', 2), sun = new T.DirectionalLight('#fff0cf', 2.4);
  sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.05;
  Object.assign(sun.shadow.camera, { left: -20, right: 20, top: 20, bottom: -20, near: 1, far: 80 });
  scene.add(hemi, sun, sun.target);
  const gfx = window.AiPelitGrafiikka ? AiPelitGrafiikka.setup(T, rd, scene, { zenith: '#5aa2e6', clouds: 1, sun: new T.Vector3(-0.5, 0.6, -0.4) }) : null;
  const Z = makeZoo(T), SHAPES = plantShapes(T, Z), plain = new T.MeshLambertMaterial({ vertexColors: true });
  const up = new T.Vector3(0, 1, 0), M = new T.Matrix4(), Q = new T.Quaternion(), P = new T.Vector3(), S = new T.Vector3(), C = new T.Color();

  // ---- The land of one trip ----
  let set = null;
  function land(g) {
    if (set) { scene.remove(set.all); set.own.forEach(o => o.dispose()); }
    const all = new T.Group(), own = [], place = g.place, R = rng(g.seed + 9), keep = o => (own.push(o), o);
    scene.fog.color.set(place.sky); scene.background.set(place.sky); [scene.fog.near, scene.fog.far] = place.fog;
    sun.color.set(place.sun[0]); sun.intensity = place.sun[1]; hemi.color.set(place.hemi[0]); hemi.groundColor.set(place.hemi[1]); hemi.intensity = place.hemi[2];
    if (gfx) gfx.set({ zenith: place.zenith, clouds: place.under ? 0 : 1, sun: new T.Vector3(...place.sun[2]).normalize() });
    // Rings that widen with distance: fine where one walks, coarse in the hills.
    const rings = [0]; for (let r = 0; r < 190;) { r += r < 56 ? 1.6 : 2 + (r - 56) * 0.16; rings.push(r); }
    const seg = 110, pos = [], col = [], idx = [], low = new T.Color(place.ground[0]), high = new T.Color(place.ground[1]), odd = new T.Color(place.ground[2]), wet = new T.Color(place.ground[0]).multiplyScalar(0.62);
    rings.forEach((r, i) => { for (let s = 0; s < seg; s++) {
      const a = s / seg * TAU, x = Math.sin(a) * r, z = Math.cos(a) * r, y = g.h(x, z), patch = Math.sin(x * 0.31 + z * 0.17) * Math.sin(z * 0.27 - x * 0.11 + 2);
      C.copy(low).lerp(high, clamp((y - 0.5) / place.hills + patch * 0.25, 0, 1)).lerp(odd, patch > 0.35 ? 0.7 : 0); if (y < 0.2 && !place.under) C.lerp(wet, smooth(0.35, -0.3, y)); C.multiplyScalar(0.95 + R() * 0.1);
      pos.push(x, y, z); col.push(C.r, C.g, C.b);
      if (i < rings.length - 1) { const q = i * seg + s, r2 = i * seg + (s + 1) % seg; idx.push(q, q + seg, r2, r2, q + seg, r2 + seg); }
    } });
    const geo = keep(new T.BufferGeometry()); geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new T.Float32BufferAttribute(col, 3)); geo.setIndex(idx); geo.computeVertexNormals();
    const ground = new T.Mesh(geo, plain); ground.receiveShadow = true; all.add(ground);
    let water = null;
    if (place.water) {   // the sea and the ponds, and the bright surface seen from below
      water = new T.Mesh(keep(new T.PlaneGeometry(420, 420)), keep(place.under ? new T.MeshBasicMaterial({ color: place.water, transparent: true, opacity: 0.55, side: T.DoubleSide }) : new T.MeshPhongMaterial({ color: place.water, transparent: true, opacity: 0.84, shininess: 90, specular: '#a8b8c0' })));
      water.rotation.x = -Math.PI / 2; water.position.y = place.under || 0; all.add(water);
    }
    // Everything that grows, in squares of 40 metres so that the ones behind the back are not drawn.
    const lots = new Map(), put = (kind, x, z, s, yaw, shape) => { const key = kind + Math.floor(x / 40) + ',' + Math.floor(z / 40); if (!lots.has(key)) lots.set(key, { kind, shape, list: [] }); lots.get(key).list.push([x, z, s, yaw]); };
    for (const p of g.plants) put(p.kind, p.x, p.z, p.s, p.yaw, SHAPES[p.kind]);
    if (place.grass) { const tuft = keep(SHAPES.heina(place.grass[0])); for (let i = 0; i < 900; i++) { const a = R() * TAU, r = Math.sqrt(R()) * 58, x = Math.sin(a) * r, z = Math.cos(a) * r; if (g.h(x, z) > 0.25) put('heina', x, z, 0.18 + R() * 0.28, a, tuft); } for (const q of g.grass) for (let i = 0; i < q.r * q.r * 7; i++) { const a = R() * TAU, r = Math.sqrt(R()) * q.r; put('heina', q.x + Math.sin(a) * r, q.z + Math.cos(a) * r, 0.9 + R() * 0.6, a, tuft); } }
    for (const { kind, shape, list } of lots.values()) {
      const o = keep(new T.InstancedMesh(shape, plain, list.length)), tint = new T.Color(place.tint?.[kind] || '#ffffff');
      list.forEach(([x, z, s, yaw], i) => { o.setMatrixAt(i, M.compose(P.set(x, kind === 'jaavuori' ? -1 : g.h(x, z) - 0.06, z), Q.setFromAxisAngle(up, yaw), S.set(s, s, s))); o.setColorAt(i, C.copy(tint).multiplyScalar(0.86 + R() * 0.22)); });
      o.castShadow = kind !== 'heina' && kind !== 'jaavuori'; all.add(o);
    }
    let motes = null;
    if (place.under || place.id === 'etelamanner' || place.id === 'sademetsa') {   // plankton, snow, or specks in the sunlight
      const n = place.under ? 260 : 160, at = []; for (let i = 0; i < n * 3; i++) at.push(R() * 24 - 12);
      const dust = keep(new T.BufferGeometry()); dust.setAttribute('position', new T.Float32BufferAttribute(at, 3));
      motes = new T.Points(dust, keep(new T.PointsMaterial({ color: place.id === 'sademetsa' ? '#fff3b0' : '#ffffff', size: 0.045, transparent: true, opacity: 0.7 }))); motes.frustumCulled = false; all.add(motes);
    }
    const beasts = g.beasts.map(q => { const J = Z.make(q.id); all.add(J.root); return J; });
    scene.add(all); set = { g, all, own, beasts, water, motes };
  }

  // A slow phone: the graphics library steps itself down first; then no shadows, then fewer pixels.
  let tT = 0, tN = 0, warm = false, tuned = false;
  function tune(dt) {
    if (tuned || dt <= 0) return;
    if (gfx && gfx.tier() < 3) { tT = tN = 0; warm = false; return; }
    tT += dt; tN++; if (tT < 2) return;
    const fps = tN / tT; tT = tN = 0;
    if (!warm) { warm = true; return; }
    if (fps > 45) return;
    warm = false;
    if (rd.shadowMap.enabled) { sun.castShadow = false; rd.shadowMap.enabled = false; scene.traverse(o => { if (o.material) o.material.needsUpdate = true; }); } else { pr = pr > 1.5 ? 1.5 : pr > 1.25 ? 1.25 : 1; tuned = pr === 1; rd.setPixelRatio(pr); G3D.resize(); }
  }
  let w = 1, h = 1, prev = 0;
  G3D.resize = () => { w = el.clientWidth || innerWidth; h = el.clientHeight || innerHeight; rd.setSize(w, h, false); cam.aspect = w / h; };
  // view: where the photographer looks from. side: the frame's side in pixels, which with view.zoom sets the lens. menu: the camera drifts over the land.
  G3D.draw = (g, view, side, clock, menu) => {
    const dt = clamp(clock - prev, 0, 0.1); prev = clock;
    if (!set || set.g !== g) land(g);
    if (menu) {
      const a = clock * 0.05, r = g.place.under ? 7 : 13, q = g.beasts[0], high = g.place.under ? 1.5 : 3;
      cam.fov = 60; cam.position.set(q.x + Math.sin(a) * r, 0, q.z + Math.cos(a) * r); cam.position.y = Math.max(g.h(cam.position.x, cam.position.z), q.y) + high; cam.lookAt(q.x, q.y + 1, q.z);
    } else {
      tune(dt);
      cam.fov = 2 * Math.atan(h / 2 / (FOCAL * side * view.zoom)) * 180 / Math.PI;
      // Only the thumb turns the view: no step bob, no sway (#709).
      cam.position.set(view.x, view.y, view.z); cam.rotation.set(view.pitch, view.yaw, 0, 'YXZ');
    }
    cam.updateProjectionMatrix();
    const ahead = menu ? 0 : 12; sun.target.position.set(cam.position.x - Math.sin(view.yaw) * ahead, 0, cam.position.z - Math.cos(view.yaw) * ahead);
    sun.position.set(...g.place.sun[2]).normalize().multiplyScalar(38).add(sun.target.position);
    set.beasts.forEach((J, i) => Z.pose(J, g.beasts[i], clock, dt, menu ? null : g));
    if (set.water && !g.place.under) set.water.position.y = Math.sin(clock * 0.8) * 0.03;
    if (set.motes) { const m = set.motes.position; m.set(cam.position.x, cam.position.y + (g.place.id === 'etelamanner' ? 2 - clock * 0.9 % 4 : Math.sin(clock * 0.3)), cam.position.z); }
    rd.info.reset(); rd.render(scene, cam);
  };
  // The middle of what was just drawn, as the photo. Call it right after draw(), before the browser shows the frame.
  G3D.photo = (side, size) => {
    const c = document.createElement('canvas'), k = el.width / w; c.width = c.height = size;
    c.getContext('2d').drawImage(el, (w - side) / 2 * k, (h - side) / 2 * k, side * k, side * k, 0, 0, size, size);
    return c;
  };
  // A small portrait of every animal on a clear ground, drawn once for the lists.
  G3D.portraits = (ids, size) => {
    const stage = new T.Scene(), c2 = new T.PerspectiveCamera(26, 1, 0.05, 100), out = {}, rt = new T.WebGLRenderTarget(size, size, { samples: 4 }), px = new Uint8Array(size * size * 4), old = rd.getClearAlpha();
    rt.texture.colorSpace = T.SRGBColorSpace; stage.add(new T.HemisphereLight('#ffffff', '#98a088', 2.4)); const l = new T.DirectionalLight('#fff4dc', 2.2); l.position.set(3, 5, 4); stage.add(l);
    rd.setClearAlpha(0);
    for (const id of ids) {
      const J = Z.make(id), A = ANIMALS[id], q = { A, x: 0, y: 0, z: 0, yaw: 0.85, act: 'idle', t: 0, alarm: 0, go: 0, way: 0, home: [0, 0], eat: false };
      stage.add(J.root); Z.pose(J, q, 0, 1, null); J.root.updateMatrixWorld(true);
      const b = new T.Box3().setFromObject(J.root), mid = b.getCenter(new T.Vector3()), r = b.getSize(new T.Vector3()).length() / 2;
      c2.position.copy(mid).add(new T.Vector3(0, r * 0.5, r * 4.1)); c2.lookAt(mid);
      rd.setRenderTarget(rt); rd.clear(); rd.render(stage, c2); rd.readRenderTargetPixels(rt, 0, 0, size, size, px); stage.remove(J.root);
      const c = document.createElement('canvas'); c.width = c.height = size; const x = c.getContext('2d'), im = x.createImageData(size, size);
      for (let y = 0; y < size; y++) im.data.set(px.subarray((size - 1 - y) * size * 4, (size - y) * size * 4), y * size * 4);
      x.putImageData(im, 0, 0);
      // Cut to the animal itself, so that a long one and a round one fill their cards alike.
      let x0 = size, x1 = 0, y0 = size, y1 = 0; for (let i = 3; i < im.data.length; i += 4) if (im.data[i] > 40) { const u = (i >> 2) % size, v = (i >> 2) / size | 0; x0 = Math.min(x0, u); x1 = Math.max(x1, u); y0 = Math.min(y0, v); y1 = Math.max(y1, v); }
      const k = Math.max(x1 - x0, y1 - y0) + 4, c3 = document.createElement('canvas'); c3.width = c3.height = 112; c3.getContext('2d').drawImage(c, (x0 + x1 - k) / 2, (y0 + y1 - k) / 2, k, k, 0, 0, 112, 112); out[id] = c3.toDataURL();
    }
    rd.setRenderTarget(null); rd.setClearAlpha(old); rt.dispose();
    return out;
  };
  G3D.resize(); G3D.cam = cam; G3D.gfx = gfx; rd.info.autoReset = false; G3D.info = () => rd.info.render; G3D.ready = true;
}).catch(e => { console.error(e); G3D.failed = true; });
