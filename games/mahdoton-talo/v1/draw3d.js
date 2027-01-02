'use strict';
// Mahdoton talo v1: the picture. A room is drawn, then each port of it that is in sight: its opening is
// marked in the stencil buffer, wiped clean, and the room behind is drawn there from where the eye
// would stand in that room, and so on a few rooms deep. Only reads the rules' state.
window.G3D = { failed: false, ready: false, rooms: 0, draw() {}, resize() {} };
const DEEPEST = 5, MOST = 26;   // rooms behind rooms, and rooms in one picture
const PAINT_V = `
attribute vec2 aAt; attribute vec4 aEdge, aDoor; attribute vec3 aCol, aTrim;
varying vec2 vAt; varying vec4 vEdge, vDoor; varying vec3 vCol, vTrim, vPos;
void main() { vAt = aAt; vEdge = aEdge; vDoor = aDoor; vCol = aCol; vTrim = aTrim; vec4 p = modelMatrix * vec4(position, 1.0); vPos = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }`;
// Flat paint with an ink line along every edge and round every door, a coloured band round the door,
// a little shade in the corners, and white taking over down in a pit.
const PAINT_F = `
uniform vec4 uClip;
varying vec2 vAt; varying vec4 vEdge, vDoor; varying vec3 vCol, vTrim, vPos;
void main() {
#ifdef CUT
  if (dot(vec4(vPos, 1.0), uClip) < 0.0) discard;
#endif
  float px = max(length(fwidth(vAt)) * 0.7, 1e-5);
  vec2 a = vAt - vEdge.xy, b = vEdge.zw - vAt;
  float edge = min(min(a.x, a.y), min(b.x, b.y));
  vec2 q = max(vDoor.xy - vAt, vAt - vDoor.zw);
  float door = max(q.x, q.y), band = min(0.12, (vDoor.z - vDoor.x) * 0.09);
  vec3 c = vCol * (1.0 - 0.13 * exp(-max(edge, 0.0) * 3.0));
  c = mix(c, vTrim, step(door, band) * step(0.0, vDoor.z - vDoor.x));
  float line = min(edge, min(abs(door), abs(door - band)));
  float wide = max(min(0.012, band * 0.2), px * 0.9);
  float ink = (1.0 - smoothstep(wide, wide + px, line)) * min(1.0, 0.06 / px);
  if (vEdge.x > -50.0) c = mix(c, vec3(0.086, 0.094, 0.114), ink);
  gl_FragColor = vec4(mix(c, vec3(0.985), smoothstep(-0.3, -9.0, vPos.y)), 1.0);
}`;
const SIGN_V = 'varying vec2 vUv; varying vec3 vPos; void main() { vUv = uv; vec4 p = modelMatrix * vec4(position, 1.0); vPos = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }';
const SIGN_F = 'uniform sampler2D map; uniform vec4 uClip; varying vec2 vUv; varying vec3 vPos; void main() { if (dot(vec4(vPos, 1.0), uClip) < 0.0) discard; gl_FragColor = texture2D(map, vUv); }';
// An opening comes as corners already in the picture's own coordinates: two fans of up to 6.
const HOLE_V = far => `uniform vec4 uP[12]; void main() { gl_Position = uP[int(position.x)]; ${far ? 'gl_Position.z = gl_Position.w;' : ''} }`;

window.THREE_LIB.then(T => {
  const el = document.getElementById('c');
  let rd;
  // No grafiikka-3 here: its picture steps and sky would run once per room, and nothing lies on another surface.
  try { rd = new T.WebGLRenderer({ canvas: el, antialias: true, stencil: true }); } catch (e) { G3D.failed = true; return; }
  let pr = Math.min(devicePixelRatio || 1, 2);
  rd.setPixelRatio(pr); rd.autoClear = false; rd.setClearColor('#fbfbfa'); rd.outputColorSpace = T.LinearSRGBColorSpace;
  T.ColorManagement.enabled = false;
  const uClip = { value: new T.Vector4(0, 0, 0, 1) }, uP = { value: Array.from({ length: 12 }, () => new T.Vector4()) };
  const inside = { stencilWrite: true, stencilFunc: T.EqualStencilFunc, side: T.DoubleSide };
  // The room one stands in has nothing to cut away, and a phone draws much faster without the cut.
  const [paint, paintCut] = [{}, { CUT: 1 }].map(defines => new T.ShaderMaterial(Object.assign({ vertexShader: PAINT_V, fragmentShader: PAINT_F, uniforms: { uClip }, defines }, inside)));
  const mats = [paint, paintCut], F = 'void main() { gl_FragColor = vec4(0.985, 0.985, 0.98, 1.0); }';
  const hole = (far, o) => new T.ShaderMaterial(Object.assign({ vertexShader: HOLE_V(far), fragmentShader: F, uniforms: { uP } }, inside, o));
  const mark = hole(false, { colorWrite: false, depthWrite: false, stencilZPass: T.IncrementStencilOp });
  const wipe = hole(true, { depthFunc: T.AlwaysDepth });
  const unmark = hole(false, { colorWrite: false, depthFunc: T.AlwaysDepth, stencilZPass: T.DecrementStencilOp });
  const fan = new T.BufferGeometry(), idx = [];
  fan.setAttribute('position', new T.Float32BufferAttribute(Array.from({ length: 12 }, (_, i) => [i, 0, 0]).flat(), 3));
  for (const s of [0, 6]) for (let i = 1; i < 5; i++) idx.push(s, s + i, s + i + 1);
  fan.setIndex(idx);
  const holeMesh = new T.Mesh(fan, mark), holes = new T.Scene(); holeMesh.frustumCulled = false; holes.add(holeMesh);

  // ---- Shapes ----
  const C = new T.Color(), NONE = [1, 1, -1, -1];
  function sheet() { return { pos: [], at: [], edge: [], door: [], col: [], trim: [] }; }
  // A flat four-cornered piece. uv: each corner in metres on the whole face, edge: that face, door: an opening in it.
  function quad(s, p, uv, edge, door, col, trim, shade) {
    for (const i of [0, 1, 2, 0, 2, 3]) {
      s.pos.push(...p[i]); s.at.push(...uv[i]); s.edge.push(...edge); s.door.push(...door);
      C.set(col); s.col.push(C.r * shade, C.g * shade, C.b * shade); C.set(trim); s.trim.push(C.r, C.g, C.b);
    }
  }
  function mesh(s) {
    const g = new T.BufferGeometry();
    for (const [k, a, n] of [['position', s.pos, 3], ['aAt', s.at, 2], ['aEdge', s.edge, 4], ['aDoor', s.door, 4], ['aCol', s.col, 3], ['aTrim', s.trim, 3]]) g.setAttribute(k, new T.Float32BufferAttribute(a, n));
    const m = new T.Mesh(g, paint); m.frustumCulled = false; return m;
  }
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  function plainQuad(s, p, col, shade) {
    const L = Math.max(dist(p[0], p[1]), dist(p[2], p[3])), H = Math.max(dist(p[1], p[2]), dist(p[3], p[0]));
    quad(s, p, [[0, 0], [L, 0], [L, H], [0, H]], [0, 0, L, H], NONE, col, col, shade);
  }
  function wallSheet(s, w, sky) {
    const L = Math.hypot(w.x1 - w.x0, w.z1 - w.z0), ux = (w.x1 - w.x0) / L, uz = (w.z1 - w.z0) / L;
    const edge = sky ? [-99, -99, 99, 99] : [0, w.y0, L, w.y1], shade = Math.abs(ux) > 0.5 ? 0.97 : 0.91;
    const piece = (a, b, y0, y1, door, trim) => { if (b - a > 1e-6 && y1 - y0 > 1e-6) { const uv = [[a, y0], [b, y0], [b, y1], [a, y1]]; quad(s, uv.map(([t, y]) => [w.x0 + ux * t, y, w.z0 + uz * t]), uv, edge, door, w.c, trim, sky ? 1 : shade); } };
    const ds = w.doors.slice().sort((a, b) => a.at - b.at);
    if (!ds.length) return piece(0, L, w.y0, w.y1, NONE, w.c);
    ds.forEach((q, i) => {
      const a = i ? (ds[i - 1].at + q.at) / 2 : 0, b = i < ds.length - 1 ? (q.at + ds[i + 1].at) / 2 : L, l = q.at - q.w / 2, r = q.at + q.w / 2, D = [l, q.y, r, q.y + q.h], t = q.c || COL.ink;
      piece(a, l, w.y0, w.y1, D, t); piece(r, b, w.y0, w.y1, D, t); piece(l, r, w.y0, q.y, D, t); piece(l, r, q.y + q.h, w.y1, D, t);
    });
  }
  function boxSheet(s, b, x = 0, y = 0, z = 0) {
    const X0 = b.x0 - x, X1 = b.x1 - x, Y0 = b.y0 - y, Y1 = b.y1 - y, Z0 = b.z0 - z, Z1 = b.z1 - z;
    plainQuad(s, [[X0, Y1, Z1], [X1, Y1, Z1], [X1, Y1, Z0], [X0, Y1, Z0]], b.c, 1);
    plainQuad(s, [[X0, Y0, Z1], [X1, Y0, Z1], [X1, Y0, Z0], [X0, Y0, Z0]], b.c, 0.84);
    for (const Z of [Z0, Z1]) plainQuad(s, [[X0, Y0, Z], [X1, Y0, Z], [X1, Y1, Z], [X0, Y1, Z]], b.c, 0.95);
    for (const X of [X0, X1]) plainQuad(s, [[X, Y0, Z0], [X, Y0, Z1], [X, Y1, Z1], [X, Y1, Z0]], b.c, 0.88);
  }
  function signMesh(q) {
    const cv = document.createElement('canvas'), x = cv.getContext('2d'), wide = Math.round(q.w * 232), font = px => `700 ${px}px system-ui,sans-serif`;
    const lines = []; let line = '', size = q.t.length < 9 ? 110 : 54; x.font = font(size);
    for (const word of q.t.split(' ')) { if (line && x.measureText(line + ' ' + word).width > wide - 60) { lines.push(line); line = word; } else line = line ? line + ' ' + word : word; }
    lines.push(line);
    cv.width = wide; cv.height = Math.round(lines.length * size * 1.25 + 50);
    x.fillStyle = COL.ink; x.fillRect(0, 0, wide, cv.height); x.fillStyle = '#fff'; x.font = font(size); x.textAlign = 'center'; x.textBaseline = 'middle';
    lines.forEach((t, i) => x.fillText(t, wide / 2, cv.height / 2 + (i - (lines.length - 1) / 2) * size * 1.25));
    const map = new T.CanvasTexture(cv); map.anisotropy = 4;
    const mat = new T.ShaderMaterial(Object.assign({ vertexShader: SIGN_V, fragmentShader: SIGN_F, uniforms: { uClip, map: { value: map } } }, inside, { side: T.FrontSide }));
    mats.push(mat);
    const m = new T.Mesh(new T.PlaneGeometry(q.w, q.w * cv.height / wide), mat); m.position.set(q.x, q.y, q.z); m.rotation.y = q.a; return m;
  }
  // Each room is built the first time it is seen.
  const built = {};
  function buildRoom(R) {
    const scene = new T.Scene(), s = sheet(), X = R.w / 2;
    for (const w of R.walls) if (!w.hidden) wallSheet(s, w, R.sky && w.c === R.c);
    for (const b of R.boxes) boxSheet(s, b);
    for (const q of R.quads || []) plainQuad(s, q.p, q.c, 0.96);
    const flat = (y, c, k) => plainQuad(s, [[-X, y, 0], [X, y, 0], [X, y, -R.d], [-X, y, -R.d]], c, k);
    if (R.floor !== false) { if (!R.pit) flat(0, R.floorC, 1); if (!R.sky) flat(R.h, R.id === 'kellari' ? '#ffffff' : R.c, 0.94); }
    const still = mesh(s);
    scene.add(still, ...R.signs.map(signMesh));
    const items = R.items.map(it => {
      const q = sheet(), x = (it.x0 + it.x1) / 2, z = (it.z0 + it.z1) / 2; boxSheet(q, it, x, 0, z);
      const m = mesh(q); m.position.set(x, 0, z); scene.add(m); return { it, m };
    });
    return built[R.id] = { scene, items, painted: [still, ...items.map(i => i.m)] };
  }
  function pose(g, { it, m }, t) {
    m.visible = it.kind === 'show' ? it.show(g) : it.kind === 'sink' ? it.s < 1 : it.kind === 'gone' ? it.s < 1 : it.s < 2;
    m.position.y = it.kind === 'sink' ? -it.s * (it.y1 - it.y0) : it.kind === 'fall' ? (it.s < 1 ? -0.05 * it.s : -9 * (it.s - 1) ** 2 * 1.6) : it.spin ? Math.sin(t * 2) * 0.05 : 0;
    if (it.spin) m.rotation.y = t;
  }

  // ---- A picture ----
  const cam = new T.PerspectiveCamera(70, 1, 0.1, 100), eye = new T.Vector3();
  cam.rotation.order = 'YXZ';
  let left = 0;
  function aim(v) {
    cam.position.set(v.x, v.y, v.z); cam.rotation.set(v.pitch, v.yaw, 0);
    cam.near = 0.1 * Math.min(1, v.size); cam.far = 90; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  }
  // Where the line between two corners crosses depth w.
  const cut = (a, b, w) => { const t = (w - a.w) / (b.w - a.w); return new T.Vector4(0, 0, 0, w).set(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, 0, w); };
  function keep(poly, w, sign) {
    const out = [];
    poly.forEach((a, i) => { const b = poly[(i + 1) % poly.length], ia = (a.w - w) * sign >= 0, ib = (b.w - w) * sign >= 0; if (ia) out.push(a); if (ia !== ib) out.push(cut(a, b, w)); });
    return out;
  }
  // The opening in the picture as corners, cut at the eye. Its part nearer than the near distance is drawn
  // right at it, so the opening stays whole while one walks through. Null when it is out of sight.
  function opening(p, v, frame) {
    const e = cam.projectionMatrix.elements, c = Math.cos(p.a), s = Math.sin(p.a), m = 0.01 * v.size, n = cam.near, f = cam.far;
    const poly = [[-1, 0], [1, 0], [1, 1], [-1, 1]].map(([i, j]) => {
      const t = i * (p.w / 2 + m); eye.set(p.x + c * t - s * m, p.y + (j ? p.h + m : -m), p.z - s * t - c * m).applyMatrix4(cam.matrixWorldInverse);
      return new T.Vector4(eye.x * e[0], eye.y * e[5], 0, -eye.z);
    });
    const all = keep(poly, 1e-4 * v.size, 1);
    if (all.length < 3) return null;
    const r = [1, 1, -1, -1];
    for (const q of all) { const x = clamp(q.x / q.w, -1, 1), y = clamp(q.y / q.w, -1, 1); r[0] = Math.min(r[0], x); r[1] = Math.min(r[1], y); r[2] = Math.max(r[2], x); r[3] = Math.max(r[3], y); }
    const seen = [Math.max(r[0], frame[0]), Math.max(r[1], frame[1]), Math.min(r[2], frame[2]), Math.min(r[3], frame[3])];
    if (seen[2] - seen[0] < 0.002 || seen[3] - seen[1] < 0.002) return null;
    const fans = [keep(all, n, 1), keep(all, n, -1)].map((q, near) => { for (const a of q) a.z = near ? -a.w : (a.w * (f + n) - 2 * f * n) / (f - n); return q.map(a => a.clone()); });
    return { seen, points: fans.flatMap(q => Array.from({ length: 6 }, (_, i) => q.length < 3 ? new T.Vector4(2, 2, 2, 1) : q[Math.min(i, q.length - 1)])) };
  }
  function cover(mat, points, level) { uP.value = points; mark.uniforms.uP = wipe.uniforms.uP = unmark.uniforms.uP = uP; mat.stencilRef = level; holeMesh.material = mat; rd.render(holes, cam); }
  function drawRoom(g, id, v, level, frame, clip, t) {
    left--;
    const R = ROOMS[id], b = built[id] || buildRoom(R);
    aim(v); uClip.value.set(...clip);
    for (const i of b.items) pose(g, i, t);
    for (const m of mats) m.stencilRef = level;
    for (const m of b.painted) m.material = level ? paintCut : paint;
    rd.render(b.scene, cam);
    for (const p of Object.values(R.ports)) {
      // Seen from behind, or on the very plane one looks in through: the walk round the pillar has two there.
      if (past(p, v.x, v.z) > 0 || Math.max(...[-1, 1].map(i => clip[0] * (p.x + i * Math.cos(p.a) * p.w / 2) + clip[2] * (p.z - i * Math.sin(p.a) * p.w / 2) + clip[3])) < 0.01) continue;
      aim(v);
      const o = opening(p, v, frame);
      if (!o) continue;
      cover(mark, o.points, level); cover(wipe, o.points, level + 1);
      if (level < DEEPEST && left > 0) {
        const q = target(g, p), w = through(p, q, v), sx = Math.sin(q.a), cz = Math.cos(q.a);
        w.pitch = v.pitch;
        // Only what is past the plane of the other opening: the wall round it would stand in the way.
        drawRoom(g, q.room, w, level + 1, o.seen, [sx, 0, cz, -(sx * q.x + cz * q.z) - 0.005 * Math.min(1, w.size)], t);
        aim(v);
      }
      cover(unmark, o.points, level + 1);
    }
  }
  // A slow phone gets fewer pixels: judged on two seconds of frames, a big step at once.
  let frames = 0, since = 0;
  function tune(now) {
    if (!frames++) { since = now; return; }
    if (now - since < 2) return;
    const fps = (frames - 1) / (now - since); frames = 0;
    if (fps > 5 && fps < 45 && pr > 1) { pr = fps < 28 ? 1 : Math.max(1, pr * 0.75); rd.setPixelRatio(pr); G3D.resize(); }
  }
  G3D.resize = () => {
    const r = el.getBoundingClientRect(), a = (r.width || innerWidth) / (r.height || innerHeight);
    rd.setSize(r.width || innerWidth, r.height || innerHeight, false);
    cam.aspect = a; cam.fov = a > 1 ? 62 : 84; cam.updateProjectionMatrix();
    view.hy = Math.tan(cam.fov * Math.PI / 360); view.hx = view.hy * a; frames = 0;
  };
  G3D.draw = (g, v, t) => {
    if (rd.getContext().isContextLost()) return;
    rd.clear(true, true, true); left = MOST;
    drawRoom(g, g.room, v, 0, [-1, -1, 1, 1], [0, 0, 0, 1], t);
    G3D.rooms = MOST - left;
    tune(t);
  };
  G3D.pixels = n => { if (n) { pr = n; tune = () => {}; rd.setPixelRatio(n); G3D.resize(); } return pr; };   // a number holds it there, for measuring
  G3D.resize(); G3D.ready = true;
});
