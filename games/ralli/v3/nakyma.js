// Ralli v1 (#784): the stage drawn in 3D with the site's shared three.js (#99): the road, the
// ground, the forest and the weather. The car's inside is in ohjaamo.js, its outside in auto.js. index.html imports the
// library and calls initView(). Nothing here changes the run.
'use strict';

let THREE = null, V = null, no3d = false;
const LOOK = {
  sora: { fog: '#c3d3dc', zenith: '#4f8fce', near: 60, far: 430, sky: 0xdcebff, land: 0x6a6a48, amb: 1.25, sun: 0xffe2b0, bright: 2.5, from: [0.62, 0.62, 0.35], grass: [0x5d7434, 0x7c8b45, 0x4a5f30], clouds: 0.8 },
  yo: { fog: '#070a10', zenith: '#04060b', near: 15, far: 170, sky: 0x35425a, land: 0x0c0e10, amb: 0.6, sun: 0x5a6f95, bright: 0, from: [0.3, 0.8, 0.4], grass: [0x46552f, 0x58643a, 0x36452a], clouds: 0, dark: true },
  lumi: { fog: '#d3c9d3', zenith: '#6f93c4', near: 50, far: 380, sky: 0xc3d4f4, land: 0x9aa6bd, amb: 1.25, sun: 0xffc59a, bright: 1.9, from: [-0.75, 0.3, -0.35], grass: [0xeef2fa, 0xf7f9fd, 0xe0e8f4], clouds: 0.35 },
};

function initView() {
  const renderer = new THREE.WebGLRenderer({ canvas: $('c'), antialias: true, powerPreference: 'high-performance', reversedDepthBuffer: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(54, 1, 0.3, 900);
  scene.background = new THREE.Color('#c3d3dc'); scene.fog = new THREE.Fog(0xc3d3dc, 60, 430);
  const sky = new THREE.HemisphereLight(0xffffff, 0x666666, 1), sun = new THREE.DirectionalLight(0xffffff, 2);
  sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -0.0015; sun.shadow.normalBias = 0.3;
  Object.assign(sun.shadow.camera, { left: -34, right: 34, top: 34, bottom: -34, near: 1, far: 160 });
  // The rally car's lamps: a long narrow beam and a wide one that shows the sides of a corner.
  const beam = new THREE.SpotLight(0xfff1d6, 0, 190, 0.3, 0.7, 1), flood = new THREE.SpotLight(0xffe9c8, 0, 75, 0.95, 0.8, 1);
  scene.add(sky, sun, sun.target, beam, beam.target, flood, flood.target);
  V = { renderer, scene, camera, sky, sun, beam, flood, world: null, w: 0, h: 0, eyeY: 0, tilt: 0, slow: 0, frames: [], pics: {}, behind: false, tail: null, gone: new Set(), stands: new Map() };
  V.gfx = window.AiPelitGrafiikka ? AiPelitGrafiikka.setup(THREE, renderer, scene, { bloom: false }) : null;
  V.cab = buildCab(); V.auto = buildAuto();
  // The dashboard and the roof hide half of an upright picture. These two plates, drawn first and
  // a little inside their edges, keep the phone from painting forest behind them.
  const plate = new THREE.BufferGeometry(), at = [];
  for (const [l, r, b, t] of [[-0.3, 0.85, -2, -0.197], [-0.44, 1.7, 0.465, 2]]) at.push(l, b, -1, r, b, -1, r, t, -1, l, b, -1, r, t, -1, l, t, -1);
  plate.setAttribute('position', new THREE.Float32BufferAttribute(at.map(v => v / 2), 3));
  V.plates = new THREE.Mesh(plate, new THREE.MeshBasicMaterial({ color: 0, fog: false })); V.plates.renderOrder = -10; V.plates.frustumCulled = false;
  camera.add(V.plates); scene.add(camera);
}
const pic = (name, make) => V.pics[name] || (V.pics[name] = make());

// A sheet of rows x cols points: at(i, j) gives [x, y, z], also one step outside the sheet, so two
// sheets side by side share their light.
function sheet(rows, cols, at, colour, uv, material) {
  const n = rows * cols, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3), tex = new Float32Array(n * 2), ids = [];
  const a = new THREE.Vector3(), b = new THREE.Vector3();
  for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
    const k = i * cols + j, p = at(i, j), n0 = at(i + 1, j), n1 = at(i - 1, j), m0 = at(i, j + 1), m1 = at(i, j - 1);
    pos.set(p, k * 3);
    a.set(n0[0] - n1[0], n0[1] - n1[1], n0[2] - n1[2]); b.set(m0[0] - m1[0], m0[1] - m1[1], m0[2] - m1[2]); a.cross(b); if (a.y < 0) a.negate();
    if (a.lengthSq() < 1e-9) a.set(0, 1, 0); a.normalize();   // inside a hairpin the points lie on each other
    // The shared graphics light up steep edges, which would make the ditches glow at night.
    if (V.look.dark) { a.y = a.y * 4 + 0.01; a.normalize(); }
    nor.set([a.x, a.y, a.z], k * 3); col.set(colour(i, j), k * 3); tex.set(uv(i, j, p), k * 2);
    if (i < rows - 1 && j < cols - 1) ids.push(k, k + 1, k + cols, k + 1, k + cols + 1, k + cols);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.BufferAttribute(tex, 2)); g.setIndex(ids);
  const m = new THREE.Mesh(g, material); m.receiveShadow = true; return m;
}
// Flat pictures standing up, crossed, one metre high and `wide` across, lit from above.
function crossed(wide, count) {
  const g = new THREE.BufferGeometry(), pos = [], nor = [], uv = [], ids = [];
  for (let i = 0; i < count; i++) {
    const a = Math.PI * i / count, x = Math.cos(a) * wide / 2, z = Math.sin(a) * wide / 2, k = i * 4;
    pos.push(-x, 0, -z, x, 0, z, x, 1, z, -x, 1, -z); uv.push(0, 0, 1, 0, 1, 1, 0, 1);
    for (const s of [-1, 1, 1, -1]) nor.push(x * s * 0.9 / wide, 0.85, z * s * 0.9 / wide);
    // Both sides, with the same light on each: turning the light round would make every second tree grey.
    ids.push(k, k + 1, k + 2, k, k + 2, k + 3, k + 2, k + 1, k, k + 3, k + 2, k);
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ids);
  return g;
}
const cut = (map, extra) => new THREE.MeshLambertMaterial({ map, alphaTest: 0.4, ...extra });

const PART = 48;   // road samples in one piece of the world: 96 m, drawn or skipped whole
function buildWorld(stage) {
  if (V.world) { V.scene.remove(V.world); V.world.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); if (o.material && !o.material.userData.keep) o.material.dispose(); }); }
  const id = stage.def.id, look = LOOK[id], world = new THREE.Group(), half = stage.def.half, pts = stage.pts, roll = dice(stage.def.seed + 1);
  V.world = world; V.stage = stage; V.look = look; V.scene.add(world); V.gone = new Set(); V.stands = new Map(); clearDust();
  V.scene.background.set(look.fog); V.scene.fog.color.set(look.fog); V.scene.fog.near = look.near; V.scene.fog.far = look.far;
  V.sky.color.set(look.sky); V.sky.groundColor.set(look.land); V.sky.intensity = look.amb;
  V.sun.color.set(look.sun); V.sun.intensity = look.bright; V.sun.castShadow = id !== 'yo' && V.slow < 3; V.sun.visible = id !== 'yo';
  V.beam.intensity = id === 'yo' ? 420 : 0; V.flood.intensity = id === 'yo' ? 120 : 0;
  if (V.gfx) V.gfx.set({ zenith: look.zenith, clouds: look.clouds, sun: new THREE.Vector3(...look.from) });

  const roadMat = new THREE.MeshLambertMaterial({ map: pic('road-' + id, () => texture(roadPicture(id), true)), vertexColors: true });
  const landMat = new THREE.MeshLambertMaterial({ map: pic('land-' + (id === 'lumi'), () => texture(groundPicture(id), true)), vertexColors: true });
  const tones = look.grass.map(c => new THREE.Color(c)), mud = new THREE.Color(id === 'yo' ? 0x4a4038 : 0x8a7658), snowEdge = new THREE.Color(0xd8e0ec), tmp = new THREE.Color();
  // Meadow, moss and dry patches; bare soil in the ditch.
  const landTone = (x, z, d) => {
    const n = noise(x / 14, z / 14) * 0.5 + 0.5, m = noise(x / 5 + 40, z / 5) * 0.5 + 0.5;
    tmp.copy(tones[0]).lerp(tones[1], n).lerp(tones[2], m * 0.6);
    if (d < 2.4) tmp.lerp(id === 'lumi' ? snowEdge : mud, (1 - smooth(0.3, 2.4, d)) * 0.85);
    return [tmp.r, tmp.g, tmp.b];
  };

  // ---- The road and its sides, 7 m past each edge ----
  const WIDE = half + 7, roadAcross = [-half - SHOULDER, -half, -half * 0.5, 0, half * 0.5, half, half + SHOULDER];
  const sideAcross = [SHOULDER, 1, DITCH, 2.4, BANK, 4.8, 7, 7.3].map(v => half + v);
  const spot = (i, lat, drop) => {
    const p = pts[clamp(i, 0, pts.length - 1)], over = i < 0 ? i * STEP : i >= pts.length ? (i - pts.length + 1) * STEP : 0;
    const inner = p.k && Math.sign(p.k) === Math.sign(lat) ? Math.max(half + 1, 1 / Math.abs(p.k) - 0.6) : 99, l = Math.sign(lat) * Math.min(Math.abs(lat), inner);
    const x = p.x + p.rx * l + Math.sin(p.h) * over, z = p.z + p.rz * l - Math.cos(p.h) * over;
    return [x, stage.height(x, z, { lat: l, y: p.y }) - (drop || 0), z];
  };
  for (let from = 0; from < pts.length - 1; from += PART) {
    const rows = Math.min(PART + 1, pts.length - from);
    world.add(sheet(rows, 7, (i, j) => spot(from + i, j < 0 ? -half - 1 : j > 6 ? half + 1 : roadAcross[j]),
      (i, j) => { const v = j === 0 || j === 6 ? 0.72 : 1; return [v, v, v]; }, (i, j) => [0.5 + roadAcross[j] / (2 * half + 0.9), (from + i) * STEP / 8], roadMat));
    for (const side of [-1, 1]) world.add(sheet(rows, 8, (i, j) => spot(from + i, side * (j < 0 ? half : sideAcross[Math.min(j, 7)]), j >= 7 ? 1.6 : 0),
      (i, j) => { const p = spot(from + i, side * sideAcross[j]); return landTone(p[0], p[2], sideAcross[j] - half); }, (i, j, p) => [p[0] / 5, p[2] / 5], landMat));
  }

  // ---- The land around, a coarse sheet that dips under the road's own ----
  const CELL = 6, BIG = 14, heights = new Map(), wanted = new Set();
  const land = (a, b) => {
    const k = a * 65536 + b; let v = heights.get(k);
    if (v === undefined) {
      const x = a * CELL, z = b * CELL, g = stage.ground(x, z), lat = g.at ? Math.abs(g.at.lat) : 99;
      v = g.y - 2.2 * (1 - smooth(WIDE - 2.5, WIDE + 1.5, lat)); heights.set(k, v);
    }
    return v;
  };
  for (const p of pts) for (const dx of [-84, 0, 84]) for (const dz of [-84, 0, 84]) wanted.add(Math.floor((p.x + dx) / CELL / BIG) + ',' + Math.floor((p.z + dz) / CELL / BIG));
  for (const w of wanted) {
    const [a, b] = w.split(',').map(Number), ax = a * BIG, bz = b * BIG;
    world.add(sheet(BIG + 1, BIG + 1, (i, j) => [(ax + i) * CELL, land(ax + i, bz + j), (bz + j) * CELL],
      (i, j) => landTone((ax + i) * CELL, (bz + j) * CELL, 9), (i, j, p) => [p[0] / 5, p[2] / 5], landMat));
  }

  // ---- The forest ----
  const snow = stage.snow, dummy = new THREE.Object3D(), shade = new THREE.Color();
  const kinds = [
    [pic('tree3', () => crossed(0.52, 3)), cut(pic('spruce' + snow, () => texture(needleTree(snow, false))))],
    [pic('tree2', () => crossed(0.58, 3)), cut(pic('birch' + snow, () => texture(birchTree(snow))))],
    [pic('tree3', () => crossed(0.52, 3)), cut(pic('pine' + snow, () => texture(needleTree(snow, true))))],
    [pic('stone', () => new THREE.DodecahedronGeometry(1, 1)), new THREE.MeshLambertMaterial({ color: 0x77756f })],
  ];
  const plant = (list, geo, mat, set, shadows) => {
    if (!list.length) return;
    const m = new THREE.InstancedMesh(geo.clone(), mat, list.length);
    list.forEach((t, i) => { set(t, i); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix); m.setColorAt(i, shade); if (t.solid) V.stands.set(t.solid, { mesh: m, i }); });
    m.castShadow = shadows; m.computeBoundingSphere(); world.add(m); return m;
  };
  const trees = stage.solids.map(t => ({ ...t, solid: t, y: stage.ground(t.x, t.z).y }));
  // Two more rows far out, only to look at: they close the view where the land ends.
  for (let i = 0; i < pts.length; i += 3) for (const side of [-1, 1]) {
    const p = pts[i], out = 74 + roll() * 26, x = p.x + p.rx * side * out, z = p.z + p.rz * side * out, j = stage.nearest(x, z, 6);
    if (j >= 0 && Math.hypot(pts[j].x - x, pts[j].z - z) < 55) continue;
    trees.push({ x, z, i, y: stage.ground(x, z).y - 0.5, type: roll() < 0.75 ? 0 : 2, size: 11 + roll() * 8, turn: roll() * 6 });
  }
  for (let part = 0; part * PART < pts.length; part++) kinds.forEach(([geo, mat], type) => plant(trees.filter(t => t.type === type && Math.floor(t.i / PART) === part), geo, mat, t => {
    dummy.position.set(t.x, t.y - 0.12, t.z); dummy.rotation.set(0, t.turn, 0);
    if (type === 3) dummy.scale.set(t.size, t.size * 0.75, t.size * 1.1); else dummy.scale.set(t.size, t.size, t.size);
    const v = 0.78 + (t.turn * 7.3 % 1) * 0.34; shade.setRGB(v, v, v * (type === 0 ? 0.96 : 1));
  }, true));

  // ---- Grass on the banks (dry stalks in the snow), and snow poles in winter ----
  const grass = pic('grass', () => crossed(2.1, 2)), grassMat = cut(pic('grass-' + snow, () => texture(grassPicture(id)))), tufts = [], poles = [];
  for (let i = 0; i < pts.length; i++) for (const side of [-1, 1]) {
    for (let n = 0; n < (snow ? 1 : 3); n++) if (roll() < (snow ? 0.16 : 0.85)) {
      const lat = side * (half + 1.6 + roll() * roll() * 6), s = spot(i, lat), size = 0.35 + roll() * 0.5; tufts.push({ i, x: s[0] + roll(), y: s[1] - 0.04, z: s[2] + roll(), size, turn: roll() * 6 });
    }
    if (snow && i % 20 === 0) { const s = spot(i, side * (half + 1.1)); poles.push({ i, x: s[0], y: s[1], z: s[2], lean: roll() * 0.16 - 0.08 }); }
  }
  for (let part = 0; part * PART < pts.length; part++) plant(tufts.filter(t => Math.floor(t.i / PART) === part), grass, grassMat, t => {
    dummy.position.set(t.x, t.y, t.z); dummy.rotation.set(0, t.turn, 0); dummy.scale.set(t.size, t.size, t.size); const v = 0.75 + t.size * 0.35; shade.setRGB(v, v, v);
  }, false);
  plant(poles, new THREE.CylinderGeometry(0.025, 0.03, 1.9, 5), new THREE.MeshLambertMaterial({ color: 0xff7a2a, emissive: 0x3a1200 }), t => { dummy.position.set(t.x, t.y + 0.75, t.z); dummy.rotation.set(t.lean, 0, t.lean); dummy.scale.set(1, 1, 1); shade.setRGB(1, 1, 1); }, true);

  // ---- The start and the finish, barns and hay bales on the open fields ----
  const box = (w, h, d, colour, x, y, z, to, map) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshLambertMaterial(map ? { map, emissive: 0x222222 } : { color: colour })); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; to.add(m); return m; };
  const arch = (s, text, colour) => {
    const p = pts[Math.round(s / STEP)], g = new THREE.Group(); g.position.set(p.x, p.y, p.z); g.rotation.y = -p.h;
    for (const side of [-1, 1]) box(0.5, 4.6, 0.5, colour, side * (half + 1.5), 2.1, 0, g);
    box(2 * half + 3.5, 0.95, 0.5, colour, 0, 4.7, 0, g);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(2 * half + 1, 0.85), new THREE.MeshBasicMaterial({ map: pic('sign-' + text, () => texture(signPicture(text, '#ffffff', '#15181c'))) })); sign.position.set(0, 4.7, 0.27); g.add(sign);
    world.add(g);
  };
  arch(stage.start + 8, 'LÄHTÖ', 0x1f4fb8); arch(stage.finish, 'MAALI', 0xc23b22);
  for (const [a, b] of stage.def.open) for (let s = a + 30, n = 0; s < b - 10; s += 46, n++) {
    const p = pts[Math.round(s / STEP)], side = n % 2 ? 1 : -1, out = n % 3 === 0 ? 30 : 20, g = new THREE.Group(), x = p.x + p.rx * side * out, z = p.z + p.rz * side * out, near = pts[stage.nearest(x, z, 3)];
    if (near && Math.hypot(near.x - x, near.z - z) < half + 8) continue;
    g.position.set(x, stage.ground(x, z).y, z); g.rotation.y = -p.h + n;
    if (n % 3 === 0) {
      box(7, 3.4, 9, 0x8e2f24, 0, 1.4, 0, g);
      for (const c of [-1, 1]) { const r = box(4.4, 0.16, 9.8, snow ? 0xf2f5fa : 0x43403e, c * 1.85, 3.95, 0, g); r.rotation.z = -c * 0.5; box(0.18, 3.4, 0.18, 0xf0ede6, c * 3.5, 1.4, 4.5, g); }
      box(2.2, 2.3, 0.1, 0xf0ede6, 0, 1, 4.52, g); box(2, 2.1, 0.12, 0x5a211a, 0, 0.95, 4.54, g);
    } else for (let k = 0; k < 3; k++) { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.65, 1.2, 14).rotateZ(Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0xeef0ee })); m.position.set(k * 1.7 - 1.7, 0.55, (k % 2) * 0.8); m.castShadow = true; g.add(m); }
    world.add(g);
  }

  // ---- Rain or snow in the air round the car ----
  V.fall = null;
  if (id !== 'sora') {
    const n = id === 'yo' ? 700 : 420, pos = new Float32Array(n * 6), at = [];
    for (let i = 0; i < n; i++) at.push([roll() * 36 - 18, roll() * 14 - 4, roll() * 36 - 18]);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    const m = id === 'yo' ? new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xaab8cc, transparent: true, opacity: 0.32 })) : new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8 }));
    m.frustumCulled = false; world.add(m); V.fall = { mesh: m, at, down: id === 'yo' ? 9 : 1.3, streak: id === 'yo' ? 0.045 : 0.012 };
  }
  buildCrowd(stage, world, id);
  V.eyeY = null; cabFor(id); autoFor(id);
}

function moveFall(dt, c, eye) {
  const f = V.fall; if (!f) return;
  const p = f.mesh.geometry.attributes.position, a = p.array, sin = Math.sin(c.h), cos = Math.cos(c.h);
  const wx = c.vx * sin + c.vy * cos, wz = -c.vx * cos + c.vy * sin, wrap = (v, r) => ((v + r) % (2 * r) + 2 * r) % (2 * r) - r;
  f.at.forEach((q, i) => {
    q[0] = wrap(q[0] - wx * dt, 18); q[2] = wrap(q[2] - wz * dt, 18); q[1] = wrap(q[1] - f.down * dt - 3, 7) + 3;
    // Nothing falls inside the car.
    const inside = Math.abs(q[0]) < 1.6 && Math.abs(q[2]) < 1.6 ? 40 : 0;
    a.set([eye.x + q[0], eye.y + q[1] + inside, eye.z + q[2], eye.x + q[0] + wx * f.streak, eye.y + q[1] + inside + f.down * f.streak, eye.z + q[2] + wz * f.streak], i * 6);
  });
  p.needsUpdate = true;
}

const EYE = { x: -0.36, y: 1.18, z: 0.1 };   // the driver's eyes, in the car
function fitView() {
  const w = V.renderer.domElement.clientWidth, h = V.renderer.domElement.clientHeight;
  if (!w || !h || (w === V.w && h === V.h)) return;
  V.w = w; V.h = h; V.renderer.setSize(w, h, false);
  for (const cam of [V.camera, V.cab.camera]) { cam.aspect = w / h; cam.fov = w > h ? 54 : 72; cam.updateProjectionMatrix(); }
}
// The picture turns only as the car does: it follows the road's slope softly and never leans,
// bobs or shakes (#709). Only the car's inside moves a little with the springs.
function drawView(c, dt, input, info) {
  fitView(); V.plates.visible = !V.behind; V.auto.root.visible = V.behind;
  const cam = V.camera, sin = Math.sin(c.h), cos = Math.cos(c.h);
  if (V.eyeY === null || Math.abs(V.eyeY - c.y) > 3) { V.eyeY = c.y; V.tilt = clamp(c.pitch, -0.3, 0.3); V.tail = null; clearDust(); }
  V.eyeY += (c.y - V.eyeY) * Math.min(1, dt * 14); V.tilt += (clamp(c.pitch, -0.3, 0.3) - V.tilt) * Math.min(1, dt * 5);
  if (V.behind) followCar(c, dt); else {
    cam.position.set(c.x + cos * EYE.x - sin * EYE.z, V.eyeY + EYE.y, c.z + sin * EYE.x + cos * EYE.z);
    cam.rotation.set(Math.atan(V.tilt) - 0.05, -c.h, 0, 'YXZ');
  }
  clearView(c); drawAuto(c, dt, input); drawCrowd(c, dt);
  const from = V.look.from, at = V.sun.target.position.set(c.x + sin * 22, c.y, c.z - cos * 22);
  V.sun.position.set(at.x + from[0] * 80, at.y + from[1] * 80, at.z + from[2] * 80);
  if (V.beam.intensity) for (const [l, far, up] of [[V.beam, 45, 0.4], [V.flood, 14, 0.1]]) {
    l.position.set(c.x + sin * 1.9, c.y + 0.95, c.z - cos * 1.9); l.target.position.set(c.x + sin * far, c.y + up + V.tilt * far, c.z - cos * far);
  }
  moveFall(dt, c, cam.position);
  V.renderer.autoClear = true; V.renderer.render(V.scene, cam);
  if (!V.behind) drawCab(c, dt, input, info);
  tune(dt);
}
// A slow phone is short of pixels: fewer of them first, then no shadows, then fewer again.
const STEPS = [2, 1.5, 1.15, 1.15, 0.85];
function tune(dt) {
  if (dt <= 0) return;
  // A second and a half of play, or two seconds on a phone too slow for so many frames.
  V.frames.push(dt); if (V.frames.length < 90 && V.frames.reduce((a, b) => a + b, 0) < 2) return;
  const mid = V.frames.sort((a, b) => a - b)[V.frames.length >> 1]; V.frames = [];
  if (mid < 1 / 42 || V.slow >= STEPS.length - 1) return;
  // Shadows cost the most (on a Huawei PRA-LX1 22 frames a second with them, 59 without), so a phone that is far behind drops them at once.
  V.slow = mid > 1 / 27 ? Math.max(3, V.slow + 1) : V.slow + 1; V.sun.castShadow = V.slow < 3 && V.stage.def.id !== 'yo';
  V.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, STEPS[V.slow])); V.w = 0;
}
