'use strict';
// Tähtipaja v8: draws the sky and what is beyond it (cosmos.js) round the eye. Everything is put on a far shell round the camera, in its true
// direction and with the brightness and width it has from there: so nothing is ever too far or too near for the card's numbers.
const SHELL = 'vec4 onto(vec3 way) { return projectionMatrix * vec4(mat3(viewMatrix) * way * 5e5, 1.0); }';
// Stars: tint.a is the star's own brightness (absolute magnitude). uHere: the star one is at or flies to, uC the exact way there, uNear how far off it still is.
const SKY_V = `attribute vec4 tint; uniform vec3 uE, uC; uniform float uX, uP, uL, uNear; uniform int uHere; varying vec4 vC; ${SHELL} void main() {
  vec3 r = gl_VertexID == uHere ? uC : position - uE; float d = max(length(r), 1e-9), m = tint.a + 2.1715 * log(d / 32.616) - uX, size = clamp(17.5 - 2.9 * m, 2.6, 21.0 + 31.0 * (1.0 - smoothstep(-14.0, -10.0, tint.a))) * (gl_VertexID == uHere ? uNear : 1.0);
  vC = vec4(tint.rgb * 1.5 * uL * (m > 3.6 ? max(pow(10.0, -0.2 * (m - 3.6)), 0.1) : 1.0), 1.0); gl_Position = onto(r / d); gl_PointSize = size * uP; }`;
// A galaxy near by: its lumps. Too small a lump is drawn larger and as much fainter; one that the eye is in is not drawn.
const LUMP_V = `attribute vec4 tint; uniform vec3 uAt; uniform mat3 uTurn; uniform float uF, uP, uK, uBig; varying vec4 vC; ${SHELL} void main() {
  vec3 r = uAt + uTurn * position; float d = max(length(r), 1e-9), px = tint.a * uBig / d * uF, size = clamp(px, 2.0 * uP, 26.0 * uP);
  vC = vec4(tint.rgb * uK * min(1.0, px * px / size / size) * smoothstep(5.0, 16.0, d / tint.a / uBig), 1.0); gl_Position = onto(r / d); gl_PointSize = size; }`;
// A galaxy far off: one small picture, lying as its axis does. shape: width, kind (0 spiral, 1 round, 2 no shape), tone, the scale it belongs to (0: a real one).
const FAR_V = `attribute vec4 shape; attribute vec3 axis; uniform vec3 uE; uniform float uF, uP, uG; uniform ivec2 uOwn; varying vec4 vA; varying float vK, vKind, vTone; ${SHELL} void main() {
  vec3 r = position - uE; float d = max(length(r), 1.0); r /= d; float px = shape.x / d * uF, far = length(uE), least = (shape.w > 0.0 ? 3.0 : 5.0) * uP, size = clamp(px * 1.15, least, 420.0 * uP);
  vK = clamp(px / least, shape.w > 0.0 ? 0.3 : 0.5, 1.0) * (shape.w > 0.0 ? uG * (1.0 - smoothstep(3.0, 7.0, far / shape.w)) * smoothstep(0.02, 0.1, far / shape.w) * (0.4 + 0.6 * shape.z) : gl_VertexID < 5 ? max(uG, 0.35) : uG);
  if (gl_VertexID == uOwn.x || gl_VertexID == uOwn.y) vK *= 1.0 - smoothstep(50.0, 110.0, px / uP);
  vec3 n = mat3(viewMatrix) * axis; float s = length(n.xy); vec2 m = s > 0.001 ? n.xy / s : vec2(0.0, 1.0); vA = vec4(m.x, -m.y, max(abs(dot(axis, r)), 0.16), px / uP); vKind = shape.y; vTone = shape.z;
  gl_Position = onto(r); gl_PointSize = vK < 0.01 ? 0.0 : size; }`;
const FAR_F = `varying vec4 vA; varying float vK, vKind, vTone; void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0; float up = dot(p, vA.xy), side = dot(p, vec2(-vA.y, vA.x)), flat_ = vKind < 0.5 ? vA.z : vKind < 1.5 ? 0.78 : 0.62; p = vec2(side, up / flat_); float r = length(p); if (vA.w < 7.0) r = length(gl_PointCoord * 2.0 - 1.0);
  float core = exp(-r * r * 26.0), disc = exp(-r * 3.4) * (1.0 - smoothstep(0.75, 1.0, r)), t = atan(p.y, p.x);
  if (vKind < 0.5) disc *= mix(1.0, 0.45 + 1.1 * pow(0.5 + 0.5 * cos(2.0 * t - 8.6 * log(r + 0.03)), 1.5), smoothstep(8.0, 30.0, vA.w) * smoothstep(0.08, 0.22, r)); else if (vKind > 1.5) disc *= 0.8 + 0.5 * sin(p.x * 5.0 + vTone * 20.0) * sin(p.y * 4.0 + p.x * 3.0);
  vec3 outer = vKind < 0.5 ? mix(vec3(0.5, 0.65, 1.1), vec3(0.8, 0.8, 1.0), vTone) : vKind < 1.5 ? vec3(1.0, 0.8, 0.58) : vec3(0.7, 0.8, 1.1);
  vec3 col = vec3(1.0, 0.85, 0.62) * core * 1.1 + outer * disc * 1.5; if (vA.w < 7.0) col = mix(outer, vec3(1.0, 0.85, 0.65), 0.35) * smoothstep(1.0, 0.3, r) * 1.3;   // too small for a shape: a dot
  gl_FragColor = vec4(col * vK, 1.0);` + END;
const inkOf = s => s.kind === 'aukko' ? [0.5, 0.3, 0.9] : starColour(s.like);
function makeCosmos(T, { scene, cam, add2 }) {
  const sky = new T.Group(); scene.add(sky);
  const shell = (attributes, uniforms, vertexShader, fragmentShader, geometry = new T.BufferGeometry()) => {
    for (const k in attributes) geometry.setAttribute(k, new T.Float32BufferAttribute(attributes[k][0], attributes[k][1]));
    const m = new T.Points(geometry, new T.ShaderMaterial({ uniforms, vertexShader, fragmentShader, ...add2 })); m.frustumCulled = false; m.renderOrder = -5; m.matrixAutoUpdate = false; sky.add(m); return m;
  };
  const u = v => ({ value: v }), uP = u(1), uF = u(1), uE = u(new T.Vector3()), E = { x: 0, y: 0, z: 0 };
  const all = charted(), stars = shell({ position: [all.flatMap(s => [s.x, s.y, s.z]), 3], tint: [all.flatMap(s => [...inkOf(s), s.abs]), 4] },
    { uP: u(1), uE, uC: u(new T.Vector3()), uX: u(0), uL: u(1), uNear: u(1), uHere: u(0) }, SKY_V, DUST_F);
  // Far from home the sky would be empty, as only the stars seen from the Earth are known by name: fainter ones, made up, come in there.
  const S2 = rng(5), more = shell({ position: [Array.from({ length: 2600 }, () => { const t = S2() * TAU, y = S2() * 2 - 1, s = Math.sqrt(1 - y * y); return [Math.cos(t) * s, y, Math.sin(t) * s]; }).flat(), 3], tint: [Array.from({ length: 2600 }, () => { const l = 0.12 + S2() ** 6 * 0.9; return [...mixed([1, 0.8, 0.62], [0.68, 0.8, 1], S2()).map(v => v * l), 2.4 + S2() ** 5 * 3]; }).flat(), 4] }, { uP, uK: u(0) },
    `attribute vec4 tint; uniform float uP, uK; varying vec4 vC; ${SHELL} void main() { vC = tint * uK; gl_Position = onto(position); gl_PointSize = tint.a * uP; }`, DUST_F);
  const web = webs(12000), R = rng(7), axis = () => { const t = R() * TAU, y = R() * 2 - 1, s = Math.sqrt(1 - y * y); return [Math.cos(t) * s, y, Math.sin(t) * s]; };
  const galaxies = shell({ position: [[...GALAXIES.flatMap(g => [g.x, g.y, g.z]), ...web.flatMap(p => p.slice(0, 3))], 3], axis: [[...GALAXIES.flatMap(g => [g.axis.x, g.axis.y, g.axis.z]), ...web.flatMap(axis)], 3],
    shape: [[...GALAXIES.flatMap(g => [g.wide, 'sei'.indexOf(g.kind), g.tone, 0]), ...web.flatMap(p => [5e4 + R() * 9e4, R() < 0.65 ? 0 : 1, R(), p[3]])], 4] }, { uP, uE, uF, uG: u(0), uOwn: u([0, -1]) }, FAR_V, FAR_F);
  const made = lumps(9000), cloud = geometry => shell(geometry ? {} : { position: [made.flatMap(l => l.slice(0, 3)), 3], tint: [made.flatMap(l => [...l.slice(4), l[3]]), 4] }, { uP, uF, uAt: u(new T.Vector3()), uTurn: u(new T.Matrix3()), uK: u(1), uBig: u(1) }, LUMP_V, DUST_F, geometry);
  const own = cloud(), other = cloud(own.geometry);
  function put(c, g) {   // c: a cloud of lumps, as the galaxy g
    const z = g.axis, x = g === GALAXIES[0] ? toward(266.4, -28.94) : { x: z.y, y: -z.x, z: 0 }, l = long(x) || 1; for (const k in x) x[k] /= l; const y = { x: z.y * x.z - z.z * x.y, y: z.z * x.x - z.x * x.z, z: z.x * x.y - z.y * x.x };
    const U = c.material.uniforms; U.uTurn.value.set(x.x, y.x, z.x, x.y, y.y, z.y, x.z, y.z, z.z); U.uBig.value = g.wide / 105000; if (U.uBig.value !== 1) U.uTurn.value.multiplyScalar(U.uBig.value);
  }
  put(own, GALAXIES[0]); let close = null;
  return {
    eye: E, sky,
    tint(n, rgb, abs) { const a = stars.geometry.attributes.tint; a.setXYZW(n, ...rgb, abs); a.needsUpdate = true; },   // a changed star: see light.js
    // here: the number of the star one is at (or flies to), c: the way from the eye to it, near: 0 in its system, 1 when it is a star among the others; size: of the stars' dots
    draw(h, pr, light, size, here, c, near) {
      const far = long(E), S = stars.material.uniforms, G = galaxies.material.uniforms, d = g => Math.hypot(g.x - E.x, g.y - E.y, g.z - E.z); uE.value.copy(E); uP.value = pr; uF.value = h * pr / 2 / Math.tan(cam.fov * Math.PI / 360);
      S.uP.value = pr * size; S.uX.value = exposure(far); S.uL.value = light * faint(far); S.uHere.value = here; S.uC.value.set(c.x, c.y, c.z); S.uNear.value = near; stars.visible = S.uL.value > 0.01; const k = more.material.uniforms.uK.value = light * ramp(far + 1, 80, 1500) * (1 - ramp(far + 1, 1.5e4, 8e4)); more.visible = k > 0.01;
      const from = d(GALAXIES[0]), near2 = GALAXIES.slice(1).filter(g => g.kind === 's').reduce((a, b) => d(a) / a.wide < d(b) / b.wide ? a : b), show = near2.wide / d(near2) * uF.value / pr > 40;
      G.uG.value = light * ramp(far + 1, 3e4, 8e5); G.uOwn.value = [0, show ? GALAXIES.indexOf(near2) : -1]; if (show && close !== near2) put(other, close = near2);
      for (const [m, g, on] of [[own, GALAXIES[0], from < 6e6], [other, near2, show]]) if (m.visible = on) { const U = m.material.uniforms, D = d(g); U.uAt.value.set(g.x - E.x, g.y - E.y, g.z - E.z); U.uK.value = light * (0.07 + 0.27 * ramp(D / g.wide, 0.3, 1.2)); }
    },
  };
}
