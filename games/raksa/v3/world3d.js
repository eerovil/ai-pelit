'use strict';
// Raksa v1 (#691): the plot, the building and the weather in 3D (three.js, the site's shared
// copy). It only reads the building (rules.js) and the job in hand (jobs.js). World units are
// metres: the lawn is y = 0, the building's middle x = z = 0, its ridge runs along x, +z is the
// front. `setCut(z)` saws the ground open along z: the soil's layers show on the cut.
let T3 = null, W3 = null;
const SKY = '#cfe0ea';

function init3d(T) {
  T3 = T;
  const canvas = document.getElementById('g');
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', reversedDepthBuffer: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.localClippingEnabled = true;
  const scene = new T.Scene();
  scene.background = new T.Color(SKY);
  scene.fog = new T.Fog(SKY, 22, 90);
  // near 0.3 m: the closest the camera comes to anything is the nail, 0.9 m away.
  const camera = new T.PerspectiveCamera(42, 1, 0.3);
  const hemi = new T.HemisphereLight(0xf4f8ff, 0x6b6a4c, 1.5);
  const sun = new T.DirectionalLight(0xfff0d4, 2.1);
  sun.position.set(6, 9, 7); sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.02;
  Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 1, far: 30 });
  scene.add(hemi, sun);
  const cutPlane = new T.Plane(new T.Vector3(0, 0, -1), 1000);   // keeps z <= constant
  W3 = { renderer, scene, camera, hemi, sun, canvas, cutPlane, ray: new T.Raycaster(), mats: {},
    plot: new T.Group(), base: new T.Group(), house: new T.Group(), props: new T.Group(), fx: new T.Group(),
    cam: { yaw: 0.6, pitch: 0.42, r: 4, x: 0, y: 1, z: 0 }, goal: null, inset: { top: 0, bottom: 0, left: 0, right: 0 },
    look: { lean: 0, sag: 0, heave: 0, sink: 0, twist: 0, snow: 0, frost: 0, water: 0, damp: 0, ice: 0, mould: 0, crack: 0, coldFloor: 0, coldWall: 0, rot: 0 }, samples: 0, elapsed: 0, tuned: 0 };
  W3.goal = { ...W3.cam };
  scene.add(W3.plot, W3.base, W3.house, W3.props, W3.fx);
  W3.gfx = window.AiPelitGrafiikka ? AiPelitGrafiikka.setup(T, renderer, scene, { zenith: '#6fa3d2', clouds: 0.5 }) : null;
  // The looks a season recolours (setSeason) exist before anything asks for them by name alone.
  mat('lawn', '#86ad63', { ground: true }); mat('bed', '#ffffff', { ground: true, vertexColors: true }); mat('floor', '#dcb57c');
  buildYard();
  new ResizeObserver(() => fit3d()).observe(canvas);
  fit3d();
}
function fit3d() {
  const c = W3.canvas, w = c.clientWidth || 1, h = c.clientHeight || 1;
  W3.renderer.setSize(w, h, false); W3.camera.aspect = w / h; wake();
}
// One material per look; `ground` ones are sawn by the cut.
function mat(name, color, opt = {}) {
  if (W3.mats[name]) return W3.mats[name];
  const { ground, ...rest } = opt;
  const m = new T3.MeshLambertMaterial({ color, ...rest });
  if (ground) { m.clippingPlanes = [W3.cutPlane]; m.clipShadows = true; }
  return (W3.mats[name] = m);
}
const WOOD = () => mat('wood', '#dcb57c'), WOOD2 = () => mat('wood2', '#c99a5c'), CONCRETE = () => mat('concrete', '#b9b9b4');
const STEEL = () => mat('steel', '#6d7780'), RED = () => mat('red', '#a5382c'), WHITE = () => mat('white', '#f2efe6');
function add(group, geo, material, x = 0, y = 0, z = 0, shadow = true) {
  const m = new T3.Mesh(geo, material);
  m.position.set(x, y, z); m.castShadow = shadow; m.receiveShadow = true; group.add(m);
  return m;
}
const box = (group, w, h, d, material, x, y, z) => add(group, new T3.BoxGeometry(w, h, d), material, x, y, z);
// A plank from a to b, its section t x t2.
function beam(group, a, b, t, t2, material) {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const m = add(group, new T3.BoxGeometry(t, len, t2), material, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
  m.quaternion.setFromUnitVectors(new T3.Vector3(0, 1, 0), new T3.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize());
  return m;
}
function clear(group) {
  for (const o of [...group.children]) {
    group.remove(o);
    o.traverse(x => { if (x.geometry) x.geometry.dispose(); if (x.isInstancedMesh) x.dispose(); if (x.userData.own) x.material.dispose(); });
  }
}
// Welds a group's still meshes into one per material: a frame of sticks in a few draw calls.
function bake(group) {
  const by = new Map(), inv = new T3.Matrix4(); group.updateMatrixWorld(true); inv.copy(group.matrixWorld).invert();
  group.traverse(o => { if (o.isMesh) { if (!by.has(o.material)) by.set(o.material, []); by.get(o.material).push(o); } });
  const out = [];
  for (const [material, list] of by) {
    const pos = [], nor = [], idx = [], v = new T3.Vector3(), M = new T3.Matrix4(), N = new T3.Matrix3();
    for (const o of list) {
      M.multiplyMatrices(inv, o.matrixWorld); N.getNormalMatrix(M);
      const p = o.geometry.attributes.position, n = o.geometry.attributes.normal, base = pos.length / 3;
      for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(M); pos.push(v.x, v.y, v.z); v.fromBufferAttribute(n, i).applyMatrix3(N).normalize(); nor.push(v.x, v.y, v.z); }
      if (o.geometry.index) for (const i of o.geometry.index.array) idx.push(base + i); else for (let i = 0; i < p.count; i++) idx.push(base + i);
    }
    const geo = new T3.BufferGeometry();
    geo.setAttribute('position', new T3.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new T3.Float32BufferAttribute(nor, 3)); geo.setIndex(idx);
    const m = new T3.Mesh(geo, material); m.castShadow = m.receiveShadow = true; out.push(m);
  }
  clear(group); if (out.length) group.add(...out);
}
const layer = (m, rank) => { if (W3.gfx) W3.gfx.layer(m, rank); return m; };

// --- The yard: hills, spruces, a fence. Built once -----------------------------------------------
function buildYard() {
  const g = new T3.Group(), rnd = seeded(4711); W3.scene.add(g); W3.yard = g;
  const green = [mat('spruce', '#3f6b41'), mat('spruce2', '#4d7a49')], trunk = mat('trunk', '#6d5138');
  const cone = new T3.ConeGeometry(1, 2.4, 7), stem = new T3.CylinderGeometry(0.14, 0.18, 1, 6);
  const trees = [];
  for (let i = 0; i < 46; i++) {
    const a = Math.PI * (0.92 + 1.16 * rnd()), r = 10 + rnd() * 17;     // behind and beside the plot
    trees.push([Math.cos(a) * r * 1.25, Math.sin(a) * r, 1 + rnd() * 0.9]);
  }
  for (const [k, geo, m] of [[0, cone, green[0]], [1, cone, green[1]], [2, stem, trunk]]) {
    const mesh = new T3.InstancedMesh(geo, m, trees.length), M = new T3.Matrix4();
    trees.forEach(([x, z, s], i) => {
      const y = k === 0 ? 1.9 * s : k === 1 ? 3.2 * s : 0.4 * s, f = k === 1 ? 0.68 : 1;
      mesh.setMatrixAt(i, M.makeScale(s * f, s * f, s * f).setPosition(x, y, z));
    });
    mesh.castShadow = false; g.add(mesh);
  }
  for (let i = 0; i < 4; i++) {
    const m = add(g, new T3.SphereGeometry(1, 20, 10), mat('hill', '#7c9c74'), -60 + i * 40, -3, -62 - (i % 2) * 10, false);
    m.scale.set(34, 10 + i % 3 * 3, 12);
  }
  const post = mat('fence', '#e8e2d2');
  for (let i = -7; i <= 7; i++) box(g, 0.09, 0.9, 0.09, post, i * 1.3, 0.45, -6.4);
  for (const y of [0.35, 0.7]) box(g, 18.4, 0.1, 0.03, post, 0, y, -6.33);
}

// --- The plot: the lawn round the pit, the pit's bed and the sawn face ---------------------------
const soilNoise = seeded(99);
const soilDots = Array.from({ length: 260 }, () => [soilNoise(), soilNoise(), soilNoise(), soilNoise()]);
function buildPlot(b, job) {
  clear(W3.plot);
  const def = BUILDINGS[b.id], { w, d } = plotOf(def);
  const dug = b.at > 0 || !!b.stages.maa, shape = new T3.Shape();
  shape.moveTo(-60, -60); shape.lineTo(60, -60); shape.lineTo(60, 60); shape.lineTo(-60, 60);
  const hole = new T3.Path(); hole.moveTo(-w / 2, -d / 2); hole.lineTo(w / 2, -d / 2); hole.lineTo(w / 2, d / 2); hole.lineTo(-w / 2, d / 2);
  if (dug) shape.holes.push(hole);
  const lawn = add(W3.plot, new T3.ShapeGeometry(shape), mat('lawn'), 0, 0, 0, false);
  lawn.rotation.x = -Math.PI / 2; W3.lawn = lawn;
  if (dug) {
    const deep = picked(b, 'maa', 'sora').size;
    const side = mat('soil', '#7a5638', { ground: true });
    for (const s of [-1, 1]) {
      box(W3.plot, 0.02, deep, d, side, s * (w / 2 + 0.01), -deep / 2 - 0.003, 0);
      box(W3.plot, w, deep, 0.02, side, 0, -deep / 2 - 0.003, s * (d / 2 + 0.01));
    }
    const nx = 26, nz = 20, geo = new T3.PlaneGeometry(w, d, nx - 1, nz - 1); geo.rotateX(-Math.PI / 2);
    geo.setAttribute('color', new T3.BufferAttribute(new Float32Array(nx * nz * 3), 3));
    W3.bed = add(W3.plot, geo, mat('bed'), 0, 0, 0, false);
    drawBed(job && job.kind === 'maa' ? job : null);
  }
  if (!b.stages.maa || (job && job.kind === 'maa')) {       // stakes and a red string: dig here
    const stake = mat('stake', '#e9cf9a'), string = mat('string', '#e5322d'), x = w / 2 + 0.06, z = d / 2 + 0.06;
    for (const i of [-1, 1]) for (const j of [-1, 1]) box(W3.plot, 0.06, 0.4, 0.06, stake, i * x, 0.18, j * z);
    for (const j of [-1, 1]) { box(W3.plot, w + 0.12, 0.02, 0.02, string, 0, 0.3, j * z); box(W3.plot, 0.02, 0.02, d + 0.12, string, j * x, 0.3, 0); }
  }
  if (!dug) W3.bed = null;
  // The face of the cut: soil layers painted on a canvas, frost coming down in winter.
  // One canvas for the whole game: the plot is drawn again at every choice.
  if (!W3.faceMat) {
    const c = document.createElement('canvas'); c.width = 2048; c.height = 256;
    const tex = new T3.CanvasTexture(c); tex.colorSpace = T3.SRGBColorSpace; W3.faceMat = new T3.MeshLambertMaterial({ map: tex });
  }
  const face = new T3.Mesh(new T3.PlaneGeometry(24, 3), W3.faceMat);
  face.position.y = -1.5; W3.plot.add(face); W3.face = face;
  const rock = add(W3.plot, new T3.PlaneGeometry(90, 24), mat('rock', '#5b524a'), 0, -12, -0.01, false); W3.rock = rock;
  W3.faceArgs = null; paintFace(b); setCut(W3.cut == null ? null : W3.cut);
}
function paintFace(b) {
  const frost = Math.round(W3.look.frost * 100) / 100, water = Math.round(W3.look.water * 50) / 50, args = frost + '|' + water + '|' + !!b.stages.maa + '|' + W3.look.line + W3.look.names;
  if (!W3.face || args === W3.faceArgs) return;
  W3.faceArgs = args;
  const c = W3.face.material.map.image, g = c.getContext('2d'), k = 2048 / 24, def = BUILDINGS[b.id];
  const X = x => (x + 12) * k, Y = y => -y * 256 / 3;
  g.fillStyle = '#9a7650'; g.fillRect(0, 0, 2048, 256);
  g.fillStyle = '#6b4a30'; g.fillRect(0, 0, 2048, Y(-0.28));
  g.fillStyle = '#8f8a80'; g.fillRect(0, Y(-2.2), 2048, 100);
  for (const [a, y, r, t] of soilDots) { g.fillStyle = t > 0.5 ? 'rgba(255,240,210,.22)' : 'rgba(40,22,8,.22)'; g.beginPath(); g.arc(a * 2048, y * 256, 1 + r * 4, 0, 7); g.fill(); }
  g.fillStyle = '#86ad63'; g.fillRect(0, 0, 2048, 4);
  if (b.stages.maa) {
    const deep = picked(b, 'maa', 'sora').size, { w } = plotOf(def);
    g.fillStyle = '#a9a8a2'; g.fillRect(X(-w / 2), 0, w * k, Y(-deep));
    for (const [a, y, r, t] of soilDots) { g.fillStyle = t > 0.5 ? '#d5d3cb' : '#85837c'; g.beginPath(); g.arc(X(-w / 2) + a * w * k, y * Y(-deep), 1.5 + r * 3, 0, 7); g.fill(); }
  }
  if (b.stages.maa && b.stages.maa.pick.oja) {    // the drain pipe's end, in gravel of its own
    const x = X(def.w / 2 + def.m + 0.25), y = Y(-picked(b, 'maa', 'sora').size - 0.1);
    const disc = (r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r * k, 0, 7); g.fill(); };
    disc(0.21, '#a9a8a2'); disc(0.12, '#e8892b'); disc(0.085, '#3a2a1c');
    if (W3.look.names) { g.fillStyle = '#fff'; g.font = 'bold 20px system-ui,sans-serif'; g.textAlign = 'center'; g.fillText('salaoja', x, y + 0.42 * k); }
  }
  if (water > 0) {                                // meltwater standing under the building
    const top = Y(-0.06 - 0.5 * (1 - water)), grad = g.createLinearGradient(0, top, 0, Y(-1.3));
    grad.addColorStop(0, `rgba(52,120,190,${0.75 * water})`); grad.addColorStop(1, 'rgba(52,120,190,0)');
    g.fillStyle = grad; g.fillRect(0, top, 2048, 256);
  }
  if (frost > 0) {
    const y = Y(-1.05 * frost), grad = g.createLinearGradient(0, 0, 0, y);
    grad.addColorStop(0, 'rgba(225,244,255,.85)'); grad.addColorStop(1, 'rgba(130,195,240,.55)');
    g.fillStyle = grad; g.fillRect(0, 0, 2048, y);
    g.strokeStyle = '#fff'; g.lineWidth = 3; g.setLineDash([12, 8]); g.beginPath(); g.moveTo(0, y); g.lineTo(2048, y); g.stroke(); g.setLineDash([]);
  }
  if (W3.look.line) {                             // how deep the frost goes, while the depth is chosen
    const y = Y(-1.05); g.strokeStyle = g.fillStyle = '#dff3ff'; g.lineWidth = 4; g.setLineDash([16, 10]); g.beginPath(); g.moveTo(0, y); g.lineTo(2048, y); g.stroke(); g.setLineDash([]);
    g.font = 'bold 22px system-ui,sans-serif'; g.textAlign = 'center'; g.fillText('roudan raja', X(0.9), y - 8);
  }
  W3.face.material.map.needsUpdate = true;
}
function setCut(z) {
  W3.cut = z;
  W3.cutPlane.constant = z == null ? 1000 : z;
  if (!W3.face) return;                          // buildPlot() calls again once there is a face
  W3.face.visible = W3.rock.visible = z != null;
  if (z != null) { W3.face.position.z = z; W3.rock.position.z = z - 0.01; }
}
const bedCols = {};
function drawBed(job) {
  if (!W3.bed) return;
  const col = k => bedCols[k] || (bedCols[k] = new T3.Color(k));
  const p = W3.bed.geometry.attributes.position, c = W3.bed.geometry.attributes.color, tmp = new T3.Color();
  for (let i = 0; i < p.count; i++) {
    const speck = ((i * 7919) % 13) / 13;
    if (!job) { p.setY(i, 0.001); tmp.copy(col('#a9a8a2')).multiplyScalar(0.9 + speck * 0.2); }
    else {
      const h = job.h[i]; p.setY(i, h);
      if (job.phase === 'kaivu') tmp.copy(col('#86ad63')).lerp(col('#6b4a30'), clamp(-h / 0.03, 0, 1)).lerp(col('#a27b52'), clamp((-h / job.deep - 0.75) * 4, 0, 1));
      else {                                     // heaps glow warm, hollows blue: the level shows
        tmp.copy(col('#a9a8a2')).multiplyScalar(0.92 + speck * 0.16);
        if (h > 0) tmp.lerp(col('#f0c35a'), clamp((h - 0.008) / 0.1, 0, 0.8)); else tmp.lerp(col('#3f74a8'), clamp((-h - 0.008) / 0.1, 0, 0.8));
      }
    }
    c.setXYZ(i, tmp.r, tmp.g, tmp.b);
  }
  p.needsUpdate = c.needsUpdate = true; W3.bed.geometry.computeVertexNormals();
}

// --- The building --------------------------------------------------------------------------------
// The roof's surface: side -1 back, +1 front; u along x; s up the slope from the eave. `sag`
// bends it between the trusses and, when bad, breaks it downwards.
function roofAt(def, side, x, s, sag, at) {
  const len = slopeLen(def), run = def.d / 2 + def.eave, k = s / len;
  let y = wallTop(def) + def.rise - (1 - k) * def.rise * run / (def.d / 2);
  if (sag > 0) {
    let near = 9; for (const t of at) near = Math.min(near, Math.abs(x - t));
    y -= sag * (0.28 * Math.min(1, near / 0.5) + 0.3 * Math.max(0, 1 - Math.abs(x) / (def.w / 2 + 0.2))) * Math.sin(Math.PI * Math.min(1, 0.12 + k * 0.8));
  }
  return [x, y, side * run * (1 - k)];
}
// A sheet of the roof from s0 to s1, `up` above the trusses. `part` is how much of the roof's width
// it takes from the left, or [x0, x1]; the metal has its ribs up the slope, one lying on the last
// sheet's in the overlap.
function roofSheet(group, def, side, s0, s1, up, tilt, material, sag, at, snow, part = 1) {
  const ribs = material === W3.mats.metal, k = sag > 0 ? 9 : 3, over = def.w / 2 + 0.25, pos = [], idx = [], run = def.d / 2 + def.eave, len = slopeLen(def);
  const [x0, x1] = part.length ? part : [-over, -over + 2 * over * part], xs = [];
  if (ribs) {
    const pitch = (x1 - x0 - LAP_AIM) / 4; xs.push([x0, 0]);
    for (let i = 0; i < 5; i++) { const c = x0 + LAP_AIM / 2 + i * pitch; xs.push([c - 0.045, 0], [c - 0.02, 0.035], [c + 0.02, 0.035], [c + 0.045, 0]); }
    xs.push([x1, 0]);
  } else for (let i = 0; i <= 18; i++) xs.push([x0 + (x1 - x0) * i / 18, 0]);
  const n = xs.length - 1, ny = run / len, nz = side * (def.rise * run / (def.d / 2)) / len;
  for (let j = 0; j <= k; j++) for (let i = 0; i <= n; i++) {
    const s = s0 + (s1 - s0) * j / k, x = xs[i][0], p = roofAt(def, side, x, s, sag, at);
    const o = up + tilt * (1 - j / k) + xs[i][1];
    pos.push(p[0], p[1] + ny * o, p[2] + nz * o);
  }
  const row = n + 1;
  for (let j = 0; j < k; j++) for (let i = 0; i < n; i++) {
    const a = j * row + i, q = [a, a + 1, a + row, a + 1, a + row + 1, a + row];
    idx.push(...(side > 0 ? q : [q[0], q[2], q[1], q[3], q[5], q[4]]));
  }
  const geo = new T3.BufferGeometry();
  geo.setAttribute('position', new T3.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
  return add(group, geo, material, 0, 0, 0, !snow);
}
// One strip of the roofing: across the roof (felt), or up it (metal), from a to b on its own way.
function roofStrip(group, def, side, metal, a, b, up, tilt, material, sag, at, part = 1) {
  const len = slopeLen(def), edge = def.w / 2 + 0.25;
  return metal ? roofSheet(group, def, side, 0, len + 0.01, up, 0, material, sag, at, false, [a - edge, b - edge]) : roofSheet(group, def, side, a, Math.min(b, len + 0.45), up, tilt, material, sag, at, false, part);
}
function trussGroup(def, chord) {               // `chord`: the bottom beam alone, to see the attic
  const g = new T3.Group(), run = def.d / 2 + def.eave, drop = def.rise * def.eave / (def.d / 2), t = 0.05;
  const foot = [0, 0, def.d / 2];
  beam(g, [0, 0.05, -def.d / 2], [0, 0.05, def.d / 2], t, 0.1, WOOD());
  if (!chord) for (const s of [-1, 1]) {
    beam(g, [0, 0.02 - drop, s * run], [0, def.rise, 0], t, 0.1, WOOD());
    beam(g, [0, 0.05, s * foot[2] * 0.35], [0, def.rise * 0.6, s * foot[2] * 0.42], t * 0.8, 0.07, WOOD2());
    beam(g, [0, 0.05, s * foot[2] * 0.35], [0, def.rise - 0.06, 0], t * 0.8, 0.07, WOOD2());
  }
  return g;
}
function studSpots(def, step) {
  const out = [], hw = def.w / 2 - 0.05, hd = def.d / 2 - 0.05;
  for (const x of spacedSpots(hw * 2, step)) { out.push([x, -hd]); if (Math.abs(x) > doorW / 2 + 0.05) out.push([x, hd]); }
  for (const x of [-doorW / 2 - 0.03, doorW / 2 + 0.03]) out.push([x, hd]);
  for (const z of spacedSpots(hd * 2, step).slice(1, -1)) out.push([-hw, z], [hw, z]);
  return out;
}
// Draws everything that stands by now. `open` leaves all boards off, 'front' the front ones, so the
// frame and the inside show.
function buildHouse(b, job, open, peel) {
  clear(W3.base); clear(W3.house);
  const def = BUILDINGS[b.id], done = id => b.stages[id] && b.stages[id].q != null, doing = job ? job.kind : '';
  const look = W3.look, top = wallTop(def);
  const foot = b.stages.perustus && isFooting(def, b.stages.perustus.pick);
  if (foot) drawFooting(b, doing === 'antura', peel);
  if (done('routa') && !(peel && b.at === def.stages.indexOf('lattia') + 1)) drawFrostBoards(b, peel && b.at === def.stages.indexOf('routa') + 1);
  if (!foot && b.stages.perustus && (done('perustus') || doing === 'valu')) {
    const pick = b.stages.perustus.pick, deep = picked(b, 'perustus', 'syvyys').size;
    const fill = doing === 'valu' ? job.fill : (b.stages.perustus.info || { fill: [] }).fill;
    W3.pillars = pillarSpots(def, pick).map((p, i) => {
      const f = doing === 'valu' ? fill[i] : 1, full = deep + SILL, real = doing === 'valu' ? f : clamp(fill[i] || 1, 0.85, 1.15);
      const geo = new T3.CylinderGeometry(0.11, 0.11, 1, 16), m = add(W3.base, geo, CONCRETE(), p.x, 0, p.z);
      const set = v => { const hh = Math.max(0.001, full * Math.min(v, 1.06)); m.scale.y = hh; m.position.y = -deep + hh / 2; m.visible = v > 0.005; };
      set(doing === 'valu' ? f : real);
      if (doing === 'valu') {
        const tube = add(W3.base, new T3.CylinderGeometry(0.125, 0.125, full + 0.16, 18, 1, true), mat('tube', '#e9c98f', { transparent: true, opacity: 0.35, side: T3.DoubleSide, depthWrite: false }), p.x, -deep + (full + 0.16) / 2, p.z, false);
        tube.renderOrder = 3;
        const line = add(W3.base, new T3.TorusGeometry(0.13, 0.008, 8, 28), mat('line', '#e5322d'), p.x, SILL, p.z, false); line.rotation.x = Math.PI / 2;
        add(W3.base, new T3.CylinderGeometry(0.19, 0.19, 0.08, 18), CONCRETE(), p.x, -deep - 0.04, p.z, false);
      }
      return { m, set, p, deep };
    });
  } else W3.pillars = null;
  const H = W3.house;
  const mode = warmMode(b, job, open, peel);
  if (def.warm) drawWarm(H, b, job, mode);
  else if (b.stages.runko && (done('runko') || doing === 'naulaus')) {
    const step = picked(b, 'runko', 'tolpat').size, hw = def.w / 2, hd = def.d / 2;
    for (const s of [-1, 1]) {
      box(H, def.w, 0.14, 0.1, WOOD2(), 0, FLOOR - 0.07, s * (hd - 0.05)); box(H, 0.1, 0.14, def.d, WOOD2(), s * (hw - 0.05), FLOOR - 0.07, 0);
      box(H, def.w, 0.07, 0.1, WOOD(), 0, top - 0.035, s * (hd - 0.05)); box(H, 0.1, 0.07, def.d - 0.2, WOOD(), s * (hw - 0.05), top - 0.035, 0);
    }
    box(H, def.w - 0.1, 0.03, def.d - 0.1, mat('floor'), 0, FLOOR - 0.01, 0);
    for (const [x, z] of studSpots(def, step)) box(H, 0.05, def.h - 0.07, 0.1, WOOD(), x, FLOOR + (def.h - 0.07) / 2, z);
    box(H, doorW + 0.1, 0.1, 0.1, WOOD(), 0, FLOOR + 1.8, hd - 0.05);
    const brace = picked(b, 'runko', 'tuki').name;
    if (brace === 'Vinolaudat') {
      for (const s of [-1, 1]) {
        beam(H, [s * (hw + 0.012), FLOOR, -hd], [s * (hw + 0.012), top, hd], 0.1, 0.025, WOOD2()).rotateY(Math.PI / 2);
        beam(H, [s * hw, FLOOR, -hd - 0.012], [s * hw * 0.1, top, -hd - 0.012], 0.1, 0.025, WOOD2());
        beam(H, [s * hw, FLOOR, hd + 0.012], [s * (doorW / 2 + 0.1), top, hd + 0.012], 0.1, 0.025, WOOD2());
      }
    } else if (brace === 'Levytys') {
      const ply = mat('ply', '#e6c893'), side = (hw - doorW / 2);
      box(H, def.w, def.h, 0.012, ply, 0, FLOOR + def.h / 2, -hd - 0.008);
      for (const s of [-1, 1]) { box(H, 0.012, def.h, def.d, ply, s * (hw + 0.008), FLOOR + def.h / 2, 0); box(H, side, def.h, 0.012, ply, s * (doorW / 2 + side / 2), FLOOR + def.h / 2, hd + 0.008); }
    }
    if (done('katto') && open !== true) {                // the neighbour nails the red boards on
      const bw = 0.15, red = RED();
      const wall = (n, fn) => { for (let i = 0; i < n; i++) fn(i, i % 2 ? 0.006 : 0); };
      const nx = Math.round((def.w + 0.08) / bw), nz = Math.round((def.d + 0.08) / bw);
      for (const s of [-1, 1]) {
        wall(nx, (i, o) => { const x = -def.w / 2 - 0.04 + (i + 0.5) * (def.w + 0.08) / nx; if (s < 0 || (!open && Math.abs(x) > doorW / 2)) box(H, bw - 0.012, def.h + 0.16, 0.022, red, x, FLOOR - 0.12 + (def.h + 0.16) / 2, s * (hd + 0.035 + o)); });
        wall(nz, (i, o) => { const z = -def.d / 2 - 0.04 + (i + 0.5) * (def.d + 0.08) / nz, extra = def.rise * (1 - Math.abs(z) / (def.d / 2 + 0.04)) * 0.92; box(H, 0.022, def.h + 0.16 + extra, bw - 0.012, red, s * (hw + 0.035 + o), FLOOR - 0.12 + (def.h + 0.16 + extra) / 2, z); });
        if (open) continue;
        box(H, 0.09, def.h + 0.16, 0.03, WHITE(), s * (hw + 0.05), FLOOR - 0.12 + (def.h + 0.16) / 2, hd + 0.06);
        box(H, 0.08, 1.9, 0.03, WHITE(), s * (doorW / 2 + 0.03), FLOOR + 0.9, hd + 0.07);
      }
      if (!open) box(H, doorW, def.h - 1.78, 0.022, red, 0, top - (def.h - 1.78) / 2, hd + 0.035);
      box(H, doorW + 0.14, 0.09, 0.03, WHITE(), 0, FLOOR + 1.84, hd + 0.07);
      if (!open) {
      const door = box(H, doorW - 0.02, 1.78, 0.04, mat('door', '#3f5f4a'), 0, FLOOR + 0.9, hd + 0.04);
      for (const y of [-0.5, 0, 0.5]) box(door, doorW - 0.1, 0.09, 0.02, mat('door2', '#35513f'), 0, y, 0.025);
      box(door, 0.04, 0.12, 0.05, STEEL(), doorW / 2 - 0.12, 0, 0.04); 
      }
      box(W3.base, 0.8, 0.16, 0.4, WOOD2(), 0, 0.1, hd + 0.34);
    }
  }
  let at = [];
  if (b.stages.ristikot && (done('ristikot') || doing === 'nosturi')) {
    at = doing === 'nosturi' ? job.placed.slice() : b.stages.ristikot.info.at;
    for (const x of at) { const t = trussGroup(def, mode === 'attic'); t.position.set(x, top, 0); H.add(t); }
  }
  if (foot && doing !== 'antura') bake(W3.base);
  bake(H); if (def.warm) drawLive(H, b, mode);
  W3.trussAt = at; W3.roofMode = mode; W3.roofMeshes = new T3.Group(); H.add(W3.roofMeshes);
  drawRoof(b, job, peel);
}
// The cap over the ridge, `part` of the way along it.
function ridgeCap(group, def, part, sag, at, up = 0) {
  const len = slopeLen(def), full = def.w + 0.54;
  for (const side of [-1, 1]) roofSheet(group, def, side, len - 0.2, len + 0.02, 0.15 + up, 0.01, mat('ridge', '#4a575e', { side: T3.DoubleSide }), sag, at, false, [(part - 1.5) * full, (part - 0.5) * full]);
}
function roofMat(b) {
  return picked(b, 'katto', 'kate').kind === 'pelti' ? mat('metal', '#8699a3', { side: T3.DoubleSide }) : mat('felt', '#62696c', { side: T3.DoubleSide });
}
// The roofing: battens or underlay first, then the sheets in the order they were laid. `peel` (a
// choice being looked at) ends each layer before the one under it, so every layer shows.
function drawRoof(b, job, peel) {
  const R = W3.roofMeshes; if (!R) return; clear(R);
  const st = b.stages.katto, doing = job && job.kind === 'katto'; if (!st || (st.q == null && !doing)) return;
  const def = BUILDINGS[b.id], len = slopeLen(def), sag = W3.look.sag, at = W3.trussAt, under = picked(b, 'katto', 'alus').v > 0, metal = picked(b, 'katto', 'kate').kind === 'pelti';
  const bare = peel && b.at === def.stages.indexOf('katto') + 1;
  const sides = W3.roofMode === 'attic' ? (peel ? [-1] : []) : W3.roofMode === 'inside' && (peel || job) ? [-1] : [-1, 1];   // out of the way of what is looked at
  for (const side of sides) {
    const wood = mat('batten', '#dcb57c', { side: T3.DoubleSide });      // felt lies on boards, metal on battens
    if (metal) for (let k = 0; k < BATTENS; k++) roofSheet(R, def, side, battenAt(def, k), battenAt(def, k) + 0.09, 0.078, 0, wood, sag, at);
    else for (let k = 0; k < 14; k++) roofSheet(R, def, side, len * k / 14, len * (k + 1) / 14 - 0.012, 0.062, 0, wood, sag, at);
    if (under) roofSheet(R, def, side, 0, len, metal ? 0.062 : 0.078, 0, mat('under', '#4c8fb8', { side: T3.DoubleSide }), sag, at, false, bare ? 0.8 : 1);
  }
  const sheets = doing ? job.sheets : st.info.sheets, size = sheetSize(def, metal).size;
  sheets.forEach((s, i) => {
    if (bare && metal && i >= sheets.length / 2) return;
    // On top of what was laid before; a felt strip's lower edge rises over the one below it.
    for (const side of doing ? [1] : sides) roofStrip(R, def, side, metal, s, metal ? s + size : Math.min(len + 0.02, s + size), 0.092 + Math.min(i, 4 + i % 2) * 0.006, 0.012, roofMat(b), sag, at, bare ? 0.5 : 1);
  });
  if (sides.length === 2 && !bare && (!doing || ['harjaruuvi', 'vesi'].includes(job.phase))) ridgeCap(R, def, 1, sag, at);
  if (W3.look.snow > 0.02 && sides.length === 2) for (const side of sides) {
    const h = W3.look.snow * 0.34, m = mat('snow', '#ffffff', { emissive: '#8fa3b5', emissiveIntensity: 0.35, side: T3.DoubleSide });
    roofSheet(R, def, side, 0.01, len + 0.1 * W3.look.snow, 0.12 + h, 0, m, sag, at, true);
    roofSheet(R, def, side, 0, 0.015, 0.12, h, m, sag, at, true);
  }
}

// --- What a job needs on the spot: the hose, the hammer, the crane, the loose sheet --------------
function buildProps(b, job) {
  clear(W3.props); W3.prop = {}; W3.nailAt = null;
  const P = W3.props, def = BUILDINGS[b.id], top = wallTop(def); if (!job) return;
  if (job.kind === 'maa') {
    const rake = new T3.Group(); box(rake, 0.75, 0.07, 0.04, STEEL(), 0, 0.05, 0);
    for (let i = -4; i <= 4; i++) box(rake, 0.02, 0.08, 0.02, STEEL(), i * 0.085, 0, 0);
    beam(rake, [0, 0.07, 0], [0.25, 1.0, 1.15], 0.04, 0.04, WOOD2());
    const spade = new T3.Group(); box(spade, 0.3, 0.36, 0.03, STEEL(), 0, 0.12, 0); beam(spade, [0, 0.3, 0], [0.2, 1.2, 0.5], 0.04, 0.04, WOOD2());
    for (const t of [rake, spade]) t.scale.setScalar(job.big); P.add(rake, spade); W3.prop = { rake, spade };
  } else if (job.kind === 'valu') {
    const hose = new T3.Group(); const pipe = add(hose, new T3.CylinderGeometry(0.06, 0.06, 0.5, 14), mat('hose', '#3a3f45'), 0, 0.25, 0);
    const bend = add(hose, new T3.TorusGeometry(0.5, 0.06, 10, 18, Math.PI / 2), mat('hose', '#3a3f45'), 0.5, 0.5, 0); bend.rotation.z = Math.PI / 2; pipe.castShadow = bend.castShadow = true;
    const flow = add(P, new T3.CylinderGeometry(0.035, 0.045, 1, 10), CONCRETE(), 0, 0, 0, false);
    P.add(hose); W3.prop = { hose, flow };
  } else if (job.kind === 'naulaus') {
    const hd = def.d / 2;
    W3.nailSpots = studSpots(def, picked(b, 'runko', 'tolpat').size).filter(s => s[1] > hd - 0.1).sort((a, c) => a[0] - c[0]);
    const nail = new T3.Group(); const shaft = add(nail, new T3.CylinderGeometry(0.004, 0.004, 0.1, 8), STEEL(), 0, 0, 0.05), head = add(nail, new T3.CylinderGeometry(0.011, 0.011, 0.004, 14), STEEL(), 0, 0, 0.1);
    shaft.rotation.x = head.rotation.x = Math.PI / 2;
    const hammer = new T3.Group(); const iron = add(hammer, new T3.CylinderGeometry(0.017, 0.02, 0.1, 14), STEEL(), 0, 0.3, 0.05); iron.rotation.x = Math.PI / 2;
    box(hammer, 0.03, 0.035, 0.09, STEEL(), 0, 0.3, 0.14); beam(hammer, [0, 0, 0.08], [0, 0.3, 0.08], 0.024, 0.03, mat('grip', '#b2452d'));
    P.add(nail, hammer); W3.prop = { nail, hammer };
  } else if (job.kind === 'nosturi') {
    const truss = trussGroup(def), rope = add(P, new T3.CylinderGeometry(0.012, 0.012, 1, 6), STEEL(), 0, 0, 0, false), hook = box(P, 0.16, 0.12, 0.16, mat('hook', '#f0b429'), 0, 0, 0);
    const rail = box(P, def.w + 3, 0.07, 0.07, mat('hook', '#f0b429'), 0, top + def.rise + 2.0, 0);
    const marks = job.spots.slice(0, job.hand).map(x => { const m = new T3.Group(); for (const s of [-1, 1]) box(m, 0.09, 0.03, 0.22, mat('mark', '#e5322d'), 0, 0, s * (def.d / 2 - 0.02)); const up = box(m, 0.03, 0.75, 0.03, mat('mark', '#e5322d'), 0, 0.37, def.d / 2 + 0.06); up.castShadow = false; m.position.set(x, top + 0.008, 0); P.add(m); return m; });
    P.add(truss); W3.prop = { truss, rope, hook, rail, marks, n: 0 };
  } else if (job.kind === 'katto') {
    const loose = new T3.Group(), drops = Array.from({ length: 90 }, () => { const d = add(P, new T3.SphereGeometry(0.035, 8, 6), mat('drop', '#3f9be0'), 0, 0, 0, false); d.scale.z = 2; d.visible = false; return d; });
    P.add(loose); W3.prop = { loose, drops, n: 0 };
  } else buildProps2(b, job);
}
// Stands a thing on the front slope, `up` above the trusses.
function slopePlace(def, o, x, s, up) {
  const a = Math.atan2(def.rise, def.d / 2), p = roofAt(def, 1, x, s, 0, []);
  o.position.set(x, p[1] + Math.cos(a) * up, p[2] + Math.sin(a) * up); o.rotation.x = a;
}
// Moves the tools to where the job is, each frame.
function drawJob(b, job) {
  const p = W3.prop, def = BUILDINGS[b.id], top = wallTop(def);
  if (job.kind === 'maa') {
    drawBed(job); const raking = job.phase === 'harava';
    p.spade.visible = job.phase === 'kaivu' && job.held; p.rake.visible = raking && job.held;
    p.spade.position.set(job.x, -job.deep * 0.5, job.z); p.rake.position.set(job.x, 0.02, job.z);
  } else if (job.kind === 'valu') {
    const i = Math.min(job.i, job.hand - 1), at = job.spots[i];
    W3.pillars.forEach((q, k) => q.set(job.fill[k])); setCut(at.z);
    p.hose.position.set(at.x, SILL + 0.42, at.z);
    const deep = W3.pillars[i].deep, y = -deep + (deep + SILL) * job.fill[i], y1 = SILL + 0.44;
    p.flow.visible = job.flow > 0.03; p.flow.scale.set(job.flow, Math.max(0.01, y1 - y), job.flow); p.flow.position.set(at.x, (y + y1) / 2, at.z);
    W3.goal = { yaw: 0.0, pitch: 0.1, r: Math.max(0.62, (deep + SILL) * 0.62), x: at.x, y: (SILL + 0.2 - deep) / 2 + 0.05, z: at.z };
  } else if (job.kind === 'naulaus') {
    const s = W3.nailSpots[Math.min(job.i, job.n - 1) % W3.nailSpots.length], x = s[0], z = def.d / 2, y = FLOOR + 0.06;
    p.nail.position.set(x, y, z + 0.004 - 0.1 * (1 - job.left));
    const head = z + 0.004 + 0.1 * job.left + 0.004, lift = job.swing ? job.lift * job.swing / 0.09 : job.lift;
    p.hammer.position.set(x, y - 0.3, head); p.hammer.rotation.set(0, 0, 0);
    // The arm swings round the grip's end.
    p.hammer.rotation.x = 0.06 + lift * 1.15; p.hammer.visible = job.next <= 0 || job.next > 0.4;
    W3.goal = { yaw: 0.95, pitch: 0.2, r: 0.38, x, y: y + 0.01, z: z + 0.08 };
  } else if (job.kind === 'nosturi') {
    if (p.n !== job.placed.length) { p.n = job.placed.length; buildHouse(b, job); }
    const y0 = top + def.rise + 2.0, r = job.rope, fall = job.fall ? Math.min(1, (job.fall / 0.35) ** 2) : 0;
    const peak = y0 - Math.cos(job.a) * r, low = peak - def.rise;
    p.truss.visible = job.next <= 0 && job.i < job.hand; p.truss.position.set(job.x, low + (top - low) * fall, 0); p.truss.rotation.z = fall ? job.a * (1 - fall) : job.a;
    // Hang the truss from its peak.
    if (!fall) p.truss.position.set(job.x + Math.sin(job.a) * def.rise, peak - Math.cos(job.a) * def.rise, 0);
    p.hook.position.set(job.hook, y0 - 0.05, 0);
    p.rope.visible = !fall && p.truss.visible; p.rope.scale.y = r; p.rope.position.set(job.hook + Math.sin(job.a) * r / 2, y0 - Math.cos(job.a) * r / 2, 0); p.rope.rotation.z = job.a;
    p.marks.forEach((m, i) => { m.visible = i === job.i; });
  } else if (job.kind === 'katto') {
    const stage = job.sheets.length + (job.phase === 'harjaruuvi' || job.phase === 'vesi' ? 'h' : '');
    if (p.n !== stage) {
      const first = !p.n; p.n = stage; drawRoof(b, job); for (const g of p.screws || []) { clear(g); W3.props.remove(g); } p.screws = [];
      const cap = job.phase === 'harjaruuvi', n = Math.min(SHEETS, job.sheets.length);
      if (!first && job.phase !== 'harja' && job.phase !== 'vesi') p.screws = (cap ? job.capScrews : job.screws).map(c => {
        const g = new T3.Group(), ring = add(g, new T3.TorusGeometry(0.075, 0.016, 8, 20), mat('mark', '#e5322d'), 0, 0.02, 0, false); ring.rotation.x = Math.PI / 2;
        g.pin = add(g, new T3.CylinderGeometry(0.035, 0.035, 0.03, 14), STEEL(), 0, 0.1, 0); g.ring = ring;
        const s = job.sheets[n - 1];
        if (cap) slopePlace(def, g, c, job.slope - 0.09, 0.17); else if (job.metal) slopePlace(def, g, s - job.edge + 0.17, c, 0.1 + n * 0.006); else slopePlace(def, g, c, s + 0.06, 0.12 + n * 0.006);
        W3.props.add(g); return g;
      });
    }
    (p.screws || []).forEach((g, i) => { const on = !job.phase.endsWith('ruuvi') || job.driven[i]; g.ring.visible = !on; g.pin.position.y = Math.max(0, g.pin.position.y - (on ? 0.02 : 0)); });
    const key = job.phase + job.s + job.held + job.sheets.length + job.cap;
    if (p.key !== key) {
      p.key = key; clear(p.loose);
      if (job.phase === 'veto') {
        const up = 0.12 + job.sheets.length * 0.006 + (job.held ? 0.05 : 0.09), to = job.want(), fits = job.fits();
        roofStrip(p.loose, def, 1, job.metal, job.s, job.s + job.size, up, 0.01, roofMat(b), 0, W3.trussAt);
        roofStrip(p.loose, def, 1, job.metal, job.s, job.s + 0.025, up + 0.02, 0, mat('edge', '#fff7d6', { side: T3.DoubleSide }), 0, W3.trussAt);
        roofStrip(p.loose, def, 1, job.metal, to - LAP_TOL, to + LAP_TOL, up + (job.metal ? 0.045 : 0.01), 0, mat(fits ? 'aimOn' : 'aim', fits ? '#5dff7a' : '#2fb04a', { transparent: true, opacity: fits ? 0.95 : 0.7, side: T3.DoubleSide }), 0, W3.trussAt);
      } else if (job.phase === 'harja') ridgeCap(p.loose, def, -0.62 + 1.62 * job.cap, 0, W3.trussAt, job.cap < 1 ? 0.03 : 0);
      else if (job.phase === 'vesi') for (const l of job.leaks()) { const c = job.metal ? l.x + job.edge : l.s; roofStrip(p.loose, def, 1, job.metal, c - 0.05, c + 0.05, 0.17, 0, mat('mark', '#e5322d'), 0, W3.trussAt); }
    }
    p.loose.visible = job.phase !== 'vesi' || job.water > 1.5;
    // The water runs down; at a leak every other drop goes through.
    const leaks = job.phase === 'vesi' ? job.leaks() : [];
    p.drops.forEach((d, i) => {
      const t = job.water * 1.1 - (i * 0.7549 % 1) * 1.9, s = job.slope * (1 - t), x = job.cx + ((i * 0.5698) % 1 - 0.5) * (job.span - 0.5);
      d.visible = job.phase === 'vesi' && t > 0 && s > 0 && !(i % 2 && leaks.some(l => job.metal ? Math.abs(l.x - x) < 0.14 && s < job.slope * 0.6 : l.s > s)); if (d.visible) slopePlace(def, d, x, s, 0.15);
    });
  } else drawJob2(b, job, p, def, top);
}
// Where the camera stands for a stage's job, or the whole building (`stage` null).
function aimCamera(b, kind) {
  const def = BUILDINGS[b.id], size = Math.hypot(def.w, def.d) / 2, J = G.job || {}, top = wallTop(def), plot = plotOf(def);
  if (aimCamera2(b, def, kind, J, top, size)) return;
  if (kind === 'maa') W3.goal = { yaw: 0.0, pitch: 1.0, r: plot.w / 2 + 0.25, x: 0, y: 0, z: 0.1 };
  else if (kind === 'nosturi') W3.goal = { yaw: 0.0, pitch: 0.3, r: J.reach + 0.75, x: J.cx, y: top + def.rise * 0.9, z: 0 };
  else if (kind === 'katto') W3.goal = { yaw: 0.0, pitch: 0.75, r: J.span / 2 + 0.1, x: J.cx, y: top + def.rise * 0.45, z: def.d / 4 };
  else if (kind === 'valitse-maa') W3.goal = { yaw: 0.3, pitch: 0.3, r: 1.75, x: plot.w / 2 - 0.85, y: -0.2, z: def.d / 2 };
  else if (kind === 'valitse-runko') W3.goal = { yaw: 0.55, pitch: 0.3, r: size + 0.05, x: 0, y: FLOOR + def.h * 0.42, z: 0 };
  else if (kind === 'valitse-perustus') W3.goal = { yaw: 0.2, pitch: 0.16, r: def.w / 2 + 0.2, x: 0, y: -0.3, z: def.d / 4 };
  else if (kind === 'valitse-katto') W3.goal = { yaw: 0.35, pitch: 0.62, r: size + 0.25, x: 0, y: top + 0.2, z: 0 };
  else if (kind === 'leikkaus') W3.goal = { yaw: 0.25, pitch: 0.1, r: size + 0.7, x: 0, y: def.warm ? 1.1 : 0.7, z: 0 };
  else W3.goal = { yaw: 0.6, pitch: 0.36, r: size + 0.75, x: 0, y: top / 2, z: 0 };
}
// Eases the camera to its goal; true while it still moves. The building is fitted into the part
// of the screen the panels leave free (W3.inset).
function placeCamera(dt, jump) {
  const c = W3.cam, g = W3.goal, k = jump ? 1 : 1 - Math.exp(-dt * 4.5); let moving = false;
  for (const f in g) { const d = g[f] - c[f]; if (Math.abs(d) < 0.0015) c[f] = g[f]; else { c[f] += d * k; moving = true; } }
  const w = W3.canvas.clientWidth || 1, h = W3.canvas.clientHeight || 1, n = W3.inset;
  const vw = Math.max(80, w - n.left - n.right), vh = Math.max(80, h - n.top - n.bottom), cam = W3.camera;
  const tan = Math.tan(cam.fov * Math.PI / 360), dist = c.r / Math.min(tan * vh / h, tan * cam.aspect * vw / w);
  cam.position.set(c.x + Math.sin(c.yaw) * Math.cos(c.pitch) * dist, c.y + Math.sin(c.pitch) * dist, c.z + Math.cos(c.yaw) * Math.cos(c.pitch) * dist);
  if (W3.cut == null) cam.position.y = Math.max(0.35, cam.position.y);
  cam.lookAt(c.x, c.y, c.z);
  cam.setViewOffset(w, h, (n.right - n.left) / 2, (n.bottom - n.top) / 2, w, h);
  return moving;
}
// The point under a finger on the job's plane: { x, z }, { x, y } or { s } up the roof.
function pickPoint(b, pick, px, py) {
  if (!pick) return {};
  const r = W3.canvas.getBoundingClientRect(), def = BUILDINGS[b.id], hit = new T3.Vector3();
  W3.camera.updateMatrixWorld();
  W3.ray.setFromCamera(new T3.Vector2((px - r.left) / r.width * 2 - 1, 1 - (py - r.top) / r.height * 2), W3.camera);
  let plane;
  if (pick.y != null) plane = new T3.Plane(new T3.Vector3(0, 1, 0), -pick.y);
  else if (pick.z != null) plane = new T3.Plane(new T3.Vector3(0, 0, 1), -pick.z);
  else plane = new T3.Plane().setFromCoplanarPoints(...[[0, 0], [1, 0], [0, 1]].map(([x, s]) => new T3.Vector3(...roofAt(def, 1, x, s, 0, []))));
  if (!W3.ray.ray.intersectPlane(plane, hit)) return null;
  if (pick.slope) return { x: hit.x, s: (1 - hit.z / (def.d / 2 + def.eave)) * slopeLen(def) };
  return { x: hit.x, y: hit.y, z: hit.z };
}
// Damage and weather move the building: lean, a heaved or sunk corner, a crooked frame.
function poseHouse(b) {
  const l = W3.look, H = W3.house, def = BUILDINGS[b.id], m = H.matrix, up = l.heave * 0.22 - l.sink * 0.2;
  const tiltZ = -up / def.w + l.twist * 0.02, tiltX = up / def.d;      // the front left corner moves
  H.matrixAutoUpdate = false;
  m.makeRotationFromEuler(new T3.Euler(tiltX * -1, 0, tiltZ));
  const shear = new T3.Matrix4().set(1, l.lean * 0.22, 0, -l.lean * 0.22 * FLOOR, 0, 1, 0, up / 2, 0, 0, 1, 0, 0, 0, 0, 1);
  m.premultiply(shear); H.matrixWorldNeedsUpdate = true;
  if (W3.pillars && !W3.pouring) { const p = W3.pillars.find(q => q.p.x < 0 && q.p.z > 0); if (p) p.m.position.y = -p.deep + p.m.scale.y / 2 + up; }
  if (def.warm) poseWarm();
}

// --- The weather's own things: rain, snow, leaves, drips, puddles --------------------------------
const FX = 420;
function buildFx() {
  clear(W3.fx);
  const geo = new T3.BufferGeometry(), pos = new Float32Array(FX * 6), rnd = seeded(5);
  geo.setAttribute('position', new T3.BufferAttribute(pos, 3).setUsage(T3.DynamicDrawUsage));
  const lines = new T3.LineSegments(geo, new T3.LineBasicMaterial({ color: '#9cc4e6', transparent: true, opacity: 0.75 }));
  lines.frustumCulled = false; lines.userData.own = true; W3.fx.add(lines);
  const dots = new T3.BufferGeometry(); dots.setAttribute('position', new T3.BufferAttribute(new Float32Array(FX * 3), 3));
  const flakes = new T3.Points(dots, new T3.PointsMaterial({ color: '#ffffff', size: 0.09 })); flakes.frustumCulled = false; flakes.userData.own = true; W3.fx.add(flakes);
  const drips = [];
  for (let i = 0; i < 14; i++) { const m = add(W3.fx, new T3.SphereGeometry(0.035, 8, 6), mat('drip', '#3f9be8'), 0, -5, 0, false); m.scale.y = 1.7; drips.push(m); }
  const puddle = new T3.Mesh(new T3.CircleGeometry(1, 36), new T3.MeshLambertMaterial({ color: '#4f86b4', transparent: true, opacity: 0.75 }));
  puddle.userData.own = true; puddle.rotation.x = -Math.PI / 2; puddle.position.y = 0.012; W3.fx.add(layer(puddle, 2));
  const drop = Array.from({ length: FX }, () => [(rnd() - 0.5) * 14, rnd() * 7, (rnd() - 0.5) * 12]);
  W3.weather = { lines, flakes, drips, puddle, drop };
}
function drawFx(b, t, dt, sky) {
  const w = W3.weather, wind = sky.wind, rain = sky.rain, snow = sky.snow, def = BUILDINGS[b.id];
  w.lines.visible = rain > 0.02 || wind > 0.3; w.flakes.visible = snow > 0.02;
  const n = w.lines.visible ? Math.round(FX * Math.max(rain, wind * 0.5)) : 0, p = w.lines.geometry.attributes.position, f = w.flakes.geometry.attributes.position;
  const vy = rain > 0.02 ? 9 : 2.2, vx = wind * 11;
  for (let i = 0; i < FX; i++) {
    const d = w.drop[i], s = snow > 0.02 ? 1.3 : 0;
    d[1] -= (s || vy) * dt; d[0] += (s ? 0.5 + wind * 4 : vx) * dt;
    if (d[1] < 0) d[1] += 7; if (d[0] > 7) d[0] -= 14;
    const L = 0.035; p.setXYZ(i * 2, d[0], i < n ? d[1] : -50, d[2]); p.setXYZ(i * 2 + 1, d[0] - vx * L, i < n ? d[1] + vy * L : -50, d[2]);
    f.setXYZ(i, d[0] + Math.sin(t * 2 + i) * 0.1, i < FX * snow ? d[1] : -50, d[2]);
  }
  p.needsUpdate = f.needsUpdate = true;
  const leaks = sky.drip > 0 ? (sky.leaks.length ? sky.leaks : [{ s: 1 }]) : [];
  w.drips.forEach((m, i) => {
    const k = (t * 0.9 + i / w.drips.length * 3) % 1, l = leaks[i % (leaks.length || 1)]; m.visible = !!l; if (!l) return;
    const x = l.x != null ? clamp(l.x, 0.2 - def.w / 2, def.w / 2 - 0.2) : ((i * 0.37) % 1 - 0.5) * (def.w - 0.5), a = roofAt(def, i % 2 ? 1 : -1, x, clamp(l.s != null ? l.s : 0.4 + (i * 0.37) % 1, 0.35, slopeLen(def) - 0.05), 0, []);
    m.position.set(x, FLOOR + (a[1] - FLOOR) * (1 - k * k), a[2] * 0.9);
  });
  const wet = W3.look.water; w.puddle.visible = wet > 0.02; w.puddle.scale.set((def.w / 2 + 0.9) * wet + 0.01, (def.d / 2 + 0.9) * wet + 0.01, 1);
}
// The season's light and colours. winter 0..1, gloom 0..1.
const tone = {};
function setSeason(winter, gloom) {
  const key = Math.round(winter * 40) + '|' + Math.round(gloom * 40) + '|' + Math.round(W3.look.damp * 10) + warmKey(); if (tone.key === key) return; tone.key = key;
  const mix = (a, b2, k) => new T3.Color(a).lerp(new T3.Color(b2), k);
  const sky = mix(SKY, '#8f9ba6', gloom).lerp(new T3.Color('#dfe9f2'), winter * 0.7);
  W3.scene.background.copy(sky); W3.scene.fog.color.copy(sky);
  if (W3.gfx && W3.gfx.set) W3.gfx.set({ zenith: '#' + mix('#6fa3d2', '#78868f', gloom).getHexString() });
  mat('lawn').color.copy(mix('#86ad63', '#f1f6fb', winter)); mat('bed').color.copy(mix('#ffffff', '#e9f2ff', winter)).multiplyScalar(1 + winter * 0.55); mat('floor').color.copy(mix('#dcb57c', '#5d4630', W3.look.damp)); mat('hill').color.copy(mix('#7c9c74', '#dfe8ee', winter));
  mat('spruce').color.copy(mix('#3f6b41', '#9db5ad', winter * 0.8)); mat('spruce2').color.copy(mix('#4d7a49', '#c8d8d6', winter * 0.85));
  warmTones(mix);
  W3.sun.intensity = 2.1 - gloom * 1.4; W3.hemi.intensity = 1.5 - gloom * 0.3;
}
// A slow phone gives up the sharp pixels first, then the shadows (lib/grafiikka-3 steps its own).
function tune(dt) {
  if (W3.tuned >= 2 || dt > 0.5) return;
  W3.samples++; W3.elapsed += dt;
  if (W3.elapsed > 2) {
    if (W3.samples / W3.elapsed < 27) { if (!W3.tuned) W3.renderer.setPixelRatio(1); else { W3.renderer.shadowMap.enabled = false; W3.sun.castShadow = false; } W3.tuned++; fit3d(); }
    W3.elapsed = W3.samples = 0;
  }
}
