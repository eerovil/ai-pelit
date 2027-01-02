// Ralli v1 (#784): the inside of the car, seen by its driver: the dashboard, the wheel with the
// driver's hands on it, the pillars and roll cage, the bonnet, the co-driver's notebook, and the
// windscreen with rain, dirt and cracks. It is a small scene of its own, drawn over the stage.
// The car's own directions: x right, y up from the ground, -z forward.
'use strict';

const WHEEL = { x: EYE.x, y: 0.87, z: -0.5, r: 0.17, lean: 0.42 };

function buildCab() {
  // The nearest thing, the wheel's rim, is 0.35 m from the eyes, so 0.15 shows everything.
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(54, 1, 0.15, 6), car = new THREE.Group();
  const sky = new THREE.HemisphereLight(0xffffff, 0x333333, 1), sun = new THREE.DirectionalLight(0xffffff, 1);
  scene.add(sky, sun, sun.target, car);
  camera.position.set(EYE.x, EYE.y, EYE.z);
  const mats = {}, mat = (c, o) => mats[c] || (mats[c] = new THREE.MeshLambertMaterial({ color: c, ...o }));
  const add = (geo, m, x, y, z, to) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); (to || car).add(o); return o; };
  const box = (w, h, d, c, x, y, z, to) => add(new THREE.BoxGeometry(w, h, d), mat(c), x, y, z, to);
  const up = new THREE.Vector3(0, 1, 0), dir = new THREE.Vector3();
  const lay = (o, a, b) => { dir.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); o.scale.y = dir.length(); o.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); o.quaternion.setFromUnitVectors(up, dir.normalize()); return o; };
  const bar = (a, b, r, c, to) => lay(add(new THREE.CylinderGeometry(r, r, 1, 10), mat(c), 0, 0, 0, to), a, b);
  // A shape drawn from the side ([z, y] points) and pulled across the car.
  const across = (points, wide, m) => {
    const s = new THREE.Shape(points.map(([z, y]) => new THREE.Vector2(z, y))), g = new THREE.ExtrudeGeometry(s, { depth: wide, bevelEnabled: false });
    g.rotateY(-Math.PI / 2); g.translate(wide / 2, 0, 0); return add(g, m, 0, 0, 0);
  };

  // ---- Bonnet, dashboard, doors, pillars, cage ----
  const paintwork = new THREE.MeshLambertMaterial({ map: texture(paint(256, 256, (g, w, h) => {
    g.fillStyle = '#1d4fa3'; g.fillRect(0, 0, w, h); g.fillStyle = '#f3c623'; g.fillRect(w * 0.4, 0, w * 0.2, h); g.fillStyle = '#fff'; g.fillRect(w * 0.385, 0, w * 0.015, h); g.fillRect(w * 0.6, 0, w * 0.015, h);
  })) });
  const hood = new THREE.PlaneGeometry(1.62, 1.05, 8, 6), hp = hood.attributes.position;
  for (let i = 0; i < hp.count; i++) { const x = hp.getX(i), y = hp.getY(i), t = (y + 0.525) / 1.05; hp.setXYZ(i, x * (1 - 0.12 * t), 0.965 - 0.1 * t * t - 0.09 * (x / 0.81) ** 4 + (Math.abs(x) > 0.3 && Math.abs(x) < 0.62 ? 0.014 : 0), -1.12 - t * 1.05); }
  hood.computeVertexNormals();
  // The bonnet on its hinge at the windscreen, and the engine bay one sees once it is gone.
  const lid = new THREE.Group(), bay = new THREE.Group(); lid.position.set(0, 0.965, -1.12); car.add(lid, bay); hood.translate(0, -0.965, 1.12);
  const skin = add(hood, paintwork, 0, 0, 0, lid); box(0.3, 0.05, 0.2, 0x3a3e44, 0, 0, -0.38, lid);   // the air scoop
  box(1.5, 0.05, 1, 0x1b1d20, 0, 0.78, -1.62, bay); box(0.6, 0.12, 0.5, 0x8d939a, 0.05, 0.84, -1.6, bay); box(0.26, 0.12, 0.2, 0xf3c623, -0.5, 0.84, -1.4, bay); box(1.5, 0.1, 0.06, 0x1d4fa3, 0, 0.83, -2.14, bay);
  const mirrors = {}, doors = {};
  across([[-0.7, 0.55], [-0.66, 0.86], [-0.7, 0.925], [-0.8, 0.96], [-1.16, 0.95], [-1.16, 0.55]], 1.5, mat(0x55585e));
  box(0.42, 0.2, 0.05, 0x6a6e75, 0.02, 0.77, -0.655);   // the switch panel in the middle
  [0xd23b2f, 0xe8b923, 0x4bb05a, 0x4a86d8, 0xdddddd, 0xdddddd].forEach((c, i) => box(0.026, 0.026, 0.02, c, -0.12 + (i % 3) * 0.075, 0.81 - Math.floor(i / 3) * 0.07, -0.622));
  const mirror = new THREE.MeshLambertMaterial({ map: texture(paint(32, 32, (g, w, h) => { const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, '#b9cbd8'); q.addColorStop(0.45, '#8fa3ad'); q.addColorStop(0.55, '#42513a'); q.addColorStop(1, '#6b5a45'); g.fillStyle = q; g.fillRect(0, 0, w, h); })) });
  for (const s of [-1, 1]) {
    bar([s * 0.74, 0.9, -1.1], [s * 0.6, 1.47, -0.42], 0.034, 0x3c4046);          // the windscreen pillar
    bar([s * 0.68, 0.55, -0.98], [s * 0.565, 1.44, -0.36], 0.018, 0xb4b8be);       // the cage beside it
    bar([s * 0.565, 1.44, -0.36], [s * 0.56, 1.44, 0.6], 0.018, 0xb4b8be);
    doors[s] = box(0.05, 0.42, 1.5, 0x5a5e66, s * 0.79, 0.74, -0.38);
    bar([s * 0.74, 0.5, -0.9], [s * 0.74, 0.9, 0.3], 0.018, 0xb4b8be);
    const m = box(0.19, 0.12, 0.06, 0x1d4fa3, s * 0.98, 1.0, -0.86); m.rotation.y = -s * 0.25; mirrors[s] = m;   // the side mirror
    add(new THREE.PlaneGeometry(0.16, 0.09), mirror, 0, 0, 0.032, m);
  }
  bar([-0.565, 1.44, -0.36], [0.565, 1.44, -0.36], 0.018, 0xb4b8be);
  box(1.3, 0.04, 0.5, 0x50535a, 0, 1.5, -0.18);
  add(new THREE.BoxGeometry(1.24, 0.07, 0.02), new THREE.MeshBasicMaterial({ color: 0x050607 }), 0, 1.46, -0.46);   // the dark band along the top of the glass
  box(0.21, 0.055, 0.03, 0x0c0d0f, 0, 1.375, -0.5);
  add(new THREE.PlaneGeometry(0.19, 0.04), mat(0x5d6a74), 0, 1.375, -0.484);

  // ---- The co-driver's knees and notebook ----
  const pages = texture(paint(128, 160, (g, w, h) => { g.fillStyle = '#f6f2e4'; g.fillRect(0, 0, w, h); g.strokeStyle = '#2b3a66'; g.lineWidth = 3; g.font = '700 22px system-ui'; g.fillStyle = '#2b3a66'; ['O4 100', 'V2 kir', 'O6 50', 'hyppy', 'V5 200', 'O1'].forEach((t, i) => g.fillText(t, 12, 26 + i * 24)); }));
  const book = add(new THREE.BoxGeometry(0.19, 0.012, 0.24), new THREE.MeshLambertMaterial({ map: pages }), 0.34, 0.83, -0.52); book.rotation.x = 0.75;
  bar([0.47, 0.8, -0.47], [0.62, 0.72, 0.05], 0.05, 0x24406e); add(new THREE.SphereGeometry(0.042, 10, 8), mat(0x2a2a2e), 0.455, 0.805, -0.5);

  // ---- The wheel, with the hands on it, and the column's display ----
  const post = new THREE.Group(), wheel = new THREE.Group(); post.position.set(WHEEL.x, WHEEL.y, WHEEL.z); post.rotation.x = -WHEEL.lean; post.add(wheel); car.add(post);
  add(new THREE.TorusGeometry(WHEEL.r, 0.0165, 12, 40), mat(0x45484e), 0, 0, 0, wheel);
  add(new THREE.CylinderGeometry(0.045, 0.045, 0.03, 20).rotateX(Math.PI / 2), mat(0x6b7078), 0, 0, -0.02, wheel);
  for (const a of [0, Math.PI, -Math.PI / 2]) { const s = box(WHEEL.r, 0.032, 0.008, 0x8b9198, Math.cos(a) * WHEEL.r / 2, Math.sin(a) * WHEEL.r / 2, -0.012, wheel); s.rotation.z = a; }
  box(0.036, 0.036, 0.036, 0xf3c623, 0, WHEEL.r, 0, wheel);   // the mark at the top tells which way it is turned
  add(new THREE.CylinderGeometry(0.03, 0.03, 0.3, 12).rotateX(Math.PI / 2), mat(0x141517), 0, 0, -0.18, post);
  const hands = [-1, 1].map(s => {
    const g = new THREE.Group(); g.position.set(s * WHEEL.r * 0.985, 0.02, 0.012); wheel.add(g);
    const palm = add(new THREE.SphereGeometry(0.037, 14, 10), mat(0xb3261e), 0, 0, 0, g); palm.scale.set(0.85, 1.35, 0.8);
    for (let i = 0; i < 4; i++) { const f = add(new THREE.CapsuleGeometry(0.0105, 0.03, 3, 8), mat(0xe9e6df), -s * 0.012, 0.036 - i * 0.023, 0.016, g); f.rotation.z = Math.PI / 2; }
    const thumb = add(new THREE.CapsuleGeometry(0.012, 0.03, 3, 8), mat(0xb3261e), -s * 0.03, 0.03, 0.01, g); thumb.rotation.z = s * 0.9;
    return { g, side: s, arm: add(new THREE.CylinderGeometry(0.034, 0.05, 1, 12), mat(0x24406e), 0, 0, 0) };
  });
  const dc = document.createElement('canvas'); dc.width = 256; dc.height = 128;
  const dt = texture(dc), screen = add(new THREE.PlaneGeometry(0.17, 0.085), new THREE.MeshBasicMaterial({ map: dt, toneMapped: false }), WHEEL.x, 1.04, -0.82); screen.rotation.x = -0.2;
  box(0.185, 0.1, 0.03, 0x24272b, WHEEL.x, 1.038, -0.84).rotation.x = -0.2;
  const lever = new THREE.Group(); lever.position.set(0, 0.55, -0.5); car.add(lever);
  bar([0, 0, 0], [0, 0.29, 0], 0.012, 0xaeb4ba, lever); bar([0, 0.29, 0], [0, 0.4, 0], 0.015, 0xd23b2f, lever);

  // ---- The windscreen ----
  const gc = document.createElement('canvas'); gc.width = 384; gc.height = 192;
  const gt = texture(gc), glass = new THREE.BufferGeometry();
  glass.setAttribute('position', new THREE.Float32BufferAttribute([-0.72, 0.95, -1.08, 0.72, 0.95, -1.08, 0.6, 1.435, -0.468, -0.6, 1.435, -0.468], 3));
  glass.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); glass.setIndex([0, 1, 2, 0, 2, 3]);
  const pane = add(glass, new THREE.MeshBasicMaterial({ map: gt, transparent: true, depthWrite: false, side: THREE.DoubleSide }), 0, 0, 0); pane.renderOrder = 2;
  const wipers = [-0.3, 0.36].map(x => { const g = new THREE.Group(); g.position.set(x, 0.955, -1.085); g.rotation.x = 0.9; car.add(g); bar([0, 0, 0], [0, 0.42, 0], 0.007, 0x0a0a0b, g); return g; });
  return { lid, bay, mirrors, doors, skin: bendable(skin, [0, 0.965, -1.12]), hits: null, dented: 0, scene, camera, car, sky, sun, wheel, hands, lay, screen: { canvas: dc, tex: dt, last: '' }, lever, glass: { canvas: gc, g: gc.getContext('2d'), tex: gt, drops: [], dirt: 0, crack: 0, clock: 0 }, wipers, pos: new THREE.Vector3(), t: 0, wipe: 0 };
}

function cabFor(id) {
  const C = V.cab, g = C.glass;
  C.sky.color.set(V.look.sky); C.sky.groundColor.set(id === 'yo' ? 0x3a3f36 : 0x5c564e); C.sky.intensity = { sora: 1.5, yo: 3.2, lumi: 1.6 }[id];
  C.sun.color.set(V.look.sun); C.sun.intensity = { sora: 1.9, yo: 0.12, lumi: 1.4 }[id];
  g.id = id; g.drops = []; g.crack = 0; g.clock = 0; g.g.clearRect(0, 0, 384, 192); g.tex.needsUpdate = true; C.t = 0;
  C.wipers.forEach(w => { w.rotation.z = -1.25; });
  if (id !== 'yo') {   // dust or road salt outside the arc the wipers have cleaned
    const roll = dice(7), c = g.g; c.fillStyle = id === 'sora' ? 'rgba(150,120,85,.20)' : 'rgba(235,240,250,.24)'; c.fillRect(0, 0, 384, 192);
    c.globalCompositeOperation = 'destination-out'; c.fillStyle = '#000';
    for (const x of [112, 288]) { c.beginPath(); c.moveTo(x, 196); c.arc(x, 196, 158, Math.PI * 1.02, Math.PI * 1.98); c.fill(); }
    c.globalCompositeOperation = 'source-over';
    for (let i = 0; i < 70; i++) { c.fillStyle = `rgba(${id === 'sora' ? '96,74,50' : '245,248,255'},${0.15 + roll() * 0.3})`; c.beginPath(); c.arc(roll() * 384, roll() * 192, 0.4 + roll() * 1.1, 0, 7); c.fill(); }
  }
}

// Rain on the glass: drops gather, and the wipers take them away.
function drawGlass(c, dt) {
  const C = V.cab, G = C.glass, g = G.g;
  if (G.id === 'yo') {
    C.t += dt; const turn = -Math.cos(C.t * 4.2), angle = turn * 1.2;
    C.wipers.forEach(w => { w.rotation.z = -angle; });
    G.clock += dt; if (G.clock < 1 / 22) return;
    const n = Math.min(12, Math.round(G.clock * (90 + Math.abs(c.vx) * 6))); G.clock = 0;
    for (let i = 0; i < n; i++) {
      const x = Math.random() * 384, y = Math.random() * 192, r = 0.8 + Math.random() * 1.9;
      g.fillStyle = 'rgba(12,18,28,.42)'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
      g.fillStyle = 'rgba(205,220,240,.5)'; g.beginPath(); g.arc(x - r * 0.3, y - r * 0.35, r * 0.45, 0, 7); g.fill();
    }
    g.globalCompositeOperation = 'destination-out'; g.fillStyle = 'rgba(0,0,0,.012)'; g.fillRect(0, 0, 384, 192);
    g.strokeStyle = 'rgba(0,0,0,.92)'; g.lineWidth = 16;
    for (const x of [112, 288]) { g.beginPath(); g.moveTo(x, 194); g.lineTo(x + Math.sin(angle) * 160, 194 - Math.cos(angle) * 160); g.stroke(); }
    g.globalCompositeOperation = 'source-over'; G.tex.needsUpdate = true; if (G.crack) crack(G, G.crack);
    return;
  }
  const want = c.damage > 75 ? 2 : c.damage > 40 ? 1 : 0;
  if (want > G.crack) { crack(G, want); G.tex.needsUpdate = true; }
}
function crack(G, much) {
  const g = G.g, roll = dice(77); G.crack = much;
  for (const [x, y, len] of [[306, 60, 60], [60, 128, 80]].slice(0, much)) for (let i = 0; i < 9; i++) {
    let a = i / 9 * 6.28 + roll() * 0.4, px = x, py = y; g.strokeStyle = 'rgba(235,242,250,.5)'; g.lineWidth = 0.8; g.beginPath(); g.moveTo(px, py);
    for (let k = 0; k < 4; k++) { a += (roll() - 0.5) * 0.7; px += Math.cos(a) * len / 4 * roll() * 1.7; py += Math.sin(a) * len / 4 * roll() * 1.7; g.lineTo(px, py); } g.stroke();
  }
}

// Gear, speed and revs, as on a rally car's small display.
function drawDisplay(c, info) {
  const S = V.cab.screen, kmh = Math.round(Math.abs(c.vx) * 3.6), revs = Math.round(clamp((c.rpm - 800) / (CAR.revs - 800), 0, 1) * 16), gear = c.vx < -0.5 ? 'R' : info.held ? 'N' : String(c.gear), key = [kmh, revs, gear, Math.round(c.damage / 5)].join();
  if (key === S.last) return; S.last = key;
  const g = S.canvas.getContext('2d'); g.fillStyle = '#05070a'; g.fillRect(0, 0, 256, 128);
  for (let i = 0; i < 16; i++) { g.fillStyle = i < revs ? (i > 13 ? '#ff4433' : i > 10 ? '#ffc933' : '#5fe07a') : '#1c232b'; g.fillRect(8 + i * 15, 8, 12, 20); }
  g.textBaseline = 'alphabetic'; g.fillStyle = '#ffd84d'; g.font = '900 82px system-ui, sans-serif'; g.textAlign = 'center'; g.fillText(gear, 52, 108);
  g.fillStyle = '#fff'; g.font = '800 62px system-ui, sans-serif'; g.textAlign = 'right'; g.fillText(kmh, 240, 92); g.font = '600 18px system-ui, sans-serif'; g.fillStyle = '#9fb0c0'; g.fillText('km/h', 240, 116);
  if (c.damage > 35) { g.fillStyle = '#ff4433'; g.textAlign = 'left'; g.fillText('VIKA', 100, 116); }
  S.tex.needsUpdate = true;
}

function drawCab(c, dt, input, info) {
  const C = V.cab, from = V.look.from, sin = Math.sin(c.h), cos = Math.cos(c.h), f = Math.min(1, dt * 9);
  // The sun as seen in the car, so its light crosses the dashboard in a corner.
  C.sun.position.set(from[0] * cos + from[2] * sin, from[1], -from[0] * sin + from[2] * cos).multiplyScalar(5);
  C.wheel.rotation.z = -clamp(c.steer / 0.32, -1, 1) * 1.9;
  // The inside gives a centimetre with the springs; the eyes stay where they are (#709).
  C.pos.x += (clamp(c.ay * 0.0009, -0.01, 0.01) - C.pos.x) * f; C.pos.y += (clamp((c.load - 1) * 0.012, -0.012, 0.012) - C.pos.y) * f; C.pos.z += (clamp(c.ax * 0.001, -0.01, 0.01) - C.pos.z) * f;
  C.car.position.copy(C.pos);
  C.lever.rotation.x += ((input.hand ? 0.45 : 0) - C.lever.rotation.x) * Math.min(1, dt * 16);
  C.car.updateMatrixWorld(true);
  for (const h of C.hands) { const p = h.g.getWorldPosition(new THREE.Vector3()).sub(C.car.position); C.lay(h.arm, [EYE.x + h.side * 0.3, 0.74, 0.02], [p.x + h.side * 0.012, p.y - 0.025, p.z + 0.02]); }
  // What the driver sees broken: the bonnet buckles, lifts a little and goes; the mirrors and doors hang and go.
  if (C.hits !== c.dents || C.dented !== c.dents.length) { C.hits = c.dents; C.dented = c.dents.length; bend(C.skin, c.dents); }
  const state = id => partState(c, PARTS.find(p => p.id === id)), shake = Math.sin(c.at.s * 2.1) * clamp(c.vx / 25, 0, 1);
  C.lid.visible = state('konepelti') < 2; C.bay.visible = !C.lid.visible; C.lid.rotation.x = state('konepelti') ? 0.07 + shake * 0.015 : 0;
  for (const s of [-1, 1]) { C.mirrors[s].visible = state('peili' + s) < 2; C.mirrors[s].rotation.z = state('peili' + s) ? -s * (0.9 + shake * 0.1) : 0; C.doors[s].visible = state('ovi' + s) < 2; }
  drawGlass(c, dt); drawDisplay(c, info);
  V.renderer.autoClear = false; V.renderer.clearDepth(); V.renderer.render(C.scene, C.camera); V.renderer.autoClear = true;
}
