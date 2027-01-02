'use strict';
// Tähtipaja v13: the picture of the ground one stands on, drawn over the sky, which is the world itself seen from there.
// In metres: x east, y up, z south. Everything is painted from what the planet is now: sea, ice, lava, green, cities.
const SOIL_V = 'uniform float uSea; varying vec3 vP, vN; varying float vH; void main() { vH = position.y; vN = normal; vP = vec3(position.x, max(position.y, uSea), position.z); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0); }';
const SOIL_F = LIGHT + `uniform sampler2D uG; uniform vec3 uA, uB, uSky, uHaze, uFire; uniform float uSea, uT, uWet, uGreen, uAir, uTime, uFog, uIce, uHot; varying vec3 vP, vN; varying float vH; void main() {
  vec2 p = vP.xz; float far = length(vP - cameraPosition), g = texture2D(uG, p * 0.02).g, f = texture2D(uG, p * 0.17).b, w = texture2D(uG, p * 0.0023).g, sea = smoothstep(0.02, -0.05, vH - uSea) * step(0.01, uWet);
  float close = smoothstep(16.0, 2.0, far); f = mix(f, texture2D(uG, p * 0.73).b * 0.6 + f * 0.4, close); g = mix(g, 0.5 + (g - 0.5) * 0.5 + (texture2D(uG, p * 0.19).g - 0.5) * 0.7, close);   // finer grains by the feet
  vec3 n = normalize(vN + vec3(f - 0.5, 0.0, g - 0.5) * 0.5 / (1.0 + far * 0.01)), V = normalize(cameraPosition - vP);
  vec3 col = mix(uA, uB, clamp(0.15 + w * 0.7 + (f - 0.5) * 0.5 + (g - 0.5) * 0.6, 0.0, 1.0)) * 0.8;
  col = mix(col, vec3(0.4, 0.22, 0.13), uIce * clamp(smoothstep(0.03, 0.0, abs(texture2D(uG, p * 0.006).g - 0.5)) * 0.7 + smoothstep(0.025, 0.0, abs(w - 0.5)) * 0.8, 0.0, 0.85));   // dirty cracks in the ice
  float flat_ = smoothstep(0.72, 0.93, vN.y), shore = smoothstep(0.3, 1.6, vH - uSea);
  col = mix(col, mix(vec3(0.05, 0.17, 0.03), vec3(0.24, 0.33, 0.08), clamp(f * 0.6 + w * 0.5, 0.0, 1.0)), uGreen * flat_ * shore * (0.75 + 0.25 * g));
  float snow = smoothstep(2.0, -9.0, uT + 6.0 * (g - 0.5) - max(vH, 0.0) * 0.12) * uWet; col = mix(col, vec3(0.82, 0.88, 0.95), snow * smoothstep(0.55, 0.8, vN.y));
  vec3 sum = lit(n, uSky) * col;
  if (sea > 0.0) {
    float ice = smoothstep(-8.0, -18.0, uT); vec2 q = vec2(texture2D(uG, p * 0.03 + uTime * 0.012).g, texture2D(uG, p * 0.041 - uTime * 0.01).b) - 0.5; q /= 1.0 + cameraPosition.y / 150.0;   // from high up the waves are too small to see
    vec3 m = normalize(vec3(q.x * 0.35, 1.0, q.y * 0.35)), water = mix(uSky, vec3(0.01, 0.06, 0.1) * lit(vec3(0.0, 1.0, 0.0), uSky), clamp(0.25 + V.y * 2.0, 0.0, 0.9));
    for (int i = 0; i < 3; i++) water += uLc[i] * pow(max(dot(reflect(-uSd[i], m), V), 0.0), 90.0) * 1.3 * smoothstep(-0.03, 0.05, uSd[i].y);
    sum = mix(sum, mix(water, vec3(0.6, 0.74, 0.84) * (0.75 + 0.4 * g) * lit(n, uSky), ice), sea);
  }
  float hot = smoothstep(450.0, 1000.0, uT); sum = mix(sum, sum * 0.25, hot) + vec3(1.6, 0.42, 0.05) * hot * smoothstep(0.56, 0.36, mix(g, w, 0.35)) * (0.6 + f);
  if (uHot > 0.0) { vec2 o = p - uFire.xz; float e = length(o); sum += vec3(1.7, 0.45, 0.05) * uHot * (smoothstep(125.0, 60.0, e) + smoothstep(0.6, 0.68, texture2D(uG, vec2(atan(o.x, o.y) * 0.9, e * 0.0004)).g) * smoothstep(900.0, 200.0, e)) * (0.6 + f); }
  gl_FragColor = vec4(mix(sum, uHaze, (1.0 - exp(-far / uFog)) * uAir), 1.0);` + END;
const THING_V = 'varying vec3 vP, vN, vL; varying vec2 vS; void main() { vec4 p = instanceMatrix * vec4(position, 1.0); vP = p.xyz; vN = mat3(instanceMatrix) * normal; vL = position; vS = vec2(instanceMatrix[3].x, instanceMatrix[1].y); gl_Position = projectionMatrix * viewMatrix * p; }';
// uKind 0 stone, 1 tree, 2 house with lit windows
const THING_F = LIGHT + `uniform vec3 uA, uB, uSky, uHaze; uniform float uKind, uT, uWet, uAir, uDay, uFog; varying vec3 vP, vN, vL; varying vec2 vS; void main() {
  vec3 n = normalize(vN), col = uKind < 0.5 ? mix(uA, uB, 0.35) * 0.8 : uKind < 1.5 ? mix(vec3(0.03, 0.1, 0.03), vec3(0.1, 0.22, 0.05), fract(vS.x * 3.7)) * (0.55 + 0.6 * vL.y) : vec3(0.3, 0.32, 0.36) * (0.7 + 0.5 * fract(vS.x * 1.3)), glow = vec3(0.0);
  col = mix(col, vec3(0.85, 0.9, 0.95), smoothstep(0.0, -12.0, uT) * uWet * smoothstep(0.2, 0.7, n.y));
  if (uKind > 1.5 && n.y < 0.5) { vec2 c = vec2((vL.x + vL.z + 1.0) * 4.0, (vL.y + 0.5) * vS.y / 5.0), i = floor(c), f = fract(c); glow = vec3(1.5, 1.0, 0.45) * step(0.42, fract(sin(dot(i + vS.x, vec2(12.9, 78.2))) * 437.5)) * step(0.2, f.x) * step(f.x, 0.8) * step(0.25, f.y) * step(f.y, 0.75) * (1.0 - uDay); }
  gl_FragColor = vec4(mix(lit(n, uSky) * col + glow, uHaze, (1.0 - exp(-length(vP - cameraPosition) / uFog)) * uAir * 0.9), 1.0);` + END;
const DOME_V = 'varying vec3 vL; void main() { vL = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const DOME_F = SKY_HEAD + `uniform samplerCube uN; uniform vec3 uSd[3], uLc[3], uLow, uTop, uDusk; uniform float uAir, uWet, uDrift, uT; varying vec3 vL; void main() {
  vec3 d = normalize(vL), col = vec3(0.0), more = vec3(0.0); float up = max(d.y, 0.0), day = 0.0;
  for (int i = 0; i < 3; i++) { float h = uSd[i].y, l = smoothstep(-0.16, 0.25, h), a = max(dot(d, uSd[i]), 0.0); day += l * uLc[i].g;
    col += uLc[i] * (mix(uLow, uTop, sqrt(up)) * l + uDusk * exp(-abs(h) * 7.0) * exp(-up * 5.0) * (0.12 + pow(a, 5.0)) + vec3(1.0, 0.85, 0.6) * pow(a, 60.0) * 0.35 * smoothstep(-0.1, 0.05, h)); }
  float c = smoothstep(0.5, 0.95, textureCube(uN, normalize(vec3(d.x + uDrift * 0.01, d.y * 2.0 + 0.25, d.z))).b) * uWet * smoothstep(0.02, 0.2, d.y);
  col = mix(col, vec3(0.75, 0.78, 0.82) * day + col * 0.3, c * 0.75) + vec3(0.5, 0.1, 0.02) * smoothstep(500.0, 1200.0, uT) * exp(-up * 4.0);
  col = mix(col * uAir, uHaze * (1.0 - 0.5 * sqrt(up) * (0.4 + textureCube(uN, normalize(vec3(d.x + uDrift * 0.02, d.y * 1.6 + 0.3, d.z))).b)), uCast);` + SKY_MORE + `
  gl_FragColor = vec4(col + more, uCast);` + END;
// The smoke of a volcano: it rises from the crater, spreads like an umbrella and is red at the foot.
const PLUME_V = 'varying vec2 vQ; void main() { vQ = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const PLUME_F = `uniform sampler2D uG; uniform vec3 uSky, uLc[3]; uniform float uTime, uAir, uDay; varying vec2 vQ; void main() {
  float y = vQ.y, x = abs(vQ.x - 0.5) * 2.0, wide = 0.1 + 0.85 * y * y, puff = texture2D(uG, vec2(vQ.x * 0.45 + 0.1, y * 0.35 - uTime * 0.02)).g * 0.7 + texture2D(uG, vec2(vQ.x, y * 0.8 - uTime * 0.045)).g * 0.5;
  float a = smoothstep(wide, wide * 0.25, x) * smoothstep(1.0, 0.6, y) * smoothstep(0.3, 0.75, puff) * 0.85;
  gl_FragColor = vec4(mix(vec3(0.62, 0.58, 0.5) * (0.12 + uLc[0] * uDay) + uSky * 0.2, vec3(1.7, 0.5, 0.08), smoothstep(0.3, 0.0, y)), a);` + END;

// Made once, by draw3d.js: T three.js, S what its shaders share. Returns draw(rd, w, b, land, body's turn), which also sets
// the sky's camera before the sky is drawn.
function makeGround(T, S) {
  const scene = new T.Scene(), eye = new T.PerspectiveCamera(70, 1, 0.3, 9000), P = 128, px = new Uint8Array(P * P * 4), R0 = rng(11);
  // A grain that tiles: green soft patches in three sizes, blue single grains.
  const grid = [8, 16, 32].map(n => Array.from({ length: n * n }, R0)), soft = (L, n, x, y) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, at = (a, b) => L[b % n * n + a % n], u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g); return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v; };
  for (let i = 0; i < P * P; i++) { const x = i % P / P, y = Math.floor(i / P) / P; px[i * 4 + 1] = 255 * [0.5, 0.3, 0.2].reduce((s, a, k) => s + a * soft(grid[k], 8 << k, x * (8 << k), y * (8 << k)), 0); px[i * 4 + 2] = 255 * R0(); px[i * 4 + 3] = 255; }
  const grain = new T.DataTexture(px, P, P); grain.wrapS = grain.wrapT = T.RepeatWrapping; grain.magFilter = T.LinearFilter; grain.minFilter = T.LinearMipmapLinearFilter; grain.generateMipmaps = true; grain.anisotropy = 4; grain.needsUpdate = true;
  const num = v => ({ value: v }), col = () => ({ value: new T.Vector3() });
  const U = { uN: S.uN, uLc: { value: [0, 1, 2].map(() => new T.Vector3()) }, uDark: S.uDark, uSd: { value: [0, 1, 2].map(() => new T.Vector3()) }, uG: { value: grain }, uA: col(), uB: col(), uSky: col(), uHaze: col(), uLow: col(), uTop: col(), uDusk: col(), uFire: col(), uFog: num(1500), uIce: num(0), uHot: num(0), uSea: num(0), uT: num(0), uWet: num(0), uGreen: num(0), uAir: num(0), uTime: num(0), uDrift: num(0), uDay: num(0), uCast: num(0), uAurora: num(0), uStarK: num(0), uStarA: col(), uStarB: col(), uBoom: num(0), uBoomAt: col(), uBolt: col(), uGo: col(), uTint: col(), uBit: { value: new T.Vector2(1, 1) }, uBox: num(20), uFell: num(0), uMany: num(0), uSeen: num(0) };
  const paint = (vertexShader, fragmentShader, more) => new T.ShaderMaterial({ vertexShader, fragmentShader, uniforms: U, ...more });
  const dome = new T.Mesh(new T.SphereGeometry(7500, 32, 24), paint(DOME_V, DOME_F, { side: T.BackSide, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, transparent: true, depthWrite: false })); scene.add(dome);   // it adds to the sky, and hides it where it is overcast
  // The soil: rings, even as far as one can walk and then wider and wider. Things stand on it; each kind is one mesh.
  const RINGS = 92, SPOKES = 150, EVEN = 60, STEP = 3.8, soil = new T.Mesh(new T.BufferGeometry(), paint(SOIL_V, SOIL_F)); soil.frustumCulled = false; scene.add(soil);
  const index = []; for (let r = 0; r < RINGS; r++) for (let s = 0; s < SPOKES; s++) { const a = r * (SPOKES + 1) + s, b = a + SPOKES + 1; index.push(a, a + 1, b, b, a + 1, b + 1); }
  const deck = new T.Mesh(soil.geometry, paint(DECK_V, DECK_F)), fall = new T.Mesh(new T.BufferGeometry(), paint(FALL_V, FALL_F, { transparent: true, depthWrite: false, side: T.DoubleSide })); deck.frustumCulled = fall.frustumCulled = false; fall.renderOrder = 2; scene.add(deck, fall);
  { const p = [], c = [], n = []; for (let i = 0; i < 900; i++) { const at = [R0(), R0(), R0()]; for (const k of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { p.push(...at); c.push(...k); } n.push(...[0, 1, 2, 0, 2, 3].map(k => k + i * 4)); } const g = fall.geometry; g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('c', new T.Float32BufferAttribute(c, 2)); g.setIndex(n); }
  const thing = (geo, kind, n) => { const m = new T.InstancedMesh(geo, paint(THING_V, THING_F, { uniforms: { ...U, uKind: num(kind) } }), n); m.frustumCulled = false; scene.add(m); return m; };
  // A spruce: three skirts one above the other.
  const spruce = new T.BufferGeometry(); { const p = [], n = []; for (const [r, y, h] of [[0.5, 0.1, 0.5], [0.38, 0.36, 0.42], [0.25, 0.62, 0.38]]) { const g = new T.ConeGeometry(r, h, 8, 1, true).translate(0, y + h / 2, 0).toNonIndexed(); p.push(...g.attributes.position.array); n.push(...g.attributes.normal.array); } spruce.setAttribute('position', new T.Float32BufferAttribute(p, 3)); spruce.setAttribute('normal', new T.Float32BufferAttribute(n, 3)); }
  const stones = thing(new T.IcosahedronGeometry(1, 0), 0, 90), trees = thing(spruce, 1, 260), houses = thing(new T.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), 2, 110);
  const SHORE = -2.2, CITY_X = 290, M = new T.Matrix4(), q = new T.Quaternion(), v = new T.Vector3(), z = new T.Vector3(), up = new T.Vector3(), east = new T.Vector3(), south = new T.Vector3(), Q = new T.Quaternion(), E = new T.Euler(); let made = null, parched = false, height = null, high = 0, solid = [], spots = null;
  const cone = new T.Mesh(new T.BufferGeometry(), soil.material), plume = new T.Mesh(new T.PlaneGeometry(1500, 1100).translate(0, 520, 0), paint(PLUME_V, PLUME_F, { transparent: true, depthWrite: false })); cone.frustumCulled = plume.frustumCulled = false; plume.renderOrder = 1; scene.add(cone, plume);
  const far = r => r <= EVEN ? r * STEP : EVEN * STEP * (6500 / EVEN / STEP) ** ((r - EVEN) / (RINGS - EVEN));
  // A landscape of its own for every spot of every world, the same one each time.
  function build(b, land) {
    made = land; land.dug = false; const gas = b.kind === 'gas'; soil.visible = stones.visible = !gas; deck.visible = gas; parched = b.water <= 0.015; const look = scapeOf(b), seed = b.seed, dir = land.dir, R = rng(Math.floor(seed * 1e6) + 1 + Math.round(dir.x * 40) * 7919 + Math.round(dir.y * 40) * 104729 + Math.round(dir.z * 40) * 1299709), L = Array.from({ length: 64 * 64 }, R), n = (x, y) => soft(L, 64, x + 6400, y + 6400);
    // Craters: small ones to walk in, large ones farther off, and a great one where the globe shows one.
    const holes = []; for (let i = 0; i < 46 * look.craters; i++) { const big = i % 3 === 2, r = big ? 60 + 340 * R() ** 2 : 4 + 34 * R() ** 2, a = R() * TAU, d = big ? 300 + r * 1.5 + 2600 * R() : r * 1.7 + 6 + 230 * R(); holes.push([Math.cos(a) * d, Math.sin(a) * d, r, r * 0.2, r * 0.2]); }
    // A crash's crater on a world with a sea has filled up: level ground in a ring of hills, or one would stand on the sea's bottom.
    for (const p of b.pits) { const o = [p.x - dir.x, p.y - dir.y, p.z - dir.z], l = Math.hypot(dir.x, dir.z) || 1, e = [dir.z / l, 0, -dir.x / l], s = [e[1] * dir.z - e[2] * dir.y, e[2] * dir.x - e[0] * dir.z, e[0] * dir.y - e[1] * dir.x], k = 700 / p.s; if (Math.hypot(...o) < p.s * 2) holes.push([(o[0] * e[0] + o[2] * e[2]) * k, (o[0] * s[0] + o[1] * s[1] + o[2] * s[2]) * k, 700, 90, parched ? 90 : 0]); }
    const dent = (x, y) => { let h = 0; for (const [u, v, r, deep, floor] of holes) { const q = Math.hypot(x - u, y - v) / r; if (q < 1.7) h += (q < 1 ? (q * q - 1) * floor : 0) + deep * 0.35 * Math.exp(-(((q - 1) / 0.22) ** 2)); } return h; };
    const dune = (x, y) => (1 - Math.abs(Math.sin(x * 0.045 + y * 0.02 + n(x * 0.012, y * 0.012) * 5))) * 3.4 * look.dunes * clamp((Math.hypot(x, y) - 8) / 60, 0, 1);
    // Level where one stands; a bay opens in the east, the city lies on a cape in the north-east, mountains rise elsewhere.
    height = (x, y) => { const d = Math.hypot(x, y), bay = clamp(x / (d + 1) * 1.5 - 0.5 + (n(d * 0.004, 3) - 0.5), 0, 1) * clamp((d - 14) / 90, 0, 1), land = 1 - clamp(bay * 2, 0, 1);
      const h = n(x * 0.06, y * 0.06) * 1.2 * clamp(d / 12, 0, 1) + (n(x * 0.017, y * 0.017) - 0.4) * 9 * clamp(d / 90, 0, 1) * land + (n(x * 0.0035, y * 0.0035) ** 2 * 330 + n(x * 0.011, y * 0.011) * 60) * look.mnt * clamp((d - 260) / 1500, 0, 1) * land - bay * 17 + dent(x, y) + dune(x, y); return Math.max(h, 4 - 10 * (Math.hypot(x - CITY_X, y + CITY_X) / (150 + 170 * n(x * 0.009, y * 0.009))) ** 4); };
    const at = [], g = soil.geometry; for (let r = 0; r <= RINGS; r++) { const d = far(r); for (let s = 0; s <= SPOKES; s++) { const a = s % SPOKES / SPOKES * TAU, x = Math.cos(a) * d, y = Math.sin(a) * d; at.push(x, height(x, y), y); } }
    g.setAttribute('position', new T.Float32BufferAttribute(at, 3)); g.setIndex(index); g.computeVertexNormals();
    const N = g.attributes.normal; for (let r = 0; r <= RINGS; r++) { const a = r * (SPOKES + 1), e = a + SPOKES, m = v.fromBufferAttribute(N, a).add(z.fromBufferAttribute(N, e)).normalize(); N.setXYZ(a, m.x, m.y, m.z); N.setXYZ(e, m.x, m.y, m.z); }   // no seam where the ring closes
    spots = at; solid = []; const fire = look.fire ? [-Math.sin(land.yaw + 0.2) * 1700, -Math.cos(land.yaw + 0.2) * 1700] : null; cone.visible = plume.visible = !!fire; U.uHot.value = +!!fire;
    if (fire) { let y = height(...fire) - 30; for (let i = 0; i < 24; i++) y = Math.min(y, height(fire[0] + Math.cos(i) * 900, fire[1] + Math.sin(i) * 900) - 5); cone.geometry.dispose(); cone.geometry = new T.CylinderGeometry(75, 950, 430, 48, 10, true); const p = cone.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const k = p.getY(i) / 430 + 0.5, s = 0.72 + 0.28 * (2 * k - 1) ** 2; p.setXYZ(i, p.getX(i) * s + fire[0], y + k * 430, p.getZ(i) * s + fire[1]); } cone.geometry.computeVertexNormals(); U.uFire.value.set(fire[0], y + 430, fire[1]); plume.position.set(fire[0], y + 400, fire[1]); plume.rotation.y = land.yaw + 0.2; }
    const strew = (m, near, far, min, size, ok = () => true) => { let i = 0; for (let t = 0; t < 4000 && i < m.count; t++) { const a = R() * TAU, d = near + (far - near) * R() ** 1.6, x = Math.cos(a) * d, y = Math.sin(a) * d, h = height(x, y); if (h < min || !ok(x, y)) continue; size(z); if (Math.max(z.x, z.z) > d * 0.14) continue; solid.push({ m, i, x, y, r: (z.x + z.z) * (m === stones ? 0.4 : m === trees ? 0.05 : 0.3), top: m === stones ? h + z.y * 0.8 : 1e9 }); m.setMatrixAt(i++, M.compose(v.set(x, h - z.y * 0.05, y), q.setFromEuler(E.set(0, R() * TAU, 0)), z)); } while (i < m.count) m.setMatrixAt(i++, M.makeScale(0, 0, 0)); m.instanceMatrix.needsUpdate = true; };
    strew(stones, 5, 160, -20, z => { const s = 0.15 + R() ** 4 * 2.2; z.set(s * (1 + R()), s * (0.6 + R() * 0.5), s * (1 + R())); });
    strew(trees, 24, 420, SHORE + 1.4, z => { const s = 4 + R() * 7; z.set(s * 0.6, s, s * 0.6); }, (x, y) => x < 0 || Math.abs(y) > x * 0.35);
    strew(houses, 200, 640, SHORE + 0.6, z => { z.set(12 + R() * 14, 12 + R() ** 3 * 95, 12 + R() * 14); }, (x, y) => Math.hypot(x - CITY_X, y + CITY_X) < 200);
  }
  // The spot's own directions in the world, as it is now.
  const spotOf = (land, turn) => { up.set(land.dir.x, land.dir.y, land.dir.z).applyQuaternion(turn).normalize(); east.set(0, 1, 0).applyQuaternion(turn).cross(up).normalize(); south.copy(east).cross(up); Q.setFromRotationMatrix(M.makeBasis(east, up, south)); };
  const part = (t, a) => { const k = clamp((t - a) / (1 - a), 0, 1); return k * k * (3 - 2 * k); };
  return {
    // The first half of the flight down, t 0..1: from the close-up, where cam is already, to right above the spot. Every
    // direction on the way looks at the planet's middle, so that it stays in view.
    dive(cam, b, land, turn, look, t) {
      spotOf(land, turn); const e = t * t * (2 - t), high = Math.max(look.dist - b.r, b.r * 0.2), d = b.r + high * (b.r * 0.12 / high) ** e;
      cam.quaternion.slerp(q.setFromEuler(E.set(-Math.PI / 2, land.yaw, 0, 'YXZ')).premultiply(Q), e); cam.position.set(look.x, look.y, look.z).addScaledVector(v.set(0, 0, 1).applyQuaternion(cam.quaternion), d);
      cam.fov += (land.fov - cam.fov) * e; cam.near = clamp((d - b.r) * 0.3, 1e-7, 6); cam.setViewOffset(W, H, (look.side || 0) * (1 - e), (look.up || 0) * (1 - e), W, H); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    },
    // Where the eye stands and looks, for the camera of the sky.
    stand(cam, b, land, turn, aspect, near) {
      spotOf(land, turn); const t = land.k * 2 - 1, look = part(t, 0.15); high = 1400 * (1 - t) ** 3; const jolt = (land.shake || 0) ** 2 * 0.05, beat = clock * 31;   // the second half: down the last stretch, and the eyes rise to the horizon
      eye.quaternion.setFromEuler(E.set(land.pitch * look - Math.PI / 2 * (1 - look) + jolt * Math.sin(beat * 1.3), land.yaw + jolt * Math.sin(beat), jolt * Math.sin(beat * 0.7), 'YXZ')); eye.fov = cam.fov = land.fov; eye.aspect = cam.aspect = aspect; cam.near = Math.min(0.15, near * 0.5, b.ring ? b.r * 0.3 : 1); cam.clearViewOffset();
      cam.position.set(b.x, b.y, b.z).addScaledVector(up, b.r * 1.02); cam.quaternion.copy(Q).multiply(eye.quaternion); for (const c of [cam, eye]) { c.updateProjectionMatrix(); c.updateMatrixWorld(); }
    },
    risen: b => v.set(b.x, b.y, b.z).sub(S.cam.position).normalize().dot(up) > 0.01,
    // How much of the sky's stars the daylight hides; called before the sky is drawn.
    light(b, clock, land, host) {
      if (made !== land) build(b, land); else if (land.dug || parched && b.pits.length && b.water > 0.015) { build(b, land); if (!land.air) land.alt = null; else land.alt = Math.max(land.alt, this.floor(land.x, land.z)); }   // the sea came while one was down, or a crater
      land.alt ??= this.floor(land.x, land.z); eye.position.set(land.x, land.alt + EYES + high, land.z); dome.position.copy(eye.position); dome.updateMatrixWorld(); eye.updateMatrixWorld();
      const look = scapeOf(b), storm = land.storm || 0, dusty = land.falls === 'poly', cast = storm * (dusty ? 0.9 : 0.97), air = look.air + (1 - look.air) * cast, T = warmAt(b, land.dir), [a, c] = shades(b); q.copy(Q).invert(); let day = 0, red = 0;
      S.uLp.value.forEach((p, i) => { const d = U.uSd.value[i].copy(p).sub(S.cam.position).normalize().applyQuaternion(q), k = clamp((d.y + 0.16) / 0.41, 0, 1), g = S.uLc.value[i].y; day += k * g; red += Math.exp(-Math.abs(d.y) * 7) * g; });
      U.uA.value.set(...a); U.uB.value.set(...c); U.uLow.value.set(...look.low); U.uTop.value.set(...look.top); U.uDusk.value.set(...look.dusk); U.uFog.value = Math.exp(Math.log(look.fog) * (1 - cast) + Math.log(dusty ? 75 : land.falls === 'metaani' ? 230 : 420) * cast); U.uIce.value = look.ice; U.uSky.value.copy(U.uLow.value).multiplyScalar(0.88 * day * air);
      // The planet of a moon lights its nights: the more of its bright side is seen, the more.
      if (host && this.risen(host)) { const sun = v.copy(S.uLp.value[0]).sub(z.set(host.x, host.y, host.z)).normalize(), full = sun.dot(z.sub(S.cam.position).normalize().negate()); U.uSky.value.addScalar(0.45 * clamp(full * 0.5 + 0.5, 0, 1) * clamp(1 - day * 3, 0, 1)); } U.uHaze.value.copy(U.uLow.value).multiplyScalar(0.96 * day).addScaledVector(U.uDusk.value, 0.15 * red).multiplyScalar(air);
      U.uWet.value = clamp(b.water * 5, 0, 1); U.uSea.value = b.water > 0.015 ? SHORE - 13 * (1 - clamp(b.water / 0.4, 0, 1)) : -99; U.uT.value = T; U.uAir.value = air; U.uTime.value = clock; U.uDrift.value = drift; U.uDay.value = clamp(day * 3, 0, 1);
      U.uGreen.value = clamp((b.life - GREEN) / 8, 0, 1) * clamp((T + 2) / 10, 0, 1); trees.visible = b.life >= GREEN && U.uGreen.value > 0; trees.count = Math.ceil(260 * U.uGreen.value); houses.visible = b.life >= CITY - 2; U.uDay.value = b.life >= CITY ? U.uDay.value : 1;
      U.uLc.value.forEach((c, i) => c.copy(S.uLc.value[i]).multiplyScalar(1 - 0.75 * cast)); if (cast && !dusty) { const grey = (U.uHaze.value.x + U.uHaze.value.y + U.uHaze.value.z) / 3; if (land.falls !== 'metaani') U.uHaze.value.lerp(v.set(grey * 0.92, grey, grey * 1.07), cast * 0.85); U.uHaze.value.multiplyScalar(1 - 0.3 * cast); }
      const night = clamp(1 - day * 4, 0, 1), s = land.star, way = ([a, h], to) => to.set(Math.cos(a) * Math.cos(h), Math.sin(h), Math.sin(a) * Math.cos(h)), f = FALLS[land.falls]; U.uCast.value = cast; U.uAurora.value = night * auroraOf(b, land.dir);
      U.uStarK.value = s && air > 0.2 && !look.thick ? night * Math.sin(Math.PI * s.t) : 0; if (U.uStarK.value) { way(s.from, v); way(s.to, z); U.uStarA.value.copy(v).lerp(z, Math.max(0, s.t - 0.35)).normalize(); U.uStarB.value.copy(v).lerp(z, s.t).normalize(); }
      U.uBoom.value = land.boom || 0; if (land.at) U.uBoomAt.value.set(...land.at).normalize(); if (land.bolt) U.uBolt.value.set(land.bolt[0], land.bolt[1], land.bolt[2] * (0.6 + 0.4 * Math.sin(land.bolt[2] * 40))); if (U.uBoom.value) U.uSky.value.addScalar(U.uBoom.value ** 2 * 1.2);
      fall.visible = !!f && storm > 0.02; if (fall.visible) { U.uGo.value.set(...f[0]); U.uBit.value.set(...f[1]); U.uMany.value = f[2] * storm; U.uBox.value = f[3]; U.uSeen.value = f[5]; U.uFell.value = land.there; U.uTint.value.set(...f[4]).multiply(v.copy(U.uHaze.value).multiplyScalar(1.25).addScalar(0.05)); }
      return (1 - clamp(day * air * 2.4, 0, 1)) * (1 - cast);
    },
    // How high the soil is as it is drawn, in metres; x east, y south.
    floor(x, y) {
      if (deck.visible) return 0;   // among clouds there is nothing to stand on
      const d = Math.min(Math.hypot(x, y), EVEN * STEP - 0.01) / STEP, a = ((Math.atan2(y, x) / TAU + 1) % 1) * SPOKES, r = Math.floor(d), s = Math.floor(a), f = d - r, g = a - s, h = (r, s) => spots[(r * (SPOKES + 1) + s) * 3 + 1];
      return (h(r, s) * (1 - g) + h(r, s + 1) * g) * (1 - f) + (h(r + 1, s) * (1 - g) + h(r + 1, s + 1) * g) * f;
    },
    sea: () => U.uSea.value,
    blocks: (x, y, feet) => !deck.visible && solid.find(o => Math.hypot(o.x - x, o.y - y) < o.r + 0.35 && feet < o.top && o.m.visible && o.i < o.m.count),
    draw(rd) { rd.autoClear = false; rd.clearDepth(); rd.render(scene, eye); rd.autoClear = true; },
  };
}
