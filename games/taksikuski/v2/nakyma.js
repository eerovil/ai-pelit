// Taksikuski v2: the town drawn in 3D with the site's shared three.js. Nothing here changes the game.
'use strict';

let THREE = null, V = null;
const FOG = '#cfe0ea', WALLS = [0xe9c46a, 0xd98e5f, 0xe8dcc4, 0xb9cfd4, 0xc96f5a, 0xf0e6d2, 0x9fb58f, 0xd7b3a0], ROOFS = [0x8a4436, 0x54585e, 0x6e4b3a, 0x7d8288];

function initView() {
  const renderer = new THREE.WebGLRenderer({ canvas: $('c'), antialias: true, powerPreference: 'high-performance', reversedDepthBuffer: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(60, 1, 0.5, 900);
  scene.background = new THREE.Color(FOG); scene.fog = new THREE.Fog(FOG, 90, 330);
  const sun = new THREE.DirectionalLight(0xfff0d2, 2.5); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.1;
  Object.assign(sun.shadow.camera, { left: -38, right: 38, top: 38, bottom: -38, near: 1, far: 170 });
  scene.add(new THREE.HemisphereLight(0xe4f0ff, 0x8d8a78, 1.5), sun, sun.target);
  V = { renderer, scene, camera, sun, world: null, slow: 0, frames: [], w: 0, h: 0, lean: 0, roll: 0, pics: {} };
  V.gfx = window.AiPelitGrafiikka ? AiPelitGrafiikka.setup(THREE, renderer, scene, { zenith: '#5b9bd6', bloom: false }) : null;
  V.plain = new THREE.MeshLambertMaterial({ vertexColors: true }); V.wall = new THREE.MeshLambertMaterial({ vertexColors: true, map: texture(windowPicture(), true) });
  V.paint = V.plain.clone();   // gfx.layer changes the material it is given, so the markings have their own
  buildCars(); buildPeople(); buildGuide(); buildCab();
}
const lay = (mesh, rank) => { if (V.gfx) V.gfx.layer(mesh, rank); return mesh; };

// ---- The town ----
function buildTown(town) {
  if (V.world) { V.scene.remove(V.world); V.world.traverse(o => { if (o.geometry) o.geometry.dispose(); }); }
  const world = V.world = new THREE.Group(), roll = dice(77), edge = HALF + WALK; V.scene.add(world); V.lamps = [];
  const ground = new Pile(), far = 400, W = (town.plan.cols - 1) * BLOCK, H = (town.plan.rows - 1) * BLOCK;
  world.add(ground.flat(-far, -far, W + far, H + far, -0.02, 0x7f9c5c).mesh(V.plain));

  // Streets and crossings are one dark sheet; the blocks' pavements stand a little higher on it.
  const road = new Pile(), lines = new Pile(), posts = new Pile();
  for (const n of town.nodes) road.flat(n.x - edge, n.z - edge, n.x + edge, n.z + edge, 0, 0x55595e);
  const pavement = new Pile(), kerb = (x0, z0, x1, z1) => pavement.box((x0 + x1) / 2, 0, (z0 + z1) / 2, x1 - x0, 0.14, z1 - z0, 0xb9b6ae);
  // The pavement runs along both sides of every street and round every corner.
  for (const r of town.roads) {
    const ew = r.d === 1, h = ew ? Math.PI / 2 : Math.PI, mid = r.main ? 0x4c5055 : 0x55595e;
    road.at(r.a.x, r.a.z, h).flat(-edge, -(BLOCK - edge), edge, -edge, 0, mid);   // along -z from a to b
    lines.at(r.a.x, r.a.z, h);
    if (!r.way) for (let s = BOX + 6; s < BLOCK - BOX - 6; s += 5) if (!r.zebra || Math.abs(s + 1.2 - BLOCK / 2) > 4) lines.flat(-0.07, -s - 2.4, 0.07, -s, 0.012, 0xf2f2ee);
    if (r.zebra) for (let x = -HALF + 0.35; x < HALF - 0.3; x += 1) lines.flat(x, -BLOCK / 2 - 1.5, x + 0.55, -BLOCK / 2 + 1.5, 0.012, 0xf6f6f2);
    for (const k of [-edge, HALF]) if (ew) kerb(r.a.x + edge, r.a.z + k, r.b.x - edge, r.a.z + k + WALK); else kerb(r.a.x + k, r.a.z + edge, r.a.x + k + WALK, r.b.z - edge);
  }
  for (const n of town.nodes) {
    for (let d = 0; d < 4; d++) {
      const e = (d + 1) % 4, sx = DX[d] + DX[e], sz = DZ[d] + DZ[e];   // the corner between two arms
      const x0 = Math.min(sx * HALF, sx * edge), z0 = Math.min(sz * HALF, sz * edge); kerb(n.x + x0, n.z + z0, n.x + x0 + WALK, n.z + z0 + WALK);
      if (!n.arms[d]) { const x = DX[d] * (HALF + WALK / 2), z = DZ[d] * (HALF + WALK / 2); pavement.box(n.x + x, 0, n.z + z, DX[d] ? WALK : 2 * HALF, 0.14, DX[d] ? 2 * HALF : WALK, 0xb9b6ae); }
    }
  }
  signposts(town, lines, posts, world);
  world.add(road.mesh(V.plain), pavement.mesh(V.plain), lay(lines.mesh(V.paint), 2), posts.mesh(V.plain, true));

  // The blocks: houses round the edges, or a park; outside the town only trees.
  const trees = [], tree = (x, z, big) => trees.push([x, z, (big || 1) * (0.8 + roll() * 0.5)]);
  for (let i = -1; i < town.plan.cols; i++) for (let j = -1; j < town.plan.rows; j++) {
    const x0 = i * BLOCK + edge, z0 = j * BLOCK + edge, size = BLOCK - 2 * edge, inside = i >= 0 && j >= 0 && i < town.plan.cols - 1 && j < town.plan.rows - 1;
    if (!inside || (i * 7 + j * 3) % 5 === 4) { for (let k = 0; k < 26; k++) tree(x0 + 2 + roll() * (size - 4), z0 + 2 + roll() * (size - 4), 1.2); continue; }
    const walls = new Pile(), roofs = new Pile(); roofs.flat(x0, z0, x0 + size, z0 + size, 0.02, 0x8fae6a);
    for (let d = 0; d < 4; d++) for (let k = 0; k < 3; k++) {
      const wide = 15 + roll() * 3, deep = 10, along = -size / 2 + (k + 0.38) * (size / 3), back = size / 2 - deep / 2 - 1, tall = roll() < 0.4 ? 3 : 6 + Math.floor(roll() * 3) * 3;
      const cx = x0 + size / 2, cz = z0 + size / 2, h = d * Math.PI / 2; walls.at(cx, cz, h); roofs.at(cx, cz, h);
      walls.box(along, 0, -back, wide, tall, deep, WALLS[Math.floor(roll() * WALLS.length)], false);
      const top = ROOFS[Math.floor(roll() * ROOFS.length)];
      if (tall < 8) roofs.box(along, tall, -back, wide + 0.8, 3, deep + 0.8, top, top, 0.1, deep / 2 + 0.3); else roofs.box(along, tall, -back, wide + 0.4, 0.5, deep + 0.4, top);
      roofs.under(along, tall, -back, wide + 0.8 - (tall < 8 ? 0 : 0.4), deep + 0.8 - (tall < 8 ? 0 : 0.4), top);   // the eaves, seen from the street
      roofs.box(along, 0, -back - deep / 2 - 0.04, 1.4, 2.3, 0.12, 0x5b3b2a);
    }
    world.add(walls.mesh(V.wall, true), roofs.mesh(V.plain, true));
    for (let k = 0; k < 5; k++) tree(x0 + size / 2 + (roll() - 0.5) * 30, z0 + size / 2 + (roll() - 0.5) * 30);
  }
  const crown = new Pile().box(0, 0, 0, 0.35, 1.8, 0.35, 0x6b4a34).box(0, 1.5, 0, 3.2, 2.2, 3.2, 0x4f8a45, undefined, -0.3, -0.3).box(0, 3.7, 0, 3.8, 2.4, 3.8, 0x5b9a4d, undefined, 1.2, 1.2).mesh(V.plain).geometry;
  const wood = new Map(), put = new THREE.Object3D();
  for (const t of trees) { const k = Math.floor(t[0] / 160) + ',' + Math.floor(t[1] / 160); if (!wood.has(k)) wood.set(k, []); wood.get(k).push(t); }
  for (const list of wood.values()) { const m = new THREE.InstancedMesh(crown, V.plain, list.length); list.forEach(([x, z, s], i) => { put.position.set(x, 0, z); put.rotation.y = x * 3; put.scale.setScalar(s); put.updateMatrix(); m.setMatrixAt(i, put.matrix); }); m.castShadow = true; m.computeBoundingSphere(); world.add(m); }
  V.tail = null;
}

// Stop lines, lights and signs on the right-hand side of every way into a crossing.
function signposts(town, lines, posts, world) {
  const faces = {}, sign = (name, v, x, z, h, y = 2.6, size = 1.15) => { const k = name + v; (faces[k] = faces[k] || { name, v, list: new Pile() }).list.at(x, z, h).quad([-size / 2, y - size / 2, 0.08], [size / 2, y - size / 2, 0.08], [size / 2, y + size / 2, 0.08], [-size / 2, y + size / 2, 0.08], 0xffffff); };
  for (const n of town.nodes) for (let d = 0; d < 4; d++) {
    const r = n.arms[d]; if (!r) continue;
    const h = d * Math.PI / 2, to = nextNode(n, d), spot = (s, lat) => [n.x + DX[d] * s - DZ[d] * lat, n.z + DZ[d] * s + DX[d] * lat], post = (s, lat, tall = 3) => { const [x, z] = spot(s, lat); posts.at(x, z, h).box(0, 0, 0, 0.1, tall, 0.1, 0x8b9197); return [x, z]; };
    if (!allowed(n, d)) { for (const lat of [HALF + 0.7, -HALF - 0.7]) sign('kielletty', '', ...post(BOX + 1.5, lat), h, 2.6, 1.6); continue; }
    sign('nopeus', String(r.limit), ...post(BOX + 7, HALF + 0.7), h);
    if (r.limit === 30) sign('lapsia', '', ...post(BOX + 7, HALF + 0.7, 4.3), h, 3.85);
    if (r.way) sign('yksi', '', ...post(BOX + 2, HALF + 0.7), h);
    if (r.zebra) for (const lat of [HALF + 0.7, -HALF - 0.7]) sign('suojatie', '', ...post(BLOCK / 2 - 2, lat), h);
    const line = BLOCK - BOX - 0.4, by = [BLOCK - BOX - 1, HALF + 0.8];
    if (to.kind === 'valot') {
      lines.at(n.x, n.z, h).flat(0.2, -line, HALF - 0.1, -line + 0.45, 0.012, 0xf6f6f2);
      // One set of lamps before the crossing and another behind it, where a waiting driver sees it.
      for (const [s, lat] of [by, [BLOCK + BOX + 1, HALF + 0.8]]) {
        const [x, z] = post(s, lat, 3.2); posts.box(0, 2.6, 0, 0.8, 2.25, 0.4, 0x16181b);
        V.lamps.push({ n: to, d, x, z, h });
      }
    } else if (to.kind === 'karki') {
      const mine = d % 2 === to.main; sign(mine ? 'etuajo' : to.stop ? 'stop' : 'karki', '', ...post(...by), h, 2.6, 1.6);
      if (!mine) { lines.at(n.x, n.z, h); if (to.stop) lines.flat(0.2, -line, HALF - 0.1, -line + 0.45, 0.012, 0xf6f6f2); else for (let x = 0.3; x < HALF - 0.3; x += 0.9) lines.flat(x, -line, x + 0.55, -line + 0.5, 0.012, 0xf6f6f2); }
    }
  }
  for (const k in faces) { const f = faces[k]; world.add(f.list.mesh(V.pics[k] || (V.pics[k] = new THREE.MeshLambertMaterial({ map: texture(signCanvas(f.name, f.v)), alphaTest: 0.4, emissive: 0x333333 })))); }
  if (!V.lamps.length) { V.bulbs = null; return; }
  V.bulbs = new THREE.InstancedMesh(new THREE.CircleGeometry(0.31, 16), new THREE.MeshBasicMaterial({ toneMapped: false }), V.lamps.length * 3); V.bulbs.frustumCulled = false;
  const o = new THREE.Object3D();
  V.lamps.forEach((l, i) => { for (let k = 0; k < 3; k++) { o.position.set(l.x - Math.sin(l.h) * 0.22, 4.45 - k * 0.72, l.z + Math.cos(l.h) * 0.22); o.rotation.y = -l.h; o.updateMatrix(); V.bulbs.setMatrixAt(i * 3 + k, o.matrix); } });
  world.add(V.bulbs);
}
const BULB = [[0xff2a1a, 0x3a0d0a], [0xffc21a, 0x3a2c08], [0x2dff6a, 0x0a3316]];
function drawLamps(t) {
  if (!V.bulbs) return;
  V.lamps.forEach((l, i) => { const s = lightOf(l.n, l.d, t), on = [red(s), s === 'kelta' || s === 'punakelta', s === 'vihrea']; on.forEach((lit, k) => V.bulbs.setColorAt(i * 3 + k, V.tone.set(BULB[k][lit ? 0 : 1]))); });
  V.bulbs.instanceColor.needsUpdate = true;
}

// One shape drawn up to n times.
function crowd(pile, n) { const m = new THREE.InstancedMesh(pile.mesh(V.plain).geometry, V.plain, n); m.castShadow = true; m.frustumCulled = false; m.count = 0; V.scene.add(m); return m; }

// ---- Cars: a painted body and the dark and light parts, each one shape drawn many times ----
function carShapes(body) {
  const paintwork = new Pile().box(0, 0.32, 0, 1.76, 0.56, 4.3, body, undefined, 0.05, 0.08).box(0, 1.34, 0.25, 1.3, 0.1, 1.9, body, undefined, 0.05, 0.1);
  const parts = new Pile().box(0, 0.86, 0.25, 1.62, 0.5, 2.7, 0x1d2a35, undefined, 0.17, 0.42);
  for (const x of [-0.78, 0.78]) for (const z of [-1.35, 1.35]) parts.box(x, 0, z, 0.24, 0.64, 0.64, 0x16181a);
  for (const x of [-0.62, 0.62]) parts.box(x, 0.58, -2.13, 0.36, 0.16, 0.08, 0xfff6d8);
  return [paintwork, parts.box(0, 0.24, 0, 1.6, 0.16, 4.34, 0x26292c)];
}
function buildCars() {
  V.cars = carShapes(0xffffff).map(p => crowd(p, 40));
  const lamp = new THREE.PlaneGeometry(0.36, 0.17).translate(0, 0.68, 2.19);
  V.tails = new THREE.InstancedMesh(lamp, new THREE.MeshBasicMaterial(), 82); V.tails.frustumCulled = false; V.scene.add(V.tails);
  V.taxi = new THREE.Group(); for (const p of carShapes(0xffc400)) V.taxi.add(p.mesh(V.plain, true));
  const sign = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.3, 0.28), new THREE.MeshBasicMaterial({ map: texture(paint(128, 40, (g, w, h) => { g.fillStyle = '#fffbe0'; g.fillRect(0, 0, w, h); word(g, 'TAKSI', w / 2, h / 2 + 2, 32, '#111'); })) })); sign.position.set(0, 1.58, 0.1); V.taxi.add(sign);
  V.blink = [-1, 1].map(s => { const m = new Pile().box(s * 0.84, 0.58, 2.16, 0.2, 0.22, 0.14, 0xffa01a).box(s * 0.84, 0.58, -2.12, 0.2, 0.22, 0.14, 0xffa01a).mesh(new THREE.MeshBasicMaterial({ vertexColors: true })); V.taxi.add(m); return m; });
  V.winks = new THREE.InstancedMesh(new Pile().box(0, 0.58, 2.16, 0.2, 0.22, 0.14, 0xffa01a).box(0, 0.58, -2.12, 0.2, 0.22, 0.14, 0xffa01a).mesh(V.plain).geometry, V.blink[0].material, 40); V.winks.frustumCulled = false; V.scene.add(V.winks);
  V.scene.add(V.taxi); V.put = new THREE.Object3D(); V.tone = new THREE.Color();
}
function drawCars(T, c, side, t) {
  const o = V.put;
  T.cars.forEach((a, i) => { o.position.set(a.x, 0, a.z); o.rotation.set(0, -a.h, 0); o.updateMatrix(); for (const m of V.cars) m.setMatrixAt(i, o.matrix); V.cars[0].setColorAt(i, V.tone.set(a.colour)); });
  for (const m of V.cars) { m.count = T.cars.length; m.instanceMatrix.needsUpdate = true; } if (V.cars[0].instanceColor) V.cars[0].instanceColor.needsUpdate = true;
  V.lean += (clamp(c.acc * 0.006, -0.045, 0.045) - V.lean) * 0.12; V.roll += (clamp(c.yaw * c.v * 0.008, -0.05, 0.05) - V.roll) * 0.12;
  V.taxi.position.set(c.x, 0, c.z); V.taxi.rotation.set(V.lean, -c.h, V.roll, 'YXZ');
  V.blink.forEach((m, i) => { m.visible = side === (i ? 1 : -1) && t % 0.7 < 0.38; });
  [...T.cars, c].forEach((a, i) => { for (const s of [0, 1]) { o.position.set(a.x + Math.cos(a.h) * (s ? 0.6 : -0.6), 0, a.z + Math.sin(a.h) * (s ? 0.6 : -0.6)); o.rotation.set(0, -a.h, 0); o.updateMatrix(); V.tails.setMatrixAt(i * 2 + s, o.matrix); V.tails.setColorAt(i * 2 + s, V.tone.set(a.brake ? 0xff3a28 : 0x5a0d0a)); } });
  // The other cars show their turns too, from 30 m before the crossing.
  let n = 0; for (const a of T.cars) {
    const turn = turnOf(a.d, a.e), k = turn === 1 ? 0.84 : -0.84; if (!turn || !a.in && a.s < LEG - 30 || (t + a.pace * 9) % 0.7 > 0.38) continue;
    o.position.set(a.x + Math.cos(a.h) * k, 0, a.z + Math.sin(a.h) * k); o.rotation.set(0, -a.h, 0); o.updateMatrix(); V.winks.setMatrixAt(n++, o.matrix);
  }
  V.winks.count = n; V.winks.instanceMatrix.needsUpdate = true;
  V.tails.count = T.cars.length * 2 + 2; V.tails.instanceMatrix.needsUpdate = V.tails.instanceColor.needsUpdate = true;
}

// ---- People: a body, a head and two legs that step ----
const CLOTHES = [0xd9483b, 0x2f6fb0, 0x3c8c5a, 0xe3a72f, 0x7d4ea0, 0x38404a, 0xd86f9e];
function buildPeople() {
  V.coats = crowd(new Pile().box(0, 0.75, 0, 0.5, 0.75, 0.32, 0xffffff, undefined, 0.05, 0.04), 40);
  V.heads = crowd(new Pile().box(0, 1.52, 0, 0.3, 0.32, 0.3, 0xf0c39c).box(0, 1.76, 0.03, 0.34, 0.14, 0.34, 0x4a3324), 40);
  V.legs = crowd(new Pile().box(0, -0.78, 0, 0.17, 0.8, 0.2, 0x2b3442), 80);
}
// list: [{ x, z, h, look, step, down }]
function drawPeople(list) {
  const o = V.put; V.coats.count = V.heads.count = list.length; V.legs.count = list.length * 2;
  list.forEach((p, i) => {
    o.position.set(p.x, p.down ? -0.5 : 0.1, p.z); o.rotation.set(0, -p.h, 0); o.updateMatrix(); V.coats.setMatrixAt(i, o.matrix); V.heads.setMatrixAt(i, o.matrix); V.coats.setColorAt(i, V.tone.set(CLOTHES[p.look % CLOTHES.length]));
    for (const s of [0, 1]) { const x = s ? 0.12 : -0.12; o.position.set(p.x + Math.cos(p.h) * x, p.down ? 0.3 : 0.88, p.z + Math.sin(p.h) * x); o.rotation.set(p.down ? 1.5 : Math.sin(p.step + s * Math.PI) * 0.55, -p.h, 0, 'YXZ'); o.updateMatrix(); V.legs.setMatrixAt(i * 2 + s, o.matrix); }
  });
  for (const m of [V.coats, V.heads, V.legs]) m.instanceMatrix.needsUpdate = true; if (V.coats.instanceColor) V.coats.instanceColor.needsUpdate = true;
}

// ---- The navigator's arrows on the street, and the box to stop in ----
const ARROWS_MOST = 24;
function buildGuide() {
  const arrow = new THREE.BufferGeometry(); arrow.setAttribute('position', new THREE.Float32BufferAttribute([-0.7, 0, 0.5, 0, 0, -0.1, 0, 0, -0.9, 0, 0, -0.9, 0, 0, -0.1, 0.7, 0, 0.5], 3));
  V.guide = new THREE.InstancedMesh(arrow, new THREE.MeshBasicMaterial({ color: 0x2f8dff, side: THREE.DoubleSide, transparent: true, opacity: 0.85 }), ARROWS_MOST); V.guide.frustumCulled = false; V.scene.add(lay(V.guide, 3));
  V.stop = new THREE.Group(); const m = new THREE.MeshBasicMaterial({ color: 0x35d06a, transparent: true, opacity: 0.55, side: THREE.DoubleSide });
  const pad = new THREE.Mesh(new THREE.PlaneGeometry(3, 11).rotateX(-Math.PI / 2), m); pad.position.y = 0.02; V.stop.add(lay(pad, 3));
  V.beam = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 26, 10, 1, true), new THREE.MeshBasicMaterial({ color: 0x35d06a, transparent: true, opacity: 0.3, side: THREE.DoubleSide, depthWrite: false })); V.beam.position.set(2.6, 13, 0); V.stop.add(V.beam); V.scene.add(V.stop);
}
function drawGuide(points, goal, c) {
  const o = V.put; V.guide.count = points.length;
  points.forEach((p, i) => { o.position.set(p.x, 0.03, p.z); o.rotation.set(0, -p.h, 0); o.updateMatrix(); V.guide.setMatrixAt(i, o.matrix); }); V.guide.instanceMatrix.needsUpdate = true;
  V.stop.visible = !!goal; if (!goal) return;
  const p = legPose(goal.n, goal.d, goal.s); V.stop.position.set(p.x, 0, p.z); V.stop.rotation.y = -p.h;
  V.beam.material.opacity = 0.3 * clamp((Math.hypot(p.x - c.x, p.z - c.z) - 8) / 30, 0, 1);   // it thins out up close
}

// ---- The camera: behind and above, and higher before a crossing so its side streets show ----
function followTaxi(c, dt, lift) {
  const T = V.tail || (V.tail = { h: c.h, up: 0 }); T.h += clamp(wrap(c.h - T.h) * (1 - Math.exp(-dt * 5)), -2.2 * dt, 2.2 * dt); T.up += (lift - T.up) * (1 - Math.exp(-dt * 1.4));
  // Looking to the side it comes closer and a little higher, and over the car's nose,
  // so it stays over the street and sees past the corner house from the stop line.
  const side = Math.sin(Math.min(Math.abs(view), Math.PI / 2)), h = T.h + view, back = (8.5 + 2.5 * T.up) * (1 - side) + 4 * side, up = 4.4 + 4.6 * T.up * (1 - side * 0.6);
  V.camera.position.set(c.x - Math.sin(h) * back + Math.sin(T.h) * 4 * side, up, c.z + Math.cos(h) * back - Math.cos(T.h) * 4 * side); V.camera.rotation.set((-0.2 - 0.2 * T.up) * (1 - side * 0.4), -h, 0, 'YXZ');
}
function fitView() {
  const el = V.renderer.domElement, w = el.clientWidth, h = el.clientHeight; if (!w || !h || (w === V.w && h === V.h)) return;
  V.w = w; V.h = h; V.renderer.setSize(w, h, false); fov();
}
function fov() {
  if (!V.h) return; for (const cam of [V.camera, V.cab.camera]) { cam.aspect = V.w / V.h; cam.fov = V.w > V.h ? 52 : inside ? 76 : 70; cam.updateProjectionMatrix(); } }
function drawView(G, dt) {
  fitView(); const c = G.taxi, at = c.at;
  followTaxi(c, dt, !at.road || LEG - at.s < 27 || (at.road.zebra && at.s > 8 && at.s < ZEBRA) ? 1 : 0);
  drawLamps(G.T.t); drawCars(G.T, c, G.side, G.T.t); drawPeople(folk()); drawGuide(G.arrows, G.goal, c);
  const s = V.sun.target.position.set(c.x + Math.sin(c.h) * 20, 0, c.z - Math.cos(c.h) * 20); V.sun.position.set(s.x + 48, 75, s.z + 34);
  if (inside) drawInside(c); else V.renderer.render(V.scene, V.camera); tune(dt);
}
// A slow phone: fewer pixels first, then no shadows; a phone far behind drops the shadows at once (Ralli v2).
const STEPS = [2, 1.5, 1.15, 1.15, 0.85];
function tune(dt) {
  if (dt <= 0) return;
  V.frames.push(dt); if (V.frames.length < 90 && V.frames.reduce((a, b) => a + b, 0) < 2) return;
  const mid = V.frames.sort((a, b) => a - b)[V.frames.length >> 1]; V.frames = [];
  if (mid < 1 / 42 || V.slow >= STEPS.length - 1) return;
  V.slow = mid > 1 / 27 ? Math.max(3, V.slow + 1) : V.slow + 1; V.sun.castShadow = V.slow < 3; V.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, STEPS[V.slow]));
}
