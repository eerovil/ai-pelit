'use strict';
// Koiran ulkoilutus v1: the park, the dogs and the leashes in 3D (three.js, the site's shared copy).
// It only reads the walk (world.js). A place (x, y) of the walk is (x, height, -y) here: the way
// home goes away from the camera, which never turns, so "up" on the stick is always onward.

let THREE = null, V3 = null, no3d = false;
const LAYER = { path: 1, road: 2, mat: 3, shadow: 4 };
// Each dog's coat, its ears' colour and its own collar and leash colour (also its name's on screen).
const LOOKS = [
  { fur: '#b9793d', dark: '#7a4a22', own: '#ff5a4a' }, { fur: '#3a3a42', dark: '#1f1f26', own: '#4ab8ff' },
  { fur: '#e8bd6a', dark: '#c0893a', own: '#b46aff' }, { fur: '#9aa0a8', dark: '#5f656e', own: '#ffd23a' },
  { fur: '#f3efe6', dark: '#4a3a30', own: '#3ad48a' },
];

function init3d(T) {
  THREE = T;
  const renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('g'), antialias: true, powerPreference: 'high-performance', reversedDepthBuffer: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#a9dcf2');
  scene.fog = new THREE.Fog(0xa9dcf2, 26, 62);
  const camera = new THREE.PerspectiveCamera(55, 1, 0.5, 120);
  const hemi = new THREE.HemisphereLight(0xffffff, 0x5a7a3a, 1.5), sun = new THREE.DirectionalLight(0xfff2d8, 1.5);
  sun.position.set(-5, 10, 5);
  scene.add(hemi, sun);
  const gfx = window.AiPelitGrafiikka ? AiPelitGrafiikka.setup(THREE, renderer, scene, { zenith: '#4f95d6' }) : null;
  V3 = { renderer, gfx, scene, camera, hemi, sun, park: null, key: '', dogs: [], walker: null, walkerFit: '', w: 0, h: 0, t: 0, frames: 0, ms: 0, tuned: false,
    focus: null, m: new THREE.Matrix4(), q: new THREE.Quaternion(), p: new THREE.Vector3(), s: new THREE.Vector3(), up: new THREE.Vector3(0, 1, 0), v: new THREE.Vector3(), c: new THREE.Color() };
  V3.dayC = ['#a9dcf2', '#f2b48a', '#4a4a7a'].map(h => new THREE.Color(h));
  V3.sunC = ['#fff2d8', '#ffb070', '#8a90d8'].map(h => new THREE.Color(h));
  // The leashes: one mesh of thin rods, enough for five dogs.
  V3.rods = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.035, 0.035, 1, 5), new THREE.MeshLambertMaterial({ color: 0xffffff }), 90);
  V3.rods.frustumCulled = false;
  scene.add(V3.rods);
  V3.poops = [];
}

const lambert = hex => new THREE.MeshLambertMaterial({ color: new THREE.Color(hex) });
function layer(m, rank) { return V3.gfx ? V3.gfx.layer(m, rank) : m; }
let blobTex = null;
function blobShadow(r) {
  if (!blobTex) {
    const cv = document.createElement('canvas'); cv.width = cv.height = 64;
    const x = cv.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, '#fff'); g.addColorStop(0.55, '#bfbfbf'); g.addColorStop(1, '#000');
    x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    blobTex = new THREE.CanvasTexture(cv);
  }
  const m = layer(new THREE.Mesh(new THREE.CircleGeometry(r, 18), new THREE.MeshBasicMaterial({ color: 0, alphaMap: blobTex, transparent: true, opacity: 0.42, depthWrite: false })), LAYER.shadow);
  m.rotation.x = -Math.PI / 2;
  return m;
}
function part(par, geo, mat, x, y, z) { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); par.add(o); return o; }
// One instanced mesh from a list of [x, height, z, width scale, height scale, colour].
function many(par, geo, mat, list) {
  const im = new THREE.InstancedMesh(geo, mat, Math.max(1, list.length));
  im.count = list.length; im.frustumCulled = false;
  list.forEach((a, k) => { put(im, k, a[0], a[1], a[2], a[3], a[4]); if (a[5]) im.setColorAt(k, V3.c.set(a[5])); });
  par.add(im);
  return im;
}
function put(im, k, x, y, z, sx, sy) { im.setMatrixAt(k, V3.m.makeScale(sx, sy, sx).setPosition(x, y, z)); }

function buildPark(w) {
  if (V3.park) { V3.scene.remove(V3.park.g); V3.park.g.traverse(o => { if (o.geometry && !o.userData.keep) o.geometry.dispose(); }); }
  const g = new THREE.Group(), r = rng(w.seed + 5), P = { g, trees: [], cars: [], lamps: [], squirrels: [], passers: [] };
  const ground = part(g, new THREE.PlaneGeometry(160, w.len + 120), lambert('#74b552'), 0, 0, -w.len / 2);
  ground.rotation.x = -Math.PI / 2;
  // The path: a ribbon along pathX, from behind the gate to the door.
  const ribbon = (at, from, to, half) => {
    const pos = [], idx = [];
    for (let y = from, k = 0; y <= to; y += 0.8, k++) {
      const x = at(y);
      pos.push(x - half, 0.02, -y, x + half, 0.02, -y);
      if (k) { const a = k * 2 - 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
    const rg = new THREE.BufferGeometry();
    rg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); rg.setIndex(idx); rg.computeVertexNormals();
    g.add(layer(new THREE.Mesh(rg, lambert('#dcc79a')), LAYER.path));
  };
  ribbon(y => pathX(w, y), -14, w.len + 2.6, PATH_W);
  if (w.bikes.length) ribbon(y => bikeX(w, y), w.len - 12, w.len - 1.5, 0.8);   // where the bicycles join

  // The roads across, with their cars; the bicycles, hedgehogs and chocolate.
  const flat = (geo, col, x, y, rank) => { const m = layer(new THREE.Mesh(geo, lambert(col)), rank); m.rotation.x = -Math.PI / 2; m.position.set(x, 0.025, -y); g.add(m); };
  for (const q of w.roads) {
    flat(new THREE.PlaneGeometry(160, ROAD * 2), '#59606b', 0, q.y, LAYER.road);
    for (const e of [-1, 1]) flat(new THREE.PlaneGeometry(160, 0.12), '#e8e8e8', 0, q.y + e * (ROAD - 0.25), LAYER.mat);
    for (let x = -33; x <= 33; x += 3) flat(new THREE.PlaneGeometry(1.4, 0.14), '#e8e8e8', x, q.y, LAYER.mat);
    q.cars.forEach((c, i) => { const m = carRig(['#e0483a', '#3a7ac8', '#f0b83a', '#8a5ac8'][(P.cars.length + w.seed) % 4]); g.add(m); P.cars.push({ m, q, c }); });
  }
  P.bikes = w.bikes.map((_, i) => { const m = bikeRig(i); g.add(m.g); return m; });
  P.hogs = w.hogs.map(() => { const m = hogRig(); g.add(m); return m; });
  P.choc = w.choc.map(h => { const m = chocRig(); m.position.set(h.x, 0, -h.y); m.rotation.y = h.x * 5; g.add(m); return m; });

  // Trees: those of the walk, and the wood round the park to look at.
  const wood = [];
  for (let k = 0; k < w.len * 1.5; k++) wood.push({ x: (r() < 0.5 ? -1 : 1) * (HALF + 1.6 + r() * 13), y: -12 + r() * (w.len + 34), r: 0.3, kind: r() < 0.6 ? 0 : 1, s: 0.95 + r() * 0.7 });
  const clear = p => w.roads.every(q => Math.abs(q.y - p.y) > ROAD + 0.9) && !(w.bikes.length && p.x > 0 && p.y > w.len - 14 && Math.abs(p.x - bikeX(w, p.y)) < 1.8);
  const all = w.posts.filter(p => !p.lamp).concat(wood.filter(clear));
  many(g, new THREE.CylinderGeometry(0.2, 0.28, 1.5, 7), lambert('#ffffff'), all.map(p => [p.x, 0.7, -p.y, p.r / 0.3, 1, p.kind ? '#e8e4d8' : '#7a5232']));
  const greens = ['#2f7f42', '#3a8a48', '#2a7050'], leaves = ['#86c84a', '#9cce4e', '#74bb48'];
  const tops = [[], []];
  all.forEach(p => { const k = p.kind ? 1 : 0; P.trees.push({ p, k, n: tops[k].length, s: p.s, now: 1 }); tops[k].push([p.x, 0, -p.y, p.s, p.s, (k ? leaves : greens)[(r() * 3) | 0]]); });
  const cone = new THREE.ConeGeometry(1.05, 2.5, 8); cone.translate(0, 2.3, 0);
  const ball = new THREE.IcosahedronGeometry(1.05, 1); ball.translate(0, 2.25, 0);
  P.tops = [many(g, cone, lambert('#ffffff'), tops[0]), many(g, ball, lambert('#ffffff'), tops[1])];

  // Lamp posts, which light up as home comes near.
  const lamps = w.posts.filter(p => p.lamp);
  many(g, new THREE.CylinderGeometry(0.07, 0.1, 2.7, 6), lambert('#3c4450'), lamps.map(p => [p.x, 1.35, -p.y, 1, 1]));
  P.lampM = new THREE.MeshLambertMaterial({ color: 0xfff0c0, emissive: 0xffc860, emissiveIntensity: 0 });
  many(g, new THREE.SphereGeometry(0.24, 10, 8), P.lampM, lamps.map(p => [p.x, 2.8, -p.y, 1, 1]));
  P.poolM = new THREE.MeshBasicMaterial({ color: 0xffd070, transparent: true, opacity: 0, depthWrite: false, alphaMap: (blobShadow(0.1), blobTex) });
  for (const p of lamps) { const c = layer(new THREE.Mesh(new THREE.CircleGeometry(2.6, 20), P.poolM), LAYER.mat); c.rotation.x = -Math.PI / 2; c.position.set(p.x, 0.03, -p.y); g.add(c); }

  // Flowers and tufts.
  const petals = ['#ffffff', '#ffe04a', '#f58ab8', '#b79af5'], fl = [], tuft = [];
  for (let k = 0; k < w.len * 5; k++) {
    const x = (r() - 0.5) * 30, y = -8 + r() * (w.len + 10);
    if (Math.abs(x - pathX(w, y)) < PATH_W + 0.2 || w.roads.some(q => Math.abs(q.y - y) < ROAD + 0.2)) continue;
    if (r() < 0.4) fl.push([x, 0.12, -y, 1, 1, petals[(r() * 4) | 0]]); else tuft.push([x, 0.1, -y, 1, 0.7 + r(), '#5a9c3e']);
  }
  many(g, new THREE.SphereGeometry(0.08, 6, 4), lambert('#ffffff'), fl);
  many(g, new THREE.ConeGeometry(0.09, 0.3, 4), lambert('#ffffff'), tuft);

  // Smells: three small balls that bob over the spot.
  P.smells = many(g, new THREE.SphereGeometry(0.13, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 }), [].concat(...w.smells.map((s, i) => { const c = ['#ff9ad0', '#c79aff', '#ffc060'][i % 3]; return [0, 1, 2].map(() => [s.x, 0.3, -s.y, 1, 1, c]); })));

  w.squirrels.forEach(() => { const s = squirrelRig(); g.add(s); P.squirrels.push(s); });
  w.passers.forEach((p, k) => {
    const o = { man: window.AiPelitAsut3d ? AiPelitAsut3d.figure(THREE, { top: ['#8a5ac8', '#3a9a8a', '#d0683a'][k % 3], bottom: '#4a4a5a' }) : new THREE.Group(), dog: dogRig(LOOKS[(k * 2 + 1) % 5]) };
    g.add(o.man, o.dog.g, o.dog.shadow); P.passers.push(o);
  });

  // The home at the end, and the gate behind the start.
  const hx = pathX(w, w.len + 2.6), h = new THREE.Group(); h.position.set(hx, 0, -(w.len + 2.6)); g.add(h);
  part(h, new THREE.BoxGeometry(8, 3.4, 4), lambert('#c8483a'), 0, 1.7, -2);
  const roof = part(h, new THREE.CylinderGeometry(0.1, 3.3, 2, 4), lambert('#5a4a4a'), 0, 4.35, -2); roof.rotation.y = Math.PI / 4; roof.scale.set(1.9, 1, 1.15);
  part(h, new THREE.BoxGeometry(1.5, 2.4, 0.12), lambert('#ffffff'), 0, 1.2, 0.03);
  part(h, new THREE.BoxGeometry(1.2, 2.2, 0.12), lambert('#3a7ac8'), 0, 1.1, 0.08);
  part(h, new THREE.SphereGeometry(0.07, 8, 6), lambert('#ffd84a'), 0.42, 1.1, 0.18);
  P.winM = new THREE.MeshLambertMaterial({ color: 0xbfe4ff, emissive: 0xffb040, emissiveIntensity: 0.1 });
  for (const x of [-2.6, 2.6]) { part(h, new THREE.BoxGeometry(1.7, 1.4, 0.1), lambert('#ffffff'), x, 1.8, 0.03); part(h, new THREE.BoxGeometry(1.4, 1.1, 0.1), P.winM, x, 1.8, 0.08); }
  const mat = layer(new THREE.Mesh(new THREE.PlaneGeometry(PATH_W * 2, 0.7), new THREE.MeshBasicMaterial({ color: 0xffe14a })), LAYER.mat);
  mat.rotation.x = -Math.PI / 2; mat.position.set(pathX(w, w.len), 0.03, -w.len - 0.35); g.add(mat);
  for (const s of [-1, 1]) for (let k = 0; k < 7; k++) part(g, new THREE.BoxGeometry(0.16, 1.1, 0.16), lambert('#f4efe4'), pathX(w, -0.6) + s * (PATH_W + 0.4 + k * 1.3), 0.55, 0.6);
  for (const s of [-1, 1]) part(g, new THREE.BoxGeometry(8, 0.14, 0.08), lambert('#f4efe4'), pathX(w, -0.6) + s * (PATH_W + 4.3), 0.8, 0.6);
  V3.scene.add(g);
  V3.park = P; V3.key = w.level + ':' + w.seed; V3.focus = null;
}

// A car facing +x: its lights lead the way it drives.
function carRig(col) {
  const g = new THREE.Group(), paint = lambert(col), glass = lambert('#bfe0f0'), dark = lambert('#23262c');
  part(g, new THREE.BoxGeometry(CAR_L * 2, 0.62, 1.5), paint, 0, 0.66, 0);
  part(g, new THREE.BoxGeometry(2, 0.6, 1.3), glass, -0.2, 1.22, 0); part(g, new THREE.BoxGeometry(1.9, 0.12, 1.34), paint, -0.2, 1.56, 0);
  const wheel = new THREE.CylinderGeometry(0.36, 0.36, 0.24, 14); wheel.rotateX(Math.PI / 2);
  for (const x of [-1.15, 1.15]) for (const z of [-0.72, 0.72]) part(g, wheel, dark, x, 0.36, z);
  for (const z of [-0.5, 0.5]) { part(g, new THREE.SphereGeometry(0.15, 10, 8), new THREE.MeshBasicMaterial({ color: 0xfff2b0 }), CAR_L, 0.7, z); part(g, new THREE.BoxGeometry(0.08, 0.16, 0.3), new THREE.MeshBasicMaterial({ color: 0xd02a20 }), -CAR_L, 0.75, z); }
  const sh = blobShadow(1.5); sh.scale.set(1.5, 0.8, 1); sh.position.y = 0.05; g.add(sh);
  return g;
}
// A bicycle and its rider facing +z.
function bikeRig(i) {
  const g = new THREE.Group(), frame = lambert('#e0483a'), dark = lambert('#23262c');
  const tyre = new THREE.TorusGeometry(0.34, 0.05, 7, 20); tyre.rotateY(Math.PI / 2);
  for (const z of [-0.55, 0.55]) part(g, tyre, dark, 0, 0.38, z);
  const bar = (x0, y0, z0, x1, y1, z1) => { const n = Math.hypot(x1 - x0, y1 - y0, z1 - z0), m = part(g, new THREE.CylinderGeometry(0.035, 0.035, n, 6), frame, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); m.quaternion.setFromUnitVectors(V3.up, new THREE.Vector3(x1 - x0, y1 - y0, z1 - z0).normalize()); };
  bar(0, 0.38, -0.55, 0, 0.85, -0.25); bar(0, 0.85, -0.25, 0, 0.85, 0.4); bar(0, 0.4, 0, 0, 0.85, 0.4); bar(0, 0.4, 0, 0, 0.38, -0.55); bar(0, 0.38, 0.55, 0, 1.08, 0.36); bar(-0.28, 1.08, 0.36, 0.28, 1.08, 0.36);
  const man = window.AiPelitAsut3d ? AiPelitAsut3d.figure(THREE, { top: ['#f0b83a', '#4ab8a8'][i % 2], bottom: '#33405a' }) : new THREE.Group(), J = man.userData.joints;
  man.position.set(0, 0.12, -0.25); g.add(man);
  if (J) { J.body.rotation.x = 0.3; J.armL.rotation.x = J.armR.rotation.x = -1.15; }
  const sh = blobShadow(0.7); sh.scale.set(0.6, 1.3, 1); sh.position.y = 0.05; g.add(sh);
  return { g, J };
}
function hogRig() {
  const g = new THREE.Group(), pale = lambert('#d9b48a'), dark = lambert('#1f1a18');
  part(g, new THREE.IcosahedronGeometry(0.36, 1), lambert('#5f4632'), 0, 0.3, -0.05).scale.set(0.9, 0.8, 1.15);
  const N = 26, spikes = new THREE.InstancedMesh(new THREE.ConeGeometry(0.04, 0.24, 5), lambert('#8a6a4a'), N), one = new THREE.Object3D();
  for (let k = 0; k < N; k++) {
    const a = k * 2.4, h = 0.15 + 0.85 * (k / N), q = Math.sqrt(1 - h * h * 0.98), v = new THREE.Vector3(Math.cos(a) * q, h, Math.sin(a) * q);
    one.position.set(v.x * 0.36, 0.28 + v.y * 0.3, v.z * 0.42 - 0.08); one.quaternion.setFromUnitVectors(V3.up, v.normalize()); one.updateMatrix();
    spikes.setMatrixAt(k, one.matrix);
  }
  g.add(spikes);
  const face = new THREE.Group(); g.add(face); g.userData.face = face;
  part(face, new THREE.ConeGeometry(0.17, 0.36, 10), pale, 0, 0.24, 0.46).rotation.x = Math.PI / 2;
  part(face, new THREE.SphereGeometry(0.05, 8, 6), dark, 0, 0.24, 0.65);
  for (const x of [-0.08, 0.08]) part(face, new THREE.SphereGeometry(0.03, 8, 6), dark, x, 0.32, 0.47);
  g.scale.setScalar(1.25);
  return g;
}
// A bar of chocolate, half out of its red wrapping, on a bright ring so it is seen on the grass.
function chocRig() {
  const g = new THREE.Group(), ring = layer(new THREE.Mesh(new THREE.RingGeometry(0.42, 0.52, 22), new THREE.MeshBasicMaterial({ color: 0xff7a5a, transparent: true, opacity: 0.8 })), LAYER.mat);
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.03; g.add(ring);
  part(g, new THREE.BoxGeometry(0.42, 0.1, 0.36), lambert('#d8322a'), -0.2, 0.14, 0);
  for (const x of [0.06, 0.2, 0.34]) for (const z of [-0.09, 0.09]) part(g, new THREE.BoxGeometry(0.12, 0.13, 0.15), lambert('#5a2f1a'), x, 0.13, z);
  g.scale.setScalar(1.25);
  return g;
}

function squirrelRig() {
  const g = new THREE.Group(), fur = lambert('#d9642a'), pale = lambert('#f7dfc0'), dark = lambert('#222222');
  const s = (r, m, x, y, z) => part(g, new THREE.SphereGeometry(r, 9, 7), m, x, y, z);
  s(0.2, fur, 0, 0.24, 0).scale.set(0.85, 1.2, 0.9); s(0.12, pale, 0, 0.24, 0.1);
  s(0.14, fur, 0, 0.54, 0.07); s(0.025, dark, -0.06, 0.57, 0.19); s(0.025, dark, 0.06, 0.57, 0.19);
  for (const x of [-0.07, 0.07]) part(g, new THREE.ConeGeometry(0.045, 0.13, 5), fur, x, 0.7, 0.05);
  s(0.17, fur, 0, 0.42, -0.24).scale.set(0.7, 1.7, 0.8); s(0.13, pale, 0, 0.72, -0.26);
  g.scale.setScalar(1.25);
  return g;
}
// A dog facing +z.
function dogRig(L) {
  const g = new THREE.Group(), fur = lambert(L.fur), dark = lambert(L.dark), black = lambert('#1a1a1a'), own = lambert(L.own), white = lambert('#ffffff');
  const body = new THREE.Group(); g.add(body);
  const ball = (par, r, m, x, y, z) => part(par, new THREE.SphereGeometry(r, 12, 9), m, x, y, z);
  const trunk = part(body, new THREE.CapsuleGeometry(0.2, 0.42, 4, 12), fur, 0, 0.5, 0); trunk.rotation.x = Math.PI / 2;
  ball(body, 0.17, dark, 0, 0.6, -0.12).scale.set(1, 0.6, 1.3);                     // a saddle patch
  const collar = part(body, new THREE.TorusGeometry(0.15, 0.045, 7, 16), own, 0, 0.66, 0.3); collar.rotation.x = -0.9;
  const head = new THREE.Group(); head.position.set(0, 0.8, 0.42); body.add(head);
  ball(head, 0.2, fur, 0, 0, 0); ball(head, 0.11, fur, 0, -0.05, 0.19); ball(head, 0.05, black, 0, 0, 0.29);
  for (const s of [-1, 1]) { ball(head, 0.045, white, s * 0.085, 0.06, 0.165); ball(head, 0.027, black, s * 0.087, 0.065, 0.2); }
  const ears = [-1, 1].map(s => { const e = new THREE.Group(); e.position.set(s * 0.16, 0.13, -0.02); head.add(e); ball(e, 0.09, dark, s * 0.03, -0.1, 0).scale.set(0.5, 1.4, 0.9); return e; });
  const tail = new THREE.Group(); tail.position.set(0, 0.6, -0.4); body.add(tail);
  const tl = part(tail, new THREE.CapsuleGeometry(0.05, 0.28, 3, 7), dark, 0, 0.15, -0.09); tl.rotation.x = -0.6;
  const legs = [[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([x, z]) => {
    const l = new THREE.Group(); l.position.set(x * 0.13, 0.42, z * 0.25); body.add(l);
    part(l, new THREE.CylinderGeometry(0.055, 0.05, 0.4, 7), fur, 0, -0.2, 0); ball(l, 0.07, white, 0, -0.38, 0.03);
    return l;
  });
  g.scale.setScalar(1.35);
  return { g, body, head, ears, tail, legs, shadow: blobShadow(0.62), run: 0, L };
}
// `spd` metres a second; `mood`: sniff, squat, warn.
function poseDog(r, x, y, face, spd, dt, mood) {
  r.g.position.set(x, 0, -y); r.g.rotation.y = Math.PI - face;
  r.shadow.position.set(x, 0.04, -y);
  r.run += spd * dt * 4.2;
  const a = Math.min(0.85, spd * 0.2), k = Math.min(1, dt * 12);
  r.legs.forEach((l, i) => { l.rotation.x = Math.sin(r.run + (i === 0 || i === 3 ? 0 : Math.PI)) * a; });
  r.body.position.y += ((mood === 'squat' ? -0.12 : Math.abs(Math.sin(r.run)) * a * 0.08) - r.body.position.y) * k;
  r.body.rotation.x += ((mood === 'squat' ? -0.42 : mood === 'warn' ? 0.16 : 0) - r.body.rotation.x) * k;
  r.head.rotation.x += ((mood === 'sniff' ? 0.9 : mood === 'squat' ? 0.5 : 0) - r.head.rotation.x) * k;
  r.head.position.y += ((mood === 'sniff' ? 0.5 : 0.8) - r.head.position.y) * k;
  r.tail.rotation.z = Math.sin(V3.t * (mood === 'sniff' ? 16 : 9)) * 0.45;
  r.ears.forEach((e, i) => { e.rotation.z = (i ? 1 : -1) * Math.abs(Math.sin(r.run)) * a * 0.7; });
  r.g.position.x += mood === 'warn' ? Math.sin(V3.t * 60) * 0.03 : 0;
}

function walkerRig(id) {
  const o = window.AiPelitOutfits && id && AiPelitOutfits.get(id);
  const g = window.AiPelitAsut3d ? AiPelitAsut3d.figure(THREE, o || { top: '#2f9a6a', bottom: '#2c3a5a' }) : new THREE.Group();
  const sh = blobShadow(0.6); V3.scene.add(g, sh);
  return { g, J: g.userData.joints, shadow: sh, run: 0, fall: 0 };
}
function poseWalker(r, x, y, face, spd, dt, k) {
  const J = r.J, down = k && k.down > 0, brace = k && k.hold && !down;
  r.fall += ((down ? 1 : 0) - r.fall) * Math.min(1, dt * 9);
  r.g.position.set(x, r.fall * 0.22, -y); r.g.rotation.set(0, Math.PI - face, 0);
  r.g.rotateX(r.fall * 1.45);   // face down, arms ahead
  if (r.shadow) { r.shadow.position.set(x, 0.04, -y); r.shadow.scale.setScalar(1 + r.fall * 0.5); }
  if (!J) return;
  r.run += spd * dt * 3;
  const a = Math.min(0.7, spd * 0.26), s = Math.sin(r.run) * a;
  J.legL.rotation.x = brace ? -0.35 + s * 0.5 : s; J.legR.rotation.x = brace ? 0.3 - s * 0.5 : -s;
  J.kneeL.rotation.x = Math.max(0, -s) * 1.1; J.kneeR.rotation.x = Math.max(0, s) * 1.1;
  J.armL.rotation.x = r.fall * -2.6 + (brace ? -0.95 : -s) * (1 - r.fall);
  // The right hand holds the leashes: out ahead, further the harder they pull.
  J.armR.rotation.x = r.fall * -2.8 + (brace ? -0.7 : -0.75 - Math.min(0.6, (k ? k.pull : 0) * 0.2)) * (1 - r.fall);
  J.elbR.rotation.x = brace ? -0.7 : -0.25; J.elbL.rotation.x = brace ? -0.7 : -0.2;
  J.body.rotation.x = brace ? -0.2 : k ? Math.min(0.3, k.strain * 1.4) : 0;
}

// ---- The leashes ----
let rodN = 0;
function rod(ax, ay, az, bx, by, bz, col) {
  if (rodN >= 90) return;
  const v = V3.v.set(bx - ax, by - ay, bz - az), n = v.length();
  if (n < 1e-4) return;
  V3.q.setFromUnitVectors(V3.up, v.divideScalar(n));
  V3.m.compose(V3.p.set((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2), V3.q, V3.s.set(1, n, 1));
  V3.rods.setMatrixAt(rodN, V3.m); V3.rods.setColorAt(rodN++, V3.c.set(col));
}
function drawLeash(w, d, hand, at) {
  const L = LOOKS[d.i % LOOKS.length], pts = [hand];
  if (!d.wraps.length) for (const o of w.dogs) {
    const q = o !== d && w.twist[Math.min(o.i, d.i) + '-' + Math.max(o.i, d.i)];
    if (!q || !q.n || o.wraps.length) continue;
    // Twisted together: both strings meet in one knot on the way to the two dogs.
    const k = 0.2 + 0.12 * q.n, mx = (at[d.i].x + at[o.i].x) / 2, mz = (at[d.i].z + at[o.i].z) / 2;
    pts.push({ x: hand.x + (mx - hand.x) * k, y: 0.85, z: hand.z + (mz - hand.z) * k });
    break;
  }
  for (const q of d.wraps) {
    // Round the outside of the trunk, on the side the string bends.
    const a = pts[pts.length - 1], dx = q.p.x - a.x, dz = -q.p.y - a.z, n = Math.hypot(dx, dz) || 1, e = q.p.r + 0.05;
    pts.push({ x: q.p.x + dz / n * e * q.side, y: 0.7, z: -q.p.y - dx / n * e * q.side });
    if (Math.abs(q.bend) > 1.5) pts.push({ x: q.p.x + dx / n * e, y: 0.7, z: -q.p.y + dz / n * e });
    if (Math.abs(q.bend) > 3.4) pts.push({ x: q.p.x - dz / n * e * q.side, y: 0.62, z: -q.p.y + dx / n * e * q.side }, { x: q.p.x - dx / n * e, y: 0.6, z: -q.p.y - dz / n * e });
  }
  const e = at[d.i], slack = clamp((d.leash - leashPath(w, d)) / 3, 0, 1) * (1 - d.taut), last = pts[pts.length - 1];
  for (let k = 1; k < 6; k++) { const f = k / 6; pts.push({ x: last.x + (e.x - last.x) * f, y: Math.max(0.06, last.y + (e.y - last.y) * f - Math.sin(f * Math.PI) * slack * 0.9), z: last.z + (e.z - last.z) * f }); }
  pts.push(e);
  for (let k = 1; k < pts.length; k++) rod(pts[k - 1].x, pts[k - 1].y, pts[k - 1].z, pts[k].x, pts[k].y, pts[k].z, L.own);
}

// ---- One frame ----
// `mine`: the figure this phone moves (null: the menu, a watcher sees the followed one).
function render3d(w, mine, dt, outfit) {
  const R = V3.renderer, cv = R.domElement, cw = cv.clientWidth || innerWidth, ch = cv.clientHeight || innerHeight, P0 = V3.park;
  V3.t += dt;
  if (cw !== V3.w || ch !== V3.h) { V3.w = cw; V3.h = ch; R.setSize(cw, ch, false); V3.camera.aspect = cw / ch; V3.camera.fov = cw > ch ? 40 : 55; V3.camera.updateProjectionMatrix(); }
  if (!P0 || V3.key !== w.level + ':' + w.seed) buildPark(w);
  const P = V3.park, k = w.walker, spot = o => o.draw || o, ks = spot(k);

  // It is evening by the time home is near, however long the walk takes; never too dark to see.
  const way = clamp(ks.y / w.len, 0, 1), f = way * 1.1, a = f < 1 ? 0 : 1, q = clamp(f - a, 0, 1), dark = clamp((way - 0.6) * 1.4, 0, 0.55);
  V3.scene.background.copy(V3.dayC[a]).lerp(V3.dayC[a + 1], q); V3.scene.fog.color.copy(V3.scene.background);
  V3.sun.color.copy(V3.sunC[a]).lerp(V3.sunC[a + 1], q);
  V3.hemi.intensity = 1.5 - dark * 0.55; V3.sun.intensity = 1.5 - dark * 0.8;
  P.lampM.emissiveIntensity = dark * 1.5; P.poolM.opacity = dark * 0.45; P.winM.emissiveIntensity = 0.1 + dark * 1.3;

  // The walker and the dogs.
  if (!V3.walker || V3.walkerFit !== (outfit || '')) { if (V3.walker) V3.scene.remove(V3.walker.g, V3.walker.shadow); V3.walker = walkerRig(outfit); V3.walkerFit = outfit || ''; }
  poseWalker(V3.walker, ks.x, ks.y, ks.face, k.down > 0 ? 0 : Math.hypot(k.vx, k.vy), dt, k);
  while (V3.dogs.length > w.dogs.length) { const r = V3.dogs.pop(); V3.scene.remove(r.g, r.shadow); }
  w.dogs.forEach((d, i) => {
    const r = V3.dogs[i] || (V3.dogs[i] = dogRig(LOOKS[i % LOOKS.length]), V3.scene.add(V3.dogs[i].g, V3.dogs[i].shadow), V3.dogs[i]), s = spot(d);
    r.g.visible = !(d.hurt > 0 && w.ph === 'play' && Math.sin(V3.t * 22) > 0.55);   // blinks: safe for now
    poseDog(r, s.x, s.y, s.face, Math.hypot(d.vx, d.vy), dt, d.eat > 0.03 ? 'sniff' : d.squat > 0 ? 'squat' : d.dash > DASH_T ? 'warn' : d.sniff > 0.03 ? 'sniff' : '');
  });

  // Leashes, from the hand to each collar.
  V3.scene.updateMatrixWorld();
  const H = V3.walker.J ? V3.walker.J.handR.getWorldPosition(new THREE.Vector3()) : new THREE.Vector3(ks.x, 1, -ks.y);
  const at = V3.dogs.map(r => r.body.localToWorld(new THREE.Vector3(0, 0.72, 0.26)));
  rodN = 0;
  w.dogs.forEach(d => drawLeash(w, d, H, at));
  P.passers.forEach((o, i) => {
    const p = w.passers[i], e = passerDog(w, p);
    o.r = o.r || { g: o.man, J: o.man.userData.joints, run: i, fall: 0 };
    poseWalker(o.r, pathX(w, p.y) + 0.5, p.y, Math.PI, w.ph === 'play' ? 1.1 : 0, dt, null);
    poseDog(o.dog, e.x, e.y, Math.PI, w.ph === 'play' ? 1.1 : 0, dt, '');
    rod(e.x, 0.85, -e.y - 0.4, pathX(w, p.y) + 0.8, 1.0, -p.y + 0.3, '#f4efe4');
  });
  V3.rods.count = rodN; V3.rods.instanceMatrix.needsUpdate = true; if (V3.rods.instanceColor) V3.rods.instanceColor.needsUpdate = true;

  // The dangers.
  for (const o of P.cars) { const x = carX(w, o.c); o.m.position.set(x, 0, -carY(o.q, o.c)); o.m.rotation.y = o.c.dir > 0 ? 0 : Math.PI; o.m.visible = Math.abs(x) < 23; }
  P.bikes.forEach((o, i) => {
    const p = bikeAt(w, w.bikes[i]), dx = clamp(p.x - (o.x ?? p.x), -0.1, 0.1) * 3, t = w.t * 7;
    o.x = p.x;
    o.g.position.set(p.x, 0, -p.y); o.g.rotation.y = Math.atan2(dx, 0.3);
    if (o.J) { o.J.legL.rotation.x = -0.9 + Math.sin(t) * 0.35; o.J.legR.rotation.x = -0.9 - Math.sin(t) * 0.35; o.J.kneeL.rotation.x = 1 - Math.sin(t) * 0.4; o.J.kneeR.rotation.x = 1 + Math.sin(t) * 0.4; }
  });
  P.hogs.forEach((g, i) => {
    const h = w.hogs[i], p = hogAt(w, h);
    g.position.set(p.x, h.done ? 0 : Math.abs(Math.sin(w.t * 6)) * 0.03, -p.y);
    if (!h.done) g.rotation.y = Math.atan2(Math.cos(w.t * 0.45 + h.ph), Math.sin(w.t * 0.3 + h.ph));
    g.userData.face.visible = !h.done;
  });
  P.choc.forEach((g, i) => { g.visible = !w.choc[i].done; });

  // Smells bob, and are gone once sniffed.
  w.smells.forEach((s, i) => { for (let j = 0; j < 3; j++) { const t = V3.t * 1.8 + i + j * 2.1; put(P.smells, i * 3 + j, s.x + Math.cos(t) * 0.26, 0.28 + j * 0.2 + Math.sin(t * 1.3) * 0.06, -s.y + Math.sin(t) * 0.26, s.done ? 0 : 1, s.done ? 0 : 1); } });
  P.smells.instanceMatrix.needsUpdate = true;
  w.squirrels.forEach((s, i) => {
    const g = P.squirrels[i], u = s.up, tx = s.tree.x + (s.x - s.tree.x) * 0.2, ty = s.tree.y + (s.y - s.tree.y) * 0.2;
    const run = Math.min(1, u * 2.2), up = clamp((u - 0.45) / 0.55, 0, 1);
    g.position.set(s.x + (tx - s.x) * run, up * 2.4 + (u ? 0 : Math.abs(Math.sin(V3.t * 3 + i)) * 0.05), -(s.y + (ty - s.y) * run));
    g.rotation.set(up > 0 ? -1.3 : 0, Math.atan2(s.tree.x - s.x, -(s.tree.y - s.y)) + (u ? 0 : Math.PI), 0);
    g.visible = u < 1;
  });
  while (V3.poops.length < w.poops.length) { const g = new THREE.Group(), m = lambert('#6a4220'); [[0.2, 0.09], [0.15, 0.24], [0.09, 0.37]].forEach(([r, y]) => part(g, new THREE.SphereGeometry(r, 10, 7), m, 0, y, 0).scale.y = 0.62); g.scale.setScalar(1.2); V3.scene.add(g); V3.poops.push(g); }
  V3.poops.forEach((g, i) => { const p = w.poops[i]; g.visible = !!p; if (p) g.position.set(p.x, 0, -p.y); });

  // The camera: over the shoulder of this phone's own figure, with the others kept in sight.
  let fx = ks.x, fy = ks.y;
  if (mine && mine !== k) { const s = spot(mine); fx = s.x * 0.65 + ks.x * 0.35; fy = s.y * 0.65 + ks.y * 0.35; }
  else if (w.dogs.length) { let ax = 0, ay = 0; for (const d of w.dogs) { const s = spot(d); ax += s.x; ay += s.y; } fx = fx * 0.65 + ax / w.dogs.length * 0.35; fy = fy * 0.75 + ay / w.dogs.length * 0.25; }
  if (!V3.focus || Math.hypot(V3.focus.x - fx, V3.focus.y - fy) > 8) V3.focus = { x: fx, y: fy };
  const e = 1 - Math.exp(-dt * 5); V3.focus.x += (fx - V3.focus.x) * e; V3.focus.y += (fy - V3.focus.y) * e;
  const land = cw > ch, hgt = land ? 11 : 14, back = land ? 9.5 : 10;
  V3.camera.position.set(V3.focus.x, hgt, -V3.focus.y + back);
  V3.camera.lookAt(V3.focus.x, 0, -V3.focus.y - (land ? 1.6 : 1.2));

  // A treetop between the camera and somebody shrinks out of the way.
  const near = [ks].concat(w.dogs.map(spot)), moved = [false, false], sl = hgt / back;
  for (const t of P.trees) {
    const dy0 = t.p.y - V3.focus.y;
    if (dy0 > 14 || dy0 < -16) continue;
    const hides = near.some(o => { const d = o.y - t.p.y; return d > -0.6 && d < 4.2 / sl * t.s && Math.abs(o.x - t.p.x) < 1.35 * t.s; }), want = hides ? 0.3 : 1;
    if (Math.abs(want - t.now) < 0.01) continue;
    t.now += (want - t.now) * Math.min(1, dt * 8);
    put(P.tops[t.k], t.n, t.p.x, (1 - t.now) * 1.0, -t.p.y, t.s * t.now, t.s * t.now); moved[t.k] = true;
  }
  P.tops.forEach((m, i) => { if (moved[i]) m.instanceMatrix.needsUpdate = true; });
  R.render(V3.scene, V3.camera);
}
// Screen px of a place of the walk, for the names and pop-ups ui.js writes over the picture.
function project(x, y, h) {
  if (!V3 || no3d) return { x: W / 2, y: H / 2 };
  const v = V3.v.set(x, h, -y).project(V3.camera);
  return { x: (v.x + 1) / 2 * W, y: (1 - v.y) / 2 * H };
}
// A slow phone: the glow off first, then fewer pixels (Pomppukeppi v7's tune()).
function tune(ms) {
  if (!V3 || V3.tuned || ms > 500) return;
  V3.frames++; V3.ms += ms;
  if (V3.frames < 90) return;
  const fps = 1000 / (V3.ms / V3.frames), pr = V3.renderer.getPixelRatio();
  V3.frames = 0; V3.ms = 0;
  if (!V3.warm) { V3.warm = true; return; }   // the first frames build the shaders
  if (fps >= 27) V3.tuned = true;
  else if (V3.gfx && V3.gfx.bloom()) V3.gfx.bloom(false);
  else if (pr > 1) { V3.renderer.setPixelRatio(Math.max(1, pr - 0.5)); V3.w = 0; }
  else V3.tuned = true;
}
