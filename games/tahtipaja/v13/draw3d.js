'use strict';
// Tähtipaja v13: the picture, on the WebGL canvas #g under the 2D canvas #c. It only reads the world.
// A phone that cannot draw WebGL gets G3D.failed and a Finnish note.
window.G3D = { failed: false, ready: false };

// ---- Colours, also used by the page ----
const mixed = (a, b, f) => a.map((v, i) => v + (b[i] - v) * f);
const HEATS = [[160, [1, 0.3, 0.12]], [900, [1, 0.58, 0.28]], [2000, [1, 0.86, 0.58]], [4500, [0.8, 0.88, 1]], [8000, [0.55, 0.7, 1]]];
function starColour(m) { const i = m >= 8000 ? 4 : Math.max(HEATS.findIndex(h => h[0] > m), 1), [m0, a] = HEATS[i - 1], [m1, b] = HEATS[i]; return mixed(a, b, clamp((m - m0) / (m1 - m0), 0, 1)); }
const ROCKS = [[[0.3, 0.13, 0.07], [0.78, 0.38, 0.2]], [[0.33, 0.24, 0.15], [0.8, 0.66, 0.44]], [[0.2, 0.2, 0.22], [0.62, 0.6, 0.58]], [[0.22, 0.16, 0.14], [0.6, 0.48, 0.4]], [[0.16, 0.2, 0.2], [0.5, 0.6, 0.56]], [[0.24, 0.17, 0.24], [0.62, 0.5, 0.6]]];
const GASES = [[[0.55, 0.33, 0.2], [0.93, 0.83, 0.68]], [[0.66, 0.5, 0.3], [0.96, 0.87, 0.66]], [[0.3, 0.5, 0.34], [0.75, 0.88, 0.7]], [[0.34, 0.62, 0.68], [0.74, 0.92, 0.93]], [[0.1, 0.22, 0.62], [0.42, 0.62, 0.97]], [[0.4, 0.2, 0.46], [0.86, 0.66, 0.85]]];
const shades = b => WORLDS[b.name]?.a && b.kind === 'rock' ? [WORLDS[b.name].a, WORLDS[b.name].b] : b.kind === 'gas' ? GASES[Math.floor(b.hue * 6) % 6] : b.m < PLANET && b.hue > 0.15 || b.kind === 'comet' ? ROCKS[2] : ROCKS[Math.floor(b.hue * 6) % 6];
function colour(b) { return b.kind === 'star' ? starColour(seems(b)) : b.kind === 'hole' ? [0.75, 0.55, 1] : b.kind === 'neutron' ? [0.7, 0.85, 1] : b.T > 700 ? [1, 0.45, 0.15] : b.kind === 'comet' ? [0.7, 0.9, 1] : b.water > 0.1 ? (b.T < -20 ? [0.8, 0.92, 1] : [0.35, 0.65, 1]) : shades(b)[1]; }
const css = c => 'rgb(' + c.map(v => Math.round(clamp(v, 0, 1) ** 0.8 * 255)) + ')';

// ---- Shaders ----
const NOISE = `
// floor: p is whole already, but a card may sum i + 1 into the next line, round it otherwise and so tear the picture along a cell's edge.
float hash(vec3 p) { p = fract(floor(p + 0.5) * 0.3183099 + vec3(0.1, 0.27, 0.43)); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
float fbm(vec3 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 6; i++) { v += a * noise(p); p = p * 2.03 + 7.1; a *= 0.5; } return v; }`;
// Painted once into a cube picture: every planet reads it turned its own way, which is far cheaper on a phone than noise for every dot.
// red land, green fine cracks, blue clouds, alpha small grain.
const BAKE = NOISE + `varying vec3 vL; void main() { vec3 p = normalize(vL) * 1.0 + 11.0;
  float land = fbm(p * 1.9), crack = 1.0 - abs(fbm(p * 4.0 + 5.0) - 0.5) * 7.0, cloud = fbm(p * 2.4 + 1.6 * vec3(fbm(p * 2.0), fbm(p * 2.0 + 9.0), fbm(p * 2.0 + 17.0)));
  gl_FragColor = vec4(smoothstep(0.24, 0.74, land), clamp(crack, 0.0, 1.0), smoothstep(0.28, 0.72, cloud), smoothstep(0.25, 0.75, fbm(p * 11.0))); }`;
const TOWNS = NOISE + `varying vec3 vL; void main() { vec3 q = normalize(vL); gl_FragColor = vec4(vec3(smoothstep(0.42, 0.75, noise(q * 9.0 + 3.0)) * smoothstep(0.5, 0.85, noise(q * 75.0))), 1.0); }`;
// vE: to the eye, counted without the planet's great distance: a true-sized moon is smaller than the rounding of that.
const BALL_V = `varying vec3 vL, vW, vP, vE; void main() { vL = position; vW = normalize(mat3(modelMatrix) * position); vP = (modelMatrix * vec4(position, 1.0)).xyz; vec4 p = modelViewMatrix * vec4(position, 1.0); vE = -(p.xyz * mat3(viewMatrix)); gl_Position = projectionMatrix * p; }`;
const END = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}';
const PLANET_F = `
uniform samplerCube uN, uTown; uniform mat3 uM; uniform vec3 uA, uB, uSun, uLp[3], uLc[3]; uniform vec4 uPit[6]; uniform float uHeat[6];
uniform float uGas, uIce, uWater, uT, uAir, uTime, uDark, uGlow, uLife; varying vec3 vL, vW, vP, vE;
void main() {
  vec3 n = normalize(vL), N = normalize(vW), V = normalize(vE), q = uM * n, col, glow = vec3(0.0);
  vec4 a = textureCube(uN, q);
  float sea = 0.0, lat = n.y, cloud = 0.0, city = 0.0, frost = 0.0;
  if (uGas > 0.5) {
    float w = lat * 9.0 + (a.r - 0.5) * 1.1, s = sin(w * 2.1 + uM[0][0] * 5.0) * 0.5 + sin(w * 4.7 + uM[1][1] * 9.0) * 0.3 + (a.g - 0.5) * 0.25;
    vec3 flow = uM * normalize(vec3(n.x, n.y * 5.0, n.z)); s += (textureCube(uN, flow).b - 0.5) * 0.7;
    col = mix(uA, uB, smoothstep(-0.55, 0.6, s)); col = mix(col, uB * 1.08, smoothstep(0.75, 1.0, abs(lat)) * 0.4);
    glow = vec3(1.5, 0.28, 0.05) * uGlow * (0.35 + a.b);
  } else {
    float h = a.r * 0.8 + a.a * 0.2, local = uT + 12.0 - lat * lat * 58.0 + (a.a - 0.5) * 16.0;
    float lift = textureCube(uN, uM * normalize(n + uSun * 0.02)).r - a.r;
    col = mix(uA, uB, clamp(h * 0.9 + (a.a - 0.5) * 0.35, 0.0, 1.0));
    float green = smoothstep(0.08, 0.3, uWater) * smoothstep(-2.0, 8.0, local) * smoothstep(62.0, 38.0, local) * clamp((uLife - 2.0) / 8.0, 0.0, 1.0);
    col = mix(col, mix(vec3(0.07, 0.24, 0.06), vec3(0.3, 0.36, 0.12), a.a), green * smoothstep(0.95, 0.55, h));
    col *= clamp(1.0 - lift * 7.0, 0.45, 1.6);
    float level = uWater * 0.84; sea = uWater > 0.015 ? smoothstep(level + 0.012, level - 0.012, h) : 0.0;
    col = mix(col, mix(vec3(0.01, 0.06, 0.2), vec3(0.03, 0.3, 0.42), smoothstep(level - 0.16, level, h)), sea);
    city = uLife < 12.0 ? 0.0 : clamp((uLife - 11.0) / 10.0, 0.0, 1.0) * (1.0 - sea) * smoothstep(level + 0.3, level + 0.02, h);
    frost = smoothstep(-3.0, -11.0, local) * smoothstep(0.0, 0.12, uWater);
    col = mix(col, vec3(0.82, 0.9, 0.97) * (0.82 + 0.2 * a.a) - vec3(0.25, 0.14, 0.05) * a.g * sea, frost); sea *= 1.0 - frost;
    col = mix(col, vec3(0.62, 0.78, 0.86) * (0.6 + 0.5 * a.a), uIce);
    float hot = smoothstep(450.0, 1000.0, uT), melt = smoothstep(900.0, 1900.0, uT);
    col = mix(col, vec3(0.05, 0.035, 0.03), hot * 0.85);
    glow = mix(vec3(1.15, 0.2, 0.02), vec3(1.5, 0.62, 0.1), melt * a.g) * max(hot * smoothstep(0.5, 0.95, a.g), melt * smoothstep(0.85, 0.2, h) * (0.35 + 0.65 * a.a));
    // steam rises when the sea boils, then thins as the water goes
    float c = cos(uTime), s = sin(uTime), wet = smoothstep(0.0, 0.25, uWater), steam = smoothstep(70.0, 120.0, uT) * wet;
    float sky = textureCube(uN, uM * vec3(n.x * c - n.z * s, n.y, n.x * s + n.z * c)).b;
    cloud = max(smoothstep(0.66 - 0.5 * steam, 1.0 - 0.4 * steam, sky) * wet * smoothstep(-45.0, 5.0, uT) * 0.9, uAir * (0.75 + 0.25 * sky));
  }
  for (int i = 0; i < 6; i++) { if (uPit[i].w <= 0.0) break;
    float k = distance(n, uPit[i].xyz) / uPit[i].w + (a.a - 0.5) * 0.3; if (k > 1.7) continue;
    float cold = (1.0 - sea) * (1.0 - frost * 0.6) * (uGas > 0.5 ? uHeat[i] : 1.0);
    col *= mix(1.0, mix(0.42, 1.0, smoothstep(0.55, 0.95, k)) * (1.0 + 0.55 * smoothstep(0.75, 1.0, k) * smoothstep(1.3, 1.0, k)), cold);
    glow += mix(vec3(1.0, 0.13, 0.01), vec3(1.7, 0.72, 0.14), uHeat[i] * smoothstep(1.0, 0.0, k)) * sqrt(uHeat[i]) * smoothstep(1.15, 0.3, k) * (0.25 + 0.5 * a.a + 0.7 * a.g); col *= 1.0 - 0.8 * uHeat[i] * smoothstep(1.2, 0.5, k); cloud *= mix(1.0, smoothstep(0.8, 1.6, k), uHeat[i]); }
  col = mix(col, uAir > 0.5 ? vec3(0.86, 0.68, 0.4) : vec3(0.95), cloud); glow *= 1.0 - cloud * 0.6;
  vec3 sum = vec3(0.022 + uDark), shine = vec3(0.0); float day = uDark;
  for (int i = 0; i < 3; i++) { vec3 L = normalize(uLp[i] - vP); float d = dot(N, L), l = smoothstep(-0.07, 0.14, d) * max(d, 0.03); sum += uLc[i] * l; day += l * uLc[i].g; shine += uLc[i] * pow(max(dot(reflect(-L, N), V), 0.0), 46.0) * step(0.0, d); }
  float night = smoothstep(0.1, 0.0, day); if (city * night > 0.0) { glow += vec3(1.7, 1.05, 0.42) * city * (1.0 - frost) * (1.0 - cloud * 0.8) * night * textureCube(uTown, q).r; }
  float rim = pow(1.0 - max(dot(N, V), 0.0), 3.0), air = max(uWater * (1.0 - uIce), max(uAir, uGas * 0.5));
  col = col * sum + shine * sea * (1.0 - cloud) * 0.55 + (uAir > 0.5 ? vec3(0.9, 0.65, 0.3) : uGas > 0.5 ? uB : vec3(0.25, 0.55, 1.0)) * rim * day * air * 0.8 + glow;
  gl_FragColor = vec4(col, 1.0);` + END;
const AIR_F = `uniform vec3 uColor, uLp[3], uLc[3]; varying vec3 vL, vW, vP, vE; void main() {
  vec3 N = normalize(vW); float edge = pow(clamp(-dot(N, normalize(vE)) * 2.6, 0.0, 1.0), 2.2), day = 0.0;
  for (int i = 0; i < 3; i++) day += uLc[i].g * smoothstep(-0.25, 0.6, dot(N, normalize(uLp[i] - vP)));
  gl_FragColor = vec4(uColor * edge * day * 0.75, 1.0);` + END;
const STAR_F = `uniform samplerCube uN; uniform mat3 uM; uniform vec3 uColor; uniform float uTime; varying vec3 vL, vW, vP, vE; void main() {
  vec3 n = normalize(vL); float c = cos(uTime), s = sin(uTime);
  vec4 a = textureCube(uN, uM * n), b = textureCube(uN, uM * vec3(n.x * c - n.y * s, n.x * s + n.y * c, n.z));
  float boil = a.a * 0.4 + b.g * 0.35 + b.b * 0.4, spot = smoothstep(0.93, 0.99, a.r), edge = max(dot(normalize(vW), normalize(vE)), 0.0);
  float heat = smoothstep(0.25, 0.85, boil) * (0.35 + 0.65 * edge); vec3 deep = uColor * uColor * uColor;
  gl_FragColor = vec4(mix(mix(deep, uColor * uColor, 0.35), mix(uColor * uColor, uColor, heat) * 1.18, 0.15 + 0.85 * heat) * mix(vec3(1.0), vec3(0.5, 0.3, 0.2), spot), 1.0);` + END;
const FLAT_V = 'varying vec2 vQ; varying vec3 vP, vE; void main() { vQ = position.xy; vP = (modelMatrix * vec4(position, 1.0)).xyz; vec4 p = modelViewMatrix * vec4(position, 1.0); vE = -(p.xyz * mat3(viewMatrix)); gl_Position = projectionMatrix * p; }';
const RING_F = `uniform samplerCube uN; uniform vec3 uColor, uLp[3], uLc[3], uAt; uniform float uR, uDark; varying vec2 vQ; varying vec3 vP, vE; void main() {
  float d = length(vQ), band = textureCube(uN, vec3(d * 3.0 - 5.2, 0.4, 0.7)).a, gap = smoothstep(0.015, 0.035, abs(d - 1.95)), lit = uDark * 2.0;
  for (int i = 0; i < 3; i++) { vec3 L = normalize(uLp[i] - vP), o = vP - uAt; float t = dot(o, L), off = length(o - L * t); lit += uLc[i].g * (t < 0.0 ? smoothstep(uR * 0.94, uR * 1.03, off) : 1.0); }
  gl_FragColor = vec4(uColor * (0.55 + band * 0.6) * (lit * 0.8 + 0.02), (0.25 + 0.7 * band) * gap * smoothstep(1.3, 1.4, d) * smoothstep(2.35, 2.2, d));` + END;
// The shell of an exploded star: threads of gas, brightest at its edge.
const SHELL_F = `uniform samplerCube uN; uniform float uAge; varying vec3 vL, vW, vP, vE; void main() {
  vec3 n = normalize(vL); float e = 1.0 - abs(dot(normalize(vW), normalize(vE))), a = textureCube(uN, n).g, b = textureCube(uN, n.yzx).b, c = textureCube(uN, n.zxy).a;
  float thread = a * a * 0.9 + smoothstep(0.45, 0.95, b) * 0.6 + 0.12, old = clamp(uAge / 25.0, 0.0, 1.0);
  vec3 col = mix(mix(vec3(0.7, 0.85, 1.3), vec3(0.4, 0.52, 0.95), old), mix(vec3(1.5, 1.1, 0.8), vec3(1.05, 0.45, 0.45), old), smoothstep(0.1, 0.9, c));
  gl_FragColor = vec4(col * thread * (0.22 + 1.1 * e * e * e) * (0.6 + 1.2 * exp(-uAge / 6.0)) * clamp(1.0 - uAge / ${CLOUD.toFixed(1)}, 0.0, 1.0), 1.0);` + END;
const BEAM_F = 'varying vec3 vL, vW, vP, vE; void main() { float e = abs(dot(normalize(vW), normalize(vE))), k = 1.0 - vL.y / 14.0; gl_FragColor = vec4(vec3(0.5, 0.8, 1.4) * k * k * e * 1.6, 1.0);' + END;
const DUST_V = 'attribute vec4 tint; uniform float uS; varying vec4 vC; void main() { vC = tint; vec4 p = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * p; gl_PointSize = clamp(uS * abs(tint.a) / -p.z, uS * 0.0016, uS * 0.014); }';
// Gas of a torn star: soft puffs, as wide as the gas has spread.
const GAS_V = 'attribute vec4 tint; uniform float uS; varying vec4 vC; void main() { vec4 p = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * p; float s = uS * tint.a / -p.z, k = clamp(s, uS * 0.004, uS * 0.11); vC = tint * clamp(s / k, 0.25, 1.0); gl_PointSize = k; }';
const GAS_F = 'varying vec4 vC; void main() { float d = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(vC.rgb * max(exp(-d * d * 4.5) - 0.011, 0.0), 1.0);' + END;
const DUST_F = 'varying vec4 vC; void main() { float d = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(vC.rgb * smoothstep(1.0, 0.15, d), 1.0);' + END;
const DOT_V = 'attribute vec4 tint; uniform float uP, uL; varying vec4 vC; void main() { vC = tint * uL; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_PointSize = uP * tint.a; }';

window.THREE_LIB.then(T => {
  const el = document.getElementById('g'); let rd;
  try { rd = new T.WebGLRenderer({ canvas: el, antialias: true, reversedDepthBuffer: true }); } catch (e) { G3D.failed = true; return; }
  let pr = Math.min(devicePixelRatio || 1, 2), W = 1, H = 1; rd.setPixelRatio(pr); rd.toneMapping = T.NeutralToneMapping;   // also on a phone where the library steps aside
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(50, 1, 0.3, 1e6), add2 = { blending: T.AdditiveBlending, transparent: true, depthWrite: false };
  scene.background = new T.Color(0x010206);
  const V = new T.Vector3(), E = new T.Euler();

  // ---- The shared noise, painted on the graphics card ----
  const oven = (paint, size) => {
    const cube = new T.WebGLCubeRenderTarget(size, { generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter }), inside = new T.Scene(), eye = new T.CubeCamera(0.1, 10, cube);
    inside.add(new T.Mesh(new T.BoxGeometry(2, 2, 2), new T.ShaderMaterial({ side: T.BackSide, vertexShader: 'varying vec3 vL; void main() { vL = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: paint })));
    return { cube, bake: () => eye.update(rd, inside) };
  };
  const rough = oven(BAKE, 512), towns = oven(TOWNS, 512), cube = rough.cube, bake = () => { rough.bake(); towns.bake(); }; bake();
  window.AiPelitGrafiikka?.setup(T, rd, scene, { sky: false, clouds: 0, ground: 0, softShadows: false });
  el.addEventListener('webglcontextrestored', () => setTimeout(() => { bake(); lens.bake(); }));

  // ---- The sky (cosmos3d.js), dust, and dots for bodies too small to see ----
  const cosmos = makeCosmos(T, { scene, cam, add2 }), EYE = cosmos.eye; G3D.eye = EYE;
  // How a star of the sky looks: its brightness, and its colour: null (gone out), its own (0), one of a star of such a mass, or as it is given.
  G3D.starlight = (s, total, ink) => { const abs = -2.5 * Math.log10(Math.max(total, 1e-12)); const rgb = !ink ? ink === 0 ? inkOf(s) : [0, 0, 0] : ink.length ? ink : starColour(ink); if (s.made) { s.now = { rgb, abs }; cosmos.retint(s); return; } cosmos.tint(s.n, rgb, abs); seenFrom()[s.n * 4 + 3] = 32.616 ** 2 * 10 ** (-0.4 * abs); };
  const points = (count, mat, to = scene) => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(count * 3), 3)); g.setAttribute('tint', new T.BufferAttribute(new Float32Array(count * 4), 4)); const p = new T.Points(g, mat); p.frustumCulled = false; to.add(p); return p; };
  const dustM = new T.ShaderMaterial({ uniforms: { uS: { value: 1 } }, vertexShader: DUST_V, fragmentShader: DUST_F, ...add2 }), dust = points(DUST, dustM);
  const GAS = BITS * 4, gasM = new T.ShaderMaterial({ uniforms: dustM.uniforms, vertexShader: GAS_V, fragmentShader: GAS_F, ...add2 }), gas = points(GAS, gasM), spotNow = [0, 0, 0];
  const dotM = new T.ShaderMaterial({ uniforms: { uP: { value: pr }, uL: { value: 1 } }, vertexShader: DOT_V, fragmentShader: DUST_F, ...add2 }), dots = points(MAX, dotM);
  // Where a place among the stars is on the screen: [x, y, how far], or null when it is behind.
  G3D.sky = s => { V.set(s.x - EYE.x, s.y - EYE.y, s.z - EYE.z); const d = V.length() || 1e-12; V.transformDirection(cam.matrixWorldInverse); if (V.z > -1e-3) return null; V.applyMatrix4(cam.projectionMatrix); return [(V.x + 1) / 2 * W, (1 - V.y) / 2 * H, d]; };

  // The way a finger at x, y points, and the made-up stars that are drawn (see galaxy.js).
  G3D.way = (x, y) => { const v = V.set(x / W * 2 - 1, 1 - y / H * 2, 0.5).applyMatrix4(cam.projectionMatrixInverse).transformDirection(cam.matrixWorld); return { x: v.x, y: v.y, z: v.z }; }; G3D.madeStars = cosmos.madeStars;

  // ---- One look for each body ----
  const BALL = new T.SphereGeometry(1, 56, 36), RING = new T.RingGeometry(1.3, 2.35, 80, 1), BEAM = new T.ConeGeometry(0.11, 1, 20, 1, true).rotateX(Math.PI).translate(0, 0.5, 0).scale(9, 14, 9);
  const glowPic = document.createElement('canvas'); glowPic.width = glowPic.height = 128; { const x = glowPic.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64); [[0, 1], [0.16, 0.62], [0.3, 0.25], [0.55, 0.07], [1, 0]].forEach(([o, a]) => g.addColorStop(o, 'rgba(255,255,255,' + a + ')')); x.fillStyle = g; x.fillRect(0, 0, 128, 128); }
  const glowTex = new T.CanvasTexture(glowPic), uLp = { value: [0, 1, 2].map(() => new T.Vector3()) }, uLc = { value: [0, 1, 2].map(() => new T.Vector3()) }, uN = { value: cube.texture }, uDark = { value: 0 }, lens = makeLens(T, { rd, scene, cam, uN });
  const vec = c => new T.Vector3(...c), TRAIL = 110, looks = new Map(); let shown = null;
  const shader = (fragmentShader, uniforms, more = {}, vertexShader = BALL_V) => new T.ShaderMaterial({ vertexShader, fragmentShader, uniforms, ...more });
  const sprite = () => { const s = new T.Sprite(new T.SpriteMaterial({ map: glowTex, ...add2 })); scene.add(s); return s; };
  function dress(b) {
    const root = new T.Group(), L = { kind: b.kind, ring: b.ring, seed: b.seed, root, mats: [], tick() {} }, keep = m => (L.mats.push(m), m), part = (geo, mat, scale) => { const m = new T.Mesh(geo, mat); if (scale) m.scale.setScalar(scale); root.add(m); return m; };
    const uM = { value: new T.Matrix3().setFromMatrix4(new T.Matrix4().makeRotationFromEuler(E.set(b.seed * 40, b.seed * 97, b.seed * 61))) };
    if (b.kind === 'star') {
      const u = { uN, uM, uColor: { value: vec([1, 1, 1]) }, uTime: { value: 0 } }; L.ball = part(BALL, keep(shader(STAR_F, u))); L.glow = sprite();
      L.tick = (b, t) => { const c = starColour(seems(b)); u.uColor.value.set(...c); u.uTime.value = t * 0.05; L.glow.position.copy(root.position); L.glow.scale.setScalar(Math.max(b.r * 7.5, cam.position.distanceTo(root.position) * 0.035)); L.glow.material.color.setRGB(c[0], c[1] * c[1], c[2] * c[2]).multiplyScalar(clamp(cam.position.distanceTo(root.position) / b.r / 30, 0.25, 0.8)); };
    } else if (b.kind === 'neutron') {
      part(BALL, keep(new T.MeshBasicMaterial({ color: new T.Color(1.6, 2, 2.6) }))); L.glow = sprite(); const beams = new T.Group(); root.add(beams);
      for (const turn of [0, Math.PI]) { const m = part(BEAM, keep(shader(BEAM_F, {}, { ...add2, side: T.DoubleSide }))); m.rotation.z = turn; beams.add(m); }
      L.tick = (b, t) => { beams.rotation.set(0, t * 2.4, 0.7, 'YXZ'); L.glow.position.copy(root.position); L.glow.scale.setScalar(b.r * 9); L.glow.material.color.setRGB(0.3, 0.45, 0.8); };
    } else if (b.kind === 'hole') {
      L.glass = lens.glass(); root.add(L.glass); keep(L.glass.material); L.tick = (b, t, w) => { L.shine = L.glass.material.uniforms.uShine.value = shineOf(w, b); };
    } else {
      const [a, c] = shades(b), pits = [0, 1, 2, 3, 4, 5].map(() => new T.Vector4()), heat = [0, 0, 0, 0, 0, 0], sun = new T.Vector3(), gas = b.kind === 'gas';
      const u = { uN, uTown: { value: towns.cube.texture }, uM, uLp, uLc, uDark, uA: { value: vec(a) }, uB: { value: vec(c) }, uSun: { value: sun }, uPit: { value: pits }, uHeat: { value: heat }, uGas: { value: +gas }, uIce: { value: b.kind === 'comet' ? 0.8 : 0 }, uWater: { value: 0 }, uT: { value: 0 }, uAir: { value: b.air || 0 }, uTime: { value: 0 }, uLife: { value: 0 }, uGlow: { value: 0 } };
      L.ball = part(BALL, keep(shader(PLANET_F, u)));
      const uColor = { value: vec([0, 0, 0]) }, air = L.air = part(BALL, keep(shader(AIR_F, { uLp, uLc, uColor }, { ...add2, side: T.BackSide })), 1.09);
      if (b.ring) { const ru = { uN, uLp, uLc, uDark, uColor: { value: vec(c) }, uAt: { value: root.position }, uR: { value: b.r } }, r = part(RING, keep(shader(RING_F, ru, { transparent: true, side: T.DoubleSide, depthWrite: false }, FLAT_V))); L.ringTick = b => { r.quaternion.setFromEuler(E.set(0, 0, b.tilt)).multiply(FLAT); ru.uR.value = b.r; ru.uColor.value.set(...c).multiplyScalar(b.near ? 0.1 : 1); }; }   // over one who is at the planet the sky's light comes on top
      L.tick = (b, t, w) => {
        u.uWater.value = b.kind === 'comet' ? 0 : b.water; u.uT.value = b.T; u.uLife.value = b.life; u.uTime.value = t * 0.12; u.uGlow.value = gas ? Math.max(clamp((b.m - 30) / 120, 0, 1), clamp((b.T - 500) / 900, 0, 0.6)) : 0;
        const s = toLocal(w, b, uLp.value[0].x - b.x, uLp.value[0].y - b.y, uLp.value[0].z - b.z); sun.set(s.x, s.y, s.z).normalize();
        for (let i = 0; i < 6; i++) { const p = b.pits[i]; if (p) { pits[i].set(p.x, p.y, p.z, p.s); heat[i] = p.h; } else pits[i].w = 0; }
        const k = gas ? 0.35 : b.air || clamp(b.water * 3, 0, 1) * clamp((b.T + 90) / 60, 0.25, 1) * (b.kind === 'comet' ? 0 : 1); air.visible = k > 0.02; uColor.value.set(...(gas ? c : b.air ? [1, 0.75, 0.4] : [0.3, 0.6, 1])).multiplyScalar(k);
        L.ringTick?.(b);
      };
    }
    // The path behind, kept as seen from the ruler, so that a moon's path is a ring round its planet.
    const n = TRAIL + 1, g = new T.BufferGeometry(), shade = new Float32Array(n * 3); L.path = new Float32Array(n * 3); L.home = -1;
    g.setAttribute('position', new T.BufferAttribute(L.path, 3)); g.setAttribute('color', new T.BufferAttribute(shade, 3));
    for (let i = 0; i < n; i++) shade.fill((i / n) ** 1.6, i * 3, i * 3 + 3);
    L.line = new T.Line(g, new T.LineBasicMaterial({ vertexColors: true, ...add2 })); L.line.frustumCulled = false; scene.add(root, L.line); return L;
  }
  const FLAT = new T.Quaternion().setFromEuler(new T.Euler(-Math.PI / 2, 0, 0));
  function undress(L) { scene.remove(L.root, L.line); L.mats.forEach(m => m.dispose()); L.line.geometry.dispose(); L.line.material.dispose(); if (L.glow) { scene.remove(L.glow); L.glow.material.dispose(); } }
  // A near moon goes far between two pictures, and points of its path would make a tangle: its whole round is worked out instead.
  function roundTrip(P, r, v, mu) {
    const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], d = Math.hypot(...r), s = dot(v, v), a = 1 / (2 / d - s / mu), rv = dot(r, v); if (!(a > 0)) return false;
    let p = r.map((q, i) => ((s - mu / d) * q - rv * v[i]) / mu); const e = Math.hypot(...p); if (e > 0.95) return false; p = e < 1e-4 ? r.map(q => q / d) : p.map(q => q / e);
    const h = [r[1] * v[2] - r[2] * v[1], r[2] * v[0] - r[0] * v[2], r[0] * v[1] - r[1] * v[0]], l = Math.hypot(...h), q = [h[1] * p[2] - h[2] * p[1], h[2] * p[0] - h[0] * p[2], h[0] * p[1] - h[1] * p[0]].map(k => k / l), b = a * Math.sqrt(1 - e * e), now = Math.atan2(dot(r, q) / b, dot(r, p) / a + e);
    for (let i = 0; i <= TRAIL; i++) { const t = now - TAU * (1 - i / TRAIL), x = a * (Math.cos(t) - e), y = b * Math.sin(t); for (let k = 0; k < 3; k++) P[i * 3 + k] = p[k] * x + q[k] * y; }
    return true;
  }
  function trail(w, b, L) {
    const p = b.parent && byId(w, b.parent); L.line.visible = !!p; if (!p) { L.home = -1; return; }
    const c = centre(w, b, p), x = b.x - c.x, y = b.y - c.y, z = b.z - c.z, P = L.path, e = TRAIL * 3;
    // what one goes round has changed (a twin counts from far off, not from near): the path so far moves along, or it would have a kink
    const all = c.all.length; if (L.home === p.id && L.all !== all ) { for (let i = 0; i < P.length; i++) P[i] += L.mid[i % 3] - [c.x, c.y, c.z][i % 3]; }
    L.all = all; L.mid = [c.x, c.y, c.z];
    if (L.home !== p.id) { L.home = p.id; for (let i = 0; i <= TRAIL; i++) P.set([x, y, z], i * 3); }
    const far = Math.hypot(x - P[e - 3], y - P[e - 2], z - P[e - 1]) / Math.hypot(x, y, z); L.fast = far > 0.15;
    if (!L.fast || !roundTrip(P, [x, y, z], [b.vx - c.vx, b.vy - c.vy, b.vz - c.vz], G * (c.m + weight(w, b)))) { if (far > 0.05) P.copyWithin(0, 3); P.set([x, y, z], e); } L.line.position.set(c.x, c.y, c.z); L.line.geometry.attributes.position.needsUpdate = true;
    L.line.material.color.setRGB(...colour(b)).multiplyScalar(0.8);
  }

  // At a fast pace one picture covers a good part of a round: the paths are marked between pictures too.
  G3D.trace = w => { if (w === shown) for (const b of w.bodies) { const L = looks.get(b.id); if (L && !L.fast) trail(w, b, L); } };

  // ---- Flashes of crashes and new stars ----
  const flashes = [];
  G3D.flash = (x, y, z, size, c, long = 0.9) => { const s = sprite(); s.position.set(x, y, z); size = Math.max(size, cam.position.distanceTo(s.position) * 0.012); flashes.push({ s, size, c, long, t: 0 }); };
  function flare(dt) { for (let i = flashes.length - 1; i >= 0; i--) { const f = flashes[i], k = (f.t += dt) / f.long; if (k >= 1) { scene.remove(f.s); f.s.material.dispose(); flashes.splice(i, 1); continue; } f.s.scale.setScalar(f.size * (1 + 5 * Math.sqrt(k))); f.s.material.color.setRGB(...f.c).multiplyScalar(2.6 * (1 - k) ** 2); } }

  // ---- The path ahead, while the player aims ----
  const ahead = new T.Line(new T.BufferGeometry().setAttribute('position', new T.BufferAttribute(new Float32Array(150 * 3), 3)), new T.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 })); ahead.frustumCulled = false; ahead.visible = false; scene.add(ahead);
  G3D.ahead = (w, f) => { if (!(ahead.visible = !!f && f.at.length > 3)) return; const p = byId(w, f.home) || { x: 0, y: 0, z: 0 }; ahead.position.set(p.x, p.y, p.z); ahead.geometry.attributes.position.array.set(f.at); ahead.geometry.setDrawRange(0, f.at.length / 3); ahead.geometry.attributes.position.needsUpdate = true; ahead.material.color.set(f.hit ? 0xff7a5a : 0xbfe8ff); };

  // ---- The camera: look = { x, y, z (looked at), yaw, pitch, dist, up (px the middle is raised) } ----
  // look.eye: a place among the stars (light years) where the camera itself is; else it looks at look.x, y, z from look.dist away.
  let edge = EDGE;
  function place(look) {
    const c = Math.cos(look.pitch), at = look.eye, s = starAt(look.here || 0), x = Math.sin(look.yaw) * c, y = Math.sin(look.pitch), z = Math.cos(look.yaw) * c;
    cam.near = clamp(look.eye ? 6 : look.dist * 0.08, 1e-5, 6 * edge / EDGE); cam.far = Math.max(1e6, edge * 15); cam.fov = W > H ? 42 : 58; cam.aspect = W / H;
    cam.position.set(0, 0, 0); cam.lookAt(-x, -y, -z); if (at) cam.position.set((at.x - s.x) * LY, (at.y - s.y) * LY, (at.z - s.z) * LY); else cam.position.set(look.x + x * look.dist, look.y + y * look.dist, look.z + z * look.dist);
    cam.setViewOffset(W, H, look.side || 0, look.up || 0, W, H); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  }
  // gone: how much of the world is too far to see, told from what one looks at: that can be far from the middle of its world.
  // The sky round the camera. Returns how much of the system one is in can still be told from a star: 1 in it, 0 far off.
  function heavens(look, light) {
    const s = starAt(look.here || 0), p = cam.position, off = look.eye ? p.length() : look.dist, gone = ramp(off, edge > EDGE ? edge * 4 : 5e4, edge > EDGE ? edge * 16 : 2.5e5), to = look.goal;
    if (look.eye) Object.assign(EYE, look.eye); else for (const k of ['x', 'y', 'z']) EYE[k] = s[k] + p[k] / LY;
    if (to) cosmos.draw(H, pr, light, look.sky || 0.5, to.n ?? -1, to, 1); else cosmos.draw(H, pr, light, look.sky || 0.5, s.n, { x: -p.x / LY, y: -p.y / LY, z: -p.z / LY }, gone); return 1 - gone;
  }
  // Where a point is on the screen: [x, y, pixels for one unit there], or null when it is behind.
  G3D.project = (x, y, z) => { V.set(x, y, z).applyMatrix4(cam.matrixWorldInverse); const d = -V.z; if (d < 1e-6) return null; V.applyMatrix4(cam.projectionMatrix); return [(V.x + 1) / 2 * W, (1 - V.y) / 2 * H, H / 2 / Math.tan(cam.fov * Math.PI / 360) / d]; };
  // Where a finger meets the level y.
  G3D.ground = (sx, sy, y) => { const a = cam.position; V.set(sx / W * 2 - 1, 1 - sy / H * 2, 0.5).applyMatrix4(cam.projectionMatrixInverse).applyMatrix4(cam.matrixWorld).sub(a).normalize(); const k = (y - a.y) / V.y; return k > 0 && k < Math.max(30000, edge) ? { x: a.x + V.x * k, z: a.z + V.z * k } : null; };
  G3D.resize = (w, h) => { W = w; H = h; rd.setPixelRatio(pr); rd.setSize(w, h, false); dustM.uniforms.uS.value = h * pr; dotM.uniforms.uP.value = pr; };
  G3D.lost = () => rd.getContext().isContextLost();

  // A slow phone is short of pixels: fewer of them, step by step.
  const STEPS = [2, 1.5, 1.15, 0.85]; let times = [], slow = 0;
  function tune(dt) {
    if (dt > 0) times.push(dt); if (times.length < 90 && times.reduce((a, b) => a + b, 0) < 2) return;
    const mid = times.sort((a, b) => a - b)[times.length >> 1]; times = []; if (mid < 1 / 42 || slow >= STEPS.length - 1) return;
    slow = mid > 1 / 27 ? Math.min(3, slow + 2) : slow + 1; pr = Math.min(devicePixelRatio || 1, STEPS[slow]); G3D.resize(W, H);
  }

  // ---- Exploded stars' shells, and the ground one stands on ----
  const shells = []; function drawShells(w) {
    while (shells.length < w.blasts.length) { const uAge = { value: 0 }, m = new T.Mesh(BALL, shader(SHELL_F, { uN, uAge }, { ...add2, side: T.DoubleSide })); scene.add(m); shells.push({ m, uAge }); }
    shells.forEach(({ m, uAge }, i) => { const q = w.blasts[i]; if (!(m.visible = !!q)) return; uAge.value = w.t - q.t; m.position.set(q.x, q.y, q.z); m.scale.setScalar(Math.max(shell(uAge.value), 0.01)); });
  }
  // The gas of torn stars: each bit where its path has taken it by now. Hot and white near the hole, in the star's own colour farther off.
  function drawGas(w) {
    const at = gas.geometry.attributes.position.array, tint = gas.geometry.attributes.tint.array; let n = 0;
    for (const q of w.torn) {
      const a = byId(w, q.id), t = Math.max(w.t - q.t, 0); if (!a) continue; const own = q.like ? starColour(q.like) : [1, 0.6, 0.35], old = 1 / (1 + (t / 1.5) ** 2), start = Math.hypot(...q.at); if (old < 0.01) continue;
      for (const b of bitsOf(q, a.r)) {
        if (t >= b.end) continue; bitAt(q, b, t, spotNow); const d = Math.hypot(...spotNow); if (d < a.r * 0.9 || !(d < 1e5)) continue;
        const hot = clamp(1.6 - d / start, 0, 1), k = old * (0.16 + 0.5 * hot) * clamp(1.3 - d / start / 4, 0.2, 1); at.set([a.x + spotNow[0], a.y + spotNow[1], a.z + spotNow[2]], n * 3);
        for (let i = 0; i < 3; i++) tint[n * 4 + i] = k * (own[i] * (1 - hot * 0.6) + [0.85, 0.95, 1.2][i] * hot * 0.6); tint[n * 4 + 3] = q.R * (0.5 + 0.35 * d / start); n++;
      }
    }
    gas.geometry.setDrawRange(0, n); gas.visible = n > 0; if (n) gas.geometry.attributes.position.needsUpdate = gas.geometry.attributes.tint.needsUpdate = true;
  }
  const turnOf = (b, w) => new T.Quaternion().setFromEuler(new T.Euler(0, turned(b), b.tilt, 'ZYX')); let ground = null;
  G3D.risen = b => ground.risen(b);
  // Where on a body the finger is: the direction from its middle, or null beside it.
  G3D.touch = (b, x, y) => {
    const d = V.set(x / W * 2 - 1, 1 - y / H * 2, 0.5).unproject(cam).sub(cam.position).normalize(), o = [cam.position.x - b.x, cam.position.y - b.y, cam.position.z - b.z], m = o[0] * d.x + o[1] * d.y + o[2] * d.z, q = m * m - o[0] ** 2 - o[1] ** 2 - o[2] ** 2 + b.r * b.r;
    if (q < 0) return null; const t = -m - Math.sqrt(q); return t < 0 ? null : [(o[0] + d.x * t) / b.r, (o[1] + d.y * t) / b.r, (o[2] + d.z * t) / b.r];
  };
  G3D.faces = (b, d) => (cam.position.x - b.x) * d.x + (cam.position.y - b.y) * d.y + (cam.position.z - b.z) * d.z > b.r;   // that side of it is seen
  G3D.size = id => looks.get(id)?.root.scale.x;   // how large a body is drawn

  G3D.draw = (w, look, dt, clock, land) => {
    edge = edgeOf(w); const at0 = land && byId(w, land.id), under = at0 && land.k >= 0.5 ? at0 : null; if (at0) G3D.soil = ground ||= makeGround(T, { uN, uLp, uLc, uDark, cam });   // at0: flown to, under: stood on
    if (under) ground.stand(cam, under, land, turnOf(under, w), W / H, w.bodies.reduce((a, o) => o === under ? a : Math.min(a, gap(o, under) - o.r), 1)); else { place(look); if (at0) ground.dive(cam, at0, land, turnOf(at0, w), look, land.k * 2); }
    const suns = w.bodies.filter(b => b.kind === 'star').sort((a, b) => light(b) - light(a)).slice(0, 3), all = suns.reduce((s, b) => s + Math.sqrt(light(b)), 0);
    for (let i = 0; i < 3; i++) { const s = suns[i]; if (s) { uLp.value[i].set(s.x, s.y, s.z); uLc.value[i].set(...mixed(starColour(seems(s)), [1, 1, 1], 0.5)).multiplyScalar(1.12 * Math.sqrt(light(s)) / all); } else { uLp.value[i].set(0, 1e4, 0); uLc.value[i].set(0, 0, 0); } }
    uDark.value = (suns.length ? 0 : 0.35) + flashes.reduce((a, f) => Math.max(a, f.size > 20 ? 1.2 * (1 - f.t / f.long) ** 2 : 0), 0); drawShells(w);   // an exploding star lights up every side
    const dark = under ? ground.light(under, clock, land, hostOf(w, under)) : 1, here = heavens(look, dark); dotM.uniforms.uL.value = here; dust.visible = here > 0;
    if (w !== shown) { shown = w; looks.forEach(undress); looks.clear(); }   // undo or a new world: old trails would join the new places
    for (const [id, L] of looks) { const b = byId(w, id); if (!b || b.kind !== L.kind || b.ring !== L.ring || L.seed !== b.seed) { undress(L); looks.delete(id); } }
    const at = dots.geometry.attributes.position.array, tint = dots.geometry.attributes.tint.array; let n = 0;
    if (!here) { gas.visible = false; for (const L of looks.values()) L.root.visible = L.line.visible = false; dots.geometry.setDrawRange(0, 0); drawShells({ t: 0, blasts: [] }); flare(dt); rd.render(scene, cam); tune(dt); return; }
    const thick = under && scapeOf(under).thick;
    for (const body of w.bodies) {
      const own = body === under && !!body.ring, b = under ? { ...body, r: own ? body.r : skyR(body), near: own } : body; let L = looks.get(b.id); if (!L) { looks.set(b.id, L = dress(b)); }
      L.root.position.set(b.x, b.y, b.z); L.root.scale.set(b.r, b.r * (b.flat || 1), b.r); if (L.ball) L.ball.rotation.set(0, turned(b), b.tilt, 'ZYX'); L.tick(b, b.kind === 'rock' || b.kind === 'gas' ? drift : clock, w); trail(w, b, L); L.ball && (L.ball.visible = !own); if (L.air && own) L.air.visible = false; L.root.visible = (body !== under || own) && !(thick && b.kind !== 'star'); if (under) { L.line.visible = false; if (!L.root.visible) continue; }
      const p = G3D.project(b.x, b.y, b.z), wide = p ? p[2] * b.r : 99, k = L.glass ? clamp(3 - wide, 0, 1) : clamp(2 - wide / 4, 0, 1);   // too small to see: a dot instead
      if (k > 0 && n < MAX) { V.copy(cam.position).sub(L.root.position).setLength(b.r * 1.3).add(L.root.position); at.set([V.x, V.y, V.z], n * 3); const c = colour(b), m = k * (little(b) ? 0.55 : L.glass ? 0.3 + Math.min(L.shine, 1) : 1.3); tint.set([c[0] * m, c[1] * m, c[2] * m, Math.max(wide * 2.2, w.bare ? 2 : little(b) ? 3.5 : massive(b) ? 7 : 5)], n * 4); n++; }
    }
    dots.geometry.setDrawRange(0, n); dots.geometry.attributes.position.needsUpdate = dots.geometry.attributes.tint.needsUpdate = true;
    const d = w.dust, dt4 = dust.geometry.attributes.tint.array; dust.geometry.attributes.position.array.set(d.at.subarray(0, d.n * 3));
    for (let i = 0; i < d.n; i++) { const k = d.life[i] === Infinity ? 1 : 1 - d.age[i] / d.life[i], h = d.heat[i], o = i * 4; if (h > 0) { dt4[o] = 1.6 * k; dt4[o + 1] = 0.95 * k * k; dt4[o + 2] = 0.5 * k * k * k; dt4[o + 3] = 0.16; } else if (h < 0) { dt4[o] = 0.16 * k; dt4[o + 1] = 0.3 * k; dt4[o + 2] = 0.42 * k; dt4[o + 3] = 0.35; } else { const b = i % 7 / 7; dt4[o] = 0.6 - b * 0.28; dt4[o + 1] = 0.5; dt4[o + 2] = 0.48 + b * 0.5; dt4[o + 3] = 1.15; } }
    dust.geometry.setDrawRange(0, d.n); dust.geometry.attributes.position.needsUpdate = dust.geometry.attributes.tint.needsUpdate = true;
    drawGas(w); flare(dt); const glasses = []; for (const L of looks.values()) if (L.glass) glasses.push(L.glass); if (glasses.length) cosmos.sky.visible = !lens.draw(glasses, clock, cosmos.sky); rd.render(scene, cam); cosmos.sky.visible = true; if (under) ground.draw(rd); tune(dt);
  };
  G3D.ready = true;
});
