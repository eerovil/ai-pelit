// Ralli v2 (#1094): the car seen from outside, for the view from behind it. It stands in the stage's
// own scene, so the stage's sun and shadows fall on it. The car's own directions, as in ohjaamo.js:
// x right, y up from the ground, -z forward. Its size is the one the trees already feel (bump()).
'use strict';

const WHEELS = { r: 0.33, x: 0.79, front: -1.27, rear: 1.28 };

// Every separate piece costs a phone, twice with its shadow: the still pieces of one colour in a group
// become one. Pieces with a picture on them stay as they are.
function joinPieces(group, max) {
  const byMat = new Map();
  for (const o of group.children) if (o.isMesh && !o.material.map) { if (!byMat.has(o.material)) byMat.set(o.material, []); byMat.get(o.material).push(o); }
  for (const [m, list] of byMat) {
    const pos = [], nor = [], shadow = list.some(o => o.castShadow);
    for (const o of list) {
      o.updateMatrix(); const g = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(o.matrix);
      for (const v of g.attributes.position.array) pos.push(v); for (const v of g.attributes.normal.array) nor.push(v);
      group.remove(o);
    }
    let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    if (max) g = fine(g, max);
    const one = new THREE.Mesh(g, m); one.castShadow = shadow; group.add(one);
  }
}

function buildAuto() {
  const root = new THREE.Group(), body = new THREE.Group(); root.rotation.order = 'YXZ'; root.add(body);
  const mat = (color, more) => new THREE.MeshLambertMaterial({ color, ...more });
  const BLUE = 0x1d4fa3, YELLOW = 0xf3c623, paintwork = mat(0xffffff), dark = mat(0x17191c), glass = new THREE.MeshPhongMaterial({ specular: 0x8fa6b8, shininess: 60 }), white = mat(0xf2f2ee), yellow = mat(YELLOW), metal = mat(0x9aa0a6);
  const add = (geo, m, x, y, z, to) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; (to || body).add(o); return o; };
  const box = (w, h, d, m, x, y, z, to) => add(new THREE.BoxGeometry(w, h, d), m, x, y, z, to);
  // Flat faces between corner points, each wound so that it is seen from outside.
  const faces = (list, m) => {
    const at = [], uv = [];
    for (const [a, b, c, d] of list) { at.push(...a, ...b, ...c, ...a, ...c, ...d); uv.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals();
    return add(g, m, 0, 0, 0);
  };

  // A part that can come off: a group at its hinge, filled with pieces placed as the rest of the car's.
  const parts = {}, under = {}, part = (id, x, y, z) => { const o = parts[id] = new THREE.Group(); o.position.set(x, y, z); body.add(o); return o; };
  const hole = (id, w, h, d, x, y, z) => { const o = box(w, h, d, dark, x, y, z, under[id] || body.add(under[id] = new THREE.Group()) && under[id]); o.castShadow = false; return o; };   // seen where the part was

  // ---- The lower body: its side with the wheel arches cut out, pulled across the car ----
  const side = new THREE.Shape(), arch = WHEELS.r + 0.07;
  side.moveTo(-2.08, 0.3); side.lineTo(WHEELS.front - arch, 0.24); side.absarc(WHEELS.front, WHEELS.r, arch, Math.PI + 0.22, -0.22, true);
  side.lineTo(WHEELS.rear - arch, 0.24); side.absarc(WHEELS.rear, WHEELS.r, arch, Math.PI + 0.22, -0.22, true);
  side.lineTo(1.98, 0.34); side.lineTo(2.0, 0.9); side.lineTo(1.9, 0.98); side.lineTo(-0.98, 0.95); side.lineTo(-1.85, 0.83); side.lineTo(-2.1, 0.66); side.closePath();
  const low = new THREE.ExtrudeGeometry(side, { depth: 1.66, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.04, bevelSegments: 2, curveSegments: 10 });
  low.rotateY(-Math.PI / 2); low.translate(0.83, 0, 0); add(low, paintwork, 0, 0, 0);
  box(1.5, 0.5, 3.3, dark, 0, 0.52, 0);   // what one sees through the arches

  // ---- The cabin: glass all round, the roof and its pillars ----
  const B = 0.8, T = 0.58, y0 = 0.96, y1 = 1.4, corner = [[-B, y0, 1.82], [B, y0, 1.82], [T, y1, 1.22], [-T, y1, 1.22], [-B, y0, -0.98], [B, y0, -0.98], [T, y1, -0.32], [-T, y1, -0.32]], [a, b, c, d, e, f, g, h] = corner;
  faces([[a, b, c, d], [f, e, h, g], [b, f, g, c], [e, a, d, h]], glass);
  const roof = add(new THREE.BoxGeometry(2 * T + 0.06, 0.06, 1.66), paintwork, 0, y1 + 0.02, 0.45); roof.rotation.x = 0.01;
  const up = new THREE.Vector3(0, 1, 0), way = new THREE.Vector3();
  const pillar = (p, q, w) => { way.set(q[0] - p[0], q[1] - p[1], q[2] - p[2]); const o = add(new THREE.CylinderGeometry(w, w, way.length(), 6), paintwork, (p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2); o.quaternion.setFromUnitVectors(up, way.normalize()); };
  pillar(a, d, 0.075); pillar(b, c, 0.075); pillar(e, h, 0.04); pillar(f, g, 0.04);
  for (const s of [-1, 1]) pillar([s * B, y0, 0.42], [s * T, y1, 0.42], 0.04);

  // ---- The yellow stripe, the wing, the scoop, the bumpers, the doors' numbers ----
  box(0.3, 0.012, 1.67, yellow, 0, y1 + 0.052, 0.45).castShadow = false;
  const bonnet = part('konepelti', 0, 0.99, -0.98);
  box(1.5, 0.02, 0.9, paintwork, 0, 0.938, -1.42, bonnet).rotation.x = -0.137; box(0.3, 0.012, 0.88, yellow, 0, 0.953, -1.42, bonnet).rotation.x = -0.137;
  hole('konepelti', 1.4, 0.02, 0.84, 0, 0.934, -1.42).rotation.x = -0.137; box(0.55, 0.1, 0.4, metal, 0.1, 0.95, -1.45, under.konepelti); box(0.24, 0.1, 0.2, yellow, -0.45, 0.95, -1.3, under.konepelti);
  const wing = part('siipi', -0.45, 1.27, 1.66);
  box(0.36, 0.09, 0.3, dark, 0, y1 + 0.08, 0.0);
  box(1.44, 0.035, 0.36, paintwork, 0, 1.5, 1.72, wing).rotation.x = -0.12;
  for (const s of [-1, 1]) {
    box(0.03, 0.32, 0.4, paintwork, s * 0.71, 1.42, 1.7, wing); box(0.04, 0.42, 0.14, dark, s * 0.45, 1.27, 1.66, wing);
    box(0.2, 0.12, 0.1, paintwork, s * 0.96, 1.02, -0.72, part('peili' + s, s * 0.86, 1, -0.72));
    const door = part('ovi' + s, s * 0.89, 0.63, -0.6); box(0.02, 0.62, 1.2, paintwork, s * 0.895, 0.63, 0.01, door); hole('ovi' + s, 0.006, 0.58, 1.14, s * 0.882, 0.63, 0.01);
    box(0.02, 0.34, 0.03, dark, s * 0.6, 0.2, 1.72); box(0.3, 0.34, 0.02, dark, s * WHEELS.x, 0.27, 1.76);   // the mud flaps
    const sign = add(new THREE.PlaneGeometry(0.62, 0.42), mat(0xffffff, { map: texture(paint(128, 88, (q, w, k) => { q.fillStyle = '#fff'; q.fillRect(0, 0, w, k); q.fillStyle = '#15181c'; q.font = '900 74px system-ui, sans-serif'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText('7', w / 2, k / 2 + 5); })) }), s * 0.91, 0.66, 0.02, door);
    sign.rotation.y = s * Math.PI / 2; sign.castShadow = false;
    box(0.36, 0.13, 0.04, white, s * 0.6, 0.72, -2.1);   // the headlamps
  }
  box(1.7, 0.2, 0.1, dark, 0, 0.42, 2.02, part('takapuskuri', -0.8, 0.42, 2.02)); box(0.52, 0.12, 0.02, white, 0, 0.66, 2.04); hole('takapuskuri', 1.2, 0.14, 0.02, 0, 0.42, 2.03);
  const nose = part('etupuskuri', -0.8, 0.42, -2.16); box(1.72, 0.22, 0.12, dark, 0, 0.42, -2.17, nose); box(0.9, 0.07, 0.13, metal, 0, 0.42, -2.175, nose).castShadow = false; hole('etupuskuri', 1.1, 0.16, 0.02, 0, 0.42, -2.135);
  const pipe = add(new THREE.CylinderGeometry(0.05, 0.05, 0.2, 10).rotateX(Math.PI / 2), metal, 0.5, 0.3, 2.04); pipe.castShadow = false;
  box(1.1, 0.05, 0.02, yellow, 0, 0.9, 2.045).castShadow = false;
  // The tail lamps glow at night and light up under the brake.
  const lamp = new THREE.MeshBasicMaterial({ color: 0x8c1210 });
  for (const s of [-1, 1]) box(0.34, 0.16, 0.04, lamp, s * 0.64, 0.76, 2.03).castShadow = false;

  // ---- The wheels: white rims with spokes, so one sees them roll ----
  const tyre = new THREE.CylinderGeometry(WHEELS.r, WHEELS.r, 0.22, 20).rotateZ(Math.PI / 2), rim = new THREE.CylinderGeometry(0.2, 0.2, 0.232, 16).rotateZ(Math.PI / 2), spoke = new THREE.BoxGeometry(0.24, 0.35, 0.045);
  const wheels = [[-1, WHEELS.front], [1, WHEELS.front], [-1, WHEELS.rear], [1, WHEELS.rear]].map(([s, z]) => {
    const post = new THREE.Group(), roll = new THREE.Group(); post.position.set(s * WHEELS.x, WHEELS.r, z); post.add(roll); root.add(post);
    add(tyre, dark, 0, 0, 0, roll); add(rim, metal, 0, 0, 0, roll).castShadow = false;
    for (let i = 0; i < 3; i++) { const o = add(spoke, white, 0, 0, 0, roll); o.rotation.x = i * Math.PI / 3; o.castShadow = false; }
    return { post, roll, front: z < 0 };
  });

  for (const w of wheels) joinPieces(w.roll);
  const shells = [V.cab.skin];   // the bonnet the driver sees bends with the rest
  for (const g of [...Object.values(parts), ...Object.values(under), body]) {
    const { x, y, z } = g.position; g.children.forEach(o => { if (o.isMesh) { o.position.x -= x; o.position.y -= y; o.position.z -= z; } });
    for (const o of g.children) if (o.isMesh && o.material.map) { o.updateMatrix(); o.geometry = fine(o.geometry.applyMatrix4(o.matrix), 0.3); o.position.set(0, 0, 0); o.rotation.set(0, 0, 0); }
    joinPieces(g, 0.3); for (const o of g.children) if (o.isMesh) shells.push(bendable(o, [x, y, z], ...(o.material === paintwork ? [BLUE] : o.material === glass ? [0x141b22, SHARDS] : [])));
  }

  // A soft patch on the ground for when the sun casts no shadows: without either the car seems to float.
  const patch = texture(paint(64, 64, (q, w) => { const r = q.createRadialGradient(w / 2, w / 2, w * 0.2, w / 2, w / 2, w / 2); r.addColorStop(0, 'rgba(0,0,0,.6)'); r.addColorStop(1, 'rgba(0,0,0,0)'); q.fillStyle = r; q.fillRect(0, 0, w, w); }));
  const blob = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 5.4).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: patch, transparent: true, depthWrite: false })); blob.position.y = 0.06; root.add(blob);

  // ---- What the wheels throw up: soft puffs that stay behind on the road ----
  const N = 80, geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3).setUsage(THREE.DynamicDrawUsage)); geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(N * 4), 4).setUsage(THREE.DynamicDrawUsage));
  const soft = texture(paint(64, 64, (q, w) => { const r = q.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(1, 'rgba(255,255,255,0)'); q.fillStyle = r; q.fillRect(0, 0, w, w); }));
  const puffs = new THREE.Points(geo, new THREE.PointsMaterial({ size: 1.1, map: soft, vertexColors: true, transparent: true, depthWrite: false })); puffs.frustumCulled = false;
  V.scene.add(root, puffs);
  return { root, blob, body, wheels, lit: [[paintwork, 0x0b2350], [yellow, 0x4a3a08], [white, 0x55524c], [dark, 0x07080a], [metal, 0x1c1d1f]], lamp, parts, under, shells, loose: [], car: null, dented: 0, bits: makeBits(), puffs, dust: Array.from({ length: N }, () => ({ x: 0, y: 0, z: 0, vx: 0, vz: 0, life: 0 })), next: 0, due: 0, fume: 0, colour: new THREE.Color(), smoke: new THREE.Color('#a9adb0'), x: 0, z: 0, y: 0 };
}

const DUST = { sora: ['#b39f84', 0.42], yo: ['#6d7683', 0.2], lumi: ['#f4f7fc', 0.38] };
function drawAuto(c, dt, input) {
  const A = V.auto, f = Math.min(1, dt * 9);
  A.root.position.set(c.x, V.eyeY, c.z);
  // The ground leans the whole car; on its springs the body also leans out of a bend and dives under the brake.
  A.root.rotation.set(Math.atan(c.pitch), -c.h, -Math.atan(c.roll));
  // Without a wheel it sinks to that corner.
  const lost = c.lost >= 0, lx = lost ? (c.lost < 2 ? -0.045 : 0.045) : 0, lz = lost ? (c.lost % 2 ? -0.1 : 0.1) : 0;
  A.x += (clamp(c.ax * 0.005, -0.05, 0.05) + lx - A.x) * f; A.z += (clamp(c.ay * 0.007, -0.07, 0.07) + lz - A.z) * f; A.y += (clamp((1 - c.load) * 0.05, -0.05, 0.06) - (lost ? 0.05 : 0) - A.y) * f;
  A.body.rotation.set(A.x, 0, A.z); A.body.position.y = A.y;
  for (const w of A.wheels) { w.post.rotation.y = w.front ? -c.steer : 0; if (w.roll.parent === w.post && (w.front || !input.hand)) w.roll.rotation.x = -(c.wheel % (2 * Math.PI)); }
  const night = V.look.dark; A.braking = input.brake > 0.05 && c.vx > 0.5;
  A.lamp.color.set(A.braking ? 0xff2a1c : night ? 0xa01510 : 0x7a1512);
  drawDamage(c, dt);
  A.blob.visible = !V.sun.castShadow && c.air <= 0;
  drawDust(c, dt, A);
}
function drawDust(c, dt, A) {
  const speed = Math.hypot(c.vx, c.vy), [tone, strong] = DUST[V.stage.def.id], sin = Math.sin(c.h), cos = Math.cos(c.h), p = A.puffs.geometry.attributes.position, q = A.puffs.geometry.attributes.color, vx = c.vx * sin + c.vy * cos, vz = -c.vx * cos + c.vy * sin;
  A.puffs.visible = V.slow < 3; if (!A.puffs.visible) return;
  A.colour.set(tone); A.due += dt * (c.air > 0 || !V.behind ? 0 : clamp((speed - 4) * 1.6, 0, 40) + c.slide * 30 + c.spin * 25);
  for (; A.due >= 1; A.due--) {
    const d = A.dust[A.next = (A.next + 1) % A.dust.length], s = A.next % 2 ? 0.75 : -0.75;
    // It is dragged along a little, or at full speed it would be out of the picture at once.
    Object.assign(d, { x: c.x + cos * s - sin * 1.6, y: c.y + 0.25, z: c.z + sin * s + cos * 1.6, vx: vx * 0.7 + Math.random() - 0.5, vz: vz * 0.7 + Math.random() - 0.5, life: 1, smoke: false });
  }
  // A smashed nose smokes, in both views.
  A.fume += dt * clamp((c.engine - 12) * 0.9, 0, V.behind ? 34 : 14);
  for (; A.fume >= 1; A.fume--) Object.assign(A.dust[A.next = (A.next + 1) % A.dust.length], { x: c.x + sin * 1.5 + cos * (Math.random() - 0.5), y: c.y + 1, z: c.z - cos * 1.5 + sin * (Math.random() - 0.5), vx: vx * 0.88, vz: vz * 0.88, life: 1, smoke: true });
  A.dust.forEach((d, i) => {
    d.life = Math.max(0, d.life - dt * (d.smoke ? 1.1 : 1.7)); d.x += d.vx * dt; d.z += d.vz * dt; d.y += dt * (d.smoke ? 2.6 : 0.7); d.vx *= 1 - Math.min(1, dt); d.vz *= 1 - Math.min(1, dt);
    // Thin right before the camera, so it never covers the road.
    const near = smooth(V.behind ? 1.5 : 0.8, V.behind ? 4 : 2.5, Math.hypot(d.x - V.camera.position.x, d.z - V.camera.position.z));
    p.setXYZ(i, d.x, d.y, d.z); const t = d.smoke ? A.smoke : A.colour; q.setXYZW(i, t.r, t.g, t.b, d.life * (d.smoke ? (V.behind ? 0.85 : 0.5) : strong) * near);
  });
  p.needsUpdate = q.needsUpdate = true;
}
// At night the lamps shine away from the car: a little light of its own keeps its shape in sight.
function autoFor(id) { for (const [m, glow] of V.auto.lit) m.emissive.set(id === 'yo' ? glow : 0); }
function clearDust() { V.auto.dust.forEach(d => { d.life = 0; }); V.auto.due = 0; }

// ---- The camera behind the car ----
// It looks where the car is going rather than where its nose points, so a slide is seen from the side.
// It turns and climbs softly and never leans, bobs or shakes (#709).
const TAIL = { back: 7, up: 3, clear: 1.1, look: 0.19, turn: 2.2 };
function followCar(c, dt) {
  const cam = V.camera, fresh = !V.tail, beta = c.vx > 4 ? clamp(Math.atan2(c.vy, c.vx), -0.7, 0.7) * smooth(4, 9, c.vx) : 0, to = c.h + beta * 0.8;
  const T = V.tail || (V.tail = { h: c.h, lift: 0 });
  if (!fresh) T.h += clamp(wrap(to - T.h) * (1 - Math.exp(-dt * 6)), -TAIL.turn * dt, TAIL.turn * dt);   // in a spin it does not whip round
  const x = c.x - Math.sin(T.h) * TAIL.back, z = c.z + Math.cos(T.h) * TAIL.back, y = V.eyeY + TAIL.up - V.tilt * TAIL.back;
  // A bank or a hill behind the car lifts the camera at once and lets it down softly.
  const need = Math.max(0, V.stage.height(x, z, V.stage.onRoad(x, z, c.at.i)) + TAIL.clear - y);
  T.lift = Math.max(need, fresh ? 0 : T.lift - T.lift * Math.min(1, dt * 2));
  cam.position.set(x, y + T.lift, z); cam.rotation.set(Math.atan(V.tilt) - TAIL.look - Math.atan(T.lift / TAIL.back) * 0.8, -T.h, 0, 'YXZ');
}
// How far from its trunk a tree covers the view at the camera's height, by its type.
const COVER = [t => 0.3 + t.size * 0.19, () => 1, () => 0.6, () => 0];
// The trees between the camera and the car are left out while they are there.
function clearView(c) {
  const cam = V.camera.position, dx = c.x - cam.x, dz = c.z - cam.z, all = dx * dx + dz * dz, now = new Set();
  if (V.behind) for (const t of V.stage.around(c.at.i)) {
    const u = clamp(((t.x - cam.x) * dx + (t.z - cam.z) * dz) / all, 0, 1), way = COVER[t.type](t);
    if (u < 0.9 && Math.hypot(cam.x + dx * u - t.x, cam.z + dz * u - t.z) < way) now.add(t);
  }
  for (const t of V.gone) if (!now.has(t)) stand(t, true);
  for (const t of now) if (!V.gone.has(t)) stand(t, false);
  V.gone = now;
}
function stand(t, up) {
  const w = V.stands.get(t); if (!w) return;
  if (!w.whole) { w.whole = new THREE.Matrix4(); w.mesh.getMatrixAt(w.i, w.whole); w.none = w.whole.clone().scale(new THREE.Vector3(0, 0, 0)); }
  w.mesh.setMatrixAt(w.i, up ? w.whole : w.none); w.mesh.instanceMatrix.needsUpdate = true;
}
