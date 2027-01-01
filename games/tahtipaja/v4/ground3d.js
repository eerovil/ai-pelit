'use strict';
// Tähtipaja v4: the picture of the ground one stands on, drawn over the sky, which is the world itself seen from there.
// In metres: x east, y up, z south. Everything is painted from what the planet is now: sea, ice, lava, green, cities.
const LIGHT = `uniform vec3 uSd[3], uLc[3]; uniform float uDark;
vec3 lit(vec3 n, vec3 sky) { vec3 s = sky * 0.45 + vec3(0.035, 0.045, 0.07) + uDark; for (int i = 0; i < 3; i++) s += uLc[i] * max(dot(n, uSd[i]), 0.0) * smoothstep(-0.06, 0.08, uSd[i].y); return s; }`;
const SOIL_V = 'uniform float uSea; varying vec3 vP, vN; varying float vH; void main() { vH = position.y; vN = normal; vP = vec3(position.x, max(position.y, uSea), position.z); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0); }';
const SOIL_F = LIGHT + `uniform sampler2D uG; uniform vec3 uA, uB, uSky, uHaze; uniform float uSea, uT, uWet, uGreen, uAir, uTime; varying vec3 vP, vN; varying float vH; void main() {
  vec2 p = vP.xz; float far = length(vP), g = texture2D(uG, p * 0.02).g, f = texture2D(uG, p * 0.17).b, w = texture2D(uG, p * 0.0023).g, sea = smoothstep(0.02, -0.05, vH - uSea) * step(0.01, uWet);
  vec3 n = normalize(vN + vec3(f - 0.5, 0.0, g - 0.5) * 0.5 / (1.0 + far * 0.01)), V = normalize(cameraPosition - vP);
  vec3 col = mix(uA, uB, clamp(0.15 + w * 0.7 + (f - 0.5) * 0.5 + (g - 0.5) * 0.6, 0.0, 1.0)) * 0.8;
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
  gl_FragColor = vec4(mix(sum, uHaze, (1.0 - exp(-far / 1500.0)) * uAir), 1.0);` + END;
const THING_V = 'varying vec3 vP, vN, vL; varying vec2 vS; void main() { vec4 p = instanceMatrix * vec4(position, 1.0); vP = p.xyz; vN = mat3(instanceMatrix) * normal; vL = position; vS = vec2(instanceMatrix[3].x, instanceMatrix[1].y); gl_Position = projectionMatrix * viewMatrix * p; }';
// uKind 0 stone, 1 tree, 2 house with lit windows
const THING_F = LIGHT + `uniform vec3 uA, uB, uSky, uHaze; uniform float uKind, uT, uWet, uAir, uDay; varying vec3 vP, vN, vL; varying vec2 vS; void main() {
  vec3 n = normalize(vN), col = uKind < 0.5 ? mix(uA, uB, 0.35) * 0.8 : uKind < 1.5 ? mix(vec3(0.03, 0.1, 0.03), vec3(0.1, 0.22, 0.05), fract(vS.x * 3.7)) * (0.55 + 0.6 * vL.y) : vec3(0.3, 0.32, 0.36) * (0.7 + 0.5 * fract(vS.x * 1.3)), glow = vec3(0.0);
  col = mix(col, vec3(0.85, 0.9, 0.95), smoothstep(0.0, -12.0, uT) * uWet * smoothstep(0.2, 0.7, n.y));
  if (uKind > 1.5 && n.y < 0.5) { vec2 c = vec2((vL.x + vL.z + 1.0) * 4.0, (vL.y + 0.5) * vS.y / 5.0), i = floor(c), f = fract(c); glow = vec3(1.5, 1.0, 0.45) * step(0.42, fract(sin(dot(i + vS.x, vec2(12.9, 78.2))) * 437.5)) * step(0.2, f.x) * step(f.x, 0.8) * step(0.25, f.y) * step(f.y, 0.75) * (1.0 - uDay); }
  gl_FragColor = vec4(mix(lit(n, uSky) * col + glow, uHaze, (1.0 - exp(-length(vP) / 1500.0)) * uAir * 0.9), 1.0);` + END;
const DOME_V = 'varying vec3 vL; void main() { vL = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }';
const DOME_F = `uniform samplerCube uN; uniform vec3 uSd[3], uLc[3], uTint; uniform float uAir, uWet, uDrift, uT; varying vec3 vL; void main() {
  vec3 d = normalize(vL), col = vec3(0.0); float up = max(d.y, 0.0), day = 0.0;
  for (int i = 0; i < 3; i++) { float h = uSd[i].y, l = smoothstep(-0.16, 0.25, h), a = max(dot(d, uSd[i]), 0.0); day += l * uLc[i].g;
    col += uLc[i] * (mix(vec3(0.42, 0.6, 0.85), vec3(0.05, 0.16, 0.5), sqrt(up)) * l * uTint + vec3(1.1, 0.36, 0.08) * exp(-abs(h) * 7.0) * exp(-up * 5.0) * (0.12 + pow(a, 5.0)) + vec3(1.0, 0.85, 0.6) * pow(a, 60.0) * 0.35 * smoothstep(-0.1, 0.05, h)); }
  float c = smoothstep(0.5, 0.95, textureCube(uN, normalize(vec3(d.x + uDrift * 0.01, d.y * 2.0 + 0.25, d.z))).b) * uWet * smoothstep(0.02, 0.2, d.y);
  gl_FragColor = vec4((mix(col, vec3(0.75, 0.78, 0.82) * day + col * 0.3, c * 0.75) + vec3(0.5, 0.1, 0.02) * smoothstep(500.0, 1200.0, uT) * exp(-up * 4.0)) * uAir, 1.0);` + END;

// Made once, by draw3d.js: T three.js, S what its shaders share. Returns draw(rd, w, b, land, body's turn), which also sets
// the sky's camera before the sky is drawn.
function makeGround(T, S) {
  const scene = new T.Scene(), eye = new T.PerspectiveCamera(70, 1, 0.3, 9000), P = 128, px = new Uint8Array(P * P * 4), R0 = rng(11);
  // A grain that tiles: green soft patches in three sizes, blue single grains.
  const grid = [8, 16, 32].map(n => Array.from({ length: n * n }, R0)), soft = (L, n, x, y) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, at = (a, b) => L[b % n * n + a % n], u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g); return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v; };
  for (let i = 0; i < P * P; i++) { const x = i % P / P, y = Math.floor(i / P) / P; px[i * 4 + 1] = 255 * [0.5, 0.3, 0.2].reduce((s, a, k) => s + a * soft(grid[k], 8 << k, x * (8 << k), y * (8 << k)), 0); px[i * 4 + 2] = 255 * R0(); px[i * 4 + 3] = 255; }
  const grain = new T.DataTexture(px, P, P); grain.wrapS = grain.wrapT = T.RepeatWrapping; grain.magFilter = T.LinearFilter; grain.minFilter = T.LinearMipmapLinearFilter; grain.generateMipmaps = true; grain.anisotropy = 4; grain.needsUpdate = true;
  const num = v => ({ value: v }), col = () => ({ value: new T.Vector3() });
  const U = { uN: S.uN, uLc: S.uLc, uDark: S.uDark, uSd: { value: [0, 1, 2].map(() => new T.Vector3()) }, uG: { value: grain }, uA: col(), uB: col(), uSky: col(), uHaze: col(), uTint: col(), uSea: num(0), uT: num(0), uWet: num(0), uGreen: num(0), uAir: num(0), uTime: num(0), uDrift: num(0), uDay: num(0) };
  const paint = (vertexShader, fragmentShader, more) => new T.ShaderMaterial({ vertexShader, fragmentShader, uniforms: U, ...more });
  const dome = new T.Mesh(new T.SphereGeometry(7500, 32, 24), paint(DOME_V, DOME_F, { side: T.BackSide, blending: T.AdditiveBlending, transparent: true, depthWrite: false })); scene.add(dome);
  // The soil: rings that widen with the distance. Things stand on it; each kind is one mesh.
  const RINGS = 64, SPOKES = 120, soil = new T.Mesh(new T.BufferGeometry(), paint(SOIL_V, SOIL_F)); soil.frustumCulled = false; scene.add(soil);
  const index = []; for (let r = 0; r < RINGS; r++) for (let s = 0; s < SPOKES; s++) { const a = r * (SPOKES + 1) + s, b = a + SPOKES + 1; index.push(a, a + 1, b, b, a + 1, b + 1); }
  const thing = (geo, kind, n) => { const m = new T.InstancedMesh(geo, paint(THING_V, THING_F, { uniforms: { ...U, uKind: num(kind) } }), n); m.frustumCulled = false; scene.add(m); return m; };
  // A spruce: three skirts one above the other.
  const spruce = new T.BufferGeometry(); { const p = [], n = []; for (const [r, y, h] of [[0.5, 0.1, 0.5], [0.38, 0.36, 0.42], [0.25, 0.62, 0.38]]) { const g = new T.ConeGeometry(r, h, 8, 1, true).translate(0, y + h / 2, 0).toNonIndexed(); p.push(...g.attributes.position.array); n.push(...g.attributes.normal.array); } spruce.setAttribute('position', new T.Float32BufferAttribute(p, 3)); spruce.setAttribute('normal', new T.Float32BufferAttribute(n, 3)); }
  const stones = thing(new T.IcosahedronGeometry(1, 0), 0, 90), trees = thing(spruce, 1, 260), houses = thing(new T.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), 2, 110);
  const SHORE = -2.2, CITY_X = 290, M = new T.Matrix4(), q = new T.Quaternion(), v = new T.Vector3(), z = new T.Vector3(), up = new T.Vector3(), east = new T.Vector3(), south = new T.Vector3(), Q = new T.Quaternion(), E = new T.Euler(); let made = null, height = null, high = 0;
  function build(seed) {
    made = seed; const R = rng(seed * 1e6 + 1), L = Array.from({ length: 64 * 64 }, R), n = (x, y) => soft(L, 64, x + 6400, y + 6400);
    // Level where one stands; a bay opens in the east, the city lies on a cape in the north-east, mountains rise elsewhere.
    height = (x, y) => { const d = Math.hypot(x, y), bay = clamp(x / (d + 1) * 1.5 - 0.5 + (n(d * 0.004, 3) - 0.5), 0, 1) * clamp((d - 14) / 90, 0, 1), land = 1 - clamp(bay * 2, 0, 1);
      const h = n(x * 0.06, y * 0.06) * 1.2 * clamp(d / 12, 0, 1) + (n(x * 0.017, y * 0.017) - 0.4) * 9 * clamp(d / 90, 0, 1) * land + (n(x * 0.0035, y * 0.0035) ** 2 * 330 + n(x * 0.011, y * 0.011) * 60) * clamp((d - 260) / 1500, 0, 1) * land - bay * 17; return Math.max(h, 4 - 10 * (Math.hypot(x - CITY_X, y + CITY_X) / (150 + 170 * n(x * 0.009, y * 0.009))) ** 4); };
    const at = [], g = soil.geometry; for (let r = 0; r <= RINGS; r++) { const d = r ? 1.2 * (6500 / 1.2) ** ((r - 1) / (RINGS - 1)) : 0; for (let s = 0; s <= SPOKES; s++) { const a = s % SPOKES / SPOKES * TAU, x = Math.cos(a) * d, y = Math.sin(a) * d; at.push(x, height(x, y), y); } }
    g.setAttribute('position', new T.Float32BufferAttribute(at, 3)); g.setIndex(index); g.computeVertexNormals();
    const strew = (m, near, far, min, size, ok = () => true) => { let i = 0; for (let t = 0; t < 4000 && i < m.count; t++) { const a = R() * TAU, d = near + (far - near) * R() ** 1.6, x = Math.cos(a) * d, y = Math.sin(a) * d, h = height(x, y); if (h < min || !ok(x, y)) continue; size(z); m.setMatrixAt(i++, M.compose(v.set(x, h - z.y * 0.05, y), q.setFromEuler(E.set(0, R() * TAU, 0)), z)); } while (i < m.count) m.setMatrixAt(i++, M.makeScale(0, 0, 0)); m.instanceMatrix.needsUpdate = true; };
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
      cam.fov += (land.fov - cam.fov) * e; cam.near = clamp((d - b.r) * 0.3, 0.001, 6); cam.setViewOffset(W, H, (look.side || 0) * (1 - e), (look.up || 0) * (1 - e), W, H); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    },
    // Where the eye stands and looks, for the camera of the sky.
    stand(cam, b, land, turn, aspect) {
      spotOf(land, turn); const t = land.k * 2 - 1, look = part(t, 0.15); high = 1400 * (1 - t) ** 3;   // the second half: down the last stretch, and the eyes rise to the horizon
      eye.quaternion.setFromEuler(E.set(land.pitch * look - Math.PI / 2 * (1 - look), land.yaw, 0, 'YXZ')); eye.fov = cam.fov = land.fov; eye.aspect = cam.aspect = aspect; cam.near = 0.15; cam.clearViewOffset();
      cam.position.set(b.x, b.y, b.z).addScaledVector(up, b.r * 1.02); cam.quaternion.copy(Q).multiply(eye.quaternion); for (const c of [cam, eye]) { c.updateProjectionMatrix(); c.updateMatrixWorld(); }
    },
    risen: b => v.set(b.x, b.y, b.z).sub(S.cam.position).normalize().dot(up) > 0.01,
    // How much of the sky's stars the daylight hides; called before the sky is drawn.
    light(b, clock) {
      if (made !== b.seed) build(b.seed); eye.position.set(0, height(0, 0) + 3.2 + high, 0); eye.updateMatrixWorld();
      const air = b.air || clamp(b.water * 3, 0, 1) * clamp((b.T + 120) / 80, 0.3, 1), [a, c] = shades(b); q.copy(Q).invert(); let day = 0, red = 0;
      S.uLp.value.forEach((p, i) => { const d = U.uSd.value[i].copy(p).sub(S.cam.position).normalize().applyQuaternion(q), k = clamp((d.y + 0.16) / 0.41, 0, 1), g = S.uLc.value[i].y; day += k * g; red += Math.exp(-Math.abs(d.y) * 7) * g; });
      U.uA.value.set(...a); U.uB.value.set(...c); U.uTint.value.set(...(b.air ? [1.5, 0.9, 0.3] : [1, 1, 1])); U.uSky.value.set(0.32, 0.5, 0.8).multiply(U.uTint.value).multiplyScalar(day * air); U.uHaze.value.set(0.42 * day + 0.16 * red, 0.58 * day + 0.06 * red, 0.8 * day).multiply(U.uTint.value).multiplyScalar(air);
      U.uWet.value = clamp(b.water * 5, 0, 1); U.uSea.value = b.water > 0.015 ? SHORE - 13 * (1 - clamp(b.water / 0.4, 0, 1)) : -99; U.uT.value = b.T; U.uAir.value = air; U.uTime.value = clock; U.uDrift.value = drift; U.uDay.value = clamp(day * 3, 0, 1);
      U.uGreen.value = clamp((b.life - GREEN) / 8, 0, 1); trees.visible = b.life >= GREEN; trees.count = Math.ceil(260 * U.uGreen.value); houses.visible = b.life >= CITY - 2; U.uDay.value = b.life >= CITY ? U.uDay.value : 1;
      return 1 - clamp(day * air * 1.6, 0, 1);
    },
    draw(rd) { rd.autoClear = false; rd.clearDepth(); rd.render(scene, eye); rd.autoClear = true; },
  };
}
