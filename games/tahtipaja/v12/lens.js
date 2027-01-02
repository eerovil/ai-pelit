'use strict';
// Tähtipaja v12: a black hole bends light. What is behind the hole is first drawn to a picture of its own; then a round glass
// at the hole shows, for each dot, where the light ray that reaches the eye there came from: the sky, the hot disk, or nowhere.
// Lengths here are in the hole's own radii (Schwarzschild, 1). It is drawn so that b.r is two of them: its shadow is 2.6, the disk 3 to 10.
const GLASS = 9, DEEPEST = 1.5 * Math.sqrt(3), FARTHEST = 14, RAYS = 256, TURNS = 192, TURN = 3 * Math.PI;   // the glass in b.r; the smallest miss that escapes, the largest worked out; the table's size

// A ray from far away that would miss the hole by b, step by step: u = 1 / distance at the angles passed, and how much it is turned in all.
// It obeys u'' = 3/2 u² - u.
function ray(b, each) {
  const n = 8, h = TURN / (TURNS - 1) / n, f = u => 1.5 * u * u - u; let u = 0, v = 1 / b, bend = 20, out = false; each?.(0, 0);
  for (let i = 1; i < TURNS * 4; i++) {
    for (let j = 0; j < n && !out; j++) {
      const a = f(u), v2 = v + a * h / 2, b2 = f(u + v * h / 2), v3 = v + b2 * h / 2, c = f(u + v2 * h / 2), v4 = v + c * h, d = f(u + v3 * h), was = u;
      u += h / 6 * (v + 2 * v2 + 2 * v3 + v4); v += h / 6 * (a + 2 * b2 + 2 * c + d);
      if (u >= 1.5) { u = 1.5; out = true; } else if (u <= 0) { bend = ((i - 1) * n + j + was / (was - u)) * h - Math.PI; u = 0; out = true; }   // fallen in; away again
    }
    if (i < TURNS) each?.(i, u); else if (out) break;
  }
  return bend;
}
// The table's columns are closest together where a small difference matters most: at the edge of the shadow.
const miss = k => { const s = k * 2 - 1; return s < 0 ? DEEPEST * (1 - s * s) : DEEPEST + (FARTHEST - DEEPEST) * s * s; };

// The glass is drawn a little behind the hole, so that flashes at the hole and what is falling in are in front of it.
const LENS_V = 'varying vec2 vQ; varying vec3 vE; void main() { vQ = position.xy; vec4 p = modelViewMatrix * vec4(position, 1.0); vE = p.xyz * mat3(viewMatrix); gl_Position = projectionMatrix * vec4(p.xyz * (1.0 - 2.0 * length(modelMatrix[0].xyz) / p.z), 1.0); }';
// The disk's streaks, painted once: round it across, from its inner edge to the outer one upward. The glass turns them, the inner ones faster.
const STREAKS = `uniform samplerCube uN; varying vec2 vQ; void main() { float a = vQ.x * ${Math.PI}, d = 1.5 + (vQ.y * 0.5 + 0.5) * 3.5;
  gl_FragColor = vec4(textureCube(uN, vec3(cos(a), d * 1.7 - 5.0, sin(a))).b * 0.6 + textureCube(uN, vec3(cos(a) * 0.3, d * 4.0 - 10.0, sin(a) * 0.3)).a * 0.4, 0.0, 0.0, 1.0); }`;
const LENS_F = `uniform sampler2D uRays, uBack, uSides, uDisk; uniform mat4 uSee, uAll; uniform vec3 uHole, uUp, uX, uY; uniform float uTime, uFar, uFine, uBeside, uShine; varying vec2 vQ; varying vec3 vE;
vec2 rays(float b, float turn) { float s = b < ${DEEPEST} ? -sqrt(max(1.0 - b / ${DEEPEST}, 0.0)) : sqrt((b - ${DEEPEST}) / ${FARTHEST - DEEPEST}); return texture2D(uRays, vec2((s * 0.5 + 0.5) * ${1 - 1 / RAYS} + ${0.5 / RAYS}, turn * ${(1 - 1 / TURNS) / TURN} + ${0.5 / TURNS})).rg; }
// The inner streaks go faster, and would wind up finer and finer until they ripple: so two sets take turns, each let go after 8 seconds while the other is the one seen.
float streak(float turn, float d) { return textureLod(uDisk, vec2(turn * ${0.5 / Math.PI}, (d - 1.5) / 3.5), uFine).r; }
// The disk's light at p (a direction), and how much of what is behind it hides. way: of the ray there. The side that comes toward the eye is brighter.
vec4 disk(vec3 p, float d, vec3 way) {
  float slow = inversesqrt(d), turn = atan(dot(p, uY), dot(p, uX)), speed = 40.0 * slow * slow * slow, now = fract(uTime / 8.0), then = fract(now + 0.5);
  float body = smoothstep(1.5, 1.9, d) * smoothstep(5.0, 2.4, d) * (0.3 + 1.3 * mix(streak(turn + (then - 0.5) * speed, d), streak(turn + (now - 0.5) * speed, d), 1.0 - abs(now * 2.0 - 1.0))), side = (1.0 + 0.9 * dot(cross(p, uUp), way) * slow) * body;
  return vec4(mix(vec3(1.0, 0.28, 0.06), vec3(1.6, 1.25, 0.95), smoothstep(3.8, 1.6, d)) * side * side * 0.8 * uShine, clamp(body * 0.8, 0.0, 0.9) * min(uShine, 1.0));
}
void main() {
  float wide = length(vQ); if (wide > ${GLASS.toFixed(1)}) discard;
  vec3 way = normalize(vE); float c = dot(way, uHole); vec3 off = way - uHole * c; float s = max(length(off), 1e-5); off /= s;
  float start = atan(s, c), b = s * uFar / sqrt(1.0 - min(1.0 / uFar, 0.9));                // the angle from the hole, and by how much the ray would miss it
  vec3 col = vec3(0.0); float left = 1.0, bend = b < ${FARTHEST.toFixed(1)} ? rays(b, 0.0).g : 2.0 / b + 2.945 / (b * b);
  if (b < ${FARTHEST.toFixed(1)}) {                                                                // the ray crosses the disk's level at every half turn: in front, behind and over the top, and the thin ring
    vec2 level = normalize(vec2(dot(uHole, uUp), dot(off, uUp)) + vec2(1e-6, 0.0)); if (level.x < 0.0) level = -level;
    float first = atan(level.x, level.y) + start, last = min(${Math.PI} + bend, ${TURN}); vec3 p = off * level.x - uHole * level.y, go = off * level.y + uHole * level.x;
    for (int i = 0; i < 3; i++) {
      if (first > last) break;                                                             // away before that
      float u = rays(b, first).r; if (u > 1.0) break;                                       // fallen in
      if (u > 0.09 && u < 0.4 && uShine > 0.0) { vec4 d = disk(p, 0.5 / u, go); col += d.rgb * left; left *= 1.0 - d.a; }
      first += ${Math.PI}; p = -p; go = -go;
    }
  }
  if (b > ${DEEPEST}) {                                                                            // what is behind: the picture, looked up where the bent ray goes; far from the hole the bending fades out
    bend *= smoothstep(${GLASS.toFixed(1)}, ${(GLASS * 0.45).toFixed(2)}, wide);
    float to = start - bend;
    vec4 from = vec4(uHole * cos(to) + off * sin(to), 0.0), q = uSee * from; vec2 at = q.xy / max(abs(q.w), 0.05), in_ = clamp(at, -1.0, 1.0);
    vec3 sky = texture2D(uBack, in_ * 0.5 + 0.5).rgb * exp(-1.5 * length(at - in_));       // the picture knows nothing beyond the screen: its edge goes on there and fades
    float away = q.w > 0.0 ? smoothstep(0.9, 1.0, max(abs(at.x), abs(at.y))) : 1.0;
    if (uBeside > 0.5 && away > 0.0) { q = uAll * from; at = q.xy / max(q.w, 0.05); in_ = clamp(at, -1.0, 1.0); sky = mix(sky, texture2D(uSides, in_ * 0.5 + 0.5).rgb * exp(-3.0 * length(at - in_)), away); }   // near by, light from beside the screen is seen too: from a small, very wide picture
    col += sky * left * smoothstep(${DEEPEST}, ${DEEPEST * 1.03}, b);
  }
  gl_FragColor = vec4(col, 1.0);` + END;

function makeLens(T, { rd, scene, cam, uN }) {
  const half = new Uint16Array(RAYS * TURNS * 2), put = (x, y, k, v) => { half[(y * RAYS + x) * 2 + k] = T.DataUtils.toHalfFloat(v); };
  for (let x = 0; x < RAYS; x++) { const b = Math.max(miss(x / (RAYS - 1)), 0.02), bend = ray(b, (y, u) => put(x, y, 0, u)); for (let y = 0; y < TURNS; y++) put(x, y, 1, bend); }
  const table = new T.DataTexture(half, RAYS, TURNS, T.RGFormat, T.HalfFloatType); table.minFilter = table.magFilter = T.LinearFilter; table.needsUpdate = true;
  const flat = new T.PlaneGeometry(GLASS * 2, GLASS * 2), size = new T.Vector2(), V = new T.Vector3(), backs = [], UP = new T.Vector3(0, 0, 1).applyEuler(new T.Euler(-Math.PI / 2 + 0.22, 0, 0)), X = new T.Vector3(1, 0, 0), Y = new T.Vector3().crossVectors(UP, X), LEAST = 1.5;
  // The pictures of what is behind: one for each of the three largest holes in sight.
  function back(i) {
    rd.getDrawingBufferSize(size); let t = backs[i]; if (t && t.width === size.x && t.height === size.y) return t; t?.dispose();
    return backs[i] = new T.WebGLRenderTarget(size.x, size.y, { type: rd.extensions.has('EXT_color_buffer_float') || rd.extensions.has('EXT_color_buffer_half_float') ? T.HalfFloatType : T.UnsignedByteType });
  }
  // What is beside the screen, for the largest hole when it is near: small, and 127 degrees across.
  let sides = null; const all4 = new T.Matrix4(), SIDES = 512;
  const off = u => { u.uBeside.value = 0; u.uSides.value = null; };   // let go of it as well: the card refuses to paint a picture that a glass in sight still holds
  const beside = () => sides ||= new T.WebGLRenderTarget(SIDES, SIDES, { type: back(0).texture.type });
  const streaks = new T.WebGLRenderTarget(1024, 128, { generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, wrapS: T.RepeatWrapping, depthBuffer: false }), paint = new T.Scene();
  paint.add(new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ uniforms: { uN }, vertexShader: 'varying vec2 vQ; void main() { vQ = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: STREAKS, depthTest: false, depthWrite: false })));
  const bake = () => { rd.setRenderTarget(streaks); rd.render(paint, cam); rd.setRenderTarget(null); }; bake();
  return {
    bake,
    // The glass of one hole, a part of its look.
    glass() {
      const u = { uDisk: { value: streaks.texture }, uX: { value: X }, uY: { value: Y }, uRays: { value: table }, uBack: { value: null }, uSides: { value: null }, uBeside: { value: 0 }, uAll: { value: new T.Matrix4() }, uSee: { value: new T.Matrix4() }, uHole: { value: new T.Vector3() }, uUp: { value: UP }, uTime: { value: 0 }, uShine: { value: 0 }, uFar: { value: 1 }, uFine: { value: 0 } };
      const m = new T.Mesh(flat, new T.ShaderMaterial({ uniforms: u, side: T.DoubleSide, vertexShader: LENS_V, fragmentShader: LENS_F })); m.frustumCulled = false; return m;
    },
    // Before the picture itself. all: the glasses in the scene, their places up to date. Returns whether one covers the whole screen: then the sky is in its picture already.
    draw(all, t, sky) {
      const seen = []; let whole = false; rd.getDrawingBufferSize(size);
      for (const m of all) {
        const at = m.parent.position, r = m.parent.scale.x, u = m.material.uniforms, far = at.distanceTo(cam.position); m.visible = false; if (!m.parent.visible) continue;
        V.copy(at).applyMatrix4(cam.matrixWorldInverse); const deep = -V.z, px = size.y / 2 * cam.projectionMatrix.elements[5] * r / far, reach = GLASS * r; if (deep < -reach || px < LEAST) continue;
        V.applyMatrix4(cam.projectionMatrix); const k = reach / (deep - reach) / 2; if (deep > reach * 1.2 && Math.max(Math.abs(V.x) / cam.projectionMatrix.elements[0], Math.abs(V.y) / cam.projectionMatrix.elements[5]) * 0.5 > k + Math.max(1 / cam.projectionMatrix.elements[0], 1 / cam.projectionMatrix.elements[5])) continue;   // off the screen
        u.uHole.value.copy(at).sub(cam.position).divideScalar(far); u.uFar.value = Math.max(far / r * 2, 1.2); u.uTime.value = t; u.uFine.value = clamp(Math.log2(200 / px), 0, 5); u.uSee.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
        m.quaternion.copy(cam.quaternion); seen.push({ m, u, px, deep: deep + 2 * r });
        whole ||= [-1, 1].every(x => [-1, 1].every(y => { V.set(x, y, 0.5).unproject(cam).applyMatrix4(cam.matrixWorldInverse).multiplyScalar(-deep / V.z).applyMatrix4(cam.matrixWorld); return deep > 0 && V.distanceTo(at) < reach * 0.99; }));
      }
      // farthest first, so that a hole behind another is bent as well; of more than three the small ones share the last picture
      const size3 = [...seen].sort((a, b) => b.px - a.px).slice(0, 3), big = new Set(size3), most = size3[0]; let n = 0, last = null; const near = cam.near;
      for (const s of seen.sort((a, b) => b.deep - a.deep)) {
        if (big.has(s) || !last) {
          const rt = last = back(n++);
          cam.near = Math.max(s.deep, near); cam.updateProjectionMatrix(); rd.setRenderTarget(rt); rd.render(scene, cam);
          off(s.u);
          if (s === most && s.px > size.y * 0.03) {
            const e = cam.projectionMatrix.elements; e[0] = e[5] = 0.5; e[8] = e[9] = 0; all4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
            s.u.uAll.value.copy(all4); s.u.uSides.value = beside().texture; s.u.uBeside.value = 1; rd.setRenderTarget(sides); sky.visible = false; rd.render(scene, cam); sky.visible = true;   // without the sky's thousands of dots: they cost an old phone more than the rest
          }
          rd.setRenderTarget(null); cam.near = near; cam.updateProjectionMatrix();
        }
        else off(s.u);
        s.u.uBack.value = last.texture; s.m.visible = true;
      }
      return whole;
    },
  };
}
