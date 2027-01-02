// Ralli v3 (#1172): the car breaking up, as it is seen: metal pushed in where it was hit, parts that hang,
// come off and stay on the ground, bits and smoke. What is broken is decided in fysiikka.js.
'use strict';

// The same shape in small triangles, so that metal can bend between its corners. Each edge is halved
// by its own length alone, so neighbours stay joined.
function fine(geometry, max) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry, all = Object.values(g.attributes), names = Object.keys(g.attributes), at = names.indexOf('position'), out = names.map(() => []);
  const corner = i => all.map(a => Array.from(a.array.slice(i * a.itemSize, (i + 1) * a.itemSize)));
  const far = (a, b) => Math.hypot(...a[at].map((v, j) => v - b[at][j])), middle = (a, b) => a.map((list, k) => list.map((v, j) => (v + b[k][j]) / 2));
  const cutUp = (a, b, c) => {
    const ab = far(a, b), bc = far(b, c), ca = far(c, a), most = Math.max(ab, bc, ca);
    if (most <= max) { for (const p of [a, b, c]) p.forEach((list, k) => out[k].push(...list)); return; }
    if (ab < most) return bc === most ? cutUp(b, c, a) : cutUp(c, a, b);   // the longest edge first
    const m = middle(a, b); cutUp(a, m, c); cutUp(m, b, c);
  };
  for (let i = 0; i < g.attributes.position.count; i += 3) cutUp(corner(i), corner(i + 1), corner(i + 2));
  const made = new THREE.BufferGeometry(); names.forEach((n, k) => made.setAttribute(n, new THREE.Float32BufferAttribute(out[k], all[k].itemSize))); return made;
}
// How far the hits have pushed the metal that was at (x, y, z).
function dentAt(dents, x, y, z) {
  const d = [0, 0, 0];
  for (const h of dents) {
    const deep = Math.min(0.75, 0.08 + (h.v - 2) * 0.045), reach = 0.6 + deep * 1.2, far = Math.hypot(x - h.x, z - h.z); if (far >= reach) continue;
    const crumple = 0.9 + noise(x * 5 + y * 3, z * 5 - y * 4) * 0.35, w = deep * smooth(reach, 0.1, far) * crumple * (y > 1.05 ? 0.3 : 1);
    d[0] += h.nx * w; d[1] += w * 0.3 * (y - 0.5); d[2] += h.nz * w;
  }
  const much = Math.hypot(...d) / 0.8; return much > 1 ? d.map(v => v / much) : d;
}
// Keeps a mesh's whole shape, and bends it from there each time. `off`: where the mesh's own zero is in the car.
// `tone`: the whole colour of a piece that loses its paint, `worn` what is under it. Glass turns white with cracks.
const BARE = 0xa3a6a8, SHARDS = 0xc9d6dc;
function bendable(mesh, off = [0, 0, 0], tone = null, worn = BARE) {
  const { position: p, normal: n } = mesh.geometry.attributes;
  if (tone !== null) { mesh.material.vertexColors = true; mesh.geometry.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(p.count * 3), 3)); }
  return { mesh, off, tone, worn, pos: p.array.slice(), nor: n.array.slice() };
}
// How hard this stage's hits have been together, in m/s.
const battered = dents => dents.reduce((sum, h) => sum + h.v - 2, 0);
// The paint goes where the metal was pushed, and in scratches all over the car as the hits add up:
// most hits are on the nose, which one does not see from behind.
function wearPaint(shell, dents) {
  const q = shell.mesh.geometry.attributes.color, t = new THREE.Color(), whole = new THREE.Color(shell.tone), worn = new THREE.Color(shell.worn), [ox, oy, oz] = shell.off, all = Math.min(1, battered(dents) / 28), glass = shell.worn === SHARDS;
  for (let i = 0; i < q.count; i++) {
    const j = i * 3, x = shell.pos[j] + ox, y = shell.pos[j + 1] + oy, z = shell.pos[j + 2] + oz, d = Math.hypot(...dentAt(dents, x, y, z));
    const spot = glass ? noise(x * 9 + y * 7, z * 9 - y * 5) : noise(x * 4 + y * 3, z * 4 - y * 6);
    t.copy(whole).lerp(worn, dents.length ? smooth(0.5, 0.9, spot * 0.55 + d * 2 + all * 0.6) * 0.9 : 0); q.setXYZ(i, t.r, t.g, t.b);
  }
  q.needsUpdate = true;
}
function bend(shell, dents) {
  if (shell.tone !== null) wearPaint(shell, dents);
  const { position: p, normal: n } = shell.mesh.geometry.attributes, [ox, oy, oz] = shell.off, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  p.array.set(shell.pos); n.array.set(shell.nor);
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), d = dentAt(dents, x + ox, y + oy, z + oz); p.setXYZ(i, x + d[0], y + d[1], z + d[2]); }
  for (let i = 0; i < p.count && !shell.mesh.geometry.index; i += 3) {
    let moved = false; for (let k = i * 3; k < i * 3 + 9; k++) moved = moved || Math.abs(p.array[k] - shell.pos[k]) > 0.004;
    if (!moved) continue;
    a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1).sub(a); c.fromBufferAttribute(p, i + 2).sub(a); b.cross(c).normalize();
    for (let k = 0; k < 3; k++) n.setXYZ(i + k, b.x, b.y, b.z);
  }
  if (shell.mesh.geometry.index) shell.mesh.geometry.computeVertexNormals();
  p.needsUpdate = n.needsUpdate = true; shell.mesh.geometry.computeBoundingSphere();
}

// How each part hangs (radians round its hinge), how far it has rolled over when it lies on the ground, and how high.
const HANG = { etupuskuri: [0, 0, -0.2], takapuskuri: [0, 0, -0.2], konepelti: [0.85, 0, 0], siipi: [0, 0, -0.38], 'ovi-1': [0, -0.65, 0], ovi1: [0, 0.65, 0], 'peili-1': [0, 0, 1], peili1: [0, 0, -1] };
const LIE = { siipi: [0, 0.24], 'ovi-1': [Math.PI / 2, 0.03], ovi1: [-Math.PI / 2, 0.03], konepelti: [0, 0.03], pyora: [Math.PI / 2, 0.12] };

// Shows on the car what has happened to it since the last picture.
function drawDamage(c, dt) {
  const A = V.auto;
  if (A.car !== c) { A.car = c; A.dented = 0; A.loose.forEach(L => { L.home.add(L.o); L.o.position.copy(L.at); L.o.rotation.set(0, 0, 0); }); A.loose = []; A.bits.life = 0; A.shells.forEach(s => bend(s, [])); }
  if (A.dented !== c.dents.length) { A.dented = c.dents.length; A.shells.forEach(s => bend(s, c.dents)); burst(A, c, c.dents[A.dented - 1]); }
  const shake = Math.sin(c.at.s * 2.1) * clamp(c.vx / 25, 0, 1) * 0.035;
  for (const p of PARTS) {
    const o = A.parts[p.id], state = partState(c, p), hang = HANG[p.id]; if (o.parent !== A.body) continue;
    if (state === 2) throwOff(A, c, p.id, o); else o.rotation.set(...hang.map(v => state ? v + Math.sign(v) * shake : 0));
  }
  for (const id in A.under) A.under[id].visible = A.parts[id].parent !== A.body;
  A.wheels.forEach((q, i) => {
    const side = i % 2 ? 1 : -1;
    if (i === c.lost) { if (q.roll.parent === q.post) throwOff(A, c, 'pyora', q.roll); } else { q.post.rotation.z = side * c.wheels[i] * 0.36; q.post.rotation.y += side * c.wheels[i] * (i < 2 ? 0.16 : 0.1); }
  });
  for (const L of A.loose) if (!L.still) fly(L, dt);
  drawBits(A.bits, dt, c);
}
function throwOff(A, c, id, o) {
  const sin = Math.sin(c.h), cos = Math.cos(c.h), at = o.position.clone(), home = o.parent, x = id === 'pyora' ? o.parent.position.x : at.x, rnd = () => Math.random() - 0.5, [over, up] = LIE[id] || [0, 0.08];
  A.root.updateMatrixWorld(true); V.scene.attach(o);
  const out = Math.sign(x || rnd()) * 2 + rnd(), on = c.vx * 0.75 + 1;
  A.loose.push({ o, home, at, up, flat: new THREE.Quaternion().setFromEuler(new THREE.Euler(0, rnd() - c.h, over, 'YXZ')),
    v: new THREE.Vector3(on * sin + out * cos, 2.6 + Math.random() * 2, -on * cos + out * sin), spin: new THREE.Vector3(rnd(), rnd(), rnd()).multiplyScalar(9), i: c.at.i, still: false });
}
function fly(L, dt) {
  const { o, v, spin } = L, turn = spin.length();
  v.y -= G * dt; o.position.addScaledVector(v, dt); if (turn > 0.01) o.rotateOnWorldAxis(spin.clone().divideScalar(turn), turn * dt);
  const at = V.stage.onRoad(o.position.x, o.position.z, L.i), floor = V.stage.height(o.position.x, o.position.z, at) + L.up; L.i = at.i;
  if (o.position.y > floor || !dt) return;
  // Each bounce takes speed and lays it flatter.
  o.position.y = floor; v.y = Math.abs(v.y) * 0.35; const rub = Math.exp(-dt * 5); v.x *= rub; v.z *= rub; spin.multiplyScalar(Math.exp(-dt * 12)); o.quaternion.slerp(L.flat, Math.min(1, dt * 9));
  if (Math.hypot(v.x, v.z) < 0.25 && v.y < 0.4) { L.still = true; o.quaternion.copy(L.flat); }
}

// ---- Bits of paint, glass and plastic that spray from a hit ----
function makeBits() {
  const n = 90, g = new THREE.BufferGeometry(), tones = ['#1d4fa3', '#17191c', '#b9c6cf', '#17191c', '#2a2d31'].map(t => new THREE.Color(t)), col = [];
  for (let i = 0; i < n; i++) col.push(...tones[i % tones.length].toArray());
  g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const mesh = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.09, vertexColors: true })); mesh.frustumCulled = false; mesh.visible = false; V.scene.add(mesh);
  return { mesh, v: new Float32Array(n * 3), life: 0 };
}
function burst(A, c, hit) {
  const sin = Math.sin(c.h), cos = Math.cos(c.h), p = A.bits.mesh.geometry.attributes.position, v = A.bits.v, fast = Math.min(7, hit.v * 0.4); A.bits.life = 1.6; A.bits.mesh.material.size = V.behind ? 0.08 : 0.035;
  for (let i = 0; i < p.count; i++) {
    p.setXYZ(i, c.x + cos * hit.x - sin * hit.z, c.y + 0.5 + Math.random() * 0.5, c.z + sin * hit.x + cos * hit.z);
    v.set([(Math.random() - 0.5) * fast * 1.6, 1 + Math.random() * fast * 0.8, (Math.random() - 0.5) * fast * 1.6], i * 3);
  }
}
function drawBits(B, dt, c) {
  B.life = Math.max(0, B.life - dt); B.mesh.visible = B.life > 0; if (!B.mesh.visible) return;
  const p = B.mesh.geometry.attributes.position, a = p.array;
  for (let i = 0; i < a.length; i += 3) { B.v[i + 1] -= G * dt; for (let k = 0; k < 3; k++) a[i + k] += B.v[i + k] * dt; if (a[i + 1] < c.y) { a[i + 1] = c.y; B.v[i] = B.v[i + 2] = 0; } }
  p.needsUpdate = true;
}
