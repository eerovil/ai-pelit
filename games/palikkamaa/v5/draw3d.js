'use strict';
// Palikkamaa (#755): draws G with three.js. It only reads the world. The island is cut into cubes of
// 16 blocks, one mesh each, built again when a block or its light changes; how light a spot is by day
// and by torch is stored in the mesh, so night falls by changing one number.
window.V3 = { ready: false, failed: false, view: 64, draw() {}, resize() {}, reset() {}, pending() { return 0; } };
// The camera in plain numbers, so a finger's ray needs no 3D library.
const WATER_TILE = T.water, SAND_TILE = T.sand;   // below, T is three.js
const cam = { fov: 75, w: 1, h: 1 };
function rayAt(sx, sy) {
  const p = G.p, t = Math.tan(cam.fov * Math.PI / 360), nx = (sx / cam.w * 2 - 1) * t * cam.w / cam.h, ny = (1 - sy / cam.h * 2) * t;
  const sn = Math.sin(p.yaw), cs = Math.cos(p.yaw), sp = Math.sin(p.pitch), cp = Math.cos(p.pitch);
  const x = -sn * cp + cs * nx + sn * sp * ny, y = sp + cp * ny, z = -cs * cp - sn * nx + cs * sp * ny, l = Math.sqrt(x * x + y * y + z * z);
  return { x: x / l, y: y / l, z: z / l };
}
// Six faces: way out, two sides (u, v), first corner, shade, which tile (0 above, 1 side, 2 below).
const FACES = [
  { n: [0, 1, 0], u: [1, 0, 0], v: [0, 0, 1], o: [0, 1, 0], s: 1, t: 0 }, { n: [0, -1, 0], u: [1, 0, 0], v: [0, 0, -1], o: [0, 0, 1], s: 0.55, t: 2 },
  { n: [0, 0, 1], u: [1, 0, 0], v: [0, -1, 0], o: [0, 1, 1], s: 0.84, t: 1 }, { n: [0, 0, -1], u: [-1, 0, 0], v: [0, -1, 0], o: [1, 1, 0], s: 0.84, t: 1 },
  { n: [1, 0, 0], u: [0, 0, -1], v: [0, -1, 0], o: [1, 1, 1], s: 0.7, t: 1 }, { n: [-1, 0, 0], u: [0, 0, 1], v: [0, -1, 0], o: [0, 1, 0], s: 0.7, t: 1 },
];
const PAD = 18, PADN = PAD * PAD, pid = new Uint8Array(PAD * PADN), plt = new Uint8Array(PAD * PADN), OPQ = new Uint8Array(256);
for (const b of BLOCK) if (b) OPQ[b.id] = b.opaque ? 1 : 0;
for (const f of FACES) { const st = v => v[0] + v[2] * PAD + v[1] * PADN; f.sn = st(f.n); f.su = st(f.u); f.sv = st(f.v); }
// One cube of the world as three lists of corners: solid, with holes (plants, glass), water.
function buildSection(w, sec) {
  const X = sec % SX * 16, Z = (Math.floor(sec / SX) % SX) * 16, Y = Math.floor(sec / SX / SX) * 16, out = [[], [], []];
  for (let y = -1; y < 17; y++) for (let z = -1; z < 17; z++) for (let x = -1; x < 17; x++) {
    const k = x + 1 + (z + 1) * PAD + (y + 1) * PADN, a = X + x, b = Y + y, c = Z + z;
    if (inside(a, b, c)) { const i = at(a, b, c); pid[k] = w.b[i]; plt[k] = w.light[i]; } else { pid[k] = blockAt(w, a, b, c); plt[k] = b >= SEA ? 240 : 128; }
  }
  // A corner: place, tile spot (16ths), tile, shade, sky light, lamp light.
  const quad = (list, ps, tile, shade, uv, lit) => { for (const i of [0, 2, 1, 0, 3, 2]) list.push(ps[i][0], ps[i][1], ps[i][2], uv[i][0], uv[i][1], tile, shade * 255, lit >> 4, lit & 15); };
  const UV = [[0, 0], [16, 0], [16, 16], [0, 16]];
  const box = (list, x0, y0, z0, x1, y1, z1, tiles, lit, trim) => {
    for (const f of FACES) {
      const c = (a, b) => [0, 1, 2].map(i => { const v = f.o[i] + f.u[i] * a + f.v[i] * b; return v ? [x1, y1, z1][i] : [x0, y0, z0][i]; });
      quad(list, [c(0, 0), c(1, 0), c(1, 1), c(0, 1)], tiles[f.t], f.s, trim ? trim(f) : UV, lit);
    }
  };
  for (let y = 0; y < 16; y++) for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++) {
    const k = x + 1 + (z + 1) * PAD + (y + 1) * PADN, id = pid[k]; if (!id) continue;
    const b = BLOCK[id], wx = X + x, wy = Y + y, wz = Z + z, lit = plt[k];
    if (b.shape === 'cross') { for (const [a, c] of [[0.15, 0.85], [0.85, 0.15]]) for (const back of [0, 1]) { const p = [[wx + (back ? 0.85 : 0.15), wz + (back ? c : a)], [wx + (back ? 0.15 : 0.85), wz + (back ? a : c)]]; quad(out[1], [[p[0][0], wy + 1, p[0][1]], [p[1][0], wy + 1, p[1][1]], [p[1][0], wy, p[1][1]], [p[0][0], wy, p[0][1]]], b.tiles[0], 1, UV, lit); } continue; }
    if (b.shape === 'torch') { box(out[1], wx + 0.44, wy, wz + 0.44, wx + 0.56, wy + 0.72, wz + 0.56, b.tiles, lit, f => f.t ? [[7, 4], [9, 4], [9, 16], [7, 16]] : [[7, 4], [9, 4], [9, 6], [7, 6]]); continue; }
    if (b.shape === 'bed') { box(out[1], wx, wy + 0.25, wz, wx + 1, wy + 0.55, wz + 1, b.tiles, lit, f => f.t === 1 ? [[0, 7], [16, 7], [16, 12], [0, 12]] : UV); continue; }
    if (isDoor(id)) {
      // A door closes the way its walls stand; open, it turns against the wall.
      const shut = id === B.DOOR || id === B.DOOR_UP, alongX = !!(OPQ[pid[k + 1]] || OPQ[pid[k - 1]]) || !(OPQ[pid[k + PAD]] || OPQ[pid[k - PAD]]);
      if (alongX === shut) { const c = shut ? 0.43 : 0; box(out[1], wx, wy, wz + c, wx + 1, wy + 1, wz + c + 0.14, b.tiles, lit); } else { const c = shut ? 0.43 : 0; box(out[1], wx + c, wy, wz, wx + c + 0.14, wy + 1, wz + 1, b.tiles, lit); }
      continue;
    }
    const water = b.shape === 'water', list = out[water ? 2 : b.opaque ? 0 : 1], drop = water && pid[k + PADN] !== B.WATER ? 0.12 : 0;
    for (const f of FACES) {
      const nk = k + f.sn, nid = pid[nk]; if (OPQ[nid] || (nid === id && !b.opaque)) continue;
      const ps = [], sh = [], sky = [], lamp = [];
      for (const [a, c] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
        ps.push([wx + f.o[0] + f.u[0] * a + f.v[0] * c, wy + f.o[1] + f.u[1] * a + f.v[1] * c - (drop && f.o[1] + f.u[1] * a + f.v[1] * c > 0.5 ? drop : 0), wz + f.o[2] + f.u[2] * a + f.v[2] * c]);
        // Soft light and a little shade in corners, from the four cells that meet here.
        const s1 = nk + (a ? f.su : -f.su), s2 = nk + (c ? f.sv : -f.sv), s3 = s1 + (c ? f.sv : -f.sv), o1 = OPQ[pid[s1]], o2 = OPQ[pid[s2]], o3 = o1 && o2 ? 1 : OPQ[pid[s3]];
        let q = plt[nk] >> 4, l = plt[nk] & 15, n = 1; if (!o1) { q += plt[s1] >> 4; l += plt[s1] & 15; n++; } if (!o2) { q += plt[s2] >> 4; l += plt[s2] & 15; n++; } if (!o3) { q += plt[s3] >> 4; l += plt[s3] & 15; n++; }
        sky.push(q / n); lamp.push(l / n); sh.push(f.s * (water ? 1 : 1 - 0.17 * (o1 + o2 + o3)));
      }
      const tile = b.tiles[f.t], order = sh[0] + sh[2] >= sh[1] + sh[3] ? [0, 2, 1, 0, 3, 2] : [1, 3, 2, 1, 0, 3];
      for (const i of order) list.push(ps[i][0], ps[i][1], ps[i][2], UV[i][0], UV[i][1], tile, sh[i] * 255, sky[i], lamp[i]);
    }
  }
  return out;
}

window.THREE_LIB.then(T => {
  const el = document.getElementById('g'); let rd;
  try { rd = new T.WebGLRenderer({ canvas: el, antialias: false, reversedDepthBuffer: true }); } catch (e) { V3.failed = true; return; }
  let pr = Math.min(devicePixelRatio || 1, 2); rd.setPixelRatio(pr);
  // near: the eye comes 0.3 m from a wall, and a corner of the picture sees nearer than its middle.
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(75, 1, 0.15, 400); camera.rotation.order = 'YXZ';
  scene.add(new T.HemisphereLight(0xfffaff, 0xffdaba, 2.3));
  const figureLight = new T.DirectionalLight(0xfff3dd, 1.4); figureLight.position.set(4,8,3); scene.add(figureLight);
  scene.background = new T.Color('#bfe0f5'); scene.fog = new T.Fog('#bfe0f5', 30, 64);
  const gfx = window.AiPelitGrafiikka ? AiPelitGrafiikka.setup(T, rd, scene, { zenith: '#4f97dc', bloom: false, ground: 0, softShadows: false, clouds: 0.5 }) : null;

  // ---- Materials: one picture stack for every block, light from the corners ----
  const px = new Uint8Array(1024 * TILES.length); TILES.forEach((n, i) => px.set(tilePixels(n), i * 1024));
  const tex = new T.DataArrayTexture(px, 16, 16, TILES.length);
  Object.assign(tex, { colorSpace: T.SRGBColorSpace, magFilter: T.NearestFilter, minFilter: T.NearestMipmapLinearFilter, generateMipmaps: true, wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping, needsUpdate: true });
  const U = { map: { value: tex }, uSun: { value: new T.Color(1, 1, 1) }, uFog: { value: scene.fog.color }, uNear: { value: 30 }, uFar: { value: 64 } };
  // Light 0-15 to how bright it looks; never quite black, a phone is played in daylight too.
  const LIT = 'float lum(float l){return 0.05+0.95*pow(clamp(l/15.0,0.0,1.0),1.7);} vec3 lit(float s,float b){return max(lum(s)*uSun,lum(b)*vec3(1.0,0.86,0.64))+vec3(0.012,0.014,0.02);}';
  const END = 'gl_FragColor.rgb=mix(gl_FragColor.rgb,uFog,smoothstep(uNear,uFar,vFar));\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';
  const blockMat = (kind, more) => new T.ShaderMaterial({ uniforms: U, ...more,
    vertexShader: `attribute vec4 aT; attribute vec2 aL; uniform vec3 uSun; varying vec2 vUv; varying float vFar; varying vec3 vC; flat varying float vT; ${LIT}
      void main(){ vUv=aT.xy/16.0; vT=aT.z; vC=lit(aL.x,aL.y)*aT.w/255.0; vec4 m=modelViewMatrix*vec4(position,1.0); vFar=length(m.xyz); gl_Position=projectionMatrix*m; }`,
    fragmentShader: `precision highp sampler2DArray; uniform sampler2DArray map; uniform vec3 uFog; uniform float uNear,uFar; varying vec2 vUv; varying float vFar; varying vec3 vC; flat varying float vT;
      void main(){ vec4 c=texture(map,vec3(vUv,vT)); ${kind === 1 ? 'if(c.a<0.5)discard;' : ''} gl_FragColor=vec4(c.rgb*vC,${kind === 2 ? '0.72' : '1.0'}); ${END} }` });
  const mats = [blockMat(0), blockMat(1), blockMat(2, { transparent: true, depthWrite: false, side: T.DoubleSide })];
  function geometry(a) {
    const n = a.length / 9, p = new Float32Array(n * 3), t = new Uint8Array(n * 4), l = new Float32Array(n * 2), g = new T.BufferGeometry();
    for (let i = 0, k = 0; i < n; i++, k += 9) { p.set([a[k], a[k + 1], a[k + 2]], i * 3); t.set([a[k + 3], a[k + 4], a[k + 5], a[k + 6]], i * 4); l.set([a[k + 7], a[k + 8]], i * 2); }
    g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('aT', new T.BufferAttribute(t, 4)); g.setAttribute('aL', new T.BufferAttribute(l, 2)); return g;
  }

  // ---- The island's meshes ----
  const land = new T.Group(); scene.add(land); let secs = [], made = null;
  function rebuild(s) {
    const e = secs[s], lists = buildSection(G.w, s); e.built = true; G.w.dirty.delete(s);
    lists.forEach((a, i) => {
      if (e.m[i]) { land.remove(e.m[i]); e.m[i].geometry.dispose(); e.m[i] = null; }
      if (!a.length) return;
      const m = new T.Mesh(geometry(a), mats[i]); m.geometry.boundingSphere = new T.Sphere(new T.Vector3(e.x, e.y, e.z), 14.2); m.matrixAutoUpdate = false; m.renderOrder = i === 2 ? 2 : 0; land.add(m); e.m[i] = m;
    });
  }
  const flat = s => dist2(secs[s].x - G.p.x, secs[s].z - G.p.z);
  V3.release = () => {
    for (const e of secs) for (const m of e.m) if (m) { land.remove(m); m.geometry.dispose(); }
    secs = []; made = null;
  };
  function reset() {
    V3.release();
    made = G.w; G.w.dirty.clear();
    for (let s = 0; s < SX * SX * SY; s++) secs.push({ x: s % SX * 16 + 8, z: Math.floor(s / SX) % SX * 16 + 8, y: Math.floor(s / SX / SX) * 16 + 8, built: false, m: [null, null, null] });
  }
  // Changed cubes first, then the nearest missing one, for as long as this frame has time.
  function work(ms) {
    const end = performance.now() + ms, near = [...G.w.dirty].filter(s => secs[s].built).sort((a, b) => flat(a) - flat(b)), reach = V3.view + 14;
    for (const s of near) { rebuild(s); if (performance.now() > end) return; }
    const left = []; for (let s = 0; s < secs.length; s++) if (!secs[s].built && flat(s) < reach) left.push(s);
    left.sort((a, b) => flat(a) - flat(b)); for (const s of left) { rebuild(s); if (performance.now() > end) return; }
  }
  V3.pending = () => { if (made !== G.w) return 1; let n = 0; for (let s = 0; s < secs.length; s++) if (!secs[s].built && flat(s) < Math.min(V3.view, 40)) n++; return n; };

  // The sea goes on past the island's edge: four sheets of water and of sand under them.
  { const far = 500, ring = (y, mat, tile, lit) => { const a = [], q = (x0, z0, x1, z1) => { const u = (x1 - x0) * 16, v = (z1 - z0) * 16; for (const [x, z, p, r] of [[x0, z0, 0, 0], [x1, z1, u, v], [x1, z0, u, 0], [x0, z0, 0, 0], [x0, z1, 0, v], [x1, z1, u, v]]) a.push(x, y, z, p, r, tile, 255, lit, 0); };
      q(-far, -far, WX + far, 0); q(-far, WZ, WX + far, WZ + far); q(-far, 0, 0, WZ); q(WX, 0, WX + far, WZ);
      const n = a.length / 9, g = new T.BufferGeometry(), pick = (i, k) => new T.BufferAttribute(new Float32Array(n * k).map((_, j) => a[Math.floor(j / k) * 9 + i + j % k]), k);
      g.setAttribute('position', pick(0, 3)); g.setAttribute('aT', pick(3, 4)); g.setAttribute('aL', pick(7, 2)); const m = new T.Mesh(g, mat); m.frustumCulled = false; m.renderOrder = mat === mats[2] ? 2 : 0; scene.add(m); };
    ring(SEA + 0.88, mats[2], WATER_TILE, 15); ring(8, mats[0], SAND_TILE, 4); }

  // ---- Everything that moves is boxes, drawn in one go ----
  const MAX = 700, boxMat = new T.ShaderMaterial({ uniforms: U, vertexShader: 'varying vec3 vC; varying float vFar; void main(){ float s=abs(normal.y)>0.5?(normal.y>0.0?1.0:0.55):abs(normal.z)>0.5?0.84:0.7; vC=instanceColor*s; vec4 m=modelViewMatrix*instanceMatrix*vec4(position,1.0); vFar=length(m.xyz); gl_Position=projectionMatrix*m; }',
    fragmentShader: `uniform vec3 uFog; uniform float uNear,uFar; varying vec3 vC; varying float vFar; void main(){ gl_FragColor=vec4(vC,1.0); ${END} }` });
  const boxes = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), boxMat, MAX); boxes.frustumCulled = false; boxes.setColorAt(0, new T.Color()); scene.add(boxes);
  const M = new T.Matrix4(), R = new T.Matrix4(), S = new T.Matrix4(), base = new T.Matrix4(), C = new T.Color(), tint = new T.Color(), COL = {}; let nBox = 0;
  const colour = h => COL[h] || (COL[h] = new T.Color(h));
  const lum = l => 0.05 + 0.95 * Math.pow(clamp(l / 15, 0, 1), 1.7);
  function lightHere(x, y, z, hit) { const l = lightAt(x, y, z), s = lum(l.sky), b = lum(l.lamp); tint.setRGB(Math.max(s * U.uSun.value.r, b), Math.max(s * U.uSun.value.g, b * 0.86), Math.max(s * U.uSun.value.b, b * 0.64)); if (hit) { tint.r = tint.r * 0.4 + 0.7; tint.g *= 0.4; tint.b *= 0.4; } }
  // A box w x h x d whose middle is at (x, y, z) from the body's feet; swing turns it round its top.
  function part(hex, w, h, d, x, y, z, swing = 0) {
    if (nBox >= MAX) return; M.copy(base).multiply(R.makeTranslation(x, y + h / 2, z)); if (swing) M.multiply(R.makeRotationX(swing)); M.multiply(R.makeTranslation(0, -h / 2, 0)).multiply(S.makeScale(w, h, d));
    boxes.setMatrixAt(nBox, M); boxes.setColorAt(nBox++, C.copy(colour(hex)).multiply(tint));
  }
  const stand = (x, y, z, yaw) => base.makeRotationY(yaw).setPosition(x, y, z);
  function drawMob(m) {
    lightHere(m.x, m.y + 0.8, m.z, m.hit > 0); stand(m.x, m.y, m.z, m.yaw); const s = Math.sin(m.walk * 5) * 0.55, up = m.wind > 0;
    if (m.kind === 'possu') { for (const [x, z, k] of [[-0.2, 0.28, s], [0.2, 0.28, -s], [-0.2, -0.28, -s], [0.2, -0.28, s]]) part('#d98a92', 0.18, 0.36, 0.18, x, 0.18, z, k); part('#f0a3aa', 0.62, 0.5, 0.95, 0, 0.58, 0); part('#f0a3aa', 0.46, 0.42, 0.36, 0, 0.72, 0.58); part('#d5777f', 0.24, 0.16, 0.08, 0, 0.64, 0.79); for (const x of [-0.15, 0.15]) part('#26272b', 0.07, 0.07, 0.03, x, 0.82, 0.77); }
    else if (m.kind === 'lammas') { for (const [x, z, k] of [[-0.2, 0.28, s], [0.2, 0.28, -s], [-0.2, -0.28, -s], [0.2, -0.28, s]]) part('#5a5048', 0.16, 0.42, 0.16, x, 0.21, z, k); part('#f1efe8', 0.74, 0.62, 1, 0, 0.72, 0); part('#e4e1d8', 0.42, 0.2, 0.3, 0, 1.12, 0.52); part('#5a5048', 0.34, 0.38, 0.34, 0, 0.9, 0.64); for (const x of [-0.11, 0.11]) part('#ffffff', 0.08, 0.07, 0.03, x, 0.95, 0.82); }
    else if (m.kind === 'morko') { // a shaggy dark lump of night, with eyes that glow
      for (const x of [-0.16, 0.16]) part('#231c33', 0.24, 0.5, 0.26, x, 0.25, 0, x < 0 ? s : -s); part('#342a4d', 0.72, 0.95, 0.5, 0, 0.92, 0); part('#2a2140', 0.86, 0.3, 0.6, 0, 0.62, 0); part('#3d3159', 0.6, 0.46, 0.5, 0, 1.58, 0.04);
      for (const x of [-0.46, 0.46]) part('#2a2140', 0.2, 0.85, 0.22, x, 0.98, 0.05, up ? -2.5 : -0.5 + (x < 0 ? -s : s) * 0.5); for (const x of [-0.18, 0.18]) part('#231c33', 0.12, 0.2, 0.12, x, 1.88, 0);
      tint.setRGB(1.2, 1.2, 1.2); for (const x of [-0.14, 0.14]) part('#ffd84a', 0.13, 0.1, 0.03, x, 1.62, 0.3);
    } else { // a small troll with a big nose
      for (const x of [-0.14, 0.14]) part('#4c4a3c', 0.18, 0.3, 0.2, x, 0.15, 0, x < 0 ? s : -s); part('#6d7a4a', 0.56, 0.5, 0.4, 0, 0.55, 0); part('#8c9a6a', 0.6, 0.46, 0.5, 0, 1.02, 0.03); part('#a8b483', 0.16, 0.2, 0.22, 0, 0.98, 0.36); part('#4a3a2a', 0.66, 0.16, 0.56, 0, 1.3, 0);
      for (const x of [-0.36, 0.36]) part('#8c9a6a', 0.15, 0.5, 0.16, x, 0.6, 0.03, x > 0 && up ? -2.7 : (x < 0 ? -s : s) * 0.6); for (const x of [-0.16, 0.16]) part('#ffffff', 0.1, 0.1, 0.03, x, 1.1, 0.29); for (const x of [-0.15, 0.15]) part('#26272b', 0.05, 0.05, 0.03, x, 1.1, 0.31);
    }
  }
  const CRUMB = {}; function crumb(id) { if (!CRUMB[id]) { const p = tilePixels(TILES[BLOCK[id].tiles[1]]), out = []; for (const i of [70, 119, 200]) if (p[i * 4 + 3]) out.push('#' + [0, 1, 2].map(k => p[i * 4 + k].toString(16).padStart(2, '0')).join('')); CRUMB[id] = out.length ? out : ['#888888']; } return CRUMB[id]; }
  function drawMoving(now, view) {
    nBox = 0; for (const m of view.mobs) if (dist2(m.x - G.p.x, m.z - G.p.z) < V3.view) drawMob(m);
    for (const s of view.shots) { lightHere(s.x, s.y, s.z); stand(s.x, s.y, s.z, now / 90); part('#96989d', 0.22, 0.22, 0.22, 0, -0.11, 0); }
    for (const g of G.graves) { lightHere(g.x, g.y + 0.5, g.z); stand(g.x, g.y, g.z, 0.4); part('#9c5a2c', 0.6, 0.62, 0.42, 0, 0.31, 0); part('#c98245', 0.44, 0.26, 0.1, 0, 0.26, 0.25); part('#7a4522', 0.62, 0.16, 0.46, 0, 0.6, 0); tint.setRGB(1.3, 1.3, 1.3); part('#ffd84a', 0.08, 30, 0.08, 0, 16, 0); }
    G.bits.forEach((b, i) => { lightHere(b.x, b.y, b.z); stand(b.x, b.y, b.z, i); const c = crumb(b.id); part(c[i % c.length], 0.1, 0.1, 0.1, 0, 0, 0); });
    boxes.count = nBox; boxes.instanceMatrix.needsUpdate = true; boxes.instanceColor.needsUpdate = true;
  }

  // ---- Cracks on the block being dug ----
  const crackTex = [0, 1, 2, 3].map(n => { const g = document.createElement('canvas'); g.width = g.height = 16; const c = g.getContext('2d'), r = rng(7); c.fillStyle = 'rgba(0,0,0,.75)'; for (let i = 0; i < 3 + n * 3; i++) { let x = 8, y = 8; const a = r() * 6.28; for (let k = 0; k < 4 + n * 2; k++) { c.fillRect(Math.round(x), Math.round(y), 1, 1); x += Math.cos(a) + r() - 0.5; y += Math.sin(a) + r() - 0.5; } } const t = new T.CanvasTexture(g); t.magFilter = T.NearestFilter; return t; });
  const crack = new T.Mesh(new T.BoxGeometry(1.006, 1.006, 1.006), new T.MeshBasicMaterial({ map: crackTex[0], transparent: true, depthWrite: false, fog: false }));
  const frame = new T.LineSegments(new T.EdgesGeometry(new T.BoxGeometry(1.01, 1.01, 1.01)), new T.LineBasicMaterial({ color: '#111318', fog: false })); crack.renderOrder = 3; scene.add(crack, frame);

  // ---- Sun, moon, stars ----
  const disc = (hex, s) => { const m = new T.Mesh(new T.PlaneGeometry(s, s), new T.MeshBasicMaterial({ color: hex, fog: false, transparent: true, depthWrite: false, toneMapped: false })); m.renderOrder = 1; scene.add(m); return m; };
  const sun = disc('#fff3c0', 34), moon = disc('#dfe7f5', 22), r = rng(3), sp = [];
  for (let i = 0; i < 320; i++) { const a = r() * 6.283, h = r(), k = Math.sqrt(1 - h * h); sp.push(Math.cos(a) * k * 300, h * 300, Math.sin(a) * k * 300); }
  const starG = new T.BufferGeometry(); starG.setAttribute('position', new T.Float32BufferAttribute(sp, 3));
  const stars = new T.Points(starG, new T.PointsMaterial({ color: '#ffffff', size: 2, sizeAttenuation: false, transparent: true, depthWrite: false, fog: false, toneMapped: false })); stars.renderOrder = 1; stars.frustumCulled = false; scene.add(stars);
  const DAYC = colour('#bfe0f5'), DUSK = colour('#f0a878'), NIGHT = colour('#0c1330'), ZDAY = colour('#4f97dc'), ZNIGHT = colour('#050a1e'), DEEP = colour('#1c4f8c'), zen = new T.Color(); let zenAt = '';
  function sky(p) {
    const d = daylight(), k = (d - 0.16) / 0.84, warm = k * (1 - k) * 4 * 0.75, a = (G.time - 0.02) / 0.66 * Math.PI;
    scene.fog.color.copy(NIGHT).lerp(DAYC, k).lerp(DUSK, warm); U.uSun.value.setRGB(d + warm * 0.1, d, d + (1 - k) * 0.09);
    let far = V3.view; if (p.under) { scene.fog.color.copy(DEEP).multiplyScalar(0.25 + 0.75 * d); far = 18; }
    U.uFar.value = far; U.uNear.value = p.under ? 1 : far * 0.55; scene.fog.near = U.uNear.value; scene.fog.far = far; scene.background.copy(scene.fog.color);
    zen.copy(ZNIGHT).lerp(ZDAY, k); const z = '#' + zen.getHexString(); if (gfx && z !== zenAt) { zenAt = z; gfx.set({ zenith: z, clouds: 0.5 * k }); }
    const put = (m, a) => { m.position.set(p.x + Math.cos(a) * 280, p.y + Math.sin(a) * 280, p.z - 60); m.lookAt(p.x, p.y, p.z); m.visible = Math.sin(a) > -0.1 && !p.under; };
    put(sun, a); put(moon, (G.time - 0.66) / 0.36 * Math.PI); moon.visible = moon.visible && G.time > 0.6; stars.position.set(p.x, p.y, p.z); stars.material.opacity = 1 - k; stars.visible = k < 0.95 && !p.under;
  }

  // ---- Slow phones: fewer pixels first, then a shorter view ----
  let slow = 0, frames = 0, last = 0, calm = 0;
  function tune(now) {
    const dt = now - last; last = now; if (dt > 400 || dt <= 0) { frames = slow = 0; return; } if (V3.pending()) return;
    frames++; slow += dt; if (slow < 1500) return;
    const fps = frames * 1000 / slow; frames = slow = 0;
    if (fps > 40) { calm = 0; return; } if (++calm < 2) return; calm = 0;
    if (pr > 1) { pr = Math.max(1, pr - 0.5); rd.setPixelRatio(pr); V3.resize(); } else if (V3.view > 40) V3.view -= 12; else if (pr > 0.75) { pr = 0.75; rd.setPixelRatio(pr); V3.resize(); }
  }
  V3.resize = () => {
    const w = el.clientWidth || innerWidth, h = el.clientHeight || innerHeight; cam.w = w; cam.h = h; cam.fov = h > w ? 80 : 62;
    rd.setSize(w, h, false); camera.fov = cam.fov; camera.aspect = w / h; camera.updateProjectionMatrix();
  };
  V3.draw = (now, ms = 5) => {
    if (made !== G.w) reset();
    work(ms); const view = guestFrame(), p = view.p, d = G.dig; camera.position.set(p.x, p.y + 1.6, p.z); camera.rotation.set(p.pitch, p.yaw, 0);
    sky(p); drawMoving(now, view); drawFriends(T,scene);
    for (const e of secs) { const on = dist2(e.x - p.x, e.z - p.z) < U.uFar.value + 12; for (const m of e.m) if (m) m.visible = on; }
    crack.visible = frame.visible = !!d; if (d) { crack.position.set(d.x + 0.5, d.y + 0.5, d.z + 0.5); frame.position.copy(crack.position); crack.visible = d.t > 0.05; crack.material.map = crackTex[Math.min(3, Math.floor(d.t / d.need * 4)) || 0]; }
    rd.render(scene, camera); tune(now);
    if (rooms.streaming) worldView.frame();
  };
  Object.assign(V3, { reset, gfx, info: () => ({ calls: rd.info.render.calls, tris: rd.info.render.triangles, pr, view: V3.view, tier: gfx && gfx.tier() }) });
  V3.resize(); V3.ready = true;
}).catch(() => { V3.failed = true; });
