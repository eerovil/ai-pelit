'use strict';
// Koulupako v1: the picture, on the WebGL canvas #g under the 2D canvas #c. It only reads the rules'
// place. A phone that cannot draw WebGL gets G3D.failed and a Finnish note.
window.G3D = { failed: false, ready: false, draw() {}, resize() {} };
// softBox: a box with rounded edges. fuse: many shapes in one, each with its own colour.
function softBox(T, w, h, d, r) {
  const g = new T.BoxGeometry(1, 1, 1, 3, 3, 3), p = g.attributes.position, n = g.attributes.normal, half = [w / 2, h / 2, d / 2];
  r = Math.min(r, ...half);
  for (let i = 0; i < p.count; i++) {
    const v = [p.getX(i), p.getY(i), p.getZ(i)], q = v.map((c, a) => Math.sign(c) * (Math.abs(c) > 0.4 ? half[a] : half[a] - r));
    const e = q.map((c, a) => clamp(c, r - half[a], half[a] - r)), o = q.map((c, a) => c - e[a]), L = Math.hypot(...o) || 1;
    p.setXYZ(i, ...e.map((c, a) => c + o[a] / L * r)); n.setXYZ(i, ...o.map(c => c / L));
  }
  return g;
}
function fuse(T, parts) {
  const pos = [], nor = [], col = [], C = new T.Color(), v = new T.Vector3(), M = new T.Matrix4(), N = new T.Matrix3();
  for (const { geo, color, at, rot, size } of parts) {
    M.compose(new T.Vector3(...at), new T.Quaternion().setFromEuler(new T.Euler(...(rot || [0, 0, 0]))), new T.Vector3(...(size || [1, 1, 1])));
    N.getNormalMatrix(M); C.set(color);
    const g = geo.index ? geo.toNonIndexed() : geo, P = g.attributes.position, Q = g.attributes.normal;
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i).applyMatrix4(M); pos.push(v.x, v.y, v.z);
      v.fromBufferAttribute(Q, i).applyMatrix3(N).normalize(); nor.push(v.x, v.y, v.z);
      col.push(C.r, C.g, C.b);
    }
  }
  const out = new T.BufferGeometry();
  for (const [k, a] of [['position', pos], ['normal', nor], ['color', col]]) out.setAttribute(k, new T.Float32BufferAttribute(a, 3));
  out.computeBoundingSphere();
  return out;
}
// What the air looks like in each place: [fog from, fog to, overhead, light from below].
const AIR = [[30, 90, '#7fb0d0', '#b8a888'], [7, 36, '#0c1216', '#4a5a60'], [16, 70, '#160806', '#ff7a2a'], [18, 60, '#10161e', '#6a7078'], [55, 260, '#4c9be0', '#9ab07a']];
const GUARD_FIT = { skin: '#eac09a', hair: '#4a3222', top: '#2b3f73', bottom: '#1d2233', shoe: '#101014', cape: null, head: null };

window.THREE_LIB.then(T => {
  const el = document.getElementById('g');
  let rd;
  try { rd = new T.WebGLRenderer({ canvas: el, antialias: true, reversedDepthBuffer: true }); } catch (e) { G3D.failed = true; return; }
  let pr = Math.min(devicePixelRatio || 1, 2);
  rd.setPixelRatio(pr); rd.shadowMap.enabled = true; rd.shadowMap.type = T.PCFShadowMap;
  // Near 0.15 m: in the pipes and the stalls the camera comes that close to a wall.
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(66, 1, 0.15, 400);
  scene.background = new T.Color('#cfe3ee'); scene.fog = new T.Fog('#cfe3ee', 30, 90);
  const hemi = new T.HemisphereLight('#ffffff', '#b8a888', 2), sun = new T.DirectionalLight('#fff2d8', 1.6);
  sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -0.0008;
  Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, near: 1, far: 60 });
  scene.add(hemi, sun, sun.target);
  const gfx = window.AiPelitGrafiikka ? AiPelitGrafiikka.setup(T, rd, scene, { zenith: AIR[0][2], clouds: 0 }) : null;
  const layer = (m, n) => gfx ? gfx.layer(m, n) : m;

  // ---- A place: everything that stands still in a few meshes, the rest one by one ----
  const paint = new T.MeshLambertMaterial({ vertexColors: true }), lit = c => new T.MeshLambertMaterial({ color: c });
  const plain = (c, o) => new T.MeshBasicMaterial(Object.assign({ color: c }, o));
  const GEO = { box: new T.BoxGeometry(1, 1, 1), ball: new T.SphereGeometry(1, 12, 8), cyl: new T.CylinderGeometry(1, 1, 1, 18), cone: new T.ConeGeometry(1, 1, 8), rock: new T.DodecahedronGeometry(1) };
  const partOf = s => ({ geo: s.r ? GEO.cyl : GEO.box, color: s.c, at: [s.x, (s.y0 + s.y1) / 2, s.z], size: s.r ? [s.r, s.y1 - s.y0, s.r] : [s.w * 2, s.y1 - s.y0, s.d * 2] });
  function signMesh(s) {
    const cv = document.createElement('canvas'), k = 512 / s.w; cv.width = 512; cv.height = Math.max(32, Math.round(s.h * k));
    const q = cv.getContext('2d'); q.fillStyle = s.bg; q.fillRect(0, 0, 512, cv.height);
    q.strokeStyle = s.fg; q.lineWidth = 8; q.strokeRect(8, 8, 496, cv.height - 16);
    let f = cv.height * 0.62; q.font = '800 ' + f + 'px system-ui,sans-serif'; f *= Math.min(1, 450 / q.measureText(s.t).width); q.font = '800 ' + f + 'px system-ui,sans-serif';
    q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillStyle = s.fg; q.fillText(s.t, 256, cv.height / 2 + f * 0.04);
    const tx = new T.CanvasTexture(cv); tx.colorSpace = T.SRGBColorSpace; tx.anisotropy = 4;
    const m = new T.Mesh(new T.PlaneGeometry(s.w, s.h), plain('#ffffff', { map: tx })); m.position.set(s.x, s.y, s.z); m.rotation.y = s.ry; return m;
  }
  // The lava's pattern: dark crust with bright cracks.
  const lavaTex = (() => {
    const cv = document.createElement('canvas'), q = cv.getContext('2d'), r = rng(5); cv.width = cv.height = 256; q.fillStyle = '#ff7a18'; q.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 46; i++) { const x = r() * 256, y = r() * 256, s = 10 + r() * 22; q.fillStyle = i % 3 ? 'rgba(170,36,8,.5)' : 'rgba(255,214,90,.75)'; for (const a of [-256, 0, 256]) for (const b of [-256, 0, 256]) { q.beginPath(); q.ellipse(x + a, y + b, s, s * 0.6, i, 0, TAU); q.fill(); } }
    const t = new T.CanvasTexture(cv); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(5, 20); t.colorSpace = T.SRGBColorSpace; return t;
  })();
  let shown = null, room = null, own = [], moving = [], tick3d = [];
  function build() {
    if (room) { scene.remove(room); room.traverse(m => { if (m.isMesh && own.includes(m.geometry)) m.geometry.dispose(); if (m.material && m.material.map && m.material.map !== lavaTex) m.material.map.dispose(); }); }
    shown = P; room = new T.Group(); scene.add(room); own = []; moving = []; tick3d = [];
    const add = (geo, m, x, y, z, par) => { const o = new T.Mesh(geo, m); o.position.set(x || 0, y || 0, z || 0); (par || room).add(o); return o; };
    const fused = parts => { const g = fuse(T, parts); own.push(g); return g; };
    const low = [], high = [], flat = [];
    for (const s of P.solids) {
      if (s.hide) continue;
      if (s.id) {   // a door turns, a raft or a stone moves
        const mv = { s, m: null };
        if (s.swing) {   // hinged at one end
          const wide = s.w > s.d, L = wide ? s.w * 2 : s.d * 2; mv.pivot = new T.Group(); mv.wide = wide; mv.pivot.position.set(s.x - (wide ? s.w : 0), 0, s.z - (wide ? 0 : s.d)); room.add(mv.pivot);
          mv.m = add(GEO.box, lit(s.c), wide ? L / 2 : 0, (s.y0 + s.y1) / 2, wide ? 0 : L / 2, mv.pivot); mv.m.scale.set(s.w * 2, s.y1 - s.y0, s.d * 2);
          for (const f of [-1, 1]) add(GEO.ball, lit('#e8e4d0'), wide ? L * 0.85 : f * 0.09, 1.05, wide ? f * 0.16 : L * 0.85, mv.pivot).scale.setScalar(0.07);
        } else { mv.m = add(s.r ? GEO.cyl : GEO.box, lit(s.c), s.x, 0, s.z); mv.m.scale.set(s.r || s.w * 2, s.y1 - s.y0, s.r || s.d * 2); }
        mv.m.castShadow = mv.m.receiveShadow = true; moving.push(mv); continue;
      }
      (s.y1 < 3 ? low : high).push(partOf(s));
      if (s.crate) for (const [y, h] of [[0.08, 0.16], [s.y1 - 0.08, 0.17]]) low.push({ geo: GEO.box, color: '#8a5c28', at: [s.x, y, s.z], size: [s.w * 2 + 0.06, h, s.d * 2 + 0.06] });
    }
    for (const d of P.deco) (d.g === 'box' && d.s[1] <= 0.01 ? flat : d.p[1] < 2.6 ? low : high).push({ geo: GEO[d.g], color: d.c, at: d.p, rot: d.r, size: d.s });
    if (P.forks) pipes(add, fused, low, flat);
    // Only what is lower than a ceiling throws a shadow: the lamp is over the roof.
    const a = add(fused(low), paint); a.castShadow = a.receiveShadow = true;
    if (high.length) add(fused(high), paint).receiveShadow = true;
    if (flat.length) layer(add(fused(flat), paint), 1).receiveShadow = true;
    for (const s of P.signs) room.add(signMesh(s));
    if (P.lava) cave(add);
    const air = AIR[P.n]; scene.background.set(P.sky); scene.fog.color.set(P.sky); scene.fog.near = air[0]; scene.fog.far = air[1];
    if (gfx) gfx.set({ zenith: air[2], clouds: P.n === 4 ? 1 : 0 });
    hemi.intensity = 2.1 * P.light; hemi.groundColor.set(air[3]); sun.intensity = 1.6 * P.light;
  }
  function pipes(add, fused, low, flat) {
    const skin = new T.MeshLambertMaterial({ vertexColors: true, side: T.BackSide }), wallM = lit('#6d7f86'), ringM = lit('#c0793a'), stripM = lit('#33454d'), ribbonM = lit('#7fe0a0');
    const ring = new T.TorusGeometry(1.95, 0.15, 8, 28); own.push(ring);
    const tube = len => {
      const n = Math.round(len), g = new T.CylinderGeometry(2, 2, len, 20, n * 2, true).toNonIndexed(), col = [], A = new T.Color('#7a8c92'), B = new T.Color('#566970'), y = g.attributes.position;
      for (let i = 0; i < y.count; i += 3) { const h = (y.getY(i) + y.getY(i + 1) + y.getY(i + 2)) / 3, c = Math.floor((h + len / 2) / 1.0) % 2 ? A : B; for (let k = 0; k < 3; k++) col.push(c.r, c.g, c.b); }
      g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); own.push(g); return g;
    };
    const long = tube(FORK.step - FORK.deep), short = tube(FORK.end);
    for (const f of P.forks) {
      const sh = new T.Shape([new T.Vector2(-7, -0.7), new T.Vector2(7, -0.7), new T.Vector2(7, 5), new T.Vector2(-7, 5)]);
      for (const x of f.x) { const h = new T.Path(); h.absarc(x - f.cx, 1.5, 1.9, 0, TAU, true); sh.holes.push(h); }
      const face = new T.ExtrudeGeometry(sh, { depth: 0.3, bevelEnabled: false, curveSegments: 14 }); own.push(face);
      add(face, wallM, f.cx, 0, f.zw - 0.3).receiveShadow = true;
      f.x.forEach((x, k) => {
        const good = k === f.right, len = good ? FORK.step - FORK.deep : FORK.end, zc = f.zw - FORK.curtain;
        const t = add(good ? long : short, skin, x, 1.5, f.zw - 0.25 - len / 2); t.rotation.x = Math.PI / 2;
        add(ring, ringM, x, 1.5, f.zw + 0.02);
        const cur = new T.Group(); cur.position.set(x, 0, zc); room.add(cur);
        for (let i = 0; i < 8; i++) { const s = add(GEO.box, stripM, -1.75 + i * 0.5, 1.75, i % 2 * 0.06, cur); s.scale.set(0.52, 3.7, 0.04); }
        tick3d.push(g => { cur.visible = !(Math.abs(g.x - x) < 1.6 && g.z < zc + 0.9 && g.z > f.zw - FORK.step); });
        if (f.clue.kind === 'tuuli') for (let i = 0; i < 5; i++) {
          const pv = new T.Group(); pv.position.set(x - 1 + i * 0.5, 3.1 - Math.abs(i - 2) * 0.16, f.zw + 0.12); room.add(pv);
          const r = add(GEO.box, ribbonM, 0, -0.55, 0, pv); r.scale.set(0.12, 1.1, 0.02);
          tick3d.push((g, t) => { pv.rotation.x = good ? -0.95 + Math.sin(t * 9 + i) * 0.3 : Math.sin(t + i) * 0.03; });
        }
        if (f.clue.kind === 'jaljet' && !good) for (let i = 0; i < 9; i++) flat.push({ geo: GEO.cyl, color: '#3a2412', at: [x + (f.cx - x) * clamp((3 - i) / 5, 0, 1) + (i % 2 ? 0.2 : -0.2), 0.006, f.zw + 2.6 - i * 0.62], size: [0.13, 0.008, 0.25] });
        if (f.clue.kind === 'valo' && !good) {
          const d = layer(add(new T.CircleGeometry(0.75, 20), plain('#ffe9a0', { transparent: true, opacity: 0.85, depthWrite: false }), x, 1.5, zc + 0.12), 2), e = layer(add(new T.CircleGeometry(0.8, 20), plain('#ffe9a0', { transparent: true, opacity: 0.4, depthWrite: false }), x, 0.01, zc + 1.6), 2); e.rotation.x = -Math.PI / 2; own.push(d.geometry, e.geometry);
          tick3d.push((g, t) => { const s = Math.sin(t * 1.7 + k); d.position.x = x + s * 0.7; d.position.y = 1.6 + Math.cos(t * 2.3 + k) * 0.5; e.position.x = x + s * 0.6; e.visible = d.visible = cur.visible; });
        }
        if (f.clue.kind === 'kuuma' && good) {
          const h = add(new T.CircleGeometry(1.9, 24), plain('#ff6a1c', { transparent: true, opacity: 0.6, depthWrite: false }), x, 1.5, zc + 0.12), puff = plain('#ffd8c0', { transparent: true, opacity: 0.22, depthWrite: false }); own.push(h.geometry);
          const ps = [0, 1, 2, 3].map(i => add(GEO.ball, puff, x, 0, 0));
          tick3d.push((g, t) => { h.visible = cur.visible; h.material.opacity = 0.5 + 0.15 * Math.sin(t * 3); ps.forEach((q, i) => { const u = (t * 0.35 + i / 4) % 1; q.position.set(x + Math.sin(i * 5 + t) * 0.4, 0.4 + u * 2.4, zc + 1 + u * 5); q.scale.setScalar(0.25 + u * 0.6); }); });
        }
      });
    }
    // The grate that drops behind someone in a wrong pipe.
    const grate = add(fused([-1.5, -1, -0.5, 0, 0.5, 1, 1.5].map(x => ({ geo: GEO.cyl, color: '#c0793a', at: [x, 1.7, 0], size: [0.05, 3.5, 0.05] })).concat([0.7, 2].map(y => ({ geo: GEO.box, color: '#c0793a', at: [0, y, 0], size: [3.4, 0.12, 0.08] })))), paint);
    let drop = 0;
    tick3d.push((g, t, dt) => { grate.visible = !!g.gate; if (!g.gate) { drop = 3.4; return; } drop = Math.max(0, drop - dt * 14); grate.position.set(g.gate.x, drop, g.gate.z); });
  }
  function cave(add) {
    const m = add(new T.PlaneGeometry(20, 80), plain('#ffffff', { map: lavaTex }), 0, 0, -34); m.rotation.x = -Math.PI / 2; m.material.color.setRGB(1.7, 1.25, 1.1); own.push(m.geometry);
    tick3d.push((g, t) => { lavaTex.offset.set(Math.sin(t * 0.2) * 0.04, t * 0.02); });
    const fire = plain('#ffffff'); fire.color.setRGB(2.4, 0.9, 0.2);
    for (const j of P.jets) {
      const f = add(GEO.cyl, fire, j.x, 0, j.z), bs = [0, 1, 2, 3, 4].map(() => add(GEO.ball, fire, 0, 0, 0));
      tick3d.push((g, t) => {
        const ph = jetPhase(j, g.lt); f.visible = ph === 2; const h = 5.4 + Math.sin(t * 30) * 0.4; f.scale.set(JET.r * (0.85 + 0.1 * Math.sin(t * 40)), h, JET.r * 0.9); f.position.y = h / 2;
        bs.forEach((b, i) => { b.visible = ph > 0; const u = (t * 2.2 + i / 5) % 1; b.position.set(j.x + Math.sin(i * 2.4) * 0.6, ph === 2 ? 5 + Math.sin(u * 3) : u * 1.3, j.z + Math.cos(i * 2.4) * 0.6); b.scale.setScalar(0.12 + 0.2 * (1 - u)); });
      });
    }
  }

  // ---- What helps: the spot under the player, and an arrow over what can be opened ----
  const every = (geo, m) => { const o = new T.Mesh(geo, m); scene.add(o); return o; };
  const blob = layer(every(new T.CircleGeometry(0.42, 20), plain('#101428', { transparent: true, opacity: 0.4, depthWrite: false })), 2); blob.rotation.x = -Math.PI / 2;
  const ring = layer(every(new T.RingGeometry(0.46, 0.58, 28), plain('#ffffff', { transparent: true, opacity: 0.85, depthWrite: false })), 2); ring.rotation.x = -Math.PI / 2;
  const arrow = every(fuse(T, [{ geo: GEO.cone, color: '#ffd23f', at: [0, 0.2, 0], rot: [Math.PI, 0, 0], size: [0.24, 0.4, 0.24] }, { geo: GEO.cyl, color: '#ffd23f', at: [0, 0.55, 0], size: [0.1, 0.32, 0.1] }]), plain('#ffffff', { vertexColors: true, fog: false }));
  const cone = layer(every(new T.CircleGeometry(GUARD.see, 20, -Math.PI / 2 - GUARD.cone, GUARD.cone * 2), plain('#ffe27a', { transparent: true, opacity: 0.3, depthWrite: false })), 2); cone.rotation.order = 'YXZ';

  // ---- The people ----
  const roundBox = softBox(T, 1, 1, 1, 0.24);
  function dress(o, cap) {
    const man = new T.Group(); let J = null;
    if (window.AiPelitAsut3d && o) {
      const f = AiPelitAsut3d.figure(T, o); J = f.userData.joints; man.add(f);
      f.traverse(m => { if (m.isMesh && m.geometry.type === 'BoxGeometry') m.geometry = roundBox; });
      J.head.scale.setScalar(0.25); J.head.position.y = 1.64; J.handL.scale.setScalar(0.105); J.handR.scale.setScalar(0.105);
      if (cap) {
        const put = (geo, c, y, z, s) => { const m = new T.Mesh(geo, lit(c)); m.position.set(0, y, z); m.scale.set(...s); J.head.add(m); };
        put(GEO.cyl, '#1d2a50', 0.78, 0, [1.12, 0.5, 1.12]); put(GEO.cyl, '#101628', 0.56, 0.45, [1, 0.1, 1.05]); put(GEO.ball, '#ffd23f', 0.8, 1.08, [0.2, 0.2, 0.08]);
      }
    } else { const m = new T.Mesh(new T.CapsuleGeometry(0.32, 1.1, 4, 10), lit(cap ? '#2b3f73' : '#e8483f')); m.position.y = 0.88; man.add(m); }
    man.traverse(m => { if (m.isMesh) m.castShadow = true; });
    scene.add(man);
    return { man, J, worn: o, phase: 0, face: Math.PI };
  }
  const guard = dress(GUARD_FIT, true);
  const ease = q => { q = clamp(q, 0, 1); return q * q * (3 - 2 * q); };
  const upLeft = k => k > 0 ? 1 - ease((1 - k - 0.12) / 0.6) : 0, inLeft = k => k > 0 ? 1 - ease((1 - k - 0.55) / 0.45) : 0;
  function limbs(J, L, A, lean) {
    J.legL.rotation.x = L[0]; J.legR.rotation.x = L[1]; J.kneeL.rotation.x = L[2]; J.kneeR.rotation.x = L[3];
    J.armL.rotation.x = A[0]; J.armR.rotation.x = A[1]; J.armL.rotation.z = -A[2]; J.armR.rotation.z = A[2]; J.elbL.rotation.x = J.elbR.rotation.x = A[3]; J.body.rotation.x = lean;
  }
  const stride = (ph, a) => { const s = Math.sin(ph) * 0.85 * a; return [[s, -s, Math.max(0, Math.cos(ph)) * a, Math.max(0, -Math.cos(ph)) * a], [-s * 0.9, s * 0.9, 0.12, -0.5 * a - 0.1], 0.12 * a]; };
  function pose(rig, g, v, dt, clock) {
    const { man, J } = rig, sp = Math.hypot(g.vx, g.vz), k = g.climbT / CLIMB_T;
    if (sp > 0.6) rig.face += wrap(Math.atan2(g.vx, g.vz) - rig.face) * Math.min(1, dt * 14);
    if (k > 0) rig.face += wrap(Math.atan2(-g.cdx, -g.cdz) - rig.face) * Math.min(1, dt * 14);
    const up = upLeft(k), into = inLeft(k);
    man.position.set(v.x + g.cdx * into, v.y + g.cdy * up, v.z + g.cdz * into); man.rotation.y = rig.face;
    if (!J) return;
    rig.phase += sp * dt * 2.1;
    let [L, A, lean] = stride(rig.phase, Math.min(1, sp / RUN));
    man.position.y += Math.abs(Math.cos(rig.phase)) * 0.06 * Math.min(1, sp / RUN);
    if (!g.ground && k <= 0) { L = [-0.8, 0.35, 1, 0.7]; A = [-1.1, -0.7, 0.7, -0.4]; lean = 0.08; }
    if (k > 0) { const m = 4 * up * (1 - up); L = [-1.3 * m - 0.3 * into, 0.2 * into, 1.5 * m, 0.4 * into]; A = [-2.7 * up - 0.3 * into, -2.7 * up - 0.3 * into, 0.1, -0.3]; lean = 0.35 * into * (1 - up) + 0.1 * m; }
    if (g.dead) { const w = Math.sin(clock * 22) * 0.2; L = [0.1, -0.1, 0, 0]; A = [-2.8 + w, -2.8 - w, 0.3, -0.2]; lean = -0.1; }
    limbs(J, L, A, lean);
  }

  // A slow phone: the graphics library steps itself down first; then fewer pixels, then no shadows.
  let tT = 0, tN = 0, tuned = false, warm = false;
  function tune(dt) {
    if (tuned || dt <= 0) return;
    if (gfx && gfx.tier() < 3) { tT = tN = 0; warm = false; return; }
    tT += dt; tN++;
    if (tT < 2.5) return;
    const fps = tN / tT; tT = tN = 0;
    if (!warm) { warm = true; return; }
    if (fps > 45) return;
    warm = false;
    if (pr > 1.25 || !rd.shadowMap.enabled) { pr = pr > 1.5 ? 1.5 : pr > 1.25 ? 1.25 : 1; tuned = pr === 1; rd.setPixelRatio(pr); G3D.resize(); return; }
    sun.castShadow = false; rd.shadowMap.enabled = false;
    scene.traverse(o => { if (o.material) o.material.needsUpdate = true; });
  }
  G3D.resize = () => {
    const w = el.clientWidth || innerWidth, h = el.clientHeight || innerHeight;
    rd.setSize(w, h, false); cam.aspect = w / h; cam.fov = w > h ? 54 : 70; cam.updateProjectionMatrix();
  };
  let me = null, back = 4, prev = 0;
  G3D.resize();
  // v: where the player is between two steps. menu: the camera looks on from behind.
  G3D.draw = (g, v, clock, menu, fit) => {
    const dt = clamp(clock - prev, 0, 0.1); prev = clock;
    if (!me || me.worn !== fit) { const f = me ? me.face : Math.PI; if (me) scene.remove(me.man); me = dress(fit); me.face = f; }
    if (shown !== P) { build(); me.face = Math.PI; back = 4; }
    if (!menu) tune(dt);
    gather(v.x, v.z);
    const k = g.climbT / CLIMB_T, p = [v.x + g.cdx * inLeft(k), v.y + 1.9 + g.cdy * upLeft(k), v.z + g.cdz * inLeft(k)];
    const yaw = menu ? Math.sin(clock * 0.25) * 0.25 : v.yaw, pitch = menu ? -0.12 : v.pitch;
    const f = [-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];
    // In at once when a wall is behind, back out gently; the line of sight stays the same.
    const far = openWay(p, f.map(q => -q), P.n === 1 ? 3.6 : 4.6); back = far < back ? far : Math.min(far, back + dt * 6);
    cam.position.set(p[0] - f[0] * back, p[1] - f[1] * back, p[2] - f[2] * back); cam.lookAt(p[0], p[1], p[2]); cam.updateMatrixWorld();
    for (const { s, m, pivot, wide } of moving) {
      if (pivot) { const a = s.gone ? ease((g.lt - g.opened[s.id]) / 0.45) * 1.75 : 0; pivot.rotation.y = wide ? a : -a; continue; }
      m.position.set(s.x, (s.y0 + s.y1) / 2, s.z); if (s.sink && s.stood > 0) m.position.x += Math.sin(clock * 50) * 0.03;
    }
    for (const fn of tick3d) fn(g, clock, dt);
    sun.position.set(v.x - 4, v.y + 26, v.z + 6); sun.target.position.set(v.x, v.y, v.z);
    pose(me, g, v, dt, clock); me.man.visible = back > 1;
    const h = floorUnder(v.x, v.y, v.z), gap = Math.max(0, v.y - h);
    blob.visible = h > -5; ring.visible = !menu && !g.ground && h > -5;
    blob.position.set(v.x, h + 0.02, v.z); ring.position.set(v.x, h + 0.025, v.z); blob.material.opacity = 0.42 * Math.max(0.35, 1 - gap / 8);
    const u = g.near && !menu ? g.near : null; arrow.visible = !!u && !g.dead;
    if (u) { arrow.position.set(u.x, Math.max(u.y + 1.9, v.y + 2) + Math.sin(clock * 5) * 0.08, u.z); arrow.rotation.y = clock * 2; }
    const w = g.guard; guard.man.visible = !!w && !menu; cone.visible = guard.man.visible && w.mode !== 'pipe' && w.mode !== 'chase';
    if (w) {
      guard.man.position.set(w.x, w.y, w.z); guard.man.rotation.y = w.a; guard.phase += (w.wait > 0 || g.dead ? 0 : w.v) * dt * 2.1;
      if (guard.J) { const [L, A, lean] = stride(guard.phase, clamp(w.v / 4, 0, 1)); if (w.mode !== 'walk') { A[0] = A[1] = -1.4; A[3] = -0.1; } limbs(guard.J, L, A, lean); }
      cone.position.set(w.x, 0.03, w.z); cone.rotation.set(-Math.PI / 2, w.a, 0); cone.material.color.set(w.mode === 'hunt' ? '#ff5a3a' : '#ffe27a');
    }
    rd.render(scene, cam);
  };
  G3D.cam = cam; G3D.info = () => rd.info.render; G3D.ready = true;
}).catch(e => { console.error(e); G3D.failed = true; });
