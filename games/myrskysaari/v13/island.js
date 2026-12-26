'use strict';
// Myrskysaari v6: what the island looks like. Everything is built once from MAP and painted
// textures (the island, or the rectangle of flags.js when that is in use); shapes that share a material are fused into one mesh, so the phone draws a few big
// things instead of hundreds. The rules never read anything here.
//
// softBox: a box with rounded edges. fuse: many shapes in one, each with its own colour; `base` is
// the height of the ground a shape stands on, so `at` and `paint` count from its foot.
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
  const pos = [], nor = [], uv = [], col = [], spans = [], C = new T.Color(), v = new T.Vector3(), M = new T.Matrix4(), N = new T.Matrix3();
  for (const { geo, color, at, rot, size, paint, tile, base = 0, box } of parts) {
    // `box`: the solid of the MAP a part belongs to, so that one can be told apart in the whole.
    const from = pos.length / 3, last = spans[spans.length - 1], span = last && last.box === box ? last : { box, from, n: 0 };
    if (span !== last) spans.push(span);
    M.compose(new T.Vector3(...(at || [0, 0, 0])), new T.Quaternion().setFromEuler(new T.Euler(...(rot || [0, 0, 0]))), new T.Vector3(...(size || [1, 1, 1]))); N.getNormalMatrix(M);
    const g = geo.index ? geo.toNonIndexed() : geo, P = g.attributes.position, Q = g.attributes.normal, U = g.attributes.uv;
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i).applyMatrix4(M); const x = v.x, y = v.y, z = v.z; pos.push(x, y + base, z);
      v.fromBufferAttribute(Q, i).applyMatrix3(N).normalize();
      // `tile`: the picture's size in metres, laid on the side the face looks to.
      if (tile) { const ax = Math.abs(v.x), ay = Math.abs(v.y), az = Math.abs(v.z); uv.push((ay > ax && ay > az ? x : ax > az ? z : x) / tile, (ay > ax && ay > az ? z : y) / tile); }
      else uv.push(U ? U.getX(i) : 0, U ? U.getY(i) : 0);
      C.set(color || '#ffffff'); if (paint) paint(C, x, y, z, v); col.push(C.r, C.g, C.b); nor.push(v.x, v.y, v.z);   // paint may bend the normal
    }
    span.n = pos.length / 3 - span.from;
  }
  const out = new T.BufferGeometry(); out.userData.spans = spans;
  for (const [k, a, n] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['color', col, 3]]) out.setAttribute(k, new T.Float32BufferAttribute(a, n));
  return out;
}

function buildIsland(T, scene, layer) {
  const R = rng(20), of = kind => MAP.filter(b => b.kind === kind), lit = o => new T.MeshLambertMaterial(Object.assign({ vertexColors: true }, o));
  const add = (geo, m, shadow) => { const o = new T.Mesh(geo, m); o.castShadow = o.receiveShadow = shadow !== false; scene.add(o); return o; };
  // ---- See-through: a solid between the camera and my own figure fades, whole, to a tint. The solids
  // are fused into a few meshes, so the fading one is drawn apart as groups of the same mesh: first its
  // depth alone, then its colour, so leaves behind leaves do not add up. Nothing in the way costs nothing. ----
  const SEEN = 0.2, solids = MAP, fades = new Map(), leaves = new Map(), veiled = [];   // solid -> 0..1; tree -> its crown
  function veil(parts, m, shadow) {
    const o = add(fuse(T, parts), [m], shadow), all = o.geometry.attributes.position.count;
    o.geometry.addGroup(0, all, 0); veiled.push({ o, all, spans: o.geometry.userData.spans });
    return o;
  }
  function inWay(b, eye, p) {
    const c = leaves.get(b);
    if (throughBox(b, eye, p)) return true;
    if (!c) return false;
    // The nearest spot of the line to the crown's middle, in a space where the crown is a ball of 1.
    const a = [(eye[0] - c.x) / c.r, (eye[1] - c.y) / c.h, (eye[2] - c.z) / c.r], d = [(p[0] - eye[0]) / c.r, (p[1] - eye[1]) / c.h, (p[2] - eye[2]) / c.r];
    const t = clamp(-(a[0] * d[0] + a[1] * d[1] + a[2] * d[2]) / (d[0] * d[0] + d[1] * d[1] + d[2] * d[2] || 1), 0, 1);
    return Math.hypot(a[0] + d[0] * t, a[1] + d[1] * t, a[2] + d[2] * t) < 1;
  }
  // `spots`: what must be seen from `eye`; none when nobody is followed.
  function see(eye, spots, dt) {
    for (const b of solids) {
      const was = fades.get(b) || 0, on = spots.some(p => inWay(b, eye, p)), f = clamp(was + (on ? 8 : -4) * dt, 0, 1);
      if (f) fades.set(b, f); else fades.delete(b);
    }
    for (const v of veiled) {
      const g = v.o.geometry;
      if (!fades.size && g.groups.length === 1) continue;
      g.clearGroups();
      let at = 0, i = 1;
      for (const s of v.spans) {
        const f = fades.get(s.box);
        if (!f) continue;
        const ms = v.o.material;
        if (!ms[i]) {
          // Without lighting: these may cover the whole screen, and lit they cost a cheap phone 4 of 38 frames a second.
          const o = { transparent: true, forceSinglePass: true, side: ms[0].side };
          ms[i] = new T.MeshBasicMaterial({ ...o, colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
          ms[i + 1] = new T.MeshBasicMaterial({ ...o, vertexColors: true, depthWrite: false });
        }
        ms[i + 1].opacity = 1 - f * (1 - SEEN);
        if (s.from > at) g.addGroup(at, s.from - at, 0);
        g.addGroup(s.from, s.n, i); g.addGroup(s.from, s.n, i + 1);
        at = s.from + s.n; i += 2;
      }
      if (v.all > at) g.addGroup(at, v.all - at, 0);
      v.o.renderOrder = i > 1 ? 5 : 0;   // over the rays and rings behind it
    }
  }
  function tex(size, paint, repeat) {
    const v = document.createElement('canvas'); v.width = v.height = size; paint(v.getContext('2d'), size);
    const t = new T.CanvasTexture(v); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
    if (repeat) t.wrapS = t.wrapT = T.RepeatWrapping;
    return t;
  }
  const on = (b, ...parts) => parts.map(p => Object.assign(p, { base: b.y, box: b }));
  const grey = (a, b) => { const v = Math.round(a + R() * (b - a)); return `rgb(${v},${v},${v})`; };

  // ---- The ground: one painted picture of grass, worn paths, shade under the trees and the beach ----
  const G = FIELD ? FZ + 2 : ISLE_R + 1, s = 1536 / (2 * G), at = v => (v + G) * s;
  // A soft dark foot under everything that stands: it sits on the ground instead of floating.
  function feet(g, S, blob) {
    for (const b of MAP) { const t = b.kind === 'tree'; blob(b.x, b.z, t ? 2.6 : 1, '#1d5a35', t ? 0.4 : 0); if (!t) { g.fillStyle = 'rgba(40,60,40,.16)'; for (const q of [0.45, 0.25, 0.1]) g.fillRect(at(b.x - b.w / 2 - q), at(b.z - b.d / 2 - q), (b.w + 2 * q) * s, (b.d + 2 * q) * s); } }
    for (let i = 0; i < 18000; i++) { g.fillStyle = i % 2 ? 'rgba(255,255,200,.10)' : 'rgba(10,50,20,.10)'; g.fillRect(R() * S, R() * S, 2, 2); }
  }
  // The rectangle: mown stripes, white lines, and each end in its team's colour.
  function pitch(g, S, blob) {
    const box = (x, z, w, d, c) => { g.fillStyle = c; g.fillRect(at(x), at(z), w * s, d * s); };
    box(-G, -G, 2 * G, 2 * G, '#f0d794');
    for (let i = 0; i < 16; i++) box(-FX, -FZ + i * 4, 2 * FX, 4, i % 2 ? '#6fbd49' : '#5fae40');
    BASES.forEach((b, t) => { for (const x of [-12, 0, 12]) blob(x, b.z, 13, COLORS[TEAMS[t].col], 0.3); });
    g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 0.22 * s;
    g.strokeRect(at(-FX + 0.3), at(-FZ + 0.3), (2 * FX - 0.6) * s, (2 * FZ - 0.6) * s);
    g.beginPath(); g.moveTo(at(-FX), at(0)); g.lineTo(at(FX), at(0)); g.stroke();
    BASES.forEach((b, t) => { g.beginPath(); g.arc(at(b.x), at(b.z), BASE_R * s, 0, TAU); g.fillStyle = COLORS[TEAMS[t].col]; g.fill(); g.lineWidth = 0.3 * s; g.stroke(); });
  }
  const ground = tex(1536, (g, S) => {
    const blob = (x, z, r, c, a) => { const q = g.createRadialGradient(at(x), at(z), 0, at(x), at(z), r * s); q.addColorStop(0, c); q.addColorStop(1, c.slice(0, 7) + '00'); g.globalAlpha = a; g.fillStyle = q; g.fillRect(at(x - r), at(z - r), 2 * r * s, 2 * r * s); g.globalAlpha = 1; };
    if (FIELD) { pitch(g, S, blob); feet(g, S, blob); return; }
    g.fillStyle = '#d9b877'; g.fillRect(0, 0, S, S);
    const shore = (r, c) => { g.beginPath(); for (let i = 0; i <= 120; i++) { const a = i / 120 * TAU, q = r + Math.sin(a * 5 + 1) * 0.45 + Math.sin(a * 11) * 0.25; g.lineTo(at(Math.cos(a) * q), at(Math.sin(a) * q)); } g.fillStyle = c; g.fill(); };
    shore(ISLE_R, '#f6dfa0'); shore(ISLE_R - 3.2, '#d8cf7c'); shore(ISLE_R - 3.6, '#63b244');
    g.save(); g.clip();
    for (let i = 0; i < 520; i++) { const a = R() * TAU, r = Math.sqrt(R()) * (ISLE_R - 3); blob(Math.cos(a) * r, Math.sin(a) * r, 1.5 + R() * 4, ['#8ed14f', '#4b9e3f', '#a6d95b', '#3f9148'][i % 4], 0.35); }
    g.lineCap = g.lineJoin = 'round';
    for (const [w, c] of [[2.6, 'rgba(196,164,98,.45)'], [1.8, 'rgba(217,186,120,.8)'], [0.8, 'rgba(232,206,146,.6)']]) {
      g.strokeStyle = c; g.lineWidth = w * s;
      for (const p of [[14, -8, 9, -4.6, 0.6, -5.6], [-14, 8, -8, 4.8, -0.4, 5.6], [0.6, -5.6, 0.7, 0, -0.4, 5.6], [-0.4, 5.6, 6, 12, 14, 26], [0.6, -5.6, -6, -14, -13, -26], [14, 26, 12, 31, 4, 32], [14, -8, 22, -6, 32.5, -3], [32.5, -3, 33, 2, 31.5, 7], [-14, 8, -24, 14, -30, 18], [-13, -26, -24, -20, -31, -12]]) { g.beginPath(); g.moveTo(at(p[0]), at(p[1])); g.quadraticCurveTo(at(p[2]), at(p[3]), at(p[4]), at(p[5])); g.stroke(); }
    }
    g.restore();
    feet(g, S, blob);
  });
  // Rings close enough to follow the hills; steep sides show dry earth, tops are a little lighter.
  const turf = FIELD ? new T.PlaneGeometry(2 * FX + 4, 2 * FZ + 4, 88, 136) : new T.RingGeometry(0, G, 200, 88), tp = turf.attributes.position, tc = [], earth = new T.Color('#c9a26a'), hue = new T.Color();
  for (let i = 0; i < tp.count; i++) {
    const x = tp.getX(i), z = -tp.getY(i), y = groundAt(x, z), steep = Math.hypot(groundAt(x + 0.3, z) - groundAt(x - 0.3, z), groundAt(x, z + 0.3) - groundAt(x, z - 0.3)) / 0.6;
    if (FIELD) turf.attributes.uv.setXY(i, (x / G + 1) / 2, (1 - z / G) / 2);
    tp.setZ(i, y); hue.set('#ffffff').lerp(earth, clamp(steep * 0.75, 0, 0.6)).multiplyScalar(1 + y * 0.035); tc.push(hue.r, hue.g, hue.b);
  }
  turf.setAttribute('color', new T.Float32BufferAttribute(tc, 3)); turf.computeVertexNormals();
  const land = add(turf, lit({ map: ground })); land.rotation.x = -Math.PI / 2; land.castShadow = false;
  add(FIELD ? new T.BoxGeometry(2 * FX + 4, 1.3, 2 * FZ + 4).translate(0, -0.67, 0) : new T.CylinderGeometry(G, G + 4, 1.3, 64, 1, true).translate(0, -0.65, 0), new T.MeshLambertMaterial({ color: '#dcbc7c' }), false);

  // ---- The sea: light by the shore, with slow glints and a line of foam ----
  const waves = tex(256, (g, S) => { g.fillStyle = '#e4e4e4'; g.fillRect(0, 0, S, S); g.lineWidth = 3; for (let i = 0; i < 46; i++) { const x = R() * S, y = R() * S, w = 14 + R() * 26; g.strokeStyle = i % 3 ? 'rgba(255,255,255,.8)' : 'rgba(170,190,205,.6)'; for (const o of [-S, 0, S]) { g.beginPath(); g.moveTo(x + o, y); g.quadraticCurveTo(x + o + w / 2, y - 7, x + o + w, y); g.stroke(); } } }, true);
  const seaGeo = new T.RingGeometry(FIELD ? 8 : ISLE_R - 2, 200, 64, FIELD ? 40 : 12), sp = seaGeo.attributes.position, sc = [], C = new T.Color(), C2 = new T.Color('#1f86cf');
  for (let i = 0; i < sp.count; i++) { C.set('#6fe3dc').lerp(C2, clamp((FIELD ? Math.hypot(Math.max(0, Math.abs(sp.getX(i)) - FX - 2), Math.max(0, Math.abs(sp.getY(i)) - FZ - 2)) - 1 : Math.hypot(sp.getX(i), sp.getY(i)) - G - 1) / 20, 0, 1)); sc.push(C.r, C.g, C.b); seaGeo.attributes.uv.setXY(i, sp.getX(i) / 9, sp.getY(i) / 9); }
  seaGeo.setAttribute('color', new T.Float32BufferAttribute(sc, 3));
  const sea = add(seaGeo, lit({ map: waves }), false); sea.rotation.x = -Math.PI / 2; sea.position.y = -0.7;
  const foam = layer(add(new T.RingGeometry(0.975, 1, 72), new T.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.6, depthWrite: false }), false), 1); foam.rotation.x = -Math.PI / 2; foam.position.y = -0.69; foam.visible = !FIELD;

  // ---- Things made by hand: containers, crates, huts and low walls ----
  const ribs = tex(128, (g, S) => { for (let i = 0; i < 4; i++) { const q = g.createLinearGradient(i * 32, 0, i * 32 + 32, 0); q.addColorStop(0, '#fff'); q.addColorStop(0.4, '#f4f4f4'); q.addColorStop(0.55, '#a9a9b4'); q.addColorStop(0.9, '#c9c9d2'); q.addColorStop(1, '#fff'); g.fillStyle = q; g.fillRect(i * 32, 0, 32, S); } }, true);
  const wood = tex(256, (g, S) => {
    for (let i = 0; i < 5; i++) { g.fillStyle = grey(205, 250); g.fillRect(0, i * S / 5, S, S / 5); g.strokeStyle = 'rgba(90,60,30,.22)'; g.lineWidth = 2; for (let k = 0; k < 4; k++) { const y = (i + R()) * S / 5; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(S / 3, y + 6, S * 2 / 3, y - 6, S, y); g.stroke(); } g.fillStyle = 'rgba(70,40,20,.6)'; g.fillRect(0, i * S / 5, S, 4); }
  });
  const brick = tex(256, (g, S) => {
    g.fillStyle = '#b9a999'; g.fillRect(0, 0, S, S);
    for (let y = 0; y < 8; y++) for (let x = -1; x < 4; x++) { const w = S / 4, h = S / 8, X = x * w + (y % 2) * w / 2; R(); g.fillStyle = grey(212, 255); for (const o of x < 0 ? [0, S] : [0]) { g.beginPath(); g.roundRect(X + o + 3, y * h + 3, w - 6, h - 6, 6); g.fill(); } g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(X + 8, y * h + 5, w - 16, 4); }
  }, true);
  const boxy = (b, r, color, tile) => ({ geo: softBox(T, b.w, b.h, b.d, r), at: [b.x, b.h / 2, b.z], color, tile, base: b.y, box: b });
  const deeper = (C, x, y) => C.multiplyScalar(0.72 + 0.28 * clamp(y / 0.9, 0, 1));   // darker by the ground
  const steel = ['#ff6b4a', '#2f9bf0'], trim = [], frame = (b, i) => {
    for (const x of [-1, 1]) for (const z of [-1, 1]) trim.push(...on(b, { geo: softBox(T, 0.2, b.h + 0.04, 0.2, 0.04), at: [b.x + x * (b.w / 2 - 0.06), b.h / 2, b.z + z * (b.d / 2 - 0.06)], color: ['#c8432a', '#1c6fbe'][i % 2] }));
    for (const y of [0.09, b.h - 0.07]) { for (const s of [-1, 1]) { trim.push(...on(b, { geo: softBox(T, b.w, 0.18, 0.16, 0.04), at: [b.x, y, b.z + s * (b.d / 2 - 0.05)], color: ['#c8432a', '#1c6fbe'][i % 2] }, { geo: softBox(T, 0.16, 0.18, b.d, 0.04), at: [b.x + s * (b.w / 2 - 0.05), y, b.z], color: ['#c8432a', '#1c6fbe'][i % 2] })); } }
  };
  of('container').forEach(frame);
  veil(of('container').map((b, i) => Object.assign(boxy(b, 0.04, steel[i % 2], 1.3), { paint: deeper })), lit({ map: ribs }));
  veil(of('crate').map((b, i) => Object.assign(boxy(b, 0.05, ['#e8ab58', '#d9924a'][i % 2]), { paint: deeper })), lit({ map: wood }));
  for (const b of of('crate')) for (const x of [-1, 1]) for (const z of [-1, 1]) { trim.push(...on(b, { geo: softBox(T, 0.17, b.h + 0.03, 0.17, 0.03), at: [b.x + x * 0.55, b.h / 2, b.z + z * 0.55], color: '#a8672f' })); if (x === z) for (const y of [0.1, b.h - 0.08]) trim.push(...on(b, { geo: softBox(T, 1.24, 0.16, 0.12, 0.03), at: [b.x, y, b.z + z * 0.57], color: '#b87436' }, { geo: softBox(T, 0.12, 0.16, 1.24, 0.03), at: [b.x + x * 0.57, y, b.z], color: '#b87436' })); }
  veil(of('wall').concat(of('low')).map(b => Object.assign(boxy(b, 0.06, b.kind === 'wall' ? '#ffe2bd' : ['#d9c7f2', '#ffc9b5'][Math.abs(b.x) > 12 ? 1 : 0], 1.8), { paint: deeper })), lit({ map: brick }));
  // A coping on every wall, and a coloured rail that says from afar which hut it is.
  for (const b of of('wall').concat(of('low'))) trim.push({ base: b.y, box: b, geo: softBox(T, b.w + 0.14, 0.16, b.d + 0.14, 0.06), at: [b.x, b.h - 0.02, b.z], color: b.kind === 'low' ? '#fff3e6' : b.x < 0 ? '#ff8a5c' : '#3fb8b0' });
  // Round the rectangle a fence, each half in its team's colour.
  if (FIELD) {
    const X = FX + 0.4, Z = FZ + 0.4, col = z => COLORS[TEAMS[z > 0 ? 0 : 1].col], bar = (w, d, x, y, z) => trim.push({ geo: softBox(T, w, 0.14, d, 0.05), at: [x, y, z], color: col(z) });
    for (const q of [-1, 1]) for (const y of [0.45, 0.9]) { bar(2 * X, 0.12, 0, y, q * Z); for (const p of [-1, 1]) bar(0.12, Z, p * X, y, q * Z / 2); }
    const post = (x, z) => trim.push({ geo: softBox(T, 0.26, 1.15, 0.26, 0.08), at: [x, 0.57, z], color: '#ffffff' });
    for (let i = 0; i <= 16; i++) for (const p of [-1, 1]) { post(p * X, -Z + i * Z / 8); if (i && i < 10) post(-X + i * X / 5, p * Z); }
  }
  veil(trim, lit(), false).receiveShadow = true;   // its shadow falls inside the box's own

  // ---- Ledges: layered rock with a thick lid of grass, and stones at the foot ----
  const layers = (C, x, y) => C.multiplyScalar(0.74 + 0.2 * clamp(y / 2, 0, 1) + 0.06 * Math.sin(y * 9));
  const slab = (b, y0, y1, out, color) => ({ geo: softBox(T, b.w + out * 2, y1 - y0, b.d + out * 2, 0.12), at: [b.x, (y0 + y1) / 2, b.z], color, base: b.y, box: b, paint: layers });
  veil(of('ledge').flatMap(b => {
    const n = Math.round(b.h / 0.65), parts = [];
    for (let i = 0; i < n; i++) parts.push(slab(b, i * b.h / n - 0.05, (i + 1) * b.h / n, i % 2 ? -0.07 : 0.02, ['#b9a68e', '#a8957f', '#c4b299'][i % 3]));
    parts.push({ geo: softBox(T, b.w + 0.16, 0.26, b.d + 0.16, 0.1), at: [b.x, b.h - 0.12, b.z], color: '#74c24a', base: b.y, box: b });
    return parts;
  }), lit());

  // ---- Rocks: chipped and mossy on top ----
  const lump = (x, y, z) => 1 + 0.13 * Math.sin(x * 5 + z * 3) + 0.1 * Math.sin(y * 7 + x * 4);
  function bumpy(detail, k) { const g = new T.IcosahedronGeometry(1, detail), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), q = 1 + (lump(x, y, z) - 1) * k; p.setXYZ(i, x * q, y * q, z * q); } g.computeVertexNormals(); return g; }
  const stone = bumpy(2, 1), moss = new T.Color('#79b84e'), mossy = (C, x, y, z, n) => { C.multiplyScalar(0.8 + 0.2 * clamp(y, 0, 1)); if (n.y > 0.72) C.lerp(moss, 0.75); };
  veil(of('rock').map((b, i) => ({ geo: stone, at: [b.x, b.h * 0.38, b.z], rot: [0, i * 1.7, 0], size: [b.w * 0.58, b.h * 0.6, b.d * 0.58], color: ['#a7adbb', '#b5aea6'][i % 2], paint: mossy, base: b.y, box: b }))
    .concat([[59, -27, 5], [-68, 18, 6], [-38, -58, 4], [32, 62, 5], [76, 38, 8]].map(([x, z, s], i) => ({ geo: stone, at: [x, -0.6, z], rot: [0, i, 0], size: [s, s * 0.55, s * 0.8], color: '#a59f9a', paint: mossy }))), lit());

  // ---- Trees: a round leafy crown, light above and dark below; palms by the beach ----
  const leaf = bumpy(2, 0.7), bark = [], crown = [];
  of('tree').forEach((b, i) => {
    if (!FIELD && Math.hypot(b.x, b.z) > ISLE_R - 6) {
      const lean = Math.atan2(b.x, b.z);
      for (let s = 0; s < 6; s++) { const o = s * s * 0.035; bark.push({ base: b.y, box: b, geo: new T.CylinderGeometry(0.17 - s * 0.012, 0.23 - s * 0.012, 0.86, 9), at: [b.x + Math.sin(lean) * o, 0.4 + s * 0.78, b.z + Math.cos(lean) * o], rot: [Math.cos(lean) * s * 0.07, 0, -Math.sin(lean) * s * 0.07], color: s % 2 ? '#b98a55' : '#a87a48' }); }
      const X = b.x + Math.sin(lean) * 1.1, Z = b.z + Math.cos(lean) * 1.1;
      leaves.set(b, { x: X, y: b.y + 4.3, z: Z, r: 2.8, h: 1.4 });
      for (let f = 0; f < 8; f++) {
        const a = f / 8 * TAU + i, g = new T.PlaneGeometry(0.75, 2.7, 2, 7).rotateX(-Math.PI / 2).translate(0, 0, 1.35), p = g.attributes.position;
        for (let q = 0; q < p.count; q++) { const z = p.getZ(q), t = z / 2.7; p.setX(q, p.getX(q) * Math.sin(Math.PI * (0.12 + 0.86 * t))); p.setY(q, 0.75 * Math.sin(t * 2.2) - 1.7 * t * t - Math.abs(p.getX(q)) * 0.5); }
        g.computeVertexNormals(); crown.push({ base: b.y, box: b, geo: g, at: [X, 4.55, Z], rot: [0, a, 0], color: f % 2 ? '#5fbf4a' : '#3fa548' });
      }
      for (let q = 0; q < 3; q++) bark.push({ base: b.y, box: b, geo: new T.SphereGeometry(0.15, 8, 6), at: [X + Math.sin(q * 2.1) * 0.2, 4.4, Z + Math.cos(q * 2.1) * 0.2], color: '#7a4a26' });
      return;
    }
    bark.push({ base: b.y, box: b, geo: new T.CylinderGeometry(0.2, 0.3, 3.2, 10), at: [b.x, 1.6, b.z], color: '#96643c', paint: deeper }, { base: b.y, box: b, geo: new T.CylinderGeometry(0.28, 0.5, 0.45, 10), at: [b.x, 0.2, b.z], color: '#7d5231' });
    const s = 1 + (i % 3) * 0.1, hue = ['#4fb545', '#6cc343', '#38a257'][i % 3], heart = [b.x, 3.7, b.z];
    leaves.set(b, { x: b.x, y: b.y + 4.3, z: b.z, r: 2.3 * s, h: 1.8 * s });
    const shade = (C, x, y, z, n) => { C.multiplyScalar(0.62 + 0.5 * clamp((y - 2.7) / 2.8, 0, 1)); n.set(x - heart[0], (y - heart[1]) * 1.2, z - heart[2]).normalize(); };
    for (const [x, y, z, r] of [[0, 4.6, 0, 1.35], [1, 3.8, 0.3, 1.05], [-0.8, 3.9, 0.7, 1.1], [-0.4, 3.75, -1, 1.1], [0.5, 3.6, 1, 0.85]]) { const c = Math.cos(i), q = Math.sin(i); crown.push({ base: b.y, box: b, geo: leaf, at: [b.x + (x * c + z * q) * s, y, b.z + (z * c - x * q) * s], size: [r * s, r * 0.85 * s, r * s], rot: [0, x * 3 + i, 0], color: hue, paint: shade }); }
  });
  veil(bark, lit()); veil(crown, lit({ side: T.DoubleSide }));

  // ---- Grass and flowers where nothing stands ----
  const free = (x, z) => inField(x, z, FIELD ? 0.8 : 4.2) && !(FIELD && BASES.some(b => Math.hypot(x - b.x, z - b.z) < BASE_R + 0.4)) && !padAt(x, z) && MAP.every(b => Math.abs(x - b.x) > b.w / 2 + 0.2 || Math.abs(z - b.z) > b.d / 2 + 0.2);
  const tufts = [], blade = new T.BufferGeometry();
  blade.setAttribute('position', new T.Float32BufferAttribute([-0.05, 0, 0, 0.05, 0, 0, 0.02, 1, 0], 3)); blade.setAttribute('normal', new T.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
  const tips = (C, x, y) => C.multiplyScalar(0.5 + y * 1.1);
  for (let i = 0; i < 900; i++) {
    const a = R() * TAU, r = Math.sqrt(R()) * (ISLE_R - 4), x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (!free(x, z)) continue;
    const base = groundAt(x, z);
    for (let k = 0; k < 5; k++) tufts.push({ base, geo: blade, at: [x + (R() - 0.5) * 0.35, 0, z + (R() - 0.5) * 0.35], rot: [(R() - 0.5) * 0.7, R() * TAU, (R() - 0.5) * 0.7], size: [1.2, 0.2 + R() * 0.22, 1], color: ['#6fbf45', '#86cf4e', '#57ad45'][k % 3], paint: tips });
    if (i % 5 === 0) tufts.push({ base, geo: new T.OctahedronGeometry(0.075), at: [x, 0.3, z], size: [1.2, 0.6, 1.2], color: ['#ffffff', '#ffd94a', '#ff8ac0', '#b58cff'][i / 5 % 4] });
  }
  add(fuse(T, tufts), new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide }), false);
  return { see, tide: clock => { waves.offset.set(clock * 0.012, clock * 0.02); foam.scale.setScalar(ISLE_R + 5 + Math.sin(clock * 0.9) * 0.35); } };
}
