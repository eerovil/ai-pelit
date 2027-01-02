// Ralli v3 (#1172): the spectators along a stage. They wave, clap, film and hold flags, and run out of the way
// of a car that leaves the road. Nobody is ever hit. Only drawn: the car and the clock know nothing of them.
'use strict';

const CROWD = { far: 170, room: 2.4, box: [1.35, 2.6], jackets: [0xd23b2f, 0x2b62c4, 0xf2a71b, 0x2f8f4e, 0xe8e8e4, 0x7a3fa0, 0xff7a2a, 0x2a3440] };

// Who stands where: the same people on every phone. At the start and the finish, after the jumps and in the tightest bends.
function crowdOf(stage) {
  const roll = dice(stage.def.seed + 1172), people = [], { pts, def } = stage;
  const group = (s, side, count) => {
    for (let k = 0; k < count; k++) {
      const p = pts[clamp(Math.round((s + (roll() - 0.5) * 22) / STEP), 0, pts.length - 1)], out = def.half + 2.6 + roll() * 3.4, x = p.x + p.rx * side * out, z = p.z + p.rz * side * out;
      const q = { x, z, size: roll() < 0.18 ? 0.66 : 0.92 + roll() * 0.14, jacket: CROWD.jackets[Math.floor(roll() * 8)], does: ['heiluttaa', 'taputtaa', 'kuvaa', 'lippu', 'heiluttaa'][Math.floor(roll() * 5)], beat: roll() * 6, shy: roll() * 1.2 };
      const i = stage.nearest(x, z, 2);
      // Not on another piece of the road, in a tree or on someone's toes.
      if (i < 0 || Math.hypot(pts[i].x - x, pts[i].z - z) < def.half + 2.4 || stage.around(i).some(t => Math.hypot(t.x - x, t.z - z) < t.r + 1) || people.some(o => Math.hypot(o.x - x, o.z - z) < 0.75)) continue;
      people.push({ ...q, s: p.s, homeX: x, homeZ: z, y: stage.ground(x, z).y, yaw: -p.h + side * -Math.PI / 2, run: 0, way: 0 });
    }
  };
  for (const side of [-1, 1]) { group(stage.start + 30, side, 15); group(stage.finish - 9, side, 15); }
  def.crests.forEach(([at, , half], n) => group(at + half * 1.5, n % 2 ? 1 : -1, 12));
  stage.corners.filter(c => c.from > 60).sort((a, b) => a.radius - b.radius).slice(0, 9).forEach((c, n) => group((c.from + c.to) / 2, Math.sign(c.deg) * (n % 3 ? -1 : 1), 13));
  return people;
}

// ---- The figures: a few shared shapes, and only the people near the car in them ----
function buildCrowd(stage, world, id) {
  const people = crowdOf(stage), glow = id === 'yo' ? 0.1 : 0;
  const shape = list => {   // [geometry, x, y, z, colour] in one
    const pos = [], nor = [], col = [], tone = new THREE.Color();
    for (const [geo, x, y, z, colour] of list) { const g = geo.toNonIndexed().translate(x, y, z); tone.set(colour); pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); for (let i = 0; i < g.attributes.position.count; i++) col.push(tone.r, tone.g, tone.b); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); return g;
  };
  const many = (geo, count, more) => { const m = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true, emissive: new THREE.Color(glow, glow, glow), ...more }), count); m.frustumCulled = false; m.castShadow = true; m.count = 0; world.add(m); return m; };
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d), n = people.length;
  const flag = paint(36, 22, (g, w, h) => { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.fillStyle = '#0b3a86'; g.fillRect(10, 0, 6, h); g.fillRect(0, 8, w, 6); });
  const cloth = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.72, 0.44).translate(0.37, 1.02, 0), new THREE.MeshLambertMaterial({ map: texture(flag), side: THREE.DoubleSide, emissive: new THREE.Color(glow, glow, glow) }), n); cloth.frustumCulled = false; cloth.count = 0; world.add(cloth);
  V.crowd = {
    people, t: 0, cloth, tone: new THREE.Color(), base: new THREE.Matrix4(), limb: new THREE.Matrix4(), at: new THREE.Vector3(), size: new THREE.Vector3(), turn: new THREE.Quaternion(), lean: new THREE.Euler(0, 0, 0, 'YXZ'), one: new THREE.Vector3(1, 1, 1),
    body: many(shape([[new THREE.SphereGeometry(0.12, 8, 6), 0, 1.63, 0, 0xe2b08c], [new THREE.CylinderGeometry(0.1, 0.13, 0.11, 8), 0, 1.72, -0.01, 0x2b2f38], [box(0.07, 0.07, 0.05), 0, 1.42, 0.07, 0xe2b08c]]), n),
    coat: many(shape([[new THREE.CylinderGeometry(0.2, 0.17, 0.62, 8).scale(1, 1, 0.68), 0, 1.16, 0, 0xffffff]]), n),
    arm: many(shape([[new THREE.CylinderGeometry(0.06, 0.05, 0.52, 6), 0, -0.24, 0, 0xffffff], [box(0.08, 0.1, 0.08), 0, -0.54, 0, 0xd9d2c8]]), n * 2),
    leg: many(shape([[box(0.14, 0.84, 0.16), 0, -0.42, 0, 0x38404c], [box(0.15, 0.1, 0.26), 0, -0.83, 0.04, 0x1a1b1e]]), n * 2),
    phone: many(shape([[box(0.16, 0.09, 0.02), 0, 1.5, 0.56, 0x101216]]), n),
    stick: many(shape([[new THREE.CylinderGeometry(0.014, 0.014, 1.3, 5), 0, 0.6, 0, 0xd8c9a0]]), n),
  };
}

// Someone in the way of a car that is leaving the road runs aside, as fast as it takes.
function dodge(q, c, move, dt) {
  const { ux, uz, speed, leaves } = move, dx = q.x - c.x, dz = q.z - c.z, along = dx * ux + dz * uz, side = dz * ux - dx * uz, room = CROWD.room + q.shy;
  if (leaves && along > -3 && along < speed * 1.5 + 3 && Math.abs(side) < room) {
    const to = Math.sign(side || q.shy - 0.6) || 1, gap = room - Math.abs(side), step = Math.min(gap, dt * Math.max(4.5, gap / Math.max(0.1, (along - 3) / speed * 0.7)));
    q.x -= uz * to * step; q.z += ux * to * step; q.way = Math.atan2(-uz * to, ux * to); q.run = 0.6;
  }
  // Whatever happens, nobody is inside the car.
  const sin = Math.sin(c.h), cos = Math.cos(c.h), ex = q.x - c.x, ez = q.z - c.z, on = ex * sin - ez * cos, right = ex * cos + ez * sin, [wide, long] = CROWD.box;
  if (Math.abs(on) < long && Math.abs(right) < wide) { const push = (Math.sign(right) || 1) * wide - right; q.x += cos * push; q.z += sin * push; q.way = Math.atan2(cos * push, sin * push); q.run = 0.6; }
  q.run = Math.max(0, q.run - dt);
  const hx = q.homeX - q.x, hz = q.homeZ - q.z, back = Math.hypot(hx, hz);
  q.walks = !q.run && back > 0.05 && Math.hypot(q.homeX - c.x, q.homeZ - c.z) > 9 && Math.hypot(dx, dz) > 6;
  if (q.walks) { const step = Math.min(back, dt * 1.5); q.x += hx / back * step; q.z += hz / back * step; q.way = Math.atan2(hx, hz); }
  if (q.run || q.walks) q.y = V.stage.ground(q.x, q.z).y;
}
function drawCrowd(c, dt) {
  const C = V.crowd, cam = V.camera.position, sin = Math.sin(c.h), cos = Math.cos(c.h), vx = c.vx * sin + c.vy * cos, vz = -c.vx * cos + c.vy * sin, speed = Math.hypot(vx, vz), road = V.stage.pts[c.at.i];
  // Leaving the road: where the car will be beside it in a second. Driving past or round the bend frightens nobody.
  const aside = Math.abs(c.at.lat + (vx * road.rx + vz * road.rz) * 0.9), move = { ux: vx / (speed || 1), uz: vz / (speed || 1), speed, leaves: speed > 3 && aside > V.stage.def.half + 0.8 };
  let n = 0, arms = 0, legs = 0, phones = 0, flags = 0; C.t += dt;
  const limb = (mesh, k, x, y, rx, rz) => { C.lean.set(rx, 0, rz); C.limb.compose(C.at.set(x, y, 0), C.turn.setFromEuler(C.lean), C.one).premultiply(C.base); mesh.setMatrixAt(k, C.limb); };
  for (const q of C.people) {
    const far = Math.hypot(q.x - c.x, q.z - c.z); if (far > CROWD.far) { q.x = q.homeX; q.z = q.homeZ; continue; }
    dodge(q, c, move, dt);
    // Not those behind the camera, nor one so near that they fill the picture.
    const gaze = V.camera.rotation.y, cx = q.x - cam.x, cz = q.z - cam.z; if (-cx * Math.sin(gaze) - cz * Math.cos(gaze) < 0 || (V.behind && Math.hypot(cx, cz) < 1.8)) continue;
    const t = C.t + q.beat, runs = q.run > 0, eager = far < 60 ? 1 : 0.5, want = runs || q.walks ? q.way : far < 90 ? Math.atan2(c.x - q.x, c.z - q.z) : q.yaw;
    q.yaw += wrap(want - q.yaw) * Math.min(1, dt * (runs ? 20 : 5));
    const hop = runs ? Math.abs(Math.sin(t * 11)) * 0.16 : eager === 1 && q.does !== 'kuvaa' ? Math.max(0, Math.sin(t * 7)) * 0.1 : 0, stride = runs ? Math.sin(t * 15) * 0.9 : q.walks ? Math.sin(t * 7) * 0.4 : 0;
    C.lean.set(runs ? 0.32 : 0, q.yaw, 0); C.base.compose(C.at.set(q.x, q.y + hop, q.z), C.turn.setFromEuler(C.lean), C.size.setScalar(q.size));
    C.body.setMatrixAt(n, C.base); C.coat.setMatrixAt(n, C.base); C.coat.setColorAt(n, C.tone.set(q.jacket));
    const swing = Math.sin(t * 8) * 0.35 * eager, busy = runs || q.walks;
    for (const s of [-1, 1]) {
      const [rx, rz] = busy ? [stride * s * 1.1, s * 0.15] : q.does === 'kuvaa' ? [-1.35, -s * 0.28] : q.does === 'taputtaa' ? [-2.2, -s * (0.25 + swing)] : s > 0 ? [0, 2.65 + swing] : [0, -0.15];
      C.arm.setColorAt(arms, C.tone); limb(C.arm, arms++, s * 0.23, 1.4, rx, rz); limb(C.leg, legs++, s * 0.09, 0.88, -stride * s, 0);
    }
    if (q.does === 'kuvaa' && !busy) C.phone.setMatrixAt(phones++, C.base);
    if (q.does === 'lippu' && !busy) { limb(C.stick, flags, 0.48, 1.85, 0, swing * 0.8); C.cloth.setMatrixAt(flags++, C.limb); }
    n++;
  }
  for (const [mesh, count] of [[C.body, n], [C.coat, n], [C.arm, arms], [C.leg, legs], [C.phone, phones], [C.stick, flags], [C.cloth, flags]]) { mesh.count = count; mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true; }
}
