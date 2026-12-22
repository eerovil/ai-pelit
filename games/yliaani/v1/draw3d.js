'use strict';
// Yliääni v1: the valley and the jet in 3D on #g. It only reads the game's state. Everything is
// drawn relative to the jet (z = metres behind it), so a long flight never runs out of precision.
window.G3D = { ready: false, failed: false, draw() {}, resize() {}, event() {}, reset() {} };
// Each landscape: horizon, overhead, ground, its other shade, the hills, the road; the hills' height.
const LOOK = [
  { sky: '#a8dcf5', zen: '#3f8fdc', a: '#68ad42', b: '#a9d25c', hill: '#4f9a4a', road: '#cfa873', h: 26 },
  { sky: '#ffb98a', zen: '#7a5cc0', a: '#646b86', b: '#858ca6', hill: '#5c6385', road: '#3c4056', h: 14 },
  { sky: '#cfe4f7', zen: '#5d92cf', a: '#eef5ff', b: '#cbdcf0', hill: '#c3d6ec', road: '#a9cdea', h: 34 },
  { sky: '#ffcf96', zen: '#3f86c4', a: '#d6864e', b: '#eeb074', hill: '#bd5f38', road: '#f1c08a', h: 60 },
];
const DECOR = ['kuusi', 'talo', 'kuusi', 'paasi'];
const BITS = { paali: ['#e9bf4b', '#c7962c'], lato: ['#c23b2e', '#ffffff'], torni: ['#4d9be0', '#8b98a8'], auto: ['#ff5470', '#dff3ff'], lasi: ['#8fe6f5', '#ffffff'], lumiukko: ['#ffffff', '#e8364f'], iglu: ['#e4f1ff', '#cfe2f7'], kaktus: ['#3f9b58', '#ff7fb0'] };
window.THREE_LIB.then(T => {
  const el = document.getElementById('g');
  let rd;
  try { rd = new T.WebGLRenderer({ canvas: el, antialias: true, reversedDepthBuffer: true }); } catch (e) { G3D.failed = true; return; }
  let pr = Math.min(devicePixelRatio || 1, 2);
  rd.setPixelRatio(pr);
  // Nothing is nearer the camera than the jet, 9 m ahead, so the near distance can be a whole metre.
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(75, 1, 1, 900);
  scene.background = new T.Color(LOOK[0].sky); scene.fog = new T.Fog(LOOK[0].sky, 130, 450);
  const hemi = new T.HemisphereLight('#ffffff', '#b7a58a', 2.0), sun = new T.DirectionalLight('#fff0d0', 2.2);
  sun.position.set(-60, 80, 40); scene.add(hemi, sun);
  const gfx = window.AiPelitGrafiikka ? AiPelitGrafiikka.setup(T, rd, scene, { zenith: LOOK[0].zen, clouds: 0.8 }) : null;
  const layer = (m, n) => gfx ? gfx.layer(m, n) : m;
  const M = new T.Matrix4(), Q = new T.Quaternion(), Q0 = new T.Quaternion(), E = new T.Euler(), P = new T.Vector3(), Z = new T.Vector3(), C = new T.Color(), C2 = new T.Color();
  const lit = new T.MeshLambertMaterial({ vertexColors: true }), shapes = makeShapes(T), pools = {};
  for (const [k, n] of Object.entries({ paali: 120, lato: 40, torni: 40, auto: 120, lasi: 60, lumiukko: 120, iglu: 50, kaktus: 120, mylly: 40, masto: 40, kuusi: 150, paasi: 150, siilo: 24, talo: 150, jaa: 24, kansi: 8, muuri: 6, portti: 6, pilari: 40, lapa: 40, tolppa: 60, pala: 320 })) {
    const im = pools[k] = new T.InstancedMesh(shapes[k], lit, n); im.max = n; im.count = 0; im.frustumCulled = false; scene.add(im);
  }
  function put(k, x, y, z, sx = 1, sy = 1, sz = 1, q = Q0) { const im = pools[k]; if (im.count < im.max) im.setMatrixAt(im.count++, M.compose(P.set(x, y, z), q, Z.set(sx, sy, sz))); return im.count - 1; }

  // ---- The ground: rows across the valley, moved along with the jet ----
  const STEP_S = 10, ROWS = 52, COLS = [-330, -190, -110, -66, -42, -30, -22, -14, -7, 0, 7, 14, 22, 30, 42, 66, 110, 190, 330];
  const gn = ROWS * COLS.length, gpos = new Float32Array(gn * 3), gcol = new Float32Array(gn * 3), gidx = [];
  for (let r = 0; r < ROWS - 1; r++) for (let c = 0; c < COLS.length - 1; c++) { const i = r * COLS.length + c, j = i + COLS.length; gidx.push(i, i + 1, j, i + 1, j + 1, j); }
  const ggeo = new T.BufferGeometry(); ggeo.setAttribute('position', new T.BufferAttribute(gpos, 3)); ggeo.setAttribute('color', new T.BufferAttribute(gcol, 3)); ggeo.setIndex(gidx);
  const land = new T.Mesh(ggeo, new T.MeshLambertMaterial({ vertexColors: true, flatShading: true })); land.frustumCulled = false; scene.add(land);
  // The road: a ribbon with dashes, lying on the ground.
  const rc = document.createElement('canvas'); rc.width = 32; rc.height = 64;
  const rg = rc.getContext('2d'); rg.fillStyle = '#fff'; rg.fillRect(0, 0, 32, 64); rg.fillStyle = 'rgba(0,0,0,.22)'; rg.fillRect(0, 0, 3, 64); rg.fillRect(29, 0, 3, 64); rg.fillRect(14, 0, 4, 32);
  const rt = new T.CanvasTexture(rc); rt.wrapT = T.RepeatWrapping; rt.colorSpace = T.SRGBColorSpace; rt.anisotropy = 4;
  const rpos = new Float32Array(ROWS * 6), rnor = new Float32Array(ROWS * 6), ruv = new Float32Array(ROWS * 4), ridx = [];
  for (let r = 0; r < ROWS; r++) { rnor[r * 6 + 1] = rnor[r * 6 + 4] = 1; if (r < ROWS - 1) ridx.push(r * 2, r * 2 + 1, r * 2 + 2, r * 2 + 1, r * 2 + 3, r * 2 + 2); }
  const rgeo = new T.BufferGeometry(); rgeo.setAttribute('position', new T.BufferAttribute(rpos, 3)); rgeo.setAttribute('normal', new T.BufferAttribute(rnor, 3)); rgeo.setAttribute('uv', new T.BufferAttribute(ruv, 2)); rgeo.setIndex(ridx);
  const road = layer(new T.Mesh(rgeo, new T.MeshLambertMaterial({ map: rt })), 1); road.frustumCulled = false; scene.add(road);

  // How far the landscape at s has turned into its own from the one before: [before, own, 0..1].
  function blend(s) {
    const n = Math.floor(Math.max(0, s) / ZONE), f = clamp((s - n * ZONE) / 260, 0, 1);
    return [LOOK[(n ? n - 1 : 0) % LOOK.length], LOOK[n % LOOK.length], n ? f : 1];
  }
  const mix = (b, key) => C.set(b[0][key]).lerp(C2.set(b[1][key]), b[2]);
  const hash = n => { const v = Math.sin(n * 127.1) * 43758.5453; return v - Math.floor(v); };
  function hillAt(s, x, b) {
    const out = Math.max(0, Math.abs(x) - 27); if (!out) return 0;
    const top = b[0].h + (b[1].h - b[0].h) * b[2];
    return top * Math.min(1, out / 60) ** 0.8 * (0.75 + 0.35 * Math.sin(s / 47 + Math.sign(x)) + 0.25 * Math.sin(s / 19 + x)) + out * 0.05;
  }
  let laid = null;
  function lay(first) {
    laid = first;
    for (let r = 0; r < ROWS; r++) {
      const n = first + r, s = n * STEP_S, b = blend(s), cx = centre(s), gy = ground(s);
      COLS.forEach((x, c) => {
        const i = (r * COLS.length + c) * 3, far = Math.abs(x) > 27;
        gpos[i] = cx + x; gpos[i + 1] = gy + hillAt(s, x, b); gpos[i + 2] = -r * STEP_S;
        // Fields in stripes and patches, so the speed shows.
        mix(b, far ? 'hill' : (n >> 1) + c & 1 ? 'a' : 'b').multiplyScalar(0.9 + 0.2 * hash(n * 31 + c));
        gcol[i] = C.r; gcol[i + 1] = C.g; gcol[i + 2] = C.b;
      });
      for (let k = 0; k < 2; k++) { rpos.set([cx + (k ? 4 : -4), gy + 0.03, -r * STEP_S], (r * 2 + k) * 3); ruv.set([k, n / 2], (r * 2 + k) * 2); }
    }
    for (const a of [ggeo.attributes.position, ggeo.attributes.color, rgeo.attributes.position, rgeo.attributes.uv]) a.needsUpdate = true;
  }

  // ---- The jet, its flames, its shadow and the shock wave ----
  const jet = new T.Group(), body = new T.Mesh(shapes.kone, lit); jet.add(body); jet.scale.setScalar(0.72); scene.add(jet);
  const glow = (color, o) => new T.MeshBasicMaterial(Object.assign({ color, transparent: true, depthWrite: false, fog: false, blending: T.AdditiveBlending, side: T.DoubleSide }, o));
  const flameGeo = new T.ConeGeometry(0.3, 1, 8, 1, true); flameGeo.rotateX(Math.PI / 2); flameGeo.translate(0, 0, 0.5);
  const flameMat = glow('#ff9a3c', { opacity: 0.9 }), flames = [-0.34, 0.34].map(x => { const m = new T.Mesh(flameGeo, flameMat); m.position.set(x, 0, 3.1); jet.add(m); return m; });
  const coneGeo = new T.CylinderGeometry(0.4, 3.3, 3.2, 24, 1, true); coneGeo.rotateX(-Math.PI / 2);
  const vapor = new T.Mesh(coneGeo, glow('#dff4ff', { opacity: 0.2 })); vapor.position.z = -0.6; jet.add(vapor);
  const ringGeo = new T.RingGeometry(0.93, 1, 56), reach = new T.Mesh(ringGeo, glow('#ffe9a0', { opacity: 0.35 })); scene.add(reach);
  const blast = [0, 1, 2].map(() => { const m = new T.Mesh(ringGeo, glow('#ffffff', { opacity: 0 })); m.visible = false; m.t = 9; scene.add(m); return m; });
  const dark = layer(new T.Mesh(new T.CircleGeometry(1, 20), new T.MeshBasicMaterial({ color: '#0a1020', transparent: true, opacity: 0.38, depthWrite: false })), 3);
  dark.rotation.x = -Math.PI / 2; scene.add(dark);
  // Streaks of air rushing past.
  const N_LINE = 46, lines = new T.InstancedMesh(new T.BoxGeometry(0.05, 0.05, 1), glow('#ffffff', { opacity: 0.3 }), N_LINE), air = Array.from({ length: N_LINE }, (_, i) => ({ a: hash(i) * TAU, r: 5 + 13 * hash(i + 99), z: -hash(i + 7) * 160 }));
  lines.frustumCulled = false; scene.add(lines);

  // ---- Pieces of what broke ----
  const PAINT = ['#ff5470', '#ffd23f', '#4d9be0', '#ffffff', '#3fc6a0'].map(c => new T.Color(c));
  const bits = []; let bitN = 0;
  function burst(g, o) {
    const n = Math.min(14, 5 + Math.round(o.r * 2.5)), cols = BITS[o.k], x = centre(o.s) + o.x, y = ground(o.s), away = Math.sign(o.x - g.x) || 1;
    for (let i = 0; i < n; i++) bits[bitN++ % pools.pala.max] = {
      s: o.s + (Math.random() - 0.5) * o.r * 2, x: x + (Math.random() - 0.5) * o.r * 2, y: y + Math.random() * o.h, size: 0.35 + Math.random() * 0.3 * Math.sqrt(o.r) + o.r * 0.1,
      vs: g.v * (0.55 + Math.random() * 0.5), vx: away * Math.random() * 26 + (Math.random() - 0.5) * 14, vy: 8 + Math.random() * 24, spin: 6 + Math.random() * 14, t: 1.1, c: new T.Color(cols[i % cols.length]),
    };
  }

  let shake = 0, camX = 0, camY = 9, roll = 0, fov = 75;
  G3D.reset = g => { bits.length = 0; bitN = 0; shake = 0; camX = g.x; camY = g.y; laid = null; for (const b of blast) b.t = 9; };
  G3D.event = (g, e) => {
    if (e.t === 'smash') burst(g, e.o);
    if (e.t === 'boom') { shake = 1; blast.forEach((b, i) => { b.t = -i * 0.09; }); }
    if (e.t === 'crash') shake = 1.3;
    if (e.t === 'near') shake = Math.max(shake, 0.35);
  };
  // A slow phone: the graphics library steps itself down first, then the game draws fewer pixels.
  let tT = 0, tN = 0, warm = false;
  function tune(dt) {
    if (pr <= 1 || (gfx && gfx.tier() < 3)) { tT = tN = 0; warm = false; return; }
    tT += dt; tN++;
    if (tT < 2) return;
    const fps = tN / tT; tT = tN = 0;
    if (!warm) { warm = true; return; }
    if (fps < 48) { pr = pr > 1.5 ? 1.5 : pr > 1.2 ? 1.2 : 1; warm = false; rd.setPixelRatio(pr); G3D.resize(); }
  }
  G3D.resize = () => { const w = el.clientWidth || innerWidth, h = el.clientHeight || innerHeight; rd.setSize(w, h, false); cam.aspect = w / h; };

  let zone = -1;
  const turnAt = s => -Math.atan((centre(s + 4) - centre(s)) / 4);      // which way the valley points
  G3D.draw = (g, dt, clock) => {
    tune(dt);
    const b = blend(g.s), fast = clamp((g.v - 80) / 110, 0, 1), first = Math.floor((g.s - 30) / STEP_S);
    scene.fog.color.copy(mix(b, 'sky')); scene.background.copy(scene.fog.color);
    const zn = zoneAt(g.s); if (zn !== zone) { zone = zn; if (gfx) gfx.set({ zenith: LOOK[zn].zen }); }
    road.material.color.copy(mix(blend(g.s + 60), 'road'));
    if (first !== laid) lay(first);
    land.position.z = road.position.z = g.s - first * STEP_S;

    for (const k in pools) pools[k].count = 0;
    for (const o of g.objs) {
      if (o.s < g.s - 14 || o.gone) continue;
      const x = centre(o.s) + o.x, y = ground(o.s), z = g.s - o.s;
      if (o.soft) { const i = put(o.k, x, y, z, 1, 1, 1, Q.setFromEuler(E.set(0, turnAt(o.s), 0))); if (o.k === 'auto') pools.auto.setColorAt(i, PAINT[Math.floor(hash(o.s) * PAINT.length)]); continue; }
      put(o.k, x, y + o.y0 - (o.y0 ? 0 : 1), z, o.w * 2, o.y1 - o.y0 + (o.y0 ? 0 : 1), o.d * 2);
      if (o.k === 'mylly') put('lapa', x, y + o.y1, z + 1.6, 1, 1, 1, Q.setFromEuler(E.set(0, 0, clock * 1.6 + o.x)));
    }
    // Woods, blocks or rocks on the hills, and posts along the road.
    for (let n = Math.floor((g.s - 10) / 9); n < (g.s + 440) / 9; n++) for (const sd of [-1, 1]) {
      const s = n * 9, h = hash(n * 2.3 + sd), x = sd * (36 + h * 46), z = zoneAt(s), kind = DECOR[z], hgt = kind === 'talo' ? 22 + hash(n + sd) * 46 : 9 + hash(n + sd) * 10, wide = kind === 'talo' ? 13 : kind === 'paasi' ? 7 : 3;
      if (n < 0 || h > 0.86) continue;
      put(kind, centre(s) + x, ground(s) + hillAt(s, x, blend(s)) - 2, g.s - s, wide, hgt, wide);
    }
    for (let n = Math.ceil((g.s - 10) / 20); n < (g.s + 400) / 20 && n >= 0; n++) for (const sd of [-1, 1]) put('tolppa', centre(n * 20) + sd * 4.6, ground(n * 20), g.s - n * 20);
    for (const p of bits) if (p && (p.t -= dt) > 0) {
      p.vy -= 38 * dt; p.vs *= 1 - 0.7 * dt; p.s += p.vs * dt; p.x += p.vx * dt; p.y += p.vy * dt;
      const e = p.size * Math.min(1, p.t * 3), i = put('pala', p.x, Math.max(ground(p.s) + 0.2, p.y), g.s - p.s, e, e, e, Q.setFromEuler(E.set(p.t * p.spin, p.t * p.spin * 0.7, 0)));
      pools.pala.setColorAt(i, p.c);
    }
    for (const k of ['pala', 'auto']) if (pools[k].instanceColor) pools[k].instanceColor.needsUpdate = true;
    for (const k in pools) pools[k].instanceMatrix.needsUpdate = true;

    const cx = centre(g.s), gy = ground(g.s), yaw = turnAt(g.s), lean = clamp(bend(g.s + 15) * 130, -0.7, 0.7);
    roll += (clamp(-g.vx / 42 - lean, -1.25, 1.25) - roll) * Math.min(1, dt * 10);
    jet.position.set(cx + g.x, gy + g.y, 0);
    jet.rotation.set(clamp(g.vy / 90, -0.4, 0.4), yaw - g.vx / 260, roll + (g.safe > 0.6 ? Math.sin(clock * 40) * 0.4 : 0), 'YXZ');
    // Blinking while a crash is still shaking it.
    body.visible = !(g.safe > 0 && Math.floor(clock * 14) % 2);
    const fl = (1 + fast * 2.6) * (0.85 + 0.3 * Math.sin(clock * 71) * Math.sin(clock * 47));
    for (const f of flames) f.scale.set(1 + fast * 0.5, 1 + fast * 0.5, fl);
    flameMat.color.set(g.sonic ? '#7fd4ff' : '#ff9a3c').multiplyScalar(1.6);
    vapor.visible = reach.visible = g.sonic;
    vapor.material.opacity = 0.07 + 0.04 * Math.sin(clock * 53); vapor.scale.setScalar(0.92 + 0.08 * Math.sin(clock * 37));
    reach.position.set(centre(g.s + LEAD) + g.x, ground(g.s + LEAD) + g.y, -LEAD); reach.scale.setScalar(boomR(g.v) * (0.96 + 0.04 * Math.sin(clock * 30)));
    for (const r of blast) { r.t += dt; r.visible = r.t > 0 && r.t < 0.6; const f = clamp(r.t / 0.6, 0, 1); r.scale.setScalar(2 + 46 * f); r.material.opacity = 0.85 * (1 - f); r.position.set(centre(g.s + 6 + 60 * f) + g.x, gy + g.y, -6 - 60 * f); }
    const lift = 1 + g.y / 16; dark.position.set(cx + g.x, gy + 0.08, 0); dark.scale.set(1.0 * lift, 1.3 * lift, 1); dark.material.opacity = 0.34 / lift;
    lines.material.opacity = 0.05 + 0.35 * fast;
    Q.setFromEuler(E.set(0, yaw, 0));
    air.forEach((l, i) => { l.z += g.v * 1.2 * dt; if (l.z > 12) l.z -= 170; lines.setMatrixAt(i, M.compose(P.set(centre(g.s - l.z) + g.x * 0.9 + Math.cos(l.a) * l.r, Math.max(gy + 0.6, gy + g.y + Math.sin(l.a) * l.r), l.z), Q, Z.set(1, 1, 3 + 12 * fast))); });
    lines.instanceMatrix.needsUpdate = true;

    // The camera hangs behind, a little late, and opens up with the speed.
    camX += (g.x - camX) * Math.min(1, dt * 12); camY += (g.y - camY) * Math.min(1, dt * 7);
    shake = Math.max(0, shake - dt * 2.4);
    const back = 9.5 + 1.5 * fast, wob = shake * 0.7 + (g.sonic ? 0.05 : 0), px = centre(g.s - back) + camX, base = ground(g.s - back);
    let py = camY + 3;
    for (const o of g.objs) if (HANGS[o.k] && Math.abs(o.s - g.s) < 18 && g.y < o.y0) py = Math.min(py, o.y0 - 1.2);   // under a bridge or a gate with the jet
    cam.position.set(px + (Math.random() - 0.5) * wob, base + py + (Math.random() - 0.5) * wob, back);
    cam.up.set(Math.sin(-roll * 0.2), Math.cos(roll * 0.2), 0);
    cam.lookAt(centre(g.s + 45) + camX, ground(g.s + 45) + camY * 0.92 + 1.6, -45);
    fov += ((cam.aspect < 1 ? 72 : 52) + 26 * fast - fov) * Math.min(1, dt * 4);
    cam.fov = fov; cam.updateProjectionMatrix();
    rd.render(scene, cam);
  };
  G3D.resize(); G3D.gfx = gfx; G3D.rd = rd; G3D.ready = true;
}).catch(e => { G3D.failed = true; console.error(e); });
