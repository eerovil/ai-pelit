'use strict';
// Kirkkis v15 (#973): the picture, on the WebGL canvas #g under the 2D canvas #c. It only reads the
// game's globals in index.html (MAP, SOLIDS, people, player, seeker, mode…) and never changes them.
// The map's x is x here and its y (down the old map) is z, both in metres. G3D.failed: it did
// not start or broke, and G3D.why says how (v17, #1175). G3D.lost: the phone took the graphics away for now.
(function () {
const G3D = window.G3D = {
  failed: false, why: '', ready: false, lost: false, get ok() { return this.ready && !this.failed && !this.lost; },
  draw() {}, resize() {}, project() { return null; },
};
const fail = (why, e) => { console.error(e); G3D.failed = true; G3D.why = `${why} (${String(e?.message || e).slice(0, 120)})`; };
const TAU = Math.PI * 2, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// Small seeded random numbers: every phone gets the same scenery.
const rng = s => () => { s = (s * 16807) % 2147483647; return s / 2147483647; };

// How tall the walls and the roof of each kind are. Everything solid blocks sight in the rules, so
// nothing is lower than a person (1.35 m).
const TALL = {
  talo: [2.9, 1.9], sauna: [2.5, 1.2], vaja: [2.5, 1], maja: [2.4, 0.9], koulu: [4.6, 1.8], sali: [5.4, 0.7], tapuli: [6, 2.6], kirkko: [5.4, 4.6],
  katos: [2.4, 0.12], laavu: [1.7, 0], halot: [1.5, 0], aita: [1.6, 0], auto: [1.55, 0], teline: [2.2, 0], liuku: [2, 0], roskis: [1.5, 0],
  penkki: [1.4, 0], kelo: [1.45, 0], muuri: [1.6, 0], hauta: [1.4, 0], kivi: [1.6, 0],
};
const topOf = s => s.k in TALL ? TALL[s.k][0] + TALL[s.k][1] : 99;

// ---------- The camera: behind the player, looking the way they look ----------
const BACK = 3.6, EYE = 2.15, HEAD = 1.2, CLEAR = 0.25;
// How far back the camera can go before something solid stands between it and the player's head. The
// thin post at the base does not stop it: it turns see-through (draw()), as every chase ends there.
function wayBack(p, dx, dz) {
  let t = openBack(p, dx, dz);
  while (t > 0.3 && Math.hypot(p.x - dx * t - BASE.x, p.y - dz * t - BASE.y) < BASE_POLE + CLEAR) t -= 0.08;
  return t;
}
function openBack(p, dx, dz) {
  for (let t = 0.3; t < BACK; t += 0.08) {
    const px = p.x - dx * t, pz = p.y - dz * t, h = HEAD + (EYE - HEAD) * t / BACK;
    for (const s of SOLIDS) {
      if (h > topOf(s)) continue;
      if (s.r ? Math.hypot(px - s.x, pz - s.y) < s.r + CLEAR
        : px > s.x - CLEAR && px < s.x + s.w + CLEAR && pz > s.y - CLEAR && pz < s.y + s.h + CLEAR) return t - 0.08;
    }
  }
  return BACK;
}

window.THREE_LIB.then(T => {
  const el = document.getElementById('g');
  let rd;
  try { rd = new T.WebGLRenderer({ canvas: el, antialias: true, reversedDepthBuffer: true }); } catch (e) { return fail('Puhelin ei antanut 3D-grafiikkaa', e); }
  el.addEventListener('webglcontextlost', e => { e.preventDefault(); G3D.lost = true; });
  el.addEventListener('webglcontextrestored', () => { G3D.lost = false; });
  let pr = Math.min(devicePixelRatio || 1, 2);
  rd.setPixelRatio(pr); rd.shadowMap.enabled = true; rd.shadowMap.type = T.PCFShadowMap;
  // Near 0.15 m: with the back against a wall the camera comes 0.25 m from it.
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(66, 1, 0.15, 300);
  scene.background = new T.Color('#cfe6f2'); scene.fog = new T.Fog('#cfe6f2', 28, 95);
  const sun = new T.DirectionalLight('#fff2d8', 1.9);
  sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.03;
  Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, near: 1, far: 60 });
  scene.add(new T.HemisphereLight('#ffffff', '#8fae70', 1.9), sun, sun.target);
  const gfx = window.AiPelitGrafiikka ? AiPelitGrafiikka.setup(T, rd, scene, { zenith: '#4c9be0', clouds: 1 }) : null;
  const layer = (m, n) => gfx ? gfx.layer(m, n) : m;

  // ---------- Shapes ----------
  const paint = new T.MeshLambertMaterial({ vertexColors: true });
  const GEO = { box: new T.BoxGeometry(1, 1, 1), ball: new T.SphereGeometry(1, 12, 8), cyl: new T.CylinderGeometry(1, 1, 1, 14), cone: new T.ConeGeometry(1, 1, 9), rock: new T.DodecahedronGeometry(1, 1), roof: prism() };
  // A gable roof, one metre each way, its ridge along x and its foot at y 0.
  function prism() {
    const a = [-0.5, 0, -0.5], b = [0.5, 0, -0.5], c = [0.5, 0, 0.5], d = [-0.5, 0, 0.5], e = [-0.5, 1, 0], f = [0.5, 1, 0];
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute([d, c, f, d, f, e, b, a, e, b, e, f, a, d, e, c, b, f, a, b, c, a, c, d].flat(), 3));
    g.computeVertexNormals();
    return g;
  }
  // Many shapes in one, each with its own colour (from Koulupako).
  function fuse(parts) {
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

  // ---------- The solid things of a map ----------
  const COLOR = { talo: ['#c85b45', '#5b3a34'], sauna: ['#7d5840', '#3f332d'], vaja: ['#b3382c', '#4a4a4e'], maja: ['#e6b84a', '#b0503a'],
    koulu: ['#d9a35a', '#7d4a38'], sali: ['#b3a79c', '#5f656c'], kirkko: ['#f4f1ea', '#4e5660'], tapuli: ['#a8382c', '#3f464e'] };
  function solidParts(s, put, box) {
    const k = s.k;
    if (s.r) {
      const { x, y: z, r } = s;
      if (k === 'kivi') { put('rock', '#9a9a96', [x, 0.55, z], [r, 1.05, r], [0, x, 0]); put('rock', '#b0b0aa', [x - r * 0.25, 0.95, z + r * 0.2], [r * 0.6, 0.62, r * 0.55], [0, z, 0]); return; }
      if (k === 'kuusi') {
        put('cyl', '#5f452f', [x, 0.4, z], [0.22, 0.8, 0.22]);
        [[0.05, r + 0.25, 2.3], [1.3, r, 2.1], [2.5, r * 0.75, 1.9], [3.6, r * 0.5, 1.6]].forEach(([y0, w, h], i) => put('cone', i % 2 ? '#2a6331' : '#235629', [x, y0 + h / 2, z], [w, h, w], [0, i, 0]));
        return;
      }
      // A trunk as thick as the thing that blocks the way and the sight, and the leaves over the camera.
      const birch = k === 'koivu', bark = birch ? '#f3f0e6' : '#7a5636', leaf = birch ? ['#86bf52', '#74ad45', '#98cb63'] : ['#3f8a35', '#357a2d', '#4c9a40'];
      put('cyl', bark, [x, 1.6, z], [r * 0.88, 3.2, r * 0.88]);
      put('cone', birch ? '#d8d4c6' : '#6a492d', [x, 0.35, z], [r * 1.12, 0.7, r * 1.12]);
      if (birch) for (let i = 0; i < 7; i++) put('box', '#3a3a38', [x + Math.cos(i * 2.4) * r * 0.86, 0.5 + i * 0.37, z + Math.sin(i * 2.4) * r * 0.86], [0.07, 0.08, 0.34], [0, -i * 2.4, 0]);
      for (let i = 0; i < 4; i++) { const a = i * 1.57 + x, w = i === 3 ? 0 : r * 0.95; put('ball', leaf[i % 3], [x + Math.cos(a) * w, i === 3 ? 5.2 : 4.1 + i * 0.15, z + Math.sin(a) * w], [r + 0.75, r * 0.6 + 0.75, r + 0.75]); }
      return;
    }
    const cx = s.x + s.w / 2, cz = s.y + s.h / 2, long = s.w >= s.h, L = Math.max(s.w, s.h), D = Math.min(s.w, s.h), [h, rh] = TALL[k];
    // u runs along the thing and v across it, both from its middle.
    const at = (u, y, v) => long ? [cx + u, y, cz + v] : [cx + v, y, cz + u], size = (u, y, v) => long ? [u, y, v] : [v, y, u];
    const bar = (c, u, y, v, su, sy, sv) => put('box', c, at(u, y, v), size(su, sy, sv));
    if (COLOR[k]) {
      const [wall, roof] = COLOR[k];
      bar(wall, 0, h / 2, 0, L, h, D); bar('#8d8a84', 0, 0.14, 0, L + 0.08, 0.28, D + 0.08);
      put('roof', roof, [cx, h, cz], [L + 0.6, rh, D + 0.6], [0, long ? 0 : Math.PI / 2, 0]);
      for (const a of [-1, 1]) for (const b of [-1, 1]) bar(k === 'kirkko' ? '#ddd8cc' : '#f3ece0', a * (L / 2 - 0.06), h / 2, b * (D / 2 - 0.06), 0.2, h, 0.2);
      // A door in the middle of one long side, and windows in a row on both.
      const rows = h > 4 ? [1.5, 3.4] : [1.5], tall = k === 'kirkko' ? 2.4 : 0.9, n = Math.max(1, Math.floor(L / 2.4));
      for (const side of [-1, 1]) {
        for (const y of k === 'kirkko' ? [2.6] : rows) for (let i = 0; i < n; i++) {
          const u = (i + 0.5) / n * L - L / 2;
          if (side === 1 && y < 3 && Math.abs(u) < 1.2) continue;
          bar('#f8f5ee', u, y, side * D / 2, 1.08, tall + 0.2, 0.1); bar('#9fd0ea', u, y, side * D / 2, 0.86, tall, 0.16); bar('#f8f5ee', u, y, side * D / 2, 0.07, tall, 0.2);
        }
        if (D > 3.5) { put('box', '#f8f5ee', at(side * L / 2, 1.6, 0), size(0.1, tall + 0.2, 1.1)); put('box', '#9fd0ea', at(side * L / 2, 1.6, 0), size(0.16, tall, 0.9)); }
      }
      bar('#f8f5ee', 0, 1.08, D / 2, 1.2, 2.16, 0.12); bar('#5b3b28', 0, 1.02, D / 2, 0.98, 2.04, 0.2); bar('#e8c95a', 0.36, 1, D / 2 + 0.11, 0.08, 0.08, 0.06);
      if (k === 'talo' || k === 'sauna') bar('#8f5648', L * 0.25, h + rh * 0.8, 0, 0.6, rh * 1.1, 0.6);
      if (k === 'kirkko' || k === 'tapuli') { const y = h + rh; box('#e3bd3c', cx, y, cz, 0.16, 1.8, 0.16); box('#e3bd3c', cx, y + 0.45, cz, long ? 0.9 : 0.16, 0.16, long ? 0.16 : 0.9); }
      return;
    }
    if (k === 'auto') {
      bar('#3f7fd0', 0, 0.62, 0, L, 0.7, D * 0.94); bar('#2f68b0', -0.15, 1.15, 0, L * 0.56, 0.62, D * 0.82); bar('#3f7fd0', -0.15, 1.5, 0, L * 0.5, 0.1, D * 0.8);
      bar('#bfe0f5', -0.15, 1.16, 0, L * 0.58, 0.42, D * 0.7); bar('#bfe0f5', -0.15, 1.16, 0, L * 0.44, 0.42, D * 0.86);
      for (const a of [-1, 1]) { for (const b of [-1, 1]) { put('cyl', '#22252a', at(a * L * 0.31, 0.34, b * D * 0.44), [0.34, 0.26, 0.34], long ? [Math.PI / 2, 0, 0] : [0, 0, Math.PI / 2]); bar(a > 0 ? '#fff3c0' : '#d8392c', a * L / 2, 0.72, b * D * 0.32, 0.08, 0.18, 0.34); } bar('#c8ccd2', a * (L / 2), 0.42, 0, 0.12, 0.16, D * 0.9); }
      return;
    }
    if (k === 'aita') { // a hedge
      const n = Math.ceil(L / 0.9); bar('#2c6327', 0, 0.72, 0, L, 1.44, D);
      for (let i = 0; i < n; i++) put('ball', i % 2 ? '#3a7a32' : '#33702c', at((i + 0.5) / n * L - L / 2, 1.2, 0), size(0.58, 0.42, D / 2 + 0.12));
      return;
    }
    if (k === 'muuri') { // a stone wall
      bar('#96938b', 0, 0.75, 0, L, 1.5, D); bar('#b4b1a8', 0, 1.54, 0, L + 0.1, 0.16, D + 0.12);
      for (let i = 0; i < L / 0.8; i++) for (let j = 0; j < 3; j++) for (const b of [-1, 1]) bar(['#a9a69c', '#8a877f', '#b0ada4'][(i * 2 + j) % 3], clamp((i + 0.3 + j % 2 * 0.45) * 0.8 - L / 2, -L / 2 + 0.34, L / 2 - 0.34), 0.3 + j * 0.46, b * D / 2, 0.62, 0.34, 0.06);
      return;
    }
    if (k === 'hauta') { bar('#8c8c94', 0, 0.55, 0, L, 1.1, D); put('cyl', '#8c8c94', at(0, 1.02, 0), [L / 2, D, 0.38], long ? [Math.PI / 2, 0, 0] : [Math.PI / 2, 0, Math.PI / 2]); bar('#c9c9d0', 0, 0.85, D / 2, 0.1, 0.5, 0.06); bar('#c9c9d0', 0, 0.94, D / 2, 0.32, 0.1, 0.06); return; }
    if (k === 'halot') { // firewood, its ends showing
      bar('#6e4826', 0, 0.7, 0, L, 1.4, D * 0.82); bar('#4f7a3a', 0, 1.46, 0, L + 0.1, 0.08, D + 0.1);
      for (let i = 0; i < L / 0.34 - 1; i++) for (let j = 0; j < 4; j++) for (const b of [-1, 1]) put('cyl', (i + j) % 3 ? '#d8b07a' : '#c79a62', at((i + 0.5 + j % 2 * 0.5) * 0.34 - L / 2 + 0.1, 0.2 + j * 0.33, b * D * 0.41), [0.15, 0.14, 0.15], long ? [Math.PI / 2, 0, 0] : [0, 0, Math.PI / 2]);
      return;
    }
    if (k === 'kelo') { // a fallen dead tree, its root end up
      put('cyl', '#a89a84', at(0, 0.62, 0), [0.6, L * 0.96, 0.44], long ? [0, 0, Math.PI / 2] : [Math.PI / 2, 0, 0]);
      for (let i = 0; i < 6; i++) put('cyl', '#8f826d', at((i + 0.5) / 6 * L - L / 2, 1.05, (i % 2 ? 1 : -1) * 0.12), [0.09, 0.8, 0.09], [i % 2 ? 0.35 : -0.35, 0, 0.3 - i * 0.12]);
      put('rock', '#756955', at(-L / 2 + 0.35, 0.7, 0), size(0.4, 0.75, D / 2)); return;
    }
    if (k === 'penkki') { // a park bench with a high back
      bar('#a87a4a', 0, 0.48, 0.1, L, 0.08, D * 0.8); for (let i = 0; i < 4; i++) bar('#a87a4a', 0, 0.62 + i * 0.22, -D * 0.34, L, 0.19, 0.08);
      for (const a of [-1, 0, 1]) bar('#4a4e54', a * (L / 2 - 0.12), 0.7, -D * 0.4, 0.09, 1.4, 0.08), bar('#4a4e54', a * (L / 2 - 0.12), 0.24, 0.16, 0.09, 0.48, 0.09);
      bar('#7a5530', 0, 0.24, 0, L * 0.96, 0.44, D * 0.5); return;
    }
    if (k === 'roskis') { // the waste shelter: two green bins behind boards
      bar('#6a8a5a', 0, 0.7, 0, L, 1.4, D); bar('#4d6a40', 0, 1.44, 0, L + 0.12, 0.12, D + 0.12);
      for (let i = 0; i < L / 0.5; i++) for (const b of [-1, 1]) bar('#587848', (i + 0.5) * 0.5 - L / 2, 0.7, b * D / 2, 0.06, 1.36, 0.06); return;
    }
    if (k === 'katos') { // the bicycle shed
      bar('#4f7fa0', 0, h / 2, -D / 2 + 0.06, L, h, 0.12); for (const a of [-1, 1]) bar('#4f7fa0', a * (L / 2 - 0.06), h / 2, 0, 0.12, h, D);
      bar('#3a5f78', 0, h + 0.04, 0, L + 0.1, 0.14, D + 0.1); bar('#6b95b2', 0, 0.75, D / 2 - 0.06, L, 1.5, 0.1); bar('#2c3b46', 0, 1.1, 0, L - 0.3, 2, D - 0.4); return;
    }
    if (k === 'laavu') { // a lean-to of logs, its open side down the map
      bar('#5e4027', 0, 0.75, -0.2, L - 0.1, 1.5, D - 0.4);
      for (let i = 0; i < 9; i++) bar(i % 2 ? '#8a6440' : '#7b5837', 0, 0.12 + i * 0.19, D / 2 - 0.2 - i * 0.05, L, 0.17, 0.2);
      put('box', '#4e6b3a', at(0, 1.66, 0), size(L + 0.15, 0.14, D + 0.15), long ? [0.05, 0, 0] : [0, 0, 0.05]); return;
    }
    if (k === 'teline') { // the climbing frame, with a net one cannot see through
      box('#d8b890', cx, 0.95, cz, s.w - 0.25, 1.9, s.h - 0.25);
      for (let i = 0; i <= 4; i++) for (const b of [-1, 1]) { const u = i / 4 - 0.5; box('#e05a3a', cx + u * (s.w - 0.1), 1.1, cz + b * (s.h / 2 - 0.05), 0.09, 2.2, 0.09); box('#e05a3a', cx + b * (s.w / 2 - 0.05), 1.1, cz + u * (s.h - 0.1), 0.09, 2.2, 0.09); }
      for (let j = 1; j <= 4; j++) { for (const b of [-1, 1]) { box('#3f7fd0', cx, j * 0.54, cz + b * (s.h / 2 - 0.05), s.w, 0.07, 0.07); box('#3f7fd0', cx + b * (s.w / 2 - 0.05), j * 0.54, cz, 0.07, 0.07, s.h); } } return;
    }
    if (k === 'liuku') { // a slide with boarded sides, high end up the map
      bar('#f2c94c', -L * 0.35, 1, 0, L * 0.3, 2, D); bar('#d8b13c', L * 0.15, 0.7, 0, L * 0.7, 1.4, D * 0.8);
      put('box', '#e8efF4', at(L * 0.14, 1.62, 0), size(L * 0.74, 0.08, D * 0.7), long ? [0, 0, -0.16] : [0.16, 0, 0]);
      for (const b of [-1, 1]) bar('#d0533b', L * 0.13, 1.35, b * D * 0.45, L * 0.74, 0.5, 0.08); return;
    }
    bar('#8a8a8a', 0, h / 2, 0, L, h, D);
  }

  // ---------- A map ----------
  let shown = '', yard = null, seeThrough = [];
  const flat = new T.MeshLambertMaterial({ color: '#ffffff' }), leafy = new T.MeshLambertMaterial({ vertexColors: true, transparent: true });
  function groundPicture() {
    const cv = document.createElement('canvas'), k = 26, g = cv.getContext('2d'), r = rng(7);
    cv.width = WW * k; cv.height = WH * k; g.scale(k, k);
    g.fillStyle = MAP.ground; g.fillRect(0, 0, WW, WH);
    g.fillStyle = 'rgba(255,255,255,0.05)'; for (let i = 0; i < WW; i += 3) g.fillRect(i, 0, 1.5, WH);
    for (let i = 0; i < WW * WH * 1.5; i++) { g.fillStyle = i % 2 ? 'rgba(255,255,180,0.10)' : 'rgba(20,60,10,0.10)'; g.fillRect(r() * WW, r() * WH, 0.05 + r() * 0.1, 0.12 + r() * 0.2); }
    MAP.decor(g);
    const t = new T.CanvasTexture(cv); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
    return t;
  }
  function build() {
    if (yard) { scene.remove(yard); yard.traverse(m => { if (m.isMesh) { m.geometry.dispose(); if (m.material !== paint && m.material !== flat) { m.material.map?.dispose(); m.material.dispose(); } } }); }
    shown = mapId; yard = new T.Group(); scene.add(yard); seeThrough = [];
    const parts = [], r = rng(40 + WW + WH);
    const put = (geo, color, at, size, rot) => parts.push({ geo: GEO[geo], color, at, size, rot }), box = (c, x, y, z, w, h, d) => put('box', c, [x, y, z], [w, h, d]);
    for (const s of SOLIDS) solidParts(s, put, box);
    // The fence round the yard, and the woods beyond it.
    for (const [n, f] of [[WW, i => [[i, 0], [i, WH]]], [WH, i => [[0, i], [WW, i]]]]) for (let i = 0; i <= n; i += 2) for (const [px, pz] of f(i)) box('#8a6a3c', px, 0.55, pz, 0.14, 1.1, 0.14);
    for (const y of [0.45, 0.88]) for (const e of [0, 1]) { box('#a07c48', WW / 2, y, e * WH, WW, 0.13, 0.06); box('#a07c48', e * WW, y, WH / 2, 0.06, 0.13, WH); }
    for (let i = 0; i < 64; i++) {
      const a = (i + r() * 0.6) / 64 * TAU, far = 6 + r() * 12, px = WW / 2 + Math.cos(a) * (WW / 2 + far) * 1.12, pz = WH / 2 + Math.sin(a) * (WH / 2 + far) * 1.12, h = 5 + r() * 4;
      if (px > -5 && px < WW + 5 && pz > -5 && pz < WH + 5) continue;
      if (i % 3) { put('cone', '#2a6331', [px, h * 0.36, pz], [2, h * 0.72, 2]); put('cone', '#317039', [px, h * 0.7, pz], [1.4, h * 0.6, 1.4]); }
      else { put('cyl', '#7a5636', [px, h * 0.25, pz], [0.3, h * 0.5, 0.3]); put('ball', '#4c9a40', [px, h * 0.65, pz], [2.4, h * 0.36, 2.4]); }
    }
    // Grass and flowers, to see one's own speed by.
    for (let i = 0; i < 170; i++) {
      const px = r() * WW, pz = r() * WH;
      if (solidNear(px, pz, 0.2)) continue;
      if (i % 4) put('cone', '#4f8f3a', [px, 0.09, pz], [0.05, 0.2, 0.05]); else { put('cyl', '#4f8f3a', [px, 0.08, pz], [0.012, 0.16, 0.012]); put('ball', ['#ffffff', '#f2c94c', '#e88ab0'][i % 3], [px, 0.18, pz], [0.055, 0.035, 0.055]); }
    }
    const all = new T.Mesh(fuse(parts), paint); all.castShadow = all.receiveShadow = true;
    const ground = new T.Mesh(new T.PlaneGeometry(WW, WH), new T.MeshLambertMaterial({ map: groundPicture() }));
    ground.rotation.x = -Math.PI / 2; ground.position.set(WW / 2, 0, WH / 2); ground.receiveShadow = true;
    flat.color.set(MAP.ground).multiplyScalar(0.72);
    const outside = new T.Mesh(new T.PlaneGeometry(400, 400), flat); outside.rotation.x = -Math.PI / 2; outside.position.set(WW / 2, -0.06, WH / 2);
    yard.add(all, ground, outside);
    const fading = (ps, b) => { const m = new T.Mesh(fuse(ps), leafy.clone()); m.position.set(b.x, 0, b.y); m.castShadow = m.receiveShadow = true; m.userData.b = b; yard.add(m); seeThrough.push(m); };
    // The post where a round starts.
    fading([{ geo: GEO.cyl, color: '#7a4e2a', at: [0, 1.1, 0], size: [BASE_POLE * 0.8, 2.2, BASE_POLE * 0.8] }, { geo: GEO.ball, color: '#e3bd3c', at: [0, 2.3, 0], size: [0.2, 0.2, 0.2] },
      { geo: GEO.cyl, color: '#f4f1ea', at: [0, 1.5, 0], size: [BASE_POLE * 0.84, 0.25, BASE_POLE * 0.84] }], { x: BASE.x, y: BASE.y, r: BASE_POLE });
    for (const b of BUSHES) {
      const ps = [{ geo: GEO.ball, color: '#56a845', at: [0, 0.95, 0], size: [b.r * 0.6, 0.7, b.r * 0.6] }];
      for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; ps.push({ geo: GEO.ball, color: i % 2 ? '#3d8a33' : '#479a3b', at: [Math.cos(a) * b.r * 0.55, 0.62 + i % 3 * 0.12, Math.sin(a) * b.r * 0.55], size: [b.r * 0.48, 0.72, b.r * 0.48] }); }
      fading(ps, b);
    }
  }
  const clear = (c, o) => new T.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false, side: T.DoubleSide });
  const lay = (geo, m, n) => { const o = layer(new T.Mesh(geo, m), n); o.rotation.x = -Math.PI / 2; scene.add(o); return o; };
  const reach = new T.Group(); scene.add(reach); // Kirkkis only: the ring one must reach
  for (let i = 0; i < 18; i++) { const m = layer(new T.Mesh(new T.RingGeometry(BASE_REACH - 0.07, BASE_REACH + 0.07, 4, 1, i / 18 * TAU, TAU / 30), clear('#7a3b8f', 0.8)), 1); m.rotation.x = -Math.PI / 2; m.position.y = 0.015; reach.add(m); }

  // ---------- The people ----------
  const roundBox = new T.SphereGeometry(0.5, 10, 8); // a box with very round corners
  { const p = roundBox.attributes.position; for (let i = 0; i < p.count; i++) { const v = [p.getX(i), p.getY(i), p.getZ(i)].map(q => Math.sign(q) * Math.min(0.5, Math.abs(q) * 1.5)); p.setXYZ(i, ...v); } roundBox.computeVertexNormals(); }
  const HAIR = ['#4a3222', '#c9973f', '#2a2320', '#8a4a28', '#6b4a35'], SKIN = ['#f0c8a0', '#e3b188', '#f4d2b0', '#c98e62'], PANTS = ['#2c3a5a', '#4a4a50', '#5a4030'];
  const red = new T.MeshLambertMaterial({ color: '#d0302a' }), rigs = new Map();
  function rigOf(p) {
    if (rigs.has(p)) return rigs.get(p);
    const man = new T.Group(), i = Math.max(0, people.indexOf(p)); let J = null;
    if (window.AiPelitAsut3d) {
      const f = AiPelitAsut3d.figure(T, { skin: SKIN[i % 4], hair: HAIR[i % 5], top: p.color, bottom: PANTS[i % 3], shoe: '#33302e', cape: null, head: null });
      J = f.userData.joints; man.add(f);
      f.traverse(m => { if (m.isMesh && m.geometry.type === 'BoxGeometry') { m.geometry = roundBox; m.castShadow = true; } });
      J.head.scale.setScalar(0.25); J.head.position.y = 1.64; J.handL.scale.setScalar(0.105); J.handR.scale.setScalar(0.105);
    } else { const m = new T.Mesh(new T.CapsuleGeometry(0.3, 1.1, 4, 10), new T.MeshLambertMaterial({ color: p.color })); m.position.y = 0.88; m.castShadow = true; man.add(m); }
    // The seeker's red headband.
    const band = new T.Mesh(new T.TorusGeometry(1.04, 0.14, 6, 18), red); band.rotation.x = Math.PI / 2 - 0.15; band.position.y = 0.42;
    if (J) J.head.add(band); else { band.scale.setScalar(0.3); band.position.y = 1.5; man.add(band); }
    man.scale.setScalar(0.75); scene.add(man);
    const rig = { man, J, band, phase: 0, x: p.x, y: p.y, go: 0, low: 0, seen: 0 };
    rigs.set(p, rig); return rig;
  }
  function pose(p, dt) {
    const g = rigOf(p);
    if (p.rig) { Object.assign(g, p.rig); p.rig = null; } // v16: someone a viewer sees come into view, mid-step
    const { J } = g, dx = p.x - g.x, dy = p.y - g.y, d = Math.hypot(dx, dy); g.x = p.x; g.y = p.y;
    if (dt > 0) g.go += ((d < 1 ? d / dt : 0) - g.go) * Math.min(1, dt * 12);
    const out = p.role === 'hider' && !active(p), back = dx * Math.cos(p.a) + dy * Math.sin(p.a) < 0 ? -1 : 1, a = Math.min(1, g.go / SPEED);
    g.phase += g.go * dt * 2.7 * back;
    const down = p.role === 'hider' && p.st === 'hiding' && phase !== 'count' && mode !== 'hippa' && g.go < 0.5 ? 1 : 0;
    g.low += (down - g.low) * Math.min(1, dt * 7);
    g.band.visible = p.role === 'seeker'; g.man.rotation.y = Math.PI / 2 - p.a;
    g.man.position.set(p.x, Math.abs(Math.cos(g.phase)) * 0.05 * a - g.low * 0.27, p.y);
    if (!J) return;
    const s = Math.sin(g.phase) * 0.85 * a, c = Math.cos(g.phase) * a, w = g.low;
    let L = [s - 1.15 * w, -s - 1.15 * w, Math.max(0, c) + 2.05 * w, Math.max(0, -c) + 2.05 * w], A = [-s * 0.9 - 0.7 * w, s * 0.9 - 0.7 * w, 0.12, -0.5 * a - 0.1 - 0.7 * w], lean = 0.12 * a + 0.3 * w;
    if (p.st === 'count' || p.freeze > 0) { A = [-2.05, -2.05, -0.35, -1.5]; lean = 0.15; } // hands over the eyes
    else if (p.st === 'saved') { const j = Math.sin(time * 7) * 0.2; A = [-2.8 + j, -2.8 - j, 0.3, -0.2]; }
    else if (out) { L = [-1.45, -1.45, 0.15, 0.15]; A = [0.35, 0.35, 0.25, -0.1]; lean = -0.1; g.man.position.y = -0.55; } // sits it out
    J.legL.rotation.x = L[0]; J.legR.rotation.x = L[1]; J.kneeL.rotation.x = L[2]; J.kneeR.rotation.x = L[3];
    J.armL.rotation.x = A[0]; J.armR.rotation.x = A[1]; J.armL.rotation.z = -A[2]; J.armR.rotation.z = A[2]; J.elbL.rotation.x = J.elbR.rotation.x = A[3]; J.body.rotation.x = lean;
  }
  // What the others see, on the ground: the same fan the rules' own viewPoly() gives.
  const RAYS = 64, cones = Array.from({ length: 8 }, () => {
    const g = new T.BufferGeometry(), ix = []; for (let i = 0; i < RAYS; i++) ix.push(0, i + 1, i + 2);
    g.setAttribute('position', new T.BufferAttribute(new Float32Array((RAYS + 2) * 3), 3)); g.setIndex(ix);
    const m = layer(new T.Mesh(g, clear('#ffffff', 0.12)), 2); m.frustumCulled = false; m.position.y = 0.02; scene.add(m); return m;
  });
  function cone(m, p) {
    const a = m.geometry.attributes.position, pts = viewPoly(p, FOV, RANGE, RAYS);
    a.setXYZ(0, p.x, 0, p.y); for (let i = 0; i <= RAYS; i++) a.setXYZ(i + 1, pts[i * 2], 0, pts[i * 2 + 1]);
    a.needsUpdate = true; m.material.color.set(p === seeker ? '#dc281e' : '#ffffff'); m.material.opacity = p === seeker ? 0.3 : 0.12; m.visible = true;
  }
  const mine = lay(new T.RingGeometry(0.4, 0.47, 28), clear('#ffffff', 0.75), 3);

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
    if (pr > 1) { pr = pr > 1.5 ? 1.5 : pr > 1.25 ? 1.25 : 1; rd.setPixelRatio(pr); G3D.resize(); return; }
    tuned = true; sun.castShadow = false; rd.shadowMap.enabled = false;
    scene.traverse(o => { if (o.material) o.material.needsUpdate = true; });
  }
  let sizeW = 1, sizeH = 1;
  G3D.resize = () => {
    sizeW = el.clientWidth || innerWidth; sizeH = el.clientHeight || innerHeight;
    rd.setSize(sizeW, sizeH, false); cam.aspect = sizeW / sizeH; cam.fov = sizeW > sizeH ? 54 : 70; cam.updateProjectionMatrix();
  };
  // Where a spot of the yard, h metres up, is on the screen; null behind the camera.
  const at = new T.Vector3();
  G3D.project = (px, py, h) => {
    at.set(px, h, py).applyMatrix4(cam.matrixWorldInverse);
    if (at.z > -0.3) return null;
    const d = -at.z; at.applyMatrix4(cam.projectionMatrix);
    return { x: (at.x + 1) / 2 * sizeW, y: (1 - at.y) / 2 * sizeH, d };
  };
  let back = BACK;
  // seen: the people standing in the yard. known: those whose field of view shows on the ground too. snap: a new round, map or place, so nothing glides.
  function draw(seen, dt, snap, known = seen) {
    if (shown !== mapId) { build(); snap = true; }
    tune(dt);
    for (const [p, g] of rigs) if (!people.includes(p)) { scene.remove(g.man); rigs.delete(p); }
    const dx = Math.cos(player.a), dz = Math.sin(player.a), far = wayBack(player, dx, dz);
    // In at once when something is behind, back out gently.
    // A viewer's camera is as far back as the player's own (v16).
    back = player.back !== undefined ? Math.min(far, player.back) : snap || far < back ? far : Math.min(far, back + dt * 5);
    cam.position.set(player.x - dx * back, EYE, player.y - dz * back);
    cam.lookAt(player.x + dx * 4, 1.05, player.y + dz * 4); cam.updateMatrixWorld();
    for (const [p, g] of rigs) g.man.visible = seen.includes(p);
    let n = 0; for (const c of cones) c.visible = false;
    for (const p of seen) {
      pose(p, dt); const g = rigs.get(p); g.man.visible = p !== player || back > 0.95;
      if (p !== player && known.includes(p) && n < cones.length && (p === seeker ? p.st === 'seek' : active(p))) cone(cones[n++], p);
    }
    reach.visible = mode === 'kirkkis'; reach.position.set(BASE.x, 0, BASE.y);
    mine.position.set(player.x, 0.03, player.y); mine.visible = seen.includes(player);
    // A bush, and the post, let one see through while the player is in it or it stands before the camera.
    for (const m of seeThrough) {
      const b = m.userData.b, t = clamp((player.x - b.x) * dx + (player.y - b.y) * dz, 0, back);
      const near = Math.hypot(player.x - dx * t - b.x, player.y - dz * t - b.y) < b.r + 0.15, to = near ? 0.38 : 1;
      m.material.opacity += (to - m.material.opacity) * (snap ? 1 : Math.min(1, dt * 9)); m.material.depthWrite = m.material.opacity > 0.9;
    }
    sun.position.set(player.x - 9, 24, player.y + 8); sun.target.position.set(player.x, 0, player.y);
    rd.render(scene, cam);
  }
  G3D.draw = (...a) => { if (!G3D.ok) return; try { draw(...a); } catch (e) { fail('Piirto katkesi', e); } };
  G3D.resize(); G3D.cam = cam; G3D.rigs = rigs; G3D.gfx = gfx; rd.info.autoReset = false; G3D.rd = rd;
  G3D.back = () => back; G3D.topOf = topOf; G3D.ready = true;
}, e => fail('3D-osan lataus katkesi', e)).catch(e => fail('Pihan rakennus katkesi', e));
})();
